import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminClient } from "@/lib/supabase/admin";
import { parseFaq } from "@/lib/faq";

export async function PUT(request: Request) {
  const db = await getAdminClient();
  if (!db) return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 }); }
  const items = parseFaq(raw);
  if (!items) return NextResponse.json({ error: "질문, 답변 및 분류를 확인해 주세요." }, { status: 400 });
  const { error } = await db.from("page_settings").upsert({ slug: "faq", texts: { items }, updated_at: new Date().toISOString() }, { onConflict: "slug" });
  if (error) return NextResponse.json({ error: "저장하지 못했습니다. 다시 시도해 주세요." }, { status: 503 });
  revalidatePath("/faq");
  revalidatePath("/admin/faq");
  return NextResponse.json({ items });
}
