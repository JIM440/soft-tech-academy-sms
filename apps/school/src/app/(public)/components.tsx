"use client";

import type { FormEvent, ReactNode } from "react";
import { BookOpenCheck, Building2, Check, ChevronDown, ClipboardCheck, FileText, LayoutDashboard, Search, UsersRound, Wallet } from "lucide-react";

export type PublicLocale = "en" | "fr";

export function SiteBrand({ locale }: { locale: PublicLocale }) {
  return <a className="brand" href="#top" aria-label={locale === "fr" ? "Accueil SoftTech Academy" : "SoftTech Academy home"}><img className="brand-image" src="/logo-b.svg" width="42" height="42" alt="" decoding="async" /><span><strong>SoftTech Academy</strong><small>{locale === "fr" ? "Système de gestion scolaire" : "School Management System"}</small></span></a>;
}

export function SchoolLeadershipPreview({ locale }: { locale: PublicLocale }) {
  const french = locale === "fr";
  const navigation = french
    ? [[LayoutDashboard, "Vue d’ensemble"], [UsersRound, "Élèves"], [UsersRound, "Personnel"], [BookOpenCheck, "Configuration scolaire"], [ClipboardCheck, "Résultats"], [FileText, "Documents"], [Wallet, "Frais scolaires"], [Building2, "Profil de l’établissement"]] as const
    : [[LayoutDashboard, "Overview"], [UsersRound, "Students"], [UsersRound, "Staff"], [BookOpenCheck, "Academic setup"], [ClipboardCheck, "Results"], [FileText, "Documents"], [Wallet, "School fees"], [Building2, "School profile"]] as const;
  const classes = french
    ? [["Form 1A", "76%", "Approuvé"], ["Form 2A", "81%", "Approuvé"], ["Form 3B", "74%", "En vérification"], ["Form 4A", "79%", "Soumis"]]
    : [["Form 1A", "76%", "Approved"], ["Form 2A", "81%", "Approved"], ["Form 3B", "74%", "In review"], ["Form 4A", "79%", "Submitted"]];

  return <div className="product-screen leadership-product-screen" role="img" aria-label={french ? "Aperçu illustratif du tableau de bord d’un administrateur scolaire" : "Illustrative school administrator dashboard preview"}>
    <header className="product-screen-bar"><span className="product-screen-brand"><img src="/logo-b.svg" width="28" height="28" alt="" decoding="async"/><strong>SoftTech Academy</strong></span><span className="product-screen-school">Greenwood Bilingual College <ChevronDown size={14}/></span><span className="product-screen-user"><span className="screen-user-avatar">AD</span>{french ? "Administrateur scolaire" : "School administrator"}<ChevronDown size={14}/></span></header>
    <div className="leadership-screen-layout">
      <nav className="product-screen-nav" aria-hidden="true">{navigation.map(([Icon, label], index) => <span className={index === 0 ? "is-active" : ""} key={label}><Icon size={15}/>{label}</span>)}</nav>
      <div className="product-screen-main">
        <div className="product-screen-heading"><div><small>{french ? "ESPACE ADMINISTRATEUR" : "SCHOOL ADMINISTRATOR"}</small><h4>{french ? "Vue d’ensemble scolaire" : "School overview"}</h4><p>{french ? "Un aperçu des activités de votre établissement." : "A quick view of activity across your institution."}</p></div><button type="button">{french ? "Année 2025/26" : "2025/26 academic year"}<ChevronDown size={13}/></button></div>
        <div className="leadership-summary">
          <div><span className="summary-icon"><UsersRound size={16}/></span><small>{french ? "Élèves inscrits" : "Enrolled students"}</small><strong>428</strong><em>{french ? "Année en cours" : "Current academic year"}</em></div>
          <div><span className="summary-icon"><BookOpenCheck size={16}/></span><small>{french ? "Classes actives" : "Active classes"}</small><strong>12</strong><em>{french ? "Dans 3 niveaux" : "Across 3 levels"}</em></div>
          <div><span className="summary-icon"><ClipboardCheck size={16}/></span><small>{french ? "Résultats à examiner" : "Results to review"}</small><strong>4</strong><em>{french ? "Soumis par le personnel" : "Submitted by staff"}</em></div>
        </div>
        <div className="leadership-screen-panels">
          <section className="screen-data-panel"><header><div><h5>{french ? "Résultats par classe" : "Class results"}</h5><small>{french ? "Période 2 · 2025/26" : "Term 2 · 2025/26"}</small></div><button type="button">{french ? "Voir les résultats" : "View results"}</button></header><table><thead><tr><th>{french ? "Classe" : "Class"}</th><th>{french ? "Moyenne" : "Average"}</th><th>{french ? "État" : "Status"}</th></tr></thead><tbody>{classes.map(([name, average, status]) => <tr key={name}><td>{name}</td><td><span className="screen-progress"><i style={{ width: average }}/></span><strong>{average}</strong></td><td><span className={`screen-status ${status === (french ? "Approuvé" : "Approved") ? "approved" : "pending"}`}>{status}</span></td></tr>)}</tbody></table></section>
          <section className="screen-approval-panel"><header><div><h5>{french ? "À traiter" : "Needs attention"}</h5><small>{french ? "Tâches de l’établissement" : "School tasks"}</small></div><span className="screen-count">4</span></header><p><span className="screen-task-icon"><ClipboardCheck size={15}/></span><span><strong>{french ? "Résultats de Form 4A" : "Form 4A results"}</strong><small>{french ? "Soumis · à examiner" : "Submitted · review required"}</small></span></p><p><span className="screen-task-icon"><Building2 size={15}/></span><span><strong>{french ? "Dossier scolaire" : "School profile"}</strong><small>{french ? "Informations à vérifier" : "Details to confirm"}</small></span></p><p><span className="screen-task-icon"><Wallet size={15}/></span><span><strong>{french ? "Comptes de frais" : "Fee accounts"}</strong><small>{french ? "État des paiements" : "Payment activity"}</small></span></p></section>
        </div>
      </div>
    </div>
  </div>;
}

export function TeacherMarksPreview({ locale }: { locale: PublicLocale }) {
  const french = locale === "fr";
  const learners = [["01", "Amara Nfor", "24", "58", "82"], ["02", "Samuel Etame", "22", "56", "78"], ["03", "Naomi Tabe", "23", "51", "74"], ["04", "Kevin Manka", "26", "47", "73"], ["05", "Esther Tita", "21", "50", "71"]] as const;
  return <div className="product-screen teacher-product-screen" role="img" aria-label={french ? "Aperçu illustratif de l’espace de saisie des notes d’un enseignant" : "Illustrative teacher marks entry screen preview"}>
    <header className="product-screen-bar"><span className="product-screen-brand"><img src="/logo-b.svg" width="28" height="28" alt="" decoding="async"/><strong>SoftTech Academy</strong></span><span className="product-screen-school">Greenwood Bilingual College <ChevronDown size={14}/></span><span className="product-screen-user"><span className="screen-user-avatar teacher-avatar">TN</span>{french ? "Enseignant" : "Teacher"}<ChevronDown size={14}/></span></header>
    <div className="teacher-screen-layout">
      <nav className="product-screen-nav teacher-screen-nav" aria-hidden="true"><span><LayoutDashboard size={15}/>{french ? "Vue d’ensemble" : "Overview"}</span><span className="is-active"><ClipboardCheck size={15}/>{french ? "Saisie des notes" : "Marks entry"}</span><span><FileText size={15}/>{french ? "Résultats" : "Results"}</span></nav>
      <div className="product-screen-main teacher-screen-main">
        <div className="product-screen-heading teacher-screen-heading"><div><small>{french ? "SAISIE DES NOTES" : "MARKS ENTRY"}</small><h4>{french ? "Saisir et vérifier les notes" : "Enter and review marks"}</h4><p>{french ? "Seules vos classes et matières attribuées sont affichées." : "Only your assigned classes and subjects are shown."}</p></div><button type="button" className="teacher-save-state"><Check size={14}/>{french ? "Enregistré sur cet appareil" : "Saved on this device"}</button></div>
        <div className="teacher-screen-filters"><label>{french ? "Classe" : "Class"}<strong>Form 4A <ChevronDown size={13}/></strong></label><label>{french ? "Matière" : "Subject"}<strong>{french ? "Mathématiques" : "Mathematics"}<ChevronDown size={13}/></strong></label><label>{french ? "Évaluation" : "Assessment"}<strong>{french ? "Examen · T2" : "End of term · T2"}<ChevronDown size={13}/></strong></label><span className="teacher-roster-count">5 {french ? "élèves" : "learners"}</span></div>
        <div className="teacher-table-wrap"><table><thead><tr><th>#</th><th>{french ? "Élève" : "Learner"}</th><th>{french ? "Contrôle / 30" : "CA / 30"}</th><th>{french ? "Examen / 70" : "Exam / 70"}</th><th>{french ? "Total / 100" : "Total / 100"}</th><th>{french ? "État" : "Status"}</th></tr></thead><tbody>{learners.map(([number, name, ca, exam, total]) => <tr key={number}><td>{number}</td><td><strong>{name}</strong><small>STU-20{number}8</small></td><td>{ca}</td><td>{exam}</td><td><strong>{total}</strong></td><td><span className="screen-status entered"><Check size={12}/>{french ? "Saisi" : "Entered"}</span></td></tr>)}</tbody></table></div>
        <footer className="teacher-screen-footer"><span><Search size={14}/>{french ? "5 notes saisies · brouillon modifiable" : "5 marks entered · editable draft"}</span><button type="button">{french ? "Soumettre pour examen" : "Submit for review"}<ClipboardCheck size={14}/></button></footer>
      </div>
    </div>
  </div>;
}

export function ContactMethod({ icon, label, detail, href, external = false }: { icon: ReactNode; label: string; detail: string; href?: string | undefined; external?: boolean }) {
  const content = <><span className="contact-icon">{icon}</span><span className="contact-link-copy"><strong>{label}</strong><small>{detail}</small></span></>;
  return href
    ? <a className="contact-link" href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>{content}</a>
    : <div className="contact-link" aria-disabled="true">{content}</div>;
}

export type OfferFormLabels = {
  schoolName: string;
  schoolNamePlaceholder: string;
  contact: string;
  contactPlaceholder: string;
  email: string;
  emailPlaceholder: string;
  phone: string;
  phonePlaceholder: string;
  town: string;
  townPlaceholder: string;
  size: string;
  sizePlaceholder: string;
  counts: readonly [string, string, string, string];
  submit: string;
  sending: string;
};

export function OfferForm({ labels, onSubmit, sending, error, placement }: {
  labels: OfferFormLabels;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  sending: boolean;
  error: string;
  placement: "contact" | "dialog";
}) {
  const contact = placement === "contact";
  return <form className={contact ? "contact-form" : "offer-form"} onSubmit={onSubmit}>
    <div className={contact ? "contact-form-grid" : "offer-grid"}>
      <label>{labels.schoolName}<input required name="institutionName" className="field" placeholder={labels.schoolNamePlaceholder} minLength={2} maxLength={160}/></label>
      <label>{labels.contact}<input required name="contactName" className="field" placeholder={labels.contactPlaceholder} minLength={2} maxLength={120}/></label>
      <label>{labels.email}<input required name="email" type="email" className="field" placeholder={labels.emailPlaceholder}/></label>
      <label>{labels.phone}<input required name="phone" type="tel" className="field" placeholder={labels.phonePlaceholder} minLength={6} maxLength={30}/></label>
      <label>{labels.town}<input required name="town" className="field" placeholder={labels.townPlaceholder}/></label>
      {!contact && <label>{labels.size}<select required defaultValue="" name="studentCountBand" className="field"><option value="" disabled>{labels.sizePlaceholder}</option><option value="under-200">{labels.counts[0]}</option><option value="200-500">{labels.counts[1]}</option><option value="501-1000">{labels.counts[2]}</option><option value="over-1000">{labels.counts[3]}</option></select></label>}
    </div>
    <button className="button" type="submit" disabled={sending}>{sending ? labels.sending : labels.submit}</button>
    {error && <p className={contact ? "contact-error" : "status error"} role="alert">{error}</p>}
  </form>;
}
