import { COFFEE_BAG_SIZES, isCoffeeBagFlavor, isSize, normalizeGrind, validVariantId } from "@/lib/product-contract";
import { hasMemberFreeShipping } from "@/lib/membership";
import { getMemberStatus } from "@/lib/member-status";
import { after, NextResponse } from "next/server";
import { hashAccessToken } from "@/lib/order-access";
import { notifyAdminsOfNewOrder, notifyCustomerOfOrder } from "@/lib/order-notifications";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

type OrderItemInput = { product?: { id?: unknown }; variantId?: unknown; weight?: unknown; grind?: unknown; coffeeBagFlavor?: unknown; quantity?: unknown };
type OrderInput = {
  customerName?: unknown; email?: unknown; phone?: unknown; fulfillmentType?: unknown;
  zonecode?: unknown; roadAddress?: unknown; jibunAddress?: unknown; detailAddress?: unknown; buildingName?: unknown; bname?: unknown;
  memoType?: unknown; memoText?: unknown;
  items?: unknown; idempotencyKey?: unknown; accessToken?: unknown; paymentMethod?: unknown; couponCode?: unknown; expectedAmount?: unknown; giftPurpose?: unknown; expectedGiftFee?: unknown; giftBoxCount?: unknown; giftPackagingNote?: unknown;
};

const text = (value: unknown, maxLength = 500) => typeof value === "string" ? value.trim().slice(0, maxLength) : "";
const within = (value: unknown, maxLength: number) => typeof value !== "string" || value.trim().length <= maxLength;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let body: OrderInput;
  try { body = await request.json() as OrderInput; }
  catch { return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 }); }

  if (body.paymentMethod !== "BANK_TRANSFER") return NextResponse.json({ error: "현재 계좌이체만 이용할 수 있습니다." }, { status: 400 });
  const manual = true;
  const giftPurpose = body.giftPurpose ?? "personal";
  const expectedGiftFee = body.expectedGiftFee ?? 0;
  const giftBoxCount = body.giftBoxCount ?? (giftPurpose==="personal"?0:1);
  const giftPackagingNote = body.giftPackagingNote ?? "";
  if (typeof giftPurpose !== "string" || !["personal","gift","season"].includes(giftPurpose) || typeof expectedGiftFee !== "number" || !Number.isSafeInteger(expectedGiftFee) || expectedGiftFee < 0 || expectedGiftFee > 40000000 || typeof giftBoxCount!=="number" || !Number.isSafeInteger(giftBoxCount) || giftBoxCount<0 || giftBoxCount>400 || typeof giftPackagingNote!=="string" || giftPackagingNote.trim().length>500) return NextResponse.json({error:"선물 포장 옵션을 확인해 주세요."},{status:400});
  const items = Array.isArray(body.items) ? body.items as OrderItemInput[] : [];
  const fulfillmentType = text(body.fulfillmentType);
  const email = text(body.email, 254).toLowerCase();
  const idempotencyKey = text(body.idempotencyKey);
  const accessToken = text(body.accessToken);
  const invalidItem = items.some((item) => !item || typeof item !== "object" || !uuidPattern.test(text(item.product?.id)) || !isSize(text(item.weight)) || !validVariantId(item.variantId) ||
    !normalizeGrind(item.grind) || !Number.isInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 20);
  const quantities = new Map<string, number>();
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const productId = text(item.product?.id);
    quantities.set(productId + "::" + text(item.variantId), (quantities.get(productId + "::" + text(item.variantId)) ?? 0) + Number(item.quantity));
  }

  if (items.some((item) => item && COFFEE_BAG_SIZES.some((size) => size === item.weight) && !isCoffeeBagFlavor(item.coffeeBagFlavor))) {
    return NextResponse.json({ error: "커피백 맛을 선택해 주세요." }, { status: 400 });
  }

  if (!text(body.customerName, 100) || (email && !/^\S+@\S+\.\S+$/.test(email)) || !/^01[016789]-?\d{3,4}-?\d{4}$/.test(text(body.phone, 30)) ||
      !["shipping", "local_delivery", "pickup"].includes(fulfillmentType) || !items.length || items.length > 20 || invalidItem ||
      [...quantities.values()].some((quantity) => quantity > 20) || !uuidPattern.test(idempotencyKey) ||
      accessToken.length < 32 || accessToken.length > 256 || !within(body.customerName, 100) || !within(body.email, 254) ||
      !within(body.phone, 30) || !within(body.zonecode, 20) || !within(body.roadAddress, 300) || !within(body.jibunAddress, 300) ||
      !within(body.detailAddress, 300) || !within(body.memoText, 500)) {
    return NextResponse.json({ error: "주문 정보를 다시 확인해 주세요." }, { status: 400 });
  }
  if (fulfillmentType !== "pickup" && (!text(body.zonecode) || !text(body.roadAddress) || !text(body.detailAddress))) {
    return NextResponse.json({ error: "배송 주소를 입력해 주세요." }, { status: 400 });
  }
  if (!hasSupabaseEnv || !process.env.SUPABASE_SERVICE_ROLE_KEY || (!manual && !process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY)) {
    return NextResponse.json({ error: "결제 환경이 아직 설정되지 않았습니다." }, { status: 503 });
  }

  const sessionClient = await createClient();
  const { data: authData } = await sessionClient.auth.getUser();
  const supabase = createServiceClient();
  const guestTokenHash = hashAccessToken(accessToken);
  const { data, error } = await supabase.rpc("create_pending_order_with_gift_boxes", {
    p_gift_box_count: giftBoxCount, p_gift_packaging_note: giftPackagingNote.trim(),
    p_gift_purpose: giftPurpose, p_expected_gift_fee: expectedGiftFee,
    p_client_reference: idempotencyKey,
    p_guest_token_hash: guestTokenHash,
    p_customer_name: text(body.customerName, 100), p_email: email, p_phone: text(body.phone, 30),
    p_delivery_method: fulfillmentType, p_zonecode: text(body.zonecode, 20) || null,
    p_road_address: text(body.roadAddress, 300) || null, p_jibun_address: text(body.jibunAddress, 300) || null,
    p_detail_address: text(body.detailAddress, 300) || null, p_building_name: text(body.buildingName, 200) || null,
    p_bname: text(body.bname, 100) || null, p_memo_type: fulfillmentType === "pickup" ? null : text(body.memoType, 100) || null, p_memo_text: fulfillmentType === "pickup" ? null : text(body.memoText, 500) || null,
    p_items: items.map((item) => ({ product_id: text(item.product?.id), variant_id: text(item.variantId), weight: text(item.weight), grind: normalizeGrind(item.grind), coffee_bag_flavor: isCoffeeBagFlavor(item.coffeeBagFlavor) ? item.coffeeBagFlavor : undefined, quantity: Number(item.quantity) })),
  });

  if (error || !data?.[0]) {
    if (error?.message.includes("gift_box_invalid")) return NextResponse.json({error:"선물 상자 수와 포장 요청 사항을 확인해 주세요."},{status:400});
    if (error?.message.includes("gift_")) return NextResponse.json({error:"선물 포장비 또는 시즌 주문 기간이 변경되었습니다. 결제 화면을 새로고침해 주세요."},{status:409});
    const unavailable = error?.message.includes("unavailable") || error?.message.includes("stock");
    return NextResponse.json({ error: unavailable ? "품절되었거나 구매할 수 없는 상품이 있습니다." : "주문을 만들지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: unavailable ? 409 : 400 });
  }
  const order = data[0];
  // An idempotent replay needs the original token. A different token cannot read the order.
  if (order.token_matches === false) return NextResponse.json({ error: "이미 처리된 주문 요청입니다. 결제 화면을 새로 열어 주세요." }, { status: 409 });

  // Associate an authenticated checkout with the signed-in account. The guest
  // token remains the payment-recovery credential for both guest and user checkouts.
  if (authData.user?.id) {
    const { error: ownerError } = await supabase
      .from("orders")
      .update({ user_id: authData.user.id })
      .eq("id", order.order_id)
      .eq("guest_access_token_hash", guestTokenHash)
      .is("user_id", null);
    if (ownerError) {
      return NextResponse.json({ error: "주문 계정을 연결하지 못했습니다. 다시 시도해 주세요." }, { status: 503 });
    }
  }

  // Server-verified VIP membership: never trust a client-supplied discount.
  let finalTotal = Number(order.total);
  if (authData.user?.id && fulfillmentType === "shipping") {
    let tier;
    try { tier = (await getMemberStatus(authData.user.id)).tier; }
    catch { return NextResponse.json({ error: "멤버십 배송 혜택을 확인하지 못했습니다. 다시 시도해 주세요." }, { status: 503 }); }
    if (hasMemberFreeShipping(tier)) {
      const { data: currentOrder, error: readError } = await supabase.from("orders")
        .select("shipping_fee,total,payment_status").eq("id", order.order_id).eq("user_id", authData.user.id)
        .eq("guest_access_token_hash", guestTokenHash).maybeSingle();
      if (readError || !currentOrder || currentOrder.payment_status !== "pending")
        return NextResponse.json({ error: "VIP 배송 혜택을 확인하지 못했습니다." }, { status: 503 });
      const vipTotal = Number(currentOrder.total) - Number(currentOrder.shipping_fee);
      const { data: adjusted, error: adjustError } = await supabase.from("orders")
        .update({ shipping_fee: 0, total: vipTotal, final_amount: vipTotal })
        .eq("id", order.order_id).eq("user_id", authData.user.id)
        .eq("guest_access_token_hash", guestTokenHash).eq("payment_status", "pending")
        .select("total").maybeSingle();
      if (adjustError || !adjusted) return NextResponse.json({ error: "VIP 무료배송 적용에 실패했습니다. 다시 시도해 주세요." }, { status: 503 });
      finalTotal = Number(adjusted.total);
    }
  }

  // Atomic server-side welcome discount. Never accept a client-selected amount.
  if (authData.user?.id) {
    const { data: welcome, error: welcomeError } = await supabase.rpc("apply_welcome_discount", {
      p_order_id: order.order_id,
      p_user_id: authData.user.id,
      p_guest_token_hash: guestTokenHash,
    });
    if (welcomeError || !welcome?.[0]) {
      return NextResponse.json({ error: "신규 회원 할인 혜택을 확인하지 못했습니다. 다시 시도해 주세요." }, { status: 503 });
    }
    finalTotal = Number(welcome[0].final_total);
  }

  const couponCode = text(body.couponCode,40).toUpperCase();
  if (couponCode) {
    if (!/^[A-Z0-9_-]{3,40}$/.test(couponCode)) return NextResponse.json({error:"쿠폰 코드를 확인해 주세요."},{status:400});
    const {data: discounted,error: couponError}=await supabase.rpc("apply_season_coupon",{p_order_id:order.order_id,p_token:guestTokenHash,p_code:couponCode});
    if(couponError || discounted===null) return NextResponse.json({error:"쿠폰을 적용할 수 없습니다. 쿠폰 조건과 사용 한도를 확인해 주세요."},{status:409});
    finalTotal=Number(discounted);
    if(finalTotal!==body.expectedAmount) return NextResponse.json({error:"최종 금액이 변경되었습니다. 쿠폰을 다시 확인해 주세요."},{status:409});
  }
  let newlyRegisteredBankOrder = false;
  if(manual){
    const {data:bank}=await supabase.from("manual_transfer_settings").select("id").eq("id",true).maybeSingle();
    if(!bank)return NextResponse.json({error:"계좌이체가 아직 준비되지 않았습니다."},{status:503});
    const {data:marked,error:markError}=await supabase.from("orders").update({payment_method:"BANK_TRANSFER"}).eq("id",order.order_id).eq("guest_access_token_hash",guestTokenHash).eq("payment_status","pending").is("payment_method",null).select("id");
    newlyRegisteredBankOrder = !markError && Boolean(marked?.length);
    if(markError||!marked?.length){const {data:existing}=await supabase.from("orders").select("payment_method").eq("id",order.order_id).maybeSingle();if(existing?.payment_method!=="BANK_TRANSFER")return NextResponse.json({error:"계좌이체 주문을 등록하지 못했습니다."},{status:409});}
  }
  if (newlyRegisteredBankOrder) {
    after(() => notifyCustomerOfOrder(String(order.order_id)));
    await notifyAdminsOfNewOrder({ id: String(order.order_id) });
  }
  return NextResponse.json({
    orderId: order.order_id, orderNumber: order.order_number, amount: finalTotal,
    orderName: order.order_name, accessToken, clientKey: process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY,
  });
}
