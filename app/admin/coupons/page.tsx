import { getAdminClient } from "@/lib/supabase/admin";
import { createServiceClient } from "@/lib/supabase/service";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

async function save(form: FormData) {
 "use server";
 if (!(await getAdminClient())) throw new Error("권한 없음");
 const code=String(form.get("code")||"").trim().toUpperCase();
 const kind=String(form.get("kind"));
 const value=kind==="shipping"?1:Number(form.get("value"));
 const minimum=Number(form.get("minimum"));
 const limit=String(form.get("limit")||"").trim();
 if (!/^[A-Z0-9_-]{3,40}$/.test(code)||!["fixed","percent","shipping"].includes(kind)||!Number.isInteger(value)||value<1||(kind==="percent"&&value>100)||!Number.isInteger(minimum)||minimum<0) throw new Error("쿠폰 조건을 확인하세요.");
 const starts=new Date(String(form.get("starts"))+"T00:00:00+09:00");
 const ends=new Date(String(form.get("ends"))+"T23:59:59+09:00");
 if (!Number.isFinite(+starts)||!Number.isFinite(+ends)||ends<=starts) throw new Error("기간을 확인하세요.");
 const {error}=await createServiceClient().from("season_coupons").insert({code,name:String(form.get("name")).trim(),kind,value,minimum,starts_at:starts.toISOString(),ends_at:ends.toISOString(),usage_limit:limit?Number(limit):null,member_only:form.has("member"),once_per_member:form.has("once"),stackable:form.has("stack"),active:form.has("active")});
 if(error) throw new Error("쿠폰 생성 실패: "+error.message);
 revalidatePath("/admin/coupons");
}
async function toggle(form:FormData){
 "use server";
 if (!(await getAdminClient())) throw new Error("권한 없음");
 const {error}=await createServiceClient().from("season_coupons").update({active:form.get("active")==="true"}).eq("code",String(form.get("code")));
 if(error) throw new Error("변경 실패");
 revalidatePath("/admin/coupons");
}
export default async function Coupons(){
 if (!(await getAdminClient())) redirect("/login?next=/admin/coupons");
 const db=createServiceClient();
 const {data,error}=await db.from("season_coupons").select("*").order("created_at",{ascending:false});
 const coupons=await Promise.all((data??[]).map(async c=>{
 const {count}=await db.from("orders").select("id",{count:"exact",head:true}).eq("season_coupon_code",c.code).neq("order_status","cancelled");
 return {...c,used:count??0};
 }));
 return <main className="admin-main"><h1>쿠폰 관리</h1><p>시즌별 할인 코드를 발급하고 공유하세요.</p>{error&&<p role="alert">쿠폰을 불러오지 못했습니다.</p>}
 <section className="admin-overview-panel" style={{padding:20,margin:"20px 0"}}><h2>새 쿠폰</h2><form action={save} style={{display:"grid",gap:12,maxWidth:520}}>
 <label>쿠폰 이름<input name="name" required maxLength={100} placeholder="Christmas Special"/></label>
 <label>쿠폰 코드<input name="code" required pattern="[A-Za-z0-9_\-]{3,40}" placeholder="CHRISTMAS26"/></label>
 <label>할인 유형<select name="kind"><option value="percent">정률 (%)</option><option value="fixed">정액 (원)</option><option value="shipping">무료배송</option></select></label>
 <label>할인 값 (무료배송은 1)<input name="value" type="number" min="1" defaultValue="10" required/></label>
 <label>최소 상품 금액<input name="minimum" type="number" min="0" defaultValue="20000" required/></label>
 <label>시작일 (한국시간)<input name="starts" type="date" required/></label><label>종료일 (한국시간)<input name="ends" type="date" required/></label>
 <label>최대 사용 건수 (비워두면 무제한)<input name="limit" type="number" min="1"/></label>
 <label><input name="member" type="checkbox"/> 회원 전용</label><label><input name="once" type="checkbox"/> 회원당 1회 (로그인 필요)</label><label><input name="stack" type="checkbox"/> 신규 회원 할인 중복 허용</label><label><input name="active" type="checkbox"/> 즉시 활성화</label>
 <button className="admin-primary-button" type="submit">쿠폰 생성</button></form></section>
 <section className="admin-overview-panel" style={{padding:20}}><h2>발급한 쿠폰</h2>{coupons.map(c=><article key={c.code} style={{padding:"16px 0",borderBottom:"1px solid #ddd"}}><strong>{c.name} · {c.code}</strong><p>{c.kind==="shipping"?"무료배송":c.value+(c.kind==="percent"?"%":"원")} · 사용 {c.used}/{c.usage_limit??"무제한"} · {c.active?"활성":"비활성"}</p><p>종료: {new Date(c.ends_at).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"})}</p><input aria-label="쿠폰 공유 링크" readOnly value={"https://tominiko.vercel.app/shop?coupon="+encodeURIComponent(c.code)} style={{width:"100%"}}/><form action={toggle}><input type="hidden" name="code" value={c.code}/><input type="hidden" name="active" value={String(!c.active)}/><button className="admin-primary-button">{c.active?"비활성화":"활성화"}</button></form></article>)}</section></main>;
}
