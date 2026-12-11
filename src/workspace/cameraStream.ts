// Shared camera acquisition. A physical camera dislikes being opened several
// times — and some refuse entirely — so within each window everyone who needs
// the same device shares ONE MediaStream: the same stream object can feed any
// number of video elements. Refcounted; the real acquisition ends only when
// the last consumer lets go.
const cache = new Map<string, { stream: MediaStream; refs: number }>();
const pending = new Map<string, Promise<MediaStream>>();

export function acquireCamera(deviceId: string): Promise<MediaStream> {
  const existing = cache.get(deviceId);
  if (existing && existing.stream.active) {
    existing.refs++;
    return Promise.resolve(existing.stream);
  }
  const inflight = pending.get(deviceId);
  if (inflight) {
    return inflight.then((stream) => {
      const entry = cache.get(deviceId);
      if (entry) entry.refs++;
      return stream;
    });
  }
  const promise = navigator.mediaDevices
    .getUserMedia({ video: { deviceId: { exact: deviceId } }, audio: false })
    .then((stream) => {
      cache.set(deviceId, { stream, refs: 1 });
      pending.delete(deviceId);
      return stream;
    });
  pending.set(deviceId, promise);
  promise.catch(() => pending.delete(deviceId));
  return promise;
}

export function releaseCamera(deviceId: string): void {
  const entry = cache.get(deviceId);
  if (!entry) return;
  entry.refs--;
  if (entry.refs <= 0) {
    entry.stream.getTracks().forEach((t) => t.stop());
    cache.delete(deviceId);
  }
}
