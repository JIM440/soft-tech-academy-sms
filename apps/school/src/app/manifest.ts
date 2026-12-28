import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "SoftTech School Management System", short_name: "SoftTech SMS", description: "School workspace for SoftTech Academy", start_url: "/", display: "standalone", background_color: "#f6f8f4", theme_color: "#146b45", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" }] };
}
