import { useState, useEffect, useMemo, useRef } from "react";
import { useAppStore } from "../../store";
import { usePanelDraft } from "../../hooks/usePanelDraft";
import { FONT_OPTIONS } from "../../utils/fonts";
import {
  BIBLE_BOOKS,
  fetchBiblePassage,
  preloadBibleChapter,
  validateBibleReference,
  getBibleTranslationLabel,
  parseReference,
  buildReference,
  getCurrentReference,
  getSlideVerses,
  type ReferenceParts,
} from "../../utils/bible";
import { getBibleApiKey } from "../../utils/keyring";
import { Input } from "../common/Input";
import { TextArea } from "../common/TextArea";
import { Select } from "../common/Select";
import { Slider } from "../common/Slider";
import { Button } from "../common/Button";
import { ShadowControls } from "../common/ShadowControls";
import type { BibleConfig } from "../../types";
import { useEngineStore } from "../../../engine/store";
import { useAppStore as usePlayerStore } from "../../../store";
import { bibleSlideFromPreset } from "../../../engine/content";
import { uid, type Presentation } from "../../../engine/types";

const alignOptions = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

const defaultBuilder: ReferenceParts = { book: BIBLE_BOOKS[0], chapter: 1, verses: "1" };

function parseVerses(input: string): string {
  return input.replace(/\s+/g, "").replace(/[–—]/g, "-");
}

function normalizeVerses(input: string): string {
  const cleaned = parseVerses(input);
  return cleaned || "1";
}

export function BiblePanel() {
  const { presets, editor, settings, updateBible, navigateBibleVerse, extendBiblePassage } = useAppStore();
  const preset = presets.find((p) => p.id === editor.activePresetId);
  if (!preset) return null;

  const bible = usePanelDraft(preset.bible, updateBible, true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Send-to-Present integration (Milestone F): push the loaded passage into
  // a presentation deck as one slide per verse/group.
  const addPresentation = useEngineStore((s) => s.addPresentation);
  const setActivePresentation = useEngineStore((s) => s.setActivePresentation);
  const activePresentationId = useEngineStore((s) => s.activePresentationId);
  const setModule = usePlayerStore((s) => s.setModule);
  const [sendName, setSendName] = useState<string>("");
  const [sendPerSlide, setSendPerSlide] = useState(1);

  const [builder, setBuilder] = useState<ReferenceParts>(() =>
    parseReference(bible.draft.reference) || defaultBuilder,
  );
  const builtRef = useMemo(() => buildReference(builder), [builder]);
  const lastDraftRef = useRef(bible.draft.reference);

  useEffect(() => {
    const draftRef = bible.draft.reference;
    if (draftRef === builtRef) {
      lastDraftRef.current = draftRef;
      return;
    }
    if (draftRef === lastDraftRef.current) return;
    lastDraftRef.current = draftRef;
    const parsed = parseReference(draftRef);
    if (parsed) {
      setBuilder(parsed);
    }
  }, [bible.draft.reference, builtRef]);

  const updateBuilder = (patch: Partial<ReferenceParts>) => {
    const next = { ...builder, ...patch };
    if (patch.verses !== undefined) {
      next.verses = parseVerses(next.verses);
    }
    setBuilder(next);
    const ref = buildReference(next);
    bible.update({ reference: ref });
  };

  const handleVersesBlur = () => {
    const normalized = normalizeVerses(builder.verses);
    if (normalized !== builder.verses) {
      updateBuilder({ verses: normalized });
    }
  };

  const handleLoad = async () => {
    setError(null);
    const base = { ...bible.draft, currentVerseIndex: 0 };
    let next: BibleConfig = base;
    const isCustom = settings.bible.provider === "custom" || next.translation === "custom";
    if (isCustom) {
      next.verses = next.text.trim()
        ? [{ number: 1, text: next.text.trim() }]
        : [];
      next.translation = "custom";
    } else if (next.reference.trim()) {
      setLoading(true);
      const apiKey = await getBibleApiKey().catch(() => null);
      const result = await fetchBiblePassage(next.reference, next.translation, settings.bible, apiKey || undefined);
      setLoading(false);
      if (result.error) {
        setError(result.error);
      }
      next = {
        ...next,
        text: result.text,
        verses: result.verses.length
          ? result.verses
          : result.text.trim()
            ? [{ number: 1, text: result.text.trim() }]
            : [],
      };
      // Preload the full chapter in the background for seamless navigation
      if (!result.error) {
        preloadBibleChapter(next.reference, next.translation, settings.bible, apiKey || undefined).catch(() => {});
      }
    }
    bible.setDraft(next);
    updateBible(next);
  };

  const slideVerses = getSlideVerses(bible.draft);
  const currentReference = getCurrentReference(bible.draft);
  const hasVerses = bible.draft.verses.length > 0;
  const step = Math.max(1, Math.min(5, bible.draft.versesPerSlide || 1));
  const canGoPrev = hasVerses && bible.draft.currentVerseIndex - step >= 0;
  const canGoNext = hasVerses && bible.draft.currentVerseIndex + step < bible.draft.verses.length;
  const canExtendPrev = hasVerses && slideVerses.length > 0 && slideVerses[0].number > 1;
  const canExtendNext = hasVerses;

  const handlePreviousVerse = async () => {
    if (canGoPrev) {
      navigateBibleVerse("prev");
      return;
    }
    if (!canExtendPrev) return;
    setLoading(true);
    await extendBiblePassage("prev");
    setLoading(false);
  };

  const handleNextVerse = async () => {
    if (canGoNext) {
      navigateBibleVerse("next");
      return;
    }
    if (!canExtendNext) return;
    setLoading(true);
    await extendBiblePassage("next");
    setLoading(false);
  };

  const referenceValid = validateBibleReference(bible.draft.reference);

  const updateStyle = (patch: Partial<BibleConfig["style"]>) =>
    bible.update({ style: { ...bible.draft.style, ...patch } });

  const updateRefStyle = (patch: Partial<BibleConfig["referenceStyle"]>) =>
    bible.update({ referenceStyle: { ...bible.draft.referenceStyle, ...patch } });

  const bookOptions = BIBLE_BOOKS.map((b) => ({ value: b, label: b }));

  const translationOptions = settings.bible.translations.map((t) => ({
    value: t.id,
    label: t.name || t.abbreviation || t.id,
  }));

  const selectedTranslation = settings.bible.translations.find((t) => t.id === bible.draft.translation);

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Bible Reference</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.enabled}
            onChange={(e) => bible.update({ enabled: e.target.checked })}
          />
          <span className="text-muted-foreground">Enable Bible display</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.visible}
            onChange={(e) => bible.update({ visible: e.target.checked })}
          />
          <span className="text-muted-foreground">Visible on presentation</span>
        </label>

        <Select
          label="Book"
          value={builder.book}
          onChange={(e) => updateBuilder({ book: e.target.value })}
          options={bookOptions}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Chapter"
            type="number"
            min={1}
            value={builder.chapter || ""}
            onChange={(e) =>
              updateBuilder({ chapter: Math.max(1, parseInt(e.target.value, 10) || 1) })
            }
          />
          <Input
            label="Verses"
            placeholder="16 or 16-18"
            value={builder.verses}
            onChange={(e) => updateBuilder({ verses: e.target.value })}
            onBlur={handleVersesBlur}
          />
        </div>
        <div className="rounded-lg border border-border bg-surface p-2 text-center text-sm text-foreground">
          {builtRef || "—"}
        </div>

        <Select
          label="Translation"
          value={bible.draft.translation}
          onChange={(e) =>
            bible.update({ translation: e.target.value as BibleConfig["translation"] })
          }
          options={translationOptions}
        />
        <p className="text-xs text-muted-foreground">
          {selectedTranslation ? getBibleTranslationLabel(selectedTranslation) : bible.draft.translation}
        </p>
        {settings.bible.provider === "custom" && (
          <TextArea
            label="Custom text"
            value={bible.draft.text}
            onChange={(e) => bible.update({ text: e.target.value })}
            rows={6}
          />
        )}
        {bible.draft.text && settings.bible.provider !== "custom" && (
          <div className="max-h-32 overflow-y-auto rounded-lg border border-border bg-surface p-2 text-sm text-foreground">
            {bible.draft.text}
          </div>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={handleLoad}
          disabled={loading || !referenceValid}
        >
          {loading ? "Loading…" : "Load passage"}
        </Button>
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>

      {hasVerses && (
        <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
          <h3 className="text-sm font-semibold text-foreground">Verse Navigation</h3>
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePreviousVerse}
              disabled={loading || (!canGoPrev && !canExtendPrev)}
            >
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">
              {currentReference}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleNextVerse}
              disabled={loading || (!canGoNext && !canExtendNext)}
            >
              Next
            </Button>
          </div>
          <div className="text-xs text-muted-foreground">
            Showing {slideVerses.length} of {bible.draft.verses.length} verses
          </div>
        </div>
      )}

      {hasVerses && (
        <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
          <h3 className="text-sm font-semibold text-foreground">Send to Present</h3>
          <p className="text-xs text-muted-foreground">
            Create a new presentation from this passage — one slide that
            navigates the verses live. Appearance exactly as configured here.
          </p>
          <Input
            label="Presentation name"
            value={sendName}
            onChange={(e) => setSendName(e.target.value)}
            placeholder={bible.draft.reference || "e.g. John 3:16 — Easter service"}
          />
          <Select
            label="Verses per slide"
            value={String(sendPerSlide)}
            onChange={(e) => setSendPerSlide(parseInt(e.target.value, 10))}
            options={[1, 2, 3].map((n) => ({ value: String(n), label: `${n} per slide` }))}
          />
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              if (!preset) return;
              // ONE slide carrying the whole passage — live prev/next steps
              // through verses (and beyond the chapter edge) inside it.
              // Full scene fidelity: background, objects, fonts, positions
              // exactly as configured in the timer.
              const slide = bibleSlideFromPreset({ ...preset, bible: bible.draft }, sendPerSlide);
              const now = Date.now();
              const presentation: Presentation = {
                id: uid(),
                name: sendName.trim() || bible.draft.reference || "Scripture",
                slides: [slide],
                favorite: false,
                createdAt: now,
                updatedAt: now,
              };
              const id = addPresentation(presentation);
              setActivePresentation(id);
              setModule("present");
            }}
            disabled={!bible.draft.verses.length}
          >
            Create a presentation
          </Button>
        </div>
      )}

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Bible Appearance</h3>
        <Select
          label="Font family"
          value={bible.draft.style.fontFamily}
          onChange={(e) =>
            updateStyle({ fontFamily: e.target.value })
          }
          options={FONT_OPTIONS}
        />
        <Slider
          label="Font size"
          min={5}
          max={300}
          value={bible.draft.style.fontSize}
          onChange={(v) => updateStyle({ fontSize: v })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Color"
            type="color"
            value={bible.draft.style.color}
            onChange={(e) => updateStyle({ color: e.target.value })}
          />
          <Slider
            label="Opacity"
            min={0}
            max={1}
            step={0.01}
            value={bible.draft.style.opacity}
            onChange={(v) => updateStyle({ opacity: v })}
          />
        </div>
        <Select
          label="Align"
          value={bible.draft.style.align}
          onChange={(e) => updateStyle({ align: e.target.value as BibleConfig["style"]["align"] })}
          options={alignOptions}
        />
        <Slider
          label="Line height"
          min={1}
          max={3}
          step={0.05}
          value={bible.draft.style.lineHeight}
          onChange={(v) => updateStyle({ lineHeight: v })}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.showBackground}
            onChange={(e) => bible.update({ showBackground: e.target.checked })}
          />
          <span className="text-muted-foreground">Show background</span>
        </label>
        {bible.draft.showBackground && (
          <>
            <Input
              label="Background color"
              type="color"
              value={bible.draft.style.backgroundColor}
              onChange={(e) => updateStyle({ backgroundColor: e.target.value })}
            />
            <Slider
              label="Background opacity"
              min={0}
              max={1}
              step={0.01}
              value={bible.draft.style.backgroundOpacity}
              onChange={(v) => updateStyle({ backgroundOpacity: v })}
            />
          </>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.style.wordWrap}
            onChange={(e) => updateStyle({ wordWrap: e.target.checked })}
          />
          <span className="text-muted-foreground">Wrap verses</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.style.bold}
            onChange={(e) => updateStyle({ bold: e.target.checked })}
          />
          <span className="text-muted-foreground">Bold</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.style.italic}
            onChange={(e) => updateStyle({ italic: e.target.checked })}
          />
          <span className="text-muted-foreground">Italic</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.style.underline}
            onChange={(e) => updateStyle({ underline: e.target.checked })}
          />
          <span className="text-muted-foreground">Underline</span>
        </label>
        <ShadowControls
          shadow={bible.draft.style.shadow}
          onChange={(shadow) => updateStyle({ shadow })}
        />
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Reference Label</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.showReference}
            onChange={(e) => bible.update({ showReference: e.target.checked })}
          />
          <span className="text-muted-foreground">Show reference</span>
        </label>
        <Select
          label="Font family"
          value={bible.draft.referenceStyle.fontFamily}
          onChange={(e) => updateRefStyle({ fontFamily: e.target.value })}
          options={FONT_OPTIONS}
        />
        <Slider
          label="Font size"
          min={5}
          max={300}
          value={bible.draft.referenceStyle.fontSize}
          onChange={(v) => updateRefStyle({ fontSize: v })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Color"
            type="color"
            value={bible.draft.referenceStyle.color}
            onChange={(e) => updateRefStyle({ color: e.target.value })}
          />
          <Select
            label="Align"
            value={bible.draft.referenceStyle.align}
            onChange={(e) =>
              updateRefStyle({ align: e.target.value as BibleConfig["referenceStyle"]["align"] })
            }
            options={alignOptions}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.referenceStyle.bold}
            onChange={(e) => updateRefStyle({ bold: e.target.checked })}
          />
          <span className="text-muted-foreground">Bold</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bible.draft.referenceStyle.italic}
            onChange={(e) => updateRefStyle({ italic: e.target.checked })}
          />
          <span className="text-muted-foreground">Italic</span>
        </label>
      </div>
    </div>
  );
}
