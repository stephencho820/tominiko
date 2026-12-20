import { getAdminClient } from "@/lib/supabase/admin";
import { createServiceClient } from "@/lib/supabase/service";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { type GiftSettings } from "@/lib/gift-packaging";

async function save(form: FormData) {
 "use server";
 if (!(await getAdminClient())) throw new Error("권한이 없습니다.");
 const season_name = String(form.get("season_name") ?? "").trim();
 const regular_fee = Number(form.get("regular_fee"));
 const season_fee = Number(form.get("season_fee"));
 const starts_on = String(form.get("starts_on"));
 const shipping_until = String(form.get("shipping_until"));
 const local_delivery_until = String(form.get("local_delivery_until"));
 const pickup_until = String(form.get("pickup_until"));
 const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
 if (!season_name || season_name.length>80 || ![regular_fee,season_fee].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100000) || ![starts_on,shipping_until,local_delivery_until,pickup_until].every(validDate) || [shipping_until,local_delivery_until,pickup_until].some(s=>s<starts_on)) throw new Error("포장비 또는 날짜를 확인해 주세요.");
 const {error}=await createServiceClient().from("gift_packaging_settings").update({regular_fee,season_fee,season_name,starts_on,shipping_until,local_delivery_until,pickup_until,season_enabled:form.has("season_enabled")}).eq("id",true);
 if(error) throw new Error("저장하지 못했습니다. 다시 시도해 주세요.");
 revalidatePath("/admin/gift-packaging");
 redirect("/admin/gift-packaging?saved=1");
}
export default async function GiftPackaging({searchParams}:{searchParams:Promise<{saved?:string}>}) {
 if (!(await getAdminClient())) redirect("/login?next=/admin/gift-packaging");
 const {data,error}=await createServiceClient().from("gift_packaging_settings").select("*").eq("id",true).single();
 if(error||!data)return <main className="admin-main"><h1>선물 포장</h1><p role="alert">설정을 불러오지 못했습니다.</p></main>;
 const s=data as GiftSettings;
 const saved=(await searchParams).saved==="1";
 return <main className="admin-main admin-coupon-page"><div className="admin-page-heading"><div><h1>선물 포장</h1><p>구매 용도와 시즌 포장 비용을 설정합니다.</p></div></div>
 {saved&&<p role="status" style={{color:"#326044"}}>저장했습니다.</p>}
 <form action={save} className="admin-panel coupon-form" style={{padding:20}}>
 <h2>일반 선물 포장</h2><div className="coupon-fields"><label>포장비 (원 / 주문당)<input name="regular_fee" type="number" min="0" max="100000" step="1" required defaultValue={s.regular_fee}/></label></div>
 <hr/><h2>시즌 선물 포장</h2><label style={{display:"flex",gap:8,alignItems:"center"}}><input name="season_enabled" type="checkbox" defaultChecked={s.season_enabled}/> 시즌 선물 활성화</label>
 <div className="coupon-fields"><label>시즌명<input name="season_name" required maxLength={80} defaultValue={s.season_name}/></label><label>시즌 포장비 (원 / 주문당)<input name="season_fee" type="number" min="0" max="100000" step="1" required defaultValue={s.season_fee}/><small>0원으로 설정하면 무료 포장입니다.</small></label>
 <label>시작일<input name="starts_on" type="date" required defaultValue={s.starts_on}/></label><label>택배 마감일<input name="shipping_until" type="date" required defaultValue={s.shipping_until}/></label><label>직접배송 마감일<input name="local_delivery_until" type="date" required defaultValue={s.local_delivery_until}/></label><label>매장 픽업 마감일<input name="pickup_until" type="date" required defaultValue={s.pickup_until}/></label></div>
 <div className="coupon-form-footer"><small>한국시간 기준 마감일 23:59까지 선택 가능합니다. 기존 주문에는 변경되지 않습니다.</small><button type="submit" className="admin-primary-button">설정 저장</button></div></form></main>;
}
