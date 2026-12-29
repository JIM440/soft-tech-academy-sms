import HomePage from "./home-client";

export default async function Page() {
  const previewEnabled = process.env.NODE_ENV === "development" && process.env.PUBLIC_CONTENT_PREVIEW === "true";
  if (!previewEnabled) return <HomePage />;
  const { publicPreviewContent } = await import("./preview-content");
  return <HomePage previewContent={publicPreviewContent} />;
}
