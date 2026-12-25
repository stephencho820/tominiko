import "server-only";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { runSupabaseQuery } from "@/lib/supabase/query";
import { DEFAULT_FAQ, parseFaq, type FaqItem } from "@/lib/faq";

export async function readFaq(): Promise<{ items: FaqItem[]; error: boolean }> {
  if (!hasSupabaseEnv) return { items: DEFAULT_FAQ, error: false };
  try {
    const db = await createClient();
    const { data, error } = await runSupabaseQuery(async (signal) =>
      await db.from("page_settings").select("texts").eq("slug", "faq").abortSignal(signal).maybeSingle()
    );
    if (error) return { items: [], error: true };
    if (!data) return { items: DEFAULT_FAQ, error: false };
    const items = parseFaq(data.texts?.items);
    return items === null ? { items: [], error: true } : { items, error: false };
  } catch {
    return { items: [], error: true };
  }
}
