import { open } from "@tauri-apps/plugin-dialog";
import { readFile } from "@tauri-apps/plugin-fs";

export async function pickMediaFile(): Promise<
  { path: string; type: "image" | "video" } | null
> {
  try {
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: "Media",
          extensions: ["mp4", "mov", "webm", "png", "jpg", "jpeg", "svg", "webp"],
        },
      ],
    });
    if (!selected || typeof selected !== "string") return null;

    const ext = selected.split(".").pop()?.toLowerCase();
    const isVideo = ["mp4", "mov", "webm"].includes(ext || "");

    return { path: selected, type: isVideo ? "video" : "image" };
  } catch {
    return null;
  }
}

export async function pickImageFile(): Promise<{ path: string; dataUrl: string } | null> {
  try {
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: "Images",
          extensions: ["png", "jpg", "jpeg", "svg", "webp"],
        },
      ],
    });
    if (!selected || typeof selected !== "string") return null;

    const ext = selected.split(".").pop()?.toLowerCase();
    const bytes = await readFile(selected);
    const mime = `image/${ext === "svg" ? "svg+xml" : ext || "png"}`;
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(new Blob([bytes], { type: mime }));
    });

    return { path: selected, dataUrl };
  } catch {
    return null;
  }
}
