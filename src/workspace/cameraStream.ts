// Shared camera acquisition. Hardware facts measured on real devices:
// FaceTime-style built-ins are effectively SINGLE-CONSUMER — a second
// opener fails outright — so every consumer in a window must share one
// stream. And overlapping getUserMedia calls (the camera dock opening all
// devices at once) make flakier devices fail each other, so acquisitions
// are SERIALIZED: one at a time, never concurrent.
//
// Refcounting is timing-proof: consumers are counted at acquire-call time,
// not at promise resolution, so React StrictMode's mount/unmount doublet
// can no longer lose a release or leak a stream.
interface DeviceState {
  refs: number;
  stream: MediaStream | null;
  promise: Promise<MediaStream> | null;
  stopWhenReady: boolean;
}

const devices = new Map<string, DeviceState>();

// Global acquisition queue — only one getUserMedia in flight at a time.
let queue: Promise<unknown> = Promise.resolve();

function openDevice(deviceId: string): Promise<MediaStream> {
  const open = () =>
    navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: deviceId } },
      audio: false,
    });
  // Lazy — the open must not start until its turn in the queue arrives.
  const withTimeout = (p: Promise<MediaStream>) =>
    // HARD TIMEOUT — the critical un-jam. Continuity/Desk-View devices can
    // leave getUserMedia hanging forever: never resolving, never rejecting.
    // Because acquisitions are serialized, one hung device otherwise freezes
    // every camera behind it in the queue — the "everything says Connecting"
    // failure. Six seconds is generous for a healthy device and fatal for a
    // hung one, releasing the queue for everyone else.
    Promise.race([
      p,
      new Promise<MediaStream>((_, reject) =>
        setTimeout(() => reject(new Error("camera acquisition timed out")), 6000),
      ),
    ]);
  const run = () =>
    withTimeout(open()).catch((firstError) =>
      // One retry after a beat — wireless continuity devices sometimes
      // refuse a first attempt while warming up their radios.
      new Promise<MediaStream>((resolve, reject) =>
        setTimeout(() => withTimeout(open()).then(resolve, reject), 1200),
      ).catch(() => {
        throw firstError;
      }),
    );
  const result = queue.then(run, run);
  // The chain continues even when this attempt fails — one bad device must
  // never jam the queue for the others.
  queue = result.catch(() => {});
  return result;
}

function stateFor(deviceId: string): DeviceState {
  let s = devices.get(deviceId);
  if (!s) {
    s = { refs: 0, stream: null, promise: null, stopWhenReady: false };
    devices.set(deviceId, s);
  }
  return s;
}

export function acquireCamera(deviceId: string): Promise<MediaStream> {
  const s = stateFor(deviceId);
  s.refs++;
  // A consumer arriving after a release-mid-flight cancels the teardown.
  if (s.refs > 0) s.stopWhenReady = false;
  if (s.stream && s.stream.active) return Promise.resolve(s.stream);
  if (!s.promise) {
    s.promise = openDevice(deviceId)
      .then((stream) => {
        if (s.stopWhenReady || s.refs <= 0) {
          stream.getTracks().forEach((t) => t.stop());
          throw new Error("acquisition superseded");
        }
        s.stream = stream;
        return stream;
      })
      .finally(() => {
        s.promise = null;
      });
  }
  return s.promise;
}

export function releaseCamera(deviceId: string): void {
  const s = devices.get(deviceId);
  if (!s) return;
  s.refs--;
  if (s.refs > 0) return;
  if (s.stream) {
    s.stream.getTracks().forEach((t) => t.stop());
    s.stream = null;
  } else if (s.promise) {
    // Acquisition still in flight — stop it the moment it lands.
    s.stopWhenReady = true;
  }
}
