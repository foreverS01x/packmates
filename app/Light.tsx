import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cue } from "./effects";
import { usePreference } from "./usePreference";

const palettes = [
  {id:"tide",  name:"海盐", bands:["#528cec","#99d9fd","#60e1c5"]},
  {id:"lilac", name:"暮霞", bands:["#9282fa","#e0b7ef","#ffb180"]},
  {id:"pine",  name:"山茶", bands:["#228476","#c5dfb7","#ffab7b"]},
  {id:"ink",   name:"银雾", bands:["#576378","#b4c0d2","#f3eae2"]},
] as const;
type PaletteId=typeof palettes[number]["id"];
const preference = "packtrip-appearance";

export function Appearance({sound}:{sound:boolean}) {
  const [preferenceValue,setPalette]=usePreference(preference,"tide");
  const palette=palettes.find(p=>p.id===preferenceValue)?.id??"tide";
  const [expanded, setExpanded]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    document.documentElement.setAttribute("data-tone",palette);
  },[palette]);
  useEffect(()=>{
    if(!expanded)return;
    const outside=(e:PointerEvent)=>{
      if(!root.current?.contains(e.target as Node)) setExpanded(false);
    };
    const key=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){setExpanded(false);trigger.current?.focus()}
    };
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",key);
    return ()=>{
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("keydown",key);
    };
  },[expanded]);
  function choose(value:PaletteId){
    if(value!==palette){
      setPalette(value);
      if(sound)cue("tap");
    }
    setExpanded(false);
    trigger.current?.focus({preventScroll:true});
  }
  return <div className="appearance" ref={root} onBlur={e=>{
    if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node))setExpanded(false)
  }}>
    <button className="icon color-button" ref={trigger} type="button" title="更换配色" aria-label="更换配色" aria-controls="colors" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
      <span className="color-wheel"/>
    </button>
    {expanded&&<div id="colors" className="palettes lens" role="group" aria-label="界面配色">
      <div className="palette-title">界面配色</div>
      {palettes.map(({id,name,bands})=>
        <button key={id} type="button" onClick={()=>choose(id)} aria-pressed={id===palette}>
          <span className="swatches" aria-hidden="true">{bands.map(color=><i key={color} style={{backgroundColor:color}}/>)}</span>
          {name}{id===palette&&<Check size={17}/>}
        </button>
      )}
    </div>}
  </div>
}

// The glint follows mouse position only on the glass controls. Touch and
// reduced-motion users get the static edge and the normal pressed state.
export function useGlassLight(ready:boolean){
  useEffect(()=>{
    if(!ready)return;
    const overview=document.querySelector(".overview");
    const dock=new IntersectionObserver(([entry])=>{
      document.querySelector(".sticky")?.classList.toggle("docked",!entry.isIntersecting && entry.boundingClientRect.bottom<=0);
    });
    if(overview)dock.observe(overview);
    const allowed=matchMedia("(hover:hover) and (prefers-reduced-motion:no-preference)");
    let current:HTMLElement|null=null;
    let frame=0, clientX=0, clientY=0;
    function paint(){
      frame=0;
      if(!current)return;
      const bounds=current.getBoundingClientRect();
      current.style.setProperty("--light-x",((clientX-bounds.left)/bounds.width*100).toFixed(1)+"%");
      current.style.setProperty("--light-y",((clientY-bounds.top)/bounds.height*100).toFixed(1)+"%");
    }
    function move(event:PointerEvent){
      if(!allowed.matches||event.pointerType!=="mouse")return;
      const target=(event.target as Element)?.closest<HTMLElement>(".lens");
      if(current!==target){
        current?.style.removeProperty("--light-x");
        current?.style.removeProperty("--light-y");
        current=target||null;
      }
      if(!current)return;
      clientX=event.clientX;clientY=event.clientY;
      if(!frame)frame=requestAnimationFrame(paint);
    }
    window.addEventListener("pointermove",move,{passive:true});
    return ()=>{dock.disconnect();window.removeEventListener("pointermove",move);cancelAnimationFrame(frame)};
  },[ready]);
}
