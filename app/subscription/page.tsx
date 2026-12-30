import type { Metadata } from "next";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { SubscriptionBuilder, type SubscriptionRequest } from "@/components/SubscriptionBuilder";
import "./subscription-flow.css";

export const metadata: Metadata = { title: "Coffee Subscription | Casa di Stefano", description: "취향에 맞는 커피를 로스터가 큐레이션하는 Casa di Stefano 커피 클럽." };

export default async function SubscriptionPage() {
  let signedIn = false;
  let requests: SubscriptionRequest[] = [];
  let historyError = false;
  if (hasSupabaseEnv) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    signedIn = Boolean(user);
    if (user) {
      const { data, error } = await supabase.from("coffee_subscriptions").select("id,coffee_preference,frequency_weeks,weight_grams,status,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10);
      requests = data ?? [];
      historyError = Boolean(error);
    }
  }
  return <Suspense fallback={<main className="club-flow-loading" role="status">Coffee Club · 불러오는 중…</main>}>
    <SubscriptionBuilder signedIn={signedIn} requests={requests} historyError={historyError} />
  </Suspense>;
}
