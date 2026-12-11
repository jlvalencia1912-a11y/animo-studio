# Lower-Thirds Banner — Artwork Spec

Use this when creating your own banner designs for Animo Studio.
Import with: Songs → Design → **Import design…**

## Canvas

- **1920 × 1080 px** (any 16:9 works — 1024×576 minimum, 1920×1080 recommended for sharp projectors)
- **PNG with transparency** — the whole frame is the canvas; everything transparent shows whatever is behind the lyrics (slides, videos, cameras)
- The artwork is a **full-stage overlay**: draw the strip, the badge circle, any flourishes exactly where they should appear on screen

## Reserved zones — keep these clear of clutter

### 1. Text zone (the lyric line goes here)
- Centered horizontally at **x = 47%** of frame width (px 902 of 1920)
- Vertically centered at **y = 90%** of frame height (px 972 of 1080)
- Text spans up to **72% of frame width** — keep a clear, even background in the rectangle roughly **x 210–1600, y 920–1030**
- One or two lines of bold text must fit — don't place busy artwork there
- **Text color is automatic**: at import, Animo samples this zone — light artwork gets dark navy text, dark artwork gets white text. So make the zone either clearly light or clearly dark, not a mix

### 2. Badge circle (the song number goes here)
- Circle center at **x = 90.8%, y = 14.6%** (px 1744, 158 of 1920×1080)
- Circle diameter ≈ **190 px** (10% of frame width)
- The number (large) and book caption (small, e.g. NEW SONG / APPENDIX) render **inside** the circle in white — fill the circle with a mid-to-dark color so white reads well
- If your design has no circle, the number still renders at that spot — so either include the circle or accept floating text

## Tips

- Bottom-anchored strips read best — the congregation's eyes are already there
- Glows/shadows outside the strip are fine — transparency is honored everywhere
- Export at final size; the image is stretched exactly to the output frame, so nothing should be cropped
- The bundled `public/lyrics/banner-main.png` is a working reference — copy it as a template
