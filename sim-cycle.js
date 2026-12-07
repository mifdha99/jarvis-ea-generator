"use strict";
(() => {
const {presets,isBuy,isMarket}=globalThis.JarvisReplay;
const conditions={up:"EMA tren naik",down:"EMA tren turun",filled:"Posisi aktif",peak:"Harga mundur dari puncak profit",adverse:"Harga melawan sejak entry",tp:"Posisi ditutup oleh TP",sl:"Posisi ditutup oleh SL",closed:"Posisi ditutup (apa pun)",start:"Saat simulasi dimulai",profit:"Posisi sudah untung dari entry"};
const actions={...presets,setTP:"Pasang TP",setSL:"Pasang SL",trail:"Aktifkan trailing SL",finish:"Akhiri siklus"};
const orders=Object.keys(presets), keys=Object.keys(conditions), acts=Object.keys(actions);
const sample=()=>[
  {when:"up",source:1,action:"buy",dest:1,lot:.01,distance:0,trigger:0,gate:"any"},
  {when:"filled",source:1,action:"setTP",dest:1,distance:300,trigger:0,gate:"any"},
  {when:"peak",source:1,action:"trail",dest:1,distance:50,trigger:100,gate:"any"},
  {when:"adverse",source:1,action:"buyStop",dest:2,lot:.01,distance:400,trigger:100,gate:"off"},
  {when:"filled",source:2,action:"setTP",dest:2,distance:200,trigger:0,gate:"any"},
  {when:"closed",source:1,action:"finish",dest:1,distance:0,trigger:0,gate:"any"}
];
function validate(data) {
 if(!Array.isArray(data)||!data.length||data.length>24)throw Error("Isi 1–24 aturan dalam satu siklus.");
 const whole=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
 const rs=data.map((r,i)=>{
  const v={when:r.when,action:r.action,source:+r.source,dest:+r.dest,lot:+(r.lot??.01),distance:+r.distance,trigger:+r.trigger,gate:r.gate||"any",...(r.parent?{parent:+r.parent}:{})};
  if(!Object.hasOwn(conditions,v.when)||!Object.hasOwn(actions,v.action)||!whole(v.source,1,8)||!whole(v.dest,1,8)
   ||!(v.lot>0&&v.lot<=100)||!whole(v.distance,0,100000000)||!whole(v.trigger,0,100000000)||!["any","off","on"].includes(v.gate)
   ||((!orders.includes(v.action)&&v.action!=="finish"||orders.includes(v.action)&&!isMarket(v.action))&&!v.distance)
   ||(["peak","adverse","profit"].includes(v.when)&&!v.trigger))
     throw Error("Aturan "+(i+1)+": periksa layer, lot, dan jarak poin.");
  return v;
 });
 if(!rs.some(r=>["up","down","start"].includes(r.when)&&orders.includes(r.action)))throw Error("Tambahkan aturan mulai atau tren yang membuka order pertama.");
 for(const [i,r] of rs.entries())if(r.parent){
  const p=rs[r.parent-1];
  if(!whole(r.parent,1,i)||!p||!orders.includes(p.action)||p.dest!==r.source||["start","up","down"].includes(r.when))
   throw Error("Aturan "+(i+1)+": kabel tidak mengarah ke order sumber yang valid.");
 }
 const writers=new Set(rs.filter(r=>orders.includes(r.action)).map(r=>r.dest));
 if(rs.some(r=>(!["up","down","start"].includes(r.when)&&!writers.has(r.source))||(!orders.includes(r.action)&&r.action!=="finish"&&!writers.has(r.dest))))
   throw Error("Ada layer yang dirujuk tetapi tidak memiliki aturan pembuka.");
 return rs;
}
class Cycle {
 constructor(data,repeat=false){this.rules=validate(data);this.repeat=repeat;this.clear();this.count=0;}
 clear(){this.slots=Array.from({length:9},()=>null);this.fired=new Set();this.phase="waiting";}
 tick(s,newBar){
  if(this.phase==="done"){if(!this.repeat||!newBar)return;this.clear();}
  const starting=this.phase==="waiting";
  const pts=s.cfg.point, active=k=>s.pos.find(p=>p.id===k?.id);
  for(const k of this.slots.slice(1)){
   if(!k)continue;
   const p=active(k);
   if(p){const gain=(s.quote(p.buy,false)-p.entry)*(p.buy?1:-1)/pts;k.high=Math.max(k.high,gain);k.seen=true;}
   else if(!k.exit){const c=s.closedById?.get(k.id);if(c)k.exit=c.reason;}
  }
  for(const [i,r] of this.rules.entries()){
   if(this.fired.has(i))continue;
   const k=this.slots[r.source],p=active(k), to=this.slots[r.dest], dest=active(to);
   if(r.parent&&k?.rule!==r.parent)continue;
   const gain=p?(s.quote(p.buy,false)-p.entry)*(p.buy?1:-1)/pts:0;
   if(r.gate!=="any"&&(!p||(r.gate==="on")!==(p.trail>0)))continue;
   const condition=r.when==="up"||r.when==="down"?newBar&&s.trend===r.when:
    r.when==="start"?starting:r.when==="filled"?!!p:r.when==="peak"?!!p&&k.high>0&&k.high-gain+1e-7>=r.trigger:
    r.when==="adverse"?!!p&&gain<=-r.trigger+1e-7:r.when==="profit"?!!p&&gain+1e-7>=r.trigger:r.when==="closed"?!!k?.exit:k?.exit===r.when.toUpperCase();
   if(!condition)continue;
   try{
    if(orders.includes(r.action)){
     if(to)continue;
     const buy=isBuy(r.action), dir=buy===r.action.endsWith("Stop")?1:-1;
     const id=s.submit({type:r.action,lot:r.lot,price:s.quote(buy,true)+dir*r.distance*pts,sl:0,tp:0,trail:0,start:0});
     this.slots[r.dest]={id,rule:i+1,high:0,exit:null};
     if(this.phase==="waiting"){this.phase="running";this.count++;s.stamp("Siklus "+this.count+" dimulai");}
    }else if(r.action==="finish"){
     if(this.phase!=="running")continue;
     for(const slot of this.slots.slice(1))if(slot){s.cancel(slot.id);s.close(slot.id,"Akhir siklus");}
     this.phase="done";s.stamp("Siklus "+this.count+" selesai; order siklus dibersihkan.");return;
    }else{
     if(!dest)continue;
     const sign=dest.buy?1:-1;
     const requestedSL=dest.entry-sign*r.distance*pts;
     const preserve=r.action==="setSL"&&dest.trail>0&&dest.stop!==null&&(requestedSL-dest.stop)*sign<=0;
     const stop=r.action==="setSL"&&!preserve?requestedSL:dest.stop??0;
     const tp=r.action==="setTP"?dest.entry+sign*r.distance*pts:dest.target??0;
     if(r.action==="trail"){
      const px=s.quote(dest.buy,false), proposal=s.snap(px-sign*r.distance*pts);
      const next=stop&&(proposal-stop)*sign<=0?stop:proposal;
      s.edit(dest.id,next,tp,r.distance,0);
      dest.forceTrail=true;
     }else s.edit(dest.id,stop,tp,dest.trail,dest.start);
    }
    this.fired.add(i);s.stamp("Jika–Maka "+(i+1)+" → "+actions[r.action]+(r.action==="finish"?"":" · layer "+r.dest));
   }catch(e){
    if(this.lastError?.[i]!==e.message){(this.lastError??={})[i]=e.message;s.stamp("Jika–Maka "+(i+1)+" ditolak: "+e.message);}
   }
  }
  if(this.phase==="running"&&!this.slots.slice(1).some(k=>k&&(active(k)||s.pending.some(p=>p.id===k.id)))){
   this.phase="done";s.stamp("Siklus "+this.count+" selesai: tidak ada posisi atau pending tersisa.");
  }
 }
}
globalThis.JarvisCycle={Cycle,validate,sample,conditions,actions,orders,keys,acts};
if(typeof module!=="undefined")module.exports=globalThis.JarvisCycle;
})();
