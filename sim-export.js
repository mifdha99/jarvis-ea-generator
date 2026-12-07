"use strict";
(() => {
const template=String.raw`// JARVIS | EA dari aturan Jika-Maka (Strategy Tester saja)
#property strict
#property version "1.00"
#include <Trade/Trade.mqh>
CTrade trade;
input ENUM_TIMEFRAMES KerangkaWaktu=%TF%;
input int EMACepat=%FAST%;
input int EMALambat=%SLOW%;
input bool UlangiSiklus=%REPEAT%;
input ulong Magic=76120701;
input int DeviasiPoin=20;
// Kondisi: 0 naik, 1 turun, 2 aktif, 3 retrace, 4 melawan entry, 5 TP, 6 SL, 7 tutup, 8 mulai, 9 profit dari entry.
// Aksi: 0-5 order, 6 pasang TP, 7 pasang SL, 8 trailing, 9 akhiri.
// Edit aturan lewat web untuk membuat ulang file ini.
struct Rule {int condition,src,action,dst; double lot; int distance,trigger,gate;};
Rule rules[]={%ROWS%};
// 0 = tidak ada kabel; selain itu nomor blok order sumber.
int wireParent[]={%PARENTS%};
struct Layer {ulong order,id,ticket; double peak; int exitReason,trail,owner; bool used;};
Layer layers[9];
bool fired[];
int bars=0,trend=0,phase=0;
double fast=0,slow=0,step=0;
datetime barTime=0;
MqlTick tick;
uint lastReject=0;
bool Accepted(const bool sent) {
 uint rc=trade.ResultRetcode();
 if(sent&&(rc==TRADE_RETCODE_PLACED||rc==TRADE_RETCODE_DONE||rc==TRADE_RETCODE_DONE_PARTIAL||rc==TRADE_RETCODE_NO_CHANGES)) return true;
 if(rc!=lastReject){Print("JARVIS permintaan ditolak: ",rc," ",trade.ResultRetcodeDescription());lastReject=rc;}
 return false;
}
double Q(const double x,const bool upwards){return NormalizeDouble((upwards?MathCeil(x/step-1e-9):MathFloor(x/step+1e-9))*step,_Digits);}
double Gap(const bool freeze){
 long s=SymbolInfoInteger(_Symbol,SYMBOL_TRADE_STOPS_LEVEL);
 if(freeze){long f=SymbolInfoInteger(_Symbol,SYMBOL_TRADE_FREEZE_LEVEL);if(f>s)s=f;}
 return MathMax(step,s*_Point);
}
int OnInit(){
 if(!MQLInfoInteger(MQL_TESTER)){Print("EA ini hanya berjalan di MT5 Strategy Tester.");return INIT_FAILED;}
 if(AccountInfoInteger(ACCOUNT_MARGIN_MODE)!=ACCOUNT_MARGIN_MODE_RETAIL_HEDGING){Print("Gunakan mode akun hedging agar tiap layer terpisah.");return INIT_FAILED;}
 if(EMACepat<2||EMALambat<=EMACepat||EMALambat>250||Magic==0||DeviasiPoin<0)return INIT_PARAMETERS_INCORRECT;
 step=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE); if(step<=0)return INIT_FAILED;
 trade.SetExpertMagicNumber(Magic);trade.SetDeviationInPoints(DeviasiPoin);trade.SetTypeFillingBySymbol(_Symbol);
 ArrayResize(fired,ArraySize(rules));return INIT_SUCCEEDED;
}
bool NewBar(){
 datetime now=iTime(_Symbol,KerangkaWaktu,0);
 if(now==0||now==barTime)return false;
 if(barTime==0){barTime=now;return false;}
 double c=iClose(_Symbol,KerangkaWaktu,1);if(c<=0)return false;
 barTime=now;
 if(bars==0){fast=c;slow=c;}else{fast+=(c-fast)*2.0/(EMACepat+1);slow+=(c-slow)*2.0/(EMALambat+1);}
 bars++;
 trend=bars<EMALambat?0:fast>slow?1:fast<slow?-1:0;
 return true;
}
void Scan(const int n){
 layers[n].ticket=0;
 if(!layers[n].used)return;
 if(layers[n].id==0&&layers[n].order!=0&&HistoryOrderSelect(layers[n].order))
   layers[n].id=(ulong)HistoryOrderGetInteger(layers[n].order,ORDER_POSITION_ID);
 for(int p=PositionsTotal()-1;p>=0;p--){
   ulong t=PositionGetTicket(p);
   if(t==0||PositionGetString(POSITION_SYMBOL)!=_Symbol||(ulong)PositionGetInteger(POSITION_MAGIC)!=Magic)continue;
   ulong id=(ulong)PositionGetInteger(POSITION_IDENTIFIER);
   if(id==layers[n].id||id==layers[n].order){layers[n].id=id;layers[n].ticket=t;break;}
 }
 if(layers[n].ticket==0&&layers[n].id!=0&&layers[n].exitReason==0&&HistorySelectByPosition(layers[n].id)){
   for(int j=HistoryDealsTotal()-1;j>=0;j--){
     ulong d=HistoryDealGetTicket(j);
     if(HistoryDealGetInteger(d,DEAL_ENTRY)!=DEAL_ENTRY_OUT&&HistoryDealGetInteger(d,DEAL_ENTRY)!=DEAL_ENTRY_OUT_BY)continue;
     long reason=HistoryDealGetInteger(d,DEAL_REASON);
     layers[n].exitReason=reason==DEAL_REASON_TP?1:reason==DEAL_REASON_SL?2:3;break;
   }
 }
}
double Gain(const int n){
 if(!PositionSelectByTicket(layers[n].ticket))return 0;
 bool buy=PositionGetInteger(POSITION_TYPE)==POSITION_TYPE_BUY;
 return ((buy?tick.bid:tick.ask)-PositionGetDouble(POSITION_PRICE_OPEN))*(buy?1:-1)/_Point;
}
bool Pending(const int n){return layers[n].order!=0&&OrderSelect(layers[n].order);}
bool OpenLayer(const Rule &r,const int owner){
 const int n=r.dst,a=r.action;
 if(layers[n].used)return false;
 double volMin=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MIN),volMax=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MAX),volStep=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_STEP);
 if(volStep<=0||r.lot<volMin-1e-9||r.lot>volMax+1e-9||MathAbs(r.lot/volStep-MathRound(r.lot/volStep))>1e-7){
   if(lastReject!=1){Print("JARVIS lot tidak sesuai spesifikasi simbol: ",r.lot);lastReject=1;}return false;
 }
 const bool buy=(a==0||a==2||a==4);
 const double q=buy?tick.ask:tick.bid;
 bool sent=false;
 const string tag="JARVIS-L"+IntegerToString(n);
 if(a==0)sent=trade.Buy(r.lot,_Symbol,0,0,0,tag);
 else if(a==1)sent=trade.Sell(r.lot,_Symbol,0,0,0,tag);
 else{
   const bool above=(a==2||a==5);
   const double p=Q(q+(above?1:-1)*r.distance*_Point,above);
   if(p<=0||MathAbs(p-q)+1e-9<Gap(false)){
     if(lastReject!=2){Print("JARVIS jarak pending terlalu dekat: ",r.distance);lastReject=2;}return false;
   }
   if(a==2)sent=trade.BuyStop(r.lot,p,_Symbol,0,0,ORDER_TIME_GTC,0,tag);
   if(a==3)sent=trade.SellStop(r.lot,p,_Symbol,0,0,ORDER_TIME_GTC,0,tag);
   if(a==4)sent=trade.BuyLimit(r.lot,p,_Symbol,0,0,ORDER_TIME_GTC,0,tag);
   if(a==5)sent=trade.SellLimit(r.lot,p,_Symbol,0,0,ORDER_TIME_GTC,0,tag);
 }
 if(!Accepted(sent))return false;
 layers[n].used=true;
 layers[n].owner=owner;
 layers[n].order=trade.ResultOrder();
 ulong d=trade.ResultDeal();
 if(d!=0&&HistoryDealSelect(d))layers[n].id=(ulong)HistoryDealGetInteger(d,DEAL_POSITION_ID);
 Scan(n);
 if(phase==0){phase=1;Print("JARVIS siklus dimulai");}
 return true;
}
bool UpdateExit(const int n,const int kind,const int points){
 ulong t=layers[n].ticket;if(!PositionSelectByTicket(t))return false;
 const bool buy=PositionGetInteger(POSITION_TYPE)==POSITION_TYPE_BUY;
 const int side=buy?1:-1;
 const double entry=PositionGetDouble(POSITION_PRICE_OPEN),px=buy?tick.bid:tick.ask;
 double sl=PositionGetDouble(POSITION_SL),tp=PositionGetDouble(POSITION_TP);
 if(kind==6)tp=Q(entry+side*points*_Point,buy);
 if(kind==7){
   double candidate=Q(entry-side*points*_Point,!buy);
   if(candidate<=0)return false;
   if(layers[n].trail>0&&sl>0&&(candidate-sl)*side<=0)return true;
   sl=candidate;
 }
 if(kind==8){
   double candidate=Q(px-side*points*_Point,!buy);
   if(candidate<=0)return false;
   if(sl==0||(candidate-sl)*side>step*.5)sl=candidate;
   else {layers[n].trail=points;return true;}
 }
 const double gap=Gap(true);
 if((sl>0&&(px-sl)*side+1e-9<gap)||(tp>0&&(tp-px)*side+1e-9<gap)){
   if(lastReject!=3){Print("JARVIS SL/TP terlalu dekat dari harga penutupan; tidak digeser diam-diam.");lastReject=3;}return false;
 }
 if(!Accepted(trade.PositionModify(t,sl,tp)))return false;
 if(kind==8)layers[n].trail=points;
 return true;
}
void EndCycle(){
 bool clear=true;
 for(int n=1;n<=8;n++){
   Scan(n);
   if(Pending(n)){clear=false;Accepted(trade.OrderDelete(layers[n].order));}
   if(layers[n].ticket!=0){clear=false;Accepted(trade.PositionClose(layers[n].ticket));}
 }
 if(clear){phase=3;Print("JARVIS siklus selesai");}
}
void OnTick(){
 if(!SymbolInfoTick(_Symbol,tick))return;
 const bool newBar=NewBar();
 if(phase==2){EndCycle();return;}
 if(phase==3){
   if(!UlangiSiklus||!newBar)return;
   for(int n=1;n<=8;n++)ZeroMemory(layers[n]);
   for(int i=0;i<ArraySize(fired);i++)fired[i]=false;phase=0;lastReject=0;
 }
 for(int n=1;n<=8;n++){
   Scan(n);
   if(layers[n].ticket!=0){
     layers[n].peak=MathMax(layers[n].peak,Gain(n));
     if(layers[n].trail>0)UpdateExit(n,8,layers[n].trail);
   }
 }
 const bool starting=phase==0;
 for(int i=0;i<ArraySize(rules);i++){
   if(fired[i])continue;
   Rule r=rules[i];int n=r.src;bool active=layers[n].ticket!=0;
   if(wireParent[i]!=0&&layers[n].owner!=wireParent[i])continue;
   if(r.gate!=0&&(!active||((r.gate==2)!=(layers[n].trail>0))))continue;
   bool ok=false;
   if(r.condition==0||r.condition==1)ok=newBar&&trend==(r.condition==0?1:-1);
   else if(r.condition==2)ok=active;
   else if(r.condition==3)ok=active&&layers[n].peak>0&&layers[n].peak-Gain(n)+1e-7>=r.trigger;
   else if(r.condition==4)ok=active&&Gain(n)<=-r.trigger+1e-7;
   else if(r.condition==5)ok=layers[n].exitReason==1;
   else if(r.condition==6)ok=layers[n].exitReason==2;
   else if(r.condition==7)ok=layers[n].exitReason!=0;
   else if(r.condition==8)ok=starting;
   else if(r.condition==9)ok=active&&Gain(n)+1e-7>=r.trigger;
   if(!ok)continue;
   if(r.action<6)fired[i]=OpenLayer(r,i+1);
   else if(r.action<9)fired[i]=UpdateExit(r.dst,r.action,r.distance);
   else if(phase==1){phase=2;EndCycle();return;}
   if(fired[i])Print("JARVIS aturan ",i+1," berhasil");
 }
 if(phase==1){
   bool alive=false;
   for(int n=1;n<=8;n++)if(layers[n].ticket!=0||Pending(n))alive=true;
   if(!alive){phase=3;Print("JARVIS siklus selesai: tidak ada order tersisa");}
 }
}
`;
function generate(data,settings,repeat){
 const J=globalThis.JarvisCycle,c=globalThis.JarvisReplay.config(settings);
 const rules=J.validate(data);
 const rows=rules.map(r=>"{"+[J.keys.indexOf(r.when),r.source,J.acts.indexOf(r.action),r.dest,r.lot.toFixed(8),r.distance,r.trigger,["any","off","on"].indexOf(r.gate)].join(",")+"}").join(",\n");
 return template.replace("%TF%",c.tf===60?"PERIOD_H1":"PERIOD_M"+c.tf).replace("%FAST%",c.fast).replace("%SLOW%",c.slow).replace("%REPEAT%",String(!!repeat)).replace("%ROWS%","\n"+rows+"\n").replace("%PARENTS%",rules.map(r=>r.parent??0).join(","));
}
globalThis.JarvisExport={generate};
if(typeof module!=="undefined")module.exports=globalThis.JarvisExport;
})();
