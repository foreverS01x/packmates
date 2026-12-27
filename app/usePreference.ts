import {useState, useSyncExternalStore} from "react";

function subscribe(notify:()=>void){
  window.addEventListener("storage",notify);
  window.addEventListener("packtrip-preference",notify);
  return ()=>{
    window.removeEventListener("storage",notify);
    window.removeEventListener("packtrip-preference",notify);
  };
}
// Read the same initial value during server rendering and hydration.
export function usePreference(key:string,fallback:string){
  const [temporary,setTemporary]=useState<{key:string;value:string}>();
  const stored=useSyncExternalStore(subscribe,()=>{
    try{return localStorage.getItem(key)??fallback}catch{return fallback}
  },()=>fallback);
  function set(value:string){
    try{
      localStorage.setItem(key,value);
      setTemporary(undefined);
      window.dispatchEvent(new Event("packtrip-preference"));
    }catch{setTemporary({key,value})}
  }
  return [temporary?.key===key?temporary.value:stored,set] as const;
}
