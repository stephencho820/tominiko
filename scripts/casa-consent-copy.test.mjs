import test from "node:test";
import assert from "node:assert/strict";
import { consentNoticeCopy } from "../lib/casa-consent-copy.ts";
const input={topic:"letter",action_at:"2026-12-31T16:00:00Z",unsubscribe:"00000000-0000-4000-8000-000000000001"};
test("consent receipt contains sender, Korean action date, result, and opt-out",()=>{
  const {body,subject}=consentNoticeCopy({...input,kind:"opt_in"});
  assert.match(body,/Casa di Stefano/);
  assert.match(body,/2027년 1월 1일/);
  assert.match(body,/처리 결과/);
  assert.match(body,/무료 수신거부/);
  assert.match(subject,/수신동의 안내/);
  assert.doesNotMatch(subject,/\(광고\)/);
});
test("withdrawal states suppression and does not reoffer the withdrawn topic",()=>{
  const {body}=consentNoticeCopy({...input,topic:"coupon",kind:"opt_out"});
  assert.match(body,/쿠폰 및 특별한 혜택/);
  assert.match(body,/수신이 중단되었습니다/);
  assert.doesNotMatch(body,/mail\/unsubscribe#/);
});
test("periodic check contains date, maintenance and withdrawal instructions",()=>{
  const {body}=consentNoticeCopy({...input,kind:"check"});
  assert.match(body,/최초 수신동의일/);
  assert.match(body,/현재 설정을 유지/);
  assert.match(body,/무료 수신거부/);
});
