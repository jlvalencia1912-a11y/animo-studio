import { useEffect, useState } from "react";
import { playNotificationSound } from "../utils/audio";
import { useAppStore } from "../store";

export function SplashScreen() {
  const [phase, setPhase] = useState<"in" | "hold" | "out">("in");
  const { settings, setBranding } = useAppStore();
  const branding = settings.branding ?? {
    splashScreen: true,
    startupAnimation: true,
    startupSound: false,
    startupVolume: 0.5,
    hasSeenSplash: false,
  };

  useEffect(() => {
    if (!branding.splashScreen && !branding.startupAnimation) {
      setBranding({ hasSeenSplash: true });
      return;
    }

    if (branding.startupSound) {
      playNotificationSound("chime", branding.startupVolume);
    }

    const inTimer = setTimeout(() => setPhase("hold"), 600);
    const outTimer = setTimeout(() => setPhase("out"), 2500);
    const finishTimer = setTimeout(() => {
      setBranding({ hasSeenSplash: true });
    }, 3200);

    return () => {
      clearTimeout(inTimer);
      clearTimeout(outTimer);
      clearTimeout(finishTimer);
    };
  }, [branding.splashScreen, branding.startupAnimation, branding.startupSound, branding.startupVolume, setBranding]);

  if (!branding.splashScreen && !branding.startupAnimation) {
    return null;
  }

  const containerOpacity = phase === "in" ? 1 : phase === "out" ? 0 : 1;
  const logoScale = phase === "in" ? 1 : phase === "out" ? 0.95 : 1;
  const textOpacity = phase === "in" ? 1 : 0;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0a0f1c] transition-opacity duration-700 ease-in-out"
      style={{ opacity: containerOpacity, pointerEvents: "all" }}
    >
      <div
        className="flex flex-col items-center gap-6 transition-transform duration-1000 ease-out"
        style={{ transform: `scale(${logoScale})` }}
      >
        <div className="relative">
          <div
            className="absolute inset-0 rounded-full blur-3xl"
            style={{
              background: "radial-gradient(circle, rgba(14,165,233,0.35) 0%, rgba(0,0,0,0) 70%)",
              animation: "pulse-glow 2.5s ease-in-out infinite",
            }}
          />
          <img
            src="/splash-logo.png"
            alt="Animo Studio"
            className="relative z-10 h-auto w-80 max-w-[80vw]"
            draggable={false}
            onError={(e) => console.error("Splash logo failed to load", e)}
          />
        </div>

        <div
          className="flex flex-col items-center gap-2 transition-opacity duration-700"
          style={{ opacity: textOpacity }}
        >
          <h1 className="text-4xl font-bold tracking-tight text-white">
            Animo<span className="text-sky-400"> Studio</span>
          </h1>
          <p className="text-sm tracking-[0.2em] text-slate-400 uppercase">
            Play. Present. Perfect Timing.
          </p>
        </div>

        <div
          className="mt-4 h-1 w-48 overflow-hidden rounded-full bg-slate-800"
          style={{ opacity: textOpacity }}
        >
          <div
            className="h-full bg-sky-400"
            style={{
              width: "100%",
              transformOrigin: "left",
              animation: "load-bar 2.6s ease-in-out forwards",
            }}
          />
        </div>
      </div>

      <style>{`
        @keyframes pulse-glow {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.1); }
        }
        @keyframes load-bar {
          0% { transform: scaleX(0); }
          100% { transform: scaleX(1); }
        }
      `}</style>
    </div>
  );
}
