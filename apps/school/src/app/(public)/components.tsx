"use client";

import type { FormEvent, ReactNode } from "react";
import { ArrowRight } from "lucide-react";

export type PublicLocale = "en" | "fr";

export function SiteBrand({ locale }: { locale: PublicLocale }) {
  return <a className="brand" href="#top" aria-label={locale === "fr" ? "Accueil SoftTech Academy" : "SoftTech Academy home"}><img className="brand-image" src="/logo-b.svg" alt="" /><span><strong>SoftTech Academy</strong><small>{locale === "fr" ? "Système de gestion scolaire" : "School Management System"}</small></span></a>;
}

export function ContactMethod({ icon, label, detail, href, external = false }: { icon: ReactNode; label: string; detail: string; href?: string | undefined; external?: boolean }) {
  const content = <><span className="contact-icon">{icon}</span><span className="contact-link-copy"><strong>{label}</strong><small>{detail}</small></span></>;
  return href
    ? <a className="contact-link" href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>{content}</a>
    : <div className="contact-link" aria-disabled="true">{content}</div>;
}

export type OfferFormLabels = {
  schoolName: string;
  contact: string;
  email: string;
  phone: string;
  town: string;
  size: string;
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
      <label>{labels.schoolName}<input required name="institutionName" className="field" minLength={2} maxLength={160}/></label>
      <label>{labels.contact}<input required name="contactName" className="field" minLength={2} maxLength={120}/></label>
      <label>{labels.email}<input required name="email" type="email" className="field"/></label>
      <label>{labels.phone}<input required name="phone" type="tel" className="field" minLength={6} maxLength={30}/></label>
      <label>{labels.town}<input required name="town" className="field"/></label>
      <label>{labels.size}<select name="studentCountBand" className="field"><option value="under-200">{labels.counts[0]}</option><option value="200-500">{labels.counts[1]}</option><option value="501-1000">{labels.counts[2]}</option><option value="over-1000">{labels.counts[3]}</option></select></label>
    </div>
    <button className="button" type="submit" disabled={sending}>{sending ? labels.sending : labels.submit}{contact && <ArrowRight size={17}/>}</button>
    {error && <p className={contact ? "contact-error" : "status error"} role="alert">{error}</p>}
  </form>;
}
