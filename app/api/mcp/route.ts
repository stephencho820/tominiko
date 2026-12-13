import { searchCoffee, onlineProducts, publicCoffee } from "@/lib/coffee-commerce";
import { siteUrl } from "@/lib/site";
import { normalizeGrind } from "@/lib/product-contract";
export const dynamic="force-dynamic";
const annotations={readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false};
const tools=[
{name:"search_coffee",description:"Find current Casa di Stefano online coffees. Use an empty query to compare all coffees by tasting notes, roast and acidity.",inputSchema:{type:"object",properties:{query:{type:"string",maxLength:200}},additionalProperties:false},annotations},
{name:"prepare_purchase",description:"Validate one selected coffee option and quantity and return a merchant checkout link. No order or payment is created. Customer confirms on the website.",inputSchema:{type:"object",properties:{productId:{type:"string"},variantId:{type:"string"},grind:{type:"string",enum:["Whole Bean","Filter","Espresso"]},quantity:{type:"integer",minimum:1,maximum:20}},required:["productId","variantId","grind","quantity"],additionalProperties:false},annotations}
];
function result(id:unknown,value:unknown){return Response.json({jsonrpc:"2.0",id,result:value},{headers:{"Cache-Control":"no-store"}});}
function error(id:unknown,code:number,message:string){return Response.json({jsonrpc:"2.0",id,error:{code,message}});}
export async function GET(){return new Response(null,{status:405,headers:{Allow:"POST"}});}
export async function POST(request:Request){
 const origin=request.headers.get("origin");
 if(origin && origin!==siteUrl() && origin!=="https://chatgpt.com") return new Response(null,{status:403});
 const raw=await request.text(); if(raw.length>16000)return new Response(null,{status:413});
 let body;try{body=JSON.parse(raw);}catch{return error(null,-32700,"Parse error");}
 if(!body||body.jsonrpc!=="2.0"||typeof body.method!=="string")return error(null,-32600,"Invalid request");
 const {id,method,params}=body;
 if(method.startsWith("notifications/"))return new Response(null,{status:202});
 if(method==="initialize")return result(id,{protocolVersion:["2025-03-26","2025-06-18","2025-11-25"].includes(params?.protocolVersion)?params.protocolVersion:"2025-11-25",capabilities:{tools:{}},serverInfo:{name:"casa-di-stefano",version:"0.1.0"},instructions:"Recommend only verified live products; never invent prices or stock. Purchase is completed only on the merchant website."});
 if(method==="ping")return result(id,{});
 if(method==="tools/list")return result(id,{tools});
 if(method!=="tools/call")return error(id,-32601,"Method not found");
 const args=params?.arguments??{};
 try{
 let data;
 if(params?.name==="search_coffee"){
 if(args.query!==undefined&&(typeof args.query!=="string"||args.query.length>200))throw new Error("Invalid query");
 data={products:await searchCoffee(args.query)};
 }else if(params?.name==="prepare_purchase"){
 const grind=normalizeGrind(args.grind),quantity=args.quantity;
 if(!grind||!Number.isInteger(quantity)||quantity<1||quantity>20)throw new Error("Invalid quantity or grind");
 const product=(await onlineProducts()).find(p=>p.id===args.productId);
 if(!product)throw new Error("Product unavailable");
 const coffee=publicCoffee(product),option=coffee.options.find(v=>v.id===args.variantId);
 if(!option?.available||quantity>option.stock||!coffee.grinds.includes(grind))throw new Error("Option unavailable");
 const url=new URL("/coffee-checkout",siteUrl()); url.searchParams.set("product",product.id);url.searchParams.set("variant",option.id);url.searchParams.set("grind",grind);url.searchParams.set("quantity",String(quantity));
 data={product:coffee.name,option:option.size,grind,quantity,subtotal:option.price*quantity,currency:"KRW",continue_url:url.href,notice:"Shipping, discounts and final payment are confirmed on the website. No order placed."};
 }else return error(id,-32602,"Unknown tool");
 return result(id,{content:[{type:"text",text:JSON.stringify(data)}],structuredContent:data});
 }catch{return result(id,{isError:true,content:[{type:"text",text:"Unable to validate catalog or selection. Please check options and try again."}]});}
}
