import { getProducts } from "@/services/products";
export async function onlineCoffee() {
  return (await getProducts({ activeOnly: true })).filter(p => p.product_format !== "merchandise" && (!p.sales_channels || p.sales_channels.includes("online")));
}
export const fields = {
  roasting: "로스팅 일정과 주문 마감", roastUntil: "일정 게시 종료일",
  shipping: "발송 및 예상 소요 기간", promotion: "행사 안내", start: "행사 시작일", end: "행사 종료일",
  brand: "브랜드 이야기", membership: "회원 혜택", faq: "자주 묻는 질문"
};
export const defaults: Record<string,string> = {
  promotion: "기간 중 주문한 커피는 크리스마스 포장으로 보내드립니다.",
  start: "2026-12-13", end: "2026-12-25",
  brand: "Casa di Stefano는 Zero Degrees 이름으로 커피를 로스팅합니다."
};

