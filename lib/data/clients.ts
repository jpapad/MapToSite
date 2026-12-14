import type { ClientSubscription } from "@/types/domain";

export const CLIENT_SELECT =
  "*, lead:leads(id, name, city, category, phone, email, preset_key), demo:demos(id, slug, is_published)";

export interface ClientRow extends ClientSubscription {
  lead: { id: string; name: string; city: string | null; category: string | null; phone: string | null; email: string | null } | null;
  demo: { id: string; slug: string; is_published: boolean } | null;
}
