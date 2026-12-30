"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyAdminsOfNewSubscription } from "@/lib/order-notifications";
import { compositionForWeight } from "@/lib/subscription-plans";
import { createClient } from "@/lib/supabase/server";

export async function requestSubscription(formData: FormData) {
  const preference = String(formData.get("coffee_preference") ?? "");
  const frequency = Number(formData.get("frequency_weeks"));
  const weight = Number(formData.get("weight_grams"));
  if (!["roaster_choice", "blend", "single_origin", "decaf"].includes(preference) || ![2, 4].includes(frequency) || !compositionForWeight(weight)) redirect("/subscription?error=invalid");
  const cups = String(formData.get("cups") ?? "");
  const reviewParams = new URLSearchParams({ step: "review", taste: preference, weight: String(weight), frequency: String(frequency) });
  if (["occasional", "alternate", "daily", "multiple"].includes(cups)) reviewParams.set("cups", cups);
  const review = "/subscription?" + reviewParams.toString();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/subscription/login?next=" + encodeURIComponent(review));
  const { data: saved, error } = await supabase.from("coffee_subscriptions").insert({ user_id: user.id, coffee_preference: preference, frequency_weeks: frequency, weight_grams: weight, status: "requested" }).select("id").single();
  if (error || !saved) redirect(review + "&error=save");
  after(() => notifyAdminsOfNewSubscription(saved.id));
  revalidatePath("/subscription");
  redirect("/subscription?requested=1");
}
