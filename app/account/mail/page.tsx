import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { redirect } from "next/navigation";
import Link from "next/link";

async function member() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) redirect("/login?next=/account/mail");
  return user;
}

async function save(form: FormData) {
  "use server";
  const user = await member();
  const { error } = await createServiceClient().rpc("casa_set_mail", {
    member: user.id, letters: form.has("letter"), coupons: form.has("coupon"),
  });
  redirect("/account/mail?result=" + (error ? "error" : "saved"));
}

export default async function Mail({searchParams}: {searchParams: Promise<{result?:string}>}) {
  const user = await member();
  const {data,error} = await createServiceClient().from("casa_mail_optins").select("topic,opted_at").eq("user_id",user.id);
  const {result} = await searchParams;
  return <main className="mx-auto max-w-xl px-6 py-16">
    <Link href="/account" className="text-sm">← 마이페이지</Link>
    <h1 className="my-6 text-xl">가끔, 편지를 보내드립니다.</h1>
    <p className="text-sm leading-7">커피를 볶으며 떠오른 생각과 일상에서 발견한 작은 행복을 담아 가끔 한 통의 편지를 보내드립니다.</p>
    <p className="mt-4 text-sm">{user.email}</p>
    {error || !user.email_confirmed_at ? <p>이메일 인증과 연결 상태를 확인해 주세요.</p> :
      <form action={save} className="my-6 grid gap-4 text-sm">
        <label><input name="letter" type="checkbox" defaultChecked={data?.some(row=>row.topic==="letter")} /> 스테파노의 편지 받기 (선택) {data?.find(row=>row.topic==="letter")?.opted_at && <small>· 동의일 {new Date(data.find(row=>row.topic==="letter")!.opted_at).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"})}</small>}</label>
        <label><input name="coupon" type="checkbox" defaultChecked={data?.some(row=>row.topic==="coupon")} /> 쿠폰 및 특별한 혜택 받기 (선택) {data?.find(row=>row.topic==="coupon")?.opted_at && <small>· 동의일 {new Date(data.find(row=>row.topic==="coupon")!.opted_at).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"})}</small>}</label>
        <p className="text-xs leading-6">선택한 소식의 광고성 이메일 수신 및 해지 시까지 이메일 주소 이용에 동의합니다. 체크를 해제하고 저장하면 수신이 중단됩니다. 가입과 주문 안내에는 영향을 주지 않습니다.</p>
        <button className="button-primary p-3">수신 설정 저장</button>
        {result && <p role="status">{result==="saved"?"Casa di Stefano 수신 설정을 저장했습니다. 변경 일자와 처리 결과는 인증된 이메일로 별도 안내드립니다.":"저장하지 못했습니다. 다시 시도해 주세요."}</p>}
      </form>}
  </main>;
}