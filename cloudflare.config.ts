import { defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "path-of-idle", // the game's old name; a new one here would make a second Worker
    compatibilityDate: "2026-09-21",
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: "single-page-application",
    },
    // the hub Worker owns the rest of dabfellow.party
    triggers: [
      triggers.fetch({ pattern: "dabfellow.party/thefinalexile*", zone: "dabfellow.party" }),
      triggers.fetch({ pattern: "www.dabfellow.party/thefinalexile*", zone: "dabfellow.party" }),
      // the old address, which public/_redirects sends on to the new one
      triggers.fetch({ pattern: "dabfellow.party/path-of-idle*", zone: "dabfellow.party" }),
      triggers.fetch({ pattern: "www.dabfellow.party/path-of-idle*", zone: "dabfellow.party" }),
    ],
  },
});
