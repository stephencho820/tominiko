import { createClient } from "@/lib/supabase/server";
import { productVariants, tastingNotes, STANDARD_GRINDS } from "@/lib/products";
import { siteUrl } from "@/lib/site";
import type { Product } from "@/types";

export async function onlineProducts() {
  const db = await createClient();
  const { data, error } = await db.from("products").select("*").in("status", ["active","sold-out"]).order("display_order");
  if (error) throw new Error("Catalog temporarily unavailable");
  return ((data ?? []) as Product[]).filter(p => (p.sales_channels ?? ["online"]).includes("online"));
}
export function publicCoffee(p: Product) {
  const photo = p.primary_image_url || p.image_url || p.thumbnail_url;
  return { id:p.id, name:p.korean_name || p.name, englishName:p.name, origin:p.origin, roast:p.roast_level, notes:tastingNotes(p), tags:p.discovery_tags, type:p.product_type, format:p.product_format, acidity:p.acidity, sweetness:p.sweetness, body:p.body, brewing:p.recommended_brewing_methods, image:photo && /^https:\/\//.test(photo) ? photo : null, url:siteUrl()+"/shop/"+encodeURIComponent(p.slug), options:productVariants(p).map(v=>({id:v.id,size:v.size,price:v.salePrice ?? v.price,available:v.available,stock:Math.min(20,v.stock)})), grinds:p.product_format==="coffee_bag"?["Filter"]:STANDARD_GRINDS, currency:"KRW" };
}
export async function searchCoffee(query = "") {
  const all = (await onlineProducts()).map(publicCoffee);
  const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return all.filter(p=>terms.every(t=>[p.name,p.englishName,p.origin,p.type,p.format,...p.notes,...(p.tags??[])].join(" ").toLowerCase().includes(t))).slice(0,50);
}
