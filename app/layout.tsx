import Image from "next/image";
import { instagramIcon, instagramUrl } from "@/lib/instagram";
import { CouponCapture } from "@/components/CouponCapture";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/SiteChrome";
import { AnalyticsTracker } from "@/components/AnalyticsTracker";
import { CartProvider } from "@/components/CartProvider";
import { BUSINESS_INFO, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, siteUrl } from "@/lib/site";
import "./globals.css";
import "./typography.css";

const baseUrl = siteUrl();
const shareTitle = "Casa di Stefano 공식 온라인 스토어";
const shareDescription = "커피 로스터리 Casa di Stefano. Zero Degrees가 볶은 Tominiko 원두를 만나보세요.";
const shareImage = {
  url: "/images/casa-forest-share.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "안개 낀 숲을 배경으로 한 Casa di Stefano",
};

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: SITE_NAME,
    title: shareTitle,
    description: shareDescription,
    url: "/",
    images: [shareImage],
  },
  twitter: {
    card: "summary_large_image",
    title: shareTitle,
    description: shareDescription,
    images: [shareImage],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko">
    <body>
      <CartProvider>
        <AnalyticsTracker />
        <CouponCapture />
        <SiteChrome footer={<footer className="site-footer site-footer-complete max-md:!gap-y-5 max-md:!pb-24">
          <div className="site-footer-brand">
            <p className="eyebrow">CASA DI STEFANO</p>
            <p className="mt-2 sans text-[10px] uppercase tracking-[.12em] text-[var(--muted)]">TOMINIKO BEANS &amp; COFFEE<br />ROASTED BY ZERO DEGREES</p>
          </div>
          <div className="site-footer-info" style={{display:"grid", justifyItems:"start", rowGap:4, minWidth:0, fontSize:11, lineHeight:1.8}}>
            <p>{BUSINESS_INFO.address}</p>
            <a href={BUSINESS_INFO.contactUrl} target="_blank" rel="noopener noreferrer">카카오톡 문의 ↗</a>
            <a href={`mailto:${BUSINESS_INFO.email}`}>{BUSINESS_INFO.email}</a>
            <a href={`tel:${BUSINESS_INFO.contactPhone.replace(/-/g, "")}`} className="whitespace-nowrap">전화 문의 · {BUSINESS_INFO.contactPhone}</a>
            <div>
              <a href={instagramUrl} target="_blank" rel="noopener noreferrer" aria-label="Casa di Stefano 인스타그램 (새 창)" className="inline-flex size-10 -ml-2.5 items-center justify-center opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100">
                <Image src={instagramIcon} width={18} height={18} alt="" unoptimized />
              </a>
            </div>
            <p className="site-footer-prelaunch" style={{marginTop:0,fontSize:10}}>사업자등록정보와 통신판매업 신고정보는<br />정식 오픈 전에 안내해 드립니다.</p>
          </div>
          <nav className="site-footer-policy max-[380px]:!grid max-[380px]:grid-cols-2 max-[380px]:w-full" style={{borderTop:"1px solid var(--line)",paddingTop:14}} aria-label="운영 정책">
            <Link href="/terms">이용약관</Link>
            <Link href="/privacy">개인정보처리방침</Link>
            <Link href="/shipping-returns">배송 · 교환 · 환불</Link>
            <Link href="/faq">자주 묻는 질문</Link>
          </nav>
        </footer>}>
          {children}
        </SiteChrome>
      </CartProvider>
    </body>
  </html>;
}
