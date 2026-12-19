// Game rules, exactly as the rules document says. Runs on the host only; guests just send actions.
// Anything not listed as allowed throws. s.prompt holds a decision some player must make before play goes on.
import {NET_VERSION,SUITS,CARDS,DECK_SIZE,QUESTS,ITEM_SUPPLY,LEADERS,CHARS,CL,PATHS,RIVER,RUIN_CLEARINGS,CORNERS,FAC,FORESTS,RIVER_CLEARINGS,TRACKS,SERVICES,has,nbrs} from './data.js?v=10';

export const DIE_MAX = 3; // dice show 0–3
export const fname = f => FAC[f].name;
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const rnd=n=>Math.random()*n|0;
const ALLC=[1,2,3,4,5,6,7,8,9,10,11,12];
export const OPP={1:12,12:1,3:10,10:3};
export const TRACK_ITEMS=['tea','coins','bag'];
export const COLS=['recruit','move','battle','build'];
const SN=k=>SUITS[k].n;
const need=(ok,msg)=>{ if(!ok) throw msg; };

function log(s,m){s.log.push(m);if(s.log.length>120)s.log.shift()}
export const cur=s=>s.order[s.turn];
export function count(s,c,f,pred=()=>true){return s.map[c].filter(p=>p.f==f&&pred(p)).length}
export const warriors=(s,c,f)=>count(s,c,f,p=>p.k==='w');
export const perms=(s,f,name)=>s.P[f]?s.P[f].zones.perm.filter(id=>CARDS[id].name===name):[];
export const hired=s=>s.tf?.hire&&s.step>=2?cur(s):0; // Guild service C: Guild pieces count as the buyer's
const others=(s,f)=>s.order.filter(g=>g!=f);

export function ruler(s,c){
  if(s.map[c].some(p=>p.f==5&&p.k==='b')) return 5;
  const h=s.order?hired(s):0, cnt={};
  for(const p of s.map[c]) if(p.k==='w'||p.k==='b'){ const f=p.f==6&&h?h:p.f; cnt[f]=(cnt[f]||0)+1; }
  let best=0,who=[];
  for(const f in cnt){if(cnt[f]>best){best=cnt[f];who=[+f]}else if(cnt[f]===best)who.push(+f)}
  if(!best) return 0;
  if(who.length===1) return who[0];
  return who.includes(2)?2:0;
}
export const freeSlots=(s,c)=>CL[c].slots-(s.ruins[c]?1:0)-s.map[c].filter(p=>p.k==='b').length;
export const homeOf=s=>{for(let c=1;c<=12;c++) if(s.map[c].some(p=>p.ty==='home')) return c; return 0};
export const pawnAt=s=>{for(let c=1;c<=12;c++) if(s.map[c].some(p=>p.k==='p')) return c; return 0};
export const onMap=(s,f,ty)=>ALLC.reduce((n,c)=>n+count(s,c,f,p=>p.ty===ty),0);
export const tokenIn=(s,c)=>s.map[c].some(p=>p.f==3&&p.ty==='support');
export const suitOk=(f,cardSuit,need)=>cardSuit==need||(cardSuit==4&&f!=5); // Moon is wild, except for the Glowcaps
export const swordsOK=s=>s.P[4]?s.P[4].items.filter(x=>x.k==='sword'&&x.s!=='dmg').length:0;
export const faceUp=(P,k)=>P.items.filter(x=>x.k===k&&x.s==='up').length;

// ---------- scoring & winning ----------
function addScore(s,f,n){ const P=s.P[f]; if(!P||P.dom!=null||!n) return; P.score=Math.max(0,P.score+n); } // never below 0
function win(s,f,why){
  if(s.phase==='over') return;
  s.phase='over'; s.winners=[f]; s.prompt=null; s.battle=null;
  for(const g in s.P) if(s.P[g].coalition==f) s.winners.push(+g);
  log(s,`🏆 ${fname(f)} wins — ${why}`);
}
function checkWin(s){
  if(s.phase!=='play') return;
  for(let i=0;i<s.order.length;i++){ const f=s.order[(s.turn+i)%s.order.length]; // tie → current player, then seat order
    if(s.P[f].dom==null&&s.P[f].score>=30) return win(s,f,'reached 30 points'); }
}
function domCheck(s,f){
  const P=s.P[f]; if(P.dom==null||P.coalition) return;
  const su=CARDS[P.dom].s;
  const ok=su==4?CORNERS.some(([a,b])=>ruler(s,a)==f&&ruler(s,b)==f):ALLC.filter(c=>CL[c].s==su&&ruler(s,c)==f).length>=3;
  if(ok) win(s,f,'alternate win card fulfilled');
}

// ---------- cards ----------
function draw(s,f,n=1,zone){
  for(let i=0;i<n;i++){
    if(!s.deck.length){ if(!s.discard.length) return; s.deck=shuffle(s.discard); s.discard=[]; log(s,'Deck reshuffled'); }
    (zone||s.P[f].hand).push(s.deck.pop());
  }
}
function spend(s,id){ const cd=CARDS[id]; if(cd.type==='fixed') return;
  if(s.P[5]) s.spent.push(id); else if(cd.type==='dom') s.domPool.push(id); else s.discard.push(id); }
function fromHand(s,f,id){ const P=s.P[f], i=P.hand.indexOf(id); need(i>=0,'That card is not in your hand'); P.hand.splice(i,1); return CARDS[id]; }
function fromPerm(s,f,id){ const z=s.P[f].zones.perm, i=z.indexOf(id); need(i>=0,'You don\'t have that card'); z.splice(i,1); spend(s,id); }
const useOnce=(s,f,id,name)=>{ need(s.P[f].zones.perm.includes(id)&&CARDS[id].name===name,`You need ${name} in front of you`); need(!s.tf.used[id],`${name} was already used this turn`); s.tf.used[id]=1; };

// ---------- pieces ----------
export const canPlace=(s,f,c)=>!(homeOf(s)==c&&f!=1)&&!s.burned.includes(c);
function place(s,f,c,ty,soft){
  const P=s.P[f], def=FAC[f].pieces[ty];
  try{
    need(def,'Unknown piece');
    need(P.supply[ty]>0,`No ${def[2]} left in your supply`);
    need(!s.burned.includes(c),'That clearing is burned out');
    need(!(homeOf(s)==c&&f!=1),`Only the ${FAC[1].short} may place pieces in its home clearing`);
    if(def[0]==='b') need(freeSlots(s,c)>0,'No empty building slot there');
  }catch(e){ if(soft) return false; throw e; }
  P.supply[ty]--; s.map[c].push({f,ty,k:def[0]}); return true;
}
function removeAt(s,c,i,by,ctx={}){
  const p=s.map[c][i]; if(!p||p.k==='p') return null; // the Drifter's pawn is never removed
  s.map[c].splice(i,1); const V=s.P[p.f], bt=p.k==='b'||p.k==='t';
  if(p.f==5&&p.k==='w'&&ctx.defending) V.zealots++;
  else if(!ctx.lose&&p.ty!=='home') V.supply[p.ty]++;
  if(by&&by!=p.f&&bt){ addScore(s,by,1); if(s.battle) s.battle.bt[by]=(s.battle.bt[by]||0)+1; }
  if(p.f==1&&p.k==='w') s.save1=(s.save1||0)+1;
  if(p.f==5&&p.k==='b'&&V.hand.length){ spend(s,V.hand.splice(rnd(V.hand.length),1)[0]); log(s,`${fname(5)} lost a shrine: a random card is discarded`); }
  if(p.f==3&&p.k==='b'){ const su=+p.ty.slice(-1);
    V.zones.sup=V.zones.sup.filter(id=>{const k=CARDS[id].s==su||CARDS[id].s==4; if(k) spend(s,id); return !k});
    const k=Math.ceil(V.officers/2); V.officers-=k; V.supply.warrior+=k;
    log(s,`${fname(3)} lost a hideout: ${SN(su)} and Moon backers discarded, ${k} captain${k==1?'':'s'} lost`); }
  if(p.f==3&&p.ty==='support'&&by&&by!=3) penalty(s,by,c);
  if(p.f==6&&p.k==='t'){ const k=Math.ceil(V.box.money.length/2); for(let j=0;j<k;j++) s.P[V.box.money.pop()].supply.warrior++; if(k) log(s,`${fname(6)} lost a dock: ${k} pearl${k==1?'':'s'} lost`); }
  if(by==4&&p.k==='w'&&s.P[4]){ const r=s.P[4].rel; if(r[p.f]!=='h'){ r[p.f]='h'; log(s,`${fname(p.f)} is now hostile to ${fname(4)}`); } else if(ctx.battle) addScore(s,4,2); }
  return p;
}
// Thorn anger: the player gives a matching card (picked automatically) or the Thorns draw one onto their backers
function penalty(s,x,c){
  if(!s.P[3]||x==3) return;
  const P=s.P[x], su=CL[c].s, id=P.hand.find(i=>CARDS[i].s==su)??P.hand.find(i=>CARDS[i].s==4&&x!=5);
  if(id!=null){ P.hand.splice(P.hand.indexOf(id),1); s.P[3].zones.sup.push(id); log(s,`${fname(x)} angered the ${FAC[3].short}: gave a ${SN(su)} card to their backers`); }
  else { draw(s,3,1,s.P[3].zones.sup); log(s,`${fname(x)} angered the ${FAC[3].short} but had no ${SN(su)} card: they show their hand, the ${FAC[3].short} draw a backer`); }
}

// ---------- prompts ----------
function ask(s,who,kind,title,opts,data={}){ s.prompt={who,kind,title,opts,...data}; }

// ---------- crafting ----------
export function craftAvail(s,f){
  const a={1:0,2:0,3:0}, P=s.P[f];
  if(f==4){ const c=pawnAt(s); if(c) a[CL[c].s]=faceUp(P,'hammer'); return a; }
  if(f==6){ for(const k of [1,2,3]) a[k]=Math.max(0,onMap(s,6,'tpost'+k)-P.box.track[k].length); return a; }
  for(let c=1;c<=12;c++) for(const p of s.map[c]) if(p.f==f&&FAC[f].craft.includes(p.ty)) a[CL[c].s]++;
  for(const k in a) a[k]-=s.tf.cu[k]; return a;
}
export function matchCost(avail,cost){
  const use={1:0,2:0,3:0}, left={...avail};
  for(const c of cost) if(c!=='any'){ if(left[c]<1) return null; left[c]--; use[c]++; }
  for(const c of cost) if(c==='any'){ const k=[1,2,3].sort((a,b)=>left[b]-left[a])[0]; if(left[k]<1) return null; left[k]--; use[k]++; }
  return use;
}
export const CRAFT_STEP={1:2,2:2,3:2,4:2,5:3,6:2};
function addItem(s,k){ const P=s.P[4]; if(TRACK_ITEMS.includes(k)&&P.items.filter(x=>x.k===k).length>=3) return false; P.items.push({k,s:'up'}); return true; }
function wipeSuit(s,f,su){ let n=0;
  for(const k of ALLC) if(CL[k].s==su) for(let i=s.map[k].length-1;i>=0;i--){ const p=s.map[k][i]; if(p.f!=f&&p.k!=='p'){ removeAt(s,k,i,f); n++; } }
  return n; }

// ---------- setup ----------
export function newState(host){ return {ver:NET_VERSION,seq:0,phase:'lobby',host,seats:[],log:[]}; }
export function startGame(s,opts={}){
  const facs=s.seats.map(x=>x.fac), n=facs.length, opt=f=>s.seats.find(x=>x.fac==f)?.opt||{};
  if(!opts.test){
    need(n>=2,'Need at least 2 players');
    need(!facs.some(f=>!f),'Everyone must pick a faction');
    need(facs.some(f=>f==1||f==2||f==5),`Every game needs the ${FAC[1].short}, ${FAC[2].short} or ${FAC[5].short}`);
    need(!(n<4&&facs.includes(4)),`${FAC[4].name} needs 4+ players`);
    need(!(n<3&&facs.includes(3)),`${FAC[3].name} needs 3+ players`);
  }
  s.test=!!opts.test;
  s.deck=shuffle([...Array(DECK_SIZE).keys()]); s.discard=[]; s.spent=[]; s.domPool=[]; s.burned=[];
  s.map={}; for(let c=1;c<=12;c++) s.map[c]=[];
  s.items={...ITEM_SUPPLY}; s.prompt=null; s.battle=null; s.save1=0; s.pawnF=null; s.tf={cu:{1:0,2:0,3:0},used:{}};
  const ri=shuffle(['bag','boots','hammer','sword']); s.ruins={}; RUIN_CLEARINGS.forEach((c,i)=>s.ruins[c]=ri[i]);
  s.questDeck=shuffle([...QUESTS.keys()]);
  s.P={};
  for(const seat of s.seats){
    const f=seat.fac, D=FAC[f], P={name:seat.name,token:seat.token,hand:[],zones:{},score:0,supply:{},crafted:[],dom:null};
    for(const z in D.zones) P.zones[z]=[];
    for(const ty in D.pieces) P.supply[ty]=D.pieces[ty][1];
    s.P[f]=P; draw(s,f,3);
  }
  const F=f=>s.P[f];
  if(F(1)){ const h=[1,3,10,12].includes(opt(1).corner)?opt(1).corner:1;
    place(s,1,h,'home'); for(const c of ALLC) if(c!=OPP[h]) place(s,1,c,'warrior');
    const spots=[h,...nbrs(h)]; for(const ty of ['mill','shop','post']){ const c=spots.find(k=>freeSlots(s,k)>0); place(s,1,c,ty); } }
  let nest=0;
  if(F(2)){ F(2).leader=opt(2).leader??1; F(2).downLeaders=[];
    nest=F(1)?OPP[homeOf(s)]:([1,3,10,12].includes(opt(2).corner)?opt(2).corner:12);
    place(s,2,nest,'nest'); for(let i=0;i<6;i++) place(s,2,nest,'warrior');
    LEADERS[F(2).leader].cols.forEach((col,i)=>F(2).zones[col].push(DECK_SIZE+i)); }
  if(F(3)){ F(3).officers=0; draw(s,3,3,F(3).zones.sup); }
  if(F(4)){ const o=opt(4); F(4).char=o.char??0; F(4).items=CHARS[F(4).char].items.map(k=>({k,s:'up'}));
    s.pawnF=FORESTS[o.forest]?o.forest:'C'; F(4).supply.pawn=0;
    F(4).quests=s.questDeck.splice(0,3); F(4).qdone={1:0,2:0,3:0}; F(4).rel={}; for(const g of facs) if(g!=4) F(4).rel[g]=0; }
  if(F(5)){ const taken=[homeOf(s),nest].filter(Boolean);
    const c=taken.length==1?OPP[taken[0]]:taken.length==2?[1,3,10,12].find(k=>!taken.includes(k)):([1,3,10,12].includes(opt(5).corner)?opt(5).corner:3);
    for(let i=0;i<4;i++) place(s,5,c,'warrior'); place(s,5,c,'garden'+CL[c].s); for(const nb of nbrs(c)) place(s,5,nb,'warrior',true);
    Object.assign(F(5),{zealots:0,target:CL[c].s,strong:false}); }
  if(F(6)){ [2,4,7,9].forEach(c=>place(s,6,c,'warrior',true)); F(6).supply.warrior-=3;
    F(6).box={pay:[6,6,6],money:[],used:[],track:{1:[],2:[],3:[]}}; F(6).price={A:2,B:2,C:2}; }
  s.order=opts.test?facs.slice().sort():shuffle(facs.slice()); s.turn=0; s.phase='play';
  log(s,`Game started. Seating: ${s.order.map(f=>FAC[f].short).join(' → ')}`);
  startTurn(s); settle(s);
}

// ---------- turn structure ----------
function startTurn(s){
  const f=cur(s); s.step=1;
  s.tf={cu:{1:0,2:0,3:0},used:{},helps:{},buys:0,sc:{},od:[],added:0,added4:0,begun:false};
  log(s,`— ${fname(f)} (${s.P[f].name}) begins turn —`);
  domCheck(s,f); if(s.phase!=='play') return;
  // start-of-Dawn choices (Guild services, Exchange) come before the faction's own Dawn steps
  if(!(s.P[6]&&f!=6)&&!perms(s,f,'Exchange').length) begin1(s,f);
}
export const canBuy=s=>s.P[6]&&cur(s)!=6&&s.step==1&&!s.tf.begun;
function begin1(s,f){
  if(s.tf.begun) return; s.tf.begun=true; const P=s.P[f];
  if(f==1){ let n=0; for(const c of ALLC) for(const p of s.map[c].filter(p=>p.f==1&&p.ty==='mill')) if(place(s,1,c,'wood',true)) n++;
    log(s,`${fname(1)} placed ${n} timber at sawmills`); }
  if(f==2&&!P.hand.length){ draw(s,2,1); log(s,`${fname(2)} had no cards and drew 1`); }
  if(f==4){ s.tf.refresh=3+2*faceUp(P,'tea'); if(P.items.filter(x=>x.s==='down').length<=s.tf.refresh){ P.items.forEach(x=>{if(x.s==='down')x.s='up'}); s.tf.refresh=0; } }
  if(f==5){ const cnt={1:0,2:0,3:0}; s.spent.forEach(id=>{const su=CARDS[id].s; if(su!=4) cnt[su]++});
    const mx=Math.max(cnt[1],cnt[2],cnt[3]), top=[1,2,3].filter(k=>cnt[k]==mx);
    if(mx>0&&top.length==1){ if(top[0]==P.target){ P.strong=true; } else { P.target=top[0]; P.strong=false; } }
    log(s,`${fname(5)} favored suit: ${SN(P.target)}${P.strong?' (strong — zealot actions cost 1 less)':''}`);
    for(const id of s.spent) (CARDS[id].type==='dom'?s.domPool:s.discard).push(id); s.spent=[]; }
  if(f==6){ const B=P.box;
    if(!B.pay.length){ for(let i=0;i<2&&P.supply.warrior>0;i++){ P.supply.warrior--; B.pay.push(6); } }
    if([1,2,3].some(k=>onMap(s,6,'tpost'+k)>0)){ const pts=Math.floor(B.money.length/2); addScore(s,6,pts); if(pts) log(s,`${fname(6)} scores ${pts} for saved pearls`); }
    B.money.push(...B.pay,...B.used,...B.track[1],...B.track[2],...B.track[3]); B.pay=[]; B.used=[]; B.track={1:[],2:[],3:[]}; }
}
function f4AutoRefresh(s){ const P=s.P[4]; const order=['boots','sword','torch','hammer','crossbow','tea','coins','bag'];
  for(const k of order) for(const x of P.items) if(s.tf.refresh>0&&x.k===k&&x.s==='down'){ x.s='up'; s.tf.refresh--; } s.tf.refresh=0; }
function enter2(s,f){ const P=s.P[f];
  if(f==1){ P.acts=3; s.tf.mv=0; }
  log(s,`${fname(f)}: Day`); }
function enter3(s,f){ const P=s.P[f]; s.step=3;
  if(f==3) s.tf.off=P.officers;
  if(f==5){ P.hand.push(...P.zones.rev); P.zones.rev=[]; }
  log(s,`${fname(f)}: Dusk`); }
export function drawCount(s,f){
  const P=s.P[f];
  if(f==1) return 1+TRACKS.ironbark.drawAt.post.filter(n=>onMap(s,1,'post')>=n).length;
  if(f==2) return 1+TRACKS.moths.drawAt.filter(n=>onMap(s,2,'nest')>=n).length;
  if(f==3) return 1+[1,2,3].filter(k=>onMap(s,3,'base'+k)>0).length;
  if(f==4) return 1+faceUp(P,'coins');
  if(f==5) return 1+[1,2,3].filter(k=>onMap(s,5,'garden'+k)>=TRACKS.glowcaps.drawAt[k]).length;
  return 0; // the Guild draws only by committing pearls
}
export const carryLimit=s=>6+2*faceUp(s.P[4],'bag');
export const carried=s=>s.P[4].items.filter(x=>!(TRACK_ITEMS.includes(x.k)&&x.s!=='dmg')).length;
function endDraw(s,f){
  const P=s.P[f]; s.tf.drew=true;
  if(f==2){ const n=onMap(s,2,'nest'), pts=TRACKS.moths.pts[n]; addScore(s,2,pts); log(s,`${fname(2)} scores ${pts} for ${n} roost${n==1?'':'s'}`); }
  if(f==4&&s.pawnF){ P.items.forEach(x=>{if(x.s==='dmg')x.s='up'}); log(s,`${fname(4)} rests in the forest: all items repaired`); }
  const n=drawCount(s,f); draw(s,f,n); if(n) log(s,`${fname(f)} drew ${n} card${n==1?'':'s'}`);
}
function nextTurn(s){ s.turn=(s.turn+1)%s.order.length; startTurn(s); }

// ---------- Moths: order list ----------
export const colOf=(P,id)=>COLS.find(z=>P.zones[z].includes(id));
export function pendingCol(s){ const P=s.P[2]; for(const z of COLS) if(P.zones[z].some(id=>!s.tf.od.includes(id))) return z; return null; }
export function canOrder(s,id,z){
  const su=CARDS[id].s, P=s.P[2], match=c=>su==4||CL[c].s==su;
  if(z==='recruit'){ const n=P.leader==3?2:1; return P.supply.warrior>=n&&ALLC.some(c=>match(c)&&count(s,c,2,p=>p.ty==='nest')&&canPlace(s,2,c)); }
  if(z==='move') return ALLC.some(c=>match(c)&&warriors(s,c,2)>0&&nbrs(c,true).some(to=>moveOk(s,2,c,to)));
  if(z==='battle') return ALLC.some(c=>match(c)&&warriors(s,c,2)>0&&s.map[c].some(p=>p.f!=2));
  if(z==='build') return P.supply.nest>0&&ALLC.some(c=>match(c)&&ruler(s,c)==2&&freeSlots(s,c)>0&&!count(s,c,2,p=>p.ty==='nest')&&canPlace(s,2,c));
}
function f2Check(s){
  if(cur(s)!=2||s.step!=2||!s.tf.ostart||s.battle||s.prompt) return;
  const z=pendingCol(s); if(!z) return;
  const left=s.P[2].zones[z].filter(id=>!s.tf.od.includes(id));
  if(!left.some(id=>canOrder(s,id,z))) collapse(s);
}
function collapse(s){
  const P=s.P[2]; let n=0;
  for(const z of COLS){ n+=P.zones[z].filter(id=>CARDS[id].s==4).length; for(const id of P.zones[z]) spend(s,id); P.zones[z]=[]; }
  const before=P.score; addScore(s,2,-n);
  P.downLeaders.push(P.leader);
  if(P.downLeaders.length>=4) P.downLeaders=[];
  log(s,`👑 The ${FAC[2].short} order list fails! −${before-P.score} points, orders discarded, ${LEADERS[P.leader].n} steps down`);
  const up=[0,1,2,3].filter(i=>!P.downLeaders.includes(i));
  ask(s,2,'leader','Your orders failed. Choose a new leader:',up.map(i=>[`${LEADERS[i].n} — ${LEADERS[i].t}`,i]));
}

// ---------- moving ----------
export function moveOk(s,f,c,to){
  const byPath=has(PATHS,c,to), byRiver=has(RIVER,c,to)&&(f==6||(s.tf.river&&cur(s)==f));
  if(!byPath&&!byRiver) return false;
  if(s.burned.includes(to)) return false;
  if(f==6&&byRiver&&!byPath) return true; // the Guild rides rivers no matter who controls
  return ruler(s,c)==f||ruler(s,to)==f;
}
function moveWarriors(s,f,c,to,n){
  n=n|0; need(n>=1,'Pick how many to move');
  need(CL[c]&&CL[to]&&warriors(s,c,f)>=n,'Not enough warriors there');
  need(has(PATHS,c,to)||has(RIVER,c,to),'Those clearings are not connected');
  need(!s.burned.includes(to),'That clearing is burned out — nobody can enter');
  need(has(PATHS,c,to)||f==6||(s.tf.river&&cur(s)==f),`Only the ${FAC[6].short} (or their river-pass customers) may use the river`);
  need(moveOk(s,f,c,to),'You must control the clearing you leave or the one you enter');
  for(let k=0;k<n;k++){ const i=s.map[c].findIndex(p=>p.f==f&&p.k==='w'); s.map[to].push(s.map[c].splice(i,1)[0]); }
  log(s,`${fname(f)} moved ${n} ${c} → ${to}`);
  if(f!=3&&tokenIn(s,to)) penalty(s,f,to);
}
// what pays for a move / battle / action (rule 5.13: nothing is free)
function pay(s,f,kind,a){
  const P=s.P[f];
  if(a.via==='march'){ need(kind==='move'&&s.step==3&&!s.tf.p3,'March works only at the very start of your Dusk'); useOnce(s,f,a.card,'March'); return; }
  if(a.via==='skirmish'){ need(kind==='battle'&&s.step==2&&!s.tf.p2,'Skirmish works only at the very start of your Day'); useOnce(s,f,a.card,'Skirmish'); return; }
  if(a.via==='zA'){ need(kind==='battle'&&s.tf.zbat==a.c,'No zealot battle waiting here'); s.tf.zbat=0; return; }
  if(f==1){ need(s.step==2,`The ${FAC[1].short} act only in their Day`);
    if(kind==='move'&&s.tf.mv>0){ s.tf.mv--; return; }
    need(P.acts>0,'No actions left — spend a Moon card for one more, or press Done');
    P.acts--; s.tf.mv=kind==='move'?1:0; s.tf.acted=true; return; }
  if(f==2) throw `The ${FAC[2].short} move and fight only by carrying out their orders`;
  if(f==3){ need(s.step==3,`The ${FAC[3].short} move, fight and recruit only in Dusk, using captains`); need(s.tf.off>0,'No captain actions left'); s.tf.off--; return; }
  if(f==4) throw 'The Drifter uses items';
  if(f==5) throw `The ${FAC[5].short} move and fight only with zealot actions at Dawn`;
  if(f==6){ need(s.step==2,`The ${FAC[6].short} act in their Day`); need(P.box.money.length>0,'No pearls left to commit'); P.box.used.push(P.box.money.pop()); return; }
}
function spendMoney(s,owner){ const M=s.P[6].box.money;
  const i=owner?M.indexOf(owner):(M.lastIndexOf(6)>=0?M.lastIndexOf(6):M.length-1); // shortcut: spends the Guild's own pearls first
  need(i>=0&&M.length,'Not enough pearls'); const o=M.splice(i,1)[0]; s.P[o].supply.warrior++; }
function move4(s,a){
  const P=s.P[4], from=pawnAt(s), fromF=s.pawnF, to=a.to, toF=typeof to==='string';
  if(toF) need(FORESTS[to],'No such forest'); else { need(CL[to],'No such clearing'); need(!s.burned.includes(to),'That clearing is burned out'); }
  need(to!==from&&to!==fromF,'The Drifter is already there');
  if(a.via==='march'){ need(!toF,'Moves can\'t enter a forest'); need(from?has(PATHS,from,to):FORESTS[fromF].cl.includes(to),'Not connected to where the Drifter stands'); pay(s,4,'move',a); }
  else if(s.step==1){
    begin1(s,4); need(!s.tf.step4,'You already took your free step this Dawn');
    const ok=from?(toF?FORESTS[to].cl.includes(from):has(PATHS,from,to)):(toF?FORESTS[fromF].adj.includes(to):FORESTS[fromF].cl.includes(to));
    need(ok,'You can only step to a connected clearing or a forest next to you'); s.tf.step4=true;
  } else {
    need(s.step==2,'The Drifter moves at Dawn (free step) or in Day (boots)');
    need(!toF,'In Day the Drifter can never enter a forest');
    need(from?has(PATHS,from,to):FORESTS[fromF].cl.includes(to),'Not connected to where the Drifter stands');
    const hostile=s.map[to].some(p=>p.k==='w'&&P.rel[p.f]==='h'), cost=1+(hostile?1:0);
    need(faceUp(P,'boots')>=cost,`Needs ${cost} face-up boots${hostile?' (hostile warriors there)':''}`);
    if(a.af){ need(from&&P.rel[a.af]===3,'Only allied warriors can come along'); need(warriors(s,from,a.af)>=(a.n|0)&&(a.n|0)>0,'Not enough allied warriors');
      need(ruler(s,from)==a.af||ruler(s,to)==a.af,'Your ally must control where they leave or enter'); }
    flip(P,'boots',cost);
  }
  if(from){ const i=s.map[from].findIndex(p=>p.k==='p'); s.map[from].splice(i,1); }
  if(toF) s.pawnF=to; else { s.pawnF=null; s.map[to].push({f:4,ty:'pawn',k:'p'}); }
  if(a.af&&!toF){ for(let k=0;k<a.n;k++){ const i=s.map[from].findIndex(p=>p.f==a.af&&p.k==='w'); s.map[to].push(s.map[from].splice(i,1)[0]); } if(a.af!=3&&tokenIn(s,to)) penalty(s,a.af,to); }
  log(s,`${fname(4)} ${s.step==1?'stepped':'moved'} to ${toF?'forest '+to:'clearing '+to}`);
}
function flip(P,k,n=1){ need(faceUp(P,k)>=n,`Needs ${n} face-up ${k}`); for(let i=0;i<n;i++) P.items.find(x=>x.k===k&&x.s==='up').s='down'; }

// ---------- battle ----------
function ambushCards(s,f,c){ return s.P[f].hand.filter(id=>CARDS[id].type==='ambush'&&(CARDS[id].s==4||CARDS[id].s==CL[c].s)); }
function capOf(s,b,f){
  if(f==4) return swordsOK(s)+(b.ally&&f==b.att?warriors(s,b.c,b.ally):0);
  let n=warriors(s,b.c,f); if(hired(s)==f&&b.def!=6) n+=warriors(s,b.c,6); if(f==b.def&&b.sell) n+=swordsOK(s); return n;
}
function startBattle(s,o){
  const {c,att,def}=o;
  need(def!=att&&s.P[def],'Pick another player to attack');
  need(s.map[c].some(p=>p.f==def),`${fname(def)} has no pieces there`);
  if(att==4) need(pawnAt(s)==c,'The Drifter is not there');
  else need(warriors(s,c,att)+(hired(s)==att&&def!=6?warriors(s,c,6):0)>0,'The attacker needs a warrior there');
  if(o.brutal) need(perms(s,att,'Brutal').length,'You need Brutal in front of you');
  if(o.ally) need(att==4&&s.P[4].rel[o.ally]===3&&o.ally!=def&&warriors(s,c,o.ally)>0,'Not an ally with warriors there');
  s.battle={c,att,def,brutal:!!o.brutal,ally:o.ally||0,trick:!!o.trick,chooser:o.trick?4:0,stage:'sell',q:[],bt:{},xD:0,xA:0,allyLost:0,dmg:0};
  log(s,`⚔ ${fname(att)} attacks ${fname(def)} in clearing ${c}${o.trick?` (set up by ${fname(4)})`:''}`);
}
function runBattle(s){
  const b=s.battle;
  while(s.battle&&!s.prompt){
    switch(b.stage){
    case 'sell': b.stage='amb';
      if(!b.trick&&s.P[4]?.char===3&&pawnAt(s)==b.c&&b.att!=4&&b.def!=4&&swordsOK(s))
        ask(s,b.def,'sell',`Ask ${fname(4)} (Sellsword) to help you defend? They score 1 and their swords raise your dice cap.`,[['Ask for help',1],['No thanks',0]]);
      break;
    case 'amb': { b.stage='roll';
      const scouts=perms(s,b.att,'Scouts').length>0, amb=scouts||b.trick?[]:ambushCards(s,b.def,b.c), g=perms(s,b.def,'Guard')[0];
      const o=[]; for(const id of amb){ o.push([`Play ${SN(CARDS[id].s)} Ambush (attacker takes 2 hits)`,{amb:id}]); if(g!=null) o.push([`Ambush + discard Guard (+1 hit)`,{amb:id,guard:g}]); }
      if(g!=null) o.push(['Discard Guard: deal +1 hit',{guard:g}]);
      if(o.length){ o.push(['Neither — roll the dice',{}]); ask(s,b.def,'amb',`${fname(b.att)} attacks you in clearing ${b.c}.`,o); }
      break; }
    case 'counter': { b.stage='ambHit'; const cs=ambushCards(s,b.att,b.c);
      if(cs.length) ask(s,b.att,'counter','You were ambushed! Cancel it with your own ambush?',[...cs.map(id=>[`Cancel with ${SN(CARDS[id].s)} Ambush`,id]),['Take 2 hits',null]]);
      break; }
    case 'ambHit': b.q.push({f:b.att,n:2,by:b.def}); b.after='afterAmb'; b.stage='q'; break;
    case 'afterAmb': b.stage='roll'; if(b.att!=4&&capOf(s,b,b.att)<1){ log(s,'The attacker has no warriors left — the battle ends'); b.stage='end'; } break;
    case 'roll': { const r1=rnd(DIE_MAX+1), r2=rnd(DIE_MAX+1), hi=Math.max(r1,r2), lo=Math.min(r1,r2);
      const aR=b.def==3?lo:hi, dR=b.def==3?hi:lo;
      b.diceD=Math.min(aR,capOf(s,b,b.att)); b.diceA=Math.min(dR,capOf(s,b,b.def));
      const defenseless=b.def==4?swordsOK(s)==0:warriors(s,b.c,b.def)==0;
      if(defenseless) b.xD++;
      if(b.att==2&&s.P[2].leader==0) b.xD++;
      if(b.brutal){ b.xD++; addScore(s,b.def,1); }
      log(s,`🎲 Dice ${r1} & ${r2}: ${fname(b.att)} rolls ${aR}, ${fname(b.def)} rolls ${dR}${defenseless?' · defenseless +1':''}`);
      b.stage='shieldD'; break; }
    case 'shieldD': b.stage='shieldA'; { const sh=perms(s,b.def,'Shield')[0]; if(sh!=null&&b.diceD>0) ask(s,b.def,'shield',`You take ${b.diceD} dice hit${b.diceD>1?'s':''}. Discard Shield to ignore them?`,[['Discard Shield',sh],['Keep it',null]],{side:'D'}); } break;
    case 'shieldA': b.stage='hits'; { const sh=perms(s,b.att,'Shield')[0]; if(sh!=null&&b.diceA>0) ask(s,b.att,'shield',`You take ${b.diceA} dice hit${b.diceA>1?'s':''}. Discard Shield to ignore them?`,[['Discard Shield',sh],['Keep it',null]],{side:'A'}); } break;
    case 'hits': { const tD=b.diceD+b.xD, tA=b.diceA+b.xA, ch=b.chooser||0;
      b.q.push({f:b.def,n:tD,by:b.att,defending:true,chooser:ch});
      if(hired(s)==b.att&&b.def!=6&&tA>1){ b.q.push({f:b.att,n:Math.ceil(tA/2),by:b.def,chooser:ch},{f:6,n:Math.floor(tA/2),by:b.def,chooser:b.att}); }
      else b.q.push({f:b.att,n:tA,by:b.def,chooser:ch});
      log(s,`${fname(b.att)} deals ${tD}, ${fname(b.def)} deals ${tA}`);
      b.after='end'; b.stage='q'; break; }
    case 'q': while(b.q.length&&!s.prompt) hitStep(s,b); if(!b.q.length) b.stage=b.after; break;
    case 'end':
      for(const f of [b.att,b.def]) if(f==2&&s.P[2].leader==1&&b.bt[2]>0){ addScore(s,2,1); log(s,`${LEADERS[1].n}: +1 for removing a building or token`); }
      if(b.ally&&b.allyLost>b.dmg){ s.P[4].rel[b.ally]='h'; log(s,`${fname(b.ally)} lost too many warriors and turns hostile to ${fname(4)}`); }
      s.battle=null; break;
    }
  }
}
function hitStep(s,b){
  const j=b.q[0], c=b.c;
  if(j.n<=0){ b.q.shift(); return; }
  const ctx={battle:true,defending:!!j.defending};
  if(j.f==4){
    const P=s.P[4], ok=P.items.map((x,i)=>({x,i})).filter(o=>o.x.s!=='dmg'), aw=b.ally&&b.att==4?warriors(s,c,b.ally):0;
    if(!ok.length&&!aw){ j.n=0; return; }
    const kinds=[...new Set(ok.map(o=>o.x.k))];
    if(!aw&&(kinds.length==1||j.n>=ok.length)){ ok[0].x.s='dmg'; b.dmg++; j.n--; return; }
    const o=kinds.map(k=>[`Damage ${k}`,{i:ok.find(q=>q.x.k===k).i}]); if(aw) o.push([`Lose an allied ${FAC[b.ally].pieces.warrior[2]}`,{ally:1}]);
    ask(s,j.chooser||4,'dmg',`${fname(4)} takes ${j.n} hit${j.n>1?'s':''}: choose what is damaged`,o); return;
  }
  const wi=s.map[c].findIndex(p=>p.f==j.f&&p.k==='w');
  if(wi>=0){ removeAt(s,c,wi,j.by,ctx); j.n--; return; }
  const rest=s.map[c].filter(p=>p.f==j.f&&(p.k==='b'||p.k==='t'));
  if(!rest.length){ j.n=0; return; }
  const kinds=[...new Set(rest.map(p=>p.ty))];
  if(kinds.length==1||j.n>=rest.length){ removeAt(s,c,s.map[c].indexOf(rest[0]),j.by,ctx); j.n--; return; }
  ask(s,j.chooser||j.f,'hit',`${fname(j.f)} must lose ${j.n} more piece${j.n>1?'s':''} in clearing ${c}. Which one first?`,kinds.map(ty=>[FAC[j.f].pieces[ty][2],ty]));
}

// ---------- answering prompts ----------
function answer(s,v){
  const p=s.prompt; s.prompt=null; const b=s.battle;
  switch(p.kind){
  case 'sell': if(v) ask(s,4,'sellOk',`${fname(b.def)} asks for your help in clearing ${b.c} (+1 point, you take no hits).`,[['Help them',1],['Refuse',0]]); break;
  case 'sellOk': if(v){ b.sell=true; addScore(s,4,1); log(s,`${fname(4)} helps ${fname(b.def)} defend (+1)`); } break;
  case 'amb': if(v.guard!=null){ fromPerm(s,b.def,v.guard); b.xA++; log(s,`${fname(b.def)} discards Guard: +1 hit`); }
    if(v.amb!=null){ fromHand(s,b.def,v.amb); spend(s,v.amb); log(s,`${fname(b.def)} plays an ambush!`); b.stage='counter'; } break;
  case 'counter': if(v!=null){ fromHand(s,b.att,v); spend(s,v); log(s,`${fname(b.att)} cancels the ambush`); b.stage='roll'; } break;
  case 'shield': if(v!=null){ const f=p.side==='D'?b.def:b.att; fromPerm(s,f,v); if(p.side==='D') b.diceD=0; else b.diceA=0; log(s,`${fname(f)} discards Shield: dice hits ignored`); } break;
  case 'hit': { const j=b.q[0], i=s.map[b.c].findIndex(q=>q.f==j.f&&q.ty===v); removeAt(s,b.c,i,j.by,{battle:true,defending:!!j.defending}); j.n--; break; }
  case 'dmg': { const j=b.q[0]; if(v.ally){ const i=s.map[b.c].findIndex(q=>q.f==b.ally&&q.k==='w'); removeAt(s,b.c,i,j.by,{battle:true}); b.allyLost++; }
    else { s.P[4].items[v.i].s='dmg'; b.dmg++; } j.n--; break; }
  case 'save': if(v==null){ s.save1=0; break; } fromHand(s,1,v); spend(s,v); place(s,1,homeOf(s),'warrior'); s.save1--; log(s,`${fname(1)} spends a card to save a golem to the home clearing`); break;
  case 'leader': { const P=s.P[2]; P.leader=v; LEADERS[v].cols.forEach((col,i)=>P.zones[col].push(DECK_SIZE+i)); log(s,`${fname(2)} new leader: ${LEADERS[v].n}`); enter3(s,2); break; }
  case 'emerg': emergency(s,v); s.step=2; enter2(s,2); break;
  case 'drop4': { const x=s.P[4].items.splice(v,1)[0]; s.items[x.k]=(s.items[x.k]||0)+1; log(s,`${fname(4)} drops a ${x.k} (back to the item supply)`); break; }
  case 'pay5': { fromHand(s,5,v); spend(s,v); const su=p.suit, n=onMap(s,5,'garden'+su), pts=TRACKS.glowcaps.pts[n]; addScore(s,5,pts); log(s,`${fname(5)} scores ${pts} for ${n} ${SN(su)} shrine${n==1?'':'s'}`); break; }
  case 'team': team4(s,v); break;
  }
}
function settle(s){
  for(let guard=0;guard<500&&s.phase==='play';guard++){
    if(s.prompt){ if(s.prompt.opts.length==1){ answer(s,s.prompt.opts[0][1]); continue; } break; }
    if(s.battle){ runBattle(s); continue; }
    if(s.save1>0){ const P=s.P[1], h=homeOf(s);
      if(P&&h&&P.hand.length&&P.supply.warrior>0){ ask(s,1,'save',`A golem was removed. Spend a card to put it in your home clearing (${h}) instead?`,[...P.hand.map(id=>[`Spend ${SN(CARDS[id].s)} ${CARDS[id].name}`,id]),['Don\'t save',null]]); continue; }
      s.save1=0; }
    f2Check(s); if(s.prompt) continue;
    break;
  }
  checkWin(s);
}
function emergency(s,c){ place(s,2,c,'nest'); for(let i=0;i<3;i++) place(s,2,c,'warrior',true); log(s,`${fname(2)} had no roosts: a roost and 3 warriors arrive in clearing ${c}`); }
function emergencySpots(s){
  const tot=c=>s.map[c].length;
  const ok=ALLC.filter(c=>freeSlots(s,c)>0&&canPlace(s,2,c));
  if(!ok.length||!s.P[2].supply.nest) return [];
  const mn=Math.min(...ok.map(tot)); return ok.filter(c=>tot(c)==mn);
}
function team4(s,g){ const P=s.P[4]; P.coalition=g; if(P.rel[g]==='h') P.rel[g]=0; log(s,`${fname(4)} teams up with ${fname(g)}: if they win, ${fname(4)} wins too`); }

// ---------- actions ----------
export function facOf(s,token){ if(!s.P) return 0; for(const f in s.P) if(s.P[f].token===token) return +f; return 0; }
const WINDOW=new Set(['next','answer','discard','buy','exchange','thief','census','price']);

export function apply(s,token,a){
  if(s.phase==='lobby') return lobbyAct(s,token,a);
  if(a.t==='cheat'){ cheat(s,a); settle(s); return; }
  need(s.phase==='play','The game is over');
  const f=facOf(s,token); need(f,'You are not seated in this game');
  if(s.prompt){ need(a.t==='answer'&&f==s.prompt.who,s.prompt.who==f?'Answer the question first':`Waiting for ${fname(s.prompt.who)} to decide`);
    const o=s.prompt.opts[a.i]; need(o,'Pick one of the choices'); answer(s,o[1]); settle(s); return; }
  need(a.t!=='answer','Nothing to answer');
  need(!s.battle,'A battle is being fought');
  need(f==cur(s),'Not your turn');
  const step=s.step;
  act(s,f,a);
  if(!WINDOW.has(a.t)&&!(a.via==='skirmish'||a.via==='march')) s.tf['p'+step]=true;
  settle(s);
}

function act(s,f,a){
  const P=s.P[f], c=a.c, nm=fname(f), step=s.step;
  const inStep=(n,msg)=>need(step==n,msg||`Only in your ${['','Dawn','Day','Dusk'][n]}`);
  const only=g=>need(f==g,`Only the ${FAC[g].short} can do that`);
  switch(a.t){
  // ----- turn flow -----
  case 'next':
    if(step==1){ begin1(s,f);
      if(f==2){ need(s.tf.added>=1||!P.hand.length,'Add 1 or 2 cards to your order list first');
        if(!onMap(s,2,'nest')){ const sp=emergencySpots(s);
          if(sp.length>1){ ask(s,2,'emerg','You have no roosts. Pick where a roost and 3 warriors arrive (a clearing with the fewest pieces):',sp.map(k=>[`Clearing ${k}`,k])); return; }
          if(sp.length==1) emergency(s,sp[0]); } }
      if(f==4&&s.tf.refresh>0) f4AutoRefresh(s);
      s.step=2; enter2(s,f); return; }
    if(step==2){
      if(f==2&&pendingCol(s)){ s.tf.ostart=true; const z=pendingCol(s), left=P.zones[z].filter(id=>!s.tf.od.includes(id));
        need(!left.some(id=>canOrder(s,id,z)),'You still have orders you can carry out — all orders are mandatory');
        collapse(s); return; }
      enter3(s,f); return; }
    if(!s.tf.drew){ endDraw(s,f); if(P.hand.length>5){ log(s,`${nm} must discard down to 5`); return; } }
    need(P.hand.length<=5,'Discard down to 5 cards first');
    if(f==4&&carried(s)>carryLimit(s)){ ask(s,4,'drop4',`You carry ${carried(s)} items but may carry ${carryLimit(s)}. Drop one:`,P.items.map((x,i)=>[`${x.k} (${x.s==='dmg'?'damaged':x.s==='up'?'ready':'used'})`,i]).filter(([,i])=>!(TRACK_ITEMS.includes(P.items[i].k)&&P.items[i].s!=='dmg'))); return; }
    nextTurn(s); return;
  case 'discard': inStep(3,'You can only throw cards away at the end of your turn'); need(s.tf.drew&&P.hand.length>5,'You only discard when you have more than 5 cards after drawing');
    fromHand(s,f,a.card); spend(s,a.card); log(s,`${nm} discarded a card`); return;

  // ----- shared: craft, battle, move, alternate win -----
  case 'craft': { const cd=CARDS[a.card];
    need(P.hand.includes(a.card),'That card is not in your hand'); need(cd.cost,'This card cannot be crafted');
    inStep(CRAFT_STEP[f],f==5?`The ${FAC[5].short} craft only in Dusk`:'Crafting happens in your Day');
    if(f==1) need(!s.tf.acted,`The ${FAC[1].short} must craft before taking actions`);
    if(f==2) need(!s.tf.ostart,`The ${FAC[2].short} must craft before carrying out orders`);
    if(f==4) need(!s.pawnF,'The Drifter can\'t craft in a forest');
    if(a.alt) only(6);
    else { if(cd.type==='perm') need(!P.zones.perm.some(id=>CARDS[id].name===cd.name),'You already have that card in front of you');
      if(cd.type==='item') need(s.items[cd.item]>0,`No ${cd.item} left in the item supply`); }
    const use=matchCost(craftAvail(s,f),cd.cost); need(use,f==4?'Not enough face-up hammers (they count as your clearing\'s suit)':f==6?'Not enough free dock spaces of those suits':'Not enough crafting pieces in clearings of those suits');
    if(f==4) flip(P,'hammer',cd.cost.length);
    else if(f==6){ need(P.box.money.length>=cd.cost.length,'Not enough pearls'); for(const k in use) for(let i=0;i<use[k];i++) P.box.track[k].push(P.box.money.pop()); }
    else for(const k in use) s.tf.cu[k]+=use[k];
    fromHand(s,f,a.card);
    if(a.alt){ spend(s,a.card); if(P.supply.warrior>0){ P.supply.warrior--; P.box.pay.push(6); } log(s,`${nm} crafted for payment (+1 to the till)`); return; }
    if(cd.type==='item'){ s.items[cd.item]--; const pts=f==2&&P.leader!=2?1:cd.pts; addScore(s,f,pts);
      if(f==4){ if(!addItem(s,cd.item)) s.items[cd.item]++; } else P.crafted.push(cd.item); spend(s,a.card); log(s,`${nm} crafted ${cd.item} (+${pts})`); }
    else if(cd.type==='perm'){ P.zones.perm.push(a.card); log(s,`${nm} crafted ${cd.name}`); }
    else { const n=wipeSuit(s,f,cd.s); spend(s,a.card); log(s,`${nm} played ${cd.name}: removed ${n} enemy pieces from every ${SN(cd.s)} clearing`); }
    return; }
  case 'battle':
    need(CL[c],'Pick a clearing');
    if(f==4){ inStep(2); need(pawnAt(s)==c,'The Drifter is not in that clearing'); need(s.map[c].some(p=>p.f==a.def)&&a.def!=4,'Nobody of that faction is there'); if(a.via) pay(s,4,'battle',a); else flip(P,'sword'); startBattle(s,{c,att:4,def:a.def,brutal:a.brutal,ally:a.ally}); return; }
    pay(s,f,'battle',a);
    need(a.def!=f&&s.map[c].some(p=>p.f==a.def),'Pick an enemy with pieces in that clearing');
    need(warriors(s,c,f)+(hired(s)==f&&a.def!=6?warriors(s,c,6):0)>0,'You need a warrior there'); startBattle(s,{c,att:f,def:a.def,brutal:a.brutal}); return;
  case 'move':
    if(f==4) return move4(s,a);
    need(CL[c]&&CL[a.to],'Pick two clearings');
    pay(s,f,'move',a);
    need(warriors(s,c,f)>=(a.n|0)&&(a.n|0)>0,'Not enough warriors there');
    need(moveOk(s,f,c,a.to),has(PATHS,c,a.to)||has(RIVER,c,a.to)?(s.burned.includes(a.to)?'That clearing is burned out':'You must control the clearing you leave or the one you enter (the river is only for the Guild)'):'Those clearings are not connected');
    moveWarriors(s,f,c,a.to,a.n); return;
  case 'activateDom': { inStep(2); need(P.dom==null,'You already have an alternate win card in play'); need(P.score>=10,'You need 10 or more points');
    const cd=CARDS[a.card]; need(cd?.type==='dom'&&P.hand.includes(a.card),'Not an alternate win card in your hand');
    if(f==4){ need(s.order.length>=4,`${fname(4)}'s alternate win only works with 4+ players`);
      const cand=others(s,4).filter(g=>s.P[g].dom==null), mn=Math.min(...cand.map(g=>s.P[g].score)), low=cand.filter(g=>s.P[g].score==mn);
      need(low.length,'Nobody to team up with'); fromHand(s,f,a.card); P.dom=a.card;
      if(low.length==1) team4(s,low[0]); else ask(s,4,'team','Several players are tied for fewest points. Team up with:',low.map(g=>[fname(g),g])); return; }
    fromHand(s,f,a.card); P.dom=a.card; log(s,`${nm} plays ${cd.name}: no more points, wins by the card only`); return; }
  case 'takeDom': { inStep(2); const i=s.domPool.indexOf(a.dom); need(i>=0,'That card is not beside the map');
    const pc=CARDS[a.pay], d=CARDS[a.dom]; need(P.hand.includes(a.pay),'Card not in hand');
    need(d.s==4?pc.s==4:suitOk(f,pc.s,d.s),`Spend a ${SN(d.s)} card to take it`);
    fromHand(s,f,a.pay); spend(s,a.pay); s.domPool.splice(i,1); P.hand.push(a.dom); log(s,`${nm} took ${d.name} from beside the map`); return; }

  // ----- permanent card abilities -----
  case 'census': { inStep(1); need(perms(s,f,'Census').includes(a.card),'You need Census in front of you');
    fromPerm(s,f,a.card); const n=ALLC.filter(k=>ruler(s,k)==f).length; addScore(s,f,n); log(s,`${nm} discards Census: +${n}`); return; }
  case 'thief': { inStep(1); const V=s.P[a.from]; need(a.from!=f&&V&&V.hand.length,'Pick a player with cards'); useOnce(s,f,a.card,'Thief');
    P.hand.push(V.hand.splice(rnd(V.hand.length),1)[0]); addScore(s,a.from,1); log(s,`${nm} takes a random card from ${fname(a.from)} (they score 1)`); return; }
  case 'exchange': { inStep(1); need(!s.tf.begun,'Exchange works only at the very start of your Dawn'); need(a.other!=f&&s.P[a.other],'Pick another player'); useOnce(s,f,a.card,'Exchange');
    draw(s,f,1); draw(s,a.other,1); log(s,`${nm} and ${fname(a.other)} each draw a card`); return; }
  case 'levy': { inStep(2); need(CL[c],'Pick a clearing'); const i=s.map[c].findIndex(p=>p.f==f&&p.k==='w'); need(i>=0,'You have no warrior there');
    useOnce(s,f,a.card,'Levy'); removeAt(s,c,i,f); draw(s,f,1); log(s,`${nm} uses Levy: removes a warrior, draws a card`); return; }
  case 'spy': inStep(2); need(a.other!=f&&s.P[a.other],'Pick another player'); useOnce(s,f,a.card,'Spy'); s.tf.spy=a.other; log(s,`${nm} looks at ${fname(a.other)}'s hand`); return;
  case 'begin': inStep(1); need(!s.tf.begun,'Already started'); begin1(s,f); return;

  // ----- Guild services (bought by others at the very start of their Dawn) -----
  case 'buy': { need(s.P[6]&&f!=6,'Buy from the Guild'); inStep(1); need(!s.tf.begun,'Services can only be bought at the very start of your Dawn');
    const G6=s.P[6], allowed=1+ALLC.filter(k=>[1,2,3].some(q=>count(s,k,6,p=>p.ty==='tpost'+q))&&s.map[k].some(p=>p.f==f)).length;
    need(s.tf.buys<allowed,`You can buy ${allowed} service${allowed>1?'s':''} this turn`);
    need(SERVICES[a.svc],'No such service'); if(a.svc==='C') need(f!=4,`${fname(4)} can't hire the Guild`);
    if(a.svc!=='A') need(!s.tf['svc'+a.svc],'Already bought');
    if(a.svc==='A') need(G6.hand.includes(a.card),'Pick a card from the Guild\'s hand');
    const price=G6.price[a.svc];
    if(f==4){ need(P.items.filter(x=>x.s==='up').length>=price,`Needs ${price} face-up items`);
      for(let i=0;i<price;i++){ const x=['bag','coins','tea','crossbow','hammer','sword','torch','boots'].map(k=>P.items.find(y=>y.k===k&&y.s==='up')).find(Boolean); x.s='down'; if(G6.supply.warrior>0){ G6.supply.warrior--; G6.box.pay.push(6); } } }
    else { need(P.supply.warrior>=price,`Needs ${price} warriors in your supply`); P.supply.warrior-=price; for(let i=0;i<price;i++) G6.box.pay.push(f); }
    s.tf.buys++; s.tf['svc'+a.svc]=true;
    if(a.svc==='A'){ G6.hand.splice(G6.hand.indexOf(a.card),1); P.hand.push(a.card); }
    if(a.svc==='B') s.tf.river=true; if(a.svc==='C') s.tf.hire=true;
    log(s,`${nm} buys from the Guild: ${SERVICES[a.svc]} (paid ${price})`); return; }

  // ----- Ironbark (1) -----
  case 'woodAll': only(1); inStep(1); need(!s.tf.begun,'Timber was already placed this turn'); begin1(s,1); return;
  case 'build': { only(1); const ty=a.ty; need(['mill','shop','post'].includes(ty),'Pick a building'); need(CL[c],'Pick a clearing');
    need(ruler(s,c)==1,'You must control that clearing'); need(freeSlots(s,c)>0,'No empty slot there'); need(P.supply[ty]>0,'None of those left');
    need(canPlace(s,1,c),'You can\'t place there');
    const k=onMap(s,1,ty), cost=TRACKS.ironbark.cost[k];
    const seen=new Set([c]), q=[c], cubes=[];
    while(q.length){ const x=q.shift(); s.map[x].forEach(p=>{ if(p.f==1&&p.ty==='wood') cubes.push(x); });
      for(const y of nbrs(x)) if(!seen.has(y)&&ruler(s,y)==1){ seen.add(y); q.push(y); } }
    need(cubes.length>=cost,`Needs ${cost} timber reachable through clearings you control (you have ${cubes.length})`);
    pay(s,1,'build',a);
    for(const x of cubes.slice(0,cost)){ const i=s.map[x].findIndex(p=>p.f==1&&p.ty==='wood'); s.map[x].splice(i,1); P.supply.wood++; }
    place(s,1,c,ty); const pts=TRACKS.ironbark.pts[ty][k]; addScore(s,1,pts); log(s,`${nm} built a ${FAC[1].pieces[ty][2]} in ${c} for ${cost} timber (+${pts})`); return; }
  case 'recruitAll': { only(1); need(!s.tf.recruit,'You already recruited this turn'); need(onMap(s,1,'post')>0,'You have no barracks');
    pay(s,1,'recruit',a); s.tf.recruit=true; let n=0;
    for(const k of ALLC) for(const p of s.map[k].filter(p=>p.f==1&&p.ty==='post')) if(place(s,1,k,'warrior',true)) n++;
    log(s,`${nm} recruited ${n}`); return; }
  case 'cube': { only(1); need(CL[c]&&count(s,c,1,p=>p.ty==='mill'),'Needs a sawmill there'); need(P.supply.wood>0,'All 8 timber are already on the map');
    const cd=CARDS[a.card]; need(P.hand.includes(a.card)&&suitOk(1,cd.s,CL[c].s),`Spend a ${SN(CL[c].s)} card`);
    pay(s,1,'cube',a); fromHand(s,1,a.card); spend(s,a.card); place(s,1,c,'wood'); log(s,`${nm} added 1 timber in ${c}`); return; }
  case 'extraAct': { only(1); inStep(2); const cd=CARDS[a.card]; need(P.hand.includes(a.card)&&cd.s==4,'Needs a Moon card');
    fromHand(s,1,a.card); spend(s,a.card); P.acts++; s.tf.acted=true; log(s,`${nm} spent a Moon card for +1 action`); return; }

  // ----- Moth Court (2) -----
  case 'addOrder': { only(2); inStep(1); begin1(s,2); need(COLS.includes(a.z),'Pick a column'); need(s.tf.added<2,'You may add at most 2 cards');
    const cd=CARDS[a.card]; need(P.hand.includes(a.card),'Card not in hand'); if(cd.s==4) need(s.tf.added4<1,'At most one Moon card per turn');
    fromHand(s,2,a.card); P.zones[a.z].push(a.card); s.tf.added++; if(cd.s==4) s.tf.added4++; log(s,`${nm} adds a ${SN(cd.s)} card to the order list`); return; }
  case 'order': { only(2); inStep(2); const z=colOf(P,a.card), pc=pendingCol(s);
    need(z,'That card is not in your order list'); need(!s.tf.od.includes(a.card),'That order is already done this turn');
    need(z===pc,'Carry out the orders column by column, left to right');
    const su=CARDS[a.card].s; need(CL[c]&&(su==4||CL[c].s==su),`This order must happen in a ${SN(su)} clearing`);
    if(z==='recruit'){ need(count(s,c,2,p=>p.ty==='nest'),'Needs one of your roosts there'); const n=P.leader==3?2:1; need(P.supply.warrior>=n,'Not enough warriors in your supply');
      need(canPlace(s,2,c),'You can\'t place there'); for(let i=0;i<n;i++) place(s,2,c,'warrior'); log(s,`${nm} rallies ${n} in ${c}`); }
    if(z==='move'){ need(moveOk(s,2,c,a.to),'You must control the clearing you leave or the one you enter'); moveWarriors(s,2,c,a.to,a.n); }
    if(z==='battle') startBattle(s,{c,att:2,def:a.def});
    if(z==='build'){ need(ruler(s,c)==2,'You must control that clearing'); need(!count(s,c,2,p=>p.ty==='nest'),'Only 1 roost per clearing'); place(s,2,c,'nest'); log(s,`${nm} raises a roost in ${c}`); }
    s.tf.ostart=true; s.tf.od.push(a.card); return; }

  // ----- Thorn Uprising (3) -----
  case 'revolt': { only(3); inStep(1); need(CL[c],'Pick a clearing'); begin1(s,3); need(!s.tf.spread,'You can\'t revolt after you started spreading support');
    need(tokenIn(s,c),'Needs your banner there'); const su=CL[c].s; need(P.supply['base'+su]>0,`Your ${SN(su)} hideout is already on the map`);
    need(CL[c].slots-(s.ruins[c]?1:0)-s.map[c].filter(p=>p.k==='b'&&p.f==3).length>0,'No slot for a hideout there');
    paySup(s,su,2);
    for(let i=s.map[c].length-1;i>=0;i--) if(s.map[c][i].f!=3) removeAt(s,c,i,3);
    place(s,3,c,'base'+su); const n=ALLC.filter(k=>CL[k].s==su&&tokenIn(s,k)).length; let w=0; for(let i=0;i<n;i++) if(place(s,3,c,'warrior',true)) w++;
    if(P.supply.warrior>0){ P.supply.warrior--; P.officers++; }
    log(s,`🔥 ${nm} revolts in ${c}: enemies removed, hideout built, ${w} sprites and a captain`); return; }
  case 'spread': { only(3); inStep(1); need(CL[c],'Pick a clearing'); begin1(s,3); need(!tokenIn(s,c),'There is already a banner there'); need(P.supply.support>0,'No banners left');
    need(canPlace(s,3,c),'You can\'t place there');
    const mine=ALLC.filter(k=>tokenIn(s,k)); need(!mine.length||mine.some(k=>has(PATHS,k,c)),'Must be next to one of your banners');
    const n=10-P.supply.support, extra=s.order.some(g=>g!=3&&warriors(s,c,g)>=3)?1:0, cost=TRACKS.thorns.cost[n]+extra;
    paySup(s,CL[c].s,cost); s.tf.spread=true; place(s,3,c,'support'); const pts=TRACKS.thorns.pts[n]; addScore(s,3,pts);
    log(s,`${nm} raises a banner in ${c} for ${cost} backer${cost>1?'s':''} (+${pts})`); return; }
  case 'addSup': only(3); inStep(2); fromHand(s,3,a.card); P.zones.sup.push(a.card); log(s,`${nm} adds a backer`); return;
  case 'train': { only(3); inStep(2); const cd=CARDS[a.card]; need(P.hand.includes(a.card),'Card not in hand');
    need([1,2,3].some(k=>onMap(s,3,'base'+k)&&suitOk(3,cd.s,k)),'Spend a card matching a hideout on the map'); need(P.supply.warrior>0,'No sprites left');
    fromHand(s,3,a.card); spend(s,a.card); P.supply.warrior--; P.officers++; log(s,`${nm} trains a captain`); return; }
  case 'recruit3': { only(3); need(CL[c]&&count(s,c,3,p=>p.k==='b'),'Needs your hideout there'); need(P.supply.warrior>0,'No sprites left'); need(canPlace(s,3,c),'You can\'t place there');
    pay(s,3,'recruit',a); place(s,3,c,'warrior'); log(s,`${nm} recruits in ${c}`); return; }
  case 'swap': { only(3); need(CL[c]&&warriors(s,c,3)>0,'Needs your sprite there'); need(!tokenIn(s,c),'There is already a banner there'); need(P.supply.support>0,'No banners left');
    need(canPlace(s,3,c),'You can\'t place there'); pay(s,3,'swap',a);
    const n=10-P.supply.support; s.map[c].splice(s.map[c].findIndex(p=>p.f==3&&p.k==='w'),1); P.supply.warrior++; place(s,3,c,'support');
    const pts=TRACKS.thorns.pts[n]; addScore(s,3,pts); log(s,`${nm} swaps a sprite for a banner in ${c} (+${pts})`); return; }

  // ----- The Drifter (4) -----
  case 'refresh': { only(4); inStep(1); begin1(s,4); need(s.tf.refresh>0,'No refreshes left'); const x=P.items[a.i]; need(x&&x.s==='down','Pick a used (face-down) item'); x.s='up'; s.tf.refresh--; return; }
  case 'repair': { only(4); inStep(2); const x=P.items[a.i]; need(x&&x.s==='dmg','Pick a damaged item'); flip(P,'hammer'); x.s='up'; log(s,`${nm} repairs ${x.k}`); return; }
  case 'shoot': { only(4); inStep(2); const pc=pawnAt(s); need(pc,'The Drifter is in a forest'); need(a.def!=4&&s.map[pc].some(p=>p.f==a.def),'Nobody of that faction is here');
    let i=s.map[pc].findIndex(p=>p.f==a.def&&p.k==='w');
    if(i<0) i=s.map[pc].findIndex(p=>p.f==a.def&&(a.ty?p.ty===a.ty:p.k!=='p'));
    need(i>=0,'Nothing to shoot'); flip(P,'crossbow'); const p=removeAt(s,pc,i,4); log(s,`${nm} shoots ${fname(a.def)}'s ${FAC[a.def].pieces[p.ty][2]}`); return; }
  case 'search': { only(4); inStep(2); const pc=pawnAt(s); need(pc&&s.ruins[pc],'No ruins here'); flip(P,'torch');
    const k=s.ruins[pc]; addItem(s,k); delete s.ruins[pc]; addScore(s,4,1); log(s,`${nm} searches the ruins in ${pc}: found ${k} (+1)`); return; }
  case 'quest': { only(4); inStep(2); const qi=P.quests.indexOf(a.q); need(qi>=0,'No such quest');
    const [qs,i1,i2]=QUESTS[a.q], pc=pawnAt(s); need(pc&&CL[pc].s==qs,`Must be in a ${SN(qs)} clearing`);
    const nd={}; [i1,i2].forEach(k=>nd[k]=(nd[k]||0)+1); for(const k in nd) need(faceUp(P,k)>=nd[k],`Needs ${nd[k]} face-up ${k}`);
    for(const k in nd) flip(P,k,nd[k]);
    P.quests.splice(qi,1); P.qdone[qs]++; addScore(s,4,P.qdone[qs]); if(s.questDeck.length) P.quests.push(s.questDeck.shift()); draw(s,4,1);
    log(s,`${nm} completes a ${SN(qs)} quest (+${P.qdone[qs]}) and draws a card`); return; }
  case 'help': { only(4); inStep(2); const pc=pawnAt(s); need(pc,'The Drifter is in a forest'); const g=a.to;
    need(g!=4&&s.P[g]&&s.map[pc].some(p=>p.f==g),'Pick a player in your clearing');
    const cd=CARDS[a.card]; need(P.hand.includes(a.card)&&suitOk(4,cd.s,CL[pc].s),`Give a ${SN(CL[pc].s)} card`);
    const x=P.items[a.i]; need(x&&x.s==='up','Turn a face-up item face down to help');
    if(a.item) need(s.P[g].crafted.includes(a.item),'They have no such crafted item');
    x.s='down'; fromHand(s,4,a.card); s.P[g].hand.push(a.card);
    if(a.item){ s.P[g].crafted.splice(s.P[g].crafted.indexOf(a.item),1); addItem(s,a.item); }
    const r=P.rel[g], T=TRACKS.drifter;
    if(r===3) addScore(s,4,T.allyHelp);
    else if(r!=='h'){ s.tf.helps[g]=(s.tf.helps[g]||0)+1; if(s.tf.helps[g]>=T.need[r]){ P.rel[g]=r+1; s.tf.helps[g]=0; addScore(s,4,T.pts[r]); log(s,`${fname(g)} relationship: ${['neutral','step 1','step 2','allied'][r+1]} (+${T.pts[r]})`); } }
    log(s,`${nm} helps ${fname(g)}${a.item?` and takes their ${a.item}`:''}`); return; }
  case 'special': { only(4); inStep(2); const ch=P.char, pc=pawnAt(s); need(ch!==3,'Sellsword helps in other players\' battles — it has no action');
    need(pc,'The Drifter is in a forest');
    if(ch===0){ const V=s.P[a.from]; need(a.from!=4&&V&&s.map[pc].some(p=>p.f==a.from)&&warriors(s,pc,a.from)<3,'Pick a player here with fewer than 3 warriors');
      need(V.hand.length,'They have no cards'); flip(P,'torch'); P.hand.push(V.hand.splice(rnd(V.hand.length),1)[0]); log(s,`${nm} takes a random card from ${fname(a.from)}`); }
    if(ch===1){ const i=s.discard.indexOf(a.card); need(i>=0&&suitOk(4,CARDS[a.card].s,CL[pc].s),`Pick a ${SN(CL[pc].s)} card from the discard pile`);
      flip(P,'torch'); P.hand.push(s.discard.splice(i,1)[0]); log(s,`${nm} takes a card from the discard pile`); }
    if(ch===2){ flip(P,'torch'); let n=0; for(const x of P.items) if(n<3&&x.s==='dmg'){ x.s='up'; n++; } log(s,`${nm} repairs ${n} items and ends the Day`); enter3(s,4); }
    if(ch===4){ flip(P,'torch'); P.items.splice(P.items.findIndex(x=>x.k==='torch'&&x.s==='down'),1); s.burned.push(pc); let n=0;
      for(let i=s.map[pc].length-1;i>=0;i--) if(s.map[pc][i].k==='b'){ const p=removeAt(s,pc,i,0,{lose:true}); if(p.f!=4){ addScore(s,4,1); n++; } }
      log(s,`🔥 ${nm} burns clearing ${pc}: ${n} buildings destroyed, nothing may enter it again`); }
    if(ch===5){ need(a.att!=a.def&&a.att!=4&&a.def!=4&&s.P[a.att]&&s.P[a.def]&&s.map[pc].some(p=>p.f==a.att)&&s.map[pc].some(p=>p.f==a.def)&&warriors(s,pc,a.att)>0,'Pick two other players who both have pieces here (the attacker needs a warrior)');
      flip(P,'torch'); startBattle(s,{c:pc,att:a.att,def:a.def,trick:true}); }
    return; }

  // ----- Glowcap Cult (5) -----
  case 'zA': case 'zB': case 'zC': { only(5); inStep(1); need(CL[c],'Pick a clearing'); begin1(s,5); need(CL[c].s==P.target,`Zealot actions only in ${SN(P.target)} (favored) clearings`);
    const cost=Math.max(0,{zA:2,zB:2,zC:3}[a.t]-(P.strong?1:0)); need(P.zealots>=cost,`Needs ${cost} zealots`);
    const payZ=()=>{ P.zealots-=cost; P.supply.warrior+=cost; };
    if(a.t==='zA'){ if(a.mode==='move'){ need(warriors(s,c,5)>=(a.n|0)&&(a.n|0)>0,'Not enough warriors there'); need(moveOk(s,5,c,a.to),'You must control the start or the end, and they must be connected');
        payZ(); moveWarriors(s,5,c,a.to,a.n); s.tf.zbat=a.to; return; }
      need(warriors(s,c,5)>0,'You need a warrior there'); need(a.def!=5&&s.map[c].some(p=>p.f==a.def),'Pick an enemy here'); payZ(); startBattle(s,{c,att:5,def:a.def}); return; }
    if(a.t==='zB'){ const i=s.map[c].findIndex(p=>p.f==a.def&&p.f!=5&&p.k==='w'); need(i>=0,'Pick an enemy warrior here'); need(canPlace(s,5,c),'You can\'t place there'); need(P.supply.warrior>0,'No warriors left');
      payZ(); removeAt(s,c,i,5); need(place(s,5,c,'warrior',true),'No warriors left'); log(s,`${nm} converts a ${fname(a.def)} warrior in ${c}`); return; }
    const i=s.map[c].findIndex(p=>p.f==a.def&&p.f!=5&&p.k==='b'&&(!a.ty||p.ty===a.ty)); need(i>=0,'Pick an enemy building here'); need(P.supply['garden'+CL[c].s]>0,'No shrine of that suit left'); need(canPlace(s,5,c),'You can\'t place there');
    payZ(); removeAt(s,c,i,5); place(s,5,c,'garden'+CL[c].s); log(s,`${nm} replaces a building in ${c} with a shrine`); return; }
  case 'reveal': { only(5); inStep(2,'Cards are revealed in your Day'); const cd=CARDS[a.card]; need(P.hand.includes(a.card),'Card not in hand');
    const u=a.use;
    if(u==='garden'){ need(CL[c]&&cd.s==CL[c].s,'The card must match the clearing (Moon is not wild for you)'); need(ruler(s,c)==5,'You must control that clearing'); place(s,5,c,'garden'+cd.s); log(s,`${nm} reveals a card: shrine in ${c}`); }
    else if(u==='warrior'){ need(CL[c]&&cd.s==CL[c].s,'The card must match the clearing (Moon is not wild for you)'); place(s,5,c,'warrior'); log(s,`${nm} reveals a card: warrior in ${c}`); }
    else if(u==='score'){ need(cd.s!=4,'Moon cards can only gain a zealot'); need(onMap(s,5,'garden'+cd.s)>0,`You need a ${SN(cd.s)} shrine on the map`); need(!s.tf.sc[cd.s],`You already scored ${SN(cd.s)} this turn`); need(P.hand.length>=2,'You need another card to spend');
      s.tf.sc[cd.s]=1; fromHand(s,5,a.card); P.zones.rev.push(a.card);
      ask(s,5,'pay5','Spend which card to score?',P.hand.map(id=>[`${SN(CARDS[id].s)} ${CARDS[id].name}`,id]),{suit:cd.s}); return; }
    else if(u==='zealot'){ need(cd.s==4,'Only a Moon card gains a zealot'); need(P.supply.warrior>0,'No warriors left'); P.supply.warrior--; P.zealots++; log(s,`${nm} reveals a Moon card: +1 zealot`); }
    else throw 'Pick what the card does';
    fromHand(s,5,a.card); P.zones.rev.push(a.card); return; }

  // ----- Reedwater Guild (6) -----
  case 'draw6': only(6); inStep(2); pay(s,6,'draw',a); draw(s,6,1); log(s,`${nm} commits a pearl to draw a card`); return;
  case 'recruit6': only(6); inStep(2); need(RIVER_CLEARINGS.includes(c),'Only in a river clearing (2, 4, 7, 9, 10)'); need(P.supply.warrior>0,'No frogs left'); need(canPlace(s,6,c),'You can\'t place there');
    need(P.box.money.length,'No pearls'); spendMoney(s); place(s,6,c,'warrior'); log(s,`${nm} spends a pearl to recruit in ${c}`); return;
  case 'post': { only(6); inStep(2); need(CL[c],'Pick a clearing'); const k=ruler(s,c); need(k,'The clearing needs a controller'); need(![1,2,3].some(q=>count(s,c,6,p=>p.ty==='tpost'+q)),'There is already a dock there');
    const ty='tpost'+CL[c].s; need(P.supply[ty]>0,`No ${SN(CL[c].s)} docks left`); need(canPlace(s,6,c),'You can\'t place there');
    need(P.box.money.filter(o=>o==k).length>=2,`Needs 2 pearls that belong to ${fname(k)} (who controls it)`);
    spendMoney(s,k); spendMoney(s,k); const n=3-P.supply[ty]; place(s,6,c,ty); place(s,6,c,'warrior',true);
    const pts=TRACKS.guild.pts[n]; addScore(s,6,pts); log(s,`${nm} opens a dock in ${c} (+${pts})`); return; }
  case 'price': only(6); inStep(3,'Prices are set in your Dusk'); need(SERVICES[a.svc]&&TRACKS.guild.prices.includes(a.v),'Prices are 1–4'); P.price[a.svc]=a.v; return;
  default: throw 'Unknown action';
  }
}
// shortcut: picks the matching-suit backers before Moon ones automatically
function paySup(s,su,n){ const P=s.P[3]; const pick=[...P.zones.sup.filter(id=>CARDS[id].s==su),...P.zones.sup.filter(id=>CARDS[id].s==4)].slice(0,n);
  need(pick.length>=n,`Needs ${n} ${SN(su)} backer${n>1?'s':''} (Moon counts)`);
  pick.forEach(id=>{ P.zones.sup.splice(P.zones.sup.indexOf(id),1); spend(s,id); }); }

function lobbyAct(s,token,a){
  const seat=s.seats.find(x=>x.token===token); need(seat,'Not in room');
  if(a.t==='pick'){ need(!(a.fac&&s.seats.some(x=>x.fac==a.fac&&x!==seat)),'Taken'); seat.fac=a.fac||null; seat.opt={}; }
  else if(a.t==='opt'){ seat.opt={...seat.opt,[a.k]:typeof a.v==='string'?a.v.slice(0,2):a.v|0}; }
  else if(a.t==='start'){ need(token===s.host,'Only the host can start'); startGame(s); }
  else throw 'Unknown action';
}
// Test table only: free edits that skip the rules.
function cheat(s,a){
  need(s.test,'Cheats only work on the test table');
  const P=s.P[a.f];
  switch(a.k){
  case 'card': P.hand.push(a.card); break;
  case 'draw': draw(s,a.f,a.n||1); break;
  case 'score': P.score=Math.max(0,Math.min(29,P.score+a.n)); break;
  case 'piece': { const def=FAC[a.f].pieces[a.ty]; P.supply[a.ty]=Math.max(P.supply[a.ty],1); P.supply[a.ty]--; s.map[a.c].push({f:a.f,ty:a.ty,k:def[0]}); break; }
  case 'item': P.items.push({k:a.item,s:'up'}); break;
  case 'refresh': s.tf.cu={1:0,2:0,3:0}; s.tf.used={}; s.tf.recruit=false; s.tf.mv=0; if(a.f==1) P.acts=3; if(a.f==3){ P.officers+=2; s.tf.off=P.officers; }
    if(P.items) P.items.forEach(x=>x.s='up'); if(a.f==5) P.zealots+=3; if(a.f==6) for(let i=0;i<3;i++) P.box.money.push(6); break;
  case 'turn': s.prompt=null; s.battle=null; s.turn=s.order.indexOf(a.f); startTurn(s); break;
  case 'ruins': { const ri=['bag','boots','hammer','sword']; RUIN_CLEARINGS.forEach((c,i)=>s.ruins[c]=ri[i]); break; }
  default: throw 'Unknown cheat';
  }
  log(s,`🧪 test: ${a.k} (${fname(a.f)})`);
}

export function selfTest(){
  const s={map:{},ruins:{},tf:{}}; for(let c=1;c<=12;c++) s.map[c]=[];
  s.map[1]=[{f:1,k:'w'},{f:2,k:'w'}]; console.assert(ruler(s,1)==2,'Moths win ties');
  s.map[2]=[{f:1,k:'w'},{f:3,k:'w'}]; console.assert(ruler(s,2)==0,'tie = nobody');
  s.map[3]=[{f:1,k:'w'},{f:1,k:'w'},{f:5,k:'b'}]; console.assert(ruler(s,3)==5,'shrine rules');
  console.assert(matchCost({1:1,2:0,3:2},[3,'any','any'])!==null,'any cost');
  console.assert(matchCost({1:1,2:0,3:0},[2])===null,'missing suit');
  console.assert(CARDS.filter(c=>c.type!=='fixed').length===54,'54-card deck');
}
