import { batchLimit, tripLimit, type Tag } from "./trip";

const rules:[string,RegExp][]=[
  ["证件财物",/身份证|护照|驾照|驾驶证|证件|签证|学生证|银行卡|信用卡|钱包|现金|车票|机票|门票/],
  ["电子设备",/充电|数据线|转换[头器]|耳机|相机|镜头|电池|电脑|平板|手机|充气泵|存储卡|自拍杆|插头|插排|阅读器|音箱|手表|无人机|ipad|airpods|kindle|gopro|usb/i],
  ["常用药品",/药|创可贴|驱蚊|风油精|碘伏|酒精|体温计|口罩|绷带|晕车/],
  ["洗漱护理",/洗漱|牙刷|牙膏|牙线|防晒[霜乳喷]|洗面|洗发|护发|护肤|沐浴|毛巾|化妆|润肤|香水|面膜|洗脸|剃须|刮胡|洁面|卸妆|眼霜|洗衣液|隐形眼镜|护理液|唇膏|口红|发夹|梳子|乳液|爽肤水|保湿|卫生巾/],
  ["衣物鞋帽",/衣|裤|衫|鞋|裙|外套|袜|帽|泳|短袖|长袖|围巾|手套|墨镜|太阳镜|睡裤|皮带|吊带|冲锋|羽绒|毛衫|T恤/i],
  ["洗漱护理",/防晒/]
];
function suggest(name:string,categories:Tag[]){
  const matched=rules.find(([,re])=>re.test(name))?.[0];
  return categories.find(c=>c.name===matched)?.id??categories.find(c=>c.name==="其他物品")?.id??categories[0].id;
}
type Draft={key:string;name:string;qty:number;owner:string;category:string};
export function parseList(text:string,people:Tag[],categories:Tag[],defaultOwner:string,category:string){
  const rows:Draft[]=[];
  const occurrences=new Map<string,number>();
  let sectionOwner=defaultOwner;
  for(const line of text.split(/[\n\r]+/)){
    let owner=sectionOwner;
    const heading=line.trim().replace(/[：:]$/,"").trim();
    if(/^(我|她)(来带|带)$/.test(heading)||/^([我她])\s*[：:]$/.test(line.trim())){
      sectionOwner=people[heading.startsWith("我")?0:1].id;
      continue;
    }
    if(/^(各带各的|自己带自己的|各自带|每人一份)$/.test(heading)){sectionOwner="both";continue}
    if(/^(待分配|稍后分配)$/.test(heading)){sectionOwner="";continue}
    const byName=people.find(p=>p.name===heading);
    if(byName&&/[：:]$/.test(line.trim())){sectionOwner=byName.id;continue}
    for(const part of line.split(/[、，,;；\t]+/)){
      let value=part.trim().replace(/^(?:[-*•·–—]\s*|\d+[.)）．]\s+)?(?:\[[ xX✓]?\]\s*)?/u,"").trim();
      const prefix=value.match(/^([^:：]{1,12})[：:]\s*/);
      if(prefix){
        const who=prefix[1].trim();
        const person=/^我(来带|带)?$/.test(who)?people[0]:/^她(来带|带)?$/.test(who)?people[1]:people.find(m=>m.name===who);
        if(/^(各带各的|自己带自己的|各自带|每人一份)$/.test(who)){owner="both";value=value.slice(prefix[0].length).trim()}
        else if(/^(待分配|稍后分配)$/.test(who)){owner="";value=value.slice(prefix[0].length).trim()}
        else if(person){owner=person.id;value=value.slice(prefix[0].length).trim()}
      }
      if(!value)continue;
      const suffix=value.match(/[xX×*＊]\s*(\d+)$/u);
      const start=!suffix&&value.match(/^(\d+)\s*[xX×*＊]\s*/u);
      const count=suffix||start;
      const name=(suffix?value.slice(0,suffix.index):start?value.slice(start[0].length):value).trim();
      const qty=count?Number(count[1]):1;
      const number=occurrences.get(name)??0;
      occurrences.set(name,number+1);
      rows.push({key:JSON.stringify([name,number]),name,qty,owner,category:category||suggest(name,categories)});
      if(rows.length>batchLimit)return rows;
    }
  }
  return rows;
}
export function validateList(rows:Draft[],existing:number){
  if(rows.length>batchLimit)return "每次最多添加 "+batchLimit+" 项，请分几次粘贴";
  if(rows.length+existing>tripLimit)return "清单还可以添加 "+(tripLimit-existing)+" 项物品";
  const index=rows.findIndex(i=>!i.name||i.name.length>50||i.qty<1||i.qty>999);
  if(index>=0){
    const row=rows[index];
    return "第 "+(index+1)+" 项"+(!row.name?"缺少物品名称":row.name.length>50?"的名称超过 50 个字":"的数量应为 1 至 999");
  }
  return "";
}
