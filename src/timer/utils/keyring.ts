import { invoke } from "@tauri-apps/api/core";

export async function setBibleApiKey(key: string): Promise<void> {
  await invoke("set_bible_api_key", { key });
}

export async function getBibleApiKey(): Promise<string | null> {
  return await invoke("get_bible_api_key");
}

export async function deleteBibleApiKey(): Promise<void> {
  await invoke("delete_bible_api_key");
}
