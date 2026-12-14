import type { CSSProperties } from "react";

import {
  type Cta,
  type DemoContentJSON,
  type DemoEventType,
  buildDirectionsLink,
  buildMailtoLink,
  buildViberChatLink,
  buildWhatsAppLink,
} from "@/types/domain";

/** Σχετική φωτεινότητα (WCAG) για επιλογή κειμένου πάνω στο accent. */
function luminance(hex: string): number {
  const v = hex.replace("#", "");
  const channels = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function onAccentColor(hex: string): string {
  return luminance(hex) > 0.42 ? "#111111" : "#ffffff";
}

const RADIUS = { none: "0px", sm: "6px", md: "12px", lg: "22px" } as const;

const SURFACES = {
  dark: {
    bg: "#0f1012",
    surface: "#17181c",
    text: "#f4f4f2",
    muted: "#a5a5ad",
    border: "#2a2b31",
  },
  light: {
    bg: "#faf9f6",
    surface: "#ffffff",
    text: "#18181b",
    muted: "#5d5d67",
    border: "#e7e4dd",
  },
  warm: {
    bg: "#fbf5ec",
    surface: "#fffdf9",
    text: "#231c16",
    muted: "#6e6258",
    border: "#eadfce",
  },
} as const;

const FONTS = {
  modern: {
    heading: "var(--font-inter), system-ui, sans-serif",
    body: "var(--font-inter), system-ui, sans-serif",
  },
  classic: {
    heading: "var(--font-literata), Georgia, serif",
    body: "var(--font-inter), system-ui, sans-serif",
  },
  friendly: {
    heading: "var(--font-commissioner), system-ui, sans-serif",
    body: "var(--font-commissioner), system-ui, sans-serif",
  },
} as const;

/** CSS variables του demo από το theme + preset. */
export function demoStyleVars(content: DemoContentJSON): CSSProperties {
  const { theme, meta } = content;
  const palette =
    theme.surfaceMode === "dark"
      ? SURFACES.dark
      : meta.presetKey === "hospitality_food"
        ? SURFACES.warm
        : SURFACES.light;
  const fonts = FONTS[theme.fontStyle];
  return {
    "--demo-accent": theme.primaryColor,
    "--demo-on-accent": onAccentColor(theme.primaryColor),
    "--demo-bg": palette.bg,
    "--demo-surface": palette.surface,
    "--demo-text": palette.text,
    "--demo-muted": palette.muted,
    "--demo-border": palette.border,
    "--demo-radius": RADIUS[theme.radius],
    "--demo-font-heading": fonts.heading,
    "--demo-font-body": fonts.body,
  } as CSSProperties;
}

export interface ResolvedCta {
  label: string;
  href: string;
  event: DemoEventType | null;
  external: boolean;
  isChangeRequest: boolean;
}

/** Μετατρέπει ένα CTA σε πραγματικό link βάσει των στοιχείων επικοινωνίας. */
export function resolveCta(cta: Cta, content: DemoContentJSON): ResolvedCta {
  const c = content.contact;
  const name = content.meta.businessName;
  const fallback: ResolvedCta = {
    label: cta.label,
    href: "#contact",
    event: null,
    external: false,
    isChangeRequest: false,
  };

  switch (cta.action) {
    case "call":
      return c.phoneE164
        ? { ...fallback, href: `tel:${c.phoneE164}`, event: "cta_call" }
        : fallback;
    case "whatsapp": {
      const number = c.whatsappE164 ?? c.phoneE164;
      return number
        ? {
            ...fallback,
            href: buildWhatsAppLink(
              number,
              `Καλησπέρα! Επικοινωνώ μέσω της ιστοσελίδας του ${name}.`,
            ),
            event: "cta_whatsapp",
            external: true,
          }
        : fallback;
    }
    case "viber": {
      const number = c.whatsappE164 ?? c.phoneE164;
      return number
        ? {
            ...fallback,
            href: buildViberChatLink(number),
            event: "cta_whatsapp",
          }
        : fallback;
    }
    case "email":
      return c.email
        ? {
            ...fallback,
            href: buildMailtoLink(c.email, `Επικοινωνία — ${name}`, ""),
            event: "cta_email",
          }
        : fallback;
    case "directions":
      return {
        ...fallback,
        href:
          c.mapsUrl ??
          buildDirectionsLink({
            lat: c.lat,
            lng: c.lng,
            query: [name, c.address ?? c.city].filter(Boolean).join(", "),
          }),
        event: "cta_directions",
        external: true,
      };
    case "anchor":
      return {
        ...fallback,
        href: cta.target?.startsWith("#") ? cta.target : "#contact",
      };
    case "change_request":
      return { ...fallback, href: "#request", isChangeRequest: true };
  }
}
