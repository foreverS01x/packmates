import { tripApi, backupURL } from "./links";
import type { Action, Snapshot } from "./trip";

type Route="direct"|"alternate";
type RequestData={key:string;rev?:number;action?:Action};
type Reply={status:number;body:Snapshot|null;error?:string};
let workingRoute:Route|undefined;

// WebViews can implement fetch without supporting AbortSignal.timeout or crypto.randomUUID.
export function uniqueId(){
  if(typeof crypto.randomUUID==="function")return crypto.randomUUID();
  const data=crypto.getRandomValues(new Uint8Array(16));
  data[6]=(data[6]&15)|64;
  data[8]=(data[8]&63)|128;
  const hex=Array.from(data,b=>b.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}

async function request(route:Route,data:RequestData,timeout:number):Promise<Reply>{
  const controller=typeof AbortController==="function"?new AbortController():undefined;
  let timer:number|undefined;
  const expire=new Promise<never>((_,reject)=>{
    timer=window.setTimeout(()=>{
      reject(new Error("超时"));
      controller?.abort();
    },timeout);
  });
  async function execute():Promise<Reply>{
    const bridge=route==="alternate";
    const write=data.action!==undefined;
    const headers:Record<string,string>={};
    if(bridge)headers["Content-Type"]="text/plain;charset=UTF-8";
    else {
      headers["X-Trip-Key"]=data.key;
      if(write)headers["Content-Type"]="application/json";
      else headers["X-Trip-Version"]=String(data.rev??-1);
    }
    const res=await fetch(bridge?backupURL+".netlify/functions/sync":tripApi,{
      method:bridge||write?"POST":"GET",headers,
      credentials:"omit",redirect:"error",cache:"no-store",
      body:bridge?JSON.stringify(data):write?JSON.stringify(data.action):undefined,
      signal:controller?.signal
    });
    if(res.status===204&&!write)return {status:204,body:null};
    if(!res.headers.get("Content-Type")?.includes("application/json"))throw Error("HTTP "+res.status);
    const result=await res.json() as Snapshot & {error?:string};
    if(!res.ok){
      if(write&&[400,409].includes(res.status)&&result.error)return {status:res.status,error:result.error,body:null};
      throw Error("HTTP "+res.status);
    }
    if(!result?.trip||!Number.isSafeInteger(result.revision))throw Error("响应异常");
    return {status:res.status,body:result};
  }
  try{return await Promise.race([execute(),expire])}
  finally{clearTimeout(timer)}
}

export async function tripRequest(data:RequestData):Promise<Reply>{
  const preferRelay=location.origin+"/"===backupURL||/MicroMessenger/i.test(navigator.userAgent);
  const first=workingRoute??(preferRelay?"alternate":"direct");
  const routes:Route[]=backupURL?[first,first==="direct"?"alternate":"direct"]:["direct"];
  const issues:string[]=[];
  for(const route of routes){
    try{
      const response=await request(route,data,data.action?13000:workingRoute?9000:route==="direct"?4200:8500);
      workingRoute=route;
      return response;
    }catch(e){
      if(workingRoute===route)workingRoute=undefined;
      const msg=e instanceof Error?e.message:"";
      issues.push((route==="direct"?"原站":"备用线路")+(/^(HTTP \d+|超时|响应异常)$/.test(msg)?msg:"连接失败"));
    }
  }
  throw new Error(issues.join("，"));
}
