"use client";

import Link from "next/link";
import { grindLabel } from "@/lib/product-contract";
import { seasonAvailable, seasonCutoff, type GiftSettings, type GiftPurpose } from "@/lib/gift-packaging";
import { trackEvent } from "@/lib/analytics";
import { BankTransferInstructions } from "@/components/BankTransferInstructions";
import Script from "next/script";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/CartProvider";
import { calculateCheckoutTotal, DEFAULT_DELIVERY_SETTINGS, freeShippingProgress, isLocalDeliveryEligible, type DeliveryMethod, type DeliverySettings, type LocalDeliveryZone } from "@/lib/shipping";

declare global { interface Window { daum?: { Postcode: new (options: { oncomplete: (data: DaumResult) => void; width?: string; height?: string }) => { embed: (element: HTMLElement) => void } }; TossPayments?: ((key: string) => { payment: (options: { customerKey: string }) => { requestPayment: (options: Record<string, unknown>) => Promise<void> } }) & { ANONYMOUS: string } } }
type DaumResult = { zonecode: string; roadAddress: string; jibunAddress: string; buildingName: string; bname: string };
type Address = { id?: string; label: string; recipient_name: string; phone: string; zonecode: string; road_address: string; jibun_address: string; detail_address: string; building_name: string; bname?: string; is_default: boolean };
type Bootstrap = { giftSettings?: GiftSettings; settings: DeliverySettings; zones: LocalDeliveryZone[]; user: { name?: string; phone?: string; email?: string } | null; addresses: Address[]; isVip: boolean; welcomeDiscount: number; welcomePromotionActive: boolean };
const money = (value: number) => `₩${value.toLocaleString("ko-KR")}`;
const memoOptions = ["문고리에 걸어주세요", "배송 전에 문자 주세요", "배송 전에 전화 주세요", "경비실/관리실에 맡겨주세요", "직접 입력"];
const initial = { customerName: "", phone: "", email: "", zonecode: "", roadAddress: "", jibunAddress: "", detailAddress: "", buildingName: "", bname: "", memoType: memoOptions[0], memoText: "", label: "집" };

function addressFields(address: Address) {
  // Saved addresses predate bname storage; recover the exact Korean district token
  // from their jibun address and send it to the same DB eligibility function.
  const bname = address.bname ?? address.jibun_address?.trim().split(/\s+/).find((part) => /[읍면동가]$/.test(part)) ?? "";
  return { zonecode: address.zonecode, roadAddress: address.road_address || "", jibunAddress: address.jibun_address || "", detailAddress: address.detail_address, buildingName: address.building_name || "", bname, label: address.label };
}

function newToken() { return `${crypto.randomUUID()}${crypto.randomUUID()}`; }
async function loadToss() {
  if (window.TossPayments) return;
  await new Promise<void>((resolve, reject) => { const script = document.createElement("script"); script.src = "https://js.tosspayments.com/v2/standard"; script.onload = () => resolve(); script.onerror = reject; document.head.appendChild(script); });
}

export default function PaymentCheckout() {
  const { items, total: subtotal, cartReady, refreshError, refreshCart, clearCart } = useCart();
  const [couponCode,setCouponCode]=useState("");
  const [coupon,setCoupon]=useState<{code:string;name:string;amount:number;basis:string}|null>(null);
  const [couponMessage,setCouponMessage]=useState("");
  const [couponBusy,setCouponBusy]=useState(false);
  const [bootstrapReady, setBootstrapReady] = useState(false);
  const [bootstrapError, setBootstrapError] = useState("");
  const [bootstrap, setBootstrap] = useState<Bootstrap>({ settings: DEFAULT_DELIVERY_SETTINGS, zones: [], user: null, addresses: [], isVip: false, welcomeDiscount: 0, welcomePromotionActive: false });
  const [form, setForm] = useState(initial); const [method, setMethod] = useState<DeliveryMethod>("shipping");
  const [giftPurpose, setGiftPurpose] = useState<GiftPurpose>("personal");
  const [giftNotice, setGiftNotice] = useState("");
  const [giftBoxes, setGiftBoxes] = useState(1);
  const [giftNote, setGiftNote] = useState("");
  const [entranceCode, setEntranceCode] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({}); const [notice, setNotice] = useState("");
  const [validationSummary, setValidationSummary] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CARD" | "BANK_TRANSFER">("BANK_TRANSFER");
  const [manualOrder,setManualOrder]=useState<{id:string;token:string}|null>(null);
  const [postcodeReady, setPostcodeReady] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false); const [showNewAddress, setShowNewAddress] = useState(true);
  const [saveAddress, setSaveAddress] = useState(false); const [defaultAddress, setDefaultAddress] = useState(false); const [submitting, setSubmitting] = useState(false); const [policyAccepted, setPolicyAccepted] = useState(false);
  const postcodeRef = useRef<HTMLDivElement>(null);
  const submittingRef = useRef(false);
  const originalTotals = calculateCheckoutTotal(subtotal, 0, method, bootstrap.isVip ? { ...bootstrap.settings, freeShippingThreshold: 0 } : bootstrap.settings);
  const seasonal = seasonAvailable(bootstrap.giftSettings, method);
  const totalUnits = items.reduce((sum,item)=>sum+item.quantity,0);
  const boxCount = giftPurpose==="personal"?0:Math.max(1,Math.min(giftBoxes,totalUnits));
  const packingNote = giftPurpose==="personal"?"":giftNote.trim();
  const requiresPackingNote = boxCount>1 && boxCount<totalUnits;
  const giftUnitFee = giftPurpose === "gift" ? (bootstrap.giftSettings?.regular_fee ?? 0) : giftPurpose === "season" ? (bootstrap.giftSettings?.season_fee ?? 0) : 0;
  const giftFee=giftUnitFee*boxCount;
  useEffect(() => { if (giftPurpose === "season" && !seasonal) { setGiftPurpose("personal"); setGiftNotice("선택한 수령 방식의 시즌 선물 주문이 마감되어 개인용으로 변경되었습니다. 구매 용도를 다시 확인해 주세요."); } }, [giftPurpose, seasonal]);
  const welcomeDiscount = bootstrap.user ? Math.min(subtotal, bootstrap.welcomeDiscount || 0) : 0;
  // Free-shipping eligibility is based on the original merchandise value.
  const couponBasis=JSON.stringify([subtotal,originalTotals.shippingFee,welcomeDiscount,bootstrap.user?.email??null,giftFee]);
  const appliedCoupon=coupon?.basis===couponBasis?coupon:null;
  const totals = { ...originalTotals, discountAmount: welcomeDiscount+(appliedCoupon?.amount??0), finalAmount: originalTotals.finalAmount+giftFee-welcomeDiscount-(appliedCoupon?.amount??0) };
  async function applyCoupon(){
    setCouponBusy(true);setCouponMessage("");setCoupon(null);
    try{
      const response=await fetch("/api/coupons/quote",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:couponCode,subtotal,shipping:originalTotals.shippingFee,welcome:welcomeDiscount,giftFee})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error);
      setCoupon({...result,basis:couponBasis});setCouponMessage("쿠폰이 적용되었습니다.");
    }catch(e){setCouponMessage(e instanceof Error?e.message:"쿠폰 확인 실패");}finally{setCouponBusy(false);}
  }
  useEffect(()=>{try{const value=new URLSearchParams(location.search).get("coupon")||sessionStorage.getItem("casa-season-coupon");if(value)setCouponCode(value);}catch{}},[]);
  const progress = freeShippingProgress(totals.productSubtotal, bootstrap.isVip ? { ...bootstrap.settings, freeShippingThreshold: 0 } : bootstrap.settings);
  const localServiceAvailable = bootstrap.settings.localDeliveryEnabled && bootstrap.zones.length > 0;
  const localEligible = isLocalDeliveryEligible(form, bootstrap.zones, localServiceAvailable);
  const methodLabel = method === "pickup" ? "매장 픽업" : method === "local_delivery" ? "CASA LOCAL DELIVERY" : "택배 배송";

  useEffect(() => {
    let cancelled = false;
    fetch("/api/checkout").then(async (response) => {
      if (!response.ok) throw new Error("배송 설정을 확인하지 못했습니다. 화면을 새로고침해 주세요.");
      return response.json() as Promise<Bootstrap>;
    }).then((data) => {
      if (cancelled) return;
      setBootstrap(data);
      const selected = data.addresses.find((address) => address.is_default) ?? data.addresses[0];
      setForm((current) => ({ ...current, customerName: selected?.recipient_name || data.user?.name || "", phone: selected?.phone || data.user?.phone || "", email: data.user?.email ?? "", ...(selected ? addressFields(selected) : {}) }));
      setShowNewAddress(!selected);
      setBootstrapReady(true);
    }).catch((error) => { if (!cancelled) setBootstrapError(error.message); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const frame = postcodeRef.current;
    if (!addressOpen || !frame || !window.daum) return;
    frame.replaceChildren();
    new window.daum.Postcode({ oncomplete: chooseDaum, width: "100%", height: "100%" }).embed(frame);
    return () => frame.replaceChildren();
  }, [addressOpen, postcodeReady]);
  useEffect(() => { if (localEligible && method === "shipping") { setMethod("local_delivery"); setNotice("광교·서광교 주민을 위한 CASA 직접 배송이 자동 적용되어 배송비가 차감되었습니다."); } }, [localEligible, method]);
  useEffect(() => { if (method === "local_delivery" && !localEligible) { setMethod("shipping"); setNotice("변경된 주소는 CASA LOCAL DELIVERY 가능 지역이 아니어서 택배 배송으로 변경되었습니다."); } }, [localEligible, form.zonecode, method]);

  function chooseDaum(data: DaumResult) { setForm((old) => ({ ...old, zonecode: data.zonecode, roadAddress: data.roadAddress, jibunAddress: data.jibunAddress, buildingName: data.buildingName, bname: data.bname, detailAddress: "" })); setAddressOpen(false); setErrors((old) => ({ ...old, address: "", detailAddress: "" })); setTimeout(() => document.getElementById("detailAddress")?.focus(), 20); }
  function selectAddress(address: Address) { setForm((old) => ({ ...old, customerName: address.recipient_name, phone: address.phone, ...addressFields(address) })); setShowNewAddress(false); setSaveAddress(false); }
  function validate() { const next: Record<string,string> = {}; if (!form.customerName.trim()) next.customerName = "이름을 입력해 주세요."; if (!/^01[016789]-?\d{3,4}-?\d{4}$/.test(form.phone)) next.phone = "한국 휴대전화 번호를 확인해 주세요."; if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) next.email = "이메일 형식을 확인해 주세요."; if (method !== "pickup") { if (!form.zonecode || !form.roadAddress) next.address = "주소 찾기로 배송지를 선택해 주세요."; if (!form.detailAddress.trim()) next.detailAddress = "상세주소를 입력해 주세요."; } if (method === "local_delivery" && !localEligible) next.method = "현재 주소는 로컬배송 지역이 아닙니다."; if (!policyAccepted) next.policy = "주문 및 반품 정책을 확인해 주세요."; setErrors(next); const invalid = Object.keys(next).length > 0; setValidationSummary(invalid ? "주문을 완료하려면 아래 필수 정보를 확인해 주세요. " + Object.values(next).join(" ") : ""); if (invalid) window.scrollTo({ top: 0, behavior: "smooth" }); return !invalid; }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (requiresPackingNote && !packingNote) { setGiftNotice("각 선물 상자에 담을 상품을 적어 주세요."); document.getElementById("gift-packaging-note")?.focus(); return; } if (couponCode.trim() && !appliedCoupon) {setCouponMessage("쿠폰을 적용하거나 입력 내용을 지워 주세요.");return;} if (giftPurpose === "season" && !seasonAvailable(bootstrap.giftSettings, method)) { setGiftNotice("시즌 선물 주문이 마감되었습니다. 구매 용도를 다시 선택해 주세요."); setGiftPurpose("personal"); return; } if (!validate() || submittingRef.current || !cartReady || !bootstrapReady) return; submittingRef.current = true; setSubmitting(true); setErrors({}); setValidationSummary("");
    try {
      const latestItems = await refreshCart();
      const cartSnapshot = (lines: typeof items) => JSON.stringify(lines.map((item) => [item.product.id, item.variantId, item.weight, item.grind, item.coffeeBagFlavor, item.quantity, item.unitPrice]));
      if (!latestItems.length || cartSnapshot(latestItems) !== cartSnapshot(items)) throw new Error("상품 가격 또는 재고가 변경되었습니다. 장바구니를 확인한 뒤 다시 결제해 주세요.");
      if (bootstrap.user && saveAddress && method !== "pickup") { const saved = await fetch("/api/addresses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, recipientName: form.customerName, isDefault: defaultAddress }) }); if (!saved.ok) throw new Error((await saved.json()).error); setSaveAddress(false); }
      const deliveryMemo = [form.memoType === "직접 입력" ? form.memoText.trim() : form.memoType, entranceCode.trim() ? `정문 들어가기 위한 번호는 ${entranceCode.trim()}에요.` : ""].filter(Boolean).join("\n");
      const orderForm = { ...form, memoType: method === "pickup" ? "" : form.memoType, memoText: method === "pickup" ? "" : deliveryMemo };
      const fingerprint = JSON.stringify({ form: orderForm, method, paymentMethod, giftPurpose, giftFee, boxCount, packingNote, items: cartSnapshot(latestItems), settings: bootstrap.settings, coupon: appliedCoupon?.code, amount:totals.finalAmount }); let key = sessionStorage.getItem("tominiko-checkout-reference"), token = sessionStorage.getItem("tominiko-order-access-token");
      if (!key || !token || sessionStorage.getItem("tominiko-checkout-cart") !== fingerprint) { key = crypto.randomUUID(); token = newToken(); sessionStorage.setItem("tominiko-checkout-reference", key); sessionStorage.setItem("tominiko-order-access-token", token); sessionStorage.setItem("tominiko-checkout-cart", fingerprint); }
      const response = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...orderForm, fulfillmentType: method, items: latestItems, idempotencyKey: key, accessToken: token, paymentMethod, giftPurpose, expectedGiftFee:giftFee, giftBoxCount:boxCount, giftPackagingNote:packingNote, couponCode:appliedCoupon?.code, expectedAmount:totals.finalAmount }) }); const order = await response.json(); if (!response.ok) throw new Error(order.error);
      if(paymentMethod==="BANK_TRANSFER"){try { sessionStorage.setItem("tominiko-last-online-order", JSON.stringify({ id: order.orderId, token })); } catch { /* Manual lookup still available. */ } setManualOrder({id:order.orderId,token:token!});try{sessionStorage.removeItem("casa-season-coupon");}catch{}trackEvent("order_placed");clearCart();sessionStorage.removeItem("tominiko-checkout-reference");sessionStorage.removeItem("tominiko-checkout-cart");sessionStorage.removeItem("tominiko-order-access-token");setSubmitting(false);submittingRef.current=false;return;}
      sessionStorage.setItem("tominiko-payment-order-id", order.orderId); await loadToss(); if (!window.TossPayments) throw new Error("결제 모듈을 시작하지 못했습니다.");
      await window.TossPayments(order.clientKey).payment({ customerKey: window.TossPayments.ANONYMOUS }).requestPayment({ method: paymentMethod, amount: { currency: "KRW", value: order.amount }, orderId: order.orderId, orderName: order.orderName, successUrl: `${location.origin}/checkout/success`, failUrl: `${location.origin}/checkout/fail`, customerEmail: form.email || undefined, customerName: form.customerName, customerMobilePhone: form.phone.replace(/\D/g, ""), ...(paymentMethod === "CARD" ? { card: { useEscrow: false, flowMode: "DEFAULT", useCardPoint: false, useAppCardOnly: false } } : {}) });
    } catch (error) { const message = error instanceof Error ? error.message : "결제를 시작하지 못했습니다."; setErrors({ submit: message }); setValidationSummary(message); window.scrollTo({ top: 0, behavior: "smooth" }); setSubmitting(false); submittingRef.current = false; }
  }
  const field = (key: "customerName"|"phone"|"email", label: string, type="text") => <label className={`checkout-field ${errors[key] ? "has-error" : ""}`}><span>{label}{key === "email" && <small>선택</small>}</span><input type={type} autoComplete={key === "customerName" ? "name" : key === "phone" ? "tel" : "email"} inputMode={key === "phone" ? "tel" : key === "email" ? "email" : "text"} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />{errors[key] && <em>{errors[key]}</em>}</label>;
  if(manualOrder)return <main className="purchase-page checkout-page"><BankTransferInstructions orderId={manualOrder.id} token={manualOrder.token} online /><Link href="/shop">쇼핑 계속하기 →</Link></main>;
  if (!items.length) return <main className="purchase-page"><section className="empty-bag"><p>장바구니가 비어 있습니다.</p><Link href="/shop" className="button-primary purchase-button">커피 둘러보기 →</Link></section></main>;
  return <main className="purchase-page checkout-page"><Script src="https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js" strategy="afterInteractive" onReady={() => setPostcodeReady(true)} onError={() => { setAddressOpen(false); setErrors((old) => ({ ...old, address: "주소 검색을 불러오지 못했습니다. 다시 시도해 주세요." })); }} />
    {(refreshError || bootstrapError) && <p role="alert" className="submit-error">{refreshError || bootstrapError}</p>}
    {validationSummary && <div role="alert" aria-live="assertive" className="submit-error" style={{ padding: "16px 20px", marginBottom: 20, border: "1px solid #b35a4d", background: "#fff4f1", color: "#7d2f27", fontWeight: 600 }}>{validationSummary}</div>}
    <div className="checkout-cart-edit"><span className="checkout-page-kicker">CASA DI STEFANO</span><Link href="/cart" className="edit-bag">장바구니 수정 ↗</Link></div>
    {!bootstrap.user && <div className="method-notice" style={{ marginBottom: 20, padding: 18, border: "1px solid #d9cbb6", borderRadius: 12, background: "#faf7f0" }}><strong>회원으로 주문하시겠어요?</strong><p style={{ margin: "6px 0 10px" }}>{bootstrap.welcomePromotionActive ? "지금 가입하면 첫 주문에서 1,000원 자동 할인! 로그인 후 배송지와 주문 내역도 관리할 수 있어요." : "로그인하면 배송지와 주문 내역을 편리하게 관리할 수 있어요."}</p>{bootstrap.welcomePromotionActive && <Link href="/login?mode=sign-up&next=%2Fcheckout" className="outline-small">회원가입 · 1,000원 할인 →</Link>} <Link href="/login?next=/checkout" className="outline-small">로그인하기 →</Link></div>}
    <form onSubmit={submit} noValidate className="checkout-layout"><div className="checkout-form">
      <section className="checkout-section checkout-customer-section"><h2 className="checkout-mini-heading">주문자</h2><div className="field-grid">{field("customerName","이름")}{field("phone","연락처","tel")}<div className="field-wide">{field("email","이메일","email")}<small style={{display:"block",marginTop:"6px",fontSize:"12px",lineHeight:1.5,color:"inherit"}}>이메일을 입력하시면 주문 내역과 로스팅 안내를 받아보실 수 있습니다.</small></div></div></section>
      <section className="checkout-section">
        <div className="delivery-methods delivery-methods-first"><h2 className="checkout-mini-heading">배송 방법</h2>{([{ id:"shipping", title:"택배 배송", copy: bootstrap.isVip ? "Gold · Zero Black 멤버 무료배송" : `전국 배송 · ${money(bootstrap.settings.freeShippingThreshold)} 이상 무료배송` }, ...(localServiceAvailable ? [{ id:"local_delivery" as const, title:"CASA 직접배송", copy: localEligible ? "광교·서광교 무료배송" : form.zonecode ? "이 주소는 이용할 수 없어요" : "광교·서광교 무료배송 · 주소 입력 후 확인" }] : []), { id:"pickup", title:"매장 픽업", copy:"CASA에서 직접 수령 · 무료" }] as const).map((option) => <button type="button" key={option.id} disabled={option.id === "local_delivery" && !localEligible} className={`${method === option.id ? "selected" : ""} ${option.id === "local_delivery" ? "local-option" : ""}`} onClick={() => { setMethod(option.id); setNotice(""); }}><i /><span><strong>{option.title}</strong><span>{option.copy}</span></span></button>)}</div>
        {localEligible && method === "local_delivery" && <div className="method-notice" role="status" style={{ padding: 16, border: "1px solid #b5a78d", background: "#f7f2e9", marginTop: 14 }}><strong>✓ 광교·서광교 무료배송 자동 적용</strong><p style={{ margin: "6px 0 0" }}>지역 혜택으로 배송비가 차감되었어요.</p></div>}
        {notice && <p className="method-notice">{notice}</p>}{errors.method && <p className="field-error">{errors.method}</p>}
        {method === "pickup" ? <div className="pickup-note"><strong>매장 픽업을 선택하셨습니다.</strong><p>배송지 입력 없이 결제를 진행할 수 있습니다.</p><Link href="/tasting-room" target="_blank">픽업 장소 확인 ↗</Link></div> : <div className="address-block"><div className="delivery-subhead"><span>배송지</span><button type="button" className="outline-small" onClick={() => { setShowNewAddress(true); setForm((old) => ({ ...old, zonecode: "", roadAddress: "", jibunAddress: "", detailAddress: "", buildingName: "", bname: "" })); }}>+ 새 배송지</button></div>
          {bootstrap.user && bootstrap.addresses.length > 0 && !showNewAddress && <div className="saved-addresses">{bootstrap.addresses.map((a) => <button type="button" key={a.id} className={form.zonecode === a.zonecode && form.detailAddress === a.detail_address ? "selected" : ""} onClick={() => selectAddress(a)}><i /><span><strong>{a.label}{a.is_default && <small> 기본</small>}</strong><span>{a.road_address} {a.detail_address}</span><span>{a.recipient_name} · {a.phone}</span></span></button>)}</div>}
          {(showNewAddress || !bootstrap.addresses.length) && <div className="new-address"><button type="button" className="address-search" onClick={() => setAddressOpen(true)}>주소 찾기</button>{form.zonecode && <div className="found-address"><span>{form.zonecode}</span><strong>{form.roadAddress}</strong>{form.jibunAddress && <small>지번 {form.jibunAddress}</small>}</div>} {errors.address && <p className="field-error">{errors.address}</p>}<label className={`checkout-field ${errors.detailAddress ? "has-error" : ""}`}><span>상세주소</span><input id="detailAddress" value={form.detailAddress} onChange={(e) => setForm({ ...form, detailAddress: e.target.value })} placeholder="101동 1203호" />{errors.detailAddress && <em>{errors.detailAddress}</em>}</label>{bootstrap.user && <div className="save-address"><label><input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} /> 배송지 저장</label>{saveAddress && <><input aria-label="배송지 이름" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="집" /><label><input type="checkbox" checked={defaultAddress} onChange={(e) => setDefaultAddress(e.target.checked)} /> 기본 배송지로 설정</label></>}</div>}</div>}
        </div>}
        {method !== "pickup" && <div className="delivery-memo"><label className="checkout-field"><span>{method === "local_delivery" ? "로컬배송 요청사항" : "배송 메모"}</span><select value={form.memoType} onChange={(e) => setForm({ ...form, memoType: e.target.value })}>{memoOptions.map((option) => <option key={option}>{option}</option>)}</select></label>{form.memoType === "직접 입력" && <label className="checkout-field"><span>직접 입력</span><textarea maxLength={350} value={form.memoText} onChange={(e) => setForm({ ...form, memoText: e.target.value })} /></label>}<label className="checkout-field"><span>공동현관 출입번호 <small>선택</small></span><span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}><span>정문 들어가기 위한 번호는</span><input type="text" autoComplete="off" aria-label="정문 출입번호" value={entranceCode} onChange={(e) => setEntranceCode(e.target.value)} maxLength={60} placeholder="○○○" style={{ width: 110, maxWidth: "100%", flex: "0 1 110px" }} /><span>에요.</span></span></label></div>}
      </section>
      {bootstrap.giftSettings && <section className="checkout-section"><h2 className="checkout-mini-heading">구매 용도</h2><fieldset style={{border:0,padding:0,display:"grid",gap:10}}><legend className="sr-only">구매 용도 선택</legend>{([{id:"personal",label:"개인용",fee:0},{id:"gift",label:"선물용",fee:bootstrap.giftSettings.regular_fee},...(seasonal?[{id:"season",label:bootstrap.giftSettings.season_name,fee:bootstrap.giftSettings.season_fee}]:[])] as {id:GiftPurpose;label:string;fee:number}[]).map(option=><label key={option.id} style={{display:"flex",alignItems:"center",gap:12,padding:"14px 12px",border:giftPurpose===option.id?"1px solid #75634f":"1px solid #ded8cf",borderRadius:8,cursor:"pointer"}}><input type="radio" name="gift-purpose" checked={giftPurpose===option.id} onChange={()=>{setGiftPurpose(option.id);setGiftNotice("");}}/><span style={{flex:1}}>{option.label}</span><strong>{option.id==="personal"?"기본 포장":option.fee?money(option.fee)+" / 상자":"무료"}</strong></label>)}</fieldset>{giftPurpose!=="personal"&&<div style={{marginTop:16,padding:"16px",border:"1px solid #ded8cf",borderRadius:8,display:"grid",gap:12}}><label className="checkout-field"><span>선물 상자 수</span><select aria-label="선물 상자 수" value={boxCount} onChange={e=>{setGiftBoxes(Number(e.target.value));setGiftNotice("");}}>{Array.from({length:Math.max(1,totalUnits)},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}개{n===1?" · 함께 포장":n===totalUnits?" · 상품별 개별 포장":""}</option>)}</select></label><div style={{display:"flex",justifyContent:"space-between",gap:12,fontSize:14}}><span>{giftUnitFee?money(giftUnitFee)+" × "+boxCount+"상자":boxCount+"상자 · 무료 포장"}</span><strong>{giftFee?money(giftFee):"무료"}</strong></div><label className="checkout-field"><span>포장 요청 사항 {requiresPackingNote?<small>필수</small>:<small>선택</small>}</span><textarea id="gift-packaging-note" rows={3} maxLength={500} value={giftNote} onChange={e=>{setGiftNote(e.target.value);setGiftNotice("");}} placeholder={boxCount>1?"예: 첫 번째 상자 – 케냐 1봉, 두 번째 상자 – 브라질 2봉":"예: 케냐만 선물 포장, 나머지는 개인용"}/></label><p className="checkout-note" style={{margin:0}}>{requiresPackingNote?"상자별로 담을 상품과 수량을 적어 주세요.":boxCount===1?"별도 요청이 없으면 주문 상품을 함께 포장합니다.":"별도 요청이 없으면 상품마다 각각 포장합니다."} 상자에 담기 어려운 구성은 별도로 안내드릴 수 있습니다.</p></div>}{seasonal&&<p className="checkout-note">{bootstrap.giftSettings.season_name} 주문 마감: {seasonCutoff(bootstrap.giftSettings,method).slice(5).replace("-","월 ")}일 23:59 (한국시간). 포장 디자인은 상이할 수 있습니다.</p>}{giftNotice&&<p role="status" className="method-notice">{giftNotice}</p>}</section>}
      {errors.submit && <p role="alert" className="submit-error">{errors.submit}</p>}</div>
      <aside className="checkout-summary"><h2 className="checkout-mini-heading">주문 요약</h2><div className="summary-items">{items.map((item, i) => <div className="summary-item" key={`${item.product.id}-${i}`}><div><strong>{item.product.name}</strong><span>{item.weight}{item.product.product_format === "coffee_bag" ? ` · ${item.coffeeBagFlavor ?? "맛 미선택"}` : item.product.product_format === "merchandise" ? "" : ` · ${grindLabel(item.grind)}`} × {item.quantity}</span></div><span>{money(item.unitPrice * item.quantity)}</span></div>)}</div><div className="checkout-field" style={{margin:"16px 0"}}><label htmlFor="season-coupon">할인 쿠폰</label><div style={{display:"flex",gap:8}}><input id="season-coupon" value={couponCode} onChange={e=>{setCouponCode(e.target.value.toUpperCase());setCoupon(null);setCouponMessage("");}} placeholder="쿠폰 코드" maxLength={40}/><button className="outline-small" type="button" disabled={couponBusy||!bootstrapReady||!couponCode.trim()||submitting} onClick={applyCoupon}>적용</button>{couponCode&&<button type="button" className="outline-small" onClick={()=>{setCouponCode("");setCoupon(null);setCouponMessage("");try{sessionStorage.removeItem("casa-season-coupon");}catch{}}}>삭제</button>}</div><small role="status">{coupon&&!appliedCoupon?"주문 조건이 변경되어 쿠폰을 다시 적용해 주세요.":couponMessage}</small></div><dl className="summary-costs"><div><dt>수령 방법</dt><dd>{methodLabel}</dd></div><div><dt>상품 금액</dt><dd>{money(totals.productSubtotal)}</dd></div>{welcomeDiscount > 0 && <div className="checkout-welcome-discount"><dt>신규 회원 첫 주문 할인</dt><dd>-{money(welcomeDiscount)}</dd></div>}<div><dt>배송비</dt><dd>{totals.shippingFee ? money(totals.shippingFee) : bootstrap.isVip && method === "shipping" ? <strong>무료 · VIP 혜택</strong> : method === "local_delivery" && totals.productSubtotal < bootstrap.settings.freeShippingThreshold ? <><del className="checkout-shipping-old">{money(bootstrap.settings.standardShippingFee)}</del> <strong>무료 · CASA 직접배송</strong></> : "무료"}</dd></div>{giftPurpose!=="personal"&&<div><dt>선물 포장비 ({boxCount}상자)</dt><dd>{giftFee?money(giftFee):"무료"}</dd></div>}{appliedCoupon&&<div><dt>{appliedCoupon.name}</dt><dd>-{money(appliedCoupon.amount)}</dd></div>}<div className="summary-total"><dt>총 결제금액</dt><dd>{money(totals.finalAmount)}</dd></div></dl>{method === "shipping" && <div className="shipping-progress"><div><span>{progress.qualified ? "✓ 무료배송 혜택이 적용되었습니다." : `${money(progress.remaining)} 더 담으면 무료배송`}</span><small>{Math.round(progress.percent)}%</small></div><i><span style={{ width: `${progress.percent}%` }} /></i></div>}<div className="checkout-policy-confirm">
  <label>
    <input type="checkbox" checked={policyAccepted} onChange={(event) => { setPolicyAccepted(event.target.checked); if (event.target.checked) setErrors((old) => ({ ...old, policy: "" })); }} />
    <span>주문 내용을 확인했으며 <Link href="/terms" target="_blank">이용약관</Link> 및 <Link href="/shipping-returns" target="_blank">배송·교환·환불 정책</Link>을 확인했습니다.</span>
  </label>
  <p><Link href="/privacy" target="_blank">개인정보처리방침 보기 ↗</Link></p>
  {errors.policy && <em>{errors.policy}</em>}
</div><fieldset className="checkout-payment-method"><legend>결제 방법</legend><label><input type="radio" name="shop-payment" checked={paymentMethod==="BANK_TRANSFER"} onChange={()=>setPaymentMethod("BANK_TRANSFER")}/> 계좌이체</label></fieldset><button type="submit" disabled={submitting || !cartReady || !bootstrapReady} aria-busy={submitting} className="button-primary purchase-button">{submitting ? "주문 접수 중…" : `${money(totals.finalAmount)} ${paymentMethod==="BANK_TRANSFER"?"계좌이체로 주문하기":"결제하기"}`}</button><p className="checkout-note">주문 완료 후 입금 계좌를 안내해 드려요.</p></aside>
    </form>{addressOpen && createPortal(<div className="postcode-modal" role="dialog" aria-modal="true" aria-label="주소 찾기" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}><div style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden" }}><header><strong>주소 찾기</strong><button type="button" onClick={() => setAddressOpen(false)}>닫기</button></header><div ref={postcodeRef} className="postcode-frame" style={{ width: "100%", minWidth: 0, overflow: "hidden" }} /></div></div>, document.body)}
  </main>;
}

