// Generates the Animo Studio app icon: a countdown ring (timer) wrapped
// around the waveform bars (music) on a dark rounded square.
// Usage: node scripts/gen-icon.mjs && npx tauri icon src-tauri/icons/icon.png
import sharp from "sharp";
import fs from "node:fs";

const S = 1024;

// Arc math: r=360 ring, 75% sweep with rounded caps, gap at bottom-right.
// Ring circumference = 2*pi*360 ≈ 2262. 75% ≈ 1696.
function ringSvg(cx, cy, r, width, id) {
  const circ = 2 * Math.PI * r;
  const arc = circ * 0.75;
  return `
  <g transform="rotate(-90 ${cx} ${cy})">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
      stroke="url(#${id})" stroke-width="${width}"
      stroke-linecap="round"
      stroke-dasharray="${arc} ${circ}" />
  </g>`;
}

// Knob dot at the end of the arc (270° sweep from top => ends at 180°=left
// going clockwise: start top, sweep clockwise 270° ends at right side).
// start = top (angle -90). end angle = -90 + 270 = 180 => point at left.
function polar(cx, cy, r, deg) {
  const rad = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function waveform(cx, cy, scale, id) {
  // 5 bars in the "A" silhouette, centered on cx,cy. Unit bar w=56, gap 34.
  const w = 56 * scale, gap = 34 * scale;
  const heights = [110, 210, 330, 210, 110].map((h) => h * scale);
  const totalW = 5 * w + 4 * gap;
  const x0 = cx - totalW / 2;
  return heights
    .map((h, i) => {
      const x = x0 + i * (w + gap);
      const y = cy - h / 2;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w / 2}" fill="url(#${id})"${i === 0 || i === 4 ? ' opacity="0.75"' : ""}/>`;
    })
    .join("\n  ");
}

function masterSvg({ withBg = true, size = S }) {
  const k = size / S; // scale factor
  const cx = size / 2, cy = size / 2;
  const r = 330 * k;
  const width = 64 * k;
  const [ex, ey] = polar(cx, cy, r, 180 - 90); // end of sweep point
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="ring" x1="0" y1="0" x2="${size}" y2="${size}">
      <stop offset="0%" stop-color="#a78bfa"/>
      <stop offset="50%" stop-color="#7c6cf5"/>
      <stop offset="100%" stop-color="#38bdf8"/>
    </linearGradient>
    <radialGradient id="bgGlow" cx="50%" cy="42%" r="65%">
      <stop offset="0%" stop-color="#1c1c30"/>
      <stop offset="100%" stop-color="#12121c"/>
    </radialGradient>
  </defs>
  ${
    withBg
      ? `<rect x="${8 * k}" y="${8 * k}" width="${size - 16 * k}" height="${size - 16 * k}" rx="${224 * k}" fill="url(#bgGlow)"/>
  <rect x="${8 * k}" y="${8 * k}" width="${size - 16 * k}" height="${size - 16 * k}" rx="${224 * k}" fill="none" stroke="url(#ring)" stroke-width="${6 * k}" opacity="0.6"/>`
      : ""
  }
  ${ringSvg(cx, cy, r, width, "ring")}
  <circle cx="${ex}" cy="${ey}" r="${width * 0.62}" fill="#38bdf8"/>
  ${waveform(cx, cy, k * 0.9, "ring")}
</svg>`;
}

const icon = Buffer.from(masterSvg({ withBg: true }));
await sharp(icon).png().toFile("src-tauri/icons/icon.png");
await sharp(icon).png().toFile("app-icon.png");

// Splash logo: glyph without the dark square, on transparent bg
const splash = Buffer.from(masterSvg({ withBg: false }));
await sharp(splash).png().toFile("public/splash-logo.png");

console.log("icons written");
