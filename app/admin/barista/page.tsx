import { getAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";
import { productIsSoldOut } from "@/lib/products";
import type { Product } from "@/types";
import { fields, defaults } from "@/lib/barista";
import { redirect } from "next/navigation";

async function save(form: FormData) {
  "use server";
  const db = await getAdminClient();
  if (!db) throw Error("관리자 권한이 필요합니다.");
  const texts = Object.fromEntries(Object.keys(fields).map(k => [k, String(form.get(k) ?? "").trim().slice(0,1200)]));
  if ((texts.roasting && !texts.roastUntil) || (texts.promotion && (!texts.start || !texts.end || texts.start > texts.end))) redirect("/admin/barista?invalid=1");
  const {error} = await db.from("page_settings").upsert({slug:"barista",texts,updated_at:new Date().toISOString()});
  if (error) throw Error("안내 저장 실패");
  redirect("/admin/barista?saved=1");
}
export default async function Barista({searchParams}:{searchParams:Promise<{saved?:string;invalid?:string}>}) {
 const db=await getAdminClient();
 if(!db)return null;
 const [{data,error},catalog]=await Promise.all([
 db.from("page_settings").select("texts").eq("slug","barista").maybeSingle(),
 db.from("products").select("*").in("status",["active","sold-out"]).order("display_order")
 ]);
 const products=((catalog.data??[]) as Product[]).filter(p=>!p.sales_channels||p.sales_channels.includes("online"));
 const beans=products.filter(p=>!p.product_format||p.product_format==="beans");
 const ready=beans.filter(p=>!productIsSoldOut(p));
 const missing=ready.filter(p=>!p.tasting_notes?.trim()||[p.acidity,p.sweetness,p.body].some(v=>typeof v!=="number"||v<1||v>5));
 const q=await searchParams;
 const values={...defaults,...(data?.texts??{})};
 const field=(name:keyof typeof fields)=><label className="admin-field flex flex-col gap-2">{fields[name]}{["roastUntil","start","end"].includes(name)?<input className="w-full p-3" name={name} type="date" defaultValue={values[name]??""}/>:<textarea className="w-full p-3" name={name} rows={3} maxLength={1200} defaultValue={values[name]??""}/>}</label>;
 return <main className="admin-main admin-coupon-page">
 <div className="admin-page-heading"><div><h1>원두 큐레이터</h1><p>ChatGPT 고객의 취향에 맞는 커피를 찾아주는 원두 추천 서비스</p></div><Link href="/admin/products" className="admin-secondary-button">상품 관리</Link></div>
 <div className="coupon-overview">
 <div className="coupon-metric"><span>공개 원두</span><strong>{catalog.error?"—":beans.length+"개"}</strong></div>
 <div className="coupon-metric"><span>추천 가능 원두</span><strong>{catalog.error?"—":ready.length+"개"}</strong></div>
 <div className="coupon-metric"><span>향미 정보 보완 필요</span><strong>{catalog.error?"—":missing.length+"개"}</strong></div>
 </div>
 <section className="admin-panel mb-5"><h2>추천 데이터</h2><p className="admin-panel-help">상품 관리의 가격, 재고, 산미, 단맛, 바디, 컵노트 및 추출 정보를 사용합니다. 별도로 다시 입력하지 않아도 됩니다.</p>
 {catalog.error?<p role="alert">상품 정보를 불러오지 못했습니다.</p>:<div className="mt-4 grid gap-3">{beans.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-2"><div><Link className="font-semibold" href={"/admin/products/"+p.id}>{p.korean_name||p.name}</Link><p className="admin-muted">{p.tasting_notes||"컵노트 미등록"}</p></div><span className="coupon-status">{productIsSoldOut(p)?"품절":missing.includes(p)?"정보 보완":"추천 가능"}</span></div>)}{!beans.length&&<p className="admin-muted">공개 원두가 없습니다.</p>}</div>}
 </section>
 <section className="admin-panel mb-5"><h2>큐레이션 활용</h2><p className="admin-panel-help">취향 추천 · 원두 비교 · 음식 페어링 · 추출 레시피</p><div className="mt-3 grid gap-2 text-sm"><p>“산미가 적고 고소한 원두를 추천해 줘.”</p><p>“라떼에 어울리는 원두를 비교해 줘.”</p><p>“이 원두를 핸드드립으로 어떻게 추출해?”</p></div><a className="admin-secondary-button mt-4" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT에서 플러그인 테스트 ↗</a></section>
 {error?<p role="alert">운영 안내를 불러오지 못했습니다.</p>:<form action={save} className="admin-panel grid gap-4">
 <h2>브랜드 및 고객 안내</h2><p className="admin-panel-help">기본 운영 정보입니다. 변경 사항이 있을 때만 수정하세요.</p>
 {q.saved&&<p role="status">저장했습니다.</p>}{q.invalid&&<p role="alert" className="admin-form-error">일정 종료일과 행사 기간을 확인하세요.</p>}
 {field("brand")}{field("faq")}{field("membership")}
 <details className="admin-form-advanced"><summary>운영 일정 및 시즌 행사 (선택)</summary><div className="grid gap-4 mt-4">{field("roasting")}{field("roastUntil")}{field("shipping")}{field("promotion")}{field("start")}{field("end")}</div></details>
 <div className="flex justify-end"><button className="admin-primary-button">공개 안내 저장</button></div></form>}
 </main>;
}
