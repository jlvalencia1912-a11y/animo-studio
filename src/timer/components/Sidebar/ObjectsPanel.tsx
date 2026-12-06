import { useState, useEffect, useRef } from "react";
import { useAppStore } from "../../store";
import { Button } from "../common/Button";
import { Input } from "../common/Input";
import { Select } from "../common/Select";
import { Slider } from "../common/Slider";
import { TextArea } from "../common/TextArea";
import { ShadowControls } from "../common/ShadowControls";
import { pickImageFile } from "../../utils/files";
import { FONT_OPTIONS } from "../../utils/fonts";
import type { CanvasObject, TextBoxConfig } from "../../types";
import {
  DEFAULT_TEXT_BOX,
  BIBLE_VERSE_OBJECT_ID,
  BIBLE_REFERENCE_OBJECT_ID,
} from "../../types";
import {
  Image,
  QrCode,
  Type,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Copy,
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  ChevronsDown,
} from "lucide-react";

function deepEqual(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

const alignOptions = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

function getObjectLabel(object: CanvasObject) {
  if (object.id === BIBLE_VERSE_OBJECT_ID) return "Bible Verse";
  if (object.id === BIBLE_REFERENCE_OBJECT_ID) return "Verse Reference";
  if ("text" in object) return object.text.split("\n")[0].slice(0, 24) || "Text Box";
  if ("value" in object) return "QR Code";
  return "Image";
}

function getObjectIcon(object: CanvasObject) {
  if ("text" in object) return Type;
  if ("value" in object) return QrCode;
  return Image;
}

export function ObjectsPanel() {
  const {
    presets,
    editor,
    addObject,
    updateObject,
    deleteSelectedObjects,
    setSelectedObject,
    selectObjects,
    toggleObjectSelection,
    duplicateSelectedObjects,
    reorderObjects,
  } = useAppStore();
  const preset = presets.find((p) => p.id === editor.activePresetId);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  if (!preset) return null;

  const selected = preset.objects.find((o) => o.id === editor.selectedObjectId);
  const isMulti = editor.selectedObjectIds.length > 1;
  const [draft, setDraft] = useState<CanvasObject | null>(selected ?? null);

  useEffect(() => {
    if (!deepEqual(selected, draft)) {
      setDraft(selected ?? null);
    }
  }, [selected]);

  useEffect(() => {
    if (selected && "text" in selected && textRef.current) {
      textRef.current.focus();
      textRef.current.select();
    }
  }, [selected?.id]);

  const updateSingle = (patch: Partial<CanvasObject>) => {
    if (!draft || !selected) return;
    const next = { ...draft, ...patch } as CanvasObject;
    setDraft(next);
    updateObject(selected.id, patch);
  };

  const addImage = async () => {
    let url = "";
    try {
      const file = await pickImageFile();
      if (file) {
        url = file.dataUrl;
      }
    } catch {
      // fall through to native picker
    }
    if (!url) {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*,.svg";
      input.onchange = (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        url = URL.createObjectURL(file);
      };
      input.click();
      return;
    }
    const obj: CanvasObject = {
      id: crypto.randomUUID(),
      file: url,
      x: 0.5,
      y: 0.5,
      width: 0.15,
      height: 0.15,
      rotation: 0,
      opacity: 1,
      rounded: 0,
      shadow: { enabled: false, color: "rgba(0,0,0,0.5)", blur: 10, x: 0, y: 4 },
      glow: { enabled: false, color: "#ffffff", intensity: 10 },
      layer: preset.objects.length,
      locked: false,
      visible: true,
    };
    addObject(obj);
  };

  const addQR = () => {
    const obj: CanvasObject = {
      id: crypto.randomUUID(),
      value: "https://example.com",
      x: 0.5,
      y: 0.5,
      width: 0.12,
      height: 0.12,
      rotation: 0,
      opacity: 1,
      color: "#000000",
      backgroundColor: "#ffffff",
      borderWidth: 0,
      borderColor: "#ffffff",
      borderRadius: 0,
      locked: false,
      layer: preset.objects.length,
      visible: true,
    };
    addObject(obj);
  };

  const addTextBox = () => {
    const obj: TextBoxConfig = {
      ...DEFAULT_TEXT_BOX,
      id: crypto.randomUUID(),
      layer: preset.objects.length,
    };
    addObject(obj as CanvasObject);
  };

  const replaceQRImage = async () => {
    if (!draft || !("value" in draft)) return;
    const file = await pickImageFile();
    if (!file) return;
    updateSingle({ imageFile: file.dataUrl });
  };

  const handleLayerClick = (id: string, e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey) {
      toggleObjectSelection(id);
    } else {
      setSelectedObject(id);
    }
  };

  const moveLayer = (id: string, direction: "up" | "down" | "front" | "back") => {
    const idx = preset.objects.findIndex((o) => o.id === id);
    if (idx === -1) return;
    const objects = [...preset.objects];
    const [item] = objects.splice(idx, 1);
    if (direction === "up") {
      objects.splice(Math.min(objects.length, idx + 1), 0, item);
    } else if (direction === "down") {
      objects.splice(Math.max(0, idx - 1), 0, item);
    } else if (direction === "front") {
      objects.push(item);
    } else if (direction === "back") {
      objects.unshift(item);
    }
    reorderObjects(objects.map((o) => o.id));
  };

  const handleDragStart = (id: string) => (e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(id);
  };

  const handleDragOver = (id: string) => (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverId(id);
  };

  const handleDrop = (targetId: string) => (e: React.DragEvent) => {
    e.preventDefault();
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }
    const objects = [...preset.objects];
    const from = objects.findIndex((o) => o.id === draggingId);
    const to = objects.findIndex((o) => o.id === targetId);
    if (from === -1 || to === -1) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }
    const [item] = objects.splice(from, 1);
    objects.splice(to, 0, item);
    reorderObjects(objects.map((o) => o.id));
    setDraggingId(null);
    setDragOverId(null);
  };

  const alignSelected = (mode: "left" | "center" | "right" | "top" | "middle" | "bottom") => {
    const items = preset.objects.filter((o) => editor.selectedObjectIds.includes(o.id));
    if (items.length < 2) return;
    const anchor = items[0];
    const ax = anchor.x - anchor.width / 2;
    const ay = anchor.y - anchor.height / 2;
    const ar = ax + anchor.width;
    const ab = ay + anchor.height;
    const acx = anchor.x;
    const acy = anchor.y;

    for (const obj of items) {
      let x = obj.x;
      let y = obj.y;
      if (mode === "left") x = ax + obj.width / 2;
      if (mode === "center") x = acx;
      if (mode === "right") x = ar - obj.width / 2;
      if (mode === "top") y = ay + obj.height / 2;
      if (mode === "middle") y = acy;
      if (mode === "bottom") y = ab - obj.height / 2;
      updateObject(obj.id, { x, y });
    }
  };

  const distributeSelected = (axis: "horizontal" | "vertical") => {
    const items = preset.objects
      .filter((o) => editor.selectedObjectIds.includes(o.id))
      .map((o) => ({ ...o }));
    if (items.length < 3) return;
    const sorted = [...items].sort((a, b) => (axis === "horizontal" ? a.x : a.y) - (axis === "horizontal" ? b.x : b.y));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const span = (axis === "horizontal" ? last.x - first.x : last.y - first.y);
    const step = span / (sorted.length - 1);
    for (let i = 1; i < sorted.length - 1; i++) {
      const value = (axis === "horizontal" ? first.x : first.y) + step * i;
      updateObject(sorted[i].id, axis === "horizontal" ? { x: value } : { y: value });
    }
  };

  const LayerIcon = selected ? getObjectIcon(selected) : Image;

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">Add Elements</h3>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={addTextBox}>
            <Type className="mr-1 h-4 w-4" /> Text Box
          </Button>
          <Button variant="secondary" size="sm" onClick={addImage}>
            <Image className="mr-1 h-4 w-4" /> Logo / Image
          </Button>
          <Button variant="secondary" size="sm" onClick={addQR}>
            <QrCode className="mr-1 h-4 w-4" /> QR Code
          </Button>
        </div>
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Layers</h3>
          {editor.selectedObjectIds.length > 0 && (
            <button
              onClick={() => selectObjects([])}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex max-h-[240px] flex-col gap-1 overflow-y-auto">
          {[...preset.objects].reverse().map((obj) => {
            const Icon = getObjectIcon(obj);
            const isSelected = editor.selectedObjectIds.includes(obj.id);
            return (
              <div
                key={obj.id}
                draggable
                onDragStart={handleDragStart(obj.id)}
                onDragOver={handleDragOver(obj.id)}
                onDrop={handleDrop(obj.id)}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onClick={(e) => handleLayerClick(obj.id, e)}
                className={`grid cursor-pointer grid-cols-[auto_1fr_auto_auto] items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors ${
                  isSelected
                    ? "bg-accent text-accent-foreground"
                    : "hover:bg-muted"
                } ${dragOverId === obj.id ? "ring-1 ring-accent" : ""}`}
              >
                <Icon className="h-4 w-4 opacity-70" />
                <span className="truncate">{getObjectLabel(obj)}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateObject(obj.id, { visible: !obj.visible });
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {obj.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateObject(obj.id, { locked: !(obj as any).locked });
                  }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {(obj as any).locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                </button>
              </div>
            );
          })}
          {preset.objects.length === 0 && (
            <p className="text-xs text-muted-foreground">No objects yet.</p>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Ctrl/Cmd + click to multi-select. Drag to reorder.</p>
      </div>

      {isMulti && (
        <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
          <h3 className="text-sm font-semibold text-foreground">
            {editor.selectedObjectIds.length} selected
          </h3>
          <div className="grid grid-cols-3 gap-2">
            <Button size="sm" variant="secondary" onClick={() => alignSelected("left")}>Left</Button>
            <Button size="sm" variant="secondary" onClick={() => alignSelected("center")}>Center</Button>
            <Button size="sm" variant="secondary" onClick={() => alignSelected("right")}>Right</Button>
            <Button size="sm" variant="secondary" onClick={() => alignSelected("top")}>Top</Button>
            <Button size="sm" variant="secondary" onClick={() => alignSelected("middle")}>Middle</Button>
            <Button size="sm" variant="secondary" onClick={() => alignSelected("bottom")}>Bottom</Button>
            <Button size="sm" variant="secondary" onClick={() => distributeSelected("horizontal")}>H Dist</Button>
            <Button size="sm" variant="secondary" onClick={() => distributeSelected("vertical")}>V Dist</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={duplicateSelectedObjects}>
              <Copy className="mr-1 h-4 w-4" /> Duplicate
            </Button>
            <Button size="sm" variant="danger" onClick={deleteSelectedObjects}>
              <Trash2 className="mr-1 h-4 w-4" /> Delete
            </Button>
          </div>
        </div>
      )}

      {selected && draft && !isMulti && (
        <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
          <h3 className="text-sm font-semibold text-foreground">
            <LayerIcon className="mr-1 inline h-4 w-4" />
            Edit {
              draft.id === BIBLE_VERSE_OBJECT_ID
                ? "Bible Verse"
                : draft.id === BIBLE_REFERENCE_OBJECT_ID
                  ? "Verse Reference"
                  : "text" in draft
                    ? "Text Box"
                    : "value" in draft
                      ? "QR Code"
                      : "Image"
            }
          </h3>

          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="secondary" onClick={() => moveLayer(selected.id, "up")}>
              <ChevronUp className="mr-1 h-4 w-4" /> Up
            </Button>
            <Button size="sm" variant="secondary" onClick={() => moveLayer(selected.id, "down")}>
              <ChevronDown className="mr-1 h-4 w-4" /> Down
            </Button>
            <Button size="sm" variant="secondary" onClick={() => moveLayer(selected.id, "front")}>
              <ChevronsUp className="mr-1 h-4 w-4" /> Front
            </Button>
            <Button size="sm" variant="secondary" onClick={() => moveLayer(selected.id, "back")}>
              <ChevronsDown className="mr-1 h-4 w-4" /> Back
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.visible}
                onChange={(e) => updateSingle({ visible: e.target.checked })}
              />
              <span className="text-muted-foreground">Visible</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={(draft as any).locked}
                onChange={(e) => updateSingle({ locked: e.target.checked })}
              />
              <span className="text-muted-foreground">Lock</span>
            </label>
          </div>

          {"text" in draft && draft.id !== BIBLE_VERSE_OBJECT_ID && draft.id !== BIBLE_REFERENCE_OBJECT_ID && (
            <>
              <TextArea
                ref={textRef}
                label="Text"
                value={(draft as TextBoxConfig).text}
                onChange={(e) => updateSingle({ text: e.target.value })}
                rows={4}
              />
              <Input
                label="Font family"
                value={(draft as TextBoxConfig).fontFamily}
                onChange={(e) => updateSingle({ fontFamily: e.target.value })}
              />
              <Select
                label="Quick font"
                value={(draft as TextBoxConfig).fontFamily}
                onChange={(e) => updateSingle({ fontFamily: e.target.value })}
                options={FONT_OPTIONS}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Color"
                  type="color"
                  value={(draft as TextBoxConfig).color}
                  onChange={(e) => updateSingle({ color: e.target.value })}
                />
                <Input
                  label="Background"
                  type="color"
                  value={(draft as TextBoxConfig).backgroundColor}
                  onChange={(e) => updateSingle({ backgroundColor: e.target.value })}
                />
              </div>
              <Slider
                label="Font size"
                min={5}
                max={300}
                value={(draft as TextBoxConfig).fontSize}
                onChange={(v) => updateSingle({ fontSize: v })}
              />
              <Select
                label="Align"
                value={(draft as TextBoxConfig).align}
                onChange={(e) =>
                  updateSingle({ align: e.target.value as TextBoxConfig["align"] })
                }
                options={alignOptions}
              />
              <Slider
                label="Line height"
                min={0.8}
                max={3}
                step={0.05}
                value={(draft as TextBoxConfig).lineHeight}
                onChange={(v) => updateSingle({ lineHeight: v })}
              />
              <Slider
                label="Letter spacing"
                min={-5}
                max={20}
                step={0.5}
                value={(draft as TextBoxConfig).letterSpacing}
                onChange={(v) => updateSingle({ letterSpacing: v })}
              />
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={(draft as TextBoxConfig).bold}
                    onChange={(e) => updateSingle({ bold: e.target.checked })}
                  />
                  <span className="text-muted-foreground">Bold</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={(draft as TextBoxConfig).italic}
                    onChange={(e) => updateSingle({ italic: e.target.checked })}
                  />
                  <span className="text-muted-foreground">Italic</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={(draft as TextBoxConfig).underline}
                    onChange={(e) => updateSingle({ underline: e.target.checked })}
                  />
                  <span className="text-muted-foreground">Underline</span>
                </label>
              </div>
              <Slider
                label="Background opacity"
                min={0}
                max={1}
                step={0.01}
                value={(draft as TextBoxConfig).backgroundOpacity}
                onChange={(v) => updateSingle({ backgroundOpacity: v })}
              />
              <Slider
                label="Border width"
                min={0}
                max={20}
                value={(draft as TextBoxConfig).borderWidth}
                onChange={(v) => updateSingle({ borderWidth: v })}
              />
              <Input
                label="Border color"
                type="color"
                value={(draft as TextBoxConfig).borderColor}
                onChange={(e) => updateSingle({ borderColor: e.target.value })}
              />
              <Slider
                label="Corner radius"
                min={0}
                max={200}
                value={(draft as TextBoxConfig).borderRadius}
                onChange={(v) => updateSingle({ borderRadius: v })}
              />
            </>
          )}

          {"value" in draft && (
            <>
              <Input
                label="QR value"
                value={(draft as any).value}
                onChange={(e) => updateSingle({ value: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Foreground"
                  type="color"
                  value={(draft as any).color}
                  onChange={(e) => updateSingle({ color: e.target.value })}
                />
                <Input
                  label="Background"
                  type="color"
                  value={(draft as any).backgroundColor}
                  onChange={(e) => updateSingle({ backgroundColor: e.target.value })}
                />
              </div>
              <Slider
                label="Border width"
                min={0}
                max={20}
                value={(draft as any).borderWidth || 0}
                onChange={(v) => updateSingle({ borderWidth: v })}
              />
              <Input
                label="Border color"
                type="color"
                value={(draft as any).borderColor || "#ffffff"}
                onChange={(e) => updateSingle({ borderColor: e.target.value })}
              />
              <Slider
                label="Corner radius"
                min={0}
                max={100}
                value={(draft as any).borderRadius || 0}
                onChange={(v) => updateSingle({ borderRadius: v })}
              />
              <Button variant="secondary" size="sm" onClick={replaceQRImage}>
                Replace QR image…
              </Button>
              {(draft as any).imageFile && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => updateSingle({ imageFile: undefined })}
                >
                  Use generated QR
                </Button>
              )}
            </>
          )}

          {!("text" in draft) && !("value" in draft) && (
            <>
              <Slider
                label="Corner radius"
                min={0}
                max={200}
                value={(draft as any).rounded}
                onChange={(v) => updateSingle({ rounded: v })}
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                    checked={(draft as any).shadow.enabled}
                    onChange={(e) =>
                      updateSingle({
                        shadow: { ...(draft as any).shadow, enabled: e.target.checked },
                      })
                    }
                />
                <span className="text-muted-foreground">Shadow</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                    checked={(draft as any).glow.enabled}
                    onChange={(e) =>
                      updateSingle({
                        glow: { ...(draft as any).glow, enabled: e.target.checked },
                      })
                    }
                />
                <span className="text-muted-foreground">Glow</span>
              </label>
            </>
          )}

          <ShadowControls
            shadow={(draft as any).shadow}
            onChange={(shadow) => updateSingle({ shadow })}
          />

          <Slider
            label="Opacity"
            min={0}
            max={1}
            step={0.01}
            value={draft.opacity}
            onChange={(v) => updateSingle({ opacity: v })}
          />
          <Slider
            label="Rotation"
            min={-180}
            max={180}
            value={(draft as any).rotation}
            onChange={(v) => updateSingle({ rotation: v })}
          />

          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="secondary" onClick={() => duplicateSelectedObjects()}>
              <Copy className="mr-1 h-4 w-4" /> Duplicate
            </Button>
            <Button size="sm" variant="danger" onClick={deleteSelectedObjects}>
              <Trash2 className="mr-1 h-4 w-4" /> Delete
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
