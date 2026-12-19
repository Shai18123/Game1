// Room networking over public MQTT relays. Host-authoritative: host applies actions and broadcasts state.
import {NET_VERSION,FAC} from './data.js?v=10';
import {apply,newState,startGame} from './rules.js?v=10';

const APP = 'clr-7f3a9c2e5b1d4a8e9f60/v1';
const RELAYS = [
  {url:'wss://public.cloud.shiftr.io', username:'public', password:'public'},
  {url:'wss://broker.emqx.io:8084/mqtt'},
  {url:'wss://broker.hivemq.com:8884/mqtt'},
];
const rid=()=>Math.random().toString(36).slice(2,10);
const params=new URLSearchParams(location.search);
const TK='clr-token'+(params.get('p')||''); // ?p=2 gives a second identity in the same browser

// shared game context; ui reads it, onChange/toast/setNet/setErr are filled in by ui
export const G = {
  S:null, isHost:false, local:false, room:(location.hash.slice(1)||'').toUpperCase(),
  token:localStorage.getItem(TK)||(()=>{const t=rid()+rid(); localStorage.setItem(TK,t); return t})(),
  myName:localStorage.getItem('clr-name')||'', verBad:false,
  onChange(){}, toast(){}, setNet(){}, setErr(){},
};
let clients=[], seen=new Set(), joinTimer, roomTimer;
const topic=sub=>`${APP}/${G.room}/${sub}`;
export const relaysUp=()=>clients.filter(c=>c.connected).length;
export const seated=()=>G.S&&(G.S.seats||[]).some(x=>x.token===G.token);

function connect(){
  if(clients.length) return;
  RELAYS.forEach(r=>{
    const c=mqtt.connect(r.url,{username:r.username,password:r.password,clientId:'clr_'+rid(),reconnectPeriod:3000,connectTimeout:8000,clean:true});
    c.on('connect',()=>{ c.subscribe(topic('#')); G.setNet(); onRelayUp(); });
    c.on('close',()=>G.setNet()); c.on('error',()=>{});
    c.on('message',(t,m)=>{ let o; try{o=JSON.parse(m.toString())}catch(e){return} if(!o.mid||seen.has(o.mid))return; seen.add(o.mid); onMsg(t.split('/').pop(),o); });
    clients.push(c);
  });
  setTimeout(()=>{ if(!relaysUp()) G.setErr('E1','no relay reachable'); },9000);
}
function send(sub,o,retain){ o.mid=rid(); const m=JSON.stringify(o); clients.forEach(c=>c.connected&&c.publish(topic(sub),m,{retain:!!retain})); }
function onRelayUp(){
  G.setErr('');
  if(G.isHost){ broadcast(); return; }
  send('join',{token:G.token,name:G.myName,ver:NET_VERSION});
  clearTimeout(roomTimer); clearTimeout(joinTimer);
  roomTimer=setTimeout(()=>{ if(!G.S) G.setErr('E2','room not found'); },5000);
  joinTimer=setTimeout(()=>{ if(!seated()) G.setErr('E3','host did not answer in 10s'); },10000);
}
function onMsg(sub,o){
  if(sub==='state'){ if(G.isHost) return;
    if(o.st.ver!==NET_VERSION){ G.verBad=true; G.onChange(); return; }
    if(G.S&&o.st.seq<G.S.seq) return; G.S=o.st; if(seated()) G.setErr(''); G.onChange(); return; }
  if(sub==='err'){ if(o.to===G.token) G.toast(o.msg); return; }
  if(!G.isHost) return;
  const S=G.S;
  if(sub==='join'){
    if(o.ver!==NET_VERSION){ send('err',{to:o.token,msg:'Version mismatch — reload the page'}); return; }
    if(S.phase==='lobby'&&!S.seats.some(x=>x.token===o.token)){
      if(S.seats.length>=6){ send('err',{to:o.token,msg:'Room is full'}); return; }
      S.seats.push({token:o.token,name:String(o.name||'Player').slice(0,20),fac:null,opt:{}});
    } else if(S.phase!=='lobby'&&!S.seats.some(x=>x.token===o.token)) send('err',{to:o.token,msg:'Game already started'});
    broadcast(); return; }
  if(sub==='act') hostApply(o.token,o.a);
}
function hostApply(tok,a){
  const backup=JSON.stringify(G.S);
  try{ apply(G.S,tok,a); G.S.seq++; broadcast(); }
  catch(e){ G.S=JSON.parse(backup); const msg=typeof e==='string'?e:(e.message||'error'); if(tok===G.token) G.toast(msg); else send('err',{to:tok,msg}); if(typeof e!=='string') console.error(e); }
}
function broadcast(){
  localStorage.setItem(G.local?'clr-test':'clr-host-'+G.room,JSON.stringify(G.S));
  if(!G.local) send('state',{st:G.S},true); // shortcut: full state (incl. hands) goes to everyone; UI hides others' cards
  G.onChange();
}
export function act(a){ if(G.isHost) hostApply(G.token,a); else send('act',{token:G.token,a}); }

export function createRoom(){
  G.room=Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random()*32|0]).join('');
  G.isHost=true; G.S=newState(G.token); G.S.seats.push({token:G.token,name:G.myName,fac:null,opt:{}});
  location.hash=G.room; connect(); broadcast();
}
export function joinRoom(code){ G.room=code.toUpperCase().trim(); if(!G.room) return; location.hash=G.room; boot(); }

// Test table: everything local, one browser plays every faction (token = "test-<fac>").
export function startTest(facs,opts={}){
  G.room='TEST'; G.local=G.isHost=true; location.hash='TEST';
  const S=newState('test-'+facs[0]);
  S.seats=facs.map(f=>({token:'test-'+f,name:FAC[f].short,fac:f,opt:opts[f]||{}}));
  startGame(S,{test:true}); G.S=S; G.token='test-'+S.order[S.turn]; broadcast();
}
export function testAs(f){ G.token='test-'+f; G.onChange(); }

export function boot(){
  if(!G.room){ G.onChange(); return; }
  if(G.room==='TEST'){ const t=localStorage.getItem('clr-test'); if(t&&JSON.parse(t).ver===NET_VERSION){ G.local=G.isHost=true; G.S=JSON.parse(t); G.token='test-'+G.S.order[G.S.turn]; } else { G.room=''; location.hash=''; } G.onChange(); return; }
  const saved=localStorage.getItem('clr-host-'+G.room);
  if(saved&&JSON.parse(saved).host===G.token&&JSON.parse(saved).ver===NET_VERSION){ G.isHost=true; G.S=JSON.parse(saved); }
  connect(); G.onChange();
}
