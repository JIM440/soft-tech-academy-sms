import { SignInEntry } from "./sign-in-entry";

export default function InstitutionSignInPage() {
  const marketingUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "/";
  const schoolUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return <SignInEntry marketingUrl={marketingUrl} schoolUrl={schoolUrl} />;
}
