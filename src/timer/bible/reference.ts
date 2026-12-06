export const BIBLE_BOOKS = [
  "Genesis",
  "Exodus",
  "Leviticus",
  "Numbers",
  "Deuteronomy",
  "Joshua",
  "Judges",
  "Ruth",
  "1 Samuel",
  "2 Samuel",
  "1 Kings",
  "2 Kings",
  "1 Chronicles",
  "2 Chronicles",
  "Ezra",
  "Nehemiah",
  "Esther",
  "Job",
  "Psalms",
  "Proverbs",
  "Ecclesiastes",
  "Song of Solomon",
  "Isaiah",
  "Jeremiah",
  "Lamentations",
  "Ezekiel",
  "Daniel",
  "Hosea",
  "Joel",
  "Amos",
  "Obadiah",
  "Jonah",
  "Micah",
  "Nahum",
  "Habakkuk",
  "Zephaniah",
  "Haggai",
  "Zechariah",
  "Malachi",
  "Matthew",
  "Mark",
  "Luke",
  "John",
  "Acts",
  "Romans",
  "1 Corinthians",
  "2 Corinthians",
  "Galatians",
  "Ephesians",
  "Philippians",
  "Colossians",
  "1 Thessalonians",
  "2 Thessalonians",
  "1 Timothy",
  "2 Timothy",
  "Titus",
  "Philemon",
  "Hebrews",
  "James",
  "1 Peter",
  "2 Peter",
  "1 John",
  "2 John",
  "3 John",
  "Jude",
  "Revelation",
];

export interface ReferenceParts {
  book: string;
  chapter: number;
  verses: string;
}

export function parseReference(reference: string): ReferenceParts | null {
  const trimmed = reference.trim();
  if (!trimmed) return null;

  // Match "Book chapter" or "Book chapter:verses" where verses may be a single number or a range
  const match = trimmed.match(/^(.*?)\s+(\d+)(?::(\d+(?:\s*[-–—]\s*\d+)?))?$/);
  if (!match) return null;
  const book = match[1].trim();
  if (!BIBLE_BOOKS.includes(book)) return null;
  const chapter = parseInt(match[2], 10);
  const verses = match[3] ? match[3].replace(/\s+/g, "").replace(/[–—]/g, "-") : "";
  return { book, chapter, verses };
}

export function buildReference({ book, chapter, verses }: ReferenceParts): string {
  if (!book || !chapter) return "";
  const v = verses.trim();
  if (v) return `${book} ${chapter}:${v}`;
  return `${book} ${chapter}`;
}

export function validateBibleReference(reference: string): boolean {
  if (!reference.trim()) return false;
  const pattern = /^[A-Za-z0-9\s]+\s+\d+(?::\d+)?(?:\s*[-–—]\s*\d+)?$/;
  return pattern.test(reference.trim());
}

export function getLoadedVerseRange(reference: string): { start: number; end: number } | null {
  const parsed = parseReference(reference);
  if (!parsed) return null;
  if (!parsed.verses) return null;
  const parts = parsed.verses.split("-").map((v) => parseInt(v, 10));
  const start = parts[0];
  if (isNaN(start)) return null;
  const end = parts[1];
  return { start, end: isNaN(end) ? start : end };
}

export function getVerseRange(reference: string): { start: number; end: number } | null {
  return getLoadedVerseRange(reference);
}

export function toApiBiblePassageId(reference: string): string | null {
  const parsed = parseReference(reference);
  if (!parsed) return null;
  const bookAbbreviation = bookToApiBibleAbbreviation(parsed.book);
  if (!bookAbbreviation) return null;
  if (!parsed.verses) return `${bookAbbreviation}.${parsed.chapter}`;
  return `${bookAbbreviation}.${parsed.chapter}.${parsed.verses}`;
}

const BOOK_ABBREVIATIONS: Record<string, string> = {
  Genesis: "GEN", Exodus: "EXO", Leviticus: "LEV", Numbers: "NUM", Deuteronomy: "DEU",
  Joshua: "JOS", Judges: "JDG", Ruth: "RUT", "1 Samuel": "1SA", "2 Samuel": "2SA",
  "1 Kings": "1KI", "2 Kings": "2KI", "1 Chronicles": "1CH", "2 Chronicles": "2CH",
  Ezra: "EZR", Nehemiah: "NEH", Esther: "EST", Job: "JOB", Psalms: "PSA", Proverbs: "PRO",
  Ecclesiastes: "ECC", "Song of Solomon": "SNG", Isaiah: "ISA", Jeremiah: "JER",
  Lamentations: "LAM", Ezekiel: "EZK", Daniel: "DAN", Hosea: "HOS", Joel: "JOL", Amos: "AMO",
  Obadiah: "OBA", Jonah: "JON", Micah: "MIC", Nahum: "NAM", Habakkuk: "HAB", Zephaniah: "ZEP",
  Haggai: "HAG", Zechariah: "ZEC", Malachi: "MAL", Matthew: "MAT", Mark: "MRK", Luke: "LUK",
  John: "JHN", Acts: "ACT", Romans: "ROM", "1 Corinthians": "1CO", "2 Corinthians": "2CO",
  Galatians: "GAL", Ephesians: "EPH", Philippians: "PHP", Colossians: "COL",
  "1 Thessalonians": "1TH", "2 Thessalonians": "2TH", "1 Timothy": "1TI", "2 Timothy": "2TI",
  Titus: "TIT", Philemon: "PHM", Hebrews: "HEB", James: "JAS", "1 Peter": "1PE", "2 Peter": "2PE",
  "1 John": "1JN", "2 John": "2JN", "3 John": "3JN", Jude: "JUD", Revelation: "REV",
};

function bookToApiBibleAbbreviation(book: string): string | null {
  return BOOK_ABBREVIATIONS[book] || null;
}
