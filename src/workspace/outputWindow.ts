// Management of the audience output window — adapted from the timer's
// presentation-window logic, but a distinct label/param so the two systems
// never fight over the same window.
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  availableMonitors,
  PhysicalPosition,
  PhysicalSize,
} from "@tauri-apps/api/window";

const AUDIENCE_LABEL = "audience";

export async function isAudienceWindowOpen(): Promise<boolean> {
  try {
    return (await WebviewWindow.getByLabel(AUDIENCE_LABEL)) !== null;
  } catch {
    return false;
  }
}

/** Open the audience window only if it isn't already open — used when
 *  content is sent live from outside the workspace (Songs module), so the
 *  output appears instead of silently updating an invisible state. */
export async function ensureAudienceWindow(): Promise<void> {
  try {
    const existing = await WebviewWindow.getByLabel(AUDIENCE_LABEL);
    if (existing) return;
  } catch {
    // fall through and open
  }
  await openAudienceWindow().catch(() => {});
}

export async function openAudienceWindow(): Promise<WebviewWindow | null> {
  try {
    const existing = await WebviewWindow.getByLabel(AUDIENCE_LABEL);
    if (existing) {
      try {
        await existing.close();
      } catch {
        // ignore
      }
      await new Promise((r) => setTimeout(r, 300));
    }

    const win = new WebviewWindow(AUDIENCE_LABEL, {
      url: new URL("?output=true", window.location.href).toString(),
      title: "Animo Studio – Audience",
      width: 960,
      height: 540,
      minWidth: 640,
      minHeight: 360,
      fullscreen: false,
      maximized: false,
      decorations: true,
      resizable: true,
      alwaysOnTop: false,
      skipTaskbar: false,
      visible: false,
      center: true,
    });

    await Promise.race([
      new Promise<void>((resolve, reject) => {
        win.once("tauri://created", async () => {
          try {
            await win.unminimize();
            await win.setFullscreen(false);
            await win.show();
          } catch (err) {
            reject(err);
            return;
          }
          resolve();
        });
        win.once("tauri://error", (e) => {
          reject(new Error(String(e.payload)));
        });
      }),
      new Promise<void>((_, reject) =>
        setTimeout(() => reject(new Error("Timed out waiting for audience window")), 6000),
      ),
    ]);

    return win;
  } catch (err) {
    console.error("Failed to open audience window", err);
    throw err;
  }
}

export async function closeAudienceWindow(): Promise<void> {
  try {
    const win = await WebviewWindow.getByLabel(AUDIENCE_LABEL);
    if (win) await win.close();
  } catch {
    // ignore
  }
}

export async function toggleAudienceFullscreen(): Promise<boolean> {
  try {
    const win = await WebviewWindow.getByLabel(AUDIENCE_LABEL);
    if (!win) return false;
    const fullscreen = !(await win.isFullscreen());
    await win.setFullscreen(fullscreen);
    return fullscreen;
  } catch {
    return false;
  }
}

export async function setAudienceFullscreen(fullscreen: boolean): Promise<void> {
  try {
    const win = await WebviewWindow.getByLabel(AUDIENCE_LABEL);
    if (!win) return;
    await win.setFullscreen(fullscreen);
  } catch {
    // ignore
  }
}

/** Move the audience window to the next monitor and maximize it there. */
export async function moveAudienceToNextMonitor(): Promise<void> {
  try {
    const win = await WebviewWindow.getByLabel(AUDIENCE_LABEL);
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
      return position.x >= x && position.x < x + w && position.y >= y && position.y < y + h;
    });
    const next = monitors[(currentIndex + 1) % monitors.length];
    const scaleFactor = next.scaleFactor || 1;

    await win.setFullscreen(false);
    await win.setPosition(new PhysicalPosition(next.position.x / scaleFactor, next.position.y / scaleFactor));
    await win.setSize(
      new PhysicalSize(next.size.width / scaleFactor, next.size.height / scaleFactor),
    );
    await win.maximize();
  } catch (err) {
    console.error("Failed to move audience window", err);
  }
}

const STAGE_LABEL = "stage";

export async function isStageWindowOpen(): Promise<boolean> {
  try {
    return (await WebviewWindow.getByLabel(STAGE_LABEL)) !== null;
  } catch {
    return false;
  }
}

/** Open (or focus) the stage display window. Unlike the audience output it
 *  is a normal decorated window — the operator moves and resizes it like
 *  any other app window. */
export async function openStageWindow(): Promise<WebviewWindow | null> {
  try {
    const existing = await WebviewWindow.getByLabel(STAGE_LABEL);
    if (existing) {
      await existing.setFocus().catch(() => {});
      return existing;
    }
    const win = new WebviewWindow(STAGE_LABEL, {
      url: new URL("?stage=true", window.location.href).toString(),
      title: "Animo Studio – Stage",
      width: 1100,
      height: 700,
      minWidth: 640,
      minHeight: 420,
      fullscreen: false,
      decorations: true,
      resizable: true,
      visible: true,
      center: true,
    });
    return win;
  } catch (err) {
    console.error("Failed to open stage window", err);
    return null;
  }
}

export async function closeStageWindow(): Promise<void> {
  try {
    const win = await WebviewWindow.getByLabel(STAGE_LABEL);
    if (win) await win.close();
  } catch {
    // ignore
  }
}


const ZOOM_LABEL = "zoom";

/** Open the Zoom output window if it isn't already open. */
export async function ensureZoomWindow(): Promise<void> {
  try {
    const existing = await WebviewWindow.getByLabel(ZOOM_LABEL);
    if (existing) return;
  } catch {
    // fall through and open
  }
  await openZoomWindow().catch(() => {});
}

export async function isZoomWindowOpen(): Promise<boolean> {
  try {
    return (await WebviewWindow.getByLabel(ZOOM_LABEL)) !== null;
  } catch {
    return false;
  }
}

/** The Zoom output window — deliberately ordinary-looking (decorated,
 *  resizable, a normal window in every way) because its whole job in this
 *  stage is to be a clean capture target: Zoom's window sharing picks it up
 *  by title, and nothing about it may look or behave specially. When the
 *  native virtual camera lands, this same composition feeds it instead. */
export async function openZoomWindow(): Promise<WebviewWindow | null> {
  try {
    const existing = await WebviewWindow.getByLabel(ZOOM_LABEL);
    if (existing) {
      try {
        await existing.close();
      } catch {
        // ignore
      }
      await new Promise((r) => setTimeout(r, 300));
    }

    const win = new WebviewWindow(ZOOM_LABEL, {
      url: new URL("?zoom=true", window.location.href).toString(),
      title: "Animo Studio – Zoom Output",
      width: 1280,
      height: 720,
      minWidth: 640,
      minHeight: 360,
      fullscreen: false,
      maximized: false,
      decorations: false,
      resizable: true,
      alwaysOnTop: false,
      skipTaskbar: false,
      visible: false,
      center: true,
    });

    await Promise.race([
      new Promise<void>((resolve, reject) => {
        win.once("tauri://created", async () => {
          try {
            await win.unminimize();
            await win.show();
          } catch (err) {
            reject(err);
            return;
          }
          resolve();
        });
        win.once("tauri://error", (e) => {
          reject(new Error(String(e.payload)));
        });
      }),
      new Promise<void>((_, reject) =>
        setTimeout(() => reject(new Error("zoom window creation timed out")), 10000),
      ),
    ]);
    return win;
  } catch {
    return null;
  }
}

export async function closeZoomWindow(): Promise<void> {
  try {
    const existing = await WebviewWindow.getByLabel(ZOOM_LABEL);
    if (existing) await existing.close();
  } catch {
    // already gone
  }
}
