"use client";
import { useEffect,useState } from "react";
import { unsubscribe } from "./actions";
export default function Unsubscribe() {
  const [key,setKey]=useState("");
  const [status,setStatus]=useState("");
  useEffect(()=>setKey(location.hash.slice(1)),[]);
  const [topic,token]=key.split("/");
  const name=topic==="letter"?"스테파노의 편지":"쿠폰 및 특별한 혜택";
  async function stop(){
    setStatus("busy");
    try { setStatus(await unsubscribe(token,topic)?"done":"error"); } catch { setStatus("error"); }
  }
  return <main className="mx-auto max-w-lg px-6 py-24 text-center">
    <h1 className="mb-6 text-xl">Casa di Stefano</h1>
    {!token ? <p>메일 하단의 수신 거부 링크를 확인해 주세요.</p> : status==="done" ?
      <p role="status">{name} 수신 거부가 처리되었습니다.</p> : <>
      <p>{name} 이메일만 중단합니다. 다른 소식과 주문 안내는 그대로 유지됩니다.</p>
      <button disabled={status==="busy"} onClick={stop} className="button-primary mt-6 p-4">무료 수신 거부</button>
      {status==="error" && <p role="alert">처리하지 못했습니다. 다시 시도해 주세요.</p>}</>}
  </main>;
}