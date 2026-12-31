import { grindLabel } from "@/lib/product-contract";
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

async function sendGmail(to: string[], subject: string, body: string) {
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
    const safeBody = body.replace(/\r?\n/g, "\r\n").replace(/(^|\r\n)\./g, "$1..");
    const message = [
      "From: CASA DI STEFANO <" + username + ">",
      "To: " + accepted.join(", "),
      "Subject: =?UTF-8?B?" + Buffer.from(subject, "utf8").toString("base64") + "?=",
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from(safeBody, "utf8").toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd(),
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
      .select("email,order_number,order_source,delivery_method,payment_status,payment_method,order_status,final_amount")
      .eq("id", id).single();
    if (error || !order) throw new Error();
    const email = order.email?.trim();
    if (!email || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email) ||
        order.order_source === "tasting_room" || order.order_status === "cancelled") return;
    const pending = order.payment_status === "pending" && order.payment_method === "BANK_TRANSFER";
    if (!pending && order.payment_status !== "paid") return;
    const { data: rows, error: itemError } = await db.from("order_items")
      .select("product_name,weight,grind,quantity").eq("order_id", id);
    if (itemError || !rows?.length) throw new Error();
    const items = rows as Pick<OrderEmailItem, "product_name" | "weight" | "grind" | "quantity">[];
    const beans = items.some(item => /^(150|400)g$/i.test(item.weight ?? ""));
    const pickup = order.delivery_method === "pickup";
    const promiseText = beans
      ? (pickup ? "원두는 갓 볶아 픽업하실 수 있도록 준비하겠습니다." : "주문하신 원두는 갓 볶아 바로 포장해 보내드리겠습니다.")
      : (pickup ? "픽업하실 수 있도록 정성껏 준비하겠습니다." : "주문하신 상품은 정성껏 포장해 보내드리겠습니다.");
    const body = [
      "안녕하세요. Casa di Stefano입니다.", "소중한 주문 감사합니다.", "",
      pending ? "입금 확인 후 " + promiseText : promiseText, "",
      "주문번호 " + order.order_number,
      ...items.map(item => [item.product_name, item.weight, grindLabel(item.grind), item.quantity + "개"].filter(Boolean).join(" · ")),
      ...(order.final_amount != null ? [(pending ? "입금 예정 금액 " : "결제 금액 ") + Number(order.final_amount).toLocaleString("ko-KR") + "원"] : []),
      "", "주문에 관한 문의나 요청 사항은 카카오톡으로 편하게 남겨주세요.",
      "https://pf.kakao.com/_ugxkvX/chat", "", "Casa di Stefano", "Zero Degrees Roasters",
    ];
    await sendGmail([email], "[Casa di Stefano] 주문이 접수되었습니다", body.join("\n"));
  } catch {
    console.error("Customer order email failed");
  }
}
