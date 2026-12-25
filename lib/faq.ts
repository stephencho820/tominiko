export const FAQ_CATEGORIES = ["원두와 로스팅", "주문과 배송", "회원과 혜택", "공간과 방문"] as const;
export type FaqCategory = (typeof FAQ_CATEGORIES)[number];
export type FaqItem = { id: string; category: FaqCategory; question: string; answer: string };

const seed: [FaqCategory, string, string][] = [
  ["원두와 로스팅", "어떤 원두를 선택하면 좋을까요?", "부드럽고 고소한 맛을 좋아하신다면 고소한 원두를, 과일이나 꽃처럼 화사한 향미를 좋아하신다면 산미가 있는 원두를 추천드립니다. 카페인이 부담스럽다면 디카페인도 만나보세요."],
  ["원두와 로스팅", "원두는 어떻게 로스팅하나요?", "Zero Degrees는 생두 본연의 향미를 살리는 것을 중요하게 생각합니다. 작은 양으로 나누어 세심하게 볶으며, 신선한 커피를 제공하기 위해 필요한 만큼 준비합니다."],
  ["원두와 로스팅", "원두를 분쇄해서 받을 수 있나요?", "원두 상품에서 홀빈(원두 그대로), 핸드드립용, 에스프레소용 분쇄도를 선택하실 수 있습니다. 향미를 오래 즐기려면 추출 직전에 분쇄하는 것을 추천드립니다."],
  ["원두와 로스팅", "원두는 어떻게 보관하면 좋을까요?", "직사광선과 열, 습기를 피해 밀폐된 상태로 실온에 보관해 주세요. 필요한 양만 꺼내 사용하고 개봉 후에는 가급적 빠르게 드시는 것을 권장합니다."],
  ["원두와 로스팅", "커피백도 구매할 수 있나요?", "Today's Choice Coffee Bag은 별도의 추출 도구 없이 컵과 뜨거운 물로 즐길 수 있는 커피입니다. 원두 시장에서 판매 중인 구성과 맛을 확인하실 수 있습니다."],
  ["주문과 배송", "배송은 얼마나 걸리나요?", "결제와 재고 확인 후 주문을 준비합니다. 로스팅 및 발송 일정은 상품 또는 주문 화면의 안내를 확인해 주세요. 특정 날짜까지 받아야 한다면 주문 전에 카카오톡으로 문의해 주세요."],
  ["주문과 배송", "배송비와 무료배송 기준은 어떻게 되나요?", "택배 배송비와 무료배송 기준은 결제 화면에서 확인하실 수 있습니다. 매장 픽업과 배송 가능 지역의 CASA 직접배송은 무료입니다. 할인 적용 후 최종 배송비는 주문 요약에 표시됩니다."],
  ["주문과 배송", "광교와 서광교는 직접 배송이 가능한가요?", "광교·서광교 일부 지역은 Casa di Stefano가 직접 배송합니다. 결제 화면에서 주소를 입력하면 대상 여부와 선택 가능한 배송 방법을 확인하실 수 있습니다."],
  ["주문과 배송", "선물 포장이 가능한가요?", "주문 시 선물 포장을 선택할 수 있습니다. 포장 비용과 시즌별 포장 가능 일정은 결제 화면에 표시되며, 포장 디자인은 달라질 수 있습니다."],
  ["주문과 배송", "주문 변경이나 취소는 어떻게 하나요?", "주문번호와 함께 카카오톡으로 문의해 주세요. 주문 준비 상태에 따라 가능한 방법을 안내해 드립니다. 자세한 내용은 배송 · 교환 · 환불 안내를 참고해 주세요."],
  ["회원과 혜택", "회원가입을 하면 어떤 혜택이 있나요?", "회원에게 제공되는 첫 주문 혜택과 진행 중인 이벤트는 원두 시장 또는 로그인 후 계정에서 확인하실 수 있습니다."],
  ["회원과 혜택", "쿠폰은 어떻게 사용하나요?", "결제 화면의 쿠폰 입력란에 코드를 입력해 주세요. 유효기간과 사용 조건을 충족하는 경우 할인 금액이 주문 요약에 반영됩니다."],
  ["회원과 혜택", "멤버십 등급과 혜택은 어디에서 확인하나요?", "로그인 후 내 계정에서 현재 멤버십 등급과 제공되는 혜택을 확인하실 수 있습니다."],
  ["공간과 방문", "테이스팅룸은 언제 오픈하나요?", "현재 공간을 준비하고 있습니다. 운영 일정과 방문 안내는 홈페이지의 볶고 나누는 집 또는 카카오톡을 통해 확인해 주세요."],
  ["공간과 방문", "직접 방문하거나 원두를 픽업할 수 있나요?", "매장 픽업을 선택한 주문은 준비 완료 안내 후 수령하실 수 있습니다. 방문 가능 시간과 장소는 방문 전 카카오톡으로 확인해 주세요."],
];
export const DEFAULT_FAQ: FaqItem[] = seed.map(([category, question, answer], index) => ({ id: "faq-" + (index + 1), category, question, answer }));

export function parseFaq(value: unknown): FaqItem[] | null {
  if (!Array.isArray(value) || value.length > 100) return null;
  const items: FaqItem[] = [];
  const ids = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const { id, category, question, answer } = raw as Record<string, unknown>;
    if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(id) || ids.has(id)
      || typeof category !== "string" || !FAQ_CATEGORIES.includes(category as FaqCategory)
      || typeof question !== "string" || !question.trim() || question.trim().length > 200
      || typeof answer !== "string" || !answer.trim() || answer.trim().length > 3000) return null;
    ids.add(id);
    items.push({ id, category: category as FaqCategory, question: question.trim(), answer: answer.trim() });
  }
  return items;
}
