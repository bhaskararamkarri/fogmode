import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fog Mode — Train Connection Protection",
    short_name: "Fog Mode",
    description:
      "Early Indian Railways fog delay alerts before you miss your connecting train.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f3ee",
    theme_color: "#b45309",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
