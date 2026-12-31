import { scheduleCasaMail } from "@/lib/casa-mail";
import { MailQueue } from "@/components/MailQueue";
export const maxDuration = 300;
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
 const {error}=await createServiceClient().from("season_coupons").insert({code,casa_send:form.has("mail") && form.has("active"),name:String(form.get("name")).trim(),kind,value,minimum,starts_at:starts.toISOString(),ends_at:ends.toISOString(),usage_limit:limit?Number(limit):null,member_only:form.has("member"),once_per_member:form.has("once"),stackable:form.has("stack"),active:form.has("active")});
 if(error) throw new Error("쿠폰 생성 실패: "+error.message);
 if(form.has("mail") && form.has("active")) scheduleCasaMail();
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
   const {count,error:countError}=await db.from("orders").select("id",{count:"exact",head:true}).eq("season_coupon_code",c.code).neq("order_status","cancelled");
   return {...c,used:countError?null:count??0};
 }));
 const now=Date.now();
 const status=(c:typeof coupons[number])=>!c.active?"비활성":Date.parse(c.ends_at)<=now?"기간 만료":Date.parse(c.starts_at)>now?"예정":c.usage_limit!==null&&c.used!==null&&c.used>=c.usage_limit?"소진":"사용 가능";
 const date=(v:string)=>new Date(v).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"});
 return <main className="admin-main admin-coupon-page">
  <div className="admin-page-heading"><div><h1>쿠폰 관리</h1><p>할인 코드를 만들고 고객에게 공유하세요.</p></div></div>
  {error&&<p role="alert" className="admin-form-error">쿠폰 목록을 불러오지 못했습니다.</p>}
  <MailQueue topic="coupon" />
  <div className="coupon-overview">
   <div className="coupon-metric"><span>전체 쿠폰</span><strong>{error?"—":coupons.length}개</strong></div>
   <div className="coupon-metric"><span>사용 가능</span><strong>{error?"—":coupons.filter(c=>status(c)==="사용 가능").length}개</strong></div>
   <div className="coupon-metric"><span>사용 주문</span><strong>{error||coupons.some(c=>c.used===null)?"—":coupons.reduce((sum,c)=>sum+(c.used??0),0)}건</strong></div>
  </div>
  <details className="admin-panel coupon-create">
   <summary><div><h2>새 쿠폰 만들기</h2><p>할인 혜택과 사용 기간을 설정합니다.</p></div><span className="admin-primary-button coupon-create-trigger">+ 새 쿠폰</span></summary>
   <form action={save} className="coupon-form">
    <div className="coupon-fields">
     <label>쿠폰 이름<input name="name" required maxLength={100} placeholder="Christmas Special"/></label>
     <label>쿠폰 코드<input name="code" required pattern="[A-Za-z0-9_\\-]{3,40}" placeholder="CHRISTMAS26" autoCapitalize="characters"/></label>
     <label>할인 유형<select name="kind"><option value="percent">정률 할인 (%)</option><option value="fixed">정액 할인 (원)</option><option value="shipping">무료배송</option></select></label>
     <label>할인 값<input name="value" type="number" min="1" defaultValue="10" required/><small>무료배송 선택 시 입력값은 무시됩니다.</small></label>
     <label>최소 상품 금액 (원)<input name="minimum" type="number" min="0" defaultValue="20000" required/></label>
     <label>최대 사용 건수<input name="limit" type="number" min="1" placeholder="제한 없음"/></label>
     <label>시작일<input name="starts" type="date" required/></label>
     <label>종료일<input name="ends" type="date" required/></label>
    </div>
    <fieldset className="coupon-options"><legend>사용 조건</legend>
     <label><input name="member" type="checkbox"/> 회원 전용</label>
     <label><input name="once" type="checkbox"/> 회원당 1회 (로그인 필요)</label>
     <label><input name="stack" type="checkbox"/> 신규 회원 할인 중복 허용</label>
     <label><input name="active" type="checkbox"/> 즉시 활성화</label>
     <label><input name="mail" type="checkbox"/> 생성 시 혜택 수신 동의 회원에게 메일 보내기 (즉시 활성화 체크 필요 · 시작일이 미래여도 지금 안내)</label>
    </fieldset>
    <div className="coupon-form-footer"><small>기간은 한국시간 기준입니다.</small><button className="admin-primary-button" type="submit">쿠폰 생성</button></div>
   </form>
  </details>
  <section className="admin-panel coupon-list">
   <div className="coupon-list-heading"><h2>발급 내역</h2><span>{coupons.length}개</span></div>
   {!error&&!coupons.length&&<div className="coupon-empty">발급한 쿠폰이 없습니다.<p>새 쿠폰을 만들어 첫 이벤트를 시작하세요.</p></div>}
   {coupons.map(c=><article key={c.code} className="coupon-item">
    <div className="coupon-item-top"><div><h3>{c.name}</h3><code>{c.code}</code></div><span className={"coupon-status"+(status(c)==="사용 가능"?" is-live":"")}>{status(c)}</span></div>
    <div className="coupon-item-data">
     <div><span>혜택</span><strong>{c.kind==="shipping"?"무료배송":Number(c.value).toLocaleString("ko-KR")+(c.kind==="percent"?"%":"원")}</strong></div>
     <div><span>사용 건수</span><strong>{c.used??"—"} / {c.usage_limit??"무제한"}</strong></div>
     <div><span>유효기간</span><strong>{date(c.starts_at)} ~ {date(c.ends_at)}</strong></div>
    </div>
    <p className="coupon-conditions">최소 {Number(c.minimum).toLocaleString("ko-KR")}원 · {c.member_only||c.once_per_member?"회원 전용":"공용"} · {c.once_per_member?"회원당 1회 · ":""}신규 회원 할인 {c.stackable?"중복 가능":"중복 불가"}</p>
    <div className="coupon-item-actions"><label><span>공유 링크</span><input aria-label={c.code+" 공유 링크"} readOnly value={"https://tominiko.vercel.app/shop?coupon="+encodeURIComponent(c.code)}/></label><form action={toggle}><input type="hidden" name="code" value={c.code}/><input type="hidden" name="active" value={String(!c.active)}/><button className="admin-secondary-button" type="submit">{c.active?"비활성화":"활성화"}</button></form></div>
   </article>)}
  </section>
 </main>;
}
