import { createServiceClient } from "@/lib/supabase/service";
import { sendGmail } from "@/lib/order-notifications";
import { consentNoticeCopy, type ConsentNotice } from "@/lib/casa-consent-copy";
export const runtime = "nodejs";
export const maxDuration = 60;

type Job = ConsentNotice & { job:string; recipient:string };
export async function POST(request:Request) {
  const stamp = request.headers.get("x-casa-stamp") ?? "";
  const signature = request.headers.get("x-casa-signature") ?? "";
  if (!/^\d{10}$/.test(stamp) || !/^[a-f0-9]{64}$/.test(signature)) return new Response(null,{status:401});
  try {
    const db = createServiceClient();
    const {data:auth,error:authError} = await db.rpc("casa_consent_dispatch_authorized",{stamp:Number(stamp),signature});
    if(authError || auth !== true) return new Response(null,{status:401});
    if(!process.env.GMAIL_SMTP_USER?.trim() || !process.env.GMAIL_APP_PASSWORD?.replace(/\s/g,"")) {
      return Response.json({ok:false,error:"mail not configured"},{status:503});
    }
    const prepare = await db.rpc("casa_queue_consent_checks");
    if(prepare.error) throw prepare.error;
    const deadline = Date.now()+40_000;
    let sent=0,failed=0;
    while(Date.now()<deadline) {
      const claim=await db.rpc("casa_claim_consent_notice");
      if(claim.error) throw claim.error;
      const job=claim.data?.[0] as Job|undefined;
      if(!job) break;
      try {
        if(!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(job.recipient)) throw new Error("invalid recipient");
        // A reminder must still have consent when it is sent; receipts are
        // historical acknowledgments and are not advertising.
        if(job.kind==="check") {
          const current=await db.from("casa_mail_optins").select("topic").eq("token",job.unsubscribe).eq("topic",job.topic).maybeSingle();
          if(current.error) throw current.error;
          if(!current.data) {
            const skip=await db.from("casa_consent_notices").update({state:"skipped",locked_at:null}).eq("id",job.job);
            if(skip.error) throw skip.error;
            continue;
          }
        }
        const copy=consentNoticeCopy(job);
        await sendGmail([job.recipient],copy.subject,copy.body);
      } catch {
        failed++;
        const retry=await db.from("casa_consent_notices").update({state:"waiting",locked_at:null,retry_at:new Date(Date.now()+3600_000).toISOString()}).eq("id",job.job);
        if(retry.error) throw retry.error;
        continue;
      }
      const saved=await db.from("casa_consent_notices").update({state:"sent",sent_at:new Date().toISOString(),locked_at:null}).eq("id",job.job);
      if(saved.error) throw saved.error;
      sent++;
    }
    return Response.json({ok:failed===0,sent,failed},{status:failed?503:200});
  } catch {
    console.error("Casa consent notice worker failed");
    return Response.json({ok:false},{status:500});
  }
}
