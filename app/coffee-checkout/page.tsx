import { onlineProducts } from "@/lib/coffee-commerce";
import { productVariants } from "@/lib/products";
import { normalizeGrind } from "@/lib/product-contract";
import CoffeeCheckout from "./purchase";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const p=await searchParams;
 const quantity=Number(p.quantity),grind=normalizeGrind(p.grind);
 try{
 const product=(await onlineProducts()).find(v=>v.id===p.product);
 const option=product&&productVariants(product).find(v=>v.id===p.variant);
 if(product&&option?.available&&grind&&Number.isInteger(quantity)&&quantity>=1&&quantity<=Math.min(20,option.stock)&&(product.product_format!=="coffee_bag"||grind==="Filter")){
 return <CoffeeCheckout item={{product,variantId:option.id,weight:option.size,grind,quantity,unitPrice:option.salePrice??option.price}}/>;
 }
 }catch{}
 return <main style={{padding:32}}><h1>상품을 확인해 주세요.</h1><p>현재 상품 또는 선택한 옵션을 구매할 수 없습니다.</p><a href="/shop">원두 시장으로 돌아가기</a></main>;
}
