export const messages = {
  en: {
    brand: "SoftTech Academy",
    slogan: "Simplifying institutional management.",
    signIn: "Sign in",
    findInstitution: "Find my institution",
    demo: "Try the demo",
    offer: "Request introductory pricing",
    language: "Language",
  },
  fr: {
    brand: "SoftTech Academy",
    slogan: "Simplifier la gestion des établissements.",
    signIn: "Se connecter",
    findInstitution: "Trouver mon établissement",
    demo: "Essayer la démo",
    offer: "Demander le tarif de lancement",
    language: "Langue",
  },
} as const;

export type MessageLocale = keyof typeof messages;
