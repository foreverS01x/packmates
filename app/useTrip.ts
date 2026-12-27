import {useEffect,useRef,useState} from "react";
import {change, sample, tokenPattern, type Action, type Snapshot, type Trip} from "./trip";
import { tripApi } from "./links";

export function useTrip(notify:(s:string)=>void){
  const [trip,setTrip]=useState<Trip>(sample);
  const [link,setLink]=useState("");
  const [incoming,setIncoming]=useState(false);
  const [status,setStatus]=useState("连接中");
  const send=useRef<(a: Action)=>boolean>(()=>false);

  useEffect(()=>{
    let active=true, reading=false, writing=false, retry=0;
    let current:Snapshot={revision:-1,trip:sample};
    const queue:Action[]=[];
    let key=window.location.hash.slice(1);
    let freshLink=tokenPattern.test(key);
    try{if(localStorage.getItem("packtrip-recent")===key)freshLink=false}catch{}
    if(!key) try{key=localStorage.getItem("packtrip-recent")||""}catch{}
    if(!tokenPattern.test(key)){
      if(location.hash) notify("邀请链接不完整，已打开新清单");
      key=crypto.randomUUID();
    }
    history.replaceState(null,"","#"+key);
    try{localStorage.setItem("packtrip-recent",key)}catch{}
    const roomLink=location.href;
    queueMicrotask(()=>{if(active)setLink(roomLink)});
    const headers={"X-Trip-Key":key};
    function render(){
      let draft=current.trip;
      for(const action of queue){
        try{draft=change(draft,action)}catch{}
      }
      setTrip(draft);
      return draft;
    }
    function accept(snapshot:Snapshot){
      if(snapshot.revision>current.revision) current=snapshot;
      render();
    }
    async function read(){
      if(!active||reading||writing||document.hidden) return;
      if(queue.length) return void write();
      reading=true;
      try{
        const res=await fetch(tripApi,{cache:"no-store",credentials:"same-origin",redirect:"error",headers:{...headers,"X-Trip-Version":String(current.revision)},signal:AbortSignal.timeout(10000)});
        if(!res.ok) throw Error();
        const latest=res.status===204?null:await res.json() as Snapshot;
        if(!active) return;
        if(latest){
          if(current.revision<0&&freshLink&&latest.revision>0)setIncoming(true);
          accept(latest);
        }
        if(!queue.length) setStatus("已同步");
      }catch{if(active&&!writing)setStatus("等待重连")}
      finally{reading=false}
    }
    async function write(){
      if(!active||writing||!queue.length) return;
      clearTimeout(retry);
      writing=true;
      setStatus("同步中");
      try{
        while(queue.length && active){
          const res=await fetch(tripApi,{method:"POST",credentials:"same-origin",redirect:"error",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(queue[0]),signal:AbortSignal.timeout(12000)});
          if(res.status>=500||res.status===429) throw Error();
          const msg=await res.json() as Snapshot & {error?:string};
          if(!active) return;
          queue.shift();
          if(res.ok) accept(msg);
          else {render();notify(msg.error||"未能保存，请刷新后重试")}
        }
        if(active) setStatus("已同步");
      }catch{
        if(active){
          setStatus("等待重连");
          retry=window.setTimeout(write,3000);
        }
      }finally{writing=false}
    }
    send.current=(cmd)=>{
      try{change(render(),cmd)}catch(e){notify((e as Error).message);return false}
      queue.push(cmd);
      render();
      void write();
      return true;
    };
    function beforeLeave(event:BeforeUnloadEvent){
      if(queue.length){event.preventDefault();event.returnValue=true}
    }
    const switchTrip=()=>{if(location.hash.slice(1)!==key)location.reload()};
    const interval=window.setInterval(read,2400);
    window.addEventListener("online",read);
    window.addEventListener("focus",read);
    window.addEventListener("hashchange",switchTrip);
    window.addEventListener("beforeunload",beforeLeave);
    document.addEventListener("visibilitychange",read);
    void read();
    return ()=>{
      active=false;
      clearInterval(interval); clearTimeout(retry);
      window.removeEventListener("online",read);
      window.removeEventListener("focus",read);
      window.removeEventListener("hashchange",switchTrip);
      window.removeEventListener("beforeunload",beforeLeave);
      document.removeEventListener("visibilitychange",read);
    };
  },[notify]);
  return {trip,link,status,incoming,send:(cmd:Action)=>send.current(cmd)};
}

