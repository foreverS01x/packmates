import { uniqueId } from "./transport";
import { useState, type FormEvent, type CSSProperties } from "react";
import { CalendarClock, Check, ChevronDown, Clock3, ExternalLink, MapPin, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { Avatar } from "./art";
import { Modal } from "./Modal";
import { bookingLimit, type Booking, type Tag, type Action } from "./trip";

const blank:Booking={id:"",name:"",date:"",time:"",address:"",contact:"",note:"",owner:"",booked:false};
const fields=["name","date","time","address","contact","note","owner","booked"] as const;

function contactInfo(contact:string){
  if(/^https?:\/\//i.test(contact)){
    try{
      const url=new URL(contact);
      if(!url.username&&!url.password)return <a href={url.href} target="_blank" rel="noreferrer noopener"><ExternalLink size={14}/>预约链接</a>;
    }catch{}
  }
  if(/^\+?[\d ()-]{5,25}$/.test(contact))return <a href={"tel:"+contact.replace(/[^\d+]/g,"")}><Phone size={14}/>{contact}</a>;
  return <span>{contact}</span>;
}

function dayLabel(date:string){
  if(!date)return "日期待定";
  return new Intl.DateTimeFormat("zh-CN",{year:"numeric",month:"long",day:"numeric",weekday:"short"}).format(new Date(date+"T12:00:00"));
}

type Props={
  bookings:Booking[]; people:Tag[]; send:(a:Action)=>boolean;
  notify:(message:string,undo?:()=>void)=>void; play:(sound:"tap"|"toggle"|"success")=>void;
};
export function Bookings({bookings,people,send,notify,play}:Props){
  const [filter,setFilter]=useState(0);
  const [draft,setDraft]=useState<Booking|null>(null);
  const [before,setBefore]=useState<Booking>(blank);
  const [removing,setRemoving]=useState(false);
  const [error,setError]=useState("");
  const confirmed=bookings.filter(b=>b.booked).length;
  const totals=[bookings.length,bookings.length-confirmed,confirmed];
  const filtered=bookings.filter(b=>!filter||b.booked===(filter===2));
  const days=Array.from(new Set(filtered.map(b=>b.date))).sort((a,b)=>(a||"z").localeCompare(b||"z"));
  function open(b:Booking){
    setBefore(b);setDraft(b);setRemoving(false);setError("");
  }
  function save(e:FormEvent){
    e.preventDefault();
    if(!draft)return;
    const next={...draft,name:draft.name.trim(),note:draft.note.trim(),contact:draft.contact.trim(),address:draft.address.trim()};
    if(!next.name)return setError("请输入店铺或活动名称");
    if(!draft.id&&bookings.length>=bookingLimit)return setError("每份清单最多记录 "+bookingLimit+" 个预约");
    const patch=Object.fromEntries(fields.filter(k=>next[k]!==before[k]).map(k=>[k,next[k]]));
    const action:Action=draft.id?{type:"changeBooking",id:draft.id,patch}:{type:"book",booking:{...next,id:uniqueId()}};
    if(!send(action))return setError("预约记录已变更，请重新打开");
    if(filter&&next.booked!==(filter===2))setFilter(0);
    setDraft(null);notify(next.id?"预约信息已更新":"已记入预约清单");play("tap");
  }
  function remove(){
    const current=bookings.find(b=>b.id===draft?.id);
    if(current&&send({type:"removeBooking",id:current.id})){
      notify("已移除「"+current.name+"」",()=>send({type:"book",booking:{...current,id:uniqueId()}}));
    }
    setDraft(null);
  }
  return <section className="bookings" aria-label="店铺和活动预约">
    <div className="toolbar">
      <nav className="lens" aria-label="预约状态" style={{"--tab":filter} as CSSProperties}>
        {["全部","待预约","已预约"].map((s,n)=><button key={s} className={n===filter?"chosen":""} aria-pressed={n===filter} onClick={()=>{setFilter(n);play("tap")}}>{s}<span aria-hidden="true">{totals[n]}</span></button>)}
      </nav>
      <button className="primary add book-add" onClick={()=>open(blank)}><Plus size={18}/>添加预约</button>
    </div>
    {!days.length&&<div className="group-items empty book-empty">
      <CalendarClock/>
      <h3>{bookings.length?"暂无"+(filter===1?"待预约":"已预约")+"的安排":"有想去的店吗？"}</h3>
      {bookings.length?<button className="textbtn" onClick={()=>setFilter(0)}>查看全部预约</button>:<><p>先记下餐厅、展览或体验，时间和预约人可以稍后再定。</p><button className="textbtn" onClick={()=>open(blank)}>记下第一家店</button></>}
    </div>}
    {days.map(date=><section className="book-day" key={date}>
      <h2>{dayLabel(date)}</h2>
      <div className="group-items">{filtered.filter(b=>b.date===date).sort((a,b)=>(a.time||"z").localeCompare(b.time||"z")).map(b=>{
        const owner=people.find(m=>m.id===b.owner);
        return <article className="booking" key={b.id}>
          <div className="book-time"><Clock3 size={15}/>{b.time||"时间待定"}</div>
          <div className="book-description">
            <button className="book-name" onClick={()=>open(b)}>{b.name}</button>
            {(b.address||b.contact)&&<div className="book-contact">
              {b.address&&<span><MapPin size={14}/>{b.address}</span>}
              {b.contact&&contactInfo(b.contact)}
            </div>}
            {b.note&&<p>{b.note}</p>}
          </div>
          <button className="book-owner" aria-label={b.name+"预约人"} onClick={()=>open(b)}>
            <Avatar person={owner} size={25}/><span>{owner?.name||"待分配"}</span>
          </button>
          <button aria-label={b.name+"已预约"} role="checkbox" aria-checked={b.booked} className="book-status" onClick={()=>{
            if(send({type:"changeBooking",id:b.id,patch:{booked:!b.booked}})){
              notify(b.booked?"已改为待预约":"已标记为已预约");play("toggle");
            }
          }}>{b.booked?<Check size={15}/>:<Clock3 size={14}/>}{b.booked?"已预约":"待预约"}</button>
          <button className="icon book-edit" aria-label={"编辑预约"+b.name} onClick={()=>open(b)}><Pencil size={16}/></button>
        </article>;
      })}</div>
    </section>)}
    {!!days.length&&<p className="book-foot">点状态可更新记录。实际预约请直接联系店铺。</p>}
    {draft&&<Modal title={removing?"移除这条预约？":draft.id?"编辑预约":"添加预约"} close={()=>setDraft(null)}>
      {removing?<><p>将从清单移除「{draft.name}」。如需取消实际预约，请联系店铺。</p>
        <div className="actions"><button className="secondary" onClick={()=>setRemoving(false)}>返回</button><button className="primary red" onClick={remove}>确认移除</button></div></>:
      <form className="book-form" onSubmit={save}>
        <label>店铺或活动名称<input required data-first maxLength={60} placeholder="例如，海边的日落餐厅" value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
        <div className="twocol">
          <label>到店日期<input type="date" min="1900-01-01" max="9999-12-31" value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
          <label>到店时间<input type="time" value={draft.time} onChange={e=>setDraft({...draft,time:e.target.value})}/></label>
        </div>
        <div className="twocol">
          <label>谁来预约<div className="select-wrap"><select value={draft.owner} onChange={e=>setDraft({...draft,owner:e.target.value})}>
            <option value="">稍后分配</option>{people.map((p,n)=><option key={p.id} value={p.id}>{n?"她":"我"} · {p.name}</option>)}
          </select><ChevronDown size={16}/></div></label>
          <label>预约状态<div className="select-wrap"><select value={draft.booked?"yes":"no"} onChange={e=>setDraft({...draft,booked:e.target.value==="yes"})}><option value="no">待预约</option><option value="yes">已预约</option></select><ChevronDown size={16}/></div></label>
        </div>
        <label>预约链接或电话<input maxLength={512} placeholder="粘贴链接、电话或其他联系方式" value={draft.contact} onChange={e=>setDraft({...draft,contact:e.target.value})}/></label>
        <label>地址<input maxLength={160} placeholder="分店名称、街道或楼层" value={draft.address} onChange={e=>setDraft({...draft,address:e.target.value})}/></label>
        <label>备注<input maxLength={300} placeholder="例如，提前 7 天开放，两人靠窗位" value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})}/></label>
        <p className="hint">只保存清单记录，不会代你向店铺提交预约。</p>
        {error&&<div className="error" role="alert">{error}</div>}
        <div className="actions">
          {draft.id&&<button type="button" className="danger icon" aria-label="移除预约" onClick={()=>setRemoving(true)}><Trash2 size={18}/></button>}
          <button type="button" className="secondary" onClick={()=>setDraft(null)}>取消</button>
          <button className="primary" type="submit">保存预约</button>
        </div>
      </form>}
    </Modal>}
  </section>;
}
