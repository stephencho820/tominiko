import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/LegalPage";
import { BUSINESS_INFO, POLICY_EFFECTIVE_DATE } from "@/lib/site";

export const metadata: Metadata = {
  title: "개인정보처리방침",
  description: "Casa di Stefano 개인정보처리방침",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return <LegalPage
    eyebrow="PRIVACY"
    title="개인정보처리방침"
    intro="주문과 계정 서비스를 제공하기 위해 필요한 범위에서 개인정보를 처리하고, 목적이 끝나면 관계 법령에 따라 안전하게 관리합니다."
  >
    <p className="legal-effective">시행일 {POLICY_EFFECTIVE_DATE}</p>

    <LegalSection title="1. 처리하는 개인정보와 목적">
      <div className="legal-table-wrap"><table className="legal-table">
        <thead><tr><th>구분</th><th>주요 항목</th><th>목적</th></tr></thead>
        <tbody>
          <tr><td>회원</td><td>이메일, 소셜 로그인에서 제공되는 이름·프로필 정보</td><td>로그인, 계정 식별, 주문내역 연결</td></tr>
          <tr><td>편지 · 쿠폰 (각각 선택)</td><td>회원 이메일, 동의 항목과 일시, 발송 이력</td><td>선택한 소식 및 광고성 이메일 발송과 중복 방지. 각 항목 해지 또는 회원 탈퇴 시까지 이용합니다. 미동의 시에도 가입 및 주문이 가능합니다.</td></tr>
          <tr><td>주문 · 배송</td><td>이름, 휴대전화, 이메일(선택), 우편번호, 주소, 배송 메모</td><td>주문 처리, 배송, 픽업, 고객 문의 대응</td></tr>
          <tr><td>저장 배송지</td><td>수령인, 연락처, 주소, 배송지 이름</td><td>로그인 고객의 다음 주문 편의</td></tr>
          <tr><td>결제</td><td>주문번호, 결제 상태, 결제금액 등 거래 정보</td><td>결제 승인, 취소, 환불, 정산 확인</td></tr>
          <tr><td>리뷰</td><td>작성자명, 평점, 글, 업로드 이미지</td><td>상품 후기 제공 및 관리</td></tr>
          <tr><td>서비스 이용</td><td>접속 기록, 익명 세션 식별자, 방문 경로, 상품 조회 및 장바구니·주문 행동, 유입 경로, 기기 유형</td><td>보안, 장애 대응, 방문·구매 흐름 분석 및 서비스 개선</td></tr>
        </tbody>
      </table></div>
      <p>결제 카드번호와 같은 결제수단의 민감한 정보는 결제사업자가 직접 처리하며 Casa di Stefano 데이터베이스에 저장하지 않습니다.</p>
    </LegalSection>

    <LegalSection title="2. 처리 근거">
      <p>상품 주문, 배송, 결제, 고객 요청 처리 등 계약 체결과 이행에 필요한 정보는 관련 법령이 허용하는 범위에서 처리합니다. 선택 기능이나 별도 동의가 필요한 처리가 추가되는 경우 해당 화면에서 필요한 내용을 안내하고 동의를 받습니다.</p>
    </LegalSection>

    <LegalSection title="3. 보유 및 이용 기간">
      <p>처리 목적이 달성된 개인정보는 지체 없이 파기하는 것을 원칙으로 합니다. 다만 관계 법령에 따라 거래기록을 보존해야 하는 경우에는 해당 기간 동안 별도로 보관합니다.</p>
      <ul>
        <li>표시 · 광고에 관한 기록: 6개월</li>
        <li>계약 또는 청약철회 등에 관한 기록: 5년</li>
        <li>대금결제 및 재화 공급에 관한 기록: 5년</li>
        <li>소비자 불만 또는 분쟁처리에 관한 기록: 3년</li>
      </ul>
    </LegalSection>

    <LegalSection title="4. 방문 분석 안내">
      <p>서비스 개선을 위해 페이지 조회, 상품 조회, 장바구니 추가, 결제 시작 및 주문 접수 이벤트를 자체 수집합니다. 이벤트에는 이름, 이메일, 전화번호, 배송주소를 포함하지 않으며, 브라우저 세션이 종료되면 변경되는 무작위 세션 식별자를 사용합니다. 분석 정보는 운영 관리자에게만 제공됩니다.</p>
      <p>방문 분석 기록은 수집일로부터 최대 90일간 보관한 뒤 삭제하도록 관리할 예정입니다. 브라우저 설정이나 추적 차단 기능에 따라 일부 분석이 수집되지 않을 수 있습니다.</p>
    </LegalSection>

    <LegalSection title="4. 외부 서비스와 처리위탁">
      <p>서비스 운영을 위해 다음과 같은 외부 서비스를 사용할 수 있습니다. 실제 정식 오픈 시 계약 상태와 처리 범위를 다시 확인해 최종 고지합니다.</p>
      <div className="legal-table-wrap"><table className="legal-table">
        <thead><tr><th>서비스</th><th>사용 목적</th></tr></thead>
        <tbody>
          <tr><td>Supabase</td><td>회원 인증, 데이터베이스, 이미지 저장</td></tr>
          <tr><td>Vercel</td><td>웹사이트 호스팅 및 서비스 제공</td></tr>
          <tr><td>Toss Payments</td><td>온라인 결제 승인, 취소 및 결제 처리</td></tr>
          <tr><td>카카오/Daum 우편번호 서비스</td><td>배송지 주소 검색</td></tr>
        </tbody>
      </table></div>
    </LegalSection>

    <LegalSection title="5. 개인정보의 파기">
      <p>보유기간이 끝났거나 처리 목적이 달성된 개인정보는 복구하기 어려운 방식으로 삭제합니다. 법령상 보존 의무가 있는 거래기록은 일반 이용 정보와 구분하여 필요한 기간 동안 보관한 뒤 파기합니다.</p>
    </LegalSection>

    <LegalSection title="6. 이용자의 권리">
      <p>이용자는 자신의 개인정보 열람, 정정, 삭제, 처리정지 등을 요청할 수 있습니다. 로그인 고객은 저장 배송지 등 일부 정보를 직접 관리할 수 있으며, 그 밖의 요청은 고객 문의 채널을 통해 접수할 수 있습니다.</p>
    </LegalSection>

    <LegalSection title="7. 안전성 확보">
      <p>인증과 데이터 접근권한을 분리하고, 필요한 데이터에만 접근할 수 있도록 권한을 제한하며, 서비스 제공에 필요한 범위 내에서 보안 조치를 적용합니다.</p>
    </LegalSection>

    <LegalSection title="8. 국외 처리 · 서버 지역 준비사항">
      <p>현재 프리오픈용 Supabase 프로젝트의 주 데이터베이스 리전은 ap-south-1(Mumbai, India)입니다. 따라서 현재 구조를 그대로 정식 운영할 경우 일부 회원·주문 데이터가 국외 인프라에서 처리·보관될 수 있습니다.</p>
      <p className="legal-notice">정식 판매 개시 전 서울 리전 이전을 우선 검토하고 있습니다. 해외 리전을 유지하는 경우에는 실제 계약관계, 이전 국가·항목·목적·방법·보유기간 등 필요한 국외이전 고지사항을 최종 확정해 본 방침에 반영합니다.</p>
    </LegalSection>

    <LegalSection title="9. 개인정보 보호 문의">
      <dl className="legal-facts">
        <div><dt>운영자</dt><dd>{BUSINESS_INFO.displayName}</dd></div>
        <div><dt>운영 담당자</dt><dd>{BUSINESS_INFO.administratorName}</dd></div>
        <div><dt>이메일</dt><dd><a href={`mailto:${BUSINESS_INFO.email}`}>{BUSINESS_INFO.email}</a></dd></div>
        <div><dt>전화번호</dt><dd><a href={`tel:${BUSINESS_INFO.contactPhone.replace(/-/g, "")}`}>{BUSINESS_INFO.contactPhone}</a></dd></div>
        <div><dt>카카오톡 ID</dt><dd>{BUSINESS_INFO.kakaoId}</dd></div>
        <div><dt>문의</dt><dd><a href={BUSINESS_INFO.contactUrl} target="_blank" rel="noopener noreferrer">카카오톡 오픈채팅 ↗</a></dd></div>
      </dl>
      <p className="legal-notice">개인정보 보호책임자 지정 및 법정 고지사항은 정식 오픈 준비 과정에서 별도 확인해 업데이트합니다.</p>
    </LegalSection>

    <LegalSection title="10. 방침 변경">
      <p>본 방침이 변경되는 경우 변경 내용과 시행일을 사이트를 통해 안내합니다.</p>
    </LegalSection>
  </LegalPage>;
}
