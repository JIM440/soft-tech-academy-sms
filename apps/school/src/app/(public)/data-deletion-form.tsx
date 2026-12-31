"use client";

import { useState, type FormEvent } from "react";
import type { PublicLocale } from "./components";

export function DataDeletionRequestForm({ locale, supportEmail }: { locale: PublicLocale; supportEmail: string }) {
  const [notice, setNotice] = useState("");
  const french = locale === "fr";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supportEmail) {
      setNotice(french ? "L’adresse de contact n’est pas configurée. Contactez l’établissement qui a créé votre compte." : "The support contact is not configured. Contact the school that issued your account.");
      return;
    }
    const values = new FormData(event.currentTarget);
    const subject = french ? "Demande de suppression de données SoftTech SMS" : "SoftTech SMS data deletion request";
    const body = [
      `${french ? "Établissement" : "School"}: ${String(values.get("school") ?? "")}`,
      `${french ? "Nom du demandeur" : "Requester name"}: ${String(values.get("name") ?? "")}`,
      `${french ? "Rôle / lien avec le compte" : "Role / relationship to account"}: ${String(values.get("role") ?? "")}`,
      `${french ? "E-mail de réponse" : "Reply email"}: ${String(values.get("email") ?? "")}`,
      `${french ? "Périmètre demandé" : "Requested scope"}: ${String(values.get("scope") ?? "")}`,
      `${french ? "Détails non sensibles" : "Non-sensitive details"}: ${String(values.get("details") ?? "")}`,
      `${french ? "Identité / autorisation confirmée" : "Identity / authority confirmed"}: ${String(values.get("authority") ?? "")}`,
      "",
      french ? "Je comprends que SoftTech ou l’établissement peut vérifier mon identité et mon autorité avant de traiter cette demande." : "I understand that SoftTech or the school may verify my identity and authority before processing this request.",
    ].join("\n");
    window.location.href = `mailto:${supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setNotice(french ? "Votre application de messagerie devrait s’ouvrir avec la demande préremplie. Vérifiez-la puis envoyez-la." : "Your email app should open with the request filled in. Review it, then send it.");
  }

  return <form className="deletion-request-form" onSubmit={submit}>
    <label>{french ? "Établissement" : "School"}<input name="school" autoComplete="organization" required maxLength={180}/></label>
    <label>{french ? "Nom du demandeur" : "Requester name"}<input name="name" autoComplete="name" required maxLength={160}/></label>
    <label>{french ? "Votre rôle ou lien avec le compte" : "Your role or relationship to the account"}<input name="role" required maxLength={120} placeholder={french ? "Élève, parent, administrateur…" : "Student, parent, school administrator…"}/></label>
    <label>{french ? "E-mail de réponse" : "Reply email"}<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
    <label>{french ? "Que souhaitez-vous supprimer ?" : "What would you like deleted?"}<select name="scope" required defaultValue=""><option value="" disabled>{french ? "Choisir une option" : "Choose an option"}</option><option value="my-app-account">{french ? "Mon compte de l’application" : "My app account"}</option><option value="school-workspace">{french ? "Espace et dossiers de mon établissement" : "My school workspace and records"}</option><option value="specific-data">{french ? "Certaines données précises" : "Specific data"}</option></select></label>
    <label>{french ? "Détails utiles (sans données sensibles d’élèves)" : "Helpful details (do not include sensitive learner data)"}<textarea name="details" rows={4} maxLength={1200} placeholder={french ? "Précisez le périmètre de la demande." : "Describe the scope of your request."}/></label>
    <label className="deletion-authority"><input type="checkbox" name="authority" required/><span>{french ? "Je suis la personne concernée ou je suis autorisé(e) à présenter cette demande pour l’établissement." : "I am the person concerned or I am authorized to submit this request for the school."}</span></label>
    <p className="deletion-form-note">{french ? "Nous vérifierons votre identité et votre autorité. Une suppression peut être différée ou limitée si l’établissement doit conserver certains dossiers pour des raisons légales, financières, de sécurité ou d’audit. La désactivation du compte ne supprime pas automatiquement les dossiers scolaires." : "We will verify your identity and authority. Deletion may be delayed or limited where the school must retain some records for legal, financial, security or audit reasons. Deactivating an account does not automatically delete school records."}</p>
    {!supportEmail && <p className="deletion-form-status" role="status">{french ? "L’adresse e-mail officielle d’assistance n’est pas configurée pour ce site. Contactez l’administration de votre établissement." : "This website does not have an official support email configured. Contact your school administrator."}</p>}
    <button className="button" type="submit" disabled={!supportEmail}>{french ? "Préparer la demande" : "Prepare request"}</button>
    {notice && <p className="deletion-form-status" role="status">{notice}</p>}
  </form>;
}
