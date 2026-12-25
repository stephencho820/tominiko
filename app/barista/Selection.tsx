"use client";
import {grindLabel} from "@/lib/product-contract";
import {useState} from "react";
import {useCart} from "@/components/CartProvider";
import type {CartItem} from "@/types";
export default function Selection({items}:{items:CartItem[]}){
  const {addSelection,cartReady}=useCart();
  const [error,setError]=useState(false);
  return <>
    {items.map((i,k)=><div key={k} className="border-b py-5"><strong>{i.product.korean_name||i.product.name}</strong>
    <p>{i.weight} · {i.coffeeBagFlavor||grindLabel(i.grind)} · {i.quantity}개</p><p>{(i.quantity*i.unitPrice).toLocaleString("ko-KR")}원</p></div>)}
    <p className="my-6">상품 합계 {items.reduce((v,i)=>v+i.unitPrice*i.quantity,0).toLocaleString("ko-KR")}원 · 배송비 및 할인 적용 전</p>
    {error&&<p role="alert">기존 장바구니 수량과 재고를 확인하세요. 추가된 상품은 없습니다.</p>}
    <button disabled={!cartReady} className="w-full rounded-full bg-emerald-950 p-4 text-white" onClick={()=>{if(addSelection(items)) window.location.assign("/cart"); else setError(true)}}>모두 장바구니에 담기</button>
    <a className="mt-5 block text-center underline" href="/cart">장바구니 확인</a>
  </>;
}