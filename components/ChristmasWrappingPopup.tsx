"use client";

import { ChristmasGiftPhotos } from "@/components/ChristmasGiftPhotos";
import Link from "next/link";
import { type GiftSettings, seasonAvailable, seasonCutoff, seoulDate } from "@/lib/gift-packaging";
import { useEffect, useRef, useState } from "react";

const storageKey = "casa-christmas-wrapping-2026";
const hideUntilKey = storageKey + ":hide-until";
const day = 86_400_000;
const koreaOffset = 32_400_000;
const deliveryMethods = [
  { method: "shipping", label: "택배" },
  { method: "local_delivery", label: "직접배송" },
  { method: "pickup", label: "픽업" },
] as const;

export function wrappingDeadlines(settings: GiftSettings | null, today = seoulDate(), localDeliveryEnabled = false) {
  if (!settings || !settings.season_enabled || settings.season_fee !== 0 || !/크리스마스|christmas/i.test(settings.season_name) || !/^\d{4}-\d{2}-\d{2}$/.test(settings.starts_on)) return [];
  return deliveryMethods.filter(({ method }) =>
    (method !== "local_delivery" || localDeliveryEnabled) &&
    /^\d{4}-\d{2}-\d{2}$/.test(seasonCutoff(settings, method)) &&
    seasonAvailable(settings, method, today)
  ).map(({ method, label }) => {
    const [, month, date] = seasonCutoff(settings, method).split("-");
    return { method, label, date: `${Number(month)}월 ${Number(date)}일` };
  });
}

export function ChristmasWrappingPopup() {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [hideFor, setHideFor] = useState<"today" | "week" | null>(null);

  const [deadlines, setDeadlines] = useState<ReturnType<typeof wrappingDeadlines>>([]);
  const dismissed = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let current: GiftSettings | null = null;
    let localDeliveryEnabled = false;
    let previous = "";
    function update() {
      if (controller.signal.aborted) return;
      const next = wrappingDeadlines(current, seoulDate(), localDeliveryEnabled);
      const key = JSON.stringify(next);
      if (key !== previous) {
        previous = key;
        setDeadlines(next);
      }
    }
    async function load() {
      const now = Date.now();
      if (dismissed.current) return;
      try {
        if (Number(localStorage.getItem(hideUntilKey)) > now || sessionStorage.getItem(storageKey)) return;
      } catch {
        // The notice still works if browser storage is unavailable.
      }
      try {
        const response = await fetch("/api/checkout", { credentials: "omit", cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Gift settings unavailable");
        const data = await response.json();
        current = data.giftSettings ?? null;
        localDeliveryEnabled = data.settings?.localDeliveryEnabled === true;
      } catch {
        current = null;
      }
      update();
    }
    void load();
    const tick = window.setInterval(update, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!deadlines.length) {
      if (element.open) element.close();
      return;
    }
    if (dismissed.current || element.open) return;
    element.showModal();
    title.current?.focus({ preventScroll: true });
  }, [deadlines]);

  function dismiss() {
    dismissed.current = true;
    try {
      if (hideFor) {
        const now = Date.now();
        const nextKoreaMidnight = (Math.floor((now + koreaOffset) / day) + 1) * day - koreaOffset;
        localStorage.setItem(hideUntilKey, String(hideFor === "today" ? nextKoreaMidnight : now + 7 * day));
      } else {
        sessionStorage.setItem(storageKey, "dismissed");
      }
    } catch {
      // Closing the notice does not depend on browser storage.
    }
    dialog.current?.close();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="christmas-wrapping-title"
      aria-describedby="christmas-wrapping-description christmas-wrapping-disclaimer"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[25rem] overflow-auto rounded-2xl border border-[#d9c9af] bg-[#faf3e7] p-0 text-[#29382c] shadow-xl backdrop:bg-black/45"
    >
      <div className="relative px-5 pb-3 pt-9 text-center sm:px-8">
        <button
          type="button"
          aria-label="크리스마스 안내 닫기"
          onClick={dismiss}
          className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-xl hover:bg-[#eee5d5]"
        >
          <span aria-hidden="true">×</span>
        </button>
        <p className="mb-2 text-[10px] font-semibold tracking-[0.22em] text-[#8b4143]">MERRY CHRISTMAS</p>
        <h2 ref={title} tabIndex={-1} id="christmas-wrapping-title" className="text-xl font-semibold leading-snug outline-none">
          크리스마스 선물 포장 무료
        </h2>
        <p id="christmas-wrapping-description" className="mt-3 text-sm leading-6 break-keep text-[#49534a]">
          정성스럽게 크리스마스 포장해 드려요.<br />
          <span className="font-semibold">무료 포장 주문 마감</span><br />
          {deadlines.map(({ method, label, date }) => (
            <span key={method} className="block">{label}: {date}까지</span>
          ))}
          <span className="text-xs">한국시간 기준 · 마감된 배송 방법 제외</span>
        </p>
        <div className="mt-4">
          <ChristmasGiftPhotos compact />
          <p id="christmas-wrapping-disclaimer" className="mt-2 text-[11px] leading-relaxed break-keep text-[#695e50]">※ 실제 포장 디자인은 사진과 다를 수 있습니다.</p>
        </div>
        <Link
          href="/shop"
          onClick={dismiss}
          style={{ color: "#fff" }}
          className="mt-5 flex min-h-11 w-full items-center justify-center rounded-lg bg-[#304737] px-4 text-sm font-semibold hover:bg-[#25382b]"
        >
          원두 보러 가기
        </Link>
        <fieldset aria-label="팝업 숨기기 기간" className="mt-4 flex flex-wrap justify-center gap-x-4 border-t border-[#e4dbcc] pt-1 text-xs text-[#49534a]">
          {(["today", "week"] as const).map((option) => (
            <label key={option} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#304737]"
                checked={hideFor === option}
                onChange={(event) => setHideFor(event.target.checked ? option : null)}
              />
              {option === "today" ? "오늘 하루 보지 않기" : "7일 동안 보지 않기"}
            </label>
          ))}
        </fieldset>
      </div>
    </dialog>
  );
}
