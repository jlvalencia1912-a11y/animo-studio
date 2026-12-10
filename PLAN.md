# Animo Studio — Master Implementation Plan
(ProPresenter-inspired transformation — living document, updated after each phase)

## Status legend
`[done]` completed & tested · `[wip]` partial · `[ ]` planned

---

# 1. AUDIT (Phase 1 — complete)

## 1.1 Stack
Tauri 2 + React 19 + TypeScript + Vite 7 + Tailwind 4 + zustand(persist).
Rust backend: media file scanning (lofty tags), tiny_http localhost media server,
yt-dlp/ffmpeg bundled binaries, tray, keyring. Platforms: macOS + Windows (CI).

## 1.2 What exists today (verified working at merge time)

### Player half (`src/`, store key `animo-media-player`)
- Library: folder monitoring + rescan, dedupe by path, sections (New Songs, Appendix,
  Sabbath Morning/Afternoon/Evening, etc.), playlists, video order, hearts/ratings
- Playback: module-level HTMLAudio + WebAudio EQ chain (survives UI unmount),
  localhost media server w/ IPC-blob fallback on Windows, ALAC→MP3 transcode
- yt-dlp "add from link", mic recording, tag editor (lofty write), play history
- Extra windows (query-param routing): mini player, video popup, banner display
- Tray + close-to-tray, native menu, media keys (Media Session)

### Timer half (`src/timer/`, store key `animotimer-storage`)
- Canvas object model — normalized `Transform` (x,y,w,h in 0..1): Timer, Message,
  Title, Clock, Media (video/image panel w/ edge feather), Bible verse+ref text boxes,
  Song box, Logo, QRCode, freeform TextBox. z-order, drag/resize via react-rnd
- Backgrounds: 39 bundled images, solid colors, gradients, custom images/videos
- Presets: full-canvas snapshots incl. STARTER_PRESETS (Sabbath Service, Bible Study,
  Youth, Passover, Conference, Seminar, Wedding, Funeral, Special, Custom);
  import/export `.animopreset`
- Presentation output: separate `?presentation=true` window, state broadcast over
  Tauri events (`broadcastPresentationState`), Apply workflow (edit ≠ live),
  fullscreen/monitor moving, cursor auto-hide
- Timer engine: countdown, quick-add (+5s…+30m), finish sounds (synthesized), animations
- Bible: providers api.bible / bible-api.com / localJson / custom, keychain API key,
  verse objects auto-synced to canvas text boxes
- Songs: New Song 1–484 + Appendix 1–57 numbering/display logic
- Splash screen, interface scaling, theme selector

## 1.3 Key architectural assets to REUSE (do not rewrite)
- `PresentationState` (types.ts) — already a centralized presentation-engine state
- The event broadcast operator→audience channel — already separates the two displays
- Canvas overlay renderers — become slide-element renderers
- `Transform` normalized positioning — resolution-independent slide layout
- MediaConfig feather/positioning — satisfies "advanced video presentation" reqs
- Player audio engine — already singleton, survives mode switches

## 1.4 Gaps vs. the target product
1. No concept of a **slide** or **sequence** — a preset is a single scene
2. No presentation library (save/duplicate/rename/import/export multi-slide decks)
3. No playlist/service planning across mixed content types
4. No stage display (speaker view: current/next/clock/notes)
5. No inspector panel (property editing is per-panel in the timer sidebar)
6. No undo/redo
7. No slide transitions between scenes (only opacity fade of whole canvas)
8. Songs = numbering only, no lyrics store/slide generation yet
9. Bible generates overlay text, but no multi-verse slide sequencing in a deck
10. Theme system exists (light/dark) but no slide-design theme templates
11. Known legacy bugs to not reintroduce: Windows Bible verse text missing, video
    preset sync on Windows, presentation window dragging, audio echo (editor vs
    output double playback), Logo 4 hiding Bible text

## 1.5 Data preservation notes
- Both zustand stores persist in localStorage — keep keys unchanged.
- Timer presets are single-scene; migration: preset → one-slide presentation.

---

# 2. TARGET ARCHITECTURE (Phase 2)

## 2.1 Core model (new `src/engine/types.ts`)
```
SlideElement = reuse timer's CanvasObject + Timer/Message/Title/Clock/Bible/Song configs
Slide = { id, kind, background, media, elements[], duration?, transition, notes }
  kind: "custom" | "text" | "image" | "video" | "audio" | "bible" | "song" | "timer" | "announcement"
Presentation = { id, name, slides: Slide[], createdAt, updatedAt, themeId? }
ServicePlaylist = { id, name, items: (presentationRef | mediaRef | timerRef)[] }
```

## 2.2 Central engine (`src/engine/`)
- `engineStore` (zustand): presentation library, active presentation, slide selection,
  live state, output state — the single authority
- `liveEngine`: owns "what is on the audience output NOW" — slide index + element states
  + timer state + media state; apply/commit model preserved from AnimoTimer
- `playbackBridge`: ONE authoritative media playback; audience window renders output,
  editor monitors — never two independent players of the same media
- `outputBus`: Tauri event channel operator→windows (audience, stage, preview)
- Reuses: timer broadcast, player audio engine, convertFileSrc media access

## 2.3 Modules (left sidebar navigation, replaces Player/Timer mode switch)
1. **Present** (default landing) — the workspace
2. **Media** — the player library (existing UI, embedded as a module)
3. **Bible** — scripture lookup → slide generation
4. **Songs** — song library → slide generation
5. **Timer** — standalone timer editor/presets (existing, embedded)
6. **Themes** — slide design themes/templates
7. **Stage** — stage display layout editor
8. **Settings** — merged settings

The old `appMode` player/timer switch is retired once Present+Media modules cover both.

## 2.4 Windows
- `main` — operator workspace
- `?presentation=true` — audience output (existing, extended for slides)
- `?stage=true` — stage display (new)
- mini/video/banner popups unchanged

---

# 3. ROADMAP

## Milestone A — Foundation `[done]`
- A1. Engine types + engineStore + presentation CRUD (create/save/duplicate/rename/
  import/export JSON), autosave + recovery snapshot
- A2. Preset migration: existing timer presets import as one-slide presentations
- A3. Module shell: left sidebar navigation, Present as default; keep player+timer
  modules fully working inside the shell (no feature loss)

## Milestone B — Slide workspace `[done]`
- B1. Slide strip (bottom): thumbnails, reorder drag-drop, add/duplicate/delete/copy-paste
- B2. Canvas editor reuses existing overlays, edits the SELECTED slide
- B3. Right inspector: transform/opacity/font/color/layer per selected element
- B4. Undo/redo (command stack over engineStore)
- B5. Top toolbar: presentation selector, save, undo/redo, theme, output selector,
  Apply, Live indicator

## Milestone C — Live output `[done]`
- C1. Audience window renders slides from liveEngine (text/image/video/timer/clock/bible/song)
- C2. Go Live / next / prev / clear / blackout / freeze
- C3. Transitions (fade/cut/slide) between slides
- C4. Monitor selection + fullscreen + reconnect (existing logic, generalized)

## Milestone D — Media integration `[done]`
- D1. Media library module embedded (existing player UI in module frame)
- D2. Drag media from library onto slide strip → creates video/audio/image slides
- D3. Single playback authority: output window owns rendering; editor preview monitors
  (echo regression test — the old bug)
- D4. Independent media volume per slide; background playback for audio items

## Milestone E — Timer integration `[done]`
- E1. Timer slides: countdown/count-up/break timer as native slide kind
- E2. All existing presets/import/export preserved via migration
- E3. Timer controls available in live operator bar (start/pause/reset/+time)

## Milestone F — Bible & Songs `[done pending user test]`
- F1. Bible module: search/select verses → generate scripture slides into deck
  (multi-verse sequencing, prev/next scripture live navigation)
- F2. Songs module: lyrics store, verse/chorus organization → one slide per section,
  sequence editing; send-to-audience direct
- F3. Regression tests: Windows verse text visible, Logo-4 interaction

## Milestone G — Stage display `[done pending user test]`
- G1. `?stage=true` window: current content, next slide, countdown, clock, notes
- G2. Layout editor: reposition/resize elements, save layout presets

## Milestone H — Themes & design system `[done pending user test]`
- H1. Theme = named bundle of fonts/colors/backgrounds/effects applicable to slides
- H2. Template presentations; workspace panel resizing; polish (Apple-inspired dark/light)

## Milestone I — Hardening `[ ]`
- I1. Offline operation audit, memory/media loading audit
- I2. Windows + Linux verification builds via CI
- I3. Full test script from directive Phase 13
- I4. Release packaging as Animo Studio installers

---

# 4. EXECUTION LOG
(newest first — what was done, what tested, what's next)

- 2026-12-14 — **Milestone H [done pending user test]**. H1: `Theme` model (fonts +
  colors + background + shadow, deliberately NO sizes/positions — applying a theme
  reskins without ever breaking layout). Five built-ins in the congregation's own
  vocabulary (Sabbath Service, Family Night, Bible Study, High Contrast, Evening
  Vespers) using real background assets + font stacks from the timer font list.
  Built-ins are code — persisted custom themes merge underneath them on rehydration.
  Slide inspector Theme section: picker, Apply-to-slide / Apply-to-all (records
  `presentation.themeId`), save-slide-look-as-theme, delete for customs. Scripture
  objects re-sync through `applyBiblePatch` inside the reskin so verse/reference
  can never diverge. H2: template presentations — New presentation button now opens
  a picker (Blank / Sabbath Service / Family Night / Bible Study) producing starter
  decks with the matching theme pre-applied. Workspace panel resizing: inspector
  width (200–480) and slide-strip height (96–320) drag handles, persisted in
  localStorage via `usePanelSize`.

- 2026-12-07 — **Milestone F [done pending user test]**. Bible & Songs modules live in
  the module rail. F1: Bible module — book/chapter/verses lookup with translation picker
  (reuses the timer bible provider stack incl. keychain API key + chapter cache), verse
  preview grouped by slide, one slide per verse (1–3 per slide selectable) generated into
  any deck; because sequencing is deck-level, live prev/next IS scripture navigation.
  Scripture renders through `BibleOverlay` inside `PresentationView` — the old
  object-sync mechanism (`BIBLE_VERSE_OBJECT_ID` text boxes) is bypassed entirely in the
  engine path, which eliminates the Windows missing-verse-text bug class (single shared
  renderer, no sync to fail) and the Logo-4 interaction (verse text is a scene element,
  not a layerable object). Objects now render sorted by `layer` ascending so the
  inspector's Layer control is authoritative. Scripture is a selectable/movable/hideable
  scene element in the workspace. F2: Songs module — persistent lyrics library in the
  engine store (songs with labeled sections: verse/chorus/bridge freeform), section
  editor with reorder/delete, one slide per non-empty section (song title small on top,
  lyrics centered large), sequence editing = section ordering, plus per-section
  **Send live** direct-to-audience ad-hoc output (`sendAdhocSlideLive`, no deck needed).
  New engine actions: `insertSlides` (bulk, single undo step), songs CRUD,
  `sendAdhocSlideLive`. Verified: tsc + build clean; generator unit tests (18 pass) and
  render-level regression tests (verse text renders, reference renders, verse survives a
  layer-4 logo) run through esbuild+node against the real components. Next: user test of
  the full flow, then Milestone G (stage display).

- 2026-12-07 — **Scripture fidelity follow-up**. Users style scripture in the timer with
  the OBJECT-based model (verse text + reference line are independent draggable text
  objects synced from the bible config) — so generation now clones the timer preset's
  ENTIRE scene per verse group (background, objects, fonts, positions — "exactly as made
  in the timer"), re-syncing each slide's objects to its own verse group. The engine
  replicates the timer's object sync (`engine/bibleScene.ts`): every workspace bible edit
  (passage load, fonts, visibility, Delete-key hide, Elements toggles) routes through
  `applyBiblePatch` so config and visible objects never diverge. Scripture inspector gains
  Previous/Next verse navigation with chapter-edge extension (chapter cache makes it
  instant). `BibleOverlay` in PresentationView is now only a FALLBACK for slides without
  synced objects — copied scenes render through their objects, no double text. Clock
  elements gain a show-seconds toggle. Known small gap: slides loaded BEFORE this build
  need one "Reload passage" press to heal their object text. Verified: tsc, build, and
  generator/sync unit tests (13 pass).

- 2026-12-07 — **Scripture UX round 2**. The standalone Bible rail module was REMOVED
  (verses flow Timer → Send to Present instead; users with it persisted are redirected
  to Present). Selecting the verse or reference OBJECT on the canvas now exposes the
  full passage manager (book/chapter/verses/translation/reload + Previous/Next verse
  navigation + independent verse/reference font styling) — the passage controls are
  reachable wherever the user clicks. Bible objects can no longer be truly deleted
  (that would break the sync pipeline); Delete key and the inspector button both hide
  them instead. Verse/reference text changes now fade in (keyed-remount CSS animation
  in TextBoxOverlay) so navigation reads as a crossfade in the workspace, timer canvas,
  and audience output alike. Verified: tsc + build pass.

- 2026-12-07 — **Live scripture navigation**. The slide inspector's Background picker is
  REMOVED (scenes are built in the timer and cloned wholesale — a separate per-slide
  background editor in Present contradicts that model). Verse navigation is now a
  LIVE operation: `syncLiveSlideFromDeck` re-clones the deck slide into the live
  snapshot when the navigated slide is the current output, so Previous/Next verse
  reaches the audience immediately without an Apply press — while ordinary edits
  (fonts, positions) correctly stay behind Apply. Same wiring will serve songs.

- 2026-12-07 — **Milestone G [done pending user test]**. Stage display window
  (`?stage=true`, label `stage`) — the operator confidence monitor: current slide
  render, next-slide preview, live countdown with state colors (running green /
  paused amber / finished red), wall clock with seconds + half-size meridiem, and
  speaker notes. G2 layout editor: every panel drags by its title strip and resizes
  by its corner grip, arrangement persists to localStorage; named presets (Default,
  Notes focus, Timer focus) in the header dropdown. LivePayload extended with
  nextSlide + presentationName and now broadcasts to BOTH audience and stage labels;
  stage reuses the audience-ready handshake. Toolbar gains a projector button
  (always visible — operators open the stage display before going live). Notes
  already existed on slides (`slide.notes`, inspector textarea). Verified: tsc +
  build pass; visual test pending.

- 2026-12-08 — **PowerPoint/PDF import + remote control**. Cross-platform pipeline
  (no Keynote — automation proved modal-fragile and macOS-only): LibreOffice headless
  converts .pptx/.ppt/.odp to PDF (private profile dir so a running GUI instance
  can't steal the conversion), pdf.js rasterizes pages to PNGs in the webview, each
  image becomes a full-bleed media slide — afterwards they are ordinary slides for
  live output, stage display current/next, everything. PDFs import directly with no
  LibreOffice dependency. Slide strip gains an Import button with progress/errors.
  LibreOffice auto-detected per-OS (installed to ~/Applications on this Mac).
  Workspace arrow/PageUp/PageDown/space keys now drive liveNext/livePrev while live —
  the keys presentation remotes emulate, so clickers work out of the box.
  Verified: tsc, build, cargo check, LibreOffice conversion of a test deck.

- 2026-12-07 — **Milestone E [done pending user test]**. Timer slides are now native
  workspace slide types: the slide strip timer menu creates countdown, count-up, and
  break-timer slides (break slides include a live `Back at {return}` message), and the
  inspector exposes timer mode + duration. Existing migrated presets remain valid;
  missing `timer.mode` values are treated as countdowns. Live output now carries an
  authoritative wall-clock timer runtime over the operator→audience channel, so the
  audience window counts locally without leaking edit-preview state. Live operator bar
  gets timer time display, start/pause/resume/restart, reset, and +30s/+1m/+5m controls
  whenever the live slide has a visible timer. Also tightened the live-output model:
  `live.slide` is now an immutable snapshot updated by Go Live/slide changes/Apply, so
  timer/media controls and broadcasts cannot accidentally push unapplied edits.
  Verified: `tsc`, production build, and a temporary runtime test covering countdown,
  pause, +time, reset, count-up, break-slide creation, legacy mode fallback, and
  edit/Apply isolation. Next: user test in the real two-window workflow, then Milestone F.

- 2026-12-06/07 — **Milestone D [done]**. Media library integrated into Present:
  collapsible media drawer, drag/drop onto strip/canvas, media-slide creation, inspector
  source/autoplay/volume/mute/loop controls, audio files as sound-only media, broader
  video extension support, path-based media rendering, and authoritative audience-only
  playback so editor previews cannot echo. Live toolbar gained media play/pause; Apply
  no longer restarts an in-progress video.

- 2026-12-06 — **Milestone C [done]**. Audience output window (`?output=true`) renders
  live slide snapshots with cut/fade/slide transitions, blackout/clear/freeze controls,
  fullscreen/monitor movement, Escape safety, cursor hiding only in fullscreen, and
  operator Go Live/prev/next/Apply/Stop controls. Follow-up UX fixes made Apply jump to
  the operator's selected slide and kept windowed output usable on one screen.

- 2026-12-06 — **Milestone B [done pending user test]**. Slide workspace live in the
  Present module: WYSIWYG canvas editor (reuses PresentationView read-only + transparent
  interaction layer — click select, drag move, corner resize; lazy undo snapshots so plain
  clicks don't pollute history), right inspector (element props per type: transform,
  opacity, font, color, layer, rotation, media volume/loop/mute, timer seconds, text;
  slide-level: name/transition/auto-advance/notes + full background editor — solid/gradient/
  aurora/waves/image incl. bundled library), bottom slide strip (live thumbnails rendered
  with PresentationView, drag-reorder, add/duplicate/copy/paste/delete), top toolbar
  (presentation switcher, undo/redo with ⌘Z/⌘⇧Z + copy/paste ⌘C/⌘V, add-text-box,
  auto-save indicator). Undo/redo = snapshot stack over presentations (cap 50, covers
  mutateSlide + all slide ops). Debounced persist (1s) so drags don't hammer localStorage.
  Object coords are top-left flat x/y vs scene elements center position+size — normalized
  in sceneUtils. Verified: tsc + vite build clean. Honest scope: Apply/Live/output selector
  deliberately absent (Milestone C — no dead buttons); can't add image/video elements yet
  (Milestone D); bible/song content editing still lives in the Timer module.
  Next: user check-in, then Milestone C (live output).

- 2026-12-06 — **Milestone A [done]** Engine model
  (`src/engine/types.ts` — Slide/Presentation reuse the timer scene shape losslessly),
  central `engineStore` (key `animo-studio-engine`; zustand persist = inherent autosave
  + crash recovery), full presentation CRUD + JSON import/export (`.animopresentation`),
  preset migration (`migrate.ts` — kind inference, lossless scene copy, one-click import
  of existing timer presets). Module shell live: left `ModuleRail` (Present/Media/Timer +
  Settings), Present is the default landing module, player+timer embedded unchanged,
  PlayerBar in media module, player keyboard shortcuts scoped to media module.
  Present home v1: library (search/favorite/rename/duplicate/delete/import/export) +
  slide sequence list (add/duplicate/delete/reorder). Verified: `tsc` clean, `vite build` clean.
  Next: user check-in, then Milestone B (slide workspace: canvas editor on selected slide,
  inspector, undo/redo, top toolbar, drag-drop slide strip).

- 2026-12-06 — Merge complete: player+timer in one app, Animo Studio branding,
  mode switcher. Audit written, plan approved-by-directive. Next: Milestone A.
