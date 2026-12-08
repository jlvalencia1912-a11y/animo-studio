import { useMemo, useState } from "react";
import { BookOpen, Loader2, ArrowRight } from "lucide-react";
import { useAppStore as useTimerStore } from "../timer/store";
import { useAppStore } from "../store";
import { useEngineStore } from "../engine/store";
import { bibleSlidesForPassage } from "../engine/content";
import {
  BIBLE_BOOKS,
  parseReference,
  buildReference,
  fetchBiblePassage,
  preloadBibleChapter,
  getBibleTranslationLabel,
  type BibleResult,
} from "../timer/utils/bible";
import { getBibleApiKey } from "../timer/utils/keyring";

const inputCls =
  "rounded border border-border bg-surface-elevated px-2 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-accent";

/** Bible module (Milestone F1): look up a passage, preview the verses, and
 *  generate one slide per verse (or verse group) into a presentation deck.
 *  Because sequencing is deck-level, the operator's normal live prev/next
 *  controls ARE the scripture navigation. */
export function BibleModule() {
  const settings = useTimerStore((s) => s.settings);
  const setModule = useAppStore((s) => s.setModule);
  const presentations = useEngineStore((s) => s.presentations);
  const activePresentationId = useEngineStore((s) => s.activePresentationId);
  const insertSlides = useEngineStore((s) => s.insertSlides);
  const setActivePresentation = useEngineStore((s) => s.setActivePresentation);

  const [book, setBook] = useState("John");
  const [chapter, setChapter] = useState("3");
  const [versesInput, setVersesInput] = useState("16");
  const [translationId, setTranslationId] = useState(settings.bible.defaultTranslationId);
  const [perSlide, setPerSlide] = useState(1);
  const [targetId, setTargetId] = useState<string>(activePresentationId ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BibleResult | null>(null);

  const reference = useMemo(() => {
    const ch = parseInt(chapter, 10);
    if (!book || isNaN(ch)) return "";
    return buildReference({ book, chapter: ch, verses: versesInput.trim() });
  }, [book, chapter, versesInput]);

  const translations = settings.bible.translations;
  const slideCount = result
    ? Math.max(1, Math.ceil(result.verses.length / Math.max(1, perSlide)))
    : 0;

  const load = async () => {
    setError(null);
    setResult(null);
    if (!reference || !parseReference(reference)) {
      setError("Enter a valid reference, e.g. John 3:16 or John 3:16-21.");
      return;
    }
    setLoading(true);
    const apiKey = await getBibleApiKey().catch(() => null);
    const res = await fetchBiblePassage(reference, translationId, settings.bible, apiKey || undefined);
    setLoading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (!res.verses.length) {
      setError("No verses found for that passage.");
      return;
    }
    setResult(res);
    preloadBibleChapter(reference, translationId, settings.bible, apiKey || undefined).catch(() => {});
  };

  const addToPresentation = () => {
    if (!result || !targetId) return;
    const slides = bibleSlidesForPassage(
      { reference: result.reference, translation: translationId, verses: result.verses },
      perSlide,
    );
    insertSlides(targetId, slides);
    setActivePresentation(targetId);
    setModule("present");
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-5 py-3">
        <BookOpen className="h-5 w-5 text-accent" />
        <h1 className="text-sm font-semibold text-foreground">Scripture lookup</h1>
        <span className="text-xs text-muted-foreground">
          Generate one slide per verse — live prev/next becomes scripture navigation.
        </span>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* left: lookup controls */}
        <div className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface p-4">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Book
            <select value={book} onChange={(e) => setBook(e.target.value)} className={inputCls}>
              {BIBLE_BOOKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <label className="flex w-20 flex-col gap-1 text-xs text-muted-foreground">
              Chapter
              <input
                type="number"
                min={1}
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-muted-foreground">
              Verses (e.g. 16 or 16-21)
              <input
                value={versesInput}
                onChange={(e) => setVersesInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") load();
                }}
                placeholder="16-21"
                className={inputCls}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Translation
            <select
              value={translationId}
              onChange={(e) => setTranslationId(e.target.value)}
              className={inputCls}
            >
              {translations.map((t) => (
                <option key={t.id} value={t.id}>
                  {getBibleTranslationLabel(t)}
                </option>
              ))}
            </select>
          </label>

          <div className="rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm text-foreground">
            {reference || "—"}
          </div>

          <button
            onClick={load}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Load passage
          </button>

          {error && <p className="text-xs text-danger">{error}</p>}

          {result && (
            <>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Verses per slide
                <select
                  value={perSlide}
                  onChange={(e) => setPerSlide(parseInt(e.target.value, 10))}
                  className={inputCls}
                >
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n} per slide
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Add to presentation
                <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className={inputCls}>
                  {!targetId && <option value="">Select…</option>}
                  {presentations.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                onClick={addToPresentation}
                disabled={!targetId || !result.verses.length}
                className="flex items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-50"
              >
                Add {slideCount} slide{slideCount === 1 ? "" : "s"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* right: verse preview */}
        <div className="min-w-0 flex-1 overflow-y-auto p-5">
          {!result && !loading && (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
              <BookOpen className="h-10 w-10 opacity-30" />
              <p className="text-sm">Load a passage to preview its verses.</p>
            </div>
          )}
          {loading && (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          )}
          {result && (
            <div className="mx-auto flex max-w-2xl flex-col gap-3">
              <h2 className="text-sm font-semibold text-foreground">{result.reference}</h2>
              {result.verses.map((v, i) => {
                const per = Math.max(1, perSlide);
                const slideNo = Math.floor(i / per) + 1;
                const startsSlide = i % per === 0;
                return (
                  <div
                    key={v.number}
                    className={`flex gap-3 rounded-lg px-3 py-2 ${
                      startsSlide ? "border border-border bg-surface" : "border border-transparent"
                    }`}
                  >
                    <span className="w-10 shrink-0 text-right text-xs text-muted-foreground">
                      <span className="block text-[10px] text-accent/70">{startsSlide ? `slide ${slideNo}` : ""}</span>
                      {v.number}
                    </span>
                    <p className="text-sm leading-relaxed text-foreground">{v.text}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
