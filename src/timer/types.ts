export type ThemeMode = "light" | "dark" | "system";

export type TimerState = "idle" | "running" | "paused" | "finished";

export type TimerMode = "countdown" | "countup" | "break";

export type OutcomeStatus =
  | "scheduled"
  | "completed"
  | "missed"
  | "rescheduled"
  | "cancelled";

export interface Position {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Transform extends Position, Size {
  rotation: number;
}

export interface TimerStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  opacity: number;
  shadow: {
    enabled: boolean;
    color: string;
    blur: number;
    x: number;
    y: number;
  };
}

export type TimerFinishAnimation = "pulse" | "flash" | "shake" | "bounce" | "none";
export type TimerCountdownAnimation = "none" | "tick" | "pulse" | "color";

export interface TimerConfig {
  duration: number; // seconds
  mode?: TimerMode;
  returnTime?: string; // HH:mm
  position: Position;
  size: Size;
  style: TimerStyle;
  visible: boolean;
  finishAnimation: TimerFinishAnimation;
  countdownAnimation: TimerCountdownAnimation;
  countdownAnimationThreshold: number; // seconds remaining
}

export interface MessageStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  opacity: number;
  align: "left" | "center" | "right";
  lineHeight: number;
  shadow: {
    enabled: boolean;
    color: string;
    blur: number;
    x: number;
    y: number;
  };
}

export interface MessageConfig {
  text: string;
  position: Position;
  size: Size;
  style: MessageStyle;
  visible: boolean;
}

export interface BackgroundConfig {
  type: "solid" | "gradient" | "aurora" | "waves" | "image" | "video";
  value: string;
  presetId?: string;
  brightness: number;
  blur: number;
  opacity: number;
  visible: boolean;
}

export interface MediaConfig {
  enabled: boolean;
  file?: string;
  path?: string;
  fileType?: "image" | "video" | "audio" | "camera";
  /** Live camera source: the deviceId + display name from enumerateDevices.
   *  Position/size/opacity all work exactly like file media — a camera is
   *  just media that comes from a capture device instead of a file, so it
   *  can be full-screen or a dragged/resized picture-in-picture. */
  deviceId?: string;
  deviceLabel?: string;
  position: Position;
  size: Size;
  loop: boolean;
  autoplay: boolean;
  playing: boolean;
  startTime: number;
  duration: number;
  muted: boolean;
  volume: number;
  opacity: number;
  borderRadius: number;
  feather: {
    enabled: boolean;
    lock: boolean;
    all: number;
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  lockedAspect: boolean;
  visible: boolean;
}

export interface ClockConfig {
  enabled: boolean;
  position: Position;
  size: Size;
  style: {
    fontFamily: string;
    fontSize: number;
    color: string;
    opacity: number;
    shadow: {
      enabled: boolean;
      color: string;
      blur: number;
      x: number;
      y: number;
    };
  };
  format: "12h" | "24h";
  showSeconds: boolean;
  visible: boolean;
}

export interface LogoConfig extends Transform {
  id: string;
  file: string;
  opacity: number;
  rounded: number;
  shadow: {
    enabled: boolean;
    color: string;
    blur: number;
    x: number;
    y: number;
  };
  glow: {
    enabled: boolean;
    color: string;
    intensity: number;
  };
  layer: number;
  locked: boolean;
  visible: boolean;
}

export interface QRCodeConfig extends Transform {
  id: string;
  value: string;
  color: string;
  backgroundColor: string;
  opacity: number;
  borderWidth: number;
  borderColor: string;
  borderRadius: number;
  locked: boolean;
  imageFile?: string;
  layer: number;
  visible: boolean;
}

export interface TextBoxConfig extends Transform {
  id: string;
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  opacity: number;
  align: "left" | "center" | "right";
  lineHeight: number;
  letterSpacing: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  shadow: {
    enabled: boolean;
    color: string;
    blur: number;
    x: number;
    y: number;
  };
  glow: {
    enabled: boolean;
    color: string;
    intensity: number;
  };
  backgroundColor: string;
  backgroundOpacity: number;
  borderRadius: number;
  borderWidth: number;
  borderColor: string;
  locked: boolean;
  visible: boolean;
  layer: number;
}

export type CanvasObject = LogoConfig | QRCodeConfig | TextBoxConfig;

export type AudioSound = "bell" | "chime" | "piano" | "silent";

export interface AudioConfig {
  sound: AudioSound;
  volume: number;
  enabled: boolean;
}

export interface BibleStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  opacity: number;
  align: "left" | "center" | "right";
  lineHeight: number;
  backgroundColor: string;
  backgroundOpacity: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  shadow: {
    enabled: boolean;
    color: string;
    blur: number;
    x: number;
    y: number;
  };
  wordWrap: boolean;
}

export interface BibleReferenceStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: "left" | "center" | "right";
}

export interface BibleVerse {
  number: number;
  text: string;
}

export interface BibleTranslation {
  id: string;
  name: string;
  provider: string;
  language?: string;
  abbreviation?: string;
}

export interface BibleSettings {
  provider: "apiBible" | "bibleApiCom" | "localJson" | "custom";
  apiBibleEndpoint: string;
  localJsonPath: string;
  defaultTranslationId: string;
  translations: BibleTranslation[];
  lastRefreshedAt?: number;
}

export interface BibleConfig {
  reference: string;
  text: string;
  verses: BibleVerse[];
  currentVerseIndex: number;
  versesPerSlide: number;
  translation: string;
  provider?: string;
  customFile?: string;
  enabled: boolean;
  visible: boolean;
  showReference: boolean;
  showBackground: boolean;
  position: Position;
  size: Size;
  style: BibleStyle;
  referenceStyle: BibleReferenceStyle;
}

export type SongShape = "rectangle" | "rounded" | "pill" | "circle" | "ring";

export interface SongStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  opacity: number;
  backgroundColor: string;
  backgroundOpacity: number;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  bold: boolean;
  shape: SongShape;
  shadow: {
    enabled: boolean;
    color: string;
    blur: number;
    x: number;
    y: number;
  };
}

export interface SongConfig {
  book: "new-song";
  number: number;
  isAppendix: boolean;
  visible: boolean;
  showBackground: boolean;
  position: Position;
  size: Size;
  style: SongStyle;
  label: string;
}

export interface Preset {
  id: string;
  name: string;
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  timer: TimerConfig;
  message: MessageConfig;
  title: TitleConfig;
  background: BackgroundConfig;
  media: MediaConfig;
  clock: ClockConfig;
  bible: BibleConfig;
  song: SongConfig;
  objects: CanvasObject[];
  theme: ThemeMode;
  audio: AudioConfig;
}

export interface AppSettings {
  theme: ThemeMode;
  interfaceScale: number;
  sidebarOpen: boolean;
  selectedMonitor?: string;
  fullscreen: boolean;
  audio: AudioConfig;
  autoApply: boolean;
  branding: {
    splashScreen: boolean;
    startupAnimation: boolean;
    startupSound: boolean;
    startupVolume: number;
    hasSeenSplash: boolean;
  };
  bible: BibleSettings;
  defaultPresetId?: string;
  defaultBackgroundId?: string;
  backgroundFavorites?: string[];
  recentBackgroundIds?: string[];
  lastPresetId?: string;
  windowWidth?: number;
  windowHeight?: number;
}

export interface AppState {
  settings: AppSettings;
  presets: Preset[];
  timerState: TimerState;
  remainingSeconds: number;
}

export interface PresentationState {
  presetId: string;
  timer: TimerConfig;
  message: MessageConfig;
  title: TitleConfig;
  background: BackgroundConfig;
  media: MediaConfig;
  clock: ClockConfig;
  bible: BibleConfig;
  song: SongConfig;
  objects: CanvasObject[];
  remainingSeconds: number;
  timerState: TimerState;
  now: number;
}

export const DEFAULT_TIMER: TimerConfig = {
  duration: 600,
  mode: "countdown",
  position: { x: 0.5, y: 0.45 },
  size: { width: 0.8, height: 0.25 },
  style: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 120,
    color: "#ffffff",
    opacity: 1,
    shadow: {
      enabled: true,
      color: "rgba(0,0,0,0.6)",
      blur: 20,
      x: 0,
      y: 4,
    },
  },
  visible: true,
  finishAnimation: "pulse",
  countdownAnimation: "none",
  countdownAnimationThreshold: 10,
};

export const DEFAULT_MESSAGE: MessageConfig = {
  text: "Welcome to Animo Studio\n{time} | {date}",
  position: { x: 0.5, y: 0.75 },
  size: { width: 0.8, height: 0.15 },
  style: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 32,
    color: "#ffffff",
    opacity: 1,
    align: "center",
    lineHeight: 1.3,
    shadow: {
      enabled: true,
      color: "rgba(0,0,0,0.5)",
      blur: 12,
      x: 0,
      y: 2,
    },
  },
  visible: true,
};

export type TitleEffect =
  | "none"
  | "shimmer"
  | "fly-left"
  | "fly-right"
  | "fly-top"
  | "fly-bottom"
  | "zoom"
  | "bounce";

export interface TitleStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  highlight: string;
  opacity: number;
  align: "left" | "center" | "right";
  lineHeight: number;
  bold: boolean;
  italic: boolean;
  bevel: boolean;
  shadow: {
    enabled: boolean;
    color: string;
    blur: number;
    x: number;
    y: number;
  };
  effect: TitleEffect;
  effectDuration: number;
  animation: boolean;
  animationSpeed: number;
}

export interface TitleConfig {
  text: string;
  position: Position;
  size: Size;
  style: TitleStyle;
  visible: boolean;
}

export const DEFAULT_TITLE: TitleConfig = {
  text: "The Title",
  position: { x: 0.5, y: 0.2 },
  size: { width: 0.8, height: 0.15 },
  style: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 72,
    color: "#c9a227",
    highlight: "#ffffff",
    opacity: 1,
    align: "center",
    lineHeight: 1.1,
    bold: true,
    italic: false,
    bevel: true,
    shadow: {
      enabled: true,
      color: "rgba(0,0,0,0.6)",
      blur: 8,
      x: 0,
      y: 4,
    },
    effect: "shimmer",
    effectDuration: 1,
    animation: true,
    animationSpeed: 3,
  },
  visible: true,
};

export const DEFAULT_BACKGROUND: BackgroundConfig = {
  type: "aurora",
  value: "aurora-1",
  brightness: 1,
  blur: 0,
  opacity: 1,
  visible: true,
};

export const DEFAULT_MEDIA: MediaConfig = {
  enabled: false,
  position: { x: 0.5, y: 0.5 },
  size: { width: 0.4, height: 0.35 },
  loop: true,
  autoplay: true,
  playing: false,
  startTime: 0,
  duration: 0,
  muted: true,
  volume: 0.8,
  opacity: 1,
  borderRadius: 0,
  feather: {
    enabled: false,
    lock: true,
    all: 0,
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  },
  lockedAspect: true,
  visible: true,
};

export const DEFAULT_CLOCK: ClockConfig = {
  enabled: false,
  position: { x: 0.9, y: 0.1 },
  size: { width: 0.2, height: 0.1 },
  style: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 48,
    color: "#ffffff",
    opacity: 1,
    shadow: {
      enabled: true,
      color: "rgba(0,0,0,0.5)",
      blur: 10,
      x: 0,
      y: 2,
    },
  },
  format: "12h",
  showSeconds: true,
  visible: true,
};

export const DEFAULT_BIBLE_SETTINGS: BibleSettings = {
  provider: "apiBible",
  apiBibleEndpoint: "https://rest.api.bible/v1",
  localJsonPath: "",
  defaultTranslationId: "78a9f6124f344018-01",
  translations: [
    {
      id: "78a9f6124f344018-01",
      name: "New International Version 2011",
      abbreviation: "NIV",
      provider: "apiBible",
      language: "English",
    },
  ],
};

export const DEFAULT_BIBLE: BibleConfig = {
  reference: "John 3:16",
  text: "",
  verses: [],
  currentVerseIndex: 0,
  versesPerSlide: 1,
  translation: DEFAULT_BIBLE_SETTINGS.defaultTranslationId,
  enabled: false,
  visible: true,
  showReference: true,
  showBackground: true,
  position: { x: 0.5, y: 0.5 },
  size: { width: 0.7, height: 0.3 },
  style: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 24,
    color: "#ffffff",
    opacity: 1,
    align: "center",
    lineHeight: 1.5,
    backgroundColor: "#000000",
    backgroundOpacity: 0.6,
    bold: false,
    italic: false,
    underline: false,
    shadow: {
      enabled: true,
      color: "rgba(0,0,0,0.5)",
      blur: 12,
      x: 0,
      y: 2,
    },
    wordWrap: true,
  },
  referenceStyle: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 14,
    color: "#ffffff",
    bold: true,
    italic: false,
    align: "center",
  },
};

export const BIBLE_VERSE_OBJECT_ID = "__animotimer_bible_verse__";
export const BIBLE_REFERENCE_OBJECT_ID = "__animotimer_bible_reference__";

export const DEFAULT_BIBLE_VERSE_OBJECT: TextBoxConfig = {
  id: BIBLE_VERSE_OBJECT_ID,
  text: "",
  fontFamily: DEFAULT_BIBLE.style.fontFamily,
  fontSize: DEFAULT_BIBLE.style.fontSize,
  color: DEFAULT_BIBLE.style.color,
  opacity: DEFAULT_BIBLE.style.opacity,
  align: DEFAULT_BIBLE.style.align,
  lineHeight: DEFAULT_BIBLE.style.lineHeight,
  letterSpacing: 0,
  bold: DEFAULT_BIBLE.style.bold,
  italic: DEFAULT_BIBLE.style.italic,
  underline: DEFAULT_BIBLE.style.underline,
  shadow: DEFAULT_BIBLE.style.shadow,
  glow: { enabled: false, color: "#ffffff", intensity: 10 },
  backgroundColor: DEFAULT_BIBLE.style.backgroundColor,
  backgroundOpacity: DEFAULT_BIBLE.showBackground ? DEFAULT_BIBLE.style.backgroundOpacity : 0,
  borderRadius: 0,
  borderWidth: 0,
  borderColor: "#ffffff",
  x: DEFAULT_BIBLE.position.x,
  y: DEFAULT_BIBLE.position.y,
  width: DEFAULT_BIBLE.size.width,
  height: DEFAULT_BIBLE.size.height,
  rotation: 0,
  locked: false,
  visible: DEFAULT_BIBLE.enabled && DEFAULT_BIBLE.visible,
  layer: 1,
};

export const DEFAULT_BIBLE_REFERENCE_OBJECT: TextBoxConfig = {
  id: BIBLE_REFERENCE_OBJECT_ID,
  text: DEFAULT_BIBLE.reference,
  fontFamily: DEFAULT_BIBLE.referenceStyle.fontFamily,
  fontSize: DEFAULT_BIBLE.referenceStyle.fontSize,
  color: DEFAULT_BIBLE.referenceStyle.color,
  opacity: 1,
  align: DEFAULT_BIBLE.referenceStyle.align,
  lineHeight: 1.3,
  letterSpacing: 0,
  bold: DEFAULT_BIBLE.referenceStyle.bold,
  italic: DEFAULT_BIBLE.referenceStyle.italic,
  underline: false,
  shadow: { enabled: false, color: "rgba(0,0,0,0.5)", blur: 10, x: 0, y: 2 },
  glow: { enabled: false, color: "#ffffff", intensity: 10 },
  backgroundColor: "#000000",
  backgroundOpacity: 0,
  borderRadius: 0,
  borderWidth: 0,
  borderColor: "#ffffff",
  x: DEFAULT_BIBLE.position.x,
  y: 0.7,
  width: DEFAULT_BIBLE.size.width,
  height: 0.08,
  rotation: 0,
  locked: false,
  visible: DEFAULT_BIBLE.enabled && DEFAULT_BIBLE.showReference,
  layer: 0,
};

export const DEFAULT_TEXT_BOX: TextBoxConfig = {
  id: "default-text",
  text: "New Text Box",
  x: 0.5,
  y: 0.5,
  width: 0.3,
  height: 0.12,
  rotation: 0,
  fontFamily: "Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
  fontSize: 32,
  color: "#ffffff",
  opacity: 1,
  align: "center",
  lineHeight: 1.3,
  letterSpacing: 0,
  bold: false,
  italic: false,
  underline: false,
  shadow: {
    enabled: true,
    color: "rgba(0,0,0,0.5)",
    blur: 10,
    x: 0,
    y: 2,
  },
  glow: {
    enabled: false,
    color: "#ffffff",
    intensity: 10,
  },
  backgroundColor: "#000000",
  backgroundOpacity: 0,
  borderRadius: 0,
  borderWidth: 0,
  borderColor: "#ffffff",
  locked: false,
  visible: true,
  layer: 0,
};

export const DEFAULT_SONG: SongConfig = {
  book: "new-song",
  number: 1,
  isAppendix: false,
  visible: false,
  showBackground: true,
  position: { x: 0.5, y: 0.15 },
  size: { width: 0.18, height: 0.12 },
  style: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 28,
    color: "#ffffff",
    opacity: 1,
    backgroundColor: "#000000",
    backgroundOpacity: 0.5,
    borderColor: "#ffffff",
    borderWidth: 0,
    borderRadius: 8,
    bold: false,
    shape: "rectangle",
    shadow: {
      enabled: true,
      color: "rgba(0,0,0,0.5)",
      blur: 10,
      x: 0,
      y: 2,
    },
  },
  label: "New Song",
};

export const DEFAULT_AUDIO: AudioConfig = {
  sound: "chime",
  volume: 0.7,
  enabled: true,
};

export const DEFAULT_PRESET: Preset = {
  id: "default",
  name: "Standard Default",
  favorite: false,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  timer: DEFAULT_TIMER,
  message: DEFAULT_MESSAGE,
  title: DEFAULT_TITLE,
  background: DEFAULT_BACKGROUND,
  media: DEFAULT_MEDIA,
  clock: DEFAULT_CLOCK,
  bible: DEFAULT_BIBLE,
  song: DEFAULT_SONG,
  objects: [DEFAULT_BIBLE_REFERENCE_OBJECT, DEFAULT_BIBLE_VERSE_OBJECT],
  theme: "system",
  audio: DEFAULT_AUDIO,
};

export const STARTER_PRESETS: Preset[] = [
  { ...DEFAULT_PRESET, id: "sabbath", name: "Sabbath Service" },
  { ...DEFAULT_PRESET, id: "bible-study", name: "Bible Study" },
  { ...DEFAULT_PRESET, id: "youth", name: "Youth Service" },
  { ...DEFAULT_PRESET, id: "passover", name: "Passover" },
  { ...DEFAULT_PRESET, id: "conference", name: "Conference" },
  { ...DEFAULT_PRESET, id: "seminar", name: "Seminar" },
  { ...DEFAULT_PRESET, id: "wedding", name: "Wedding" },
  { ...DEFAULT_PRESET, id: "funeral", name: "Funeral" },
  { ...DEFAULT_PRESET, id: "special", name: "Special Event" },
  { ...DEFAULT_PRESET, id: "custom", name: "Custom Event" },
];

export function createPreset(name: string): Preset {
  return {
    ...DEFAULT_PRESET,
    id: crypto.randomUUID(),
    name,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function formatTime(totalSeconds: number): string {
  const h = Math.floor(Math.abs(totalSeconds) / 3600);
  const m = Math.floor((Math.abs(totalSeconds) % 3600) / 60);
  const s = Math.floor(Math.abs(totalSeconds) % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function formatTimeFull(totalSeconds: number): string {
  const negative = totalSeconds < 0;
  const abs = Math.abs(totalSeconds);
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = Math.floor(abs % 60);
  const sign = negative ? "-" : "";
  return `${sign}${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function parseTimeInput(input: string): number {
  const parts = input.split(":").map((p) => parseInt(p, 10));
  if (parts.some(isNaN)) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}
