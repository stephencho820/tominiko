import { instagramEmailFooter } from "@/lib/instagram";
import "server-only";
import { after } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { sendGmail } from "@/lib/order-notifications";
import { BUSINESS_INFO as info } from "@/lib/site";
import { getFirstPostImage } from "@/components/TextPostBody";

type Job = { job:string; kind:"letter"|"coupon"; source_id:string; unsubscribe:string; recipient:string };
const base = "https://tominiko.vercel.app";
const esc = (s:string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const date = (s:string) => new Date(s).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"});

async function deliver(db:ReturnType<typeof createServiceClient>, job:Job) {
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(job.recipient)) throw new Error("Invalid recipient");
  const letter = job.kind==="letter";
  const topic = letter ? "스테파노의 편지" : "쿠폰 및 특별한 혜택";
  const stop = base+"/mail/unsubscribe#"+job.kind+"/"+job.unsubscribe;
  let title:string, copy:string[], link:string, image="";
  if (letter) {
    const {data:p,error}=await db.from("text_posts").select("title,summary,body,published_at").eq("id",job.source_id).maybeSingle();
    if (error) throw error;
    if (!p?.published_at || Date.parse(p.published_at)>Date.now()) return "skipped";
    title=p.title;
    copy=[p.summary];
    image=getFirstPostImage(p.body)?.url ?? "";
    link=base+"/texts/"+encodeURIComponent(job.source_id);
  } else {
    const {data:c,error}=await db.from("season_coupons").select("*").eq("code",job.source_id).maybeSingle();
    if (error) throw error;
    if (!c?.active || Date.parse(c.ends_at)<=Date.now()) return "skipped";
    const deal=c.kind==="shipping"?"무료 배송":Number(c.value).toLocaleString("ko-KR")+(c.kind==="percent"?"% 할인":"원 할인");
    title=c.name+" · "+deal;
    copy=["늘 함께해 주셔서 감사합니다. 커피 한 잔과 함께하는 시간이 조금 더 행복해지기를 바라며 작은 선물을 준비했습니다.",
      "쿠폰 코드  "+c.code,date(c.starts_at)+" ~ "+date(c.ends_at)+" (한국 시간)",
      [c.minimum?Number(c.minimum).toLocaleString("ko-KR")+"원 이상 구매 시":"",c.member_only?"회원 전용":"",c.once_per_member?"회원당 1회":"",c.usage_limit?"선착순 "+c.usage_limit+"건":"",c.stackable?"신규 회원 할인 중복 가능":"신규 회원 할인 중복 불가"].filter(Boolean).join(" · ")];
    link=base+"/shop";
  }
  const cta=letter?"이야기 계속 읽기":"원두 시장 둘러보기";
  const address=[info.displayName,info.address,info.contactPhone,info.email].join(" · ");
  const sign="Small moments of happiness.";
  const plain=[topic,title,...copy,cta+" "+link,sign,"Stefano",address,topic+" 무료 수신 거부 "+stop].join("\n\n");
  const html=`<!doctype html><html lang="ko"><body style="margin:0;background:#eeece4">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px">
  <table role="presentation" width="100%" bgcolor="#fffcf4" style="max-width:560px;border-top:4px solid #596348"><tr>
  <td style="padding:36px 7%;color:#36392e;font:16px/1.9 Georgia,Batang,serif;word-break:keep-all;overflow-wrap:anywhere">
  <div style="text-align:center;font:italic 29px Georgia,serif;color:#525e42">❧<br>Casa di Stefano</div>
  <div style="text-align:center;font:10px Arial,sans-serif;letter-spacing:3px;margin:10px 0 36px">ZERO DEGREES ROASTERS</div>
  <div style="font:italic 18px Georgia,serif;color:#806749">${letter?"스테파노의 편지":"A little gift for you."}</div>
  <h1 style="font-size:22px;line-height:1.5">${esc(title)}</h1>
  ${image?'<img width="460" style="max-width:100%;height:auto" alt="" src="'+esc(image)+'">':""}
  ${copy.map((line,i)=>'<p style="'+(!letter&&i===1?"padding:16px;background:#eeeede;text-align:center;font-weight:bold":"")+'">'+esc(line)+'</p>').join("")}
  <p style="text-align:center;margin:30px 0"><a style="display:inline-block;background:#535f42;color:white;padding:12px 22px;text-decoration:none;font:14px Arial,sans-serif" href="${link}">${cta} →</a></p>
  <p style="text-align:right;font:italic 17px Georgia,serif">${sign}<br>Stefano</p>
  <div style="border-top:1px solid #d8d3c3;padding-top:16px;font:12px/1.8 Arial,sans-serif">${esc(address)}<br>
  <a style="color:#39422e" href="${stop}">${topic} 무료 수신 거부</a></div>${instagramEmailFooter}</td></tr></table></td></tr></table></body></html>`;
  const {data:consent,error}=await db.from("casa_mail_optins").select("topic").eq("token",job.unsubscribe).eq("topic",job.kind).maybeSingle();
  if (error) throw error;
  if (!consent) return "skipped";
  await sendGmail([job.recipient],"(광고) [Casa di Stefano] "+title.replace(/[\r\n]/g," ").slice(0,110),plain,html);
  return "sent";
}

export function scheduleCasaMail() {
  after(async () => {
    if (!process.env.GMAIL_SMTP_USER?.trim() || !process.env.GMAIL_APP_PASSWORD?.trim()) return;
    const db=createServiceClient();
    const deadline=Date.now()+210000;
    async function run(){
      while(Date.now()<deadline) {
        const {data,error}=await db.rpc("casa_claim_mail");
        if(error) throw error;
        const job=data?.[0] as Job|undefined;
        if(!job) return;
        let state="failed";
        try { state=await deliver(db,job); } catch { console.error("Casa mail delivery failed",job.job); }
        const result=await db.from("casa_mail_queue").update({state}).eq("id",job.job);
        if(result.error) throw result.error;
      }
    }
    await Promise.all([run(),run(),run()]).catch(()=>console.error("Casa mail queue unavailable"));
  });
}
