import { onlineCoffee } from "@/lib/barista";
import { productVariants, productIsSoldOut } from "@/lib/products";
import { createServiceClient } from "@/lib/supabase/service";
import { BUSINESS_INFO } from "@/lib/site";

export const dynamic = "force-dynamic";
const origin = "https://tominiko.vercel.app";
const protocols = ["2025-03-26","2025-06-18","2025-11-25"];
const empty = {type:"object",properties:{},additionalProperties:false};
const rating = {type:"integer",minimum:1,maximum:5};
const annotations = {readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const tools = [
 {name:"coffee_catalog",description:"Find currently available coffee by taste, decaf preference and budget in KRW. Compare published tasting notes, ratings and prices; do not invent missing data.",inputSchema:{type:"object",properties:{acidity:rating,body:rating,sweetness:rating,decaf:{type:"boolean"},maxKRW:{type:"integer",minimum:0},format:{type:"string",enum:["beans","coffee_bag","bundle"]}},additionalProperties:false},annotations},
 {name:"brew_recipe",description:"Read published brewing guidance for a coffee slug. Missing fields are not a house recipe.",inputSchema:{type:"object",properties:{slug:{type:"string",maxLength:150}},required:["slug"],additionalProperties:false},annotations},
 {name:"store_info",description:"Read public roasting philosophy, active seasonal announcements, customer contact and store links. For specific roasting settings, refer to the roaster.",inputSchema:empty,annotations}
];
type Args = Record<string,unknown>;
function valid(name:string,a:Args){
 const allowed = name==="coffee_catalog"?["acidity","body","sweetness","decaf","maxKRW","format"]:name==="brew_recipe"?["slug"]:[];
 if(Object.keys(a).some(k=>!allowed.includes(k)))return false;
 if(name==="brew_recipe")return typeof a.slug==="string"&&a.slug.length>0&&a.slug.length<=150;
 for(const k of ["acidity","body","sweetness"])if(a[k]!==undefined&&((typeof a[k]!=="number"||!Number.isInteger(a[k]))||Number(a[k])<1||Number(a[k])>5))return false;
 if(a.decaf!==undefined&&typeof a.decaf!=="boolean")return false;
 if(a.maxKRW!==undefined&&((typeof a.maxKRW!=="number"||!Number.isInteger(a.maxKRW))||Number(a.maxKRW)<0))return false;
 if(a.format!==undefined&&!["beans","coffee_bag","bundle"].includes(String(a.format)))return false;
 return true;
}
async function call(name:string,a:Args){
 if(name==="store_info"){
  const {data,error}=await createServiceClient().from("page_settings").select("texts").eq("slug","barista").maybeSingle();
  if(error)throw Error("Store information temporarily unavailable");
  const t=data?.texts??{};
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  return {brand:t.brand??null,faq:t.faq??null,membership:t.membership??null,dispatch:t.shipping??null,roasting:t.roastUntil>=today?t.roasting:null,promotion:t.start<=today&&t.end>=today?t.promotion:null,contact:{kakao:BUSINESS_INFO.contactUrl,email:BUSINESS_INFO.email,phone:BUSINESS_INFO.contactPhone},shop:origin+"/shop",privacy:origin+"/privacy",terms:origin+"/terms"};
 }
 const products=(await onlineCoffee()).filter(p=>!productIsSoldOut(p));
 if(name==="brew_recipe"){
  const p=products.find(p=>p.slug===a.slug);
  if(!p)return {message:"Available coffee not found"};
  return {name:p.name,methods:p.recommended_brewing_methods??[],dose:p.brewing_dose??null,water:p.brewing_water??null,temperature:p.brewing_temperature??null,grind:p.brewing_grind??null,time:p.brewing_time??null,contact:BUSINESS_INFO.contactUrl};
 }
 const rows=products.filter(p=>(a.format===undefined||(p.product_format??"beans")===a.format)&&(a.decaf===undefined||(p.product_type==="decaf")===a.decaf)).map(p=>{
  const variants=productVariants(p).filter(v=>v.available&&(a.maxKRW===undefined||(v.salePrice??v.price)<=Number(a.maxKRW))).map(v=>({size:v.size,priceKRW:v.salePrice??v.price}));
  const score=["acidity","body","sweetness"].reduce((s,k)=>{const v=p[k as "acidity"|"body"|"sweetness"];return s+(a[k]===undefined?0:typeof v==="number"?Math.abs(v-Number(a[k])):5)},0);
  return {score,variants,slug:p.slug,name:p.korean_name||p.name,origin:p.origin,variety:p.variety,process:p.process,roast:p.roast_level,notes:p.tasting_notes,acidity:p.acidity,body:p.body,sweetness:p.sweetness,decaf:p.product_type==="decaf",methods:p.recommended_brewing_methods,url:origin+"/shop/"+encodeURIComponent(p.slug)};
 }).filter(p=>p.variants.length).sort((a,b)=>a.score-b.score).slice(0,20);
 return {products:rows,notice:"Prices and availability may change. Complete orders on the official website."};
}
export async function POST(req:Request){
 const suppliedOrigin=req.headers.get("origin");
 if(suppliedOrigin&&suppliedOrigin!==origin&&suppliedOrigin!=="https://chatgpt.com")return new Response(null,{status:403});
 let msg;
 try{const raw=await req.text();if(raw.length>24000)return new Response(null,{status:413});msg=JSON.parse(raw);}catch{return Response.json({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}},{status:400});}
 if(!msg||Array.isArray(msg)||msg.jsonrpc!=="2.0"||typeof msg.method!=="string")return Response.json({jsonrpc:"2.0",id:null,error:{code:-32600,message:"Invalid request"}},{status:400});
 const id=msg.id??null;
 const ok=(result:unknown)=>Response.json({jsonrpc:"2.0",id,result},{headers:{"Cache-Control":"no-store"}});
 const fail=(code:number,message:string)=>Response.json({jsonrpc:"2.0",id,error:{code,message}});
 if(msg.id===undefined)return new Response(null,{status:202});
 if(msg.method==="initialize")return ok({protocolVersion:protocols.includes(msg.params?.protocolVersion)?msg.params.protocolVersion:protocols[1],capabilities:{tools:{}},serverInfo:{name:"casa-coffee-curator",version:"1.0.0"}});
 if(msg.method==="ping")return ok({});
 if(msg.method==="tools/list")return ok({tools});
 if(msg.method!=="tools/call")return fail(-32601,"Method not found");
 const name=msg.params?.name;
 const a=msg.params?.arguments??{};
 if(!tools.some(t=>t.name===name)||!a||typeof a!=="object"||Array.isArray(a)||!valid(name,a))return fail(-32602,"Invalid tool arguments");
 try{return ok({content:[{type:"text",text:JSON.stringify(await call(name,a))}]});}catch{return ok({isError:true,content:[{type:"text",text:"Information temporarily unavailable. Please try again or contact Casa di Stefano."}]});}
}
export function GET(){return new Response(null,{status:405,headers:{Allow:"POST"}});}
