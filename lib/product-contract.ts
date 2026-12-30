import type { Grind, ProductVariant, Weight } from "@/types";

export const PRODUCT_SIZES = ["150g", "400g"] as const;
export const COFFEE_BAG_SIZES = ["1개입", "5개입", "10개입"] as const;
export const COFFEE_BAG_FLAVORS = ["산미 있는 맛", "고소한 맛", "디카페인"] as const;
export type CoffeeBagFlavor = typeof COFFEE_BAG_FLAVORS[number];
export function isCoffeeBagFlavor(value: unknown): value is CoffeeBagFlavor {
  return COFFEE_BAG_FLAVORS.some((flavor) => flavor === value);
}
export const BUNDLE_SIZES = ["1세트"] as const;
export const MERCH_SIZES = ["1개", "XS", "S", "M", "L", "XL", "XXL", "FREE"] as const;
export type ProductFormat = "beans" | "coffee_bag" | "bundle" | "merchandise";
// Filter is the existing checkout storage value for the simplified ground option.
// Keep Espresso readable for historical orders, reorders and saved carts.
export const STANDARD_GRINDS = ["Whole Bean", "Filter"] as const;
export function grindLabel(value: string | null | undefined, historical = false): string {
  if (value === "Whole Bean") return "홀빈";
  if (value === "Filter" || value === "Pour Over") return "분쇄";
  if (value === "Espresso") return historical ? "분쇄 (기존 에스프레소)" : "분쇄";
  if (value === "None") return "";
  if (value === "Coffee Bag") return "커피백";
  return value ?? "";
}
export function grindChoice(value: Grind): (typeof STANDARD_GRINDS)[number] {
  return value === "Whole Bean" ? "Whole Bean" : "Filter";
}
export const normalizeProductSize = (value: string) => MERCH_SIZES.includes(value.trim().toUpperCase() as typeof MERCH_SIZES[number]) ? value.trim().toUpperCase() : value.trim().toLowerCase().replace(/\s+/g, "");
export const sizesForFormat = (format: ProductFormat = "beans"): readonly Weight[] => format === "coffee_bag" ? COFFEE_BAG_SIZES : format === "bundle" ? BUNDLE_SIZES : format === "merchandise" ? MERCH_SIZES : PRODUCT_SIZES;
export const isSize = (value: unknown): value is Weight => typeof value === "string" && [...PRODUCT_SIZES, ...COFFEE_BAG_SIZES, ...BUNDLE_SIZES, ...MERCH_SIZES].includes(value as Weight);
export const validVariantId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value);
export function normalizeGrind(value: unknown): Grind | undefined {
  const grind = value === "Pour Over" ? "Filter" : value;
  return grind === "Whole Bean" || grind === "Filter" || grind === "Espresso" || grind === "None" ? grind : undefined;
}
export function validateVariants(value: unknown, format: ProductFormat = "beans"): ProductVariant[] {
  const expectedSizes = sizesForFormat(format);
  if (!Array.isArray(value) || (format === "merchandise" ? value.length < 1 || value.length > expectedSizes.length : value.length !== expectedSizes.length)) throw new Error(format === "merchandise" ? "At least one valid merchandise option is required" : `Exactly ${expectedSizes.join(", ")} inventory options are required`);
  const ids = new Set<string>(); const sizes = new Set<string>();
  return value.map((variant) => {
    if (!variant || !validVariantId(variant.id) || !expectedSizes.includes(variant.size) || ids.has(variant.id) || sizes.has(variant.size) ||
        !Number.isSafeInteger(variant.price) || variant.price <= 0 || variant.price > 2147483647 ||
        (variant.salePrice != null && (!Number.isSafeInteger(variant.salePrice) || variant.salePrice <= 0 || variant.salePrice > variant.price)) ||
        !Number.isSafeInteger(variant.stock) || variant.stock < 0 || variant.stock > 2147483647 || typeof variant.available !== "boolean") {
      throw new Error("Invalid inventory id, option, price, stock or availability");
    }
    ids.add(variant.id); sizes.add(variant.size);
    return { id: variant.id, size: variant.size, price: variant.price, salePrice: variant.salePrice ?? null, stock: variant.stock, available: variant.available };
  });
}

