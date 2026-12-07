"use strict";
(() => {
const {Simulator,parseCSV,demo,config,presets,isMarket}=JarvisReplay;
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
const cfg=mount("settings",[N("balance","Saldo awal",1000,.01),N("point","Nilai 1 poin",.01,.0000000001),N("contract","Ukuran kontrak per lot",1,.0000001),N("fee","Komisi pulang-pergi per lot",0),N("slip","Slippage (poin)",0),N("minGap","Jarak minimum (poin)",0),S("tf","Timeframe chart & aturan",5,{1:"M1",5:"M5",15:"M15",30:"M30",60:"H1"}),N("fast","EMA cepat",9,2),N("slow","EMA lambat",21,3)]);
const raw=o=>Object.fromEntries(Object.entries(o).map(([k,c])=>[k,c.value]));
const at=t=>new Date(t).toISOString().slice(0,19).replace("T"," "), hm=t=>at(t).slice(11,16);
const money=x=>(x<0?"−":"")+Math.abs(x).toLocaleString("id-ID",{minimumFractionDigits:2,maximumFractionDigits:2});
const bundled=globalThis.JarvisXAU;
const historical=()=>bundled.rows.map(([t,b,a])=>({t:bundled.start+t,bid:b/bundled.scale,ask:a/bundled.scale}));
let settings=config(raw(cfg)),src="demo",fileName="",data=demo(settings.point),sim,run=false,view="positions";
if(bundled){src="builtin";data=historical();cfg.tf.value="1";cfg.contract.value="100";$("speed").value="100";settings=config(raw(cfg));}
let applied=null,flowConfig=null;
const J=JarvisCycle, saveKey="jarvis-cycle-v1";
const canvas=$("chart"),cx=canvas.getContext("2d"), digits=()=>Math.min(10,Math.max(2,Math.ceil(-Math.log10(settings.point))+1));
const fmt=v=>Number(v).toFixed(digits()).replace(/(\.\d+?)0+$/,"$1");
function status(value,error=false){$("notice").textContent=value;$("notice").className=error?"err":"";}
function start(msg){
  run=false;clock=null;chartRound=null;sim=new Simulator(data,settings);sim.cycle=applied?new J.Cycle(applied.data,applied.repeat):null;sim.step();if(flowConfig)sim.cycle=new F.Flow(flowConfig.spec,settings);render();
  status(msg??"Replay siap. Klik Putar atau 1 tick.");
}
$("settingsForm").addEventListener("submit",e=>{e.preventDefault();try{settings=config(raw(cfg));if(src==="demo")data=demo(settings.point);start("Pengaturan diterapkan. Replay, posisi, dan riwayat diulang.");}catch(e){status(e.message,true);}});
$("upload").addEventListener("change",async e=>{
  const f=e.target.files[0]; if(!f)return;run=false;
  try{
    if(f.size>24*1024*1024)throw Error("Maksimal 24 MB per file.");
    status("Membaca file tick…");const parsed=parseCSV(await f.text());data=parsed.rows;src="file";fileName=f.name;
    start(parsed.rows.length+" tick diimpor."+(parsed.skipped?" "+parsed.skipped+" baris tanpa Bid/Ask pasangan valid dilewati.":"")+" Periksa nilai poin dan ukuran kontrak.");
  }catch(e){status(e.message,true);render();}finally{e.target.value="";}
});
$("builtIn").disabled=!bundled;
$("builtIn").onclick=()=>{if(!bundled)return;src="builtin";fileName="";data=historical();start("XAUUSD historis siap, 60 menit Bid/Ask. Tidak ada koneksi live.");};
$("demo").onclick=()=>{src="demo";fileName="";data=demo(settings.point);start("Data contoh aktif. Ini bukan harga historis.");};
$("reset").onclick=()=>start("Replay diulang. Aturan tetap; posisi dan riwayat dikosongkan.");
$("play").onclick=()=>{if(sim.i>=data.length-1){status("Data habis. Klik Ulangi replay.");return;}if(!run&&liveFlow()?.mode==="stopped"){status("Alur sudah dihentikan. Pilih Ulangi replay atau terapkan ulang siklus.");return;}run=!run;clock=null;render();};
$("step").onclick=()=>{run=false;if(!sim.step()){liveFlow()?.end();status("Data habis. Klik Ulangi replay.");}else afterReplayTick();render();};
$("candle").onclick=()=>{run=false;const t=sim.active.t;while(sim.step()){if(afterReplayTick()||sim.active.t!==t)break;}render();};
$("zoom").onchange=()=>chart();
function button(parent,label,fn){const b=el("button",label,parent);b.type="button";b.onclick=fn;return b;}
function ledger(){
 const l=$("ledger");l.replaceChildren();
 const sets={
  positions:[["#","Arah","Lot","Entry","SL","TP","Floating net"],sim.pos.map(p=>[p.id,presets[p.type],p.lot,fmt(p.entry),p.stop?fmt(p.stop):"–",p.target?fmt(p.target):"–",money(sim.pnl(p,sim.quote(p.buy,false)))])],
  pending:[["#","Jenis","Lot","Harga","SL/TP (poin)"],sim.pending.map(p=>[p.id,presets[p.type],p.lot,fmt(p.price),p.sl+" / "+p.tp])],
  history:[["#","Arah","Lot","Entry","Keluar","Jam keluar","P/L net","Alasan"],sim.closed.slice(-150).reverse().map(p=>[p.id,presets[p.type],p.lot,fmt(p.entry),fmt(p.exit),at(p.end),money(p.profit),p.reason])],
  journal:[["Waktu","Peristiwa"],sim.events.slice(-100).reverse().map(p=>[at(p.t),p.text])]
 };
 const [head,rows]=sets[view];if(!rows.length){el("p","Belum ada catatan.",l).className="empty";return;}
 const tab=el("table",null,l), tr=el("tr",null,el("thead",null,tab));head.forEach(x=>el("th",x,tr));
 const body=el("tbody",null,tab);for(const row of rows){const tr=el("tr",null,body);for(const x of row)el("td",x,tr);}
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
 planLevels(levels);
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
 priceScale={units:(max-min)/(bottom-top),top,bottom,py};
 const used=[];
 for(const l of levels){
   const y=py(l.p);cx.strokeStyle=l.color;cx.setLineDash([4,4]);cx.beginPath();cx.moveTo(left,y);cx.lineTo(right,y);cx.stroke();cx.setLineDash([]);
   if(l.handle)continue;
   let yy=Math.min(bottom,Math.max(top,y));
   let tries=0;while(used.some(v=>Math.abs(v-yy)<13)&&tries++<15)yy+=13;
   if(yy>bottom+2)continue;used.push(yy);
   cx.fillStyle="#0a1420";cx.fillRect(right-64,yy-9,62,14);
   cx.fillStyle=l.color;cx.fillText(l.name,right-62,yy+1);
 }
 if(!drag)paintHandles(levels,py,top,bottom);
}
function render(){
 const cyc=sim.cycle;$("cycleStatus").textContent=cyc?(cyc.phase==="done"?"Siklus selesai":cyc.phase==="running"?"Siklus "+cyc.count+" berjalan":"Menunggu sinyal"):"Belum aktif";
 const q=sim.q;const tf=settings.tf===60?"H1":"M"+settings.tf;
 $("source").textContent=src==="builtin"?"60 MENIT HISTORIS · TERSIMPAN":src==="demo"?"DATA CONTOH · BUKAN MARKET ASLI":"REPLAY DARI FILE · BID / ASK";
 $("market").textContent=(src==="builtin"?bundled.symbol+" · "+bundled.label:src==="demo"?"Pasar contoh":fileName)+" · "+tf;
 $("trend").textContent=({wait:"Menunggu EMA",up:"Tren naik",down:"Tren turun",flat:"EMA seimbang"})[sim.trend];
 $("quotes").textContent="Bid "+fmt(q.bid)+" · Ask "+fmt(q.ask)+" · Spread "+((q.ask-q.bid)/settings.point).toFixed(1)+" poin · "+at(q.t);
 $("play").textContent=run?"Jeda":"Putar";$("progress").max=data.length;$("progress").value=sim.i+1;$("counter").textContent=(sim.i+1)+" / "+data.length+" tick";
 const st=$("stats");st.replaceChildren();
 for(const [label,num,kind] of [["Saldo",sim.balance],["Ekuitas",sim.equity],["P/L tertutup",sim.balance-settings.balance,"pnl"],["Floating net",sim.equity-sim.balance,"pnl"],["Drawdown maks.",sim.drawdown,"percent"]]){
  const v=el("div",null,st);v.className="metric";el("span",label,v);
  const n=el("strong",money(num)+(kind==="percent"?"%":""),v);if(kind==="pnl"&&num)n.className=num>0?"gain":"loss";
 }
 paintFlow();paintPlan();chart();ledger();
}
let phase=0,clock=null;
setInterval(()=>{
 if(!run)return;
 const speed=Number($("speed").value);
 if(src==="demo"&&speed===1&&phase++%5!==0)return;
 const now=performance.now();
 if(!clock)clock={wall:now,until:sim.q.t};
 clock.until+=Math.min(500,now-clock.wall)*speed;clock.wall=now;
 const f=liveFlow(), n=Math.min(f?.spec.maxTicksPerFrame??2500,src==="demo"?(speed===1?1:speed===5?1:speed===25?5:20):2500);
 for(let i=0;i<n;i++){
  if(src!=="demo"&&data[sim.i+1]?.t>clock.until)break;
  if(!sim.step()){run=false;f?.end();status("Data selesai. Posisi terbuka tetap tercatat di ekuitas.");break;}
  if(afterReplayTick())break;
 }
 if(src!=="demo"&&f)f.frame(run&&data[sim.i+1]?.t<=clock.until);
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
  const field=(k,label,opts,refresh=false)=>cycleInput(fields,label,r[k],opts,v=>{r[k]=v;if(k==="when"&&!["peak","adverse","profit"].includes(v))r.gate="any";if(refresh)drawCycle();});
  field("when","Jika",J.conditions,true);
  const trend=["up","down","start"].includes(r.when), price=["peak","adverse","profit"].includes(r.when);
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
 try{applied={data:J.validate(draft),repeat:$("cycleRepeat").checked};flowConfig=null;persist();
 start("Siklus aktif. Pilih 100× dan klik Putar.");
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
const P=JarvisPlan;
let plan=null, chartRound=null, editKey=null, drag=null, priceScale=null, sheetInputs={};
const handles=$("chartHandles"), handleMap=new Map();
function asPlan(type){
 const n=plan??P.defaults();
 return {...n,type:type??n.type};
}
function currentLayer(i=1){
 const id=chartRound?sim.cycle?.slots[i]?.id:null;
 return sim.pos.find(p=>p.id===id);
}
function afterReplayTick(){
 const f=liveFlow();if(f?.fault){run=false;status("Eksekusi alur dijeda: "+f.fault,true);return true;}
 if(f&&f.phase==="done"&&!f.repeat&&f.mode==="running"){run=false;f.stop("Siklus selesai");status("Siklus kode selesai. Lihat Alur & log atau ekspor .mq5.");return true;}
 return afterPlanTick();
}
function afterPlanTick(){
 if(!chartRound)return false;
 if(sim.cycle?.phase==="done"){run=false;status("Siklus selesai. Cek jejak di bawah chart.");return true;}
 const p=currentLayer();
 if(p&&plan.follow==="pause"&&!chartRound.prompted&&(plan.followGate!=="off"||!p.trail)){
  const gain=(sim.quote(p.buy,false)-p.entry)*(p.buy?1:-1)/settings.point;
  const peak=sim.cycle.slots[1]?.high??0;
  if(plan.followWhen==="peak"?(peak>0&&peak-gain+1e-7>=plan.trigger):gain<=-plan.trigger+1e-7){
   chartRound.prompted=true;run=false;sim.stamp((plan.followWhen==="peak"?"Mundur dari puncak ":"Harga melawan ")+plan.trigger+" poin: menunggu tindakan");
   showSheet("next");status("Replay dijeda. Pilih tindakan saat harga melawan.");
   return true;
  }
 }
 return false;
}
function currentPending(i=1){
 const id=chartRound?sim.cycle?.slots[i]?.id:null;
 return sim.pending.find(p=>p.id===id);
}
const stopClose=()=>{for(const p of [...sim.pending])sim.cancel(p.id);for(const p of [...sim.pos])sim.close(p.id,"Stop simulasi");if(sim.cycle){sim.cycle.phase="done";sim.cycle.repeat=false;}};
function repricePending(o,price){
 const q=sim.quote(o.buy,true), px=sim.snap(price);
 const g=(o.buy===o.type.endsWith("Stop")?1:-1)*(px-q);
 if(px<=0||g<=1e-10||g+1e-10<settings.minGap*settings.point)throw Error("Pending harus tetap di sisi yang benar dan di luar jarak minimum.");
 o.price=px;sim.stamp("#"+o.id+" harga pending digeser");
}
const T=JarvisText, textInput=$("strategyInput"), textResult=$("textResult");
let parsedText=null;
try{textInput.value=localStorage.getItem("jarvis-strategy-text")??"";}catch{}
function closeText(){$("textSheet").hidden=true;}
function clearTextPreview(){
 parsedText=null;$("textApply").disabled=true;
 textResult.textContent="Klik Baca strategi untuk melihat aturan sebelum diterapkan.";
 try{localStorage.setItem("jarvis-strategy-text",textInput.value);}catch{}
}
textInput.oninput=clearTextPreview;
$("textPlan").onclick=()=>{
 run=false;clock=null;closeSheet();$("play").textContent="Putar";
 $("textSheet").hidden=false;
};
$("textClose").onclick=closeText;
$("textExample").onclick=()=>{textInput.value=T.example;clearTextPreview();};
$("textPreview").onclick=()=>{
 const res=T.parse(textInput.value);
 parsedText=res.plan??null;$("textApply").disabled=!parsedText;textResult.replaceChildren();
 if(!parsedText){
  const ul=el("ul",null,textResult);ul.className="err";
  for(const m of res.errors)el("li",m,ul);
  el("div","Tidak ada perubahan pada chart.",textResult);return;
 }
 const ol=el("ol",null,textResult);for(const m of T.summary(res.plan))el("li",m,ol);
 for(const w of res.warnings)el("div",w,textResult).className="warn";
};
$("textApply").onclick=()=>{
 if(!parsedText)return;
 if(sim.pos.length||sim.pending.length){el("div","Klik Stop untuk menyelesaikan order virtual sebelumnya, lalu terapkan lagi.",textResult).className="err";return;}
 plan={...parsedText};chartRound=null;sim.cycle=null;applied=null;flowConfig=null;closeText();render();
 status("Strategi tertulis sudah ditampilkan. Geser level jika perlu, lalu klik Play dari titik ini.");
};
function paintPlan(){
 const p=currentLayer(), pend=currentPending();
 const buy=plan&&JarvisReplay.isBuy(plan.type);
 $("chartPlanActions").hidden=!plan;
 $("planStart").disabled=!!chartRound&&!["done"].includes(sim.cycle?.phase);
 $("planClear").disabled=!!chartRound&&sim.cycle?.phase!=="done";
 const head=p?presets[p.type]+" aktif @ "+fmt(p.entry):pend?presets[pend.type]+" menunggu @ "+fmt(pend.price):
  plan?presets[plan.type]+" · "+plan.lot+" lot":"Pilih Buy atau Sell untuk mulai menyusun siklus dari chart.";
 const details=plan&&!chartRound?(plan.when==="up"?" · jika tren naik":plan.when==="down"?" · jika tren turun":"")+" · TP "+plan.tp+" · "+(plan.slMode==="off"?"SL mati":plan.slMode==="trail"?"Trailing "+plan.trail:"SL "+plan.sl)+" poin · Geser label level di tepi chart.":"";
 $("chartPlanInfo").textContent=head+details;
 if(!chartRound){$("chartTrace").textContent="";return;}
 const recent=sim.events.filter(e=>e.text.startsWith("Jika–Maka")||/aktif|ditutup|Siklus|menunggu|digeser/.test(e.text)).slice(-3);
 const n=sim.balance-chartRound.balance;
 $("chartTrace").textContent=(sim.cycle?.phase==="done"?"Siklus selesai":sim.pos.length?"Posisi berjalan":sim.cycle?.phase==="waiting"&&plan.when!=="start"?"Menunggu tren "+(plan.when==="up"?"naik":"turun")+" dari EMA":"Menunggu entry")+" · P/L tertutup "+money(n)+" · "+recent.map(e=>e.text).join(" › ");
}
function planLevels(levels){
 if(!plan)return;
 const color={entry:"#abbeed",tp:"#65dfb2",sl:"#f8828f",adverse:"#ffc677",pending:"#ffc977"};
 const add=(p,key,label)=>{if(p>0)levels.push({p,name:label,color:color[key],handle:key});};
 if(chartRound){
  const live=currentLayer(), first=currentPending(), extra=currentPending(2);
  if(live){
   if(live.target)add(live.target,"tp","TP");
   if(live.stop)add(live.stop,"sl","SL");
  }
  if(first)add(first.price,"pending","Entry");
  if(extra)add(extra.price,"pending","Pending 2");
  return;
 }
 const ep=P.entry(plan,sim.q,settings.point),sgn=JarvisReplay.isBuy(plan.type)?1:-1;
 add(ep,"entry","Entry");
 if(plan.tp)add(ep+sgn*plan.tp*settings.point,"tp","TP");
 if(plan.slMode!=="off"&&plan.sl)add(ep-sgn*plan.sl*settings.point,"sl","SL");
 if(plan.follow!=="hold"&&plan.followWhen==="adverse")add(ep-sgn*plan.trigger*settings.point,"adverse","Melawan");
 for(const b of plan.extraFollows??[])if(b.followWhen==="adverse"){const px=ep-sgn*b.trigger*settings.point;if(px>0)levels.push({p:px,name:"Pemicu "+b.trigger,color:color.adverse});}
}
function gripClick(item){
 if(item.handle==="pending"){status("Geser label pending saat replay dijeda. Entry yang sudah terisi tidak bisa dipindah.");return;}
 const key=({entry:"entry",tp:"tp",sl:"sl",adverse:"next"})[item.handle];
 if(key)showSheet(key);
}
function paintHandles(items,py,top,bottom){
 const alive=new Set(),used=[];
 for(const it of items.filter(x=>x.handle)){
  const id=it.handle+it.name;alive.add(id);
  let b=handleMap.get(id);
  if(!b){
   b=el("button","",handles);b.type="button";b.className="chartHandle";handleMap.set(id,b);
   b.addEventListener("pointerdown",e=>{
    if(!priceScale||sheetOpen()||e.button!==0)return;
    run=false;$("play").textContent="Putar";b.setPointerCapture(e.pointerId);
    const item=b._item;
    drag={item,from:e.clientY,pointer:e.pointerId,scale:{...priceScale},changed:false,px:item.p};
   });
   b.addEventListener("pointermove",e=>{
    if(!drag||drag.pointer!==e.pointerId)return;
    const dy=e.clientY-drag.from;
    if(Math.abs(dy)<4&&!drag.changed)return;
    drag.changed=true;drag.px=sim.snap(drag.item.p-dy*drag.scale.units);
    b.style.top=Math.max(drag.scale.top,Math.min(drag.scale.bottom,drag.scale.py(drag.px)))+"px";
    b.textContent=drag.item.name+" "+fmt(drag.px);
   });
   b.addEventListener("pointerup",e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    const d=drag;drag=null;
    if(d.changed){
     b._suppress=true;setTimeout(()=>b._suppress=false,0);
     try{applyDrag(d.item,d.px);}catch(err){status(err.message,true);}
     render();
    }
   });
   b.addEventListener("pointercancel",()=>{drag=null;render();});
   b.onclick=()=>{if(!b._suppress)gripClick(b._item);};
  }
  b._item=it;b.style.color=it.color;
  const row=Math.max(top,Math.min(bottom,py(it.p)));
  let y=row;
  for(let i=1;used.some(o=>Math.abs(o-y)<25)&&i<=12;i++){const off=25*Math.ceil(i/2)*(i%2?1:-1);const next=row+off;if(next>=top&&next<=bottom)y=next;}
  used.push(y);
  b.style.top=y+"px";b.textContent=it.name+" "+fmt(it.p);b.setAttribute("aria-label",it.name+" "+fmt(it.p));
 }
 for(const [k,b] of handleMap)if(!alive.has(k)){b.remove();handleMap.delete(k);}
}
function applyDrag(item,px){
 if(!(px>0))throw Error("Harga level harus positif.");
 if(chartRound){
  if(item.handle==="pending"){
   const o=currentPending(item.name==="Pending 2"?2:1);
   if(!o)throw Error("Order sudah tidak pending.");
   repricePending(o,px);
  }else{
   const p=currentLayer();if(!p)throw Error("Posisi awal sudah tertutup.");
   sim.edit(p.id,item.handle==="sl"?px:p.stop??0,item.handle==="tp"?px:p.target??0,p.trail,p.start);
  }
  status("Level "+item.name+" digeser di replay ini.");return;
 }
 const ep=P.entry(plan,sim.q,settings.point),sign=JarvisReplay.isBuy(plan.type)?1:-1;
 if(item.handle==="entry"){
  Object.assign(plan,P.fromEntryDrag(plan,sim.q,px,settings.point));
  status("Entry digeser menjadi "+presets[plan.type]+". Harga pasar Bid/Ask tidak berubah.");
 }else{
  const pts=Math.round((px-ep)*sign/settings.point)*(item.handle==="tp"?1:-1);
  if(pts<1)throw Error("Taruh "+item.name+" di sisi yang benar dari harga entry.");
  plan[item.handle==="adverse"?"trigger":item.handle]=pts;
  status(item.name+" diubah menjadi "+pts+" poin dari entry.");
 }
}
function sheetOpen(){return !$("chartSheet").hidden;}
function closeSheet(){$("chartSheet").hidden=true;editKey=null;}
function showSheet(key,side){
 closeText();run=false;$("play").textContent="Putar";
 if(chartRound&&sim.cycle?.phase!=="done"&&(key==="entry"||key==="next"&&(!chartRound.prompted||chartRound.followChosen))){
  status("Siklus berjalan. Pilih Stop untuk mengubah entry atau aturan lanjutan.");return;
 }
 if(chartRound&&sim.cycle?.phase==="done")chartRound=null;
 if(chartRound&&!currentLayer()&&["tp","sl"].includes(key)){status("TP/SL rancangan diterapkan saat entry terisi. Tunggu posisi aktif atau pilih Stop untuk mengubah rancangan.");return;}
 if(!plan&&!side&&key!=="entry"){status("Pilih Buy atau Sell dulu.");return;}
 const next=asPlan(side);
 if(side&&plan&&JarvisReplay.isBuy(plan.type)===JarvisReplay.isBuy(side))next.type=plan.type;
 const live=currentLayer();
 editKey=key;$("sheetError").textContent="";$("sheetFields").replaceChildren();
 $("sheetTitle").textContent=({entry:"Atur entry",tp:"Atur Take Profit",sl:"Atur Stop Loss / trailing",next:"Jika harga melawan"})[key];
 const f=key==="entry"?[S("type","Jenis entry",next.type,JarvisReplay.isBuy(next.type)?{buy:"Buy pasar",buyStop:"Buy Stop",buyLimit:"Buy Limit"}:{sell:"Sell pasar",sellStop:"Sell Stop",sellLimit:"Sell Limit"}),N("lot","Lot",next.lot,.001),S("when","Mulai entry",next.when,{start:"Saat Play",up:"Jika tren naik",down:"Jika tren turun"}),N("entryOffset","Jarak pending dari Bid/Ask (poin)",next.entryOffset,1)]:
   key==="tp"?[N("tp",live?"Harga TP (0 hapus)":"Jarak TP dari entry (poin; 0 mati)",live?live.target??0:next.tp)]:
   key==="sl"?[S("slMode","Mode",live?(live.trail?"trail":live.stop?"fixed":"off"):next.slMode,{off:"Tanpa SL",fixed:"SL tetap",trail:"SL + trailing"}),N("sl",live?"Harga SL (0 hapus)":"Jarak SL awal (poin; 0 mati)",live?live.stop??0:next.sl),N("trail","Jarak trailing (poin)",live?.trail||next.trail,1),N("activation","Mulai setelah profit (poin)",live?.start??next.activation)]:
   [S("followWhen","Ukur dari",next.followWhen,{adverse:"Entry: harga melawan",peak:"Puncak profit: harga mundur"}),N("trigger","Jarak pemicu (poin)",next.trigger,1),S("follow","Maka",next.follow,P.followChoices),N("followLot","Lot layer 2",next.followLot,.001),N("followOffset","Jarak order pending dari Bid/Ask (poin)",next.followOffset,1),N("followTP","TP layer 2 (poin; 0 mati)",next.followTP),N("followSL","SL layer 2 (poin; 0 mati)",next.followSL),N("followTrail","Jarak trailing lanjutan (poin)",next.followTrail,1)];
 sheetInputs=mount("sheetFields",f);
 const sync=()=>{
  const see=(n,v)=>{if(sheetInputs[n]){sheetInputs[n].parentElement.hidden=!v;sheetInputs[n].disabled=!v;}};
  const type=sheetInputs.type?.value,fol=sheetInputs.follow?.value, sl=sheetInputs.slMode?.value;
  see("entryOffset",type&&!isMarket(type));see("sl",sl!=="off");see("trail",sl==="trail");see("followTrail",fol==="trail");see("activation",sl==="trail");
  for(const n of ["followLot","followTP","followSL"])see(n,J.orders.includes(fol));
  see("followOffset",J.orders.includes(fol)&&!isMarket(fol));
 };
 for(const c of Object.values(sheetInputs))c.addEventListener("change",sync);
 sync();$("chartSheet").hidden=false;
}
$("sheetForm").onsubmit=e=>{
 e.preventDefault();
 try{
  const vals=Object.fromEntries(Object.entries(sheetInputs).filter(([,c])=>!c.disabled).map(([k,c])=>[k,c.tagName==="SELECT"?c.value:Number(c.value)]));
  const p=currentLayer();
  if(p&&editKey==="tp"){
   sim.edit(p.id,p.stop??0,vals.tp,p.trail,p.start);
  }else if(p&&editKey==="sl"){
   const trail=vals.slMode==="trail"?vals.trail:0;
   sim.edit(p.id,vals.slMode==="off"?0:vals.sl,p.target??0,trail,trail?vals.activation:0);p.forceTrail=false;
  }else{
   const updated={...asPlan(),...vals};const rs=P.rules(updated);
   if(chartRound&&editKey==="next"){
    const cy=sim.cycle;
    const prior=new Set([...cy.fired].map(i=>JSON.stringify(cy.rules[i])));
    cy.rules=rs;cy.fired=new Set(rs.flatMap((r,i)=>prior.has(JSON.stringify(r))?[i]:[]));
    chartRound.followChosen=true;
    cy.tick(sim,false);
   }
   plan=updated;
  }
  closeSheet();status(plan&&plan.follow!=="hold"&&plan.followWhen==="adverse"&&plan.slMode!=="off"&&plan.sl>0&&plan.sl<=plan.trigger?"SL sama/dekat dengan pemicu melawan: posisi bisa kena SL sebelum aksi lanjutan. Ubah jaraknya jika aksi harus berjalan lebih dulu.":"Pengaturan chart disimpan.");render();
 }catch(err){$("sheetError").textContent=err.message;}
};
$("marketBuy").onclick=()=>showSheet("entry","buy");$("marketSell").onclick=()=>showSheet("entry","sell");
$("planTP").onclick=()=>showSheet("tp");$("planSL").onclick=()=>showSheet("sl");$("planNext").onclick=()=>showSheet("next");
$("sheetClose").onclick=closeSheet;
function full(on){document.body.classList.toggle("chart-full",on);$("chartFull").setAttribute("aria-pressed",String(on));$("chartFull").textContent=on?"Keluar layar penuh":"Layar penuh";}
$("chartFull").onclick=()=>full(!document.body.classList.contains("chart-full"));
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(!$("textSheet").hidden)closeText();else if(sheetOpen())closeSheet();else full(false);}});
$("planStart").onclick=()=>{
 try{
  if(!plan)throw Error("Pilih entry dulu.");
  if(sim.i>=data.length-1)throw Error("Data habis. Klik Ulangi replay.");
  if(sim.pos.length||sim.pending.length)throw Error("Klik Stop untuk menutup simulasi sebelumnya.");
  const rs=P.rules(plan), c=new J.Cycle(rs), ep=P.entry(plan,sim.q,settings.point);
  if(plan.when==="start"&&isMarket(plan.type)){
   const buy=JarvisReplay.isBuy(plan.type),dir=buy?1:-1,entry=ep+dir*settings.slip*settings.point;
   sim.checkStops(buy,plan.slMode!=="off"&&plan.sl?sim.snap(entry-dir*plan.sl*settings.point):null,plan.tp?sim.snap(entry+dir*plan.tp*settings.point):null);
  }
  const prev=sim.cycle;if(plan.when==="start")c.tick(sim,false);
  if(plan.when==="start"&&!c.count){sim.cycle=prev;throw Error("Entry belum valid. Periksa jarak pending dan Journal.");}
  sim.cycle=c;flowConfig=null;chartRound={balance:sim.balance};closeSheet();closeText();clock=null;run=true;status(plan.when==="start"?"Siklus virtual dimulai dari kutipan saat ini.":"Replay berjalan. Entry menunggu tren dari EMA candle tertutup.");render();
 }catch(err){status(err.message,true);render();}
};
$("planBuilder").onclick=()=>{
 try{if(plan?.follow==="pause")throw Error("Pilih aksi otomatis selain Jeda sebelum menyalin ke Rancang Siklus.");const data=P.rules(plan);if(draft.length&&!window.confirm("Ganti draf Rancang Siklus dengan aturan dari chart?"))return;
 draft=data;$("cycleRepeat").checked=false;persist();drawCycle();cycleNote("Aturan dari chart disalin. Geseran setelah entry aktif hanya berlaku di replay.");
 full(false);$("cycle-builder").scrollIntoView({block:"start"});
 }catch(err){status(err.message,true);}
};
$("planClear").onclick=()=>{plan=null;chartRound=null;closeSheet();render();};
$("stop").onclick=()=>{run=false;closeSheet();stopClose();liveFlow()?.stop();status("Simulasi dihentikan. Posisi ditutup dan pending virtual dibatalkan.");render();};

const F=JarvisFlow, flowKey="jarvis-visual-wire-v1";
let ruleEdit=null;
function liveFlow(){return sim?.cycle instanceof F.Flow?sim.cycle:null;}
function flowNotice(t,err=false){$("flowNotice").textContent=t;$("flowNotice").className=err?"err":"";}
function showView(id){
 const code=id==="flow";if(code){full(false);closeSheet();closeText();}
 $("chartView").hidden=code;$("flowWorkspace").hidden=!code;
 for(const [k,on] of [["chartTab",!code],["flowTab",code]]){
  $(k).setAttribute("aria-selected",String(on));$(k).tabIndex=on?0:-1;
 }
 if(!code){$("chartWorkspace").scrollIntoView({block:"start"});chart();}
 else {$("flowWorkspace").scrollIntoView({block:"start"});planWires();}
 paintFlow();
}
$("chartTab").onclick=()=>showView("chart");$("flowTab").onclick=()=>showView("flow");$("chartFlow").onclick=()=>showView("flow");
for(const id of ["chartTab","flowTab"])$(id).addEventListener("keydown",e=>{
 if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
 e.preventDefault();
 const to=e.key==="Home"?"chart":e.key==="End"?"flow":id==="flowTab"?"chart":"flow";
 showView(to);$(to==="chart"?"chartTab":"flowTab").focus();
});
const W=JarvisWire, {initial:initialConditions,price:priceConditions,root:wireRoot}=W;
let graph=W.empty(), selectedWire=null, wirePointer=null, flowFrame=0;
try{
 const saved=localStorage.getItem(flowKey);
 if(saved){graph=JSON.parse(saved);W.layers(graph);}
 else {const old=localStorage.getItem("jarvis-code-v1");if(old)graph=W.importRules(F.compile(old));}
}catch{graph=W.empty();}
const allLayers=Object.fromEntries(Array.from({length:8},(_,i)=>[i+1,"Layer "+(i+1)]));
const actionHints={
 buy:"Buy masuk pada Ask.",sell:"Sell masuk pada Bid.",
 buyStop:"Di atas Ask; aktif jika Ask menyentuh atau melewati level.",
 sellStop:"Di bawah Bid; aktif jika Bid menyentuh atau melewati level.",
 buyLimit:"Di bawah Ask.",sellLimit:"Di atas Bid.",
 setTP:"Target dihitung dari harga entry order yang tersambung.",
 setSL:"Batas rugi dihitung dari harga entry order yang tersambung.",
 trail:"Setelah terpicu, trailing hanya memperketat SL order yang tersambung.",
 finish:"Tutup posisi dan batalkan pending milik siklus."
};
function closeFlowRule(){ruleEdit=null;$("flowRuleForm").hidden=true;}
function saveFlow(msg="Draf tersimpan. Sambungkan semua blok, kemudian terapkan ke chart."){
 $("flowSummary").replaceChildren();try{localStorage.setItem(flowKey,JSON.stringify(graph));}catch{}
 drawFlowRules();flowNotice(msg);paintFlow();
}
function connectPorts(from,to){
 if(guardFlowEdit())return;
 try{
  graph=W.connect(graph,from,to);selectedWire=null;saveFlow("Kabel tersambung.");$("wireHint").textContent="Kabel tersambung. Ketuk Keluar untuk membuat sambungan lain.";
 }catch(e){flowNotice(e.message,true);$("wireHint").textContent=e.message;}
}
function planWires(){cancelAnimationFrame(flowFrame);flowFrame=requestAnimationFrame(drawWires);}
function drawWires(){
 const board=$("wireBoard"),s=$("flowWires"), b=board.getBoundingClientRect();
 s.replaceChildren();
 if(!b.width||!b.height)return;
 s.setAttribute("viewBox","0 0 "+b.width+" "+b.height);
 const point=(id,key)=>{
  const q=board.querySelector("button[data-"+key+'="'+id+'"]')?.getBoundingClientRect();
  return q?{x:q.left+q.width/2-b.left,y:(key==="out"?q.bottom-4:q.top+4)-b.top}:null;
 };
 const path=(from,to,draft=false)=>{
  if(!from||!to)return;
  const p=document.createElementNS("http://www.w3.org/2000/svg","path"), dy=Math.max(18,Math.abs(to.y-from.y)*.48);
  p.setAttribute("d",`M${from.x},${from.y} C${from.x},${from.y+dy} ${to.x},${to.y-dy} ${to.x},${to.y}`);
  p.setAttribute("class",draft?"wireDraft":"wirePath");s.appendChild(p);
 };
 for(const n of graph.nodes)if(n.from)path(point(n.from,"out"),point(n.id,"in"));
 if(wirePointer?.moved)path(point(wirePointer.from,"out"),{x:wirePointer.x-b.left,y:wirePointer.y-b.top},true);
}
function wireOut(p,id){
 const b=button(p,"● Keluar",()=>{
  if(guardFlowEdit())return;
  selectedWire=selectedWire===id?null:id;
  for(const n of document.querySelectorAll("[data-out]"))n.setAttribute("aria-pressed",String(n.dataset.out===selectedWire));
  $("wireHint").textContent=selectedWire?"Sekarang ketuk Masuk pada blok tujuan.":"Kabel belum dipilih.";
 });
 b.className="wirePort";b.dataset.out=id;b.setAttribute("aria-pressed",String(selectedWire===id));
 b.onpointerdown=e=>{if(e.button!==0||ruleEdit)return;wirePointer={from:id,pointer:e.pointerId,baseX:e.clientX,baseY:e.clientY,x:e.clientX,y:e.clientY,moved:false};};
}
document.addEventListener("pointermove",e=>{
 if(wirePointer?.pointer!==e.pointerId)return;
 wirePointer.x=e.clientX;wirePointer.y=e.clientY;
 wirePointer.moved ||= Math.hypot(e.clientX-wirePointer.baseX,e.clientY-wirePointer.baseY)>10;
 if(wirePointer.moved)planWires();
});
document.addEventListener("pointerup",e=>{
 if(wirePointer?.pointer!==e.pointerId)return;
 const w=wirePointer;wirePointer=null;planWires();
 if(!w.moved)return;
 const input=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-in]");
 if(input)connectPorts(w.from,input.dataset.in);
});
document.addEventListener("pointercancel",e=>{if(wirePointer?.pointer===e.pointerId){wirePointer=null;planWires();}});
new ResizeObserver(planWires).observe($("wireBoard"));
function drawFlowRules(){
 const list=$("flowRuleList");list.replaceChildren();$("flowRepeat").checked=!!graph.repeat;
 const depth=W.layers(graph);
 const row=()=>{const r=el("div",null,list);r.className="wireRow";return r;};
 const base=el("article",null,row());base.className="wireCard wireStart";el("strong","▶ Mulai",base);wireOut(base,wireRoot);
 const rows=new Map();
 const grouped=[...new Set(graph.nodes.map(n=>depth.get(n.id)))].sort((a,b)=>(a??999)-(b??999));
 for(const d of grouped){if(d==null)el("h3","Belum terhubung ke Mulai",list).className="wireUnlinked";rows.set(d,row());}
 for(const [i,n] of graph.nodes.entries()){
  const r=n.r,p=graph.nodes.find(x=>x.id===n.from), order=J.orders.includes(r.action), card=el("article",null,rows.get(depth.get(n.id)));
  card.className="wireCard "+(n.from?"":"unlinked");
  const input=button(card,"Masuk ●",()=>{if(selectedWire)connectPorts(selectedWire,n.id);else $("wireHint").textContent="Ketuk Keluar pada blok sumber dulu, lalu Masuk di sini.";});
  input.className="wirePort";input.dataset.in=n.id;
  const title=el("strong",J.actions[r.action].toUpperCase()+(order?" · L"+r.dest:""),card);
  title.className=r.action.startsWith("buy")?"gain":r.action.startsWith("sell")?"loss":"";
  el("small",J.conditions[r.when]+(p?" · L"+p.r.dest:"")+(priceConditions.includes(r.when)?" · "+r.trigger+" poin":"")+(r.gate==="off"?" · trailing belum aktif":r.gate==="on"?" · trailing aktif":""),card);
  const params=[order?r.lot+" lot":null,r.distance?r.distance+" poin":null].filter(Boolean).join(" · ");if(params)el("small",params,card);
  const a=el("div",null,card);a.className="wireActions";
  button(a,"Ubah",()=>openFlowRule(r.action,n.id));
  if(n.from)button(a,"Putus",()=>{if(guardFlowEdit())return;n.from=null;saveFlow("Kabel dilepas. Sambungkan ulang sebelum simulasi.");});
  button(a,"Hapus",()=>{if(guardFlowEdit())return;if(selectedWire===n.id)selectedWire=null;graph.nodes=graph.nodes.filter(q=>q!==n).map(q=>q.from===n.id?{...q,from:null}:q);saveFlow();});
  const prev=graph.nodes.slice(0,i).findLastIndex(q=>q.from===n.from);
  if(prev>=0)button(a,"Dahulukan",()=>{if(guardFlowEdit())return;[graph.nodes[i],graph.nodes[prev]]=[graph.nodes[prev],graph.nodes[i]]; saveFlow("Urutan kondisi dari blok sumber diperbarui.");});
  if(order)wireOut(card,n.id);
 }
 planWires();
}
function openFlowRule(action,id=null){
 if(guardFlowEdit())return;
 const order=J.orders.includes(action), distance=action!=="finish"&&!isMarket(action);
 if(id===null&&graph.nodes.length>=24){flowNotice("Maksimal 24 blok dalam satu siklus.",true);return;}
 const n=graph.nodes.find(x=>x.id===id), used=new Set(graph.nodes.filter(x=>J.orders.includes(x.r.action)).map(x=>x.r.dest));
 const free=Array.from({length:8},(_,i)=>i+1).find(i=>!used.has(i))??1;
 const d=n?.r??{when:order?"start":W.fallback(action),dest:free,lot:.01,distance:order?400:action==="trail"?50:300,trigger:200,gate:"any"};
 $("flowRuleFields").replaceChildren();$("flowRuleTitle").textContent=(n?"Ubah ":"Tambah ")+J.actions[action];
 $("flowRuleHint").textContent=actionHints[action];$("flowRuleError").textContent="";
 const conditions=Object.fromEntries(Object.entries(J.conditions).filter(([w])=>n?.from===wireRoot?initialConditions.includes(w):n?.from||!order?!initialConditions.includes(w):true));
 const fs=[S("when","Jika",d.when,conditions),N("trigger","Pemicu (poin)",d.trigger||200,1),
  S("gate","Status trailing pada order sumber",d.gate??"any",{any:"Bebas",off:"Belum aktif",on:"Sudah aktif"})];
 if(order)fs.push(S("dest","Buka di layer",d.dest,allLayers),N("lot","Lot",d.lot,.00000001));
 if(distance)fs.push(N("distance",order?"Jarak pending (poin)":"Jarak (poin)",d.distance||300,1));
 const fields=mount("flowRuleFields",fs);
 if(fields.lot)fields.lot.max="100";
 for(const k of ["trigger","distance"])if(fields[k]){fields[k].step="1";fields[k].max="100000000";}
 const sync=()=>{for(const k of ["trigger","gate"]){const hide=!priceConditions.includes(fields.when.value);fields[k].parentElement.hidden=hide;fields[k].disabled=hide;}};
 fields.when.onchange=sync;sync();ruleEdit={action,id,fields,order,distance};$("flowRuleForm").hidden=false;
 $("flowRuleForm").scrollIntoView({block:"nearest"});fields.when.focus({preventScroll:true});
}
for(const b of document.querySelectorAll("[data-flow-action]"))b.onclick=()=>openFlowRule(b.dataset.flowAction);
$("flowRuleCancel").onclick=closeFlowRule;
$("flowRepeat").onchange=()=>{graph.repeat=$("flowRepeat").checked;saveFlow();};
$("flowRuleForm").onsubmit=e=>{
 e.preventDefault();if(!ruleEdit)return;
 const {action,id,fields,order,distance}=ruleEdit, when=fields.when.value, price=priceConditions.includes(when);
 const r={when,action,source:1,dest:fields.dest?+fields.dest.value:1,lot:order?+fields.lot.value:.01,distance:distance?+fields.distance.value:0,trigger:price?+fields.trigger.value:0,gate:price?fields.gate.value:"any"};
 if(id){graph.nodes.find(n=>n.id===id).r=r;}else{
  const next=Math.max(0,...graph.nodes.map(n=>+n.id.slice(1)))+1;
  graph.nodes.push({id:"n"+next,r,from:null});
 }
 closeFlowRule();saveFlow();
};
drawFlowRules();
function guardFlowEdit(){
 if(!ruleEdit)return false;
 $("flowRuleError").textContent="Simpan atau batalkan blok yang sedang diedit dulu.";
 $("flowRuleForm").scrollIntoView({block:"nearest"});return true;
}
function loadFlowText(s){
 if(guardFlowEdit())return;
 if(graph.nodes.length&&!window.confirm("Ganti blok dan kabel yang sedang disusun?"))return;
 try {graph=W.importRules(F.compile(s));selectedWire=null;saveFlow("Contoh atau rancangan sudah disambungkan.");}
 catch(e){flowNotice(e.message,true);}
}
$("flowExample").onclick=()=>loadFlowText(F.example());
$("flowFromChart").onclick=()=>{
 try{
  if(!plan)throw Error("Belum ada rancangan Buy/Sell atau strategi di chart.");
  if(plan.follow==="pause")throw Error("Ubah “Jeda dan pilih tindakan” menjadi aksi otomatis sebelum diambil.");
  loadFlowText(F.serialize("Rancangan dari chart",P.rules(plan)));
 }catch(e){flowNotice(e.message,true);}
};
$("flowFromBuilder").onclick=()=>{
 try{loadFlowText(F.serialize("Rancangan siklus",J.validate(draft),$("cycleRepeat").checked));}
 catch(e){flowNotice(e.message,true);}
};
function checkFlow(){
 if(guardFlowEdit())return null;
 const s=$("flowSummary");s.replaceChildren();
 try{
  const spec=W.compile(graph);
  for(const [i,r] of spec.rules.entries()){
   if((r.action==="trail"||J.orders.includes(r.action)&&!isMarket(r.action))&&r.distance<settings.minGap)
    throw Error("Aturan "+(i+1)+": jarak "+r.distance+" poin di bawah batas simulasi ("+settings.minGap+" poin). Ubah jarak atau pengaturan simbol.");
  }
  for(const w of spec.warnings)el("div",w,s).className="warn";
  flowNotice("Valid: "+spec.rules.length+" aturan. Terapkan ke chart untuk menguji.");
  paintFlow();return spec;
 }catch(e){flowNotice(e.message,true);paintFlow();return null;}
}
$("flowCheck").onclick=checkFlow;
$("flowApply").onclick=()=>{
 const spec=checkFlow();if(!spec)return;
 if(sim.pos.length||sim.pending.length){flowNotice("Masih ada posisi atau pending virtual. Buka Chart dan pilih Stop sebelum mengganti strategi.",true);return;}
 if(sim.i>=data.length-1){flowNotice("Data replay sudah habis. Ulangi replay dulu dari tab Chart.",true);return;}
 run=false;clock=null;applied=null;plan=null;chartRound=null;
 flowConfig={spec,source:JSON.stringify(graph)};sim.cycle=new F.Flow(spec,settings);
 showView("chart");status("Siklus diterapkan. Klik Putar untuk menguji di chart, lalu ekspor .mq5.");render();
};
function exportFlow(){
 const f=liveFlow();if(!f?.canExport())return;
 try{
  const differs=JSON.stringify(graph)!==flowConfig?.source;
  if(differs&&!window.confirm("Draf aturan berbeda. Unduh versi yang terakhir dijalankan di chart?"))return;
  download("JARVIS_Alur_Tester.mq5",f.export(),"text/plain;charset=utf-8");
  const extra=f.count?"":" Belum ada entry di bagian replay yang diuji.";
  flowNotice("Ekspor memakai aturan yang sudah diterapkan dan diputar."+extra);status("File .mq5 tester dibuat dari versi replay."+extra);
 }catch(e){flowNotice(e.message,true);status(e.message,true);}
}
$("flowExport").onclick=exportFlow;$("chartFlowExport").onclick=exportFlow;
function paintFlow(){
 const f=liveFlow(),m=f?.metrics,ready=!!f?.canExport();
 $("chartFlow").hidden=!f;$("flowChartSummary").hidden=!f;
 $("flowExport").disabled=!ready;$("chartFlowExport").disabled=!ready;
 if(f)$("flowChartStatus").textContent=f.spec.name+" · "+(m.ticks?m.ticks+" tick · "+f.count+" siklus": "Siap, belum diputar")+(f.fault?" · error":"");

}

drawCycle();if(draft.length)cycleNote("Aturan tersimpan dimuat. Klik Terapkan untuk menguji.");
start();
})();
