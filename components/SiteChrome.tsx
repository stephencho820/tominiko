"use client";

import { StoreLink as Link, StoreNavigation } from "./StoreNavigation";
import { usePathname } from "next/navigation";
import { CircleHelp, MessageCircle } from "lucide-react";
import { BUSINESS_INFO } from "@/lib/site";
import { ChristmasWrappingPopup } from "@/components/ChristmasWrappingPopup";
import { Header } from "@/components/Header";

const supportButton = "storefront-support fixed bottom-[max(1rem,env(safe-area-inset-bottom))] z-[90] inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-[#0c221a] px-4 text-xs font-semibold shadow-lg hover:bg-[#204637] focus-visible:outline-white";
const supportText = { color: "#faf4e8" };

export function SiteChrome(props: { children: React.ReactNode; footer: React.ReactNode }) {
  return <StoreNavigation><ChromeContent {...props} /></StoreNavigation>;
}

function ChromeContent({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    // Admin has a standalone workspace, with no storefront header, footer or site-shell.
    return <>{children}</>;
  }
  if (pathname === "/subscription" || pathname.startsWith("/subscription/")) {
    return <><ChristmasWrappingPopup key="christmas" />{children}</>;
  }
  const kiosk = pathname === "/tasting-room/qr" || pathname.startsWith("/tasting-room/order/");
  if (kiosk) {
    return <><ChristmasWrappingPopup key="christmas" /><div className="min-h-screen bg-[var(--ivory)]">
      <div className="border-b border-[var(--line)] px-5 py-5 text-center">
        <p className="text-[13px] font-bold tracking-[.18em] text-[var(--ink)]">CASA DI STEFANO</p>
        <p className="mt-2 text-[10px] tracking-[.2em] text-[var(--muted)]">TASTING ROOM · SELF PICK-UP</p>
      </div>
      <div className="site-shell">{children}</div>
    </div></>;
  }
  const showChat = pathname === "/" || pathname === "/shop" || pathname.startsWith("/shop/");
  const chat = showChat && (
    <a
      href={BUSINESS_INFO.contactUrl}
      target="_blank"
      rel="noopener noreferrer"
      style={supportText}
      className={`${supportButton} storefront-support--chat right-4`}
    >
      <MessageCircle size={17} aria-hidden="true" />
      카카오톡 문의
    </a>
  );
  if (pathname === "/") {
    return <><ChristmasWrappingPopup key="christmas" /><div className="home-chrome"><Header />{children}<Link href="/faq" style={supportText} className={`${supportButton} storefront-support--faq left-4`}><CircleHelp size={17} aria-hidden="true" />자주 묻는 질문</Link>{chat}</div></>;
  }
  return <><ChristmasWrappingPopup key="christmas" /><Header /><div className="site-shell">{children}</div>{footer}{chat}</>;
}
