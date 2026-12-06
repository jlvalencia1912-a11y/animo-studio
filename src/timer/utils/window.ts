import { emitTo } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  availableMonitors,
  currentMonitor,
  PhysicalPosition,
  PhysicalSize,
  type Monitor,
} from "@tauri-apps/api/window";

const PRESENTATION_LABEL = "presentation";

export async function getMonitors(): Promise<{ name: string; id: string }[]> {
  try {
    const monitors = await availableMonitors();
    const current = await currentMonitor();
    return monitors.map((m, i) => ({
      name: m.name || (m === current ? "Built-in / Primary" : `Monitor ${i + 1}`),
      id: String(i),
    }));
  } catch {
    return [{ name: "Primary", id: "primary" }];
  }
}

export async function isPresentationWindowOpen(): Promise<boolean> {
  try {
    const win = await WebviewWindow.getByLabel(PRESENTATION_LABEL);
    return win !== null;
  } catch {
    return false;
  }
}

export async function openPresentationWindow(): Promise<WebviewWindow | null> {
  try {
    const existing = await WebviewWindow.getByLabel(PRESENTATION_LABEL);
    if (existing) {
      try {
        await existing.close();
      } catch {
        // ignore
      }
      // give Tauri a moment to fully release the label
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    console.log("Creating presentation window...");
    const win = new WebviewWindow(PRESENTATION_LABEL, {
      url: new URL("?presentation=true", window.location.href).toString(),
      title: "Animo Studio – Presentation",
      width: 960,
      height: 540,
      minWidth: 640,
      minHeight: 360,
      fullscreen: false,
      decorations: false,
      resizable: true,
      alwaysOnTop: true,
      skipTaskbar: false,
      visible: false,
      center: true,
    });

    await Promise.race([
      new Promise<void>((resolve, reject) => {
        win.once("tauri://created", async () => {
          console.log("Presentation window created");
          try {
            await win.unminimize();
            await win.show();
            await win.setFocus();
          } catch (err) {
            reject(err);
            return;
          }
          resolve();
        });
        win.once("tauri://error", (e) => {
          console.error("Presentation window error payload:", e.payload);
          reject(new Error(String(e.payload)));
        });
      }),
      new Promise<void>((_, reject) =>
        setTimeout(() => reject(new Error("Timed out waiting for presentation window")), 6000),
      ),
    ]);

    return win;
  } catch (err) {
    console.error("Failed to open presentation window", err);
    throw err;
  }
}

export async function closePresentationWindow(): Promise<void> {
  try {
    const win = await WebviewWindow.getByLabel(PRESENTATION_LABEL);
    if (win) await win.close();
  } catch {
    // ignore
  }
}

async function setFullscreenState(win: WebviewWindow, fullscreen: boolean) {
  await emitTo(PRESENTATION_LABEL, "animotimer:fullscreen", fullscreen).catch(() => {});
  if (fullscreen) {
    await win.setDecorations(false);
    await win.setFullscreen(true);
    await win.setDecorations(false);
    setTimeout(() => win.setDecorations(false).catch(() => {}), 150);
  } else {
    await win.setFullscreen(false);
    await win.setDecorations(false);
    await win.setResizable(true);
  }
}

export async function togglePresentationFullscreen(): Promise<boolean> {
  try {
    const win = await WebviewWindow.getByLabel(PRESENTATION_LABEL);
    if (!win) return false;
    const fullscreen = !(await win.isFullscreen());
    await setFullscreenState(win, fullscreen);
    return fullscreen;
  } catch {
    return false;
  }
}

export async function setPresentationFullscreen(fullscreen: boolean): Promise<void> {
  try {
    const win = await WebviewWindow.getByLabel(PRESENTATION_LABEL);
    if (!win) return;
    await setFullscreenState(win, fullscreen);
  } catch {
    // ignore
  }
}

export async function movePresentationToNextMonitor(): Promise<void> {
  try {
    const win = await WebviewWindow.getByLabel(PRESENTATION_LABEL);
    if (!win) return;

    const monitors = await availableMonitors();
    if (!monitors.length) return;

    const position = await win.outerPosition();
    const currentIndex = monitors.findIndex((m) => {
      const scale = m.scaleFactor || 1;
      const x = m.position.x / scale;
      const y = m.position.y / scale;
      const w = m.size.width / scale;
      const h = m.size.height / scale;
      return (
        position.x >= x &&
        position.x < x + w &&
        position.y >= y &&
        position.y < y + h
      );
    });
    const nextIndex = (currentIndex + 1) % monitors.length;
    const next = monitors[nextIndex];

    const scaleFactor = next.scaleFactor || 1;
    const x = next.position.x / scaleFactor;
    const y = next.position.y / scaleFactor;

    await win.setFullscreen(false);
    await win.setDecorations(false);
    await win.setPosition(new PhysicalPosition(x, y));
    await win.setSize(
      new PhysicalSize(next.size.width / scaleFactor, next.size.height / scaleFactor),
    );
    await win.maximize();
  } catch (err) {
    console.error("Failed to move presentation window", err);
  }
}

export function getMonitorList(): Promise<Monitor[]> {
  return availableMonitors().catch(() => []);
}
