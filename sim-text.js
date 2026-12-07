"use strict";
(() => {
const P=globalThis.JarvisPlan;
const point="(?:\\s*(?:points?|poin|pts)\\b)?";
const integer="(\\d+)";
const signedNum="([0-9]+(?:[.,][0-9]+)?)";
const order="(buy stop|sell stop|buy limit|sell limit|buy|sell)";
const typeOf=s=>s.replace(/ (.)/g,(_,c)=>c.toUpperCase());
const toNumber=s=>Number(s.replace(",","."));
const example="Jika tren naik, Buy 0,01 lot.\nJika Buy aktif, TP 300 poin dan SL 350 poin.\nJika harga turun 200 poin dari entry, jeda dan pilih tindakan.";
const tidy=s=>s.toLowerCase().replace(/\btrend\b/g,"tren").replace(/\bbeli\b/g,"buy").replace(/\bjual\b/g,"sell").replace(/\b(stop|limit)\s+(buy|sell)\b/g,"$2 $1").replace(/\btarget\s+profit\b|\btake\s+profit\b/g,"tp").replace(/\bstop\s+loss\b/g,"sl").replace(/\b(nggak|tidak)\s+(?:pakai|perlu)\s+(tp|sl)\b/g,"tanpa $2").replace(/→|=>/g," maka ").replace(/\s+/g," ").trim();
const stray=s=>s.replace(/\b(?:dan|dengan|jarak|sejauh|sebesar|sejumlah|sebanyak|lot|poin|points?|pts|posisi|awal|pertama|pasang|gunakan|pakai|atur|tambahkan|jadi|maka|lalu|kemudian|otomatis|di|ke|yang|tolong|saya|langsung|entry|order|akan|sebanyak|nilai|saja)\b|[,:=()\s-]/g,"");
function parse(input){
 const lines=String(input??"").trim().split(/(?:\r?\n|;|\.(?!\d)|!(?!\d))+/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length||String(input).length>3500||lines.length>18)return {errors:["Isi strategi, maksimal 18 kalimat atau baris."]};
 const p={...P.defaults(),when:"start",tp:0,sl:0,slMode:"off",activation:0,followTP:0,followSL:0};
 const errors=[],seen=new Set(),branches=[];let entered=false,firstSide=null,target=p,localSeen=seen;
 function put(k,v){if(localSeen.has(k)&&target[k]!==v)throw Error("Nilai "+({tp:"TP",sl:"SL",activation:"aktivasi trailing",lot:"lot",when:"pemicu entry"}[k]??k)+" ditulis lebih dari sekali dengan isi berbeda.");target[k]=v;localSeen.add(k);}
 function protections(s,layer2=false){
  const take=(re,fn)=>{const m=s.match(re);if(!m)return false;fn(m);s=s.replace(re," ");return true;};
  take(new RegExp("\\b(?:trailing(?: sl)?|sl trailing)\\s*(?:sejauh|jarak|=|:)?\\s*"+integer+point+"(?:\\s+(?:mulai|aktif|nyala)(?:\\s+(?:saat|setelah|ketika))?\\s+(?:profit|untung|plus)\\s*"+integer+point+")?"),m=>{
   if(layer2)throw Error("Trailing layer 2 belum didukung di kolom teks. Gunakan Rancang Siklus.");
   put("trail",+m[1]);if(m[2]!=null)put("activation",+m[2]);
   put("slMode","trail");
  });
  for(const k of ["tp","sl"]){
   let re=new RegExp("\\b(?:tanpa "+k+"|"+k+"\\s+(?:mati|nonaktif))\\b");
   if(take(re,()=>{put(layer2?"follow"+k.toUpperCase():k,0);if(k==="sl"&&!layer2&&p.slMode!=="trail")p.slMode="off";})){continue;}
   re=new RegExp("\\b"+k+"\\s*(?:tetap|sejauh|jarak|=|:)?\\s*"+integer+point);
   take(re,m=>{
    put(layer2?"follow"+k.toUpperCase():k,+m[1]);
    if(k==="sl"&&!layer2&&p.slMode!=="trail")p.slMode=+m[1]?"fixed":"off";
   });
  }
  return s;
 }
 function entrySide(s,follow=false){
  const re=new RegExp("\\b"+order+"\\b"), m=s.match(re);
  if(!m)throw Error("Tulis Buy, Sell, Buy Stop, Sell Stop, Buy Limit, atau Sell Limit.");
  const type=typeOf(m[1]);s=s.replace(re," ");
  const key=follow?"followLot":"lot";
  const withLot=new RegExp("\\b(?:lot\\s*(?:=|:)?\\s*"+signedNum+"|"+signedNum+"\\s+lot)\\b");
  const l=s.match(withLot);
  if(l){put(key,toNumber(l[1]??l[2]));s=s.replace(withLot," ");}
  else if(!follow){
   const bare=new RegExp("^\\s*"+signedNum+"(?=\\s|$)");
   const b=s.match(bare);if(b){put("lot",toNumber(b[1]));s=s.replace(bare," ");}
  }
  s=protections(s,follow);
  if(/(Stop|Limit)$/.test(type)){
   const re=new RegExp("\\b(?:(?:jarak|sejauh|berjarak)\\s*)?"+integer+"\\s*(?:poin|point|points|pts)\\b(?:\\s+(?:di\\s+)?(?:atas|bawah)\\s+(?:harga\\s+)?(?:market|pasar|bid|ask))?");
   const d=s.match(re);if(!d)throw Error("Order pending perlu jarak, misalnya Buy Stop 400 poin.");
   const upper=type==="buyStop"||type==="sellLimit";
   if((/\batas\b/.test(d[0])&&!upper)||(/\bbawah\b/.test(d[0])&&upper))throw Error("Arah jarak tidak cocok dengan jenis pending.");
   if((type.startsWith("buy")&&/\bbid\b/.test(d[0]))||(type.startsWith("sell")&&/\bask\b/.test(d[0])))throw Error("Buy pending memakai Ask; Sell pending memakai Bid.");
   put(follow?"followOffset":"entryOffset",+d[1]);s=s.replace(re," ");
  }
  if(stray(s))throw Error("Ada bagian order yang belum kupahami: “"+s.trim()+"”.");
  return type;
 }
 for(const [i,raw] of lines.entries()){
  try{
   let s=tidy(raw);
   if(/-\s*\d/.test(s))throw Error("Angka jarak atau lot tidak bisa negatif.");
   if(/\d\s*\/\s*\d|\batau\b/.test(s))throw Error("Pilih satu nilai atau satu tindakan, bukan beberapa alternatif.");
   if(/^(?:jika\s+)?(?:tp|sl|posisi\s+(?:utama|pertama))\s+(?:tercapai|kena|tersentuh|ditutup|tutup)[\s,]*(?:maka\s+)?(?:akhiri|selesaikan|tutup)\s+siklus$/.test(s))continue;
   const against=new RegExp("^(?:jika|kalau|bila|saat|ketika)\\s+(?:(?:setelah\\s+)?(?:posisi\\s+)?(?:buy|sell)\\s+aktif[ ,]+)?(?:harga|market|pasar|posisi)\\s+(?:bergerak\\s+)?(melawan(?:\\s+(?:entry|posisi))?|turun|naik|mundur)\\s*"+integer+point+"(?:\\s+dari\\s+(harga\\s+entry|entry|puncak(?:\\s+profit)?))?[ ,]*(?:maka\\s+)?(.+)$");
   const waiting=/\b(?:dan\s+|saat\s+)?(?:sl\s+)?trailing\s+belum\s+(?:aktif|jalan)\b/.test(s);
   const a=s.replace(/\b(?:dan\s+|saat\s+)?(?:sl\s+)?trailing\s+belum\s+(?:aktif|jalan)\b/,"").match(against);
   if(a){
    if(!entered)throw Error("Tulis aturan Buy atau Sell awal sebelum kondisi harga melawan.");
    if(branches.length>=4)throw Error("Maksimal empat cabang lanjutan di kolom teks.");
    const base=P.defaults();
    target={...Object.fromEntries(Object.keys(base).filter(k=>k==="trigger"||k.startsWith("follow")).map(k=>[k,base[k]])),followTP:0,followSL:0,branchOrder:i};
    localSeen=new Set();
    target.followGate=waiting?"off":"any";
    const k=/puncak/.test(a[3]??"")?"peak":"adverse";
    if(k==="adverse"&&((firstSide==="buy"&&a[1]==="naik")||(firstSide==="sell"&&a[1]==="turun")))throw Error("Gerakan itu searah dengan posisi awal. Tulis “harga melawan” atau pilih arah yang berlawanan.");
    if(k==="peak"&&((firstSide==="buy"&&a[1]==="naik")||(firstSide==="sell"&&a[1]==="turun")))throw Error("Arah itu bukan gerakan mundur dari puncak profit posisi.");
    put("followWhen",k);put("trigger",+a[2]);
    const then=a[4].trim().replace(/^(?:lanjutkan dengan|tambahkan|tambahkan layer(?:\s+(?:2|kedua))?|pasang|buka)\s+/,"");
    if(/^(?:jeda(?:\s+(?:dan|lalu)\s+pilih(?:\s+tindakan)?)?|pause)$/.test(then))put("follow","pause");
    else if(/^(?:(?:akhiri|selesaikan|tutup)\s+siklus|(?:tutup|close)\s+semua(?:\s+posisi)?)$/.test(then))put("follow","finish");
    else if(/^(?:trailing(?: sl)?|sl trailing)\b/.test(then)){
     const m=then.match(new RegExp("^(?:trailing(?: sl)?|sl trailing)\\s+(?:jarak\\s+)?"+integer+point+"$"));
     if(!m)throw Error("Tulis jarak trailing, misalnya “trailing SL 50 poin”.");
     put("follow","trail");put("followTrail",+m[1]);
    }else put("follow",entrySide(then,true));
    if(target.follow==="pause"&&branches.some(b=>b.follow==="pause"))throw Error("Pilih satu pemicu jeda per siklus.");
    if(globalThis.JarvisCycle.orders.includes(target.follow)&&!localSeen.has("followLot"))target.defaultFollowLot=true;
    branches.push(target);target=p;localSeen=seen;continue;
   }
   const pos=s.match(/^(?:jika|kalau|bila|saat|ketika)\s+(?:(?:posisi\s+)?(buy|sell)|posisi|entry)(?:\s+(?:pertama|awal))?\s+(?:sudah\s+)?(?:aktif|terisi)[ ,]*(?:maka\s+)?(.+)$/);
   if(pos){
    if(!entered)throw Error("Tulis aturan entry awal lebih dulu.");
    if(pos[1]&&pos[1]!==firstSide)throw Error("Arah posisi tidak sama dengan entry awal.");
    const rest=protections(pos[2]);if(stray(rest)||rest===pos[2])throw Error("Kondisi posisi aktif mendukung TP, SL, dan trailing.");
    continue;
   }
   const tr=s.match(/^(?:(?:jika|kalau|bila|saat|ketika)\s+)?tren\s+(naik|turun)[ ,]*(?:maka\s+)?(.+)$/);
   const direct=/^(?:(?:langsung|entry|buka|pasang|order)\s+)*(?:buy|sell)\b/.test(s);
   if(tr||direct){
    if(entered)throw Error("Hanya satu entry pembuka per strategi teks. Gunakan Rancang Siklus untuk beberapa entry.");
    put("when",tr?(tr[1]==="naik"?"up":"down"):"start");
    put("type",entrySide(tr?tr[2]:s.replace(/^(?:langsung|entry|buka|pasang|order)\s+/,"")));
    entered=true;firstSide=p.type.startsWith("buy")?"buy":"sell";continue;
   }
   if(/^(?:(?:pasang|atur|tambahkan)\s+)?(?:tp|sl|trailing|tanpa)\b/.test(s)){
    const rest=protections(s);if(stray(rest)||rest===s)throw Error("Periksa bagian TP, SL, atau trailing.");
    continue;
   }
   throw Error("Belum paham kalimat ini. Gunakan pola seperti di contoh.");
  }catch(e){target=p;localSeen=seen;errors.push("Baris "+(i+1)+": "+e.message);}
 }
 if(entered&&p.slMode==="trail"&&!p.trail)errors.push("Jarak trailing harus lebih dari nol.");
 if(!entered&&!errors.length)errors.push("Belum ada entry Buy atau Sell.");
 if(branches.length){const first=branches.find(b=>b.follow==="pause")??branches[0];Object.assign(p,first,{extraFollows:branches.filter(b=>b!==first)});}
 if(!errors.length)try{P.rules(p);}catch(e){errors.push(e.message);}
 if(errors.length)return {errors};
 const warnings=[];
 if(!seen.has("lot"))warnings.push("Lot awal tidak disebut, jadi dipakai 0,01.");
 if(branches.some(b=>b.defaultFollowLot))warnings.push("Lot layer 2 tidak disebut, jadi dipakai 0,01.");
 if(branches.some(b=>b.followWhen==="adverse"&&p.sl>0&&p.sl<=b.trigger))warnings.push("SL sama/dekat dengan pemicu. SL bisa menutup posisi sebelum aksi lanjutan.");
 if(!p.tp&&p.slMode==="off")warnings.push("Tidak ada TP atau SL pada posisi awal kecuali aturan lanjutan memasangnya.");
 return {plan:p,warnings,errors:[]};
}
function summary(p){
 const labels=globalThis.JarvisReplay.presets, lot=v=>String(v).replace(".",",");
 const first=(p.when==="up"?"Jika tren naik":p.when==="down"?"Jika tren turun":"Saat Play")+" → "+labels[p.type]+" "+lot(p.lot)+" lot"+(/(Stop|Limit)$/.test(p.type)?" · jarak "+p.entryOffset+" poin dari "+(p.type.startsWith("buy")?"Ask":"Bid"):"")+".";
 const shield="Sesudah entry aktif → "+(p.tp?"TP "+p.tp+" poin":"tanpa TP")+", "+(p.sl?"SL awal "+p.sl+" poin":"tanpa SL awal")+(p.slMode==="trail"?" · trailing "+p.trail+" poin"+(p.activation?" setelah untung "+p.activation+" poin":" langsung"):"")+".";
 const follow=[p,...(p.extraFollows??[])].filter(b=>b.follow!=="hold").sort((a,b)=>(a.branchOrder??0)-(b.branchOrder??0)).map(b=>{
  const choice=globalThis.JarvisCycle.orders.includes(b.follow)?labels[b.follow]+" "+lot(b.followLot)+" lot"+(/(Stop|Limit)$/.test(b.follow)?" · jarak "+b.followOffset+" poin":"")+(b.followTP?" · TP "+b.followTP:"")+(b.followSL?" · SL "+b.followSL:""):P.followChoices[b.follow]+(b.follow==="trail"?" "+b.followTrail+" poin":"");
  return "Jika "+(b.followWhen==="peak"?"mundur dari puncak profit ":"harga melawan entry ")+b.trigger+" poin"+(b.followGate==="off"?" dan trailing belum aktif":"")+" → "+choice+".";
 });
 return [first,shield,...follow,"Jika posisi awal ditutup → akhiri siklus dan bersihkan order siklus."];
}
globalThis.JarvisText={parse,summary,example};
if(typeof module!=="undefined")module.exports=globalThis.JarvisText;
})();
