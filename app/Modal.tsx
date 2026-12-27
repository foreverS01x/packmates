import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({title,close,children}:{title:string; close:()=>void; children:ReactNode}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    const target=el.querySelector<HTMLInputElement>("[data-first]");
    if(target){target.focus();target.select()}
    return ()=>el.close();
  },[]);
  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===dialog.current)close()}}>
    <div className="modal-body">
      <div className="modal-title"><h2 id="dialog-title">{title}</h2><button className="icon" aria-label="关闭" onClick={close}><X/></button></div>
      {children}
    </div>
  </dialog>;
}
