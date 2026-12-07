"use strict";
(() => {
const presets = {buy:"Buy",sell:"Sell",buyStop:"Buy Stop",sellStop:"Sell Stop",buyLimit:"Buy Limit",sellLimit:"Sell Limit"};
const isBuy = type => /^buy/.test(type);
const isMarket = type => type === "buy" || type === "sell";
const choices = {up:"Tren naik",down:"Tren turun",crossUp:"EMA cepat memotong ke atas",crossDown:"EMA cepat memotong ke bawah",breakUp:"Candle tutup di atas high sebelumnya",breakDown:"Candle tutup di bawah low sebelumnya"};
const config = (p = {}) => {
  const vals={balance:1000,point:0.01,contract:1,fee:0,slip:0,minGap:0,tf:5,fast:9,slow:21,...p};
  for(const k of Object.keys(vals)) vals[k]=Number(vals[k]);
  if(Object.values(vals).some(x=>!Number.isFinite(x))||vals.balance<=0||vals.point<=0||vals.contract<=0||vals.fee<0||vals.slip<0||vals.minGap<0||
     ![1,5,15,30,60].includes(vals.tf)||!Number.isInteger(vals.fast)||!Number.isInteger(vals.slow)||vals.fast<2||vals.slow>250||vals.fast>=vals.slow)throw Error("Periksa saldo, ukuran poin, timeframe, dan periode EMA. EMA cepat harus lebih kecil dari EMA lambat (maks. 250).");
  return vals;
};
const number = s => /^-?\d+(?:[.,]\d+)?$/.test(s)?Number(s.replace(",", ".")):NaN;
const date = s => {
  if(/^\d{10}(?:\d{3})?$/.test(s))return Number(s)*(s.length===10?1000:1);
  const iso=s.replace(/^(\d{4})[./](\d{2})[./](\d{2})/,"$1-$2-$3").replace(/\s+/,"T");
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(iso)?iso:iso+"Z");
};
function parseCSV(raw) {
  const lines=raw.replace(/^\uFEFF/,"").split(/\r?\n/).filter(x=>x.trim());
  if(lines.length<3||lines.length>200001)throw Error("CSV perlu 2–200.000 baris tick plus header.");
  const sep=lines[0].includes("\t")?"\t":lines[0].includes(";")?";":",";
  const cells=s=>s.split(sep).map(x=>x.trim().replace(/^"(.*)"$/,"$1"));
  const headers=cells(lines[0]).map(x=>x.toLowerCase().replace(/[<>\s_]/g,""));
  const col=(...names)=>headers.findIndex(x=>names.includes(x));
  const d=col("date","tanggal"),t=col("time","datetime","timestamp"),b=col("bid"),a=col("ask");
  if(t<0||b<0||a<0)throw Error("Header harus punya time, bid, ask; format MT5 <DATE> dan <TIME> juga bisa.");
  let bid,ask; const rows=[]; const stats={skipped:0};
  for(let i=1;i<lines.length;i++){
    const c=cells(lines[i]), stamp=date(d<0?c[t]??"":(c[d]??"")+" "+(c[t]??""));
    if(!Number.isFinite(stamp))throw Error("Waktu tidak terbaca di baris "+(i+1)+".");
    if(i>1&&stamp<stats.last)throw Error("Urutkan waktu dari paling lama. Periksa baris "+(i+1)+".");
    stats.last=stamp;
    const nb=c[b]??"",na=c[a]??"";
    if(nb)bid=number(nb);if(na)ask=number(na);
    if(!(bid>0&&ask>=bid)){stats.skipped++;continue;}
    rows.push({t:stamp,bid,ask});
  }
  if(rows.length<2)throw Error("Butuh minimal 2 kutipan Bid/Ask valid. File OHLC saja tidak cukup.");
  return {rows,skipped:stats.skipped};
}
function demo(point=0.01) {
  let seed=674921,p=2300;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  return Array.from({length:3500},(_,i)=>{
    const direction=[1,1,-1,-1,0,1,-1,1][Math.floor(i/420)%8];
    p+=direction*.24+(rnd()-.5)*1.06+(i%579===0?(rnd()-.5)*15:0);
    const bid=+(Math.round(p/point)*point).toFixed(10), ask=+(bid+(10+Math.floor(rnd()*17))*point).toFixed(10);
    return {t:Date.UTC(2026,0,5,8)+i*10000,bid,ask};
  });
}
class Simulator {
  constructor(ticks,settings){
    this.data=ticks;this.cfg=config(settings);this.pos=[];this.pending=[];this.closed=[];this.closedById=new Map();this.events=[];this.bars=[];this.i=-1;this.next=1;this.balance=this.cfg.balance;
    this.peak=this.balance;this.drawdown=0;this.emaFast=null;this.emaSlow=null;this.trend="wait";this.auto=false;this.rules=[];this.active=null;
  }
  get q(){return this.data[this.i];}
  quote(buy,open){return buy===open?this.q.ask:this.q.bid;}
  pnl(p,px){return ((px-p.entry)*(p.buy?1:-1))*p.lot*this.cfg.contract-p.lot*this.cfg.fee;}
  get equity(){return this.balance+(this.q?this.pos.reduce((v,p)=>v+this.pnl(p,this.quote(p.buy,false)),0):0);}
  stamp(text){this.events.push({t:this.q?.t??0,text}); if(this.events.length>1000)this.events.shift();}
  measure(){const e=this.equity;this.peak=Math.max(e,this.peak);this.drawdown=Math.max(this.drawdown,100*(this.peak-e)/this.peak);}
  snap(v){return +(Math.round(v/this.cfg.point)*this.cfg.point).toFixed(10);}
  validate(v){
    const out={type:v.type,lot:Number(v.lot),sl:Number(v.sl),tp:Number(v.tp),trail:Number(v.trail),start:Number(v.start),price:Number(v.price),rule:v.rule??null};
    if(!Object.hasOwn(presets,out.type)||!Number.isFinite(out.lot)||out.lot<=0||out.lot>100||
       ["sl","tp","trail","start"].some(k=>!Number.isFinite(out[k])||out[k]<0)||(!isMarket(out.type)&&!(out.price>0)))throw Error("Periksa tipe, harga, lot (0–100) dan jarak poin.");
    return out;
  }
  submit(v){
    if(!this.q)throw Error("Belum ada kutipan.");
    if(this.pos.length+this.pending.length>=20)throw Error("Maksimal 20 posisi dan order pending aktif.");
    const o={...this.validate(v),id:this.next++,buy:isBuy(v.type)};
    if(isMarket(o.type)){this.fill(o);return o.id;}
    o.price=this.snap(o.price); const q=this.quote(o.buy,true);
    const gap=o.type.endsWith("Stop")?(o.buy?o.price-q:q-o.price):(o.buy?q-o.price:o.price-q);
    if(gap<=1e-10||gap+1e-10<this.cfg.minGap*this.cfg.point)throw Error("Harga pending salah sisi atau terlalu dekat dengan Bid/Ask.");
    this.pending.push(o);this.stamp("#"+o.id+" "+presets[o.type]+" menunggu");return o.id;
  }
  fill(o){
    const slip=o.type.endsWith("Limit")?0:this.cfg.slip*this.cfg.point;
    const entry=this.quote(o.buy,true)+(o.buy?slip:-slip);
    const sign=o.buy?1:-1;
    const stop=o.sl?this.snap(entry-sign*o.sl*this.cfg.point):null;
    const target=o.tp?this.snap(entry+sign*o.tp*this.cfg.point):null;
    this.checkStops(o.buy,stop,target);
    this.pos.push({...o,entry,stop,target,t:this.q.t});
    this.stamp("#"+o.id+" "+presets[o.type]+" aktif");this.measure();
  }
  checkStops(buy,stop,target){
    const close=this.quote(buy,false),sign=buy?1:-1,gap=this.cfg.minGap*this.cfg.point;
    if(stop!==null&&(!(stop>0)||(close-stop)*sign<=1e-10||(close-stop)*sign+1e-10<gap))throw Error("SL salah sisi atau terlalu dekat dari harga penutupan (cek spread).");
    if(target!==null&&(!(target>0)||(target-close)*sign<=1e-10||(target-close)*sign+1e-10<gap))throw Error("TP salah sisi atau terlalu dekat dari harga penutupan.");
  }
  edit(id,s,t,trail,start){
    const p=this.pos.find(p=>p.id===id);if(!p)throw Error("Posisi sudah ditutup.");
    if([s,t,trail,start].some(k=>!Number.isFinite(k)||k<0))throw Error("Masukkan harga/jarak yang valid.");
    const sl=s?this.snap(s):null,tp=t?this.snap(t):null;
    this.checkStops(p.buy,sl,tp);Object.assign(p,{stop:sl,target:tp,trail,start});this.stamp("#"+id+" SL/TP diperbarui");
  }
  cancel(id){const at=this.pending.findIndex(p=>p.id===id);if(at>=0){this.pending.splice(at,1);this.stamp("#"+id+" pending dibatalkan");}}
  close(id,reason="Manual"){
    const at=this.pos.findIndex(p=>p.id===id);if(at<0)return;
    const [p]=this.pos.splice(at,1);
    const exit=this.quote(p.buy,false)+(reason==="TP"?0:(p.buy?-1:1)*this.cfg.slip*this.cfg.point);
    const profit=this.pnl(p,exit);this.balance+=profit;
    const record={...p,exit,profit,reason,end:this.q.t};this.closed.push(record);this.closedById.set(id,record);this.stamp("#"+id+" ditutup: "+reason);this.measure();
  }
  pendingHit(p){
    const q=this.quote(p.buy,true);
    if(p.type==="buyStop")return q>=p.price;
    if(p.type==="sellStop")return q<=p.price;
    if(p.type==="buyLimit")return q<=p.price;
    return q>=p.price;
  }
  step(){
    if(this.i+1>=this.data.length)return false;
    this.i++;
    const q=this.q, stamp=Math.floor(q.t/(this.cfg.tf*60000))*this.cfg.tf*60000;
    const isNew=this.active&&this.active.t!==stamp;
    if(isNew){
      const bar=this.active, before=this.bars.at(-1), prev=this.trend;
      this.emaFast=(this.emaFast??bar.c)+(bar.c-(this.emaFast??bar.c))*2/(this.cfg.fast+1);
      this.emaSlow=(this.emaSlow??bar.c)+(bar.c-(this.emaSlow??bar.c))*2/(this.cfg.slow+1);
      this.bars.push({...bar,fast:this.emaFast,slow:this.emaSlow});
      if(this.bars.length>=this.cfg.slow)this.trend=this.emaFast>this.emaSlow?"up":this.emaFast<this.emaSlow?"down":"flat";
      this.signals={up:this.trend==="up",down:this.trend==="down",crossUp:prev==="down"&&this.trend==="up",crossDown:prev==="up"&&this.trend==="down",
        breakUp:!!before&&bar.c>before.h,breakDown:!!before&&bar.c<before.l};
      this.active=null;
    }
    if(!this.active)this.active={t:stamp,o:q.bid,h:q.bid,l:q.bid,c:q.bid};
    const c=this.active;c.h=Math.max(c.h,q.bid);c.l=Math.min(c.l,q.bid);c.c=q.bid;
    for(const p of [...this.pos]){
      const x=this.quote(p.buy,false),sign=p.buy?1:-1;
      if(p.stop!==null&&(x-p.stop)*sign<=1e-10){this.close(p.id,"SL");continue;}
      if(p.target!==null&&(x-p.target)*sign>=-1e-10){this.close(p.id,"TP");continue;}
      if(p.trail>0&&(p.forceTrail||(x-p.entry)*sign+1e-10>=p.start*this.cfg.point)){
        const proposed=this.snap(x-sign*p.trail*this.cfg.point);
        if(proposed>0&&(x-proposed)*sign>1e-10&&(x-proposed)*sign+1e-10>=this.cfg.minGap*this.cfg.point&&(p.stop===null||(proposed-p.stop)*sign>1e-10))p.stop=proposed;
      }
    }
    for(const p of [...this.pending]){
      if(!this.pendingHit(p))continue;
      this.pending=this.pending.filter(a=>a.id!==p.id);
      try{this.fill(p);}catch(e){this.stamp("#"+p.id+" gagal isi: "+e.message);}
    }
    if(isNew&&this.auto){
      for(const r of this.rules){
        if(!r.enabled||!this.signals[r.when]||this.pos.concat(this.pending).some(p=>p.rule===r.id))continue;
        const buy=isBuy(r.type),sign=(buy===r.type.endsWith("Stop"))?1:-1;
        try{this.submit({...r,rule:r.id,price:this.quote(buy,true)+sign*r.offset*this.cfg.point});}
        catch(e){this.stamp("Aturan "+r.id+": "+e.message);}
      }
    }
    if(this.cycle)this.cycle.tick(this,!!isNew);
    this.measure();return true;
  }
}
globalThis.JarvisReplay={Simulator,parseCSV,demo,config,presets,choices,isBuy,isMarket};
if(typeof module!=="undefined")module.exports=globalThis.JarvisReplay;
})();
