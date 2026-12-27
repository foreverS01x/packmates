import { useState, type FormEvent } from "react";
import { LoaderCircle, Link2, Plus, RefreshCw } from "lucide-react";
import { invitationKey, tripApi } from "./links";
import { tokenPattern } from "./trip";
import type { EntryState } from "./useTrip";

function goToTrip(key:string){
  history.replaceState(null,"",location.pathname+"?join=1#"+key);
  location.reload();
}

export function Entry({state}:{state:Exclude<EntryState,"ready">}){
  const [input,setInput]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [creating,setCreating]=useState(false);
  const [title,setTitle]=useState("");
  const [start,setStart]=useState("");
  const [end,setEnd]=useState("");
  const [newKey,setNewKey]=useState("");
  const heading={
    loading:"正在打开清单",welcome:"一起准备下一次旅行",incomplete:"邀请链接不完整",
    notFound:"没找到这份清单",offline:"暂时连不上清单"
  }[state];
  const hint={
    loading:"",welcome:"收到朋友的邀请？粘贴链接或邀请码，加入同一份清单。",
    incomplete:"请粘贴朋友发来的完整链接，或单独粘贴 # 后面的一整串邀请码。",
    notFound:"请让朋友在她的清单里点「邀请好友」，重新复制完整链接。",
    offline:"正在自动重试。若你在聊天软件中打开，请复制完整链接到浏览器里再试。"
  }[state];
  function join(e:FormEvent){
    e.preventDefault();
    const key=invitationKey(input);
    if(!tokenPattern.test(key))return setError("链接或邀请码不完整，请重新复制。");
    goToTrip(key);
  }
  async function create(e:FormEvent){
    e.preventDefault();
    if(busy)return;
    if(!title.trim())return setError("请填写行程名称");
    if(!start||!end||end<start)return setError("请检查出发和结束日期");
    const key=newKey||crypto.randomUUID();
    setNewKey(key);setBusy(true);setError("");
    try{
      const response=await fetch(tripApi,{
        method:"POST",redirect:"error",credentials:"same-origin",
        headers:{"Content-Type":"application/json","X-Trip-Key":key},
        body:JSON.stringify({type:"begin",details:{title:title.trim(),start,end}}),
        signal:AbortSignal.timeout(12000)
      });
      if(!response.ok)throw Error();
      const saved=await response.json() as {revision:number};
      if(!Number.isInteger(saved.revision)||saved.revision<1)throw Error();
      try{localStorage.setItem("packtrip-recent",key)}catch{}
      goToTrip(key);
    }catch{setError("没有收到服务器确认，请检查网络后重试。");setBusy(false)}
  }
  return <>
    <div className="ambient" aria-hidden="true"/>
    <main className="entry-stage">
      <section className="entry-card group-items">
        <div className="entry-brand brand"><img src="./favicon.svg" width="34" height="34" alt=""/>一起装箱</div>
        <h1>{creating?"新建旅行清单":heading}</h1>
        {state==="loading"?<LoaderCircle className="spin" aria-label="正在连接"/>:creating?
          <form onSubmit={create}>
            <label>行程名称<input autoFocus required value={title} placeholder="例如，周末海边之旅" maxLength={32} onChange={e=>setTitle(e.target.value)}/></label>
            <div className="twocol">
              <label>出发日期<input type="date" min="1900-01-01" max="9999-12-31" required value={start} onChange={e=>{const value=e.target.value;setStart(value);if(!end||end<value)setEnd(value)}}/></label>
              <label>结束日期<input type="date" min={start||"1900-01-01"} max="9999-12-31" required value={end} onChange={e=>setEnd(e.target.value)}/></label>
            </div>
            <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={()=>{setCreating(false);setError("")}}>返回</button>
              <button className="primary" disabled={busy}>{busy?"保存中…":"创建空白清单"}</button></div>
          </form>:<>
          <p>{hint}</p>
          {state==="offline"?<button className="primary wide" onClick={()=>location.reload()}><RefreshCw size={17}/>重新连接</button>:
            <form onSubmit={join}>
              <input value={input} autoComplete="off" spellCheck={false} placeholder="粘贴清单链接或邀请码" aria-label="清单链接或邀请码" onChange={e=>{setInput(e.target.value);setError("")}}/>
              <button className="primary wide" disabled={!input.trim()}><Link2 size={18}/>加入清单</button>
            </form>}
          {state==="welcome"?<button className="textbtn wide" onClick={()=>{setCreating(true);setError("")}}><Plus size={18}/>新建旅行清单</button>:
            <button className="textbtn wide" onClick={()=>location.assign(location.pathname)}>返回首页</button>}
        </>}
        {error&&<div className="error" role="alert">{error}</div>}
      </section>
    </main>
  </>;
}
