export type ConsentNotice = { kind: "opt_in"|"opt_out"|"check"; topic: "letter"|"coupon"; action_at: string; unsubscribe: string };
const base = "https://tominiko.vercel.app";
export function consentNoticeCopy(job: ConsentNotice) {
  const name = job.topic === "letter" ? "스테파노의 편지" : "쿠폰 및 특별한 혜택";
  const date = new Intl.DateTimeFormat("ko-KR", {timeZone:"Asia/Seoul",year:"numeric",month:"long",day:"numeric"}).format(new Date(job.action_at));
  const action = job.kind === "opt_in" ? "수신동의" : job.kind === "opt_out" ? "수신동의 철회(수신거부)" : "수신동의 정기 확인";
  const result = job.kind === "opt_in" ? "광고성 이메일 수신에 동의하셨으며, 수신 설정에 반영되었습니다."
    : job.kind === "opt_out" ? "광고성 이메일 수신을 거부하셨으며, 해당 소식의 수신이 중단되었습니다."
    : "현재 광고성 이메일 수신에 동의한 상태입니다. 계속 받으시려면 현재 설정을 유지하시고, 원하지 않으시면 아래의 무료 수신거부 링크 또는 마이페이지에서 변경하실 수 있습니다.";
  return {
    subject: "[Casa di Stefano] " + action + " 안내",
    body: ["안녕하세요, Casa di Stefano입니다.", "발송자: Casa di Stefano", "대상: "+name+" (광고성 이메일)",
      (job.kind === "check" ? "최초 수신동의일: " : "의사 표시일: ") + date, "처리 결과: "+result,
      "수신 유지·철회 설정: "+base+"/account/mail",
      ...(job.kind !== "opt_out" ? ["무료 수신거부: "+base+"/mail/unsubscribe#"+job.topic+"/"+job.unsubscribe] : []),
      "주문 및 회원 안내에는 영향을 주지 않습니다.", "Casa di Stefano"].join("\n\n"),
  };
}
