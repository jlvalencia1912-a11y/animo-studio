import { memo } from "react";
import type { BackgroundConfig } from "../../types";

interface BackgroundRendererProps {
  background: BackgroundConfig;
}

const gradients: Record<string, string> = {
  "gradient-1": "linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #334155 100%)",
  "gradient-2": "linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)",
  "gradient-3": "linear-gradient(135deg, #064e3b 0%, #065f46 50%, #047857 100%)",
  "gradient-4": "linear-gradient(135deg, #7c2d12 0%, #9a3412 50%, #c2410c 100%)",
  "aurora-1": "radial-gradient(circle at 20% 20%, rgba(56, 189, 248, 0.35), transparent 50%), radial-gradient(circle at 80% 80%, rgba(168, 85, 247, 0.3), transparent 50%), linear-gradient(135deg, #0f172a, #1e293b)",
  "aurora-2": "radial-gradient(circle at 30% 30%, rgba(34, 197, 94, 0.3), transparent 50%), radial-gradient(circle at 70% 70%, rgba(56, 189, 248, 0.3), transparent 50%), linear-gradient(135deg, #064e3b, #1e293b)",
  "waves-1": "linear-gradient(135deg, #0c4a6e 0%, #0369a1 50%, #0284c7 100%)",
  "waves-2": "linear-gradient(135deg, #3730a3 0%, #4f46e5 50%, #6366f1 100%)",
  solid: "",
};

const solids = ["#0f172a", "#1e1b4b", "#064e3b", "#7c2d12", "#881337", "#000000", "#ffffff"];

function BackgroundRendererInner({ background }: BackgroundRendererProps) {
  if (background.visible === false) return null;

  const baseStyle: React.CSSProperties = {
    position: "absolute",
    inset: 0,
    filter: `blur(${background.blur}px) brightness(${background.brightness})`,
    opacity: background.opacity,
  };

  if (background.type === "solid") {
    return (
      <div
        style={{
          ...baseStyle,
          backgroundColor: background.value || solids[0],
        }}
      />
    );
  }

  if (background.type === "gradient" || background.type === "aurora") {
    return (
      <div
        style={{
          ...baseStyle,
          background: gradients[background.value] || gradients["gradient-1"],
        }}
      />
    );
  }

  if (background.type === "waves") {
    return (
      <div
        style={{
          ...baseStyle,
          background: gradients[background.value] || gradients["waves-1"],
        }}
      >
        <svg
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="none"
          viewBox="0 0 1440 560"
        >
          <path
            fill="rgba(255,255,255,0.05)"
            d="M0,160L48,176C96,192,192,224,288,224C384,224,480,192,576,165.3C672,139,768,117,864,128C960,139,1056,181,1152,197.3C1248,213,1344,203,1392,197.3L1440,192L1440,560L1392,560C1344,560,1248,560,1152,560C1056,560,960,560,864,560C768,560,672,560,576,560C480,560,384,560,288,560C192,560,96,560,48,560L0,560Z"
          />
          <path
            fill="rgba(255,255,255,0.03)"
            d="M0,288L48,272C96,256,192,224,288,229.3C384,235,480,277,576,298.7C672,320,768,320,864,288C960,256,1056,192,1152,181.3C1248,171,1344,213,1392,234.7L1440,256L1440,560L1392,560C1344,560,1248,560,1152,560C1056,560,960,560,864,560C768,560,672,560,576,560C480,560,384,560,288,560C192,560,96,560,48,560L0,560Z"
          />
        </svg>
      </div>
    );
  }

  if (background.type === "image" && background.value) {
    return (
      <div
        style={{
          ...baseStyle,
          backgroundImage: `url(${background.value})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
    );
  }

  if (background.type === "video" && background.value) {
    return (
      <video
        autoPlay
        loop
        muted
        playsInline
        style={{
          ...baseStyle,
          objectFit: "cover",
        }}
        src={background.value}
      />
    );
  }

  return (
    <div
      style={{
        ...baseStyle,
        background: gradients["aurora-1"],
      }}
    />
  );
}

export const BackgroundRenderer = memo(BackgroundRendererInner);
