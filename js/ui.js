// HTML screens and HUD around the 3D board.
import {SUITS,CARDS,DECK_SIZE,QUESTS,LEADERS,CHARS,CL,CORNERS,FAC,COUNTER_NAMES,PATHS,RIVER,PHASES,GUIDE,POWERS,HELP,has,nbrs} from './data.js?v=6';
import {ruler,freeSlots,homeOf,count,facOf,fname} from './rules.js?v=6';
import {G,act,seated,relaysUp,createRoom,joinRoom,startTest,testAs} from './net.js?v=6';
import {updateBoard,setInsets} from './board3d.js?v=6';

const $=q=>document.querySelector(q);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const J=o=>esc(JSON.stringify(o));
const fdot=f=>`<span class="dot" style="background:${FAC[f].color}"></span>`;
const ui={guideMin:false,sel:null,card:null,ask:null,follow:true,testFacs:[1,2,3,4],rules:null,help:false,lastKey:''};

G.setNet=()=>{ $('#net').textContent=G.local?'local test table':G.room?`relays ${relaysUp()}/3`:''; };
G.setErr=(code,msg)=>{ $('#err').textContent=code?`${code} · ${msg}`:''; };
let toastT; G.toast=m=>{ const t=$('#toast'); t.textContent=m; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('show'),3200); };
G.onChange=()=>{
  const S=G.S; if(G.local&&ui.follow&&S?.phase==='play'){ const b=S.battle; G.token='test-'+(b?(b.stage==='ambush'?b.def:b.att):S.order[S.turn]); }
  render();
};

// ---------- moving on the board ----------
const meNow=()=>G.S?.P?facOf(G.S,G.token):0;
const myTurn=()=>G.S?.phase==='play'&&!G.S.battle&&meNow()==G.S.order[G.S.turn];
const movable=c=>{ const me=meNow(); return myTurn()&&(me==4?count(G.S,c,4)>0:count(G.S,c,me,p=>p.k==='w')>0); };
function canMove(a,b){ const S=G.S, me=meNow(); if(!movable(a)||a==b) return false;
  if(me==4) return has(PATHS,a,b);
  if(!(has(PATHS,a,b)||(me==6&&has(RIVER,a,b)))) return false;
  if(homeOf(S)==b&&me!=1) return false;
  return ruler(S,a)==me||ruler(S,b)==me; }
function startMove(from,to,x,y){
  if(!canMove(from,to)) return G.toast(meNow()!=4&&ruler(G.S,from)!=meNow()&&ruler(G.S,to)!=meNow()?'You must rule the clearing you leave or the one you go to':'You can’t move there');
  const max=meNow()==4?1:count(G.S,from,meNow(),p=>p.k==='w');
  if(max==1){ act({t:'move',c:from,to,n:1}); ui.sel=to; render(); return; }
  ui.ask={from,to,max,x,y}; render();
}
export const boardCallbacks={
  onClick(c,x,y){ if(!G.S||G.S.phase==='lobby') return;
    if(ui.sel&&ui.sel!=c&&canMove(ui.sel,c)) return startMove(ui.sel,c,x,y);
    ui.sel=ui.sel==c?null:c; ui.ask=null; render(); },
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
  const reach=new Set(); if(inGame&&ui.sel&&movable(ui.sel)) nbrs(ui.sel,true).forEach(n=>canMove(ui.sel,n)&&reach.add(n));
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
function renderLobby(){
  const S=G.S, me=S.seats.find(x=>x.token===G.token);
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
   ${me.fac==2?`<div class="row" style="margin-top:12px"><span>Ruler:</span>${LEADERS.map((L,i)=>`<button class="sm ${(me.opt.leader??3)==i?'pri':''}" title="${esc(L.t)}" data-a='${J({t:'opt',k:'leader',v:i})}'>${L.n}</button>`).join('')}</div>`:''}
   ${me.fac==4?`<div class="row" style="margin-top:12px"><span>Character:</span>${CHARS.map((C,i)=>`<button class="sm ${(me.opt.char??0)==i?'pri':''}" title="${esc(C.items.join(', ')+' — '+C.t)}" data-a='${J({t:'opt',k:'char',v:i})}'>${C.n}</button>`).join('')}</div>`:''}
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

// what a card can be dropped on: {icon,label,sub,a,why}
function targets(id){
  const S=G.S, me=meNow(), P=S.P[me], c=CARDS[id], mine=myTurn(), t=[];
  const nt=mine?'':'Not your turn';
  t.push({icon:'⚒',label:'Craft',sub:c.cost?costText(c.cost):'can’t craft',a:{t:'craft',card:id},why:!c.cost?'This card can’t be crafted':nt});
  for(const [z,l] of Object.entries(FAC[me].zones)) if(z!=='perm') t.push({icon:'📥',label:l,sub:'add card',a:{t:'toZone',zone:z,card:id}});
  if(c.type==='dom') t.push({icon:'👑',label:'Declare claim',sub:'needs 10 pts',a:{t:'activateDom',card:id},why:nt||(S.step!=2?'Only in your Day':P.score<10?'You need 10 points first':'')});
  if(me==1) t.push({icon:'➕',label:'+1 action',sub:'Moon card',a:{t:'extraAct',card:id},why:nt||(S.step!=2?'Only in your Day':c.s!=4?'Needs a ☾ Moon card':'')});
  for(const d of S.domPool) t.push({icon:'👑',label:'Take '+CARDS[d].name,sub:'spend this card',a:{t:'takeDom',dom:d,pay:id},why:nt});
  t.push({icon:'🗑',label:'Discard',sub:'spend / throw away',a:{t:'discard',card:id}});
  return t;
}
function cardAct(a,why){ if(why) return G.toast(why); ui.card=null; act(a); }

// ---------- game screen ----------
function renderGame(me){
  const S=G.S, cur=S.order[S.turn], mine=myTurn();
  let track=`<div class="tch">Score</div>`; for(let n=30;n>=0;n--){ const here=Object.keys(S.P).filter(f=>S.P[f].score==n&&S.P[f].dom==null);
    track+=`<div class="tc ${n==30?'win':''}" title="${n==30?'30 points wins the game':n+' points'}"><b>${n}</b>${here.map(f=>`<span class="tok" style="background:${FAC[f].color}" title="${FAC[f].name}: ${n} points">${FAC[f].short[0]}</span>`).join('')}</div>`; }
  const steps=PHASES.map((p,i)=>`<span class="ph ${S.step==i+1&&S.phase==='play'?'on':S.step>i+1?'done':''}">${p.i} ${p.n}</span>`).join('<span class="arr">→</span>');
  const bar=S.phase==='over'?`<b>🏆 ${S.winners.map(f=>fname(f)+' ('+esc(S.P[f].name)+')').join(' & ')} win${S.winners.length>1?'':'s'}!</b><span class="sp"></span>`:
   `${fdot(cur)}<b class="clickable" data-ui="rules" data-f="${cur}" title="Show rules">${fname(cur)}</b><span class="mute">${esc(S.P[cur].name)}</span><div class="phases">${steps}</div><span class="sp"></span>`;
  return `<div id="turnbar" class="glass">${bar}
     ${G.local?`<span class="mute small">Playing as</span>${S.order.map(f=>`<button class="sm ${f==me?'pri':''}" data-ui="as" data-f="${f}" title="Act as ${FAC[f].name}">${fdot(f)} ${FAC[f].short}</button>`).join('')}
     <label class="chk" title="Automatically switch to whoever has to act"><input type="checkbox" data-ui="follow" ${ui.follow?'checked':''}> auto</label>`:''}
     <button class="sm" data-ui="help">? Help</button></div>
   ${S.phase==='play'?renderGuide(me,mine):''}
   <div id="track" class="glass">${track}</div>
   <div id="side" class="glass">${renderSide(me,mine)}</div>
   <div id="handbar" class="glass">${renderHand(me,mine)}</div>
   <div id="hint3d">🖱 Drag empty ground to rotate · right-drag to pan · scroll to zoom</div>
   ${renderAsk()}${renderModal(me)}${renderRules()}${renderHelp()}`;
}
function renderGuide(me,mine){
  const S=G.S, cur=S.order[S.turn], ph=PHASES[S.step-1];
  if(!mine) return `<div id="guide" class="glass wait"><div class="gh">${ph.i} ${ph.n} <span class="mute">· ${fname(cur)}</span></div>
    <div class="mute">${S.battle?'A battle is being fought…':`Waiting for ${esc(S.P[cur].name)} to finish their ${ph.n.toLowerCase()}.`}</div></div>`;
  const P=S.P[me], chk={wood:!!S.tf?.wood,drew:!!S.tf?.drew,hand5:P.hand.length<=5};
  const list=GUIDE[me][S.step-1].map((x,i)=>{ const o=typeof x==='string'?{t:x}:x, done=o.chk&&chk[o.chk];
    return `<li class="${done?'done':''}"><span class="num">${done?'✓':i+1}</span><span>${o.t}</span></li>`; }).join('');
  const acts=me==1&&S.step==2?`<div class="acts">Actions left: ${'<span class="pipA on"></span>'.repeat(Math.max(0,P.acts||0))}${'<span class="pipA"></span>'.repeat(Math.max(0,3-(P.acts||0)))}${P.freeMove?' <span class="chip">+1 free move</span>':''}</div>`:'';
  const quick=me==1?(S.step==1?`<button class="${S.tf?.wood?'':'glow'}" data-a='${J({t:'woodAll'})}' ${S.tf?.wood?'disabled':''}>🪵 Timber at every sawmill</button>`:
    S.step==2?`<button data-a='${J({t:'recruitAll'})}' ${S.tf?.recruit?'disabled':''} title="Costs 1 action, once per turn">🛡 Recruit at every barracks</button>`:''):'';
  const handOver=S.step==3&&P.hand.length>5;
  return `<div id="guide" class="glass ${ui.guideMin?'min':''}"><div class="gh row" style="justify-content:space-between"><span>${ph.i} ${ph.n} <span class="mute">· Phase ${S.step} of 3 · ${ph.t}</span></span><button class="sm" data-ui="gmin" title="${ui.guideMin?'Show steps':'Hide steps'}">${ui.guideMin?'▾':'▴'}</button></div>
    ${ui.guideMin?'':`<ol>${list}</ol>`}${acts}
    <div class="row gbtns">${quick}<button data-a='${J({t:'draw'})}' class="${S.step==3&&!S.tf?.drew?'glow':''}">🂠 Draw card</button>
    <button class="pri ${handOver?'':'glow'}" data-a='${J({t:'next'})}' ${handOver?'disabled title="Discard down to 5 cards first"':''}>${S.step<3?`Done → ${PHASES[S.step].n}`:'End turn ✓'}</button></div></div>`;
}
function renderSide(me,mine){
  const S=G.S, P=S.P[me];
  let h='';
  if(ui.sel){ const c=ui.sel, r=ruler(S,c), fs=[...new Set(S.map[c].map(p=>p.f))], su=SUITS[CL[c].s];
    h+=`<div class="sec"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Clearing ${c} <span style="color:${su.c}">${su.i} ${su.n}</span></h3><button class="sm" data-ui="desel" title="Close">✕</button></div>
    <div class="mute small" style="margin:4px 0 8px">👑 ${r?fname(r)+' rules here':'Nobody rules here'} · 🏠 ${freeSlots(S,c)} of ${CL[c].slots} building spots free${S.ruins[c]?' · 🏚 ruins':''}${homeOf(S)==c?' · Ironbark Keep':''}${CORNERS.flat().includes(c)?' · corner':''}</div>`;
    for(const f of fs){ const types={}; S.map[c].filter(p=>p.f==f).forEach(p=>types[p.ty]=(types[p.ty]||0)+1);
      h+=`<div class="row" style="margin-bottom:4px">${fdot(f)}<b class="small">${FAC[f].short}</b>${Object.entries(types).map(([ty,n])=>`<span class="chip">${FAC[f].pieces[ty][2]} ×${n}${mine&&ty!=='pawn'?` <button class="sm" title="Remove one${f!=me&&FAC[f].pieces[ty][0]!=='w'?' (+1 point)':''}" data-a='${J({t:'remove',c,f,ty})}'>−</button>`:''}</span>`).join('')}</div>`; }
    if(mine){
      if(movable(c)) h+=`<div class="tip">👣 To move: click a <b style="color:#7cc4ff">glowing</b> clearing, or drag from here to it.</div>`;
      const en=fs.filter(f=>f!=me); if(en.length&&movable(c)) h+=`<h4>Battle here</h4><div class="row">${en.map(f=>`<button class="dang" data-a='${J({t:'battle',c,def:f})}'>⚔ Attack ${FAC[f].short}</button>`).join('')}</div>`;
      if(me==4&&S.ruins[c]&&count(S,c,4)) h+=`<div style="margin-top:8px"><button data-a='${J({t:'search'})}'>🔦 Search ruins (uses torch, +1 point)</button></div>`;
      const placeable=Object.entries(P.supply).filter(([ty,n])=>n>0&&ty!=='home'&&ty!=='pawn');
      if(placeable.length) h+=`<h4>Place here</h4><div class="row">${placeable.map(([ty,n])=>`<button class="sm" data-a='${J({t:'place',c,ty})}' title="${n} left in your supply">+ ${FAC[me].pieces[ty][2]} <span class="mute">(${n})</span></button>`).join('')}</div>`;
    }
    h+=`</div>`;
  } else h+=`<div class="sec tip">👆 Click a clearing on the board to see what’s there${myTurn()?' and act there':''}.</div>`;

  h+=`<div class="sec" style="border-color:${FAC[me].color}"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${fname(me)}</h3>
    <span>${P.dom!=null?'<span class="chip">claim active</span>':`<b style="font-size:20px">${P.score}</b> points`} ${mine?`<button class="sm" data-a='${J({t:'score',n:-1})}' title="Take away 1 point">−</button><button class="sm" data-a='${J({t:'score',n:1})}' title="Add 1 point">+</button>`:''}</span></div>
    <div class="row" style="justify-content:space-between"><div class="look small">${FAC[me].look}</div><button class="sm" data-ui="rules" data-f="${me}">📜 My rules</button></div>`;
  if(P.dom!=null) h+=`<div style="margin:6px 0">${miniCard(P.dom)}${P.coalition?` teamed with ${FAC[P.coalition].short}`:''}</div>`;
  const ctrs=Object.entries(P.counters); if(ctrs.length) h+=`<div style="margin-top:6px">${ctrs.map(([k,v])=>`<div class="kv"><span class="mute">${COUNTER_NAMES[k]}</span><span><button class="sm" data-a='${J({t:'ctr',k,d:-1})}'>−</button> <b>${k==='target'?SUITS[v]?.n||v:v}</b> <button class="sm" data-a='${J({t:'ctr',k,d:1})}'>+</button></span></div>`).join('')}</div>`;
  if(me==2){ const L=LEADERS[P.leader]; h+=`<div class="kv"><span class="mute">${L.n}</span><span class="small">${L.t}</span></div>${mine?`<button class="sm dang" data-a='${J({t:'collapse'})}'>The court collapses</button>`:''}`; }
  for(const [z,label] of Object.entries(FAC[me].zones)){ const cards=P.zones[z];
    h+=`<h4>${label} (${cards.length})</h4><div>${cards.map(id=>miniCard(id,`data-ui="zc" data-z="${z}" data-id="${id}"`)).join('')||'<span class="mute small">empty</span>'}</div>`;
    if(ui.zoneCard&&ui.zoneCard.z===z&&cards.includes(ui.zoneCard.id)&&CARDS[ui.zoneCard.id].type!=='fixed') h+=`<div class="row" style="margin-top:4px"><button class="sm" data-a='${J({t:'fromZone',zone:z,card:ui.zoneCard.id,dest:'hand'})}'>→ Hand</button><button class="sm" data-a='${J({t:'fromZone',zone:z,card:ui.zoneCard.id,dest:'discard'})}'>Spend / discard</button></div>`; }
  if(me==4){
    h+=`<h4>Items <span class="mute" style="text-transform:none">(click: ready → used → broken)</span></h4><div>${P.items.map((x,i)=>`<span class="chip item-${x.s}" data-a='${J({t:'itemCycle',i})}'>${x.k}</span>`).join('')}</div>
    <div class="mute small" style="margin-top:4px">${CHARS[P.char].n} · torch: ${CHARS[P.char].t}</div>
    <h4>Errands (done: ${[1,2,3].map(k=>SUITS[k].i+P.qdone[k]).join(' ')})</h4>${P.quests.map(q=>{const [qs,a,b]=QUESTS[q];return `<div class="kv"><span><span style="color:${SUITS[qs].c}">${SUITS[qs].i}</span> ${a} + ${b}</span>${mine?`<button class="sm" data-a='${J({t:'quest',q})}'>Complete</button>`:''}</div>`}).join('')}`;
  }
  if(P.crafted.length) h+=`<div class="mute small" style="margin-top:8px">Crafted items: ${P.crafted.join(', ')}</div>`;
  h+=`</div>`;
  if(G.local) h+=renderCheats(me);
  h+=`<div class="sec"><h4>Players <span class="mute" style="text-transform:none">— click one for its rules${ui.card!=null?'':''}</span></h4>${S.order.map(f=>{const Q=S.P[f];return `<div class="pl clickable ${f==S.order[S.turn]?'cur':''}" data-ui="rules" data-f="${f}" ${f!=me?`data-drop='${J({icon:'🎁',a:{t:'give',to:f}})}'`:''} title="Show ${FAC[f].name} rules">${fdot(f)}<span class="nm"><b>${FAC[f].short}</b> ${esc(Q.name)}${f==me?' (you)':''}</span><span class="mute" title="${Q.hand.length} cards in hand">🂠 ${Q.hand.length}</span><b title="points">${Q.dom!=null?'★':Q.score}</b></div>
    ${f==6&&f!=me?`<div class="indent">${Q.hand.map(id=>miniCard(id)).join('')}</div>`:''}
    ${Q.zones.perm.length&&f!=me?`<div class="indent">${Q.zones.perm.map(id=>miniCard(id)).join('')}</div>`:''}`}).join('')}</div>`;
  h+=`<div class="sec"><h4>Item supply</h4><div>${Object.entries(S.items).map(([k,n])=>`<span class="chip" style="${n?'':'opacity:.4'}">${k} ×${n}</span>`).join('')}</div>
   <h4>Deck ${S.deck.length} · Discard ${S.discard.length}</h4>
   ${S.discard.length?`<div style="max-height:84px;overflow:auto">${S.discard.slice().reverse().map(id=>miniCard(id)).join('')}</div>`:''}
   ${S.domPool.length?`<h4>Claims beside the map</h4><div>${S.domPool.map(id=>miniCard(id)).join('')}</div>`:''}</div>`;
  h+=`<div class="sec"><h4>Log</h4><div class="log">${S.log.slice().reverse().map(m=>`<div>${esc(m)}</div>`).join('')}</div></div>`;
  return h;
}
function renderCheats(me){
  const c=ui.sel, cheat=o=>J({t:'cheat',f:me,...o});
  return `<div class="sec cheat"><h4>🧪 Test tools (${FAC[me].short})</h4>
   <div class="row"><select data-ui="cheatcard"><option value="">Give me a card…</option>${CARDS.slice(0,DECK_SIZE).map(x=>`<option value="${x.id}">${SUITS[x.s].i} ${SUITS[x.s].n} · ${esc(x.name)}</option>`).join('')}</select></div>
   <div class="row" style="margin-top:6px">
    <button class="sm" data-a='${cheat({k:'draw',n:3})}'>Draw 3</button>
    <button class="sm" data-a='${cheat({k:'score',n:5})}'>+5 pts</button><button class="sm" data-a='${cheat({k:'score',n:-5})}'>−5 pts</button>
    <button class="sm" data-a='${cheat({k:'refresh'})}'>Refresh crafting${me==4?' & items':''}</button>
    <button class="sm" data-a='${cheat({k:'turn'})}'>Make it my turn</button>
    <button class="sm" data-a='${cheat({k:'ruins'})}'>Reset ruins</button></div>
   ${me==4?`<div class="row" style="margin-top:6px">${['boots','torch','sword','hammer','crossbow','tea','coins','bag'].map(k=>`<button class="sm" data-a='${cheat({k:'item',item:k})}'>+${k}</button>`).join('')}</div>`:''}
   ${c?`<div class="row" style="margin-top:6px"><span class="mute small">Spawn in ${c}:</span>${Object.keys(FAC[me].pieces).filter(t=>t!=='pawn'&&t!=='home').map(ty=>`<button class="sm" data-a='${cheat({k:'piece',c,ty})}'>${FAC[me].pieces[ty][2]}</button>`).join('')}</div>`:'<div class="mute small" style="margin-top:6px">Select a clearing to spawn pieces there.</div>'}
   <div class="row" style="margin-top:6px"><button class="sm" data-ui="newtest">New test game</button><button class="sm" data-ui="leave">Exit</button></div></div>`;
}
function renderHand(me,mine){
  const S=G.S, P=S.P[me], c=ui.card!=null&&P.hand.includes(ui.card)?CARDS[ui.card]:null;
  const info=c?`<b>${esc(c.name)}</b><div class="small">${esc(c.text||'')}</div><div class="mute small">${c.cost?'Craft cost: '+costText(c.cost):'Cannot be crafted'}</div>
     <div class="row">${targets(c.id).map(t=>`<button class="sm" ${t.why?'disabled':''} title="${esc(t.why||'')}" data-ui="cardact" data-x='${J(t)}'>${t.icon} ${esc(t.label)}</button>`).join('')}</div>`
    :`<h4 style="margin-top:0">Your hand</h4><div class="${P.hand.length>5?'warn':''}">${P.hand.length} card${P.hand.length==1?'':'s'} <span class="mute">· keep 5 or fewer at the end of your turn</span></div>
      <div class="tip small">✋ <b>Drag</b> a card onto a target to use it. <b>Tap</b> a card to read it.</div>`;
  return `<div class="cardact">${info}</div>`+P.hand.map(id=>cardHTML(id,ui.card==id)).join('');
}
function renderAsk(){
  const a=ui.ask; if(!a) return '';
  const me=meNow(), nm=FAC[me].pieces.warrior?.[2]||'piece', nums=[...Array(Math.min(a.max,9)).keys()].map(i=>i+1);
  const x=Math.min(a.x,innerWidth-300), y=Math.max(60,a.y-140);
  return `<div class="askpop glass" style="left:${x}px;top:${y}px"><div class="row" style="justify-content:space-between"><b>Move how many ${nm}s?</b><button class="sm" data-ui="askx">✕</button></div>
   <div class="mute small">Clearing ${a.from} → ${a.to}</div>
   <div class="row" style="margin-top:8px">${nums.map(n=>`<button class="num" data-ui="go" data-n="${n}">${n}</button>`).join('')}${a.max>9?`<button class="num" data-ui="go" data-n="${a.max}">All ${a.max}</button>`:`<button class="num pri" data-ui="go" data-n="${a.max}">All</button>`}</div></div>`;
}
function renderModal(me){
  const b=G.S.battle; if(!b) return '';
  const P=G.S.P[me], who=b.stage==='ambush'?b.def:b.att, title=`⚔ ${fname(b.att)} attacks ${fname(b.def)} in clearing ${b.c}`;
  if(who!=me) return `<div class="modal passive"><div class="box"><h3>${title}</h3><p class="mute">Waiting for ${fname(who)} to decide on an ambush…</p></div></div>`;
  const amb=P.hand.filter(id=>CARDS[id].type==='ambush'&&(CARDS[id].s==4||CARDS[id].s==CL[b.c].s)), t=b.stage;
  return `<div class="modal"><div class="box"><h3>${title}</h3>
   <p>${t==='ambush'?'Play an ambush card? The attacker takes 2 hits unless they cancel it.':'You were ambushed! Cancel it with a matching ambush, or take 2 hits.'}</p>
   ${amb.length?'':`<p class="mute small">You have no ambush card that works here.</p>`}
   <div class="row">${amb.map(id=>`<button class="pri" data-a='${J({t,card:id})}'>Play ${SUITS[CARDS[id].s].i} Ambush</button>`).join('')}
   <button data-a='${J({t,card:null})}'>${t==='ambush'?'No ambush — roll the dice':'Take 2 hits'}</button></div></div></div>`;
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
  const t=JSON.parse(tgt.dataset.drop); if(t.a.t==='give') t.a.card=d.id;
  cardAct(t.a,t.why);
});
function beginDrag(){
  drag.on=true; document.body.classList.add('dragging');
  const g=drag.el.cloneNode(true); g.classList.add('ghost'); document.body.appendChild(g); drag.ghost=g; drag.el.classList.add('lifted');
  const dock=document.createElement('div'); dock.id='dock';
  dock.innerHTML=`<div class="dockt">Drop the card on what you want to do${G.S.order.length>1?' — or on a player to give it':''}</div><div class="row">`+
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
  else if(u==='zc'){ const id=+el.dataset.id; ui.zoneCard=ui.zoneCard?.id==id?null:{z:el.dataset.z,id}; render(); }
  else if(u==='cardact'){ const t=JSON.parse(el.dataset.x); cardAct(t.a,t.why); }
  else if(u==='gmin'){ ui.guideMin=!ui.guideMin; render(); }
  else if(u==='askx'){ ui.ask=null; render(); }
  else if(u==='go'){ const a=ui.ask; ui.ask=null; act({t:'move',c:a.from,to:a.to,n:+el.dataset.n}); ui.sel=a.to; render(); }
});
document.addEventListener('change',e=>{
  const d=e.target.dataset;
  if(d.ui==='cheatcard'&&e.target.value) act({t:'cheat',f:facOf(G.S,G.token),k:'card',card:+e.target.value});
});
document.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.id==='code') $('[data-ui=join]').click(); if(e.key==='Escape'){ ui.ask=null; ui.sel=null; ui.rules=null; ui.help=false; render(); } });
window.addEventListener('resize',()=>render());
window.addEventListener('hashchange',()=>{ if(location.hash.slice(1).toUpperCase()!==G.room) location.reload(); });
