import { z } from "zod";

import { distanceKm } from "@/types/domain";

/**
 * Διαδρομή επισκέψεων: έως 10 στάσεις (όσες χωράει ένα link οδηγιών του Google Maps
 * χωρίς σημείο εκκίνησης: προορισμός + 9 ενδιάμεσα).
 * Η κατάσταση κρατιέται στον browser (localStorage) ανά workspace· οι επισκέψεις
 * καταγράφονται κανονικά στο ιστορικό του lead ως επαφή «Αυτοπροσώπως».
 */

export const MAX_ROUTE_STOPS = 10;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteStop extends LatLng {
  id: string;
}

export const VISIT_OUTCOMES = [
  { outcome: "interested", label: "Ενδιαφέρεται" },
  { outcome: "no_answer", label: "Δεν ήταν εκεί" },
  { outcome: "callback", label: "Να ξαναπεράσω" },
  { outcome: "not_interested", label: "Δεν ενδιαφέρεται" },
] as const;

export type VisitOutcome = (typeof VISIT_OUTCOMES)[number]["outcome"];

export interface PlannedRoute {
  /** Τα ids των στάσεων με τη σειρά επίσκεψης. */
  order: string[];
  /** [lng, lat] σημεία της γραμμής (δρόμοι από OSRM ή ευθείες). */
  geometry: Array<[number, number]>;
  /** Απόσταση κάθε σκέλους σε χλμ· το πρώτο ξεκινά από την αφετηρία, αν δόθηκε. */
  legsKm: number[];
  distanceKm: number;
  durationMin: number;
  source: "roads" | "straight";
  hasStart: boolean;
}

const RouteStateSchema = z.object({
  v: z.literal(1),
  stops: z.array(z.string().max(64)).max(MAX_ROUTE_STOPS),
  visited: z.record(z.string(), z.enum(["interested", "no_answer", "callback", "not_interested"])),
  planned: z
    .object({
      order: z.array(z.string()),
      geometry: z.array(z.tuple([z.number(), z.number()])).max(20_000),
      legsKm: z.array(z.number()),
      distanceKm: z.number(),
      durationMin: z.number(),
      source: z.enum(["roads", "straight"]),
      hasStart: z.boolean(),
    })
    .nullable(),
});

export type RouteState = z.infer<typeof RouteStateSchema>;

export const EMPTY_ROUTE: RouteState = { v: 1, stops: [], visited: {}, planned: null };

export function routeStorageKey(workspaceId: string): string {
  return `maptosite:route:${workspaceId}`;
}

export function parseRouteState(raw: string | null): RouteState {
  if (!raw) return EMPTY_ROUTE;
  try {
    const parsed = RouteStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : EMPTY_ROUTE;
  } catch {
    return EMPTY_ROUTE;
  }
}

/** Ισχύει η υπολογισμένη διαδρομή; Μόνο αν περιέχει ακριβώς τις τωρινές στάσεις. */
export function plannedMatches(state: RouteState): boolean {
  const p = state.planned;
  if (!p || p.order.length !== state.stops.length) return false;
  const set = new Set(state.stops);
  return p.order.every((id) => set.has(id));
}

/** Πλησιέστερος γείτονας + βελτίωση 2-opt. Για εφεδρεία όταν δεν απαντά ο OSRM. */
export function nearestNeighborOrder(stops: RouteStop[], start?: LatLng | null): RouteStop[] {
  if (stops.length <= 1) return [...stops];
  const remaining = [...stops];
  const ordered: RouteStop[] = [];
  let current: LatLng = start ?? remaining.shift()!;
  if (!start) ordered.push(current as RouteStop);
  while (remaining.length) {
    let bestIdx = 0;
    let best = Infinity;
    remaining.forEach((s, i) => {
      const d = distanceKm(current, s);
      if (d < best) {
        best = d;
        bestIdx = i;
      }
    });
    current = remaining.splice(bestIdx, 1)[0];
    ordered.push(current as RouteStop);
  }

  // 2-opt (ανοιχτή διαδρομή)
  const pts: LatLng[] = start ? [start, ...ordered] : ordered;
  const fixed = start ? 1 : 0;
  let improved = true;
  for (let pass = 0; improved && pass < 20; pass++) {
    improved = false;
    for (let i = Math.max(1, fixed); i < pts.length - 1; i++) {
      for (let k = i + 1; k < pts.length; k++) {
        const a = pts[i - 1];
        const b = pts[i];
        const c = pts[k];
        const d = pts[k + 1];
        const before = distanceKm(a, b) + (d ? distanceKm(c, d) : 0);
        const after = distanceKm(a, c) + (d ? distanceKm(b, d) : 0);
        if (after + 1e-9 < before) {
          const rev = pts.slice(i, k + 1).reverse();
          pts.splice(i, rev.length, ...rev);
          improved = true;
        }
      }
    }
  }
  return (start ? pts.slice(1) : pts) as RouteStop[];
}

/** Διαδρομή με ευθείες γραμμές, στη σειρά που δίνεται. Χρόνος: ~25 χλμ/ώρα στην πόλη. */
export function straightRoute(ordered: RouteStop[], start?: LatLng | null): PlannedRoute {
  const pts: LatLng[] = start ? [start, ...ordered] : ordered;
  const legsKm: number[] = [];
  for (let i = 1; i < pts.length; i++) legsKm.push(distanceKm(pts[i - 1], pts[i]));
  const total = legsKm.reduce((a, b) => a + b, 0);
  return {
    order: ordered.map((s) => s.id),
    geometry: pts.map((p) => [p.lng, p.lat]),
    legsKm,
    distanceKm: total,
    durationMin: Math.round((total / 25) * 60),
    source: "straight",
    hasStart: Boolean(start),
  };
}

/**
 * Link οδηγιών Google Maps για τις στάσεις που απομένουν. Χωρίς origin, ώστε η
 * πλοήγηση να ξεκινά από την τρέχουσα θέση του κινητού. Δεν χρειάζεται κλειδί.
 */
export function googleMapsDirectionsUrl(remaining: LatLng[]): string | null {
  if (remaining.length === 0) return null;
  const fmt = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  const destination = remaining[remaining.length - 1];
  const waypoints = remaining.slice(0, -1).slice(0, 9);
  const params = new URLSearchParams({ api: "1", destination: fmt(destination), travelmode: "driving" });
  if (waypoints.length) params.set("waypoints", waypoints.map(fmt).join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** Χιλιόμετρα που έχουν διανυθεί ως την τελευταία επισκεμμένη στάση (με τη σειρά της διαδρομής). */
export function kmDone(planned: PlannedRoute, visited: ReadonlySet<string>): number {
  let lastVisited = -1;
  planned.order.forEach((id, i) => {
    if (visited.has(id)) lastVisited = i;
  });
  if (lastVisited < 0) return 0;
  const legsUntil = planned.hasStart ? lastVisited + 1 : lastVisited;
  return planned.legsKm.slice(0, legsUntil).reduce((a, b) => a + b, 0);
}
