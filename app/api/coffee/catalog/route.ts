import { searchCoffee } from "@/lib/coffee-commerce";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const query=new URL(request.url).searchParams.get("q") ?? "";
  if(query.length>200) return Response.json({error:"Query too long"},{status:400});
  try { return Response.json({products:await searchCoffee(query)},{headers:{"Cache-Control":"no-store"}}); }
  catch { return Response.json({error:"Catalog unavailable"},{status:503}); }
}
