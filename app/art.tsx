import { Blocks, Camera, HeartPulse, IdCard, Pill, Shirt, Sparkles, BriefcaseBusiness, BookOpen, Headphones, Utensils, Umbrella, SoapDispenserDroplet, UserRound } from "lucide-react";
import type { Tag } from "./trip";

export const symbols=[IdCard, Shirt, Camera, SoapDispenserDroplet, Pill, BriefcaseBusiness, BookOpen, Umbrella, Headphones, Utensils, HeartPulse, Sparkles];
export function CategoryIcon({index,size=19}:{index:number;size?:number}){
  const Shape=symbols[index]||Blocks;
  return <Shape size={size} strokeWidth={1.85}/>;
}
export function Avatar({person,size=30}:{person?:Tag;size?:number}){
  return <span className={"face initial "+(person?"person"+person.color%6:"empty-face")} style={{width:size,height:size,fontSize:size*.48}} aria-hidden="true">
    {person?Array.from(person.name.replace(/^[小阿](?=.)/u,""))[0]?.toUpperCase():<UserRound size={size*.62}/>}
  </span>;
}

