import { useEffect, useState } from "react";
import { useAppStore } from "../../store";
import { Select } from "../common/Select";
import { Slider } from "../common/Slider";
import { Button } from "../common/Button";
import { Input } from "../common/Input";
import { getMonitors } from "../../utils/window";
import { playNotificationSound } from "../../utils/audio";
import {
  loadBibleTranslations,
  clearBibleCache,
  fetchBiblePassage,
  getBibleDebug,
  subscribeBibleDebug,
  getBibleTranslationLabel,
  pickBibleLibraryFolder,
  allowBibleLibraryPath,
} from "../../utils/bible";
import { getBibleApiKey, setBibleApiKey, deleteBibleApiKey } from "../../utils/keyring";
import { DEFAULT_BIBLE_SETTINGS } from "../../types";
import type { ThemeMode, AudioSound, BibleSettings, BibleTranslation } from "../../types";

export function SettingsPanel() {
  const { settings, updateSettings, setTheme, setBranding } = useAppStore();
  const branding = settings.branding ?? {
    splashScreen: true,
    startupAnimation: true,
    startupSound: false,
    startupVolume: 0.5,
    hasSeenSplash: false,
  };
  const [monitors, setMonitors] = useState<{ name: string; id: string }[]>([]);

  useEffect(() => {
    getMonitors().then(setMonitors).catch(() => setMonitors([]));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    // Merged app: theme is driven by html.light (dark is the default).
    if (settings.theme === "light") {
      root.classList.add("light");
    } else if (settings.theme === "dark") {
      root.classList.remove("light");
    } else {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      if (prefersDark) root.classList.remove("light");
      else root.classList.add("light");
    }
  }, [settings.theme]);

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Appearance</h3>
        <Select
          label="Theme"
          value={settings.theme}
          onChange={(e) => setTheme(e.target.value as ThemeMode)}
          options={[
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
            { value: "system", label: "System" },
          ]}
        />
        <Slider
          label="Interface scale"
          min={0.8}
          max={1.5}
          step={0.05}
          value={settings.interfaceScale}
          onChange={(v) => updateSettings({ interfaceScale: v })}
        />
        {monitors.length > 1 && (
          <Select
            label="Presentation monitor"
            value={settings.selectedMonitor ?? "primary"}
            onChange={(e) =>
              updateSettings({ selectedMonitor: e.target.value })
            }
            options={[
              { value: "primary", label: "Primary / Current" },
              ...monitors.map((m) => ({ value: m.id, label: m.name })),
            ]}
          />
        )}
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Audio</h3>
        <Select
          label="Timer finished sound"
          value={settings.audio.sound}
          onChange={(e) =>
            updateSettings({
              audio: { ...settings.audio, sound: e.target.value as AudioSound },
            })
          }
          options={[
            { value: "bell", label: "Church Bell" },
            { value: "chime", label: "Chime" },
            { value: "piano", label: "Piano" },
            { value: "silent", label: "Silent" },
          ]}
        />
        <Slider
          label="Volume"
          min={0}
          max={1}
          step={0.01}
          value={settings.audio.volume}
          onChange={(v) =>
            updateSettings({ audio: { ...settings.audio, volume: v } })
          }
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.audio.enabled}
            onChange={(e) =>
              updateSettings({
                audio: { ...settings.audio, enabled: e.target.checked },
              })
            }
          />
          <span className="text-muted-foreground">Enable sound</span>
        </label>
      </div>

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Branding</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={branding.splashScreen}
            onChange={(e) =>
              setBranding({ splashScreen: e.target.checked })
            }
          />
          <span className="text-muted-foreground">Show splash screen</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={branding.startupAnimation}
            onChange={(e) =>
              setBranding({ startupAnimation: e.target.checked })
            }
          />
          <span className="text-muted-foreground">Show startup animation</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={branding.startupSound}
            onChange={(e) =>
              setBranding({ startupSound: e.target.checked })
            }
          />
          <span className="text-muted-foreground">Play startup sound</span>
        </label>
        <Slider
          label="Startup volume"
          min={0}
          max={1}
          step={0.01}
          value={branding.startupVolume}
          onChange={(v) => setBranding({ startupVolume: v })}
        />
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            onClick={() => setBranding({ hasSeenSplash: false })}
          >
            Preview splash
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            onClick={() => playNotificationSound("chime", branding.startupVolume)}
          >
            Preview sound
          </Button>
        </div>
      </div>

      <BibleSettingsSection />

      <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">About</h3>
        <p className="text-sm text-muted-foreground">
          Animo Studio — media player, countdown timer, and presentation application.
        </p>
        <p className="text-xs text-muted-foreground">Version 0.1.0</p>
      </div>
    </div>
  );
}

function BibleSettingsSection() {
  const { settings, updateSettings } = useAppStore();
  const bible = settings.bible;
  const [apiKey, setApiKey] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [manualBibleId, setManualBibleId] = useState(bible.defaultTranslationId);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    getBibleApiKey()
      .then((key) => {
        setHasKey(!!key);
        setApiKey(key || "");
      })
      .catch(() => setHasKey(false));
  }, []);

  useEffect(() => {
    setManualBibleId(bible.defaultTranslationId);
  }, [bible.defaultTranslationId]);

  const updateBible = (patch: Partial<BibleSettings>) => {
    updateSettings({ bible: { ...useAppStore.getState().settings.bible, ...patch } });
  };

  const handleSaveKey = async () => {
    setLoading(true);
    setMessage(null);
    try {
      if (apiKey.trim()) {
        await setBibleApiKey(apiKey.trim());
        const saved = await getBibleApiKey();
        setHasKey(!!saved);
        setMessage(saved ? "API key saved securely." : "API key saved in session memory only (keychain unavailable).");
      } else {
        await deleteBibleApiKey();
        setHasKey(false);
        setMessage("API key removed.");
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to save API key.");
    } finally {
      setLoading(false);
    }
  };

  const handleApplyManualBibleId = () => {
    const id = manualBibleId.trim();
    if (!id) return;
    const existing = bible.translations.find((t) => t.id === id);
    if (!existing) {
      updateBible({
        translations: [
          ...bible.translations,
          { id, name: id, abbreviation: id, provider: "apiBible" },
        ],
      });
    }
    updateBible({ defaultTranslationId: id });
    setMessage(`Bible ID set to ${id}.`);
  };

  const handleTest = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const key = await getBibleApiKey();
      if (!key) {
        setMessage("No API key found. Enter and save your API key first.");
        setLoading(false);
        return;
      }

      // Step 1: Verify API key by listing Bibles
      const translations = await loadBibleTranslations(bible, key);
      if (!translations.length) {
        setMessage("API key verified, but no Bibles were returned. Check that translations are enabled in your API.Bible account.");
        setLoading(false);
        return;
      }

      // Step 2: Ensure selected Bible ID is available
      const bibleId = bible.defaultTranslationId;
      const selected = translations.find((t) => t.id === bibleId);
      if (!selected) {
        setMessage(`API key OK. ${translations.length} Bibles returned, but selected Bible ID ${bibleId} was not found.`);
        setLoading(false);
        return;
      }

      // Step 3: Fetch Genesis 1:1
      const genesis = await fetchBiblePassage("Genesis 1:1", bibleId, bible, key);
      if (genesis.error || !genesis.verses.length) {
        setMessage(`API key OK. ${translations.length} Bibles returned. Selected ${getBibleTranslationLabel(selected)}. Could not load Genesis 1:1: ${genesis.error || "empty response"}.`);
        setLoading(false);
        return;
      }

      setMessage(`Success: ${translations.length} Bibles available. ${getBibleTranslationLabel(selected)} selected. Genesis 1:1 loaded."${genesis.verses[0]?.text.slice(0, 40)}…"`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Connection failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const key = await getBibleApiKey();
      const translations = await loadBibleTranslations(bible, key || undefined);
      updateBible({ translations, lastRefreshedAt: Date.now() });
      setMessage(`Loaded ${translations.length} translations.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to refresh translations.");
    } finally {
      setLoading(false);
    }
  };

  const handleClearCache = async () => {
    try {
      await clearBibleCache();
      setMessage("Local Bible cache cleared.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to clear cache.");
    }
  };

  const translationOptions = bible.translations.map((t) => ({
    value: t.id,
    label: t.name || t.abbreviation || t.id,
  }));

  return (
    <div className="rounded-xl bg-surface-elevated border border-border p-4 flex flex-col gap-4">
      <h3 className="text-sm font-semibold text-foreground">Bible Settings</h3>
      <Select
        label="Bible provider"
        value={bible.provider}
        onChange={(e) => {
          const provider = e.target.value as BibleSettings["provider"];
          if (provider === "bibleApiCom") {
            updateBible({
              provider,
              translations: [
                { id: "web", name: "World English Bible", abbreviation: "WEB", provider: "bibleApiCom", language: "English" },
                { id: "kjv", name: "King James Version", abbreviation: "KJV", provider: "bibleApiCom", language: "English" },
                { id: "bbe", name: "Bible in Basic English", abbreviation: "BBE", provider: "bibleApiCom", language: "English" },
              ],
              defaultTranslationId: "web",
            });
          } else if (provider === "custom") {
            updateBible({
              provider,
              translations: [{ id: "custom", name: "Custom text", provider: "custom" }],
              defaultTranslationId: "custom",
            });
          } else if (provider === "localJson") {
            updateBible({
              provider,
              translations: [],
              defaultTranslationId: "",
            });
          } else if (provider === "apiBible") {
            updateBible({
              provider,
              translations: DEFAULT_BIBLE_SETTINGS.translations,
              defaultTranslationId: DEFAULT_BIBLE_SETTINGS.defaultTranslationId,
            });
          } else {
            updateBible({ provider });
          }
        }}
        options={[
          { value: "apiBible", label: "API.Bible" },
          { value: "bibleApiCom", label: "bible-api.com (Public Domain)" },
          { value: "localJson", label: "Local JSON" },
          { value: "custom", label: "Custom text" },
        ]}
      />
      {bible.provider === "apiBible" && (
        <>
          <Input
            label="API endpoint"
            value={bible.apiBibleEndpoint}
            onChange={(e) => updateBible({ apiBibleEndpoint: e.target.value })}
          />
          <div className="flex flex-col gap-2">
            <Input
              label="API key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={hasKey ? "••••••••••••" : ""}
            />
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={handleSaveKey} disabled={loading}>
                Save key
              </Button>
              <Button variant="secondary" size="sm" onClick={handleTest} disabled={loading}>
                Test connection
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Input
              label="Bible ID (manual)"
              value={manualBibleId}
              onChange={(e) => setManualBibleId(e.target.value)}
            />
            <Button variant="secondary" size="sm" onClick={handleApplyManualBibleId} disabled={loading || !manualBibleId.trim()}>
              Use this Bible ID
            </Button>
          </div>
        </>
      )}
      {bible.provider === "localJson" && (
        <LocalJsonSettingsSection
          bible={bible}
          onUpdate={(patch) => updateBible(patch)}
          onSetLoading={(v) => setLoading(v)}
          onSetMessage={(msg) => setMessage(msg)}
        />
      )}
      <Select
        label="Default translation"
        value={bible.defaultTranslationId}
        onChange={(e) => updateBible({ defaultTranslationId: e.target.value })}
        options={translationOptions}
      />
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={handleRefresh} disabled={loading}>
          Refresh translations
        </Button>
        <Button variant="danger" size="sm" onClick={handleClearCache} disabled={loading}>
          Clear cache
        </Button>
      </div>
      {message && <p className="text-xs text-muted-foreground">{message}</p>}
      {bible.lastRefreshedAt && (
        <p className="text-xs text-muted-foreground">
          Last refreshed: {new Date(bible.lastRefreshedAt).toLocaleString()}
        </p>
      )}

      <BibleDebugPanel />
    </div>
  );
}

interface LocalJsonSettingsSectionProps {
  bible: BibleSettings;
  onUpdate: (patch: Partial<BibleSettings>) => void;
  onSetLoading: (loading: boolean) => void;
  onSetMessage: (message: string | null) => void;
}

function LocalJsonSettingsSection({
  bible,
  onUpdate,
  onSetLoading,
  onSetMessage,
}: LocalJsonSettingsSectionProps) {
  const handlePick = async () => {
    const selected = await pickBibleLibraryFolder();
    if (!selected) return;
    await allowBibleLibraryPath(selected);
    onUpdate({ localJsonPath: selected, translations: [], defaultTranslationId: "" });

    onSetLoading(true);
    onSetMessage(null);
    try {
      const translations = await loadBibleTranslations({
        ...bible,
        provider: "localJson",
        localJsonPath: selected,
      });
      if (translations.length) {
        onUpdate({
          translations,
          defaultTranslationId: translations[0]?.id || "",
        });
        onSetMessage(`Detected ${translations.length} translation(s).`);
      } else {
        onSetMessage("No translations found in the selected folder.");
      }
    } catch (err) {
      onSetMessage(err instanceof Error ? err.message : "Failed to scan folder.");
    } finally {
      onSetLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (!bible.localJsonPath) return;
    await allowBibleLibraryPath(bible.localJsonPath);
    onSetLoading(true);
    onSetMessage(null);
    try {
      const translations = await loadBibleTranslations({
        ...bible,
        provider: "localJson",
      });
      onUpdate({
        translations,
        defaultTranslationId: translations[0]?.id || "",
      });
      onSetMessage(`Detected ${translations.length} translation(s).`);
    } catch (err) {
      onSetMessage(err instanceof Error ? err.message : "Failed to refresh folder.");
    } finally {
      onSetLoading(false);
    }
  };

  const detectedNames: string[] = bible.translations.map((t: BibleTranslation) => t.name || t.id || "");

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-muted-foreground">Local Bible library folder</span>
        <div className="flex items-center gap-2">
          <span className="flex-1 truncate text-xs text-foreground">
            {bible.localJsonPath || "No folder selected"}
          </span>
          <Button variant="secondary" size="sm" onClick={handlePick}>
            Choose folder
          </Button>
        </div>
      </div>
      <Button variant="secondary" size="sm" onClick={handleRefresh} disabled={!bible.localJsonPath}>
        Scan for translations
      </Button>
      {detectedNames.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Detected translations:</span>
          <ul className="list-disc pl-4 text-xs text-foreground">
            {detectedNames.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function BibleDebugPanel() {
  const { settings } = useAppStore();
  const [debug, setDebug] = useState(() => getBibleDebug());

  useEffect(() => {
    return subscribeBibleDebug(() => setDebug(getBibleDebug()));
  }, []);

  return (
    <div className="rounded-xl border border-border bg-surface-elevated p-4 flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-foreground">Bible API Debug</h3>
      <DebugRow label="Endpoint" value={debug.endpoint || settings.bible.apiBibleEndpoint} />
      <DebugRow label="API key" value={debug.apiKeyStatus ? `${debug.apiKeyStatus} ${debug.apiKeyPreview || ""}`.trim() : "—"} />
      <DebugRow label="Connected" value={debug.connected === true ? "Yes" : debug.connected === false ? "No" : "—"} />
      <DebugRow label="Bibles returned" value={debug.bibleCount ?? "—"} />
      <DebugRow label="Translations" value={debug.translationNames?.join(", ") || "—"} />
      <DebugRow label="Current Bible ID" value={debug.currentBibleId || settings.bible.defaultTranslationId} />
      <DebugRow label="Last request URL" value={debug.lastRequestUrl || "—"} />
      <DebugRow label="Last response code" value={debug.lastResponseCode ?? "—"} />
      <DebugRow label="Last API error" value={debug.lastApiError || "—"} />
      {debug.lastResponseBody && (
        <details className="text-xs text-muted-foreground">
          <summary>Last response body</summary>
          <pre className="mt-1 max-h-32 overflow-auto rounded bg-muted p-2 text-[10px]">
            {debug.lastResponseBody}
          </pre>
        </details>
      )}
    </div>
  );
}

function DebugRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-xs">
      <span className="w-32 shrink-0 text-muted-foreground">{label}</span>
      <span className="break-all text-foreground">{String(value ?? "—")}</span>
    </div>
  );
}
