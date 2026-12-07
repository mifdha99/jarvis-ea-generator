"use strict";
(() => {
const J=globalThis.JarvisCycle,F=globalThis.JarvisFlow;
const initial=["start","up","down"], price=["peak","adverse","profit"], root="start";
const isOrder=a=>J.orders.includes(a);
const fallback=a=>a==="trail"?"profit":a==="finish"?"closed":isOrder(a)?"adverse":"filled";
const empty=()=>({name:"Siklus EA",repeat:false,nodes:[]});
function map(g){
 if(!g||!Array.isArray(g.nodes)||g.nodes.length>24)throw Error("Papan harus berisi maksimal 24 blok.");
 const m=new Map();
 for(const n of g.nodes){
  if(!n||typeof n.id!=="string"||!/^n[0-9]+$/.test(n.id)||m.has(n.id)||!n.r||!Object.hasOwn(J.actions,n.r.action)||!Object.hasOwn(J.conditions,n.r.when))throw Error("Ada blok yang tidak valid.");
  m.set(n.id,n);
 }
 return m;
}
function layers(g){
 const m=map(g), depths=new Map();
 function scan(id,seen=new Set()){
  if(id===root)return 0;
  if(depths.has(id))return depths.get(id);
  if(seen.has(id))throw Error("Kabel melingkar. Sambungkan ke blok berikutnya, bukan kembali ke blok sebelumnya.");
  const n=m.get(id);if(!n||!n.from)return null;
  seen.add(id);const d=scan(n.from,seen);
  depths.set(id,d===null?null:d+1);return depths.get(id);
 }
 for(const id of m.keys())scan(id);
 return depths;
}
function connect(g,from,to){
 const m=map(g),n=m.get(to),p=m.get(from);
 if(!n||(!p&&from!==root)||from===to)throw Error("Pilih dua blok yang berbeda.");
 if(p&&!isOrder(p.r.action))throw Error("Kabel hanya bisa keluar dari Mulai atau blok order.");
 if(from===root&&!isOrder(n.r.action))throw Error("Dari Mulai, sambungkan ke BUY, SELL, atau pending dulu.");
 if(p&&isOrder(n.r.action)&&p.r.dest===n.r.dest)throw Error("Order lanjutan perlu nomor layer yang berbeda dari order sumber.");
 const r={...n.r};
 if(from===root&&!initial.includes(r.when))r.when="start";
 if(from!==root&&initial.includes(r.when))r.when=fallback(r.action);
 const next={...g,nodes:g.nodes.map(x=>x.id===to?{...n,r,from}:x)};
 layers(next);return next;
}
function compile(g){
 const m=map(g), d=layers(g);
 if(!m.size)throw Error("Tambah dan sambungkan minimal satu blok order.");
 const orphan=g.nodes.find(n=>d.get(n.id)==null);
 if(orphan)throw Error(J.actions[orphan.r.action]+" belum terhubung ke Mulai. Sambungkan kabelnya dulu.");
 // Keep the user's order of branches, while placing each parent before its dependents.
 const picked=new Set(), order=[];
 const visit=n=>{if(picked.has(n.id))return;if(n.from!==root)visit(m.get(n.from));picked.add(n.id);order.push(n);};
 g.nodes.forEach(visit);
 const rules=order.map(n=>{
  const r={...n.r};delete r.parent;
  if(n.from===root){if(!isOrder(r.action)||!initial.includes(r.when))throw Error("Mulai hanya untuk blok order dengan kondisi mulai atau tren.");r.source=1;}
  else {
   const p=m.get(n.from);
   if(!isOrder(p.r.action)||initial.includes(r.when))throw Error("Periksa sambungan dan pemicu di blok "+J.actions[r.action]+".");
   r.source=p.r.dest;r.parent=order.indexOf(p)+1;
   if(!isOrder(r.action)&&r.action!=="finish")r.dest=p.r.dest;
   if(isOrder(r.action)&&r.dest===r.source)throw Error(J.actions[r.action]+": pilih layer berbeda dari sumber.");
  }
  if(!price.includes(r.when)){r.gate="any";r.trigger=0;}
  return r;
 });
 return F.compile(F.serialize(g.name||"Alur Visual",rules,!!g.repeat,g.maxTicksPerFrame??300));
}
function importRules(spec){
 const nodes=spec.rules.map((r,i)=>({id:"n"+(i+1),r:{...r},from:null}));
 for(const [i,n] of nodes.entries()){
  if(initial.includes(n.r.when)){n.from=root;continue;}
  if(n.r.parent){n.from=nodes[n.r.parent-1]?.id??null;continue;}
  const src=nodes.filter(p=>isOrder(p.r.action)&&p.r.dest===n.r.source);
  if(src.length!==1)throw Error("Rancangan ini punya layer sumber yang ambigu. Tentukan kabelnya di Alur Visual.");
  if(!isOrder(n.r.action)&&n.r.action!=="finish"&&n.r.dest!==n.r.source)throw Error("Rancangan impor mengubah layer lain. Di Alur Visual, sambungkan TP/SL/trailing langsung ke order yang diatur.");
  n.from=src[0].id;
 }
 const g={name:spec.name,repeat:spec.repeat,maxTicksPerFrame:spec.maxTicksPerFrame,nodes};compile(g);return g;
}
globalThis.JarvisWire={root,initial,price,fallback,empty,layers,connect,compile,importRules};
if(typeof module!=="undefined")module.exports=globalThis.JarvisWire;
})();
