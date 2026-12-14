import type { NextConfig } from "next";

/**
 * Το Cache Components είναι απενεργοποιημένο: σχεδόν κάθε σελίδα είναι ανά χρήστη
 * (auth cookies + δεδομένα workspace), άρα δυναμική — το προηγούμενο μοντέλο
 * rendering ταιριάζει χωρίς <Suspense> γύρω από κάθε ανάγνωση cookies.
 */
const nextConfig: NextConfig = {
  cacheComponents: false,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
