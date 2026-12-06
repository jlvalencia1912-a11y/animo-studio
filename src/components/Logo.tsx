interface LogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function Logo({ size = 36, showWordmark = true }: LogoProps) {
  return (
    <div className="flex items-center gap-3">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-label="Animo Studio logo"
        role="img"
      >
        <defs>
          <linearGradient id="amp-grad" x1="0" y1="0" x2="64" y2="64">
            <stop offset="0%" stopColor="#a78bfa" />
            <stop offset="50%" stopColor="#7c6cf5" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill="#12121c" />
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          stroke="url(#amp-grad)"
          strokeWidth="1.5"
          opacity="0.6"
        />
        {/* Countdown ring: 75% sweep starting at the top, knob at the bottom */}
        <g transform="rotate(-90 32 32)">
          <circle
            cx="32"
            cy="32"
            r="21"
            fill="none"
            stroke="url(#amp-grad)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="99 132"
          />
        </g>
        <circle cx="32" cy="53" r="2.6" fill="#38bdf8" />
        {/* Waveform bars forming a subtle "A" silhouette */}
        <rect x="19.5" y="28" width="4" height="8" rx="2" fill="url(#amp-grad)" opacity="0.75" />
        <rect x="25.5" y="24" width="4" height="16" rx="2" fill="url(#amp-grad)" />
        <rect x="31.5" y="19" width="4" height="26" rx="2" fill="url(#amp-grad)" />
        <rect x="37.5" y="24" width="4" height="16" rx="2" fill="url(#amp-grad)" />
        <rect x="43.5" y="28" width="4" height="8" rx="2" fill="url(#amp-grad)" opacity="0.75" />
      </svg>
      {showWordmark && (
        <div className="leading-tight">
          <div className="gradient-text font-display text-lg font-semibold tracking-tight">
            Animo
          </div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            Studio
          </div>
        </div>
      )}
    </div>
  );
}
