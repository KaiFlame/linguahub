interface LanguageIdentity {
  colors: string[];
  greeting: string;
  locale: string;
}

const identities: Record<string, LanguageIdentity> = {
  de: {
    colors: ["#292526", "#b13437", "#eabb48"],
    greeting: "Hallo!",
    locale: "de-DE",
  },
  en: {
    colors: ["#27457d", "#f8f6f2", "#b13437"],
    greeting: "Hello!",
    locale: "en-GB",
  },
  pt: {
    colors: ["#356044", "#dbb348", "#a63238"],
    greeting: "Olá!",
    locale: "pt-BR",
  },
  it: {
    colors: ["#356044", "#f8f6f2", "#b13437"],
    greeting: "Ciao!",
    locale: "it-IT",
  },
  cs: {
    colors: ["#27457d", "#f8f6f2", "#b13437"],
    greeting: "Ahoj!",
    locale: "cs-CZ",
  },
  fr: {
    colors: ["#27457d", "#f8f6f2", "#b13437"],
    greeting: "Bonjour!",
    locale: "fr-FR",
  },
  es: {
    colors: ["#a63238", "#eabb48", "#a63238"],
    greeting: "¡Hola!",
    locale: "es-ES",
  },
  ja: {
    colors: ["#f8f6f2", "#ae313e"],
    greeting: "こんにちは",
    locale: "ja-JP",
  },
};

export function languageIdentity(code: string): LanguageIdentity {
  return (
    identities[code] ?? {
      colors: ["#64242f", "#fc8f8f"],
      greeting: "Olá!",
      locale: "pt-BR",
    }
  );
}
