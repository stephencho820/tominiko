"use client";

import { useState } from "react";
import { FAQ_CATEGORIES, parseFaq, type FaqItem, type FaqCategory } from "@/lib/faq";

export function FaqEditor({ initial }: { initial: FaqItem[] }) {
  const [items, setItems] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [newIds, setNewIds] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const dirty = JSON.stringify(items) !== JSON.stringify(saved);
  function edit(id: string, patch: Partial<FaqItem>) {
    setItems(current => current.map(item => item.id === id ? { ...item, ...patch } : item));
    setMessage("");
  }
  function add() {
    const id = crypto.randomUUID();
    setNewIds(current => [...current, id]);
    setItems(current => [...current, { id, category: FAQ_CATEGORIES[0], question: "", answer: "" }]);
    setMessage("");
  }
  function move(index: number, direction: -1 | 1) {
    setItems(current => {
      let nextIndex = index + direction;
      while (nextIndex >= 0 && nextIndex < current.length && current[nextIndex].category !== current[index].category) nextIndex += direction;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
    setMessage("");
  }
  async function save() {
    const validated = parseFaq(items);
    if (!validated) { setFailed(true); setMessage("모든 질문과 답변을 입력해 주세요."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/faq", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(validated) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "저장하지 못했습니다.");
      const next = parseFaq(result.items);
      if (!next) throw new Error("저장 결과를 확인하지 못했습니다.");
      setItems(next); setSaved(next); setNewIds([]); setFailed(false); setMessage("저장했습니다. 홈페이지에 반영됩니다.");
    } catch (error) {
      setFailed(true); setMessage(error instanceof Error ? error.message : "저장하지 못했습니다.");
    } finally { setBusy(false); }
  }
  return <div className="grid gap-4">
    <div className="admin-panel flex flex-wrap items-center justify-between gap-3">
      <span>{items.length}개 질문 {dirty && <strong className="ml-2 text-amber-700">· 저장되지 않은 변경</strong>}</span>
      <div className="flex flex-wrap gap-2">
        <button className="admin-secondary-button" type="button" disabled={busy || items.length >= 100} onClick={add}>+ 질문 추가</button>
        <button className="admin-primary-button" type="button" disabled={busy || !dirty} onClick={save}>{busy ? "저장 중…" : "변경 저장"}</button>
      </div>
      {message && <p role={failed ? "alert" : "status"} className={"w-full text-sm " + (failed ? "text-red-700" : "text-green-700")}>{message}</p>}
    </div>
    {items.map((item, index) => <details key={item.id} open={newIds.includes(item.id) ? true : undefined} className="admin-panel">
      <summary className="cursor-pointer break-words text-sm font-semibold">{item.category} · {item.question || "새 질문"}</summary>
      <fieldset disabled={busy} className="mt-4 grid gap-3">
        <label className="grid gap-1 text-xs font-medium">분류<select value={item.category} onChange={e => edit(item.id, { category: e.target.value as FaqCategory })} className="rounded border border-slate-300 bg-white p-2 text-sm">
          {FAQ_CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select></label>
        <label className="grid gap-1 text-xs font-medium">질문<input value={item.question} maxLength={200} onChange={e => edit(item.id, { question: e.target.value })} className="rounded border border-slate-300 bg-white p-2 text-sm" /></label>
        <label className="grid gap-1 text-xs font-medium">답변<textarea value={item.answer} maxLength={3000} rows={4} onChange={e => edit(item.id, { answer: e.target.value })} className="rounded border border-slate-300 bg-white p-2 text-sm" /></label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="admin-secondary-button" disabled={!items.slice(0, index).some(row => row.category === item.category)} onClick={() => move(index, -1)}>↑ 위로</button>
          <button type="button" className="admin-secondary-button" disabled={!items.slice(index + 1).some(row => row.category === item.category)} onClick={() => move(index, 1)}>↓ 아래로</button>
          <button type="button" className="admin-secondary-button text-red-700" onClick={() => { if (window.confirm("이 질문을 삭제하시겠습니까? 저장한 후 반영됩니다.")) { setItems(current => current.filter(row => row.id !== item.id)); setMessage(""); } }}>삭제</button>
        </div>
      </fieldset>
    </details>)}
    {items.length > 0 && <div className="flex flex-wrap items-center justify-end gap-4">{message && <p role={failed ? "alert" : "status"} className={failed ? "text-red-700" : "text-green-700"}>{message}</p>}<button className="admin-primary-button" type="button" disabled={busy || !dirty} onClick={save}>{busy ? "저장 중…" : "변경 저장"}</button></div>}
  </div>;
}
