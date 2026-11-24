import { createFileRoute } from "@tanstack/react-router";
import { appConfig } from "#/config";

// Web app manifest generated from src/config.ts, so renaming the app
// updates the installed name too.
export const Route = createFileRoute("/manifest.webmanifest")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          JSON.stringify({
            // Stable identity, so a later change of start_url does not
            // create a second installed app.
            id: "/",
            name: appConfig.longName,
            short_name: appConfig.shortName,
            description: appConfig.description,
            lang: appConfig.locale,
            start_url: "/",
            scope: "/",
            display: "standalone",
            // Android paints the launch screen with this single color, which
            // cannot follow the theme: the green suits both (UI-010).
            background_color: appConfig.themeColor,
            theme_color: appConfig.themeColor,
            icons: [
              {
                src: "/icon-192.png",
                sizes: "192x192",
                type: "image/png",
                purpose: "any",
              },
              {
                src: "/icon-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "any",
              },
              { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
              {
                src: "/icon-maskable-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "maskable",
              },
            ],
          }),
          {
            headers: {
              "Content-Type": "application/manifest+json",
              "Cache-Control": "public, max-age=3600",
            },
          },
        ),
    },
  },
});
