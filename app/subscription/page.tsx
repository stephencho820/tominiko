import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { SubscriptionBuilder, type SubscriptionRequest } from "@/components/SubscriptionBuilder";
import "./subscription-flow.css";

export const metadata: Metadata = { title: "Zero Degrees Club", description: "취향에 맞는 커피를 로스터가 큐레이션하는 Zero Degrees Club." };

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = new URLSearchParams();
  for (const key of ["step", "taste", "cups", "weight", "frequency"]) {
    const value = params[key];
    if (typeof value === "string") next.set(key, value);
  }
  const loginUrl = "/subscription/login?next=" + encodeURIComponent("/subscription" + (next.size ? "?" + next.toString() : ""));
  if (!hasSupabaseEnv) redirect(loginUrl);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(loginUrl);
  const { data, error } = await supabase.from("coffee_subscriptions").select("id,coffee_preference,frequency_weeks,weight_grams,status,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10);
  const requests: SubscriptionRequest[] = data ?? [];
  return <Suspense fallback={<main className="club-flow-loading" role="status">Zero Degrees Club · 불러오는 중…</main>}>
    <SubscriptionBuilder requests={requests} historyError={Boolean(error)} />
  </Suspense>;
}
