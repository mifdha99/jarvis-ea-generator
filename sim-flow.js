"use strict";
(() => {
const J=globalThis.JarvisCycle, R=globalThis.JarvisReplay;
const fieldNames=["when","source","action","dest","lot","distance","trigger","gate","parent"];
const specNames=["version","name","repeat","maxTicksPerFrame","rules"];
function compile(raw){
 if(typeof raw!=="string"||!raw.trim())throw Error("Isi editor kode dulu.");
 if(raw.length>24000)throw Error("Kode maksimal 24.000 karakter.");
 let v;try{v=JSON.parse(raw);}catch(e){throw Error("JSON belum valid. "+e.message);}
 if(!v||Object.getPrototypeOf(v)!==Object.prototype||v.version!==1||!Array.isArray(v.rules))throw Error("Gunakan format version: 1 dan sebuah daftar rules.");
 const key=Object.keys(v).find(k=>!specNames.includes(k));if(key)throw Error("Properti tidak dikenal: "+key);
 if(v.name!=null&&(typeof v.name!=="string"||v.name.length>60))throw Error("Nama strategi maksimal 60 karakter.");
 if(v.repeat!=null&&typeof v.repeat!=="boolean")throw Error("repeat harus true atau false.");
 if(v.maxTicksPerFrame!=null&&(!Number.isInteger(v.maxTicksPerFrame)||v.maxTicksPerFrame<20||v.maxTicksPerFrame>2500))throw Error("maxTicksPerFrame harus 20–2500.");
 const list=v.rules.map((r,i)=>{
  if(!r||Object.getPrototypeOf(r)!==Object.prototype)throw Error("Aturan "+(i+1)+" harus berupa objek.");
  const unknown=Object.keys(r).find(k=>!fieldNames.includes(k));if(unknown)throw Error("Aturan "+(i+1)+": properti tidak dikenal: "+unknown);
  for(const k of ["source","dest","lot","distance","trigger","parent"]){
   if(Object.hasOwn(r,k)&&(typeof r[k]!=="number"||!Number.isFinite(r[k])))throw Error("Aturan "+(i+1)+": "+k+" harus angka JSON (pakai titik untuk desimal).");
  }
  const z={source:1,dest:1,lot:.01,distance:0,trigger:0,gate:"any",...r};
  if(["start","up","down"].includes(z.when)&&z.gate!=="any")throw Error("Aturan "+(i+1)+": kondisi entry awal atau tren tidak boleh memakai gate trailing.");
  return z;
 });
 const rules=J.validate(list);
 const reachable=new Set();
 let dirty=true;
 while(dirty){
  dirty=false;
  for(const r of rules)if(J.orders.includes(r.action)&&(["start","up","down"].includes(r.when)||reachable.has(r.source))&&!reachable.has(r.dest)){
   reachable.add(r.dest);dirty=true;
  }
 }
 for(const [i,r] of rules.entries()){
  if(!["start","up","down"].includes(r.when)&&!reachable.has(r.source))throw Error("Aturan "+(i+1)+": layer sumber tidak dapat dicapai dari entry awal.");
  if(!J.orders.includes(r.action)&&r.action!=="finish"&&!reachable.has(r.dest))throw Error("Aturan "+(i+1)+": layer tujuan tidak dapat dicapai.");
 }
 const warnings=[];
 if(!rules.some(r=>["setSL","trail"].includes(r.action)))warnings.push("Tidak ada aturan SL atau trailing. Replay dapat berakhir dengan posisi terbuka.");
 if(!rules.some(r=>r.action==="finish"))warnings.push("Tidak ada perintah eksplisit akhir siklus; siklus selesai saat posisi dan pending kosong.");
 return {version:1,name:(v.name??"").trim()||"Strategi koding",repeat:!!v.repeat,maxTicksPerFrame:v.maxTicksPerFrame??300,rules,warnings};
}
function serialize(name,rules,repeat=false,maxTicksPerFrame=300){
 return JSON.stringify({version:1,name,repeat,maxTicksPerFrame,rules},null,2);
}
function example(){
 const rules=[
  {when:"start",action:"buy",dest:1,lot:.01},
  {when:"filled",source:1,action:"setTP",dest:1,distance:300},
  {when:"filled",source:1,action:"setSL",dest:1,distance:350},
  {when:"peak",source:1,trigger:100,action:"trail",dest:1,distance:50},
  {when:"adverse",source:1,trigger:200,gate:"off",action:"buyStop",dest:2,distance:400,lot:.02},
  {when:"filled",source:2,action:"setTP",dest:2,distance:200},
  {when:"closed",source:1,action:"finish"}
 ];
 return serialize("BUY · trailing · layer 2",rules);
}
class Flow {
 constructor(spec,settings){
  const v=compile(serialize(spec.name,spec.rules,spec.repeat,spec.maxTicksPerFrame));
  this.spec=Object.freeze({...v,rules:Object.freeze(v.rules.map(r=>Object.freeze(r))),warnings:Object.freeze(v.warnings)});
  this.settings=Object.freeze(R.config(settings));this.cycle=new J.Cycle(v.rules,v.repeat);
  this.metrics={ticks:0,throttledFrames:0,rejects:0,nextDue:false};this.events=[];this.last=-1;this.fault=null;this.mode="ready";
  this.note("Router","Rancangan diterapkan ke chart");
  this.note("Policy",v.rules.length+" aturan lolos pemeriksaan");
  this.note("Scheduler","Menunggu tick replay");
 }
 get phase(){return this.cycle.phase;}
 set phase(v){this.cycle.phase=v;}
 get repeat(){return this.cycle.repeat;}
 set repeat(v){this.cycle.repeat=v;}
 get count(){return this.cycle.count;}
 note(unit,line){this.events.push({unit,line});if(this.events.length>60)this.events.shift();}
 tick(sim,newBar){
  if(this.fault||this.mode==="stopped"||this.mode==="end"||sim.i<=this.last)return;
  const from=this.cycle.phase, count=this.cycle.count, prev=this.journalCursor??sim.events.at(-1);
  this.last=sim.i;this.metrics.ticks++;this.mode="running";
  if(this.metrics.ticks===1)this.note("Scheduler","Tick pertama dikirim ke eksekusi");
  try{this.cycle.tick(sim,newBar);}catch(e){
   this.fault=e.message||"Kesalahan eksekusi";this.mode="fault";this.note("Health",this.fault);return;
  }
  if(this.cycle.count!==count)this.note("Execution","Siklus "+this.cycle.count+" dimulai");
  if(from!=="done"&&this.phase==="done")this.note("Execution","Siklus "+count+" selesai");
  // Replay journal is capped, so use a reference cursor, not array length.
  const cursor=prev?sim.events.lastIndexOf(prev):-1;
  for(const e of sim.events.slice(cursor+1)){
   if(/ditolak|gagal isi/.test(e.text)){this.metrics.rejects++;this.note("Health",e.text);}
  }
  this.journalCursor=sim.events.at(-1);
 }
 frame(pending){
  this.metrics.nextDue=!!pending;if(pending){
   this.metrics.throttledFrames++;
   if(this.metrics.throttledFrames===1)this.note("Backpressure","Tick yang belum diproses dilanjutkan pada frame berikutnya");
  }
 }
 stop(message="Replay dihentikan"){this.mode="stopped";this.note("Health",message);}
 end(){if(this.mode!=="end"){this.mode="end";this.note("Health","Data replay habis");}}
 canExport(){return this.metrics.ticks>0&&!this.fault;}
 export(){if(!this.canExport())throw Error("Terapkan ke chart dan jalankan replay dulu.");return globalThis.JarvisExport.generate(this.spec.rules,this.settings,this.spec.repeat);}
}
globalThis.JarvisFlow={compile,serialize,example,Flow};
if(typeof module!=="undefined")module.exports=globalThis.JarvisFlow;
})();
