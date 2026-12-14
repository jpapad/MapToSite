import type { CSSProperties, ReactNode } from "react";

import {
  type DemoContentJSON,
  type DemoSectionKey,
  formatRatingEl,
  pluralizeReviews,
} from "@/types/domain";

import { ChangeRequestDialog } from "./change-request-dialog";
import { DemoIconGlyph } from "./icons";
import { demoStyleVars, resolveCta, type ResolvedCta } from "./theme";
import { TrackedLink } from "./tracking";

/**
 * Modular template για τις σελίδες demo.
 * - Ίδιο component για δημόσια σελίδα (/d/[slug]) και live preview στο Studio.
 * - Responsive με container queries (@container), ώστε το mobile preview να είναι ακριβές.
 * - Ο σχεδιασμός του hero διαφέρει ανά preset κλάδου.
 */
export function DemoRenderer({ content, slug }: { content: DemoContentJSON; slug: string | null }) {
  const vars = demoStyleVars(content);
  const primary = resolveCta(content.hero.primaryCta, content);
  const secondary = content.hero.secondaryCta ? resolveCta(content.hero.secondaryCta, content) : null;
  const enabled = (key: DemoSectionKey) => content.sections.enabled[key] !== false;

  const sections: Record<DemoSectionKey, ReactNode> = {
    hero: <Hero content={content} primary={primary} secondary={secondary} slug={slug} />,
    highlights: content.highlights.items.length ? <Highlights content={content} /> : null,
    services: content.services.items.length ? <Services content={content} /> : null,
    about: content.about.paragraphs.length ? <About content={content} /> : null,
    reviews: content.reviews.items.length ? <Reviews content={content} /> : null,
    gallery: content.gallery.images.length ? <Gallery content={content} /> : null,
    faq: content.faq.items.length ? <Faq content={content} /> : null,
    hours: content.hours.days.length || content.hours.note ? <Hours content={content} /> : null,
    contact: <Contact content={content} primary={primary} slug={slug} />,
  };

  const callCta = content.contact.phoneE164 ? resolveCta({ label: "Κλήση", action: "call" }, content) : null;
  const chatCta = content.contact.whatsappE164 ? resolveCta({ label: "WhatsApp", action: "whatsapp" }, content) : null;

  return (
    <div
      className="demo-root @container relative min-h-full bg-[var(--demo-bg)] text-[var(--demo-text)] antialiased"
      data-surface={content.theme.surfaceMode}
      data-preset={content.meta.presetKey}
      style={{ ...vars, fontFamily: "var(--demo-font-body)" }}
    >
      <SiteHeader content={content} primary={primary} slug={slug} />
      <main>
        {content.sections.order.map((key) =>
          enabled(key) && sections[key] ? <div key={key}>{sections[key]}</div> : null,
        )}
      </main>
      <Footer content={content} slug={slug} />

      {/* Sticky κουμπιά επικοινωνίας για κινητά */}
      {callCta || chatCta ? (
        <div className="sticky bottom-0 z-30 flex gap-2 border-t border-[var(--demo-border)] bg-[var(--demo-surface)]/95 p-3 backdrop-blur @3xl:hidden">
          {callCta ? (
            <TrackedLink
              href={callCta.href}
              slug={slug}
              event={callCta.event}
              className="flex flex-1 items-center justify-center gap-2 rounded-[calc(var(--demo-radius)*0.7)] bg-[var(--demo-accent)] py-3 text-[15px] font-semibold text-[var(--demo-on-accent)]"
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
              className="flex flex-1 items-center justify-center gap-2 rounded-[calc(var(--demo-radius)*0.7)] border border-[var(--demo-border)] py-3 text-[15px] font-semibold"
            >
              WhatsApp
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

function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 @3xl:px-8 ${className}`}>{children}</div>;
}

function SectionShell({
  id,
  eyebrow,
  title,
  intro,
  children,
  tinted,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  intro?: string;
  children: ReactNode;
  tinted?: boolean;
}) {
  return (
    <section id={id} className={`scroll-mt-20 py-16 @3xl:py-24 ${tinted ? "bg-[var(--demo-surface)]" : ""}`}>
      <Container>
        <div className="mb-10 max-w-2xl">
          {eyebrow ? (
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--demo-accent)]">{eyebrow}</p>
          ) : null}
          <h2 className="text-3xl font-semibold leading-tight tracking-tight @3xl:text-4xl" style={heading}>
            {title}
          </h2>
          {intro ? <p className="mt-4 text-[17px] leading-relaxed text-[var(--demo-muted)]">{intro}</p> : null}
        </div>
        {children}
      </Container>
    </section>
  );
}

function CtaButton({ cta, slug, variant = "solid", size = "lg" }: { cta: ResolvedCta; slug: string | null; variant?: "solid" | "outline" | "light"; size?: "md" | "lg" }) {
  const base = `inline-flex items-center justify-center gap-2 rounded-[calc(var(--demo-radius)*0.7)] font-semibold transition-transform active:scale-[0.98] ${
    size === "lg" ? "px-6 py-3.5 text-base" : "px-4 py-2.5 text-sm"
  }`;
  const styles = {
    solid: "bg-[var(--demo-accent)] text-[var(--demo-on-accent)] hover:brightness-105",
    outline: "border border-current/25 hover:bg-[color-mix(in_srgb,var(--demo-text)_6%,transparent)]",
    light: "bg-white/95 text-neutral-900 hover:bg-white",
  };
  return (
    <TrackedLink href={cta.href} slug={slug} event={cta.event} external={cta.external} className={`${base} ${styles[variant]}`}>
      {cta.label}
    </TrackedLink>
  );
}

function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  const full = Math.round(rating);
  return (
    <span className="inline-flex text-[var(--demo-accent)]" aria-label={`${formatRatingEl(rating)} στα 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" fill={i < full ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.5} aria-hidden>
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </svg>
      ))}
    </span>
  );
}

function RatingBadge({ content, tone = "default" }: { content: DemoContentJSON; tone?: "default" | "onImage" }) {
  const badge = content.hero.badge;
  if (!badge) return null;
  return (
    <div
      className={`inline-flex items-center gap-3 rounded-full px-4 py-2 text-sm ${
        tone === "onImage" ? "bg-black/40 text-white backdrop-blur" : "border border-[var(--demo-border)] bg-[var(--demo-surface)]"
      }`}
    >
      <Stars rating={badge.rating} size={14} />
      <span className="font-semibold">{formatRatingEl(badge.rating)}</span>
      <span className={tone === "onImage" ? "text-white/75" : "text-[var(--demo-muted)]"}>· {pluralizeReviews(badge.reviewCount)} στο Google</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Header                                                                      */
/* -------------------------------------------------------------------------- */

function SiteHeader({ content, primary, slug }: { content: DemoContentJSON; primary: ResolvedCta; slug: string | null }) {
  const links: Array<[DemoSectionKey, string, string]> = [
    ["services", "#services", content.services.title],
    ["reviews", "#reviews", "Κριτικές"],
    ["hours", "#hours", "Ωράριο"],
    ["contact", "#contact", "Επικοινωνία"],
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--demo-border)] bg-[color-mix(in_srgb,var(--demo-bg)_88%,transparent)] backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-4">
        <a href="#top" className="truncate text-lg font-semibold tracking-tight" style={heading}>
          {content.meta.businessName}
        </a>
        <nav className="hidden items-center gap-6 text-sm text-[var(--demo-muted)] @4xl:flex">
          {links
            .filter(([key]) => content.sections.enabled[key] !== false)
            .map(([key, href, label]) => (
              <a key={key} href={href} className="hover:text-[var(--demo-text)]">
                {label}
              </a>
            ))}
        </nav>
        <div className="hidden @3xl:block">
          <CtaButton cta={primary} slug={slug} size="md" />
        </div>
      </Container>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* Hero — παραλλαγές ανά preset                                                */
/* -------------------------------------------------------------------------- */

function Hero({ content, primary, secondary, slug }: { content: DemoContentJSON; primary: ResolvedCta; secondary: ResolvedCta | null; slug: string | null }) {
  const { hero } = content;
  const image = hero.imageUrl;

  switch (content.meta.presetKey) {
    case "hospitality_food":
      // Immersive: φωτογραφία σε όλο το πλάτος με σκοτεινό overlay
      return (
        <section id="top" className="relative isolate overflow-hidden">
          {image ? (
            <img src={image} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_30%_20%,var(--demo-accent),#2b1a12_70%)]" />
          )}
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/45 to-black/25" />
          <Container className="flex min-h-[78vh] flex-col justify-end py-16 text-white @3xl:min-h-[640px] @3xl:py-24">
            <p className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-white/80">{hero.eyebrow}</p>
            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight @3xl:text-6xl" style={heading}>
              {hero.title}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/85">{hero.subtitle}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <CtaButton cta={primary} slug={slug} />
              {secondary ? <CtaButton cta={secondary} slug={slug} variant="light" /> : null}
            </div>
            <div className="mt-8">
              <RatingBadge content={content} tone="onImage" />
            </div>
          </Container>
        </section>
      );

    case "health_wellness":
      // Soft: κεντραρισμένο κείμενο, εικόνα σε στρογγυλεμένη κάρτα
      return (
        <section id="top" className="relative overflow-hidden pb-16 pt-14 @3xl:pb-24 @3xl:pt-20">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[420px] bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--demo-accent)_22%,transparent),transparent_70%)]" />
          <Container className="relative text-center">
            <p className="mb-4 text-sm font-medium text-[var(--demo-accent)]">{hero.eyebrow}</p>
            <h1 className="mx-auto max-w-3xl text-4xl font-semibold leading-[1.1] tracking-tight @3xl:text-[56px]" style={heading}>
              {hero.title}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-[var(--demo-muted)]">{hero.subtitle}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <CtaButton cta={primary} slug={slug} />
              {secondary ? <CtaButton cta={secondary} slug={slug} variant="outline" /> : null}
            </div>
            <div className="mt-6 flex justify-center">
              <RatingBadge content={content} />
            </div>
            {image ? (
              <div className="mx-auto mt-12 max-w-4xl overflow-hidden rounded-[calc(var(--demo-radius)*1.4)] border border-[var(--demo-border)] shadow-xl">
                <img src={image} alt={content.meta.businessName} className="aspect-[16/8] w-full object-cover" />
              </div>
            ) : null}
          </Container>
        </section>
      );

    case "automotive_technical":
      // Bold: έντονη τυπογραφία, εικόνα με accent λωρίδα
      return (
        <section id="top" className="relative overflow-hidden border-b border-[var(--demo-border)]">
          <Container className="grid items-center gap-10 py-14 @3xl:grid-cols-[1.15fr_1fr] @3xl:py-24">
            <div>
              <p className="mb-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[var(--demo-accent)]">
                <span className="h-0.5 w-8 bg-[var(--demo-accent)]" />
                {hero.eyebrow}
              </p>
              <h1 className="text-4xl font-extrabold uppercase leading-[1.02] tracking-tight @3xl:text-[58px]" style={heading}>
                {hero.title}
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-[var(--demo-muted)]">{hero.subtitle}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <CtaButton cta={primary} slug={slug} />
                {secondary ? <CtaButton cta={secondary} slug={slug} variant="outline" /> : null}
              </div>
              <div className="mt-8">
                <RatingBadge content={content} />
              </div>
            </div>
            <div className="relative">
              <div className="absolute -right-4 -top-4 h-full w-full rounded-[var(--demo-radius)] bg-[var(--demo-accent)]" aria-hidden />
              {image ? (
                <img src={image} alt={content.meta.businessName} className="relative aspect-[4/3] w-full rounded-[var(--demo-radius)] object-cover" />
              ) : (
                <div className="relative flex aspect-[4/3] w-full items-center justify-center rounded-[var(--demo-radius)] bg-[var(--demo-surface)] text-[var(--demo-accent)]">
                  <DemoIconGlyph name="car" size={96} />
                </div>
              )}
            </div>
          </Container>
        </section>
      );

    default:
      // Split: καθαρό editorial layout
      return (
        <section id="top" className="border-b border-[var(--demo-border)]">
          <Container className="grid items-center gap-10 py-14 @3xl:grid-cols-2 @3xl:py-24">
            <div>
              <p className="mb-4 text-sm font-medium text-[var(--demo-accent)]">{hero.eyebrow}</p>
              <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight @3xl:text-[52px]" style={heading}>
                {hero.title}
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-[var(--demo-muted)]">{hero.subtitle}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <CtaButton cta={primary} slug={slug} />
                {secondary ? <CtaButton cta={secondary} slug={slug} variant="outline" /> : null}
              </div>
              <div className="mt-8">
                <RatingBadge content={content} />
              </div>
            </div>
            {image ? (
              <img src={image} alt={content.meta.businessName} className="aspect-[5/4] w-full rounded-[var(--demo-radius)] object-cover" />
            ) : (
              <div className="flex aspect-[5/4] w-full items-center justify-center rounded-[var(--demo-radius)] bg-[color-mix(in_srgb,var(--demo-accent)_12%,var(--demo-surface))] text-[var(--demo-accent)]">
                <DemoIconGlyph name="briefcase" size={88} />
              </div>
            )}
          </Container>
        </section>
      );
  }
}

/* -------------------------------------------------------------------------- */
/* Sections                                                                    */
/* -------------------------------------------------------------------------- */

function Highlights({ content }: { content: DemoContentJSON }) {
  return (
    <SectionShell id="highlights" eyebrow="Γιατί εμάς" title={content.highlights.title}>
      <div className="grid gap-5 @3xl:grid-cols-3">
        {content.highlights.items.map((h, i) => (
          <article key={`${h.title}-${i}`} className="flex flex-col rounded-[var(--demo-radius)] border border-[var(--demo-border)] bg-[var(--demo-surface)] p-6">
            <span className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-[calc(var(--demo-radius)*0.7)] bg-[color-mix(in_srgb,var(--demo-accent)_16%,transparent)] text-[var(--demo-accent)]">
              <DemoIconGlyph name={h.icon} size={22} />
            </span>
            <h3 className="text-xl font-semibold" style={heading}>
              {h.title}
            </h3>
            <p className="mt-2 leading-relaxed text-[var(--demo-muted)]">{h.description}</p>
            {h.evidence ? (
              <blockquote className="mt-5 border-l-2 border-[var(--demo-accent)] pl-3 text-sm italic leading-relaxed text-[var(--demo-muted)]">
                «{h.evidence.quote}»<span className="mt-1 block not-italic opacity-80">— {h.evidence.author}</span>
              </blockquote>
            ) : null}
          </article>
        ))}
      </div>
    </SectionShell>
  );
}

function Services({ content }: { content: DemoContentJSON }) {
  return (
    <SectionShell id="services" eyebrow="Υπηρεσίες" title={content.services.title} intro={content.services.intro} tinted>
      <div className="grid gap-px overflow-hidden rounded-[var(--demo-radius)] border border-[var(--demo-border)] bg-[var(--demo-border)] @2xl:grid-cols-2 @4xl:grid-cols-3">
        {content.services.items.map((s, i) => (
          <article key={`${s.name}-${i}`} className="bg-[var(--demo-bg)] p-6">
            <div className="flex items-start gap-4">
              <span className="mt-0.5 text-[var(--demo-accent)]">
                <DemoIconGlyph name={s.icon ?? "check"} size={22} />
              </span>
              <div>
                <h3 className="text-lg font-semibold" style={heading}>
                  {s.name}
                </h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--demo-muted)]">{s.description}</p>
                {s.priceHint ? <p className="mt-3 text-sm font-semibold text-[var(--demo-accent)]">{s.priceHint}</p> : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </SectionShell>
  );
}

function About({ content }: { content: DemoContentJSON }) {
  const image = content.about.imageUrl;
  return (
    <section id="about" className="scroll-mt-20 py-16 @3xl:py-24">
      <Container className={`grid items-center gap-10 ${image ? "@3xl:grid-cols-2" : ""}`}>
        {image ? <img src={image} alt="" className="aspect-[4/3] w-full rounded-[var(--demo-radius)] object-cover" /> : null}
        <div className={image ? "" : "max-w-3xl"}>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--demo-accent)]">Σχετικά</p>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight @3xl:text-4xl" style={heading}>
            {content.about.title}
          </h2>
          <div className="mt-6 space-y-4 text-[17px] leading-relaxed text-[var(--demo-muted)]">
            {content.about.paragraphs.map((p, i) => (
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
  return (
    <SectionShell id="reviews" eyebrow="Κριτικές" title={content.reviews.title} tinted>
      {agg ? (
        <div className="mb-8 flex flex-wrap items-center gap-4">
          <span className="text-5xl font-semibold tabular-nums" style={heading}>
            {formatRatingEl(agg.rating)}
          </span>
          <div>
            <Stars rating={agg.rating} size={18} />
            <p className="text-sm text-[var(--demo-muted)]">
              {pluralizeReviews(agg.count)} στο {agg.sourceLabel}
            </p>
          </div>
        </div>
      ) : null}
      <div className="grid gap-5 @2xl:grid-cols-2 @4xl:grid-cols-3">
        {content.reviews.items.map((r, i) => (
          <figure key={`${r.author}-${i}`} className="flex flex-col rounded-[var(--demo-radius)] border border-[var(--demo-border)] bg-[var(--demo-bg)] p-6">
            <Stars rating={r.rating} size={14} />
            <blockquote className="mt-4 flex-1 leading-relaxed">«{r.text}»</blockquote>
            <figcaption className="mt-5 flex items-center justify-between text-sm">
              <span className="font-semibold">{r.author}</span>
              {r.relativeTime ? <span className="text-[var(--demo-muted)]">{r.relativeTime}</span> : null}
            </figcaption>
          </figure>
        ))}
      </div>
    </SectionShell>
  );
}

function Gallery({ content }: { content: DemoContentJSON }) {
  const images = content.gallery.images;
  return (
    <SectionShell id="gallery" eyebrow="Φωτογραφίες" title={content.gallery.title}>
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-3">
        {images.map((img, i) => (
          <img
            key={`${img.url}-${i}`}
            src={img.url}
            alt={img.alt}
            loading="lazy"
            className={`h-full w-full rounded-[calc(var(--demo-radius)*0.8)] object-cover ${i === 0 && images.length > 2 ? "col-span-2 row-span-2 aspect-square @3xl:aspect-auto" : "aspect-square"}`}
          />
        ))}
      </div>
    </SectionShell>
  );
}

function Faq({ content }: { content: DemoContentJSON }) {
  return (
    <SectionShell id="faq" eyebrow="FAQ" title={content.faq.title}>
      <div className="max-w-3xl divide-y divide-[var(--demo-border)] border-y border-[var(--demo-border)]">
        {content.faq.items.map((f, i) => (
          <details key={`${f.question}-${i}`} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium" style={heading}>
              {f.question}
              <span className="text-2xl leading-none text-[var(--demo-accent)] transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 leading-relaxed text-[var(--demo-muted)]">{f.answer}</p>
          </details>
        ))}
      </div>
    </SectionShell>
  );
}

function Hours({ content }: { content: DemoContentJSON }) {
  return (
    <SectionShell id="hours" eyebrow="Ωράριο" title={content.hours.title} tinted>
      <div className="max-w-xl">
        {content.hours.days.length ? (
          <dl className="divide-y divide-[var(--demo-border)] overflow-hidden rounded-[var(--demo-radius)] border border-[var(--demo-border)] bg-[var(--demo-bg)]">
            {content.hours.days.map((d) => (
              <div key={d.isoDay} className="flex items-center justify-between px-5 py-3.5">
                <dt className="font-medium">{d.label}</dt>
                <dd className={`tabular-nums ${d.isOpen ? "" : "text-[var(--demo-muted)]"}`}>
                  {d.isOpen ? d.ranges.map((r) => `${r.open} – ${r.close === "23:59" || r.close === "24:00" ? "24:00" : r.close}`).join(", ") : "Κλειστά"}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {content.hours.note ? <p className="mt-4 text-sm text-[var(--demo-muted)]">{content.hours.note}</p> : null}
      </div>
    </SectionShell>
  );
}

function Contact({ content, primary, slug }: { content: DemoContentJSON; primary: ResolvedCta; slug: string | null }) {
  const c = content.contact;
  const directions = resolveCta({ label: "Οδηγίες", action: "directions" }, content);
  const whatsapp = c.whatsappE164 ? resolveCta({ label: "WhatsApp", action: "whatsapp" }, content) : null;
  const rows: Array<{ icon: "phone" | "map-pin" | "briefcase"; label: string; value: ReactNode }> = [];
  if (c.phone && c.phoneE164) {
    rows.push({
      icon: "phone",
      label: "Τηλέφωνο",
      value: (
        <TrackedLink href={`tel:${c.phoneE164}`} slug={slug} event="cta_call" className="hover:underline">
          {c.phone}
        </TrackedLink>
      ),
    });
  }
  if (c.email) {
    rows.push({
      icon: "briefcase",
      label: "Email",
      value: (
        <TrackedLink href={`mailto:${c.email}`} slug={slug} event="cta_email" className="hover:underline">
          {c.email}
        </TrackedLink>
      ),
    });
  }
  if (c.address || c.city) {
    rows.push({
      icon: "map-pin",
      label: "Διεύθυνση",
      value: (
        <TrackedLink href={directions.href} slug={slug} event="cta_directions" external className="hover:underline">
          {c.address ?? c.city}
        </TrackedLink>
      ),
    });
  }

  return (
    <section id="contact" className="scroll-mt-20 py-16 @3xl:py-24">
      <Container>
        <div className="grid gap-10 overflow-hidden rounded-[calc(var(--demo-radius)*1.4)] bg-[var(--demo-text)] p-8 text-[var(--demo-bg)] @3xl:grid-cols-[1.2fr_1fr] @3xl:p-14">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--demo-accent)]">{content.contact.title}</p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight @3xl:text-[44px]" style={heading}>
              {c.ctaTitle}
            </h2>
            <p className="mt-4 max-w-lg text-[17px] leading-relaxed opacity-75">{c.ctaText}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <CtaButton cta={primary} slug={slug} />
              {whatsapp && primary.event !== "cta_whatsapp" ? (
                <TrackedLink
                  href={whatsapp.href}
                  slug={slug}
                  event={whatsapp.event}
                  external
                  className="inline-flex items-center justify-center rounded-[calc(var(--demo-radius)*0.7)] border border-current/30 px-6 py-3.5 font-semibold"
                >
                  WhatsApp
                </TrackedLink>
              ) : null}
            </div>
          </div>
          <dl className="space-y-5 self-center">
            {rows.map((row) => (
              <div key={row.label} className="flex gap-4">
                <span className="mt-0.5 text-[var(--demo-accent)]">
                  <DemoIconGlyph name={row.icon} size={20} />
                </span>
                <div>
                  <dt className="text-xs uppercase tracking-[0.14em] opacity-60">{row.label}</dt>
                  <dd className="mt-1 text-lg">{row.value}</dd>
                </div>
              </div>
            ))}
            {c.socialLinks.length ? (
              <div className="flex flex-wrap gap-2 pt-2">
                {c.socialLinks.map((s) => (
                  <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="rounded-full border border-current/25 px-3 py-1 text-sm capitalize opacity-80 hover:opacity-100">
                    {s.platform === "google_maps" ? "Google Maps" : s.platform}
                  </a>
                ))}
              </div>
            ) : null}
          </dl>
        </div>
      </Container>
    </section>
  );
}

function Footer({ content, slug }: { content: DemoContentJSON; slug: string | null }) {
  return (
    <footer className="border-t border-[var(--demo-border)] py-10">
      <Container className="space-y-6">
        <div className="flex flex-col gap-4 @3xl:flex-row @3xl:items-center @3xl:justify-between">
          <div>
            <p className="text-lg font-semibold" style={heading}>
              {content.meta.businessName}
            </p>
            <p className="text-sm text-[var(--demo-muted)]">{content.footer.tagline}</p>
          </div>
          <ChangeRequestDialog
            slug={slug}
            businessName={content.meta.businessName}
            triggerClassName="inline-flex items-center justify-center rounded-[calc(var(--demo-radius)*0.7)] border border-[var(--demo-accent)] px-5 py-3 text-sm font-semibold text-[var(--demo-accent)] hover:bg-[color-mix(in_srgb,var(--demo-accent)_10%,transparent)]"
          />
        </div>
        <p className="rounded-[calc(var(--demo-radius)*0.6)] bg-[var(--demo-surface)] px-4 py-3 text-xs leading-relaxed text-[var(--demo-muted)]">
          {content.footer.demoNotice}
        </p>
      </Container>
    </footer>
  );
}
