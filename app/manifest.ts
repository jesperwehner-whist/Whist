import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Whist",
    short_name: "Whist",
    description: "Pointregnskab for kortaftenerne",
    lang: "da",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f2f0e9",
    theme_color: "#f2f0e9",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
