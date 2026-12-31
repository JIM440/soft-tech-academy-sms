"use client";

import type { PublicLocale } from "./components";

export function LegalLanguageSelect({ locale, kind }: { locale: PublicLocale; kind: "terms" | "privacy" | "data-deletion" }) {
  return <label className="header-language legal-language-select">
    <select aria-label={locale === "fr" ? "Langue" : "Language"} value={locale} onChange={(event) => {
      const next = event.currentTarget.value === "fr" ? "fr" : "en";
      window.location.assign(`/${next}/${kind}`);
    }}>
      <option value="en">English</option>
      <option value="fr">Français</option>
    </select>
  </label>;
}
