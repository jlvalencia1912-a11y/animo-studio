// ProPresenter 7 (.pro) import — reverse-engineered protobuf parser.
//
// A .pro file is a protobuf document: cue groups ("Title", "Verse 1", …)
// reference slide UUIDs in presentation order; each slide's text elements
// are RTF streams. There is no published schema, so the wire format is
// decoded generically and slides are recovered structurally:
//   1. read cue groups in order → ordered slide UUID list with group labels
//   2. find each UUID's definition site in the file (its LAST occurrence)
//   3. split the file at those positions — each region is one slide
//   4. extract text from each RTF stream in the region
// Per-slide badge furniture ("Appendix" / "New Song" caption text) is part
// of the source software's own badge artwork and is filtered out — Animo
// Studio renders its own number badge.

export interface ProSlide {
  group: string;
  /** Text elements in display order; badge furniture already removed. */
  lines: string[];
}

export interface ProSong {
  title: string;
  slides: ProSlide[];
}

interface Field {
  field: number;
  wire: number;
  varint?: number;
  blob?: Uint8Array;
}

function decodeFields(buf: Uint8Array): Field[] {
  const out: Field[] = [];
  let pos = 0;
  while (pos < buf.length) {
    let key = 0;
    let shift = 0;
    let b = 0;
    do {
      if (pos >= buf.length) return out;
      b = buf[pos++];
      key |= (b & 0x7f) << shift;
      shift += 7;
    } while (b & 0x80 && shift < 70);
    const field = key >>> 3;
    const wire = key & 7;
    if (wire === 0) {
      let v = 0;
      shift = 0;
      do {
        if (pos >= buf.length) return out;
        b = buf[pos++];
        v |= (b & 0x7f) << shift;
        shift += 7;
      } while (b & 0x80);
      out.push({ field, wire, varint: v });
    } else if (wire === 2) {
      let ln = 0;
      shift = 0;
      do {
        if (pos >= buf.length) return out;
        b = buf[pos++];
        ln |= (b & 0x7f) << shift;
        shift += 7;
      } while (b & 0x80);
      out.push({ field, wire, blob: buf.slice(pos, pos + ln) });
      pos += ln;
    } else if (wire === 5) {
      pos += 4;
    } else if (wire === 1) {
      pos += 8;
    } else {
      return out;
    }
  }
  return out;
}

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const decoder = new TextDecoder();

function asUuid(blob: Uint8Array): string | null {
  if (blob.length !== 36) return null;
  const s = decoder.decode(blob);
  return UUID_RE.test(s) ? s : null;
}

/** Extract ordered cue groups: (name, ordered slide uuids). */
function cueGroups(data: Uint8Array): { name: string; uuids: string[] }[] {
  const groups: { name: string; uuids: string[] }[] = [];
  for (const f of decodeFields(data)) {
    if (f.field !== 12 || !f.blob) continue;
    let name = "";
    const uuids: string[] = [];
    for (const sub of decodeFields(f.blob)) {
      if (!sub.blob) continue;
      if (sub.field === 1) {
        for (const inner of decodeFields(sub.blob)) {
          if (!inner.blob || (inner.field !== 2 && inner.field !== 6)) continue;
          const s = decoder.decode(inner.blob);
          if (!UUID_RE.test(s) && s.length < 40 && /^[\x20-\x7e]+$/.test(s)) name = s;
        }
      } else if (sub.field === 2) {
        for (const inner of decodeFields(sub.blob)) {
          if (!inner.blob) continue;
          const u = asUuid(inner.blob);
          if (u) uuids.push(u);
        }
      }
    }
    if (uuids.length) groups.push({ name: name || "Group", uuids });
  }
  return groups;
}

/** Pull the display text out of one RTF stream: the payload after the final
 *  \cbN color control, with RTF line breaks and unicode escapes decoded. */
function rtfPayload(rtf: string): string {
  // Two variants in the wild: the older export marks the text color with
  // \cbN and the newer one strokes text with \strokecN — the payload
  // follows the last such control in both. Newer files have no \cb at all.
  let matches = [...rtf.matchAll(/\\cb(\d)\s?/g)];
  if (!matches.length) matches = [...rtf.matchAll(/\\strokec(\d+)\s/g)];
  if (!matches.length) return "";
  let tail = rtf.slice(matches[matches.length - 1].index! + matches[matches.length - 1][0].length);
  tail = tail.trim();
  if (tail.endsWith("}")) tail = tail.slice(0, -1);
  tail = tail
    .replace(/\\par\b ?/g, "\n")
    .replace(/\\line\b ?/g, "\n")
    // RTF \uN escapes carry a delimiter space and ONE substitution byte for
    // non-unicode readers — both must be consumed or the substitute (often
    // "?") leaks into the lyric text: "hon\u8217 ?rable" must decode to
    // "hon'rable", not "hon' ?rable". Negative values wrap at 65536.
    .replace(/\\u(-?\d+) ?[\s\S]?/g, (_, n) => {
      let code = parseInt(n, 10);
      if (code < 0) code += 65536;
      return String.fromCharCode(code);
    })
    .replace(/\\([{}\\])/g, "$1")
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\[a-zA-Z]+-?\d* ?/g, "");
  return tail.replace(/[ \t]+\n/g, "\n").trim();
}

/** All RTF payloads in a binary region, in order. */
function regionPayloads(region: Uint8Array): string[] {
  const out: string[] = [];
  const latin = Array.from(region, (b) => String.fromCharCode(b)).join("");
  const rtfStart = "{\\rtf";
  let pos = 0;
  for (;;) {
    const i = latin.indexOf(rtfStart, pos);
    if (i < 0) break;
    // balance braces to find the stream end; \'xx escapes can't produce
    // raw braces, and \{ \} escapes are rare in lyrics — good enough in
    // practice, validated against the full library.
    let depth = 0;
    let k = i;
    let end = -1;
    while (k < region.length) {
      const c = region[k];
      if (c === 0x7b) depth++;
      else if (c === 0x7d) {
        depth--;
        if (depth === 0) {
          end = k;
          break;
        }
      }
      k++;
    }
    if (end < 0) break;
    const text = rtfPayload(decoder.decode(region.slice(i, end + 1)));
    if (text) out.push(text);
    pos = end + 1;
  }
  return out;
}

const BADGE_WORDS = new Set(["Appendix", "New Song", "NewSong"]);

/** Parse a .pro file into a song: ordered slides with group labels. */
export function parseProFile(data: Uint8Array): ProSong {
  const groups = cueGroups(data);
  // each slide uuid's definition site = its LAST occurrence in the file
  const ordered: { group: string; uuid: string }[] = [];
  for (const g of groups) for (const u of g.uuids) ordered.push({ group: g.name, uuid: u });

  // byte positions coincide with latin1 string positions (one byte = one
  // code unit), so native string search can find uuid sites fast.
  const latin1 = Array.from(data, (b) => String.fromCharCode(b)).join("");
  const sites: number[] = [];
  const siteOf = new Map<string, number>();
  for (const { uuid } of ordered) {
    const last = latin1.lastIndexOf(uuid);
    if (last >= 0) {
      siteOf.set(uuid, last);
      sites.push(last);
    }
  }
  sites.sort((a, b) => a - b);

  const slides: ProSlide[] = [];
  for (const { group, uuid } of ordered) {
    const site = siteOf.get(uuid);
    if (site == null) continue;
    const idx = sites.indexOf(site);
    const end = idx + 1 < sites.length ? sites[idx + 1] : data.length;
    const lines = regionPayloads(data.slice(site, end)).filter((t) => !BADGE_WORDS.has(t));
    slides.push({ group, lines });
  }

  const titleSlide = slides.find((s) => s.group.toLowerCase() === "title" && s.lines.length);
  const title = titleSlide?.lines[0] ?? slides[0]?.lines[0] ?? "Untitled";
  return { title, slides };
}
