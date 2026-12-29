export type PreviewStory = {
  slug: string;
  payload: {
    fullName: string;
    role: string;
    institution: string;
    quote: string;
    quoteTranslation: { en: string; fr: string };
    publicationConsent: true;
    imageUrl: string;
    imageAlt: string;
    location: string;
  };
};

export const publicPreviewContent = {
  metrics: [
    { key: "schools", value: "03", label: { en: "Sample schools", fr: "Écoles exemples" } },
    { key: "students", value: "1,248", label: { en: "Sample learners", fr: "Élèves exemples" } },
    { key: "teachers", value: "82", label: { en: "Sample teachers", fr: "Enseignants exemples" } },
    { key: "reports", value: "2,416", label: { en: "Sample reports", fr: "Bulletins exemples" } },
  ],
  schools: [
    { name: "Greenwood Bilingual College", town: "Buea", section: "Secondary" },
    { name: "Lakeview Learning Centre", town: "Douala", section: "Primary" },
    { name: "Sunrise Learning House", town: "Yaoundé", section: "Bilingual" },
  ],
  stories: [
    {
      slug: "preview-principal",
      payload: {
        fullName: "Claire N. Manka", role: "Principal", institution: "Greenwood Bilingual College", location: "Buea",
        quote: "A clearer view of the school work our team needs to coordinate.",
        quoteTranslation: { en: "A clearer view of the school work our team needs to coordinate.", fr: "Une vue plus claire du travail scolaire que notre équipe doit coordonner." },
        publicationConsent: true as const, imageUrl: "/reference/preview-principal-fictional.png", imageAlt: "Illustrative fictional portrait of a Cameroonian school principal",
      },
    },
    {
      slug: "preview-teacher",
      payload: {
        fullName: "Jonathan F. Nji", role: "Teacher", institution: "Lakeview Learning Centre", location: "Douala",
        quote: "My assigned classes and assessment work are easier to find in one place.",
        quoteTranslation: { en: "My assigned classes and assessment work are easier to find in one place.", fr: "Mes classes attribuées et mes évaluations sont plus faciles à retrouver au même endroit." },
        publicationConsent: true as const, imageUrl: "/reference/preview-teacher-fictional.png", imageAlt: "Illustrative fictional portrait of a Cameroonian teacher",
      },
    },
    {
      slug: "preview-administrator",
      payload: {
        fullName: "Aline T. Ngu", role: "School administrator", institution: "Sunrise Learning House", location: "Yaoundé",
        quote: "Role-based access helps each person focus on the school information they are authorized to use.",
        quoteTranslation: { en: "Role-based access helps each person focus on the school information they are authorized to use.", fr: "L’accès par rôle aide chacun à se concentrer sur les informations scolaires qu’il est autorisé à utiliser." },
        publicationConsent: true as const, imageUrl: "/reference/preview-admin-fictional.png", imageAlt: "Illustrative fictional portrait of a Cameroonian school administrator",
      },
    },
  ] satisfies PreviewStory[],
};
