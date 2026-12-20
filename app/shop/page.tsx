import type { Metadata, ResolvingMetadata } from "next";
import { ChristmasGiftNotice } from "@/components/ChristmasGiftNotice";
import { ShopCatalog } from "@/components/ShopCatalog";
import { WelcomeBenefitBanner } from "@/components/WelcomeBenefitBanner";
import { getProducts } from "@/services/products";

export async function generateMetadata(
  _props: unknown,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { openGraph } = await parent;
  return {
    title: "Zero Degrees Coffee Roasters",
    description: "Tominiko의 블렌드, 싱글 오리진, 디카페인 커피를 만나보세요. Zero Degrees가 수원에서 로스팅합니다.",
    alternates: { canonical: "/shop" },
    ...(openGraph && { openGraph: { ...openGraph, url: "/shop" } }),
  };
}

export default async function Shop() {
  const products = await getProducts({ activeOnly: true });
  return <main className="shop-page shop-page-new" aria-label="원두 쇼핑">
    <WelcomeBenefitBanner />
    <ChristmasGiftNotice />
    <ShopCatalog products={products} />
  </main>;
}
