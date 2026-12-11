(() => {
"use strict";

const DATA_URL="https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/latest-toman.json";
const CACHE_KEY="masrouri-market-prices-v3";
const HISTORY_KEY="masrouri-gold-history";

const BANK_SYMBOLS={
 "MSR-000003":"COIN_QUARTER_RETAIL_IRR",
 "MSR-000002":"COIN_HALF_RETAIL_IRR",
 "MSR-000001":"COIN_EMAMI_RETAIL_IRR"
};

let snapshot=null;
let statusText="در حال دریافت نرخ بازار...";

function normalizeWeight(value){
 const digits="۰۱۲۳۴۵۶۷۸۹";
 return Number(String(value)
  .replace(/[۰-۹]/g,d=>digits.indexOf(d))
  .replace(/٫/g,".")
  .replace(/٬/g,""));
}

function makeSnapshot(payload){
 const root=payload&&payload.data;
 const categories=root&&root.categories;

 if(!categories||typeof categories!=="object"){
  throw new Error("ساختار اطلاعات قیمت معتبر نیست");
 }

 const items=Object.values(categories).flat();

 function read(symbol){
  const item=items.find(x=>x&&x.symbol===symbol);

  if(!item||!Number.isFinite(Number(item.price))||Number(item.price)<=0){
   throw new Error("نرخ "+symbol+" موجود نیست");
  }

  if(item.currency!=="IRT"){
   throw new Error("واحد نرخ "+symbol+" تومان نیست");
  }

  return {
   price:Number(item.price),
   timestamp:item.timestamp_tehran||null,
   source:item.source||"منبع بازار",
   stale:item.stale===true
  };
 }

 const bank={};

 Object.entries(BANK_SYMBOLS).forEach(([id,symbol])=>{
  bank[id]=read(symbol);
 });

 return {
  publishedAt:payload.meta?.published_at||root.generated_at||null,
  source:payload.meta?.source||"منبع اطلاعات بازار",
  gold:read("GOLD_18K_IRR"),
  bank
 };
}

function getPrice(coin){
 if(!snapshot||!coin)return null;

 if(coin.price_mode==="manual"){
  const manual=Number(coin.price);
  if(!Number.isFinite(manual)||manual<=0)return null;

  return {
   price:manual,
   stale:false,
   basis:"قیمت ثبت‌شده توسط مدیریت"
  };
 }

 if(coin.type==="عادی"){
  const weight=normalizeWeight(coin.weight);
  const assay=Number(coin.assay)||900;

  if(!Number.isFinite(weight)||weight<=0||assay<=0)return null;

  return {
   price:Math.round(weight*snapshot.gold.price*(assay/750)*1.02),
   stale:snapshot.gold.stale,
   basis:"ارزش طلای عیار ۹۰۰ + ۲٪"
  };
 }

 const bank=snapshot.bank[coin.id];

 if(!bank)return null;

 return {
  price:bank.price,
  stale:bank.stale,
  basis:"نرخ مستقل بازار بانکی"
 };
}

function saveHistory(){
 if(!snapshot?.gold?.price)return;

 let history=[];

 try{
  history=JSON.parse(localStorage.getItem(HISTORY_KEY)||"[]");
 }catch(_){}

 const now=Date.now();
 const last=history[history.length-1];

 if(last&&now-last.t<15*60*1000)return;

 history.push({
  t:now,
  p:snapshot.gold.price
 });

 const cutoff=now-30*24*60*60*1000;
 history=history.filter(x=>x.t>=cutoff).slice(-3000);

 try{
  localStorage.setItem(HISTORY_KEY,JSON.stringify(history));
 }catch(_){}
}

function money(value){
 return new Intl.NumberFormat("fa-IR",{
  maximumFractionDigits:0
 }).format(Math.round(value))+" تومان";
}

function formatTime(value){
 if(!value)return "نامشخص";

 const d=new Date(value);

 if(Number.isNaN(d.getTime()))return "نامشخص";

 return new Intl.DateTimeFormat("fa-IR",{
  dateStyle:"short",
  timeStyle:"short",
  timeZone:"Asia/Tehran"
 }).format(d);
}

function applySnapshot(data,fromCache){
 snapshot={...data,fromCache};

 const old=
  fromCache||
  snapshot.gold.stale||
  Object.values(snapshot.bank).some(x=>x.stale);

 statusText=
  (old?"اطلاعات ذخیره‌شده یا قدیمی منبع":"نرخ دریافت شد")+
  " | منبع: "+snapshot.source+
  " | زمان انتشار: "+formatTime(snapshot.publishedAt);

 saveHistory();

 document.querySelectorAll("[data-price-for]").forEach(el=>{
  const id=el.dataset.priceFor;
  const coin=window.findCoin?window.findCoin(id):null;
  const p=coin&&getPrice(coin);

  if(!p){
   el.innerHTML="<strong>قیمت در دسترس نیست</strong><small>نرخ معتبر دریافت نشد</small>";
   return;
  }

  el.innerHTML=
   "<strong>"+money(p.price)+"</strong>"+
   "<small>"+p.basis+" • "+(p.stale?"اطلاعات قدیمی":"نرخ منبع")+"</small>";
 });

 const gold=document.getElementById("goldMetric");

 if(gold)gold.textContent=money(snapshot.gold.price);

 const full=document.getElementById("fullMetric");
 const fullCoin=window.findCoin&&window.findCoin("MSR-000001");
 const fullPrice=fullCoin&&getPrice(fullCoin);

 if(full)full.textContent=fullPrice?money(fullPrice.price):"—";

 const status=document.getElementById("marketStatus");

 if(status)status.textContent=statusText;

 window.dispatchEvent(new CustomEvent("masrouri-prices-updated"));
}

async function updatePrices(){
 try{
  const response=await fetch(DATA_URL,{cache:"no-store"});

  if(!response.ok)throw new Error("HTTP "+response.status);

  const payload=await response.json();
  const data=makeSnapshot(payload);

  applySnapshot(data,false);

  try{
   localStorage.setItem(CACHE_KEY,JSON.stringify(data));
  }catch(_){}

 }catch(error){
  console.error("MASROURI price feed:",error);

  let cached=null;

  try{
   cached=JSON.parse(localStorage.getItem(CACHE_KEY)||"null");
  }catch(_){}

  if(cached&&cached.gold&&cached.bank){
   applySnapshot(cached,true);

   statusText="اتصال برقرار نشد؛ آخرین اطلاعات ذخیره‌شده نمایش داده می‌شود.";

   const status=document.getElementById("marketStatus");
   if(status)status.textContent=statusText;

  }else{
   snapshot=null;
   statusText="دریافت نرخ ناموفق بود؛ قیمت ساختگی نمایش داده نمی‌شود.";

   const status=document.getElementById("marketStatus");
   if(status)status.textContent=statusText;
  }
 }
}

window.MasrouriPrices={
 getPrice,
 getGold:()=>snapshot?.gold?.price||null,
 getStatus:()=>statusText,
 refresh:updatePrices
};

updatePrices();
setInterval(updatePrices,30*60*1000);

})();
