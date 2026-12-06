interface BrandingLogoProps {
  className?: string;
  size?: number;
  animate?: boolean;
}

export function BrandingLogo({ className = "", size = 120, animate = false }: BrandingLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient id="screenGradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id="sandGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      <rect x="20" y="45" width="110" height="75" rx="10" fill="#0f172a" stroke="#38bdf8" strokeWidth="3" />
      <rect x="28" y="53" width="94" height="59" rx="4" fill="url(#screenGradient)" opacity="0.25" />

      <circle
        cx="75"
        cy="82"
        r="22"
        stroke="#e2e8f0"
        strokeWidth="4"
        strokeDasharray="90 40"
        strokeLinecap="round"
        className={animate ? "spin-slow" : ""}
        style={animate ? { animation: "spin 8s linear infinite" } : {}}
      />
      <line x1="75" y1="82" x2="75" y2="65" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />
      <line x1="75" y1="82" x2="88" y2="92" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />

      <path d="M55 60 L95 60 L95 55 L55 55 Z" fill="#38bdf8" opacity="0.6" />

      <path
        d="M145 55 L160 55 L160 145 L145 145 L145 55 Z"
        fill="#1e293b"
        stroke="#94a3b8"
        strokeWidth="2"
      />
      <path d="M145 100 L160 100 L160 105 L145 105 Z" fill="#475569" />
      <path
        d="M148 58 L157 58 L157 95 L152.5 100 L148 95 Z"
        fill="url(#sandGradient)"
        opacity="0.9"
      />
      <path
        d="M148 142 L157 142 L157 105 L152.5 100 L148 105 Z"
        fill="url(#sandGradient)"
        opacity="0.9"
      />
      <path d="M148 55 L157 55 L152.5 48 Z" fill="#334155" />
      <path d="M148 145 L157 145 L152.5 152 Z" fill="#334155" />

      <circle cx="75" cy="142" r="4" fill="#38bdf8" filter="url(#glow)" opacity="0.8" />
      <circle cx="152" cy="152" r="4" fill="#fbbf24" filter="url(#glow)" opacity="0.8" />

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); transform-origin: 75px 82px; }
          to { transform: rotate(360deg); transform-origin: 75px 82px; }
        }
      `}</style>
    </svg>
  );
}
