export const NEW_SONG_SONG_COUNT = 484;
export const NEW_SONG_APPENDIX_COUNT = 57;
export const NEW_SONG_LABEL = "New Song";

export function isValidNewSongNumber(number: number, isAppendix: boolean): boolean {
  if (isNaN(number) || number < 1) return false;
  return isAppendix ? number <= NEW_SONG_APPENDIX_COUNT : number <= NEW_SONG_SONG_COUNT;
}

export function formatSongNumber(number: number, isAppendix: boolean): string {
  if (isAppendix) return `Appx ${number}`;
  return String(number);
}

export function getSongDisplayLabel(
  book: "new-song",
  number: number,
  isAppendix: boolean,
): string {
  const label = book === "new-song" ? NEW_SONG_LABEL : String(book);
  return `${label}\n${formatSongNumber(number, isAppendix)}`;
}
