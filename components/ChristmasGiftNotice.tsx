"use client";

import { useEffect, useState } from "react";
import { ChristmasGiftPhotos } from "@/components/ChristmasGiftPhotos";

export function ChristmasGiftNotice() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const now = Date.now();
    setActive(now >= Date.parse("2026-12-13T00:00:00+09:00") && now < Date.parse("2026-12-26T00:00:00+09:00"));
  }, []);

  if (!active) return null;

  return (
    <section aria-labelledby="shop-christmas-gift" className="mx-auto my-5 grid w-[calc(100%-2rem)] max-w-[52rem] items-center gap-4 rounded-xl border border-[#ded3c0] bg-[#faf3e7] p-4 text-[#304737] sm:grid-cols-2 sm:gap-6 sm:p-5">
      <div className="text-center sm:text-left">
        <p className="mb-2 text-xs tracking-[.15em] text-[#8b4143]">MERRY CHRISTMAS</p>
        <h2 id="shop-christmas-gift" className="text-lg font-semibold">크리스마스 선물 포장 무료</h2>
        <p className="mt-2 text-sm leading-relaxed">12월 25일까지 주문하신 원두를 정성스럽게 포장해 드려요.</p>
      </div>
      <div className="mx-auto w-full max-w-[18rem] sm:max-w-[22rem]">
        <ChristmasGiftPhotos />
      </div>
    </section>
  );
}
