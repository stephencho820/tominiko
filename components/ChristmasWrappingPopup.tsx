"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const storageKey = "casa-christmas-wrapping-2026";
const hideUntilKey = storageKey + ":hide-until";
const day = 86_400_000;
const koreaOffset = 32_400_000;
const campaignStart = Date.parse("2026-12-13T00:00:00+09:00");
const campaignEnd = Date.parse("2026-12-26T00:00:00+09:00");

export function ChristmasWrappingPopup() {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [hideFor, setHideFor] = useState<"today" | "week" | null>(null);

  useEffect(() => {
    const element = dialog.current;
    const now = Date.now();
    if (!element || element.open || now < campaignStart || now >= campaignEnd) return;
    try {
      if (Number(localStorage.getItem(hideUntilKey)) > now || sessionStorage.getItem(storageKey)) return;
    } catch {
      // The notice still works if browser storage is unavailable.
    }
    element.showModal();
    title.current?.focus({ preventScroll: true });
  }, []);

  function dismiss() {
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
      aria-describedby="christmas-wrapping-description"
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[25rem] overflow-auto rounded-2xl border border-[#d9c9af] bg-[linear-gradient(180deg,#faf0df,#fedfbc_80%)] p-0 text-[#29382c] shadow-xl backdrop:bg-black/45"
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
          크리스마스 포장 안내
        </h2>
        <p id="christmas-wrapping-description" className="mt-3 text-sm leading-6 break-keep text-[#49534a]">
          12월 13일부터 25일까지 주문하신 커피는<br />
          크리스마스 포장으로 보내드려요.
        </p>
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
      <div className="relative">
        <Image
          src="/images/christmas-wrapping-2026.webp"
          alt=""
          width={768}
          height={256}
          sizes="(max-width: 432px) calc(100vw - 32px), 400px"
          className="block h-auto w-full"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-[#fedfbc] to-transparent"
        />
      </div>
    </dialog>
  );
}
