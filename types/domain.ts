/**
 * MapToSite Studio — Domain model
 *
 * Ένα σημείο αλήθειας για: enums & ελληνικά labels, κλαδικό κατάλογο,
 * ταξινόμηση website, βαθμολόγηση leads, deduplication, Zod schemas
 * (συμπεριλαμβανομένου του DemoContentJSON), τύπους γραμμών της βάσης,
 * outreach templates & interpolation, και βοηθητικά εσόδων (MRR).
 *
 * Κανόνας: identifiers στα αγγλικά, ό,τι βλέπει ο χρήστης στα ελληνικά.
 */

import { z } from "zod";

/* ========================================================================== */
/* 1. ENUMS & ΕΛΛΗΝΙΚΑ LABELS                                                 */
/* ========================================================================== */

export const WEBSITE_STATUSES = ["none", "social_only", "has_website"] as const;
export type WebsiteStatus = (typeof WEBSITE_STATUSES)[number];
export const WebsiteStatusSchema = z.enum(WEBSITE_STATUSES);
export const WEBSITE_STATUS_LABELS: Record<WebsiteStatus, string> = {
  none: "Χωρίς website",
  social_only: "Μόνο social / κατάλογοι",
  has_website: "Έχει website",
};

export const LEAD_STAGES = [
  "new_lead",
  "demo_ready",
  "contacted",
  "viewed_demo",
  "negotiating",
  "won",
  "lost",
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];
export const LeadStageSchema = z.enum(LEAD_STAGES);
export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  new_lead: "Νέο lead",
  demo_ready: "Demo έτοιμο",
  contacted: "Επικοινωνία έγινε",
  viewed_demo: "Είδε το demo",
  negotiating: "Σε συζήτηση",
  won: "Κερδήθηκε",
  lost: "Χάθηκε",
};
/** Ανοιχτά στάδια (για follow-ups / pipeline value). */
export const OPEN_LEAD_STAGES: readonly LeadStage[] = [
  "new_lead",
  "demo_ready",
  "contacted",
  "viewed_demo",
  "negotiating",
];

export const PRESET_KEYS = [
  "automotive_technical",
  "health_wellness",
  "hospitality_food",
  "local_services",
] as const;
export type PresetKey = (typeof PRESET_KEYS)[number];
export const PresetKeySchema = z.enum(PRESET_KEYS);
export const PRESET_LABELS: Record<PresetKey, string> = {
  automotive_technical: "Αυτοκίνητο & Τεχνικά",
  health_wellness: "Υγεία & Ευεξία",
  hospitality_food: "Εστίαση & Φιλοξενία",
  local_services: "Τοπικές Υπηρεσίες",
};

export const LEAD_PROVIDERS = ["mock", "places_api", "outscraper", "manual"] as const;
export type LeadProviderId = (typeof LEAD_PROVIDERS)[number];
export const LeadProviderIdSchema = z.enum(LEAD_PROVIDERS);

export const OUTREACH_CHANNELS = ["whatsapp", "viber", "email", "phone", "in_person", "other"] as const;
export type OutreachChannel = (typeof OUTREACH_CHANNELS)[number];
export const OutreachChannelSchema = z.enum(OUTREACH_CHANNELS);
export const OUTREACH_CHANNEL_LABELS: Record<OutreachChannel, string> = {
  whatsapp: "WhatsApp",
  viber: "Viber",
  email: "Email",
  phone: "Τηλέφωνο",
  in_person: "Αυτοπροσώπως",
  other: "Άλλο",
};

export const OUTREACH_OUTCOMES = [
  "sent",
  "no_answer",
  "replied",
  "interested",
  "not_interested",
  "callback",
] as const;
export type OutreachOutcome = (typeof OUTREACH_OUTCOMES)[number];
export const OutreachOutcomeSchema = z.enum(OUTREACH_OUTCOMES);
export const OUTREACH_OUTCOME_LABELS: Record<OutreachOutcome, string> = {
  sent: "Στάλθηκε",
  no_answer: "Δεν απάντησε",
  replied: "Απάντησε",
  interested: "Ενδιαφέρεται",
  not_interested: "Δεν ενδιαφέρεται",
  callback: "Να ξανακαλέσω",
};

export const CHANGE_REQUEST_TYPES = ["changes", "go_live", "question", "not_interested"] as const;
export type ChangeRequestType = (typeof CHANGE_REQUEST_TYPES)[number];
export const ChangeRequestTypeSchema = z.enum(CHANGE_REQUEST_TYPES);
export const CHANGE_REQUEST_TYPE_LABELS: Record<ChangeRequestType, string> = {
  changes: "Θέλω αλλαγές",
  go_live: "Θέλω να ανέβει η σελίδα",
  question: "Έχω μια ερώτηση",
  not_interested: "Δεν με ενδιαφέρει",
};

export const CHANGE_REQUEST_STATUSES = ["new", "in_progress", "resolved", "dismissed"] as const;
export type ChangeRequestStatus = (typeof CHANGE_REQUEST_STATUSES)[number];
export const ChangeRequestStatusSchema = z.enum(CHANGE_REQUEST_STATUSES);
export const CHANGE_REQUEST_STATUS_LABELS: Record<ChangeRequestStatus, string> = {
  new: "Νέο",
  in_progress: "Σε εξέλιξη",
  resolved: "Ολοκληρώθηκε",
  dismissed: "Απορρίφθηκε",
};

export const BILLING_CYCLES = ["monthly", "quarterly", "yearly"] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];
export const BillingCycleSchema = z.enum(BILLING_CYCLES);
export const BILLING_CYCLE_LABELS: Record<BillingCycle, string> = {
  monthly: "Μηνιαία",
  quarterly: "Τριμηνιαία",
  yearly: "Ετήσια",
};
export const BILLING_CYCLE_MONTHS: Record<BillingCycle, number> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

export const SUBSCRIPTION_STATUSES = ["pending_launch", "active", "paused", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export const SubscriptionStatusSchema = z.enum(SUBSCRIPTION_STATUSES);
export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  pending_launch: "Αναμονή έναρξης",
  active: "Ενεργή",
  paused: "Σε παύση",
  cancelled: "Ακυρωμένη",
};

export const DEMO_EVENT_TYPES = [
  "view",
  "cta_call",
  "cta_whatsapp",
  "cta_directions",
  "cta_email",
  "change_request_open",
] as const;
export type DemoEventType = (typeof DEMO_EVENT_TYPES)[number];
export const DemoEventTypeSchema = z.enum(DEMO_EVENT_TYPES);

export const WORKSPACE_ROLES = ["owner", "admin", "member"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];
export const WORKSPACE_ROLE_LABELS: Record<WorkspaceRole, string> = { owner: "Ιδιοκτήτης", admin: "Διαχειριστής", member: "Μέλος" };

/* ========================================================================== */
/* 2. ΚΑΝΟΝΙΚΟΠΟΙΗΣΗ ΚΕΙΜΕΝΟΥ (ελληνικά)                                      */
/* ========================================================================== */

/**
 * Πεζά, χωρίς τόνους/διαλυτικά, τελικό ς -> σ, χωρίς σημεία στίξης.
 * Χρησιμοποιείται για αντιστοίχιση keywords και dedupe.
 */
export function normalizeGreek(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ς/g, "σ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Χωρίζει κανονικοποιημένο κείμενο σε λέξεις. */
export function tokenizeGreek(input: string | null | undefined): string[] {
  const normalized = normalizeGreek(input);
  return normalized ? normalized.split(" ") : [];
}

const GREEK_DIGRAPHS: ReadonlyArray<[string, string]> = [
  ["ου", "ou"],
  ["αι", "ai"],
  ["ει", "ei"],
  ["οι", "oi"],
  ["μπ", "b"],
  ["ντ", "nt"],
  ["γκ", "gk"],
  ["γγ", "ng"],
  ["τσ", "ts"],
  ["τζ", "tz"],
  ["αυ", "av"],
  ["ευ", "ev"],
];

const GREEK_LETTERS: Record<string, string> = {
  α: "a", β: "v", γ: "g", δ: "d", ε: "e", ζ: "z", η: "i", θ: "th", ι: "i",
  κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s",
  τ: "t", υ: "y", φ: "f", χ: "ch", ψ: "ps", ω: "o",
};

/** Απλοποιημένη μεταγραφή (κατά ΕΛΟΤ 743) για slugs/URLs. */
export function transliterateGreek(input: string): string {
  let text = normalizeGreek(input);
  for (const [from, to] of GREEK_DIGRAPHS) {
    text = text.split(from).join(to);
  }
  return Array.from(text)
    .map((ch) => GREEK_LETTERS[ch] ?? ch)
    .join("");
}

/** URL-safe slug από ελληνικό ή λατινικό κείμενο. */
export function slugify(input: string, maxLength = 60): string {
  const slug = transliterateGreek(input)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
  return slug || "epixeirisi";
}

/* ========================================================================== */
/* 3. ΚΛΑΔΙΚΟΣ ΚΑΤΑΛΟΓΟΣ (sector profiles)                                    */
/* ========================================================================== */

export interface SectorProfile {
  /** Σταθερό κλειδί υπο-κλάδου, αποθηκεύεται στο leads.sector_key */
  key: string;
  label: string;
  presetKey: PresetKey;
  /** Εμπορική βαρύτητα 0..1 (πιθανότητα/αξία να πληρώσει για site). */
  valueWeight: number;
  /** Ρίζες λέξεων στα ελληνικά/αγγλικά — κανονικοποιούνται αυτόματα. */
  keywords: readonly string[];
  /** Google Places primaryType / types που αντιστοιχούν. */
  googleTypes: readonly string[];
}

/** Η σειρά μετράει: πιο συγκεκριμένα προφίλ πρώτα. */
export const SECTOR_PROFILES: readonly SectorProfile[] = [
  {
    key: "auto_electric_ac",
    label: "Ηλεκτρολογείο & A/C αυτοκινήτων",
    presetKey: "automotive_technical",
    valueWeight: 0.85,
    keywords: ["ηλεκτρολογος αυτοκιν", "ηλεκτρολογειο αυτοκιν", "κλιματισμος αυτοκιν", "air condition αυτοκιν", "ηλεκτρολογος οχηματ"],
    googleTypes: [],
  },
  {
    key: "auto_body",
    label: "Φανοποιείο / Βαφείο",
    presetKey: "automotive_technical",
    valueWeight: 0.85,
    keywords: ["φανοποι", "βαφειο αυτοκιν", "βαφες αυτοκιν", "body shop"],
    googleTypes: ["auto_body_shop"],
  },
  {
    key: "tires",
    label: "Ελαστικά / Βουλκανιζατέρ",
    presetKey: "automotive_technical",
    valueWeight: 0.7,
    keywords: ["ελαστικ", "βουλκανιζατερ", "λαστιχ", "tyre", "tire"],
    googleTypes: ["tire_shop"],
  },
  {
    key: "auto_repair",
    label: "Συνεργείο αυτοκινήτων",
    presetKey: "automotive_technical",
    valueWeight: 0.9,
    keywords: ["συνεργει", "μηχανοτεχνιτ", "service αυτοκιν", "car repair", "auto repair", "μηχανικοσ αυτοκιν", "μοτοσυκλετ"],
    googleTypes: ["car_repair", "car_dealer"],
  },
  {
    key: "dental",
    label: "Οδοντιατρείο",
    presetKey: "health_wellness",
    valueWeight: 0.95,
    keywords: ["οδοντ", "ορθοδοντ", "dentist", "dental"],
    googleTypes: ["dentist", "dental_clinic"],
  },
  {
    key: "physiotherapy",
    label: "Φυσικοθεραπευτήριο",
    presetKey: "health_wellness",
    valueWeight: 0.9,
    keywords: ["φυσικοθεραπ", "physio", "κινησιοθεραπ", "αποκατασταση"],
    googleTypes: ["physiotherapist"],
  },
  {
    key: "dietitian",
    label: "Διαιτολόγος / Διατροφολόγος",
    presetKey: "health_wellness",
    valueWeight: 0.7,
    keywords: ["διαιτολογ", "διατροφολογ", "dietitian", "nutrition"],
    googleTypes: ["nutritionist"],
  },
  {
    key: "medical",
    label: "Ιατρείο",
    presetKey: "health_wellness",
    valueWeight: 0.85,
    keywords: [
      "ιατρει", "ιατροσ", "γιατρ", "παθολογ", "καρδιολογ", "δερματολογ", "γυναικολογ",
      "παιδιατρ", "ορθοπαιδ", "ωρλ", "οφθαλμιατρ", "ψυχολογ", "λογοθεραπ", "κτηνιατρ",
    ],
    googleTypes: ["doctor", "medical_clinic", "veterinary_care", "psychologist"],
  },
  {
    key: "beauty",
    label: "Αισθητική / Nails / Spa",
    presetKey: "health_wellness",
    valueWeight: 0.75,
    keywords: ["αισθητικ", "nail", "νυχι", "μανικιουρ", "πεντικιουρ", "μασαζ", "spa", "laser", "αποτριχωσ", "beauty"],
    googleTypes: ["beauty_salon", "nail_salon", "spa", "massage"],
  },
  {
    key: "taverna",
    label: "Ταβέρνα / Εστιατόριο",
    presetKey: "hospitality_food",
    valueWeight: 0.7,
    keywords: ["ταβερν", "μεζεδοπωλ", "ουζερ", "τσιπουραδ", "ψαροταβερν", "εστιατορ", "ψητοπωλ", "restaurant", "taverna"],
    googleTypes: ["restaurant", "greek_restaurant", "seafood_restaurant", "mediterranean_restaurant"],
  },
  {
    key: "bakery",
    label: "Φούρνος / Ζαχαροπλαστείο",
    presetKey: "hospitality_food",
    valueWeight: 0.6,
    keywords: ["φουρν", "αρτοποι", "ζαχαροπλαστ", "γλυκ", "bakery", "pastry"],
    googleTypes: ["bakery", "dessert_shop", "confectionery"],
  },
  {
    key: "street_food",
    label: "Street food / Ψητά / Πίτσα",
    presetKey: "hospitality_food",
    valueWeight: 0.55,
    keywords: ["σουβλα", "γυρο", "κρεπ", "πιτσ", "burger", "street food", "καντιν", "pizza"],
    googleTypes: ["meal_takeaway", "fast_food_restaurant", "pizza_restaurant", "hamburger_restaurant"],
  },
  {
    key: "cafe",
    label: "Καφέ / Brunch",
    presetKey: "hospitality_food",
    valueWeight: 0.55,
    keywords: ["καφε", "cafe", "coffee", "καφετερ", "brunch", "μπαρ", "bar"],
    googleTypes: ["cafe", "coffee_shop", "bar", "brunch_restaurant"],
  },
  {
    key: "accounting",
    label: "Λογιστικό γραφείο",
    presetKey: "local_services",
    valueWeight: 0.85,
    keywords: ["λογιστ", "φοροτεχν", "accounting", "accountant"],
    googleTypes: ["accounting"],
  },
  {
    key: "legal",
    label: "Δικηγορικό / Συμβολαιογραφικό",
    presetKey: "local_services",
    valueWeight: 0.85,
    keywords: ["δικηγορ", "συμβολαιογραφ", "lawyer", "law office"],
    googleTypes: ["lawyer"],
  },
  {
    key: "hair_salon",
    label: "Κομμωτήριο",
    presetKey: "local_services",
    valueWeight: 0.7,
    keywords: ["κομμωτ", "κομμωσ", "hair salon", "hair studio", "hairdresser"],
    googleTypes: ["hair_salon", "hair_care"],
  },
  {
    key: "barber",
    label: "Κουρείο",
    presetKey: "local_services",
    valueWeight: 0.6,
    keywords: ["κουρει", "barber"],
    googleTypes: ["barber_shop"],
  },
  {
    key: "home_services",
    label: "Τεχνικός σπιτιού (υδραυλικός, ηλεκτρολόγος κ.λπ.)",
    presetKey: "local_services",
    valueWeight: 0.8,
    keywords: [
      "υδραυλ", "ηλεκτρολογ", "κλειδαρ", "ελαιοχρωματ", "μαστορ", "ανακαινισ",
      "ψυκτικ", "κλιματιστ", "μονωσ", "αλουμιν", "κουφωμ", "plumber", "electrician",
    ],
    googleTypes: ["plumber", "electrician", "locksmith", "painter", "roofing_contractor", "general_contractor"],
  },
  {
    key: "fitness",
    label: "Γυμναστήριο / Pilates / Yoga",
    presetKey: "local_services",
    valueWeight: 0.7,
    keywords: ["γυμναστηρ", "pilates", "πιλατεσ", "yoga", "γιογκα", "crossfit", "fitness", "personal trainer"],
    googleTypes: ["gym", "fitness_center", "yoga_studio"],
  },
  {
    key: "generic",
    label: "Τοπική επιχείρηση",
    presetKey: "local_services",
    valueWeight: 0.5,
    keywords: [],
    googleTypes: [],
  },
];

const GENERIC_SECTOR = SECTOR_PROFILES[SECTOR_PROFILES.length - 1]!;

const NORMALIZED_SECTOR_KEYWORDS: ReadonlyMap<string, string[]> = new Map(
  SECTOR_PROFILES.map((p) => [p.key, p.keywords.map((k) => normalizeGreek(k))]),
);

export function getSectorProfile(key: string | null | undefined): SectorProfile {
  return SECTOR_PROFILES.find((p) => p.key === key) ?? GENERIC_SECTOR;
}

/**
 * Εντοπίζει υπο-κλάδο από κατηγορία, όνομα, keyword αναζήτησης ή Google types.
 * Προτεραιότητα: keyword ταιριάσματα σε κατηγορία/keyword -> google types -> όνομα.
 */
export function resolveSector(input: {
  category?: string | null;
  name?: string | null;
  searchKeyword?: string | null;
  googleTypes?: readonly string[] | null;
}): SectorProfile {
  const matchText = (text: string): SectorProfile | undefined => {
    if (!text) return undefined;
    const padded = ` ${text} `;
    return SECTOR_PROFILES.find((p) =>
      (NORMALIZED_SECTOR_KEYWORDS.get(p.key) ?? []).some((kw) => kw && padded.includes(kw)),
    );
  };

  const primary = matchText(normalizeGreek([input.category, input.searchKeyword].filter(Boolean).join(" ")));
  if (primary) return primary;

  if (input.googleTypes?.length) {
    const byType = SECTOR_PROFILES.find((p) => p.googleTypes.some((t) => input.googleTypes!.includes(t)));
    if (byType) return byType;
  }

  return matchText(normalizeGreek(input.name)) ?? GENERIC_SECTOR;
}

/* ========================================================================== */
/* 4. ΤΗΛΕΦΩΝΑ                                                               */
/* ========================================================================== */

export interface NormalizedPhone {
  /** +30XXXXXXXXXX */
  e164: string;
  /** Μορφή εμφάνισης, π.χ. 694 123 4567 / 210 123 4567 */
  display: string;
  isMobile: boolean;
}

/**
 * Κανονικοποίηση ελληνικών αριθμών (10ψήφιοι: 2Χ σταθερά, 69 κινητά).
 * Δέχεται +30 / 0030 / κενά / παύλες. Μη ελληνικοί αριθμοί κρατιούνται
 * σε E.164 αν έχουν + μπροστά.
 */
export function normalizeGreekPhone(raw: string | null | undefined): NormalizedPhone | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  let digits = trimmed.replace(/[^\d]/g, "");
  if (!digits) return null;

  if (digits.startsWith("0030")) digits = digits.slice(4);
  else if (digits.startsWith("30") && digits.length === 12) digits = digits.slice(2);

  if (digits.length === 10 && /^[26]/.test(digits)) {
    const isMobile = digits.startsWith("69");
    const display = isMobile
      ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
      : digits.startsWith("21")
        ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
        : `${digits.slice(0, 4)} ${digits.slice(4)}`;
    return { e164: `+30${digits}`, display, isMobile };
  }

  if (trimmed.startsWith("+") && digits.length >= 7 && digits.length <= 15) {
    return { e164: `+${digits}`, display: trimmed, isMobile: false };
  }
  return null;
}

/* ========================================================================== */
/* 5. ΤΑΞΙΝΟΜΗΣΗ WEBSITE                                                      */
/* ========================================================================== */

export const SOCIAL_PLATFORMS = [
  "facebook",
  "instagram",
  "tiktok",
  "linktree",
  "google_maps",
  "youtube",
  "x",
  "linkedin",
  "messaging",
  "directory",
] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const SocialLinkSchema = z.object({
  platform: z.enum(SOCIAL_PLATFORMS),
  url: z.string().min(1).max(1000),
});
export type SocialLink = z.infer<typeof SocialLinkSchema>;

const SOCIAL_HOST_RULES: ReadonlyArray<{ platform: SocialPlatform; hosts: readonly string[] }> = [
  { platform: "facebook", hosts: ["facebook.com", "fb.com", "fb.me", "m.me"] },
  { platform: "instagram", hosts: ["instagram.com", "instagr.am"] },
  { platform: "tiktok", hosts: ["tiktok.com"] },
  {
    platform: "linktree",
    hosts: ["linktr.ee", "linktree.com", "beacons.ai", "bio.link", "campsite.bio", "lnk.bio", "taplink.cc"],
  },
  // Τα business.site (Google Business Profile sites) έκλεισαν και ανακατευθύνουν στο Maps.
  { platform: "google_maps", hosts: ["maps.app.goo.gl", "g.page", "business.site", "g.co"] },
  { platform: "youtube", hosts: ["youtube.com", "youtu.be"] },
  { platform: "x", hosts: ["twitter.com", "x.com"] },
  { platform: "linkedin", hosts: ["linkedin.com"] },
  { platform: "messaging", hosts: ["wa.me", "whatsapp.com", "viber.com", "t.me"] },
  {
    // Κατάλογοι / marketplaces: δεν είναι «δικό τους» website.
    platform: "directory",
    hosts: [
      "vrisko.gr", "xo.gr", "11888.gr", "e-food.gr", "efood.gr", "wolt.com", "box.gr",
      "tripadvisor.com", "tripadvisor.com.gr", "booking.com", "doctoranytime.gr",
      "foursquare.com", "yelp.com", "thefork.gr", "thefork.com", "fresha.com", "booksy.com",
      "setmore.com", "calendly.com",
    ],
  },
];

function parseUrlLoose(raw: string): URL | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
}

function hostMatches(host: string, base: string): boolean {
  return host === base || host.endsWith(`.${base}`);
}

/** Επιστρέφει την πλατφόρμα social/καταλόγου ενός URL, ή null αν είναι κανονικό site. */
export function detectSocialPlatform(rawUrl: string): SocialPlatform | null {
  const url = parseUrlLoose(rawUrl);
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");

  // google.*/maps, goo.gl/maps
  if (/^(maps\.)?google\.[a-z.]+$/.test(host) && (host.startsWith("maps.") || url.pathname.startsWith("/maps"))) {
    return "google_maps";
  }
  if (host === "goo.gl" && url.pathname.startsWith("/maps")) return "google_maps";

  for (const rule of SOCIAL_HOST_RULES) {
    if (rule.hosts.some((h) => hostMatches(host, h))) return rule.platform;
  }
  return null;
}

export interface WebsiteClassification {
  status: WebsiteStatus;
  /** Μόνο αν πρόκειται για κανονικό domain */
  websiteUrl: string | null;
  socialLinks: SocialLink[];
}

/**
 * Ταξινόμηση:
 * - has_website: τουλάχιστον ένα URL είναι κανονικό domain
 * - social_only: υπάρχουν μόνο social / linktree / maps / κατάλογοι
 * - none: κανένα URL
 */
export function classifyWebsite(
  websiteUri: string | null | undefined,
  extraUrls: ReadonlyArray<string | null | undefined> = [],
): WebsiteClassification {
  const candidates = [websiteUri, ...extraUrls]
    .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
    .map((u) => u.trim());

  const socialLinks: SocialLink[] = [];
  let websiteUrl: string | null = null;

  for (const raw of candidates) {
    const parsed = parseUrlLoose(raw);
    if (!parsed || !parsed.hostname.includes(".")) continue;
    const platform = detectSocialPlatform(raw);
    if (platform) {
      if (!socialLinks.some((s) => s.url === parsed.toString())) {
        socialLinks.push({ platform, url: parsed.toString() });
      }
    } else if (!websiteUrl) {
      websiteUrl = parsed.toString();
    }
  }

  const status: WebsiteStatus = websiteUrl ? "has_website" : socialLinks.length > 0 ? "social_only" : "none";
  return { status, websiteUrl, socialLinks };
}

/* ========================================================================== */
/* 6. LEAD DATA SCHEMAS                                                       */
/* ========================================================================== */

export const PlaceReviewSchema = z.object({
  author: z.string().max(200).default("Πελάτης"),
  rating: z.number().min(1).max(5),
  text: z.string().max(5000).default(""),
  relativeTime: z.string().max(100).nullish(),
  publishedAt: z.string().max(40).nullish(),
  language: z.string().max(10).nullish(),
});
export type PlaceReview = z.infer<typeof PlaceReviewSchema>;

export const PlacePhotoSchema = z.object({
  /** Δημόσιο URL (π.χ. Supabase Storage ή mock) */
  url: z.string().max(2000).nullish(),
  /** Αναφορά παρόχου (π.χ. Places photo resource name) — σερβίρεται μέσω proxy */
  ref: z.string().max(1000).nullish(),
  width: z.number().int().positive().nullish(),
  height: z.number().int().positive().nullish(),
  attribution: z.string().max(300).nullish(),
});
export type PlacePhoto = z.infer<typeof PlacePhotoSchema>;

const TIME_HHMM = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;

/** day: 0 = Κυριακή ... 6 = Σάββατο (όπως Google Places). */
export const OpeningPeriodSchema = z.object({
  day: z.number().int().min(0).max(6),
  open: z.string().regex(TIME_HHMM),
  close: z.string().regex(TIME_HHMM),
});
export type OpeningPeriod = z.infer<typeof OpeningPeriodSchema>;

export const OpeningHoursSchema = z.object({
  periods: z.array(OpeningPeriodSchema).max(50).default([]),
  weekdayText: z.array(z.string().max(200)).max(7).default([]),
  alwaysOpen: z.boolean().default(false),
});
export type OpeningHours = z.infer<typeof OpeningHoursSchema>;

export const ScoreBreakdownSchema = z.object({
  reviews: z.number(),
  rating: z.number(),
  contact: z.number(),
  photos: z.number(),
  sector: z.number(),
  opportunity: z.number(),
  penalty: z.number(),
});
export type ScoreBreakdown = z.infer<typeof ScoreBreakdownSchema>;

/**
 * Lead όπως το επιστρέφει ένας provider, έτοιμο για εισαγωγή
 * (χωρίς workspace_id / stage / ids). snake_case = στήλες βάσης.
 */
export const LeadCandidateSchema = z.object({
  provider: LeadProviderIdSchema,
  external_place_id: z.string().max(300).nullable(),
  dedupe_key: z.string().min(3).max(300),
  search_keyword: z.string().max(200).nullable(),
  source_fetched_at: z.string().nullable(),

  name: z.string().min(1).max(200),
  category: z.string().max(200).nullable(),
  sector_key: z.string().max(60),
  preset_key: PresetKeySchema,
  city: z.string().max(120).nullable(),
  area: z.string().max(120).nullable(),
  address: z.string().max(300).nullable(),
  postal_code: z.string().max(20).nullable(),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  phone: z.string().max(40).nullable(),
  phone_e164: z.string().regex(/^\+[1-9]\d{6,14}$/).nullable(),
  phone_is_mobile: z.boolean(),
  email: z.string().max(200).nullable(),
  google_maps_url: z.string().max(1000).nullable(),

  website_url: z.string().max(1000).nullable(),
  website_status: WebsiteStatusSchema,
  social_links: z.array(SocialLinkSchema).max(30),

  rating: z.number().min(0).max(5).nullable(),
  review_count: z.number().int().min(0),
  reviews: z.array(PlaceReviewSchema).max(50),
  photos: z.array(PlacePhotoSchema).max(30),
  opening_hours: OpeningHoursSchema.nullable(),
  business_status: z.string().max(40).nullable(),

  quality_score: z.number().int().min(0).max(100),
  score_breakdown: ScoreBreakdownSchema,

  /** Κύριος τύπος Google Places (π.χ. hair_salon). */
  place_type: z.string().max(60).nullable().default(null),
  /** Η τοποθεσία της αναζήτησης που έφερε το lead (για ομαδοποίηση στο pipeline). */
  search_location: z.string().max(160).nullable().default(null),
});
export type LeadCandidate = z.infer<typeof LeadCandidateSchema>;

/** Γραμμή του πίνακα leads. */
export interface Lead extends LeadCandidate {
  id: string;
  workspace_id: string;
  stage: LeadStage;
  stage_changed_at: string;
  estimated_deal_value: number | null;
  lost_reason: string | null;
  notes: string | null;
  tags: string[];
  do_not_contact: boolean;
  last_contacted_at: string | null;
  next_followup_at: string | null;
  raw: unknown;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Τα jsonb πεδία έρχονται ως unknown από τη βάση: ασφαλής ανάγνωση. */
export function parseLeadJsonFields(row: {
  reviews: unknown;
  photos: unknown;
  opening_hours: unknown;
  social_links: unknown;
}): Pick<LeadCandidate, "reviews" | "photos" | "opening_hours" | "social_links"> {
  return {
    reviews: z.array(PlaceReviewSchema).catch([]).parse(row.reviews),
    photos: z.array(PlacePhotoSchema).catch([]).parse(row.photos),
    opening_hours: OpeningHoursSchema.nullable().catch(null).parse(row.opening_hours ?? null),
    social_links: z.array(SocialLinkSchema).catch([]).parse(row.social_links),
  };
}

/* ========================================================================== */
/* 7. LEAD QUALITY SCORE (0–100)                                              */
/* ========================================================================== */

/**
 * Βάρη (σύνολο 100):
 *  - Κριτικές (ενεργή πελατεία)      έως 30
 *  - Βαθμολογία                       έως 20
 *  - Επικοινωνία (τηλέφωνο/κινητό)   έως 15
 *  - Φωτογραφίες                      έως 10
 *  - Εμπορική βαρύτητα κλάδου         έως 15
 *  - Ευκαιρία (κατάσταση website)     έως 10
 * Ποινές: κλειστή επιχείρηση, ήδη έχει website (δεν μηδενίζει — μπορεί να θέλει redesign).
 */
export const SCORE_WEIGHTS = {
  reviews: 30,
  rating: 20,
  contact: 15,
  photos: 10,
  sector: 15,
  opportunity: 10,
} as const;

export interface LeadScoreInput {
  review_count: number;
  rating: number | null;
  phone_e164: string | null;
  phone_is_mobile: boolean;
  email?: string | null;
  photos_count: number;
  sector_key: string;
  website_status: WebsiteStatus;
  business_status?: string | null;
}

export interface LeadScoreResult {
  score: number;
  breakdown: ScoreBreakdown;
  /** Σύντομες ελληνικές αιτιολογήσεις για tooltip στο UI */
  reasons: string[];
}

function reviewPoints(count: number): number {
  // Λογαριθμική κλίμακα: 0→0, 3→9, 10→18, 25→24, 60+→30
  if (count <= 0) return 0;
  const pts = (Math.log10(count + 1) / Math.log10(61)) * SCORE_WEIGHTS.reviews;
  return Math.min(SCORE_WEIGHTS.reviews, pts);
}

function ratingPoints(rating: number | null, count: number): number {
  if (rating === null || count === 0) return 0;
  let pts: number;
  if (rating >= 4.7) pts = 20;
  else if (rating >= 4.5) pts = 18;
  else if (rating >= 4.2) pts = 15;
  else if (rating >= 4.0) pts = 10;
  else if (rating >= 3.5) pts = 5;
  else pts = 0;
  // Λίγες κριτικές = μικρότερη εμπιστοσύνη στη βαθμολογία
  const confidence = Math.min(1, count / 5);
  return pts * (0.5 + 0.5 * confidence);
}

export function scoreLead(input: LeadScoreInput): LeadScoreResult {
  const reasons: string[] = [];
  const sector = getSectorProfile(input.sector_key);

  const reviews = reviewPoints(input.review_count);
  if (input.review_count >= 10) reasons.push(`${input.review_count} κριτικές — ενεργή πελατεία`);
  else if (input.review_count > 0) reasons.push(`Λίγες κριτικές (${input.review_count})`);
  else reasons.push("Χωρίς κριτικές");

  const rating = ratingPoints(input.rating, input.review_count);
  if (input.rating !== null && input.rating >= 4.2 && input.review_count > 0) {
    reasons.push(`Υψηλή βαθμολογία ${formatRatingEl(input.rating)}★`);
  }

  let contact = 0;
  if (input.phone_e164) {
    contact = input.phone_is_mobile ? 15 : 12;
    reasons.push(input.phone_is_mobile ? "Κινητό τηλέφωνο (WhatsApp/Viber)" : "Σταθερό τηλέφωνο");
  } else if (input.email) {
    contact = 8;
    reasons.push("Μόνο email επικοινωνίας");
  } else {
    reasons.push("Χωρίς στοιχεία επικοινωνίας");
  }

  const photos = input.photos_count >= 5 ? 10 : input.photos_count >= 1 ? 5 + input.photos_count : 0;
  const photosCapped = Math.min(SCORE_WEIGHTS.photos, photos);
  if (input.photos_count === 0) reasons.push("Χωρίς φωτογραφίες");

  const sectorPts = sector.valueWeight * SCORE_WEIGHTS.sector;

  const opportunity =
    input.website_status === "none" ? 10 : input.website_status === "social_only" ? 8 : 0;
  reasons.push(WEBSITE_STATUS_LABELS[input.website_status]);

  let penalty = 0;
  const status = (input.business_status ?? "").toUpperCase();
  const raw = reviews + rating + contact + photosCapped + sectorPts + opportunity;
  if (status === "CLOSED_PERMANENTLY") {
    penalty = raw;
    reasons.push("Έχει κλείσει οριστικά");
  } else if (status === "CLOSED_TEMPORARILY") {
    penalty = raw * 0.5;
    reasons.push("Προσωρινά κλειστή");
  }

  const round1 = (n: number) => Math.round(n * 10) / 10;
  const score = Math.max(0, Math.min(100, Math.round(raw - penalty)));

  return {
    score,
    breakdown: {
      reviews: round1(reviews),
      rating: round1(rating),
      contact: round1(contact),
      photos: round1(photosCapped),
      sector: round1(sectorPts),
      opportunity: round1(opportunity),
      penalty: round1(penalty),
    },
    reasons,
  };
}

export type ScoreTier = "hot" | "warm" | "cold";
export function scoreTier(score: number): ScoreTier {
  if (score >= 70) return "hot";
  if (score >= 45) return "warm";
  return "cold";
}
export const SCORE_TIER_LABELS: Record<ScoreTier, string> = {
  hot: "Καυτό",
  warm: "Ζεστό",
  cold: "Κρύο",
};

/* ========================================================================== */
/* 8. DEDUPLICATION                                                           */
/* ========================================================================== */

/**
 * Κλειδί μοναδικότητας ανά workspace:
 *  - με place_id: "place:<id>"
 *  - αλλιώς: "nm:<όνομα>|<τηλέφωνο ή πόλη+διεύθυνση>"
 */
export function computeDedupeKey(input: {
  external_place_id?: string | null;
  name: string;
  phone_e164?: string | null;
  city?: string | null;
  address?: string | null;
}): string {
  if (input.external_place_id) return `place:${input.external_place_id}`.slice(0, 300);
  const name = slugify(input.name, 80);
  const tail = input.phone_e164
    ? input.phone_e164.replace(/\D/g, "")
    : `${slugify(input.city ?? "", 40)}-${slugify(input.address ?? "", 80)}`;
  return `nm:${name}|${tail}`.slice(0, 300);
}

/** Αφαιρεί διπλότυπα από μια λίστα (κρατά την πρώτη εμφάνιση). */
export function dedupeCandidates<T extends { dedupe_key: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.dedupe_key)) continue;
    seen.add(item.dedupe_key);
    out.push(item);
  }
  return out;
}

/* ========================================================================== */
/* 9. ΑΝΑΖΗΤΗΣΗ & ΦΙΛΤΡΑ                                                      */
/* ========================================================================== */

const LatLngSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

/** Ορθογώνιο όρια περιοχής (viewport του Google). */
export const SearchBoundsSchema = z.object({ low: LatLngSchema, high: LatLngSchema });
export type SearchBounds = z.infer<typeof SearchBoundsSchema>;

export const LeadSearchInputSchema = z.object({
  keyword: z.string().trim().min(2, "Δώσε κλάδο ή λέξη-κλειδί").max(120),
  /** Τύπος Google Places (π.χ. hair_salon): φιλτράρει αυστηρά ανά κατηγορία. */
  placeType: z
    .string()
    .regex(/^[a-z0-9_]{2,60}$/)
    .optional(),
  /** Ετικέτα τοποθεσίας, π.χ. «Λάρισα» ή «Αμπελόκηποι, Αθήνα». */
  city: z.string().trim().min(2, "Δώσε πόλη ή περιοχή").max(160),
  area: z.string().trim().max(120).optional(),
  /** Όρια της περιοχής από την αυτόματη συμπλήρωση: η αναζήτηση μένει μέσα σε αυτά. */
  bounds: SearchBoundsSchema.optional(),
  radiusKm: z.number().min(0.5).max(50).optional(),
  center: LatLngSchema.optional(),
  /** Χωρίζει την περιοχή σε τμήματα, για πόλεις με πάνω από 60 αποτελέσματα. */
  deepScan: z.boolean().optional(),
  limit: z.number().int().min(1).max(200).default(20),
});
export type LeadSearchInput = z.infer<typeof LeadSearchInputSchema>;

export const LeadFiltersSchema = z.object({
  websiteStatuses: z.array(WebsiteStatusSchema).optional(),
  minReviews: z.number().int().min(0).optional(),
  minRating: z.number().min(0).max(5).optional(),
  minScore: z.number().int().min(0).max(100).optional(),
  requirePhone: z.boolean().optional(),
  requireMobile: z.boolean().optional(),
  presetKeys: z.array(PresetKeySchema).optional(),
  text: z.string().max(200).optional(),
});
export type LeadFilters = z.infer<typeof LeadFiltersSchema>;

/** Προεπιλογή του Hunter: μόνο όσοι δεν έχουν κανονικό website. */
export const DEFAULT_HUNTER_FILTERS: LeadFilters = {
  websiteStatuses: ["none", "social_only"],
  minReviews: 0,
};

type FilterableLead = Pick<
  LeadCandidate,
  | "website_status"
  | "review_count"
  | "rating"
  | "quality_score"
  | "phone_e164"
  | "phone_is_mobile"
  | "preset_key"
  | "name"
  | "category"
  | "city"
  | "area"
  | "address"
>;

export function applyLeadFilters<T extends FilterableLead>(items: readonly T[], filters: LeadFilters): T[] {
  const text = normalizeGreek(filters.text);
  return items.filter((l) => {
    if (filters.websiteStatuses?.length && !filters.websiteStatuses.includes(l.website_status)) return false;
    if (filters.minReviews !== undefined && l.review_count < filters.minReviews) return false;
    if (filters.minRating !== undefined && (l.rating ?? 0) < filters.minRating) return false;
    if (filters.minScore !== undefined && l.quality_score < filters.minScore) return false;
    if (filters.requirePhone && !l.phone_e164) return false;
    if (filters.requireMobile && !l.phone_is_mobile) return false;
    if (filters.presetKeys?.length && !filters.presetKeys.includes(l.preset_key)) return false;
    if (text) {
      const haystack = normalizeGreek([l.name, l.category, l.city, l.area, l.address].filter(Boolean).join(" "));
      if (!haystack.includes(text)) return false;
    }
    return true;
  });
}

/* ========================================================================== */
/* 10. DemoContentJSON                                                        */
/* ========================================================================== */

export const DEMO_SECTION_KEYS = [
  "hero",
  "highlights",
  "services",
  "about",
  "reviews",
  "gallery",
  "faq",
  "hours",
  "contact",
] as const;
export type DemoSectionKey = (typeof DEMO_SECTION_KEYS)[number];
export const DemoSectionKeySchema = z.enum(DEMO_SECTION_KEYS);
export const DEMO_SECTION_LABELS: Record<DemoSectionKey, string> = {
  hero: "Κεντρική ενότητα (Hero)",
  highlights: "Γιατί εμάς",
  services: "Υπηρεσίες",
  about: "Σχετικά",
  reviews: "Κριτικές",
  gallery: "Φωτογραφίες",
  faq: "Συχνές ερωτήσεις",
  hours: "Ωράριο",
  contact: "Επικοινωνία",
};

export const REVIEW_THEMES = [
  "speed",
  "reliability",
  "honesty_price",
  "cleanliness",
  "friendliness",
  "expertise",
  "quality",
  "atmosphere",
] as const;
export type ReviewTheme = (typeof REVIEW_THEMES)[number];
export const ReviewThemeSchema = z.enum(REVIEW_THEMES);

export const DEMO_ICONS = [
  "bolt", "shield", "euro", "sparkles", "smile", "wrench", "star", "heart",
  "clock", "map-pin", "phone", "leaf", "utensils", "car", "scissors", "stethoscope", "briefcase", "check",
] as const;
export type DemoIcon = (typeof DEMO_ICONS)[number];
export const DemoIconSchema = z.enum(DEMO_ICONS);

export const CTA_ACTIONS = ["call", "whatsapp", "viber", "email", "directions", "anchor", "change_request"] as const;
export type CtaAction = (typeof CTA_ACTIONS)[number];

export const CtaSchema = z.object({
  label: z.string().min(1).max(60),
  action: z.enum(CTA_ACTIONS),
  /** Για anchor: "#contact". Για τα υπόλοιπα υπολογίζεται από contact. */
  target: z.string().max(500).nullish(),
});
export type Cta = z.infer<typeof CtaSchema>;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export const DemoThemeSchema = z.object({
  primaryColor: z.string().regex(HEX_COLOR, "Μη έγκυρο χρώμα (π.χ. #F59E0B)"),
  surfaceMode: z.enum(["dark", "light"]),
  fontStyle: z.enum(["modern", "classic", "friendly"]).default("modern"),
  radius: z.enum(["none", "sm", "md", "lg"]).default("md"),
});
export type DemoTheme = z.infer<typeof DemoThemeSchema>;

export const DemoSectionsConfigSchema = z.object({
  order: z.array(DemoSectionKeySchema).min(1).max(DEMO_SECTION_KEYS.length),
  enabled: z.record(DemoSectionKeySchema, z.boolean()),
});
export type DemoSectionsConfig = z.infer<typeof DemoSectionsConfigSchema>;

export const DemoHeroSchema = z.object({
  eyebrow: z.string().max(80),
  title: z.string().min(1).max(120),
  subtitle: z.string().max(320),
  primaryCta: CtaSchema,
  secondaryCta: CtaSchema.nullish(),
  badge: z
    .object({
      rating: z.number().min(0).max(5),
      reviewCount: z.number().int().min(0),
      label: z.string().max(80),
    })
    .nullish(),
  imageUrl: z.string().max(2000).nullish(),
});

export const DemoHighlightSchema = z.object({
  icon: DemoIconSchema,
  title: z.string().min(1).max(70),
  description: z.string().max(260),
  theme: ReviewThemeSchema.nullish(),
  evidence: z
    .object({
      quote: z.string().max(220),
      author: z.string().max(80),
    })
    .nullish(),
});
export type DemoHighlight = z.infer<typeof DemoHighlightSchema>;

export const DemoServiceSchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().max(260),
  icon: DemoIconSchema.nullish(),
  priceHint: z.string().max(60).nullish(),
});
export type DemoService = z.infer<typeof DemoServiceSchema>;

export const DemoReviewSchema = z.object({
  author: z.string().max(80),
  rating: z.number().min(1).max(5),
  text: z.string().min(1).max(600),
  relativeTime: z.string().max(60).nullish(),
});
export type DemoReview = z.infer<typeof DemoReviewSchema>;

export const DemoFaqSchema = z.object({
  question: z.string().min(1).max(160),
  answer: z.string().min(1).max(600),
});
export type DemoFaq = z.infer<typeof DemoFaqSchema>;

export const DemoHoursDaySchema = z.object({
  /** 1 = Δευτέρα ... 7 = Κυριακή (ISO) — εμφάνιση με ελληνική σειρά */
  isoDay: z.number().int().min(1).max(7),
  label: z.string().max(20),
  isOpen: z.boolean(),
  ranges: z
    .array(z.object({ open: z.string().regex(TIME_HHMM), close: z.string().regex(TIME_HHMM) }))
    .max(4),
});
export type DemoHoursDay = z.infer<typeof DemoHoursDaySchema>;

export const DemoContentSchema = z.object({
  schemaVersion: z.literal(1),
  meta: z.object({
    businessName: z.string().min(1).max(200),
    category: z.string().max(120),
    city: z.string().max(120),
    presetKey: PresetKeySchema,
    sectorKey: z.string().max(60),
    language: z.literal("el"),
    seoTitle: z.string().max(70),
    seoDescription: z.string().max(170),
    generatedAt: z.string(),
    generator: z.enum(["mock", "llm", "manual"]),
  }),
  theme: DemoThemeSchema,
  sections: DemoSectionsConfigSchema,
  hero: DemoHeroSchema,
  highlights: z.object({
    title: z.string().max(100),
    items: z.array(DemoHighlightSchema).max(6),
  }),
  services: z.object({
    title: z.string().max(100),
    intro: z.string().max(400),
    items: z.array(DemoServiceSchema).max(12),
  }),
  about: z.object({
    title: z.string().max(100),
    paragraphs: z.array(z.string().max(900)).max(4),
    imageUrl: z.string().max(2000).nullish(),
  }),
  reviews: z.object({
    title: z.string().max(100),
    aggregate: z
      .object({ rating: z.number().min(0).max(5), count: z.number().int().min(0), sourceLabel: z.string().max(40) })
      .nullish(),
    items: z.array(DemoReviewSchema).max(8),
  }),
  gallery: z.object({
    title: z.string().max(100),
    images: z.array(z.object({ url: z.string().max(2000), alt: z.string().max(160) })).max(12),
  }),
  /** Βήματα «Πώς δουλεύουμε» (προαιρετικό — παλιά demos δεν το έχουν). */
  process: z
    .object({
      title: z.string().max(100),
      steps: z.array(z.object({ title: z.string().min(1).max(70), description: z.string().max(220) })).max(4),
    })
    .nullish(),
  faq: z.object({
    title: z.string().max(100),
    items: z.array(DemoFaqSchema).max(10),
  }),
  hours: z.object({
    title: z.string().max(100),
    days: z.array(DemoHoursDaySchema).max(7),
    note: z.string().max(200).nullish(),
  }),
  contact: z.object({
    title: z.string().max(100),
    ctaTitle: z.string().max(120),
    ctaText: z.string().max(400),
    phone: z.string().max(40).nullish(),
    phoneE164: z.string().max(20).nullish(),
    whatsappE164: z.string().max(20).nullish(),
    email: z.string().max(200).nullish(),
    address: z.string().max(300).nullish(),
    city: z.string().max(120).nullish(),
    mapsUrl: z.string().max(1000).nullish(),
    lat: z.number().nullish(),
    lng: z.number().nullish(),
    socialLinks: z.array(SocialLinkSchema).max(10),
  }),
  footer: z.object({
    tagline: z.string().max(200),
    /** Υποχρεωτική ένδειξη ότι πρόκειται για πρόταση/demo */
    demoNotice: z.string().max(400),
  }),
});
export type DemoContentJSON = z.infer<typeof DemoContentSchema>;

/** Οπτικές προεπιλογές ανά preset (client-safe — χρησιμοποιούνται από generator και Studio). */
export const PRESET_STYLE_DEFAULTS: Record<PresetKey, { theme: DemoTheme; sectionOrder: DemoSectionKey[] }> = {
  automotive_technical: {
    theme: { primaryColor: "#F59E0B", surfaceMode: "dark", fontStyle: "modern", radius: "sm" },
    sectionOrder: ["hero", "highlights", "services", "reviews", "about", "hours", "faq", "gallery", "contact"],
  },
  health_wellness: {
    theme: { primaryColor: "#14B8A6", surfaceMode: "light", fontStyle: "friendly", radius: "lg" },
    sectionOrder: ["hero", "highlights", "services", "about", "reviews", "hours", "faq", "gallery", "contact"],
  },
  hospitality_food: {
    theme: { primaryColor: "#E2725B", surfaceMode: "light", fontStyle: "classic", radius: "md" },
    sectionOrder: ["hero", "highlights", "gallery", "services", "reviews", "about", "hours", "faq", "contact"],
  },
  local_services: {
    theme: { primaryColor: "#6366F1", surfaceMode: "dark", fontStyle: "modern", radius: "md" },
    sectionOrder: ["hero", "highlights", "services", "reviews", "about", "hours", "faq", "gallery", "contact"],
  },
};

/** Έτοιμα χρώματα για γρήγορη επιλογή στο Studio. */
export const ACCENT_SWATCHES = [
  "#F59E0B", "#EF4444", "#E2725B", "#D97706", "#16A34A", "#14B8A6", "#0EA5E9", "#2563EB", "#6366F1", "#9333EA", "#DB2777", "#111827",
] as const;

/** Ασφαλής ανάγνωση content από τη βάση. */
export function parseDemoContent(value: unknown): DemoContentJSON {
  return DemoContentSchema.parse(value);
}

/* ========================================================================== */
/* 11. ΓΡΑΜΜΕΣ ΒΑΣΗΣ & INPUT SCHEMAS                                          */
/* ========================================================================== */

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  default_monthly_price: number;
  default_setup_fee: number;
  followup_days: number;
  public_base_url: string | null;
  sender_display_name: string | null;
  /** 005: βοηθός AI στα demos (απουσιάζουν αν δεν έχει τρέξει το migration) */
  assistant_enabled?: boolean;
  assistant_notes?: string | null;
  reply_assistant_enabled?: boolean;
  created_at: string;
  updated_at: string;
}

/** Θέμα ερώτησης στον βοηθό του demo. */
export const DEMO_ASSISTANT_INTENTS = ["pricing", "features", "changes", "process", "wants_call", "not_interested", "other"] as const;
export type DemoAssistantIntent = (typeof DEMO_ASSISTANT_INTENTS)[number];
export const DEMO_ASSISTANT_INTENT_LABELS: Record<DemoAssistantIntent, string> = {
  pricing: "Ρώτησε για τιμή",
  features: "Τι περιλαμβάνει",
  changes: "Αλλαγές στο demo",
  process: "Πώς προχωράμε",
  wants_call: "Θέλει τηλεφώνημα",
  not_interested: "Δεν ενδιαφέρεται",
  other: "Άλλη ερώτηση",
};
/** Intents που δείχνουν ενδιαφέρον (ζεστό lead). */
export const HOT_ASSISTANT_INTENTS: readonly DemoAssistantIntent[] = ["pricing", "wants_call", "process"];

export interface DemoAssistantMessage {
  id: string;
  lead_id: string;
  session_id: string;
  question: string;
  answer: string;
  intent: DemoAssistantIntent;
  created_at: string;
}

export interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  created_at: string;
  updated_at: string;
}

export interface Demo {
  id: string;
  workspace_id: string;
  lead_id: string;
  slug: string;
  preset_key: PresetKey;
  content: DemoContentJSON;
  content_version: number;
  generator: "mock" | "llm" | "manual";
  ai_model: string | null;
  is_published: boolean;
  published_at: string | null;
  views_count: number;
  last_viewed_at: string | null;
  cta_clicks_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DemoEvent {
  id: number;
  workspace_id: string;
  demo_id: string;
  event_type: DemoEventType;
  visitor_hash: string | null;
  referrer: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface DemoChangeRequest {
  id: string;
  workspace_id: string;
  demo_id: string;
  lead_id: string;
  request_type: ChangeRequestType;
  requester_name: string | null;
  requester_phone: string | null;
  requester_email: string | null;
  message: string;
  status: ChangeRequestStatus;
  internal_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface OutreachLog {
  id: string;
  workspace_id: string;
  lead_id: string;
  demo_id: string | null;
  channel: OutreachChannel;
  template_key: string | null;
  subject: string | null;
  message_body: string | null;
  outcome: OutreachOutcome;
  next_followup_at: string | null;
  sent_by: string | null;
  sent_at: string;
  created_at: string;
}

export interface ClientSubscription {
  id: string;
  workspace_id: string;
  lead_id: string;
  demo_id: string | null;
  monthly_price: number;
  setup_fee: number;
  currency: string;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  domain_name: string | null;
  dns_configured: boolean;
  ssl_active: boolean;
  handover_checklist: HandoverChecklist;
  launched_at: string | null;
  next_billing_at: string | null;
  paused_at: string | null;
  cancelled_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/** Δημόσια φόρμα «Ζήτησε αλλαγές ή ανέβασμα». */
export const ChangeRequestInputSchema = z
  .object({
    slug: z.string().min(4).max(90),
    requestType: ChangeRequestTypeSchema.default("changes"),
    name: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(40).optional(),
    email: z.union([z.literal(""), z.email("Μη έγκυρο email")]).optional(),
    message: z.string().trim().min(5, "Γράψε λίγα λόγια για το αίτημά σου").max(4000),
    /** Honeypot πεδίο κατά των bots — πρέπει να μείνει κενό */
    website: z.string().max(0).optional(),
  })
  .refine((v) => Boolean(v.phone) || Boolean(v.email), {
    message: "Άφησε τηλέφωνο ή email για να επικοινωνήσουμε",
    path: ["phone"],
  });
export type ChangeRequestInput = z.infer<typeof ChangeRequestInputSchema>;

export const OutreachLogInputSchema = z.object({
  leadId: z.uuid(),
  demoId: z.uuid().nullish(),
  channel: OutreachChannelSchema,
  templateKey: z.string().max(60).nullish(),
  subject: z.string().max(200).nullish(),
  messageBody: z.string().max(8000).nullish(),
  outcome: OutreachOutcomeSchema.default("sent"),
  followupDays: z.number().int().min(0).max(60).default(3),
});
export type OutreachLogInput = z.infer<typeof OutreachLogInputSchema>;

export const LeadUpdateInputSchema = z.object({
  stage: LeadStageSchema.optional(),
  estimatedDealValue: z.number().min(0).max(1_000_000).nullish(),
  notes: z.string().max(10_000).nullish(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  lostReason: z.string().max(300).nullish(),
  doNotContact: z.boolean().optional(),
  nextFollowupAt: z.string().nullish(),
});
export type LeadUpdateInput = z.infer<typeof LeadUpdateInputSchema>;

export const HANDOVER_CHECKLIST_ITEMS = [
  "content_approved",
  "domain_purchased",
  "dns_configured",
  "ssl_active",
  "google_business_linked",
  "analytics_installed",
  "contact_form_tested",
  "client_trained",
  "invoice_sent",
] as const;
export type HandoverChecklistItem = (typeof HANDOVER_CHECKLIST_ITEMS)[number];
export const HANDOVER_CHECKLIST_LABELS: Record<HandoverChecklistItem, string> = {
  content_approved: "Εγκρίθηκε το περιεχόμενο από τον πελάτη",
  domain_purchased: "Αγοράστηκε το domain",
  dns_configured: "Ρυθμίστηκε το DNS",
  ssl_active: "Ενεργό SSL (https)",
  google_business_linked: "Σύνδεση με Google Business Profile",
  analytics_installed: "Εγκατάσταση analytics",
  contact_form_tested: "Δοκιμή φόρμας/κουμπιών επικοινωνίας",
  client_trained: "Ενημέρωση πελάτη για αλλαγές/υποστήριξη",
  invoice_sent: "Εκδόθηκε τιμολόγιο",
};
export const HandoverChecklistSchema = z.partialRecord(z.enum(HANDOVER_CHECKLIST_ITEMS), z.boolean());
export type HandoverChecklist = z.infer<typeof HandoverChecklistSchema>;

export const SubscriptionInputSchema = z.object({
  monthlyPrice: z.number().min(0).max(10_000),
  setupFee: z.number().min(0).max(100_000).default(0),
  billingCycle: BillingCycleSchema.default("monthly"),
  status: SubscriptionStatusSchema.default("pending_launch"),
  domainName: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/, "Μη έγκυρο domain (π.χ. taverna-nikos.gr)")
    .nullish(),
  dnsConfigured: z.boolean().default(false),
  sslActive: z.boolean().default(false),
  handoverChecklist: HandoverChecklistSchema.default({}),
  nextBillingAt: z.string().nullish(),
  notes: z.string().max(5000).nullish(),
});
export type SubscriptionInput = z.infer<typeof SubscriptionInputSchema>;

/* ========================================================================== */
/* 12. OUTREACH TEMPLATES & INTERPOLATION                                     */
/* ========================================================================== */

export const TEMPLATE_VARIABLES = [
  "business_name",
  "city",
  "category",
  "demo_url",
  "rating",
  "review_count",
  "top_highlight",
  "sender_name",
] as const;
export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];
export type TemplateVars = Partial<Record<TemplateVariable, string | number | null | undefined>>;

export const TEMPLATE_VARIABLE_LABELS: Record<TemplateVariable, string> = {
  business_name: "Όνομα επιχείρησης",
  city: "Πόλη",
  category: "Κατηγορία",
  demo_url: "Link demo",
  rating: "Βαθμολογία",
  review_count: "Πλήθος κριτικών",
  top_highlight: "Κορυφαίο θετικό σημείο",
  sender_name: "Όνομα αποστολέα",
};

export interface OutreachTemplate {
  key: string;
  channel: Exclude<OutreachChannel, "in_person" | "other">;
  kind: "intro" | "followup" | "script";
  label: string;
  subject?: string;
  body: string;
}

export const DEFAULT_OUTREACH_TEMPLATES: readonly OutreachTemplate[] = [
  {
    key: "whatsapp_intro",
    channel: "whatsapp",
    kind: "intro",
    label: "WhatsApp — Πρώτη επαφή",
    body:
      "Καλησπέρα σας! Είμαι ο/η {{sender_name}}, φτιάχνω ιστοσελίδες για επιχειρήσεις στην περιοχή {{city}}.\n\n" +
      "Είδα το {{business_name}} στο Google — {{rating}}★ από {{review_count}} κριτικές, και οι πελάτες σας ξεχωρίζουν {{top_highlight}}. 👏\n\n" +
      "Επειδή δεν βρήκα δική σας ιστοσελίδα, ετοίμασα ήδη μια δωρεάν ενδεικτική σελίδα για εσάς:\n{{demo_url}}\n\n" +
      "Αν σας αρέσει, μπορεί να είναι online με δικό σας domain μέσα σε λίγες μέρες. Αν δεν σας ενδιαφέρει, απλώς πείτε μου και δεν θα σας ξαναενοχλήσω.",
  },
  {
    key: "whatsapp_followup",
    channel: "whatsapp",
    kind: "followup",
    label: "WhatsApp — Υπενθύμιση",
    body:
      "Καλησπέρα ξανά! Σας είχα στείλει πριν λίγες μέρες την ενδεικτική ιστοσελίδα για το {{business_name}}:\n{{demo_url}}\n\n" +
      "Προλάβατε να ρίξετε μια ματιά; Αν θέλετε αλλαγές (κείμενα, φωτογραφίες, χρώματα) τις κάνω χωρίς χρέωση πριν την ανεβάσουμε.",
  },
  {
    key: "viber_intro",
    channel: "viber",
    kind: "intro",
    label: "Viber — Πρώτη επαφή",
    body:
      "Καλησπέρα! Είμαι ο/η {{sender_name}}. Ετοίμασα μια δωρεάν ενδεικτική ιστοσελίδα για το {{business_name}} " +
      "με βάση τις εξαιρετικές κριτικές σας ({{rating}}★, {{review_count}} κριτικές):\n{{demo_url}}\n\n" +
      "Πείτε μου τη γνώμη σας — αν δεν σας ενδιαφέρει, δεν θα ξαναστείλω.",
  },
  {
    key: "viber_followup",
    channel: "viber",
    kind: "followup",
    label: "Viber — Υπενθύμιση",
    body:
      "Καλημέρα! Μια σύντομη υπενθύμιση για τη σελίδα του {{business_name}}: {{demo_url}}\n" +
      "Μπορώ να την προσαρμόσω όπως θέλετε. Θα χαρώ να τα πούμε!",
  },
  {
    key: "email_intro",
    channel: "email",
    kind: "intro",
    label: "Email — Πρώτη επαφή",
    subject: "Μια ιστοσελίδα για το {{business_name}} — έτοιμη για να τη δείτε",
    body:
      "Καλησπέρα σας,\n\n" +
      "ονομάζομαι {{sender_name}} και δημιουργώ ιστοσελίδες για τοπικές επιχειρήσεις.\n\n" +
      "Βρήκα το {{business_name}} στο Google Maps: {{rating}}★ από {{review_count}} κριτικές — οι πελάτες σας μιλούν " +
      "ιδιαίτερα για {{top_highlight}}. Παρατήρησα όμως ότι δεν υπάρχει δική σας ιστοσελίδα, οπότε όποιος ψάχνει " +
      "«{{category}} {{city}}» δεν βρίσκει εύκολα όλες τις πληροφορίες σας.\n\n" +
      "Ετοίμασα λοιπόν μια ενδεικτική σελίδα, χωρίς καμία δέσμευση:\n{{demo_url}}\n\n" +
      "Από τη σελίδα μπορείτε να μου ζητήσετε αλλαγές ή να την ανεβάσουμε με δικό σας domain.\n\n" +
      "Με εκτίμηση,\n{{sender_name}}\n\n" +
      "—\nΑν δεν επιθυμείτε άλλα μηνύματα, απαντήστε «ΔΙΑΓΡΑΦΗ» και δεν θα σας ξαναγράψω.",
  },
  {
    key: "email_followup",
    channel: "email",
    kind: "followup",
    label: "Email — Υπενθύμιση",
    subject: "Re: Ιστοσελίδα για το {{business_name}}",
    body:
      "Καλησπέρα σας,\n\n" +
      "επανέρχομαι σύντομα σχετικά με την ενδεικτική ιστοσελίδα του {{business_name}}:\n{{demo_url}}\n\n" +
      "Αν σας ενδιαφέρει, μπορώ να κάνω όποιες αλλαγές θέλετε και να είναι online μέσα σε λίγες μέρες.\n\n" +
      "Με εκτίμηση,\n{{sender_name}}\n\n" +
      "—\nΑν δεν επιθυμείτε άλλα μηνύματα, απαντήστε «ΔΙΑΓΡΑΦΗ».",
  },
  {
    key: "phone_script",
    channel: "phone",
    kind: "script",
    label: "Τηλέφωνο — Σενάριο κλήσης",
    body:
      "1. «Καλησπέρα, μιλάω με το {{business_name}}; Είμαι ο/η {{sender_name}}, φτιάχνω ιστοσελίδες για επιχειρήσεις στην {{city}}. Έχετε ένα λεπτό;»\n" +
      "2. «Είδα ότι έχετε {{rating}}★ από {{review_count}} κριτικές στο Google — οι πελάτες σας ξεχωρίζουν {{top_highlight}}.»\n" +
      "3. «Δεν βρήκα δική σας ιστοσελίδα, οπότε ετοίμασα ήδη μία ενδεικτική, δωρεάν. Να σας τη στείλω σε WhatsApp ή Viber;»\n" +
      "4. Αν ναι → στείλε {{demo_url}} και σημείωσε «Ενδιαφέρεται».\n" +
      "5. Αν όχι → «Κανένα πρόβλημα, ευχαριστώ για τον χρόνο σας!» και σημείωσε «Δεν ενδιαφέρεται».",
  },
];

export function getOutreachTemplate(key: string): OutreachTemplate | undefined {
  return DEFAULT_OUTREACH_TEMPLATES.find((t) => t.key === key);
}

export interface InterpolationResult {
  text: string;
  /** Μεταβλητές που υπήρχαν στο template αλλά έλειπε η τιμή τους */
  missing: TemplateVariable[];
  /** Άγνωστα placeholders (π.χ. τυπογραφικό λάθος) */
  unknown: string[];
}

const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/**
 * Αντικαθιστά {{placeholders}}. Λείπουσες τιμές γίνονται κενό
 * και αναφέρονται στο `missing` ώστε το UI να προειδοποιεί πριν την αποστολή.
 */
export function interpolateTemplate(template: string, vars: TemplateVars): InterpolationResult {
  const missing = new Set<TemplateVariable>();
  const unknown = new Set<string>();
  const known = new Set<string>(TEMPLATE_VARIABLES);

  const text = template
    .replace(PLACEHOLDER_RE, (_match, rawName: string) => {
      const name = rawName.toLowerCase();
      if (!known.has(name)) {
        unknown.add(rawName);
        return "";
      }
      const value = vars[name as TemplateVariable];
      if (value === null || value === undefined || String(value).trim() === "") {
        missing.add(name as TemplateVariable);
        return "";
      }
      return String(value);
    })
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([,.!;:])/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text, missing: [...missing], unknown: [...unknown] };
}

export function listTemplatePlaceholders(template: string): string[] {
  return [...new Set(Array.from(template.matchAll(PLACEHOLDER_RE), (m) => m[1]!.toLowerCase()))];
}

export const REVIEW_THEME_PHRASES: Record<ReviewTheme, { label: string; phrase: string }> = {
  speed: { label: "Ταχύτητα", phrase: "τη γρήγορη εξυπηρέτηση" },
  reliability: { label: "Αξιοπιστία", phrase: "την αξιοπιστία" },
  honesty_price: { label: "Τίμιες τιμές", phrase: "τις τίμιες τιμές" },
  cleanliness: { label: "Καθαριότητα", phrase: "την καθαριότητα" },
  friendliness: { label: "Φιλική εξυπηρέτηση", phrase: "τη φιλική εξυπηρέτηση" },
  expertise: { label: "Επαγγελματισμός", phrase: "τον επαγγελματισμό" },
  quality: { label: "Ποιότητα", phrase: "την ποιότητα" },
  atmosphere: { label: "Ατμόσφαιρα", phrase: "την ατμόσφαιρα" },
};

export function buildTemplateVars(input: {
  lead: Pick<LeadCandidate, "name" | "city" | "category" | "rating" | "review_count" | "sector_key">;
  demoUrl?: string | null;
  topTheme?: ReviewTheme | null;
  senderName?: string | null;
}): TemplateVars {
  const { lead } = input;
  return {
    business_name: lead.name,
    city: lead.city ?? "",
    category: (lead.category ?? getSectorProfile(lead.sector_key).label).toLowerCase(),
    demo_url: input.demoUrl ?? "",
    rating: lead.rating !== null ? formatRatingEl(lead.rating) : "",
    review_count: lead.review_count > 0 ? lead.review_count : "",
    top_highlight: input.topTheme ? REVIEW_THEME_PHRASES[input.topTheme].phrase : "την εξυπηρέτηση",
    sender_name: input.senderName ?? "",
  };
}

/** wa.me απαιτεί διεθνή μορφή χωρίς + και κενά. */
export function buildWhatsAppLink(phoneE164: string, text: string): string {
  const digits = phoneE164.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Το Viber δεν δέχεται προσυμπληρωμένο κείμενο για συγκεκριμένη επαφή: copy + άνοιγμα chat. */
export function buildViberChatLink(phoneE164: string): string {
  return `viber://chat?number=${encodeURIComponent(phoneE164)}`;
}

export function buildMailtoLink(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildTelLink(phoneE164: string): string {
  return `tel:${phoneE164}`;
}

export function buildDirectionsLink(input: { lat?: number | null; lng?: number | null; query?: string | null }): string {
  if (typeof input.lat === "number" && typeof input.lng === "number") {
    return `https://www.google.com/maps/dir/?api=1&destination=${input.lat},${input.lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(input.query ?? "")}`;
}

/**
 * Επόμενο follow-up: +N ημέρες (ίδια ώρα με την αποστολή), μεταφέρεται σε
 * Δευτέρα αν πέφτει Σάββατο ή Κυριακή.
 */
export function computeNextFollowup(from: Date = new Date(), days = 3): Date {
  const next = new Date(from.getTime());
  next.setDate(next.getDate() + days);
  const weekday = next.getDay();
  if (weekday === 6) next.setDate(next.getDate() + 2);
  else if (weekday === 0) next.setDate(next.getDate() + 1);
  return next;
}

export function isFollowupDue(
  lead: Pick<Lead, "next_followup_at" | "stage" | "do_not_contact">,
  now: Date = new Date(),
): boolean {
  if (lead.do_not_contact || !OPEN_LEAD_STAGES.includes(lead.stage) || !lead.next_followup_at) return false;
  return new Date(lead.next_followup_at).getTime() <= now.getTime();
}

/* ========================================================================== */
/* 13. ΜΟΡΦΟΠΟΙΗΣΗ & ΕΣΟΔΑ                                                    */
/* ========================================================================== */

const ratingFormatter = new Intl.NumberFormat("el-GR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const euroFormatter = new Intl.NumberFormat("el-GR", { style: "currency", currency: "EUR" });

export function formatRatingEl(rating: number): string {
  return ratingFormatter.format(rating);
}

export function formatEuro(amount: number): string {
  return euroFormatter.format(amount);
}

/** «1 κριτική» / «23 κριτικές» */
export function pluralizeReviews(count: number): string {
  return `${count} ${count === 1 ? "κριτική" : "κριτικές"}`;
}

/**
 * Το monthly_price είναι πάντα «ανά μήνα». Το billing_cycle καθορίζει μόνο
 * τη συχνότητα τιμολόγησης.
 */
export function invoiceAmount(sub: Pick<ClientSubscription, "monthly_price" | "billing_cycle">): number {
  return Math.round(sub.monthly_price * BILLING_CYCLE_MONTHS[sub.billing_cycle] * 100) / 100;
}

export interface RevenueSummary {
  mrr: number;
  arr: number;
  activeClients: number;
  pendingLaunch: number;
  pipelineMrr: number;
  setupFeesTotal: number;
}

export function computeRevenueSummary(
  subs: ReadonlyArray<Pick<ClientSubscription, "status" | "monthly_price" | "setup_fee">>,
): RevenueSummary {
  let mrr = 0;
  let activeClients = 0;
  let pendingLaunch = 0;
  let pipelineMrr = 0;
  let setupFeesTotal = 0;
  for (const s of subs) {
    const price = Number(s.monthly_price) || 0;
    if (s.status === "active") {
      mrr += price;
      activeClients += 1;
    } else if (s.status === "pending_launch") {
      pendingLaunch += 1;
      pipelineMrr += price;
    }
    if (s.status !== "cancelled") setupFeesTotal += Number(s.setup_fee) || 0;
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    mrr: r2(mrr),
    arr: r2(mrr * 12),
    activeClients,
    pendingLaunch,
    pipelineMrr: r2(pipelineMrr),
    setupFeesTotal: r2(setupFeesTotal),
  };
}

/* ========================================================================== */
/* 16. ΑΝΤΑΓΩΝΙΣΜΟΣ (competitor snapshot)                                     */
/* ========================================================================== */

export const CompetitorSnapshotSchema = z.object({
  checkedAt: z.string(),
  query: z.string(),
  radiusKm: z.number(),
  total: z.number().int().min(0),
  withWebsite: z.number().int().min(0),
  socialOnly: z.number().int().min(0),
  none: z.number().int().min(0),
  examples: z
    .array(
      z.object({
        name: z.string(),
        websiteUrl: z.string().nullable(),
        distanceKm: z.number().nullable(),
        rating: z.number().nullable(),
      }),
    )
    .max(5),
});
export type CompetitorSnapshot = z.infer<typeof CompetitorSnapshotSchema>;

/** Απόσταση σε km (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Πρόταση έτοιμη για το μήνυμα outreach, ή null αν τα στοιχεία είναι λίγα
 * για να πουν κάτι αξιόπιστο.
 */
export function competitorSentence(s: CompetitorSnapshot | null | undefined): string | null {
  if (!s || s.total < 3) return null;
  if (s.withWebsite === 0) {
    return `Από όσο είδα, καμία από τις ${s.total} κοντινές επιχειρήσεις του κλάδου σας δεν έχει ακόμα δική της ιστοσελίδα — είναι ευκαιρία να ξεχωρίσετε πρώτοι.`;
  }
  const verb = s.withWebsite === 1 ? "η 1 έχει ήδη δική της ιστοσελίδα" : `οι ${s.withWebsite} έχουν ήδη δική τους ιστοσελίδα`;
  return `Από τις ${s.total} κοντινές επιχειρήσεις του κλάδου σας, ${verb}.`;
}
