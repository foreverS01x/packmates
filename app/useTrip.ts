import {useEffect,useRef,useState} from "react";
import {change, sample, tokenPattern, type Action, type Snapshot, type Trip} from "./trip";
import { invitationKey } from "./links";
import { tripRequest } from "./transport";

export type EntryState="loading"|"welcome"|"incomplete"|"notFound"|"offline"|"ready";

export function useTrip(notify:(s:string)=>void){
  const [trip,setTrip]=useState<Trip>(sample);
  const [link,setLink]=useState("");
  const [incoming,setIncoming]=useState(false);
  const [entry,setEntry]=useState<EntryState>("loading");
  const [status,setStatus]=useState("连接中");
  const [connectionError,setConnectionError]=useState("");
  const send=useRef<(a: Action)=>boolean>(()=>false);

  useEffect(()=>{
    let active=true, reading=false, writing=false, retry=0;
    let current:Snapshot={revision:-1,trip:sample};
    const queue:Action[]=[];
    const params=new URLSearchParams(location.search);
    const isInvitation=params.has("join")||!!location.hash;
    let previous="";
    try{previous=localStorage.getItem("packtrip-recent")||""}catch{}
    const key=isInvitation?invitationKey(location.hash):previous;
    const freshLink=isInvitation&&key!==previous;
    if(!tokenPattern.test(key)){
      const navigate=()=>location.reload();
      window.addEventListener("hashchange",navigate);
      void Promise.resolve().then(()=>{if(active)setEntry(isInvitation?"incomplete":"welcome")});
      return ()=>{active=false;window.removeEventListener("hashchange",navigate)};
    }
    let missing=false;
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
      if(!active||missing||reading||writing||document.hidden) return;
      if(queue.length) return void write();
      reading=true;
      try{
        const {body:latest}=await tripRequest({key,rev:current.revision});
        if(!active) return;
        if(latest){
          if(latest.revision===0){
            if(current.revision>=0)throw Error();
            missing=true;
            setEntry(isInvitation?"notFound":"welcome");
            return;
          }
          if(!latest.trip||!Number.isInteger(latest.revision))throw Error();
          if(current.revision<0){
            history.replaceState(null,"",location.pathname+(isInvitation?"?join=1":"")+"#"+key);
            try{localStorage.setItem("packtrip-recent",key)}catch{}
            setLink(location.href);
            setEntry("ready");
            setIncoming(freshLink);
          }
          accept(latest);
        }
        if(!queue.length) setStatus("已同步");
      }catch(reason){
        if(active&&!writing){
          setConnectionError(reason instanceof Error?reason.message:"连接中断");
          if(current.revision<0)setEntry("offline");
          setStatus("等待重连");
        }
      }
      finally{reading=false}
    }
    async function write(){
      if(!active||writing||!queue.length) return;
      clearTimeout(retry);
      writing=true;
      setStatus("同步中");
      try{
        while(queue.length && active){
          const msg=await tripRequest({key,action:queue[0]});
          if(!active) return;
          queue.shift();
          if(msg.body) accept(msg.body);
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
      if(current.revision<0)return false;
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
    const interval=window.setInterval(read,5000);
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
  return {trip,link,status,incoming,entry,connectionError,send:(cmd:Action)=>send.current(cmd)};
}

