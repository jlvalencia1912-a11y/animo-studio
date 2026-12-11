// The independent lyric overlay — Layer 4 of the output composition. Renders
// the lower-third banner, sphere badge, and the current lyric line ABOVE
// whatever content is live. It owns no media and never rebuilds the slide
// underneath: stepping lines is a pure text swap in a persistent layer,
// which is why video backgrounds keep playing uninterrupted.
import type { LivePayload } from "./liveSync";

type Lyrics = NonNullable<LivePayload["lyrics"]>;

function box(
  x: number,
  y: number,
  width: number,
  height: number,
  stageW: number,
  stageH: number,
): React.CSSProperties {
  return {
    position: "absolute",
    left: (x - width / 2) * stageW,
    top: (y - height / 2) * stageH,
    width: width * stageW,
    height: height * stageH,
  };
}

export function LyricOverlay({
  lyrics,
  stageW,
  stageH,
}: {
  lyrics: Lyrics;
  stageW: number;
  stageH: number;
}) {
  const line = lyrics.lines[lyrics.index];
  if (!line) return null;
  const base = Math.min(stageW, stageH);
  const px = (units: number) => (base * units) / 300;
  const isTitle = line.isTitle;

  const centerText: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    overflow: "hidden",
    margin: 0,
    userSelect: "none",
  };

  return (
    <div className="absolute inset-0" style={{ pointerEvents: "none" }}>
      {/* banner strip — bottom-anchored, edge-to-edge with slight overscan */}
      <img
        src="/lyrics/lyric-strip.png"
        alt=""
        draggable={false}
        style={{
          ...box(0.5, 0.9088, 1.0, 0.1824, stageW, stageH),
          objectFit: "fill",
        }}
      />
      {/* lyric line — white, bold; title larger and italic */}
      <div
        style={{
          ...box(0.47, 0.905, 0.72, 0.115, stageW, stageH),
          ...centerText,
          color: "#ffffff",
          fontWeight: "bold",
          fontStyle: isTitle ? "italic" : "normal",
          fontSize: px(isTitle ? 17 : 14),
          lineHeight: 1.25,
          whiteSpace: "pre-wrap",
          textShadow: "0 2px 6px rgba(0,0,0,0.65)",
        }}
      >
        {line.text}
      </div>
      {/* sphere badge + number + book caption — hymn-book songs only */}
      {lyrics.number != null && (
        <>
          <img
            src="/lyrics/lyric-badge.png"
            alt=""
            draggable={false}
            style={{
              ...box(0.905, 0.115, 0.095, 0.169, stageW, stageH),
              objectFit: "fill",
            }}
          />
          <div
            style={{
              ...box(0.905, 0.095, 0.085, 0.075, stageW, stageH),
              ...centerText,
              color: "#ffffff",
              fontWeight: "bold",
              fontSize: px(14),
              textShadow: "0 1px 4px rgba(0,0,0,0.5)",
            }}
          >
            {lyrics.number}
          </div>
          <div
            style={{
              ...box(0.905, 0.152, 0.085, 0.038, stageW, stageH),
              ...centerText,
              color: "#ffffff",
              fontWeight: "bold",
              fontSize: px(5.5),
              letterSpacing: 0.5,
              textShadow: "0 1px 3px rgba(0,0,0,0.5)",
            }}
          >
            {lyrics.book === "appendix" ? "APPENDIX" : "NEW SONG"}
          </div>
        </>
      )}
    </div>
  );
}
