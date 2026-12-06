import items from "./backgrounds.json";

export const BACKGROUND_CATEGORIES = [
  "All",
  "Favorites",
  "Recent",
  "Classic",
  "Royal",
  "Scripture",
  "Blue",
  "Gold",
  "Brown",
  "Green",
  "Space",
  "Minimal",
  "Imported",
] as const;

export type BackgroundCategory = (typeof BACKGROUND_CATEGORIES)[number];

export interface PresetBackground {
  id: string;
  name: string;
  category: Exclude<BackgroundCategory, "All" | "Favorites" | "Recent">;
  thumbnail: string;
  image: string;
  favorite: boolean;
  sortOrder: number;
}

export const PRESET_BACKGROUNDS = [...items].sort((a, b) => a.sortOrder - b.sortOrder) as PresetBackground[];

export function getPresetBackground(id?: string) {
  return PRESET_BACKGROUNDS.find((background) => background.id === id);
}
