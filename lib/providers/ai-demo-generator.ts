/**
 * AI Demo Generator
 *
 * Lead -> DemoContentJSON (ελληνικά). Το LLM ΔΕΝ γράφει HTML/TSX: παράγει μόνο
 * δομημένο κείμενο που τροφοδοτεί τα modular templates ανά preset.
 *
 *  - MockAIProvider : κανόνες + ανάλυση κριτικών, ντετερμινιστικό, δωρεάν.
 *  - LLMAdapter     : Claude ή Gemini (μέσω JsonLLM). Ξεκινά από το
 *                     draft του Mock και ξαναγράφει ΜΟΝΟ το copy. Τα γεγονότα
 *                     (τηλέφωνο, ωράριο, κριτικές, βαθμολογία) δεν αγγίζονται.
 *                     Σε οποιοδήποτε σφάλμα επιστρέφει το draft.
 */

import { z } from "zod";

import { createJsonLLM, type JsonLLM } from "./json-llm";

import {
  type DemoContentJSON,
  type DemoFaq,
  type DemoHighlight,
  type DemoHoursDay,
  type DemoIcon,
  type DemoReview,
  type DemoSectionKey,
  type DemoService,
  type DemoTheme,
  type LeadCandidate,
  type OpeningHours,
  type PlaceReview,
  type PresetKey,
  type ReviewTheme,
  type Cta,
  DEMO_SECTION_KEYS,
  DemoContentSchema,
  REVIEW_THEMES,
  PRESET_STYLE_DEFAULTS,
  REVIEW_THEME_PHRASES,
  formatRatingEl,
  getSectorProfile,
  normalizeGreek,
  pluralizeReviews,
  slugify,
} from "@/types/domain";

/* ========================================================================== */
/* Είσοδος / Interface                                                       */
/* ========================================================================== */

/** Ό,τι χρειάζεται ο generator — ταιριάζει τόσο σε LeadCandidate όσο και σε Lead row. */
export type DemoSourceLead = Pick<
  LeadCandidate,
  | "name"
  | "category"
  | "sector_key"
  | "preset_key"
  | "city"
  | "area"
  | "address"
  | "lat"
  | "lng"
  | "phone"
  | "phone_e164"
  | "phone_is_mobile"
  | "email"
  | "google_maps_url"
  | "social_links"
  | "rating"
  | "review_count"
  | "reviews"
  | "photos"
  | "opening_hours"
>;

export interface DemoGenerationOptions {
  /** Παράκαμψη preset (αλλιώς από το lead) */
  presetKey?: PresetKey;
  /** Μετατρέπει photo ref (π.χ. Google Places) σε δημόσιο URL, π.χ. /api/photos?ref=... */
  resolvePhotoUrl?: (photo: LeadCandidate["photos"][number]) => string | null;
  now?: Date;
}

export interface DemoGenerationResult {
  content: DemoContentJSON;
  generator: "mock" | "llm";
  model: string | null;
  warnings: string[];
  analysis: ReviewAnalysis;
}

export interface AIProvider {
  readonly id: "mock" | "llm";
  readonly model: string | null;
  generateDemoContent(
    lead: DemoSourceLead,
    options?: DemoGenerationOptions,
  ): Promise<DemoGenerationResult>;
}

/* ========================================================================== */
/* Ανάλυση κριτικών (review-driven copywriting)                              */
/* ========================================================================== */

/** Ρίζες λέξεων (κανονικοποιημένες) ανά θέμα. Αντιστοίχιση στην αρχή λέξης. */
const THEME_STEMS: Record<ReviewTheme, readonly string[]> = {
  speed: [
    "γρηγορ",
    "αμεσ",
    "ταχυτ",
    "ταχυ",
    "αυθημερον",
    "στην ωρα",
    "χωρισ αναμον",
    "ιδια μερα",
    "συνεπ",
    "quick",
    "fast",
  ],
  reliability: [
    "αξιοπιστ",
    "εμπιστ",
    "σοβαρ",
    "χωρισ εκπληξ",
    "εγγυημεν",
    "σιγουρ",
    "reliable",
    "trust",
  ],
  honesty_price: [
    "τιμι",
    "εντιμ",
    "λογικ",
    "οικονομικ",
    "φθην",
    "προσιτ",
    "ανταγωνιστικ",
    "τιμεσ",
    "τιμη",
    "honest",
    "price",
  ],
  cleanliness: [
    "καθαρ",
    "πεντακαθαρ",
    "περιποιημεν",
    "υγιειν",
    "τακτοποιημ",
    "clean",
  ],
  friendliness: [
    "φιλικ",
    "ευγεν",
    "χαμογελ",
    "εξυπηρετικ",
    "ζεστ",
    "φιλοξεν",
    "υπομον",
    "friendly",
    "kind",
  ],
  expertise: [
    "επαγγελματ",
    "γνωσ",
    "εμπειρ",
    "εξειδικ",
    "αψογ",
    "αρτι",
    "ικαν",
    "μαστορ",
    "διαγνωσ",
    "professional",
    "expert",
  ],
  quality: [
    "νοστιμ",
    "πεντανοστιμ",
    "φρεσκ",
    "ποιοτ",
    "γευσ",
    "μεριδ",
    "σπιτικ",
    "αποτελεσμ",
    "quality",
    "fresh",
    "delicious",
  ],
  atmosphere: [
    "ατμοσφαιρ",
    "περιβαλλον",
    "θεα",
    "ησυχ",
    "αυλη",
    "διακοσμ",
    "cozy",
    "atmosphere",
  ],
};

const NORMALIZED_THEME_STEMS: ReadonlyArray<[ReviewTheme, string[]]> =
  REVIEW_THEMES.map((t) => [t, THEME_STEMS[t].map((s) => normalizeGreek(s))]);

export interface ThemeInsight {
  theme: ReviewTheme;
  /** Σε πόσες θετικές κριτικές εμφανίζεται */
  count: number;
  quotes: Array<{ text: string; author: string; rating: number }>;
}

export interface ReviewAnalysis {
  themes: ThemeInsight[];
  positiveCount: number;
  topTheme: ReviewTheme | null;
}

function matchesStem(
  normalizedText: string,
  tokens: string[],
  stem: string,
): boolean {
  if (stem.includes(" ")) return ` ${normalizedText} `.includes(` ${stem}`);
  return tokens.some((t) => t.startsWith(stem));
}

/** Κόβει την πρόταση της κριτικής που περιέχει το θέμα, για χρήση ως «απόδειξη». */
function extractQuote(
  text: string,
  stems: readonly string[],
  maxLength = 200,
): string {
  const sentences = text
    .split(/(?<=[.!;…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const hit =
    sentences.find((s) => {
      const n = normalizeGreek(s);
      return stems.some((stem) => matchesStem(n, n.split(" "), stem));
    }) ??
    sentences[0] ??
    text;
  return clip(hit, maxLength);
}

export function analyzeReviews(
  reviews: readonly PlaceReview[],
): ReviewAnalysis {
  const positive = reviews.filter(
    (r) => r.rating >= 4 && r.text.trim().length >= 15,
  );
  const insights = new Map<ReviewTheme, ThemeInsight>();

  for (const review of positive) {
    const normalized = normalizeGreek(review.text);
    const tokens = normalized.split(" ");
    for (const [theme, stems] of NORMALIZED_THEME_STEMS) {
      if (!stems.some((s) => matchesStem(normalized, tokens, s))) continue;
      const insight = insights.get(theme) ?? { theme, count: 0, quotes: [] };
      insight.count += 1;
      if (insight.quotes.length < 3) {
        insight.quotes.push({
          text: extractQuote(review.text, stems),
          author: review.author,
          rating: review.rating,
        });
      }
      insights.set(theme, insight);
    }
  }

  const themes = [...insights.values()].sort(
    (a, b) =>
      b.count - a.count ||
      REVIEW_THEMES.indexOf(a.theme) - REVIEW_THEMES.indexOf(b.theme),
  );
  return {
    themes,
    positiveCount: positive.length,
    topTheme: themes[0]?.theme ?? null,
  };
}

/* ========================================================================== */
/* Βοηθητικά κειμένου                                                         */
/* ========================================================================== */

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,.;:\s]+$/, "")}…`;
}

type CityGender = "f" | "m" | "n" | "np" | "fp";

const CITY_GENDERS: Record<string, CityGender> = {
  αθηνα: "f",
  θεσσαλονικη: "f",
  πατρα: "f",
  λαρισα: "f",
  καλαματα: "f",
  καβαλα: "f",
  κομοτηνη: "f",
  αλεξανδρουπολη: "f",
  ξανθη: "f",
  δραμα: "f",
  κατερινη: "f",
  καρδιτσα: "f",
  λαμια: "f",
  χαλκιδα: "f",
  κορινθοσ: "f",
  τριπολη: "f",
  αρτα: "f",
  πρεβεζα: "f",
  κερκυρα: "f",
  ροδοσ: "f",
  χιοσ: "f",
  μυτιληνη: "f",
  κοζανη: "f",
  βεροια: "f",
  εδεσσα: "f",
  γλυφαδα: "f",
  κηφισια: "f",
  καλλιθεα: "f",
  "νεα σμυρνη": "f",
  σπαρτη: "f",
  φλωρινα: "f",
  καστορια: "f",
  ηγουμενιτσα: "f",
  ναξοσ: "f",
  παροσ: "f",
  σαντορινη: "f",
  βολοσ: "m",
  πειραιασ: "m",
  πυργοσ: "m",
  "αγιοσ νικολαοσ": "m",
  πολυγυροσ: "m",
  ηρακλειο: "n",
  ρεθυμνο: "n",
  ναυπλιο: "n",
  περιστερι: "n",
  μαρουσι: "n",
  χαλανδρι: "n",
  αγρινιο: "n",
  αιγιο: "n",
  κιλκισ: "n",
  αργοσ: "n",
  μεσολογγι: "n",
  λουτρακι: "n",
  ιωαννινα: "np",
  χανια: "np",
  τρικαλα: "np",
  γιαννιτσα: "np",
  γρεβενα: "np",
  φαρσαλα: "np",
  σερρεσ: "fp",
  θηβα: "f",
  πτολεμαιδα: "f",
  // Νησιά/πόλεις σε -ος που είναι θηλυκά
  ζακυνθοσ: "f",
  σαμοσ: "f",
  κωσ: "f",
  ανδροσ: "f",
  τηνοσ: "f",
  μηλοσ: "f",
  συροσ: "f",
  θασοσ: "f",
  σκιαθοσ: "f",
  μυκονοσ: "f",
  λημνοσ: "f",
  καλυμνοσ: "f",
  ιθακη: "f",
  κεφαλονια: "f",
  λευκαδα: "f",
  αιγινα: "f",
  υδρα: "f",
  κρητη: "f",
  κυθηρα: "np",
};

function guessCityGender(normalized: string): CityGender {
  const last = normalized.split(" ").pop() ?? normalized;
  if (last.endsWith("οσ") || last.endsWith("ασ") || last.endsWith("ησ"))
    return "m";
  if (last.endsWith("ο") || last.endsWith("ι") || last.endsWith("ιο"))
    return "n";
  return "f";
}

/** «στην Αθήνα», «στη Λάρισα», «στο Ηράκλειο», «στον Βόλο», «στα Χανιά». */
export function cityLocative(city: string | null | undefined): string {
  if (!city?.trim()) return "στην περιοχή σας";
  const clean = city.trim();
  const normalized = normalizeGreek(clean);
  const gender = CITY_GENDERS[normalized] ?? guessCityGender(normalized);
  const first = normalized.charAt(0);
  const needsN =
    /^[αεηιουωκπτξψ]/.test(first) || /^(γκ|μπ|ντ|τσ|τζ)/.test(normalized);
  switch (gender) {
    case "f":
      // Θηλυκά σε -ος: Ρόδος -> στη Ρόδο, Κόρινθος -> στην Κόρινθο
      return `${needsN ? "στην" : "στη"} ${clean.replace(/([οό])ς$/u, "$1")}`;
    case "m": {
      // Αιτιατική αρσενικού: Βόλος -> Βόλο, Πειραιάς -> Πειραιά
      const acc = clean.replace(/([οό])ς$/u, "$1").replace(/([αάηή])ς$/u, "$1");
      return `στον ${acc}`;
    }
    case "n":
      return `στο ${clean}`;
    case "np":
      return `στα ${clean}`;
    case "fp":
      return `στις ${clean}`;
  }
}

/* ========================================================================== */
/* Sector presets                                                             */
/* ========================================================================== */

interface PresetDefinition {
  theme: DemoTheme;
  sectionOrder: DemoSectionKey[];
  primaryCtaLabel: string;
  bookingNoun: string;
  heroTitles: Partial<Record<ReviewTheme, string>> & { default: string };
  defaultSubtitle: string;
  highlightsTitle: string;
  servicesTitle: string;
  servicesIntro: string;
  aboutMission: string;
  fallbackHighlights: Array<Omit<DemoHighlight, "theme" | "evidence">>;
  faq: (ctx: CopyContext) => DemoFaq[];
  contactCtaTitle: string;
  footerTagline: string;
  processTitle: string;
  processSteps: Array<{ title: string; description: string }>;
}

interface CopyContext {
  name: string;
  city: string;
  inCity: string;
  phone: string | null;
  hasMobile: boolean;
  categoryLabel: string;
}

const PRESETS: Record<PresetKey, PresetDefinition> = {
  automotive_technical: {
    ...PRESET_STYLE_DEFAULTS.automotive_technical,
    primaryCtaLabel: "Κλείστε ραντεβού",
    bookingNoun: "ραντεβού",
    heroTitles: {
      speed: "Γρήγορο και σωστό service για το αυτοκίνητό σας",
      reliability: "Το συνεργείο που εμπιστεύεστε {inCity}",
      honesty_price: "Τίμια δουλειά, ξεκάθαρες τιμές {inCity}",
      expertise: "Σωστή διάγνωση και επισκευή από έμπειρα χέρια",
      default: "Φροντίδα αυτοκινήτου με συνέπεια {inCity}",
    },
    defaultSubtitle:
      "Service, επισκευές και διάγνωση βλαβών με ενημέρωση πριν από κάθε εργασία.",
    highlightsTitle: "Γιατί μας προτιμούν οι οδηγοί",
    servicesTitle: "Υπηρεσίες",
    servicesIntro:
      "Από το τακτικό service μέχρι τη διάγνωση βλαβών. Επικοινωνήστε μαζί μας για ό,τι χρειάζεται το όχημά σας.",
    aboutMission:
      "Στόχος μας είναι να φεύγετε με σιγουριά: εξηγούμε τι χρειάζεται το αυτοκίνητό σας, πόσο θα κοστίσει και πότε θα είναι έτοιμο.",
    fallbackHighlights: [
      {
        icon: "wrench",
        title: "Σωστή διάγνωση",
        description: "Εντοπίζουμε το πρόβλημα πριν αλλάξουμε οτιδήποτε.",
      },
      {
        icon: "shield",
        title: "Ενημέρωση πριν την εργασία",
        description: "Ξέρετε από πριν τι θα γίνει και τι θα κοστίσει.",
      },
      {
        icon: "clock",
        title: "Συνέπεια στον χρόνο",
        description: "Σεβόμαστε το πρόγραμμά σας και τα ραντεβού μας.",
      },
    ],
    faq: (c) => [
      {
        question: "Χρειάζεται ραντεβού;",
        answer: `Προτείνουμε να κλείνετε ραντεβού${c.phone ? ` στο ${c.phone}` : ""} ώστε να εξυπηρετηθείτε χωρίς αναμονή.`,
      },
      {
        question: "Μπορώ να μάθω το κόστος από πριν;",
        answer:
          "Ναι. Μετά τον έλεγχο σας ενημερώνουμε για τις απαραίτητες εργασίες και το κόστος πριν ξεκινήσουμε.",
      },
      {
        question: "Αναλαμβάνετε προετοιμασία για ΚΤΕΟ;",
        answer:
          "Επικοινωνήστε μαζί μας για να ελέγξουμε το όχημα και να σας πούμε τι χρειάζεται πριν τον έλεγχο.",
      },
      {
        question: "Πού βρίσκεστε;",
        answer: `Βρισκόμαστε ${c.inCity}. Θα βρείτε οδηγίες χάρτη στην ενότητα «Επικοινωνία».`,
      },
    ],
    contactCtaTitle: "Χρειάζεται έλεγχο το αυτοκίνητό σας;",
    footerTagline: "Αξιόπιστο service και επισκευές αυτοκινήτων.",
    processTitle: "Πώς δουλεύουμε",
    processSteps: [
      {
        title: "Ραντεβού",
        description:
          "Κλείνετε ώρα τηλεφωνικά, ώστε να εξυπηρετηθείτε χωρίς αναμονή.",
      },
      {
        title: "Διάγνωση",
        description:
          "Ελέγχουμε το όχημα και εντοπίζουμε την αιτία του προβλήματος.",
      },
      {
        title: "Ενημέρωση",
        description:
          "Σας εξηγούμε τι χρειάζεται και το κόστος πριν ξεκινήσουμε.",
      },
      {
        title: "Παράδοση",
        description: "Παραλαμβάνετε το αυτοκίνητο στον χρόνο που συμφωνήσαμε.",
      },
    ],
  },
  health_wellness: {
    ...PRESET_STYLE_DEFAULTS.health_wellness,
    primaryCtaLabel: "Κλείστε ραντεβού",
    bookingNoun: "ραντεβού",
    heroTitles: {
      expertise: "Φροντίδα με γνώση και προσοχή στη λεπτομέρεια",
      friendliness: "Φροντίδα με ανθρώπινο πρόσωπο {inCity}",
      cleanliness: "Ένας καθαρός, ήρεμος χώρος για τη φροντίδα σας",
      quality: "Ουσιαστικά αποτελέσματα για την υγεία σας",
      default: "Η υγεία και η ευεξία σας σε σίγουρα χέρια",
    },
    defaultSubtitle:
      "Εξατομικευμένη φροντίδα σε έναν φιλόξενο χώρο, με ραντεβού που σέβονται τον χρόνο σας.",
    highlightsTitle: "Τι ξεχωρίζουν οι επισκέπτες μας",
    servicesTitle: "Υπηρεσίες",
    servicesIntro:
      "Κάθε περιστατικό είναι διαφορετικό. Επικοινωνήστε μαζί μας για να βρούμε μαζί τη σωστή προσέγγιση.",
    aboutMission:
      "Πιστεύουμε σε μια προσωπική σχέση εμπιστοσύνης: ακούμε, εξηγούμε με απλά λόγια και σχεδιάζουμε τη φροντίδα με βάση τις δικές σας ανάγκες.",
    fallbackHighlights: [
      {
        icon: "heart",
        title: "Εξατομικευμένη φροντίδα",
        description: "Προσέγγιση προσαρμοσμένη σε κάθε άνθρωπο.",
      },
      {
        icon: "clock",
        title: "Ραντεβού χωρίς αναμονή",
        description: "Οργανωμένο πρόγραμμα που σέβεται τον χρόνο σας.",
      },
      {
        icon: "sparkles",
        title: "Φροντισμένος χώρος",
        description: "Καθαρό, ήρεμο περιβάλλον για να νιώθετε άνετα.",
      },
    ],
    faq: (c) => [
      {
        question: "Πώς κλείνω ραντεβού;",
        answer: `Τηλεφωνικά${c.phone ? ` στο ${c.phone}` : ""}${c.hasMobile ? " ή με μήνυμα σε WhatsApp/Viber" : ""}.`,
      },
      {
        question: "Τι πρέπει να έχω μαζί μου στην πρώτη επίσκεψη;",
        answer:
          "Αν υπάρχουν, φέρτε πρόσφατες εξετάσεις ή γνωματεύσεις ώστε να έχουμε πλήρη εικόνα.",
      },
      {
        question: "Πόσο διαρκεί ένα ραντεβού;",
        answer:
          "Η διάρκεια εξαρτάται από την υπηρεσία. Θα σας ενημερώσουμε κατά την κράτηση.",
      },
      {
        question: "Πού βρίσκεστε;",
        answer: `Βρισκόμαστε ${c.inCity}. Θα βρείτε χάρτη και οδηγίες στην ενότητα «Επικοινωνία».`,
      },
    ],
    contactCtaTitle: "Κλείστε το ραντεβού σας σήμερα",
    footerTagline: "Φροντίδα υγείας και ευεξίας με προσωπική προσέγγιση.",
    processTitle: "Η πρώτη σας επίσκεψη",
    processSteps: [
      {
        title: "Επικοινωνία",
        description: "Κλείνετε ραντεβού στην ώρα που σας εξυπηρετεί.",
      },
      {
        title: "Αξιολόγηση",
        description:
          "Συζητάμε το ιστορικό σας και κάνουμε προσεκτική εκτίμηση.",
      },
      {
        title: "Πρόγραμμα",
        description:
          "Σχεδιάζουμε μαζί το πλάνο που ταιριάζει στις ανάγκες σας.",
      },
      {
        title: "Παρακολούθηση",
        description: "Βλέπουμε την πρόοδο και προσαρμόζουμε όπου χρειάζεται.",
      },
    ],
  },
  hospitality_food: {
    ...PRESET_STYLE_DEFAULTS.hospitality_food,
    primaryCtaLabel: "Κάντε κράτηση",
    bookingNoun: "κράτηση",
    heroTitles: {
      quality: "Σπιτικές γεύσεις με φρέσκα υλικά {inCity}",
      atmosphere: "Καλό φαγητό, ζεστή ατμόσφαιρα {inCity}",
      friendliness: "Φιλοξενία όπως στο σπίτι σας",
      honesty_price: "Γενναιόδωρες μερίδες σε τίμιες τιμές",
      default: "Αυθεντικές γεύσεις {inCity}",
    },
    defaultSubtitle:
      "Ελάτε να μοιραστούμε καλό φαγητό και όμορφες στιγμές με φίλους και οικογένεια.",
    highlightsTitle: "Γιατί έρχονται ξανά και ξανά",
    servicesTitle: "Τι θα βρείτε",
    servicesIntro:
      "Το μενού αλλάζει με την εποχή. Ρωτήστε μας για τα πιάτα ημέρας.",
    aboutMission:
      "Μαγειρεύουμε με αγάπη και φρέσκα υλικά, όπως θα θέλαμε να τρώμε κι εμείς. Για εμάς κάθε τραπέζι είναι παρέα.",
    fallbackHighlights: [
      {
        icon: "utensils",
        title: "Φρέσκα υλικά",
        description: "Μαγειρεύουμε καθημερινά με προσοχή στην ποιότητα.",
      },
      {
        icon: "smile",
        title: "Ζεστή φιλοξενία",
        description: "Σας υποδεχόμαστε σαν να είστε στο σπίτι σας.",
      },
      {
        icon: "euro",
        title: "Τίμιες τιμές",
        description: "Γενναιόδωρες μερίδες χωρίς εκπλήξεις στον λογαριασμό.",
      },
    ],
    faq: (c) => [
      {
        question: "Χρειάζεται κράτηση;",
        answer: `Τα Σαββατοκύριακα προτείνουμε κράτηση${c.phone ? ` στο ${c.phone}` : ""}. Τις καθημερινές συνήθως υπάρχει διαθεσιμότητα.`,
      },
      {
        question: "Έχετε επιλογές για χορτοφάγους;",
        answer:
          "Ναι, το μενού μας περιλαμβάνει πιάτα χωρίς κρέας. Ρωτήστε μας για τις επιλογές της ημέρας.",
      },
      {
        question: "Δέχεστε μεγάλες παρέες ή εκδηλώσεις;",
        answer:
          "Ευχαρίστως! Επικοινωνήστε μαζί μας εγκαίρως για να οργανώσουμε το τραπέζι σας.",
      },
      {
        question: "Πού βρίσκεστε;",
        answer: `Βρισκόμαστε ${c.inCity}. Θα βρείτε οδηγίες χάρτη στην ενότητα «Επικοινωνία».`,
      },
    ],
    contactCtaTitle: "Κρατήστε το τραπέζι σας",
    footerTagline: "Καλό φαγητό, καλή παρέα.",
    processTitle: "Η εμπειρία",
    processSteps: [
      {
        title: "Κράτηση",
        description: "Ένα τηλεφώνημα αρκεί για να σας κρατήσουμε τραπέζι.",
      },
      {
        title: "Υποδοχή",
        description: "Σας υποδεχόμαστε σαν να ερχόσασταν στο σπίτι μας.",
      },
      {
        title: "Τραπέζι",
        description:
          "Πιάτα της ημέρας και αγαπημένες γεύσεις για όλη την παρέα.",
      },
    ],
  },
  local_services: {
    ...PRESET_STYLE_DEFAULTS.local_services,
    primaryCtaLabel: "Επικοινωνήστε μαζί μας",
    bookingNoun: "ραντεβού",
    heroTitles: {
      reliability: "Αξιόπιστη εξυπηρέτηση {inCity}",
      expertise: "Επαγγελματισμός και γνώση στην υπηρεσία σας",
      friendliness: "Εξυπηρέτηση με χαμόγελο {inCity}",
      speed: "Γρήγορες λύσεις χωρίς ταλαιπωρία",
      default: "Η τοπική σας επιλογή {inCity}",
    },
    defaultSubtitle:
      "Ποιοτικές υπηρεσίες με προσωπική εξυπηρέτηση και σεβασμό στον χρόνο σας.",
    highlightsTitle: "Τι εκτιμούν οι πελάτες μας",
    servicesTitle: "Υπηρεσίες",
    servicesIntro:
      "Επικοινωνήστε μαζί μας για να συζητήσουμε τι ακριβώς χρειάζεστε.",
    aboutMission:
      "Δουλεύουμε με συνέπεια και διαφάνεια, ώστε κάθε πελάτης να ξέρει από την αρχή τι να περιμένει.",
    fallbackHighlights: [
      {
        icon: "check",
        title: "Συνέπεια",
        description: "Τηρούμε ό,τι συμφωνούμε, στην ώρα του.",
      },
      {
        icon: "smile",
        title: "Προσωπική εξυπηρέτηση",
        description: "Σας ακούμε και προσαρμοζόμαστε στις ανάγκες σας.",
      },
      {
        icon: "euro",
        title: "Ξεκάθαρες τιμές",
        description: "Γνωρίζετε το κόστος από πριν.",
      },
    ],
    faq: (c) => [
      {
        question: "Πώς μπορώ να κλείσω ραντεβού;",
        answer: `Καλέστε μας${c.phone ? ` στο ${c.phone}` : ""}${c.hasMobile ? " ή στείλτε μήνυμα σε WhatsApp/Viber" : ""}.`,
      },
      {
        question: "Πόσο κοστίζει μια υπηρεσία;",
        answer:
          "Το κόστος εξαρτάται από τις ανάγκες σας. Επικοινωνήστε μαζί μας για μια ξεκάθαρη προσφορά.",
      },
      {
        question: "Εξυπηρετείτε και κοντινές περιοχές;",
        answer: `Εξυπηρετούμε πελάτες ${c.inCity} και τις γύρω περιοχές.`,
      },
    ],
    contactCtaTitle: "Ας μιλήσουμε για ό,τι χρειάζεστε",
    footerTagline: "Τοπική επιχείρηση, προσωπική εξυπηρέτηση.",
    processTitle: "Πώς δουλεύουμε",
    processSteps: [
      {
        title: "Επικοινωνία",
        description: "Μας λέτε τι χρειάζεστε, τηλεφωνικά ή με μήνυμα.",
      },
      {
        title: "Πρόταση",
        description: "Σας προτείνουμε τη λύση που σας ταιριάζει, με σαφήνεια.",
      },
      {
        title: "Εξυπηρέτηση",
        description: "Αναλαμβάνουμε με προσοχή και συνέπεια στον χρόνο.",
      },
    ],
  },
};

export function getPresetDefinition(
  key: PresetKey,
): Readonly<PresetDefinition> {
  return PRESETS[key];
}

/** Τυπικές υπηρεσίες ανά υπο-κλάδο — ενδεικτικές, επεξεργάσιμες στο Studio. */
const SERVICE_CATALOG: Record<string, DemoService[]> = {
  auto_repair: [
    {
      name: "Service & αλλαγή λαδιών",
      description:
        "Τακτική συντήρηση σύμφωνα με τις προδιαγραφές του κατασκευαστή.",
      icon: "wrench",
    },
    {
      name: "Διάγνωση βλαβών",
      description: "Ηλεκτρονικός έλεγχος και εντοπισμός προβλημάτων.",
      icon: "bolt",
    },
    {
      name: "Φρένα & ανάρτηση",
      description:
        "Έλεγχος και αντικατάσταση τακακιών, δισκόπλακων, αμορτισέρ.",
      icon: "shield",
    },
    {
      name: "Συμπλέκτης & κιβώτιο",
      description: "Επισκευή και αντικατάσταση συστημάτων μετάδοσης.",
      icon: "car",
    },
    {
      name: "Προετοιμασία για ΚΤΕΟ",
      description: "Προέλεγχος ώστε το όχημα να περάσει χωρίς εκπλήξεις.",
      icon: "check",
    },
  ],
  auto_body: [
    {
      name: "Φανοποιία",
      description: "Αποκατάσταση ζημιών από τρακαρίσματα και χτυπήματα.",
      icon: "car",
    },
    {
      name: "Βαφές αυτοκινήτων",
      description: "Βαφή σε θάλαμο με ταίριασμα χρώματος.",
      icon: "sparkles",
    },
    {
      name: "Επισκευή προφυλακτήρων",
      description: "Επισκευή πλαστικών μερών χωρίς αντικατάσταση όπου γίνεται.",
      icon: "wrench",
    },
    {
      name: "Γυάλισμα & περιποίηση",
      description: "Αναζωογόνηση της βαφής και προστασία.",
      icon: "star",
    },
  ],
  auto_electric_ac: [
    {
      name: "Ηλεκτρολογικός έλεγχος",
      description: "Διάγνωση ηλεκτρικών και ηλεκτρονικών συστημάτων.",
      icon: "bolt",
    },
    {
      name: "Air condition αυτοκινήτου",
      description: "Έλεγχος, γέμισμα και επισκευή κλιματισμού.",
      icon: "leaf",
    },
    {
      name: "Μπαταρίες & μίζες",
      description: "Έλεγχος και αντικατάσταση μπαταρίας, μίζας, δυναμό.",
      icon: "car",
    },
    {
      name: "Φώτα & αισθητήρες",
      description: "Επισκευή φωτισμού και αισθητήρων.",
      icon: "check",
    },
  ],
  tires: [
    {
      name: "Ελαστικά",
      description: "Πώληση και τοποθέτηση ελαστικών για όλα τα οχήματα.",
      icon: "car",
    },
    {
      name: "Ζυγοστάθμιση",
      description: "Ηλεκτρονική ζυγοστάθμιση τροχών.",
      icon: "check",
    },
    {
      name: "Ευθυγράμμιση",
      description: "Σωστή γεωμετρία για ασφαλή οδήγηση και λιγότερη φθορά.",
      icon: "wrench",
    },
    {
      name: "Επισκευή κλαταρίσματος",
      description: "Γρήγορη επισκευή όπου είναι ασφαλές.",
      icon: "bolt",
    },
  ],
  physiotherapy: [
    {
      name: "Μυοσκελετικά προβλήματα",
      description: "Αντιμετώπιση πόνου σε μέση, αυχένα, ώμους και γόνατα.",
      icon: "heart",
    },
    {
      name: "Αθλητικές κακώσεις",
      description: "Αποκατάσταση και επιστροφή στη δραστηριότητα.",
      icon: "bolt",
    },
    {
      name: "Μετεγχειρητική αποκατάσταση",
      description: "Πρόγραμμα αποκατάστασης μετά από χειρουργείο.",
      icon: "shield",
    },
    {
      name: "Θεραπευτική άσκηση",
      description: "Εξατομικευμένο πρόγραμμα ενδυνάμωσης.",
      icon: "check",
    },
  ],
  dental: [
    {
      name: "Προληπτικός έλεγχος & καθαρισμός",
      description: "Τακτική φροντίδα για υγιή δόντια και ούλα.",
      icon: "sparkles",
    },
    {
      name: "Σφραγίσματα",
      description: "Αισθητικές αποκαταστάσεις.",
      icon: "check",
    },
    {
      name: "Λεύκανση",
      description: "Πιο λαμπερό χαμόγελο με ασφαλείς μεθόδους.",
      icon: "star",
    },
    {
      name: "Παιδοδοντία",
      description: "Φροντίδα για τους μικρούς μας φίλους.",
      icon: "smile",
    },
  ],
  medical: [
    {
      name: "Κλινική εξέταση",
      description: "Ολοκληρωμένη αξιολόγηση και καθοδήγηση.",
      icon: "stethoscope",
    },
    {
      name: "Προληπτικός έλεγχος",
      description: "Τακτικός έλεγχος για την πρόληψη.",
      icon: "shield",
    },
    {
      name: "Παρακολούθηση",
      description: "Συνεχής φροντίδα και επανεκτιμήσεις.",
      icon: "heart",
    },
  ],
  beauty: [
    {
      name: "Περιποίηση προσώπου",
      description: "Θεραπείες καθαρισμού και ενυδάτωσης.",
      icon: "sparkles",
    },
    {
      name: "Μανικιούρ & πεντικιούρ",
      description: "Περιποίηση νυχιών με προσοχή στη λεπτομέρεια.",
      icon: "star",
    },
    {
      name: "Αποτρίχωση",
      description: "Λύσεις αποτρίχωσης για όλο το σώμα.",
      icon: "check",
    },
    { name: "Μασάζ", description: "Χαλάρωση και ευεξία.", icon: "heart" },
  ],
  dietitian: [
    {
      name: "Εξατομικευμένο πρόγραμμα διατροφής",
      description: "Πρόγραμμα με βάση τις ανάγκες και τους στόχους σας.",
      icon: "leaf",
    },
    {
      name: "Διαχείριση βάρους",
      description: "Σταδιακή, βιώσιμη αλλαγή συνηθειών.",
      icon: "check",
    },
    {
      name: "Αθλητική διατροφή",
      description: "Διατροφή για απόδοση και αποκατάσταση.",
      icon: "bolt",
    },
  ],
  taverna: [
    {
      name: "Μαγειρευτά ημέρας",
      description: "Σπιτικά φαγητά που αλλάζουν καθημερινά.",
      icon: "utensils",
    },
    {
      name: "Ψητά στα κάρβουνα",
      description: "Μπριζόλες, παϊδάκια, μπιφτέκια και λουκάνικο.",
      icon: "star",
    },
    {
      name: "Μεζέδες & σαλάτες",
      description: "Για να μοιραστείτε με την παρέα.",
      icon: "leaf",
    },
    {
      name: "Κρασί & τσίπουρο",
      description: "Επιλογές για να συνοδεύσετε το φαγητό σας.",
      icon: "heart",
    },
  ],
  cafe: [
    {
      name: "Καφές",
      description: "Espresso, φίλτρου και κρύοι καφέδες.",
      icon: "star",
    },
    {
      name: "Brunch",
      description: "Πιάτα για πρωινό και μεσημεριανό.",
      icon: "utensils",
    },
    {
      name: "Γλυκά",
      description: "Γλυκές επιλογές για να συνοδεύσετε τον καφέ σας.",
      icon: "heart",
    },
  ],
  street_food: [
    {
      name: "Τυλιχτά & πιάτα",
      description: "Κλασικές γεύσεις, φρεσκοψημένες.",
      icon: "utensils",
    },
    {
      name: "Take away",
      description: "Πάρτε το φαγητό σας μαζί σας.",
      icon: "bolt",
    },
    {
      name: "Παραγγελίες για παρέες",
      description: "Επικοινωνήστε για μεγαλύτερες ποσότητες.",
      icon: "smile",
    },
  ],
  bakery: [
    {
      name: "Ψωμί & αρτοσκευάσματα",
      description: "Φρέσκο κάθε μέρα.",
      icon: "leaf",
    },
    {
      name: "Γλυκά & τούρτες",
      description: "Για κάθε περίσταση, και κατά παραγγελία.",
      icon: "heart",
    },
    {
      name: "Πίτες",
      description: "Σπιτικές πίτες για πρωινό και σνακ.",
      icon: "utensils",
    },
  ],
  hair_salon: [
    {
      name: "Κούρεμα & χτένισμα",
      description: "Γυναικεία και ανδρικά κουρέματα.",
      icon: "scissors",
    },
    {
      name: "Βαφή & ανταύγειες",
      description: "Χρώμα προσαρμοσμένο στο στυλ σας.",
      icon: "sparkles",
    },
    {
      name: "Θεραπείες μαλλιών",
      description: "Περιποίηση και αναδόμηση.",
      icon: "heart",
    },
    {
      name: "Νυφικά & βραδινά χτενίσματα",
      description: "Για τις ξεχωριστές σας στιγμές.",
      icon: "star",
    },
  ],
  barber: [
    {
      name: "Ανδρικό κούρεμα",
      description: "Κλασικά και μοντέρνα κουρέματα.",
      icon: "scissors",
    },
    {
      name: "Περιποίηση γενειάδας",
      description: "Ξύρισμα και σχηματισμός.",
      icon: "star",
    },
    {
      name: "Παιδικό κούρεμα",
      description: "Για τους μικρούς μας πελάτες.",
      icon: "smile",
    },
  ],
  accounting: [
    {
      name: "Φορολογικές δηλώσεις",
      description: "Ε1, Ε2, Ε9 και ΕΝΦΙΑ για ιδιώτες.",
      icon: "briefcase",
    },
    {
      name: "Λογιστική υποστήριξη επιχειρήσεων",
      description: "Τήρηση βιβλίων και περιοδικές δηλώσεις.",
      icon: "check",
    },
    {
      name: "Μισθοδοσία",
      description: "Διαχείριση μισθοδοσίας και ΕΡΓΑΝΗ.",
      icon: "euro",
    },
    {
      name: "Σύσταση επιχείρησης",
      description: "Καθοδήγηση από την έναρξη εργασιών.",
      icon: "star",
    },
  ],
  legal: [
    {
      name: "Αστικό δίκαιο",
      description: "Συμβάσεις, μισθώσεις, διαφορές.",
      icon: "briefcase",
    },
    {
      name: "Οικογενειακό δίκαιο",
      description: "Υποθέσεις οικογενειακού δικαίου με διακριτικότητα.",
      icon: "heart",
    },
    {
      name: "Ακίνητα",
      description: "Έλεγχος τίτλων και μεταβιβάσεις.",
      icon: "shield",
    },
  ],
  home_services: [
    {
      name: "Επισκευές & βλάβες",
      description: "Άμεση ανταπόκριση σε βλάβες του σπιτιού.",
      icon: "wrench",
    },
    {
      name: "Εγκαταστάσεις",
      description: "Νέες εγκαταστάσεις με σωστές προδιαγραφές.",
      icon: "bolt",
    },
    {
      name: "Συντήρηση",
      description: "Τακτικός έλεγχος για να αποφύγετε προβλήματα.",
      icon: "check",
    },
    {
      name: "Δωρεάν εκτίμηση",
      description: "Ενημέρωση για το κόστος πριν ξεκινήσουμε.",
      icon: "euro",
    },
  ],
  fitness: [
    {
      name: "Ομαδικά προγράμματα",
      description: "Προπονήσεις σε μικρές ομάδες.",
      icon: "smile",
    },
    {
      name: "Personal training",
      description: "Εξατομικευμένη καθοδήγηση.",
      icon: "bolt",
    },
    {
      name: "Pilates / Yoga",
      description: "Ενδυνάμωση, ευλυγισία και ισορροπία.",
      icon: "leaf",
    },
  ],
  generic: [
    {
      name: "Κύρια υπηρεσία",
      description: "Περιγράψτε εδώ τη βασική σας υπηρεσία.",
      icon: "star",
    },
    {
      name: "Συμβουλευτική",
      description: "Σας καθοδηγούμε στην καλύτερη λύση.",
      icon: "briefcase",
    },
    {
      name: "Υποστήριξη",
      description: "Είμαστε δίπλα σας και μετά την εξυπηρέτηση.",
      icon: "check",
    },
  ],
};

const THEME_ICONS: Record<ReviewTheme, DemoIcon> = {
  speed: "bolt",
  reliability: "shield",
  honesty_price: "euro",
  cleanliness: "sparkles",
  friendliness: "smile",
  expertise: "wrench",
  quality: "star",
  atmosphere: "heart",
};

const THEME_HIGHLIGHT_COPY: Record<
  ReviewTheme,
  { title: string; description: string }
> = {
  speed: {
    title: "Γρήγορη εξυπηρέτηση",
    description:
      "Οι πελάτες μας ξεχωρίζουν την ταχύτητα και τη συνέπεια στον χρόνο.",
  },
  reliability: {
    title: "Αξιοπιστία",
    description: "Πελάτες που μας εμπιστεύονται ξανά και ξανά.",
  },
  honesty_price: {
    title: "Τίμιες τιμές",
    description: "Ξεκάθαρο κόστος, χωρίς εκπλήξεις.",
  },
  cleanliness: {
    title: "Καθαριότητα",
    description: "Ένας προσεγμένος, πεντακάθαρος χώρος.",
  },
  friendliness: {
    title: "Φιλική εξυπηρέτηση",
    description: "Ευγένεια και χαμόγελο σε κάθε επίσκεψη.",
  },
  expertise: {
    title: "Επαγγελματισμός",
    description: "Γνώση και εμπειρία που φαίνεται στο αποτέλεσμα.",
  },
  quality: {
    title: "Ποιότητα",
    description: "Προσοχή στη λεπτομέρεια σε ό,τι κάνουμε.",
  },
  atmosphere: {
    title: "Όμορφη ατμόσφαιρα",
    description: "Ένας χώρος όπου νιώθετε άνετα.",
  },
};

const ICON_BY_PRESET: Record<PresetKey, DemoIcon> = {
  automotive_technical: "car",
  health_wellness: "stethoscope",
  hospitality_food: "utensils",
  local_services: "briefcase",
};

/* ========================================================================== */
/* Ωράριο                                                                     */
/* ========================================================================== */

const ISO_DAY_LABELS = [
  "Δευτέρα",
  "Τρίτη",
  "Τετάρτη",
  "Πέμπτη",
  "Παρασκευή",
  "Σάββατο",
  "Κυριακή",
] as const;

/** Google day (0=Κυρ) -> ISO (1=Δευ ... 7=Κυρ) */
const toIsoDay = (googleDay: number) => (googleDay === 0 ? 7 : googleDay);

export function buildHoursDays(hours: OpeningHours | null): {
  days: DemoHoursDay[];
  note: string | null;
} {
  if (!hours) return { days: [], note: null };
  if (hours.alwaysOpen) {
    return {
      days: ISO_DAY_LABELS.map((label, i) => ({
        isoDay: i + 1,
        label,
        isOpen: true,
        ranges: [{ open: "00:00", close: "24:00" }],
      })),
      note: "Ανοιχτά 24 ώρες, 7 ημέρες την εβδομάδα.",
    };
  }
  if (!hours.periods.length) {
    return {
      days: [],
      note: hours.weekdayText.length
        ? clip(hours.weekdayText.join(" · "), 200)
        : null,
    };
  }
  const days: DemoHoursDay[] = ISO_DAY_LABELS.map((label, i) => {
    const isoDay = i + 1;
    const ranges = hours.periods
      .filter((p) => toIsoDay(p.day) === isoDay)
      .sort((a, b) => a.open.localeCompare(b.open))
      .slice(0, 4)
      .map((p) => ({ open: p.open, close: p.close }));
    return { isoDay, label, isOpen: ranges.length > 0, ranges };
  });
  return { days, note: null };
}

/* ========================================================================== */
/* Rule-based draft (MockAIProvider)                                          */
/* ========================================================================== */

function pickDemoReviews(
  reviews: readonly PlaceReview[],
  analysis: ReviewAnalysis,
  limit = 6,
): DemoReview[] {
  const themedAuthors = new Set(
    analysis.themes.flatMap((t) => t.quotes.map((q) => q.author)),
  );
  return [...reviews]
    .filter((r) => r.rating >= 4 && r.text.trim().length >= 25)
    .sort(
      (a, b) =>
        Number(themedAuthors.has(b.author)) -
          Number(themedAuthors.has(a.author)) ||
        b.rating - a.rating ||
        Math.abs(a.text.length - 180) - Math.abs(b.text.length - 180),
    )
    .slice(0, limit)
    .map((r) => ({
      author: clip(r.author || "Πελάτης", 80),
      rating: r.rating,
      text: clip(r.text, 600),
      relativeTime: r.relativeTime ? clip(r.relativeTime, 60) : null,
    }));
}

function buildHighlights(
  preset: PresetDefinition,
  analysis: ReviewAnalysis,
): DemoHighlight[] {
  // Κάθε απόσπασμα κριτικής χρησιμοποιείται μία φορά (μια κριτική συχνά ταιριάζει σε πολλά θέματα).
  const usedQuotes = new Set<string>();
  const fromReviews: DemoHighlight[] = analysis.themes
    .slice(0, 3)
    .map((insight) => {
      const quote = insight.quotes.find((q) => !usedQuotes.has(q.text));
      if (quote) usedQuotes.add(quote.text);
      return {
        icon: THEME_ICONS[insight.theme],
        title: THEME_HIGHLIGHT_COPY[insight.theme].title,
        description: THEME_HIGHLIGHT_COPY[insight.theme].description,
        theme: insight.theme,
        evidence: quote
          ? { quote: clip(quote.text, 220), author: clip(quote.author, 80) }
          : null,
      };
    });
  const usedTitles = new Set(fromReviews.map((h) => h.title));
  const fill = preset.fallbackHighlights
    .filter((h) => !usedTitles.has(h.title))
    .map((h) => ({ ...h, theme: null, evidence: null }));
  return [...fromReviews, ...fill].slice(0, 3);
}

function buildCtas(
  lead: DemoSourceLead,
  preset: PresetDefinition,
): { primary: Cta; secondary: Cta | null } {
  const directions: Cta | null =
    lead.google_maps_url ||
    (lead.lat !== null && lead.lng !== null) ||
    lead.address
      ? { label: "Οδηγίες χάρτη", action: "directions", target: null }
      : null;
  if (lead.phone_e164) {
    return {
      primary: {
        label: lead.phone_is_mobile ? preset.primaryCtaLabel : "Καλέστε μας",
        action: "call",
        target: null,
      },
      secondary: lead.phone_is_mobile
        ? { label: "Μήνυμα σε WhatsApp", action: "whatsapp", target: null }
        : directions,
    };
  }
  if (lead.email) {
    return {
      primary: { label: "Στείλτε email", action: "email", target: null },
      secondary: directions,
    };
  }
  return {
    primary: directions ?? {
      label: "Δείτε τις υπηρεσίες",
      action: "anchor",
      target: "#services",
    },
    secondary: directions
      ? { label: "Δείτε τις υπηρεσίες", action: "anchor", target: "#services" }
      : null,
  };
}

export function buildRuleBasedDemo(
  lead: DemoSourceLead,
  options: DemoGenerationOptions = {},
): {
  content: DemoContentJSON;
  analysis: ReviewAnalysis;
} {
  const presetKey = options.presetKey ?? lead.preset_key;
  const preset = PRESETS[presetKey];
  const sector = getSectorProfile(lead.sector_key);
  const analysis = analyzeReviews(lead.reviews);
  const now = options.now ?? new Date();

  const name = clip(lead.name, 200);
  const city = lead.city?.trim() ?? "";
  const inCity = cityLocative(city);
  const categoryLabel = clip(lead.category?.trim() || sector.label, 120);
  const ctx: CopyContext = {
    name,
    city,
    inCity,
    phone: lead.phone,
    hasMobile: lead.phone_is_mobile,
    categoryLabel,
  };

  // Hero
  const topTheme = analysis.topTheme;
  const titleTemplate =
    (topTheme && preset.heroTitles[topTheme]) || preset.heroTitles.default;
  const heroTitle = clip(titleTemplate.replace("{inCity}", inCity), 120);

  const hasSocialProof = lead.rating !== null && lead.review_count >= 5;
  const themePhrases = analysis.themes
    .slice(0, 2)
    .map((t) => REVIEW_THEME_PHRASES[t.theme].phrase);
  let subtitle = preset.defaultSubtitle;
  if (hasSocialProof) {
    const proof = `${formatRatingEl(lead.rating!)}★ από ${pluralizeReviews(lead.review_count)} στο Google.`;
    subtitle = themePhrases.length
      ? `${proof} Οι πελάτες μας ξεχωρίζουν ${themePhrases.join(" και ")}.`
      : `${proof} ${preset.defaultSubtitle}`;
  }

  const ctas = buildCtas(lead, preset);

  // Photos
  const resolvePhoto =
    options.resolvePhotoUrl ??
    ((p: LeadCandidate["photos"][number]) => p.url ?? null);
  const photoUrls = lead.photos
    .map((p) => resolvePhoto(p))
    .filter((u): u is string => Boolean(u));

  // About — πρώτο πληθυντικό πρόσωπο: αποφεύγει λάθη άρθρου με ονόματα όπως «Του Θανάση».
  const showArea = Boolean(lead.area) && normalizeGreek(lead.area) !== "κεντρο";
  const aboutParagraphs = [
    city
      ? `Βρισκόμαστε ${inCity}${showArea ? ` (${lead.area})` : ""} και εξυπηρετούμε πελάτες από όλη την ευρύτερη περιοχή.`
      : "Είμαστε μια τοπική επιχείρηση που εξυπηρετεί πελάτες από όλη την ευρύτερη περιοχή.",
    preset.aboutMission,
  ];
  if (hasSocialProof) {
    aboutParagraphs.push(
      `Η καλύτερη σύσταση για εμάς είναι οι ίδιοι οι πελάτες μας: ${formatRatingEl(lead.rating!)}★ από ${pluralizeReviews(lead.review_count)} στο Google.`,
    );
  }

  const services = (
    SERVICE_CATALOG[sector.key] ?? SERVICE_CATALOG.generic!
  ).map((s) => ({ ...s }));
  const hours = buildHoursDays(lead.opening_hours);
  const reviews = pickDemoReviews(lead.reviews, analysis);
  const highlights = buildHighlights(preset, analysis);
  const faq = preset
    .faq(ctx)
    .map((f) => ({
      question: clip(f.question, 160),
      answer: clip(f.answer, 600),
    }));

  const enabled = Object.fromEntries(
    DEMO_SECTION_KEYS.map((k) => [k, true]),
  ) as Record<DemoSectionKey, boolean>;
  enabled.reviews = reviews.length > 0;
  enabled.gallery = photoUrls.length >= 2;
  enabled.hours = hours.days.length > 0 || Boolean(hours.note);

  const seoTitle = clip(
    `${name} | ${categoryLabel}${city ? ` ${city}` : ""}`,
    70,
  );
  const seoDescription = clip(
    `${name}: ${categoryLabel.toLowerCase()} ${inCity}.${hasSocialProof ? ` ${formatRatingEl(lead.rating!)}★ από ${pluralizeReviews(lead.review_count)}.` : ""}${lead.phone ? ` Τηλ. ${lead.phone}.` : ""}`,
    170,
  );

  const content: DemoContentJSON = {
    schemaVersion: 1,
    meta: {
      businessName: name,
      category: categoryLabel,
      city: clip(city, 120),
      presetKey,
      sectorKey: sector.key,
      language: "el",
      seoTitle,
      seoDescription,
      generatedAt: now.toISOString(),
      generator: "mock",
    },
    theme: { ...preset.theme },
    sections: { order: [...preset.sectionOrder], enabled },
    hero: {
      eyebrow: clip(`${categoryLabel}${city ? ` · ${city}` : ""}`, 80),
      title: heroTitle,
      subtitle: clip(subtitle, 320),
      primaryCta: ctas.primary,
      secondaryCta: ctas.secondary,
      badge: hasSocialProof
        ? {
            rating: lead.rating!,
            reviewCount: lead.review_count,
            label: `${formatRatingEl(lead.rating!)} στο Google`,
          }
        : null,
      imageUrl: photoUrls[0] ?? null,
    },
    highlights: { title: preset.highlightsTitle, items: highlights },
    services: {
      title: preset.servicesTitle,
      intro: preset.servicesIntro,
      items: services,
    },
    about: {
      title: "Λίγα λόγια για εμάς",
      paragraphs: aboutParagraphs.map((p) => clip(p, 900)),
      imageUrl: photoUrls[1] ?? null,
    },
    reviews: {
      title: "Τι λένε οι πελάτες μας",
      aggregate:
        lead.rating !== null && lead.review_count > 0
          ? {
              rating: lead.rating,
              count: lead.review_count,
              sourceLabel: "Google",
            }
          : null,
      items: reviews,
    },
    gallery: {
      title: "Φωτογραφίες",
      images: photoUrls
        .slice(0, 12)
        .map((url, i) => ({
          url,
          alt: clip(`${name} — φωτογραφία ${i + 1}`, 160),
        })),
    },
    process: {
      title: preset.processTitle,
      steps: preset.processSteps.map((st) => ({ ...st })),
    },
    faq: { title: "Συχνές ερωτήσεις", items: faq },
    hours: { title: "Ωράριο λειτουργίας", days: hours.days, note: hours.note },
    contact: {
      title: "Επικοινωνία",
      ctaTitle: preset.contactCtaTitle,
      ctaText: clip(
        lead.phone
          ? `Καλέστε μας στο ${lead.phone}${lead.phone_is_mobile ? " ή στείλτε μήνυμα σε WhatsApp/Viber" : ""} για ${preset.bookingNoun} ή οποιαδήποτε πληροφορία.`
          : `Επικοινωνήστε μαζί μας για ${preset.bookingNoun} ή οποιαδήποτε πληροφορία.`,
        400,
      ),
      phone: lead.phone,
      phoneE164: lead.phone_e164,
      whatsappE164: lead.phone_is_mobile ? lead.phone_e164 : null,
      email: lead.email,
      address: lead.address,
      city: city || null,
      mapsUrl: lead.google_maps_url,
      lat: lead.lat,
      lng: lead.lng,
      socialLinks: lead.social_links
        .filter((s) => s.platform !== "directory")
        .slice(0, 10),
    },
    footer: {
      tagline: preset.footerTagline,
      demoNotice: clip(
        `Ενδεικτική σελίδα (demo) που δημιουργήθηκε ως πρόταση για την επιχείρηση «${name}». ` +
          "Τα στοιχεία προέρχονται από δημόσιες πληροφορίες και ενδέχεται να χρειάζονται επιβεβαίωση.",
        400,
      ),
    },
  };

  return { content: DemoContentSchema.parse(content), analysis };
}

export class MockAIProvider implements AIProvider {
  readonly id = "mock" as const;
  readonly model = null;

  async generateDemoContent(
    lead: DemoSourceLead,
    options?: DemoGenerationOptions,
  ): Promise<DemoGenerationResult> {
    const { content, analysis } = buildRuleBasedDemo(lead, options);
    return { content, generator: "mock", model: null, warnings: [], analysis };
  }
}

/* ========================================================================== */
/* LLMAdapter — Claude ή Gemini μέσω του κοινού JsonLLM                      */
/* ========================================================================== */

/**
 * Το LLM επιστρέφει ΜΟΝΟ κείμενα. Απλό σχήμα (χωρίς min/max), τα όρια
 * εφαρμόζονται μετά με clip() και τελικό DemoContentSchema.parse().
 */
const CopyPatchSchema = z.object({
  seoTitle: z.string(),
  seoDescription: z.string(),
  heroEyebrow: z.string(),
  heroTitle: z.string(),
  heroSubtitle: z.string(),
  primaryCtaLabel: z.string(),
  highlightsTitle: z.string(),
  highlights: z.array(
    z.object({
      theme: z.enum(REVIEW_THEMES).nullable(),
      title: z.string(),
      description: z.string(),
    }),
  ),
  servicesIntro: z.string(),
  services: z.array(z.object({ name: z.string(), description: z.string() })),
  aboutTitle: z.string(),
  aboutParagraphs: z.array(z.string()),
  processSteps: z.array(
    z.object({ title: z.string(), description: z.string() }),
  ),
  faq: z.array(z.object({ question: z.string(), answer: z.string() })),
  contactCtaTitle: z.string(),
  contactCtaText: z.string(),
  footerTagline: z.string(),
});
type CopyPatch = z.infer<typeof CopyPatchSchema>;

const LLM_SYSTEM_PROMPT = `You write website copy in Modern Greek for small local businesses in Greece. Your copy fills a fixed website template; you never write HTML.

You receive the business facts, an analysis of what customers praise in their Google reviews, and a rule-based draft. Rewrite the draft so it sounds natural, warm and specific to this business, and return it in the requested JSON shape.

Accuracy matters more than persuasion, because the owner will see this page before agreeing to anything:
- Use only facts present in the input. Do not invent years in business, certifications, awards, brands, prices, staff names, or services the business type would not plausibly offer.
- Ground the hero and highlights in the review themes when they exist; paraphrase customers, don't fabricate quotes.
- Services may be refined for the business type, but keep them typical and modest (4 to 6 items). Each service description should say concretely what the customer gets, in one or two sentences. Never state prices.
- processSteps describe how a visit or job works from the customer's side (3 or 4 short steps, keep the draft's count). Plain, concrete, no promises the business has not made.
- Write like a good local copywriter, not like an ad: specific nouns over adjectives, short sentences, no filler such as «ποιότητα και επαγγελματισμός».
- Address readers with the polite plural (εσείς). Correct Greek accents and grammar. No emojis, no exclamation-mark spam, no clichés like «ο απόλυτος προορισμός».

Length limits (characters): seoTitle 60, seoDescription 155, heroEyebrow 60, heroTitle 70, heroSubtitle 220, primaryCtaLabel 30, highlight title 50, highlight description 160, service name 60, service description 160, aboutParagraphs 2 to 3 items of up to 400 each, processSteps title 40 and description 140, faq 3 to 5 items with answers up to 300, contactCtaTitle 80, contactCtaText 250, footerTagline 120.
Return exactly 3 highlights; set theme to the review theme each one is based on, or null.`;

export class LLMAdapter implements AIProvider {
  readonly id = "llm" as const;
  readonly model: string;

  constructor(private readonly llm: JsonLLM) {
    this.model = llm.model;
  }

  async generateDemoContent(
    lead: DemoSourceLead,
    options: DemoGenerationOptions = {},
  ): Promise<DemoGenerationResult> {
    const { content: draft, analysis } = buildRuleBasedDemo(lead, options);
    const warnings: string[] = [];
    const fallback = (reason: string): DemoGenerationResult => {
      warnings.push(`${reason} Χρησιμοποιήθηκε το αυτόματο κείμενο.`);
      return {
        content: draft,
        generator: "mock",
        model: null,
        warnings,
        analysis,
      };
    };

    const payload = {
      business: {
        name: lead.name,
        category: draft.meta.category,
        sector: getSectorProfile(lead.sector_key).label,
        preset: draft.meta.presetKey,
        city: lead.city,
        area: lead.area,
        address: lead.address,
        phone: lead.phone,
        hasMobileForWhatsApp: lead.phone_is_mobile,
        rating: lead.rating,
        reviewCount: lead.review_count,
      },
      reviewThemes: analysis.themes.slice(0, 5).map((t) => ({
        theme: t.theme,
        mentions: t.count,
        sampleQuotes: t.quotes.map((q) => q.text),
      })),
      reviews: lead.reviews
        .filter((r) => r.text.trim())
        .slice(0, 10)
        .map((r) => ({ rating: r.rating, text: clip(r.text, 500) })),
      draft: {
        seoTitle: draft.meta.seoTitle,
        seoDescription: draft.meta.seoDescription,
        heroEyebrow: draft.hero.eyebrow,
        heroTitle: draft.hero.title,
        heroSubtitle: draft.hero.subtitle,
        primaryCtaLabel: draft.hero.primaryCta.label,
        highlightsTitle: draft.highlights.title,
        highlights: draft.highlights.items.map((h) => ({
          theme: h.theme ?? null,
          title: h.title,
          description: h.description,
        })),
        servicesIntro: draft.services.intro,
        services: draft.services.items.map((s) => ({
          name: s.name,
          description: s.description,
        })),
        aboutTitle: draft.about.title,
        aboutParagraphs: draft.about.paragraphs,
        processSteps: draft.process?.steps ?? [],
        faq: draft.faq.items,
        contactCtaTitle: draft.contact.ctaTitle,
        contactCtaText: draft.contact.ctaText,
        footerTagline: draft.footer.tagline,
      },
    };

    const result = await this.llm.generate({
      system: LLM_SYSTEM_PROMPT,
      user: `Rewrite the website copy for this business.\n\n${JSON.stringify(payload, null, 2)}`,
      schema: CopyPatchSchema,
    });
    if (!result.ok) return fallback(result.warning);

    const validated = DemoContentSchema.safeParse(
      mergeCopyPatch(draft, result.data),
    );
    if (!validated.success)
      return fallback("Το κείμενο του μοντέλου δεν πέρασε τον έλεγχο.");
    return {
      content: validated.data,
      generator: "llm",
      model: result.model,
      warnings,
      analysis,
    };
  }
}

/** Συγχωνεύει το copy του LLM στο draft. Γεγονότα/CTA actions/κριτικές μένουν από το draft. */
function mergeCopyPatch(
  draft: DemoContentJSON,
  patch: CopyPatch,
): DemoContentJSON {
  const evidenceByTheme = new Map(
    draft.highlights.items
      .filter((h) => h.theme)
      .map((h) => [h.theme!, h.evidence ?? null]),
  );
  const highlights: DemoHighlight[] = patch.highlights
    .slice(0, 3)
    .map((h, i) => {
      const theme = h.theme ?? null;
      return {
        icon: theme
          ? THEME_ICONS[theme]
          : (draft.highlights.items[i]?.icon ??
            ICON_BY_PRESET[draft.meta.presetKey]),
        title: clip(h.title, 70),
        description: clip(h.description, 260),
        theme,
        evidence: theme ? (evidenceByTheme.get(theme) ?? null) : null,
      };
    });

  const services: DemoService[] = patch.services.slice(0, 8).map((s, i) => ({
    name: clip(s.name, 80),
    description: clip(s.description, 260),
    icon: draft.services.items[i]?.icon ?? ICON_BY_PRESET[draft.meta.presetKey],
    priceHint: null,
  }));

  const nonEmpty = <T>(items: T[], fallback: T[]) =>
    items.length ? items : fallback;

  return {
    ...draft,
    meta: {
      ...draft.meta,
      seoTitle: clip(patch.seoTitle, 70) || draft.meta.seoTitle,
      seoDescription:
        clip(patch.seoDescription, 170) || draft.meta.seoDescription,
      generator: "llm",
    },
    hero: {
      ...draft.hero,
      eyebrow: clip(patch.heroEyebrow, 80) || draft.hero.eyebrow,
      title: clip(patch.heroTitle, 120) || draft.hero.title,
      subtitle: clip(patch.heroSubtitle, 320) || draft.hero.subtitle,
      primaryCta: {
        ...draft.hero.primaryCta,
        label: clip(patch.primaryCtaLabel, 60) || draft.hero.primaryCta.label,
      },
    },
    highlights: {
      title: clip(patch.highlightsTitle, 100) || draft.highlights.title,
      items: nonEmpty(highlights, draft.highlights.items),
    },
    services: {
      ...draft.services,
      intro: clip(patch.servicesIntro, 400) || draft.services.intro,
      items: nonEmpty(services, draft.services.items),
    },
    about: {
      ...draft.about,
      title: clip(patch.aboutTitle, 100) || draft.about.title,
      paragraphs: nonEmpty(
        patch.aboutParagraphs
          .map((p) => clip(p, 900))
          .filter(Boolean)
          .slice(0, 4),
        draft.about.paragraphs,
      ),
    },
    process: draft.process
      ? {
          ...draft.process,
          steps: nonEmpty(
            patch.processSteps
              .filter((st) => st.title.trim())
              .slice(0, 4)
              .map((st) => ({
                title: clip(st.title, 70),
                description: clip(st.description, 220),
              })),
            draft.process.steps,
          ),
        }
      : draft.process,
    faq: {
      ...draft.faq,
      items: nonEmpty(
        patch.faq
          .filter((f) => f.question.trim() && f.answer.trim())
          .slice(0, 6)
          .map((f) => ({
            question: clip(f.question, 160),
            answer: clip(f.answer, 600),
          })),
        draft.faq.items,
      ),
    },
    contact: {
      ...draft.contact,
      ctaTitle: clip(patch.contactCtaTitle, 120) || draft.contact.ctaTitle,
      ctaText: clip(patch.contactCtaText, 400) || draft.contact.ctaText,
    },
    footer: {
      ...draft.footer,
      tagline: clip(patch.footerTagline, 200) || draft.footer.tagline,
    },
  };
}

/* ========================================================================== */
/* Factory & high-level API                                                   */
/* ========================================================================== */

type Env = Record<string, string | undefined>;

/** AI_PROVIDER=anthropic|gemini (με κλειδί) -> LLMAdapter, αλλιώς Mock. */
export function createAIProvider(env: Env = process.env): AIProvider {
  const llm = createJsonLLM(env);
  return llm ? new LLMAdapter(llm) : new MockAIProvider();
}

function randomSuffix(length = 4): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** π.χ. "synergeio-papadopoulou-larisa-x7k2" (λατινικοί χαρακτήρες, μοναδικό suffix). */
export function createDemoSlug(name: string, city?: string | null): string {
  const base = [slugify(name, 45), city ? slugify(city, 20) : null]
    .filter(Boolean)
    .join("-");
  return `${base}-${randomSuffix()}`.slice(0, 90);
}

export interface GeneratedDemo extends DemoGenerationResult {
  slug: string;
  presetKey: PresetKey;
}

export async function generateDemoForLead(
  lead: DemoSourceLead,
  options: DemoGenerationOptions & { provider?: AIProvider } = {},
): Promise<GeneratedDemo> {
  const provider = options.provider ?? createAIProvider();
  const result = await provider.generateDemoContent(lead, options);
  return {
    ...result,
    slug: createDemoSlug(lead.name, lead.city),
    presetKey: result.content.meta.presetKey,
  };
}
