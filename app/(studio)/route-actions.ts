"use server";

import { z } from "zod";

import { fail, ok, zodFail, type ActionResult } from "@/lib/actions";
import { requireWorkspace } from "@/lib/auth/workspace";
import { MAX_ROUTE_STOPS, nearestNeighborOrder, straightRoute, type PlannedRoute, type RouteStop } from "@/lib/data/route";

/**
 * Υπολογισμός διαδρομής επισκέψεων. Δοκιμάζει πρώτα τον δημόσιο OSRM (δρόμοι + βέλτιστη
 * σειρά, δωρεάν, χωρίς κλειδί)· αν αργήσει ή αποτύχει, γυρίζει σε πλησιέστερο γείτονα με
 * ευθείες γραμμές. Οι συντεταγμένες των στάσεων ελέγχονται ότι ανήκουν σε leads του workspace.
 */

const OSRM_URL = process.env.OSRM_URL || "https://router.project-osrm.org";

const PointSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const PlanInputSchema = z.object({
  leadIds: z.array(z.uuid()).min(1).max(MAX_ROUTE_STOPS),
  start: PointSchema.nullish(),
});

const OsrmTripSchema = z.object({
  code: z.literal("Ok"),
  waypoints: z.array(z.object({ waypoint_index: z.number().int() })),
  trips: z
    .array(
      z.object({
        distance: z.number(),
        duration: z.number(),
        geometry: z.object({ coordinates: z.array(z.tuple([z.number(), z.number()])) }),
        legs: z.array(z.object({ distance: z.number() })),
      }),
    )
    .min(1),
});

async function osrmTrip(stops: RouteStop[], start: { lat: number; lng: number } | null): Promise<PlannedRoute | null> {
  const pts = start ? [start, ...stops] : stops;
  if (pts.length < 2) return null;
  const coords = pts.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
  const url = `${OSRM_URL}/trip/v1/driving/${coords}?roundtrip=false&source=first&destination=any&geometries=geojson&overview=full`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "MapToSite-Studio/1.0" }, cache: "no-store" });
    if (!res.ok) return null;
    const parsed = OsrmTripSchema.safeParse(await res.json());
    if (!parsed.success || parsed.data.waypoints.length !== pts.length) return null;

    // waypoints[i].waypoint_index = θέση του σημείου i μέσα στη διαδρομή.
    const byPosition: Array<{ lat: number; lng: number; id?: string }> = new Array(pts.length);
    parsed.data.waypoints.forEach((w, i) => {
      byPosition[w.waypoint_index] = pts[i];
    });
    const order = byPosition.filter((p): p is RouteStop => Boolean(p && "id" in p && p.id)).map((p) => p.id);
    if (order.length !== stops.length) return null;

    const trip = parsed.data.trips[0];
    return {
      order,
      geometry: trip.geometry.coordinates,
      legsKm: trip.legs.map((l) => l.distance / 1000),
      distanceKm: trip.distance / 1000,
      durationMin: Math.round(trip.duration / 60),
      source: "roads",
      hasStart: Boolean(start),
    };
  } catch {
    return null;
  }
}

export async function planRouteAction(input: unknown): Promise<ActionResult<PlannedRoute>> {
  const parsed = PlanInputSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error, `Η διαδρομή δέχεται από 1 έως ${MAX_ROUTE_STOPS} στάσεις.`);
  const { supabase, workspace } = await requireWorkspace();

  const ids = [...new Set(parsed.data.leadIds)];
  const { data, error } = await supabase.from("leads").select("id, lat, lng").eq("workspace_id", workspace.id).in("id", ids);
  if (error) return fail("Δεν βρέθηκαν τα leads της διαδρομής.");

  const byId = new Map((data ?? []).map((r) => [r.id as string, r]));
  const stops: RouteStop[] = [];
  for (const id of ids) {
    const r = byId.get(id);
    if (r && r.lat !== null && r.lng !== null) stops.push({ id, lat: Number(r.lat), lng: Number(r.lng) });
  }
  if (stops.length === 0) return fail("Καμία στάση δεν έχει τοποθεσία.");

  const start = parsed.data.start ?? null;
  const roads = await osrmTrip(stops, start);
  if (roads) return ok(roads);

  const fallback = straightRoute(nearestNeighborOrder(stops, start), start);
  return ok(fallback, "Η υπηρεσία δρόμων δεν απάντησε· η σειρά υπολογίστηκε με ευθείες αποστάσεις.");
}
