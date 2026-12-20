import Image from "next/image";

const photos = [
  { src: "/images/christmas-gift-closed.webp", alt: "빈티지 크리스마스 거리 그림이 인쇄된 카사 디 스테파노 선물 상자", label: "선물 상자", width: 768, height: 1023, position: "50% 65%" },
  { src: "/images/christmas-gift-open.webp", alt: "크라프트 완충지와 크리스마스 카드, 컬러 끈으로 포장한 커피 선물", label: "포장 안쪽", width: 768, height: 1364, position: "50% 65%" },
];

export function ChristmasGiftPhotos({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`grid grid-cols-2 gap-2 ${compact ? "" : "sm:gap-3"}`}>
      {photos.map((photo) => (
        <figure key={photo.src} className="m-0 min-w-0">
          <Image
            src={photo.src}
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            sizes={compact ? "(max-width: 432px) 42vw, 160px" : "(max-width: 640px) 43vw, 190px"}
            className="block aspect-[3/4] h-auto w-full rounded-lg object-cover"
            style={{ objectPosition: photo.position }}
          />
          <figcaption className="mt-1.5 text-center text-[11px] text-[#5a554b]">{photo.label}</figcaption>
        </figure>
      ))}
    </div>
  );
}
