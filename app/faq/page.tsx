import type { Metadata } from "next";
import Link from "next/link";
import { FaqList } from "@/components/FaqList";
import { readFaq } from "@/lib/faq-store";
import { BUSINESS_INFO } from "@/lib/site";

export const metadata: Metadata = {
  title: "자주 묻는 질문",
  description: "Casa di Stefano 원두, 로스팅, 주문, 배송, 회원 혜택과 방문에 관한 자주 묻는 질문입니다.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  const { items, error } = await readFaq();
  return <main className="mx-auto max-w-[860px] px-6 pb-20 pt-14 text-[var(--ink)] md:px-12 md:pt-24">
    <h1 className="mb-9 text-[26px] font-medium tracking-tight md:text-[30px]">자주 묻는 질문</h1>
    {error ? <p role="alert" className="py-10 text-sm">질문을 불러오지 못했습니다. 잠시 후 다시 방문해 주세요.</p> : <FaqList items={items} />}
    <div className="mt-14 border-t border-[var(--line)] pt-7">
      <h2 className="mb-4 text-sm font-medium">찾으시는 답변이 없나요?</h2>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        <a href={BUSINESS_INFO.contactUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center border border-[var(--line)] px-5 font-medium hover:bg-[var(--paper)]">카카오톡으로 문의 ↗</a>
        <Link href="/shipping-returns" className="underline underline-offset-4">배송 · 교환 · 환불 안내</Link>
      </div>
    </div>
  </main>;
}
