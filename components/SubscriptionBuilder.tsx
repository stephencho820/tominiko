"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { ArrowLeft, ArrowRight, Check, X, Coffee, Sparkles, Leaf, Moon } from "lucide-react";
import { bagWeight, compositionForWeight, compositionLabel, MAX_SUBSCRIPTION_BAGS } from "@/lib/subscription-plans";
import { requestSubscription } from "@/app/subscription/actions";

const tastes = [
  { value: "roaster_choice", title: "로스터 추천", detail: "매번 새로운 커피를 발견하는 즐거움", icon: Sparkles },
  { value: "blend", title: "고소하고 편안한", detail: "견과류와 초콜릿의 부드러운 여운", icon: Coffee },
  { value: "single_origin", title: "화사하고 산뜻한", detail: "과일과 꽃향이 느껴지는 한 잔", icon: Leaf },
  { value: "decaf", title: "디카페인", detail: "카페인을 줄여 편안하게 즐기는 커피", icon: Moon },
] as const;

const routines = [
  { value: "occasional", title: "주 1~2잔", detail: "가끔 여유롭게 즐겨요", weekly: 1.5, weight: 150, frequency: 4 },
  { value: "alternate", title: "이틀에 한 잔", detail: "하루 걸러 한 잔씩", weekly: 3.5, weight: 150, frequency: 2 },
  { value: "daily", title: "하루 한 잔", detail: "매일 한 잔이 일상이에요", weekly: 7, weight: 550, frequency: 4 },
  { value: "multiple", title: "하루 두 잔 이상", detail: "하루에도 여러 번 즐겨요", weekly: 14, weight: 550, frequency: 2 },
] as const;
const stages = ["taste", "routine", "plan", "review"] as const;
const labels = ["커피 취향", "하루 커피 소비량", "추천 구독 구성", "신청 확인"];
const headlines = ["어떤 커피를 좋아하세요?", "보통 커피를 얼마나 마시나요?", "당신에게 맞는 구독 구성이에요.", "나만의 커피 루틴이 완성됐어요."];

function planHint(weight: number, frequency: number, weekly: number, minimum: boolean) {
  const need = weekly * frequency * 20;
  const difference = weight - need;
  const cups = weight / 20;
  const supply = Number.isInteger(cups) ? cups + "잔" : "약 " + Math.floor(cups) + "~" + Math.ceil(cups) + "잔";
  const balance = difference < 0
    ? (minimum ? "최소 " : "약 ") + Math.abs(difference) + "g 부족"
    : difference === 0 ? "소비량에 딱 맞아요" : "약 " + difference + "g 여유";
  return supply + " 분량 · " + balance;
}
type Stage = (typeof stages)[number];
type Screen = Stage | "intro" | "history" | "complete";
export type SubscriptionRequest = { id: string; coffee_preference: string; frequency_weeks: number; weight_grams: number; status: string; created_at: string };

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button className="club-flow-primary" type="submit" disabled={pending}>{pending ? "신청 접수 중…" : "이 구성으로 신청하기"}<ArrowRight size={18} aria-hidden="true" /></button>;
}

export function SubscriptionBuilder({ requests, historyError }: { requests: SubscriptionRequest[]; historyError: boolean }) {
  const params = useSearchParams();
  const taste = tastes.find(item => item.value === params.get("taste"));
  const routine = routines.find(item => item.value === params.get("cups"));
  const rawWeight = Number(params.get("weight"));
  const weight = compositionForWeight(rawWeight) ? rawWeight : null;
  const rawFrequency = Number(params.get("frequency"));
  const frequency = [2, 4].includes(rawFrequency) ? rawFrequency : null;
  const requestedStep = params.get("step");
  const error = params.get("error");
  const latest = requests[0];
  let screen: Screen = "intro";
  if (params.get("requested") === "1" && latest) screen = "complete";
  else if (requestedStep === "history" || params.get("requested") === "1") screen = "history";
  else if (requestedStep === "taste") screen = "taste";
  else if (requestedStep === "routine" || requestedStep === "plan" || requestedStep === "amount" || requestedStep === "frequency" || requestedStep === "review" || error) {
    const wantsReview = requestedStep === "review" || error === "save";
    screen = !taste ? "taste" : requestedStep === "routine" || !routine ? "routine" : !wantsReview || !weight || !frequency ? "plan" : "review";
  }
  const index = stages.findIndex(stage => stage === screen);
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef<Screen>(screen);
  useEffect(() => {
    if (previous.current !== screen) {
      window.scrollTo({ top: 0, behavior: "instant" });
      heading.current?.focus({ preventScroll: true });
      previous.current = screen;
    }
  }, [screen]);

  function url(next: Screen, changes: Record<string, string> = {}, fresh = false) {
    const query = new URLSearchParams();
    if (next !== "intro") query.set("step", next);
    if (!fresh) {
      if (taste) query.set("taste", taste.value);
      if (routine) query.set("cups", routine.value);
      if (weight) query.set("weight", String(weight));
      if (frequency) query.set("frequency", String(frequency));
    }
    for (const [key, value] of Object.entries(changes)) query.set(key, value);
    return "/subscription" + (query.size ? "?" + query.toString() : "");
  }

  function navigate(next: Screen, changes: Record<string, string> = {}, replace = false, fresh = false) {
    const href = url(next, changes, fresh);
    if (replace) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
  }

  const canContinue = screen === "taste" ? !!taste : screen === "routine" ? !!routine : screen === "plan" ? !!routine : false;
  const bags = compositionForWeight(weight ?? routine?.weight ?? 150) ?? { small: 1, large: 0 };
  const selectedFrequency = frequency ?? routine?.frequency ?? 2;
  function updateBag(kind: "small" | "large", delta: number) {
    const next = { ...bags, [kind]: bags[kind] + delta };
    const total = next.small + next.large;
    if (next[kind] < 0 || total < 1 || total > MAX_SUBSCRIPTION_BAGS) return;
    navigate("plan", { weight: String(bagWeight(next)), frequency: String(selectedFrequency) }, true);
  }
  function nextStep() {
    if (screen === "routine" && routine) {
      navigate("plan", { weight: String(weight ?? routine.weight), frequency: String(frequency ?? routine.frequency) });
    } else if (screen === "plan") {
      navigate("review", { weight: String(bagWeight(bags)), frequency: String(selectedFrequency) });
    } else if (index >= 0 && index < 3) navigate(stages[index + 1]);
  }
  const title = index >= 0 ? headlines[index] : screen === "history" ? "내 구독 신청 내역" : screen === "complete" ? "신청이 접수되었어요." : "매일의 커피, 나만의 리듬으로.";
  const back = screen === "history" || screen === "complete" || index === 0 ? "intro" : index > 0 ? stages[index - 1] : null;

  return <main className="club-flow">
    <header className="club-flow-header">
      {back ? <button type="button" className="club-flow-icon" aria-label="이전 화면" onClick={() => navigate(back)}><ArrowLeft size={21} /></button> : <Link href="/shop" className="club-flow-icon" aria-label="숍으로 돌아가기"><ArrowLeft size={21} /></Link>}
      <Link href="/subscription" className="club-flow-brand">ZERO DEGREES CLUB<span>CASA DI STEFANO</span></Link>
      <Link href="/shop" className="club-flow-icon" aria-label="구독 페이지 닫기"><X size={21} /></Link>
    </header>
    {index >= 0 && <nav className="club-flow-progress" aria-label="구독 신청 진행 단계">
      <div className="club-flow-progress-label"><span>{labels[index]}</span><span>{index + 1} / {stages.length}</span></div>
      <ol>{stages.map((stage, i) => <li key={stage} aria-current={i === index ? "step" : undefined} className={i <= index ? "is-filled" : ""}><span className="sr-only">{labels[i]}</span></li>)}</ol>
    </nav>}
    <div className={"club-flow-body" + (screen === "intro" ? " club-flow-welcome" : "")}>
      <section className="club-flow-panel" key={screen} aria-labelledby="club-flow-title">
        {screen === "intro" && <div className="club-flow-seal" aria-hidden="true"><strong className="club-flow-zero-mark">0°</strong><span>ZERO DEGREES CLUB</span></div>}
        {screen === "complete" && <div className="club-flow-complete-icon"><Check size={35} strokeWidth={1.7} /></div>}
        <h1 id="club-flow-title" tabIndex={-1} ref={heading}>{title}</h1>
        {screen === "intro" && <>
          <p className="club-flow-description">좋아하는 맛과 일상에 맞는 주기를 선택하면, 로스터가 당신의 커피를 큐레이션합니다.</p>
          <p className="club-flow-note">현재 사전 신청 접수 중입니다. 가격과 배송 일정은 추후 안내되며 신청만으로 결제되지는 않습니다.</p>
        </>}
        {screen === "taste" && <fieldset className="club-flow-choices"><legend className="sr-only">커피 취향</legend>
          {tastes.map(item => { const Icon = item.icon; return <label key={item.value} className={"club-flow-choice" + (taste?.value === item.value ? " is-selected" : "")}>
            <input type="radio" name="taste" checked={taste?.value === item.value} onChange={() => navigate("taste", { taste: item.value }, true)} />
            <Icon size={23} strokeWidth={1.5} aria-hidden="true" /><span><strong>{item.title}</strong><small>{item.detail}</small></span><span className="club-flow-radio" aria-hidden="true">{taste?.value === item.value && <Check size={15} />}</span>
          </label>; })}
        </fieldset>}
        {screen === "routine" && <>
          <p className="club-flow-description">한 잔에 원두 20g을 사용한다고 가정해서 계산해 드릴게요.</p>
          <fieldset className="club-flow-choices"><legend className="sr-only">커피 소비량</legend>
            {routines.map(item => <label key={item.value} className={"club-flow-choice" + (routine?.value === item.value ? " is-selected" : "")}><input type="radio" name="cups" checked={routine?.value === item.value} onChange={() => navigate("routine", { cups: item.value, weight: String(item.weight), frequency: String(item.frequency) }, true)} /><Coffee size={22} strokeWidth={1.5} aria-hidden="true" /><span><strong>{item.title}</strong><small>{item.detail}</small></span><span className="club-flow-radio" aria-hidden="true">{routine?.value === item.value && <Check size={15} />}</span></label>)}
          </fieldset>
        </>}
        {screen === "plan" && routine && <>
          <p className="club-flow-description">{routine.title} 기준 · {routine.value === "multiple" ? "최소 " : "약 "}{routine.weekly * 20}g / 주</p>
          <div className="club-flow-combo-rec">
            <div><span className="club-flow-recommended">추천 구성</span><strong>{routine.weight}g · {routine.frequency}주마다</strong><small>{compositionLabel(routine.weight)}</small></div>
            <button type="button" onClick={() => navigate("plan", { weight: String(routine.weight), frequency: String(routine.frequency) }, true)} aria-label="추천 구성으로 변경">적용</button>
          </div>
          <fieldset className="club-flow-bags"><legend>원두 봉투 수량</legend>
            {(["small", "large"] as const).map(kind => <div className="club-flow-bag-row" key={kind}>
              <strong>{kind === "small" ? "150g" : "400g"}</strong>
              <div className="club-flow-counter">
                <button type="button" aria-label={(kind === "small" ? "150g" : "400g") + " 수량 줄이기"} disabled={bags[kind] === 0 || bags.small + bags.large === 1} onClick={() => updateBag(kind, -1)}>−</button>
                <output aria-live="polite">{bags[kind]}봉</output>
                <button type="button" aria-label={(kind === "small" ? "150g" : "400g") + " 수량 늘리기"} disabled={bags.small + bags.large >= MAX_SUBSCRIPTION_BAGS} onClick={() => updateBag(kind, 1)}>+</button>
              </div>
            </div>)}
          </fieldset>
          <fieldset className="club-flow-frequencies"><legend>배송 주기</legend><div>{[2, 4].map(value => <button type="button" key={value} aria-pressed={selectedFrequency === value} onClick={() => navigate("plan", { weight: String(bagWeight(bags)), frequency: String(value) }, true)}>{value}주마다</button>)}</div></fieldset>
          <div className="club-flow-combo-total" aria-live="polite"><div><span>한 번에 받는 원두</span><strong>{bagWeight(bags).toLocaleString("ko-KR")}g</strong></div><p>{planHint(bagWeight(bags), selectedFrequency, routine.weekly, routine.value === "multiple")}</p></div>
          {routine.value === "occasional" && <p className="club-flow-plan-note">주 1~2잔은 평균 1.5잔으로 계산했어요.</p>}
        </>}
        {screen === "review" && <>
          <dl className="club-flow-summary">{[taste?.title, routine?.title, weight + "g · " + frequency + "주마다"].map((value, i) => <div key={stages[i]}><dt>{labels[i]}</dt><dd>{value}</dd><button type="button" onClick={() => navigate(stages[i])} aria-label={labels[i] + " 변경"}>변경</button></div>)}</dl>
          {routine && weight && frequency && <p className="club-flow-plan-note">{compositionLabel(weight)} · {planHint(weight, frequency, routine.weekly, routine.value === "multiple")} (1잔 20g 기준)</p>}
          <p className="club-flow-note">사전 신청 단계입니다. 가격, 정기결제 및 배송 일정은 추후 안내하며, 지금 결제되거나 배송이 시작되지 않습니다.</p>
        </>}
        {error && screen !== "history" && <p role="alert" className="club-flow-error">{error === "save" ? "신청을 저장하지 못했어요. 잠시 후 다시 시도해 주세요." : "선택 내용을 다시 확인해 주세요."}</p>}
        {screen === "complete" && latest && <>
          <p className="club-flow-description">신청해 주셔서 감사합니다. 가격과 배송 일정은 확정 후 안내됩니다.</p>
          <dl className="club-flow-summary"><div><dt>커피 취향</dt><dd>{tastes.find(t => t.value === latest.coffee_preference)?.title ?? latest.coffee_preference}</dd></div><div><dt>원두 용량</dt><dd>{latest.weight_grams}g <small className="club-flow-plan-note">({compositionLabel(latest.weight_grams)})</small></dd></div><div><dt>배송 주기</dt><dd>{latest.frequency_weeks}주마다</dd></div></dl>
        </>}
        {screen === "history" && <>
          {historyError && <p role="alert" className="club-flow-error">신청 내역을 불러오지 못했어요. 새로고침 후 다시 확인해 주세요.</p>}
          {!historyError && requests.length === 0 ? <p className="club-flow-description">아직 신청 내역이 없습니다.</p> : <div className="club-flow-history">{requests.map(item => <article key={item.id}><div><strong>{tastes.find(t => t.value === item.coffee_preference)?.title ?? item.coffee_preference}</strong><p>{item.weight_grams}g · {item.frequency_weeks}주마다</p><p>{compositionLabel(item.weight_grams)}</p><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}</time></div><span>{item.status === "requested" ? "신청 접수" : item.status}</span></article>)}</div>}
        </>}
      </section>
    </div>
    <footer className="club-flow-footer">
      <div className="club-flow-footer-inner">
        {screen === "intro" && <><button type="button" className="club-flow-primary" onClick={() => navigate("taste", {}, false, true)}>구독 시작하기<ArrowRight size={18} /></button><button className="club-flow-secondary" type="button" onClick={() => navigate("history")}>내 구독 신청 내역</button></>}
        {index >= 0 && index < 3 && <button type="button" className="club-flow-primary" disabled={!canContinue} onClick={nextStep}>다음<ArrowRight size={18} /></button>}
        {screen === "review" && <form action={requestSubscription}><input type="hidden" name="coffee_preference" value={taste?.value ?? ""} /><input type="hidden" name="cups" value={routine?.value ?? ""} /><input type="hidden" name="weight_grams" value={weight ?? ""} /><input type="hidden" name="frequency_weeks" value={frequency ?? ""} /><SubmitButton /></form>}
        {screen === "complete" && <><button type="button" className="club-flow-primary" onClick={() => navigate("history", {}, false, true)}>신청 내역 보기<ArrowRight size={18} /></button><Link href="/shop" className="club-flow-secondary">숍으로 돌아가기</Link></>}
        {screen === "history" && <button type="button" className="club-flow-primary" onClick={() => navigate("taste", {}, false, true)}>새 구독 신청하기<ArrowRight size={18} /></button>}
      </div>
    </footer>
  </main>;
}
