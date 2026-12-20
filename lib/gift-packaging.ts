export type GiftPurpose = "personal" | "gift" | "season";
export type GiftSettings = {
 regular_fee: number; season_enabled: boolean; season_name: string; season_fee: number;
 starts_on: string; shipping_until: string; local_delivery_until: string; pickup_until: string;
};
export function seoulDate(now = Date.now()) { return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10); }
export function seasonCutoff(settings: GiftSettings, method: "shipping" | "local_delivery" | "pickup") {
 return settings[`${method}_until`];
}
export function seasonAvailable(settings: GiftSettings | null | undefined, method: "shipping" | "local_delivery" | "pickup", today = seoulDate()) {
 return Boolean(settings?.season_enabled && today >= settings.starts_on && today <= seasonCutoff(settings, method));
}
export function giftPurposeLabel(purpose?: string | null, label?: string | null) {
 return purpose === "personal" ? "개인용" : purpose === "gift" ? "선물용" : purpose === "season" ? (label || "시즌 선물") : "미확인";
}
