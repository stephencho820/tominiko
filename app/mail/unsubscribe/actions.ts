"use server";
import { createServiceClient } from "@/lib/supabase/service";
import { isTextPostId } from "@/lib/text-posts";

export async function unsubscribe(token:string,topic:string) {
  if (!isTextPostId(token) || !["letter","coupon"].includes(topic)) return false;
  const {error,data}=await createServiceClient().from("casa_mail_optins").delete().eq("topic",topic).eq("token",token).select("topic");
  return !error && !!data?.length;
}