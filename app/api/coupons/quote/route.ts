import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
export async function POST(request:Request){
 try{
 const body=await request.json();
 const code=String(body.code??"").trim().toUpperCase();
 const subtotal=Number(body.subtotal),shipping=Number(body.shipping),welcome=Number(body.welcome),giftFee=Number(body.giftFee??0);
 const invalid=(error:string)=>NextResponse.json({error},{status:400});
 if(!/^[A-Z0-9_-]{3,40}$/.test(code)||![subtotal,shipping,welcome,giftFee].every(n=>Number.isSafeInteger(n)&&n>=0))return invalid("쿠폰 정보를 확인해 주세요.");
 const session=await createClient();const {data:{user}}=await session.auth.getUser();
 const db=createServiceClient();
 const {data:c,error}=await db.from("season_coupons").select("*").eq("code",code).maybeSingle();
 if(error||!c||!c.active||Date.now()<Date.parse(c.starts_at)||Date.now()>=Date.parse(c.ends_at))return invalid("사용할 수 없는 쿠폰입니다.");
 if(subtotal<c.minimum)return invalid("최소 주문 금액을 확인해 주세요.");
 if((c.member_only||c.once_per_member)&&!user)return invalid("로그인 후 사용할 수 있습니다.");
 if(!c.stackable&&welcome>0)return invalid("신규 회원 할인과 중복 사용할 수 없습니다.");
 const {count,error:countError}=await db.from("orders").select("id",{count:"exact",head:true}).eq("season_coupon_code",code).neq("order_status","cancelled");
 if(countError)return invalid("쿠폰 확인에 실패했습니다.");
 if(c.usage_limit!==null&&(count??0)>=c.usage_limit)return invalid("쿠폰 사용 한도가 종료되었습니다.");
 if(c.once_per_member&&user){const {count:used,error:e}=await db.from("orders").select("id",{count:"exact",head:true}).eq("season_coupon_code",code).eq("user_id",user.id).neq("order_status","cancelled");if(e||used)return invalid("이미 사용한 쿠폰입니다.");}
 let amount=c.kind==="shipping"?shipping:Math.min(subtotal-welcome,c.kind==="percent"?Math.floor(subtotal*c.value/100):c.value);
 amount=Math.min(amount,subtotal+shipping+giftFee-welcome-1);
 if(amount<=0)return invalid("현재 주문에 적용할 할인 금액이 없습니다.");
 return NextResponse.json({code,name:c.name,amount});
 }catch{return NextResponse.json({error:"쿠폰을 확인하지 못했습니다."},{status:400});}
}
