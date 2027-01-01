"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUp, CircleCheck, ChevronLeft, ChevronRight, ClipboardList, FileText, LockKeyhole, Mail, MessageCircle, Phone, ShieldCheck, UsersRound, X, Monitor, Smartphone, WifiOff, RefreshCw } from "lucide-react";
import { ContactMethod, OfferForm, SiteBrand } from "./components";
import type { PublicLocale } from "./components";

type Locale = PublicLocale;
type PublicListedSchool = { name: string; town: string; section?: string; region?: string; logoUrl?: string };
type PublicTestimonial = { slug: string; payload: { fullName?: string; role?: string; institution?: string; quote?: string; quoteTranslation?: { en?: string; fr?: string }; publicationConsent?: boolean; imageUrl?: string; imageAlt?: string; location?: string } };
type PreviewContent = { schools: { name: string; town: string; section: string; logoUrl: string }[] };

function runWhenNearViewport(selector: string, callback: () => void) {
  const target = document.querySelector<HTMLElement>(selector);
  if (!target || !("IntersectionObserver" in window)) {
    callback();
    return () => undefined;
  }
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    callback();
  }, { rootMargin: "480px 0px" });
  observer.observe(target);
  return () => observer.disconnect();
}

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
// This app owns both marketing and school routes. Keep navigation same-origin.
const schoolApp = "";
const configuredContactPhone = process.env.NEXT_PUBLIC_CONTACT_PHONE?.trim() ?? "";
const contactPhone = configuredContactPhone;
const configuredWhatsAppNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/[^0-9]/g, "") ?? "";
const whatsAppNumber = configuredWhatsAppNumber;
const configuredContactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() ?? "";
const contactEmail = configuredContactEmail;

function GooglePlayMark() {
  return <svg className="google-play-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill="#34A853" d="M3.2 2.6c-.3.3-.5.7-.5 1.2v16.4c0 .5.2.9.5 1.2L12.7 12z"/><path fill="#4285F4" d="m3.2 21.4.2.2c.5.4 1.2.4 1.9 0l10.8-6.1-3.4-3.5z"/><path fill="#FBBC04" d="m16.1 15.5 4.1-2.3c1.1-.6 1.1-1.8 0-2.4l-4.1-2.3L12.7 12z"/><path fill="#EA4335" d="M3.2 2.6 12.7 12l3.4-3.5L5.3 2.4c-.8-.4-1.5-.4-2.1.2"/></svg>;
}

const copy = {
  en: {
    nav: [{ label: "Features", href: "/en#school-gets" }, { label: "Institutions", href: "/en#cameroon-network" }, { label: "Contact us", href: "/en#contact" }],
    signIn: "Sign in", language: "Language", badge: "BUILT FOR SCHOOLS IN CAMEROON",
    titleA: "Simplifying institutional", titleB: "management.",
    intro: "Manage student records, enter and review marks, publish results, and generate report cards at school, from home, or while you are on the move.",
    explore: "Explore live demo", offer: "Request an offer", tryDemo: "Find my institution", trust1: "English & French", trust2: "Access from home", trust3: "School-controlled access",
    why: "What your school gets", whySub: "A bilingual workspace for role-scoped student and staff records, class assignments, assessment marks and available results, with parent access to linked children’s published results.",
    targetTitle: "One workspace for every school role", targetSub: "Administrators, principals, examination staff, teachers, bursars and parents each get access suited to their responsibilities.", targetRoles: ["School administrators", "Principals", "Examination officers", "Teachers", "Bursars", "Parents"],
    workflowTitle: "From student records to results families can see", workflowSub: "A connected school workflow keeps each step with the staff member responsible for it, then makes published results available to linked parents.", workflowSteps: ["Find student records by name or matricule", "Open teaching assignments by class and subject", "Create assessments and enter marks", "Review submitted marks and correct records", "Approve and publish class results", "Give parents access to their linked children’s published results"],
    coverageTitle: "Built for schools across Cameroon", coverageSub: "Explore school communities and the public institutions listed in our directory.", coverageMapAlt: "Outline map of Cameroon.", coverageTowns: ["Buea", "Tiko", "Mutengene", "Limbe", "Muyuka", "Kumba", "Ekona", "Douala", "Dibombari", "Loum", "Mbanga", "Nkongsamba", "Edea", "Kribi", "Yaoundé", "Dschang", "Bafoussam", "Bamenda"], previewSection: "School communities", publicSchoolSection: "Public school directory", publicSchoolEmpty: "Schools appear here when they opt in to the public directory.", publicSchoolLoadError: "The school directory is temporarily unavailable. Please try again shortly.", previewBrowse: "School directory", storyTitle: "School stories", storyPrevious: "Previous story", storyNext: "Next story", dataTitle: "Keep control of your school’s records.", dataCopy: "Your school’s student, staff and academic records stay part of its work. If service ends, the records and format covered by the handover are confirmed with your institution.", dataNote: "The exact export scope and timing depend on your school’s agreement.", dataLink: "", dataVisual: "School records and academic data",
    feature1: "Student records", feature1d: "Authorized staff can review active enrolments and find learners by name or matricule.",
    feature2: "Teaching assignments", feature2d: "Teachers see the active classes and subjects attached to their school account.",
    feature3: "Marks and assessments", feature3d: "Teachers can open assigned assessment rosters and save authorized mark changes.",
    feature4: "Results by role", feature4d: "School roles can review available result states within their permitted scope.",
    feature5: "Parent-linked results", feature5d: "Authenticated parent accounts are scoped to linked children and school-published results.",
    feature6: "School-scoped access", feature6d: "Connected school records are separated by institution and limited by the signed-in role.",
    cta: "See whether Academy fits your school", ctaSub: "Ask our team about the current product scope and an offer for your school.",
    request: "Request an offer", footer: "© SoftTech Academy", footerIntro: "A bilingual workspace for school records, marks, results and report cards.", footerExplore: "Explore", footerCtaTitle: "Let’s talk about your school.", footerCtaSub: "Tell us what your team needs and we’ll show you the right workflows.", footerLocation: "Built for school communities in Cameroon.", contactTitle: "Talk with us", contactSub: "Tell us about your school and our team will get back to you.", contactFallback: "Send an enquiry using the form and our team will follow up with you.", contactWhatsApp: "WhatsApp", contactEmail: "Email", contactPhone: "Call us", contactRequest: "Request an offer",
    close: "Close",
    offerTitle: "Request an introductory offer", offerSub: "Share your school details so our team can discuss current product scope and a suitable offer.", schoolName: "Institution name", schoolNamePlaceholder: "Enter your school name", contact: "Contact person", contactPlaceholder: "Enter your full name", email: "Email", emailPlaceholder: "Enter your email address", phone: "Phone", phonePlaceholder: "Enter your phone number", town: "Town", townPlaceholder: "Enter your town or city", size: "Learner count", sizePlaceholder: "Select school size", submit: "Submit enquiry", sending: "Sending…", sent: "Your enquiry was received. The team will contact you.", submitErr: "We couldn’t send the enquiry. Please try again.", required: "Please complete each field.",
    counts: ["Under 200", "200–500", "501–1,000", "Over 1,000"],
    downloadEyebrow: "", downloadTitle: "", downloadSub: "Download the SoftTech Academy app from Google Play.", mobileAccessCta: "Ask about Android access", playBadgeTop: "DOWNLOAD", playBadgeName: "Google Play", navigation: "Main navigation",
    productTag: "Academic work, in one place", productDetails: "Classes · marks · results · reports",
    sampleReportTitle: "Turn marks into clear term reports", sampleReportSub: "", sampleReportLabel: "REPORT PREVIEW", reportTerm: "Term 2 · 2026/27", reportLearner: "Learner", reportClass: "Class", reportAverage: "Average", reportStatus: "Ready for review", reportSubjects: ["English", "Mathematics", "French", "Biology"],
    parentsTitle: "Parents can sign in and view their children's results.", parentsSub: "Authorized parents can view results published for children linked to their school account.", parentEyebrow: "PARENT ACCESS", parentScreenHint: "Parent results workspace", parentGreeting: "Welcome back", parentChildName: "Your child", parentClass: "Form 2A", parentPublished: "Published result", parentTerm: "Term 2 · 2026/27", parentResultDetails: "View report card", screensTitle: "See the school workspace", screensSub: "Illustrative previews while approved product screenshots are being prepared.", screenMarks: "Mark entry · preview", screenMarksSub: "Illustrative view of assigned assessment work.", screenFees: "Fees · concept preview", screenFeesSub: "Illustrative preview of role-scoped fee accounts and payment workflows.", screenDashboard: "School workspace · preview", screenDashboardSub: "Visual preview with fictional values, not live school data.", mockPreviewLabel: "ILLUSTRATIVE UI · FICTIONAL DATA", mockSchool: "Greenwood Bilingual College", mockTerm: "Term 2 · 2026/27", mockClass: "Form 2A", mockLearner: "Learner", mockEnglish: "English", mockMaths: "Mathematics", mockStatus: "Review status", mockReady: "Ready to review", mockDashboard: "School overview", mockLearners: "Learners", mockClasses: "Classes", mockTeachers: "Teachers", mockFeesTitle: "Fee records · illustrative preview", mockFeesBody: "This screen is illustrative and uses fictional values. Authorized school staff can manage fee accounts and payments in the connected workspace.", educatorsTitle: "Built for the people who keep school moving", educatorsSub: "Teachers, examination staff, administrators, and bursars share a role-scoped view of work connected to their school account.",
    faqTitle: "Frequently asked questions", faqSub: "A few things school teams often want to know before getting started.", faqs: [
      { question: "Can our staff use the system in English and French?", answer: "The public site and mobile app support English and French. Ask us about the language setup for your school workspace during the introductory discussion." },
      { question: "Which school tasks can we manage?", answer: "The school workspace supports role-scoped student, staff, class and result workflows, authorized mark entry, fee account and payment records, document management, reports and offline mark drafts that sync after reconnection. Availability of individual actions depends on the account role and school setup." },
      { question: "Can parents see their children's results?", answer: "Yes. Parents can sign in to view their own children's results." },
      { question: "Can different staff members have different access?", answer: "Yes. School accounts use roles for administrators, principals, examination officers, teachers, and bursars." },
      { question: "Can authorized staff access the workspace from home?", answer: "Yes, supported school roles can sign in remotely. An internet connection is required for online school services. Mark drafts can be saved offline and synced when the connection returns." },
      { question: "Can we export all school records if our agreement ends?", answer: "Please ask the team for the current contract and handover terms. A complete post-contract export process has not yet been confirmed for public commitment." },
      { question: "Is the Android app available on Google Play?", answer: "The Android experience is designed for phones and tablets. When the Google Play listing is available, its download link will appear here. Until then, send an enquiry to ask about Android access." },
      { question: "Can we generate report cards and class rankings?", answer: "Authorized examination staff can prepare report cards and class rankings using the school’s configured academic setup. Schools should review calculated results before approving or publishing them." },
      { question: "Which school levels and sections are supported?", answer: "The system supports configured primary and secondary school workflows. Ask our team to confirm the sections, grading rules and academic setup available for your school." },
      { question: "How do we get started?", answer: "Use the contact form to tell our team about your school and arrange a conversation about the platform." },
    ],
  },
  fr: {
    nav: [{ label: "Fonctionnalités", href: "/fr#school-gets" }, { label: "Établissements", href: "/fr#cameroon-network" }, { label: "Contactez-nous", href: "/fr#contact" }],
    signIn: "Connexion", language: "Langue", badge: "CONÇU POUR LES ÉTABLISSEMENTS AU CAMEROUN",
    titleA: "Simplifier la gestion des", titleB: "établissements.",
    intro: "Gérez les dossiers des élèves, saisissez et vérifiez les notes, publiez les résultats et générez les bulletins à l’école, à la maison ou en déplacement.",
    explore: "Explorer la démo en direct", offer: "Demander une offre", tryDemo: "Trouver mon établissement", trust1: "Anglais et français", trust2: "Accès depuis chez vous", trust3: "Accès géré par l’établissement",
    why: "Ce que reçoit votre établissement", whySub: "Un espace bilingue pour les dossiers des élèves et du personnel selon les rôles, les affectations de classes, les notes et résultats disponibles, avec un accès parent limité aux enfants liés.",
    workflowTitle: "Des dossiers des élèves aux résultats accessibles aux familles", workflowSub: "Chaque étape du parcours scolaire revient au membre du personnel concerné, puis les résultats publiés sont accessibles aux parents liés.", workflowSteps: ["Rechercher un élève par nom ou matricule", "Consulter les affectations par classe et matière", "Créer des évaluations et saisir les notes", "Vérifier les notes saisies et corriger les dossiers", "Approuver et publier les résultats de classe", "Donner aux parents accès aux résultats publiés de leurs enfants liés"],
    targetTitle: "Un espace adapté à chaque rôle scolaire", targetSub: "Administrateurs, proviseurs, responsables des examens, enseignants, comptables et parents accèdent aux fonctions liées à leurs responsabilités.", targetRoles: ["Administrateurs scolaires", "Proviseurs", "Responsables des examens", "Enseignants", "Comptables", "Parents"],
    coverageTitle: "Conçu pour les écoles partout au Cameroun", coverageSub: "Découvrez les communautés scolaires et les établissements répertoriés dans notre annuaire public.", coverageMapAlt: "Carte en contour du Cameroun.", coverageTowns: ["Buea", "Tiko", "Mutengene", "Limbe", "Muyuka", "Kumba", "Ekona", "Douala", "Dibombari", "Loum", "Mbanga", "Nkongsamba", "Edea", "Kribi", "Yaoundé", "Dschang", "Bafoussam", "Bamenda"], previewSection: "Communautés scolaires", publicSchoolSection: "Annuaire des établissements", publicSchoolEmpty: "Les établissements apparaissent ici lorsqu’ils choisissent de figurer dans l’annuaire public.", publicSchoolLoadError: "L’annuaire des établissements est momentanément indisponible. Réessayez dans un instant.", previewBrowse: "Répertoire scolaire", storyTitle: "Paroles d’écoles", storyPrevious: "Témoignage précédent", storyNext: "Témoignage suivant", dataTitle: "Votre établissement garde ses dossiers, même après la fin du service.", dataCopy: "Les dossiers des élèves, du personnel et les informations académiques font partie du travail de votre établissement. En fin de service, les dossiers et formats prévus pour la remise sont confirmés avec votre établissement.", dataNote: "Le périmètre exact et le délai d’export dépendent de votre accord.", dataLink: "", dataVisual: "Dossiers scolaires et données académiques",
    feature1: "Dossiers des élèves", feature1d: "Le personnel autorisé consulte les inscriptions actives et recherche par nom ou matricule.",
    feature2: "Affectations pédagogiques", feature2d: "Les enseignants voient les classes et matières actives liées à leur compte scolaire.",
    feature3: "Notes et évaluations", feature3d: "Les enseignants ouvrent les listes attribuées et enregistrent les notes autorisées.",
    feature4: "Résultats selon les rôles", feature4d: "Les rôles scolaires consultent les états de résultats disponibles selon leurs droits.",
    feature5: "Résultats liés aux parents", feature5d: "Les comptes parents authentifiés sont limités aux enfants associés et résultats publiés.",
    feature6: "Accès limité à l’établissement", feature6d: "Les dossiers connectés restent séparés par établissement et limités selon le rôle connecté.",
    cta: "Vérifiez si Academy convient à votre établissement", ctaSub: "Échangez avec notre équipe sur l’accompagnement, le périmètre actuel et une offre adaptée à votre établissement.",
    request: "Demander une offre", footer: "© SoftTech Academy", footerIntro: "Un espace bilingue pour les dossiers scolaires, les notes, les résultats et les bulletins.", footerExplore: "Découvrir", footerCtaTitle: "Parlons de votre établissement.", footerCtaSub: "Présentez-nous vos besoins et nous vous montrerons les outils adaptés.", footerLocation: "Conçu pour les communautés scolaires au Cameroun.", contactTitle: "Parlons avec notre équipe", contactSub: "Présentez-nous votre établissement et notre équipe vous répondra.", contactFallback: "Envoyez votre demande via le formulaire et notre équipe vous répondra.", contactWhatsApp: "WhatsApp", contactEmail: "E-mail", contactPhone: "Nous appeler", contactRequest: "Demander une offre",
    close: "Fermer",
    offerTitle: "Demander une offre de lancement", offerSub: "Indiquez les coordonnées de votre établissement pour discuter du périmètre actuel et d’une offre adaptée.", schoolName: "Nom de l’établissement", schoolNamePlaceholder: "Saisissez le nom de l’établissement", contact: "Personne à contacter", contactPlaceholder: "Saisissez votre nom complet", email: "E-mail", emailPlaceholder: "Saisissez votre adresse e-mail", phone: "Téléphone", phonePlaceholder: "Saisissez votre numéro de téléphone", town: "Ville", townPlaceholder: "Saisissez votre ville", size: "Nombre d’élèves", sizePlaceholder: "Choisissez la taille de l’établissement", submit: "Soumettre la demande", sending: "Envoi…", sent: "Votre demande a été reçue. L’équipe vous contactera.", submitErr: "Impossible d’envoyer la demande. Réessayez.", required: "Veuillez remplir tous les champs.",
    counts: ["Moins de 200", "200–500", "501–1 000", "Plus de 1 000"],
    downloadEyebrow: "", downloadTitle: "", downloadSub: "Téléchargez l’application SoftTech Academy sur Google Play.", playBadgeTop: "TÉLÉCHARGER", playBadgeName: "Google Play", mobileAccessCta: "Demander l’accès Android", navigation: "Navigation principale",
    productTag: "Le travail académique au même endroit", productDetails: "Classes · notes · résultats · bulletins",
    sampleReportTitle: "Des notes aux bulletins de fin de trimestre", sampleReportSub: "", sampleReportLabel: "APERÇU DU BULLETIN", reportTerm: "2e trimestre · 2026/27", reportLearner: "Élève", reportClass: "Classe", reportAverage: "Moyenne", reportStatus: "À vérifier", reportSubjects: ["Anglais", "Mathématiques", "Français", "Biologie"],
    parentsTitle: "Les parents peuvent se connecter et consulter les résultats de leurs enfants.", parentsSub: "Les parents autorisés peuvent consulter les résultats publiés pour les enfants liés à leur compte scolaire.", parentEyebrow: "ESPACE PARENT", parentScreenHint: "Espace des résultats des parents", parentGreeting: "Bienvenue", parentChildName: "Votre enfant", parentClass: "Form 2A", parentPublished: "Résultat publié", parentTerm: "2e trimestre · 2026/27", parentResultDetails: "Voir le bulletin", screensTitle: "Découvrez l’espace scolaire", screensSub: "Aperçus illustratifs en attendant la validation de captures réelles du produit.", screenMarks: "Saisie des notes · aperçu", screenMarksSub: "Aperçu illustratif des évaluations attribuées.", screenFees: "Frais · concept illustratif", screenFeesSub: "Aperçu illustratif des comptes de frais et des paiements selon les rôles.", screenDashboard: "Espace scolaire · aperçu", screenDashboardSub: "Aperçu visuel avec des valeurs fictives, non issues de données scolaires réelles.", mockPreviewLabel: "INTERFACE ILLUSTRATIVE · DONNÉES FICTIVES", mockSchool: "Greenwood Bilingual College", mockTerm: "2e trimestre · 2026/27", mockClass: "Form 2A", mockLearner: "Élève", mockEnglish: "Anglais", mockMaths: "Mathématiques", mockStatus: "État de vérification", mockReady: "À vérifier", mockDashboard: "Vue d’ensemble", mockLearners: "Élèves", mockClasses: "Classes", mockTeachers: "Enseignants", mockFeesTitle: "Frais · aperçu illustratif", mockFeesBody: "Cet écran est illustratif et utilise des valeurs fictives. Le personnel scolaire autorisé peut gérer les comptes et paiements dans l’espace connecté.", educatorsTitle: "Conçu pour celles et ceux qui font vivre l’école", educatorsSub: "Les enseignants, équipes d’examens, responsables et comptables consultent les tâches reliées à leur compte scolaire selon leur rôle.",
    faqTitle: "Questions fréquentes", faqSub: "Quelques réponses aux questions que les équipes scolaires se posent avant de commencer.", faqs: [
      { question: "Notre personnel peut-il utiliser le système en anglais et en français ?", answer: "Le site public et l’application mobile prennent en charge l’anglais et le français. Nous pourrons vous présenter les options de langue de l’espace scolaire lors de l’échange de lancement." },
      { question: "Quelles tâches scolaires pouvons-nous gérer ?", answer: "L’espace scolaire prend en charge les dossiers des élèves et du personnel, les classes et résultats selon les rôles, la saisie autorisée des notes, les comptes et paiements de frais, les documents, les bulletins et les brouillons de notes hors ligne synchronisés après reconnexion. Les actions disponibles dépendent du rôle du compte et de la configuration de l’établissement." },
      { question: "Les parents peuvent-ils consulter les résultats de leurs enfants ?", answer: "Oui. Les parents peuvent se connecter pour consulter les résultats de leurs propres enfants." },
      { question: "Les membres du personnel peuvent-ils avoir des accès différents ?", answer: "Oui. Les comptes scolaires utilisent des rôles pour les administrateurs, proviseurs, responsables des examens, enseignants et comptables." },
      { question: "Le personnel autorisé peut-il accéder à l’espace depuis chez lui ?", answer: "Oui, les rôles scolaires pris en charge peuvent se connecter à distance. Une connexion Internet est nécessaire pour les services en ligne. Les brouillons de notes peuvent être enregistrés hors ligne puis synchronisés au retour de la connexion." },
      { question: "Pouvons-nous exporter les dossiers si notre contrat prend fin ?", answer: "Demandez à l’équipe les conditions contractuelles et de remise des données en vigueur. Un processus complet d’export après contrat n’est pas encore confirmé pour une promesse publique." },
      { question: "L’application Android est-elle disponible sur Google Play ?", answer: "L’expérience Android est conçue pour les téléphones et les tablettes. Le lien de téléchargement apparaîtra ici dès la publication de l’application sur Google Play. En attendant, envoyez-nous une demande pour l’accès Android." },
      { question: "Pouvons-nous générer des bulletins et des classements ?", answer: "Les responsables d’examens autorisés peuvent préparer les bulletins et classements selon la configuration académique de l’établissement. Les résultats calculés doivent être vérifiés avant approbation ou publication." },
      { question: "Quels niveaux et sections scolaires sont pris en charge ?", answer: "Le système prend en charge des parcours configurés pour le primaire et le secondaire. Demandez à notre équipe de confirmer les sections, règles de notation et paramètres adaptés à votre établissement." },
    ],
  },
} as const;

type PublicCopyKeysMatch = Exclude<keyof typeof copy.en, keyof typeof copy.fr> extends never
  ? Exclude<keyof typeof copy.fr, keyof typeof copy.en> extends never
    ? true
    : false
  : false;
const publicCopyKeysMatch: PublicCopyKeysMatch = true;

export default function HomePage({ initialLocale, previewContent }: { initialLocale: Locale; previewContent?: PreviewContent | undefined }) {
  const locale = initialLocale;
  const [menuOpen, setMenuOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerState, setOfferState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [offerError, setOfferError] = useState("");
  const [distributionVisible, setDistributionVisible] = useState(false);
  const [storiesVisible, setStoriesVisible] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const sampleTestimonials: PublicTestimonial[] = [
    { slug: "demo-school-leadership", payload: { fullName: "Miriam Tchoumi", role: "School administrator", institution: "Mount Horizon College", publicationConsent: true, quoteTranslation: { en: "School records and daily tasks are easier to follow in one place.", fr: "Les dossiers scolaires et les tâches quotidiennes sont plus faciles à suivre au même endroit." }, imageUrl: "/reference/testimonial-administrator.png", imageAlt: "Fictional school administrator testimonial portrait" } },
    { slug: "demo-teacher-workflow", payload: { fullName: "Samuel Fongang", role: "Teacher", institution: "Riverstone Academy", publicationConsent: true, quoteTranslation: { en: "I can focus on my classes and keep mark entry moving from my phone.", fr: "Je peux me concentrer sur mes classes et continuer la saisie des notes depuis mon téléphone." }, imageUrl: "/reference/testimonial-teacher.png", imageAlt: "Fictional teacher testimonial portrait" } },
    { slug: "demo-family-updates", payload: { fullName: "Amina Nfor", role: "Parent", institution: "Greenfield Bilingual School", publicationConsent: true, quoteTranslation: { en: "Finding my child’s published results feels simple and clear.", fr: "Consulter les résultats publiés de mon enfant est simple et clair." }, imageUrl: "/reference/testimonial-parent.png", imageAlt: "Fictional parent testimonial portrait" } },
  ];
  const sampleSchools: PublicListedSchool[] = previewContent?.schools ?? [
    { name: "Mount Horizon College", town: "Buea", section: "Secondary", logoUrl: "/reference/school-logo-placeholder.svg" },
    { name: "Riverstone Academy", town: "Douala", section: "Primary", logoUrl: "/reference/school-logo-placeholder.svg" },
    { name: "Greenfield Bilingual School", town: "Yaoundé", section: "Bilingual", logoUrl: "/reference/school-logo-placeholder.svg" },
  ];
  const [storyIndex, setStoryIndex] = useState(0);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const offerTriggerRef = useRef<HTMLElement | null>(null);
  const t = copy[locale];
  const legalLinkLabels = locale === "fr" ? { terms: "Conditions d’utilisation", privacy: "Politique de confidentialité", deletion: "Suppression des données" } : { terms: "Terms of Service", privacy: "Privacy Policy", deletion: "Data deletion" };
  void publicCopyKeysMatch;
  const adoptionMetrics = [
    { slug: "institutions", value: "10", label: locale === "fr" ? "Établissements" : "Schools" },
    { slug: "students", value: "60", label: locale === "fr" ? "Élèves" : "Students" },
    { slug: "staff", value: "30", label: locale === "fr" ? "Membres du personnel" : "Staff" },
    { slug: "reports", value: "1", label: locale === "fr" ? "Bulletin publié" : "Report cards issued" },
  ];
  const distributionQuery = useQuery({
    queryKey: ["public-app-distribution"],
    enabled: distributionVisible,
    queryFn: async () => {
      const response = await fetch(`${api}/v1/public/app-distribution`, { cache: "no-store" });
      if (!response.ok) throw new Error("App distribution status unavailable");
      return await response.json() as { status: string; googlePlayUrl: string | null };
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const testimonialsQuery = useQuery({
    queryKey: ["public-testimonials", locale],
    enabled: storiesVisible,
    queryFn: async () => {
      const response = await fetch(`${api}/v1/public/testimonials`, { cache: "no-store" });
      if (!response.ok) throw new Error("Public testimonials unavailable");
      const payload = await response.json() as { data?: PublicTestimonial[] };
      const approved = (payload.data ?? []).filter((item) => item.payload?.publicationConsent === true && item.payload.fullName && item.payload.role && item.payload.institution && item.payload.quoteTranslation?.en && item.payload.quoteTranslation?.fr);
      return approved.length ? [...approved, ...sampleTestimonials] : sampleTestimonials;
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const offerMutation = useMutation({
    mutationFn: async (payload: Record<string, string>) => {
      const response = await fetch(`${api}/v1/public/introductory-offer-requests`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error("Offer request failed");
    },
    onSuccess: () => setOfferState("sent"),
    onError: () => { setOfferState("error"); setOfferError(t.submitErr); },
  });
  const displayedStories = (testimonialsQuery.data ?? sampleTestimonials).slice(0, 12);
  const storyPageCount = displayedStories.length;
  const coverageQuery = useQuery({
    queryKey: ["public-institutions-preview"],
    enabled: !previewContent,
    queryFn: async () => {
      const response = await fetch(`${api}/v1/public/institutions?page=1&pageSize=6`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error("Public school list unavailable");
      const payload = await response.json() as { data?: PublicListedSchool[] };
      return payload.data?.length ? payload.data.slice(0, 3) : sampleSchools;
    },
    staleTime: 60_000,
    retry: 1,
  });
  const coverageSchools: PublicListedSchool[] = previewContent?.schools ?? coverageQuery.data ?? sampleSchools;
  const playStoreUrl = distributionQuery.data?.status === "available" ? distributionQuery.data.googlePlayUrl : null;

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    const updateVisibility = () => setShowBackToTop(window.scrollY > 300);
    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateVisibility);
  }, []);
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("#main-content > .hero, #main-content > .section, #main-content > .coverage-section"));
    const showAll = () => sections.forEach((section) => section.classList.add("is-visible"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      showAll();
      return;
    }
    sections.forEach((section) => section.classList.add("landing-reveal"));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -36px 0px" });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  useEffect(() => runWhenNearViewport("#school-stories", () => setStoriesVisible(true)), []);
  useEffect(() => {
    return runWhenNearViewport("#download", () => setDistributionVisible(true));
  }, []);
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
    if (!offerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { setOfferOpen(false); return; }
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
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [offerOpen]);
  async function submitOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOfferState("sending"); setOfferError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      institutionName: String(form.get("institutionName")), contactName: String(form.get("contactName")),
      email: String(form.get("email")), phone: String(form.get("phone")), town: String(form.get("town")),
      ...(form.get("studentCountBand") ? { studentCountBand: String(form.get("studentCountBand")) } : {}), locale,
    };
    offerMutation.mutate(payload);
  }

  return <>
    <a className="skip-link" lang={locale} href="#main-content">{locale === "fr" ? "Passer au contenu principal" : "Skip to main content"}</a>
    <header id="top" lang={locale} className="wrap header">
      <SiteBrand locale={locale}/>
        <nav className={`nav${menuOpen ? " is-open" : ""}`} aria-label={t.navigation}>{t.nav.map((item) => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>)}</nav>
      <div className="actions">
        <label className="header-language"><select aria-label={t.language} value={locale} onChange={(event) => { const next = event.target.value === "fr" ? "fr" : "en"; window.location.assign(`/${next}`); }}><option value="en">English</option><option value="fr">Français</option></select></label>
        <a className="button header-sign-in" href={`${schoolApp}/sign-in`}>{t.signIn}</a>
        <button ref={mobileMenuTriggerRef} className={`menu-toggle${menuOpen ? " is-open" : ""}`} type="button" aria-label={menuOpen ? (locale === "fr" ? "Fermer la navigation" : "Close navigation") : (locale === "fr" ? "Ouvrir la navigation" : "Open navigation")} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen((open) => !open)}><span/><span/><span/></button>
      </div>
      <button className={`mobile-drawer-backdrop${menuOpen ? " is-open" : ""}`} type="button" aria-label={locale === "fr" ? "Fermer le menu" : "Close menu"} tabIndex={menuOpen ? 0 : -1} onClick={() => setMenuOpen(false)} />
      <aside id="mobile-menu" className={`mobile-drawer${menuOpen ? " is-open" : ""}`} aria-label={t.navigation} aria-hidden={!menuOpen}>
        <div className="mobile-drawer-header"><SiteBrand locale={locale}/><button className="mobile-drawer-close" type="button" aria-label={locale === "fr" ? "Fermer le menu" : "Close menu"} onClick={() => setMenuOpen(false)}><X size={22}/></button></div>
        <nav className="mobile-drawer-links" aria-label={t.navigation}>{t.nav.map((item) => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>)}</nav>
        <nav className="mobile-drawer-links mobile-drawer-legal" aria-label={locale === "fr" ? "Informations juridiques" : "Legal information"}><a href={`/${locale}/terms`} onClick={() => setMenuOpen(false)}>{legalLinkLabels.terms}</a><a href={`/${locale}/privacy`} onClick={() => setMenuOpen(false)}>{legalLinkLabels.privacy}</a><a href={`/${locale}/data-deletion`} onClick={() => setMenuOpen(false)}>{legalLinkLabels.deletion}</a></nav>
        <a className="button mobile-drawer-sign-in" href={`${schoolApp}/sign-in`} onClick={() => setMenuOpen(false)}>{t.signIn}</a>
      </aside>
    </header>

    <main id="main-content" lang={locale}>
      <section className="wrap hero">
        <div>
          <div className="hero-eyebrow"><span className="cameroon-motif hero-flag" aria-hidden="true"><i /><i /><i /></span><span>{t.badge}</span></div>
          <h1>{t.titleA} <span>{t.titleB}</span></h1>
          <p className="hero-copy">{t.intro}</p>
          <div className="hero-actions"><a className="button" href={`${schoolApp}/s/mount-horizon-college/sign-in`}>{t.explore}</a><button className="button secondary" type="button" onClick={(event) => { offerTriggerRef.current = event.currentTarget; setOfferOpen(true); }}>{t.offer}</button></div>
        </div>
        <div className="hero-visual">
          <div className="hero-photo-wrap"><Image src="/reference/softtech-educators-generated.png" alt={locale === "fr" ? "Une administratrice et un enseignant consultent un ordinateur dans un bureau scolaire au Cameroun" : "A school administrator and teacher reviewing work on a laptop in a school office in Cameroon"} fill preload sizes="(max-width: 760px) calc(100vw - 40px), 48vw" /></div>
          <article className="hero-status-card hero-status-one"><span className="hero-status-icon"><CircleCheck size={16}/></span><span className="hero-status-copy"><strong>{locale === "fr" ? "Notes enregistrées" : "Marks saved"}</strong><small>{locale === "fr" ? "À vérifier" : "Ready for review"}</small></span></article>
          <article className="hero-status-card hero-status-two"><span className="hero-status-icon"><ShieldCheck size={16}/></span><span className="hero-status-copy"><strong>{locale === "fr" ? "Résultats approuvés" : "Results approved"}</strong><small>{locale === "fr" ? "Résultats Form 4A" : "Form 4A results"}</small></span></article>
          <article className="hero-status-card hero-status-three"><span className="hero-status-icon"><FileText size={18}/></span><span className="hero-status-copy"><strong>{locale === "fr" ? "Bulletin prêt" : "Report card ready"}</strong><small>{locale === "fr" ? "Prêt à vérifier" : "Ready for review"}</small></span></article>
          <article className="hero-status-card hero-status-four"><span className="hero-status-icon"><UsersRound size={18}/></span><span className="hero-status-copy"><strong>{locale === "fr" ? "Accès scolaire" : "School access"}</strong><small>{locale === "fr" ? "Accès par rôle" : "Role-based access"}</small></span></article>
        </div>
      </section>

      <section id="school-gets" className="section integrated-features" aria-labelledby="features-title"><div className="wrap"><div className="section-head"><h2 id="features-title">{locale === "fr" ? "Une plateforme pour les responsables, enseignants et familles." : "One platform for school leaders, teachers and families."}</h2></div>
        <section className="audience-section leadership-section" aria-labelledby="leadership-title"><div className="audience-heading"><div><h3 id="leadership-title">{locale === "fr" ? "Les responsables gardent le cap sur toute la vie scolaire." : "School leaders keep every part of school life on track."}</h3><p>{locale === "fr" ? "Un aperçu des opérations scolaires, adapté aux autorisations de chaque responsable." : "A clear view of school operations, scoped to each leader’s permissions."}</p></div><Image className="leadership-product-shot" src="/reference/academic-dashboard.webp" width={1487} height={1058} alt={locale === "fr" ? "Capture du tableau de bord académique SoftTech Academy sur ordinateur" : "SoftTech Academy academic dashboard screenshot on desktop"} loading="lazy" sizes="(max-width: 760px) 100vw, 62vw"/></div><div className="role-groups">
          <div><h4>{locale === "fr" ? "Administrateur scolaire" : "School administrator"}</h4><ul>{(locale === "fr" ? ["Gérer les dossiers des élèves et du personnel", "Configurer les classes, matières et années scolaires", "Gérer les comptes et autorisations", "Superviser les opérations de l’établissement"] : ["Manage student and staff records", "Set up classes, subjects and academic years", "Manage accounts and permissions", "Oversee school operations"]).map((item) => <li key={item}>{item}</li>)}</ul></div>
          <div><h4>{locale === "fr" ? "Proviseur" : "Principal"}</h4><ul>{(locale === "fr" ? ["Examiner et approuver les résultats", "Suivre les performances des classes", "Superviser les activités scolaires", "Autoriser les corrections selon le processus"] : ["Review and approve results", "Monitor class performance", "Oversee school activities", "Authorize corrections through the workflow"]).map((item) => <li key={item}>{item}</li>)}</ul></div>
          <div><h4>{locale === "fr" ? "Responsable des examens" : "Examination officer"}</h4><ul>{(locale === "fr" ? ["Créer des évaluations et suivre les notes", "Vérifier les notes et les absences", "Préparer les résultats et classements", "Générer les bulletins et relevés"] : ["Set up assessments and track marks", "Review marks and missing entries", "Prepare results and class rankings", "Generate report cards and mastersheets"]).map((item) => <li key={item}>{item}</li>)}</ul></div>
          <div><h4>{locale === "fr" ? "Comptable scolaire" : "Bursar"}</h4><ul>{(locale === "fr" ? ["Consulter les comptes de frais des élèves", "Enregistrer les paiements reçus", "Suivre les soldes et paiements en attente"] : ["View learner fee accounts", "Record payments received", "Track balances and outstanding payments"]).map((item) => <li key={item}>{item}</li>)}</ul></div>
        </div></section>
        <section className="audience-section teacher-section" aria-labelledby="teacher-title"><div className="audience-heading"><Image className="teacher-product-shot" src="/reference/teacher-app-screens.webp" width={1448} height={1086} alt={locale === "fr" ? "Captures de l’application mobile SoftTech Academy montrant l’espace enseignant et la saisie des notes" : "SoftTech Academy mobile app screenshots showing the teacher workspace and mark entry"} loading="lazy" sizes="(max-width: 760px) 100vw, 62vw"/><div><h3 id="teacher-title">{locale === "fr" ? "L’espace enseignant simplifie la gestion des notes." : "Teachers spend less time managing marks."}</h3><p>{locale === "fr" ? "Retrouvez les classes et matières attribuées et suivez le travail en cours." : "Find assigned classes and subjects and keep track of work in progress."}</p><ul className="editorial-list">{(locale === "fr" ? ["Plusieurs classes et matières attribuées", "Enregistrement progressif des notes", "Saisie hors ligne et synchronisation à la reconnexion", "Commentaires académiques et soumission pour vérification", "Examiner les résultats et soumissions des classes attribuées"] : ["Multiple assigned classes and subjects", "Progressive marks saving", "Offline entry and sync when connection returns", "Academic comments and submission for review", "Review assigned class results and submissions"]).map((item) => <li key={item}>{item}</li>)}</ul><p className="permission-note">{locale === "fr" ? "Les notes approuvées ne peuvent être modifiées qu’après une réouverture ou une correction autorisée." : "Approved marks can only be changed through an authorized correction or reopening process."}</p></div></div></section>
        <section className="audience-section parent-feature-section" aria-labelledby="parents-title"><div className="audience-heading"><div><h3 id="parents-title">{locale === "fr" ? "Les parents suivent les résultats scolaires de leur enfant." : "Parents stay informed about their child’s progress."}</h3><p>{locale === "fr" ? "Les parents utilisent un accès sécurisé fourni par l’établissement pour consulter les résultats publiés et les bulletins approuvés de leurs enfants." : "Parents use secure, school-issued access to view published results and approved report cards for their linked children."}</p><ul className="editorial-list">{(locale === "fr" ? ["Choisir la période scolaire", "Consulter les résultats publiés", "Accéder aux bulletins approuvés depuis la maison"] : ["Select the academic period", "View published results", "Access approved report cards from home"]).map((item) => <li key={item}>{item}</li>)}</ul></div><div className="parent-phone-placeholder" role="img" aria-label={t.parentScreenHint}><div className="phone-shell"><div className="phone-camera"/><div className="phone-screen"><div className="phone-brand"><img src="/logo-b.svg" alt=""/><strong>SoftTech Academy</strong></div><span className="phone-greeting">{t.parentGreeting}</span><strong className="phone-child">{t.parentChildName}</strong><span className="phone-class">{t.parentClass}</span><div className="phone-result"><span>{t.parentPublished}</span><strong>{t.parentTerm}</strong><small>{t.parentResultDetails}</small></div></div></div></div></div></section>
      </div></section>

      <section id="sample-report" className="section alt" aria-labelledby="sample-report-title"><div className="wrap report-editorial"><div className="sample-report-intro"><h2 id="sample-report-title">{t.sampleReportTitle}</h2><p>{locale === "fr" ? "Préparez des bulletins de fin de trimestre clairs à partir des notes validées, puis partagez les résultats avec les familles autorisées." : "Create clear term reports from reviewed marks, then share approved results with the families connected to each learner."}{t.sampleReportSub && <small>{t.sampleReportSub}</small>}</p></div><article className="report-preview" aria-label={t.sampleReportLabel}><header className="report-preview-header"><div className="report-school-brand"><img src="/logo-b.svg" alt=""/><span><strong>Mount Horizon College</strong><small>{t.reportTerm}</small></span></div><span className="report-tag">{t.sampleReportLabel}</span></header><div className="report-learner"><span><small>{t.reportLearner}</small><strong>Amara Nfor</strong></span><span><small>{t.reportClass}</small><strong>Form 2A</strong></span></div><table className="report-table"><thead><tr><th>{locale === "fr" ? "Matière" : "Subject"}</th><th>{locale === "fr" ? "Coef." : "Coeff."}</th><th>{locale === "fr" ? "Note / 20" : "Score / 20"}</th><th>{locale === "fr" ? "Mention" : "Grade"}</th></tr></thead><tbody>{t.reportSubjects.map((subject, index) => { const scores = [17, 15, 16, 18]; const score = scores[index] ?? 0; return <tr key={subject}><td>{subject}</td><td>{index + 1}</td><td>{score}</td><td>{score >= 16 ? "A" : "B"}</td></tr>; })}</tbody></table><footer className="report-preview-footer"><span><small>{t.reportAverage}</small><strong>16.5 / 20</strong></span><span className="report-status">{t.reportStatus}</span></footer></article></div></section>

      <section id="cameroon-network" className="coverage-section coverage-main alt" aria-labelledby="coverage-title">
        <div className="wrap coverage-preview">
          <div className="coverage-map-wrap"><img className="coverage-map" src="/cameroon-school-map.svg" width="390" height="530" alt={t.coverageMapAlt} loading="lazy" decoding="async" /></div>
          <div className="coverage-copy">
            <h2 id="coverage-title">{t.coverageTitle}</h2>
            <p>{t.coverageSub}</p>
            <ul className="coverage-schools">{t.coverageTowns.map((town) => <li key={town}>{town}</li>)}</ul>
            <div className="preview-schools">
              <strong>{t.publicSchoolSection}</strong>
              {coverageSchools.length > 0 ? <div className="preview-school-list">{coverageSchools.slice(0, 3).map((school) => <article className="preview-school-card" key={school.name}>
                <img src={school.logoUrl || "/reference/school-logo-placeholder.svg"} width="40" height="40" alt={locale === "fr" ? `Logo de ${school.name}` : `${school.name} logo`} loading="lazy" decoding="async" />
                <span><strong>{school.name}</strong><small>{[school.town, school.section ?? school.region].filter(Boolean).join(" · ")}</small></span>
              </article>)}</div> : coverageQuery.isLoading ? <div className="coverage-directory-skeleton" role="status" aria-label={locale === "fr" ? "Chargement des établissements" : "Loading school listings"}>{Array.from({ length: 3 }, (_, index) => <div className="coverage-school-skeleton" key={index}><i/><span><b/><small/></span></div>)}</div> : <p className="coverage-directory-state">{coverageQuery.isError ? t.publicSchoolLoadError : t.publicSchoolEmpty}{coverageQuery.isError && <button type="button" onClick={() => void coverageQuery.refetch()}>{locale === "fr" ? "Réessayer" : "Retry"}</button>}</p>}
            </div>
            <div className="preview-metrics" aria-label={locale === "fr" ? "Fonctionnalités de la plateforme" : "Platform capabilities"}>{adoptionMetrics.map((metric) => <div key={metric.slug}><strong>{metric.value}</strong><span>{metric.label}</span></div>)}</div>
          </div>
        </div>
      </section>

      <section id="demo-video" className="section demo-section" aria-labelledby="demo-title"><div className="wrap demo-layout"><div className="demo-copy"><h2 id="demo-title">{locale === "fr" ? "Découvrez SoftTech Academy en action." : "See SoftTech Academy in action."}</h2><p>{locale === "fr" ? "Suivez un aperçu rapide du tableau de bord, de la saisie des notes et de la génération des bulletins." : "Take a quick walkthrough of the dashboard, marks entry and report card generation."}</p></div><video className="demo-video-player" controls playsInline preload="metadata" poster="/reference/softtech-product-walkthrough-poster.png" aria-label={locale === "fr" ? "Vidéo de présentation de SoftTech Academy" : "SoftTech Academy product walkthrough video"}><source src="/reference/softtech-product-walkthrough.webm" type="video/webm"/>{locale === "fr" ? "Votre navigateur ne prend pas en charge la vidéo." : "Your browser does not support the video."}</video></div></section>

      <section className="section alt remote-access" aria-labelledby="remote-access-title"><div className="wrap remote-access-layout"><div><h2 id="remote-access-title">{locale === "fr" ? "Accédez à votre école où que vous soyez." : "Access your school from anywhere."}</h2><p>{locale === "fr" ? "À la maison, à l’école ou en déplacement, utilisez votre espace scolaire sur ordinateur ou mobile. Enregistrez les notes hors ligne lorsque la connexion est indisponible, puis synchronisez-les dès son retour." : "Work from home, at school or on the move. Access your school workspace on a computer or mobile device, and save marks offline when your internet connection is unavailable. Sync them when you reconnect."}</p><div className="access-modes"><span><Monitor/>{locale === "fr" ? "Accès web" : "Web access"}</span><span><Monitor/>{locale === "fr" ? "Application de bureau" : "Installable desktop app"}</span><span><Smartphone/>{locale === "fr" ? "Mobile" : "Mobile"}</span><span><WifiOff/>{locale === "fr" ? "Saisie hors ligne" : "Offline marks"}</span><span><RefreshCw/>{locale === "fr" ? "Synchronisation" : "Sync on reconnect"}</span></div></div><img className="remote-access-photo" src="/reference/using-system.jpg" alt={locale === "fr" ? "Un membre du personnel scolaire travaille à distance sur un ordinateur portable" : "A school staff member working remotely on a laptop"} loading="lazy"/></div></section>

      <section id="school-stories" className={`section testimonial-section${displayedStories.length ? " has-stories" : ""}`} aria-labelledby="testimonials-title"><div className="wrap testimonial-layout"><div><h2 id="testimonials-title">{locale === "fr" ? "Ce que disent les écoles" : "What schools say about us"}</h2><p className="testimonial-demo-note">{locale === "fr" ? "Témoignages illustratifs pour la prévisualisation." : "Illustrative testimonials for preview."}</p></div>{displayedStories.length > 0 && <div className="testimonial-carousel" aria-roledescription="carousel" aria-label={t.storyTitle} onTouchStart={(event) => { (event.currentTarget as HTMLElement).dataset.touchStart = String(event.touches[0]?.clientX ?? 0); }} onTouchEnd={(event) => { const startX = Number((event.currentTarget as HTMLElement).dataset.touchStart ?? 0); const delta = (event.changedTouches[0]?.clientX ?? startX) - startX; if (Math.abs(delta) > 45 && storyPageCount > 1) setStoryIndex((value) => (value + (delta < 0 ? 1 : storyPageCount - 1)) % storyPageCount); }}>
        {Array.from({ length: Math.min(2, displayedStories.length) }, (_, offset) => { const story = displayedStories[(storyIndex + offset) % displayedStories.length]; if (!story) return null; return <blockquote className={`testimonial-quote testimonial-quote-${offset + 1}`} key={story.slug} aria-label={`${story.payload.fullName} · ${story.payload.institution}`}><img src={story.payload.imageUrl ?? "/reference/using-system.jpg"} alt={story.payload.imageAlt ?? ""} loading="lazy"/><div className="testimonial-copy"><p>“{story.payload.quoteTranslation?.[locale] ?? story.payload.quote}”</p><footer><strong>{story.payload.fullName}</strong><span>{story.payload.role} · {story.payload.institution}{story.payload.location ? ` · ${story.payload.location}` : ""}</span></footer></div></blockquote>; })}
        {storyPageCount > 1 && <div className="story-controls" aria-label={locale === "fr" ? "Navigation des témoignages" : "Testimonial navigation"}><div className="story-dots">{Array.from({ length: storyPageCount }, (_, index) => <button key={index} type="button" aria-label={`${locale === "fr" ? "Groupe de témoignages" : "Testimonial group"} ${index + 1}`} aria-current={index === storyIndex ? "true" : undefined} onClick={() => setStoryIndex(index)} />)}</div><div className="story-arrows"><button className="story-arrow" type="button" aria-label={t.storyPrevious} onClick={() => setStoryIndex((value) => (value + storyPageCount - 1) % storyPageCount)}><ChevronLeft size={21}/></button><button className="story-arrow" type="button" aria-label={t.storyNext} onClick={() => setStoryIndex((value) => (value + 1) % storyPageCount)}><ChevronRight size={21}/></button></div></div>}
      </div>}</div></section>

      <section id="data-ownership" className="section data-ownership-section" aria-labelledby="data-ownership-title"><div className="wrap data-ownership-layout"><Image className="data-ownership-image" src="/reference/data-ownership-archive.png" width={1536} height={1024} sizes="(max-width: 760px) 100vw, 48vw" alt={locale === "fr" ? "Une responsable scolaire examine les dossiers archivés de son établissement" : "A school administrator reviewing the institution’s archived records"} loading="lazy"/><div className="data-ownership-copy"><h2 id="data-ownership-title">{locale === "fr" ? "Votre établissement garde ses dossiers, même après la fin du service." : "Your school keeps its records, even if service ends."}</h2><p>{locale === "fr" ? "Les dossiers des élèves, du personnel et les informations académiques font partie du travail de votre établissement. En fin de service, les dossiers et formats prévus pour la remise sont confirmés avec votre établissement." : "Your school’s student, staff and academic records stay part of its work. If service ends, the records and format covered by the handover are confirmed with your institution."}</p><div className="data-records">{(locale === "fr" ? [{ icon: UsersRound, label: "Dossiers des élèves et inscriptions" }, { icon: UsersRound, label: "Dossiers du personnel et affectations" }, { icon: ClipboardList, label: "Notes, résultats et classements" }, { icon: FileText, label: "Bulletins et documents scolaires" }] : [{ icon: UsersRound, label: "Student profiles and enrolments" }, { icon: UsersRound, label: "Staff records and assignments" }, { icon: ClipboardList, label: "Marks, results and rankings" }, { icon: FileText, label: "Report cards and school documents" }]).map(({ icon: Icon, label }) => <div className="data-record-item" key={label}><span><Icon size={19}/></span><strong>{label}</strong></div>)}</div><small>{t.dataNote}</small></div></div></section>

      <section id="download" className="section mobile-app-section" aria-label={locale === "fr" ? "Télécharger l’application Android" : "Download the Android app"}><div className="wrap download-panel"><Image className="android-app-preview" src="/reference/teacher-app-screens.webp" width={1448} height={1086} alt={locale === "fr" ? "Captures réelles de l’application mobile SoftTech Academy" : "SoftTech Academy mobile app screenshots"} loading="lazy" sizes="(max-width: 680px) 100vw, 48vw"/><div className="download-copy"><p>{t.downloadSub}</p><a className="google-play-badge" href={playStoreUrl ?? "#download"} target="_blank" rel="noreferrer" aria-label={`${t.playBadgeTop} ${t.playBadgeName}`}><GooglePlayMark/><span><small>{t.playBadgeTop}</small><strong>{t.playBadgeName}</strong></span></a></div></div></section>

      <section id="faq" className="section alt"><div className="wrap"><div className="section-head"><h2>{t.faqTitle}</h2><p>{t.faqSub}</p></div><div className="faq-list">{t.faqs.map((item) => <details className="faq-item" key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div></div></section>

      <section className="section final-cta"><div className="wrap"><div className="cta"><div><h2>{locale === "fr" ? "Prêt à simplifier la gestion de votre établissement ?" : "Ready to simplify school management?"}</h2><p>{locale === "fr" ? "Réunissez les dossiers scolaires, les résultats académiques et la gestion quotidienne sur une seule plateforme." : "Bring your school records, academic results and everyday management together in one platform."}</p></div><button className="button" type="button" onClick={(event) => { offerTriggerRef.current = event.currentTarget; setOfferOpen(true); }}>{t.request}</button></div></div></section>

      <section id="contact" className="section contact-section" aria-labelledby="contact-title"><div className="wrap contact-layout">
        <div className="contact-intro"><span className="audience-kicker">{locale === "fr" ? "CONTACTEZ-NOUS" : "CONTACT US"}</span><h2 id="contact-title">{locale === "fr" ? "Parlons de votre établissement." : "Let’s talk about your school."}</h2><p>{locale === "fr" ? "Présentez-nous votre établissement et notre équipe vous répondra au sujet de la plateforme." : "Tell us about your school and our team will follow up about the platform."}</p>
          <div className="contact-details">
            {configuredContactPhone && <ContactMethod icon={<Phone size={19}/>} label={locale === "fr" ? "Téléphone" : "Phone"} detail={contactPhone} href={`tel:${contactPhone}`}/>}
            {configuredWhatsAppNumber && <ContactMethod icon={<MessageCircle size={19}/>} label="WhatsApp" detail={locale === "fr" ? "Écrivez à notre équipe" : "Chat with our team"} href={`https://wa.me/${whatsAppNumber}`} external/>}
            {configuredContactEmail && <ContactMethod icon={<Mail size={19}/>} label={locale === "fr" ? "E-mail" : "Email"} detail={contactEmail} href={`mailto:${contactEmail}`}/>}
            {!configuredContactPhone && !configuredWhatsAppNumber && !configuredContactEmail && <p className="contact-config-note">{t.contactFallback}</p>}
          </div>

        </div>
        <div className="contact-form-wrap">{offerState === "sent" ? <p className="contact-success" role="status">{t.sent}</p> : <OfferForm labels={t} onSubmit={submitOffer} sending={offerState === "sending"} error={offerState === "error" ? offerError : ""} placement="contact"/>}</div>
      </div></section>


    </main>
    <footer className="footer" lang={locale}>
      <div className="wrap footer-main">
        <div className="footer-brand-block"><SiteBrand locale={locale}/><p>{t.footerIntro}</p></div>
        <nav className="footer-nav" aria-label={t.footerExplore}><h2>{t.footerExplore}</h2>{t.nav.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}</nav>
        <div className="footer-cta"><h2>{t.footerCtaTitle}</h2><p>{t.footerCtaSub}</p><a className="button" href={`/${locale}#contact`}>{t.request}</a></div>
      </div>
      <div className="wrap footer-bottom"><span>{t.footer}</span><span>{t.footerLocation}</span><div><a href={`/${locale}/terms`}>{legalLinkLabels.terms}</a><a href={`/${locale}/privacy`}>{legalLinkLabels.privacy}</a><a href={`/${locale}/data-deletion`}>{legalLinkLabels.deletion}</a></div></div>
    </footer>

    <button className={`back-to-top${showBackToTop ? " is-visible" : ""}`} type="button" aria-label={locale === "fr" ? "Retour en haut" : "Back to top"} onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })} tabIndex={showBackToTop ? 0 : -1} aria-hidden={!showBackToTop}>
      <ArrowUp size={20} strokeWidth={2.5} aria-hidden="true" />
    </button>

    {offerOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOfferOpen(false); }}><section className="dialog" lang={locale} role="dialog" aria-modal="true" aria-labelledby="offer-title"><div className="dialog-head"><div><h2 id="offer-title">{t.offerTitle}</h2><p>{t.offerSub}</p></div><button type="button" className="close" aria-label={t.close} onClick={() => setOfferOpen(false)}><X /></button></div>{offerState === "sent" ? <p className="status" role="status">{t.sent}</p> : <OfferForm labels={t} onSubmit={submitOffer} sending={offerState === "sending"} error={offerError} placement="dialog"/>}</section></div>}
  </>;
}
