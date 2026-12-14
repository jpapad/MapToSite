import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { DemoAssistant } from "@/components/demo/demo-assistant";
import { DemoRenderer } from "@/components/demo/demo-renderer";
import { onAccentColor } from "@/components/demo/theme";
import { ViewTracker } from "@/components/demo/tracking";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getRequestOrigin } from "@/lib/urls";
import { DemoContentSchema, type DemoContentJSON } from "@/types/domain";

const getPublicDemo = cache(
  async (
    slug: string,
  ): Promise<{ content: DemoContentJSON; slug: string } | null> => {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 90) return null;
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("get_public_demo", {
      p_slug: slug,
    });
    if (error) {
      console.error("[demo] load failed", error);
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    const parsed = DemoContentSchema.safeParse(row.content);
    if (!parsed.success) {
      console.error(
        "[demo] invalid content",
        slug,
        parsed.error.issues.slice(0, 3),
      );
      return null;
    }
    return { content: parsed.data, slug: row.slug as string };
  },
);

export async function generateMetadata({
  params,
}: PageProps<"/d/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const demo = await getPublicDemo(slug);
  if (!demo)
    return {
      title: "Η σελίδα δεν βρέθηκε",
      robots: { index: false, follow: false },
    };
  const { meta, hero } = demo.content;
  // Οι φωτογραφίες Places είναι σχετικά URLs (/api/photos?…): το preview του WhatsApp/Viber θέλει απόλυτο.
  const image = hero.imageUrl ?? demo.content.gallery.images[0]?.url ?? null;
  const ogImage = image
    ? image.startsWith("http")
      ? image
      : `${await getRequestOrigin()}${image}`
    : null;
  return {
    title: { absolute: meta.seoTitle },
    description: meta.seoDescription,
    // Demo σελίδες: εκτός μηχανών αναζήτησης μέχρι να γίνουν πραγματικό site
    robots: { index: false, follow: false },
    openGraph: {
      title: meta.seoTitle,
      description: meta.seoDescription,
      locale: "el_GR",
      type: "website",
      siteName: meta.businessName,
      images: ogImage
        ? [{ url: ogImage, width: 1200, alt: meta.businessName }]
        : undefined,
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title: meta.seoTitle,
      description: meta.seoDescription,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

export default async function PublicDemoPage({
  params,
  searchParams,
}: PageProps<"/d/[slug]">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const demo = await getPublicDemo(slug);
  if (!demo) notFound();

  // ?preview=1: προβολή από το studio χωρίς καταγραφή
  const track = query.preview !== "1";

  // Βοηθός AI: μόνο αν είναι ενεργός στο workspace (χωρίς το migration 005 απλώς δεν εμφανίζεται).
  const supabase = await createSupabaseServerClient();
  const { data: assistant } = await supabase.rpc("get_demo_assistant", { p_slug: demo.slug });

  return (
    <>
      <DemoRenderer content={demo.content} slug={track ? demo.slug : null} />
      {track ? <ViewTracker slug={demo.slug} /> : null}
      {assistant ? (
        <DemoAssistant
          slug={demo.slug}
          businessName={demo.content.meta.businessName}
          accent={demo.content.theme.primaryColor}
          onAccent={onAccentColor(demo.content.theme.primaryColor)}
        />
      ) : null}
    </>
  );
}
