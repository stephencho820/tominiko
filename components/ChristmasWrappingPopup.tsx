"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

const storageKey = "casa-christmas-wrapping-2026";
const campaignStart = Date.parse("2026-12-13T00:00:00+09:00");
const campaignEnd = Date.parse("2026-12-26T00:00:00+09:00");

export function ChristmasWrappingPopup() {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    const now = Date.now();
    if (!element || element.open || now < campaignStart || now >= campaignEnd) return;
    try {
      if (sessionStorage.getItem(storageKey)) return;
    } catch {
      // The notice still works if browser storage is unavailable.
    }
    element.showModal();
  }, []);

  function dismiss() {
    try {
      sessionStorage.setItem(storageKey, "dismissed");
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
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[25rem] overflow-auto rounded-2xl border border-[#d9c9af] bg-[#faf4e9] p-0 text-[#29382c] shadow-xl backdrop:bg-black/45"
    >
      <div className="relative px-6 py-10 text-center sm:px-10">
        <button
          type="button"
          aria-label="크리스마스 안내 닫기"
          onClick={dismiss}
          className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-2xl hover:bg-[#eee5d5] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <span aria-hidden="true">×</span>
        </button>
        <p className="mb-4 text-xs font-semibold tracking-[0.22em] text-[#8b4143]">MERRY CHRISTMAS</p>
        <h2 id="christmas-wrapping-title" className="text-2xl font-medium leading-snug">
          크리스마스 포장 안내
        </h2>
        <p id="christmas-wrapping-description" className="mt-4 text-sm leading-7 text-[#49534a]">
          12월 13일부터 25일까지 주문하신 커피는<br />
          크리스마스 포장으로 정성껏 준비해 보내드려요.
        </p>
        <Link
          href="/shop"
          onClick={dismiss}
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-[#304737] px-6 text-sm font-medium text-white hover:bg-[#25382b] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          원두 보러 가기
        </Link>
      </div>
    </dialog>
  );
}
