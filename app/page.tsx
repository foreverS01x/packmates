"use client";

import { uniqueId } from "./transport";
import { useState, useRef, useCallback, useEffect, type FormEvent } from "react";
import {
  CalendarDays, Check, ChevronDown, CloudCheck, CloudOff, Copy, Ellipsis,
  Link2, LoaderCircle, Minus, Pencil, Plus, Search, Trash2, UserRoundPlus,
  Volume2, VolumeX, X, ListChecks, SlidersHorizontal, Luggage, Undo2, CirclePlus, ListPlus, ArrowRightLeft, CalendarClock, UsersRound, Clock3, ArrowUp
} from "lucide-react";
import { CategoryIcon, Avatar } from "./art";
import { Modal } from "./Modal";
import { Bookings } from "./Bookings";
import { parseList, validateList } from "./batch";
import { packingTasks, tokenPattern, type Item, type Tag, type Details, type Action } from "./trip";
import { BulkForm, PairSettings, PersonChoice, roleName } from "./Pair";
import { useTrip } from "./useTrip";
import { backupURL, invitationKey, inviteURL, mainURL, pagesReady, pagesURL } from "./links";
import { Entry } from "./Entry";
import { usePreference } from "./usePreference";
import { cue } from "./effects";
import { Appearance, useGlassLight } from "./Light";

type Panel = "batch"|"share"|"details"|"item"|"members"|"categories"|"clear"|"delete"|"filter";
type Notice = { message:string; undo?:()=>void };
const emptyItem:Item={id:"",name:"",qty:1,owner:"",category:"",done:false,note:""};
const statuses=["全部","待打包","已打包"];
const displayDate=(value:string,year=true)=>{
  const [y,m,d]=value.split("-");
  return (year?y+"年":"")+Number(m)+"月"+Number(d)+"日";
};
const duration=(a:string,b:string)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
const difference=<T extends object,>(old:T,draft:T)=>Object.fromEntries(Object.entries(draft).filter(([k,v])=>old[k as keyof T]!==v)) as Partial<T>;

function Pick({value,onChange,options,label}:{value:string; onChange:(v:string)=>void; options:Tag[];label:string}){
  return <div className="select-wrap"><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
    {options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
  </select><ChevronDown size={16}/></div>;
}
const unassigned:Tag={id:"",name:"未分配",color:0};
const everyone:Tag={id:"all",name:"全部成员",color:0};
const allCats:Tag={id:"all",name:"全部物品",color:0};

export default function Home(){
  const [notice,setNotice]=useState<Notice>();
  const timer=useRef(0);
  const notify=useCallback((message:string,undo?:()=>void)=>{
    clearTimeout(timer.current);
    setNotice({message,undo});
    timer.current=window.setTimeout(()=>setNotice(undefined),undo?6500:3300);
  },[]);
  const {trip,link,status,send,incoming,entry:entryState,connectionError}=useTrip(notify);
  useGlassLight(entryState==="ready");
  const {members,items,categories,title,start,end}=trip;
  const [identity,setIdentity]=usePreference("packtrip-view-"+(link?new URL(link).hash:""),"");
  const self=identity==="1"?1:0;
  const [mobileSlot,setMobileSlot]=useState(0);
  const [unclaimedOpen,setUnclaimedOpen]=useState(true);
  const [bookingView,setBookingView]=useState(false);
  const [quickText,setQuickText]=useState("");
  const [bulkOwner,setBulkOwner]=useState("");
  const people=[members[self],members[1-self]];
  const [cat,setCat]=useState("all"), [who,setWho]=useState("all"), [tab,setTab]=useState(0);
  const [search,setSearch]=useState(false),[query,setQuery]=useState("");
  const [panel,setPanel]=useState<Panel|null>(null);
  const [copied,setCopied]=useState(false);
  const [shareTarget,setShareTarget]=useState(backupURL?"backup":pagesReady?"pages":"site");
  const [joinLink,setJoinLink]=useState("");
  const shareLink=link?inviteURL(shareTarget==="backup"?backupURL:shareTarget==="pages"?pagesURL:mainURL,new URL(link).hash):"";
  const [soundValue,setSound]=usePreference("packtrip-sound","no");
  const sound=soundValue==="yes";
  const [item,setItem]=useState<Item>(emptyItem);
  const original=useRef<Item>(emptyItem);
  const [details,setDetails]=useState<Details>({title,start,end});
  const beforeDetails=useRef<Details>({title,start,end});
  const [entry,setEntry]=useState<Tag>(unassigned);
  const [deleting,setDeleting]=useState<string>();
  const [folded,setFolded]=useState<Set<string>>(new Set());
  function unfold(id:string){
    setFolded(previous=>{const next=new Set(previous);next.delete(id);return next});
  }
  function toggleGroup(id:string){
    setFolded(previous=>{
      const next=new Set(previous);
      if(next.has(id))next.delete(id);else next.add(id);
      return next;
    });
  }
  const [rowMenu,setRowMenu]=useState<string>();
  const [error,setError]=useState("");
  const [lastFocus,setLastFocus]=useState("");
  const linkInput=useRef<HTMLInputElement>(null);
  const searchInput=useRef<HTMLInputElement>(null);
  const tagInput=useRef<HTMLInputElement>(null);
  const activeCat=categories.some(x=>x.id===cat)?cat:"all";
  const activeWho=members.some(x=>x.id===who)?who:"all";
  const nights=duration(start,end);
  const tasks=packingTasks(trip);
  const count=bookingView?trip.bookings.length:tasks.length;
  const packed=bookingView?trip.bookings.filter(b=>b.booked).length:tasks.filter(i=>i.done).length;
  const progressTitle=bookingView?"预约进度":"打包进度";
  const percent=packed&&packed===count?100:count?Math.min(99,Math.round(packed/count*100)):0;
  const match=tasks.filter(i=>(activeCat==="all"||activeCat===i.category)&&(activeWho==="all"||activeWho===i.carrier)&&(i.name+" "+i.note).toLowerCase().includes(query.trim().toLowerCase()));
  const results=match.filter(i=>tab===0||i.done===(tab===2));
  const hasFilters=activeCat!=="all"||activeWho!=="all"||query.trim()!==""||tab!==0;
  const unclaimed=results.filter(i=>!i.owner);
  const sections=people.map((p,index)=>{
    const total=match.filter(i=>i.carrier===p.id);
    const done=total.filter(i=>i.done).length;
    const section=results.filter(i=>i.carrier===p.id);
    return {p,index,total,done,section,label:roleName(index),progress:(total.length?done/total.length:0)*100+"%"};
  }).filter(s=>activeWho==="all"||activeWho===s.p.id);
  const shown=sections.length===1?sections[0].index:mobileSlot;
  const group="categories";
  const groupLabel="分类";
  const newTag=():Tag=>({id:"",name:"",color:trip[group].length%12});

  useEffect(()=>{
    const click=(event:Event)=>{if(!(event.target as Element)?.closest(".row-menu"))setRowMenu(undefined)};
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setRowMenu(undefined)};
    window.addEventListener("pointerdown",click);
    window.addEventListener("keydown",key);
    return ()=>{window.removeEventListener("pointerdown",click);window.removeEventListener("keydown",key)}
  },[]);
  function open(p:Panel){
    setRowMenu(undefined);setError("");setCopied(false);setDeleting(undefined);setJoinLink("");
    if(p==="details"){beforeDetails.current={title,start,end};setDetails({title,start,end})}
    if(p==="categories")setEntry({id:"",name:"",color:trip[p].length%12});
    setPanel(p);
  }
  const close=()=>{setPanel(null);setError("")};
  const play=(type:"toggle"|"success"|"tap")=>{if(sound)cue(type)};
  const reset=()=>{setFolded(new Set());setCat("all");setWho("all");setTab(0);setQuery("");setSearch(false)};
  function quickAdd(e:FormEvent){
    e.preventDefault();
    const rows=parseList(quickText,people,categories,"",activeCat==="all"?"":activeCat);
    const issue=validateList(rows,items.length);
    if(issue||!rows.length)return notify(issue||"请写下物品名称");
    const added=rows.map(({name,qty,category,owner})=>({id:uniqueId(),name,qty,category,owner,note:"",done:false}));
    if(send({type:"batch",items:added})){
      setQuickText("");reveal(added);play("tap");
      notify(added.length===1?"已记下「"+added[0].name+"」":"已记下 "+added.length+" 项物品");
    }
  }
  function openItem(i?:Item,owner?:string){
    const next=i||{...emptyItem,category:activeCat==="all"?categories[0].id:activeCat,owner:owner??""};
    original.current=next;setItem(next);open("item");
  }
  function openBatch(owner?:string){
    setBulkOwner(owner??"");open("batch");
  }
  function reveal(added:Item[]){
    const first=added[0];
    if(tab===2)setTab(0);
    setQuery("");setSearch(false);
    if(activeCat!=="all"&&added.some(i=>i.category!==activeCat))setCat("all");
    if(activeWho!=="all"&&added.some(i=>i.owner!==activeWho))setWho("all");
    setFolded(new Set());
    if(added.some(i=>!i.owner))setUnclaimedOpen(true);
    if(first.owner&&first.owner!=="both")setMobileSlot(first.owner===people[0].id?0:1);
    setLastFocus(first.id);
    requestAnimationFrame(()=>document.querySelector(".pending-item.flash, .current .line.flash, .group:not(.collapsed) .line.flash")?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"nearest"}));
  }
  function assign(i:Item,owner:string){
    setRowMenu(undefined);
    if(!send({type:"edit",id:i.id,patch:{owner}}))return;
    unfold(owner);setLastFocus(i.id);play("tap");
    if(!owner){setUnclaimedOpen(true);setWho("all");if(tab===2)setTab(0)}
    if(!i.owner&&owner&&owner!=="both")setMobileSlot(owner===people[0].id?0:1);
    const to=people.find(m=>m.id===owner);
    const message=!owner?"已移回待分配":owner==="both"?"已设为各带各的":"已交给"+to?.name;
    notify("「"+i.name+"」"+message,i.owner==="both"||!owner?undefined:()=>{
      send({type:"edit",id:i.id,patch:{owner:i.owner}});
      if(!i.owner)setUnclaimedOpen(true);else unfold(i.owner);
      setLastFocus(i.id);
    });
  }
  function saveCommand(cmd:Action,msg:string){
    if(send(cmd)){close();notify(msg);play("tap");return true}
    setError("未能保存，请检查内容或刷新清单");return false;
  }
  function saveItem(e:FormEvent){
    e.preventDefault();
    if(!item.name.trim())return setError("请输入物品名称");
    const next={...item,name:item.name.trim(),note:item.note.trim()};
    if(!item.id){
      const id=uniqueId();
      if(saveCommand({type:"create",item:{...next,id}},"已添加「"+next.name+"」"))reveal([{...next,id}]);
    }else if(saveCommand({type:"edit",id:item.id,patch:difference(original.current,next)},"物品已更新")){
      unfold(next.owner);
      if(next.owner!==original.current.owner){
        if(!next.owner){setUnclaimedOpen(true);if(tab===2)setTab(0)}
        else if(next.owner!=="both")setMobileSlot(next.owner===people[0].id?0:1);
        setLastFocus(next.id);
        if(activeWho!=="all"&&next.owner!==activeWho)setWho("all");
      }
    }
  }
  function removeItem(){
    const current=items.find(i=>i.id===item.id);
    if(!current)return close();
    if(send({type:"remove",id:item.id})){
      close();notify("已删除「"+current.name+"」",()=>send({type:"create",item:{...current,id:uniqueId()}}));
    }
  }
  function saveInfo(e:FormEvent){
    e.preventDefault();
    if(!details.title.trim())return setError("请输入行程名称");
    if(details.end<details.start)return setError("结束日期不能早于出发日期");
    saveCommand({type:"details",patch:difference(beforeDetails.current,{...details,title:details.title.trim()})},"行程已更新");
  }
  function saveEntry(e:FormEvent){
    e.preventDefault();
    const name=entry.name.trim();
    if(!name)return setError("请输入"+groupLabel+"名称");
    if(trip[group].some(t=>t.name===name&&t.id!==entry.id))return setError("这个名称已存在");
    if(send({type:"tag",group,entry:{...entry,name,id:entry.id||uniqueId()}})){
      setError("");setEntry({...newTag(),color:(trip[group].length+(entry.id?0:1))%12});play("tap");tagInput.current?.focus();
    }
  }
  async function copy(){
    setError("");
    try{
      await navigator.clipboard.writeText(shareLink);
    }catch{
      linkInput.current?.select();
      if(!document.execCommand("copy"))return setError("请长按上方链接复制");
    }
    setCopied(true);play("success");
  }
  function join(e:FormEvent){
    e.preventDefault();
    const key=invitationKey(joinLink);
    if(!tokenPattern.test(key))return setError("请粘贴包含 # 和后面整串字符的清单链接");
    if(status!=="已同步")return setError("请等当前修改同步完成后再切换清单");
    if(location.hash==="#"+key){close();notify("你已在这份清单中");return}
    location.hash=key;
  }
  const actions=(label:string)=><div className="actions"><button type="button" className="secondary" onClick={close}>取消</button><button className="primary" type="submit">{label}</button></div>;
  const errorText=error&&<div className="error" role="alert">{error}</div>;
  const scoped=activeWho!=="all"||activeCat!=="all";
  const ownerFilter=<Pick label="按负责人筛选" value={activeWho} onChange={value=>{setWho(value);setFolded(new Set())}} options={[everyone,...people.map((m,n)=>({...m,name:roleName(n)+" · "+m.name}))]}/>;
  const searchButton=<button className={"icon search-button "+(search?"selected":"")} onClick={()=>{if(search){setQuery("");setSearch(false)}else{setSearch(true);requestAnimationFrame(()=>searchInput.current?.focus())}}} aria-label={search?"关闭搜索":"搜索物品"}>{search?<X/>:<Search/>}</button>;
  const addButton=<button className="primary add" onClick={()=>openItem()}><Plus size={19}/><span>添加物品</span></button>;
  const statusIcon=status==="已同步"?<CloudCheck size={18}/>:status==="等待重连"?<CloudOff size={18}/>:<LoaderCircle className="spin" size={17}/>;
  const openShare=()=>open("share");
  if(entryState!=="ready")return <Entry state={entryState} connectionError={connectionError}/>;
  return <>
    <div className="ambient" aria-hidden="true"/>
    <header><div className="wrap top">
      <button className="brand" onClick={()=>{reset();setBookingView(false);window.scrollTo({top:0})}} aria-label="一起装箱，返回全部物品"><picture><img width="32" height="32" src="./favicon.svg" alt=""/></picture>一起装箱</button>
      <div className="top-actions">
        <span className={"sync "+(status==="等待重连"?"offline":"")} aria-live="polite">{statusIcon}<span>{status}</span></span>
        <button className="icon sound" title={sound?"关闭提示音":"开启提示音"} aria-label={sound?"关闭提示音":"开启提示音"} aria-pressed={sound} onClick={()=>{
          if(!sound)cue("toggle");setSound(sound?"no":"yes");notify(sound?"已关闭提示音":"已开启提示音")
        }}>{sound?<Volume2/>:<VolumeX/>}</button>
        <Appearance sound={sound}/>
        <span className="sep"/>
        {members.length>0&&<button className="avatars" onClick={()=>open("members")} aria-label="管理同行成员" title="管理同行成员">
          {members.map(m=><Avatar key={m.id} person={m} size={32}/>)}
        </button>}
        <button className="invite lens" onClick={openShare}><UserRoundPlus size={18}/>邀请好友</button>
      </div>
    </div></header>
    <main className="wrap">
      {status==="等待重连"&&<div role="alert" className="warning">暂时连不上共享清单，正在重试。同步前请保持页面打开。</div>}
      <section className="overview" aria-label="行程概览">
        <div className="trip">
          <div className="title-line"><h1>{title}</h1>
            <button aria-label="编辑行程" title="编辑行程" className="icon edit" onClick={()=>open("details")}><Pencil size={17}/></button>
          </div>
          <div className={"dates"+(nights>30||start.slice(0,4)!==end.slice(0,4)?" extended":"")}><CalendarDays size={17}/><span>{displayDate(start)}{nights>0&&" – "+displayDate(end,start.slice(0,4)!==end.slice(0,4))}</span><b/><span>{nights===0?"当天往返":nights+1+" 天 "+nights+" 晚"}</span></div>
        </div>
        <div className="progress">
          <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={progressTitle} className="ring">
            <svg viewBox="0 0 80 80" fill="none">
              <defs><linearGradient id="progress-stroke" x1=".15" y1="0" x2=".7" y2="1">
                <stop stopColor="var(--deep)"/><stop offset=".55" stopColor="var(--primary)"/><stop offset="1" stopColor="var(--highlight)"/>
              </linearGradient></defs>
              <circle cx="40" cy="40" r="35.5" pathLength="100"/>
              <circle cx="40" cy="40" r="35.5" pathLength="100" strokeDasharray="100" strokeDashoffset={100-percent} strokeLinecap="round" opacity={percent?1:0}/>
            </svg>
            <span key={percent}>{percent}<small>%</small></span>
          </div>
          <div className="progress-text"><strong>{percent===100?"全部就绪":progressTitle}</strong><span>{bookingView?"已预约":"已打包"} {packed} / {count} 项</span></div>
        </div>
      </section>
      <section className="list" aria-label="旅行清单" id="list">
        {incoming&&!identity&&<div className="set-view">
          <span>哪位是你？</span>
          {members.map((m,n)=><button key={m.id} type="button" onClick={()=>{setIdentity(String(n));setMobileSlot(0);notify("已在这台设备上切换为"+m.name)}}>
            <Avatar person={m} size={25}/><span>{m.name}</span>
          </button>)}
        </div>}
        <div className="view-switch" role="group" aria-label="清单类型">
          <button aria-pressed={!bookingView} onClick={()=>{setBookingView(false);play("tap")}}><Luggage/>行李清单</button>
          <button aria-label="预约清单" aria-pressed={bookingView} onClick={()=>{setBookingView(true);setRowMenu(undefined);play("tap")}}><CalendarClock/>预约清单{trip.bookings.some(b=>!b.booked)&&<span>{trip.bookings.filter(b=>!b.booked).length}</span>}</button>
        </div>
        {bookingView?<Bookings bookings={trip.bookings} people={people} send={send} notify={notify} play={play}/>:<>
        <div className="sticky">
          <div className="toolbar">
            <nav className="lens" aria-label="打包状态" style={{"--tab":tab} as React.CSSProperties}>{statuses.map((s,i)=>
              <button key={s} className={tab===i?"chosen":""} onClick={()=>{setTab(i);setFolded(new Set());play("tap")}} aria-pressed={tab===i}>{s}<span aria-hidden="true">{i===0?match.length:match.filter(it=>it.done===(i===2)).length}</span></button>
            )}</nav>
            <div className="tools">
              <div className="utility lens">
                {searchButton}
                <button className={"icon filters "+(scoped?"selected":"")} title="筛选和管理" aria-label="筛选和管理" onClick={()=>open("filter")}><SlidersHorizontal size={20}/></button>
              </div>
              <button className="batch-open lens" aria-label="批量添加" onClick={()=>openBatch()}><ListPlus size={19}/><span>批量<span>添加</span></span></button>
              {addButton}
            </div>
          </div>
          {search&&<div className="search-field"><Search size={18}/><input ref={searchInput} placeholder="搜索物品或备注" value={query} onKeyDown={e=>{if(e.key==="Escape"){setSearch(false);setQuery("")}}} onChange={e=>{setQuery(e.target.value);setFolded(new Set())}}/></div>}
          {scoped&&<div className="scope">
            {activeCat!=="all"&&<button onClick={()=>setCat("all")}>{categories.find(c=>c.id===activeCat)?.name}<X size={14}/></button>}
            {activeWho!=="all"&&<button onClick={()=>setWho("all")}>{members.find(m=>m.id===activeWho)?.name||"未分配"}<X size={14}/></button>}
          </div>}
        </div>
        {(!hasFilters||!!unclaimed.length)&&<section className="inbox" aria-label="待分配物品">
          <div className="group-items">
            {!hasFilters&&<form onSubmit={quickAdd} className="quick-add">
              <CirclePlus size={21}/>
              <input aria-label="快速记下物品" placeholder="先记下物品，稍后分配谁来带" value={quickText} onChange={e=>setQuickText(e.target.value)}/>
              <button className="icon" disabled={!quickText.trim()} type="submit" aria-label="记下物品"><ArrowUp size={19}/></button>
            </form>}
            {!!unclaimed.length&&<>
              <button className="pending-title" aria-expanded={unclaimedOpen} onClick={()=>setUnclaimedOpen(!unclaimedOpen)}>
                待分配 <span>{unclaimed.length}</span><ChevronDown size={15}/>
              </button>
              {unclaimedOpen&&unclaimed.map(i=><div className={"pending-item"+(i.id===lastFocus?" flash":"")} key={i.id}>
                <button className="pending-name" onClick={()=>openItem(i)}>{i.name}{i.qty>1?" ×"+i.qty:""}{i.previousOwner&&<small>原由{ i.previousOwner }携带</small>}{i.note&&<small>{i.note}</small>}</button>
                <div className="assign-now" role="group" aria-label={i.name+"分工"}>
                  {people.map((p,n)=><button key={p.id} aria-label={i.name+"，"+roleName(n)} onClick={()=>assign(i,p.id)}>{roleName(n)}</button>)}
                  <button aria-label={i.name+"，各带各的"} onClick={()=>assign(i,"both")}>各带各的</button>
                </div>
                <button className="icon" aria-label={"删除"+i.name} onClick={()=>{setItem(i);open("delete")}}><Trash2 size={15}/></button>
              </div>)}
            </>}
          </div>
        </section>}
          <div className={"mobile-pair"+(sections.length===1?" single":"")} aria-label="选择携带人">
            {sections.map(({p,index,total,done,label,progress})=>
              <button key={p.id} className={"mobile-person slot"+p.color%2+(shown===index?" active":"")} aria-label={label+"，"+p.name+"，已打包 "+done+" / "+total.length} aria-pressed={shown===index} onClick={()=>{
                setMobileSlot(index);unfold(p.id);setRowMenu(undefined);play("tap");
                const rows=document.querySelector(".pair-rows");
                if(rows&&rows.getBoundingClientRect().top<125)rows.scrollIntoView({block:"start"});
              }}>
                <Avatar person={p} size={31}/>
                <span className="mobile-meta"><strong>{label}</strong><small>{p.name}</small></span>
                <span className="mobile-score">{done}/{total.length}</span>
                <span className="meter"><i style={{width:progress}}/></span>
              </button>
            )}
          </div>

        <div className={"rows pair-rows"+(sections.length===1?" single":"")}>
          {sections.map(({p,index,total,done,section,label,progress})=>{
            const collapsed=folded.has(p.id);
            const other=people[1-index];
            return <section className={"group slot"+p.color%2+(shown===index?" current":"")+(collapsed?" collapsed":"")} key={p.id} aria-label={label}>
              <div className="group-head">
                <button className="profile" onClick={()=>open("members")} aria-label={"设置"+p.name+"的昵称和身份"} title="双人设置"><Avatar person={p} size={40}/></button>
                <h2><button aria-expanded={!collapsed} onClick={()=>toggleGroup(p.id)}>
                  <span className="group-name">{label}</span><span className="owner-name">{p.name}</span><ChevronDown size={15}/>
                </button></h2>
                <div className="person-progress" aria-label={"已打包 "+done+" / "+total.length+" 项"}>
                  <span>{done} / {total.length}</span>
                  <span className="meter"><i style={{width:progress}}/></span>
                </div>
                <button className="icon quick" aria-label={"给"+p.name+"添加物品"} title={"给"+p.name+"添加物品"} onClick={()=>openItem(undefined,p.id)}><Plus size={19}/></button>
              </div>
              <div className="group-items">{section.map(i=>{
              const category=categories.find(c=>c.id===i.category)!;
              const menuKey=p.id+":"+i.id;
              return <div key={i.id} className={"row line "+(i.done?"packed ":"")+(i.id===lastFocus?"flash":"")}>
                <div className="item">
                  <button role="checkbox" aria-label={i.name} aria-checked={i.done} className="box" onClick={()=>{
                    if(send({type:"pack",id:i.id,carrier:p.id,done:!i.done})){
                      const complete=!i.done&&packed+1===count;
                      play(complete?"success":"toggle");
                      if(complete)notify("行李都装好了，旅途愉快！");
                    }
                  }}>{i.done&&<Check size={15} strokeWidth={3}/>}</button>
                  <button className="name" onClick={()=>openItem(i)} title={i.name}><span>{i.name}</span>{i.note&&<small>{i.note}</small>}</button>
                  {i.qty>1&&<button className="qty" title="编辑数量" onClick={()=>openItem(i)}><span>×</span> {i.qty}</button>}
                </div>
                <button className="row-cat" aria-label={i.name+"分类，"+category.name} title={category.name} onClick={()=>openItem(i)}>
                  <span className={"tile tone"+category.color%6}><CategoryIcon index={category.color} size={16}/></span><small>{category.name}</small>
                </button>
                {i.owner==="both"?<button className="shared-badge" aria-label={i.name+"，各带各的，编辑分工"} title="各带各的，分别勾选" onClick={()=>openItem(i)}><UsersRound size={15}/><span>各自</span></button>:<button className="icon move" title={"交给"+other.name+"带"} aria-label={"把"+i.name+"交给"+other.name} onClick={()=>assign(i,other.id)}><ArrowRightLeft size={17}/></button>}
                <div className="row-menu">
                  <button className="icon" aria-label={i.name+"更多操作"} aria-expanded={rowMenu===menuKey} onClick={()=>setRowMenu(rowMenu===menuKey?undefined:menuKey)}><Ellipsis size={20}/></button>
                  {rowMenu===menuKey&&<div className="popover">
                    {i.owner==="both"?<button onClick={()=>assign(i,p.id)}><ArrowRightLeft size={15}/>{index?"只由她带":"只由我带"}</button>:<>
                      <button onClick={()=>assign(i,other.id)}><ArrowRightLeft size={15}/>{index?"改为我带":"交给她带"}</button>
                      <button onClick={()=>assign(i,"both")}><UsersRound size={15}/>各带各的</button>
                    </>}
                    <button onClick={()=>assign(i,"")}><Clock3 size={15}/>移回待分配</button>
                    <button onClick={()=>openItem(i)}><Pencil size={15}/>编辑物品</button>
                    <button className="danger" onClick={()=>{setItem(i);open("delete")}}><Trash2 size={15}/>删除物品</button>
                  </div>}
                </div>
              </div>
              })}
              {!section.length&&<div className="empty">
                {tab===1&&total.length?<ListChecks/>:<Luggage/>}
                <h3>{!hasFilters?"还没有物品":tab===1&&total.length?"都装好啦！":tab===2&&total.length?"还没有打包的物品":"没有符合条件的物品"}</h3>
                {hasFilters?<button onClick={reset} className="textbtn">查看全部物品</button>:<button onClick={()=>openBatch(p.id)} className="textbtn">批量添加</button>}
              </div>}
              {!!section.length&&<button className="person-add" onClick={()=>openItem(undefined,p.id)}><CirclePlus size={18}/>添加物品</button>}
              </div>
            </section>;
          })}
          </div>
          <button className="manage-link" onClick={()=>open("categories")}>管理分类</button>
        </>}
        </section>
    </main>
    {panel==="batch"&&<Modal title="批量添加" close={close}>
      <BulkForm people={people} categories={categories} items={items} initialOwner={bulkOwner} initialCategory={activeCat==="all"?"":activeCat}
        save={added=>{
          const pending=added.filter(i=>!i.owner).length;
          const message="已添加 "+added.length+" 项"+(pending?"，"+pending+" 项待分配":"");
          if(!saveCommand({type:"batch",items:added},message))return false;
          reveal(added);return true;
        }} close={close}/>
    </Modal>}
    {panel==="members"&&<Modal title="双人设置" close={close}>
      <PairSettings members={members} self={self} close={close} save={(updates,slot)=>{
        if(updates.length&&!send({type:"rename",updates}))return setError("设置未能保存，请检查昵称");
        setIdentity(String(slot));setMobileSlot(0);setWho("all");setFolded(new Set());close();notify("已更新双人设置");play("tap");
      }}/>{errorText}
    </Modal>}
    {panel==="share"&&<Modal title="共享清单" close={close}>
      <div className="share-trip"><Link2/><div><strong>{title}</strong><p>请发完整链接，保留 # 后的邀请码。拿到链接的人都能编辑这份清单和预约，请只发给同行的朋友。</p></div></div>
      {pagesReady&&<div className="share-target" role="group" aria-label="选择分享入口">
        {backupURL&&<button aria-pressed={shareTarget==="backup"} onClick={()=>{setShareTarget("backup");setCopied(false)}}>微信优先</button>}
        <button aria-pressed={shareTarget==="pages"} onClick={()=>{setShareTarget("pages");setCopied(false)}}>GitHub</button>
        <button aria-pressed={shareTarget==="site"} onClick={()=>{setShareTarget("site");setCopied(false)}}>原网站</button>
      </div>}
      <label>清单链接<input ref={linkInput} className="share-link" readOnly value={shareLink} onClick={e=>e.currentTarget.select()}/></label>
      {errorText}
      <button disabled={!shareLink||status!=="已同步"} className="primary wide" onClick={copy}>{copied?<Check/>:<Copy/>}{status!=="已同步"?"等待同步完成":copied?"链接已复制":"复制清单链接"}</button>
      <details className="join-list"><summary>已有邀请链接？打开另一份清单</summary>
        <form onSubmit={join}><input type="text" autoComplete="off" spellCheck={false} placeholder="在这里粘贴完整清单链接" aria-label="收到的清单链接" value={joinLink} onChange={e=>{setJoinLink(e.target.value);setError("")}}/><button type="submit" className="secondary">打开</button></form>
      </details>
      <button className="textbtn wide" onClick={()=>open("members")}>双人设置</button>
    </Modal>}
    {panel==="details"&&<Modal title="编辑行程" close={close}>
      <form onSubmit={saveInfo}>
        <label>行程名称<input data-first maxLength={32} required value={details.title} onChange={e=>setDetails({...details,title:e.target.value})}/></label>
        <div className="twocol">
          <label>出发日期<input required type="date" value={details.start} min="1900-01-01" max="9999-12-31" onChange={e=>setDetails({...details,start:e.target.value})}/></label>
          <label>结束日期<input required type="date" min={details.start} max="9999-12-31" value={details.end} onChange={e=>setDetails({...details,end:e.target.value})}/></label>
        </div>{errorText}
        {items.some(i=>i.id.startsWith("demo"))&&<button type="button" className="textbtn clear" onClick={()=>open("clear")}><Trash2 size={15}/>清除示例物品</button>}
        {actions("保存行程")}
      </form>
    </Modal>}
    {panel==="clear"&&<Modal title="清除示例物品？" close={close}>
      <p>将移除最初的示例物品，包括修改过的示例。你们自己添加的物品、分类和成员都会保留。此操作会同步给所有人。</p>
      <div className="actions"><button className="secondary" onClick={()=>open("details")}>取消</button><button className="primary red" onClick={()=>{if(saveCommand({type:"clearDemo"},"已清除示例物品"))reset()}}>确认清除</button></div>
    </Modal>}
    {panel==="delete"&&<Modal title="删除物品？" close={close}>
      <p>{item.owner==="both"?"将从两个人的清单中同时移除":"将从共享清单中移除"}「{item.name}」。</p>
      <div className="actions"><button className="secondary" onClick={close}>取消</button><button className="primary red" onClick={removeItem}>确认删除</button></div>
    </Modal>}
    {panel==="item"&&<Modal title={item.id?"编辑物品":"添加物品"} close={close}>
      <form onSubmit={saveItem}>
        <label>物品名称<input data-first required maxLength={50} placeholder="例如：旅行充电器" value={item.name} onChange={e=>setItem({...item,name:e.target.value})}/></label>
        <div className="pick-label">谁来带</div>
        <PersonChoice people={people} value={item.owner} label="谁来带" select={owner=>setItem({...item,owner})}/>
        {item.owner==="both"&&<p className="assign-hint">两个人的清单里各有一份，分别勾选。编辑物品信息会同步到两份。</p>}
        <label>分类<Pick label="物品分类" value={item.category} onChange={category=>setItem({...item,category})} options={categories}/></label>
        <div className="qty-field">{item.owner==="both"?"每人数量":"数量"}<div>
          <button type="button" className="icon" aria-label="减少数量" disabled={item.qty<=1} onClick={()=>setItem({...item,qty:item.qty-1})}><Minus size={17}/></button>
          <input type="number" aria-label="数量" required min="1" max="999" value={item.qty||""} onChange={e=>setItem({...item,qty:+e.target.value})}/>
          <button type="button" className="icon" aria-label="增加数量" disabled={item.qty>=999} onClick={()=>setItem({...item,qty:item.qty+1})}><Plus size={17}/></button>
        </div></div>
        <label>备注 <span>（选填）</span><input maxLength={160} placeholder="要注意的事情" value={item.note} onChange={e=>setItem({...item,note:e.target.value})}/></label>
        {errorText}{actions(item.id?"保存修改":"添加物品")}
      </form>
    </Modal>}
    {panel==="categories"&&<Modal title="管理物品分类" close={close}>
      <div className="entries">{trip[group].map(t=>{
        const inUse=items.some(i=>i.category===t.id);
        return <div key={t.id} className="tag-row">
          <CategoryIcon index={t.color}/><span>{t.name}</span>
          {deleting===t.id?
            <><button className="textbtn" onClick={()=>setDeleting(undefined)}>取消</button><button className="textbtn danger" onClick={()=>{
              if(send({type:"drop",group,id:t.id})){setEntry(newTag());setError("");setDeleting(undefined)}
            }}>确定移除</button></>:
            <><button className="icon" aria-label={"编辑"+t.name} onClick={()=>{setEntry(t);setError("");tagInput.current?.focus()}}><Pencil size={16}/></button>
            <button className="icon" aria-label={"移除"+t.name} onClick={()=>{
              if(inUse)return setError("请先把这个分类的物品移到其他分类");
              if(categories.length<2)return setError("请至少保留一个分类");
              setDeleting(t.id);setError("")
            }}><Trash2 size={16}/></button></>}
        </div>
      })}</div>
      <form className="new-tag" onSubmit={saveEntry}>
        <input ref={tagInput} required aria-label={groupLabel+"名称"} value={entry.name} placeholder={entry.id?"修改名称":"输入新"+groupLabel+"名称"} maxLength={12} onChange={e=>setEntry({...entry,name:e.target.value})}/>
        {entry.id&&<button type="button" className="icon" onClick={()=>setEntry(newTag())}><X size={17}/></button>}
        <button className="primary" type="submit">{entry.id?"保存":"添加"}</button>
      </form>{errorText}
    </Modal>}
    {panel==="filter"&&<Modal title="筛选和管理" close={close}>
      <label>物品分类<Pick label="按分类筛选" value={activeCat} onChange={value=>{setCat(value);setFolded(new Set())}} options={[allCats,...categories]}/></label>
      <label>负责人{ownerFilter}</label>
      <div className="actions manage"><button className="textbtn" onClick={()=>open("categories")}>管理分类</button><button className="textbtn" onClick={()=>open("members")}>双人设置</button></div>
      <div className="actions"><button className="secondary" onClick={()=>{reset();close()}}>重置筛选</button><button className="primary" onClick={close}>查看结果</button></div>
    </Modal>}
    {notice&&!panel&&<div className="toast" role="status">{notice.message}{notice.undo&&<button onClick={()=>{notice.undo?.();setNotice(undefined)}}><Undo2 size={16}/>撤销</button>}</div>}
  </>;
}
