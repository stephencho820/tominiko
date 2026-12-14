import { createClient } from "@/lib/supabase/server";
import { onlineCoffee, defaults } from "@/lib/barista";
import { productVariants } from "@/lib/products";
export const dynamic="force-dynamic";
export async function GET(){
  const db=await createClient();
  const [rows,d,z,b]=await Promise.all([onlineCoffee(),db.from("delivery_settings").select("standard_shipping_fee,free_shipping_threshold,local_delivery_enabled,local_delivery_days,local_delivery_message").single(),db.from("local_delivery_zones").select("zone_type,zone_value").eq("enabled",true),db.from("page_settings").select("texts").eq("slug","barista").maybeSingle()]);
  const t=b.error?{}:b.data?.texts??defaults;
  const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
  return Response.json({today,delivery:d.data,zones:d.data?.local_delivery_enabled?z.data:[],
    brand:t.brand,membership:t.membership,faq:t.faq,shipping:t.shipping,
    roasting:t.roastUntil>=today?t.roasting:null,
    promotion:t.start<=today&&today<=t.end?{message:t.promotion,start:t.start,end:t.end}:null,
    products:rows.map(p=>({
      slug:p.slug,name:p.korean_name||p.name,origin:p.origin,notes:p.tasting_notes,roast:p.roast_level,
      format:p.product_format??"beans",type:p.product_type,acidity:p.acidity,sweetness:p.sweetness,body:p.body,
      methods:p.recommended_brewing_methods,recipe:p.use_default_recipe?null:[p.brewing_dose,p.brewing_water,p.brewing_temperature,p.brewing_grind,p.brewing_time],
      image:p.gallery_images?.[0]||p.image_url,url:"https://tominiko.vercel.app/shop/"+encodeURIComponent(p.slug),
      options:productVariants(p).map(v=>({size:v.size,KRW:v.salePrice??v.price,inStock:v.available,limit:v.available?Math.min(20,v.stock):0}))
    }))},{headers:{"Cache-Control":"no-store"}});
}