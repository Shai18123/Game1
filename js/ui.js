// HTML screens and HUD around the 3D board.
import {SUITS,CARDS,DECK_SIZE,QUESTS,LEADERS,CHARS,CL,CORNERS,FAC,FORESTS,SERVICES,PHASES,GUIDE,POWERS,HELP} from './data.js?v=10';
import {apply,ruler,freeSlots,homeOf,count,warriors,facOf,fname,pawnAt,perms,faceUp,drawCount,carryLimit,carried,pendingCol,canBuy,colOf,COLS} from './rules.js?v=10';
import {G,act,seated,relaysUp,createRoom,joinRoom,startTest,testAs} from './net.js?v=10';
import {updateBoard,setInsets} from './board3d.js?v=10';

const $=q=>document.querySelector(q);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const J=o=>esc(JSON.stringify(o));
const fdot=f=>`<span class="dot" style="background:${FAC[f].color}"></span>`;
const SN=k=>SUITS[k].n, SI=k=>SUITS[k].i;
const ui={guideMin:false,sel:null,card:null,ask:null,follow:true,testFacs:[1,2,3,4],rules:null,help:false,lastKey:'',helpItem:null};

G.setNet=()=>{ $('#net').textContent=G.local?'local test table':G.room?`relays ${relaysUp()}/3`:''; };
G.setErr=(code,msg)=>{ $('#err').textContent=code?`${code} · ${msg}`:''; };
let toastT; G.toast=m=>{ const t=$('#toast'); t.textContent=m; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('show'),3200); };
G.onChange=()=>{
  const S=G.S; if(G.local&&ui.follow&&S?.phase==='play') G.token='test-'+(S.prompt?S.prompt.who:S.order[S.turn]);
  render();
};

// Ask the engine: would this action be allowed right now? '' = yes, otherwise the reason.
function chk(a){ try{ apply(structuredClone(G.S),G.token,a); return ''; }catch(e){ return typeof e==='string'?e:'Not allowed'; } }

// ---------- moving on the board ----------
const meNow=()=>G.S?.P?facOf(G.S,G.token):0;
const myTurn=()=>G.S?.phase==='play'&&!G.S.prompt&&meNow()==G.S.order[G.S.turn];
const SPOTS=[1,2,3,4,5,6,7,8,9,10,11,12,...Object.keys(FORESTS)];
// every way my faction could move from a to b (n pieces); the first one the engine accepts is used
function moveActs(a,b,n=1){
  const S=G.S, me=meNow(), P=S.P[me];
  if(me==4) return [{t:'move',to:b},...perms(S,4,'March').map(id=>({t:'move',to:b,via:'march',card:id}))];
  if(typeof a==='string'||typeof b==='string') return [];
  const o=[];
  if(me==2) for(const id of P.zones.move) if(!S.tf.od.includes(id)) o.push({t:'order',card:id,c:a,to:b,n});
  if(me==5) o.push({t:'zA',c:a,mode:'move',to:b,n});
  o.push({t:'move',c:a,to:b,n});
  for(const id of perms(S,me,'March')) o.push({t:'move',c:a,to:b,n,via:'march',card:id});
  return o;
}
const moveAct=(a,b,n=1)=>moveActs(a,b,n).find(x=>!chk(x));
const hasMine=c=>{ const S=G.S, me=meNow(); if(me==4) return typeof c==='string'?S.pawnF===c:pawnAt(S)==c; return typeof c!=='string'&&count(S,c,me,p=>p.k==='w')>0; };
const movable=c=>myTurn()&&hasMine(c)&&SPOTS.some(b=>b!==c&&moveAct(c,b));
const canMove=(a,b)=>myTurn()&&a!==b&&hasMine(a)&&!!moveAct(a,b);
// what a move will cost, shown in the popup (clicks never spend anything without it)
function costOf(a){ const S=G.S, me=meNow();
  if(a.via==='march') return 'uses your March card (once this turn)';
  if(a.t==='order') return `carries out your ${SI(CARDS[a.card].s)} March order`;
  if(a.t==='zA') return `costs ${Math.max(0,2-(S.P[5].strong?1:0))} zealots`;
  return {1:S.tf.mv?'free: the 2nd move of this action':'uses 1 action (it gives 2 moves)',3:'uses 1 captain',6:'commits 1 pearl',4:S.step==1?'your free Dawn step':'turns boots face down'}[me]||''; }
function startMove(from,to,x,y,confirm){
  const me=meNow();
  if(!canMove(from,to)){ const r=moveActs(from,to).map(chk).find(Boolean); return G.toast(r||'You can’t move there'); }
  const cost=costOf(moveAct(from,to));
  if(me==4){ const S=G.S, al=Object.keys(S.P[4].rel).filter(g=>S.P[4].rel[g]===3&&typeof from!=='string'&&warriors(S,from,g)>0);
    if(S.step==2&&al.length&&typeof to!=='string'){ ui.ask={from,to,max:warriors(S,from,al[0]),ally:+al[0],x,y,cost}; render(); return; }
    if(confirm){ ui.ask={from,to,max:1,pawn:true,x,y,cost}; render(); return; }
    act(moveAct(from,to)); ui.sel=to; render(); return; }
  const max=count(G.S,from,me,p=>p.k==='w');
  if(max==1&&!confirm){ act(moveAct(from,to,1)); ui.sel=to; render(); return; }
  ui.ask={from,to,max,x,y,cost}; render();
}
export const boardCallbacks={
  onClick(c,x,y){ if(!G.S||G.S.phase==='lobby') return;
    if(typeof c==='string'&&!G.S.P?.[4]) return;
    if(ui.sel&&ui.sel!==c&&canMove(ui.sel,c)) return startMove(ui.sel,c,x,y,true);
    ui.sel=ui.sel===c?null:c; ui.ask=null; render(); },
  canDrag:c=>movable(c), canMove, onDrag:(a,b,x,y)=>startMove(a,b,x,y),
};

// ---------- main render ----------
export function render(){
  $('#roominfo').innerHTML=G.room&&!G.local?`Room <b class="acc">${esc(G.room)}</b>${G.isHost?' · host':''}`:G.local?'<b class="acc">Test table</b>':'';
  G.setNet();
  const app=$('#app'), S=G.S;
  const inGame=S&&S.phase!=='lobby'&&(G.local||seated());
  document.body.classList.toggle('ingame',!!inGame);
  if(inGame) setInsets(innerWidth<900?0:64, innerWidth<900?0:390, 104, 196); else setInsets(0,0,52,0);
  const me=inGame?facOf(S,G.token):0;
  const reach=new Set(); if(inGame&&ui.sel!=null&&hasMine(ui.sel)&&myTurn()) SPOTS.forEach(b=>canMove(ui.sel,b)&&reach.add(b));
  updateBoard(inGame?S:null,inGame?ui.sel:null,reach,S?.step);
  if(G.verBad){ app.innerHTML=`<div class="center"><div class="box"><h2>Version mismatch</h2><p>This page is out of date. Please reload the page.</p><button class="pri" onclick="location.reload()">Reload</button></div></div>`; return; }
  if(!G.room||!S||(!G.local&&!seated())){ app.innerHTML=renderHome()+renderHelp(); return; }
  if(S.phase==='lobby'){ app.innerHTML=renderLobby()+renderRules()+renderHelp(); return; }
  phaseBanner(S);
  app.innerHTML=renderGame(me);
}
function phaseBanner(S){
  const key=S.phase==='over'?'over':`${S.turn}|${S.step}`; if(key===ui.lastKey) return;
  const first=!ui.lastKey; ui.lastKey=key; if(first&&S.phase!=='over') return;
  const b=$('#banner'), f=S.order[S.turn], ph=PHASES[S.step-1];
  b.innerHTML=S.phase==='over'?`<div class="b1">🏆 ${S.winners.map(fname).join(' & ')} win${S.winners.length>1?'':'s'}!</div>`
    :`<div class="b1">${ph.i} ${ph.n}</div><div class="b2">${fdot(f)} ${fname(f)}${f==meNow()?' — your turn':''}</div>`;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}

function renderHome(){
  const waiting=G.room&&!G.local&&!seated();
  return `<div class="center"><div class="box hero">
  <div class="row" style="justify-content:space-between"><h1>Clearings</h1><button class="sm" data-ui="help">? How to play</button></div>
  <p class="mute">A woodland war for 2–6 players.</p>
  <input id="nm" placeholder="Your name" value="${esc(G.myName)}" maxlength="20">
  ${waiting?`<p>Joining room <span class="code">${esc(G.room)}</span> …</p><button data-ui="leave">Cancel</button>`:
  `<div class="row"><button class="pri" data-ui="create">Create room</button><span class="mute">or</span>
  <input id="code" placeholder="CODE" maxlength="5" style="width:110px;text-transform:uppercase"><button data-ui="join">Join</button></div>
  <hr><h4>Test table</h4><p class="mute" style="margin:0 0 8px">Play every faction yourself in this browser, with cheat tools. No room needed.</p>
  <div class="row">${[1,2,3,4,5,6].map(f=>`<label class="chk" style="--fc:${FAC[f].color}"><input type="checkbox" data-ui="tf" data-f="${f}" ${ui.testFacs.includes(f)?'checked':''}> ${FAC[f].short}</label>`).join('')}</div>
  <button style="margin-top:10px" data-ui="test">Open test table</button>`}
  </div></div>`;
}
const optRow=(label,k,vals,cur,lbl=v=>v)=>`<div class="row" style="margin-top:12px"><span>${label}</span>${vals.map(v=>`<button class="sm ${cur===v?'pri':''}" data-a='${J({t:'opt',k,v})}'>${esc(lbl(v))}</button>`).join('')}</div>`;
function renderLobby(){
  const S=G.S, me=S.seats.find(x=>x.token===G.token), o=me.opt||{};
  return `<div class="center wide">
  <div class="box row" style="justify-content:space-between"><div><h4>Room code</h4><div class="code">${esc(G.room)}</div></div>
   <div style="flex:1;max-width:460px"><h4>Invite link</h4><div class="row"><input readonly value="${esc(location.href)}" style="flex:1"><button data-ui="copy">Copy</button></div></div></div>
  <div class="box"><h3>Players (${S.seats.length}/6)</h3>
   ${S.seats.map(x=>`<div class="pl">${x.fac?fdot(x.fac):'<span class="dot" style="background:#444"></span>'}<span class="nm">${esc(x.name)}${x.token===S.host?' <span class="mute">(host)</span>':''}${x.token===G.token?' <span class="mute">(you)</span>':''}</span><span class="mute">${x.fac?fname(x.fac):'choosing…'}</span></div>`).join('')}
  </div>
  <div class="box"><h3>Choose your faction</h3><div class="facgrid">
   ${[1,2,3,4,5,6].map(f=>{const by=S.seats.find(x=>x.fac==f), mine=by===me;
     return `<div class="fac ${by&&!mine?'taken':''} ${mine?'mine':''}" style="--fc:${FAC[f].color}" ${by&&!mine?'':`data-a='${J({t:'pick',fac:mine?null:f})}'`}>
     <b>${FAC[f].name}</b><div class="look">${FAC[f].look}</div><div class="mute" style="font-size:12px">${FAC[f].desc}</div>
     <button class="sm" data-ui="rules" data-f="${f}" style="margin-top:6px">📜 Rules</button>${by?`<span class="small"> ▸ ${esc(by.name)}</span>`:''}</div>`}).join('')}
   </div>
   ${me.fac==1?optRow('Home corner:','corner',[1,3,10,12],o.corner??1,v=>'Clearing '+v):''}
   ${me.fac==2?`<div class="row" style="margin-top:12px"><span>Leader:</span>${LEADERS.map((L,i)=>`<button class="sm ${(o.leader??1)==i?'pri':''}" title="${esc(L.t)}" data-a='${J({t:'opt',k:'leader',v:i})}'>${L.n}</button>`).join('')}</div>`:''}
   ${me.fac==4?`<div class="row" style="margin-top:12px"><span>Character:</span>${CHARS.map((C,i)=>`<button class="sm ${(o.char??0)==i?'pri':''}" title="${esc(C.items.join(', ')+' — '+C.t)}" data-a='${J({t:'opt',k:'char',v:i})}'>${C.n}</button>`).join('')}</div>`+optRow('Start forest:','forest',Object.keys(FORESTS),o.forest??'C',v=>'🌲 '+v):''}
  </div>
  <div class="box"><p class="mute" style="margin-top:0">Needs the ${FAC[1].short}, ${FAC[2].short} or ${FAC[5].short} · ${FAC[3].name} needs 3+ players · ${FAC[4].name} needs 4+ players. Seating & first player are random.</p>
  ${G.token===S.host?`<button class="pri" data-a='${J({t:'start'})}'>Start game</button>`:'<span class="mute">Waiting for the host to start…</span>'}</div></div>`;
}

// ---------- cards ----------
const TYPE_LABEL={item:c=>`Item · +${c.pts} pt${c.pts>1?'s':''}`,perm:()=>'Lasting power',once:()=>'One-time blast',ambush:()=>'Ambush · defend',dom:()=>'Claim · win',fixed:()=>'Edict'};
const costText=cost=>cost.map(c=>c==='any'?'any color':SUITS[c].n).join(' + ');
const costPips=cost=>(cost||[]).map(c=>c==='any'?`<span class="pip" style="background:#bbb">?</span>`:`<span class="pip" style="background:${SUITS[c].c}">${SUITS[c].i}</span>`).join('');
function cardHTML(id,sel){ const c=CARDS[id], Su=SUITS[c.s];
  return `<div class="card ${sel?'sel':''}" style="--sc:${Su.c}" data-card="${id}" title="${esc(c.text||'')}">
   <div class="cs">${Su.i} ${Su.n}</div><div class="cn">${esc(c.name)}</div><div class="ctype">${TYPE_LABEL[c.type](c)}</div>
   <div class="ct">${esc(c.text||'')}</div>
   <div class="cc" title="${c.cost?'To craft you need crafting spots in: '+costText(c.cost):'This card cannot be crafted'}">${c.cost?`<span class="cl2">cost</span>${costPips(c.cost)}`:'<span class="cl2">can’t craft</span>'}</div></div>`; }
const miniCard=(id,attr='')=>{ const c=CARDS[id]; return `<span class="mini" style="--sc:${SUITS[c.s].c}" ${attr} title="${esc(c.text||'')}">${SUITS[c.s].i} ${esc(c.name)}</span>`; };
const ITEM_ORDER=['bag','coins','tea','crossbow','hammer','torch','sword','boots'];
function helpItem(P){ if(P.items[ui.helpItem]?.s==='up') return ui.helpItem; // shortcut: if none picked, the least useful face-up item is used
  for(const k of ITEM_ORDER){ const i=P.items.findIndex(x=>x.k===k&&x.s==='up'); if(i>=0) return i; } return -1; }

// what a card can be dropped on: {icon,label,sub,a,why}. Only allowed targets are shown, plus Craft (greyed with the reason).
function targets(id){
  const S=G.S, me=meNow(), P=S.P[me], c=CARDS[id], t=[], add=(icon,label,sub,a)=>t.push({icon,label,sub,a,why:chk(a)});
  add('⚒','Craft',c.cost?costText(c.cost):'can’t craft',{t:'craft',card:id});
  if(me==6) add('🪙','Craft for the till','+1 to your till',{t:'craft',card:id,alt:true});
  if(c.type==='dom') add('👑','Declare claim','needs 10 pts',{t:'activateDom',card:id});
  for(const d of S.domPool) add('👑','Take '+CARDS[d].name,'spend this card',{t:'takeDom',dom:d,pay:id});
  if(me==1){ add('➕','+1 action','Moon card',{t:'extraAct',card:id});
    for(let k=1;k<=12;k++) if(count(S,k,1,p=>p.ty==='mill')) add('🪵',`Timber in ${k}`,'1 action',{t:'cube',c:k,card:id}); }
  if(me==2) for(const z of COLS) add('📥',FAC[2].zones[z],'add to orders',{t:'addOrder',card:id,z});
  if(me==3){ add('📥','Backers','add a backer',{t:'addSup',card:id}); add('🎖','Train captain','matches a hideout',{t:'train',card:id}); }
  if(me==4){ const pc=pawnAt(S), i=helpItem(P);
    if(pc) for(const g of new Set(S.map[pc].filter(p=>p.f!=4).map(p=>p.f))){ add('🧺','Help '+FAC[g].short,i>=0?'turns '+P.items[i].k+' face down':'no face-up item',{t:'help',to:g,card:id,i});
      for(const it of new Set(S.P[g].crafted)) add('🧺',`Help ${FAC[g].short} + take ${it}`,'',{t:'help',to:g,card:id,i,item:it}); } }
  if(me==5){ if(typeof ui.sel==='number'){ add('⛩',`Shrine in ${ui.sel}`,'reveal',{t:'reveal',card:id,use:'garden',c:ui.sel}); add('🍄',`Warrior in ${ui.sel}`,'reveal',{t:'reveal',card:id,use:'warrior',c:ui.sel}); }
    add('⭐','Score its suit','reveal + spend a card',{t:'reveal',card:id,use:'score'}); add('🔥','+1 zealot','Moon card',{t:'reveal',card:id,use:'zealot'}); }
  add('🗑','Discard','only over 5 cards at the end',{t:'discard',card:id});
  return t.filter((x,i)=>i==0||!x.why);
}
function cardAct(a,why){ if(why) return G.toast(why); ui.card=null; act(a); }

// ---------- game screen ----------
function renderGame(me){
  const S=G.S, cur=S.order[S.turn];
  let track=`<div class="tch">Score</div>`; for(let n=30;n>=0;n--){ const here=Object.keys(S.P).filter(f=>S.P[f].score==n&&S.P[f].dom==null);
    track+=`<div class="tc ${n==30?'win':''}" title="${n==30?'30 points wins the game':n+' points'}"><b>${n}</b>${here.map(f=>`<span class="tok" style="background:${FAC[f].color}" title="${FAC[f].name}: ${n} points">${FAC[f].short[0]}</span>`).join('')}</div>`; }
  const steps=PHASES.map((p,i)=>`<span class="ph ${S.step==i+1&&S.phase==='play'?'on':S.step>i+1?'done':''}">${p.i} ${p.n}</span>`).join('<span class="arr">→</span>');
  const bar=S.phase==='over'?`<b>🏆 ${S.winners.map(f=>fname(f)+' ('+esc(S.P[f].name)+')').join(' & ')} win${S.winners.length>1?'':'s'}!</b><span class="sp"></span>`:
   `${fdot(cur)}<b class="clickable" data-ui="rules" data-f="${cur}" title="Show rules">${fname(cur)}</b><span class="mute">${esc(S.P[cur].name)}</span><div class="phases">${steps}</div><span class="sp"></span>`;
  return `<div id="turnbar" class="glass">${bar}
     ${G.local?`<span class="mute small">Playing as</span>${S.order.map(f=>`<button class="sm ${f==me?'pri':''}" data-ui="as" data-f="${f}" title="Act as ${FAC[f].name}">${fdot(f)} ${FAC[f].short}</button>`).join('')}
     <label class="chk" title="Automatically switch to whoever has to act"><input type="checkbox" data-ui="follow" ${ui.follow?'checked':''}> auto</label>`:''}
     <button class="sm" data-ui="help">? Help</button></div>
   ${S.phase==='play'?renderGuide(me):''}
   <div id="track" class="glass">${track}</div>
   <div id="side" class="glass">${renderSide(me)}</div>
   <div id="handbar" class="glass">${renderHand(me)}</div>
   <div id="hint3d">🖱 Drag empty ground to rotate · right-drag to pan · scroll to zoom</div>
   ${renderAsk()}${renderPrompt(me)}${renderRules()}${renderHelp()}`;
}
// a button that runs an action if the engine allows it; hidden when not allowed unless `show`
const btn=(label,a,cls='',show=false)=>{ const why=chk(a); return why&&!show?'':`<button class="${cls}" ${why?`disabled title="${esc(why)}"`:''} data-a='${J(a)}'>${label}</button>`; };

function renderGuide(me){
  const S=G.S, cur=S.order[S.turn], ph=PHASES[S.step-1];
  if(cur!=me||S.prompt) return `<div id="guide" class="glass wait"><div class="gh">${ph.i} ${ph.n} <span class="mute">· ${fname(cur)}</span></div>
    <div class="mute">${S.prompt?`Waiting for ${fname(S.prompt.who)} to decide…`:`Waiting for ${esc(S.P[cur].name)} to finish their ${ph.n.toLowerCase()}.`}</div></div>`;
  const P=S.P[me], done={begun:!!S.tf.begun,drew:!!S.tf.drew,hand5:P.hand.length<=5};
  const list=GUIDE[me][S.step-1].map((x,i)=>{ const o=typeof x==='string'?{t:x}:x, ok=o.chk&&done[o.chk];
    return `<li class="${ok?'done':''}"><span class="num">${ok?'✓':i+1}</span><span>${o.t}</span></li>`; }).join('');
  let st='';
  if(me==1&&S.step==2) st=`<div class="acts">Actions left: ${'<span class="pipA on"></span>'.repeat(Math.max(0,P.acts||0))}${'<span class="pipA"></span>'.repeat(Math.max(0,3-(P.acts||0)))}${S.tf.mv?' <span class="chip">+1 move left</span>':''}</div>`;
  if(me==3&&S.step==3) st=`<div class="acts">Captain actions left: <b>${S.tf.off??0}</b></div>`;
  if(me==6) st=`<div class="acts">Pearls: <b>${P.box.money.length}</b></div>`;
  if(me==5&&S.step==1) st=`<div class="acts">Zealots: <b>${P.zealots}</b> · favored ${SI(P.target)} ${SN(P.target)}${P.strong?' (strong)':''}</div>`;
  if(me==4&&S.step==1&&S.tf.begun) st=`<div class="acts">Refreshes left: <b>${S.tf.refresh||0}</b></div>`;
  // things you can do from anywhere this phase
  const g=[];
  if(S.step==1&&!S.tf.begun){ g.push(btn('🌅 Start Dawn',{t:'begin'}));
    if(canBuy(S)){ const G6=S.P[6]; g.push(`<div class="small mute" style="width:100%">Guild services (prices: A ${G6.price.A} · B ${G6.price.B} · C ${G6.price.C}):</div>`);
      g.push(btn(`🌊 ${SERVICES.B}`,{t:'buy',svc:'B'},'sm')); g.push(btn(`🐸 ${SERVICES.C}`,{t:'buy',svc:'C'},'sm'));
      for(const id of G6.hand) g.push(btn(`🂠 Take ${SI(CARDS[id].s)} ${esc(CARDS[id].name)}`,{t:'buy',svc:'A',card:id},'sm')); } }
  if(me==1) g.push(btn('🛡 Recruit at every barracks',{t:'recruitAll'}));
  if(me==6){ g.push(btn('🂠 Draw (1 pearl)',{t:'draw6'}));
    if(S.step==3) for(const k of ['A','B','C']) g.push(`<span class="small">${k}:</span>`+[1,2,3,4].map(v=>`<button class="sm ${P.price[k]==v?'pri':''}" data-a='${J({t:'price',svc:k,v})}' title="${esc(SERVICES[k])}">${v}</button>`).join('')); }
  for(const id of perms(S,me,'Census')) g.push(btn('📊 Census: discard for 1 pt per clearing you rule',{t:'census',card:id},'sm'));
  for(const o of S.order) if(o!=me){
    for(const id of perms(S,me,'Thief')) g.push(btn(`🦝 Thief: take from ${FAC[o].short}`,{t:'thief',card:id,from:o},'sm'));
    for(const id of perms(S,me,'Exchange')) g.push(btn(`🔁 Exchange with ${FAC[o].short}`,{t:'exchange',card:id,other:o},'sm'));
    for(const id of perms(S,me,'Spy')) g.push(btn(`👁 Spy on ${FAC[o].short}`,{t:'spy',card:id,other:o},'sm')); }
  const nx={t:'next'}, why=chk(nx), over=S.step==3&&S.tf.drew&&P.hand.length>5;
  const label=S.step<3?`Done → ${PHASES[S.step].n}`:S.tf.drew?'End turn ✓':`Finish turn${drawCount(S,me)?` (draw ${drawCount(S,me)})`:''}`;
  return `<div id="guide" class="glass ${ui.guideMin?'min':''}"><div class="gh row" style="justify-content:space-between"><span>${ph.i} ${ph.n} <span class="mute">· Phase ${S.step} of 3 · ${ph.t}</span></span><button class="sm" data-ui="gmin" title="${ui.guideMin?'Show steps':'Hide steps'}">${ui.guideMin?'▾':'▴'}</button></div>
    ${ui.guideMin?'':`<ol>${list}</ol>`}${st}
    <div class="row gbtns">${g.join('')}
    <button class="pri ${why||over?'':'glow'}" data-a='${J(nx)}' ${why||over?`disabled title="${esc(over?'Discard down to 5 cards first':why)}"`:''}>${label}</button></div>
    ${why||over?`<div class="warn small">${esc(over?'Drag cards onto 🗑 Discard until you have 5.':why)}</div>`:''}</div>`;
}

// every action possible in clearing c right now
function clearingActions(c){
  const S=G.S, me=meNow(), P=S.P[me], o=[], add=(l,a,cls)=>{ const b=btn(l,a,cls); if(b) o.push(b); };
  const en=[...new Set(S.map[c].filter(p=>p.f!=me).map(p=>p.f))];
  for(const d of en){ const n=FAC[d].short;
    add(`⚔ Attack ${n}`,{t:'battle',c,def:d},'dang');
    if(perms(S,me,'Brutal').length) add(`⚔ Brutal attack ${n}`,{t:'battle',c,def:d,brutal:true},'dang');
    for(const id of perms(S,me,'Skirmish')) add(`⚔ Skirmish ${n} (free)`,{t:'battle',c,def:d,via:'skirmish',card:id},'dang');
    if(me==5){ add(`⚔ Attack ${n} (zealot battle ready)`,{t:'battle',c,def:d,via:'zA'},'dang'); add(`🔥 Zealots: battle ${n}`,{t:'zA',c,def:d},'dang'); add(`🔥 Zealots: convert a ${n} warrior`,{t:'zB',c,def:d});
      for(const ty of new Set(S.map[c].filter(p=>p.f==d&&p.k==='b').map(p=>p.ty))) add(`🔥 Zealots: ${FAC[d].pieces[ty][2]} → shrine`,{t:'zC',c,def:d,ty}); }
    if(me==4&&pawnAt(S)==c){ for(const [g,r] of Object.entries(P.rel)) if(r===3&&g!=d) add(`⚔ Attack ${n} with ${FAC[g].short}`,{t:'battle',c,def:d,ally:+g},'dang');
      add(`🏹 Shoot a ${n} warrior`,{t:'shoot',def:d});
      for(const ty of new Set(S.map[c].filter(p=>p.f==d&&p.k!=='w').map(p=>p.ty))) add(`🏹 Shoot ${n} ${FAC[d].pieces[ty][2]}`,{t:'shoot',def:d,ty});
      if(P.char===0) add(`🔦 Take a card from ${n}`,{t:'special',from:d}); } }
  if(me==2){ const z=pendingCol(S);
    if(z) for(const id of P.zones[z]) if(!S.tf.od.includes(id)){ const L=`${SI(CARDS[id].s)} ${FAC[2].zones[z]}`;
      if(z==='battle') for(const d of en) add(`${L}: attack ${FAC[d].short}`,{t:'order',card:id,c,def:d},'dang');
      else if(z!=='move') add(L,{t:'order',card:id,c}); } }
  if(me==1){ for(const ty of ['mill','shop','post']) add(`🏠 Build ${FAC[1].pieces[ty][2]}`,{t:'build',c,ty}); }
  if(me==3){ add('🔥 Revolt here (2 backers)',{t:'revolt',c},'dang'); add('🚩 Raise a banner here',{t:'spread',c}); add('🛡 Recruit a sprite (captain)',{t:'recruit3',c}); add('🚩 Swap a sprite for a banner (captain)',{t:'swap',c}); }
  if(me==4&&pawnAt(S)==c){ add('🔦 Search the ruins',{t:'search'});
    if(P.char===2) add('🔦 Mend 3 items and end your Day',{t:'special'});
    if(P.char===4) add('🔥 Burn this clearing',{t:'special'},'dang');
    if(P.char===1) for(const id of new Set(S.discard)) add(`🔦 Take ${SI(CARDS[id].s)} ${esc(CARDS[id].name)} from the discard`,{t:'special',card:id});
    if(P.char===5) for(const a of en) for(const d of en) if(a!=d) add(`🎭 Make ${FAC[a].short} attack ${FAC[d].short}`,{t:'special',att:a,def:d},'dang'); }
  if(me==6){ add('🐸 Recruit (1 pearl)',{t:'recruit6',c}); add('⚓ Open a dock (2 pearls)',{t:'post',c}); }
  for(const id of perms(S,me,'Levy')) add('🎒 Levy: remove your warrior, draw',{t:'levy',c,card:id});
  return o;
}
function renderSide(me){
  const S=G.S, P=S.P[me], mine=S.phase==='play'&&S.order[S.turn]==me;
  let h='';
  if(typeof ui.sel==='string'){ const F=FORESTS[ui.sel];
    h+=`<div class="sec"><div class="row" style="justify-content:space-between"><h3 style="margin:0">🌲 Forest ${ui.sel}</h3><button class="sm" data-ui="desel">✕</button></div>
     <div class="mute small">Touches clearings ${F.cl.join(', ')} · next to forests ${F.adj.join(', ')}. Only the Drifter can stand in a forest (at Dawn).</div>${S.pawnF===ui.sel?'<div class="tip small">The Drifter is resting here: items are repaired at Dusk.</div>':''}</div>`;
  } else if(ui.sel){ const c=ui.sel, r=ruler(S,c), fs=[...new Set(S.map[c].map(p=>p.f))], su=SUITS[CL[c].s];
    h+=`<div class="sec"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Clearing ${c} <span style="color:${su.c}">${su.i} ${su.n}</span></h3><button class="sm" data-ui="desel" title="Close">✕</button></div>
    <div class="mute small" style="margin:4px 0 8px">👑 ${r?fname(r)+' rules here':'Nobody rules here'} · 🏠 ${freeSlots(S,c)} of ${CL[c].slots} building spots free${S.ruins[c]?' · 🏚 ruins':''}${homeOf(S)==c?' · Ironbark Keep':''}${CORNERS.flat().includes(c)?' · corner':''}${S.burned.includes(c)?' · 🔥 burned out':''}</div>`;
    for(const f of fs){ const types={}; S.map[c].filter(p=>p.f==f).forEach(p=>types[p.ty]=(types[p.ty]||0)+1);
      h+=`<div class="row" style="margin-bottom:4px">${fdot(f)}<b class="small">${FAC[f].short}</b>${Object.entries(types).map(([ty,n])=>`<span class="chip">${FAC[f].pieces[ty][2]} ×${n}</span>`).join('')}</div>`; }
    if(mine&&!S.prompt){
      if(movable(c)) h+=`<div class="tip">👣 To move: click a <b style="color:#7cc4ff">glowing</b> spot, or drag from here to it.</div>`;
      const acts=clearingActions(c); h+=acts.length?`<h4>Do here</h4><div class="row">${acts.join('')}</div>`:`<div class="mute small">Nothing you can do here right now.</div>`; }
    h+=`</div>`;
  } else h+=`<div class="sec tip">👆 Click a clearing on the board to see what’s there${mine?' and what you can do there':''}.</div>`;
  h+=factionPanel(me,mine);
  if(G.local) h+=renderCheats(me);
  const spied=mine&&S.tf.spy;
  h+=`<div class="sec"><h4>Players <span class="mute" style="text-transform:none">— click one for its rules</span></h4>${S.order.map(f=>{const Q=S.P[f];return `<div class="pl clickable ${f==S.order[S.turn]?'cur':''}" data-ui="rules" data-f="${f}" title="Show ${FAC[f].name} rules">${fdot(f)}<span class="nm"><b>${FAC[f].short}</b> ${esc(Q.name)}${f==me?' (you)':''}</span><span class="mute" title="${Q.hand.length} cards in hand">🂠 ${Q.hand.length}</span><b title="points">${Q.dom!=null?'★':Q.score}</b></div>
    ${(f==6||f==spied)&&f!=me?`<div class="indent">${Q.hand.map(id=>miniCard(id)).join('')}</div>`:''}
    ${Q.zones.perm.length&&f!=me?`<div class="indent">${Q.zones.perm.map(id=>miniCard(id)).join('')}</div>`:''}`}).join('')}</div>`;
  h+=`<div class="sec"><h4>Item supply</h4><div>${Object.entries(S.items).map(([k,n])=>`<span class="chip" style="${n?'':'opacity:.4'}">${k} ×${n}</span>`).join('')}</div>
   <h4>Deck ${S.deck.length} · Discard ${S.discard.length}${S.P[5]?` · Spent ${S.spent.length}`:''}</h4>
   ${S.discard.length?`<div style="max-height:84px;overflow:auto">${S.discard.slice().reverse().map(id=>miniCard(id)).join('')}</div>`:''}
   ${S.domPool.length?`<h4>Claims beside the map</h4><div>${S.domPool.map(id=>miniCard(id)).join('')}</div>`:''}</div>`;
  h+=`<div class="sec"><h4>Log</h4><div class="log">${S.log.slice().reverse().map(m=>`<div>${esc(m)}</div>`).join('')}</div></div>`;
  return h;
}
function factionPanel(me,mine){
  const S=G.S, P=S.P[me];
  let h=`<div class="sec" style="border-color:${FAC[me].color}"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${fname(me)}</h3>
    <span>${P.dom!=null?'<span class="chip">claim active</span>':`<b style="font-size:20px">${P.score}</b> points`}</span></div>
    <div class="row" style="justify-content:space-between"><div class="look small">${FAC[me].look}</div><button class="sm" data-ui="rules" data-f="${me}">📜 My rules</button></div>`;
  if(P.dom!=null) h+=`<div style="margin:6px 0">${miniCard(P.dom)}${P.coalition?` teamed with ${FAC[P.coalition].short}`:''}</div>`;
  const kv=(k,v)=>`<div class="kv"><span class="mute">${k}</span><span>${v}</span></div>`;
  if(me==1) h+=kv('Timber on the map',8-P.supply.wood)+kv('Card draw at Dusk',drawCount(S,1));
  if(me==2){ const L=LEADERS[P.leader], z=mine?pendingCol(S):null;
    h+=kv('Leader',`${L.n} <span class="small mute">${L.t}</span>`)+(P.downLeaders.length?kv('Stepped down',P.downLeaders.map(i=>LEADERS[i].n).join(', ')):'');
    h+=`<div class="order">${COLS.map(c=>`<div class="${c===z&&S.step==2?'now':''}"><b>${FAC[2].zones[c]}</b><br>${P.zones[c].map(id=>`<span class="${S.tf.od?.includes(id)&&mine?'done':''}">${miniCard(id)}</span>`).join('')}</div>`).join('')}</div>`; }
  if(me==3) h+=kv('Captains',P.officers)+`<h4>Backers (${P.zones.sup.length})</h4><div>${P.zones.sup.map(id=>miniCard(id)).join('')||'<span class="mute small">none</span>'}</div>`;
  if(me==4){
    h+=`<h4>Items <span class="mute" style="text-transform:none">(carry ${carried(S)}/${carryLimit(S)}${mine&&S.step==1?' · click a used item to refresh':mine&&S.step==2?' · click a broken item to repair · click a ready one to pick it for helping':''})</span></h4>
     <div>${P.items.map((x,i)=>{ const a=S.step==1&&x.s==='down'?{t:'refresh',i}:S.step==2&&x.s==='dmg'?{t:'repair',i}:null;
       return `<span class="chip item-${x.s} ${ui.helpItem===i&&x.s==='up'?'sel':''}" ${a?`data-a='${J(a)}'`:x.s==='up'?`data-ui="hitem" data-i="${i}"`:''} title="${x.s==='up'?'ready':x.s==='down'?'used':'damaged'}">${x.k}</span>`; }).join('')}</div>
     <div class="mute small" style="margin-top:4px">${CHARS[P.char].n} · ${CHARS[P.char].t}</div>
     <h4>Relationships</h4>${Object.entries(P.rel).map(([g,r])=>kv(FAC[g].short,r==='h'?'😠 hostile':['neutral','★','★★','🤝 allied'][r]+(S.tf.helps?.[g]?` (+${S.tf.helps[g]} this turn)`:''))).join('')}
     <h4>Errands (done: ${[1,2,3].map(k=>SI(k)+P.qdone[k]).join(' ')})</h4>${P.quests.map(q=>{const [qs,a,b]=QUESTS[q];return `<div class="kv"><span><span style="color:${SUITS[qs].c}">${SI(qs)}</span> ${a} + ${b}</span>${mine?btn('Complete',{t:'quest',q},'sm'):''}</div>`}).join('')}`; }
  if(me==5) h+=kv('Zealots',P.zealots)+kv('Favored suit',`${SI(P.target)} ${SN(P.target)}${P.strong?' · strong':''}`)+`<h4>Revealed (${P.zones.rev.length})</h4><div>${P.zones.rev.map(id=>miniCard(id,'class="revealed"')).join('')||'<span class="mute small">none</span>'}</div>`;
  if(me==6){ const B=P.box, own=o=>[...new Set(o)].map(f=>`${FAC[f].short} ×${o.filter(x=>x==f).length}`).join(', ')||'—';
    h+=kv('Till (payments)',own(B.pay))+kv('Pearls',own(B.money))+kv('Committed',B.used.length)+kv('On docks',[1,2,3].map(k=>`${SI(k)}${B.track[k].length}`).join(' '))+kv('Prices',`A ${P.price.A} · B ${P.price.B} · C ${P.price.C}`); }
  if(P.zones.perm.length) h+=`<h4>In front of you</h4><div>${P.zones.perm.map(id=>miniCard(id)).join('')}</div>`;
  if(P.crafted.length) h+=`<div class="mute small" style="margin-top:8px">Crafted items: ${P.crafted.join(', ')}</div>`;
  return h+`</div>`;
}
function renderCheats(me){
  const c=typeof ui.sel==='number'?ui.sel:null, cheat=o=>J({t:'cheat',f:me,...o});
  return `<div class="sec cheat"><h4>🧪 Test tools (${FAC[me].short}) — skip the rules</h4>
   <div class="row"><select data-ui="cheatcard"><option value="">Give me a card…</option>${CARDS.slice(0,DECK_SIZE).map(x=>`<option value="${x.id}">${SUITS[x.s].i} ${SUITS[x.s].n} · ${esc(x.name)}</option>`).join('')}</select></div>
   <div class="row" style="margin-top:6px">
    <button class="sm" data-a='${cheat({k:'draw',n:3})}'>Draw 3</button>
    <button class="sm" data-a='${cheat({k:'score',n:5})}'>+5 pts</button><button class="sm" data-a='${cheat({k:'score',n:-5})}'>−5 pts</button>
    <button class="sm" data-a='${cheat({k:'refresh'})}'>Refill this turn’s limits</button>
    <button class="sm" data-a='${cheat({k:'turn'})}'>Make it my turn</button>
    <button class="sm" data-a='${cheat({k:'ruins'})}'>Reset ruins</button></div>
   ${me==4?`<div class="row" style="margin-top:6px">${['boots','torch','sword','hammer','crossbow','tea','coins','bag'].map(k=>`<button class="sm" data-a='${cheat({k:'item',item:k})}'>+${k}</button>`).join('')}</div>`:''}
   ${c?`<div class="row" style="margin-top:6px"><span class="mute small">Spawn in ${c}:</span>${Object.keys(FAC[me].pieces).filter(t=>t!=='pawn'&&t!=='home').map(ty=>`<button class="sm" data-a='${cheat({k:'piece',c,ty})}'>${FAC[me].pieces[ty][2]}</button>`).join('')}</div>`:'<div class="mute small" style="margin-top:6px">Select a clearing to spawn pieces there.</div>'}
   <div class="row" style="margin-top:6px"><button class="sm" data-ui="newtest">New test game</button><button class="sm" data-ui="leave">Exit</button></div></div>`;
}
function renderHand(me){
  const S=G.S, P=S.P[me], c=ui.card!=null&&P.hand.includes(ui.card)?CARDS[ui.card]:null;
  const info=c?`<b>${esc(c.name)}</b><div class="small">${esc(c.text||'')}</div><div class="mute small">${c.cost?'Craft cost: '+costText(c.cost):'Cannot be crafted'}</div>
     <div class="row">${targets(c.id).map(t=>`<button class="sm" ${t.why?'disabled':''} title="${esc(t.why||'')}" data-ui="cardact" data-x='${J(t)}'>${t.icon} ${esc(t.label)}</button>`).join('')}</div>`
    :`<h4 style="margin-top:0">Your hand</h4><div class="${P.hand.length>5?'warn':''}">${P.hand.length} card${P.hand.length==1?'':'s'} <span class="mute">· keep 5 or fewer at the end of your turn</span></div>
      <div class="tip small">✋ <b>Drag</b> a card onto a target to use it. <b>Tap</b> a card to read it.</div>`;
  return `<div class="cardact">${info}</div>`+P.hand.map(id=>cardHTML(id,ui.card==id)).join('');
}
function renderAsk(){
  const a=ui.ask; if(!a) return '';
  const me=meNow(), nm=a.ally?FAC[a.ally].pieces.warrior[2]:FAC[me].pieces.warrior?.[2]||'piece', lo=a.ally?0:1, nums=[...Array(Math.min(a.max,9)-lo+1).keys()].map(i=>i+lo);
  const x=Math.min(a.x,innerWidth-300), y=Math.max(60,a.y-140);
  const head=`<div class="row" style="justify-content:space-between"><b>${a.pawn?'Move the Drifter here?':a.ally?`Bring how many allied ${nm}s?`:`Move how many ${nm}s?`}</b><button class="sm" data-ui="askx">✕</button></div>
   <div class="mute small">${a.from} → ${a.to}${a.cost?' · '+esc(a.cost):''}</div>`;
  if(a.pawn) return `<div class="askpop glass" style="left:${x}px;top:${y}px">${head}<div class="row" style="margin-top:8px"><button class="num pri" data-ui="go" data-n="1">Move</button></div></div>`;
  return `<div class="askpop glass" style="left:${x}px;top:${y}px">${head}
   <div class="row" style="margin-top:8px">${nums.map(n=>`<button class="num" data-ui="go" data-n="${n}">${n}</button>`).join('')}${a.max>9?`<button class="num" data-ui="go" data-n="${a.max}">All ${a.max}</button>`:`<button class="num pri" data-ui="go" data-n="${a.max}">All</button>`}</div></div>`;
}
function renderPrompt(me){
  const S=G.S, p=S.prompt; if(!p||S.phase!=='play') return '';
  const b=S.battle, head=b?`<div class="mute small">⚔ ${fname(b.att)} attacks ${fname(b.def)} in clearing ${b.c}</div>`:'';
  if(p.who!=me) return `<div class="modal passive"><div class="box">${head}<h3>Waiting for ${fname(p.who)}</h3><p class="mute">${esc(p.title)}</p></div></div>`;
  return `<div class="modal prompt"><div class="box" style="border-top:6px solid ${FAC[me].color}">${head}<h3>${esc(p.title)}</h3>
   <div class="opts">${p.opts.map(([l],i)=>`<button class="${i==0?'pri':''}" data-a='${J({t:'answer',i})}'>${esc(l)}</button>`).join('')}</div></div></div>`;
}
function renderRules(){
  const f=ui.rules; if(!f) return '';
  const D=FAC[f], P=G.S?.P?.[f];
  return `<div class="modal" data-ui="closerules"><div class="box rules" data-stop style="border-top:6px solid ${D.color}">
   <div class="row" style="justify-content:space-between"><h2 style="margin:0;color:${D.color}">${D.name}</h2><button class="sm" data-ui="closerules">✕</button></div>
   <div class="look">${D.look}</div><p class="mute" style="margin:4px 0 10px">${D.desc}</p>
   <h4>Special powers</h4><ul>${POWERS[f].map(x=>`<li>${x}</li>`).join('')}</ul>
   <h4>Each turn</h4>${PHASES.map((ph,i)=>`<div class="rph"><b>${ph.i} ${ph.n}</b><ol>${GUIDE[f][i].map(x=>`<li>${typeof x==='string'?x:x.t}</li>`).join('')}</ol></div>`).join('')}
   <h4>Pieces</h4><div>${Object.entries(D.pieces).map(([ty,[k,n,name]])=>`<span class="chip">${name}: ${P?P.supply[ty]+' left of ':''}${n}</span>`).join('')}</div>
   ${f==2?`<h4>Rulers</h4>${LEADERS.map(L=>`<div class="small"><b>${L.n}</b> (${L.cols.join(' + ')}): ${L.t}</div>`).join('')}`:''}
   ${f==4?`<h4>Characters</h4>${CHARS.map(C=>`<div class="small"><b>${C.n}</b> (${C.items.join(', ')}): ${C.t}</div>`).join('')}`:''}
  </div></div>`;
}
function renderHelp(){
  if(!ui.help) return '';
  return `<div class="modal" data-ui="closehelp"><div class="box rules" data-stop><div class="row" style="justify-content:space-between"><h2 style="margin:0">How to play</h2><button class="sm" data-ui="closehelp">✕</button></div>
   ${HELP.map(([h,t])=>`<div class="helprow"><b>${h}</b><div>${t}</div></div>`).join('')}</div></div>`;
}

// ---------- dragging cards ----------
let drag=null;
document.addEventListener('pointerdown',e=>{
  const el=e.target.closest('#handbar .card'); if(!el||e.button!==0) return;
  drag={id:+el.dataset.card,x0:e.clientX,y0:e.clientY,el,on:false};
});
window.addEventListener('pointermove',e=>{
  if(!drag) return;
  if(!drag.on){ if(Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)<8) return; beginDrag(); }
  drag.ghost.style.transform=`translate(${e.clientX-66}px,${e.clientY-84}px) rotate(-4deg)`;
  document.querySelectorAll('.drop-hot').forEach(x=>x.classList.remove('drop-hot'));
  document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop]')?.classList.add('drop-hot');
});
window.addEventListener('pointerup',e=>{
  if(!drag) return; const d=drag; drag=null;
  if(!d.on){ ui.card=ui.card==d.id?null:d.id; render(); return; }
  const tgt=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop]');
  d.ghost.remove(); document.getElementById('dock')?.remove(); document.body.classList.remove('dragging');
  if(!tgt) return;
  const t=JSON.parse(tgt.dataset.drop);
  cardAct(t.a,t.why);
});
function beginDrag(){
  drag.on=true; document.body.classList.add('dragging');
  const g=drag.el.cloneNode(true); g.classList.add('ghost'); document.body.appendChild(g); drag.ghost=g; drag.el.classList.add('lifted');
  const dock=document.createElement('div'); dock.id='dock';
  dock.innerHTML=`<div class="dockt">Drop the card on what you want to do</div><div class="row">`+
    targets(drag.id).map(t=>`<div class="drop ${t.why?'off':''}" data-drop='${J(t)}' title="${esc(t.why||'')}"><div class="di">${t.icon}</div><b>${esc(t.label)}</b><span>${esc(t.why||t.sub||'')}</span></div>`).join('')+`</div>`;
  document.body.appendChild(dock);
}

// ---------- clicks ----------
const saveName=()=>{ G.myName=($('#nm')?.value.trim()||'Player').slice(0,20); localStorage.setItem('clr-name',G.myName); };
document.addEventListener('click',e=>{
  if(ui.ask&&!e.target.closest('.askpop')&&!e.target.closest('#stage')){ ui.ask=null; render(); }
  const el=e.target.closest('[data-a],[data-ui]'); if(!el) return;
  if(el.dataset.a){ act(JSON.parse(el.dataset.a)); return; }
  const u=el.dataset.ui;
  if((u==='closerules'||u==='closehelp')&&e.target.closest('[data-stop]')&&!e.target.closest('button')) return;
  if(u==='create'){ saveName(); createRoom(); }
  else if(u==='join'){ saveName(); joinRoom($('#code').value); }
  else if(u==='test'||u==='newtest'){ if(!ui.testFacs.length) return G.toast('Pick at least one faction'); ui.sel=null; ui.lastKey=''; startTest(ui.testFacs.slice().sort()); }
  else if(u==='tf'){ const f=+el.dataset.f; ui.testFacs=el.checked?[...ui.testFacs,f]:ui.testFacs.filter(x=>x!=f); }
  else if(u==='leave'){ location.hash=''; location.reload(); }
  else if(u==='copy'){ navigator.clipboard?.writeText(location.href); G.toast('Link copied'); }
  else if(u==='as'){ ui.follow=false; testAs(+el.dataset.f); }
  else if(u==='follow'){ ui.follow=el.checked; G.onChange(); }
  else if(u==='desel'){ ui.sel=null; render(); }
  else if(u==='rules'){ e.stopPropagation(); ui.rules=+el.dataset.f; render(); }
  else if(u==='closerules'){ ui.rules=null; render(); }
  else if(u==='help'){ ui.help=true; render(); }
  else if(u==='closehelp'){ ui.help=false; render(); }
  else if(u==='hitem'){ const i=+el.dataset.i; ui.helpItem=ui.helpItem===i?null:i; render(); }
  else if(u==='cardact'){ const t=JSON.parse(el.dataset.x); cardAct(t.a,t.why); }
  else if(u==='gmin'){ ui.guideMin=!ui.guideMin; render(); }
  else if(u==='askx'){ ui.ask=null; render(); }
  else if(u==='go'){ const a=ui.ask, n=+el.dataset.n; ui.ask=null; act(a.ally?(n?{t:'move',to:a.to,af:a.ally,n}:{t:'move',to:a.to}):a.pawn?moveAct(a.from,a.to):moveAct(a.from,a.to,n)||{t:'move',c:a.from,to:a.to,n}); ui.sel=a.to; render(); }
});
document.addEventListener('change',e=>{
  const d=e.target.dataset;
  if(d.ui==='cheatcard'&&e.target.value) act({t:'cheat',f:facOf(G.S,G.token),k:'card',card:+e.target.value});
});
document.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.id==='code') $('[data-ui=join]').click(); if(e.key==='Escape'){ ui.ask=null; ui.sel=null; ui.rules=null; ui.help=false; render(); } });
window.addEventListener('resize',()=>render());
window.addEventListener('hashchange',()=>{ if(location.hash.slice(1).toUpperCase()!==G.room) location.reload(); });
