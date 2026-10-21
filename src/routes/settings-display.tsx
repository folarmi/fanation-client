import { useEffect, useState } from "react";
import { LANGUAGES, SUPPORTED_CURRENCIES, isLanguageSupported, translate, useAppStore, useT } from "@/lib/core";
import { RadioRow, SettingsNav } from "@/components/settings-nav";
import { useAppSelector } from "@/services/hook";
import type { RootState } from "@/services/store";
import { useFetchDisplaySettings, useUpdateDisplaySettings } from "@/hooks/apiHooks";

type ThemeChoice = "light" | "dark" | "system";
const THEME_CHOICES: Array<[ThemeChoice, string]> = [
  ["light", "theme_light"], ["dark", "theme_dark"], ["system", "theme_system"],
];

// The backend only persists 3 of this app's languages as a display
// preference — the rest (de/pt/yo) stay local-only UI language, same gap
// isLanguageSupported already gated before this was wired to a backend.
const BACKEND_LANGUAGE: Record<string, string> = { en: "ENGLISH", fr: "FRENCH", es: "SPANISH" };
const BACKEND_THEME: Record<ThemeChoice, string> = { light: "LIGHT", dark: "DARK", system: "SYSTEM" };

export default function SettingsDisplayPage() {
  const S = useAppStore();
  const t = useT();
  const { userObject } = useAppSelector((state: RootState) => state.auth);
  const { data: displaySettings } = useFetchDisplaySettings(userObject);
  const updateDisplay = useUpdateDisplaySettings();

  const [language, setLanguage] = useState(S.language);
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(S.theme);
  const [currency, setCurrencyLocal] = useState(S.currency);

  // Hydrate from whatever was last saved server-side. The local store stays
  // the thing the rest of the app actually renders off (theme/i18n), this
  // just syncs it to the backend's record once it loads.
  useEffect(() => {
    const d = (displaySettings as { data?: Record<string, boolean> } | undefined)?.data;
    if (!d) return;
    if (d.darkTheme) {
      setThemeChoice("dark");
      S.setTheme("dark");
    } else if (d.lightTheme) {
      setThemeChoice("light");
      S.setTheme("light");
    } else if (d.systemTheme) {
      setThemeChoice("system");
      S.setTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    }
    if (d.frenchLanguage && isLanguageSupported("fr")) {
      setLanguage("fr");
      S.setLanguage("fr");
    } else if (d.spanishLanguage && isLanguageSupported("es")) {
      setLanguage("es");
      S.setLanguage("es");
    } else if (d.englishLanguage) {
      setLanguage("en");
      S.setLanguage("en");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displaySettings]);

  const pickTheme = (choice: ThemeChoice) => {
    setThemeChoice(choice);
    const resolved = choice === "system"
      ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : choice;
    S.setTheme(resolved);
  };

  const save = () => {
    if (!isLanguageSupported(language)) {
      const name = LANGUAGES.find((l) => l.code === language)?.name ?? language;
      S.toast(`${name} isn't available yet — the app will stay in ${LANGUAGES.find((l) => l.code === S.language)?.name}.`);
      return;
    }
    S.setLanguage(language);
    // Currency has no confirmed field on this display-settings endpoint
    // (same partial-persistence gap this file's own BACKEND_LANGUAGE note
    // already flags for 3-of-6 languages) — local-only, same as before.
    if (currency !== S.currency) S.setCurrency(currency);

    updateDisplay.mutate(
      {
        params: {
          theme: BACKEND_THEME[themeChoice],
          ...(BACKEND_LANGUAGE[language] ? { language: BACKEND_LANGUAGE[language] } : {}),
        },
        body: { email: userObject?.email, role: userObject?.role, usid: userObject?.usid },
      },
      {
        // The confirmation reads in the language just switched *to* — using
        // the `t` from this render would still say it in the old one, since
        // the store update above hasn't re-rendered this component yet.
        onSuccess: () => S.toast(translate(language, "language_updated"), "ok"),
      },
    );
  };

  return (
    <div className="content" style={{ maxWidth: 980 }}>
      <div className="split" style={{ alignItems: "flex-start" }}>
        <SettingsNav />
        <div className="grow col gap16">
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>{t("language")}</div>
            <hr className="divider" />
            <div style={{ padding: "13px 18px" }}>
              <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>{t("theme")}</div>
            <hr className="divider" />
            {THEME_CHOICES.map(([choice, key], i) => (
              <div key={choice}>
                <RadioRow label={t(key)} checked={themeChoice === choice} onChange={() => pickTheme(choice)} />
                {i < THEME_CHOICES.length - 1 && <hr className="divider" />}
              </div>
            ))}
          </div>

          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="up muted" style={{ padding: "14px 18px" }}>Currency</div>
            <hr className="divider" />
            <div style={{ padding: "13px 18px" }}>
              <select className="input" value={currency} onChange={(e) => setCurrencyLocal(e.target.value)}>
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </select>
              <p className="muted t12" style={{ marginTop: 8 }}>
                Prices in the app will display in {currency}. Payments are processed in USD.
              </p>
            </div>
          </div>

          <button
            className="btn btn-blue btn-sm"
            style={{ alignSelf: "flex-end" }}
            disabled={updateDisplay.isPending}
            onClick={save}
          >
            {updateDisplay.isPending ? "Saving…" : t("save_changes")}
          </button>
        </div>
      </div>
    </div>
  );
}
