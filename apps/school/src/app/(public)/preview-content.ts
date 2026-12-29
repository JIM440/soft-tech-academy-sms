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
  schools: [
    { name: "Greenwood Bilingual College", town: "Buea", section: "Secondary", logoUrl: "/reference/school-1.png" },
    { name: "Lakeview Learning Centre", town: "Douala", section: "Primary", logoUrl: "/reference/school-2.png" },
    { name: "Sunrise Learning House", town: "Yaoundé", section: "Bilingual", logoUrl: "/reference/school-3.png" },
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
