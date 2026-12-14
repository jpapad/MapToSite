import "server-only";

import { z } from "zod";

import type { SearchBounds } from "@/types/domain";

/**
 * Τοποθεσίες από το Google Places (API New): αυτόματη συμπλήρωση για πόλεις, χωριά,
 * δήμους και γειτονιές της Ελλάδας, και ανάκτηση των ορίων (viewport) της επιλογής.
 * Χρησιμοποιεί session token: οι κλήσεις αυτόματης συμπλήρωσης μιας συνεδρίας
 * χρεώνονται μαζί με την τελική ανάκτηση στοιχείων (φθηνό SKU, μόνο id/όρια).
 */

const BASE = "https://places.googleapis.com/v1";
const LOCATION_TYPES = ["locality", "sublocality", "neighborhood", "administrative_area_level_3", "administrative_area_level_2"];

export interface LocationSuggestion {
  placeId: string | null;
  main: string;
  secondary: string | null;
}

export interface ResolvedLocation {
  label: string;
  center: { lat: number; lng: number } | null;
  bounds: SearchBounds | null;
}

const AutocompleteSchema = z.object({
  suggestions: z
    .array(
      z.object({
        placePrediction: z
          .object({
            placeId: z.string(),
            text: z.object({ text: z.string() }).optional(),
            structuredFormat: z
              .object({
                mainText: z.object({ text: z.string() }),
                secondaryText: z.object({ text: z.string() }).optional(),
              })
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

const LatLngWire = z.object({ latitude: z.number(), longitude: z.number() });
const DetailsSchema = z.object({
  displayName: z.object({ text: z.string() }).optional(),
  formattedAddress: z.string().optional(),
  location: LatLngWire.optional(),
  viewport: z.object({ low: LatLngWire, high: LatLngWire }).optional(),
});

/** Γνωστές πόλεις για λειτουργία χωρίς κλειδί (mock). */
const FALLBACK_CITIES = [
  "Αθήνα", "Θεσσαλονίκη", "Πάτρα", "Ηράκλειο", "Λάρισα", "Βόλος", "Ιωάννινα", "Χανιά", "Καλαμάτα", "Πειραιάς",
  "Ρόδος", "Κέρκυρα", "Σέρρες", "Καβάλα", "Τρίκαλα", "Λαμία", "Χαλκίδα", "Κομοτηνή", "Αλεξανδρούπολη", "Κατερίνη",
];

function apiKey(): string | null {
  return process.env.LEAD_PROVIDER === "places_api" ? (process.env.GOOGLE_PLACES_API_KEY ?? null) : null;
}

function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export async function suggestLocations(input: string, sessionToken: string): Promise<LocationSuggestion[]> {
  const key = apiKey();
  if (!key) {
    const q = stripAccents(input);
    return FALLBACK_CITIES.filter((c) => stripAccents(c).includes(q))
      .slice(0, 6)
      .map((c) => ({ placeId: null, main: c, secondary: "Ελλάδα" }));
  }

  const res = await fetch(`${BASE}/places:autocomplete`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    body: JSON.stringify({
      input,
      sessionToken,
      languageCode: "el",
      includedRegionCodes: ["gr"],
      includedPrimaryTypes: LOCATION_TYPES,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`autocomplete ${res.status}`);
  const parsed = AutocompleteSchema.safeParse(await res.json());
  if (!parsed.success) return [];
  return (parsed.data.suggestions ?? []).flatMap((s) => {
    const p = s.placePrediction;
    if (!p) return [];
    const main = p.structuredFormat?.mainText.text ?? p.text?.text ?? "";
    if (!main) return [];
    return [{ placeId: p.placeId, main, secondary: p.structuredFormat?.secondaryText?.text ?? null }];
  });
}

export async function resolveLocation(placeId: string, sessionToken: string, fallbackLabel: string): Promise<ResolvedLocation> {
  const key = apiKey();
  if (!key) return { label: fallbackLabel, center: null, bounds: null };

  const url = `${BASE}/places/${encodeURIComponent(placeId)}?languageCode=el&sessionToken=${encodeURIComponent(sessionToken)}`;
  const res = await fetch(url, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "id,displayName,formattedAddress,location,viewport" },
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`details ${res.status}`);
  const parsed = DetailsSchema.safeParse(await res.json());
  if (!parsed.success) return { label: fallbackLabel, center: null, bounds: null };
  const d = parsed.data;
  return {
    label: fallbackLabel || d.displayName?.text || d.formattedAddress || "",
    center: d.location ? { lat: d.location.latitude, lng: d.location.longitude } : null,
    bounds: d.viewport
      ? {
          low: { lat: d.viewport.low.latitude, lng: d.viewport.low.longitude },
          high: { lat: d.viewport.high.latitude, lng: d.viewport.high.longitude },
        }
      : null,
  };
}
