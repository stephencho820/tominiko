"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useTransition, type ComponentProps, type ReactNode } from "react";
import "./store-navigation.css";

const Navigate = createContext<((href: string) => void) | null>(null);

export function StoreNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const previous = useRef(path);
  const [pending, start] = useTransition();
  const navigate = useCallback((href: string) => {
    start(() => router.push(href));
  }, [router, start]);

  useLayoutEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    if (path === "/" || path === "/shop" || path.startsWith("/shop/") || path.startsWith("/admin") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const main = document.querySelector<HTMLElement>(".home-chrome > main, .site-shell > main, body > main");
    if (!main?.animate) return;
    const effect = main.animate([
      { opacity: 0.68, translate: "0 4px" },
      { opacity: 1, translate: "0 0" },
    ], { duration: 200, easing: "ease-out" });
    return () => effect.cancel();
  }, [path]);

  return <Navigate.Provider value={navigate}>
    <div className="casa-progress" aria-hidden="true" data-loading={pending} />
    <span className="sr-only" role="status">{pending ? "페이지 이동 중" : ""}</span>
    {children}
  </Navigate.Provider>;
}

// Next only calls onNavigate for same-tab client navigations that weren't
// cancelled by the link's onClick (for example a product photo preview).
export function StoreLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href" | "onNavigate" | "replace" | "scroll"> & { href: string }) {
  const navigate = useContext(Navigate);
  return <Link {...props} href={href} onNavigate={event => {
    if (!navigate || !href.startsWith("/") || href.startsWith("//")) return;
    const next = new URL(href, location.href);
    if (next.origin !== location.origin || (next.pathname === location.pathname && next.search === location.search)) return;
    event.preventDefault();
    navigate(href);
  }} />;
}
