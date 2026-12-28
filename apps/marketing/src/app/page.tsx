"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import { ArrowRight, BookOpenCheck, ChartNoAxesCombined, Check, ChevronLeft, ChevronRight, Languages, LockKeyhole, Mail, MessageCircle, Phone, Search, ShieldCheck, UsersRound, X } from "lucide-react";

type Locale = "en" | "fr";
type Institution = { id: string; code: string; slug: string; name: string; town: string; region: string };
type PageInfo = { page: number; pageSize: number; total: number; totalPages: number };
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const schoolApp = process.env.NEXT_PUBLIC_SCHOOL_URL ?? "http://localhost:3001";
const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "237600000000";
const contactPhone = process.env.NEXT_PUBLIC_CONTACT_PHONE ?? "+237 600 000 000";
const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "hello@softtechacademy.cm";
function GooglePlayMark() {
  return <svg className="google-play-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill="#34A853" d="M3.2 2.6c-.3.3-.5.7-.5 1.2v16.4c0 .5.2.9.5 1.2L12.7 12z"/><path fill="#4285F4" d="m3.2 21.4.2.2c.5.4 1.2.4 1.9 0l10.8-6.1-3.4-3.5z"/><path fill="#FBBC04" d="m16.1 15.5 4.1-2.3c1.1-.6 1.1-1.8 0-2.4l-4.1-2.3L12.7 12z"/><path fill="#EA4335" d="M3.2 2.6 12.7 12l3.4-3.5L5.3 2.4c-.8-.4-1.5-.4-2.1.2"/></svg>;
}

const copy = {
  en: {
    nav: [{ label: "Features", href: "#school-gets" }, { label: "Sample report", href: "#sample-report" }, { label: "Pricing", href: "#pricing" }, { label: "FAQ", href: "#faq" }],
    signIn: "Sign in", language: "Language", badge: "BUILT FOR SCHOOLS IN CAMEROON",
    titleA: "Simplifying institutional", titleB: "management.",
    intro: "Manage students, staff, results, report cards, transcripts, and school fees in one bilingual platform.",
    explore: "Find my institution", offer: "Request a trial price", tryDemo: "Try demo", trust1: "Academic workflows first", trust2: "English & French", trust3: "School-controlled access",
    why: "What your school gets", whySub: "One bilingual workspace for learner records, staff, classes, marks, results, fees, school documents, and parent access to children’s results.",
    coverageTitle: "Built for schools from Buea to Yaoundé", coverageSub: "A bilingual platform for school communities across Cameroon.", coverageMapAlt: "Map of Cameroon with locations between Buea and Yaoundé.", coverageTowns: ["Buea", "Douala", "Yaoundé", "Bafoussam"],
    feature1: "Reliable results", feature1d: "Use your school’s grading policy to calculate, review, and publish results with a clear approval trail.",
    feature2: "Mark entry that keeps pace", feature2d: "Save each learner’s mark independently and see what is still missing before review.",
    feature3: "Records with a history", feature3d: "Keep enrolment and academic records organized by year, class, and learner.",
    feature4: "Private by institution", feature4d: "Each school works in its own protected space, with access based on staff responsibilities.",
    feature5: "Reports in both languages", feature5d: "Review and prepare school documents in English or French, with consistent layouts.",
    feature6: "Made for the school office", feature6d: "A focused daily workspace for administrators, examination officers, teachers, and bursars.",
    cta: "See whether Academy fits your school", ctaSub: "Request an introductory trial price and test the system with your team before choosing a full subscription.",
    request: "Request a trial price", footer: "© SoftTech Academy", contactTitle: "Talk with us", contactSub: "Tell us about your school and our team will get back to you.", contactWhatsApp: "WhatsApp", contactEmail: "Email", contactPhone: "Call us", contactWhatsAppPlaceholder: "+237 600 000 000", contactEmailPlaceholder: "hello@softtechacademy.cm", contactPhonePlaceholder: "+237 600 000 000", contactRequest: "Request a free quote",
    findTitle: "Find your institution", findSub: "Search by institution name, town, or school code.", search: "Search schools", searching: "Searching…", empty: "No public institutions found for this search.", previous: "Previous page", next: "Next page", page: "Page", of: "of",
    finderErr: "We couldn’t load the institution directory. Check your connection and try again.", code: "School code", close: "Close", openSchool: "Continue to school sign in",
    offerTitle: "Request introductory trial pricing", offerSub: "Share your school details and the team will discuss a trial amount so you can test the system before a full subscription.", schoolName: "Institution name", contact: "Contact person", email: "Email", phone: "Phone", town: "Town", size: "Learner count", submit: "Send enquiry", sending: "Sending…", sent: "Your enquiry was received. The onboarding team will contact you.", submitErr: "We couldn’t send the enquiry. Please try again.", required: "Please complete each field.",
    counts: ["Under 200", "200–500", "501–1,000", "Over 1,000"],
    downloadEyebrow: "ANDROID APP", downloadTitle: "School work on the move", downloadSub: "A mobile experience for keeping school work close, on Android phones and tablets.", playBadgeTop: "GET IT ON", playBadgeName: "Google Play", playUnavailable: "Google Play listing not available yet", navigation: "Main navigation",
    productTag: "Academic work, in one place", productDetails: "Classes · marks · results · reports",
    sampleReportTitle: "A clear report, ready to share", sampleReportSub: "See how your school can present learner results in a clear, consistent report.", sampleReportLabel: "SAMPLE REPORT", reportTerm: "Term 2 · 2026/27", reportLearner: "Learner", reportClass: "Class", reportAverage: "Average", reportStatus: "Promoted", reportSubjects: ["English", "Mathematics", "French", "Biology"],
    parentsTitle: "Parents can sign in and view their children's results.", parentsSub: "Each parent sees the children linked to their account and the results their school has published.", parentEyebrow: "PARENT ACCESS", parentScreenHint: "Parent view screenshot placeholder", parentGreeting: "Welcome back", parentChildName: "Aline Manga", parentClass: "Form 3A · Mount Horizon College", parentPublished: "Published result", parentTerm: "Term 1 · 2026/27", parentResultDetails: "3 subjects available", screensTitle: "See the school workspace", screensSub: "A closer look at everyday tasks in SoftTech Academy.", screenMarks: "Mark entry", screenMarksSub: "Enter and review learner marks.", screenFees: "School fees", screenFeesSub: "Track fee records and balances.", screenDashboard: "School dashboard", screenDashboardSub: "See the work available to your role.", educatorsTitle: "Built for the people who keep school moving", educatorsSub: "Teachers, examination staff, administrators, and bursars share one clear view of the work they are responsible for.",
    faqTitle: "Frequently asked questions", faqSub: "A few things school teams often want to know before getting started.", faqs: [
      { question: "Can our staff use the system in English and French?", answer: "The public site and mobile app support English and French. Ask us about the language setup for your school workspace during the introductory discussion." },
      { question: "Which school tasks can we manage?", answer: "The workspace brings learner and staff records, classes, subjects, marks, results, school fees, requests, and documents together." },
      { question: "Can parents see their children's results?", answer: "Yes. Parents can sign in to view their own children's results." },
      { question: "Can we try the system before taking a full subscription?", answer: "Request introductory trial pricing. The team can explain the trial amount and help your school test the workflows before choosing a full subscription." },
      { question: "Can different staff members have different access?", answer: "Yes. School accounts use roles for administrators, principals, examination officers, teachers, and bursars." },
      { question: "Is the Android app available on Google Play?", answer: "The Android experience is designed for phones and tablets. The Google Play button will open the listing once the approved listing is published." },
    ],
  },
  fr: {
    nav: [{ label: "Fonctionnalités", href: "#school-gets" }, { label: "Bulletin exemple", href: "#sample-report" }, { label: "Tarifs", href: "#pricing" }, { label: "FAQ", href: "#faq" }],
    signIn: "Connexion", language: "Langue", badge: "CONÇU POUR LES ÉTABLISSEMENTS AU CAMEROUN",
    titleA: "Simplifier la gestion", titleB: "scolaire.",
    intro: "Gérez les élèves, le personnel, les résultats, les bulletins, les relevés et les frais scolaires dans un espace bilingue.",
    explore: "Trouver mon établissement", offer: "Demander un tarif d’essai", tryDemo: "Essayer la démo", trust1: "Priorité aux activités académiques", trust2: "Anglais et français", trust3: "Accès géré par l’établissement",
    why: "Ce que reçoit votre établissement", whySub: "Un espace bilingue pour les dossiers des élèves, le personnel, les classes, les notes, les résultats, les frais, les documents scolaires et l’accès des parents aux résultats de leurs enfants.",
    coverageTitle: "Conçu pour les établissements de Buea à Yaoundé", coverageSub: "Une plateforme bilingue pour les communautés scolaires du Cameroun.", coverageMapAlt: "Carte du Cameroun avec les villes entre Buea et Yaoundé.", coverageTowns: ["Buea", "Douala", "Yaoundé", "Bafoussam"],
    feature1: "Des résultats fiables", feature1d: "Appliquez la politique de notation de votre établissement pour calculer, vérifier et publier avec une validation visible.",
    feature2: "Saisie des notes fluide", feature2d: "Enregistrez chaque note individuellement et repérez les informations manquantes avant la vérification.",
    feature3: "Des dossiers avec historique", feature3d: "Organisez les inscriptions et dossiers académiques par année, classe et élève.",
    feature4: "Un espace privé par établissement", feature4d: "Chaque établissement dispose d’un espace protégé et d’autorisations selon les responsabilités du personnel.",
    feature5: "Des documents dans les deux langues", feature5d: "Consultez et préparez les documents scolaires en anglais ou en français dans des formats cohérents.",
    feature6: "Pensé pour le secrétariat scolaire", feature6d: "Un espace quotidien pour l’administration, les examens, les enseignants et la comptabilité scolaire.",
    cta: "Vérifiez si Academy convient à votre établissement", ctaSub: "Demandez un tarif d’essai de lancement et testez le système avec votre équipe avant de choisir un abonnement complet.",
    request: "Demander un tarif d’essai", footer: "© SoftTech Academy", contactTitle: "Parlons avec notre équipe", contactSub: "Présentez-nous votre établissement et notre équipe vous répondra.", contactWhatsApp: "WhatsApp", contactEmail: "E-mail", contactPhone: "Nous appeler", contactWhatsAppPlaceholder: "+237 600 000 000", contactEmailPlaceholder: "hello@softtechacademy.cm", contactPhonePlaceholder: "+237 600 000 000", contactRequest: "Demander un devis gratuit",
    findTitle: "Trouver votre établissement", findSub: "Recherchez par nom, ville ou code de l’établissement.", search: "Rechercher un établissement", searching: "Recherche…", empty: "Aucun établissement public trouvé pour cette recherche.", previous: "Page précédente", next: "Page suivante", page: "Page", of: "sur",
    finderErr: "Impossible de charger le répertoire. Vérifiez votre connexion puis réessayez.", code: "Code établissement", close: "Fermer", openSchool: "Continuer vers la connexion scolaire",
    offerTitle: "Demander un tarif d’essai de lancement", offerSub: "Indiquez les coordonnées de votre établissement pour discuter du montant d’essai et tester le système avant un abonnement complet.", schoolName: "Nom de l’établissement", contact: "Personne à contacter", email: "E-mail", phone: "Téléphone", town: "Ville", size: "Nombre d’élèves", submit: "Envoyer la demande", sending: "Envoi…", sent: "Votre demande a été reçue. L’équipe vous contactera.", submitErr: "Impossible d’envoyer la demande. Réessayez.", required: "Veuillez remplir tous les champs.",
    counts: ["Moins de 200", "200–500", "501–1 000", "Plus de 1 000"],
    downloadEyebrow: "APPLICATION ANDROID", downloadTitle: "Le travail scolaire en déplacement", downloadSub: "Un espace mobile pour garder les tâches scolaires à portée de main, sur téléphone ou tablette Android.", playBadgeTop: "TÉLÉCHARGER SUR", playBadgeName: "Google Play", playUnavailable: "Fiche Google Play indisponible pour le moment", navigation: "Navigation principale",
    productTag: "Le travail académique au même endroit", productDetails: "Classes · notes · résultats · bulletins",
    sampleReportTitle: "Un bulletin clair, prêt à partager", sampleReportSub: "Découvrez comment présenter les résultats des élèves dans un bulletin clair et cohérent.", sampleReportLabel: "BULLETIN EXEMPLE", reportTerm: "2e trimestre · 2026/27", reportLearner: "Élève", reportClass: "Classe", reportAverage: "Moyenne", reportStatus: "Admis", reportSubjects: ["Anglais", "Mathématiques", "Français", "Biologie"],
    parentsTitle: "Les parents peuvent se connecter et consulter les résultats de leurs enfants.", parentsSub: "Chaque parent voit les enfants liés à son compte et les résultats publiés par leur établissement.", parentEyebrow: "ESPACE PARENT", parentScreenHint: "Aperçu de l’espace parent", parentGreeting: "Bienvenue", parentChildName: "Aline Manga", parentClass: "Form 3A · Mount Horizon College", parentPublished: "Résultat publié", parentTerm: "1er trimestre · 2026/27", parentResultDetails: "3 matières disponibles", screensTitle: "Découvrez l’espace scolaire", screensSub: "Un aperçu des tâches quotidiennes dans SoftTech Academy.", screenMarks: "Saisie des notes", screenMarksSub: "Saisir et vérifier les notes des élèves.", screenFees: "Frais scolaires", screenFeesSub: "Suivre les paiements et les soldes.", screenDashboard: "Tableau de bord", screenDashboardSub: "Voir les tâches accessibles selon votre rôle.", educatorsTitle: "Conçu pour celles et ceux qui font vivre l’école", educatorsSub: "Enseignants, équipes d’examens, administration et intendance partagent une vue claire des tâches dont ils sont responsables.",
    faqTitle: "Questions fréquentes", faqSub: "Quelques réponses aux questions que les équipes scolaires se posent avant de commencer.", faqs: [
      { question: "Notre personnel peut-il utiliser le système en anglais et en français ?", answer: "Le site public et l’application mobile prennent en charge l’anglais et le français. Nous pourrons vous présenter les options de langue de l’espace scolaire lors de l’échange de lancement." },
      { question: "Quelles tâches scolaires pouvons-nous gérer ?", answer: "L’espace réunit les dossiers des élèves et du personnel, les classes, les matières, les notes, les résultats, les frais, les demandes et les documents." },
      { question: "Les parents peuvent-ils consulter les résultats de leurs enfants ?", answer: "Oui. Les parents peuvent se connecter pour consulter les résultats de leurs propres enfants." },
      { question: "Pouvons-nous tester le système avant un abonnement complet ?", answer: "Demandez un tarif d’essai de lancement. L’équipe pourra préciser le montant de la période d’essai et aider votre établissement à tester les méthodes de travail avant un abonnement complet." },
      { question: "Les membres du personnel peuvent-ils avoir des accès différents ?", answer: "Oui. Les comptes scolaires utilisent des rôles pour les administrateurs, proviseurs, responsables des examens, enseignants et comptables." },
      { question: "L’application Android est-elle disponible sur Google Play ?", answer: "L’expérience Android est conçue pour les téléphones et les tablettes. Le bouton Google Play ouvrira la fiche dès sa publication officielle." },
    ],
  },
} as const;

export default function HomePage() {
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
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const offerTriggerRef = useRef<HTMLElement | null>(null);
  const t = copy[locale];

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("find") === "1") {
      setFinderOpen(true);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    }
    const saved = window.localStorage.getItem("academy-locale");
    if (saved === "fr" || saved === "en") { setLocale(saved); document.documentElement.lang = saved; }
  }, []);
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
    triggerRef.current = event.currentTarget;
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
        <button className="header-sign-in" type="button" onClick={openFinder}>{t.signIn}</button>
        <button className={`menu-toggle${menuOpen ? " is-open" : ""}`} type="button" aria-label={menuOpen ? (locale === "fr" ? "Fermer la navigation" : "Close navigation") : (locale === "fr" ? "Ouvrir la navigation" : "Open navigation")} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen((open) => !open)}><span/><span/><span/></button>
      </div>
      <button className={`mobile-drawer-backdrop${menuOpen ? " is-open" : ""}`} type="button" aria-label={locale === "fr" ? "Fermer le menu" : "Close menu"} tabIndex={menuOpen ? 0 : -1} onClick={() => setMenuOpen(false)} />
      <aside id="mobile-menu" className={`mobile-drawer${menuOpen ? " is-open" : ""}`} aria-label={t.navigation} aria-hidden={!menuOpen}>
        <button className="mobile-drawer-close" type="button" aria-label={locale === "fr" ? "Fermer le menu" : "Close menu"} onClick={() => setMenuOpen(false)}><X size={22}/></button>
        <button className="button mobile-drawer-sign-in" type="button" onClick={(event) => { setMenuOpen(false); openFinder(event); }}>{t.signIn}<ArrowRight size={17}/></button>
      </aside>
    </header>

    <main id="top">
      <section className="wrap hero">
        <div>
          <div className="hero-eyebrow"><span className="cameroon-motif hero-flag" aria-hidden="true"><i /><i /><i /></span><span>{t.badge}</span></div>
          <h1>{t.titleA} <span>{t.titleB}</span></h1>
          <p className="hero-copy">{t.intro}</p>
          <div className="hero-actions"><a className="button" href="#contact">{t.offer} <ArrowRight size={17} /></a><button className="button secondary" type="button" onClick={() => { window.location.href = `${schoolApp}/s/mount-horizon-college/sign-in`; }}>{t.tryDemo}</button></div>
          <div className="trust-line"><span><Check size={15} />{t.trust1}</span><span><Check size={15} />{t.trust2}</span><span><Check size={15} />{t.trust3}</span></div>
        </div>
        <div className="hero-photo-wrap"><img src="/reference/hero.jpg" alt="Cameroonian school learners speaking with their teacher on campus" /></div>
      </section>

      <section id="cameroon-network" className="coverage-section alt" aria-labelledby="coverage-title"><div className="wrap coverage-compact"><img className="coverage-map" src="/cameroon-school-map.svg" alt={t.coverageMapAlt} loading="lazy" /><div className="coverage-copy"><h2 id="coverage-title">{t.coverageTitle}</h2><p>{t.coverageSub}</p><ul className="coverage-schools">{t.coverageTowns.map((town) => <li key={town}>{town}</li>)}</ul></div></div></section>

      <section id="school-gets" className="section"><div className="wrap"><div className="section-head"><h2>{t.why}</h2><p>{t.whySub}</p></div><div className="features">
        <article className="feature"><span className="feature-icon"><ChartNoAxesCombined size={22} /></span><h3>{t.feature1}</h3><p>{t.feature1d}</p></article>
        <article className="feature"><span className="feature-icon"><BookOpenCheck size={22} /></span><h3>{t.feature2}</h3><p>{t.feature2d}</p></article>
        <article className="feature"><span className="feature-icon"><UsersRound size={22} /></span><h3>{t.feature3}</h3><p>{t.feature3d}</p></article>
        <article className="feature"><span className="feature-icon"><LockKeyhole size={22} /></span><h3>{t.feature4}</h3><p>{t.feature4d}</p></article>
        <article className="feature"><span className="feature-icon"><Languages size={22} /></span><h3>{t.feature5}</h3><p>{t.feature5d}</p></article>
        <article className="feature"><span className="feature-icon"><ShieldCheck size={22} /></span><h3>{t.feature6}</h3><p>{t.feature6d}</p></article>
      </div></div></section>

      <section className="section alt" aria-labelledby="screens-title"><div className="wrap"><div className="section-head"><h2 id="screens-title">{t.screensTitle}</h2><p>{t.screensSub}</p></div><div className="product-screens">
        <article className="screen-card"><div className="screen-mock marks-mock" aria-hidden="true"><div className="mock-toolbar"><i/><i/><i/></div><div className="mock-heading"/><div className="mock-row"><i/><i/><i/></div><div className="mock-row"><i/><i/><i/></div><div className="mock-row"><i/><i/><i/></div></div><h3>{t.screenMarks}</h3><p>{t.screenMarksSub}</p></article>
        <article className="screen-card"><div className="screen-mock fees-mock" aria-hidden="true"><div className="mock-toolbar"><i/><i/><i/></div><div className="mock-balance"/><div className="mock-row"><i/><i/><i/></div><div className="mock-row"><i/><i/><i/></div><div className="mock-row"><i/><i/><i/></div></div><h3>{t.screenFees}</h3><p>{t.screenFeesSub}</p></article>
        <article className="screen-card"><div className="screen-mock dashboard-mock" aria-hidden="true"><div className="mock-toolbar"><i/><i/><i/></div><div className="mock-stats"><i/><i/><i/></div><div className="mock-chart"><i/><i/><i/><i/><i/><i/><i/></div><div className="mock-row"><i/><i/><i/></div></div><h3>{t.screenDashboard}</h3><p>{t.screenDashboardSub}</p></article>
      </div></div></section>

      <section id="sample-report" className="section" aria-labelledby="sample-report-title"><div className="wrap sample-report-layout"><div className="sample-report-intro"><h2 id="sample-report-title">{t.sampleReportTitle}</h2><p>{t.sampleReportSub}</p></div><article className="report-preview" aria-label={t.sampleReportLabel}><header className="report-preview-header"><div className="report-school-brand"><img src="/logo-b.svg" alt="" /><span><strong>Mount Horizon College</strong><small>{t.reportTerm}</small></span></div><span className="report-tag">{t.sampleReportLabel}</span></header><div className="report-learner"><span><small>{t.reportLearner}</small><strong>Amara Nfor</strong></span><span><small>{t.reportClass}</small><strong>Form 2A</strong></span></div><table className="report-table"><thead><tr><th>{locale === "fr" ? "Matière" : "Subject"}</th><th>{locale === "fr" ? "Note / 20" : "Score / 20"}</th><th>{locale === "fr" ? "Mention" : "Grade"}</th></tr></thead><tbody>{t.reportSubjects.map((subject, index) => { const scores = [17, 15, 16, 18]; const score = scores[index] ?? 0; return <tr key={subject}><td>{subject}</td><td>{score}</td><td>{score >= 16 ? "A" : "B"}</td></tr>; })}</tbody></table><footer className="report-preview-footer"><span><small>{t.reportAverage}</small><strong>16.5 / 20</strong></span><span className="report-status">{t.reportStatus}</span></footer></article></div></section>

      <section className="section alt parent-access" aria-labelledby="parents-title"><div className="wrap parent-access-layout"><div><span className="download-kicker">{t.parentEyebrow}</span><h2 id="parents-title">{t.parentsTitle}</h2><p>{t.parentsSub}</p></div><div className="parent-phone-placeholder" role="img" aria-label={t.parentScreenHint}><div className="phone-shell"><div className="phone-camera"/><div className="phone-screen"><div className="phone-brand"><img src="/logo-b.svg" alt=""/><strong>SoftTech Academy</strong></div><span className="phone-greeting">{t.parentGreeting}</span><strong className="phone-child">{t.parentChildName}</strong><span className="phone-class">{t.parentClass}</span><div className="phone-result"><span>{t.parentPublished}</span><strong>{t.parentTerm}</strong><small>{t.parentResultDetails}</small></div><span className="phone-placeholder-label">{t.parentScreenHint}</span></div></div></div></div></section>

      <section className="section"><div className="wrap educator-row"><img src="/reference/using-system.jpg" alt="School staff using the academic workspace together" /><div><h2>{t.educatorsTitle}</h2><p>{t.educatorsSub}</p></div></div></section>

      <section id="demo-video" className="section alt"><div className="wrap"><div className="section-head"><h2>See a classroom in action</h2><p>Illustrative classroom footage. This is sample stock video, not a recording of the software.</p></div><figure className="demo-video"><video controls preload="metadata" playsInline poster="/reference/using-system.jpg" aria-label="Illustrative classroom footage"><source src="https://videos.pexels.com/video-files/5427884/5427884-hd_1920_1080_25fps.mp4" type="video/mp4" />Your browser does not support embedded video.</video><figcaption>Classroom sample video by Tima Miroshnichenko via <a href="https://www.pexels.com/video/teacher-and-students-in-class-5427884/" target="_blank" rel="noreferrer">Pexels</a>.</figcaption></figure></div></section>

      <section id="pricing" className="section"><div className="wrap"><div className="cta"><div><h2>{t.cta}</h2><p>{t.ctaSub}</p></div><a className="button" href="#contact">{t.request} <ArrowRight size={17} /></a></div></div></section>
      <section id="faq" className="section alt"><div className="wrap"><div className="section-head"><h2>{t.faqTitle}</h2><p>{t.faqSub}</p></div><div className="faq-list">{t.faqs.map((item) => <details className="faq-item" key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div></div></section>
      <section id="download" className="section" aria-labelledby="download-title"><div className="wrap download-panel"><img className="android-app-preview" src="/android-app-preview.svg" alt="SoftTech Academy Android app screen showing school overview, learner and staff counts, and class activity." loading="lazy" /><div className="download-copy"><span className="download-kicker">{t.downloadEyebrow}</span><h2 id="download-title">{t.downloadTitle}</h2><p>{t.downloadSub}</p>{playStoreUrl ? <a className="google-play-badge" href={playStoreUrl} target="_blank" rel="noreferrer" aria-label={`${t.playBadgeTop} ${t.playBadgeName}`}><GooglePlayMark /><span><small>{t.playBadgeTop}</small><strong>{t.playBadgeName}</strong></span></a> : <span className="google-play-badge unavailable" aria-disabled="true" aria-label={t.playUnavailable}><GooglePlayMark /><span><small>{t.playBadgeTop}</small><strong>{t.playBadgeName}</strong></span></span>}</div></div></section>
      <section id="contact" className="section alt contact-section"><div className="wrap contact-layout">
        <div className="contact-intro"><h2>{t.contactTitle}</h2><p>{t.contactSub}</p><div className="contact-details">
          <a className="contact-link" href={`https://wa.me/${whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(locale === "fr" ? "Bonjour SoftTech Academy, je souhaite en savoir plus sur le système de gestion scolaire et demander un tarif d’essai." : "Hello SoftTech Academy, I would like to learn more about the school management system and request a trial price.")}`} target="_blank" rel="noreferrer" aria-label={`${t.contactWhatsApp}: ${t.contactWhatsAppPlaceholder}`}><span className="contact-icon"><MessageCircle size={19}/></span><span className="contact-link-copy"><strong>{t.contactWhatsApp}</strong><small>{contactPhone}</small></span><ArrowRight className="contact-link-arrow" size={16}/></a>
          <a className="contact-link" href={`mailto:${contactEmail}`} aria-label={`${t.contactEmail}: ${contactEmail}`}><span className="contact-icon"><Mail size={19}/></span><span className="contact-link-copy"><strong>{t.contactEmail}</strong><small>{contactEmail}</small></span><ArrowRight className="contact-link-arrow" size={16}/></a>
          <a className="contact-link" href={`tel:${contactPhone.replace(/[^\d+]/g, "")}`} aria-label={`${t.contactPhone}: ${t.contactPhonePlaceholder}`}><span className="contact-icon"><Phone size={19}/></span><span className="contact-link-copy"><strong>{t.contactPhone}</strong><small>{contactPhone}</small></span><ArrowRight className="contact-link-arrow" size={16}/></a>
        </div></div>
        <div className="contact-form-wrap">{offerState === "sent" ? <p className="contact-success" role="status">{t.sent}</p> : <form className="contact-form" onSubmit={submitOffer}><div className="contact-form-grid"><label>{t.schoolName}<input required name="institutionName" className="field" minLength={2} maxLength={160}/></label><label>{t.contact}<input required name="contactName" className="field" minLength={2} maxLength={120}/></label><label>{t.email}<input required name="email" type="email" className="field"/></label><label>{t.phone}<input required name="phone" type="tel" className="field" minLength={6} maxLength={30}/></label><label>{t.town}<input required name="town" className="field"/></label><label>{t.size}<select name="studentCountBand" className="field"><option value="under-200">{t.counts[0]}</option><option value="200-500">{t.counts[1]}</option><option value="501-1000">{t.counts[2]}</option><option value="over-1000">{t.counts[3]}</option></select></label></div><button className="button" type="submit" disabled={offerState === "sending"}>{offerState === "sending" ? t.sending : t.contactRequest}<ArrowRight size={17}/></button>{offerState === "error" && <p className="contact-error" role="alert">{offerError}</p>}</form>}</div>
      </div></section>
    </main>

    <footer className="footer"><div className="wrap footer-inner"><a className="brand" href="#top"><img className="brand-image" src="/logo-b.svg" alt="" /><span><strong>SoftTech Academy</strong><small>School Management System</small></span></a><span>{t.footer}</span><div className="footer-links"><a href="#school-gets">{t.nav[0]?.label}</a><a href="#sample-report">{t.nav[1]?.label}</a><a href="#pricing">{t.nav[2]?.label}</a><a href="#faq">{t.nav[3]?.label}</a><a href="#contact">{t.contactTitle}</a></div></div></footer>

    {finderOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setFinderOpen(false); }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="finder-title"><div className="dialog-head"><div><h2 id="finder-title">{selected ? selected.name : t.findTitle}</h2><p>{selected ? `${selected.town}, ${selected.region} · ${t.code}: ${selected.code}` : t.findSub}</p></div><button type="button" className="close" aria-label={t.close} onClick={() => setFinderOpen(false)}><X /></button></div>{selected ? <div><a className="button" href={`${schoolApp}/s/${selected.slug}/sign-in`}>{t.openSchool} <ArrowRight size={17} /></a></div> : <><div className="search-row"><label htmlFor="school-query" className="sr-only">{t.search}</label><input id="school-query" ref={searchRef} className="field" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={t.search} autoComplete="organization" /><span className="art-icon" aria-hidden="true"><Search size={18} /></span></div><div className="result-list" aria-live="polite">{searchState === "loading" && <p className="status">{t.searching}</p>}{searchState === "error" && <p className="status error">{t.finderErr}</p>}{searchState === "ready" && institutions.length === 0 && <p className="status">{t.empty}</p>}{institutions.map((institution) => <button key={institution.id} type="button" className="school-result" onClick={() => setSelected(institution)}><span><strong>{institution.name}</strong><small>{institution.town}, {institution.region} · {institution.code}</small></span><ArrowRight size={18} /></button>)}</div>{searchState === "ready" && pageInfo.totalPages > 1 && <nav className="pagination" aria-label={t.findTitle}><button className="page-button" type="button" aria-label={t.previous} disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={18} />{t.previous}</button><span aria-live="polite">{t.page} {pageInfo.page} {t.of} {pageInfo.totalPages}</span><button className="page-button" type="button" aria-label={t.next} disabled={page >= pageInfo.totalPages} onClick={() => setPage((value) => Math.min(pageInfo.totalPages, value + 1))}>{t.next}<ChevronRight size={18} /></button></nav>}</>}</section></div>}

    {offerOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOfferOpen(false); }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="offer-title"><div className="dialog-head"><div><h2 id="offer-title">{t.offerTitle}</h2><p>{t.offerSub}</p></div><button type="button" className="close" aria-label={t.close} onClick={() => setOfferOpen(false)}><X /></button></div>{offerState === "sent" ? <p className="status" role="status">{t.sent}</p> : <form className="offer-form" onSubmit={submitOffer}><div className="offer-grid"><label>{t.schoolName}<input required name="institutionName" className="field" minLength={2} maxLength={160} /></label><label>{t.contact}<input required name="contactName" className="field" minLength={2} maxLength={120} /></label><label>{t.email}<input required name="email" type="email" className="field" /></label><label>{t.phone}<input required name="phone" type="tel" className="field" minLength={6} maxLength={30} /></label><label>{t.town}<input required name="town" className="field" /></label><label>{t.size}<select name="studentCountBand" className="field"><option value="under-200">{t.counts[0]}</option><option value="200-500">{t.counts[1]}</option><option value="501-1000">{t.counts[2]}</option><option value="over-1000">{t.counts[3]}</option></select></label></div><button className="button" type="submit" disabled={offerState === "sending"}>{offerState === "sending" ? t.sending : t.submit}</button>{offerError && <p className="status error" role="alert">{offerError}</p>}</form>}</section></div>}
  </>;
}
