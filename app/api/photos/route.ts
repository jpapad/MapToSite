import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const REF_PATTERN = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;

/**
 * Proxy φωτογραφιών Google Places: το API key μένει στον server.
 * Επιτρέπεται για συνδεδεμένους χρήστες ή για φωτογραφίες που χρησιμοποιούνται σε δημοσιευμένο demo
 * (ώστε να μην μπορεί κάποιος να χρεώνει το key σας με τυχαία refs).
 */
export async function GET(request: NextRequest) {
  const ref = request.nextUrl.searchParams.get("ref") ?? "";
  const width = Math.min(1600, Math.max(200, Number(request.nextUrl.searchParams.get("w")) || 1200));
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!REF_PATTERN.test(ref) || !apiKey) return new NextResponse(null, { status: 404 });

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    const { data: allowed } = await supabase.rpc("is_published_photo_ref", { p_ref: ref });
    if (!allowed) return new NextResponse(null, { status: 404 });
  }

  const res = await fetch(
    `https://places.googleapis.com/v1/${ref}/media?maxWidthPx=${width}&skipHttpRedirect=true&key=${encodeURIComponent(apiKey)}`,
    { next: { revalidate: 60 * 60 * 12 } },
  );
  if (!res.ok) return new NextResponse(null, { status: 404 });
  const data = (await res.json()) as { photoUri?: string };
  if (!data.photoUri) return new NextResponse(null, { status: 404 });

  return NextResponse.redirect(data.photoUri, {
    status: 302,
    headers: { "Cache-Control": "public, max-age=21600, s-maxage=21600" },
  });
}
