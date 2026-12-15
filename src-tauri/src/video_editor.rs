// VIDEO EDITOR MODULE — isolated rendering service.
// Everything here belongs exclusively to the video editor module: media
// probing, timeline rendering (trim/concat/normalize), GIF creation, and
// timeline thumbnails. All ffmpeg execution reuses the bundled binary via
// the established resolve_binary interface — unmodified.
//
// Every operation is non-destructive: sources are only ever READ; renders
// write to user-chosen output paths.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering as AtomicOrdering};
use std::sync::{Mutex, OnceLock};

fn jobs() -> &'static Mutex<HashMap<String, std::sync::Arc<Mutex<Child>>>> {
    static JOBS: OnceLock<Mutex<HashMap<String, std::sync::Arc<Mutex<Child>>>>> = OnceLock::new();
    JOBS.get_or_init(|| Mutex::new(HashMap::new()))
}

static JOB_SEQ: AtomicU64 = AtomicU64::new(0);

#[cfg(target_os = "windows")]
fn apply_no_window(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    cmd.creation_flags(0x08000000);
}

#[cfg(not(target_os = "windows"))]
fn apply_no_window(_cmd: &mut Command) {}

// ---------------------------------------------------------------------------
// Probe — duration/dimensions/fps/audio presence, parsed from `ffmpeg -i`
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct VeProbe {
    pub duration: f64,
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub has_audio: bool,
    pub error: Option<String>,
}

#[tauri::command]
pub fn ve_probe(app: tauri::AppHandle, path: String) -> VeProbe {
    let ffmpeg = crate::resolve_binary(&app, "ffmpeg");
    let mut cmd = Command::new(&ffmpeg);
    cmd.args(["-nostdin", "-hide_banner", "-i", &path])
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    apply_no_window(&mut cmd);
    let out = match cmd.output() {
        Ok(o) => o,
        Err(e) => {
            return VeProbe {
                duration: 0.0,
                width: 0,
                height: 0,
                fps: 0.0,
                has_audio: false,
                error: Some(format!("probe failed to launch: {e}")),
            }
        }
    };
    let text = String::from_utf8_lossy(&out.stderr);
    let mut probe = VeProbe {
        duration: 0.0,
        width: 0,
        height: 0,
        fps: 0.0,
        has_audio: false,
        error: None,
    };
    for line in text.lines() {
        let t = line.trim();
        if t.starts_with("Duration:") {
            // Duration: 00:01:23.45, start: ...
            if let Some(dur) = t.strip_prefix("Duration:").and_then(|s| s.split(',').next()) {
                probe.duration = parse_timestamp(dur.trim());
            }
        } else if t.starts_with("Stream") && t.contains("Video:") {
            // parse "1280x720" and "29.97 fps"
            for tok in t.split(|c: char| c == ' ' || c == ',') {
                if probe.width == 0 {
                    if let Some((w, h)) = tok.split_once('x') {
                        if let (Ok(wi), Ok(hi)) = (w.parse::<u32>(), h.parse::<u32>()) {
                            if wi >= 16 && hi >= 16 && wi <= 16384 && hi <= 16384 {
                                probe.width = wi;
                                probe.height = hi;
                            }
                        }
                    }
                }
            }
            if let Some(pos) = t.find(" fps") {
                let before = &t[..pos];
                if let Some(num) = before.split(|c: char| c == ' ' || c == ',').filter(|s| !s.is_empty()).last() {
                    probe.fps = num.parse::<f64>().unwrap_or(0.0);
                }
            }
        } else if t.starts_with("Stream") && t.contains("Audio:") {
            probe.has_audio = true;
        }
    }
    if probe.duration <= 0.0 {
        probe.error = Some("not a readable video file".to_string());
    }
    probe
}

fn parse_timestamp(ts: &str) -> f64 {
    // HH:MM:SS.ms or MM:SS.ms
    let parts: Vec<&str> = ts.split(':').collect();
    let mut secs = 0.0;
    for p in &parts {
        secs = secs * 60.0 + p.parse::<f64>().unwrap_or(0.0);
    }
    secs
}

// ---------------------------------------------------------------------------
// Thumbnail — binary JPEG frame at a timestamp (for the timeline/bin)
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn ve_thumbnail(app: tauri::AppHandle, path: String, at_seconds: f64) -> tauri::ipc::Response {
    let ffmpeg = crate::resolve_binary(&app, "ffmpeg");
    let mut cmd = Command::new(&ffmpeg);
    cmd.args([
        "-nostdin",
        "-hide_banner",
        "-loglevel", "error",
        "-ss", &format!("{:.2}", at_seconds.max(0.0)),
        "-i", &path,
        "-frames:v", "1",
        "-vf", "scale='min(320,iw)':-2,format=yuvj420p",
        "-f", "image2pipe",
        "-vcodec", "mjpeg",
        "-q:v", "6",
        "-",
    ])
    .stdout(Stdio::piped())
    .stderr(Stdio::null());
    apply_no_window(&mut cmd);
    match cmd.output() {
        Ok(o) if !o.stdout.is_empty() => tauri::ipc::Response::new(o.stdout),
        _ => tauri::ipc::Response::new(Vec::new()),
    }
}

// ---------------------------------------------------------------------------
// Render jobs — MP4 timeline export and GIF creation, with progress events.
// The graph supports: trim, speed, color (eq), volume, crossfade transitions,
// image overlays, drawtext titles, and independent audio clips mixed beneath.
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct VeClipSpec {
    pub path: String,
    pub trim_in: f64,
    pub trim_out: f64, // absolute source timestamp where the clip ends
    #[serde(default)]
    pub volume: Option<f64>,
    #[serde(default)]
    pub transition: Option<f64>, // crossfade seconds INTO this clip
    #[serde(default)]
    pub speed: Option<f64>, // playback rate multiplier, default 1
    #[serde(default)]
    pub brightness: Option<f64>, // eq scale: -1..1, 0 neutral
    #[serde(default)]
    pub contrast: Option<f64>,   // eq scale: 0..3, 1 neutral
    #[serde(default)]
    pub saturation: Option<f64>, // eq scale: 0..3, 1 neutral
    #[serde(default)]
    pub fade_in: Option<f64>,  // seconds, output timeline
    #[serde(default)]
    pub fade_out: Option<f64>,
    #[serde(default)]
    pub fade_color: Option<String>, // "black" | "white"
    #[serde(default)]
    pub effects: Option<Vec<String>>, // stackable: bw|sepia|warm|cool|dreamy|vignette
}

/// Independent audio-track clip — absolutely positioned on the timeline.
#[derive(Deserialize)]
pub struct VeAudioSpec {
    pub path: String,
    pub start: f64,     // timeline seconds where playback begins
    pub trim_in: f64,   // source seconds
    pub trim_out: f64,
    #[serde(default)]
    pub volume: Option<f64>,
    #[serde(default)]
    pub fade_in: Option<f64>,
    #[serde(default)]
    pub fade_out: Option<f64>,
}

/// Text overlay — rendered with drawtext.
#[derive(Deserialize)]
pub struct VeTextSpec {
    pub text: String,
    pub start: f64,
    pub duration: f64,
    #[serde(default)]
    pub font_size: Option<u32>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub position: Option<String>, // "top" | "center" | "bottom" — fallback when fx/fy absent
    #[serde(default)]
    pub fx: Option<f64>, // center x as frame fraction 0..1
    #[serde(default)]
    pub fy: Option<f64>,
    #[serde(default)]
    pub font_file: Option<String>, // chosen system font; falls back to platform default
    #[serde(default)]
    pub outline_w: Option<f64>, // border width px — legacy default 2, 0 = none
    #[serde(default)]
    pub outline_color: Option<String>,
    #[serde(default)]
    pub shadow: Option<bool>,
    #[serde(default)]
    pub box_enabled: Option<bool>,
    #[serde(default)]
    pub box_color: Option<String>,
    #[serde(default)]
    pub box_alpha: Option<f64>, // 0..1
    #[serde(default)]
    pub box_pad: Option<u32>,
}

/// Overlay video (PiP) — a second video composited over the main track.
/// Video-only: overlay audio is not rendered.
#[derive(Deserialize)]
pub struct VeOverlaySpec {
    pub path: String,
    pub start: f64,
    pub trim_in: f64,
    pub trim_out: f64,
    #[serde(default)]
    pub width_frac: Option<f64>,
    #[serde(default)]
    pub fx: Option<f64>,
    #[serde(default)]
    pub fy: Option<f64>,
}

/// Image overlay — absolutely positioned, scaled to a fraction of frame width.
#[derive(Deserialize)]
pub struct VeImageSpec {
    pub path: String,
    pub start: f64,
    pub duration: f64,
    #[serde(default)]
    pub width_frac: Option<f64>,
    #[serde(default)]
    pub position: Option<String>, // "center" | corners — fallback when fx/fy absent
    #[serde(default)]
    pub fx: Option<f64>,
    #[serde(default)]
    pub fy: Option<f64>,
}

#[derive(Deserialize)]
pub struct VeRenderJob {
    pub clips: Vec<VeClipSpec>,
    #[serde(default)]
    pub audio: Vec<VeAudioSpec>,
    #[serde(default)]
    pub texts: Vec<VeTextSpec>,
    #[serde(default)]
    pub images: Vec<VeImageSpec>,
    #[serde(default)]
    pub overlays: Vec<VeOverlaySpec>,
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub crf: u32,
    pub output_path: String,
    pub include_audio: bool,
}

#[derive(Deserialize)]
pub struct VeGifJob {
    pub clips: Vec<VeClipSpec>,
    #[serde(default)]
    pub texts: Vec<VeTextSpec>,
    #[serde(default)]
    pub images: Vec<VeImageSpec>,
    #[serde(default)]
    pub overlays: Vec<VeOverlaySpec>,
    pub width: u32,
    pub fps: u32,
    pub output_path: String,
    #[serde(default)]
    pub speed: Option<f64>,   // playback multiplier — 2.0 = twice as fast
    #[serde(default)]
    pub reverse: Option<bool>,
    #[serde(default)]
    pub direction: Option<String>, // "forward" | "reverse" | "boomerang" — overrides reverse flag
    #[serde(default)]
    pub loop_mode: Option<i32>, // gif muxer: 0 = infinite, -1 = play once, N = loop N extra times
}

fn emit_progress(app: &tauri::AppHandle, job_id: &str, percent: f64, stage: &str) {
    use tauri::Emitter;
    let _ = app.emit(
        "ve-progress",
        serde_json::json!({ "jobId": job_id, "percent": percent, "stage": stage }),
    );
}

fn emit_done(app: &tauri::AppHandle, job_id: &str, ok: bool, message: &str) {
    use tauri::Emitter;
    let _ = app.emit(
        "ve-done",
        serde_json::json!({ "jobId": job_id, "ok": ok, "message": message }),
    );
}

/// Quick audio-stream check — used to decide whether a clip contributes its
/// own audio or needs a generated silent track.
fn probe_audio_quick(ffmpeg: &PathBuf, path: &str) -> bool {
    let mut cmd = Command::new(ffmpeg);
    cmd.args(["-nostdin", "-hide_banner", "-i", path])
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    apply_no_window(&mut cmd);
    if let Ok(out) = cmd.output() {
        String::from_utf8_lossy(&out.stderr).contains("Audio:")
    } else {
        false
    }
}

/// Source-seconds length of a clip's trim window.
fn clip_src_len(c: &VeClipSpec) -> f64 {
    (c.trim_out - c.trim_in).max(0.04)
}

/// TIMELINE length of a clip — trim window compressed by playback speed.
fn clip_len_of(c: &VeClipSpec) -> f64 {
    clip_src_len(c) / c.speed.unwrap_or(1.0).clamp(0.25, 4.0)
}

fn eff_transition(clips: &[VeClipSpec], lens: &[f64], i: usize, fps: u32) -> f64 {
    if i == 0 {
        return 0.0;
    }
    let want = clips[i].transition.unwrap_or(0.0).max(0.0);
    let cap = (lens[i - 1].min(lens[i]) - 0.15).max(0.0);
    let t = want.min(cap);
    if t < 0.05 {
        1.0 / fps.max(1) as f64 // xfade cannot express zero — one frame reads as a cut
    } else {
        t
    }
}

/// Chain of atempo filters for arbitrary speed in 0.25..4 (atempo itself
/// only spans 0.5..2 per stage).
fn atempo_chain(speed: f64) -> String {
    let mut parts = Vec::new();
    let mut s = speed.clamp(0.25, 4.0);
    while s > 2.0 {
        parts.push("atempo=2.0".to_string());
        s /= 2.0;
    }
    while s < 0.5 {
        parts.push("atempo=0.5".to_string());
        s /= 0.5;
    }
    parts.push(format!("atempo={s:.4}"));
    parts.join(",")
}

/// Escape a file path for use inside a filtergraph argument.
fn esc_filter_path(p: &str) -> String {
    let fwd = p.replace('\\', "/");
    fwd.replace(':', "\\:").replace('\'', "\\'")
}

fn font_file() -> Option<String> {
    let candidates: &[&str] = if cfg!(target_os = "macos") {
        &[
            "/System/Library/Fonts/Helvetica.ttc",
            "/System/Library/Fonts/SFNS.ttf",
            "/System/Library/Fonts/Supplemental/Arial.ttf",
        ]
    } else if cfg!(target_os = "windows") {
        &["C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/segoeui.ttf"]
    } else {
        &[
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/dejavu/DejaVuSans.ttf",
        ]
    };
    candidates
        .iter()
        .find(|c| std::path::Path::new(c).exists())
        .map(|s| s.to_string())
}

/// Per-video-clip normalization chain (trim → speed → scale/pad → fps → eq).
fn video_clip_graph(job_width: u32, job_height: u32, fps: u32, i: usize, clip: &VeClipSpec, scale_extra: &str) -> String {
    let dur = clip_src_len(clip);
    let speed = clip.speed.unwrap_or(1.0).clamp(0.25, 4.0);
    let mut chain = format!(
        "[{i}:v]trim=start={:.3}:duration={:.3},setpts=(PTS-STARTPTS)/{speed:.4},",
        clip.trim_in, dur
    );
    chain.push_str(scale_extra);
    chain.push_str(&format!("fps={fps},format=yuv420p"));
    let b = clip.brightness.unwrap_or(0.0).clamp(-1.0, 1.0);
    let c = clip.contrast.unwrap_or(1.0).clamp(0.0, 3.0);
    let s = clip.saturation.unwrap_or(1.0).clamp(0.0, 3.0);
    if b.abs() > 0.001 || (c - 1.0).abs() > 0.001 || (s - 1.0).abs() > 0.001 {
        chain.push_str(&format!(",eq=brightness={b:.3}:contrast={c:.3}:saturation={s:.3}"));
    }
    // visual effects — stackable, applied in order
    if let Some(effects) = &clip.effects {
        for fx in effects {
            match fx.as_str() {
                "bw" => chain.push_str(",hue=s=0"),
                "sepia" => chain.push_str(",colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131"),
                "warm" => chain.push_str(",colortemperature=temperature=4800"),
                "cool" => chain.push_str(",colortemperature=temperature=9000"),
                "dreamy" => chain.push_str(",gblur=sigma=1.2"),
                "vignette" => chain.push_str(",vignette=angle=PI/5"),
                _ => {}
            }
        }
    }
    // fades — timed in OUTPUT (post-speed) seconds since they sit after setpts
    let len_out = dur / speed;
    let color = clip.fade_color.as_deref().unwrap_or("black");
    let fi = clip.fade_in.unwrap_or(0.0).max(0.0);
    let fo = clip.fade_out.unwrap_or(0.0).max(0.0);
    if fi > 0.02 {
        chain.push_str(&format!(",fade=t=in:st=0:d={fi:.3}:color={color}"));
    }
    if fo > 0.02 {
        let st = (len_out - fo).max(0.0);
        chain.push_str(&format!(",fade=t=out:st={st:.3}:d={fo:.3}:color={color}"));
    }
    chain.push_str(&format!("[v{i}];"));
    let _ = (job_width, job_height);
    chain
}

/// Join video segments with crossfades; returns (graph fragment, total len).
fn join_video(clips: &[VeClipSpec], lens: &[f64], fps: u32, out_lbl: &str) -> (String, f64) {
    let n = clips.len();
    let any_transition = clips
        .iter()
        .enumerate()
        .any(|(i, c)| i > 0 && c.transition.unwrap_or(0.0) >= 0.05);
    let mut graph = String::new();

    if !any_transition {
        let mut labels = String::new();
        for i in 0..n {
            labels.push_str(&format!("[v{i}]"));
        }
        graph.push_str(&format!("{labels}concat=n={n}:v=1:a=0[{out_lbl}];"));
        return (graph, lens.iter().sum());
    }

    let mut acc_len = lens[0];
    let mut acc = "v0".to_string();
    for i in 1..n {
        let t = eff_transition(clips, lens, i, fps);
        let offset = (acc_len - t).max(0.0);
        let last = i == n - 1;
        let lbl = if last { out_lbl.to_string() } else { format!("vx{i}") };
        graph.push_str(&format!(
            "[{acc}][v{i}]xfade=transition=fade:duration={t:.3}:offset={offset:.3}[{lbl}];"
        ));
        acc = lbl;
        acc_len = acc_len + lens[i] - t;
    }
    (graph, acc_len)
}

/// Join per-clip audio chains matching the video joins, then mix the
/// independent audio track beneath. `next_input` = index after video inputs.
fn build_audio_graph(
    clips: &[VeClipSpec],
    lens: &[f64],
    audio_specs: &[VeAudioSpec],
    audio_states: &[bool],
    fps: u32,
    num_video_inputs: usize,
) -> (String, String) {
    let n = clips.len();
    let mut graph = String::new();

    // per-clip chains
    for (i, clip) in clips.iter().enumerate() {
        let dur = clip_src_len(clip);
        let vol = clip.volume.unwrap_or(1.0).clamp(0.0, 1.0);
        let speed = clip.speed.unwrap_or(1.0).clamp(0.25, 4.0);
        if audio_states.get(i).copied().unwrap_or(false) {
            let mut achain = format!(
                "[{i}:a]atrim=start={:.3}:duration={:.3},asetpts=PTS-STARTPTS,{},aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume={vol:.3}",
                clip.trim_in, dur, atempo_chain(speed)
            );
            let fi = clip.fade_in.unwrap_or(0.0).max(0.0);
            let fo = clip.fade_out.unwrap_or(0.0).max(0.0);
            let len_out = dur / speed;
            if fi > 0.02 {
                achain.push_str(&format!(",afade=t=in:st=0:d={fi:.3}"));
            }
            if fo > 0.02 {
                let st = (len_out - fo).max(0.0);
                achain.push_str(&format!(",afade=t=out:st={st:.3}:d={fo:.3}"));
            }
            achain.push_str(&format!("[a{i}];"));
            graph.push_str(&achain);
        } else {
            graph.push_str(&format!(
                "anullsrc=channel_layout=stereo:sample_rate=44100,atrim=duration={:.3}[a{i}];",
                lens[i]
            ));
        }
    }

    // joins mirror the video track
    let any_transition = clips
        .iter()
        .enumerate()
        .any(|(i, c)| i > 0 && c.transition.unwrap_or(0.0) >= 0.05);
    let mut acat = String::new();
    if !any_transition {
        let mut labels = String::new();
        for i in 0..n {
            labels.push_str(&format!("[a{i}]"));
        }
        graph.push_str(&format!("{labels}concat=n={n}:v=0:a=1[acat];"));
        acat = "acat".to_string();
    } else {
        let mut acc = "a0".to_string();
        for i in 1..n {
            let t = eff_transition(clips, lens, i, fps);
            let last = i == n - 1;
            let lbl = if last { "acat".to_string() } else { format!("ax{i}") };
            graph.push_str(&format!("[{acc}][a{i}]acrossfade=d={t:.3}[{lbl}];"));
            acc = lbl;
        }
        acat = "acat".to_string();
    }

    if audio_specs.is_empty() {
        return (graph, acat);
    }

    // independent audio clips: trim, fades, volume, then delay into position
    let mut mix_inputs = format!("[{acat}]");
    let mut count = 1;
    for (k, spec) in audio_specs.iter().enumerate() {
        let input_idx = num_video_inputs + k;
        let len = (spec.trim_out - spec.trim_in).max(0.04);
        let vol = spec.volume.unwrap_or(1.0).clamp(0.0, 1.0);
        let fi = spec.fade_in.unwrap_or(0.0).max(0.0);
        let fo = spec.fade_out.unwrap_or(0.0).max(0.0);
        let delay_ms = (spec.start.max(0.0) * 1000.0).round() as u64;
        let mut chain = format!(
            "[{input_idx}:a]atrim=start={:.3}:duration={:.3},asetpts=PTS-STARTPTS,aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume={vol:.3}",
            spec.trim_in, len
        );
        if fi > 0.01 {
            chain.push_str(&format!(",afade=t=in:st=0:d={fi:.3}"));
        }
        if fo > 0.01 {
            let st = (len - fo).max(0.0);
            chain.push_str(&format!(",afade=t=out:st={st:.3}:d={fo:.3}"));
        }
        if delay_ms > 0 {
            chain.push_str(&format!(",adelay={delay_ms}:all=1"));
        }
        chain.push_str(&format!("[au{k}];"));
        graph.push_str(&chain);
        mix_inputs.push_str(&format!("[au{k}]"));
        count += 1;
    }
    graph.push_str(&format!(
        "{mix_inputs}amix=inputs={count}:normalize=0,alimiter=limit=0.95[aout];"
    ));
    (graph, "aout".to_string())
}

/// PiP overlay videos chained right after the video join — titles and
/// image graphics layer on top of them. `first_overlay_input` = input index
/// of the first overlay video file.
fn build_pip_graph(
    cur: &str,
    overlays: &[VeOverlaySpec],
    first_overlay_input: usize,
    fps: u32,
    out_w: u32,
) -> (String, String) {
    let mut graph = String::new();
    let mut cur_lbl = cur.to_string();
    if overlays.is_empty() {
        return (graph, cur_lbl);
    }
    for (k, spec) in overlays.iter().enumerate() {
        let input_idx = first_overlay_input + k;
        let frac = spec.width_frac.unwrap_or(0.25).clamp(0.05, 1.0);
        let sw = ((out_w as f64 * frac).round() as u32).max(16) & !1;
        let fx = spec.fx.unwrap_or(0.5).clamp(0.0, 1.0);
        let fy = spec.fy.unwrap_or(0.5).clamp(0.0, 1.0);
        let len = (spec.trim_out - spec.trim_in).max(0.1);
        let end = spec.start + len;
        let lbl = format!("pvout{k}");
        // trim the source window, shift timestamps so the overlay appears at
        // `start` on the timeline, normalize rate, scale — then composite.
        // enable governs both edges; eof_action=pass hands the main stream
        // back through untouched once the overlay input ends.
        graph.push_str(&format!(
            "[{input_idx}:v]trim=start={ti:.3}:duration={len:.3},setpts=(PTS-STARTPTS)+{st:.3}/TB,fps={fps},scale={sw}:-1,format=yuv420p[pv{k}];             [{cur_lbl}][pv{k}]overlay=main_w*{fx:.4}-overlay_w/2:main_h*{fy:.4}-overlay_h/2:enable='between(t,{st:.3},{end:.3})':eof_action=pass[{lbl}];",
            ti = spec.trim_in, len = len, st = spec.start, end = end,
        ));
        cur_lbl = lbl;
    }
    (graph, cur_lbl)
}

/// Image overlays + drawtext titles chained after the video join.
/// `first_image_input` = input index of the first image file.
fn build_overlay_graph(
    cur: &str,
    images: &[VeImageSpec],
    texts: &[VeTextSpec],
    first_image_input: usize,
    out_w: u32,
    out_h: u32,
    job_tag: &str,
) -> (String, String) {
    let mut graph = String::new();
    let mut cur_lbl = cur.to_string();
    let total_steps = images.len() + texts.len();
    if total_steps == 0 {
        return (graph, cur_lbl);
    }
    let mut step = 0usize;
    let next_lbl = |step: usize, total: usize| -> String {
        if step == total - 1 {
            "vout".to_string()
        } else {
            format!("ov{step}")
        }
    };

    for (k, spec) in images.iter().enumerate() {
        let input_idx = first_image_input + k;
        let frac = spec.width_frac.unwrap_or(0.25).clamp(0.05, 1.0);
        let sw = ((out_w as f64 * frac).round() as u32).max(16) & !1;
        let (x, y) = if let (Some(fx), Some(fy)) = (spec.fx, spec.fy) {
            (
                format!("main_w*{:.4}-overlay_w/2", fx.clamp(0.0, 1.0)),
                format!("main_h*{:.4}-overlay_h/2", fy.clamp(0.0, 1.0)),
            )
        } else {
            match spec.position.as_deref().unwrap_or("center") {
                "top-left" => ("24".to_string(), "24".to_string()),
                "top-right" => ("main_w-overlay_w-24".to_string(), "24".to_string()),
                "bottom-left" => ("24".to_string(), "main_h-overlay_h-24".to_string()),
                "bottom-right" => ("main_w-overlay_w-24".to_string(), "main_h-overlay_h-24".to_string()),
                _ => ("(main_w-overlay_w)/2".to_string(), "(main_h-overlay_h)/2".to_string()),
            }
        };
        let end = spec.start + spec.duration.max(0.1);
        let lbl = next_lbl(step, total_steps);
        graph.push_str(&format!(
            "[{input_idx}:v]scale={sw}:-1[im{k}];[{cur_lbl}][im{k}]overlay={x}:{y}:enable='between(t,{:.3},{:.3})'[{lbl}];",
            spec.start, end
        ));
        cur_lbl = lbl;
        step += 1;
    }

    if !texts.is_empty() {
        if let Some(default_font) = font_file() {
            for spec in texts.iter() {
                let font = spec
                    .font_file
                    .as_ref()
                    .filter(|f| std::path::Path::new(f).exists())
                    .cloned()
                    .unwrap_or_else(|| default_font.clone());
                let fs = spec.font_size.unwrap_or((out_h / 12).max(18));
                let color = spec.color.clone().unwrap_or_else(|| "white".to_string());
                let (x, y) = if let (Some(fx), Some(fy)) = (spec.fx, spec.fy) {
                    (
                        format!("w*{:.4}-text_w/2", fx.clamp(0.0, 1.0)),
                        format!("h*{:.4}-text_h/2", fy.clamp(0.0, 1.0)),
                    )
                } else {
                    let y = match spec.position.as_deref().unwrap_or("bottom") {
                        "top" => format!("{}*0.06", out_h),
                        "center" => "(h-text_h)/2".to_string(),
                        _ => format!("h-text_h-{}*0.06", out_h),
                    };
                    ("(w-text_w)/2".to_string(), y)
                };
                // write text content to a temp file — robust against quoting
                let tf = std::env::temp_dir().join(format!("animo_ve_text_{job_tag}_{step}.txt"));
                let _ = std::fs::write(&tf, &spec.text);
                let end = spec.start + spec.duration.max(0.1);
                let lbl = next_lbl(step, total_steps);
                // text styling — outline / shadow / background box, all
                // optional; legacy titles keep their thin black outline
                let ow = spec.outline_w.unwrap_or(2.0).clamp(0.0, 20.0);
                let mut style = String::new();
                if ow > 0.01 {
                    let oc = spec.outline_color.clone().unwrap_or_else(|| "black".to_string());
                    style.push_str(&format!(":borderw={ow:.1}:bordercolor={oc}"));
                }
                if spec.shadow.unwrap_or(false) {
                    let sx = (fs as f64 * 0.04).round() as i32;
                    let sy = (fs as f64 * 0.05).round() as i32;
                    style.push_str(&format!(":shadowx={sx}:shadowy={sy}:shadowcolor=black@0.6"));
                }
                if spec.box_enabled.unwrap_or(false) {
                    let bc = spec.box_color.clone().unwrap_or_else(|| "black".to_string());
                    let alpha = (spec.box_alpha.unwrap_or(0.6).clamp(0.0, 1.0) * 255.0).round() as u32;
                    let pad = spec.box_pad.unwrap_or(12);
                    // if the color is 0xRRGGBB, extend to 0xRRGGBBAA; otherwise use @alpha
                    let colored = if bc.starts_with("0x") && bc.len() == 8 {
                        format!("{bc}{alpha:02x}")
                    } else {
                        format!("{bc}@{:.2}", alpha as f64 / 255.0)
                    };
                    style.push_str(&format!(":box=1:boxcolor={colored}:boxborderw={pad}"));
                }
                graph.push_str(&format!(
                    "[{cur_lbl}]drawtext=fontfile='{}':textfile='{}':fontsize={fs}:fontcolor={color}{style}:x={x}:y={y}:enable='between(t,{:.3},{:.3})'[{lbl}];",
                    esc_filter_path(&font),
                    esc_filter_path(&tf.to_string_lossy()),
                    spec.start, end
                ));
                cur_lbl = lbl;
                step += 1;
            }
        }
    }

    (graph, cur_lbl)
}

fn spawn_render(
    app: tauri::AppHandle,
    job_id: String,
    mut cmd: Command,
    total_duration: f64,
) {
    use tauri::async_runtime::spawn_blocking;
    spawn_blocking(move || {
        let child = match cmd.spawn() {
            Ok(c) => c,
            Err(e) => {
                emit_done(&app, &job_id, false, &format!("ffmpeg failed to launch: {e}"));
                return;
            }
        };
        let child = std::sync::Arc::new(Mutex::new(child));
        if let Ok(mut map) = jobs().lock() {
            map.insert(job_id.clone(), std::sync::Arc::clone(&child));
        }

        let stderr = match child.lock().ok().and_then(|mut c| c.stderr.take()) {
            Some(s) => s,
            None => {
                emit_done(&app, &job_id, false, "no ffmpeg stderr pipe");
                return;
            }
        };
        let reader = BufReader::new(stderr);
        let mut lines = reader.lines();
        let mut err_tail = String::new();
        loop {
            match lines.next() {
                Some(Ok(line)) => {
                    if err_tail.len() < 4000 {
                        err_tail.push_str(&line);
                        err_tail.push('\n');
                    }
                    if let Some(pos) = line.find("time=") {
                        let rest = &line[pos + 5..];
                        let end = rest.find(|c: char| !c.is_ascii_digit() && c != ':' && c != '.').unwrap_or(rest.len());
                        let secs = parse_timestamp(&rest[..end]);
                        if total_duration > 0.0 {
                            let pct = (secs / total_duration * 100.0).min(99.0);
                            emit_progress(&app, &job_id, pct, "rendering");
                        }
                    }
                }
                Some(Err(_)) => break,
                None => break,
            }
        }

        let status = child.lock().ok().and_then(|mut c| c.wait().ok());
        if let Ok(mut map) = jobs().lock() {
            map.remove(&job_id);
        }
        match status {
            Some(s) if s.success() => {
                emit_progress(&app, &job_id, 100.0, "done");
                emit_done(&app, &job_id, true, "render complete");
            }
            Some(s) => {
                let tail: String = err_tail.lines().rev().take(6).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");
                emit_done(&app, &job_id, false, &format!("ffmpeg exited {s}: {tail}"));
            }
            None => emit_done(&app, &job_id, false, "render cancelled"),
        }
    });
}

#[tauri::command]
pub fn ve_render_mp4(app: tauri::AppHandle, job: VeRenderJob) -> Result<String, String> {
    if job.clips.is_empty() {
        return Err("nothing to render — timeline is empty".into());
    }
    let ffmpeg = crate::resolve_binary(&app, "ffmpeg");
    let audio_states: Vec<bool> = job
        .clips
        .iter()
        .map(|c| probe_audio_quick(&ffmpeg, &c.path))
        .collect();

    let nv = job.clips.len();
    let lens: Vec<f64> = job.clips.iter().map(clip_len_of).collect();

    // video chain: normalize → join → overlays/text
    let mut graph = String::new();
    for (i, clip) in job.clips.iter().enumerate() {
        graph.push_str(&video_clip_graph(job.width, job.height, job.fps, i, clip, &format!(
            "scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,",
            w = job.width, h = job.height
        )));
    }
    let (join_g, video_len) = join_video(&job.clips, &lens, job.fps, "vcat");
    graph.push_str(&join_g);

    let job_id = format!("render-{}", JOB_SEQ.fetch_add(1, AtomicOrdering::SeqCst) + 1);
    let first_image_input = nv + job.audio.len();
    let first_overlay_input = first_image_input + job.images.len();
    let (pip_g, vpip) = build_pip_graph("vcat", &job.overlays, first_overlay_input, job.fps, job.width);
    graph.push_str(&pip_g);
    let (overlay_g, vout) = build_overlay_graph(&vpip, &job.images, &job.texts, first_image_input, job.width, job.height, &job_id);
    graph.push_str(&overlay_g);

    // audio chain
    let mut aout = String::new();
    if job.include_audio {
        let (audio_g, albl) = build_audio_graph(&job.clips, &lens, &job.audio, &audio_states, job.fps, nv);
        graph.push_str(&audio_g);
        aout = albl;
    }

    // total duration — tracks may extend past the video track
    let mut total = video_len;
    for a in &job.audio {
        total = total.max(a.start + (a.trim_out - a.trim_in).max(0.0));
    }
    for t in &job.texts {
        total = total.max(t.start + t.duration);
    }
    for im in &job.images {
        total = total.max(im.start + im.duration);
    }
    for ov in &job.overlays {
        total = total.max(ov.start + (ov.trim_out - ov.trim_in).max(0.0));
    }

    let mut cmd = Command::new(&ffmpeg);
    cmd.args(["-nostdin", "-hide_banner", "-y"]);
    for clip in &job.clips {
        cmd.args(["-i", &clip.path]);
    }
    for a in &job.audio {
        cmd.args(["-i", &a.path]);
    }
    for im in &job.images {
        cmd.args(["-i", &im.path]);
    }
    for ov in &job.overlays {
        cmd.args(["-i", &ov.path]);
    }
    cmd.args(["-filter_complex", &graph, "-map", &format!("[{vout}]")]);
    if job.include_audio {
        cmd.args(["-map", &format!("[{aout}]")]);
    }
    cmd.args([
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", &job.crf.to_string(),
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
    ]);
    if job.include_audio {
        cmd.args(["-c:a", "aac", "-b:a", "192k"]);
    }
    cmd.arg(&job.output_path)
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    apply_no_window(&mut cmd);

    emit_progress(&app, &job_id, 0.0, "starting");
    spawn_render(app, job_id.clone(), cmd, total);
    Ok(job_id)
}

#[tauri::command]
pub fn ve_render_gif(app: tauri::AppHandle, job: VeGifJob) -> Result<String, String> {
    if job.clips.is_empty() {
        return Err("nothing to render — timeline is empty".into());
    }
    let ffmpeg = crate::resolve_binary(&app, "ffmpeg");
    let nv = job.clips.len();
    let lens: Vec<f64> = job.clips.iter().map(clip_len_of).collect();

    let mut graph = String::new();
    for (i, clip) in job.clips.iter().enumerate() {
        graph.push_str(&video_clip_graph(job.width, 0, job.fps, i, clip, &format!(
            "scale={w}:-2:flags=lanczos,setsar=1,",
            w = job.width
        )));
    }
    let (join_g, video_len) = join_video(&job.clips, &lens, job.fps, "vcat");
    graph.push_str(&join_g);

    let job_id = format!("gif-{}", JOB_SEQ.fetch_add(1, AtomicOrdering::SeqCst) + 1);
    let first_overlay_input = nv + job.images.len();
    let (pip_g, vpip) = build_pip_graph("vcat", &job.overlays, first_overlay_input, job.fps, job.width);
    graph.push_str(&pip_g);
    let (overlay_g, vout) = build_overlay_graph(&vpip, &job.images, &job.texts, nv, job.width, job.width * 9 / 16, &job_id);
    graph.push_str(&overlay_g);

    // playback-style transforms apply to the finished composite so overlays
    // and titles follow the same motion — speed resamples timestamps, then
    // the fps filter re-quantizes; reverse buffers frames (fine at gif sizes)
    let speed = job.speed.unwrap_or(1.0).clamp(0.25, 4.0);
    let mut tail = String::new();
    let mut vin = vout.clone();
    if (speed - 1.0).abs() > 0.001 {
        tail.push_str(&format!("[{vin}]setpts=PTS/{speed:.4},fps={}[vsp];", job.fps));
        vin = "vsp".into();
    }
    let direction = job.direction.clone().unwrap_or_else(|| {
        if job.reverse.unwrap_or(false) { "reverse".into() } else { "forward".into() }
    });
    let mut out_len_mult = 1.0;
    match direction.as_str() {
        "reverse" => {
            tail.push_str(&format!("[{vin}]reverse[vrev];"));
            vin = "vrev".into();
        }
        "boomerang" => {
            // forward pass, then a reversed copy stitched on — one seamless
            // back-and-forth loop. frame-accurate concat, no re-encode.
            tail.push_str(&format!(
                "[{vin}]split[bd0][bd1];[bd1]reverse[bdr];[bd0][bdr]concat=n=2:v=1:a=0[vboom];"
            ));
            vin = "vboom".into();
            out_len_mult = 2.0;
        }
        _ => {}
    }
    graph.push_str(&tail);
    graph.push_str(&format!(
        "[{vin}]split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer[gout]"
    ));

    let mut total = video_len;
    for t in &job.texts {
        total = total.max(t.start + t.duration);
    }
    for im in &job.images {
        total = total.max(im.start + im.duration);
    }
    total = total / speed * out_len_mult; // progress tracking follows the output duration

    let loop_arg = job.loop_mode.unwrap_or(0).to_string();
    let mut cmd = Command::new(&ffmpeg);
    cmd.args(["-nostdin", "-hide_banner", "-y"]);
    for clip in &job.clips {
        cmd.args(["-i", &clip.path]);
    }
    for im in &job.images {
        cmd.args(["-i", &im.path]);
    }
    for ov in &job.overlays {
        cmd.args(["-i", &ov.path]);
    }
    cmd.args(["-filter_complex", &graph, "-map", "[gout]", "-loop", &loop_arg])
        .arg(&job.output_path)
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    apply_no_window(&mut cmd);

    emit_progress(&app, &job_id, 0.0, "starting");
    spawn_render(app, job_id.clone(), cmd, total);
    Ok(job_id)
}

#[tauri::command]
pub fn ve_cancel_job(job_id: String) {
    if let Ok(mut map) = jobs().lock() {
        if let Some(child) = map.remove(&job_id) {
            if let Ok(mut c) = child.lock() {
                let _ = c.kill();
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Waveform — PNG rendering of an audio file for the timeline's audio track
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn ve_waveform(app: tauri::AppHandle, path: String, width: u32, height: u32) -> tauri::ipc::Response {
    let ffmpeg = crate::resolve_binary(&app, "ffmpeg");
    let w = width.clamp(64, 4096);
    let h = height.clamp(16, 512);
    let mut cmd = Command::new(&ffmpeg);
    cmd.args([
        "-nostdin",
        "-hide_banner",
        "-loglevel", "error",
        "-i", &path,
        "-filter_complex", &format!("[0:a]showwavespic=s={w}x{h}:colors=0x8b5cf6"),
        "-frames:v", "1",
        "-f", "image2pipe",
        "-vcodec", "png",
        "-",
    ])
    .stdout(Stdio::piped())
    .stderr(Stdio::null());
    apply_no_window(&mut cmd);
    match cmd.output() {
        Ok(o) if !o.stdout.is_empty() => tauri::ipc::Response::new(o.stdout),
        _ => tauri::ipc::Response::new(Vec::new()),
    }
}

// ---------------------------------------------------------------------------
// Font inventory — system fonts the user can pick for titles
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct VeFont {
    pub name: String,
    pub path: String,
}

#[tauri::command]
pub fn ve_list_fonts() -> Vec<VeFont> {
    let mut dirs: Vec<PathBuf> = Vec::new();
    if cfg!(target_os = "macos") {
        dirs.push(PathBuf::from("/System/Library/Fonts"));
        dirs.push(PathBuf::from("/System/Library/Fonts/Supplemental"));
        dirs.push(PathBuf::from("/Library/Fonts"));
        if let Some(home) = dirs_next_home() {
            dirs.push(home.join("Library/Fonts"));
        }
    } else if cfg!(target_os = "windows") {
        dirs.push(PathBuf::from("C:/Windows/Fonts"));
        if let Some(home) = dirs_next_home() {
            dirs.push(home.join("AppData/Local/Microsoft/Windows/Fonts"));
        }
    } else {
        dirs.push(PathBuf::from("/usr/share/fonts"));
        dirs.push(PathBuf::from("/usr/local/share/fonts"));
        if let Some(home) = dirs_next_home() {
            dirs.push(home.join(".fonts"));
            dirs.push(home.join(".local/share/fonts"));
        }
    }

    let mut out: Vec<VeFont> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for dir in dirs {
        scan_font_dir(&dir, 2, &mut out, &mut seen);
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

fn dirs_next_home() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("USERPROFILE").map(PathBuf::from))
}

fn scan_font_dir(
    dir: &PathBuf,
    depth: u32,
    out: &mut Vec<VeFont>,
    seen: &mut std::collections::HashSet<String>,
) {
    if depth == 0 {
        return;
    }
    let entries = match std::fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            scan_font_dir(&path, depth - 1, out, seen);
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();
        if !matches!(ext.as_str(), "ttf" | "otf" | "ttc") {
            continue;
        }
        let stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Font")
            .to_string();
        let key = stem.to_lowercase();
        if seen.insert(key) {
            out.push(VeFont {
                name: stem,
                path: path.to_string_lossy().to_string(),
            });
        }
    }
}
