import { onlineCoffee } from "@/lib/barista";
import { productVariants } from "@/lib/products";
import { isCoffeeBagFlavor, normalizeGrind } from "@/lib/product-contract";
import type { CartItem } from "@/types";
import Selection from "./Selection";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<{pick?:string|string[]}>}){
  const pick=(await searchParams).pick;
  const keys=Array.isArray(pick)?pick:pick?[pick]:[];
  const products=await onlineCoffee();
  const items:CartItem[]=[];
  for(const key of keys.slice(0,10)){
    const [slug,size,option,n]=key.split("~");
    const product=products.find(p=>p.slug===slug);
    if(!product) break;
    const variant=productVariants(product).find(v=>v.available&&v.size===size);
    const quantity=Number(n);
    if(!variant||!Number.isInteger(quantity)||quantity<1||quantity>Math.min(20,variant.stock)) break;
    const bag=product.product_format==="coffee_bag";
    if(bag&&!isCoffeeBagFlavor(option)) break;
    const grind=normalizeGrind(bag?"Whole Bean":option);
    if(!grind) break;
    items.push({product,variantId:variant.id,weight:variant.size,grind,coffeeBagFlavor:bag&&isCoffeeBagFlavor(option)?option:undefined,quantity,unitPrice:variant.salePrice??variant.price});
  }
  return <main className="mx-auto max-w-xl px-6 py-32">
    <p className="text-xs tracking-widest">CASA DI STEFANO</p><h1 className="my-6 text-3xl">바리스타 추천 구성</h1>
    {items.length&&items.length===keys.length?<Selection items={items}/>:<p>구성 또는 재고가 변경됐어요. <a href="/shop">상품 다시 보기</a></p>}
  </main>;
}