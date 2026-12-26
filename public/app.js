(async function(){
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const money=c=>"$"+(c/100).toFixed(2);
const short=c=>c%100?money(c):"$"+(c/100);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const store={get(k,d){try{const v=localStorage.getItem("s7-"+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem("s7-"+k,JSON.stringify(v))}catch(e){}}};
const SPRIG="/img/sprig.webp", SPRIGF="/img/sprigf.webp";

/* ---------- MENU: read live from the shop's Square Item Library (api/menu.js) ---------- */
let M;
try{const r=await fetch("/api/menu");if(!r.ok)throw 0;M=await r.json()}catch(e){document.body.insertAdjacentHTML("afterbegin",'<p style="padding:16px;background:#f1ddd3">The menu didn\'t load. Please refresh the page.</p>');return}
const C=M.coffee, F=M.flowers;
const COFFEE=Object.fromEntries(C.categories.map(c=>[c.name,c.items]));
const FLOWERS=F.items;
const MERCH=(M.merch&&M.merch.items)||[];
const allDrinks=()=>C.categories.flatMap(c=>c.items);
const item=id=>allDrinks().find(x=>x.id===id)||FLOWERS.find(x=>x.id===id)||MERCH.find(x=>x.id===id);
const minP=i=>Math.min(...i.v.map(v=>v.p));
const fromP=i=>(new Set(i.v.map(v=>v.p)).size>1||i.mods.some(m=>m.o.some(o=>o.d&&!o.def)))?"from "+money(minP(i)):money(minP(i));

/* ---------- CART: stores Square ids and choices only; Square prices the order itself ---------- */
let cart=store.get("cart3",[]).filter(l=>{const i=l&&item(l.id);return i&&i.v.some(v=>v.id===l.v&&!v.out)});
function describe(l){
  const i=item(l.id),v=i.v.find(x=>x.id===l.v),o=[];let p=v.p;
  if(i.v.length>1)o.push(v.n);
  i.mods.forEach(m=>m.o.forEach(x=>{if((l.mods||[]).includes(x.id)){p+=x.d;o.push(m.n.toLowerCase()==="milk"&&!/milk/i.test(x.n)?x.n+" milk":x.n)}}));
  if(i.kind==="coffee"){if(l.note)o.push(`"${l.note}"`)}
  else if(i.kind==="flowers"){o.push(F.occasions[l.occasion||0]);
    if(l.card)o.push(`card: "${l.card}"`)}
  return {n:i.n,unit:p,opts:o.join(", "),kind:i.kind};
}
const fmtDay=d=>new Date(d+"T12:00").toLocaleDateString("en-CA",{weekday:"long",month:"long",day:"numeric"});
function day(days){const d=new Date();d.setDate(d.getDate()+days);return d.toLocaleDateString("en-CA")}
/* Christmas pickup/delivery days (set in shop-settings.json). Each one stops taking orders orderAheadDays before. */
const XMAS=F.christmas;
const xmasOpen=()=>XMAS?XMAS.dates.filter(d=>d>=day(XMAS.orderAheadDays)):[];
const isXmas=i=>!!(XMAS&&i&&i.xmas);
/* Closed days and no-delivery days (set by staff at /admin.html, saved in Square). The server checks these too. */
const SCH=Object.assign({c:[],d:[],cw:[],dw:[]},M.schedule||{});
// closed = nothing at all; nop = shop closed (no pickup or coffee); nod = no deliveries.
function dayInfo(d){const wd=new Date(d+"T12:00").getDay(),hit=l=>l.find(r=>d>=r[0]&&d<=r[1]);
  const c=hit(SCH.c);if(c)return{closed:true,nop:true,nod:true,note:c[2]||""};
  const n=hit(SCH.d),nop=SCH.cw.includes(wd),nod=!!n||SCH.dw.includes(wd);
  return{closed:nop&&nod,nop,nod,note:n&&n[2]||""}}
const dayBlocked=(d,deliver)=>{const s=dayInfo(d);return s.closed||(deliver?s.nod:s.nop)};
const whyBlocked=(d,deliver,when)=>{const s=dayInfo(d);return s.closed?`we're closed ${when}`:deliver?`we're not delivering ${when}`:`the shop is closed ${when}`};
function dayOptions(list,deliver,sel){return `<option value="">Choose a day</option>`+list.map(d=>{const s=dayInfo(d),off=dayBlocked(d,deliver),
  tag=s.closed?"closed":!off?"":deliver?"no deliveries":DL.comingSoon?"shop closed":"shop closed, delivery only";return `<option value="${d}"${off?" disabled":""}${d===sel&&!off?" selected":""}>${esc(fmtDay(d))}${tag?` (${tag}${s.note?": "+esc(s.note):""})`:""}</option>`}).join("")}
const dayRange=(a,b)=>{const out=[];for(let i=a;i<=b;i++)out.push(day(i));return out};
/* Draws a day list (<select>) as a tappable month calendar. The select stays the source of truth (hidden). */
function drawCal(sel){if(!sel)return;let box=sel.nextElementSibling;
  if(!box||!box.classList.contains("cal")){box=document.createElement("div");box.className="cal";sel.after(box);sel.hidden=true;
    box.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled)return;
      if(b.dataset.nav){box.dataset.m=b.dataset.nav;drawCal(sel);return}
      if(b.classList.contains("off")){box.querySelector(".cal-s").innerHTML=`<b>${esc(fmtDay(b.dataset.d))}</b>: ${esc(b.dataset.why||"not available")}.`;return}
      sel.value=b.dataset.d;sel.dispatchEvent(new Event("change",{bubbles:true}));drawCal(sel)})}
  const opts=[...sel.options].filter(o=>o.value);
  if(!opts.length){box.innerHTML=`<p class="cal-s">No days available.</p>`;return}
  const byDay=new Map(opts.map(o=>[o.value,o])),months=[...new Set(opts.map(o=>o.value.slice(0,7)))];
  let m=box.dataset.m;if(!months.includes(m))m=(sel.value||(opts.find(o=>!o.disabled)||opts[0]).value).slice(0,7);box.dataset.m=m;
  const i=months.indexOf(m),[y,mo]=m.split("-").map(Number),lead=new Date(y,mo-1,1).getDay(),dim=new Date(y,mo,0).getDate(),now=day(0);
  let cells="<span></span>".repeat(lead);
  for(let d=1;d<=dim;d++){const ds=`${m}-${String(d).padStart(2,"0")}`,o=byDay.get(ds);
    if(!o){cells+=`<span>${d}</span>`;continue}
    const why=(o.textContent.match(/\(([^)]*)\)$/)||[])[1]||"";
    cells+=`<button type="button" data-d="${ds}" class="${o.disabled?"off":""}${ds===now?" today":""}" aria-pressed="${sel.value===ds}"${o.disabled?` aria-disabled="true" data-why="${esc(why)}"`:""} aria-label="${esc(fmtDay(ds))}${why?", "+esc(why):""}">${d}</button>`}
  const name=new Date(y,mo-1,1).toLocaleDateString("en-CA",{month:"long",year:"numeric"});
  box.innerHTML=`<div class="cal-h"><button type="button" class="cal-nav" data-nav="${months[i-1]||""}"${i?"":" disabled"} aria-label="Previous month">‹</button><b>${esc(name)}</b><button type="button" class="cal-nav" data-nav="${months[i+1]||""}"${i<months.length-1?"":" disabled"} aria-label="Next month">›</button></div>
    <div class="cal-w">${["S","M","T","W","T","F","S"].map(x=>`<span>${x}</span>`).join("")}</div><div class="cal-g">${cells}</div>
    <p class="cal-s" aria-live="polite">${sel.value?`Your day: <b>${esc(fmtDay(sel.value))}</b>`:"Tap a day. Crossed-out days aren't available."}</p>`}
const save=()=>{store.set("cart3",cart);$("#cartN").textContent=cart.reduce((a,l)=>a+l.q,0)};

/* ---------- ROUTING ---------- */
const VIEWS=["home","coffee","flowers","holiday","merch"];
const TITLE=document.title;
function route(){
  const raw=(location.hash||"#home").slice(1);
  const pid=raw.startsWith("p/")?decodeURIComponent(raw.slice(2)):null;
  const prod=pid?FLOWERS.find(f=>f.id===pid)||MERCH.find(f=>f.id===pid):null;
  const h=prod?"product":VIEWS.includes(raw)?raw:"home";
  if($("#sheet").classList.contains("on")&&!paying)closeSheet();
  document.title=prod?`${prod.n} · ${TITLE}`:TITLE;
  if(prod)openProduct(prod);
  $$("[data-view]").forEach(v=>v.hidden=v.dataset.view!==h);
  $$("[data-tab]").forEach(a=>{if(a.dataset.tab===(h==="product"?prod.kind:h==="holiday"?"flowers":h))a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});
  if(raw==="cart-booking")$("#cart-booking").scrollIntoView({behavior:"smooth"});else window.scrollTo(0,0);
}
window.addEventListener("hashchange",route);

/* ---------- RIBBON ---------- */
const once=["Fresh flowers","Coffee bar","Downtown Omemee","Pre-orders open"].map(w=>`<span>${w} ✿</span>`).join("");
$("#ribbon").innerHTML=once+once+once+once;

/* ---------- TILES ---------- */
const tile=(f,i)=>`<a class="tile" href="#p/${encodeURIComponent(f.id)}"><span class="pic">${f.out?`<span class="flag out">Sold out</span>`:f.tag?`<span class="flag">${esc(f.tag)}</span>`:isXmas(f)?`<span class="flag">Christmas</span>`:""}${f.img?`<img class="photo" src="${esc(f.img)}" style="object-position:${esc(f.focus||"50% 50%")}" alt="" loading="lazy">`:`<img src="${i%4===0||i%4===3?SPRIGF:SPRIG}" alt="">`}</span><b>${esc(f.n)}</b><span class="pr">${fromP(f).replace(/\.00$/,"")}</span></a>`;
/* product page photo gallery: swipe on phones, thumbnails underneath */
const gallery=i=>`<div class="gallery"><div class="g-track">${i.imgs.map((u,k)=>`<img class="sheet-pic" src="${esc(u)}" style="object-position:${k?"50% 50%":esc(i.focus||"50% 50%")}" alt="${esc(i.n)}, photo ${k+1} of ${i.imgs.length}"${k?' loading="lazy"':""}>`).join("")}</div><div class="g-thumbs">${i.imgs.map((u,k)=>`<button type="button" data-g="${k}" aria-label="Show photo ${k+1}"${k?"":' aria-current="true"'}><img src="${esc(u)}" alt=""></button>`).join("")}</div></div>`;
document.addEventListener("click",e=>{const b=e.target.closest("[data-g]");if(!b)return;const t=b.closest(".gallery").querySelector(".g-track");t.scrollTo({left:+b.dataset.g*t.clientWidth,behavior:"smooth"})});
document.addEventListener("scroll",e=>{const t=e.target;if(!t.classList||!t.classList.contains("g-track"))return;const k=Math.round(t.scrollLeft/t.clientWidth);t.parentNode.querySelectorAll("[data-g]").forEach(b=>{if(+b.dataset.g===k)b.setAttribute("aria-current","true");else b.removeAttribute("aria-current")})},true);

/* hero tiles with the shop's own photos (public/img/): the wrap opens all flowers, Pre-orders opens the holiday page */
const photoTile=(sel,img,alt,label,href)=>{const c=$(sel);c.href=href;c.classList.add("has-photo");c.innerHTML=`<img class="photo" src="${img}" style="object-position:50% 45%" alt="${esc(alt)}"><span>${esc(label)}</span>`};
photoTile(".collage .c1","/img/signature-wrap.webp","Signature wrap bouquet","Signature wrap","#flowers");
photoTile(".collage .c3","/img/preorder.webp","Christmas pre-order flowers","Pre-orders","#holiday");

/* holiday page: the Christmas items from shop-settings.json, plus anything named "Holiday" */
const HOLIDAY=FLOWERS.filter(f=>f.xmas||/holiday/i.test(f.n));
$("#holidayTiles").innerHTML=HOLIDAY.map(tile).join("");
if(!HOLIDAY.length)$("#holidayTiles").insertAdjacentHTML("beforebegin",'<p class="empty">Holiday flowers are coming soon.</p>');
$("#featTiles").innerHTML=FLOWERS.filter(f=>!f.out).slice(0,4).map(tile).join("");
if(!FLOWERS.length)$("#flowerTiles").insertAdjacentHTML("beforebegin",'<p class="empty">Flowers are coming soon.</p>');
$("#flowerTiles").innerHTML=FLOWERS.map(tile).join("");

/* merch page: items in the Merch category in Square. The Merch links stay hidden until there's something to sell. */
$("#merchTiles").innerHTML=MERCH.map(tile).join("");
if(!MERCH.length)$("#merchTiles").insertAdjacentHTML("beforebegin",'<p class="empty">Studio Seven merch is coming soon.</p>');
else $$('[data-tab="merch"]').forEach(a=>{a.hidden=false;const li=a.closest("li");if(li)li.hidden=false});

/* ---------- COFFEE ---------- */
const priceLabel=i=>i.out?"Sold out":fromP(i);
const feat=allDrinks().filter(d=>d.tag&&!d.out);
$("#featDrinks").innerHTML=feat.concat(allDrinks().filter(d=>!d.tag&&!d.out)).slice(0,4).map(d=>`<button class="drink" type="button" data-id="${d.id}"><span class="nm">${esc(d.n)}</span><span class="dots"></span><span class="pr">${money(minP(d))}</span></button>`).join("");
/* home page coffee picture: the Latte's photo from Square (drawn cup until it has one) */
{const l=allDrinks().find(d=>/^latte$/i.test(d.n.trim())&&d.img);if(l){const c=$(".coffeepic");c.insertAdjacentHTML("afterbegin",`<img class="photo" src="${esc(l.img)}" style="object-position:${esc(l.focus||"50% 50%")}" alt="A latte from the Studio Seven coffee bar" loading="lazy">`);c.removeAttribute("aria-hidden");c.querySelector("svg").remove()}}
const cats=Object.keys(COFFEE);
$("#coffeeTabs").innerHTML=cats.map((c,i)=>`<button class="cat" type="button" aria-pressed="${i===0}" data-cat="${i}">${esc(c)}</button>`).join("");
/* a small square photo beside each drink: the item's first photo in Square, or a drawn cup until one is added */
const CUP=`<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20h22v8a11 11 0 0 1-22 0z"/><path d="M33 22h2.5a4.5 4.5 0 0 1 0 9H32"/><path d="M8 41h28"/><path d="M18 9c-1.5 2 1.5 3.5 0 6M24 8c-1.5 2 1.5 3.5 0 6"/></svg>`;
const thumb=i=>i.img?`<span class="thumb"><img src="${esc(i.img)}" style="object-position:${esc(i.focus||"50% 50%")}" alt="" loading="lazy"></span>`:`<span class="thumb ph" aria-hidden="true">${CUP}</span>`;
$("#coffeeList").innerHTML=cats.map((c,ci)=>`<h2 id="cat-${ci}">${esc(c)}</h2><div class="cat-items" style="--rows:${Math.ceil(COFFEE[c].length/2)}">`+COFFEE[c].map(i=>`<button class="dish${i.out?" out":""}" type="button" data-id="${i.id}">${thumb(i)}<span class="tx"><span class="r"><span class="nm">${esc(i.n)}${i.tag?`<span class="tagx">${esc(i.tag)}</span>`:""}</span><span class="dots"></span><span class="pr">${priceLabel(i)}</span></span>${i.d?`<span class="ds">${esc(i.d)}</span>`:""}</span></button>`).join("")+`</div>`).join("");
if(!cats.length)$("#coffeeList").innerHTML='<p class="empty">Our coffee menu is coming soon.</p>';
$("#coffeeTabs").addEventListener("click",e=>{const b=e.target.closest("[data-cat]");if(!b)return;
  $$("#coffeeTabs .cat").forEach(x=>x.setAttribute("aria-pressed",x===b));
  const t=$("#cat-"+b.dataset.cat);window.scrollTo({top:t.getBoundingClientRect().top+scrollY-130,behavior:"smooth"})});
document.addEventListener("click",e=>{const b=e.target.closest(".dish[data-id],.drink[data-id]");if(b)openDrink(item(b.dataset.id))});

/* ---------- SHEET ---------- */
let lastFocus=null;
function openSheet(html){lastFocus=document.activeElement;$("#sheetBody").innerHTML=`<div class="grab"></div>`+html;$("#scrim").classList.add("on");$("#sheet").classList.add("on");$("#sheet").scrollTop=0;document.body.style.overflow="hidden";setTimeout(()=>{const f=$("#sheet .x");f&&f.focus({preventScroll:true})},60)}
let pageMode=false;
const body=()=>pageMode?$("#pBody"):$("#sheetBody");
function show(html){if(pageMode)$("#pBody").innerHTML=html;else openSheet(html)}
function added(msg){if(pageMode){toast(msg);openProduct(item(location.hash.slice(3)?decodeURIComponent(location.hash.slice(3)):""))}else{closeSheet();toast(msg)}}
function closeSheet(){$("#scrim").classList.remove("on");$("#sheet").classList.remove("on");document.body.style.overflow="";destroyPayments();lastFocus&&lastFocus.focus&&lastFocus.focus({preventScroll:true})}
$("#scrim").addEventListener("click",()=>{if(!paying)closeSheet()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!paying)closeSheet()});
$("#sheet").addEventListener("click",e=>{if(e.target.closest("[data-close]")&&!paying)closeSheet()});
const pic=i=>pageMode&&(i.imgs||[]).length>1?gallery(i):i.img?`<img class="sheet-pic" src="${esc(i.img)}" style="object-position:${esc(i.focus||"50% 50%")}" alt="">`:"";
const head=(t,sub,price)=>`<div class="sheet-h"><div>${pageMode?`<h1>${t}</h1>`:`<h2 id="sheetTitle">${t}</h2>`}${pageMode&&price?`<p class="pdp-price">${price}</p>`:""}${sub?`<p>${sub}</p>`:""}</div>${pageMode?"":`<button class="x" type="button" data-close aria-label="Close">×</button>`}</div>`;
const choice=(name,opts,sel=0,key=name)=>`<div class="field"><span class="legend">${esc(name)}</span><div class="choice${opts.length>5?" many":""}" data-seg="${esc(key)}">${opts.map((o,i)=>`<button type="button" aria-pressed="${i===sel}" data-i="${i}"${o.off?" disabled":""}${o.offNote?' class="soon"':""}>${esc(o.n)}${o.d?`<small>+${money(o.d)}</small>`:""}${o.s?`<small>${esc(o.s)}</small>`:""}${o.off?`<small>${esc(o.offNote||"Sold out")}</small>`:""}</button>`).join("")}</div></div>`;
function wire(root,cb){root.querySelectorAll("[data-seg]").forEach(g=>g.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled)return;g.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));cb&&cb()}))}
const val=(root,name)=>+root.querySelector(`[data-seg="${name}"] [aria-pressed="true"]`).dataset.i;
const qtyHtml=`<div class="field"><span class="legend">How many</span><div class="qty"><button type="button" data-q="-1" aria-label="One fewer">−</button><output id="q">1</output><button type="button" data-q="1" aria-label="One more">+</button></div></div>`;

/* Size = the item's variations in Square. Other choices = its modifier lists (milk, add-ons, a vase...). */
function sizeHtml(i,label){if(i.v.length<2)return"";const first=Math.max(0,i.v.findIndex(v=>!v.out));
  return choice("Size",i.v.map(v=>({n:label?`${v.n} ${short(v.p)}`:v.n,d:label?0:v.p-minP(i),off:v.out})),first,"v")}
function modsHtml(i){return i.mods.map((m,k)=>{
  if(!m.multi){const o=(m.req?[]:[{id:"",n:"None",d:0}]).concat(m.o),def=o.findIndex(x=>x.def);return choice(m.n,o,def<0?0:def,"m"+k)}
  return `<div class="field"><span class="legend">${esc(m.n)}${m.max<m.o.length?` <small>(up to ${m.max})</small>`:""}</span><div class="opts" data-multi="${k}">${m.o.map(x=>`<label class="opt"><input type="checkbox" value="${esc(x.id)}"${x.def?" checked":""}><span>${esc(x.n)}${x.d?` +${money(x.d)}`:""}</span></label>`).join("")}</div></div>`}).join("")}
function readSel(root,i){
  const v=i.v.length>1?i.v[val(root,"v")].id:i.v[0].id,mods=[];
  i.mods.forEach((m,k)=>{if(!m.multi){const o=(m.req?[]:[{id:""}]).concat(m.o)[val(root,"m"+k)];if(o.id)mods.push(o.id)}
    else root.querySelectorAll(`[data-multi="${k}"] input:checked`).forEach(c=>mods.push(c.value))});
  return {v,mods}}
function wireMulti(root,i,cb){i.mods.forEach((m,k)=>{if(!m.multi)return;const g=root.querySelector(`[data-multi="${k}"]`);
  g.addEventListener("change",e=>{if(g.querySelectorAll("input:checked").length>m.max){e.target.checked=false;toast(`Up to ${m.max} for ${m.n.toLowerCase()}`)}cb()})})}
const addBtn=i=>i.out?`<button class="btn block" type="button" disabled>Sold out</button>`:`<button class="btn block" type="button" id="addBtn">Add</button>`;

function openDrink(d){
  const extra=d.v.length>1||d.mods.length;
  pageMode=false;
  show(pic(d)+head(esc(d.n),esc(d.d))+(d.out?"":sizeHtml(d)+modsHtml(d)+
    (extra?`<div class="field"><label for="dNote">Note for the barista</label><input type="text" id="dNote" maxlength="140" placeholder="Extra hot, half sweet…"></div>`:"")+qtyHtml)+addBtn(d));
  if(d.out)return;
  const root=body();let q=1;
  const line=()=>({id:d.id,...readSel(root,d),note:($("#dNote")&&$("#dNote").value.trim())||"",q});
  const upd=()=>{$("#q").textContent=q;$("#addBtn").textContent=`Add to order · ${money(describe(line()).unit*q)}`};
  wire(root,upd);wireMulti(root,d,upd);
  root.querySelectorAll("[data-q]").forEach(b=>b.addEventListener("click",()=>{q=Math.max(1,Math.min(20,q+ +b.dataset.q));upd()}));upd();
  $("#addBtn").addEventListener("click",()=>{cart.push(line());save();added(`${d.n} added to your order`)});
}

function openFlower(f){
  const x=isXmas(f),closed=x&&!xmasOpen().length;
  if(closed){show(pic(f)+head(esc(f.n),esc(f.d),fromP(f).replace(/\.00$/,""))+`<p class="fine">Christmas orders are closed. Please call the shop and we'll see what we can do.</p><button class="btn block" type="button" disabled>Christmas orders closed</button>`);return}
  show(pic(f)+head(esc(f.n),esc(f.d),fromP(f).replace(/\.00$/,""))+(f.out?addBtn(f):sizeHtml(f,true)+modsHtml(f)+
    (x?`<p class="fine">A Christmas pre-order. You'll choose your ${PUD()} day at checkout: ${xmasOpen().map(fmtDay).map(esc).join(", ")}.</p>`:"")+
    `<div class="field"><label for="fOcc">What's it for?</label><select id="fOcc">${F.occasions.map((o,i)=>`<option value="${i}">${esc(o)}</option>`).join("")}</select></div>
    <div class="field"><label for="fCard">Card message</label><textarea id="fCard" maxlength="200" placeholder="Optional. We'll handwrite it."></textarea></div>`+
    qtyHtml+addBtn(f)));
  if(f.out)return;
  const root=body();let q=1;
  const line=()=>({id:f.id,...readSel(root,f),occasion:+$("#fOcc").value,card:$("#fCard").value.trim(),q});
  const upd=()=>{$("#q").textContent=q;$("#addBtn").textContent=`${x?"Pre-order":"Add to order"} · ${money(describe(line()).unit*q)}`};
  wire(root,upd);wireMulti(root,f,upd);root.querySelectorAll("[data-q]").forEach(b=>b.addEventListener("click",()=>{q=Math.max(1,Math.min(10,q+ +b.dataset.q));upd()}));upd();
  $("#addBtn").addEventListener("click",()=>{cart.push(line());save();added(x?"Christmas pre-order added. Choose your day at checkout.":`${f.n} added to your order`)});
}

/* merch: size and options from Square, then how many. No occasion or card. */
function openMerch(f){
  show(pic(f)+head(esc(f.n),esc(f.d),fromP(f).replace(/\.00$/,""))+(f.out?addBtn(f):sizeHtml(f,true)+modsHtml(f)+qtyHtml+addBtn(f)));
  if(f.out)return;
  const root=body();let q=1;
  const line=()=>({id:f.id,...readSel(root,f),q});
  const upd=()=>{$("#q").textContent=q;$("#addBtn").textContent=`Add to order · ${money(describe(line()).unit*q)}`};
  wire(root,upd);wireMulti(root,f,upd);root.querySelectorAll("[data-q]").forEach(b=>b.addEventListener("click",()=>{q=Math.max(1,Math.min(20,q+ +b.dataset.q));upd()}));upd();
  $("#addBtn").addEventListener("click",()=>{cart.push(line());save();added(`${f.n} added to your order`)});
}

function openProduct(f){
  pageMode=true;
  const m=f.kind==="merch",list=m?MERCH:FLOWERS;
  $("#pBack").href=m?"#merch":"#flowers";$("#pBack").textContent=m?"← All merch":"← All flowers";
  (m?openMerch:openFlower)(f);
  const more=list.filter(x=>x.id!==f.id&&!x.out).slice(0,3);
  $("#pMore").innerHTML=more.length?`<h2>More ${m?"merch":"flowers"}</h2><div class="tiles">${more.map(tile).join("")}</div>`:"";
}

/* ---------- SQUARE PAYMENTS ---------- */
let CFG=null, payMethods=[], paying=false;
async function config(){if(!CFG){try{CFG=await (await fetch("/api/config")).json()}catch(e){CFG={appId:""}}}return CFG}
function loadSquare(env){return new Promise((res,rej)=>{if(window.Square)return res();const s=document.createElement("script");
  s.src=env==="production"?"https://web.squarecdn.com/v1/square.js":"https://sandbox.web.squarecdn.com/v1/square.js";s.onload=res;s.onerror=()=>rej(new Error("load"));document.head.appendChild(s)})}
function destroyPayments(){payMethods.forEach(m=>{try{m.destroy()}catch(e){}});payMethods=[]}

/* Opening hours (the shop location's business hours in Square). Coffee times are only offered while the shop is open,
   up to lastCoffeeMins before closing. No hours in Square = times aren't limited by the clock. The server checks this too. */
const HRS=M.hours||null,LAST=M.lastCoffeeMins==null?15:M.lastCoffeeMins;
function shopClock(t){const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/Toronto",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(t).map(x=>[x.type,x.value]));
  return{wd:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(p.weekday),mins:+p.hour*60+ +p.minute}}
const openAt=t=>{if(!HRS)return true;const c=shopClock(t);return(HRS[c.wd]||[]).some(([a,b])=>c.mins>=a&&c.mins<=b-LAST)};
const clock=t=>t.toLocaleTimeString("en-CA",{hour:"numeric",minute:"2-digit"});
function times(){const out=[],t=new Date(),end=Date.now()+235*60000;t.setMinutes(Math.ceil((t.getMinutes()+15)/15)*15,0,0);
  for(;t<=end;t.setMinutes(t.getMinutes()+15))if(openAt(t)&&!dayInfo(t.toLocaleDateString("en-CA")).nop)out.push({iso:t.toISOString(),label:clock(t)});return out}
/* When coffee orders open again, in words ("at 7:00 a.m." / "tomorrow at 7:00 a.m." / "Thursday at ..."), or "" if not within a week. */
function nextOpen(){const t=new Date();t.setMinutes(Math.ceil(t.getMinutes()/15)*15,0,0);
  for(let i=0;i<7*96;i++,t.setMinutes(t.getMinutes()+15)){const d=t.toLocaleDateString("en-CA");if(!openAt(t)||dayInfo(d).nop)continue;
    return d===day(0)?`at ${clock(t)}`:d===day(1)?`tomorrow at ${clock(t)}`:`${t.toLocaleDateString("en-CA",{weekday:"long"})} at ${clock(t)}`}
  return""}
/* Delivery is priced per km of driving from the shop (api/delivery.js). DQ is the quote for the address typed in. */
let DQ=null;
const DL=M.delivery||{perKm:0,maxKm:0};
const DSOON=!!DL.comingSoon; // shop-settings.json delivery.comingSoon: "Deliver them" shows greyed out as "Coming soon"
// The home page's delivery note shows the rate and distance in force (set at /admin.html).
if($("#delNote")&&!DSOON&&DL.maxKm)$("#delNote").textContent=`Tuesdays and Fridays, up to ${DL.maxKm} km from the shop, ${money(DL.perKm)} per km${DL.minFee?` (${short(DL.minFee)} minimum)`:""}`;
const PUD=()=>DSOON?"pickup":"pickup or delivery";
function totals(deliver){const s=cart.reduce((a,l)=>a+describe(l).unit*l.q,0),d=deliver&&DQ&&DQ.fee?DQ.fee:0,t=Math.round((s+d)*Number(M.taxPercent)/100);return{s,d,t,a:s+d+t}}

function openCart(){
  if(!cart.length){openSheet(head("Your order")+`<p class="empty">Nothing in here yet.</p><div class="btns"><a class="btn out" href="#coffee" data-close>Coffee</a><a class="btn out" href="#flowers" data-close>Flowers</a>${MERCH.length?`<a class="btn out" href="#merch" data-close>Merch</a>`:""}</div>`);return}
  const hasC=cart.some(l=>item(l.id).kind==="coffee"),hasF=cart.some(l=>item(l.id).kind==="flowers"),hasM=cart.some(l=>item(l.id).kind==="merch");
  const merchOnly=hasM&&!hasC&&!hasF,today=dayInfo(day(0));
  const hasX=cart.some(l=>isXmas(item(l.id))),xd=xmasOpen();
  const draft=store.get("me",{});
  // Coffee pickup times: only while the shop is open (opening hours from Square, and closed days from /admin.html).
  const slots=hasC?times():[],asapOk=hasC&&openAt(new Date())&&!dayInfo(day(0)).nop,coffeeOk=asapOk||slots.length>0;
  // Flowers on their own can be for a later day: one of the Christmas days if the order has Christmas items, otherwise soonest or any day in the pre-order window.
  const whenHtml=!hasF||hasC?"":hasX
    ?`<div class="field"><label for="cDay">Christmas ${PUD()} day</label><select id="cDay">${dayOptions(xd,false)}</select><small>We'll have your flowers ready that day and text you the day before.</small></div>`
    :choice("When",[{n:"Soonest",d:0},{n:"Pick a day",d:0}])+`<div class="field" id="dateF" hidden><label for="cDate">Day</label><select id="cDate">${dayOptions(dayRange(F.preorderMinDays,F.preorderMaxDays),false)}</select><small>We'll hold your flowers and text you the day before.</small></div>`;
  openSheet(head("Your order")+
    `<div>${cart.map((l,i)=>{const x=describe(l);return `<div class="line"><b>${l.q} × ${esc(x.n)}</b><span class="p">${money(x.unit*l.q)}</span><small>${esc(x.opts)}</small><button class="link rm" type="button" data-rm="${i}">Remove</button></div>`}).join("")}</div>`+
    (hasF&&!hasC?choice("Flowers",[{n:"I'll pick up",d:0},DSOON?{n:"Deliver them",d:0,off:true,offNote:"Coming soon"}:{n:"Deliver them",d:0,s:`${money(DL.perKm)}/km${DL.minFee?`, ${short(DL.minFee)} min`:""}`}])+`<div class="field addr" id="addrF" hidden><label for="cAddr">Delivery address</label><input type="text" id="cAddr" autocomplete="street-address" role="combobox" aria-autocomplete="list" aria-controls="addrList" aria-expanded="false" placeholder="Start typing your street address" value="${esc(draft.addr||"")}"><ul class="sugg" id="addrList" role="listbox" hidden></ul><small id="addrQ" aria-live="polite">${money(DL.perKm)} per km of driving from the shop${DL.minFee?` (${short(DL.minFee)} minimum)`:""}, up to ${DL.maxKm} km.</small></div>`+whenHtml:"")+
    (hasF&&hasC?(hasX?`<p class="fine">Christmas flowers are for a later day, so they need their own order. Please remove the coffee or the Christmas flowers and order them separately.</p>`:`<p class="fine">Flowers in an order with coffee are picked up with it today. To pre-order flowers for another day${DSOON?"":", or have them delivered"}, order them on their own.</p>`):"")+
    (merchOnly?(today.nop?`<p class="fine">Sorry, ${today.closed?"we're":"the shop is"} closed today${today.note?" ("+esc(today.note)+")":""}, so there's no pickup. See you when we're open!</p>`:`<p class="fine">Pick up at the shop, 41 King St E in Omemee. We'll text you when it's ready.</p>`):"")+
    (hasM&&hasF&&!hasC?`<p class="fine">Your merch comes along with your flowers${DSOON?"":", picked up or delivered"}.</p>`:"")+
    (hasC&&dayInfo(day(0)).nop?`<p class="fine">Sorry, ${dayInfo(day(0)).closed?"we're":"the shop is"} closed today${dayInfo(day(0)).note?" ("+esc(dayInfo(day(0)).note)+")":""}, so we can't take coffee orders. See you when we're open!</p>`:"")+
    (hasC&&!dayInfo(day(0)).nop&&!coffeeOk?`<p class="fine">Sorry, we're closed right now, so we can't take coffee orders.${nextOpen()?` We're open again ${esc(nextOpen())}`.replace(/\.?$/,"."):""}</p>`:"")+
    (hasC&&coffeeOk?`<div class="field"><label for="cTime">Coffee ready at</label><select id="cTime">${asapOk?`<option value="asap">As soon as you can (about 10 min)</option>`:""}${slots.map(t=>`<option value="${t.iso}">${t.label}</option>`).join("")}</select>${asapOk?"":`<small>We're not open yet, so pick a time once we are.</small>`}</div>`:"")+
    `<div class="row2"><div class="field"><label for="cName">Name</label><input type="text" id="cName" autocomplete="name" value="${esc(draft.name||"")}"></div><div class="field"><label for="cPhone">Mobile</label><input type="tel" id="cPhone" autocomplete="tel" inputmode="tel" value="${esc(draft.phone||"")}"></div></div>
    <span class="err" id="cErr" hidden></span>
    <div class="totals" id="totals"></div>
    <div id="payArea" hidden>
      <div id="wallets" class="wallets"><div id="apple-pay" hidden></div><div id="google-pay"></div></div>
      <div id="card-container"></div>
    </div>
    <button class="btn block" type="button" id="payBtn">Continue to payment</button>
    <p class="fine" id="payNote">Card, Apple Pay and Google Pay, processed securely by Square.</p>`);
  const root=$("#sheetBody");
  const deliver=()=>hasF&&!hasC&&val(root,"Flowers")===1;
  const fDate=()=>!hasF||hasC?null:hasX?($("#cDay").value||null):val(root,"When")===1?($("#cDate").value||null):null;
  // Grey out closed days (and no-delivery days when delivering), and "Soonest" when today is one of them.
  const days=()=>{const dv=deliver();
    if($("#cDay")){const v=$("#cDay").value;$("#cDay").innerHTML=dayOptions(xd,dv,v)}
    if($("#cDate")){const v=$("#cDate").value;$("#cDate").innerHTML=dayOptions(dayRange(F.preorderMinDays,F.preorderMaxDays),dv,v)}
    drawCal($("#cDay"));drawCal($("#cDate"));
    const soon=root.querySelector('[data-seg="When"] [data-i="0"]');
    if(soon){const ok=!dayBlocked(day(0),dv);soon.disabled=!ok;soon.innerHTML=ok?"Soonest":`Soonest<small>${dayInfo(day(0)).closed?"Closed today":dv?"No deliveries today":"Shop closed today"}</small>`;
      if(!ok&&soon.getAttribute("aria-pressed")==="true"){soon.setAttribute("aria-pressed","false");root.querySelector('[data-seg="When"] [data-i="1"]').setAttribute("aria-pressed","true")}}};
  const upd=()=>{days();const t=totals(deliver());if($("#addrF"))$("#addrF").hidden=!deliver();if($("#dateF"))$("#dateF").hidden=val(root,"When")!==1;
    $("#totals").innerHTML=`<div><span>Subtotal</span><span>${money(t.s)}</span></div>${deliver()?`<div><span>Delivery${t.d?` (${DQ.km} km)`:""}</span><span>${t.d?money(t.d):"Add address"}</span></div>`:""}<div><span>HST</span><span>${money(t.t)}</span></div><div class="grand"><span>Total</span><span>${money(t.a)}</span></div>`};
  const resetPay=()=>{if(payMethods.length){destroyPayments();$("#payArea").hidden=true;$("#payBtn").textContent="Continue to payment"}};
  wire(root,()=>{upd();resetPay();if(deliver())quote()});upd();
  // Work out the delivery cost once the address is typed in.
  const addrQ=$("#addrQ"),addrHint=addrQ&&addrQ.textContent;let qTimer=0;
  async function quote(){const a=$("#cAddr")?$("#cAddr").value.trim():"";if(!deliver())return;
    if(DQ&&DQ.addr===a){showQ();return}
    if(a.length<8){DQ=null;addrQ.textContent=addrHint;addrQ.classList.remove("bad");upd();return}
    DQ={addr:a,busy:true};addrQ.textContent="Working out the delivery cost…";addrQ.classList.remove("bad");upd();
    try{const r=await fetch("/api/delivery",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({address:a})});const out=await r.json().catch(()=>({}));
      if(!DQ||DQ.addr!==a)return;
      DQ=r.ok?{addr:a,km:out.km,fee:out.fee,place:out.place}:{addr:a,error:out.error||"We couldn't work out the delivery cost. Please try again."}}
    catch(e){if(DQ&&DQ.addr===a)DQ={addr:a,error:"We couldn't work out the delivery cost. Check your connection and try again."}}
    showQ();upd();resetPay()}
  function showQ(){if(!DQ||!addrQ)return;addrQ.classList.toggle("bad",!!DQ.error);
    addrQ.textContent=DQ.error||(DQ.busy?"Working out the delivery cost…":`${DQ.km} km from the shop: ${money(DQ.fee)} delivery.${DQ.place?" We found "+DQ.place+".":""}`)}
  // Address suggestions as they type (api/address.js). Picking one fills the field and prices the delivery straight away.
  const aIn=$("#cAddr"),aList=$("#addrList");let sTimer=0,sSeq=0,sItems=[],sAt=-1;
  const closeSugg=()=>{aList.hidden=true;aIn.setAttribute("aria-expanded","false");sAt=-1};
  const paintSugg=()=>{aList.innerHTML=sItems.map((s,i)=>`<li role="option" id="sg${i}" aria-selected="${i===sAt}" data-i="${i}">${esc(s.label)}</li>`).join("");
    aList.hidden=!sItems.length;aIn.setAttribute("aria-expanded",String(!!sItems.length));if(sAt>=0)aIn.setAttribute("aria-activedescendant","sg"+sAt);else aIn.removeAttribute("aria-activedescendant")};
  const pick=i=>{const s=sItems[i];if(!s)return;aIn.value=s.label;sItems=[];closeSugg();clearTimeout(qTimer);quote()};
  async function suggest(){const q=aIn.value.trim(),n=++sSeq;if(q.length<3){sItems=[];closeSugg();return}
    try{const r=await fetch("/api/address",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({q})});const out=await r.json();
      if(n!==sSeq||document.activeElement!==aIn)return;sItems=(out.suggestions||[]).filter(s=>s.label.toLowerCase()!==q.toLowerCase());sAt=-1;paintSugg()}catch(e){}}
  if(aIn){
    aIn.addEventListener("input",()=>{clearTimeout(qTimer);clearTimeout(sTimer);sTimer=setTimeout(suggest,250);qTimer=setTimeout(quote,1800)});
    aIn.addEventListener("keydown",e=>{if(aList.hidden)return;
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();sAt=e.key==="ArrowDown"?(sAt+1>=sItems.length?-1:sAt+1):(sAt-1<-1?sItems.length-1:sAt-1);paintSugg()}
      else if(e.key==="Enter"&&sAt>=0){e.preventDefault();pick(sAt)}else if(e.key==="Escape")closeSugg()});
    aList.addEventListener("mousedown",e=>e.preventDefault()); // keep focus in the field while tapping a suggestion
    aList.addEventListener("click",e=>{const li=e.target.closest("li");if(li)pick(+li.dataset.i)});
    aIn.addEventListener("blur",()=>{setTimeout(closeSugg,100);clearTimeout(qTimer);quote()});
  }
  root.querySelectorAll("[data-rm]").forEach(b=>b.addEventListener("click",()=>{cart.splice(+b.dataset.rm,1);save();openCart()}));
  const err=m=>{$("#cErr").textContent=m;$("#cErr").hidden=!m;if(m)$("#cErr").scrollIntoView({block:"center",behavior:"smooth"})};

  const details=()=>{
    const name=$("#cName").value.trim(),phone=$("#cPhone").value.trim(),digits=phone.replace(/\D/g,"");
    if(!name){err("Please add your name so we know whose order it is.");$("#cName").focus();return null}
    if(!(digits.length===10||(digits.length===11&&digits[0]==="1"))){err("Please enter a 10-digit mobile number so we can text you.");$("#cPhone").focus();return null}
    const addr=$("#cAddr")?$("#cAddr").value.trim():"";
    if(deliver()&&addr.length<5){err("Please add the delivery address.");$("#cAddr").focus();return null}
    if(deliver()&&!(DQ&&DQ.addr===addr&&DQ.fee!=null)){if(DQ&&DQ.addr===addr&&DQ.error)err(DQ.error);else{err("One moment, we're working out the delivery cost.");quote()}$("#cAddr").focus();return null}
    if(hasX&&hasC){err("Christmas flowers need their own order. Please remove the coffee or the Christmas flowers.");return null}
    if(hasX&&!xd.length){err("Christmas orders are closed. Please remove the Christmas flowers, or call the shop.");return null}
    if(merchOnly&&today.nop){err("Sorry, the shop is closed today, so there's no pickup. See you when we're open!");return null}
    if(hasC&&dayInfo(day(0)).nop){err("Sorry, the shop is closed today, so we can't take coffee orders.");return null}
    if(hasC&&(!coffeeOk||!$("#cTime").value)){err("Sorry, we're closed right now, so we can't take coffee orders.");return null}
    const date=fDate();
    if(hasF&&!hasC&&!hasX&&!date&&val(root,"When")===1){err("Please choose a day for your flowers.");$("#cDate").focus();return null}
    if(date&&dayBlocked(date,deliver())){err(`Sorry, ${whyBlocked(date,deliver(),"that day")}. Please pick another day${dayInfo(date).closed?"":deliver()?", or choose pickup":DSOON?"":", or choose delivery"}.`);return null}
    if(hasF&&!hasC&&!date&&dayBlocked(day(0),deliver())){err(`Sorry, ${whyBlocked(day(0),deliver(),"today")}. Please pick a day for your flowers.`);return null}
    if(hasX&&!date){err(`Please choose your Christmas ${PUD()} day.`);$("#cDay").focus();return null}
    if(date&&!hasX&&!(date>=day(F.preorderMinDays)&&date<=day(F.preorderMaxDays))){err(`Please pick a date ${F.preorderMinDays} to ${F.preorderMaxDays} days from today.`);$("#cDate").focus();return null}
    store.set("me",{name,phone,addr});err("");
    return {customer:{name,phone},fulfillment:{flowers:deliver()?"delivery":"pickup",address:addr,date,coffeeTime:hasC?$("#cTime").value:undefined}};
  };

  async function pay(method){
    const d=details();if(!d)return;
    paying=true;$("#payBtn").disabled=true;$("#payBtn").textContent="Placing your order…";err("");
    try{
      const r=await method.tokenize();
      if(r.status!=="OK"){throw new Error(r.errors&&r.errors[0]&&r.errors[0].message||"Please check your card details.")}
      const res=await fetch("/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({cart,...d,sourceId:r.token,idempotencyKey:crypto.randomUUID()})});
      const out=await res.json().catch(()=>({error:"Something went wrong. Please try again."}));
      if(!res.ok)throw new Error(out.error);
      const pre=d.fulfillment.date,when=hasC?$("#cTime").selectedOptions[0].textContent:"";
      cart=[];save();paying=false;destroyPayments();
      openSheet(head("Thanks, "+esc(d.customer.name.split(" ")[0]))+`<div class="done"><span class="kicker">Paid ${money(out.total.amount)}</span>
        <p>${hasC?`Your drinks will be on the bar under your name${when.startsWith("As soon")?" in about ten minutes":" at "+esc(when)}. `:""}${hasF?(pre?`Your flowers are on hold for ${esc(fmtDay(pre))}${d.fulfillment.flowers==="delivery"?" delivery":""}, and we'll text you the day before. `:d.fulfillment.flowers==="delivery"?"We'll text you when your flowers are on the way. ":"We'll text you when your flowers are ready. "):""}${merchOnly?"We'll text you when your order is ready to pick up. ":""}</p>
        ${out.receiptUrl?`<a class="link" href="${esc(out.receiptUrl)}" target="_blank" rel="noopener">View your receipt</a>`:""}
        <button class="btn" type="button" data-close>Done</button></div>`);
    }catch(e){paying=false;$("#payBtn").disabled=false;$("#payBtn").textContent=`Pay ${money(totals(deliver()).a)}`;err(e.message||"Something went wrong. Please try again.")}
  }

  $("#payBtn").addEventListener("click",async()=>{
    if(payMethods.length){pay(payMethods[0]);return}
    if(!details())return;
    const cfg=await config();
    if(!cfg.appId||!cfg.locationId||cfg.ordersOpen===false){err("Online ordering isn't open yet. Check back soon.");return}
    $("#payBtn").disabled=true;$("#payBtn").textContent="Loading secure payment…";
    try{
      await loadSquare(cfg.env);
      const payments=window.Square.payments(cfg.appId,cfg.locationId);
      const card=await payments.card();await card.attach("#card-container");payMethods=[card];
      $("#payArea").hidden=false;
      const t=totals(deliver());
      const req=payments.paymentRequest({countryCode:"CA",currencyCode:"CAD",total:{amount:(t.a/100).toFixed(2),label:"Studio Seven"}});
      try{const g=await payments.googlePay(req);await g.attach("#google-pay");payMethods.push(g);$("#google-pay").addEventListener("click",e=>{e.preventDefault();pay(g)})}catch(e){$("#google-pay").hidden=true}
      try{const a=await payments.applePay(req);$("#apple-pay").hidden=false;payMethods.push(a);$("#apple-pay").addEventListener("click",e=>{e.preventDefault();pay(a)})}catch(e){$("#apple-pay").hidden=true}
      $("#payBtn").disabled=false;$("#payBtn").textContent=`Pay ${money(t.a)}`;
    }catch(e){$("#payBtn").disabled=false;$("#payBtn").textContent="Continue to payment";err("The payment form didn't load. Please check your connection and try again.")}
  });
}
$("#cartBtn").addEventListener("click",openCart);

/* ---------- FORMS: saved to Square customers and emailed to the shop (api/signup.js) ---------- */
async function sendForm(type,fields){
  const res=await fetch("/api/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type,...fields,company:""})});
  if(!res.ok)throw new Error("send");
}

$("#openBooking").addEventListener("click",()=>{
  openSheet(head("Book the coffee cart","Tell us a little about it and we'll get back to you within two days with dates and a quote.")+
  `<form id="bkForm" novalidate>
    <div class="field"><label for="bkType">What's the occasion?</label><select id="bkType"><option>Wedding</option><option>Shower or birthday</option><option>Office or team event</option><option>Market or festival</option><option>Something else</option></select></div>
    <div class="row2"><div class="field"><label for="bkDate">Date</label><input type="date" id="bkDate" min="${day(7)}"></div><div class="field"><label for="bkGuests">Guests</label><select id="bkGuests"><option>Under 50</option><option>50–100</option><option>100–200</option><option>200+</option></select></div></div>
    <div class="field"><label for="bkWhere">Where</label><input type="text" id="bkWhere" placeholder="Venue or town"></div>
    <label class="opt" style="align-self:flex-start"><input type="checkbox" id="bkFl"><span>Add flowers from the shop</span></label>
    <div class="row2"><div class="field"><label for="bkName">Your name</label><input type="text" id="bkName" autocomplete="name"></div><div class="field"><label for="bkEmail">Email</label><input type="email" id="bkEmail" autocomplete="email"></div></div>
    <span class="err" id="bkErr" hidden>Add your name and email so we can write back.</span>
    <button class="btn block" type="submit">Send</button></form>`);
  $("#bkForm").addEventListener("submit",async e=>{e.preventDefault();
    const em=$("#bkEmail").value.trim();
    if(!$("#bkName").value.trim()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){$("#bkErr").hidden=false;return}
    const btn=$("#bkForm button[type=submit]");btn.disabled=true;btn.textContent="Sending…";
    try{
      await sendForm("cart-booking",{occasion:$("#bkType").value,date:$("#bkDate").value,guests:$("#bkGuests").value,location:$("#bkWhere").value.trim(),flowers:$("#bkFl").checked?"Yes":"No",name:$("#bkName").value.trim(),email:em});
      openSheet(head("Thanks, we'll be in touch")+`<p>We'll write to ${esc(em)} within two days.</p><button class="btn" type="button" data-close>Done</button>`);
    }catch(err){btn.disabled=false;btn.textContent="Send";$("#bkErr").textContent="That didn't go through. Please try again.";$("#bkErr").hidden=false}
  });
});

let tt;function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>t.classList.remove("on"),2200)}

save();route();
})();
