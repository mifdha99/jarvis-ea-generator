"use strict";
(() => {
const J=globalThis.JarvisCycle,R=globalThis.JarvisReplay;
const followChoices={hold:"Tunggu TP / SL",pause:"Jeda dan pilih tindakan",finish:"Tutup siklus",trail:"Aktifkan trailing SL",...R.presets};
const defaults=()=>({type:"buy",when:"start",lot:.01,entryOffset:100,tp:300,sl:200,slMode:"fixed",trail:50,activation:100,
 trigger:200,followGate:"any",followWhen:"adverse",followTrail:50,follow:"hold",followLot:.01,followOffset:400,followTP:200,followSL:200});
function rules(plan){
 const p={...defaults(),...plan};
 if(!J.orders.includes(p.type)||!["off","fixed","trail"].includes(p.slMode)||!["start","up","down"].includes(p.when)||!["adverse","peak"].includes(p.followWhen)||!Object.hasOwn(followChoices,p.follow))throw Error("Pilih jenis order dan mode SL yang valid.");
 for(const k of ["entryOffset","tp","sl","trail","activation","trigger","followTrail","followOffset","followTP","followSL"]){
  p[k]=Number(p[k]);if(!Number.isInteger(p[k])||p[k]<0||p[k]>100000000)throw Error("Jarak harus bilangan bulat dalam poin.");
 }
 if(p.slMode==="trail"&&!p.trail)throw Error("Jarak trailing harus lebih dari nol.");
 const base={source:1,dest:1,lot:.01,distance:0,trigger:0,gate:"any"};
 const list=[{...base,when:p.when,action:p.type,lot:+p.lot,distance:R.isMarket(p.type)?0:p.entryOffset}];
 const add=(when,action,distance=0,more={})=>list.push({...base,when,action,distance,...more});
 if(p.tp)add("filled","setTP",p.tp);
 if(p.slMode!=="off"&&p.sl)add("filled","setSL",p.sl);
 if(p.slMode==="trail")add(p.activation?"profit":"filled","trail",p.trail,{trigger:p.activation});
 const branches=[p,...(p.extraFollows??[])].sort((a,b)=>(a.branchOrder??0)-(b.branchOrder??0));
 if(branches.filter(b=>J.orders.includes(b.follow)).length>1)throw Error("Untuk lebih dari satu aksi tambah layer, gunakan Rancang Siklus.");
 for(const p of branches){
  if(p.follow==="hold")continue;
  if(!Number.isInteger(p.trigger)||p.trigger<1||!["adverse","peak"].includes(p.followWhen)||!Object.hasOwn(followChoices,p.follow))throw Error("Periksa pemicu dan aksi saat harga bergerak.");
  if(p.follow==="pause")continue;
  const x={trigger:p.trigger,gate:p.followGate??"any"};
  if(p.follow==="finish")add(p.followWhen,"finish",0,x);
  else if(p.follow==="trail"){
   if(!p.followTrail)throw Error("Isi jarak trailing untuk aksi lanjutan.");
   add(p.followWhen,"trail",p.followTrail,x);
  }else{
   add(p.followWhen,p.follow,R.isMarket(p.follow)?0:p.followOffset,{...x,dest:2,lot:+p.followLot});
   if(p.followTP)add("filled","setTP",p.followTP,{source:2,dest:2});
   if(p.followSL)add("filled","setSL",p.followSL,{source:2,dest:2});
  }
 }
 add("closed","finish");
 return J.validate(list);
}
function entry(p,q,point){
 const buy=R.isBuy(p.type),market=buy?q.ask:q.bid,dir=buy===p.type.endsWith("Stop")?1:-1;
 return R.isMarket(p.type)?market:market+dir*p.entryOffset*point;
}
function fromEntryDrag(p,q,target,point){
 const buy=R.isBuy(p.type),m=buy?q.ask:q.bid;
 return {type:buy?(target>m?"buyStop":"buyLimit"):(target<m?"sellStop":"sellLimit"),entryOffset:Math.max(1,Math.round(Math.abs(target-m)/point))};
}
globalThis.JarvisPlan={rules,defaults,entry,fromEntryDrag,followChoices};
if(typeof module!=="undefined")module.exports=globalThis.JarvisPlan;
})();
