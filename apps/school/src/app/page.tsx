import { redirect } from "next/navigation";

export default function EntryPage() {
  const marketingUrl = process.env.NEXT_PUBLIC_MARKETING_URL ?? "http://localhost:3000";
  redirect(`${marketingUrl}/?find=1`);
}
