"use strict";
(() => {
const {Simulator,parseCSV,demo,config,presets,choices,isMarket}=JarvisReplay;
const $=id=>document.getElementById(id);
const el=(tag,txt,parent)=>{const a=document.createElement(tag);if(txt!==null&&txt!==undefined)a.textContent=txt;if(parent)parent.appendChild(a);return a;};
const N=(k,l,v,min=0)=>[k,l,v,min];
const S=(k,l,v,options)=>[k,l,v,options];
function mount(container,fields){
  const out={}; fields.forEach(([key,label,v,extra])=>{
    const l=el("label",null,$(container));el("span",label,l);
    const c=el(typeof extra==="object"?"select":"input",null,l);
    if(c.tagName==="SELECT")for(const [x,t] of Object.entries(extra))el("option",t,c).value=x;
    else{c.type="number";c.step="any";c.min=extra;c.inputMode="decimal";c.required=true;}
    c.value=v;out[key]=c;
  });return out;
}
const common=[N("lot","Lot",.01,.001),N("sl","SL (poin; 0 mati)",120),N("tp","TP (poin; 0 mati)",200),N("trail","Trailing (poin; 0 mati)",0),N("start","Aktif trailing pada profit (poin)",75)];
const m=mount("manualInputs",[S("type","Jenis order","buy",presets),N("price","Harga pending",0),...common]);
const r=mount("ruleInputs",[S("when","Jika…","up",choices),S("type","Maka…","buy",presets),N("offset","Jarak pending (poin)",80,1),...common]);
const cfg=mount("settings",[N("balance","Saldo awal",1000,.01),N("point","Nilai 1 poin",.01,.0000000001),N("contract","Ukuran kontrak per lot",1,.0000001),N("fee","Komisi pulang-pergi per lot",0),N("slip","Slippage (poin)",0),N("minGap","Jarak minimum (poin)",0),S("tf","Timeframe chart & aturan",5,{1:"M1",5:"M5",15:"M15",30:"M30",60:"H1"}),N("fast","EMA cepat",9,2),N("slow","EMA lambat",21,3)]);
const edits=mount("editFields",[N("stop","Harga SL (0 hapus)",0),N("target","Harga TP (0 hapus)",0),N("trail","Jarak trailing (poin)",0),N("start","Mulai trailing (poin)",0)]);
const raw=o=>Object.fromEntries(Object.entries(o).map(([k,c])=>[k,c.value]));
const at=t=>new Date(t).toISOString().slice(0,19).replace("T"," "), hm=t=>at(t).slice(11,16);
const money=x=>(x<0?"−":"")+Math.abs(x).toLocaleString("id-ID",{minimumFractionDigits:2,maximumFractionDigits:2});
let settings=config(raw(cfg)),src="demo",fileName="",data=demo(settings.point),sim,run=false,rules=[],rid=0,auto=false,view="positions",editing=null;
let applied=null;
const J=JarvisCycle, saveKey="jarvis-cycle-v1";
const canvas=$("chart"),cx=canvas.getContext("2d"), digits=()=>Math.min(10,Math.max(2,Math.ceil(-Math.log10(settings.point))+1));
const fmt=v=>Number(v).toFixed(digits()).replace(/(\.\d+?)0+$/,"$1");
function status(value,error=false){$("notice").textContent=value;$("notice").className=error?"err":"";}
function start(msg){
  run=false;sim=new Simulator(data,settings);sim.auto=auto;sim.rules=rules;sim.cycle=applied?new J.Cycle(applied.data,applied.repeat):null;sim.step();render();
  status(msg??"Replay siap. Klik Putar atau 1 tick.");
}
function toggleFields(){
  m.price.parentElement.hidden=isMarket(m.type.value);m.price.disabled=isMarket(m.type.value);
  r.offset.parentElement.hidden=isMarket(r.type.value);r.offset.disabled=isMarket(r.type.value);
  for(const a of [m,r]){const on=Number(a.trail.value)>0;a.start.parentElement.hidden=!on;a.start.disabled=!on;}
}
$("manualForm").addEventListener("input",toggleFields);$("rulesForm").addEventListener("input",toggleFields);toggleFields();
function ruleDisplay(){
  const node=$("rules");node.replaceChildren();
  for(const a of rules){
    const li=el("li",null,node);
    el("div","Jika "+choices[a.when]+" → "+presets[a.type]+" "+a.lot+" lot"+(!isMarket(a.type)?" @ "+a.offset+" poin":"")+" · SL "+a.sl+" · TP "+a.tp+" · trailing "+a.trail+" poin",li);
    button(li,a.enabled?"Nonaktifkan":"Aktifkan",()=>{a.enabled=!a.enabled;ruleDisplay();});
    button(li,"Hapus",()=>{rules.splice(rules.indexOf(a),1);ruleDisplay();});
  }
  if(!rules.length) {const n=el("li","Belum ada aturan. Coba tombol contoh.",node);n.className="empty";}
  $("auto").setAttribute("aria-pressed",String(auto));$("auto").textContent=auto?"Matikan aturan otomatis":"Aktifkan aturan otomatis";
}
function addRule(values){
  if(rules.length>=12)throw Error("Maksimal 12 aturan.");
  const {when,offset}=values;
  if(!Object.hasOwn(choices,when)||(!isMarket(values.type)&&(!(Number(offset)>0)||!Number.isFinite(Number(offset)))))throw Error("Pilih kondisi dan isi jarak pending positif.");
  const checked=sim.validate({...values,price:1});
  rules.push({...checked,id:++rid,enabled:true,when,offset:Number(offset)});ruleDisplay();
}
$("rulesForm").addEventListener("submit",e=>{e.preventDefault();try{addRule(raw(r));status("Aturan ditambah."+(auto?" Putar replay untuk mengujinya.":" Aktifkan aturan otomatis untuk mengujinya."));}catch(e){status(e.message,true);}});
$("example").onclick=()=>{try{addRule({when:"up",type:"buy",lot:.01,sl:120,tp:200,trail:65,start:75,offset:80});status("Contoh ditambah: Buy saat tren naik, trailing 65 poin setelah profit 75 poin.");}catch(e){status(e.message,true);}};
$("auto").onclick=()=>{if(!auto&&!rules.length){status("Tambahkan aturan dulu.",true);return;}auto=!auto;sim.auto=auto;ruleDisplay();status(auto?"Aturan otomatis aktif pada candle tertutup.":"Aturan otomatis dimatikan.");};
$("manualForm").addEventListener("submit",e=>{e.preventDefault();try{const id=sim.submit(raw(m));status("Order virtual #"+id+" diterima.");render();}catch(e){status(e.message,true);}});
$("settingsForm").addEventListener("submit",e=>{e.preventDefault();try{settings=config(raw(cfg));if(src==="demo")data=demo(settings.point);start("Pengaturan diterapkan. Replay, posisi, dan riwayat diulang.");}catch(e){status(e.message,true);}});
$("upload").addEventListener("change",async e=>{
  const f=e.target.files[0]; if(!f)return;run=false;
  try{
    if(f.size>24*1024*1024)throw Error("Maksimal 24 MB per file.");
    status("Membaca file tick…");const parsed=parseCSV(await f.text());data=parsed.rows;src="file";fileName=f.name;
    start(parsed.rows.length+" tick diimpor."+(parsed.skipped?" "+parsed.skipped+" baris tanpa Bid/Ask pasangan valid dilewati.":"")+" Periksa nilai poin dan ukuran kontrak.");
  }catch(e){status(e.message,true);render();}finally{e.target.value="";}
});
$("demo").onclick=()=>{src="demo";fileName="";data=demo(settings.point);start("Data contoh aktif. Ini bukan harga historis.");};
$("reset").onclick=()=>start("Replay diulang. Aturan tetap; posisi dan riwayat dikosongkan.");
$("play").onclick=()=>{if(sim.i>=data.length-1){status("Data habis. Klik Ulangi replay.");return;}run=!run;render();};
$("step").onclick=()=>{run=false;if(!sim.step())status("Data habis. Klik Ulangi replay.");render();};
$("candle").onclick=()=>{run=false;const t=sim.active.t;while(sim.step()&&sim.active.t===t){}render();};
$("zoom").onchange=()=>chart();
$("closeall").onclick=()=>{for(const p of [...sim.pos])sim.close(p.id,"Tutup semua");status("Posisi ditutup. Order pending tetap aktif.");render();};
$("dismiss").onclick=()=>$("edit").close();
$("editForm").addEventListener("submit",e=>{
  e.preventDefault();try{const v=raw(edits);sim.edit(editing,+v.stop,+v.target,+v.trail,+v.start);$("edit").close();render();}catch(e){$("editError").textContent=e.message;}
});
function edit(p){
  run=false;render();editing=p.id;$("editError").textContent="";
  for(const [k,c] of Object.entries(edits))c.value=p[k]??0;$("edit").showModal();
}
function button(parent,label,fn){const b=el("button",label,parent);b.type="button";b.onclick=fn;return b;}
function ledger(){
 const l=$("ledger");l.replaceChildren();
 const sets={
  positions:[["#","Arah","Lot","Entry","SL","TP","Floating net","Aksi"],sim.pos.map(p=>[p.id,presets[p.type],p.lot,fmt(p.entry),p.stop?fmt(p.stop):"–",p.target?fmt(p.target):"–",money(sim.pnl(p,sim.quote(p.buy,false))),td=>{button(td,"Ubah",()=>edit(p));button(td,"Tutup",()=>{sim.close(p.id);render();});}])],
  pending:[["#","Jenis","Lot","Harga","SL/TP (poin)","Aksi"],sim.pending.map(p=>[p.id,presets[p.type],p.lot,fmt(p.price),p.sl+" / "+p.tp,td=>button(td,"Batalkan",()=>{sim.cancel(p.id);render();})])],
  history:[["#","Arah","Lot","Entry","Keluar","Jam keluar","P/L net","Alasan"],sim.closed.slice(-150).reverse().map(p=>[p.id,presets[p.type],p.lot,fmt(p.entry),fmt(p.exit),at(p.end),money(p.profit),p.reason])],
  journal:[["Waktu","Peristiwa"],sim.events.slice(-100).reverse().map(p=>[at(p.t),p.text])]
 };
 const [head,rows]=sets[view];if(!rows.length){el("p","Belum ada catatan.",l).className="empty";return;}
 const tab=el("table",null,l), tr=el("tr",null,el("thead",null,tab));head.forEach(x=>el("th",x,tr));
 const body=el("tbody",null,tab);for(const row of rows){const tr=el("tr",null,body);for(const x of row){if(typeof x==="function")x(el("td",null,tr));else el("td",x,tr);}}
}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view;document.querySelectorAll("[data-view]").forEach(a=>a.setAttribute("aria-pressed",String(a===b)));ledger();});
$("csv").onclick=()=>{
 if(!sim.closed.length){status("Belum ada posisi yang ditutup.",true);return;}
 const head="id,order,lot,entry,exit,open_time,close_time,net_quote,reason";
 const rows=sim.closed.map(p=>[p.id,presets[p.type],p.lot,p.entry,p.exit,at(p.t),at(p.end),p.profit.toFixed(8),p.reason].join(","));
 const url=URL.createObjectURL(new Blob([[head,...rows].join("\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="jarvis-riwayat.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
};
function chart(){
 if(!sim?.active||!cx)return;
 const bounds=canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),w=bounds.width,h=bounds.height;
 if(w<100||h<100)return;
 const W=Math.round(w*dpr),H=Math.round(h*dpr);if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
 cx.setTransform(dpr,0,0,dpr,0,0);cx.clearRect(0,0,w,h);
 const right=w-77,top=14,bottom=h-28,left=10;
 const bars=sim.bars.slice(-(+ $("zoom").value-1)).concat(sim.active),q=sim.q;
 const levels=[{p:q.bid,name:"Bid",color:"#78c2ff"},{p:q.ask,name:"Ask",color:"#b7a5ff"}];
 for(const p of sim.pending)levels.push({p:p.price,name:"#"+p.id+" pending",color:"#ffc977"});
 for(const p of sim.pos){
   levels.push({p:p.entry,name:"#"+p.id+" entry",color:"#8aa7d1"});
   if(p.stop)levels.push({p:p.stop,name:"#"+p.id+" SL",color:"#f8828f"});
   if(p.target)levels.push({p:p.target,name:"#"+p.id+" TP",color:"#65dfb2"});
 }
 const vals=bars.flatMap(b=>[b.h,b.l,b.fast,b.slow].filter(Number.isFinite)).concat(levels.map(l=>l.p));
 let min=Math.min(...vals),max=Math.max(...vals);const pad=Math.max(settings.point*4,(max-min)*.10);min-=pad;max+=pad;
 const py=p=>top+(max-p)*(bottom-top)/(max-min),dx=(right-left)/Math.max(18,bars.length+1),px=i=>left+dx*(i+.6);
 cx.font="11px system-ui";cx.lineWidth=1;
 for(let k=0;k<=6;k++){
   const p=min+(max-min)*k/6,y=py(p);cx.strokeStyle="#233548";cx.beginPath();cx.moveTo(left,y);cx.lineTo(right,y);cx.stroke();cx.fillStyle="#a0b4c7";cx.fillText(fmt(p),right+5,y+4);
 }
 for(let i=0;i<bars.length;i++){
   const b=bars[i],x=px(i);cx.strokeStyle=cx.fillStyle=b.c>=b.o?"#6ce6ba":"#f38190";
   cx.beginPath();cx.moveTo(x,py(b.h));cx.lineTo(x,py(b.l));cx.stroke();
   cx.fillRect(x-Math.min(7,dx*.30),Math.min(py(b.o),py(b.c)),Math.min(14,dx*.60),Math.max(1,Math.abs(py(b.o)-py(b.c))));
   if(i%Math.max(1,Math.ceil(bars.length/5))===0){cx.fillStyle="#a0b4c7";cx.fillText(hm(b.t),x-3,h-8);}
 }
 for(const [k,color] of [["fast","#f9c374"],["slow","#8eabff"]]){
   cx.strokeStyle=color;cx.beginPath();let started=false;
   bars.forEach((b,i)=>{if(!Number.isFinite(b[k]))return;if(started)cx.lineTo(px(i),py(b[k]));else{cx.moveTo(px(i),py(b[k]));started=true;}});
   cx.stroke();
 }
 const used=[];
 for(const l of levels){
   const y=py(l.p);cx.strokeStyle=l.color;cx.setLineDash([4,4]);cx.beginPath();cx.moveTo(left,y);cx.lineTo(right,y);cx.stroke();cx.setLineDash([]);
   let yy=Math.min(bottom,Math.max(top,y));
   let tries=0;while(used.some(v=>Math.abs(v-yy)<13)&&tries++<15)yy+=13;
   if(yy>bottom+2)continue;used.push(yy);
   cx.fillStyle="#0a1420";cx.fillRect(right-64,yy-9,62,14);
   cx.fillStyle=l.color;cx.fillText(l.name,right-62,yy+1);
 }
}
function render(){
 const cyc=sim.cycle;$("cycleStatus").textContent=cyc?(cyc.phase==="done"?"Siklus selesai":cyc.phase==="running"?"Siklus "+cyc.count+" berjalan":"Menunggu sinyal"):"Belum aktif";
 const q=sim.q;const tf=settings.tf===60?"H1":"M"+settings.tf;
 $("source").textContent=src==="demo"?"DATA CONTOH · BUKAN MARKET ASLI":"REPLAY DARI FILE · BID / ASK";
 $("market").textContent=(src==="demo"?"Pasar contoh":fileName)+" · "+tf;
 $("trend").textContent=({wait:"Menunggu EMA",up:"Tren naik",down:"Tren turun",flat:"EMA seimbang"})[sim.trend];
 $("quotes").textContent="Bid "+fmt(q.bid)+" · Ask "+fmt(q.ask)+" · Spread "+((q.ask-q.bid)/settings.point).toFixed(1)+" poin · "+at(q.t);
 $("play").textContent=run?"Jeda":"Putar";$("progress").max=data.length;$("progress").value=sim.i+1;$("counter").textContent=(sim.i+1)+" / "+data.length+" tick";
 const st=$("stats");st.replaceChildren();
 for(const [label,num,kind] of [["Saldo",sim.balance],["Ekuitas",sim.equity],["P/L tertutup",sim.balance-settings.balance,"pnl"],["Floating net",sim.equity-sim.balance,"pnl"],["Drawdown maks.",sim.drawdown,"percent"]]){
  const v=el("div",null,st);v.className="metric";el("span",label,v);
  const n=el("strong",money(num)+(kind==="percent"?"%":""),v);if(kind==="pnl"&&num)n.className=num>0?"gain":"loss";
 }
 chart();ledger();
}
let phase=0;
setInterval(()=>{
 if(!run)return;
 const speed=Number($("speed").value);
 if(speed===1&&phase++%5!==0)return;
 const n=speed===1?1:speed===5?1:speed===25?5:20;
 for(let i=0;i<n;i++)if(!sim.step()){run=false;status("Data selesai. Posisi terbuka tetap tercatat di ekuitas.");break;}
 render();
},100);
new ResizeObserver(()=>chart()).observe(canvas);
const list=$("cycleRules"), local=()=>{try{return JSON.parse(localStorage.getItem(saveKey));}catch{return null;}};
const restored=local();
let draft=[];
try{if(Array.isArray(restored?.data)&&restored.data.length<=24)draft=restored.data.filter(r=>r&&Object.hasOwn(J.conditions,r.when)&&Object.hasOwn(J.actions,r.action)).map(r=>({...J.sample()[0],...r}));}catch{}
$("cycleRepeat").checked=!!restored?.repeat;
const cycleNote=(txt,err=false)=>{$("cycleNotice").textContent=txt;$("cycleNotice").className=err?"err":"";};
const copy=()=>({data:draft,repeat:$("cycleRepeat").checked});
function persist(){try{localStorage.setItem(saveKey,JSON.stringify(copy()));}catch{}}
function cycleInput(parent,title,value,opts,change){
 const l=el("label",null,parent);el("span",title,l);
 const c=el(opts?"select":"input",null,l);
 if(opts)for(const [k,v] of Object.entries(opts))el("option",v,c).value=k;
 else{c.type="number";c.min="0";c.step="any";c.inputMode="decimal";}
 c.value=value;
 c.onchange=()=>{change(opts?c.value:+c.value);persist();cycleNote("Perubahan tersimpan di browser. Terapkan untuk menguji versi terbaru.");};
 return c;
}
function drawCycle(){
 list.replaceChildren();
 const layers=Object.fromEntries(Array.from({length:8},(_,i)=>[i+1,"Layer "+(i+1)]));
 for(const [i,r] of draft.entries()){
  const box=el("div",null,list);box.className="cycleRule";
  const header=el("div",null,box);header.className="row";
  el("strong","Aturan "+(i+1),header);const buttons=el("div",null,header);buttons.className="actions";
  const move=j=>{[draft[i],draft[j]]=[draft[j],draft[i]];persist();drawCycle();};
  button(buttons,"Naik",()=>move(i-1)).disabled=i===0;
  button(buttons,"Turun",()=>move(i+1)).disabled=i===draft.length-1;
  button(buttons,"Hapus",()=>{draft.splice(i,1);persist();drawCycle();});
  const fields=el("div",null,box);fields.className="inputs";
  const field=(k,label,opts,refresh=false)=>cycleInput(fields,label,r[k],opts,v=>{r[k]=v;if(k==="when"&&!["peak","adverse"].includes(v))r.gate="any";if(refresh)drawCycle();});
  field("when","Jika",J.conditions,true);
  const trend=["up","down"].includes(r.when), price=["peak","adverse"].includes(r.when);
  if(!trend)field("source","Cek layer",layers);
  if(price){field("trigger","Pemicu (poin)");field("gate","Syarat trailing pada layer sumber",{any:"Bebas",off:"Belum aktif",on:"Sudah aktif"});}
  field("action","Maka",J.actions,true);
  if(r.action!=="finish"){
   field("dest","Terapkan ke",layers);
   if(J.orders.includes(r.action))field("lot","Lot");
   if(!isMarket(r.action))field("distance",(J.orders.includes(r.action)?"Jarak pending dari Bid/Ask":r.action==="trail"?"Jarak trailing":"Jarak dari entry")+" (poin)");
  }
 }
 if(!draft.length)el("p","Belum ada aturan. Pilih contoh atau tambah aturan sendiri.",list).className="empty";
}
function download(name,body,type){
 const url=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$("cycleAdd").onclick=()=>{if(draft.length>=24){cycleNote("Maksimal 24 aturan.",true);return;}draft.push({...J.sample()[0]});persist();drawCycle();};
$("cycleExample").onclick=()=>{
 if(draft.length&&!window.confirm("Ganti aturan yang sedang diedit dengan contoh?"))return;
 draft=J.sample();persist();drawCycle();cycleNote("Contoh dimuat. Klik Terapkan, pilih 100×, lalu Putar.");
};
$("cycleRepeat").onchange=persist;
$("cycleRun").onclick=()=>{
 try{applied={data:J.validate(draft),repeat:$("cycleRepeat").checked};persist();
 auto=false;ruleDisplay();start("Siklus aktif. Pilih 100× dan klik Putar.");
 cycleNote("Siklus diterapkan. Tekan Putar di chart dan lihat keputusan di Journal.");
 }catch(e){cycleNote(e.message,true);}
};
$("cycleExport").onclick=()=>{try{
 download("JARVIS_Jika_Maka_Tester.mq5",JarvisExport.generate(draft,settings,$("cycleRepeat").checked),"text/plain;charset=utf-8");
 cycleNote("File .mq5 dibuat dari aturan yang tampil. Kompilasi dan jalankan di MT5 Strategy Tester (hedging).");
 }catch(e){cycleNote(e.message,true);}};
$("cycleSave").onclick=()=>{try{
 const verified=J.validate(draft);download("jarvis-aturan-siklus.json",JSON.stringify({version:1,data:verified,repeat:$("cycleRepeat").checked},null,2),"application/json");
 cycleNote("Aturan disimpan ke file JSON.");
 }catch(e){cycleNote(e.message,true);}};
$("cycleLoad").onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{if(f.size>200000)throw Error("File aturan terlalu besar.");const obj=JSON.parse(await f.text());
 if(obj.version!==1)throw Error("Versi file aturan tidak dikenal.");
 const verified=J.validate(obj.data);draft=verified;$("cycleRepeat").checked=!!obj.repeat;persist();drawCycle();cycleNote("Aturan dimuat. Klik Terapkan untuk menguji.");
 }catch(err){cycleNote(err.message,true);}finally{e.target.value="";}
};
drawCycle();if(draft.length)cycleNote("Aturan tersimpan dimuat. Klik Terapkan untuk menguji.");
ruleDisplay();start();
})();
