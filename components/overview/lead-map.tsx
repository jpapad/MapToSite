"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";

import { logOutreachAction } from "@/app/(studio)/pipeline/actions";
import { planRouteAction } from "@/app/(studio)/route-actions";
import { MAP_GROUP_LABELS, shortName, type MapGroup, type MapLead } from "@/lib/data/overview";
import {
  EMPTY_ROUTE,
  MAX_ROUTE_STOPS,
  VISIT_OUTCOMES,
  googleMapsDirectionsUrl,
  kmDone,
  parseRouteState,
  plannedMatches,
  routeStorageKey,
  straightRoute,
  type LatLng,
  type RouteState,
  type RouteStop,
  type VisitOutcome,
} from "@/lib/data/route";
import { cn } from "@/lib/utils";
import { LEAD_STAGE_LABELS } from "@/types/domain";

/**
 * Χάρτης ευκαιριών (MapLibre + OpenFreeMap: δωρεάν vector tiles, χωρίς κλειδί).
 * Αλλάζει με NEXT_PUBLIC_MAP_STYLE_URL. Τρεις ομάδες σημείων (γκρι περίγραμμα / μπλε /
 * πορτοκαλί) και, προαιρετικά, μια διαδρομή επισκέψεων με αριθμημένες στάσεις.
 */

const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/dark";
const GREECE: [number, number] = [22.9, 39.1];
const GROUPS: MapGroup[] = ["open", "active", "won"];
const VISIT_LABEL: Record<VisitOutcome, string> = Object.fromEntries(VISIT_OUTCOMES.map((v) => [v.outcome, v.label])) as Record<VisitOutcome, string>;

// --- Κατάσταση διαδρομής στο localStorage, ως external store (χωρίς hydration mismatch).
const ROUTE_EVENT = "maptosite:route";
function subscribeRoute(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(ROUTE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(ROUTE_EVENT, cb);
  };
}
function writeRoute(key: string, state: RouteState) {
  try {
    if (state.stops.length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ιδιωτική περιήγηση / γεμάτο storage: η διαδρομή απλώς δεν θα κρατηθεί
  }
  window.dispatchEvent(new Event(ROUTE_EVENT));
}

function fmtKm(km: number): string {
  return `${km.toLocaleString("el-GR", { maximumFractionDigits: km < 10 ? 1 : 0 })} χλμ`;
}
function fmtMin(min: number): string {
  if (min < 60) return `${min} λεπτά`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} ώρ. ${m} λ.` : `${h} ώρ.`;
}

function LegendDot({ group }: { group: MapGroup }) {
  if (group === "open") return <span className="size-2.5 rounded-full border-2 border-ink-400" aria-hidden="true" />;
  return <span className={cn("size-2.5 rounded-full", group === "active" ? "bg-[#60a5fa]" : "bg-accent")} aria-hidden="true" />;
}

function Icon({ d, size = 16 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ctrlBtn = "flex size-9 items-center justify-center rounded-[10px] border border-ink-700 bg-ink-900/90 text-ink-200 backdrop-blur hover:border-ink-500 hover:text-ink-100";

export function LeadMap({ leads, workspaceId, followupDays }: { leads: MapLead[]; workspaceId: string; followupDays: number }) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const fittedRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState<ReadonlySet<MapGroup>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [userLoc, setUserLoc] = useState<LatLng | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const storageKey = routeStorageKey(workspaceId);
  const rawRoute = useSyncExternalStore(
    subscribeRoute,
    () => window.localStorage.getItem(storageKey),
    () => null,
  );
  const route = useMemo(() => parseRouteState(rawRoute), [rawRoute]);

  const leadById = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);
  const counts = useMemo(() => {
    const c: Record<MapGroup, number> = { open: 0, active: 0, won: 0 };
    for (const l of leads) c[l.group] += 1;
    return c;
  }, [leads]);

  // Στάσεις που υπάρχουν ακόμα στα δεδομένα, με τη σειρά επίσκεψης.
  const planValid = plannedMatches(route);
  const orderedStops: RouteStop[] = useMemo(() => {
    const ids = planValid && route.planned ? route.planned.order : route.stops;
    return ids.flatMap((id) => {
      const l = leadById.get(id);
      return l ? [{ id, lat: l.lat, lng: l.lng }] : [];
    });
  }, [planValid, route, leadById]);
  const stopIndex = useMemo(() => new Map(orderedStops.map((s, i) => [s.id, i + 1])), [orderedStops]);
  const visitedSet = useMemo(() => new Set(Object.keys(route.visited)), [route.visited]);

  const plan = planValid && route.planned ? route.planned : orderedStops.length ? straightRoute(orderedStops) : null;
  const visitedCount = orderedStops.filter((s) => visitedSet.has(s.id)).length;
  const remaining = orderedStops.filter((s) => !visitedSet.has(s.id));
  const gmapsUrl = googleMapsDirectionsUrl(remaining);

  const selected = selectedId ? (leadById.get(selectedId) ?? null) : null;
  const selectedStop = selected ? (stopIndex.get(selected.id) ?? null) : null;

  // ------------------------------------------------------------------ χάρτης
  useEffect(() => {
    let cancelled = false;
    let map: MlMap | null = null;
    void import("maplibre-gl").then((ml) => {
      if (cancelled || !containerRef.current) return;
      map = new ml.Map({
        container: containerRef.current,
        style: STYLE_URL,
        center: GREECE,
        zoom: 5.6,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        cooperativeGestures: false,
        scrollZoom: false,
      });
      map.touchZoomRotate.disableRotation();
      const m = map;

      m.on("load", () => {
        // Πιο ήπιο, μονόχρωμο στυλ + ελληνικές ονομασίες όπου υπάρχουν.
        const paint: Array<[string, string, string]> = [
          ["background", "background-color", "#0d0d10"],
          ["water", "fill-color", "#15151a"],
          ["highway_minor", "line-color", "#1d1d22"],
          ["highway_major_inner", "line-color", "#25252b"],
          ["highway_major_casing", "line-color", "rgba(72,72,80,0.8)"],
        ];
        for (const [layer, prop, value] of paint) if (m.getLayer(layer)) m.setPaintProperty(layer, prop, value);
        for (const layer of m.getStyle().layers ?? []) {
          const sl = "source-layer" in layer ? layer["source-layer"] : undefined;
          if (layer.type === "symbol" && (sl === "place" || sl === "water_name" || sl === "transportation_name")) {
            m.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:el"], ["get", "name"]]);
          }
        }

        m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addSource("leads", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addSource("me", { type: "geojson", data: { type: "FeatureCollection", features: [] } });

        m.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#0d0d10", "line-width": 8, "line-opacity": 0.9 } });
        m.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#ff6b2c", "line-width": 3.5 } });

        m.addLayer({
          id: "leads-circle",
          type: "circle",
          source: "leads",
          filter: ["==", ["get", "stop"], 0],
          paint: {
            "circle-radius": ["match", ["get", "group"], "won", 7.5, "active", 6.5, 5.5],
            "circle-color": ["match", ["get", "group"], "won", "#ff6b2c", "active", "#60a5fa", "#0d0d10"],
            "circle-stroke-color": ["match", ["get", "group"], "open", "#8a8a95", "#0d0d10"],
            "circle-stroke-width": 2,
          },
        });
        m.addLayer({
          id: "stops-circle",
          type: "circle",
          source: "leads",
          filter: [">", ["get", "stop"], 0],
          paint: {
            "circle-radius": 11,
            "circle-color": ["case", ["get", "visited"], "#3f3f46", "#ff6b2c"],
            "circle-stroke-color": "#0d0d10",
            "circle-stroke-width": 2.5,
          },
        });
        m.addLayer({
          id: "stops-label",
          type: "symbol",
          source: "leads",
          filter: [">", ["get", "stop"], 0],
          layout: { "text-field": ["to-string", ["get", "stop"]], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-allow-overlap": true, "text-ignore-placement": true },
          paint: { "text-color": ["case", ["get", "visited"], "#d9d9de", "#0c0a09"] },
        });
        m.addLayer({
          id: "selected-ring",
          type: "circle",
          source: "leads",
          filter: ["==", ["get", "sel"], true],
          paint: { "circle-radius": ["case", [">", ["get", "stop"], 0], 15, 11], "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#f3f3f0", "circle-stroke-width": 2 },
        });
        m.addLayer({ id: "me", type: "circle", source: "me", paint: { "circle-radius": 7, "circle-color": "#3b82f6", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2.5 } });

        const clickable = ["stops-circle", "leads-circle"];
        m.on("click", (e) => {
          const hit = m.queryRenderedFeatures(e.point, { layers: clickable })[0];
          setSelectedId(hit ? String(hit.properties?.id ?? "") || null : null);
        });
        for (const layer of clickable) {
          m.on("mouseenter", layer, () => (m.getCanvas().style.cursor = "pointer"));
          m.on("mouseleave", layer, () => (m.getCanvas().style.cursor = ""));
        }
        mapRef.current = m;
        setReady(true);
      });
    });
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      fittedRef.current = false;
    };
  }, []);

  // Σημεία
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const features = leads
      .filter((l) => !hidden.has(l.group) || stopIndex.has(l.id))
      .map((l) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [l.lng, l.lat] },
        properties: { id: l.id, group: l.group, stop: stopIndex.get(l.id) ?? 0, visited: visitedSet.has(l.id), sel: l.id === selectedId },
      }))
      // Πελάτες και στάσεις τελευταία, ώστε να ζωγραφίζονται από πάνω.
      .sort((a, b) => Number(a.properties.group === "won") - Number(b.properties.group === "won"));
    (map.getSource("leads") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features });

    if (!fittedRef.current && leads.length > 0) {
      fittedRef.current = true;
      const lngs = leads.map((l) => l.lng);
      const lats = leads.map((l) => l.lat);
      map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: 70, maxZoom: 14, duration: 0 },
      );
    }
  }, [ready, leads, hidden, selectedId, stopIndex, visitedSet]);

  // Γραμμή διαδρομής
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const coords = plan && plan.geometry.length >= 2 ? plan.geometry : [];
    (map.getSource("route") as GeoJSONSource | undefined)?.setData(
      coords.length ? { type: "Feature", geometry: { type: "LineString", coordinates: coords }, properties: {} } : { type: "FeatureCollection", features: [] },
    );
    // Διακεκομμένη όταν είναι απλή εκτίμηση σε ευθεία.
    map.setPaintProperty("route-line", "line-dasharray", plan?.source === "roads" ? [1, 0] : [2, 1.6]);
  }, [ready, plan]);

  // Η θέση μου
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("me") as GeoJSONSource | undefined)?.setData(
      userLoc ? { type: "Feature", geometry: { type: "Point", coordinates: [userLoc.lng, userLoc.lat] }, properties: {} } : { type: "FeatureCollection", features: [] },
    );
  }, [ready, userLoc]);

  // Ετικέτα πάνω από το επιλεγμένο σημείο (θέση χωρίς React state, για ομαλή κίνηση).
  useEffect(() => {
    const map = mapRef.current;
    const el = labelRef.current;
    if (!ready || !map || !el || !selected) return;
    const update = () => {
      const p = map.project([selected.lng, selected.lat]);
      el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    };
    update();
    map.on("move", update);
    return () => {
      map.off("move", update);
    };
  }, [ready, selected]);

  // ------------------------------------------------------------------ ενέργειες
  function saveRoute(next: RouteState) {
    writeRoute(storageKey, next);
  }

  function toggleStop(id: string) {
    setMessage(null);
    if (route.stops.includes(id)) {
      const visited = { ...route.visited };
      delete visited[id];
      saveRoute({ ...route, stops: route.stops.filter((s) => s !== id), visited });
    } else if (route.stops.length >= MAX_ROUTE_STOPS) {
      setMessage(`Η διαδρομή χωράει έως ${MAX_ROUTE_STOPS} στάσεις.`);
    } else {
      // Νέα στάση στο τέλος, με τη σειρά που φαίνεται τώρα.
      saveRoute({ ...route, stops: [...orderedStops.map((s) => s.id), id] });
    }
  }

  function optimize() {
    setMessage(null);
    startTransition(async () => {
      const res = await planRouteAction({ leadIds: orderedStops.map((s) => s.id), start: userLoc });
      if (!res.ok) {
        setMessage(res.error);
        return;
      }
      saveRoute({ ...route, stops: res.data.order, planned: res.data });
      if (res.message) setMessage(res.message);
    });
  }

  function clearRoute() {
    setMessage(null);
    saveRoute(EMPTY_ROUTE);
  }

  function logVisit(leadId: string, outcome: VisitOutcome) {
    setMessage(null);
    startTransition(async () => {
      const res = await logOutreachAction({ leadId, channel: "in_person", outcome, followupDays: outcome === "not_interested" ? 0 : followupDays });
      if (!res.ok) {
        setMessage(res.error);
        return;
      }
      saveRoute({ ...route, visited: { ...route.visited, [leadId]: outcome } });
      router.refresh();
    });
  }

  function locate() {
    if (!("geolocation" in navigator)) {
      setMessage("Ο browser δεν δίνει τοποθεσία.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLoc(loc);
        mapRef.current?.flyTo({ center: [loc.lng, loc.lat], zoom: Math.max(mapRef.current.getZoom(), 13) });
      },
      () => setMessage("Δεν δόθηκε άδεια για την τοποθεσία."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  function toggleGroup(group: MapGroup) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
    if (selected?.group === group && !selectedStop) setSelectedId(null);
  }

  const total = orderedStops.length;
  const progress = total ? visitedCount / total : 0;
  const TICKS = 56;

  return (
    <section
      aria-label="Χάρτης leads"
      className={cn("relative isolate overflow-hidden rounded-[22px] border border-ink-800 bg-[#0d0d10]", total ? "min-h-[560px] lg:min-h-[620px]" : "min-h-[440px] lg:min-h-[520px]")}
    >
      {/* Inline style: το CSS του MapLibre (.maplibregl-map{position:relative}) είναι εκτός
          cascade layers και θα υπερίσχυε της κλάσης `absolute` του Tailwind. */}
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />

      {/* Ετικέτα πάνω από το σημείο */}
      <div ref={labelRef} className={cn("pointer-events-none absolute left-0 top-0 z-[5]", !selected && "hidden")} aria-hidden="true">
        {selected ? (
          <div className="-translate-x-1/2 -translate-y-[calc(100%+18px)] whitespace-nowrap rounded-xl border border-ink-700 bg-ink-850/95 px-3 py-1.5 shadow-xl shadow-black/40 backdrop-blur">
            <p className="text-[13px] font-semibold">{shortName(selected.name, 32)}</p>
            <p className="text-[11px] text-ink-400">
              {selectedStop ? `Στάση ${selectedStop} · ` : ""}
              {LEAD_STAGE_LABELS[selected.stage]}
            </p>
          </div>
        ) : null}
      </div>

      {leads.length === 0 ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0d0d10]/85 p-6 text-center">
          <p className="font-wide text-lg font-extrabold">Ο χάρτης είναι άδειος</p>
          <p className="max-w-sm text-sm text-ink-400">Τα leads με διεύθυνση από τον Lead Hunter θα εμφανιστούν εδώ ως σημεία.</p>
          <Link href="/hunter" className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-ink-950 hover:brightness-110">
            Άνοιγμα Lead Hunter
          </Link>
        </div>
      ) : null}

      {/* Υπόμνημα / φίλτρα */}
      <div className="absolute left-4 top-4 z-10 flex max-w-[calc(100%-5.5rem)] flex-wrap gap-1.5">
        {GROUPS.map((g) => {
          const off = hidden.has(g);
          return (
            <button
              key={g}
              type="button"
              aria-pressed={!off}
              onClick={() => toggleGroup(g)}
              className={cn(
                "flex h-8 items-center gap-2 rounded-full border border-ink-700 bg-ink-900/85 px-3 text-xs backdrop-blur hover:border-ink-500",
                off && "opacity-45 line-through",
              )}
            >
              <LegendDot group={g} />
              {MAP_GROUP_LABELS[g]} · <span className="tabular">{counts[g]}</span>
            </button>
          );
        })}
      </div>

      {/* Χειριστήρια */}
      <div className="absolute right-4 top-4 z-10 flex flex-col gap-1.5">
        <button type="button" aria-label="Μεγέθυνση" onClick={() => mapRef.current?.zoomIn()} className={ctrlBtn}>
          <Icon d="M12 5v14M5 12h14" />
        </button>
        <button type="button" aria-label="Σμίκρυνση" onClick={() => mapRef.current?.zoomOut()} className={ctrlBtn}>
          <Icon d="M5 12h14" />
        </button>
        <button type="button" aria-label="Η θέση μου" title="Η θέση μου" onClick={locate} className={cn(ctrlBtn, "mt-1.5", userLoc && "text-[#60a5fa]")}>
          <Icon d="M12 2v3M12 19v3M2 12h3M19 12h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z" />
        </button>
      </div>

      {/* Κάρτα επιλεγμένου lead */}
      {selected ? (
        <div role="dialog" aria-label={selected.name} className="absolute right-16 top-4 z-10 flex w-[min(300px,calc(100%-5.5rem))] flex-col gap-2.5 rounded-[18px] border border-ink-700 bg-ink-850/95 p-3.5 shadow-2xl shadow-black/50 backdrop-blur">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[15px] font-bold leading-snug">{selected.name}</p>
              <p className="truncate text-xs text-ink-400">
                {[selected.category, selected.rating !== null ? `${selected.rating.toLocaleString("el-GR")}★ · ${selected.reviewCount}` : null].filter(Boolean).join(" · ")}
              </p>
            </div>
            <button type="button" aria-label="Κλείσιμο" onClick={() => setSelectedId(null)} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-400 hover:bg-ink-800 hover:text-ink-100">
              <Icon d="M6 6l12 12M18 6 6 18" size={14} />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className={cn("rounded-full px-2 py-0.5", selected.group === "won" ? "bg-accent/15 text-accent-soft" : selected.group === "active" ? "bg-[#172033] text-[#93c5fd]" : "bg-ink-800 text-ink-300")}>
              {LEAD_STAGE_LABELS[selected.stage]}
            </span>
            <span className="tabular rounded-full bg-ink-800 px-2 py-0.5 text-ink-300">Score {selected.score}</span>
            {selectedStop ? <span className="rounded-full bg-accent/15 px-2 py-0.5 text-accent-soft">Στάση {selectedStop}</span> : null}
          </div>
          <div className="flex gap-1.5">
            <Link href={`/pipeline?lead=${selected.id}`} className="flex h-9 flex-1 items-center justify-center rounded-[10px] bg-accent text-[13px] font-bold text-ink-950 hover:brightness-110">
              Άνοιγμα
            </Link>
            <Link href={`/demos/${selected.id}`} className="flex h-9 flex-1 items-center justify-center rounded-[10px] border border-ink-600 text-[13px] font-semibold hover:border-ink-400">
              {selected.hasDemo ? "Demo Studio" : "Φτιάξε demo"}
            </Link>
          </div>
          <button
            type="button"
            onClick={() => toggleStop(selected.id)}
            className="flex h-9 items-center justify-center gap-2 rounded-[10px] border border-dashed border-ink-600 text-[13px] font-medium text-ink-200 hover:border-accent hover:text-accent-soft"
          >
            <Icon d={selectedStop ? "M5 12h14" : "M12 5v14M5 12h14"} size={14} />
            {selectedStop ? "Αφαίρεση από τη διαδρομή" : "Στη διαδρομή επισκέψεων"}
          </button>
          {selectedStop ? (
            route.visited[selected.id] ? (
              <p className="flex items-center gap-2 text-xs text-ink-300">
                <span className="flex size-5 items-center justify-center rounded-full bg-ok/15 text-ok">
                  <Icon d="m5 12 5 5L20 7" size={12} />
                </span>
                Επίσκεψη · {VISIT_LABEL[route.visited[selected.id]]}
              </p>
            ) : (
              <div className="flex flex-col gap-1.5 border-t border-ink-700 pt-2.5">
                <span className="text-xs text-ink-400">Πώς πήγε η επίσκεψη;</span>
                <div className="flex flex-wrap gap-1.5">
                  {VISIT_OUTCOMES.map((v) => (
                    <button
                      key={v.outcome}
                      type="button"
                      disabled={pending}
                      onClick={() => logVisit(selected.id, v.outcome)}
                      className={cn(
                        "h-8 rounded-full border px-2.5 text-xs disabled:opacity-50",
                        v.outcome === "interested" ? "border-[#14532d] bg-[#0c1f14] text-[#86efac] hover:border-ok" : "border-ink-600 text-ink-200 hover:border-ink-400",
                      )}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )
          ) : null}
        </div>
      ) : null}

      {/* Διαδρομή επισκέψεων */}
      {total > 0 && plan ? (
        <div className="absolute inset-x-3 bottom-3 z-10 flex flex-col gap-3 rounded-[18px] border border-ink-700 bg-ink-900/92 p-3.5 backdrop-blur md:inset-x-4 md:bottom-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1">
              <p className="font-wide text-[13px] font-extrabold">ΔΙΑΔΡΟΜΗ ΕΠΙΣΚΕΨΕΩΝ</p>
              <p className="tabular text-xs text-ink-400">
                {total} {total === 1 ? "στάση" : "στάσεις"} · {fmtKm(plan.distanceKm)} · ~{fmtMin(plan.durationMin)}
                {plan.source === "straight" ? " · εκτίμηση σε ευθεία" : " · με οδηγό από δρόμους"}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={optimize}
                disabled={pending || total < 1}
                title={userLoc ? "Ξεκινά από τη θέση σου" : "Πάτα «Η θέση μου» για να ξεκινά από εκεί που είσαι"}
                className="flex h-9 items-center gap-2 rounded-full bg-accent px-3.5 text-[13px] font-bold text-ink-950 hover:brightness-110 disabled:opacity-60"
              >
                <Icon d="M4 19c4 0 4-14 8-14s4 14 8 14" size={14} />
                {pending ? "Υπολογισμός…" : planValid && plan.source === "roads" ? "Ξανά υπολογισμός" : "Βέλτιστη σειρά"}
              </button>
              {gmapsUrl ? (
                <a href={gmapsUrl} target="_blank" rel="noopener noreferrer" className="flex h-9 items-center gap-1.5 rounded-full border border-ink-600 px-3.5 text-[13px] font-semibold hover:border-ink-400">
                  Πλοήγηση
                  <Icon d="M7 17 17 7M9 7h8v8" size={13} />
                </a>
              ) : null}
              <button type="button" onClick={clearRoute} className="h-9 rounded-full px-3 text-[13px] text-ink-400 hover:text-ink-100">
                Καθαρισμός
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="tabular w-[124px] shrink-0 text-xs text-ink-300">
              {visitedCount} από {total} επισκέψεις
            </span>
            <div className="relative flex h-6 flex-1 items-center justify-between" role="meter" aria-label="Πρόοδος επισκέψεων" aria-valuemin={0} aria-valuemax={total} aria-valuenow={visitedCount}>
              {Array.from({ length: TICKS }, (_, i) => (
                <span key={i} className={cn("w-[2px] rounded-full", i % 7 === 0 ? "h-4" : "h-2.5", i / (TICKS - 1) <= progress && progress > 0 ? "bg-accent" : "bg-ink-600")} />
              ))}
              <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-ink-950" style={{ left: `${progress * 100}%` }} />
            </div>
            <span className="tabular hidden shrink-0 text-xs text-ink-400 sm:inline">
              {fmtKm(planValid && route.planned ? kmDone(route.planned, visitedSet) : 0)} / {fmtKm(plan.distanceKm)}
            </span>
          </div>

          <ol className="scroll-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
            {orderedStops.map((s, i) => {
              const lead = leadById.get(s.id)!;
              const done = visitedSet.has(s.id);
              return (
                <li key={s.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(s.id);
                      mapRef.current?.easeTo({ center: [s.lng, s.lat], zoom: Math.max(mapRef.current.getZoom(), 14) });
                    }}
                    className={cn(
                      "flex h-8 items-center gap-2 rounded-full border pl-1 pr-3 text-xs",
                      s.id === selectedId ? "border-ink-300" : "border-ink-700 hover:border-ink-500",
                      done && "text-ink-400",
                    )}
                  >
                    <span className={cn("tabular flex size-6 items-center justify-center rounded-full text-[11px] font-bold", done ? "bg-ink-700 text-ink-200" : "bg-accent text-ink-950")}>
                      {done ? <Icon d="m5 12 5 5L20 7" size={12} /> : i + 1}
                    </span>
                    {shortName(lead.name, 22)}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ) : leads.length > 0 ? (
        <p className="pointer-events-none absolute bottom-4 left-4 z-10 rounded-full bg-ink-900/85 px-3 py-1.5 text-xs text-ink-400 backdrop-blur">
          Πάτα ένα σημείο και «Στη διαδρομή επισκέψεων» για να σχεδιάσεις την ημέρα σου
        </p>
      ) : null}

      {message ? (
        <div role="status" className="absolute left-1/2 top-16 z-20 flex max-w-[90%] -translate-x-1/2 items-center gap-3 rounded-full border border-ink-700 bg-ink-850 px-4 py-2 text-xs text-ink-200 shadow-xl">
          {message}
          <button type="button" onClick={() => setMessage(null)} aria-label="Κλείσιμο μηνύματος" className="text-ink-400 hover:text-ink-100">
            <Icon d="M6 6l12 12M18 6 6 18" size={12} />
          </button>
        </div>
      ) : null}
    </section>
  );
}
