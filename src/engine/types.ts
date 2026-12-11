// Central presentation-engine model for Animo Studio.
// A Slide reuses the entire AnimoTimer canvas scene shape (timer/message/title/
// background/media/clock/bible/song/objects) so every existing renderer and
// overlay component works on slides unchanged.
import type {
  TimerConfig,
  MessageConfig,
  TitleConfig,
  BackgroundConfig,
  MediaConfig,
  ClockConfig,
  BibleConfig,
  SongConfig,
  CanvasObject,
} from "../timer/types";

export type SlideKind =
  | "custom"
  | "text"
  | "image"
  | "video"
  | "audio"
  | "bible"
  | "song"
  | "timer"
  | "announcement";

export type SlideTransition = "cut" | "fade" | "slide-left" | "slide-up";

/** A single scene in a presentation sequence. The scene fields mirror the
 *  timer Preset canvas exactly — this is deliberate, so a timer preset
 *  migrates losslessly into a one-slide presentation. */
export interface Slide {
  id: string;
  kind: SlideKind;
  /** Optional display label in the slide strip (defaults to kind label). */
  name?: string;
  timer: TimerConfig;
  message: MessageConfig;
  title: TitleConfig;
  background: BackgroundConfig;
  media: MediaConfig;
  clock: ClockConfig;
  bible: BibleConfig;
  song: SongConfig;
  objects: CanvasObject[];
  /** Speaker notes shown on the stage display. */
  notes?: string;
  /** Auto-advance after N seconds; undefined = manual advance. */
  duration?: number;
  transition?: SlideTransition;
}

export interface Presentation {
  id: string;
  name: string;
  slides: Slide[];
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  themeId?: string;
}

/** A theme is a named reskin: fonts + colors + background + shadow. It
 *  deliberately carries NO sizes or positions — applying a theme changes how
 *  slides look, never how they are laid out. */
export interface Theme {
  id: string;
  name: string;
  builtin?: boolean;
  background: BackgroundConfig;
  /** Title element. */
  title: { fontFamily: string; color: string };
  /** Body text: message, scripture verse, song lyrics, plain text boxes. */
  body: { fontFamily: string; color: string };
  /** Accent text: timer, clock, scripture reference line. */
  accent: { fontFamily: string; color: string };
  shadow: { enabled: boolean; color: string; blur: number; x: number; y: number };
  createdAt: number;
  updatedAt: number;
}

/** A service/event plan mixing presentations and loose media — comes in a
 *  later milestone; type defined now so the model is stable. */
export interface ServicePlaylist {
  id: string;
  name: string;
  items: ServiceItem[];
  createdAt: number;
  updatedAt: number;
}

export type ServiceItem =
  | { type: "presentation"; presentationId: string }
  | { type: "media"; trackId: string }
  | { type: "timer"; durationSeconds: number; label?: string };

/** A song in the lyrics library (Milestone F). Sections are the singable
 *  units — verses, choruses, bridges — each becoming one slide when the
 *  song is added to a presentation. The label is freeform so churches can
 *  use their own conventions ("Verse 1", "Chorus", "Estribillo", …). */
export interface SongSection {
  id: string;
  label: string;
  text: string;
}

export interface Song {
  id: string;
  title: string;
  author?: string;
  /** Hymn-book numbering — imported .pro songs carry their book + number so
   *  slides can render the circular number badge and operators can find
   *  songs the way the congregation calls them out ("New Song 132"). */
  number?: number;
  book?: "new-song" | "appendix";
  /** Custom background behind the lyrics — image, video, color or gradient.
   *  Overrides the default-scene background on every generated lyric slide;
   *  undefined keeps the standard look. */
  background?: import("../timer/types").BackgroundConfig;
  /** Lower-thirds design preset for this song's overlay — undefined uses
   *  the default Modern Church artwork. */
  design?: string;
  sections: SongSection[];
  createdAt: number;
  updatedAt: number;
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}
