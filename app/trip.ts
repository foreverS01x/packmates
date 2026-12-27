export type Tag = { id: string; name: string; color: number };
export type Item = {
  id: string; name: string; qty: number; category: string; owner: string;
  note: string; done: boolean; previousOwner?: string; packedBy?: string[];
};
export type Booking = {
  id:string; name:string; date:string; time:string; contact:string;
  address:string; owner:string; note:string; booked:boolean;
};
export type Details = { title: string; start: string; end: string };
export type Trip = Details & { members: Tag[]; categories: Tag[]; items: Item[]; bookings: Booking[] };
export type Snapshot = { revision: number; trip: Trip };
export type Action =
  | { type:"begin"; details:Details }
  | { type: "details"; patch: Partial<Details> }
  | { type: "create"; item: Item }
  | { type:"pack"; id:string; carrier:string; done:boolean }
  | { type:"book"; booking:Booking }
  | { type:"changeBooking"; id:string; patch:Partial<Omit<Booking,"id">> }
  | { type:"removeBooking"; id:string }
  | { type: "batch"; items: Item[] }
  | { type: "rename"; updates: Pick<Tag,"id"|"name">[] }
  | { type: "edit"; id: string; patch: Partial<Omit<Item,"id">> }
  | { type: "remove"; id: string }
  | { type: "tag"; group: "categories"; entry: Tag }
  | { type: "drop"; group: "categories"; id: string }
  | { type: "clearDemo" };
export const tokenPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const examples: [string, number, number, number, boolean][] = [
  ["身份证",1,0,0,true], ["充电宝",1,2,1,false], ["防晒霜",1,3,0,false],
  ["换洗短袖",3,1,0,true], ["相机和存储卡",1,2,1,false], ["晕车药",1,4,1,true],
  ["太阳镜",1,1,0,false], ["银行卡",1,0,1,false], ["折叠雨伞",2,5,0,true],
  ["运动鞋",1,1,0,false], ["手机充电器",2,2,1,true], ["牙刷和牙膏",1,3,1,false],
  ["薄外套",1,1,1,false], ["创可贴",6,4,0,true], ["洗面奶",1,3,0,false],
  ["少量现金",1,0,0,false], ["遮阳帽",1,1,1,true], ["便携纸巾",3,5,1,true],
  ["耳机",1,2,0,false], ["驱蚊液",1,4,1,false]
];
export const sample: Trip = {
  title: "大理洱海之旅", start: "2027-04-16", end: "2027-04-20",
  members: ["小夏","桃子"].map((name,color)=>({name,color,id:"m"+color})),
  bookings: [],
  categories: ["证件财物","衣物鞋帽","电子设备","洗漱护理","常用药品","其他物品"].map((name,color)=>({name,color,id:"c"+color})),
  items: examples.map(([name,qty,c,m,done],i)=>({id:"demo"+i,name,qty,category:"c"+c,owner:[1,2,4].includes(i)?"":[0,3].includes(i)?"both":"m"+m,done:[0,3].includes(i)?false:done,packedBy:[0,3].includes(i)?["m0"]:undefined,note:""}))
};

export const batchLimit=100;
export const tripLimit=500;

// Read legacy trips without writing on GET. Never silently give a third person's items to someone else.
export function asPair(trip:Trip):Trip {
  if(!trip.bookings)trip={...trip,bookings:[]};
  if(trip.members.length===2)return trip;
  const members=trip.members.slice(0,2);
  while(members.length<2){
    const slot=members.length;
    const name=slot===0?"小夏":members[0].name==="桃子"?"好友":"桃子";
    members.push({id:"pair-"+slot,name,color:slot});
  }
  const items=trip.items.map(i=>{
    if(!i.owner||i.owner==="both"||members.some(m=>m.id===i.owner))return i;
    return {...i,owner:"",previousOwner:trip.members.find(m=>m.id===i.owner)?.name};
  });
  return {...trip,members,items};
}

function checkLinks(t:Trip,item:Item){
  if(item.owner&&item.owner!=="both"&&!t.members.some(m=>m.id===item.owner))throw Error("请重新选择携带人");
  if(!t.categories.some(c=>c.id===item.category))throw Error("分类已变更，请重新选择");
}
// A shared definition produces one packing task per traveler. Each check is independent.
export function packingTasks(trip:Trip){
  return trip.items.flatMap(item=>item.owner==="both"?
    trip.members.map(m=>({...item,carrier:m.id,done:item.packedBy?.includes(m.id)??false})):
    [{...item,carrier:item.owner}]);
}
export const bookingLimit=150;
function checkBooking(t:Trip,b:Booking){
  if(b.owner&&!t.members.some(m=>m.id===b.owner))throw Error("请重新选择预约人");
}
export function change(t: Trip, a: Action): Trip {
  switch (a.type) {
    case "begin": {
      if(a.details.end<a.details.start)throw Error("结束日期不能早于出发日期");
      return {...sample,...a.details,items:[],bookings:[]};
    }
    case "book": {
      if(t.bookings.some(b=>b.id===a.booking.id))return t;
      if(t.bookings.length>=bookingLimit)throw Error("最多可以记录 "+bookingLimit+" 个预约");
      checkBooking(t,a.booking);
      return {...t,bookings:[a.booking,...t.bookings]};
    }
    case "changeBooking": {
      const current=t.bookings.find(b=>b.id===a.id);
      if(!current)throw Error("这条预约已被移除");
      const next={...current,...a.patch};
      checkBooking(t,next);
      return {...t,bookings:t.bookings.map(b=>b.id===a.id?next:b)};
    }
    case "removeBooking":return {...t,bookings:t.bookings.filter(b=>b.id!==a.id)};
    case "pack": {
      const item=t.items.find(i=>i.id===a.id);
      if(!item)throw Error("这件物品已被移除");
      if(!t.members.some(m=>m.id===a.carrier)||(item.owner!=="both"&&item.owner!==a.carrier))throw Error("分工已调整，请重新确认");
      const next={...item,done:a.done};
      if(item.owner==="both"){
        const packed=new Set(item.packedBy);
        if(a.done)packed.add(a.carrier);else packed.delete(a.carrier);
        next.packedBy=[...packed];
        next.done=packed.size===2;
      }
      return {...t,items:t.items.map(i=>i.id===a.id?next:i)};
    }
    case "details": {
      const edited = {...t,...a.patch};
      if (edited.end < edited.start) throw Error("结束日期不能早于出发日期");
      return edited;
    }
    case "rename": {
      if(a.updates.some(u=>!t.members.some(m=>m.id===u.id)))throw Error("请刷新后重新设置");
      const members=t.members.map(m=>({...m,name:a.updates.find(u=>u.id===m.id)?.name??m.name}));
      if(members[0].name===members[1].name)throw Error("两个人的昵称需要不同");
      return {...t,members};
    }
    case "batch":
    case "create": {
      const requested=a.type==="batch"?a.items:[a.item];
      if(!requested.length||requested.length>batchLimit)throw Error("每次可添加 1 到 "+batchLimit+" 项");
      const seen=new Set(t.items.map(i=>i.id));
      const added:Item[]=[];
      for(const item of requested){
        if(seen.has(item.id))continue;
        checkLinks(t,item);

        seen.add(item.id);
        if(item.owner==="both"){
          const packedBy=t.members.filter(m=>item.packedBy?.includes(m.id)).map(m=>m.id);
          added.push({...item,packedBy,done:packedBy.length===2});
        }else added.push(item);
      }
      if(t.items.length+added.length>tripLimit)throw Error("清单最多可放 "+tripLimit+" 项物品");
      return {...t,items:[...added,...t.items]};
    }
    case "edit": {
      const item=t.items.find(i=>i.id===a.id);
      if(!item) throw Error("这件物品已被移除");
      const next={...item,...a.patch};
      if(next.owner)delete next.previousOwner;
      if(next.owner!==item.owner){
        if(next.owner==="both"){
          next.packedBy=item.done&&item.owner?[item.owner]:[];
          next.done=false;
        }else if(item.owner==="both"){
          next.done=!!next.owner&&!!item.packedBy?.includes(next.owner);
          delete next.packedBy;
        }else if(!next.owner)next.done=false;
      }
      if(next.owner==="both")next.done=next.packedBy?.length===2;
      checkLinks(t,next);
      return {...t,items:t.items.map(i=>i.id===a.id?next:i)};
    }
    case "remove": return {...t,items:t.items.filter(i=>i.id!==a.id)};
    case "clearDemo": return {...t,items:t.items.filter(i=>!/^demo\d+$/.test(i.id))};
    case "tag": {
      const arr=t[a.group], e=a.entry, adding=!arr.some(i=>i.id===e.id);
      if(arr.some(i=>i.name===e.name && i.id!==e.id)) throw Error("这个名称已存在");
      if(adding && arr.length>=30) throw Error("数量已达上限");
      return {...t,[a.group]:adding?[...arr,e]:arr.map(i=>i.id===e.id?e:i)};
    }
    case "drop": {
      if(t.categories.length<=1) throw Error("请至少保留一个分类");
      if(t.items.some(i=>i.category===a.id)) throw Error("请先把这个分类的物品移到其他分类");
      return {...t,categories:t.categories.filter(c=>c.id!==a.id)};
    }
  }
}

