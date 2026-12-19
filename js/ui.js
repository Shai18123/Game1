// HTML screens and HUD around the 3D board.
import {SUITS,CARDS,DECK_SIZE,QUESTS,LEADERS,CHARS,CL,CORNERS,FAC,HINTS,COUNTER_NAMES,nbrs} from './data.js?v=2';
import {ruler,freeSlots,homeOf,count,facOf,fname} from './rules.js?v=2';
import {G,act,seated,relaysUp,createRoom,joinRoom,startTest,testAs} from './net.js?v=2';
import {updateBoard,setInsets} from './board3d.js?v=2';

const $=q=>document.querySelector(q);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const J=o=>esc(JSON.stringify(o));
const fdot=f=>`<span class="dot" style="background:${FAC[f].color}"></span>`;
const ui={sel:null,card:null,moveN:1,moving:false,zoneCard:null,follow:true,testFacs:[1,2,3,4]};

G.setNet=()=>{ $('#net').textContent=G.local?'local test table':`relays ${relaysUp()}/3`; };
G.setErr=(code,msg)=>{ $('#err').textContent=code?`${code} · ${msg}`:''; };
let toastT; G.toast=m=>{ const t=$('#toast'); t.textContent=m; t.style.display='block'; clearTimeout(toastT); toastT=setTimeout(()=>t.style.display='none',3500); };
G.onChange=()=>{
  // test table: act as whoever has to decide next
  const S=G.S; if(G.local&&ui.follow&&S?.phase==='play'){ const b=S.battle; G.token='test-'+(b?(b.stage==='ambush'?b.def:b.att):S.order[S.turn]); }
  render();
};
export const onBoardClick=c=>{
  if(!G.S||G.S.phase==='lobby') return;
  if(ui.moving&&ui.sel&&c!=ui.sel){ act({t:'move',c:ui.sel,to:c,n:ui.moveN}); ui.moving=false; ui.sel=c; }
  else { ui.sel=ui.sel==c?null:c; ui.moving=false; ui.moveN=1; }
  render();
};

export function render(){
  $('#roominfo').innerHTML=G.room&&!G.local?`Room <b class="acc">${esc(G.room)}</b>${G.isHost?' · host':''}`:G.local?'<b class="acc">Test table</b>':'';
  G.setNet();
  const app=$('#app'), S=G.S;
  const inGame=S&&S.phase!=='lobby'&&(G.local||seated());
  document.body.classList.toggle('ingame',!!inGame);
  if(inGame) setInsets(innerWidth<900?0:64, innerWidth<900?0:390, 104, 196); else setInsets(0,0,52,0);
  const me=inGame?facOf(S,G.token):0;
  const reach=new Set(); if(inGame&&ui.moving&&ui.sel) nbrs(ui.sel,me==6&&me!=4).forEach(n=>reach.add(n));
  updateBoard(inGame?S:null,inGame?ui.sel:null,reach);
  if(G.verBad){ app.innerHTML=`<div class="center"><div class="box"><h2>Version mismatch</h2><p>This page is out of date. Please reload the page.</p><button class="pri" onclick="location.reload()">Reload</button></div></div>`; return; }
  if(!G.room||!S||(!G.local&&!seated())){ app.innerHTML=renderHome(); return; }
  if(S.phase==='lobby'){ app.innerHTML=renderLobby(); return; }
  app.innerHTML=renderGame(me);
}

function renderHome(){
  const waiting=G.room&&!G.local&&!seated();
  return `<div class="center"><div class="box hero">
  <h1>Clearings</h1><p class="mute">A woodland war for 2–6 players.</p>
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
     <b>${FAC[f].name}</b><div class="look">${FAC[f].look}</div><div class="mute" style="font-size:12px">${FAC[f].desc}</div>${by?`<div style="font-size:12px;margin-top:4px">▸ ${esc(by.name)}</div>`:''}</div>`}).join('')}
   </div>
   ${me.fac==2?`<div class="row" style="margin-top:12px"><span>Ruler:</span>${LEADERS.map((L,i)=>`<button class="sm ${(me.opt.leader??3)==i?'pri':''}" title="${esc(L.t)}" data-a='${J({t:'opt',k:'leader',v:i})}'>${L.n}</button>`).join('')}</div>`:''}
   ${me.fac==4?`<div class="row" style="margin-top:12px"><span>Character:</span>${CHARS.map((C,i)=>`<button class="sm ${(me.opt.char??0)==i?'pri':''}" title="${esc(C.items.join(', ')+' — '+C.t)}" data-a='${J({t:'opt',k:'char',v:i})}'>${C.n}</button>`).join('')}</div>`:''}
  </div>
  <div class="box"><p class="mute" style="margin-top:0">Needs the ${FAC[1].short}, ${FAC[2].short} or ${FAC[5].short} · ${FAC[3].name} needs 3+ players · ${FAC[4].name} needs 4+ players. Seating & first player are random.</p>
  ${G.token===S.host?`<button class="pri" data-a='${J({t:'start'})}'>Start game</button>`:'<span class="mute">Waiting for the host to start…</span>'}</div></div>`;
}

const costPips=cost=>(cost||[]).map(c=>c==='any'?`<span class="pip" style="background:#bbb">?</span>`:`<span class="pip" style="background:${SUITS[c].c}">${SUITS[c].i}</span>`).join('');
function cardHTML(id,sel,attr=''){ const c=CARDS[id], Su=SUITS[c.s];
  return `<div class="card ${sel?'sel':''}" style="--sc:${Su.c}" ${attr}><div class="cs">${Su.i} ${Su.n}${c.type==='perm'?' · lasting':c.type==='once'?' · one-time':''}</div><div class="cn">${esc(c.name)}</div><div class="ct">${esc(c.text||'')}</div><div class="cc">${c.cost?costPips(c.cost):'<span class="mute" style="font-size:11px">not craftable</span>'}</div></div>`; }
const miniCard=(id,attr='')=>{ const c=CARDS[id]; return `<span class="mini" style="--sc:${SUITS[c.s].c}" ${attr} title="${esc(c.text||'')}">${SUITS[c.s].i} ${esc(c.name)}</span>`; };

function renderGame(me){
  const S=G.S, cur=S.order[S.turn], mine=me==cur&&S.phase==='play';
  let track=''; for(let n=30;n>=0;n--){ const here=Object.keys(S.P).filter(f=>S.P[f].score==n&&S.P[f].dom==null);
    track+=`<div class="tc ${n==30?'win':''}"><b>${n}</b>${here.map(f=>fdot(f)).join('')}</div>`; }
  const bar=S.phase==='over'?`<b>🏆 ${S.winners.map(f=>fname(f)+' ('+esc(S.P[f].name)+')').join(' & ')} win${S.winners.length>1?'':'s'}!</b><span class="hint"></span>`:
   `${fdot(cur)}<b>${fname(cur)}</b><span class="mute">${esc(S.P[cur].name)}</span><span class="chip">Phase ${S.step} · ${['Dawn','Day','Dusk'][S.step-1]}</span>
    <span class="hint">${mine?HINTS[cur][S.step-1]:'Waiting for '+esc(S.P[cur].name)+'…'}</span>
    ${mine?`<button data-a='${J({t:'draw'})}'>Draw card</button><button class="pri" data-a='${J({t:'next'})}'>${S.step<3?'Next phase →':'End turn'}</button>`:''}`;
  return `<div id="turnbar" class="glass">${bar}</div>
   ${G.local?`<div id="asbar" class="glass"><span class="mute">Playing as</span>${S.order.map(f=>`<button class="sm ${f==me?'pri':''}" data-ui="as" data-f="${f}">${fdot(f)} ${FAC[f].short}</button>`).join('')}
     <label class="chk"><input type="checkbox" data-ui="follow" ${ui.follow?'checked':''}> follow turn</label></div>`:''}
   <div id="track" class="glass">${track}</div>
   <div id="side" class="glass">${renderSide(me,mine)}</div>
   <div id="handbar" class="glass">${renderHand(me,mine)}</div>
   <div id="hint3d">Drag to rotate · right-drag to pan · scroll to zoom · click a clearing</div>
   ${renderModal(me)}`;
}
function renderSide(me,mine){
  const S=G.S, P=S.P[me];
  let h='';
  if(ui.sel){ const c=ui.sel, r=ruler(S,c), fs=[...new Set(S.map[c].map(p=>p.f))], su=SUITS[CL[c].s];
    h+=`<div class="sec"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Clearing ${c} <span style="color:${su.c}">${su.i} ${su.n}</span></h3><button class="sm" data-ui="desel">✕</button></div>
    <div class="mute small" style="margin:4px 0 8px">Ruled by ${r?fname(r):'nobody'} · slots ${CL[c].slots}${S.ruins[c]?' (1 ruins)':''} · free ${freeSlots(S,c)}${homeOf(S)==c?' · keep':''}${CORNERS.flat().includes(c)?' · corner':''}</div>`;
    for(const f of fs){ const types={}; S.map[c].filter(p=>p.f==f).forEach(p=>types[p.ty]=(types[p.ty]||0)+1);
      h+=`<div class="row" style="margin-bottom:4px">${fdot(f)}<b class="small">${FAC[f].short}</b>${Object.entries(types).map(([ty,n])=>`<span class="chip">${FAC[f].pieces[ty][2]} ×${n}${mine&&ty!=='pawn'?` <button class="sm" title="Remove one${f!=me&&FAC[f].pieces[ty][0]!=='w'?' (+1 pt)':''}" data-a='${J({t:'remove',c,f,ty})}'>−</button>`:''}</span>`).join('')}</div>`; }
    if(mine){
      h+=`<h4>Place from your supply</h4><div class="row">${Object.entries(P.supply).filter(([ty,n])=>n>0&&ty!=='home'&&ty!=='pawn').map(([ty,n])=>`<button class="sm" data-a='${J({t:'place',c,ty})}'>+ ${FAC[me].pieces[ty][2]} (${n})</button>`).join('')||'<span class="mute">—</span>'}</div>`;
      const myW=me==4?count(S,c,4):count(S,c,me,p=>p.k==='w');
      if(myW){ h+=`<h4>Move</h4><div class="row">${me!=4?`<button class="sm" data-ui="mn-">−</button><b>${Math.min(ui.moveN,myW)}</b><button class="sm" data-ui="mn+">+</button><span class="mute">of ${myW}</span>`:'<span class="mute">uses boots</span>'}
        <button class="sm ${ui.moving?'pri':''}" data-ui="moving">${ui.moving?'Click a glowing clearing…':'Pick destination'}</button></div>`;
        const en=fs.filter(f=>f!=me); if(en.length) h+=`<h4>Battle</h4><div class="row">${en.map(f=>`<button class="sm dang" data-a='${J({t:'battle',c,def:f})}'>⚔ Attack ${FAC[f].short}</button>`).join('')}</div>`; }
      if(me==4&&S.ruins[c]&&count(S,c,4)) h+=`<div style="margin-top:8px"><button class="sm" data-a='${J({t:'search'})}'>🔦 Search ruins (torch, +1)</button></div>`;
    }
    h+=`</div>`;
  } else h+=`<div class="sec mute small">Click a clearing on the board to see its pieces and act there.</div>`;

  h+=`<div class="sec" style="border-left:4px solid ${FAC[me].color}"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${fname(me)}</h3>
    <span>${P.dom!=null?'<span class="chip">claim active</span>':`<b style="font-size:18px">${P.score}</b> pts`} ${mine?`<button class="sm" data-a='${J({t:'score',n:-1})}'>−</button><button class="sm" data-a='${J({t:'score',n:1})}'>+</button>`:''}</span></div>
    <div class="look small">${FAC[me].look}</div>`;
  if(P.dom!=null) h+=`<div style="margin:6px 0">${miniCard(P.dom)}${P.coalition?` teamed with ${FAC[P.coalition].short}`:''}</div>`;
  const ctrs=Object.entries(P.counters); if(ctrs.length) h+=`<div style="margin-top:6px">${ctrs.map(([k,v])=>`<div class="kv"><span class="mute">${COUNTER_NAMES[k]}</span><span><button class="sm" data-a='${J({t:'ctr',k,d:-1})}'>−</button> <b>${k==='target'?SUITS[v]?.n||v:v}</b> <button class="sm" data-a='${J({t:'ctr',k,d:1})}'>+</button></span></div>`).join('')}</div>`;
  if(me==2){ const L=LEADERS[P.leader]; h+=`<div class="kv"><span class="mute">${L.n}</span><span class="small">${L.t}</span></div>${mine?`<button class="sm dang" data-a='${J({t:'collapse'})}'>The court collapses</button>`:''}`; }
  if(me==1&&mine) h+=`<div class="row" style="margin-top:6px"><button class="sm" data-a='${J({t:'woodAll'})}'>Timber at every sawmill</button><button class="sm" data-a='${J({t:'recruitAll'})}'>Recruit at every barracks</button></div>`;
  for(const [z,label] of Object.entries(FAC[me].zones)){ const cards=P.zones[z];
    h+=`<h4>${label} (${cards.length})</h4><div>${cards.map(id=>miniCard(id,`data-ui="zc" data-z="${z}" data-id="${id}"`)).join('')||'<span class="mute small">empty</span>'}</div>`;
    if(ui.zoneCard&&ui.zoneCard.z===z&&cards.includes(ui.zoneCard.id)&&CARDS[ui.zoneCard.id].type!=='fixed') h+=`<div class="row" style="margin-top:4px"><button class="sm" data-a='${J({t:'fromZone',zone:z,card:ui.zoneCard.id,dest:'hand'})}'>→ Hand</button><button class="sm" data-a='${J({t:'fromZone',zone:z,card:ui.zoneCard.id,dest:'discard'})}'>Spend / discard</button></div>`; }
  if(me==4){
    h+=`<h4>Items <span class="mute" style="text-transform:none">(click: up → down → damaged)</span></h4><div>${P.items.map((x,i)=>`<span class="chip item-${x.s}" data-a='${J({t:'itemCycle',i})}'>${x.k}</span>`).join('')}</div>
    <div class="mute small" style="margin-top:4px">${CHARS[P.char].n} · torch: ${CHARS[P.char].t}</div>
    <h4>Errands (done: ${[1,2,3].map(k=>SUITS[k].i+P.qdone[k]).join(' ')})</h4>${P.quests.map(q=>{const [qs,a,b]=QUESTS[q];return `<div class="kv"><span><span style="color:${SUITS[qs].c}">${SUITS[qs].i}</span> ${a} + ${b}</span>${mine?`<button class="sm" data-a='${J({t:'quest',q})}'>Complete</button>`:''}</div>`}).join('')}`;
  }
  if(P.crafted.length) h+=`<div class="mute small" style="margin-top:8px">Crafted: ${P.crafted.join(', ')}</div>`;
  h+=`</div>`;
  if(G.local) h+=renderCheats(me);
  h+=`<div class="sec"><h4>Players</h4>${S.order.map(f=>{const Q=S.P[f];return `<div class="pl ${f==S.order[S.turn]?'cur':''}">${fdot(f)}<span class="nm"><b>${FAC[f].short}</b> ${esc(Q.name)}${f==me?' (you)':''}</span><span class="mute">🂠 ${Q.hand.length}</span><b>${Q.dom!=null?'★':Q.score}</b></div>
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
  const S=G.S, c=ui.sel, cheat=o=>J({t:'cheat',f:me,...o});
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
  let h=`<div class="cardact">${c?`<b>${esc(c.name)}</b>
    ${c.cost&&mine?`<button class="pri sm" data-a='${J({t:'craft',card:c.id})}'>Craft${c.type==='item'?` (+${me==2&&P.leader!=2?1:c.pts})`:''}</button>`:''}
    ${c.type==='dom'&&mine?`<button class="sm" data-a='${J({t:'activateDom',card:c.id})}'>Declare claim</button>`:''}
    ${Object.entries(FAC[me].zones).filter(([z])=>z!=='perm').map(([z,l])=>`<button class="sm" data-a='${J({t:'toZone',zone:z,card:c.id})}'>→ ${l}</button>`).join('')}
    ${S.domPool.length&&mine?S.domPool.map(d=>`<button class="sm" data-a='${J({t:'takeDom',dom:d,pay:c.id})}'>Spend to take ${esc(CARDS[d].name)}</button>`).join(''):''}
    <button class="sm" data-a='${J({t:'discard',card:c.id})}'>Spend / discard</button>
    <select data-ui="give" data-id="${c.id}"><option value="">Give to…</option>${S.order.filter(f=>f!=me).map(f=>`<option value="${f}">${FAC[f].short} · ${esc(S.P[f].name)}</option>`).join('')}</select>`
    :`<h4>Your hand (${P.hand.length}${P.hand.length>5?' — over limit':''}/5)</h4><span class="mute small">Select a card to craft, play or discard.</span>`}</div>`;
  return h+P.hand.map(id=>cardHTML(id,ui.card==id,`data-ui="card" data-id="${id}"`)).join('');
}
function renderModal(me){
  const b=G.S.battle; if(!b) return '';
  const P=G.S.P[me], who=b.stage==='ambush'?b.def:b.att, title=`⚔ ${fname(b.att)} attacks ${fname(b.def)} in clearing ${b.c}`;
  if(who!=me) return `<div class="modal passive"><div class="box"><h3>${title}</h3><p class="mute">Waiting for ${fname(who)} to decide on an ambush…</p></div></div>`;
  const amb=P.hand.filter(id=>CARDS[id].type==='ambush'&&(CARDS[id].s==4||CARDS[id].s==CL[b.c].s)), t=b.stage;
  return `<div class="modal"><div class="box"><h3>${title}</h3>
   <p>${t==='ambush'?'Play an ambush card? The attacker takes 2 hits unless they cancel it.':'You were ambushed! Cancel it with a matching ambush, or take 2 hits.'}</p>
   <div class="row">${amb.map(id=>`<button class="pri" data-a='${J({t,card:id})}'>Play ${SUITS[CARDS[id].s].i} Ambush</button>`).join('')}
   <button data-a='${J({t,card:null})}'>${t==='ambush'?'No ambush':'Take 2 hits'}</button></div></div></div>`;
}

const saveName=()=>{ G.myName=($('#nm')?.value.trim()||'Player').slice(0,20); localStorage.setItem('clr-name',G.myName); };
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-a],[data-ui]'); if(!el) return;
  if(el.dataset.a){ act(JSON.parse(el.dataset.a)); return; }
  const u=el.dataset.ui;
  if(u==='create'){ saveName(); createRoom(); }
  else if(u==='join'){ saveName(); joinRoom($('#code').value); }
  else if(u==='test'||u==='newtest'){ if(!ui.testFacs.length) return G.toast('Pick at least one faction'); ui.sel=null; startTest(ui.testFacs.slice().sort()); }
  else if(u==='tf'){ const f=+el.dataset.f; ui.testFacs=el.checked?[...ui.testFacs,f]:ui.testFacs.filter(x=>x!=f); }
  else if(u==='leave'){ location.hash=''; location.reload(); }
  else if(u==='copy'){ navigator.clipboard?.writeText(location.href); G.toast('Link copied'); }
  else if(u==='as'){ ui.follow=false; testAs(+el.dataset.f); }
  else if(u==='follow'){ ui.follow=el.checked; G.onChange(); }
  else if(u==='desel'){ ui.sel=null; ui.moving=false; render(); }
  else if(u==='mn+'){ ui.moveN++; render(); } else if(u==='mn-'){ ui.moveN=Math.max(1,ui.moveN-1); render(); }
  else if(u==='moving'){ ui.moving=!ui.moving; render(); }
  else if(u==='card'){ const id=+el.dataset.id; ui.card=ui.card==id?null:id; render(); }
  else if(u==='zc'){ const id=+el.dataset.id; ui.zoneCard=ui.zoneCard?.id==id?null:{z:el.dataset.z,id}; render(); }
});
document.addEventListener('change',e=>{
  const d=e.target.dataset;
  if(d.ui==='give'&&e.target.value) act({t:'give',card:+d.id,to:+e.target.value});
  if(d.ui==='cheatcard'&&e.target.value) act({t:'cheat',f:facOf(G.S,G.token),k:'card',card:+e.target.value});
});
document.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.id==='code') $('[data-ui=join]').click(); if(e.key==='Escape'){ ui.moving=false; ui.sel=null; render(); } });
window.addEventListener('resize',()=>render());
window.addEventListener('hashchange',()=>{ if(location.hash.slice(1).toUpperCase()!==G.room) location.reload(); });
