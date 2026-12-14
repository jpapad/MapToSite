import type { CSSProperties, ReactNode } from "react";

import { shortName } from "@/lib/data/overview";
import {
  type DemoContentJSON,
  type DemoReview,
  type DemoSectionKey,
  formatRatingEl,
  pluralizeReviews,
} from "@/types/domain";

import { ChangeRequestDialog } from "./change-request-dialog";
import { DemoIconGlyph } from "./icons";
import { HoursList, OpenBadge } from "./open-status";
import { demoStyleVars, resolveCta, type ResolvedCta } from "./theme";
import { TrackedLink } from "./tracking";

/**
 * Template των σελίδων demo (δημόσια σελίδα /d/[slug] και live preview στο Studio).
 * - Responsive με container queries (@container), ώστε το mobile preview να είναι ακριβές.
 * - Το hero αλλάζει ανά preset κλάδου· οι υπόλοιπες ενότητες μοιράζονται την ίδια αισθητική.
 * - Μόνο πραγματικά στοιχεία: βαθμολογία, κριτικές, φωτογραφίες και ωράριο από το Google.
 */
export function DemoRenderer({
  content,
  slug,
}: {
  content: DemoContentJSON;
  slug: string | null;
}) {
  const vars = demoStyleVars(content);
  const primary = resolveCta(content.hero.primaryCta, content);
  const secondary = content.hero.secondaryCta
    ? resolveCta(content.hero.secondaryCta, content)
    : null;
  const enabled = (key: DemoSectionKey) =>
    content.sections.enabled[key] !== false;
  const photos = collectPhotos(content);

  const sections: Record<DemoSectionKey, ReactNode> = {
    hero: (
      <>
        <Hero
          content={content}
          primary={primary}
          secondary={secondary}
          slug={slug}
        />
        <StatsStrip content={content} />
      </>
    ),
    highlights: content.highlights.items.length ? (
      <Highlights content={content} />
    ) : null,
    services: content.services.items.length ? (
      <Services
        content={content}
        primary={primary}
        slug={slug}
        photo={photos[2] ?? photos[1] ?? null}
      />
    ) : null,
    about: content.about.paragraphs.length ? <About content={content} /> : null,
    reviews: content.reviews.items.length ? (
      <Reviews content={content} />
    ) : null,
    gallery:
      content.gallery.images.length >= 2 ? <Gallery content={content} /> : null,
    faq: content.faq.items.length ? <Faq content={content} /> : null,
    hours:
      content.hours.days.length ||
      content.hours.note ||
      hasLocation(content) ? (
        <HoursAndMap content={content} slug={slug} />
      ) : null,
    contact: (
      <Contact
        content={content}
        primary={primary}
        slug={slug}
        photo={photos[0] ?? null}
      />
    ),
  };

  const callCta = content.contact.phoneE164
    ? resolveCta({ label: "Κλήση", action: "call" }, content)
    : null;
  const chatCta = content.contact.whatsappE164
    ? resolveCta({ label: "WhatsApp", action: "whatsapp" }, content)
    : null;

  return (
    <div
      className="demo-root @container relative min-h-full bg-[var(--demo-bg)] text-[var(--demo-text)] antialiased"
      data-surface={content.theme.surfaceMode}
      data-preset={content.meta.presetKey}
      style={{ ...vars, fontFamily: "var(--demo-font-body)" }}
    >
      <TopBar content={content} slug={slug} />
      <SiteHeader content={content} primary={primary} slug={slug} />
      <main>
        {content.sections.order.map((key) =>
          enabled(key) && sections[key] ? (
            <div key={key}>{sections[key]}</div>
          ) : null,
        )}
      </main>
      <Footer content={content} slug={slug} />

      {/* Sticky κουμπιά επικοινωνίας για κινητά */}
      {callCta || chatCta ? (
        <div className="sticky bottom-0 z-30 flex gap-2 border-t border-[var(--demo-border)] bg-[color-mix(in_srgb,var(--demo-bg)_92%,transparent)] p-3 backdrop-blur @3xl:hidden">
          {callCta ? (
            <TrackedLink
              href={callCta.href}
              slug={slug}
              event={callCta.event}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--demo-accent)] py-3 text-[15px] font-semibold text-[var(--demo-on-accent)]"
            >
              <DemoIconGlyph name="phone" size={18} /> Κλήση
            </TrackedLink>
          ) : null}
          {chatCta ? (
            <TrackedLink
              href={chatCta.href}
              slug={slug}
              event={chatCta.event}
              external
              className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[var(--demo-border)] bg-[var(--demo-surface)] py-3 text-[15px] font-semibold"
            >
              <WhatsAppGlyph /> WhatsApp
            </TrackedLink>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Βοηθητικά                                                                   */
/* -------------------------------------------------------------------------- */

const heading: CSSProperties = { fontFamily: "var(--demo-font-heading)" };
const radius = "rounded-[var(--demo-radius)]";

function collectPhotos(content: DemoContentJSON): string[] {
  const urls = [
    content.hero.imageUrl,
    content.about.imageUrl,
    ...content.gallery.images.map((g) => g.url),
  ].filter((u): u is string => Boolean(u));
  return [...new Set(urls)];
}

function hasLocation(content: DemoContentJSON): boolean {
  const c = content.contact;
  return (c.lat != null && c.lng != null) || Boolean(c.address);
}

/** Αρχικά για το μονόγραμμα (κεφαλαία χωρίς τόνους). */
function initials(name: string): string {
  const words = shortName(name, 60)
    .replace(/[^\p{L}\p{N}\s&]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 || /\p{N}/u.test(w));
  const letters = (
    words.length >= 2
      ? [words[0]![0], words[1]![0]]
      : [words[0]?.[0], words[0]?.[1]]
  )
    .filter(Boolean)
    .join("");
  return letters.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase() || "•";
}

/** Όνομα για header/footer: πριν από «:» ή « - » (π.χ. «Auto Check Service: Σπύρος …» → «Auto Check Service»). */
function displayName(name: string): string {
  const beforeColon = name.split(/:\s/)[0]!.trim();
  return shortName(beforeColon.length >= 3 ? beforeColon : name, 40);
}

function Container({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mx-auto w-full max-w-[1200px] px-5 @3xl:px-10 ${className}`}
    >
      {children}
    </div>
  );
}

function Eyebrow({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`mb-4 inline-flex items-center gap-3 text-[12px] font-semibold uppercase tracking-[0.2em] text-[var(--demo-accent)] ${className}`}
    >
      <span className="h-px w-8 bg-current" aria-hidden />
      {children}
    </p>
  );
}

function SectionTitle({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={`text-[34px] font-semibold leading-[1.05] tracking-[-0.025em] text-balance @3xl:text-[52px] ${className}`}
      style={heading}
    >
      {children}
    </h2>
  );
}

function CtaButton({
  cta,
  slug,
  variant = "solid",
  size = "lg",
  icon,
}: {
  cta: ResolvedCta;
  slug: string | null;
  variant?: "solid" | "outline" | "light" | "ghostLight";
  size?: "md" | "lg";
  icon?: ReactNode;
}) {
  const base = `group inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all active:scale-[0.98] ${
    size === "lg" ? "h-[52px] px-7 text-[15px]" : "h-10 px-5 text-sm"
  }`;
  const styles = {
    solid:
      "bg-[var(--demo-accent)] text-[var(--demo-on-accent)] shadow-[0_10px_30px_-12px_var(--demo-accent)] hover:brightness-110",
    outline:
      "border border-[var(--demo-border)] bg-[var(--demo-surface)] hover:border-[var(--demo-text)]",
    light: "bg-white text-neutral-900 hover:bg-white/90",
    ghostLight: "border border-white/35 text-white hover:bg-white/10",
  };
  return (
    <TrackedLink
      href={cta.href}
      slug={slug}
      event={cta.event}
      external={cta.external}
      className={`${base} ${styles[variant]}`}
    >
      {icon}
      {cta.label}
      {variant === "solid" && !icon ? (
        <span
          className="transition-transform group-hover:translate-x-0.5"
          aria-hidden
        >
          →
        </span>
      ) : null}
    </TrackedLink>
  );
}

function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  const full = Math.round(rating);
  return (
    <span
      className="inline-flex gap-0.5 text-[#f5b301]"
      aria-label={`${formatRatingEl(rating)} στα 5`}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <svg
          key={i}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={i < full ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth={1.5}
          aria-hidden
        >
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      ))}
    </span>
  );
}

function GoogleGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"
      />
      <path
        fill="#34A853"
        d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9z"
      />
      <path
        fill="#EA4335"
        d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"
      />
    </svg>
  );
}

function WhatsAppGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
    >
      <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-.9 1.2-.3.2-.6.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.1 1.1 0 0 0-.8.4 3.4 3.4 0 0 0-1 2.5 5.9 5.9 0 0 0 1.2 3.1 13.4 13.4 0 0 0 5.2 4.6c1.9.8 2.7.9 3.6.7a3.1 3.1 0 0 0 2-1.4 2.5 2.5 0 0 0 .2-1.4c-.1-.2-.3-.3-.6-.4zM12 21.8a9.9 9.9 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.9 9.9 0 1 1 12 21.8zM12 0a12 12 0 0 0-10.3 18L0 24l6.2-1.6A12 12 0 1 0 12 0z" />
    </svg>
  );
}

function Avatar({ name }: { name: string }) {
  // Σταθερή απόχρωση ανά όνομα, ήπια ώστε να μη διαβάζεται σαν δεδομένο
  const hue = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
      style={{ background: `hsl(${hue} 40% 42%)` }}
      aria-hidden
    >
      {initials(name).slice(0, 1)}
    </span>
  );
}

/** Η πιο «δυνατή» σύντομη κριτική για χρήση ως απόσπασμα. */
function featuredReview(content: DemoContentJSON): DemoReview | null {
  const candidates = content.reviews.items.filter(
    (r) => r.rating >= 5 && r.text.length >= 40 && r.text.length <= 220,
  );
  return (
    candidates.sort((a, b) => b.text.length - a.text.length)[0] ??
    content.reviews.items.find((r) => r.rating >= 4) ??
    null
  );
}

/* -------------------------------------------------------------------------- */
/* Top bar & Header                                                            */
/* -------------------------------------------------------------------------- */

function TopBar({
  content,
  slug,
}: {
  content: DemoContentJSON;
  slug: string | null;
}) {
  const c = content.contact;
  if (!content.hours.days.length && !c.phone && !c.address) return null;
  return (
    <div className="hidden border-b border-[var(--demo-border)] bg-[var(--demo-surface)] text-[13px] text-[var(--demo-muted)] @3xl:block">
      <Container className="flex h-10 items-center justify-between gap-6">
        <OpenBadge
          days={content.hours.days}
          className="text-[var(--demo-text)]"
        />
        <div className="flex min-w-0 items-center gap-6">
          {c.address ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <DemoIconGlyph name="map-pin" size={14} />{" "}
              <span className="truncate">{c.address}</span>
            </span>
          ) : null}
          {c.phone && c.phoneE164 ? (
            <TrackedLink
              href={`tel:${c.phoneE164}`}
              slug={slug}
              event="cta_call"
              className="flex shrink-0 items-center gap-1.5 font-medium text-[var(--demo-text)] hover:text-[var(--demo-accent)]"
            >
              <DemoIconGlyph name="phone" size={14} /> {c.phone}
            </TrackedLink>
          ) : null}
        </div>
      </Container>
    </div>
  );
}

function Monogram({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[calc(var(--demo-radius)*0.75)] bg-[var(--demo-accent)] font-bold tracking-tight text-[var(--demo-on-accent)]"
      style={{ width: size, height: size, fontSize: size * 0.38, ...heading }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

function SiteHeader({
  content,
  primary,
  slug,
}: {
  content: DemoContentJSON;
  primary: ResolvedCta;
  slug: string | null;
}) {
  const links: Array<[DemoSectionKey, string, string]> = [
    ["services", "#services", content.services.title],
    ["about", "#about", "Σχετικά"],
    ["reviews", "#reviews", "Κριτικές"],
    ["gallery", "#gallery", "Φωτογραφίες"],
    ["hours", "#visit", "Ωράριο"],
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--demo-border)] bg-[color-mix(in_srgb,var(--demo-bg)_85%,transparent)] backdrop-blur-xl">
      <Container className="flex h-[68px] items-center justify-between gap-4">
        <a href="#top" className="flex min-w-0 items-center gap-3">
          <Monogram name={content.meta.businessName} />
          <span className="min-w-0">
            <span
              className="block truncate text-[17px] font-semibold leading-tight tracking-tight"
              style={heading}
            >
              {displayName(content.meta.businessName)}
            </span>
            <span className="block truncate text-xs text-[var(--demo-muted)]">
              {content.meta.category}
              {content.meta.city ? ` · ${content.meta.city}` : ""}
            </span>
          </span>
        </a>
        <nav className="hidden items-center gap-7 text-sm font-medium text-[var(--demo-muted)] @5xl:flex">
          {links
            .filter(([key]) => content.sections.enabled[key] !== false)
            .map(([key, href, label]) => (
              <a
                key={key}
                href={href}
                className="transition-colors hover:text-[var(--demo-text)]"
              >
                {label}
              </a>
            ))}
        </nav>
        <div className="hidden shrink-0 @3xl:block">
          <CtaButton cta={primary} slug={slug} size="md" />
        </div>
      </Container>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* Hero — παραλλαγές ανά preset                                                */
/* -------------------------------------------------------------------------- */

interface HeroProps {
  content: DemoContentJSON;
  primary: ResolvedCta;
  secondary: ResolvedCta | null;
  slug: string | null;
}

function HeroCtas({
  primary,
  secondary,
  slug,
  onImage,
}: {
  primary: ResolvedCta;
  secondary: ResolvedCta | null;
  slug: string | null;
  onImage?: boolean;
}) {
  return (
    <div className="mt-9 flex flex-wrap items-center gap-3">
      <CtaButton cta={primary} slug={slug} />
      {secondary ? (
        <CtaButton
          cta={secondary}
          slug={slug}
          variant={onImage ? "ghostLight" : "outline"}
        />
      ) : null}
    </div>
  );
}

function RatingLine({
  content,
  onImage,
}: {
  content: DemoContentJSON;
  onImage?: boolean;
}) {
  const badge = content.hero.badge;
  if (!badge) return null;
  return (
    <div
      className={`mt-9 flex items-center gap-3 text-sm ${onImage ? "text-white/85" : "text-[var(--demo-muted)]"}`}
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-full ${onImage ? "bg-white" : "bg-[var(--demo-surface)] ring-1 ring-[var(--demo-border)]"}`}
      >
        <GoogleGlyph size={18} />
      </span>
      <span>
        <span className="flex items-center gap-2">
          <Stars rating={badge.rating} size={14} />
          <strong
            className={onImage ? "text-white" : "text-[var(--demo-text)]"}
          >
            {formatRatingEl(badge.rating)}
          </strong>
        </span>
        <span className="block text-[13px]">
          {pluralizeReviews(badge.reviewCount)} στο Google
        </span>
      </span>
    </div>
  );
}

function FloatingQuote({
  review,
  className = "",
}: {
  review: DemoReview | null;
  className?: string;
}) {
  if (!review) return null;
  return (
    <figure
      className={`w-[320px] rounded-[var(--demo-radius)] border border-[var(--demo-border)] bg-[var(--demo-bg)] p-5 text-[var(--demo-text)] shadow-[0_30px_60px_-25px_rgba(0,0,0,0.45)] ${className}`}
    >
      <div className="flex items-center justify-between">
        <Stars rating={review.rating} size={13} />
        <GoogleGlyph size={16} />
      </div>
      <blockquote className="mt-3 line-clamp-4 text-[15px] leading-snug">
        «{review.text}»
      </blockquote>
      <figcaption className="mt-3 text-[13px] font-semibold">
        {review.author}
      </figcaption>
    </figure>
  );
}

function HeroTitle({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h1
      className={`text-[44px] font-semibold leading-[0.98] tracking-[-0.035em] text-balance @3xl:text-[72px] ${className}`}
      style={heading}
    >
      {children}
    </h1>
  );
}

function Hero({ content, primary, secondary, slug }: HeroProps) {
  const { hero } = content;
  const image = hero.imageUrl;
  const quote = featuredReview(content);

  switch (content.meta.presetKey) {
    case "hospitality_food":
      // Immersive: φωτογραφία σε όλο το πλάτος, τίτλος κάτω αριστερά, απόσπασμα κριτικής δεξιά
      return (
        <section
          id="top"
          className="relative isolate overflow-hidden bg-neutral-950"
        >
          {image ? (
            <img
              src={image}
              alt=""
              className="demo-kenburns absolute inset-0 -z-10 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_30%_20%,var(--demo-accent),#2b1a12_70%)]" />
          )}
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgba(0,0,0,0.9)_8%,rgba(0,0,0,0.4)_55%,rgba(0,0,0,0.25))]" />
          <Container className="flex min-h-[86vh] flex-col justify-end pb-14 pt-28 text-white @3xl:min-h-[760px] @3xl:pb-20">
            <div className="grid items-end gap-10 @4xl:grid-cols-[1fr_auto]">
              <div>
                <Eyebrow className="!text-white/85">{hero.eyebrow}</Eyebrow>
                <HeroTitle className="max-w-4xl">{hero.title}</HeroTitle>
                <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/80">
                  {hero.subtitle}
                </p>
                <HeroCtas
                  primary={primary}
                  secondary={secondary}
                  slug={slug}
                  onImage
                />
                <RatingLine content={content} onImage />
              </div>
              <FloatingQuote review={quote} className="hidden @4xl:block" />
            </div>
          </Container>
        </section>
      );

    case "automotive_technical":
      // Bold: μεγάλη τυπογραφία, κεκλιμένη accent επιφάνεια, εικόνα με περίγραμμα
      return (
        <section id="top" className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute -right-40 top-0 h-full w-[60%] -skew-x-12 bg-[color-mix(in_srgb,var(--demo-accent)_10%,transparent)]"
            aria-hidden
          />
          <Container className="relative grid items-center gap-12 py-16 @3xl:grid-cols-[1.1fr_1fr] @3xl:py-24">
            <div>
              <Eyebrow>{hero.eyebrow}</Eyebrow>
              <HeroTitle className="font-extrabold uppercase !leading-[0.95]">
                {hero.title}
              </HeroTitle>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-[var(--demo-muted)]">
                {hero.subtitle}
              </p>
              <HeroCtas primary={primary} secondary={secondary} slug={slug} />
              <RatingLine content={content} />
            </div>
            <div className="relative">
              <div
                className={`absolute -bottom-4 -left-4 h-full w-full ${radius} border-2 border-[var(--demo-accent)]`}
                aria-hidden
              />
              {image ? (
                <img
                  src={image}
                  alt={content.meta.businessName}
                  className={`relative aspect-[4/5] w-full ${radius} object-cover @3xl:aspect-[4/4.6]`}
                />
              ) : (
                <div
                  className={`relative flex aspect-[4/5] w-full items-center justify-center ${radius} bg-[var(--demo-surface)] text-[var(--demo-accent)]`}
                >
                  <DemoIconGlyph name="car" size={110} />
                </div>
              )}
              <FloatingQuote
                review={quote}
                className="absolute -bottom-8 -right-3 hidden @4xl:block"
              />
            </div>
          </Container>
        </section>
      );

    case "health_wellness":
      // Soft: φωτεινό, ήπιο gradient, στρογγυλεμένη εικόνα με κάρτα κριτικής
      return (
        <section id="top" className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_80%_10%,color-mix(in_srgb,var(--demo-accent)_20%,transparent),transparent_70%)]"
            aria-hidden
          />
          <Container className="relative grid items-center gap-12 py-16 @3xl:grid-cols-2 @3xl:py-24">
            <div>
              <Eyebrow>{hero.eyebrow}</Eyebrow>
              <HeroTitle>{hero.title}</HeroTitle>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-[var(--demo-muted)]">
                {hero.subtitle}
              </p>
              <HeroCtas primary={primary} secondary={secondary} slug={slug} />
              <RatingLine content={content} />
            </div>
            <div className="relative">
              {image ? (
                <img
                  src={image}
                  alt={content.meta.businessName}
                  className="aspect-[4/4.4] w-full rounded-[calc(var(--demo-radius)*2)] object-cover shadow-2xl"
                />
              ) : (
                <div className="flex aspect-[4/4.4] w-full items-center justify-center rounded-[calc(var(--demo-radius)*2)] bg-[color-mix(in_srgb,var(--demo-accent)_14%,var(--demo-surface))] text-[var(--demo-accent)]">
                  <DemoIconGlyph name="heart" size={100} />
                </div>
              )}
              <FloatingQuote
                review={quote}
                className="absolute -bottom-8 -left-8 hidden @4xl:block"
              />
            </div>
          </Container>
        </section>
      );

    default:
      // Editorial: μεγάλος τίτλος, υπότιτλος δεξιά, φαρδιά φωτογραφία από κάτω
      return (
        <section id="top" className="relative pb-6">
          <Container className="pb-10 pt-16 @3xl:pt-24">
            <Eyebrow>{hero.eyebrow}</Eyebrow>
            <div className="grid items-end gap-8 @4xl:grid-cols-[1.4fr_1fr]">
              <HeroTitle>{hero.title}</HeroTitle>
              <div>
                <p className="text-lg leading-relaxed text-[var(--demo-muted)]">
                  {hero.subtitle}
                </p>
                <HeroCtas primary={primary} secondary={secondary} slug={slug} />
              </div>
            </div>
          </Container>
          <Container>
            <div className="relative">
              {image ? (
                <img
                  src={image}
                  alt={content.meta.businessName}
                  className={`aspect-[16/10] w-full ${radius} object-cover @3xl:aspect-[21/9]`}
                />
              ) : (
                <div
                  className={`flex aspect-[21/9] w-full items-center justify-center ${radius} bg-[color-mix(in_srgb,var(--demo-accent)_12%,var(--demo-surface))] text-[var(--demo-accent)]`}
                >
                  <DemoIconGlyph name="briefcase" size={90} />
                </div>
              )}
              {content.hero.badge ? (
                <div className="absolute bottom-4 left-4 rounded-full bg-white/95 px-4 py-2 text-sm text-neutral-900 shadow-lg backdrop-blur">
                  <span className="flex items-center gap-2">
                    <GoogleGlyph size={16} />
                    <strong>{formatRatingEl(content.hero.badge.rating)}</strong>
                    <Stars rating={content.hero.badge.rating} size={13} />
                    <span className="text-neutral-500">
                      · {pluralizeReviews(content.hero.badge.reviewCount)}
                    </span>
                  </span>
                </div>
              ) : null}
              <FloatingQuote
                review={quote}
                className="absolute -bottom-10 right-6 hidden @4xl:block"
              />
            </div>
          </Container>
        </section>
      );
  }
}

/* -------------------------------------------------------------------------- */
/* Στατιστικά (μόνο πραγματικά δεδομένα)                                        */
/* -------------------------------------------------------------------------- */

const STAT_COLS: Record<number, string> = {
  2: "@4xl:grid-cols-2",
  3: "@4xl:grid-cols-3",
  4: "@4xl:grid-cols-4",
};

function StatsStrip({ content }: { content: DemoContentJSON }) {
  const stats: Array<{ value: string; label: string }> = [];
  const agg = content.reviews.aggregate;
  if (agg && agg.count > 0) {
    stats.push({
      value: `${formatRatingEl(agg.rating)}★`,
      label: "Μέση βαθμολογία στο Google",
    });
    stats.push({
      value: agg.count.toLocaleString("el-GR"),
      label: "Κριτικές πελατών",
    });
  }
  const openDays = content.hours.days.filter((d) => d.isOpen).length;
  if (openDays)
    stats.push({
      value: openDays === 7 ? "7/7" : `${openDays}`,
      label:
        openDays === 7
          ? "Ανοιχτά κάθε μέρα"
          : "Ημέρες λειτουργίας την εβδομάδα",
    });
  if (content.meta.city)
    stats.push({ value: content.meta.city, label: "Εξυπηρετούμε την περιοχή" });
  const shown = stats.slice(0, 4);
  if (shown.length < 2) return null;
  return (
    <section
      aria-label="Με μια ματιά"
      className="border-y border-[var(--demo-border)]"
    >
      <Container>
        <dl className={`grid grid-cols-2 ${STAT_COLS[shown.length] ?? ""}`}>
          {shown.map((s, i) => (
            <div
              key={s.label}
              className={`py-8 @3xl:py-10 ${i % 2 === 1 ? "pl-6" : ""} ${i > 0 ? "@4xl:border-l @4xl:border-[var(--demo-border)] @4xl:pl-10" : ""}`}
            >
              <dt className="sr-only">{s.label}</dt>
              <dd>
                <span
                  className="block truncate text-[30px] font-semibold leading-none tracking-[-0.03em] @3xl:text-[44px]"
                  style={heading}
                >
                  {s.value}
                </span>
                <span className="mt-2 block text-sm text-[var(--demo-muted)]">
                  {s.label}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Ενότητες                                                                    */
/* -------------------------------------------------------------------------- */

function Highlights({ content }: { content: DemoContentJSON }) {
  return (
    <section
      id="highlights"
      className="demo-reveal scroll-mt-24 py-20 @3xl:py-28"
    >
      <Container>
        <div className="mb-14 max-w-3xl">
          <Eyebrow>Γιατί εμάς</Eyebrow>
          <SectionTitle>{content.highlights.title}</SectionTitle>
        </div>
        <div
          className={`grid gap-px overflow-hidden ${radius} border border-[var(--demo-border)] bg-[var(--demo-border)] @3xl:grid-cols-3`}
        >
          {content.highlights.items.map((h, i) => (
            <article
              key={`${h.title}-${i}`}
              className="flex flex-col bg-[var(--demo-bg)] p-7 @3xl:p-9"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold tabular-nums text-[var(--demo-accent)]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="text-[var(--demo-muted)]">
                  <DemoIconGlyph name={h.icon} size={22} />
                </span>
              </div>
              <h3
                className="mt-10 text-[24px] font-semibold leading-tight tracking-tight"
                style={heading}
              >
                {h.title}
              </h3>
              <p className="mt-3 leading-relaxed text-[var(--demo-muted)]">
                {h.description}
              </p>
              {h.evidence ? (
                <blockquote className="mt-auto pt-7 text-[15px] leading-relaxed">
                  <span className="block border-t border-[var(--demo-border)] pt-5 italic">
                    «{h.evidence.quote}»
                  </span>
                  <span className="mt-2 block text-sm not-italic text-[var(--demo-muted)]">
                    {h.evidence.author}, στο Google
                  </span>
                </blockquote>
              ) : null}
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}

function Services({
  content,
  primary,
  slug,
  photo,
}: {
  content: DemoContentJSON;
  primary: ResolvedCta;
  slug: string | null;
  photo: string | null;
}) {
  const process = content.process;
  return (
    <section
      id="services"
      className="scroll-mt-24 bg-[var(--demo-surface)] py-20 @3xl:py-28"
    >
      <Container className="grid gap-12 @4xl:grid-cols-[0.9fr_1.1fr] @4xl:gap-20">
        <div className="@4xl:sticky @4xl:top-28 @4xl:self-start">
          <Eyebrow>Υπηρεσίες</Eyebrow>
          <SectionTitle>{content.services.title}</SectionTitle>
          {content.services.intro ? (
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-[var(--demo-muted)]">
              {content.services.intro}
            </p>
          ) : null}
          <div className="mt-8">
            <CtaButton cta={primary} slug={slug} />
          </div>
          {photo ? (
            <img
              src={photo}
              alt=""
              loading="lazy"
              className={`mt-10 hidden aspect-[4/3] w-full ${radius} object-cover @4xl:block`}
            />
          ) : null}
        </div>
        <ol className="demo-reveal divide-y divide-[var(--demo-border)] border-y border-[var(--demo-border)]">
          {content.services.items.map((s, i) => (
            <li
              key={`${s.name}-${i}`}
              className="group grid grid-cols-[auto_1fr] gap-x-6 py-7"
            >
              <span className="pt-1.5 text-sm font-semibold tabular-nums text-[var(--demo-accent)]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3
                  className="text-[22px] font-semibold leading-tight tracking-tight transition-colors group-hover:text-[var(--demo-accent)] @3xl:text-[26px]"
                  style={heading}
                >
                  {s.name}
                </h3>
                {s.description ? (
                  <p className="mt-2 max-w-xl leading-relaxed text-[var(--demo-muted)]">
                    {s.description}
                  </p>
                ) : null}
                {s.priceHint ? (
                  <p className="mt-3 text-sm font-semibold text-[var(--demo-accent)]">
                    {s.priceHint}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </Container>

      {process && process.steps.length >= 2 ? (
        <Container className="mt-24">
          <SectionTitle className="mb-10 !text-[30px] @3xl:!text-[40px]">
            {process.title}
          </SectionTitle>
          <ol
            className={`demo-reveal grid gap-4 @3xl:grid-cols-2 ${process.steps.length === 4 ? "@5xl:grid-cols-4" : "@5xl:grid-cols-3"}`}
          >
            {process.steps.map((st, i) => (
              <li
                key={`${st.title}-${i}`}
                className={`${radius} border border-[var(--demo-border)] bg-[var(--demo-bg)] p-7`}
              >
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--demo-accent)] text-sm font-bold text-[var(--demo-on-accent)]"
                  aria-hidden
                >
                  {i + 1}
                </span>
                <h3
                  className="mt-6 text-xl font-semibold tracking-tight"
                  style={heading}
                >
                  {st.title}
                </h3>
                <p className="mt-2 leading-relaxed text-[var(--demo-muted)]">
                  {st.description}
                </p>
              </li>
            ))}
          </ol>
        </Container>
      ) : null}
    </section>
  );
}

function About({ content }: { content: DemoContentJSON }) {
  const image = content.about.imageUrl;
  const second =
    content.gallery.images.find(
      (g) => g.url !== image && g.url !== content.hero.imageUrl,
    )?.url ?? null;
  const [lead, ...rest] = content.about.paragraphs;
  return (
    <section id="about" className="demo-reveal scroll-mt-24 py-20 @3xl:py-28">
      <Container
        className={`grid items-center gap-14 ${image ? "@4xl:grid-cols-2" : ""}`}
      >
        {image ? (
          <div className="relative pb-10 pr-10">
            <img
              src={image}
              alt=""
              loading="lazy"
              className={`aspect-[4/5] w-full ${radius} object-cover`}
            />
            {second ? (
              <img
                src={second}
                alt=""
                loading="lazy"
                className={`absolute bottom-0 right-0 aspect-square w-[45%] ${radius} border-[6px] border-[var(--demo-bg)] object-cover shadow-xl`}
              />
            ) : null}
          </div>
        ) : null}
        <div className={image ? "" : "max-w-3xl"}>
          <Eyebrow>Σχετικά</Eyebrow>
          <SectionTitle>{content.about.title}</SectionTitle>
          {lead ? (
            <p
              className="mt-7 text-[21px] leading-relaxed tracking-tight"
              style={heading}
            >
              {lead}
            </p>
          ) : null}
          <div className="mt-5 space-y-4 text-[17px] leading-relaxed text-[var(--demo-muted)]">
            {rest.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

function Reviews({ content }: { content: DemoContentJSON }) {
  const agg = content.reviews.aggregate;
  const mapsUrl = content.contact.mapsUrl;
  return (
    <section
      id="reviews"
      className="demo-reveal scroll-mt-24 bg-[var(--demo-surface)] py-20 @3xl:py-28"
    >
      <Container>
        <div className="mb-12 grid items-end gap-8 @4xl:grid-cols-[1fr_auto]">
          <div className="max-w-2xl">
            <Eyebrow>Κριτικές</Eyebrow>
            <SectionTitle>{content.reviews.title}</SectionTitle>
          </div>
          {agg ? (
            <div
              className={`flex items-center gap-5 ${radius} border border-[var(--demo-border)] bg-[var(--demo-bg)] px-6 py-5`}
            >
              <span
                className="text-[56px] font-semibold leading-none tracking-[-0.04em] tabular-nums"
                style={heading}
              >
                {formatRatingEl(agg.rating)}
              </span>
              <div>
                <Stars rating={agg.rating} size={18} />
                <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--demo-muted)]">
                  <GoogleGlyph size={14} /> {pluralizeReviews(agg.count)} στο{" "}
                  {agg.sourceLabel}
                </p>
              </div>
            </div>
          ) : null}
        </div>
        <div className="columns-1 gap-5 @3xl:columns-2 @5xl:columns-3">
          {content.reviews.items.map((r, i) => (
            <figure
              key={`${r.author}-${i}`}
              className={`mb-5 break-inside-avoid ${radius} border border-[var(--demo-border)] bg-[var(--demo-bg)] p-6`}
            >
              <figcaption className="flex items-center gap-3">
                <Avatar name={r.author} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {r.author}
                  </span>
                  {r.relativeTime ? (
                    <span className="block text-[13px] text-[var(--demo-muted)]">
                      {r.relativeTime}
                    </span>
                  ) : null}
                </span>
                <GoogleGlyph size={18} />
              </figcaption>
              <div className="mt-4">
                <Stars rating={r.rating} size={15} />
              </div>
              <blockquote className="mt-3 leading-relaxed">{r.text}</blockquote>
            </figure>
          ))}
        </div>
        {mapsUrl ? (
          <p className="mt-6 text-sm text-[var(--demo-muted)]">
            Κριτικές από το Google.{" "}
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--demo-text)] underline underline-offset-4 hover:text-[var(--demo-accent)]"
            >
              Δείτε όλες τις κριτικές →
            </a>
          </p>
        ) : null}
      </Container>
    </section>
  );
}

function Gallery({ content }: { content: DemoContentJSON }) {
  const all = content.gallery.images;
  // Bento χωρίς «ορφανά» κελιά: 5 (1 μεγάλη + 4) ή 9 (5 + σειρά 4), αλλιώς ίσες στήλες.
  const bento = all.length >= 5;
  const images = bento
    ? all.slice(0, all.length >= 9 ? 9 : 5)
    : all.slice(0, 4);
  const flatCols =
    images.length === 2
      ? "grid-cols-2"
      : images.length === 3
        ? "grid-cols-3"
        : "grid-cols-2 @3xl:grid-cols-4";
  return (
    <section id="gallery" className="demo-reveal scroll-mt-24 py-20 @3xl:py-28">
      <Container>
        <div className="mb-12 max-w-2xl">
          <Eyebrow>Φωτογραφίες</Eyebrow>
          <SectionTitle>{content.gallery.title}</SectionTitle>
        </div>
        <div
          className={`grid gap-3 @3xl:gap-4 ${bento ? "grid-cols-2 @3xl:grid-cols-4" : flatCols}`}
        >
          {images.map((img, i) => (
            <div
              key={`${img.url}-${i}`}
              className={`group overflow-hidden ${radius} ${
                bento
                  ? i === 0
                    ? "col-span-2 row-span-2 aspect-square @3xl:aspect-auto"
                    : "aspect-square"
                  : "aspect-[4/5]"
              }`}
            >
              <img
                src={img.url}
                alt={img.alt}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

function Faq({ content }: { content: DemoContentJSON }) {
  return (
    <section id="faq" className="demo-reveal scroll-mt-24 py-20 @3xl:py-28">
      <Container className="grid gap-12 @4xl:grid-cols-[0.8fr_1.2fr]">
        <div>
          <Eyebrow>FAQ</Eyebrow>
          <SectionTitle>{content.faq.title}</SectionTitle>
        </div>
        <div className="divide-y divide-[var(--demo-border)] border-y border-[var(--demo-border)]">
          {content.faq.items.map((f, i) => (
            <details
              key={`${f.question}-${i}`}
              className="group py-6"
              open={i === 0}
            >
              <summary
                className="flex cursor-pointer list-none items-center justify-between gap-6 text-[19px] font-semibold tracking-tight"
                style={heading}
              >
                {f.question}
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--demo-border)] text-lg leading-none transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-2xl leading-relaxed text-[var(--demo-muted)]">
                {f.answer}
              </p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

function mapEmbedUrl(content: DemoContentJSON): string | null {
  const c = content.contact;
  const q =
    c.lat != null && c.lng != null
      ? `${c.lat},${c.lng}`
      : c.address
        ? [content.meta.businessName, c.address].join(", ")
        : null;
  return q
    ? `https://www.google.com/maps?q=${encodeURIComponent(q)}&z=16&hl=el&output=embed`
    : null;
}

function HoursAndMap({
  content,
  slug,
}: {
  content: DemoContentJSON;
  slug: string | null;
}) {
  const c = content.contact;
  const directions = resolveCta(
    { label: "Οδηγίες χάρτη", action: "directions" },
    content,
  );
  const map = mapEmbedUrl(content);
  return (
    <section
      id="visit"
      className="demo-reveal scroll-mt-24 bg-[var(--demo-surface)] py-20 @3xl:py-28"
    >
      <span id="hours" className="block scroll-mt-24" aria-hidden />
      <Container className="grid gap-10 @4xl:grid-cols-[1fr_1.2fr]">
        <div>
          <Eyebrow>Επισκεφθείτε μας</Eyebrow>
          <SectionTitle>{content.hours.title}</SectionTitle>
          {content.hours.days.length ? (
            <div
              className={`mt-8 ${radius} border border-[var(--demo-border)] bg-[var(--demo-bg)] px-6 py-2`}
            >
              <HoursList days={content.hours.days} />
            </div>
          ) : null}
          {content.hours.note ? (
            <p className="mt-4 text-sm text-[var(--demo-muted)]">
              {content.hours.note}
            </p>
          ) : null}
          {c.address ? (
            <p className="mt-8 flex items-start gap-3 text-[17px]">
              <span className="mt-0.5 text-[var(--demo-accent)]">
                <DemoIconGlyph name="map-pin" size={20} />
              </span>
              {c.address}
            </p>
          ) : null}
          <div className="mt-6">
            <CtaButton
              cta={directions}
              slug={slug}
              variant="outline"
              size="md"
              icon={<DemoIconGlyph name="map-pin" size={16} />}
            />
          </div>
        </div>
        {map ? (
          <div
            className={`min-h-[360px] overflow-hidden ${radius} border border-[var(--demo-border)] bg-[var(--demo-bg)]`}
          >
            <iframe
              title={`Χάρτης — ${content.meta.businessName}`}
              src={map}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-full min-h-[360px] w-full border-0"
            />
          </div>
        ) : null}
      </Container>
    </section>
  );
}

function Contact({
  content,
  primary,
  slug,
  photo,
}: {
  content: DemoContentJSON;
  primary: ResolvedCta;
  slug: string | null;
  photo: string | null;
}) {
  const c = content.contact;
  const whatsapp = c.whatsappE164
    ? resolveCta({ label: "WhatsApp", action: "whatsapp" }, content)
    : null;
  const call =
    c.phoneE164 && c.phone && primary.event !== "cta_call"
      ? resolveCta({ label: c.phone, action: "call" }, content)
      : null;
  return (
    <section id="contact" className="scroll-mt-24 py-16 @3xl:py-24">
      <Container>
        <div className="relative isolate overflow-hidden rounded-[calc(var(--demo-radius)*1.6)] bg-neutral-950 px-7 py-16 text-white @3xl:px-16 @3xl:py-24">
          {photo ? (
            <img
              src={photo}
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30"
            />
          ) : null}
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(80%_120%_at_0%_100%,color-mix(in_srgb,var(--demo-accent)_45%,transparent),transparent_60%)]" />
          <div className="max-w-2xl">
            <Eyebrow className="!text-white/80">{c.title}</Eyebrow>
            <h2
              className="text-[36px] font-semibold leading-[1.02] tracking-[-0.03em] text-balance @3xl:text-[60px]"
              style={heading}
            >
              {c.ctaTitle}
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-white/80">
              {c.ctaText}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <CtaButton cta={primary} slug={slug} />
              {call ? (
                <CtaButton
                  cta={call}
                  slug={slug}
                  variant="ghostLight"
                  icon={<DemoIconGlyph name="phone" size={16} />}
                />
              ) : null}
              {whatsapp && primary.event !== "cta_whatsapp" ? (
                <CtaButton
                  cta={whatsapp}
                  slug={slug}
                  variant="ghostLight"
                  icon={<WhatsAppGlyph size={16} />}
                />
              ) : null}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

function Footer({
  content,
  slug,
}: {
  content: DemoContentJSON;
  slug: string | null;
}) {
  const c = content.contact;
  return (
    <footer className="border-t border-[var(--demo-border)] pb-10 pt-16">
      <Container>
        <div className="grid gap-10 @3xl:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <Monogram name={content.meta.businessName} size={44} />
              <p
                className="text-xl font-semibold tracking-tight"
                style={heading}
              >
                {displayName(content.meta.businessName)}
              </p>
            </div>
            <p className="mt-4 max-w-sm text-[var(--demo-muted)]">
              {content.footer.tagline}
            </p>
          </div>
          <div className="space-y-2 text-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--demo-muted)]">
              Επικοινωνία
            </p>
            {c.phone && c.phoneE164 ? (
              <TrackedLink
                href={`tel:${c.phoneE164}`}
                slug={slug}
                event="cta_call"
                className="block hover:text-[var(--demo-accent)]"
              >
                {c.phone}
              </TrackedLink>
            ) : null}
            {c.email ? (
              <TrackedLink
                href={`mailto:${c.email}`}
                slug={slug}
                event="cta_email"
                className="block hover:text-[var(--demo-accent)]"
              >
                {c.email}
              </TrackedLink>
            ) : null}
            {c.address ? (
              <p className="text-[var(--demo-muted)]">{c.address}</p>
            ) : null}
            {c.socialLinks.length ? (
              <div className="flex flex-wrap gap-2 pt-2">
                {c.socialLinks.map((s) => (
                  <a
                    key={s.url}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-[var(--demo-border)] px-3 py-1 text-xs capitalize hover:border-[var(--demo-text)]"
                  >
                    {s.platform === "google_maps" ? "Google Maps" : s.platform}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
          <div className="text-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--demo-muted)]">
              Ωράριο
            </p>
            {content.hours.days.length ? (
              <ul className="space-y-1.5">
                {content.hours.days.map((d) => (
                  <li key={d.isoDay} className="flex justify-between gap-4">
                    <span className="text-[var(--demo-muted)]">{d.label}</span>
                    <span className="tabular-nums">
                      {d.isOpen
                        ? d.ranges.map((r) => `${r.open}–${r.close}`).join(", ")
                        : "Κλειστά"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[var(--demo-muted)]">
                {content.hours.note ?? "Επικοινωνήστε μαζί μας για το ωράριο."}
              </p>
            )}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-[var(--demo-border)] pt-8 @3xl:flex-row @3xl:items-center @3xl:justify-between">
          <p className="max-w-2xl text-xs leading-relaxed text-[var(--demo-muted)]">
            {content.footer.demoNotice}
          </p>
          <ChangeRequestDialog
            slug={slug}
            businessName={content.meta.businessName}
            triggerClassName="inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--demo-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--demo-accent)] hover:bg-[color-mix(in_srgb,var(--demo-accent)_10%,transparent)]"
          />
        </div>
      </Container>
    </footer>
  );
}
