import { createServiceClient } from "@/lib/supabase/service";
import { getAdminClient } from "@/lib/supabase/admin";
import { scheduleCasaMail } from "@/lib/casa-mail";
async function resume(){
  "use server";
  if (!(await getAdminClient())) throw new Error("권한 없음");
  scheduleCasaMail();
}
export async function MailQueue({topic}:{topic:"letter"|"coupon"}) {
  const db=createServiceClient();
  const counts=await Promise.all(["waiting","sending","sent","failed"].map(state=>
    db.from("casa_mail_queue").select("id",{count:"exact",head:true}).eq("topic",topic).eq("state",state)));
  if(counts.some(c=>c.error)) return <p>메일 현황을 불러오지 못했습니다.</p>;
  const [waiting,sending,sent,failed]=counts.map(c=>c.count??0);
  return <div className="my-4 text-sm">
    <p>{topic==="letter"?"스테파노의 편지":"쿠폰 소식"} · 대기 {waiting} · 발송 중 {sending} · 발송 완료 {sent} · 실패 {failed}</p>
    {waiting>0 && <form action={resume}><button className="admin-text-link">대기 중인 편지와 쿠폰 발송 계속하기</button></form>}
  </div>;
}