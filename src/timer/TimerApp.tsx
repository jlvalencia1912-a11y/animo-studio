import { useEffect } from "react";
import { Layout } from "./components/Layout";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { SplashScreen } from "./components/SplashScreen";
import { useAppStore } from "./store";
import { allowBibleLibraryPath, loadBibleTranslations } from "./utils/bible";

function App() {
  const { settings } = useAppStore();

  useEffect(() => {
    const { bible } = useAppStore.getState().settings;
    if (bible.provider !== "localJson" || !bible.localJsonPath) return;

    let cancelled = false;
    allowBibleLibraryPath(bible.localJsonPath).then(() => {
      loadBibleTranslations(bible).then((translations) => {
        if (cancelled || !translations.length) return;
        useAppStore.getState().updateSettings({
          bible: {
            ...bible,
            translations,
            defaultTranslationId: translations[0]?.id || bible.defaultTranslationId,
          },
        });
      });
    });

    return () => {
      cancelled = true;
    };
  }, [settings.bible.provider, settings.bible.localJsonPath]);


  const branding = settings.branding ?? {
    splashScreen: true,
    startupAnimation: true,
    startupSound: false,
    startupVolume: 0.5,
    hasSeenSplash: false,
  };

  const shouldShowSplash =
    (branding.splashScreen || branding.startupAnimation) &&
    !branding.hasSeenSplash;

  return (
    <ErrorBoundary>
      {shouldShowSplash && <SplashScreen />}
      <Layout />
    </ErrorBoundary>
  );
}

export default App;
