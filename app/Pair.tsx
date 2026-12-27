import { uniqueId } from "./transport";
import { useState, type FormEvent } from "react";
import { ChevronDown, UsersRound, Clock3 } from "lucide-react";
import { Avatar } from "./art";
import { batchLimit, type Item, type Tag } from "./trip";
import { parseList, validateList } from "./batch";

export const roleName=(index:number)=>index===0?"我来带":"她来带";
export function assignments(people:Tag[]){
  return [{id:"",name:"稍后分配"},...people.map((p,n)=>({id:p.id,name:roleName(n)})),{id:"both",name:"各带各的"}];
}
export function PersonChoice({people,value,select,label}:{people:Tag[];value:string;select:(id:string)=>void;label:string}){
  return <div className="assign-options" role="group" aria-label={label}>
    {assignments(people).map((p,n)=>
      <button type="button" key={p.id} aria-pressed={p.id===value} onClick={()=>select(p.id)}>
        {n===0?<Clock3/>:n===3?<UsersRound/>:<Avatar person={people[n-1]} size={23}/>}
        {p.name}
      </button>
    )}
  </div>;
}

type PairProps={
  members:Tag[]; self:number; close:()=>void;
  save:(updates:Pick<Tag,"id"|"name">[],slot:number)=>void;
};
export function PairSettings({members,self,save,close}:PairProps){
  const [before]=useState(members);
  const [names,setNames]=useState(before.map(p=>p.name));
  const [slot,setSlot]=useState(self);
  const [error,setError]=useState("");
  const submit=(e:FormEvent)=>{
    e.preventDefault();
    const trimmed=names.map(n=>n.trim());
    if(trimmed.some(n=>!n))return setError("请填好两个人的昵称");
    const updates=before.flatMap((p,i)=>trimmed[i]!==p.name?[{id:p.id,name:trimmed[i]}]:[]);
    if(new Set(members.map(p=>updates.find(u=>u.id===p.id)?.name??p.name)).size!==2)return setError("请使用两个不同的昵称");
    save(updates,slot);
  };
  return <form onSubmit={submit}>
    <p>点选自己的头像。昵称会同步到清单，谁是「我」只记在这台设备上。</p>
    <div className="pair-edit">{members.map((m,n)=><div key={m.id}>
      <button type="button" aria-label={"我是"+names[n]} aria-pressed={slot===n} onClick={()=>setSlot(n)}>
        <Avatar person={{...m,name:names[n].trim()||m.name}} size={32}/>
        {slot===n?"这是我":"选为我"}
      </button>
      <input aria-label={"第"+(n+1)+"位昵称"} placeholder="昵称" maxLength={12} value={names[n]} onChange={e=>{setError("");setNames(names.map((s,k)=>k===n?e.target.value:s))}}/>
    </div>)}</div>
    {error&&<div className="error" role="alert">{error}</div>}
    <div className="actions"><button type="button" className="secondary" onClick={close}>取消</button><button className="primary">保存分工设置</button></div>
  </form>;
}

type BulkProps={
  people:Tag[]; items:Item[]; categories:Tag[]; initialOwner:string; initialCategory:string;
  save:(items:Item[])=>boolean; close:()=>void;
};
export function BulkForm({people,items,categories,initialOwner,initialCategory,save,close}:BulkProps){
  const [raw,setRaw]=useState("");
  const [person,setPerson]=useState(initialOwner);
  const [category,setCategory]=useState(initialCategory);
  const [overrides,setOverrides]=useState<Record<string,{owner?:string;category?:string}>>({});
  const [failed,setFailed]=useState(false);
  const catExists=(value?:string)=>categories.some(c=>c.id===value);
  const cat=catExists(category)?category:"";
  const rows=parseList(raw,people,categories,person,cat).map(r=>{
    const custom=overrides[r.key];
    return {...r,owner:custom?.owner??r.owner,category:custom?.category&&catExists(custom.category)?custom.category:r.category};
  });
  const error=validateList(rows,items.length);
  const existing=new Set(items.map(i=>JSON.stringify([i.owner,i.name.toLowerCase()])));
  const duplicates=new Set<string>();
  for(const r of rows){
    const key=JSON.stringify([r.owner,r.name.toLowerCase()]);
    if(existing.has(key))duplicates.add(r.key);
    existing.add(key);
  }
  function update(key:string,value:{owner?:string;category?:string}){
    setOverrides(prev=>({...prev,[key]:{...prev[key],...value}}));
  }
  function submit(e:FormEvent){
    e.preventDefault();
    if(!rows.length||error)return;
    const ready=rows.map(({name,qty,owner,category})=>({id:uniqueId(),name,qty,owner,category,done:false,note:""}));
    if(!save(ready))setFailed(true);
  }
  return <form className="bulk" onSubmit={submit}>
    <div className="bulk-top">
      <span>默认分工</span>
      <div className="cat-choice">
        <select value={cat} aria-label="批量设置分类" onChange={e=>{
          setCategory(e.target.value);
          setOverrides(prev=>Object.fromEntries(Object.entries(prev).map(([k,v])=>[k,{owner:v.owner}])));
        }}>
          <option value="">自动分类</option>{categories.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}
        </select><ChevronDown size={14}/>
      </div>
    </div>
    <PersonChoice people={people} label="默认携带人" value={person} select={id=>{
      setPerson(id);
      setOverrides(prev=>Object.fromEntries(Object.entries(prev).map(([k,v])=>[k,{category:v.category}])));
    }}/>
    <textarea data-first rows={4} aria-label="批量输入物品" placeholder={"充电宝、相机、洗面奶\n短袖 ×3、雨伞、护照"} value={raw} onChange={e=>{setRaw(e.target.value);setFailed(false);if(!e.target.value.trim())setOverrides({})}}/>
    <p className="hint">换行或用顿号分隔，最多 {batchLimit} 项。选「各带各的」时数量按每人计算。</p>
    {error?<div className="error" role="alert">{error}</div>:!!rows.length&&<>
      <div className="bulk-stats" aria-live="polite">
        {assignments(people).map(p=>{const n=rows.filter(i=>i.owner===p.id).length;return n?<span key={p.id}>{p.name} {n} 项</span>:null})}
      </div>
      <div className="preview-items">{rows.map(row=>
        <div className="preview-item" key={row.key}>
          <div>{row.name}{row.qty>1&&<small> ×{row.qty}</small>}{duplicates.has(row.key)&&<small className="duplicate">同名</small>}</div>
          <div className="cat-choice">
            <select aria-label={row.name+"分类"} value={row.category} onChange={e=>update(row.key,{category:e.target.value})}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><ChevronDown size={12}/>
          </div>
          <div className="cat-choice pick-owner">
            <select aria-label={row.name+"由谁带"} value={row.owner} onChange={e=>update(row.key,{owner:e.target.value})}>
              {assignments(people).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select><ChevronDown size={12}/>
          </div>
        </div>
      )}</div>
      {!!duplicates.size&&<p className="hint">同一人有同名物品，添加后会分别保留。</p>}
    </>}
    {failed&&<div className="error" role="alert">未能添加，请检查分类和剩余容量。</div>}
    <div className="actions">
      <button className="secondary" type="button" onClick={close}>取消</button>
      <button type="submit" className="primary" disabled={!!error||!rows.length}>{!rows.length||error?"确认添加":"添加 "+rows.length+" 项"}</button>
    </div>
  </form>;
}
