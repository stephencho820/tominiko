// Every allowed weight maps to exactly one combination of up to four 150g/400g bags.
export const MAX_SUBSCRIPTION_BAGS = 4;
export type BagComposition = { small: number; large: number };
export function bagWeight({ small, large }: BagComposition) {
  return small * 150 + large * 400;
}
export const BAG_COMPOSITIONS: BagComposition[] = Array.from({ length: MAX_SUBSCRIPTION_BAGS + 1 }, (_, small) =>
  Array.from({ length: MAX_SUBSCRIPTION_BAGS + 1 - small }, (_, large) => ({ small, large }))
).flat().filter(({ small, large }) => small + large > 0);

export function compositionForWeight(weight: number) {
  return BAG_COMPOSITIONS.find(bags => bagWeight(bags) === weight);
}
export function compositionLabel(weight: number) {
  const bags = compositionForWeight(weight);
  if (!bags) return weight + "g";
  return [bags.small ? "150g × " + bags.small + "봉" : "", bags.large ? "400g × " + bags.large + "봉" : ""].filter(Boolean).join(" + ");
}
export const SUBSCRIPTION_TASTE_NAMES: Record<string, string> = {
  roaster_choice: "로스터 추천", blend: "고소하고 편안한", single_origin: "화사하고 산뜻한", decaf: "디카페인",
};
