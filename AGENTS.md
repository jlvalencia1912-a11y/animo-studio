# Animo Studio

Merged app: **Animo Media Player** (media library/player) + **AnimoTimer** (presentation
countdown timer) in one Tauri 2 + React 19 + TypeScript + Vite + Tailwind 4 + zustand app.
The original apps still live in `../AnimoMediaPlayer` and `../AnimoTimer` — do not port
fixes back automatically; this repo is the one going forward.

## Commands
- Dev: `npm run tauri dev` (vite on port 1430)
- Typecheck: `npx tsc` · Build: `npm run build` · Rust check: `cargo check --manifest-path src-tauri/Cargo.toml`

## Layout
- `src/` — media player (was AnimoMediaPlayer, mostly unchanged): `App.tsx`, `components/`, `lib/`, `store.ts`
- `src/timer/` — presentation timer (was AnimoTimer, internal structure preserved): `components/`, `store/`, `bible/`, `utils/`, `hooks/`, `config/`, `types.ts`, `TimerApp.tsx`
- Two independent zustand stores: player `useAppStore` (key `animo-media-player`) and timer (key `animotimer-storage`). Keys kept for data continuity.

## Mode switching
- `appMode: "player" | "timer"` in the player store (persisted); segmented control in the header.
- Player global keyboard shortcuts are disabled while `appMode === "timer"` (guard in App.tsx keydown handler).
- Audio keeps playing in timer mode — the audio engine is module-level in `src/lib/player.ts`, not React.

## Windows (query-param routing in src/main.tsx)
- main: combined app · `?mini=true` mini player · `?video=true` video popup · `?banner=true` banner display · `?presentation=true` timer presentation output (renders `timer/components/Layout`, which detects the param itself)

## Theme
- ONE theme system: static `@theme` tokens in `src/index.css`, dark default, light via `html.light` class.
- Player settings.theme drives it at startup; the timer SettingsPanel theme selector also writes the same `light` class (last change wins — unify properly someday).
- Timer components use the same semantic tokens (bg-surface, text-muted-foreground…), so they take the player palette. `--color-muted` was added for the timer.

## Rust
- All MediaPlayer commands + timer's keyring commands (`set/get/delete_bible_api_key`, `allow_bible_library_path`).
- KEYRING_SERVICE intentionally left as `com.luisvalencia.animotimer` so users keep their stored API.Bible key.
- Plugins: dialog, fs, opener, shell, window-state (skip_initial_state "presentation"), notification, store, process.
- CSP includes bible-api.com + rest.api.bible (connect) and Google fonts (font/style).

## Gotchas
- lucide-react is 1.x — brand icons removed; use `CirclePlay` not `Youtube`.
- Internal timer ids like `__animotimer_bible_verse__` and the `.animopreset` export extension are stable identifiers — do NOT rename (breaks saved presets).
- Timer backgrounds live in `public/backgrounds/` (39 images, referenced by `src/timer/config/backgrounds.ts`).

## Church context (user's congregation)
- Sabbath-keeping: services are Saturday, not Sunday — say "Sabbath", never "Sunday service".
- Event naming: "Family Night" not "Youth Night" — use their terminology in examples,
  template content, and theme presets.

## Data migration (NOT done yet)
Existing users' player library + timer presets live in the old apps' localStorage under
the old bundle ids (`com.animo.mediaplayer`, `com.luisvalencia.animotimer`). Animo Studio
(`com.animo.studio`) starts blank. Needs a migration story before shipping to the user.

## Cleanup rule (user preference)
After shipping a release build (or when asked to save space), delete regenerable
artifacts: `src-tauri/target/` (~4.7 GB), `dist/`, and `.DS_Store` files.
Never delete `src-tauri/binaries/` (bundled yt-dlp + ffmpeg — required),
`node_modules/`, `.git/`, or source files.

## Dev URL gotcha (cost us a scare)
`devUrl` in `src-tauri/tauri.conf.json` must stay `http://localhost:1430` — WebKit
scopes localStorage by origin, so switching to `127.0.0.1` (or any other host)
orphans all existing dev data (presentations, timer presets, library). Vite binding
only to IPv6 `::1` is fine — WKWebView reaches it via localhost.
Keep `@tauri-apps/*` npm packages on the same minor line as the Rust crates in
`src-tauri/Cargo.toml` — a mismatch (e.g. api 2.13 vs crate 2.12) crashes the whole
React tree at startup with a blank white window.
