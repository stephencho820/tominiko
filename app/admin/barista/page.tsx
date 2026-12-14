import { getAdminClient } from "@/lib/supabase/admin";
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
  if (!db) return null;
  const {data,error}=await db.from("page_settings").select("texts").eq("slug","barista").maybeSingle();
  if(error) return <p>안내를 불러오지 못했습니다.</p>;
  const q=await searchParams;
  return <form action={save} className="mx-auto grid max-w-2xl gap-5 p-6">
    <h1 className="text-2xl font-semibold">AI 바리스타</h1>
    <p>고객에게 공개되는 내용만 입력하세요. 한국 시간 기준 종료일까지 표시됩니다. 맛과 추출 정보는 상품 관리에서 수정하세요.</p>
    {q.saved && <p role="status">저장했습니다.</p>}
    {q.invalid && <p role="alert">저장되지 않았습니다. 일정 종료일과 행사 기간을 확인하세요.</p>}
    {Object.entries(fields).map(([name,label])=>{
      const props={name,defaultValue:(data?.texts ?? defaults)[name] ?? "",className:"mt-2 w-full rounded-lg border bg-white p-3"};
      return <label key={name}>{label}{["roastUntil","start","end"].includes(name)?<input type="date" {...props}/>:<textarea rows={3} maxLength={1200} {...props}/>}</label>;
    })}
    <button className="rounded-lg bg-emerald-950 p-4 text-white">공개 안내 저장</button>
  </form>;
}