// The independent lyric overlay — Layer 4 of the output composition. Renders
// the lower-third banner, sphere badge, and the current lyric line ABOVE
// whatever content is live. It owns no media and never rebuilds the slide
// underneath: stepping lines is a pure text swap in a persistent layer,
// which is why video backgrounds keep playing uninterrupted.
import { useLayoutEffect, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { LivePayload } from "./liveSync";
import { designFor } from "./lyricDesigns";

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

/** Auto-fitting text: renders at the base font size, then shrinks in steps
 *  until the content fits the box — long lines that wrap to two rows stay
 *  inside the strip instead of spilling onto the pattern below. */
function FitText({
  baseFontSize,
  color,
  shadow,
  isTitle,
  text,
  style,
}: {
  baseFontSize: number;
  color: string;
  shadow: string;
  isTitle: boolean;
  text: string;
  style: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    setScale(1);
    let s = 1;
    const el = ref.current;
    if (el) {
      // a few iterations converge fast enough — fonts shrink geometrically
      for (let i = 0; i < 12; i++) {
        if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) break;
        s *= 0.92;
        el.style.fontSize = `${baseFontSize * s}px`;
      }
      setScale(s);
    }
  }, [text, baseFontSize]);
  return (
    <div
      ref={ref}
      style={{
        ...style,
        color,
        fontWeight: "bold",
        fontStyle: isTitle ? "italic" : "normal",
        fontSize: baseFontSize * scale,
        lineHeight: 1.2,
        whiteSpace: "pre-wrap",
        textShadow: shadow,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        overflow: "hidden",
        margin: 0,
        userSelect: "none",
      }}
    >
      {text}
    </div>
  );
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

  // Full-stage artwork designs: the default banner, plus user imports.
  // THE LAYOUT SPEC (shared by every full-stage design):
  //   image ......... 16:9 transparent PNG covering the whole stage
  //   text zone ..... center x 0.47, y 0.90, width 0.72 — keep it clear
  //   badge circle .. center x 0.908, y 0.146 — number + caption go inside
  const isCustom = lyrics.design?.startsWith("custom:");
  const useMainBanner = !lyrics.design || lyrics.design === "banner-main";
  if (useMainBanner || isCustom) {
    const imgSrc = isCustom
      ? lyrics.designImage
        ? convertFileSrc(lyrics.designImage)
        : "/lyrics/banner-main.png"
      : "/lyrics/banner-main.png";
    const darkText = isCustom ? !!lyrics.designDark : true;
    const textColor = darkText ? "#0b2b5c" : "#ffffff";
    const shadow = darkText
      ? "0 0 7px rgba(255,255,255,0.9), 0 0 2px rgba(255,255,255,0.9)"
      : "0 2px 6px rgba(0,0,0,0.65)";
    return (
      <div className="absolute inset-0" style={{ pointerEvents: "none" }}>
        <img
          src={imgSrc}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full"
          style={{ objectFit: "fill" }}
        />
        {/* lyric line — spec text zone, auto-fitted so two-line wraps stay
            inside the strip */}
        <FitText
          baseFontSize={px(isTitle ? 17 : 14)}
          color={textColor}
          shadow={shadow}
          isTitle={isTitle}
          text={line.text}
          style={box(0.47, 0.897, 0.72, 0.095, stageW, stageH)}
        />
        {/* badge number + caption inside the spec circle */}
        {lyrics.number != null && (
          <>
            {/* book caption above the number */}
            <div
              style={{
                ...box(0.9111, 0.095, 0.08, 0.032, stageW, stageH),
                ...centerText,
                color: "#ffffff",
                fontWeight: "bold",
                fontSize: px(4.5),
                letterSpacing: 0.5, paddingLeft: 1,
                textShadow: "0 1px 3px rgba(0,0,0,0.45)",
              }}
            >
              {lyrics.book === "appendix" ? "APPENDIX" : "NEW SONG"}
            </div>
            <div
              style={{
                ...box(0.9111, 0.148, 0.08, 0.06, stageW, stageH),
                ...centerText,
                color: "#ffffff",
                fontWeight: "bold",
                fontSize: px(15),
                textShadow: "0 1px 4px rgba(0,0,0,0.45)",
              }}
            >
              {lyrics.number}
            </div>
            {/* Appendix songs are the appendix OF the New Song book — the
                second caption underneath says so */}
            {lyrics.book === "appendix" && (
              <div
                style={{
                  ...box(0.9111, 0.192, 0.08, 0.03, stageW, stageH),
                  ...centerText,
                  color: "#ffffff",
                  fontWeight: "bold",
                  fontSize: px(4),
                  letterSpacing: 0.5, paddingLeft: 1,
                  textShadow: "0 1px 3px rgba(0,0,0,0.45)",
                }}
              >
                NEW SONG
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // CSS design presets — everything except the default Modern Church artwork.
  const design = designFor(lyrics.design);
  if (design) {
    const fontSize = px(isTitle ? 17 : 14);
    const textBlock: React.CSSProperties = {
      ...centerText,
      alignItems: design.align === "left" ? "flex-start" : "center",
      textAlign: design.align,
      color: design.textColor,
      fontWeight: "bold",
      fontStyle: isTitle ? "italic" : "normal",
      fontFamily: design.fontFamily,
      fontSize,
      lineHeight: 1.25,
      whiteSpace: "pre-wrap",
      textShadow: design.textShadow,
    };
    const padX = px(18);
    const padY = px(10);
    return (
      <div className="absolute inset-0" style={{ pointerEvents: "none" }}>
        {/* the bar */}
        {design.bar !== "none" && (
          <div
            style={{
              position: "absolute",
              ...(design.bar === "edge"
                ? { left: 0, right: 0, bottom: 0 }
                : {
                    left: "9%",
                    right: "9%",
                    bottom: stageH * 0.035,
                  }),
              paddingLeft: padX,
              paddingRight: padX,
              paddingTop: padY,
              paddingBottom: padY,
              ...design.barStyle,
            }}
          >
            <div style={{ ...textBlock, position: "relative" }}>{line.text}</div>
          </div>
        )}
        {design.bar === "none" && (
          <div
            style={{
              ...box(0.5, 0.9, 0.86, 0.16, stageW, stageH),
              ...textBlock,
            }}
          >
            {line.text}
          </div>
        )}
        {/* CSS sphere badge — number + book caption, top-right like the art */}
        {lyrics.number != null && (
          <>
            <div
              style={{
                ...box(0.905, 0.115, 0.085, 0.151, stageW, stageH),
                borderRadius: "50%",
                background: design.badge.bg,
                border: `${Math.max(2, px(1.2))}px solid ${design.badge.ring}`,
                boxShadow: "0 4px 18px rgba(0,0,0,0.45)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                userSelect: "none",
              }}
            >
              <div
                style={{
                  color: design.badge.text,
                  fontWeight: "bold",
                  fontSize: px(4.5),
                  letterSpacing: 0.5, paddingLeft: 1,
                  opacity: 0.85,
                }}
              >
                {lyrics.book === "appendix" ? "APPENDIX" : "NEW SONG"}
              </div>
              <div
                style={{
                  color: design.badge.text,
                  fontWeight: "bold",
                  fontSize: px(13),
                  lineHeight: 1.1,
                  textShadow: design.textShadow,
                }}
              >
                {lyrics.number}
              </div>
              {lyrics.book === "appendix" && (
                <div
                  style={{
                    color: design.badge.text,
                    fontWeight: "bold",
                    fontSize: px(3.8),
                    letterSpacing: 0.5, paddingLeft: 1,
                    opacity: 0.85,
                  }}
                >
                  NEW SONG
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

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
              ...box(0.905, 0.075, 0.085, 0.032, stageW, stageH),
              ...centerText,
              color: "#ffffff",
              fontWeight: "bold",
              fontSize: px(5),
              letterSpacing: 0.5, paddingLeft: 1,
              textShadow: "0 1px 3px rgba(0,0,0,0.5)",
            }}
          >
            {lyrics.book === "appendix" ? "APPENDIX" : "NEW SONG"}
          </div>
          <div
            style={{
              ...box(0.905, 0.115, 0.085, 0.065, stageW, stageH),
              ...centerText,
              color: "#ffffff",
              fontWeight: "bold",
              fontSize: px(14),
              textShadow: "0 1px 4px rgba(0,0,0,0.5)",
            }}
          >
            {lyrics.number}
          </div>
          {lyrics.book === "appendix" && (
            <div
              style={{
                ...box(0.905, 0.158, 0.085, 0.028, stageW, stageH),
                ...centerText,
                color: "#ffffff",
                fontWeight: "bold",
                fontSize: px(4.2),
                letterSpacing: 0.5, paddingLeft: 1,
                textShadow: "0 1px 3px rgba(0,0,0,0.5)",
              }}
            >
              NEW SONG
            </div>
          )}
        </>
      )}
    </div>
  );
}
