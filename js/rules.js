// Game rules. Runs on the host only; guests just send actions.
import {NET_VERSION,SUITS,CARDS,DECK_SIZE,QUESTS,ITEM_SUPPLY,LEADERS,CHARS,CL,PATHS,RIVER,RUIN_CLEARINGS,CORNERS,FAC,has,nbrs} from './data.js?v=8';

export const DIE_MAX = 3; // shortcut: rules don't say die faces; 0–3 dice assumed, change here if different
export const fname = f => FAC[f].name;
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};

function log(s,m){s.log.push(m);if(s.log.length>80)s.log.shift()}
export function count(s,c,f,pred=()=>true){return s.map[c].filter(p=>p.f==f&&pred(p)).length}
export function ruler(s,c){
  if(s.map[c].some(p=>p.f==5&&p.k==='b')) return 5;
  const cnt={};
  for(const p of s.map[c]) if(p.k==='w'||p.k==='b') cnt[p.f]=(cnt[p.f]||0)+1;
  let best=0,who=[];
  for(const f in cnt){if(cnt[f]>best){best=cnt[f];who=[+f]}else if(cnt[f]===best)who.push(+f)}
  if(!best) return 0;
  if(who.length===1) return who[0];
  return who.includes(2)?2:0;
}
export const freeSlots=(s,c)=>CL[c].slots-(s.ruins[c]?1:0)-s.map[c].filter(p=>p.k==='b').length;
export const homeOf=s=>{for(let c=1;c<=12;c++) if(s.map[c].some(p=>p.ty==='home')) return c; return 0};
export const pawnAt=s=>{for(let c=1;c<=12;c++) if(s.map[c].some(p=>p.k==='p')) return c; return 0};

function addScore(s,f,n){
  const P=s.P[f]; if(!P||P.dom!=null) return;
  P.score=Math.max(0,P.score+n);
  if(P.score>=30) win(s,f,'reached 30 points');
}
function win(s,f,why){
  if(s.phase==='over') return;
  s.phase='over'; s.winners=[f];
  for(const g in s.P) if(s.P[g].coalition==f) s.winners.push(+g);
  log(s,`🏆 ${fname(f)} wins — ${why}`);
}
function draw(s,f,n=1,zone){
  for(let i=0;i<n;i++){
    if(!s.deck.length){ if(!s.discard.length) return; s.deck=shuffle(s.discard); s.discard=[]; log(s,'Deck reshuffled'); }
    const id=s.deck.pop(); (zone||s.P[f].hand).push(id);
  }
}
function discard(s,id){ if(CARDS[id].type==='dom') s.domPool.push(id); else if(CARDS[id].type!=='fixed') s.discard.push(id); }
function place(s,f,c,ty){
  const P=s.P[f], def=FAC[f].pieces[ty];
  if(!def) throw 'Unknown piece';
  if(!(P.supply[ty]>0)) throw 'None left in supply';
  const h=homeOf(s); if(h==c&&f!=1) throw `Only the ${FAC[1].name} can place pieces in its keep clearing`;
  if(def[0]==='b'&&freeSlots(s,c)<1) throw 'No empty building slot';
  if(/\d$/.test(ty)&&+ty.slice(-1)!==CL[c].s) throw 'Must match the clearing suit';
  P.supply[ty]--; s.map[c].push({f,ty,k:def[0]});
}
function removeAt(s,c,i,by,inBattle,defending){
  const p=s.map[c].splice(i,1)[0], V=s.P[p.f];
  if(p.ty!=='home') V.supply[p.ty]++;
  if(by&&by!=p.f&&(p.k==='b'||p.k==='t')) addScore(s,by,1+(inBattle&&by==2&&s.P[2].leader==1?1:0));
  if(p.f==5&&p.k==='w'&&defending) V.counters.zealots++;
  if(p.f==5&&p.k==='b'&&V.hand.length){ discard(s,V.hand.splice(Math.random()*V.hand.length|0,1)[0]); log(s,`${fname(5)} lost a shrine: discarded a random card`); }
  if(p.f==3&&p.k==='b'){ const su=+p.ty.slice(-1); V.zones.sup=V.zones.sup.filter(id=>{const k=CARDS[id].s==su||CARDS[id].s==4; if(k)discard(s,id); return !k}); V.counters.officers-=Math.ceil(V.counters.officers/2); log(s,`${fname(3)} lost a hideout: ${SUITS[su].n} backers discarded, captains halved`); }
  if(p.f==6&&p.k==='b'){ V.counters.money=Math.floor(V.counters.money/2); log(s,`${fname(6)} lost a dock: pearls halved`); }
  return p;
}
function hit(s,c,v,n,by,defending){
  if(n<=0) return 0;
  if(v==4){ const ok=s.P[4].items.filter(x=>x.s!=='dmg'); let d=0; for(;d<n&&d<ok.length;d++) ok[d].s='dmg'; return d; }
  let done=0;
  for(const k of ['w','b','t']) while(done<n){ const i=s.map[c].findIndex(p=>p.f==v&&p.k===k); if(i<0)break; removeAt(s,c,i,by,true,defending); done++; }
  return done;
}
export const swordsUp=s=>s.P[4].items.filter(x=>x.k==='sword'&&x.s!=='dmg').length;
function flipItem(P,k,n=1){ for(let i=0;i<n;i++){ const x=P.items.find(x=>x.k===k&&x.s==='up'); if(!x) throw `Need a face-up ${k}`; x.s='down'; } }

export function craftAvail(s,f){
  const a={1:0,2:0,3:0}, P=s.P[f];
  if(f==4){ const c=pawnAt(s); if(c) a[CL[c].s]=P.items.filter(x=>x.k==='hammer'&&x.s==='up').length; return a; }
  for(let c=1;c<=12;c++) for(const p of s.map[c]) if(p.f==f&&FAC[f].craft.includes(p.ty)) a[CL[c].s]++;
  for(const k in a) a[k]-=P.used[k]; return a;
}
export function matchCost(avail,cost){
  const use={1:0,2:0,3:0}, left={...avail};
  for(const c of cost) if(c!=='any'){ if(left[c]<1) return null; left[c]--; use[c]++; }
  for(const c of cost) if(c==='any'){ const k=[1,2,3].sort((a,b)=>left[b]-left[a])[0]; if(left[k]<1) return null; left[k]--; use[k]++; }
  return use;
}
function domCheck(s,f){
  const P=s.P[f]; if(P.dom==null) return;
  const su=CARDS[P.dom].s;
  const ok = su==4 ? CORNERS.some(([a,b])=>ruler(s,a)==f&&ruler(s,b)==f)
                   : [1,2,3,4,5,6,7,8,9,10,11,12].filter(c=>CL[c].s==su&&ruler(s,c)==f).length>=3;
  if(ok) win(s,f,'claim fulfilled');
}

export function newState(host){ return {ver:NET_VERSION,seq:0,phase:'lobby',host,seats:[],log:[]}; }
export function startGame(s,opts={}){
  const facs=s.seats.map(x=>x.fac), n=facs.length;
  if(!opts.test){
    if(n<2) throw 'Need at least 2 players';
    if(facs.some(f=>!f)) throw 'Everyone must pick a faction';
    if(!facs.some(f=>f==1||f==2||f==5)) throw `Every game needs the ${FAC[1].short}, ${FAC[2].short} or ${FAC[5].short}`;
    if(n<4&&facs.includes(4)) throw `${FAC[4].name} needs 4+ players`;
    if(n<3&&facs.includes(3)) throw `${FAC[3].name} needs 3+ players`;
  }
  s.test=!!opts.test;
  s.deck=shuffle([...Array(DECK_SIZE).keys()]); s.discard=[]; s.domPool=[];
  s.map={}; for(let c=1;c<=12;c++) s.map[c]=[];
  s.items={...ITEM_SUPPLY};
  const ri=shuffle(['bag','boots','hammer','sword']); s.ruins={}; RUIN_CLEARINGS.forEach((c,i)=>s.ruins[c]=ri[i]);
  s.questDeck=shuffle([...QUESTS.keys()]);
  s.P={};
  for(const seat of s.seats){
    const f=seat.fac, D=FAC[f], P={name:seat.name,token:seat.token,hand:[],zones:{},score:0,supply:{},counters:{...D.counters},used:{1:0,2:0,3:0},crafted:[],dom:null};
    for(const z in D.zones) P.zones[z]=[];
    for(const ty in D.pieces) P.supply[ty]=D.pieces[ty][1];
    s.P[f]=P; draw(s,f,3);
  }
  const F=f=>s.P[f];
  if(F(1)){ place(s,1,1,'home'); for(let c=1;c<12;c++) place(s,1,c,'warrior'); place(s,1,1,'mill'); place(s,1,2,'shop'); place(s,1,5,'post'); }
  if(F(2)){ const seat=s.seats.find(x=>x.fac==2); F(2).leader=seat.opt?.leader??3; F(2).usedLeaders=[F(2).leader];
    place(s,2,12,'nest'); for(let i=0;i<6;i++) place(s,2,12,'warrior');
    LEADERS[F(2).leader].cols.forEach((col,i)=>F(2).zones[col].push(DECK_SIZE+i)); }
  if(F(3)) draw(s,3,3,F(3).zones.sup);
  if(F(4)){ const ch=s.seats.find(x=>x.fac==4).opt?.char??0; F(4).char=ch; F(4).items=CHARS[ch].items.map(k=>({k,s:'up'}));
    place(s,4,6,'pawn'); F(4).quests=s.questDeck.splice(0,3); F(4).qdone={1:0,2:0,3:0}; }
  if(F(5)){ const c=F(1)&&F(2)?3:F(1)?12:1; for(let i=0;i<4;i++) place(s,5,c,'warrior'); place(s,5,c,'garden'+CL[c].s); for(const nb of nbrs(c)) place(s,5,nb,'warrior'); }
  if(F(6)){ [2,4,7,9].forEach(c=>place(s,6,c,'warrior')); }
  s.order=opts.test?facs.slice().sort():shuffle(facs.slice()); s.turn=0; s.step=1; s.phase='play'; s.battle=null;
  log(s,`Game started. Seating: ${s.order.map(f=>FAC[f].short).join(' → ')}`);
  startTurn(s);
}
function startTurn(s){ const f=s.order[s.turn]; s.tf={}; /* per-turn flags: wood, recruit, drew */ log(s,`— ${fname(f)} (${s.P[f].name}) begins turn —`); domCheck(s,f); }

export function facOf(s,token){ if(!s.P) return 0; for(const f in s.P) if(s.P[f].token===token) return +f; return 0; }

export function apply(s,token,a){
  if(s.phase==='lobby') return lobbyAct(s,token,a);
  if(a.t==='cheat') return cheat(s,a);
  if(s.phase!=='play') throw 'Game is over';
  const f=facOf(s,token); if(!f) throw 'You are not seated in this game';
  const P=s.P[f], cur=s.order[s.turn], mine=f==cur;
  const turn=()=>{ if(!mine) throw 'Not your turn'; };
  const fromHand=id=>{ const i=P.hand.indexOf(id); if(i<0) throw 'Card not in hand'; P.hand.splice(i,1); return CARDS[id]; };
  if(s.battle&&!['ambush','counter'].includes(a.t)) throw 'Resolve the battle first';
  const c=a.c, nm=fname(f);
  // Ironbark Day: 3 actions (+1 per Moon card). Two moves share one action.
  const useAct=kind=>{ if(f!=1||s.step!=2) return;
    if(kind==='move'&&P.freeMove){ P.freeMove=false; return; }
    if(!(P.acts>0)) throw 'No actions left — press Done to end your Day';
    P.acts--; if(kind==='move') P.freeMove=true; };
  switch(a.t){
  case 'next': turn();
    if(s.step<3){ s.step++; if(f==1&&s.step==2){ P.acts=3; P.freeMove=false; } log(s,`${nm}: ${['','Dawn','Day','Dusk'][s.step]}`); break; }
    if(P.hand.length>5) throw 'Discard down to 5 cards first';
    P.used={1:0,2:0,3:0}; s.turn=(s.turn+1)%s.order.length; s.step=1; startTurn(s); break;
  case 'draw': turn(); draw(s,f,1); s.tf.drew=true; log(s,`${nm} drew a card`); break;
  case 'discard': { const cd=fromHand(a.card); discard(s,a.card); log(s,`${nm} discarded ${SUITS[cd.s].n} ${cd.name}`); break; }
  case 'give': { if(!s.P[a.to]) throw 'No such player'; fromHand(a.card); s.P[a.to].hand.push(a.card); log(s,`${nm} gave a card to ${fname(a.to)}`); break; }
  case 'toZone': { if(!(a.zone in P.zones)) throw 'No such zone'; const cd=fromHand(a.card);
    if(a.zone==='perm') { P.hand.push(a.card); throw 'Use Craft to put permanents into play'; }
    P.zones[a.zone].push(a.card); log(s,`${nm} added a card to ${FAC[f].zones[a.zone]}${a.zone==='sup'?'':`: ${SUITS[cd.s].n} ${cd.name}`}`); break; }
  case 'fromZone': { const z=P.zones[a.zone]; const i=z?.indexOf(a.card); if(i==null||i<0) throw 'Card not there';
    if(CARDS[a.card].type==='fixed') throw 'The Royal Seals stay';
    z.splice(i,1); if(a.dest==='hand') P.hand.push(a.card); else discard(s,a.card);
    log(s,`${nm} moved a card from ${FAC[f].zones[a.zone]} to ${a.dest}`); break; }
  case 'craft': { turn(); const cd=CARDS[a.card]; if(!P.hand.includes(a.card)) throw 'Card not in hand';
    if(!cd.cost) throw 'This card cannot be crafted';
    if(cd.type==='perm'&&P.zones.perm.some(id=>CARDS[id].name===cd.name)) throw 'You already have that one';
    if(cd.type==='item'&&!(s.items[cd.item]>0)) throw `No ${cd.item} left in supply`;
    const use=matchCost(craftAvail(s,f),cd.cost); if(!use) throw 'Not enough crafting pieces in matching clearings';
    if(f==4) flipItem(P,'hammer',cd.cost.length); else for(const k in use) P.used[k]+=use[k];
    fromHand(a.card);
    if(cd.type==='item'){ s.items[cd.item]--; const pts=(f==2&&P.leader!=2)?1:cd.pts; addScore(s,f,pts);
      if(f==4) P.items.push({k:cd.item,s:'up'}); else P.crafted.push(cd.item); discard(s,a.card);
      log(s,`${nm} crafted ${cd.item} (+${pts})`); }
    else if(cd.type==='perm'){ P.zones.perm.push(a.card); log(s,`${nm} crafted ${cd.name}`); }
    else { let n=0; for(let k=1;k<=12;k++) if(CL[k].s==cd.s) for(let i=s.map[k].length-1;i>=0;i--){ const p=s.map[k][i]; if(p.f!=f&&p.k!=='p'){ removeAt(s,k,i,f); n++; } }
      discard(s,a.card); log(s,`${nm} played ${cd.name}: removed ${n} enemy pieces`); }
    break; }
  case 'activateDom': { turn(); if(s.step!=2) throw 'Only in Phase 2'; if(P.score<10) throw 'Need 10+ points'; if(P.dom!=null) throw 'Already active';
    const cd=CARDS[a.card]; if(cd.type!=='dom') throw 'Not a claim card'; fromHand(a.card); P.dom=a.card;
    if(f==4&&s.order.length>=4){ const low=s.order.filter(g=>g!=4).sort((x,y)=>s.P[x].score-s.P[y].score)[0]; P.coalition=low; log(s,`${nm} teams up with ${fname(low)}`); }
    else log(s,`${nm} declared ${cd.name} — no more scoring`); break; }
  case 'takeDom': { turn(); if(s.step!=2) throw 'Only in Phase 2'; const i=s.domPool.indexOf(a.dom); if(i<0) throw 'Not available';
    const pay=CARDS[a.pay], d=CARDS[a.dom]; if(!P.hand.includes(a.pay)) throw 'Card not in hand';
    if(!(pay.s==d.s||(d.s!=4&&pay.s==4&&f!=5))) throw 'Must spend a card of the same suit';
    fromHand(a.pay); discard(s,a.pay); s.domPool.splice(i,1); P.hand.push(a.dom); log(s,`${nm} took ${d.name}`); break; }
  case 'place': turn(); if(f==1&&(FAC[1].pieces[a.ty][0]==='b'||a.ty==='wood')) useAct('build'); place(s,f,c,a.ty); log(s,`${nm} placed ${FAC[f].pieces[a.ty][2]} in ${c}`); break;
  case 'remove': { turn(); const i=s.map[c].findIndex(p=>p.f==a.f&&p.ty===a.ty); if(i<0) throw 'No such piece';
    if(a.ty==='pawn') throw 'The Drifter can never be removed';
    removeAt(s,c,i,f); log(s,`${nm} removed ${fname(a.f)}'s ${FAC[a.f].pieces[a.ty][2]} from ${c}`); break; }
  case 'move': { turn(); const to=a.to;
    if(f==4){ if(count(s,c,4)<1) throw 'The Drifter is not there'; if(!has(PATHS,c,to)) throw 'Not connected';
      flipItem(P,'boots'); const i=s.map[c].findIndex(p=>p.k==='p'); s.map[to].push(s.map[c].splice(i,1)[0]); log(s,`${nm} moved ${c} → ${to}`); break; }
    const n=a.n|0; if(n<1||count(s,c,f,p=>p.k==='w')<n) throw 'Not enough warriors';
    if(!(has(PATHS,c,to)||(f==6&&has(RIVER,c,to)))) throw 'Not connected';
    if(ruler(s,c)!=f&&ruler(s,to)!=f) throw 'You must rule where you leave or where you arrive';
    if(homeOf(s)==to&&f!=1) throw `Cannot enter the ${FAC[1].short} keep`;
    useAct('move');
    for(let k=0;k<n;k++){ const i=s.map[c].findIndex(p=>p.f==f&&p.k==='w'); s.map[to].push(s.map[c].splice(i,1)[0]); }
    log(s,`${nm} moved ${n} ${c} → ${to}`); break; }
  case 'recruitAll': turn(); if(s.step!=2) throw 'Recruit happens in your Day'; if(s.tf.recruit) throw 'You already recruited this turn'; useAct('recruit'); s.tf.recruit=true; { let n=0; for(let k=1;k<=12;k++) for(const p of s.map[k].filter(p=>p.f==1&&p.ty==='post')) { try{place(s,1,k,'warrior');n++}catch(e){} } log(s,`${nm} recruited ${n}`); break; }
  case 'woodAll': turn(); if(s.step!=1) throw 'Timber is placed at Dawn'; if(s.tf.wood) throw 'Timber already placed this turn'; s.tf.wood=true; { let n=0; for(let k=1;k<=12;k++) for(const p of s.map[k].filter(p=>p.f==1&&p.ty==='mill')) { try{place(s,1,k,'wood');n++}catch(e){} } log(s,`${nm} placed ${n} timber`); break; }
  case 'battle': { turn(); const d=a.def; if(d==f) throw 'Pick an enemy';
    if(f==4){ if(count(s,c,4)<1) throw 'The Drifter is not there'; flipItem(P,'sword'); }
    else if(count(s,c,f,p=>p.k==='w')<1) throw 'You need warriors there';
    if(count(s,c,d)<1) throw 'Defender has no pieces there';
    useAct('battle');
    s.battle={c,att:f,def:d,stage:'ambush'}; log(s,`${nm} attacks ${fname(d)} in ${c}`); break; }
  case 'ambush': case 'counter': { const b=s.battle; if(!b) throw 'No battle';
    const who=a.t==='ambush'?b.def:b.att, stage=a.t;
    if(f!=who||b.stage!==stage) throw 'Not your decision';
    if(a.card!=null){ const cd=CARDS[a.card]; if(cd.type!=='ambush'||!(cd.s==4||cd.s==CL[b.c].s)) throw 'That ambush does not match this clearing';
      fromHand(a.card); discard(s,a.card); log(s,`${nm} plays an ambush${stage==='counter'?' to cancel':''}!`); }
    if(stage==='ambush'&&a.card!=null){ b.stage='counter'; break; }
    if(stage==='counter'&&a.card==null){ hit(s,b.c,b.att,2,b.def,false); log(s,`${fname(b.att)} takes 2 ambush hits`); }
    resolveBattle(s); break; }
  case 'extraAct': { turn(); if(f!=1||s.step!=2) throw 'Only the Ironbark, in their Day'; const cd=fromHand(a.card); if(cd.s!=4){ P.hand.push(a.card); throw 'Needs a Moon card'; } discard(s,a.card); P.acts++; log(s,`${nm} spent a Moon card for +1 action`); break; }
  case 'score': turn(); addScore(s,f,a.n|0); log(s,`${nm} score ${a.n>0?'+':''}${a.n}`); break;
  case 'ctr': { if(!(a.k in P.counters)) throw 'No counter'; P.counters[a.k]=Math.max(0,P.counters[a.k]+(a.d|0)); break; }
  case 'collapse': { turn(); if(f!=2) throw `${FAC[2].name} only`;
    const cols=['recruit','move','battle','build']; let n=0;
    for(const z of cols){ n+=P.zones[z].filter(id=>CARDS[id].s==4).length; for(const id of P.zones[z]) discard(s,id); P.zones[z]=[]; }
    P.score=Math.max(0,P.score-n);
    let nl=[0,1,2,3].find(i=>!P.usedLeaders.includes(i)); if(nl==null){ P.usedLeaders=[]; nl=[0,1,2,3].find(i=>i!=P.leader); }
    P.leader=nl; P.usedLeaders.push(nl); LEADERS[nl].cols.forEach((col,i)=>P.zones[col].push(DECK_SIZE+i));
    s.step=3; log(s,`The court collapses: −${n} pts, new ruler ${LEADERS[nl].n}`); break; }
  case 'itemCycle': { if(f!=4) throw `${FAC[4].name} only`; const x=P.items[a.i]; if(!x) throw 'No item'; x.s={up:'down',down:'dmg',dmg:'up'}[x.s]; break; }
  case 'search': { turn(); if(f!=4) throw `${FAC[4].name} only`; const pc=pawnAt(s); if(!s.ruins[pc]) throw 'No ruins in your clearing';
    flipItem(P,'torch'); P.items.push({k:s.ruins[pc],s:'up'}); log(s,`${nm} searched ruins in ${pc} and found ${s.ruins[pc]}`); delete s.ruins[pc]; addScore(s,4,1); break; }
  case 'quest': { turn(); if(f!=4) throw `${FAC[4].name} only`; const qi=P.quests.indexOf(a.q); if(qi<0) throw 'No such errand';
    const [qs,i1,i2]=QUESTS[a.q]; if(CL[pawnAt(s)].s!=qs) throw `Must be in a ${SUITS[qs].n} clearing`;
    const need={}; [i1,i2].forEach(k=>need[k]=(need[k]||0)+1);
    for(const k in need) if(P.items.filter(x=>x.k===k&&x.s==='up').length<need[k]) throw `Need ${need[k]} face-up ${k}`;
    for(const k in need) flipItem(P,k,need[k]);
    P.quests.splice(qi,1); P.qdone[qs]++; addScore(s,4,P.qdone[qs]);
    if(s.questDeck.length) P.quests.push(s.questDeck.shift()); draw(s,4,1);
    log(s,`${nm} completed a ${SUITS[qs].n} errand (+${P.qdone[qs]})`); break; }
  default: throw 'Unknown action';
  }
}
function resolveBattle(s){
  const b=s.battle; s.battle=null; const {c,att,def}=b;
  if(att!=4&&count(s,c,att,p=>p.k==='w')<1){ log(s,'Attacker has no warriors left — battle ends'); return; }
  const r1=Math.floor(Math.random()*(DIE_MAX+1)), r2=Math.floor(Math.random()*(DIE_MAX+1));
  const hi=Math.max(r1,r2), lo=Math.min(r1,r2);
  const aRoll=def==3?lo:hi, dRoll=def==3?hi:lo;
  const cap=f=>f==4?swordsUp(s):count(s,c,f,p=>p.k==='w');
  let toDef=Math.min(aRoll,cap(att)); const toAtt=Math.min(dRoll,cap(def));
  const defenseless = def==4 ? swordsUp(s)==0 : count(s,c,def,p=>p.k==='w')==0;
  if(defenseless) toDef++;
  if(att==2&&s.P[2].leader==0) toDef++;
  const dd=hit(s,c,def,toDef,att,true), da=hit(s,c,att,toAtt,def,false);
  log(s,`🎲 ${r1} & ${r2} in ${c}: ${fname(att)} deals ${dd}, ${fname(def)} deals ${da}`);
}
function lobbyAct(s,token,a){
  const seat=s.seats.find(x=>x.token===token); if(!seat) throw 'Not in room';
  if(a.t==='pick'){ if(a.fac&&s.seats.some(x=>x.fac==a.fac&&x!==seat)) throw 'Taken'; seat.fac=a.fac||null; seat.opt={}; }
  else if(a.t==='opt'){ seat.opt={...seat.opt,[a.k]:a.v|0}; }
  else if(a.t==='start'){ if(token!==s.host) throw 'Only the host can start'; startGame(s); }
  else throw 'Unknown action';
}
// Test table only: free edits that skip the rules.
function cheat(s,a){
  if(!s.test) throw 'Cheats only work on the test table';
  const P=s.P[a.f];
  switch(a.k){
  case 'card': P.hand.push(a.card); break;
  case 'draw': draw(s,a.f,a.n||1); break;
  case 'score': P.score=Math.max(0,Math.min(29,P.score+a.n)); break;
  case 'piece': { const def=FAC[a.f].pieces[a.ty]; P.supply[a.ty]=Math.max(P.supply[a.ty],1); P.supply[a.ty]--; s.map[a.c].push({f:a.f,ty:a.ty,k:def[0]}); break; }
  case 'item': P.items.push({k:a.item,s:'up'}); break;
  case 'refresh': P.items.forEach(x=>x.s='up'); P.used={1:0,2:0,3:0}; break;
  case 'turn': s.turn=s.order.indexOf(a.f); s.step=1; s.battle=null; s.tf={}; P.acts=0; P.freeMove=false; break;
  case 'ruins': { const ri=['bag','boots','hammer','sword']; RUIN_CLEARINGS.forEach((c,i)=>s.ruins[c]=ri[i]); break; }
  default: throw 'Unknown cheat';
  }
  log(s,`🧪 test: ${a.k} (${fname(a.f)})`);
}

export function selfTest(){
  const s={map:{},ruins:{}}; for(let c=1;c<=12;c++) s.map[c]=[];
  s.map[1]=[{f:1,k:'w'},{f:2,k:'w'}]; console.assert(ruler(s,1)==2,'Moths win ties');
  s.map[2]=[{f:1,k:'w'},{f:3,k:'w'}]; console.assert(ruler(s,2)==0,'tie = nobody');
  s.map[3]=[{f:1,k:'w'},{f:1,k:'w'},{f:5,k:'b'}]; console.assert(ruler(s,3)==5,'shrine rules');
  console.assert(matchCost({1:1,2:0,3:2},[3,'any','any'])!==null,'any cost');
  console.assert(matchCost({1:1,2:0,3:0},[2])===null,'missing suit');
  console.assert(CARDS.filter(c=>c.type!=='fixed').length===54,'54-card deck');
}
