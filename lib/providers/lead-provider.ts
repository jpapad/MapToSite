/**
 * Lead Extraction Layer
 *
 * Κάθε πάροχος επιστρέφει `RawPlace` -> μετατρέπεται κεντρικά σε `LeadCandidate`
 * (ταξινόμηση website, κανονικοποίηση τηλεφώνου, κλάδος, dedupe key, score).
 *
 * Πάροχοι:
 *  - MockLeadProvider     : ντετερμινιστικά ελληνικά δεδομένα, χωρίς κόστος/κλειδιά
 *  - PlacesApiProvider    : Google Places API (New) — Text Search + Place Details
 *  - OutscraperProvider   : Outscraper Google Maps API
 *
 * Μόνο για server-side χρήση όταν εμπλέκονται API keys.
 */

import {
  type LeadCandidate,
  type LeadProviderId,
  type LeadSearchInput,
  type OpeningHours,
  type OpeningPeriod,
  type PlacePhoto,
  type PlaceReview,
  type SearchBounds,
  classifyWebsite,
  computeDedupeKey,
  dedupeCandidates,
  normalizeGreek,
  normalizeGreekPhone,
  resolveSector,
  scoreLead,
  slugify,
  getSectorProfile,
} from "@/types/domain";

/* ========================================================================== */
/* Interface                                                                  */
/* ========================================================================== */

export type LeadSearchParams = LeadSearchInput;

export interface LeadSearchResult {
  candidates: LeadCandidate[];
  meta: {
    provider: LeadProviderId;
    query: string;
    /** Πλήθος πριν το dedupe */
    rawCount: number;
    /** Αριθμός κλήσεων API (για παρακολούθηση κόστους) */
    apiCalls: number;
    tookMs: number;
    warnings: string[];
  };
}

export interface LeadProvider {
  readonly id: LeadProviderId;
  readonly label: string;
  /** Γρήγορη/φθηνότερη αναζήτηση: βασικά στοιχεία + website + rating. */
  search(params: LeadSearchParams): Promise<LeadSearchResult>;
  /**
   * Προαιρετικός εμπλουτισμός (κριτικές, φωτογραφίες, ωράριο) ΜΟΝΟ για τα leads
   * που επιλέχθηκαν για αποθήκευση — ώστε να μην πληρώνουμε Atmosphere SKUs για όλα.
   */
  enrich?(candidate: LeadCandidate): Promise<LeadCandidate>;
}

export class LeadProviderError extends Error {
  constructor(
    message: string,
    readonly provider: LeadProviderId,
    readonly status?: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "LeadProviderError";
  }
}

/* ========================================================================== */
/* RawPlace -> LeadCandidate                                                  */
/* ========================================================================== */

/** Ενδιάμεση, provider-agnostic μορφή. */
export interface RawPlace {
  externalId: string | null;
  name: string;
  category: string | null;
  googleTypes?: string[];
  address: string | null;
  city: string | null;
  area: string | null;
  postalCode: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  email?: string | null;
  websiteUri: string | null;
  /** Επιπλέον URLs (π.χ. facebook/instagram από enrichment) */
  extraUrls?: string[];
  mapsUrl: string | null;
  rating: number | null;
  reviewCount: number;
  reviews: PlaceReview[];
  photos: PlacePhoto[];
  /** Αν ο πάροχος δίνει μόνο πλήθος φωτογραφιών */
  photosCount?: number;
  openingHours: OpeningHours | null;
  businessStatus: string | null;
  /** Κύριος τύπος Google Places, αν είναι γνωστός. */
  placeType?: string | null;
  raw?: unknown;
}

export function buildLeadCandidate(
  place: RawPlace,
  ctx: { provider: LeadProviderId; searchKeyword: string | null; fetchedAt?: Date },
): LeadCandidate {
  const website = classifyWebsite(place.websiteUri, place.extraUrls ?? []);
  const phone = normalizeGreekPhone(place.phone);
  const sector = resolveSector({
    category: place.category,
    name: place.name,
    searchKeyword: ctx.searchKeyword,
    googleTypes: place.googleTypes ?? null,
  });
  const rating = typeof place.rating === "number" ? Math.round(place.rating * 10) / 10 : null;
  const reviewCount = Math.max(0, Math.trunc(place.reviewCount || 0));

  const scored = scoreLead({
    review_count: reviewCount,
    rating,
    phone_e164: phone?.e164 ?? null,
    phone_is_mobile: phone?.isMobile ?? false,
    email: place.email ?? null,
    photos_count: Math.max(place.photos.length, place.photosCount ?? 0),
    sector_key: sector.key,
    website_status: website.status,
    business_status: place.businessStatus,
  });

  return {
    provider: ctx.provider,
    external_place_id: place.externalId,
    dedupe_key: computeDedupeKey({
      external_place_id: place.externalId,
      name: place.name,
      phone_e164: phone?.e164 ?? null,
      city: place.city,
      address: place.address,
    }),
    search_keyword: ctx.searchKeyword,
    source_fetched_at: (ctx.fetchedAt ?? new Date()).toISOString(),
    name: place.name.trim().slice(0, 200),
    category: place.category?.slice(0, 200) ?? sector.label,
    sector_key: sector.key,
    preset_key: sector.presetKey,
    city: place.city,
    area: place.area,
    address: place.address,
    postal_code: place.postalCode,
    lat: place.lat,
    lng: place.lng,
    phone: phone?.display ?? place.phone ?? null,
    phone_e164: phone?.e164 ?? null,
    phone_is_mobile: phone?.isMobile ?? false,
    email: place.email ?? null,
    google_maps_url: place.mapsUrl,
    website_url: website.websiteUrl,
    website_status: website.status,
    social_links: website.socialLinks,
    rating,
    review_count: reviewCount,
    reviews: place.reviews.slice(0, 50),
    photos: place.photos.slice(0, 30),
    opening_hours: place.openingHours,
    business_status: place.businessStatus,
    quality_score: scored.score,
    score_breakdown: scored.breakdown,
    place_type: place.placeType ?? null,
    search_location: null,
  };
}

function finalizeResult(
  provider: LeadProviderId,
  query: string,
  candidates: LeadCandidate[],
  startedAt: number,
  apiCalls: number,
  warnings: string[] = [],
): LeadSearchResult {
  const unique = dedupeCandidates(candidates).sort((a, b) => b.quality_score - a.quality_score);
  return {
    candidates: unique,
    meta: {
      provider,
      query,
      rawCount: candidates.length,
      apiCalls,
      tookMs: Date.now() - startedAt,
      warnings,
    },
  };
}

function buildTextQuery(params: LeadSearchParams): string {
  // Με όρια περιοχής, η τοποθεσία δίνεται από το ορθογώνιο· αλλιώς μπαίνει στο κείμενο.
  if (params.bounds) return [params.keyword, params.area].filter((p) => p && p.trim()).join(" ").trim();
  return [params.keyword, params.area, params.city].filter((p) => p && p.trim()).join(" ").trim();
}

/** Διαγώνιος ορθογωνίου σε χλμ (για να διαλέξουμε πόσα τμήματα χρειάζεται η σάρωση). */
function boundsDiagonalKm(b: SearchBounds): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.high.lat - b.low.lat);
  const dLng = rad(b.high.lng - b.low.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(b.low.lat)) * Math.cos(rad(b.high.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Χωρίζει το ορθογώνιο σε n×n τμήματα. */
export function splitBounds(b: SearchBounds, n: number): SearchBounds[] {
  const cells: SearchBounds[] = [];
  const dLat = (b.high.lat - b.low.lat) / n;
  const dLng = (b.high.lng - b.low.lng) / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      cells.push({
        low: { lat: b.low.lat + i * dLat, lng: b.low.lng + j * dLng },
        high: { lat: b.low.lat + (i + 1) * dLat, lng: b.low.lng + (j + 1) * dLng },
      });
    }
  }
  return cells;
}

/** Πόσα τμήματα ανά πλευρά για σάρωση σε βάθος: 1 (μικρή περιοχή) έως 4 (μεγάλη πόλη). */
export function deepScanGrid(b: SearchBounds): number {
  const km = boundsDiagonalKm(b);
  return km < 5 ? 1 : km < 12 ? 2 : km < 25 ? 3 : 4;
}

/* ========================================================================== */
/* MockLeadProvider                                                           */
/* ========================================================================== */

/** Ντετερμινιστικός PRNG ώστε η ίδια αναζήτηση να δίνει ίδια leads (σωστό dedupe). */
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Rng {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  sample<T>(items: readonly T[], count: number): T[];
  chance(p: number): boolean;
}

function createRng(seed: string): Rng {
  const next = mulberry32(hashString(seed));
  const rng: Rng = {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    pick: (items) => items[Math.floor(next() * items.length)]!,
    sample: (items, count) => {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j]!, copy[i]!];
      }
      return copy.slice(0, Math.max(0, Math.min(count, copy.length)));
    },
    chance: (p) => next() < p,
  };
  return rng;
}

const MOCK_SURNAMES_GEN = [
  "Παπαδόπουλου", "Νικολάου", "Γεωργίου", "Δημητρίου", "Ιωάννου", "Κωνσταντίνου",
  "Αντωνίου", "Βασιλείου", "Οικονόμου", "Μαυρίδη", "Καραγιάννη", "Αλεξίου",
  "Σταθόπουλου", "Χατζηδάκη", "Μιχαηλίδη", "Πετρόπουλου", "Ζαχαρίου", "Λαμπρόπουλου",
] as const;
const MOCK_FIRST_NAMES_GEN = [
  "Νίκου", "Γιώργου", "Μανώλη", "Θανάση", "Κώστα", "Στέλιου", "Μάκη", "Σπύρου", "Λευτέρη", "Τάκη",
] as const;
const MOCK_FEMALE_NAMES = ["Μαρίας", "Ελένης", "Κατερίνας", "Δέσποινας", "Βάσως", "Σοφίας"] as const;
const MOCK_REVIEWERS = [
  "Μαρία Κ.", "Γιώργος Π.", "Ελένη Σ.", "Νίκος Δ.", "Κατερίνα Μ.", "Δημήτρης Α.", "Σοφία Λ.",
  "Χρήστος Β.", "Αναστασία Τ.", "Παναγιώτης Ζ.", "Βασιλική Ν.", "Θοδωρής Ρ.", "Ιωάννα Φ.", "Άγγελος Χ.",
] as const;
const MOCK_STREETS = [
  "Ερμού", "Αγίου Δημητρίου", "Ελευθερίου Βενιζέλου", "Κολοκοτρώνη", "Μητροπόλεως", "Ανδρέα Παπανδρέου",
  "28ης Οκτωβρίου", "Εθνικής Αντιστάσεως", "Αγίας Σοφίας", "Καραϊσκάκη", "Μιαούλη", "Κανάρη",
  "Παπαφλέσσα", "Ρήγα Φεραίου", "Αριστοτέλους", "Λεωφ. Δημοκρατίας", "Ομήρου", "Πλαστήρα",
] as const;
const MOCK_PLACE_NOUNS = [
  "Το Πλατάνι", "Η Αυλή", "Το Κατώι", "Ο Μπακάλης", "Η Γωνιά", "Το Στέκι", "Η Φωλιά", "Το Μπαλκόνι",
  "Η Κληματαριά", "Το Λιοτρίβι", "Ο Πλάτανος", "Το Πέτρινο",
] as const;

/** Κέντρα & τηλεφωνικοί κωδικοί πόλεων (κανονικοποιημένα ονόματα). */
const CITY_INFO: Record<string, { lat: number; lng: number; areaCode: string; postal: string; areas: string[] }> = {
  "αθηνα": { lat: 37.9838, lng: 23.7275, areaCode: "210", postal: "104", areas: ["Παγκράτι", "Κυψέλη", "Αμπελόκηποι", "Πατήσια", "Κουκάκι", "Γκύζη"] },
  "θεσσαλονικη": { lat: 40.6401, lng: 22.9444, areaCode: "2310", postal: "546", areas: ["Καλαμαριά", "Τούμπα", "Χαριλάου", "Νεάπολη", "Εύοσμος", "Κέντρο"] },
  "πατρα": { lat: 38.2466, lng: 21.7346, areaCode: "2610", postal: "262", areas: ["Κέντρο", "Ζαρουχλέικα", "Αγυιά", "Ψαροφάι"] },
  "ηρακλειο": { lat: 35.3387, lng: 25.1442, areaCode: "2810", postal: "712", areas: ["Κέντρο", "Μασταμπάς", "Πόρος", "Αλικαρνασσός"] },
  "λαρισα": { lat: 39.6390, lng: 22.4191, areaCode: "2410", postal: "412", areas: ["Κέντρο", "Νεάπολη", "Αμπελόκηποι", "Φιλιππούπολη"] },
  "βολοσ": { lat: 39.3666, lng: 22.9507, areaCode: "24210", postal: "382", areas: ["Κέντρο", "Νέα Ιωνία", "Αγ. Κωνσταντίνος"] },
  "ιωαννινα": { lat: 39.6650, lng: 20.8537, areaCode: "26510", postal: "454", areas: ["Κέντρο", "Ανατολή", "Καλούτσιανη"] },
  "χανια": { lat: 35.5138, lng: 24.0180, areaCode: "28210", postal: "731", areas: ["Παλιά Πόλη", "Χαλέπα", "Νέα Χώρα"] },
  "καλαματα": { lat: 37.0389, lng: 22.1142, areaCode: "27210", postal: "241", areas: ["Κέντρο", "Παραλία", "Νέα Είσοδος"] },
  "πειραιασ": { lat: 37.9420, lng: 23.6465, areaCode: "210", postal: "185", areas: ["Καστέλα", "Πασαλιμάνι", "Νέο Φάληρο", "Καμίνια"] },
};

interface MockSectorKit {
  names: readonly string[];
  reviews: ReadonlyArray<{ text: string; rating: number }>;
  hours: OpeningPeriod[];
  photoSeedPrefix: string;
}

const H = (day: number, open: string, close: string): OpeningPeriod => ({ day, open, close });
const weekdays = (open: string, close: string): OpeningPeriod[] => [1, 2, 3, 4, 5].map((d) => H(d, open, close));

const MOCK_KITS: Record<string, MockSectorKit> = {
  automotive_technical: {
    names: [
      "Συνεργείο {surname}", "Auto Service {surname}", "Μηχανοτεχνική {surname}", "Συνεργείο «Ο {first}»",
      "{surname} Car Care", "Τεχνικό Κέντρο Αυτοκινήτων {surname}",
    ],
    reviews: [
      { rating: 5, text: "Πολύ τίμιοι και γρήγοροι! Μου βρήκαν τη βλάβη αμέσως και η τιμή ήταν λογική. Τους εμπιστεύομαι πλέον για όλα." },
      { rating: 5, text: "Εξαιρετικός μάστορας, σωστή διάγνωση και εξήγηση για κάθε εργασία. Χωρίς εκπλήξεις στον λογαριασμό." },
      { rating: 5, text: "Έκανα service και αλλαγή τακάκια, παρέλαβα το αυτοκίνητο αυθημερόν. Πολύ ευγενικά παιδιά." },
      { rating: 4, text: "Καλή δουλειά και λογικές τιμές. Είχε λίγη αναμονή αλλά άξιζε." },
      { rating: 5, text: "Επαγγελματίες με γνώση. Έφτιαξαν τον κλιματισμό που άλλοι δεν μπορούσαν. Συστήνω ανεπιφύλακτα!" },
      { rating: 5, text: "Αξιόπιστο συνεργείο, πάντα συνεπείς στην ώρα τους. Καθαρός και τακτοποιημένος χώρος." },
      { rating: 5, text: "Φιλικοί και εξυπηρετικοί, μου εξήγησαν τι χρειάζεται και τι μπορεί να περιμένει. Τίμιοι άνθρωποι." },
      { rating: 4, text: "Γρήγορη εξυπηρέτηση για ΚΤΕΟ, όλα έτοιμα σε μία μέρα." },
      { rating: 3, text: "Η δουλειά καλή, αλλά δύσκολα σε πετυχαίνουν στο τηλέφωνο." },
    ],
    hours: [...weekdays("08:00", "16:30"), H(6, "08:30", "14:00")],
    photoSeedPrefix: "garage",
  },
  health_wellness: {
    names: [
      "Φυσικοθεραπευτήριο {surname}", "Ιατρείο {surname}", "Κέντρο Υγείας & Ευεξίας {surname}",
      "Studio Αισθητικής της {female}", "Οδοντιατρείο {surname}", "Physio Care {surname}",
    ],
    reviews: [
      { rating: 5, text: "Απίστευτος επαγγελματισμός και γνώση. Μετά από λίγες συνεδρίες ο πόνος στη μέση έφυγε τελείως." },
      { rating: 5, text: "Πεντακάθαρος χώρος, ευγενικό προσωπικό και πάντα στην ώρα του το ραντεβού. Χωρίς αναμονή!" },
      { rating: 5, text: "Πολύ ζεστή και φιλική ατμόσφαιρα. Σου εξηγούν τα πάντα με υπομονή." },
      { rating: 5, text: "Εξαιρετικά αποτελέσματα και λογικές τιμές. Τους εμπιστεύεται όλη η οικογένεια." },
      { rating: 4, text: "Πολύ καλή εξυπηρέτηση, λίγο δύσκολο το πάρκινγκ στην περιοχή." },
      { rating: 5, text: "Επαγγελματίες με εμπειρία και σύγχρονο εξοπλισμό. Ένιωσα ότι είμαι σε καλά χέρια." },
      { rating: 5, text: "Άψογη συνεργασία, συνεπείς και πολύ ευγενικοί. Το συστήνω ανεπιφύλακτα." },
      { rating: 5, text: "Ο χώρος είναι πολύ καθαρός και ήσυχος, το προσωπικό χαμογελαστό." },
    ],
    hours: [
      H(1, "09:00", "14:00"), H(2, "09:00", "14:00"), H(2, "17:00", "21:00"), H(3, "09:00", "14:00"),
      H(4, "09:00", "14:00"), H(4, "17:00", "21:00"), H(5, "09:00", "14:00"), H(5, "17:00", "20:00"),
    ],
    photoSeedPrefix: "clinic",
  },
  hospitality_food: {
    names: [
      "Ταβέρνα «{place}»", "Μεζεδοπωλείο «{place}»", "Του {first}", "Ψητοπωλείο {surname}",
      "Καφέ «{place}»", "Τσιπουράδικο «{place}»",
    ],
    reviews: [
      { rating: 5, text: "Πεντανόστιμο φαγητό, φρέσκα υλικά και τίμιες τιμές! Οι μερίδες είναι γενναιόδωρες." },
      { rating: 5, text: "Υπέροχη ατμόσφαιρα, σαν να τρως σε σπίτι. Ο ιδιοκτήτης πολύ φιλόξενος και χαμογελαστός." },
      { rating: 5, text: "Τα καλύτερα παϊδάκια της περιοχής. Γρήγορο σέρβις ακόμα και με γεμάτο μαγαζί." },
      { rating: 4, text: "Πολύ καλό φαγητό, λίγη αναμονή το Σάββατο βράδυ αλλά άξιζε." },
      { rating: 5, text: "Σπιτικές γεύσεις, καθαρό μαγαζί και ευγενικό προσωπικό. Θα ξαναέρθουμε σίγουρα!" },
      { rating: 5, text: "Ποιοτικό φαγητό σε λογικές τιμές, φρέσκο ψάρι και ωραίο χύμα κρασί." },
      { rating: 5, text: "Ζεστή και φιλική εξυπηρέτηση, ωραία αυλή το καλοκαίρι. Μας κέρασαν και γλυκό!" },
      { rating: 3, text: "Καλό φαγητό αλλά αργό σέρβις όταν έχει κόσμο." },
    ],
    hours: [2, 3, 4, 5].map((d) => H(d, "13:00", "23:59")).concat([H(6, "12:00", "23:59"), H(0, "12:00", "18:00")]),
    photoSeedPrefix: "taverna",
  },
  local_services: {
    names: [
      "Κομμωτήριο της {female}", "Λογιστικό Γραφείο {surname}", "Hair Studio {surname}",
      "Κουρείο του {first}", "Τεχνική Υποστήριξη Σπιτιού {surname}", "{surname} & Συνεργάτες",
    ],
    reviews: [
      { rating: 5, text: "Άψογη εξυπηρέτηση, πάντα συνεπείς και επαγγελματίες. Τους εμπιστεύομαι εδώ και χρόνια." },
      { rating: 5, text: "Πολύ φιλικό περιβάλλον και εξαιρετικό αποτέλεσμα. Τίμιες τιμές!" },
      { rating: 5, text: "Γρήγοροι και αξιόπιστοι, απαντούν αμέσως σε κάθε απορία." },
      { rating: 4, text: "Καλή δουλειά, χρειάζεται ραντεβού από πριν γιατί έχει πολύ κόσμο." },
      { rating: 5, text: "Πεντακάθαρος χώρος και ευγενέστατο προσωπικό. Το συστήνω!" },
      { rating: 5, text: "Επαγγελματισμός και γνώση, μου έλυσαν ένα πρόβλημα που με ταλαιπωρούσε καιρό." },
      { rating: 5, text: "Χαμογελαστοί, εξυπηρετικοί και με λογικές τιμές." },
    ],
    hours: [
      H(1, "09:00", "15:00"), H(2, "09:00", "14:00"), H(2, "17:30", "21:00"), H(3, "09:00", "15:00"),
      H(4, "09:00", "14:00"), H(4, "17:30", "21:00"), H(5, "09:00", "14:00"), H(5, "17:30", "21:00"), H(6, "09:00", "15:00"),
    ],
    photoSeedPrefix: "studio",
  },
};

/** Ονόματα ανά υπο-κλάδο ώστε το όνομα να ταιριάζει με την αναζήτηση. */
const MOCK_NAMES_BY_SECTOR: Record<string, readonly string[]> = {
  auto_repair: ["Συνεργείο {surname}", "Auto Service {surname}", "Μηχανοτεχνική {surname}", "Συνεργείο «Ο {first}»", "{surname} Car Care"],
  auto_body: ["Φανοποιείο {surname}", "Φανοποιείο – Βαφείο {surname}", "Body Shop {surname}"],
  auto_electric_ac: ["Ηλεκτρολογείο Αυτοκινήτων {surname}", "Auto Electric {surname}", "Ηλεκτρολόγος Αυτοκινήτων «Ο {first}»"],
  tires: ["Ελαστικά {surname}", "Βουλκανιζατέρ {surname}", "Tyre Center {surname}"],
  physiotherapy: ["Φυσικοθεραπευτήριο {surname}", "Physio Care {surname}", "Κέντρο Φυσικοθεραπείας {surname}"],
  dental: ["Οδοντιατρείο {surname}", "Οδοντιατρικό Κέντρο {surname}", "Dental Studio {surname}"],
  medical: ["Ιατρείο {surname}", "Ιατρικό Γραφείο {surname}"],
  beauty: ["Studio Αισθητικής της {female}", "Beauty Room {surname}", "Nails & Beauty της {female}"],
  dietitian: ["Διαιτολογικό Γραφείο {surname}", "Nutrition Lab {surname}"],
  taverna: ["Ταβέρνα «{place}»", "Μεζεδοπωλείο «{place}»", "Του {first}", "Τσιπουράδικο «{place}»"],
  cafe: ["Καφέ «{place}»", "Coffee Corner {surname}", "Brunch «{place}»"],
  street_food: ["Ψητοπωλείο {surname}", "Σουβλάκια του {first}", "Street Grill {surname}"],
  bakery: ["Φούρνος {surname}", "Ζαχαροπλαστείο {surname}", "Αρτοποιείο «{place}»"],
  hair_salon: ["Κομμωτήριο της {female}", "Hair Studio {surname}", "Κομμωτήριο {surname}"],
  barber: ["Κουρείο του {first}", "Barber Shop {surname}", "Κουρείο {surname}"],
  accounting: ["Λογιστικό Γραφείο {surname}", "{surname} & Συνεργάτες – Λογιστές", "Φοροτεχνικό Γραφείο {surname}"],
  legal: ["Δικηγορικό Γραφείο {surname}", "{surname} – Δικηγόροι"],
  home_services: ["Τεχνικές Εργασίες {surname}", "{surname} Τεχνική", "Υδραυλικές & Ηλεκτρολογικές Εργασίες {surname}"],
  fitness: ["Fit Studio {surname}", "Pilates Studio της {female}", "Γυμναστήριο {surname}"],
};

export class MockLeadProvider implements LeadProvider {
  readonly id = "mock" as const;
  readonly label = "Δοκιμαστικά δεδομένα (Mock)";

  constructor(private readonly options: { latencyMs?: number } = {}) {}

  async search(params: LeadSearchParams): Promise<LeadSearchResult> {
    const startedAt = Date.now();
    const query = buildTextQuery(params);
    const keyNorm = normalizeGreek(params.keyword);
    const cityNorm = normalizeGreek(params.city);
    const rng = createRng(`${keyNorm}|${cityNorm}|${normalizeGreek(params.area)}`);

    const sector = resolveSector({ category: params.keyword, searchKeyword: params.keyword });
    const kit = MOCK_KITS[sector.presetKey]!;
    const namePatterns = MOCK_NAMES_BY_SECTOR[sector.key] ?? kit.names;
    const city = CITY_INFO[cityNorm];
    const cityLabel = params.city.trim();
    const total = Math.min(params.limit, rng.int(12, 24));

    const places: RawPlace[] = [];
    for (let i = 0; i < total; i++) {
      const itemRng = createRng(`${keyNorm}|${cityNorm}|${i}`);
      const name = itemRng
        .pick(namePatterns)
        .replace("{surname}", itemRng.pick(MOCK_SURNAMES_GEN))
        .replace("{first}", itemRng.pick(MOCK_FIRST_NAMES_GEN))
        .replace("{female}", itemRng.pick(MOCK_FEMALE_NAMES))
        .replace("{place}", itemRng.pick(MOCK_PLACE_NOUNS));
      const area = params.area?.trim() || (city ? itemRng.pick(city.areas) : null);
      const street = `${itemRng.pick(MOCK_STREETS)} ${itemRng.int(1, 180)}`;
      const postal = city ? `${city.postal} ${itemRng.int(10, 99)}` : null;

      // Κατανομή: ~45% χωρίς site, ~35% μόνο social, ~20% με site
      const roll = itemRng.next();
      const handle = slugify(name, 30).replace(/-/g, "");
      let websiteUri: string | null = null;
      if (roll >= 0.45 && roll < 0.8) {
        websiteUri = itemRng.pick([
          `https://www.facebook.com/${handle}`,
          `https://www.instagram.com/${handle}/`,
          `https://linktr.ee/${handle}`,
        ]);
      } else if (roll >= 0.8) {
        websiteUri = `https://www.${slugify(name, 30)}.gr/`;
      }

      // Ψεύτικοι αριθμοί με μηδενικά (690 000 0xxx / κωδικός + 000...) — όχι πραγματικοί συνδρομητές.
      const isMobile = itemRng.chance(0.6);
      const areaCode = city?.areaCode ?? "210";
      const phone = itemRng.chance(0.92)
        ? isMobile
          ? `6900000${String(itemRng.int(100, 999))}`
          : `${areaCode}${"0".repeat(10 - areaCode.length - 3)}${String(itemRng.int(100, 999))}`
        : null;

      const reviewCount = itemRng.chance(0.15) ? itemRng.int(0, 6) : itemRng.int(8, 240);
      const rating = reviewCount === 0 ? null : Math.round((3.6 + itemRng.next() * 1.4) * 10) / 10;
      const reviewSample = itemRng
        .sample(kit.reviews, Math.min(5, reviewCount))
        .filter((r) => rating === null || r.rating <= Math.ceil(rating) + 1);
      const reviews: PlaceReview[] = reviewSample.map((r, idx) => ({
        author: itemRng.pick(MOCK_REVIEWERS),
        rating: r.rating,
        text: r.text,
        relativeTime: ["πριν από 2 εβδομάδες", "πριν από 1 μήνα", "πριν από 3 μήνες", "πριν από 6 μήνες", "πριν από 1 χρόνο"][idx] ?? null,
        publishedAt: null,
        language: "el",
      }));

      const photosCount = itemRng.chance(0.85) ? itemRng.int(1, 8) : 0;
      const photos: PlacePhoto[] = Array.from({ length: photosCount }, (_, p) => ({
        url: `https://picsum.photos/seed/${kit.photoSeedPrefix}-${hashString(name)}-${p}/1200/800`,
        ref: null,
        width: 1200,
        height: 800,
        attribution: "Δοκιμαστική φωτογραφία",
      }));

      const lat = city ? city.lat + (itemRng.next() - 0.5) * 0.04 : null;
      const lng = city ? city.lng + (itemRng.next() - 0.5) * 0.04 : null;

      places.push({
        externalId: `mock_${hashString(`${keyNorm}|${cityNorm}|${i}`).toString(36)}`,
        name,
        category: getSectorProfile(sector.key).label,
        address: [street, area, postal, cityLabel].filter(Boolean).join(", "),
        city: cityLabel,
        area,
        postalCode: postal,
        lat,
        lng,
        phone,
        websiteUri,
        mapsUrl: lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lng.toFixed(5)}` : null,
        rating,
        reviewCount,
        reviews,
        photos,
        openingHours: { periods: kit.hours, weekdayText: [], alwaysOpen: false },
        businessStatus: itemRng.chance(0.03) ? "CLOSED_TEMPORARILY" : "OPERATIONAL",
      });
    }

    if (this.options.latencyMs) {
      await new Promise((r) => setTimeout(r, this.options.latencyMs));
    }

    const fetchedAt = new Date();
    const candidates = places.map((p) =>
      buildLeadCandidate(p, { provider: "mock", searchKeyword: params.keyword, fetchedAt }),
    );
    return finalizeResult("mock", query, candidates, startedAt, 0, [
      "Δοκιμαστικά δεδομένα — τα τηλέφωνα και οι επιχειρήσεις δεν είναι πραγματικά.",
    ]);
  }

  async enrich(candidate: LeadCandidate): Promise<LeadCandidate> {
    return candidate;
  }
}

/* ========================================================================== */
/* PlacesApiProvider — Google Places API (New)                               */
/* ========================================================================== */

/**
 * Κόστος: το websiteUri / nationalPhoneNumber / rating / userRatingCount /
 * regularOpeningHours ανεβάζουν το Text Search σε Enterprise SKU — απαραίτητα
 * για την ταξινόμηση. Τα reviews (Enterprise + Atmosphere) ζητούνται ΜΟΝΟ
 * στο enrich() μέσω Place Details για όσα leads αποθηκεύονται.
 */
const PLACES_SEARCH_FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.addressComponents",
  "places.location",
  "places.primaryType",
  "places.primaryTypeDisplayName",
  "places.types",
  "places.googleMapsUri",
  "places.businessStatus",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.rating",
  "places.userRatingCount",
  "places.photos",
  "places.regularOpeningHours",
  "nextPageToken",
].join(",");

const PLACES_DETAILS_FIELD_MASK = ["id", "reviews", "photos", "regularOpeningHours"].join(",");

interface PlacesLocalizedText {
  text?: string;
  languageCode?: string;
}
interface PlacesAddressComponent {
  longText?: string;
  shortText?: string;
  types?: string[];
}
interface PlacesPhoto {
  name?: string;
  widthPx?: number;
  heightPx?: number;
  authorAttributions?: Array<{ displayName?: string }>;
}
interface PlacesPoint {
  day?: number;
  hour?: number;
  minute?: number;
}
interface PlacesOpeningHours {
  periods?: Array<{ open?: PlacesPoint; close?: PlacesPoint }>;
  weekdayDescriptions?: string[];
}
interface PlacesReview {
  rating?: number;
  text?: PlacesLocalizedText;
  originalText?: PlacesLocalizedText;
  relativePublishTimeDescription?: string;
  publishTime?: string;
  authorAttribution?: { displayName?: string };
}
interface PlacesPlace {
  id?: string;
  displayName?: PlacesLocalizedText;
  formattedAddress?: string;
  addressComponents?: PlacesAddressComponent[];
  location?: { latitude?: number; longitude?: number };
  primaryType?: string;
  primaryTypeDisplayName?: PlacesLocalizedText;
  types?: string[];
  googleMapsUri?: string;
  businessStatus?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  photos?: PlacesPhoto[];
  regularOpeningHours?: PlacesOpeningHours;
  reviews?: PlacesReview[];
}
interface PlacesSearchResponse {
  places?: PlacesPlace[];
  nextPageToken?: string;
}

const pad2 = (n: number | undefined) => String(n ?? 0).padStart(2, "0");

function mapPlacesHours(hours: PlacesOpeningHours | undefined): OpeningHours | null {
  if (!hours) return null;
  const periods: OpeningPeriod[] = [];
  let alwaysOpen = false;
  for (const p of hours.periods ?? []) {
    if (!p.open || p.open.day === undefined) continue;
    if (!p.close) {
      alwaysOpen = true; // Google: open χωρίς close = ανοιχτό 24/7
      continue;
    }
    const closeTime = `${pad2(p.close.hour)}:${pad2(p.close.minute)}`;
    periods.push({
      day: p.open.day,
      open: `${pad2(p.open.hour)}:${pad2(p.open.minute)}`,
      // Κλείσιμο μετά τα μεσάνυχτα: εμφανίζεται ως ώρα της επόμενης μέρας
      close: closeTime === "00:00" ? "24:00" : closeTime,
    });
  }
  return { periods, weekdayText: (hours.weekdayDescriptions ?? []).slice(0, 7), alwaysOpen };
}

function mapPlacesPhotos(photos: PlacesPhoto[] | undefined): PlacePhoto[] {
  return (photos ?? [])
    .filter((p) => p.name)
    .slice(0, 10)
    .map((p) => ({
      url: null, // Σερβίρεται μέσω δικού μας proxy ώστε να μην εκτίθεται το API key
      ref: p.name!,
      width: p.widthPx ?? null,
      height: p.heightPx ?? null,
      attribution: p.authorAttributions?.[0]?.displayName ?? null,
    }));
}

function mapPlacesReviews(reviews: PlacesReview[] | undefined): PlaceReview[] {
  return (reviews ?? [])
    .filter((r) => typeof r.rating === "number")
    .map((r) => ({
      author: r.authorAttribution?.displayName ?? "Πελάτης",
      rating: Math.min(5, Math.max(1, r.rating!)),
      text: (r.originalText?.text ?? r.text?.text ?? "").slice(0, 5000),
      relativeTime: r.relativePublishTimeDescription ?? null,
      publishedAt: r.publishTime ?? null,
      language: r.originalText?.languageCode ?? r.text?.languageCode ?? null,
    }));
}

function findComponent(components: PlacesAddressComponent[] | undefined, ...types: string[]): string | null {
  for (const type of types) {
    const match = components?.find((c) => c.types?.includes(type));
    if (match?.longText) return match.longText;
  }
  return null;
}

export class PlacesApiProvider implements LeadProvider {
  readonly id = "places_api" as const;
  readonly label = "Google Places API";
  private readonly baseUrl = "https://places.googleapis.com/v1";

  constructor(private readonly apiKey: string) {
    if (!apiKey) throw new LeadProviderError("Λείπει το GOOGLE_PLACES_API_KEY", "places_api");
  }

  private async request<T>(path: string, init: RequestInit & { fieldMask: string }): Promise<T> {
    const { fieldMask, headers, ...rest } = init;
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...rest,
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": this.apiKey,
        "X-Goog-FieldMask": fieldMask,
        ...headers,
      },
      cache: "no-store",
    });
    if (!res.ok) {
      const details = await res.text().catch(() => "");
      throw new LeadProviderError(
        `Σφάλμα Google Places (${res.status}). Έλεγξε το API key, τα όρια χρήσης και ότι είναι ενεργό το Places API (New).`,
        "places_api",
        res.status,
        details.slice(0, 2000),
      );
    }
    return (await res.json()) as T;
  }

  private toRawPlace(p: PlacesPlace): RawPlace | null {
    if (!p.id || !p.displayName?.text) return null;
    return {
      externalId: p.id,
      name: p.displayName.text,
      category: p.primaryTypeDisplayName?.text ?? null,
      googleTypes: [p.primaryType, ...(p.types ?? [])].filter((t): t is string => Boolean(t)),
      address: p.formattedAddress ?? null,
      city: findComponent(p.addressComponents, "locality", "postal_town", "administrative_area_level_3"),
      area: findComponent(p.addressComponents, "sublocality_level_1", "sublocality", "neighborhood"),
      postalCode: findComponent(p.addressComponents, "postal_code"),
      lat: p.location?.latitude ?? null,
      lng: p.location?.longitude ?? null,
      phone: p.internationalPhoneNumber ?? p.nationalPhoneNumber ?? null,
      websiteUri: p.websiteUri ?? null,
      mapsUrl: p.googleMapsUri ?? null,
      rating: p.rating ?? null,
      reviewCount: p.userRatingCount ?? 0,
      reviews: mapPlacesReviews(p.reviews),
      photos: mapPlacesPhotos(p.photos),
      openingHours: mapPlacesHours(p.regularOpeningHours),
      businessStatus: p.businessStatus ?? null,
      placeType: p.primaryType ?? null,
      raw: { id: p.id, types: p.types },
    };
  }

  /** Μία αναζήτηση Text Search με σελιδοποίηση (έως 60 αποτελέσματα / 3 κλήσεις). */
  private async searchPaged(
    params: LeadSearchParams,
    query: string,
    target: number,
    bounds: SearchBounds | null,
    seen: Set<string>,
    out: RawPlace[],
  ): Promise<{ calls: number }> {
    let pageToken: string | undefined;
    let calls = 0;
    do {
      const body: Record<string, unknown> = {
        textQuery: query,
        languageCode: "el",
        regionCode: "GR",
        pageSize: 20,
      };
      if (pageToken) body.pageToken = pageToken;
      if (params.placeType) {
        body.includedType = params.placeType;
        body.strictTypeFiltering = true;
      }
      if (bounds) {
        body.locationRestriction = {
          rectangle: {
            low: { latitude: bounds.low.lat, longitude: bounds.low.lng },
            high: { latitude: bounds.high.lat, longitude: bounds.high.lng },
          },
        };
      } else if (params.center) {
        body.locationBias = {
          circle: {
            center: { latitude: params.center.lat, longitude: params.center.lng },
            radius: Math.min(50_000, (params.radiusKm ?? 5) * 1000),
          },
        };
      }

      const data = await this.request<PlacesSearchResponse>("/places:searchText", {
        method: "POST",
        body: JSON.stringify(body),
        fieldMask: PLACES_SEARCH_FIELD_MASK,
      });
      calls += 1;
      for (const p of data.places ?? []) {
        const raw = this.toRawPlace(p);
        if (!raw || !raw.externalId || seen.has(raw.externalId)) continue;
        seen.add(raw.externalId);
        out.push(raw);
      }
      pageToken = data.nextPageToken;
    } while (pageToken && out.length < target);
    return { calls };
  }

  async search(params: LeadSearchParams): Promise<LeadSearchResult> {
    const startedAt = Date.now();
    const query = buildTextQuery(params);
    const bounds = params.bounds ?? null;
    const deep = Boolean(params.deepScan && bounds);
    const target = deep ? Math.min(params.limit, 200) : Math.min(params.limit, 60);
    const places: RawPlace[] = [];
    const seen = new Set<string>();
    const warnings: string[] = [];
    let apiCalls = 0;

    if (deep && bounds) {
      const cells = splitBounds(bounds, deepScanGrid(bounds));
      for (const cell of cells) {
        if (places.length >= target || apiCalls >= 40) break;
        const r = await this.searchPaged(params, query, target, cell, seen, places);
        apiCalls += r.calls;
      }
      if (apiCalls >= 40) warnings.push("Η σάρωση σταμάτησε στις 40 κλήσεις για να μη χρεωθείς άσκοπα.");
    } else {
      const r = await this.searchPaged(params, query, target, bounds, seen, places);
      apiCalls += r.calls;
      if (places.length >= 60 && bounds) {
        warnings.push("Το Google δίνει έως 60 αποτελέσματα ανά αναζήτηση. Ενεργοποίησε «Σάρωση σε βάθος» για όλη την περιοχή.");
      }
    }

    const fetchedAt = new Date();
    const candidates = places
      .slice(0, target)
      .map((p) => buildLeadCandidate(p, { provider: "places_api", searchKeyword: params.keyword, fetchedAt }));
    return finalizeResult("places_api", query, candidates, startedAt, apiCalls, warnings);
  }

  async enrich(candidate: LeadCandidate): Promise<LeadCandidate> {
    if (!candidate.external_place_id) return candidate;
    const data = await this.request<PlacesPlace>(
      `/places/${encodeURIComponent(candidate.external_place_id)}?languageCode=el&regionCode=GR`,
      { method: "GET", fieldMask: PLACES_DETAILS_FIELD_MASK },
    );
    const reviews = mapPlacesReviews(data.reviews);
    const photos = mapPlacesPhotos(data.photos);
    const hours = mapPlacesHours(data.regularOpeningHours);
    return {
      ...candidate,
      reviews: reviews.length ? reviews : candidate.reviews,
      photos: photos.length ? photos : candidate.photos,
      opening_hours: hours ?? candidate.opening_hours,
      source_fetched_at: new Date().toISOString(),
    };
  }
}

/* ========================================================================== */
/* OutscraperProvider                                                         */
/* ========================================================================== */

/** Πεδία Outscraper Google Maps (search-v3 / reviews-v3). Ανεκτικός parser. */
interface OutscraperPlace {
  name?: string;
  place_id?: string;
  google_id?: string;
  full_address?: string;
  street?: string;
  city?: string;
  borough?: string;
  postal_code?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  site?: string;
  facebook?: string;
  instagram?: string;
  email_1?: string;
  type?: string;
  category?: string;
  subtypes?: string;
  rating?: number;
  reviews?: number;
  photos_count?: number;
  photo?: string;
  working_hours?: Record<string, string | string[]>;
  location_link?: string;
  business_status?: string;
  reviews_data?: Array<{
    author_title?: string;
    review_text?: string | null;
    review_rating?: number;
    review_datetime_utc?: string;
  }>;
}
interface OutscraperResponse {
  status?: string;
  data?: OutscraperPlace[][] | OutscraperPlace[];
}

const OUTSCRAPER_DAY_ORDER = ["Δευτέρα", "Τρίτη", "Τετάρτη", "Πέμπτη", "Παρασκευή", "Σάββατο", "Κυριακή"];

function flattenOutscraper(data: OutscraperResponse["data"]): OutscraperPlace[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((d) => (Array.isArray(d) ? d : [d]));
}

export class OutscraperProvider implements LeadProvider {
  readonly id = "outscraper" as const;
  readonly label = "Outscraper (Google Maps)";
  private readonly baseUrl = "https://api.app.outscraper.com";

  constructor(private readonly apiKey: string) {
    if (!apiKey) throw new LeadProviderError("Λείπει το OUTSCRAPER_API_KEY", "outscraper");
  }

  private async get(path: string, query: Record<string, string>): Promise<OutscraperResponse> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const res = await fetch(url, { headers: { "X-API-KEY": this.apiKey }, cache: "no-store" });
    if (!res.ok) {
      const details = await res.text().catch(() => "");
      throw new LeadProviderError(`Σφάλμα Outscraper (${res.status}).`, "outscraper", res.status, details.slice(0, 2000));
    }
    return (await res.json()) as OutscraperResponse;
  }

  private toRawPlace(p: OutscraperPlace, searchCity: string): RawPlace | null {
    if (!p.name) return null;
    const weekdayText = p.working_hours
      ? OUTSCRAPER_DAY_ORDER.concat(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"])
          .filter((day) => p.working_hours![day] !== undefined)
          .map((day) => {
            const v = p.working_hours![day]!;
            return `${day}: ${Array.isArray(v) ? v.join(", ") : v}`;
          })
          .slice(0, 7)
      : [];
    return {
      externalId: p.place_id ?? null,
      name: p.name,
      category: p.category ?? p.type ?? null,
      googleTypes: [],
      address: p.full_address ?? null,
      city: p.city ?? searchCity,
      area: p.borough ?? null,
      postalCode: p.postal_code ?? null,
      lat: typeof p.latitude === "number" ? p.latitude : null,
      lng: typeof p.longitude === "number" ? p.longitude : null,
      phone: p.phone ?? null,
      email: p.email_1 ?? null,
      websiteUri: p.site ?? null,
      extraUrls: [p.facebook, p.instagram].filter((u): u is string => Boolean(u)),
      mapsUrl: p.location_link ?? null,
      rating: typeof p.rating === "number" ? p.rating : null,
      reviewCount: typeof p.reviews === "number" ? p.reviews : 0,
      reviews: (p.reviews_data ?? [])
        .filter((r) => typeof r.review_rating === "number")
        .map((r) => ({
          author: r.author_title ?? "Πελάτης",
          rating: Math.min(5, Math.max(1, r.review_rating!)),
          text: (r.review_text ?? "").slice(0, 5000),
          relativeTime: null,
          publishedAt: r.review_datetime_utc ?? null,
          language: null,
        })),
      photos: p.photo ? [{ url: p.photo, ref: null, width: null, height: null, attribution: null }] : [],
      photosCount: p.photos_count ?? 0,
      openingHours: weekdayText.length ? { periods: [], weekdayText, alwaysOpen: false } : null,
      businessStatus: p.business_status ?? null,
      raw: { place_id: p.place_id, google_id: p.google_id, subtypes: p.subtypes },
    };
  }

  async search(params: LeadSearchParams): Promise<LeadSearchResult> {
    const startedAt = Date.now();
    const query = buildTextQuery(params);
    const data = await this.get("/maps/search-v3", {
      query,
      limit: String(Math.min(params.limit, 60)),
      language: "el",
      region: "GR",
      async: "false",
    });
    const fetchedAt = new Date();
    const candidates = flattenOutscraper(data.data)
      .map((p) => this.toRawPlace(p, params.city))
      .filter((p): p is RawPlace => p !== null)
      .map((p) => buildLeadCandidate(p, { provider: "outscraper", searchKeyword: params.keyword, fetchedAt }));
    return finalizeResult("outscraper", query, candidates, startedAt, 1);
  }

  async enrich(candidate: LeadCandidate): Promise<LeadCandidate> {
    if (!candidate.external_place_id) return candidate;
    const data = await this.get("/maps/reviews-v3", {
      query: candidate.external_place_id,
      reviewsLimit: "10",
      sort: "most_relevant",
      language: "el",
      async: "false",
    });
    const place = flattenOutscraper(data.data)[0];
    if (!place) return candidate;
    const raw = this.toRawPlace(place, candidate.city ?? "");
    if (!raw?.reviews.length) return candidate;
    return { ...candidate, reviews: raw.reviews, source_fetched_at: new Date().toISOString() };
  }
}

/* ========================================================================== */
/* Factory                                                                    */
/* ========================================================================== */

type Env = Record<string, string | undefined>;

/**
 * Επιλογή παρόχου από LEAD_PROVIDER (mock | places_api | outscraper).
 * Αν λείπει κλειδί: mock σε development, σφάλμα σε production.
 */
export function createLeadProvider(requested?: LeadProviderId, env: Env = process.env): LeadProvider {
  const id = requested ?? (env.LEAD_PROVIDER as LeadProviderId | undefined) ?? "mock";
  const missingKey = (name: string): LeadProvider => {
    // Σε production δεν επιτρέπουμε σιωπηλή μετάπτωση σε ψεύτικα δεδομένα.
    if (env.NODE_ENV === "production") throw new LeadProviderError(`Λείπει το ${name}`, id);
    return new MockLeadProvider({ latencyMs: 250 });
  };
  switch (id) {
    case "places_api":
      return env.GOOGLE_PLACES_API_KEY ? new PlacesApiProvider(env.GOOGLE_PLACES_API_KEY) : missingKey("GOOGLE_PLACES_API_KEY");
    case "outscraper":
      return env.OUTSCRAPER_API_KEY ? new OutscraperProvider(env.OUTSCRAPER_API_KEY) : missingKey("OUTSCRAPER_API_KEY");
    default:
      return new MockLeadProvider({ latencyMs: 250 });
  }
}
