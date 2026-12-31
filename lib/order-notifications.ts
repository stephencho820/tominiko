import { instagramEmailFooter } from "@/lib/instagram";
import { shopCategory } from "@/lib/shop-tags";
import { grindLabel, COFFEE_BAG_SIZES } from "@/lib/product-contract";
import tls from "node:tls";
import { compositionLabel, SUBSCRIPTION_TASTE_NAMES } from "@/lib/subscription-plans";
import { createServiceClient } from "@/lib/supabase/service";
import { formatAdminOrderEmail, type OrderEmailData, type OrderEmailItem } from "@/lib/order-email-content";

type Reply = { code: number; message: string };
type Connection = {
  socket: tls.TLSSocket;
  read: () => Promise<Reply>;
  send: (command: string) => Promise<Reply>;
  close: () => void;
};

function connectGmail(): Promise<Connection> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host: "smtp.gmail.com", port: 465, servername: "smtp.gmail.com", rejectUnauthorized: true });
    socket.setTimeout(12000, () => socket.destroy(new Error("SMTP timeout")));
    let buffer = "";
    let pending: { resolve: (reply: Reply) => void; reject: (error: Error) => void } | null = null;
    let multiline = "";
    const queued: Reply[] = [];
    let fatal: Error | null = null;
    socket.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      let end: number;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        multiline += line + "\n";
        if (!/^\d{3} /.test(line)) continue;
        const reply = { code: Number(line.slice(0, 3)), message: multiline };
        multiline = "";
        if (pending) { const waiter = pending; pending = null; waiter.resolve(reply); }
        else queued.push(reply);
      }
    });
    socket.on("error", (error) => { fatal = error; if (pending) { const waiter = pending; pending = null; waiter.reject(error); } else reject(error); });
    socket.on("close", () => { if (pending) { const waiter = pending; pending = null; waiter.reject(fatal ?? new Error("SMTP connection closed")); } });
    socket.once("secureConnect", () => {
      const read = () => new Promise<Reply>((ok, fail) => {
        if (queued.length) return ok(queued.shift()!);
        if (fatal || socket.destroyed) return fail(fatal ?? new Error("SMTP connection unavailable"));
        if (pending) return fail(new Error("Concurrent SMTP read"));
        pending = { resolve: ok, reject: fail };
      });
      const send = (command: string) => {
        const reply = read();
        socket.write(command + "\r\n");
        return reply;
      };
      resolve({ socket, read, send, close: () => socket.end() });
    });
  });
}

async function expect(reply: Promise<Reply>, code: number) {
  const response = await reply;
  if (response.code !== code) throw new Error(`SMTP expected ${code}, got ${response.code}`);
}

export async function sendGmail(to: string[], subject: string, body: string, html?: string) {
  const username = process.env.GMAIL_SMTP_USER?.trim();
  const password = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (!username || !password) {
    console.warn("Gmail order notifications not configured (GMAIL_SMTP_USER / GMAIL_APP_PASSWORD)");
    return;
  }
  const conn = await connectGmail();
  try {
    await expect(conn.read(), 220);
    await expect(conn.send("EHLO casa-di-stefano.com"), 250);
    await expect(conn.send("AUTH PLAIN " + Buffer.from("\0" + username + "\0" + password).toString("base64")), 235);
    await expect(conn.send("MAIL FROM:<" + username + ">"), 250);
    const accepted: string[] = [];
    for (const address of to) {
      const reply = await conn.send("RCPT TO:<" + address + ">");
      if ([250, 251, 252].includes(reply.code)) accepted.push(address);
      else console.warn("Order email recipient rejected: SMTP", reply.code);
    }
    if (!accepted.length) throw new Error("All order email recipients rejected");
    await expect(conn.send("DATA"), 354);
    const part = (type: string, value: string) => [
      "Content-Type: text/" + type + "; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from(value.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "",
    ];
    const boundary = "casa_order_alternative";
    const message = [
      "From: CASA DI STEFANO <" + username + ">",
      "To: " + accepted.join(", "),
      "Subject: =?UTF-8?B?" + Buffer.from(subject, "utf8").toString("base64") + "?=",
      "MIME-Version: 1.0",
      ...(html ? [
        'Content-Type: multipart/alternative; boundary="' + boundary + '"', "",
        "--" + boundary, ...part("plain", body),
        "--" + boundary, ...part("html", html),
        "--" + boundary + "--",
      ] : part("plain", body)),
    ].join("\r\n");
    await expect(conn.send(message + "\r\n."), 250);
    console.info("Order email accepted by SMTP:", accepted.length, "of", to.length, "recipients");
    await conn.send("QUIT");
  } finally { conn.close(); }
}

/**
 * Sends a full order receipt to configured notification recipients only.
 * Reads the committed order and order_items with the server-side service client,
 * avoiding customer-controlled prices or an untrusted checkout payload.
 *
 * Best effort: notification failures must not undo a valid order.
 */
export async function notifyAdminsOfNewOrder(order: { id: string }) {
  if (!process.env.GMAIL_SMTP_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.warn("Admin order email disabled: configure Gmail SMTP environment variables.");
    return;
  }
  try {
    const supabase = createServiceClient();
    const [{ data: savedOrder, error: orderError }, { data: items, error: itemsError }] = await Promise.all([
      supabase.from("orders").select(
        "id,order_number,created_at,order_source,table_label,customer_name,email,phone," +
        "recipient_name,recipient_phone,delivery_method,shipping_zonecode,shipping_road_address," +
        "shipping_jibun_address,shipping_detail_address,shipping_building_name," +
        "shipping_memo_type,shipping_memo_text,postal_code,address,address_detail,delivery_message," +
        "product_subtotal,subtotal,discount_amount,shipping_fee,final_amount,total,gift_purpose,gift_label,gift_packaging_fee,gift_box_count,gift_packaging_note," +
        "payment_status,payment_method,order_status"
      ).eq("id", order.id).single(),
      supabase.from("order_items").select(
        "product_name,weight,grind,selected_option,item_kind,quantity,unit_price,subtotal"
      ).eq("order_id", order.id),
    ]);
    // Never send a misleading order notification with a missing product list.
    if (orderError || itemsError || !savedOrder || !items?.length) {
      throw new Error("Could not load complete order details for admin email");
    }

    const { data: configuredRecipients, error: recipientError } = await supabase
      .from("order_notification_recipients").select("email");
    if (recipientError) throw new Error("Could not load order notification recipients");
    const recipients = [...new Set(
      (configuredRecipients ?? []).map((row) => String(row.email).trim().toLowerCase())
        .filter((email) => /^[A-Za-z0-9._%+!-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email))
    )];
    if (!recipients.length) { console.warn("No admin email recipients configured"); return; }

    const site = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://tominiko-tominiko.vercel.app";
    const mail = formatAdminOrderEmail(
      savedOrder as unknown as OrderEmailData,
      items as unknown as OrderEmailItem[],
      site + "/admin/orders/" + encodeURIComponent(order.id),
    );
    await sendGmail(recipients, mail.subject, mail.text);
  } catch (error) {
    // Avoid logging order contents or customer PII from a failed notification.
    console.error("Admin Gmail notification failed:", error instanceof Error ? error.message : "Unknown error");
  }
}

/** Notify the existing admin mailing list only after a subscription request is saved. */
export async function notifyAdminsOfNewSubscription(subscriptionId: string) {
  if (!process.env.GMAIL_SMTP_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.warn("Subscription email disabled: Gmail SMTP is not configured.");
    return;
  }
  try {
    const supabase = createServiceClient();
    const { data: saved, error } = await supabase.from("coffee_subscriptions")
      .select("id,user_id,coffee_preference,frequency_weeks,weight_grams,status,created_at")
      .eq("id", subscriptionId).single();
    if (error || !saved) throw new Error("Could not load subscription request");
    const [{ data: profile }, { data: auth }, { data: configuredRecipients, error: recipientError }] = await Promise.all([
      supabase.from("profiles").select("name,email,phone").eq("id", saved.user_id).maybeSingle(),
      supabase.auth.admin.getUserById(saved.user_id),
      supabase.from("order_notification_recipients").select("email"),
    ]);
    if (recipientError) throw new Error("Could not load notification recipients");
    const recipients = [...new Set((configuredRecipients ?? [])
      .map(row => String(row.email).trim().toLowerCase())
      .filter(email => /^[A-Za-z0-9._%+!-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)))];
    if (!recipients.length) { console.warn("No subscription email recipients configured"); return; }
    const site = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://tominiko.vercel.app";
    const date = new Date(saved.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
    const body = [
      "Zero Degrees Club 신규 구독 신청",
      "",
      "이름: " + (profile?.name || "미등록"),
      "이메일: " + (auth?.user?.email || profile?.email || "미등록"),
      "전화번호: " + (profile?.phone || "미등록"),
      "",
      "취향: " + (SUBSCRIPTION_TASTE_NAMES[saved.coffee_preference] || saved.coffee_preference),
      "원두: " + compositionLabel(saved.weight_grams) + " (총 " + saved.weight_grams + "g)",
      "배송 주기: " + saved.frequency_weeks + "주마다",
      "신청 일시: " + date,
      "신청 ID: " + saved.id,
      "",
      "사전 신청이며 아직 결제되지 않았습니다.",
      "관리자: " + site + "/admin/subscriptions",
    ].join("\n");
    await sendGmail(recipients, "[Zero Degrees Club] 신규 구독 신청", body);
  } catch (error) {
    console.error("Admin subscription notification failed:", error instanceof Error ? error.message : "Unknown error");
  }
}

export async function notifyCustomerOfOrder(id: string) {
  if (!process.env.GMAIL_SMTP_USER || !process.env.GMAIL_APP_PASSWORD) return;
  try {
    const db = createServiceClient();
    const { data: order, error } = await db.from("orders")
      .select("email,customer_name,gift_purpose,gift_box_count,shipping_fee,discount_amount,gift_packaging_fee,order_number,order_source,delivery_method,payment_status,payment_method,order_status,final_amount")
      .eq("id", id).single();
    if (error || !order) throw new Error();
    const email = order.email?.trim();
    if (!email || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email) ||
        order.order_source === "tasting_room" || order.order_status === "cancelled") return;
    const pending = order.payment_status === "pending" && order.payment_method === "BANK_TRANSFER";
    if (!pending && order.payment_status !== "paid") return;
    const { data: rows, error: itemError } = await db.from("order_items")
      .select("product_id,product_name,weight,grind,quantity,subtotal,selected_option").eq("order_id", id);
    if (itemError || !rows?.length) throw new Error();
    const items = rows as Array<{ product_id: string | null } & Pick<OrderEmailItem, "product_name" | "weight" | "grind" | "quantity" | "subtotal" | "selected_option">>;
    type CatalogItem = Parameters<typeof shopCategory>[0] & { id: string };
    const ids = [...new Set(items.flatMap(item => item.product_id ? [item.product_id] : []))];
    const catalog = new Map<string, CatalogItem>();
    if (ids.length) {
      const { data, error: catalogError } = await db.from("products")
        .select("id,product_format,discovery_tags").in("id", ids);
      if (catalogError) console.warn("Order letter using saved item options");
      for (const product of (data ?? []) as CatalogItem[]) catalog.set(product.id, product);
    }
    const categories = new Set<ReturnType<typeof shopCategory> | "unknown">();
    for (const item of items) {
      const product = catalog.get(item.product_id ?? "");
      if (item.product_name?.trim() === "Coffee Letter Set") {
        categories.add("beans");
        categories.add("coffee_bag");
      } else if (product?.product_format) categories.add(shopCategory(product));
      else if (/^(150|400)g$/i.test(item.weight ?? "")) categories.add("beans");
      else if (COFFEE_BAG_SIZES.some(size => size === item.weight)) categories.add("coffee_bag");
      else categories.add("unknown");
    }
    const beans = categories.has("beans");
    const mixed = categories.size > 1;
    const pickup = order.delivery_method === "pickup";
    const promiseText = beans
      ? mixed
        ? "원두는 갓 볶고, 함께 주문하신 상품도 하나하나 정성껏 포장해 " + (pickup ? "픽업하실 수 있도록 준비하겠습니다." : "바로 보내드리겠습니다.")
        : (pickup ? "원두는 갓 볶아 픽업하실 수 있도록 준비하겠습니다." : "주문하신 원두는 갓 볶아 바로 포장해 보내드리겠습니다.")
      : (pickup ? "픽업하실 수 있도록 정성껏 준비하겠습니다." : "주문하신 상품은 정성껏 포장해 보내드리겠습니다.");
    const escapeHtml = (v: unknown) => String(v ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
    const won = (v: number | null) => v == null ? "" : Number(v).toLocaleString("ko-KR") + "원";
    const gift = ["gift", "season"].includes(order.gift_purpose ?? "");
    const delivery = order.delivery_method === "local_delivery" ? "직접 배송" : pickup ? "매장 픽업" : "택배 배송";
    const greeting = "Casa di Stefano와 함께해 주셔서 감사합니다.";
    function message(): [string, string] {
      if (mixed && beans) return [
        "저희 원두와 함께 커피 한 잔의 즐거움을 더해 줄 것들을 골라 주셔서 감사합니다.",
        "상자를 여는 순간부터 첫 잔을 마실 때까지, 커피 향과 함께 작은 행복이 이어지기를 바랍니다.",
      ];
      if (mixed) return [
        "Casa di Stefano에서 마음에 드는 것들을 골라 주셔서 감사합니다.",
        "문득 ‘참 잘 골랐다’ 싶을 때의 작은 행복을 오래 누리시길 바랍니다.",
      ];
      if (beans) return [
        "저희 커피를 선택해 주셔서 감사합니다. 원두를 볶을 때면 이 커피를 처음 내리실 아침을 떠올립니다.",
        "커피 향이 방 안에 가득 퍼지는 그 잠깐이 하루의 작은 행복이 되기를 바랍니다.",
      ];
      if (categories.has("coffee_bag")) return [
        "저희 커피백을 선택해 주셔서 감사합니다. 익숙한 책상 앞에서도, 낯선 여행지에서도 좋아하는 커피를 즐기실 수 있도록 한 잔씩 담았습니다.",
        "어디에 계시든 커피가 우러나는 몇 분만큼은 온전히 나를 위한 행복한 시간이 되기를 바랍니다.",
      ];
      if (categories.has("accessories")) return [
        "커피를 내릴 때 곁에 둘 도구를 골라 주셔서 감사합니다.",
        "입맛에 꼭 맞는 한 잔을 직접 내리는 행복을 오래 누리시길 바랍니다.",
      ];
      if (categories.has("merchandise")) return [greeting,
        "한 잔의 커피에서 시작된 저희 이야기가 일상에 작은 행복을 더해 주기를 바랍니다."];
      return [greeting, "기분 좋은 하루 보내세요."];
    }
    const [opening, closing] = message();
    const letter = [
      order.customer_name?.trim() ? order.customer_name.trim() + "님께" : "고객님께",
      opening, promiseText, closing,
    ];
    const lines = items.map(item => [
      [item.product_name, item.weight, item.selected_option, grindLabel(item.grind), item.quantity + "개"].filter(Boolean).join(" · "),
      won(item.subtotal),
    ]);
    const details = [
      ...lines,
      ["수령 방법", delivery],
      ["선물 포장", gift ? "신청 · " + (order.gift_box_count ?? 1) + "상자" : order.gift_purpose === "personal" ? "미신청" : "미확인"],
      ...(order.gift_packaging_fee ? [["포장비", won(order.gift_packaging_fee)]] : []),
      ...(order.shipping_fee ? [["배송비", won(order.shipping_fee)]] : []),
      ...(order.discount_amount ? [["할인", "−" + won(order.discount_amount)]] : []),
      [pending ? "입금 예정 금액" : "결제 금액", won(order.final_amount)],
    ];
    const chat = "https://pf.kakao.com/_ugxkvX/chat";
    const body = [...letter, "With gratitude, Stefano", "주문번호 " + order.order_number,
      ...details.map(row => row.join("  ")), "카카오톡 문의 " + chat, "Casa di Stefano · Zero Degrees Roasters"];
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#eeece4;color:#36392e">
<div style="display:none;max-height:0;overflow:hidden">주문이 접수되었습니다. 주문 내역과 수령 방법을 확인해 주세요.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#fffcf4" style="max-width:570px;border-top:4px solid #596348">
<tr><td align="center" style="padding:24px 12px 0;color:#525e42;font:italic 30px Georgia,serif">
❧<br>Casa di Stefano<div style="font:10px Arial,sans-serif;letter-spacing:3px;margin-top:7px">ZERO DEGREES ROASTERS</div></td></tr>
<tr><td style="padding:30px 7%;font:16px/1.95 Georgia,'AppleMyungjo',Batang,serif;word-break:keep-all;overflow-wrap:anywhere">
<div style="text-align:center;font:italic 21px Georgia,serif;color:#897454;margin-bottom:32px">A little letter for you.</div>
${letter.map(line => '<p style="margin:0 0 15px">' + escapeHtml(line) + '</p>').join("")}
<div style="text-align:right;color:#596348;font:italic 14px Georgia,serif">With gratitude,<br><span style="font:italic 30px 'Snell Roundhand','Brush Script MT',Georgia,serif">Stefano</span></div>
<div style="border-top:1px solid #d8d3c3;padding-top:22px;margin-top:27px;font:22px Georgia,serif">Your Order</div>
<div style="font:12px Arial,sans-serif;color:#716d60;margin:8px 0 16px">주문번호 ${escapeHtml(order.order_number)}</div>
<table width="100%" cellspacing="0" cellpadding="0" style="font:14px/1.6 Arial,sans-serif;color:#36392e">
${details.map(([key,value],i) => {
  const style = i === details.length - 1 ? "border-top:1px solid #c4c5b3;font-weight:bold;padding:14px 0" : "padding:7px 0";
  return '<tr><td style="' + style + '">' + escapeHtml(key) + '</td><td align="right" style="' + style + ';padding-left:10px;white-space:nowrap">' + escapeHtml(value) + '</td></tr>';
}).join("")}</table>
<div style="text-align:center;margin:22px 0 6px"><a href="${chat}" style="display:inline-block;background:#535f42;color:#fffdf6;text-decoration:none;padding:14px 30px;border-radius:4px;font:14px Arial,sans-serif">카카오톡으로 문의하기</a></div>
${instagramEmailFooter}</td></tr></table></td></tr></table></body></html>`;
    await sendGmail([email], "[Casa di Stefano] 주문이 접수되었습니다", body.join("\n\n"), html);
  } catch {
    console.error("Customer order email failed");
  }
}
