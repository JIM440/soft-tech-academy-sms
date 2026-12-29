"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import { ArrowRight, BookOpenCheck, ChartNoAxesCombined, Check, ChevronLeft, ChevronRight, Languages, LockKeyhole, Mail, MessageCircle, Phone, Search, ShieldCheck, UsersRound, X } from "lucide-react";
import type { PreviewStory } from "./preview-content";

type Locale = "en" | "fr";
type Institution = { id: string; code: string; slug: string; name: string; town: string; region: string };
type PublicListedSchool = { name: string; town: string; section?: string; region?: string };
type PageInfo = { page: number; pageSize: number; total: number; totalPages: number };
type PublicTestimonial = { slug: string; payload: { fullName?: string; role?: string; institution?: string; quote?: string; quoteTranslation?: { en?: string; fr?: string }; publicationConsent?: boolean; imageUrl?: string; imageAlt?: string; location?: string } };
type PreviewContent = { metrics: { key: string; value: string; label: { en: string; fr: string } }[]; schools: { name: string; town: string; section: string }[]; stories: PreviewStory[] };
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const schoolApp = process.env.NEXT_PUBLIC_SCHOOL_URL ?? "http://localhost:3001";
const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "";
const contactPhone = process.env.NEXT_PUBLIC_CONTACT_PHONE ?? "";
const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";
function GooglePlayMark() {
  return <svg className="google-play-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill="#34A853" d="M3.2 2.6c-.3.3-.5.7-.5 1.2v16.4c0 .5.2.9.5 1.2L12.7 12z"/><path fill="#4285F4" d="m3.2 21.4.2.2c.5.4 1.2.4 1.9 0l10.8-6.1-3.4-3.5z"/><path fill="#FBBC04" d="m16.1 15.5 4.1-2.3c1.1-.6 1.1-1.8 0-2.4l-4.1-2.3L12.7 12z"/><path fill="#EA4335" d="M3.2 2.6 12.7 12l3.4-3.5L5.3 2.4c-.8-.4-1.5-.4-2.1.2"/></svg>;
}

const copy = {
  en: {
    nav: [{ label: "Features", href: "/features" }, { label: "Sample report", href: "#sample-report" }, { label: "Pricing", href: "#pricing" }, { label: "FAQ", href: "#faq" }],
    signIn: "Sign in", language: "Language", badge: "BUILT FOR SCHOOLS IN CAMEROON",
    titleA: "Simplifying institutional", titleB: "management.",
    intro: "Manage students, enter marks, review results and access school work from school, from home or on the go. Administrators, teachers and parents can reach their authorized workspace from home.",
    explore: "Find my institution", offer: "Request an offer", tryDemo: "Explore demo", trust1: "English & French", trust2: "Access from home", trust3: "School-controlled access",
    why: "What your school gets", whySub: "A bilingual workspace for role-scoped student and staff records, class assignments, assessment marks and available results, with parent access to linked children’s published results.",
    coverageTitle: "Built for schools from Buea to Yaoundé", coverageSub: "A bilingual platform for school communities across Cameroon.", coverageMapAlt: "Map of Cameroon with locations between Buea and Yaoundé.", coverageTowns: ["Buea", "Douala", "Yaoundé", "Bafoussam"], previewLabel: "Illustrative preview · fictional schools and sample figures", previewSection: "Schools in the preview", publicSchoolSection: "Publicly listed schools", publicSchoolEmpty: "No public school listings are available right now.", metricsUnpublished: "Other verified school totals are not published yet.", previewBrowse: "Sample institutions", previewStoryLabel: "Illustrative testimonial — fictional person and institution", storyTitle: "School stories", storyFallback: "We’re preparing approved school stories. Explore the illustrative workspace previews or talk with our team to learn about the product today.", storyPhotoNote: "Illustrative school photo · no endorsement implied", storyPrevious: "Previous story", storyNext: "Next story", dataTitle: "Your school’s data stays part of your school’s story.", dataCopy: "If your service ends, we will agree with your school on a secure way to hand over the institution records available under your contract. The exact export scope, timing and retention terms should be confirmed with our team before onboarding.", dataNote: "A complete post-contract export process has not yet been confirmed as a standard service.", dataLink: "Ask about data handover", dataVisual: "Institution records · secure handover discussion",
    feature1: "Student records", feature1d: "Authorized staff can review active enrolments and find learners by name or matricule.",
    feature2: "Teaching assignments", feature2d: "Teachers see the active classes and subjects attached to their school account.",
    feature3: "Marks and assessments", feature3d: "Teachers can open assigned assessment rosters and save authorized mark changes.",
    feature4: "Results by role", feature4d: "School roles can review available result states within their permitted scope.",
    feature5: "Parent-linked results", feature5d: "Authenticated parent accounts are scoped to linked children and school-published results.",
    feature6: "School-scoped access", feature6d: "Connected school records are separated by institution and limited by the signed-in role.",
    cta: "See whether Academy fits your school", ctaSub: "Ask our team about onboarding, the current product scope and an offer for your school.",
    request: "Request an offer", footer: "© SoftTech Academy", contactTitle: "Talk with us", contactSub: "Tell us about your school and our team will get back to you.", contactSetup: "Contact details are placeholders until verified business details are configured.", contactWhatsApp: "WhatsApp", contactEmail: "Email", contactPhone: "Call us", contactWhatsAppPlaceholder: "WhatsApp number to be added", contactEmailPlaceholder: "Email address to be added", contactPhonePlaceholder: "Phone number to be added", contactRequest: "Request an offer",
    findTitle: "Find your institution", findSub: "Search by institution name, town, or school code.", search: "Search schools", searching: "Searching…", empty: "No public institutions found for this search.", previous: "Previous page", next: "Next page", page: "Page", of: "of",
    finderErr: "We couldn’t load the institution directory. Check your connection and try again.", code: "School code", close: "Close", openSchool: "Continue to school sign in",
    offerTitle: "Request an introductory offer", offerSub: "Share your school details so our team can discuss current product scope, onboarding and a suitable offer.", schoolName: "Institution name", contact: "Contact person", email: "Email", phone: "Phone", town: "Town", size: "Learner count", submit: "Send enquiry", sending: "Sending…", sent: "Your enquiry was received. The team will contact you.", submitErr: "We couldn’t send the enquiry. Please try again.", required: "Please complete each field.",
    counts: ["Under 200", "200–500", "501–1,000", "Over 1,000"],
    downloadEyebrow: "ANDROID APP", downloadIllustrative: "Illustrative mobile UI · fictional school data", downloadTitle: "School work on the move", downloadSub: "A mobile experience for keeping school work close, on Android phones and tablets.", playBadgeTop: "GET IT ON", playBadgeName: "Google Play", playUnavailable: "Google Play listing not available yet", navigation: "Main navigation",
    productTag: "Academic work, in one place", productDetails: "Classes · marks · results · reports",
    sampleReportTitle: "A clear report, ready to share", sampleReportSub: "Illustrative report-card layout with fictional school and learner details.", sampleReportLabel: "SAMPLE · FICTIONAL DATA", reportTerm: "Term 2 · 2026/27", reportLearner: "Learner", reportClass: "Class", reportAverage: "Average", reportStatus: "Sample status", reportSubjects: ["English", "Mathematics", "French", "Biology"],
    parentsTitle: "Parents can sign in and view their children's results.", parentsSub: "Authorized parents can view results published for children linked to their school account.", parentEyebrow: "PARENT ACCESS", parentScreenHint: "Illustrative parent-screen placeholder · fictional details", parentGreeting: "Welcome back", parentChildName: "Sample learner", parentClass: "Sample class · fictional school", parentPublished: "Published result · sample", parentTerm: "Sample term", parentResultDetails: "Illustrative details", screensTitle: "See the school workspace", screensSub: "Illustrative previews while approved product screenshots are being prepared.", screenMarks: "Mark entry · preview", screenMarksSub: "Illustrative view of assigned assessment work.", screenFees: "Fees · concept preview", screenFeesSub: "Fee workflows are not yet connected to the school API.", screenDashboard: "School workspace · preview", screenDashboardSub: "Visual preview with fictional values, not live school data.", mockPreviewLabel: "ILLUSTRATIVE UI · FICTIONAL DATA", mockSchool: "Greenwood Bilingual College", mockTerm: "Term 2 · 2026/27", mockClass: "Form 2A", mockLearner: "Learner", mockEnglish: "English", mockMaths: "Mathematics", mockStatus: "Review status", mockReady: "Ready to review", mockDashboard: "School overview", mockLearners: "Learners", mockClasses: "Classes", mockTeachers: "Teachers", mockFeesTitle: "Fee records are not connected", mockFeesBody: "This screen is a design placeholder. The current school workspace does not yet record fee balances or payments.", educatorsTitle: "Built for the people who keep school moving", educatorsSub: "Teachers, examination staff, administrators, and bursars share a role-scoped view of work connected to their school account.",
    faqTitle: "Frequently asked questions", faqSub: "A few things school teams often want to know before getting started.", faqs: [
      { question: "Can our staff use the system in English and French?", answer: "The public site and mobile app support English and French. Ask us about the language setup for your school workspace during the introductory discussion." },
      { question: "Which school tasks can we manage?", answer: "The connected APIs currently support scoped reads for student and staff records, classes, assignments and results, plus authorized mark saves. Fee records, document generation and several lifecycle workflows are not yet connected." },
      { question: "Can parents see their children's results?", answer: "Yes. Parents can sign in to view their own children's results." },
      { question: "Can we review the system before choosing a subscription?", answer: "Contact our team to discuss the current product scope, onboarding and an offer for your school. Availability of a trial is agreed as part of that conversation." },
      { question: "Can different staff members have different access?", answer: "Yes. School accounts use roles for administrators, principals, examination officers, teachers, and bursars." },
      { question: "Can authorized staff access the workspace from home?", answer: "Yes, supported school roles can sign in remotely. An internet connection is required for online school services; offline mark sync is not currently available." },
      { question: "Can we export all school records if our agreement ends?", answer: "Please ask the team for the current contract and handover terms. A complete post-contract export process has not yet been confirmed for public commitment." },
      { question: "Is the Android app available on Google Play?", answer: "The Android experience is designed for phones and tablets. The Google Play button will open the listing once the approved listing is published." },
    ],
  },
  fr: {
    nav: [{ label: "Fonctionnalités", href: "/features?lang=fr" }, { label: "Bulletin exemple", href: "#sample-report" }, { label: "Tarifs", href: "#pricing" }, { label: "FAQ", href: "#faq" }],
    signIn: "Connexion", language: "Langue", badge: "CONÇU POUR LES ÉTABLISSEMENTS AU CAMEROUN",
    titleA: "Simplifier la gestion des", titleB: "établissements.",
    intro: "Gérez les élèves, saisissez les notes, consultez les résultats et accédez au travail scolaire depuis l’école, chez vous ou en déplacement. Les administrateurs, enseignants et parents peuvent accéder à leur espace autorisé depuis chez eux.",
    explore: "Trouver mon établissement", offer: "Demander une offre", tryDemo: "Explorer la démo", trust1: "Anglais et français", trust2: "Accès depuis chez vous", trust3: "Accès géré par l’établissement",
    why: "Ce que reçoit votre établissement", whySub: "Un espace bilingue pour les dossiers des élèves et du personnel selon les rôles, les affectations de classes, les notes et résultats disponibles, avec un accès parent limité aux enfants liés.",
    coverageTitle: "Conçu pour les établissements de Buea à Yaoundé", coverageSub: "Une plateforme bilingue pour les communautés scolaires du Cameroun.", coverageMapAlt: "Carte du Cameroun avec les villes entre Buea et Yaoundé.", coverageTowns: ["Buea", "Douala", "Yaoundé", "Bafoussam"], previewLabel: "Aperçu illustratif · écoles fictives et chiffres d’exemple", previewSection: "Écoles dans l’aperçu", publicSchoolSection: "Établissements publiés", publicSchoolEmpty: "Aucun établissement public n’est actuellement répertorié.", metricsUnpublished: "Les autres totaux vérifiés ne sont pas encore publiés.", previewBrowse: "Établissements exemples", previewStoryLabel: "Témoignage illustratif — personne et établissement fictifs", storyTitle: "Paroles d’écoles", storyFallback: "Nous préparons des témoignages d’établissements approuvés. Explorez les aperçus illustratifs ou échangez avec notre équipe pour découvrir le produit.", storyPhotoNote: "Photo d’école illustrative · sans implication de soutien", storyPrevious: "Témoignage précédent", storyNext: "Témoignage suivant", dataTitle: "Les données de votre école restent liées à son histoire.", dataCopy: "À la fin du service, nous conviendrons avec votre établissement d’une remise sécurisée des dossiers disponibles selon votre contrat. Le périmètre, le délai et les conditions de conservation doivent être confirmés avec notre équipe avant le démarrage.", dataNote: "Un processus complet d’export après contrat n’est pas encore confirmé comme service standard.", dataLink: "Parler de la remise des données", dataVisual: "Dossiers de l’établissement · discussion sur une remise sécurisée",
    feature1: "Dossiers des élèves", feature1d: "Le personnel autorisé consulte les inscriptions actives et recherche par nom ou matricule.",
    feature2: "Affectations pédagogiques", feature2d: "Les enseignants voient les classes et matières actives liées à leur compte scolaire.",
    feature3: "Notes et évaluations", feature3d: "Les enseignants ouvrent les listes attribuées et enregistrent les notes autorisées.",
    feature4: "Résultats selon les rôles", feature4d: "Les rôles scolaires consultent les états de résultats disponibles selon leurs droits.",
    feature5: "Résultats liés aux parents", feature5d: "Les comptes parents authentifiés sont limités aux enfants associés et résultats publiés.",
    feature6: "Accès limité à l’établissement", feature6d: "Les dossiers connectés restent séparés par établissement et limités selon le rôle connecté.",
    cta: "Vérifiez si Academy convient à votre établissement", ctaSub: "Échangez avec notre équipe sur l’accompagnement, le périmètre actuel et une offre adaptée à votre établissement.",
    request: "Demander une offre", footer: "© SoftTech Academy", contactTitle: "Parlons avec notre équipe", contactSub: "Présentez-nous votre établissement et notre équipe vous répondra.", contactSetup: "Les coordonnées restent des espaces réservés jusqu’à la configuration des coordonnées professionnelles vérifiées.", contactWhatsApp: "WhatsApp", contactEmail: "E-mail", contactPhone: "Nous appeler", contactWhatsAppPlaceholder: "Numéro WhatsApp à renseigner", contactEmailPlaceholder: "Adresse e-mail à renseigner", contactPhonePlaceholder: "Numéro de téléphone à renseigner", contactRequest: "Demander une offre",
    findTitle: "Trouver votre établissement", findSub: "Recherchez par nom, ville ou code de l’établissement.", search: "Rechercher un établissement", searching: "Recherche…", empty: "Aucun établissement public trouvé pour cette recherche.", previous: "Page précédente", next: "Page suivante", page: "Page", of: "sur",
    finderErr: "Impossible de charger le répertoire. Vérifiez votre connexion puis réessayez.", code: "Code établissement", close: "Fermer", openSchool: "Continuer vers la connexion scolaire",
    offerTitle: "Demander une offre de lancement", offerSub: "Indiquez les coordonnées de votre établissement pour discuter du périmètre actuel, de l’accompagnement et d’une offre adaptée.", schoolName: "Nom de l’établissement", contact: "Personne à contacter", email: "E-mail", phone: "Téléphone", town: "Ville", size: "Nombre d’élèves", submit: "Envoyer la demande", sending: "Envoi…", sent: "Votre demande a été reçue. L’équipe vous contactera.", submitErr: "Impossible d’envoyer la demande. Réessayez.", required: "Veuillez remplir tous les champs.",
    counts: ["Moins de 200", "200–500", "501–1 000", "Plus de 1 000"],
    downloadEyebrow: "APPLICATION ANDROID", downloadIllustrative: "Interface mobile illustrative · données scolaires fictives", downloadTitle: "Le travail scolaire en déplacement", downloadSub: "Un espace mobile pour garder les tâches scolaires à portée de main, sur téléphone ou tablette Android.", playBadgeTop: "TÉLÉCHARGER SUR", playBadgeName: "Google Play", playUnavailable: "Fiche Google Play indisponible pour le moment", navigation: "Navigation principale",
    productTag: "Le travail académique au même endroit", productDetails: "Classes · notes · résultats · bulletins",
    sampleReportTitle: "Un bulletin clair, prêt à partager", sampleReportSub: "Mise en page illustrative avec un établissement et des informations d’élève fictifs.", sampleReportLabel: "EXEMPLE · DONNÉES FICTIVES", reportTerm: "2e trimestre · 2026/27", reportLearner: "Élève", reportClass: "Classe", reportAverage: "Moyenne", reportStatus: "Statut exemple", reportSubjects: ["Anglais", "Mathématiques", "Français", "Biologie"],
    parentsTitle: "Les parents peuvent se connecter et consulter les résultats de leurs enfants.", parentsSub: "Les parents autorisés peuvent consulter les résultats publiés pour les enfants liés à leur compte scolaire.", parentEyebrow: "ESPACE PARENT", parentScreenHint: "Aperçu illustratif · informations fictives", parentGreeting: "Bienvenue", parentChildName: "Élève exemple", parentClass: "Classe exemple · établissement fictif", parentPublished: "Résultat publié · exemple", parentTerm: "Période exemple", parentResultDetails: "Détails illustratifs", screensTitle: "Découvrez l’espace scolaire", screensSub: "Aperçus illustratifs en attendant la validation de captures réelles du produit.", screenMarks: "Saisie des notes · aperçu", screenMarksSub: "Aperçu illustratif des évaluations attribuées.", screenFees: "Frais · concept illustratif", screenFeesSub: "Les parcours de frais ne sont pas encore connectés à l’API scolaire.", screenDashboard: "Espace scolaire · aperçu", screenDashboardSub: "Aperçu visuel avec des valeurs fictives, non issues de données scolaires réelles.", mockPreviewLabel: "INTERFACE ILLUSTRATIVE · DONNÉES FICTIVES", mockSchool: "Greenwood Bilingual College", mockTerm: "2e trimestre · 2026/27", mockClass: "Form 2A", mockLearner: "Élève", mockEnglish: "Anglais", mockMaths: "Mathématiques", mockStatus: "État de vérification", mockReady: "À vérifier", mockDashboard: "Vue d’ensemble", mockLearners: "Élèves", mockClasses: "Classes", mockTeachers: "Enseignants", mockFeesTitle: "Les frais ne sont pas connectés", mockFeesBody: "Cet écran est un espace réservé de conception. L’espace scolaire actuel n’enregistre pas encore les soldes ou paiements de frais.", educatorsTitle: "Conçu pour celles et ceux qui font vivre l’école", educatorsSub: "Les enseignants, équipes d’examens, responsables et comptables consultent les tâches reliées à leur compte scolaire selon leur rôle.",
    faqTitle: "Questions fréquentes", faqSub: "Quelques réponses aux questions que les équipes scolaires se posent avant de commencer.", faqs: [
      { question: "Notre personnel peut-il utiliser le système en anglais et en français ?", answer: "Le site public et l’application mobile prennent en charge l’anglais et le français. Nous pourrons vous présenter les options de langue de l’espace scolaire lors de l’échange de lancement." },
      { question: "Quelles tâches scolaires pouvons-nous gérer ?", answer: "Les API connectées prennent actuellement en charge la consultation des dossiers d’élèves et du personnel, classes, affectations et résultats selon les rôles, ainsi que l’enregistrement de notes autorisées. Les frais, documents et plusieurs parcours de gestion ne sont pas encore connectés." },
      { question: "Les parents peuvent-ils consulter les résultats de leurs enfants ?", answer: "Oui. Les parents peuvent se connecter pour consulter les résultats de leurs propres enfants." },
      { question: "Pouvons-nous découvrir le système avant de choisir un abonnement ?", answer: "Contactez notre équipe pour discuter du périmètre actuel, de l’accompagnement et d’une offre pour votre établissement. Toute période d’essai est convenue lors de cet échange." },
      { question: "Les membres du personnel peuvent-ils avoir des accès différents ?", answer: "Oui. Les comptes scolaires utilisent des rôles pour les administrateurs, proviseurs, responsables des examens, enseignants et comptables." },
      { question: "Le personnel autorisé peut-il accéder à l’espace depuis chez lui ?", answer: "Oui, les rôles scolaires pris en charge peuvent se connecter à distance. Une connexion Internet est nécessaire pour les services en ligne ; la synchronisation hors ligne des notes n’est pas encore disponible." },
      { question: "Pouvons-nous exporter les dossiers si notre contrat prend fin ?", answer: "Demandez à l’équipe les conditions contractuelles et de remise des données en vigueur. Un processus complet d’export après contrat n’est pas encore confirmé pour une promesse publique." },
      { question: "L’application Android est-elle disponible sur Google Play ?", answer: "L’expérience Android est conçue pour les téléphones et les tablettes. Le bouton Google Play ouvrira la fiche dès sa publication officielle." },
    ],
  },
} as const;

export default function HomePage({ previewContent }: { previewContent?: PreviewContent | undefined }) {
  const [locale, setLocale] = useState<Locale>("en");
  const [menuOpen, setMenuOpen] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState<PageInfo>({ page: 1, pageSize: 3, total: 0, totalPages: 0 });
  const [searchState, setSearchState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [selected, setSelected] = useState<Institution | null>(null);
  const [offerState, setOfferState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [offerError, setOfferError] = useState("");
  const [playStoreUrl, setPlayStoreUrl] = useState<string | null>(null);
  const [testimonials, setTestimonials] = useState<PublicTestimonial[]>(previewContent?.stories ?? []);
  const [coverageSchools, setCoverageSchools] = useState<PublicListedSchool[]>(previewContent?.schools ?? []);
  const [publicSchoolTotal, setPublicSchoolTotal] = useState<number | null>(null);
  const [coverageStatus, setCoverageStatus] = useState<"loading" | "ready" | "error">(previewContent ? "ready" : "loading");
  const [storyIndex, setStoryIndex] = useState(0);
  const [screenIndex, setScreenIndex] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const offerTriggerRef = useRef<HTMLElement | null>(null);
  const t = copy[locale];
  const coverageMetrics = previewContent?.metrics ?? [
    { key: "schools", value: publicSchoolTotal === null ? "—" : publicSchoolTotal.toLocaleString(locale), label: { en: "Public school listings", fr: "Établissements publiés" } },
    { key: "students", value: "—", label: { en: "Learner total", fr: "Total des élèves" } },
    { key: "teachers", value: "—", label: { en: "Teacher total", fr: "Total des enseignants" } },
    { key: "reports", value: "—", label: { en: "Report total", fr: "Total des bulletins" } },
  ];

  useEffect(() => {
    const requestedLocale = new URLSearchParams(window.location.search).get("lang");
    if (requestedLocale === "fr" || requestedLocale === "en") { setLocale(requestedLocale); document.documentElement.lang = requestedLocale; }
    if (new URLSearchParams(window.location.search).get("find") === "1") {
      setFinderOpen(true);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    }
    const saved = requestedLocale ?? window.localStorage.getItem("academy-locale");
    if (saved === "fr" || saved === "en") { setLocale(saved); document.documentElement.lang = saved; }
  }, []);
  useEffect(() => {
    if (previewContent) return;
    const controller = new AbortController();
    void fetch(`${api}/v1/public/testimonials`, { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const payload = await response.json() as { data?: PublicTestimonial[] };
      setTestimonials((payload.data ?? []).filter((item) => item.payload?.publicationConsent === true && item.payload.fullName && item.payload.role && item.payload.institution && item.payload.quoteTranslation?.en && item.payload.quoteTranslation?.fr));
    }).catch(() => undefined);
    return () => controller.abort();
  }, [previewContent]);
  useEffect(() => {
    if (previewContent) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => { controller.abort(); setCoverageStatus("error"); }, 5000);
    void fetch(`${api}/v1/public/institutions?page=1&pageSize=3`, { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Public school list unavailable");
      const payload = await response.json() as { data?: PublicListedSchool[]; pagination?: { total?: number } };
      setCoverageSchools(payload.data ?? []);
      setPublicSchoolTotal(typeof payload.pagination?.total === "number" ? payload.pagination.total : null);
      setCoverageStatus("ready");
      window.clearTimeout(timeout);
    }).catch(() => { if (!controller.signal.aborted) { window.clearTimeout(timeout); setCoverageStatus("error"); } });
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [previewContent]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${api}/v1/public/app-distribution`, { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const payload = await response.json() as { status: string; googlePlayUrl: string | null };
      if (payload.status === "available" && payload.googlePlayUrl) setPlayStoreUrl(payload.googlePlayUrl);
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (finderOpen) searchRef.current?.focus();
    else triggerRef.current?.focus();
  }, [finderOpen]);
  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.querySelector<HTMLElement>("#mobile-menu a[href], #mobile-menu button")?.focus();
    function onMenuKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        mobileMenuTriggerRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = document.querySelectorAll<HTMLElement>("#mobile-menu a[href], #mobile-menu button:not([disabled])");
      if (!focusable.length) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onMenuKeyDown);
    return () => {
      document.removeEventListener("keydown", onMenuKeyDown);
      document.body.style.overflow = previousOverflow;
      mobileMenuTriggerRef.current?.focus();
    };
  }, [menuOpen]);
  useEffect(() => {
    if (offerOpen) document.querySelector<HTMLInputElement>(".offer-form input")?.focus();
    else offerTriggerRef.current?.focus();
  }, [offerOpen]);
  useEffect(() => {
    if (!finderOpen && !offerOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { setFinderOpen(false); setOfferOpen(false); return; }
      if (event.key !== "Tab") return;
      const activeDialog = document.querySelector<HTMLElement>(".dialog");
      const focusable = activeDialog?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])');
      if (!focusable?.length) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [finderOpen, offerOpen]);
  useEffect(() => {
    if (!finderOpen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchState("loading");
      try {
        const url = new URL(`${api}/v1/public/institutions`);
        if (query.trim()) url.searchParams.set("query", query.trim());
        url.searchParams.set("page", String(page));
        url.searchParams.set("pageSize", "3");
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("Directory request failed");
        const payload = await response.json() as { data: Institution[]; pagination: PageInfo };
        setInstitutions(payload.data);
        setPageInfo(payload.pagination);
        setSearchState("ready");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setSearchState("error");
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [finderOpen, query, page]);

  function openFinder(event: MouseEvent<HTMLElement>) {
    triggerRef.current = event.currentTarget.closest(".mobile-drawer-sign-in") ? mobileMenuTriggerRef.current : event.currentTarget;
    setSelected(null);
    setQuery("");
    setPage(1);
    setFinderOpen(true);
  }
  async function submitOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOfferState("sending"); setOfferError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      institutionName: String(form.get("institutionName")), contactName: String(form.get("contactName")),
      email: String(form.get("email")), phone: String(form.get("phone")), town: String(form.get("town")),
      studentCountBand: String(form.get("studentCountBand")), locale,
    };
    try {
      const response = await fetch(`${api}/v1/public/introductory-offer-requests`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("Offer request failed");
      setOfferState("sent");
    } catch {
      setOfferState("error"); setOfferError(t.submitErr);
    }
  }

  return <>
    <header className="wrap header">
      <a className="brand" href="#top" aria-label="SoftTech Academy home"><img className="brand-image" src="/logo-b.svg" alt="" /><span><strong>SoftTech Academy</strong><small>School Management System</small></span></a>
      <nav className={`nav${menuOpen ? " is-open" : ""}`} aria-label={t.navigation}>{t.nav.map((item) => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>)}</nav>
      <div className="actions">
        <label className="header-language"><select aria-label={t.language} value={locale} onChange={(event) => { const next = event.target.value as Locale; setLocale(next); window.localStorage.setItem("academy-locale", next); document.documentElement.lang = next; }}><option value="en">English</option><option value="fr">Français</option></select></label>
        <a className="header-sign-in" href={`${schoolApp}/sign-in`}>{t.signIn}</a>
        <button ref={mobileMenuTriggerRef} className={`menu-toggle${menuOpen ? " is-open" : ""}`} type="button" aria-label={menuOpen ? (locale === "fr" ? "Fermer la navigation" : "Close navigation") : (locale === "fr" ? "Ouvrir la navigation" : "Open navigation")} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen((open) => !open)}><span/><span/><span/></button>
      </div>
      <button className={`mobile-drawer-backdrop${menuOpen ? " is-open" : ""}`} type="button" aria-label={locale === "fr" ? "Fermer le menu" : "Close menu"} tabIndex={menuOpen ? 0 : -1} onClick={() => setMenuOpen(false)} />
      <aside id="mobile-menu" className={`mobile-drawer${menuOpen ? " is-open" : ""}`} aria-label={t.navigation} aria-hidden={!menuOpen}>
        <button className="mobile-drawer-close" type="button" aria-label={locale === "fr" ? "Fermer le menu" : "Close menu"} onClick={() => setMenuOpen(false)}><X size={22}/></button>
        <nav className="mobile-drawer-links" aria-label={t.navigation}>{t.nav.map((item) => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>)}</nav>
        <a className="button mobile-drawer-sign-in" href={`${schoolApp}/sign-in`} onClick={() => setMenuOpen(false)}>{t.signIn}</a>
      </aside>
    </header>

    <main id="top">
      <section className="wrap hero">
        <div>
          <div className="hero-eyebrow"><span className="cameroon-motif hero-flag" aria-hidden="true"><i /><i /><i /></span><span>{t.badge}</span></div>
          <h1>{t.titleA} <span>{t.titleB}</span></h1>
          <p className="hero-copy">{t.intro}</p>
          <div className="hero-actions"><a className="button" href="#contact">{t.offer} <ArrowRight size={17} /></a><button className="button secondary" type="button" onClick={() => { window.location.href = `${schoolApp}/s/mount-horizon-college/sign-in`; }}>{t.tryDemo}</button></div>
        </div>
        <div className="hero-visual">
          <div className="hero-photo-wrap"><Image src="/reference/softtech-educators-generated.png" alt={locale === "fr" ? "Une administratrice et un enseignant consultent un ordinateur dans un bureau scolaire au Cameroun" : "A school administrator and teacher reviewing work on a laptop in a school office in Cameroon"} fill priority sizes="(max-width: 760px) calc(100vw - 40px), 48vw" /><span className="hero-image-note">{locale === "fr" ? "Photo et aperçu UI illustratifs · données fictives" : "Illustrative photo and UI · fictional data"}</span></div>
          <article className="hero-status-card hero-status-one"><span>{locale === "fr" ? "SAISIE DES NOTES" : "MARK ENTRY"}</span><strong>{locale === "fr" ? "Notes enregistrées" : "Marks saved"}<Check size={15}/></strong><small>{locale === "fr" ? "Modifications prêtes à examiner" : "Changes ready for review"}</small></article>
          <article className="hero-status-card hero-status-two"><span>{locale === "fr" ? "RÉSULTATS · EXEMPLE" : "RESULTS · SAMPLE"}</span><strong>Form 4A <Check size={15}/></strong><small>{locale === "fr" ? "Données fictives" : "Fictional data"}</small></article>
          <article className="hero-status-card hero-status-three"><span>{locale === "fr" ? "BULLETIN EXEMPLE" : "SAMPLE REPORT"}</span><strong>{locale === "fr" ? "Aperçu disponible" : "Preview available"}<BookOpenCheck size={15}/></strong><small>{locale === "fr" ? "Données fictives" : "Fictional details"}</small></article>
          <article className="hero-status-card hero-status-four"><span>{locale === "fr" ? "ACCÈS SCOLAIRE" : "SCHOOL ACCESS"}</span><strong>{locale === "fr" ? "Selon le rôle" : "By role"}<ShieldCheck size={15}/></strong><small>English · Français</small></article>
        </div>
      </section>

      <section id="cameroon-network" className="coverage-section alt" aria-labelledby="coverage-title"><div className="wrap coverage-preview"><div className="coverage-map-wrap"><img className="coverage-map" src="/cameroon-school-map.svg" alt={t.coverageMapAlt} loading="lazy" /></div><div className="coverage-copy"><h2 id="coverage-title">{t.coverageTitle}</h2><p>{t.coverageSub}</p><ul className="coverage-schools">{t.coverageTowns.map((town) => <li key={town}>{town}</li>)}</ul><div className="preview-schools"><strong>{previewContent ? t.previewSection : t.publicSchoolSection}</strong>{previewContent ? <span className="preview-pill">{t.previewLabel}</span> : null}{coverageSchools.length > 0 ? <div className="preview-school-list">{coverageSchools.map((school) => <div key={school.name}><strong>{school.name}</strong><span>{[school.town, school.section ?? school.region].filter(Boolean).join(" · ")}</span></div>)}</div> : <p className="coverage-directory-state">{coverageStatus === "loading" ? (locale === "fr" ? "Chargement des établissements publiés…" : "Loading public school listings…") : t.publicSchoolEmpty}</p>}</div></div><div className="preview-metrics" aria-label={previewContent ? t.previewLabel : (locale === "fr" ? "Totaux vérifiés publiés" : "Verified published totals")}>{coverageMetrics.map((metric) => <div key={metric.key}><strong>{metric.value}</strong><span>{metric.label[locale]}</span></div>)}{!previewContent && <p className="metrics-unpublished">{t.metricsUnpublished}</p>}</div></div></section>

      <section className="section" aria-labelledby="school-friction-title"><div className="wrap school-friction"><div><h2 id="school-friction-title">{locale === "fr" ? "Le travail scolaire, organisé autour des personnes et des classes." : "School work, organized around people and classes."}</h2><p>{locale === "fr" ? "Les parcours connectés réunissent les informations que chaque rôle est autorisé à consulter." : "Connected workflows bring together the information each school role is allowed to see."}</p></div><ul><li><span>01</span>{locale === "fr" ? "Dossiers des élèves et affectations de classes" : "Student records and class assignments"}</li><li><span>02</span>{locale === "fr" ? "Évaluations et saisie des notes attribuées" : "Assigned assessments and mark entry"}</li><li><span>03</span>{locale === "fr" ? "Consultation des résultats selon les autorisations" : "Results available within each role’s access"}</li></ul></div></section>

      <section id="school-gets" className="section alt"><div className="wrap"><div className="section-head"><h2>{t.why}</h2><p>{t.whySub}</p></div><div className="features">
        <article className="feature"><span className="feature-icon"><ChartNoAxesCombined size={22} /></span><h3>{t.feature1}</h3><p>{t.feature1d}</p></article>
        <article className="feature"><span className="feature-icon"><BookOpenCheck size={22} /></span><h3>{t.feature2}</h3><p>{t.feature2d}</p></article>
        <article className="feature"><span className="feature-icon"><UsersRound size={22} /></span><h3>{t.feature3}</h3><p>{t.feature3d}</p></article>
        <article className="feature"><span className="feature-icon"><LockKeyhole size={22} /></span><h3>{t.feature4}</h3><p>{t.feature4d}</p></article>
        <article className="feature"><span className="feature-icon"><Languages size={22} /></span><h3>{t.feature5}</h3><p>{t.feature5d}</p></article>
        <article className="feature"><span className="feature-icon"><ShieldCheck size={22} /></span><h3>{t.feature6}</h3><p>{t.feature6d}</p></article>
      </div><p className="feature-directory-link"><a className="text-link" href={`/features?lang=${locale}`}>{locale === "fr" ? "Voir les fonctionnalités disponibles et leurs limites" : "Explore available features and their current boundaries"}<ArrowRight size={17}/></a></p></div></section>

      <section id="workspace-preview" className="section workspace-section" aria-labelledby="screens-title"><div className="wrap"><div className="section-head"><h2 id="screens-title">{t.screensTitle}</h2><p>{t.screensSub}</p></div><div className="workspace-carousel"><div className="workspace-slides" aria-live="polite">
        <article className={`screen-card ${screenIndex === 0 ? "is-active" : ""}`} hidden={screenIndex !== 0}><div className="screen-mock"><div className="preview-appbar"><img src="/logo-b.svg" alt=""/><strong>{previewContent ? t.mockSchool : "SoftTech Academy"}</strong><span>{previewContent ? t.mockPreviewLabel : (locale === "fr" ? "Aperçu illustratif" : "Illustrative preview")}</span></div>{previewContent ? <div className="preview-mark-table"><h4>{t.mockTerm} <span>{t.mockClass}</span></h4><table><thead><tr><th>{t.mockLearner}</th><th>{t.mockEnglish}</th><th>{t.mockMaths}</th><th>{t.mockStatus}</th></tr></thead><tbody><tr><td>Amara Nfor</td><td>17 / 20</td><td>15 / 20</td><td><i/> {t.mockReady}</td></tr><tr><td>Samuel Etame</td><td>14 / 20</td><td>18 / 20</td><td><i/> {t.mockReady}</td></tr><tr><td>Naomi Tabe</td><td>16 / 20</td><td>13 / 20</td><td><i/> {t.mockReady}</td></tr></tbody></table></div> : <div className="screen-safe-fallback"><strong>{locale === "fr" ? "Aperçu des notes" : "Marks workspace preview"}</strong><p>{locale === "fr" ? "Une capture produit vérifiée sera ajoutée lorsqu’elle sera approuvée." : "An approved product capture will be added when available."}</p></div>}</div><div><h3>{t.screenMarks}</h3><p>{t.screenMarksSub}</p></div></article>
        <article className={`screen-card ${screenIndex === 1 ? "is-active" : ""}`} hidden={screenIndex !== 1}><div className="screen-mock"><div className="preview-appbar"><img src="/logo-b.svg" alt=""/><strong>SoftTech Academy</strong><span>{previewContent ? t.mockPreviewLabel : (locale === "fr" ? "Aperçu illustratif" : "Illustrative preview")}</span></div><div className="screen-safe-fallback"><strong>{t.mockFeesTitle}</strong><p>{t.mockFeesBody}</p></div></div><div><h3>{t.screenFees}</h3><p>{t.screenFeesSub}</p></div></article>
        <article className={`screen-card ${screenIndex === 2 ? "is-active" : ""}`} hidden={screenIndex !== 2}><div className="screen-mock"><div className="preview-appbar"><img src="/logo-b.svg" alt=""/><strong>{previewContent ? t.mockSchool : "SoftTech Academy"}</strong><span>{previewContent ? t.mockPreviewLabel : (locale === "fr" ? "Aperçu illustratif" : "Illustrative preview")}</span></div>{previewContent ? <div className="preview-dashboard"><h4>{t.mockDashboard}</h4><div><span><strong>128</strong>{t.mockLearners}</span><span><strong>12</strong>{t.mockClasses}</span><span><strong>8</strong>{t.mockTeachers}</span></div><div className="preview-chart" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/><i/></div></div> : <div className="screen-safe-fallback"><strong>{locale === "fr" ? "Aperçu de l’espace scolaire" : "School workspace preview"}</strong><p>{locale === "fr" ? "Une capture produit approuvée sera ajoutée ici." : "An approved product capture will be shown here."}</p></div>}</div><div><h3>{t.screenDashboard}</h3><p>{t.screenDashboardSub}</p></div></article>
      </div><div className="workspace-controls"><span>{locale === "fr" ? `Aperçu ${screenIndex + 1} sur 3 · interface illustrative` : `Preview ${screenIndex + 1} of 3 · illustrative interface`}</span><div><button type="button" aria-label={locale === "fr" ? "Aperçu précédent" : "Previous preview"} onClick={() => setScreenIndex((value) => (value + 2) % 3)}><ChevronLeft size={18}/></button><button type="button" aria-label={locale === "fr" ? "Aperçu suivant" : "Next preview"} onClick={() => setScreenIndex((value) => (value + 1) % 3)}><ChevronRight size={18}/></button></div></div></div></div></section>

      <section id="sample-report" className="section alt" aria-labelledby="sample-report-title"><div className="wrap sample-report-layout"><div className="sample-report-intro"><h2 id="sample-report-title">{t.sampleReportTitle}</h2><p>{t.sampleReportSub}</p></div><article className="report-preview" aria-label={t.sampleReportLabel}><header className="report-preview-header"><div className="report-school-brand"><img src="/logo-b.svg" alt="" /><span><strong>Mount Horizon College</strong><small>{t.reportTerm}</small></span></div><span className="report-tag">{t.sampleReportLabel}</span></header><div className="report-learner"><span><small>{t.reportLearner}</small><strong>Amara Nfor</strong></span><span><small>{t.reportClass}</small><strong>Form 2A</strong></span></div><table className="report-table"><thead><tr><th>{locale === "fr" ? "Matière" : "Subject"}</th><th>{locale === "fr" ? "Note / 20" : "Score / 20"}</th><th>{locale === "fr" ? "Mention" : "Grade"}</th></tr></thead><tbody>{t.reportSubjects.map((subject, index) => { const scores = [17, 15, 16, 18]; const score = scores[index] ?? 0; return <tr key={subject}><td>{subject}</td><td>{score}</td><td>{score >= 16 ? "A" : "B"}</td></tr>; })}</tbody></table><footer className="report-preview-footer"><span><small>{t.reportAverage}</small><strong>16.5 / 20</strong></span><span className="report-status">{t.reportStatus}</span></footer></article></div></section>

      <section className="section parent-access" aria-labelledby="parents-title"><div className="wrap parent-access-layout"><div><span className="download-kicker">{t.parentEyebrow}</span><h2 id="parents-title">{t.parentsTitle}</h2><p>{t.parentsSub}</p></div><div className="parent-phone-placeholder" role="img" aria-label={t.parentScreenHint}><div className="phone-shell"><div className="phone-camera"/><div className="phone-screen"><div className="phone-brand"><img src="/logo-b.svg" alt=""/><strong>SoftTech Academy</strong></div><span className="phone-greeting">{t.parentGreeting}</span><strong className="phone-child">{t.parentChildName}</strong><span className="phone-class">{t.parentClass}</span><div className="phone-result"><span>{t.parentPublished}</span><strong>{t.parentTerm}</strong><small>{t.parentResultDetails}</small></div><span className="phone-placeholder-label">{t.parentScreenHint}</span></div></div></div></div></section>

      <section className="section alt remote-access"><div className="wrap remote-access-layout"><div><span className="public-kicker">{locale === "fr" ? "ACCÈS À DISTANCE" : "REMOTE ACCESS"}</span><h2>{locale === "fr" ? "Accédez à votre espace scolaire depuis chez vous." : "Reach your school workspace from home."}</h2><p>{locale === "fr" ? "Les administrateurs, enseignants et parents autorisés peuvent se connecter à leur espace depuis un appareil pris en charge. Les services en ligne nécessitent une connexion Internet." : "Authorized administrators, teachers and parents can sign in to their respective workspace from a supported device. Online services require an internet connection."}</p></div><div className="remote-access-note"><span><Check size={18}/>{locale === "fr" ? "Accès limité selon le rôle" : "Access scoped by role"}</span><span><Check size={18}/>{locale === "fr" ? "Résultats publiés par l’établissement" : "Results published by the school"}</span><span><X size={18}/>{locale === "fr" ? "La synchronisation hors ligne n’est pas disponible" : "Offline sync is not currently available"}</span></div></div></section>

      <section className="section"><div className="wrap educator-row"><img src="/reference/using-system.jpg" alt="School staff using the academic workspace together" /><div><h2>{t.educatorsTitle}</h2><p>{t.educatorsSub}</p></div></div></section>

      <section id="school-stories" className="section testimonial-section" aria-labelledby="testimonials-title"><div className="wrap testimonial-layout"><div><h2 id="testimonials-title">{t.storyTitle}</h2></div>{testimonials.length > 0 ? <div className="testimonial-carousel"><blockquote className="testimonial-quote" key={testimonials[storyIndex % testimonials.length]?.slug}>{testimonials[storyIndex % testimonials.length]?.payload.imageUrl?.startsWith("/reference/") && <img src={testimonials[storyIndex % testimonials.length]?.payload.imageUrl} alt={testimonials[storyIndex % testimonials.length]?.payload.imageAlt ?? ""} loading="lazy"/>}<span className="story-preview-label">{previewContent ? t.previewStoryLabel : (locale === "fr" ? "Témoignage publié" : "Published testimonial")}</span><p>“{testimonials[storyIndex % testimonials.length]?.payload.quoteTranslation?.[locale] ?? testimonials[storyIndex % testimonials.length]?.payload.quote}”</p><footer><strong>{testimonials[storyIndex % testimonials.length]?.payload.fullName}</strong><span>{testimonials[storyIndex % testimonials.length]?.payload.role} · {testimonials[storyIndex % testimonials.length]?.payload.institution}{testimonials[storyIndex % testimonials.length]?.payload.location ? ` · ${testimonials[storyIndex % testimonials.length]?.payload.location}` : ""}</span></footer></blockquote><div className="story-controls"><span>{storyIndex + 1} / {testimonials.length}</span><div><button type="button" aria-label={t.storyPrevious} onClick={() => setStoryIndex((value) => (value + testimonials.length - 1) % testimonials.length)}><ChevronLeft size={18}/></button><button type="button" aria-label={t.storyNext} onClick={() => setStoryIndex((value) => (value + 1) % testimonials.length)}><ChevronRight size={18}/></button></div></div></div> : <div className="testimonial-fallback"><img className="story-fallback-photo" src="/reference/using-system.jpg" alt={t.storyPhotoNote} loading="lazy"/><span className="story-preview-label">{t.storyPhotoNote}</span><p>{t.storyFallback}</p><a className="text-link" href="#demo-video">{locale === "fr" ? "Explorer la démonstration" : "Explore the product walkthrough"}<ArrowRight size={17}/></a></div>}</div></section>

      <section id="data-ownership" className="section data-ownership-section" aria-labelledby="data-ownership-title"><div className="wrap data-ownership-layout"><div className="data-archive-visual" role="img" aria-label={t.dataVisual}><div className="archive-folder"><span><LockKeyhole size={20}/>{locale === "fr" ? "DOSSIERS SCOLAIRES" : "SCHOOL RECORDS"}</span><strong>{locale === "fr" ? "Remise sécurisée" : "Secure handover"}</strong><small>{locale === "fr" ? "Selon le contrat convenu" : "Under agreed contract terms"}</small></div></div><div className="data-ownership-copy"><h2 id="data-ownership-title">{t.dataTitle}</h2><p>{t.dataCopy}</p><small>{t.dataNote}</small><a className="text-link" href="#contact">{t.dataLink}<ArrowRight size={17}/></a></div></div></section>

      <section id="demo-video" className="section alt"><div className="wrap"><div className="section-head"><h2>{locale === "fr" ? "Découvrez l’espace SoftTech Academy" : "See the SoftTech Academy workspace"}</h2><p>{locale === "fr" ? "Une capture vidéo réelle du produit sera ajoutée après validation. En attendant, explorez les aperçus illustratifs." : "An approved product recording will be added when available. For now, explore the clearly illustrative previews."}</p></div><div className="recording-placeholder"><span aria-hidden="true">▶</span><strong>{locale === "fr" ? "Vidéo de démonstration à venir" : "Product walkthrough placeholder"}</strong><small>{locale === "fr" ? "Aucune vidéo réelle du produit n’est publiée pour le moment." : "No actual product walkthrough is published yet."}</small></div></div></section>

      <section id="pricing" className="section"><div className="wrap"><div className="cta"><div><h2>{t.cta}</h2><p>{t.ctaSub}</p></div><a className="button" href="#contact">{t.request} <ArrowRight size={17} /></a></div></div></section>
      <section id="faq" className="section alt"><div className="wrap"><div className="section-head"><h2>{t.faqTitle}</h2><p>{t.faqSub}</p></div><div className="faq-list">{t.faqs.map((item) => <details className="faq-item" key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div></div></section>
      <section id="download" className="section" aria-labelledby="download-title"><div className="wrap download-panel"><Image className="android-app-preview" src="/android-app-preview.svg" width={390} height={810} alt={t.downloadIllustrative} loading="lazy" sizes="(max-width: 680px) 240px, 32vw" /><div className="download-copy"><span className="download-kicker">{t.downloadEyebrow}</span><h2 id="download-title">{t.downloadTitle}</h2><p>{t.downloadSub}</p><small className="product-illustration-note">{t.downloadIllustrative}</small>{playStoreUrl ? <a className="google-play-badge" href={playStoreUrl} target="_blank" rel="noreferrer" aria-label={`${t.playBadgeTop} ${t.playBadgeName}`}><GooglePlayMark /><span><small>{t.playBadgeTop}</small><strong>{t.playBadgeName}</strong></span></a> : <span className="google-play-badge unavailable" aria-disabled="true" aria-label={t.playUnavailable}><GooglePlayMark /><span><small>{t.playBadgeTop}</small><strong>{t.playBadgeName}</strong></span></span>}</div></div></section>
      <section id="contact" className="section alt contact-section"><div className="wrap contact-layout">
        <div className="contact-intro"><h2>{t.contactTitle}</h2><p>{t.contactSub}</p><div className="contact-details">
          <a className="contact-link" href={whatsappNumber ? `https://wa.me/${whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(locale === "fr" ? "Bonjour SoftTech Academy, je souhaite en savoir plus sur le système de gestion scolaire et demander une offre." : "Hello SoftTech Academy, I would like to learn more about the school management system and request an offer.")}` : undefined} target={whatsappNumber ? "_blank" : undefined} rel={whatsappNumber ? "noreferrer" : undefined} aria-disabled={!whatsappNumber} aria-label={`${t.contactWhatsApp}: ${whatsappNumber || t.contactWhatsAppPlaceholder}`}><span className="contact-icon"><MessageCircle size={19}/></span><span className="contact-link-copy"><strong>{t.contactWhatsApp}</strong><small>{whatsappNumber ? `+${whatsappNumber.replace(/^\+/, "")}` : t.contactWhatsAppPlaceholder}</small></span><ArrowRight className="contact-link-arrow" size={16}/></a>
          <a className="contact-link" href={contactEmail ? `mailto:${contactEmail}` : undefined} aria-disabled={!contactEmail} aria-label={`${t.contactEmail}: ${contactEmail || t.contactEmailPlaceholder}`}><span className="contact-icon"><Mail size={19}/></span><span className="contact-link-copy"><strong>{t.contactEmail}</strong><small>{contactEmail || t.contactEmailPlaceholder}</small></span><ArrowRight className="contact-link-arrow" size={16}/></a>
          <a className="contact-link" href={contactPhone ? `tel:${contactPhone.replace(/[^\d+]/g, "")}` : undefined} aria-disabled={!contactPhone} aria-label={`${t.contactPhone}: ${contactPhone || t.contactPhonePlaceholder}`}><span className="contact-icon"><Phone size={19}/></span><span className="contact-link-copy"><strong>{t.contactPhone}</strong><small>{contactPhone || t.contactPhonePlaceholder}</small></span><ArrowRight className="contact-link-arrow" size={16}/></a>
        </div>{(!whatsappNumber || !contactEmail || !contactPhone) && <p className="contact-config-note">{t.contactSetup}</p>}</div>
        <div className="contact-form-wrap">{offerState === "sent" ? <p className="contact-success" role="status">{t.sent}</p> : <form className="contact-form" onSubmit={submitOffer}><div className="contact-form-grid"><label>{t.schoolName}<input required name="institutionName" className="field" minLength={2} maxLength={160}/></label><label>{t.contact}<input required name="contactName" className="field" minLength={2} maxLength={120}/></label><label>{t.email}<input required name="email" type="email" className="field"/></label><label>{t.phone}<input required name="phone" type="tel" className="field" minLength={6} maxLength={30}/></label><label>{t.town}<input required name="town" className="field"/></label><label>{t.size}<select name="studentCountBand" className="field"><option value="under-200">{t.counts[0]}</option><option value="200-500">{t.counts[1]}</option><option value="501-1000">{t.counts[2]}</option><option value="over-1000">{t.counts[3]}</option></select></label></div><button className="button" type="submit" disabled={offerState === "sending"}>{offerState === "sending" ? t.sending : t.contactRequest}<ArrowRight size={17}/></button>{offerState === "error" && <p className="contact-error" role="alert">{offerError}</p>}</form>}</div>
      </div></section>
    </main>

    <footer className="footer"><div className="wrap footer-inner"><a className="brand" href="#top"><img className="brand-image" src="/logo-b.svg" alt="" /><span><strong>SoftTech Academy</strong><small>School Management System</small></span></a><span>{t.footer}</span><div className="footer-links"><a href={`/features?lang=${locale}`}>{t.nav[0]?.label}</a><a href={`/solutions/primary-schools?lang=${locale}`}>{locale === "fr" ? "Écoles primaires" : "Primary schools"}</a><a href={`/solutions/secondary-schools?lang=${locale}`}>{locale === "fr" ? "Établissements secondaires" : "Secondary schools"}</a><a href={`/?lang=${locale}#sample-report`}>{t.nav[1]?.label}</a><a href={`/?lang=${locale}#pricing`}>{t.nav[2]?.label}</a><a href={`/?lang=${locale}#faq`}>{t.nav[3]?.label}</a><a href={`/?lang=${locale}#contact`}>{t.contactTitle}</a></div></div></footer>

    {finderOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setFinderOpen(false); }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="finder-title"><div className="dialog-head"><div><h2 id="finder-title">{selected ? selected.name : t.findTitle}</h2><p>{selected ? `${selected.town}, ${selected.region} · ${t.code}: ${selected.code}` : t.findSub}</p></div><button type="button" className="close" aria-label={t.close} onClick={() => setFinderOpen(false)}><X /></button></div>{selected ? <div><a className="button" href={`${schoolApp}/s/${selected.slug}/sign-in`}>{t.openSchool} <ArrowRight size={17} /></a></div> : <><div className="search-row"><label htmlFor="school-query" className="sr-only">{t.search}</label><input id="school-query" ref={searchRef} className="field" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={t.search} autoComplete="organization" /><span className="art-icon" aria-hidden="true"><Search size={18} /></span></div><div className="result-list" aria-live="polite">{searchState === "loading" && <p className="status">{t.searching}</p>}{searchState === "error" && <p className="status error">{t.finderErr}</p>}{searchState === "ready" && institutions.length === 0 && <p className="status">{t.empty}</p>}{institutions.map((institution) => <button key={institution.id} type="button" className="school-result" onClick={() => setSelected(institution)}><span><strong>{institution.name}</strong><small>{institution.town}, {institution.region} · {institution.code}</small></span><ArrowRight size={18} /></button>)}</div>{searchState === "ready" && pageInfo.totalPages > 1 && <nav className="pagination" aria-label={t.findTitle}><button className="page-button" type="button" aria-label={t.previous} disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={18} />{t.previous}</button><span aria-live="polite">{t.page} {pageInfo.page} {t.of} {pageInfo.totalPages}</span><button className="page-button" type="button" aria-label={t.next} disabled={page >= pageInfo.totalPages} onClick={() => setPage((value) => Math.min(pageInfo.totalPages, value + 1))}>{t.next}<ChevronRight size={18} /></button></nav>}</>}</section></div>}

    {offerOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOfferOpen(false); }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="offer-title"><div className="dialog-head"><div><h2 id="offer-title">{t.offerTitle}</h2><p>{t.offerSub}</p></div><button type="button" className="close" aria-label={t.close} onClick={() => setOfferOpen(false)}><X /></button></div>{offerState === "sent" ? <p className="status" role="status">{t.sent}</p> : <form className="offer-form" onSubmit={submitOffer}><div className="offer-grid"><label>{t.schoolName}<input required name="institutionName" className="field" minLength={2} maxLength={160} /></label><label>{t.contact}<input required name="contactName" className="field" minLength={2} maxLength={120} /></label><label>{t.email}<input required name="email" type="email" className="field" /></label><label>{t.phone}<input required name="phone" type="tel" className="field" minLength={6} maxLength={30} /></label><label>{t.town}<input required name="town" className="field" /></label><label>{t.size}<select name="studentCountBand" className="field"><option value="under-200">{t.counts[0]}</option><option value="200-500">{t.counts[1]}</option><option value="501-1000">{t.counts[2]}</option><option value="over-1000">{t.counts[3]}</option></select></label></div><button className="button" type="submit" disabled={offerState === "sending"}>{offerState === "sending" ? t.sending : t.submit}</button>{offerError && <p className="status error" role="alert">{offerError}</p>}</form>}</section></div>}
  </>;
}
