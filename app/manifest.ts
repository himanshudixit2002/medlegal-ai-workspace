import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MedLegal AI Workspace",
    short_name: "MedLegal AI",
    description: "Check every AI claim against the record. Synthetic data only.",
    start_url: "/home",
    display: "standalone",
    background_color: "#edf1f4",
    theme_color: "#0e5560",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
