// A fixed upstream keeps both entry points on the same revision history.
// No room identifier in the URL, no cookies, no request logging, no storage.
const upstream = "https://packmates-breezy-826.humorouskoi512.chatgpt.site/api/trip";
const origins = new Set([
  "https://forevers01x.github.io",
  "https://packmates-breezy-826.humorouskoi512.chatgpt.site",
  "https://packmates-journey-b247b9b7.netlify.app",
]);
const validKey = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export default async function sync(request) {
  const origin = request.headers.get("origin");
  const headers = {
    "Cache-Control": "private, no-store",
    "Netlify-CDN-Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Origin",
  };
  function reply(status, value) {
    return new Response(value === undefined ? null : JSON.stringify(value), {status, headers});
  }
  if (origin && !origins.has(origin)) return reply(403,{error:"请使用正式邀请链接"});
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  if (request.method === "OPTIONS") {
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    return reply(204);
  }
  if (request.method !== "POST") return reply(405);
  if (Number(request.headers.get("content-length")) > 66560) return reply(413);
  if (!request.headers.get("content-type")?.startsWith("text/plain")) return reply(415);
  const data = await request.json().catch(()=>null);
  if (typeof data?.key !== "string" || !validKey.test(data.key)) return reply(400,{error:"邀请链接不完整"});
  const writing = data.action !== undefined;
  const options = {
    method: writing ? "POST" : "GET",
    signal: AbortSignal.timeout(9500),
    redirect:"error",
    headers: {"X-Trip-Key": data.key,"Cache-Control":"no-store"},
  };
  if (writing) {
    if (typeof data.action?.type !== "string") return reply(400,{error:"操作无效"});
    options.headers["Content-Type"]="application/json";
    options.body=JSON.stringify(data.action);
  } else if (Number.isSafeInteger(data.rev)) options.headers["X-Trip-Version"]=String(data.rev);
  try {
    const response = await fetch(upstream,options);
    if (response.status === 204) return reply(204);
    if (!response.headers.get("content-type")?.includes("application/json")) return reply(502);
    const json=await response.json();
    if (!response.ok) return reply(response.status,{error:json.error||"暂时无法保存"});
    return reply(200,{revision:json.revision,trip:json.trip});
  } catch {
    return reply(502,{error:"同步服务连接超时"});
  }
}
