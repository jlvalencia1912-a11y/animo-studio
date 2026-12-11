use serde::Serialize;
use std::collections::HashMap;
use std::io::Read;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NativeCamera {
    pub index: String,
    pub name: String,
}

struct CameraSlot {
    seq: AtomicU64,
    latest: RwLock<Option<Arc<Vec<u8>>>>,
    last_polled_ms: AtomicU64,
    unsupported: AtomicBool,
    stop: AtomicBool,
}

static SLOTS: OnceLock<Mutex<HashMap<String, Arc<CameraSlot>>>> = OnceLock::new();
static CACHED_DEVICES: OnceLock<Mutex<Option<(Instant, Vec<NativeCamera>)>>> = OnceLock::new();

fn slots() -> &'static Mutex<HashMap<String, Arc<CameraSlot>>> {
    SLOTS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn apply_no_window(_cmd: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        _cmd.creation_flags(0x08000000);
    }
}

fn enumerate_ffmpeg_cameras(ffmpeg: &PathBuf) -> Vec<NativeCamera> {
    #[cfg(target_os = "macos")]
    {
        let mut cmd = Command::new(ffmpeg);
        cmd.args(["-nostdin", "-hide_banner", "-f", "avfoundation", "-list_devices", "true", "-i", ""])
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        apply_no_window(&mut cmd);
        let Ok(out) = cmd.output() else {
            let _ = std::fs::write("/tmp/animo_enum.log", "ffmpeg spawn/output failed");
            return Vec::new();
        };
        let stderr = String::from_utf8_lossy(&out.stderr);
        let _ = std::fs::write("/tmp/animo_enum.log", format!("status={:?}\n{}", out.status.code(), stderr));
        let mut in_video = false;
        let mut cams = Vec::new();
        for line in stderr.lines() {
            if line.contains("AVFoundation video devices:") {
                in_video = true;
                continue;
            }
            if line.contains("AVFoundation audio devices:") {
                break;
            }
            if !in_video {
                continue;
            }
            // Format: [AVFoundation indev @ 0x...] [0] FaceTime HD Camera
            // (splitting on ']' consumes the delimiters — find the first close
            // bracket instead, then parse "[idx] name" from what follows it)
            if let Some(first_close) = line.find(']') {
                let t = line[first_close + 1..].trim();
                if t.starts_with('[') {
                    if let Some(close_br) = t.find(']') {
                        let idx = t[1..close_br].trim().to_string();
                        let name = t[close_br + 1..].trim().to_string();
                        if !idx.is_empty() && !name.is_empty() && !name.starts_with("Capture screen") {
                            cams.push(NativeCamera { index: idx, name });
                        }
                    }
                }
            }
        }
        cams
    }

    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new(ffmpeg);
        cmd.args(["-nostdin", "-hide_banner", "-f", "dshow", "-list_devices", "true", "-i", "dummy"])
            .stdout(Stdio::null())
            .stderr(Stdio::piped());
        apply_no_window(&mut cmd);
        let Ok(out) = cmd.output() else {
            return Vec::new();
        };
        let stderr = String::from_utf8_lossy(&out.stderr);
        let mut cams = Vec::new();
        for line in stderr.lines() {
            if line.contains("(video)") {
                if let Some(first_q) = line.find('"') {
                    let rest = &line[first_q + 1..];
                    if let Some(end_q) = rest.find('"') {
                        let name = rest[..end_q].to_string();
                        if !name.is_empty() {
                            cams.push(NativeCamera {
                                index: name.clone(),
                                name,
                            });
                        }
                    }
                }
            }
        }
        cams
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let mut cams = Vec::new();
        if let Ok(entries) = std::fs::read_dir("/sys/class/video4linux") {
            for entry in entries.flatten() {
                let dev_name = entry.file_name().to_string_lossy().to_string();
                let dev_path = format!("/dev/{dev_name}");
                let label = std::fs::read_to_string(entry.path().join("name"))
                    .map(|s| s.trim().to_string())
                    .unwrap_or_else(|_| dev_path.clone());
                if !label.is_empty() {
                    cams.push(NativeCamera {
                        index: dev_path,
                        name: label,
                    });
                }
            }
        }
        cams
    }
}

fn get_cameras_cached(ffmpeg: &PathBuf, force_refresh: bool) -> Vec<NativeCamera> {
    let cache = CACHED_DEVICES.get_or_init(|| Mutex::new(None));
    if !force_refresh {
        if let Ok(guard) = cache.lock() {
            if let Some((ts, list)) = guard.as_ref() {
                if ts.elapsed() < Duration::from_secs(5) {
                    return list.clone();
                }
            }
        }
    }
    let fresh = enumerate_ffmpeg_cameras(ffmpeg);
    if let Ok(mut guard) = cache.lock() {
        *guard = Some((Instant::now(), fresh.clone()));
    }
    fresh
}

fn match_camera_index(cams: &[NativeCamera], query: &str) -> Option<String> {
    let q = query.trim();
    if q.is_empty() {
        return None;
    }
    let q_low = q.to_lowercase();
    // 1. Exact case-insensitive match
    if let Some(c) = cams.iter().find(|c| c.name.to_lowercase() == q_low) {
        return Some(c.index.clone());
    }
    // 2. WebKit sometimes appends USB vendor/product IDs like "FaceTime HD Camera (1234:5678)"
    //    Ensure we do NOT match "Gen1:26 Desk View Camera" onto "Gen1:26 Camera".
    if !q_low.contains("desk view") {
        if let Some(c) = cams.iter().find(|c| {
            let n = c.name.to_lowercase();
            q_low.starts_with(&n) || n.starts_with(&q_low)
        }) {
            return Some(c.index.clone());
        }
    }
    None
}

fn dbglog(camera_name: &str, msg: &str) {
    let safe: String = camera_name.chars().map(|c| if c.is_alphanumeric() { c } else { '_' }).collect();
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(format!("/tmp/animo_dbg_{}.log", safe)) {
        use std::io::Write;
        let _ = writeln!(f, "{} {}", now_ms(), msg);
    }
}

fn spawn_ffmpeg_attempt(ffmpeg: &PathBuf, dev_index: &str, attempt: usize) -> Option<Child> {
    let mut cmd = Command::new(ffmpeg);
    cmd.args([
        "-nostdin",
        "-hide_banner",
        "-loglevel",
        "error",
        "-probesize",
        "32",
        "-analyzeduration",
        "0",
        "-fflags",
        "nobuffer",
        "-flags",
        "low_delay",
    ]);

    #[cfg(target_os = "macos")]
    {
        cmd.args(["-f", "avfoundation"]);
        match attempt {
            0 => {
                cmd.args(["-pixel_format", "nv12", "-framerate", "30"]);
            }
            1 => {
                cmd.args(["-pixel_format", "uyvy422", "-framerate", "30"]);
            }
            _ => {
                cmd.args(["-pixel_format", "nv12"]);
            }
        }
        cmd.args(["-i", &format!("{dev_index}:none")]);
    }

    #[cfg(target_os = "windows")]
    {
        let _ = attempt;
        cmd.args([
            "-f",
            "dshow",
            "-rtbufsize",
            "64M",
            "-i",
            &format!("video={dev_index}"),
        ]);
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = attempt;
        cmd.args(["-f", "v4l2", "-i", dev_index]);
    }

    cmd.args([
        "-vf",
        "fps=30,scale='min(1280,iw)':-2,format=yuvj420p",
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "-q:v",
        "5",
        "-",
    ])
    .stdout(Stdio::piped())
    .stderr(Stdio::null());
    apply_no_window(&mut cmd);
    cmd.spawn().ok()
}

fn find_soi(buf: &[u8]) -> Option<usize> {
    buf.windows(3).position(|w| w == [0xFF, 0xD8, 0xFF])
}

fn find_eoi(buf: &[u8], from: usize) -> Option<usize> {
    if from >= buf.len() {
        return None;
    }
    buf[from..]
        .windows(2)
        .position(|w| w == [0xFF, 0xD9])
        .map(|p| from + p)
}

fn run_camera_worker(ffmpeg: PathBuf, camera_name: String, slot: Arc<CameraSlot>) {
    // Resolve camera name -> OS index (force-refresh once if not in cached list).
    let mut cams = get_cameras_cached(&ffmpeg, false);
    let mut idx = match_camera_index(&cams, &camera_name);
    if idx.is_none() {
        cams = get_cameras_cached(&ffmpeg, true);
        idx = match_camera_index(&cams, &camera_name);
    }
    let Some(dev_index) = idx else {
        dbglog(&camera_name, "DEVICE-NOT-IN-LIST");
        // Not a native ffmpeg-visible device (e.g. macOS Continuity Desk View):
        // signal frontend immediately so it falls back to WebKit capture.
        slot.unsupported.store(true, Ordering::SeqCst);
        std::thread::sleep(Duration::from_secs(5));
        if let Ok(mut map) = slots().lock() {
            if map.get(&camera_name).map(|s| Arc::ptr_eq(s, &slot)).unwrap_or(false) {
                map.remove(&camera_name);
            }
        }
        return;
    };

    let max_attempts = if cfg!(target_os = "macos") { 3 } else { 1 };
    let mut produced_any = false;

    for attempt in 0..max_attempts {
        if slot.stop.load(Ordering::Relaxed) {
            break;
        }
        dbglog(&camera_name, &format!("spawning attempt={} dev={}", attempt, dev_index));
        let Some(mut child) = spawn_ffmpeg_attempt(&ffmpeg, &dev_index, attempt) else {
            dbglog(&camera_name, "spawn failed");
            continue;
        };
        dbglog(&camera_name, "spawned ok");
        let Some(mut stdout) = child.stdout.take() else {
            let _ = child.kill();
            let _ = child.wait();
            continue;
        };

        // Reaper watcher thread: kills ffmpeg as soon as no consumer has polled for 4.5s.
        let slot_watch = Arc::clone(&slot);
        let pid_done = Arc::new(AtomicBool::new(false));
        let pid_done_watch = Arc::clone(&pid_done);
        let child_handle = Arc::new(Mutex::new(child));
        let child_for_watch = Arc::clone(&child_handle);

        std::thread::spawn(move || {
            while !pid_done_watch.load(Ordering::Relaxed) {
                std::thread::sleep(Duration::from_millis(500));
                let idle_ms = now_ms().saturating_sub(slot_watch.last_polled_ms.load(Ordering::Relaxed));
                if slot_watch.stop.load(Ordering::Relaxed) || idle_ms > 4500 {
                    slot_watch.stop.store(true, Ordering::Relaxed);
                    if let Ok(mut c) = child_for_watch.lock() {
                        let _ = c.kill();
                    }
                    break;
                }
            }
        });

        let mut buf: Vec<u8> = Vec::with_capacity(131_072);
        let mut chunk = [0u8; 32_768];
        loop {
            if slot.stop.load(Ordering::Relaxed) {
                break;
            }
            match stdout.read(&mut chunk) {
                Ok(0) | Err(_) => {
                    dbglog(&camera_name, "stdout eof/err");
                    break
                },
                Ok(n) => {
                    if !produced_any && buf.is_empty() {
                        dbglog(&camera_name, &format!("first read {} bytes", n));
                    }
                    buf.extend_from_slice(&chunk[..n]);
                    loop {
                        let Some(soi) = find_soi(&buf) else {
                            if buf.len() > 2 {
                                let keep = buf.len() - 2;
                                buf.drain(..keep);
                            }
                            break;
                        };
                        if soi > 0 {
                            buf.drain(..soi);
                        }
                        let Some(eoi) = find_eoi(&buf, 4) else {
                            // Guard against pathological unbounded buffer growth
                            if buf.len() > 4 * 1024 * 1024 {
                                buf.clear();
                            }
                            break;
                        };
                        let frame: Vec<u8> = buf.drain(..=eoi + 1).collect();
                        produced_any = true;
                        // TEMP-DEBUG: dump parse status so the pipeline can be verified externally
                        {
                            let n = slot.seq.load(Ordering::Relaxed) + 1;
                            if n % 15 == 1 {
                                let safe: String = camera_name.chars().map(|c| if c.is_alphanumeric() { c } else { '_' }).collect();
                                let _ = std::fs::write(format!("/tmp/animo_hub_{}.jpg", safe), &frame);
                                let _ = std::fs::write(
                                    format!("/tmp/animo_hub_{}.status", safe),
                                    format!("seq={} len={}", n, frame.len()),
                                );
                            }
                        }
                        if let Ok(mut guard) = slot.latest.write() {
                            *guard = Some(Arc::new(frame));
                        }
                        slot.seq.fetch_add(1, Ordering::Release);
                    }
                }
            }
        }

        pid_done.store(true, Ordering::Relaxed);
        if let Ok(mut c) = child_handle.lock() {
            let _ = c.kill();
            let _ = c.wait();
        }

        if produced_any || slot.stop.load(Ordering::Relaxed) {
            break;
        }
    }

    if !produced_any && !slot.stop.load(Ordering::Relaxed) {
        // Transient capture failure — device momentarily busy, wireless
        // continuity camera asleep or out of range, first-wake refusal.
        // NEVER latch `unsupported` here: that signal is reserved for
        // devices ffmpeg fundamentally cannot enumerate (virtual cameras
        // like Continuity Desk View), and latching it for a transient
        // failure permanently exiles a healthy camera onto the broken
        // WebKit fallback. Back off, then drop the slot so the next poll
        // spawns a fresh worker and retries.
        std::thread::sleep(Duration::from_secs(6));
    }

    if let Ok(mut map) = slots().lock() {
        if map.get(&camera_name).map(|s| Arc::ptr_eq(s, &slot)).unwrap_or(false) {
            map.remove(&camera_name);
        }
    }
}

#[tauri::command(async)]
pub fn list_native_cameras(app: tauri::AppHandle) -> Vec<NativeCamera> {
    let ffmpeg = crate::resolve_binary(&app, "ffmpeg");
    get_cameras_cached(&ffmpeg, true)
}

/// Binary frame poll protocol:
/// - `[]` (0 bytes)           => camera is warming up or no new frame since `after_seq`
/// - `[0x00]` (1 byte)        => camera unsupported/unavailable via ffmpeg (use WebKit fallback)
/// - `[seq_be_u64 (8B) | jpeg]` => new JPEG frame with sequence number `seq`
#[tauri::command]
pub fn camera_poll_frame(
    app: tauri::AppHandle,
    camera_name: String,
    after_seq: u64,
) -> tauri::ipc::Response {
    let key = camera_name.trim().to_string();
    if key.is_empty() {
        return tauri::ipc::Response::new(vec![0u8]);
    }

    let slot = {
        let mut map = slots().lock().unwrap();
        if let Some(existing) = map.get(&key) {
            existing.last_polled_ms.store(now_ms(), Ordering::Relaxed);
            Arc::clone(existing)
        } else {
            let s = Arc::new(CameraSlot {
                seq: AtomicU64::new(0),
                latest: RwLock::new(None),
                last_polled_ms: AtomicU64::new(now_ms()),
                unsupported: AtomicBool::new(false),
                stop: AtomicBool::new(false),
            });
            map.insert(key.clone(), Arc::clone(&s));
            let ffmpeg = crate::resolve_binary(&app, "ffmpeg");
            let s_worker = Arc::clone(&s);
            let key_worker = key.clone();
            std::thread::spawn(move || run_camera_worker(ffmpeg, key_worker, s_worker));
            s
        }
    };

    if slot.unsupported.load(Ordering::Acquire) {
        return tauri::ipc::Response::new(vec![0u8]);
    }

    let cur_seq = slot.seq.load(Ordering::Acquire);
    if cur_seq == 0 || cur_seq == after_seq {
        return tauri::ipc::Response::new(Vec::new());
    }

    if let Ok(guard) = slot.latest.read() {
        if let Some(frame) = guard.as_ref() {
            let mut out = Vec::with_capacity(8 + frame.len());
            out.extend_from_slice(&cur_seq.to_be_bytes());
            out.extend_from_slice(frame);
            return tauri::ipc::Response::new(out);
        }
    }
    tauri::ipc::Response::new(Vec::new())
}

/// TEMP-DEBUG: spawn a worker for the given camera with no frontend involvement,
/// to isolate whether capture+parse works inside the app context at all.
pub fn selftest_start(app: &tauri::AppHandle, camera_name: &str) {
    let key = camera_name.trim().to_string();
    let mut map = slots().lock().unwrap();
    if map.contains_key(&key) {
        return;
    }
    let s = Arc::new(CameraSlot {
        seq: AtomicU64::new(0),
        latest: RwLock::new(None),
        last_polled_ms: AtomicU64::new(now_ms()),
        unsupported: AtomicBool::new(false),
        stop: AtomicBool::new(false),
    });
    map.insert(key.clone(), Arc::clone(&s));
    let ffmpeg = crate::resolve_binary(app, "ffmpeg");
    let s_worker = Arc::clone(&s);
    let key_worker = key.clone();
    std::thread::spawn(move || run_camera_worker(ffmpeg, key_worker, s_worker));
}

pub fn stop_all_cameras() {
    if let Ok(map) = slots().lock() {
        for s in map.values() {
            s.stop.store(true, Ordering::Relaxed);
        }
    }
}
