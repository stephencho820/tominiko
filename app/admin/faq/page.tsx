import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminClient } from "@/lib/supabase/admin";
import { readFaq } from "@/lib/faq-store";
import { FaqEditor } from "@/components/FaqEditor";

export default async function AdminFaqPage() {
  if (!(await getAdminClient())) redirect("/login?next=/admin/faq");
  const { items, error } = await readFaq();
  return <main className="admin-main">
    <div className="admin-page-heading"><div><h1>FAQ 관리</h1><p>질문과 답변을 등록하고 순서를 변경할 수 있습니다.</p></div><Link href="/faq" target="_blank" rel="noopener noreferrer" className="admin-secondary-button">공개 페이지 ↗</Link></div>
    {error ? <p role="alert">FAQ를 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.</p> : <FaqEditor initial={items} />}
  </main>;
}
