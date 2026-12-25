"use client";

import { useState } from "react";
import { Plus, Minus } from "lucide-react";
import { FAQ_CATEGORIES, type FaqItem } from "@/lib/faq";

export function FaqList({ items }: { items: FaqItem[] }) {
  const categories = FAQ_CATEGORIES.filter(category => items.some(item => item.category === category));
  const [category, setCategory] = useState<string>("전체");
  const [opened, setOpened] = useState<string | null>(null);
  const visible = category === "전체" ? items : items.filter(item => item.category === category);
  if (!items.length) return <p className="py-10 text-sm text-[var(--muted)]">아직 등록된 질문이 없습니다. 궁금한 점은 카카오톡으로 문의해 주세요.</p>;
  return <div>
    <div className="mb-10 flex flex-wrap gap-x-6 gap-y-2 border-b border-[var(--line)]" role="group" aria-label="질문 분류">
      {["전체", ...categories].map(label => <button type="button" key={label}
        aria-pressed={category === label} onClick={() => { setCategory(label); setOpened(null); }}
        className={"min-h-12 border-b-2 px-1 text-sm transition-colors focus-visible:outline focus-visible:outline-2 " + (category === label ? "border-[var(--ink)] font-semibold text-[var(--ink)]" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]")}>{label}</button>)}
    </div>
    {FAQ_CATEGORIES.map(group => {
      const rows = visible.filter(item => item.category === group);
      if (!rows.length) return null;
      return <section key={group} className="mb-10" aria-label={group}>
        {category === "전체" && <h2 className="mb-3 text-sm font-semibold text-[var(--muted)]">{group}</h2>}
        <div className="border-t border-[var(--line)]">{rows.map(item => <div key={item.id} className="border-b border-[var(--line)]">
          <h3><button type="button" aria-expanded={opened === item.id} aria-controls={"answer-" + item.id}
            onClick={() => setOpened(opened === item.id ? null : item.id)}
            className="flex min-h-[58px] w-full items-center justify-between gap-5 py-4 text-left text-[15px] font-medium leading-relaxed focus-visible:outline focus-visible:outline-2">
            <span>{item.question}</span>{opened === item.id ? <Minus size={17} className="shrink-0" aria-hidden /> : <Plus size={17} className="shrink-0" aria-hidden />}
          </button></h3>
          <div id={"answer-" + item.id} hidden={opened !== item.id} className="whitespace-pre-wrap break-words pb-6 pr-5 text-sm leading-[1.9] text-[var(--muted)]">{item.answer}</div>
        </div>)}</div>
      </section>;
    })}
  </div>;
}
