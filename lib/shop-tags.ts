import type { Product } from "@/types";

export const SHOP_TAGS = [
  "고소하고 편안한",
  "화사하고 산뜻한",
  "디카페인",
  "블렌드",
  "특별한 날",
] as const;

export type ShopTag = (typeof SHOP_TAGS)[number];

export function isShopTag(value: string | null): value is ShopTag {
  return SHOP_TAGS.some((tag) => tag === value);
}



// Primary navigation follows what the customer is buying, not coffee taste.
export const SHOP_CATEGORIES = [
  { value: "all", label: "전체" },
  { value: "beans", label: "원두" },
  { value: "coffee_bag", label: "드립백" },
  { value: "accessories", label: "커피 용품" },
  { value: "merchandise", label: "굿즈" },
] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number]["value"];
export const MERCHANDISE_TAGS = ["커피 용품", "굿즈"] as const;

export function shopCategory(product: Pick<Product, "product_format" | "discovery_tags">): Exclude<ShopCategory, "all"> {
  if (product.product_format === "merchandise") return product.discovery_tags?.includes("커피 용품") ? "accessories" : "merchandise";
  if (product.product_format === "coffee_bag") return "coffee_bag";
  return "beans"; // includes existing coffee gift bundles and legacy beans
}

export function categorySelection(category: string | null, tag: string | null): { category: ShopCategory; taste: ShopTag | null } {
  const explicit = SHOP_CATEGORIES.find(item => item.value === category)?.value;
  if (explicit) return { category: explicit, taste: (explicit === "beans" && isShopTag(tag)) ? tag : null };
  // Preserve old bookmarks and links using ?tag=...
  if (tag === "굿즈") return { category: "merchandise", taste: null };
  if (tag === "커피 용품") return { category: "accessories", taste: null };
  if (tag === "커피백" || tag === "드립백") return { category: "coffee_bag", taste: null };
  return isShopTag(tag) ? { category: "beans", taste: tag } : { category: "all", taste: null };
}

export function matchesShopSelection(product: Product, category: ShopCategory, taste: ShopTag | null) {
  if (category !== "all" && shopCategory(product) !== category) return false;
  return category !== "beans" || !taste || (product.discovery_tags ?? []).includes(taste);
}
