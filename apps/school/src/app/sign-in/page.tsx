import { SignInEntry } from "./sign-in-entry";

export default function InstitutionSignInPage() {
  // App navigation stays on the current origin in both local and hosted builds.
  const marketingUrl = "/";
  const schoolUrl = "";
  return <SignInEntry marketingUrl={marketingUrl} schoolUrl={schoolUrl} />;
}
