"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {useCart} from "@/components/CartProvider";
import type {CartItem} from "@/types";
export default function CoffeeCheckout({item}:{item:CartItem}){
 const {cartReady,addToCart,refreshError}=useCart();const router=useRouter();const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);
 return <main style={{maxWidth:560,margin:"48px auto",padding:24}}><p>CASA DI STEFANO · COFFEE CONCIERGE</p><h1>{item.product.korean_name||item.product.name}</h1><p>{item.weight} · {item.grind} · {item.quantity}개</p><strong>상품 금액 ₩{(item.unitPrice*item.quantity).toLocaleString("ko-KR")}</strong><p>기존 장바구니에 추가합니다. 배송비와 할인은 결제 페이지에서 확인할 수 있습니다.</p><button type="button" disabled={!cartReady||busy} onClick={()=>{setBusy(true);if(addToCart(item)){router.push("/checkout");}else{setNotice("재고 또는 장바구니 수량을 확인해 주세요.");setBusy(false);}}} style={{background:"#454c40",color:"white",padding:"12px 20px",borderRadius:6}}>장바구니에 추가하고 결제하기</button><p role="status">{notice||refreshError}</p><a href="/shop">원두 더 보기</a></main>;
}
