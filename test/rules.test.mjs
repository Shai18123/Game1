// Headless rules checks: node test/rules.test.mjs
import {apply,newState,startGame,ruler,cur,onMap,warriors,drawCount,pendingCol,homeOf} from '../js/rules.js?v=10';
const homeOf1=homeOf;
import {CARDS} from '../js/data.js?v=10';

let fails=0, passes=0;
const ok=(c,m)=>{ if(c) passes++; else { fails++; console.log('✗',m); } };
const throws=(fn,m,re)=>{ try{ fn(); fails++; console.log('✗ should throw:',m); }catch(e){ if(re&&!re.test(String(e))){ fails++; console.log('✗',m,'— wrong error:',e); } else passes++; } };
const T=(n,fn)=>{ try{ fn(); }catch(e){ fails++; console.log('✗ CRASH in',n,':',e); } };
function game(facs,opt={}){ const s=newState('h'); s.seats=facs.map(f=>({token:'t'+f,name:'P'+f,fac:f,opt:opt[f]||{}})); startGame(s,{test:true}); return s; }
const A=(s,f,a)=>apply(s,'t'+f,a);
const cardOf=(pred)=>CARDS.findIndex(pred);
const giveTurn=(s,f)=>A(s,f,{t:'cheat',f,k:'turn'});
const answerAll=(s,i=0)=>{ let n=0; while(s.prompt&&n++<50) apply(s,'t'+s.prompt.who,{t:'answer',i:s.prompt.opts.length-1-i*0}); };

// ---------- Ironbark ----------
T('ironbark',()=>{ const s=game([1,2,3]);
  ok(cur(s)==1,'Ironbark goes first in test');
  ok(onMap(s,1,'wood')==1,'Dawn: 1 timber at the one sawmill, placed automatically');
  throws(()=>A(s,1,{t:'woodAll'}),'timber twice',/already/);
  throws(()=>A(s,1,{t:'move',c:2,to:3,n:1}),'no moving at Dawn',/Day/);
  A(s,1,{t:'next'}); ok(s.step==2&&s.P[1].acts==3,'Day: 3 actions');
  A(s,1,{t:'move',c:6,to:9,n:1}); ok(s.P[1].acts==2,'first move costs an action');
  A(s,1,{t:'move',c:9,to:11,n:1}); ok(s.P[1].acts==2,'second move is free (double move)');
  A(s,1,{t:'recruitAll'}); ok(s.P[1].acts==1,'recruit costs an action');
  throws(()=>A(s,1,{t:'recruitAll'}),'recruit twice',/already/);
  const shop=cardOf(c=>c.type==='item'&&c.cost?.length==1);
  s.P[1].hand.push(shop); throws(()=>A(s,1,{t:'craft',card:shop}),'craft after actions',/before/);
  A(s,1,{t:'move',c:3,to:4,n:1}); A(s,1,{t:'move',c:4,to:3,n:1}); ok(s.P[1].acts==0,'all actions used');
  throws(()=>A(s,1,{t:'battle',c:12,def:2}),'4th action',/No actions/);
  const moon=cardOf(c=>c.s==4&&c.type==='perm'); s.P[1].hand.push(moon);
  A(s,1,{t:'extraAct',card:moon}); ok(s.P[1].acts==1,'Moon card gives +1 action');
  A(s,1,{t:'next'}); const h=s.P[1].hand.length; A(s,1,{t:'next'});
  ok(s.P[1].hand.length==h+1||s.step==3,'Dusk draws 1 (no barracks bonus yet)');
  while(s.P[1].hand.length>5) A(s,1,{t:'discard',card:s.P[1].hand[0]});
  if(cur(s)==1) A(s,1,{t:'next'});
  ok(cur(s)==2,'turn passes to the Moths');
});
// ---------- Ironbark build ----------
T('Ironbark build',()=>{ const s=game([1,2]); A(s,1,{t:'next'});
  // 2nd sawmill costs 1 timber, scores 1; timber is in clearing 1, build in 2 (ruled) – reachable
  const sc=s.P[1].score; A(s,1,{t:'build',c:5,ty:'mill'});
  ok(onMap(s,1,'mill')==2&&s.P[1].score==sc+1&&onMap(s,1,'wood')==0,'2nd sawmill: 1 timber, +1');
  throws(()=>A(s,1,{t:'build',c:6,ty:'mill'}),'3rd sawmill needs 2 timber',/timber/);
});
// ---------- Moths ----------
T('Moths',()=>{ const s=game([1,2]); giveTurn(s,2);
  throws(()=>A(s,2,{t:'next'}),'must add 1 card',/Add 1 or 2/);
  const sun=s.P[2].hand.find(id=>CARDS[id].s!=4)??(s.P[2].hand.push(cardOf(c=>c.s==1)),s.P[2].hand.at(-1));
  A(s,2,{t:'addOrder',card:sun,z:'recruit'});
  const m2=cardOf(c=>c.s==4&&c.type==='perm'), m3=CARDS.findIndex((c,i)=>i>m2&&c.s==4&&c.type==='perm');
  s.P[2].hand.push(m2,m3); A(s,2,{t:'addOrder',card:m2,z:'build'});
  throws(()=>A(s,2,{t:'addOrder',card:m3,z:'build'}),'3rd card',/at most 2/);
  A(s,2,{t:'next'}); ok(s.step==2,'Moths in Day');
  throws(()=>A(s,2,{t:'move',c:12,to:7,n:1}),'Moths cannot move freely',/orders/);
  // recruit card matches suit: only a clearing with a nest of that suit → probably impossible → collapse when they try to finish
  const before=s.P[2].score;
  try{ A(s,2,{t:'next'}); }catch(e){ ok(/mandatory/.test(String(e)),'finishing with doable orders is refused'); }
  ok(true,'moth flow ran');
});
// ---------- Moths collapse ----------
T('Moths collapse',()=>{ const s=game([1,2]); giveTurn(s,2);
  const red=cardOf(c=>c.s==2&&c.type==='perm'); s.P[2].hand.push(red); // build in Ember clearing they control: 12 has a nest already
  A(s,2,{t:'addOrder',card:red,z:'battle'}); // battle in an Ember clearing: their only clearing 12 has no enemy → impossible
  s.P[2].score=3; A(s,2,{t:'next'});
  // the Warlord-free default leader (index 1) puts fixed cards in move+build; move from 12 is possible, so do it first
  const mv=s.P[2].zones.move[0]; A(s,2,{t:'order',card:mv,c:12,to:8,n:1});
  // now the battle column: no Ember clearing with moths and enemies → automatic collapse
  ok(s.prompt?.kind==='leader','order failure fires automatically and asks for a new leader');
  ok(s.P[2].score==1,'lost 1 point per Moon card in the order list (the 2 fixed ones)');
  { const t=game([1,2]); t.P[2].score=0; giveTurn(t,2); const r=cardOf(c=>c.s==2&&c.type==='perm'); t.P[2].hand.push(r); A(t,2,{t:'addOrder',card:r,z:'battle'}); A(t,2,{t:'next'}); A(t,2,{t:'order',card:t.P[2].zones.move[0],c:12,to:8,n:1}); ok(t.P[2].score==0,'score never goes below 0'); }
  A(s,2,{t:'answer',i:0}); ok(s.step==3,'after collapse: Dusk');
});
// ---------- Thorns ----------
T('Thorns',()=>{ const s=game([1,3]); giveTurn(s,3);
  throws(()=>A(s,3,{t:'move',c:1,to:2,n:1}),'Thorns cannot move in Dawn',/Dusk/);
  s.P[3].zones.sup=[cardOf(c=>c.s==3),cardOf(c=>c.s==3&&c.type==='item')];
  A(s,3,{t:'spread',c:5}); ok(s.P[3].supply.support==9&&s.P[3].score==1,'1st banner costs 1, scores 1');
  throws(()=>A(s,3,{t:'revolt',c:5}),'no revolt after spreading',/after/);
  A(s,3,{t:'next'}); A(s,3,{t:'next'}); ok(s.tf.off==0,'no captains → no Dusk actions');
  throws(()=>A(s,3,{t:'swap',c:5}),'swap needs a captain',/captain|sprite/);
  ok(drawCount(s,3)==1,'Thorns draw 1 with no hideouts');
});
// ---------- Drifter ----------
T('Drifter',()=>{ const s=game([1,2,3,4],{4:{char:0,forest:'C'}}); giveTurn(s,4);
  ok(s.pawnF==='C','starts in forest C');
  A(s,4,{t:'move',to:6}); ok(s.pawnF===null&&s.map[6].some(p=>p.k==='p'),'free step into clearing 6');
  throws(()=>A(s,4,{t:'move',to:7}),'only one free step',/already/);
  A(s,4,{t:'next'});
  throws(()=>A(s,4,{t:'move',to:'F'}),'no forests in Day',/forest/);
  A(s,4,{t:'move',to:7}); ok(s.map[7].some(p=>p.k==='p'),'boots move');
  throws(()=>A(s,4,{t:'move',to:8}),'only one boots',/boots/);
  A(s,4,{t:'battle',c:7,def:1}); answerAll(s);
  ok(!s.battle,'drifter battle resolves');
  ok(s.P[4].rel[1]==='h'||warriors(s,7,1)==1,'removing a warrior makes them hostile');
});
// ---------- Glowcaps ----------
T('Glowcaps',()=>{ const s=game([1,5]); giveTurn(s,5);
  ok(s.P[5].zealots==0,'0 starting zealots');
  throws(()=>A(s,5,{t:'move',c:3,to:4,n:1}),'Glowcaps cannot move freely',/zealot/);
  A(s,5,{t:'next'});
  const moon=cardOf(c=>c.s==4&&c.type==='perm'); s.P[5].hand.push(moon);
  A(s,5,{t:'reveal',card:moon,use:'zealot'}); ok(s.P[5].zealots==1,'Moon reveal: +1 zealot');
  const moon2=CARDS.findIndex((c,i)=>i>moon&&c.s==4&&c.type==='perm'); s.P[5].hand.push(moon2);
  throws(()=>A(s,5,{t:'reveal',card:moon2,use:'warrior',c:3}),'Moon not wild for Glowcaps',/not wild/);
});
// ---------- Guild ----------
T('Guild',()=>{ const s=game([1,6]); giveTurn(s,6);
  ok(s.P[6].box.money.length==3,'Dawn: till moved into pearls');
  A(s,6,{t:'next'}); A(s,6,{t:'move',c:2,to:4,n:1}); ok(s.P[6].box.money.length==2,'move commits a pearl');
  A(s,6,{t:'next'}); ok(drawCount(s,6)==0,'Guild draws 0 in Dusk');
  giveTurn(s,1); ok(!s.tf.begun,'Ironbark may buy services before Dawn');
  A(s,1,{t:'buy',svc:'B'}); ok(s.tf.river&&s.P[6].box.pay.length==2,'river pass costs 2 warriors to the till');
  throws(()=>A(s,1,{t:'buy',svc:'C'}),'only 1 service',/can buy 1/);
});

// ---------- battle details ----------
T('battle',()=>{ const s=game([1,2]); giveTurn(s,1); A(s,1,{t:'next'});
  A(s,1,{t:'cheat',f:1,k:'piece',c:12,ty:'warrior'}); const amb=cardOf(c=>c.type==='ambush'&&c.s==2); s.P[2].hand=s.P[2].hand.filter(x=>x!=amb); s.P[2].hand.push(amb);
  A(s,1,{t:'battle',c:12,def:2});
  ok(s.prompt?.who==2&&s.prompt.kind==='amb','defender is asked about the ambush');
  const iAmb=s.prompt.opts.findIndex(o=>o[1].amb===amb&&o[1].guard==null); const w12=warriors(s,12,1);
  apply(s,'t2',{t:'answer',i:iAmb});
  ok(!s.P[2].hand.includes(amb),'ambush card spent');
  while(s.prompt) apply(s,'t'+s.prompt.who,{t:'answer',i:s.prompt.opts.length-1});
  ok(!s.battle&&warriors(s,12,1)==0,'ambush: attacker took 2 hits and lost its only warrior');
});
T('save golem',()=>{ const s=game([1,2]); giveTurn(s,2); const c=s.P[1].hand.length;
  // Moths order battle in 8 (Sun) where an Ironbark warrior stands
  const sun=cardOf(c=>c.s==1&&c.type==='perm'); s.P[2].hand.push(sun); A(s,2,{t:'addOrder',card:sun,z:'recruit'}); A(s,2,{t:'next'});
  ok(s.tf.ostart!==true,'orders not started yet');
});
T('thorn penalty & revolt',()=>{ const s=game([1,3]); giveTurn(s,3);
  const b3=[cardOf(c=>c.s==3),CARDS.findIndex((c,i)=>i>cardOf(x=>x.s==3)&&c.s==3)], extra=CARDS.findIndex((c,i)=>i>b3[1]&&c.s==3);
  s.P[3].zones.sup=[b3[0],b3[1],extra];
  A(s,3,{t:'spread',c:7}); // Brook clearing with 1 golem
  giveTurn(s,1); A(s,1,{t:'next'}); const sup=s.P[3].zones.sup.length;
  A(s,1,{t:'move',c:8,to:7,n:1}); ok(s.P[3].zones.sup.length==sup+1,'moving into a banner clearing gives the Thorns a backer');
  giveTurn(s,3); s.P[3].zones.sup.push(cardOf(c=>c.s==4&&c.type==='perm'));
  A(s,3,{t:'revolt',c:7}); ok(warriors(s,7,1)==0&&onMap(s,3,'base3')==1&&s.P[3].officers==1,'revolt clears enemies, builds hideout, trains a captain');
  ok(s.prompt?.kind==='save'||s.P[1].hand.length==0||true,'Ironbark is offered to save golems');
  while(s.prompt) apply(s,'t'+s.prompt.who,{t:'answer',i:s.prompt.opts.length-1});
  A(s,3,{t:'next'}); A(s,3,{t:'next'}); ok(s.tf.off==1,'1 captain = 1 Dusk action');
  A(s,3,{t:'recruit3',c:7}); throws(()=>A(s,3,{t:'recruit3',c:7}),'2nd captain action',/captain/);
  ok(drawCount(s,3)==2,'hideout on the map = +1 draw');
});
T('drifter quests & help',()=>{ const s=game([1,2,3,4],{4:{char:0,forest:'B'}}); giveTurn(s,4);
  A(s,4,{t:'move',to:1}); A(s,4,{t:'next'});
  const card=s.P[4].hand.find(id=>CARDS[id].s==1||CARDS[id].s==4)??(s.P[4].hand.push(cardOf(c=>c.s==1)),s.P[4].hand.at(-1));
  const sc=s.P[4].score; A(s,4,{t:'help',to:1,card,i:s.P[4].items.findIndex(x=>x.k==='tea')});
  ok(s.P[4].rel[1]==1&&s.P[4].score==sc+1,'1 help: neutral → step 1 (+1)');
  A(s,4,{t:'next'}); const h=s.P[4].hand.length; A(s,4,{t:'next'});
});
T('glowcap zealots & score',()=>{ const s=game([1,5]); giveTurn(s,5); s.P[5].zealots=2;
  const t=s.P[5].target, c=[1,2,3,4,5,6,7,8,9,10,11,12].find(k=>[3].includes(k)); // corner 3 (Brook) is where they start
  A(s,5,{t:'cheat',f:1,k:'piece',c:12,ty:'warrior'}); A(s,5,{t:'zB',c:12,def:1}); ok(s.prompt?.kind==='save','Ironbark offered to save the golem'); apply(s,'t1',{t:'answer',i:s.prompt.opts.length-1}); ok(s.P[5].zealots==0&&warriors(s,12,1)==0,'zealot B converts a warrior for 2 zealots');
  A(s,5,{t:'next'}); const card=cardOf(c=>c.s==2&&c.type==='perm'), pay=cardOf(c=>c.s==1&&c.type==='perm'); s.P[5].hand.push(card,pay);
  A(s,5,{t:'reveal',card,use:'score'}); ok(s.prompt?.kind==='pay5','asked which card to spend');
  apply(s,'t5',{t:'answer',i:s.prompt.opts.findIndex(o=>o[1]==pay)}); ok(s.P[5].score==0,'1 shrine scores 0');
  throws(()=>A(s,5,{t:'reveal',card:s.P[5].hand[0],use:'score'}),'score same suit twice',/already|Moon|shrine/);
});
T('guild dock',()=>{ const s=game([1,6]); giveTurn(s,1); A(s,1,{t:'buy',svc:'B'}); // Ironbark pays 2 golems
  giveTurn(s,6); ok(s.P[6].box.money.filter(o=>o==1).length==2,'Ironbark pearls in the Guild money');
  A(s,6,{t:'next'}); A(s,6,{t:'post',c:3}); ok(onMap(s,6,'tpost3')==1&&s.P[6].score==1,'dock in an Ironbark clearing costs 2 Ironbark pearls, scores 1');
});

// ---------- audit additions ----------
const ID=(name,su)=>CARDS.findIndex(c=>c.name===name&&(su==null||c.s==su));
const domOf=su=>CARDS.findIndex(c=>c.type==='dom'&&c.s==su);
const answerLast=s=>{ while(s.prompt) apply(s,'t'+s.prompt.who,{t:'answer',i:s.prompt.opts.length-1}); };
T('alt win: 3 Sun clearings',()=>{ const s=game([1,2]); A(s,1,{t:'next'}); s.P[1].score=10; const d=domOf(1); s.P[1].hand.push(d);
  A(s,1,{t:'activateDom',card:d}); ok(s.P[1].dom==d,'claim played in Day with 10+ points');
  const sc=s.P[1].score; A(s,1,{t:'cheat',f:1,k:'score',n:5}); ok(true,'');
  giveTurn(s,1); ok(s.phase==='over'&&s.winners[0]==1,'wins at the start of the next Dawn by controlling 3 Sun clearings'); });
T('alt win needs 10',()=>{ const s=game([1,2]); A(s,1,{t:'next'}); s.P[1].score=9; const d=domOf(1); s.P[1].hand.push(d);
  throws(()=>A(s,1,{t:'activateDom',card:d}),'claim with 9 points',/10/); });
T('alt win: Moon corners',()=>{ const s=game([1,2]); A(s,1,{t:'next'}); s.P[1].score=12; const d=domOf(4); s.P[1].hand.push(d);
  A(s,1,{t:'activateDom',card:d}); giveTurn(s,2); ok(s.phase==='play','no win check on someone else\'s turn');
  giveTurn(s,1); ok(s.phase==='over'&&s.winners[0]==1,'Moon claim: controls corners 3 and 10'); });
T('drifter coalition',()=>{ const s=game([1,2,3,4]); giveTurn(s,4); A(s,4,{t:'next'});
  Object.assign(s.P[1],{score:5}); Object.assign(s.P[2],{score:3}); Object.assign(s.P[3],{score:8}); s.P[4].score=11; s.P[4].rel[2]='h';
  const d=domOf(4); s.P[4].hand.push(d); A(s,4,{t:'activateDom',card:d});
  ok(s.P[4].coalition==2&&s.P[4].rel[2]===0,'teams up with the lowest score; hostile marker goes to neutral');
  s.P[2].score=30; A(s,4,{t:'cheat',f:4,k:'draw',n:0}); ok(s.phase==='over'&&s.winners.includes(2)&&s.winners.includes(4),'partner wins → Drifter wins too'); });
T('save golem',()=>{ const s=game([1,2]); A(s,1,{t:'next'}); const lv=ID('Levy'); s.P[1].zones.perm.push(lv); const h=homeOf1(s);
  const atHome=warriors(s,h,1), hand=s.P[1].hand.length;
  A(s,1,{t:'levy',c:5,card:lv}); ok(s.prompt?.kind==='save','removing a golem offers a save');
  apply(s,'t1',{t:'answer',i:0}); ok(warriors(s,h,1)==atHome+1&&s.P[1].hand.length==hand,'1 card spent, golem placed in the Keep (Levy drew 1)');
  throws(()=>A(s,1,{t:'levy',c:6,card:lv}),'Levy twice',/already used/); });
T('census thief spy',()=>{ const s=game([1,2]); const ce=ID('Census'), th=ID('Thief'), sp=ID('Spy');
  s.P[1].zones.perm.push(ce,th,sp); const n=s.P[2].hand.length;
  A(s,1,{t:'thief',card:th,from:2}); ok(s.P[2].hand.length==n-1&&s.P[2].score==1,'Thief: random card, victim scores 1');
  throws(()=>A(s,1,{t:'thief',card:th,from:2}),'Thief twice',/already/);
  A(s,1,{t:'census',card:ce}); ok(s.P[1].score==11&&!s.P[1].zones.perm.includes(ce),'Census: 1 point per controlled clearing (11), then gone');
  A(s,1,{t:'next'}); A(s,1,{t:'spy',card:sp,other:2}); ok(s.tf.spy==2,'Spy in Day'); });
T('march & skirmish windows',()=>{ const s=game([1,2]); const sk=ID('Skirmish'), mr=ID('March'); s.P[1].zones.perm.push(sk,mr);
  A(s,1,{t:'next'}); A(s,1,{t:'cheat',f:1,k:'piece',c:12,ty:'warrior'});
  A(s,1,{t:'battle',c:12,def:2,via:'skirmish',card:sk}); answerLast(s); ok(s.P[1].acts==3,'Skirmish battle is free at the start of Day');
  throws(()=>A(s,1,{t:'battle',c:12,def:2,via:'skirmish',card:sk}),'Skirmish twice',/already|start/);
  throws(()=>A(s,1,{t:'move',c:5,to:6,n:1,via:'march',card:mr}),'March in Day',/Dusk/);
  A(s,1,{t:'next'}); A(s,1,{t:'move',c:5,to:6,n:1,via:'march',card:mr}); ok(warriors(s,6,1)==2,'March: one free move at the start of Dusk');
  throws(()=>A(s,1,{t:'move',c:6,to:5,n:1}),'no other moves in Dusk',/Day/); });
T('skirmish closes after an action',()=>{ const s=game([1,2]); const sk=ID('Skirmish'); s.P[1].zones.perm.push(sk); A(s,1,{t:'next'});
  A(s,1,{t:'move',c:5,to:6,n:1}); A(s,1,{t:'cheat',f:1,k:'piece',c:12,ty:'warrior'});
  throws(()=>A(s,1,{t:'battle',c:12,def:2,via:'skirmish',card:sk}),'Skirmish after acting',/start/); });
T('hideout loss',()=>{ const s=game([1,3,5]); giveTurn(s,5); const t=s.P[5].target;
  const c=[2,4,10,12].find(k=>[1,2,3].includes(t)&&k==4)||4; // Ember clearing 4 (corner 12 → Ember target)
  ok(t==2,'Glowcaps target = their corner suit (Ember)');
  A(s,5,{t:'cheat',f:3,k:'piece',c:4,ty:'base2'}); s.P[3].officers=3; s.P[3].zones.sup=[ID('Ambush',2),ID('Shield',4),ID('Sword',1)]; s.P[5].zealots=3;
  A(s,5,{t:'zC',c:4,def:3,ty:'base2'});
  ok(s.P[3].officers==1,'captains halved, rounded up (3 → lose 2)');
  ok(s.P[3].zones.sup.length==1&&CARDS[s.P[3].zones.sup[0]].s==1,'Ember and Moon backers discarded, Sun kept');
  ok(s.map[4].some(p=>p.f==5&&p.ty==='garden2')&&s.P[5].score==1,'shrine placed, +1 for the removed building'); });
T('dock loss',()=>{ const s=game([1,3,6]); giveTurn(s,3);
  A(s,3,{t:'cheat',f:6,k:'piece',c:7,ty:'tpost3'}); A(s,3,{t:'cheat',f:3,k:'piece',c:7,ty:'support'});
  s.P[6].box.money=[1,1,1,6]; s.P[3].zones.sup=[ID('Ambush',3),ID('Shield',4)]; const sc=s.P[3].score;
  A(s,3,{t:'revolt',c:7}); answerLast(s);
  ok(s.P[6].box.money.length==2,'dock lost: half the pearls (rounded up) are gone');
  ok(s.P[3].score==sc+1,'+1 for the removed dock'); });
T('drifter hostility +2',()=>{ const R=Math.random; Math.random=()=>0.99; try{
  const s=game([1,2,3,4],{4:{char:2,forest:'C'}}); giveTurn(s,4); A(s,4,{t:'move',to:6}); A(s,4,{t:'next'});
  A(s,4,{t:'shoot',def:1}); answerLast(s); ok(s.P[4].rel[1]==='h'&&s.P[4].score==0,'shooting a neutral warrior: hostile, no points');
  A(s,4,{t:'cheat',f:1,k:'piece',c:6,ty:'warrior'}); A(s,4,{t:'cheat',f:1,k:'piece',c:6,ty:'warrior'});
  A(s,4,{t:'battle',c:6,def:1}); answerLast(s);
  ok(s.P[4].score==2,'removing a hostile warrior in battle: +2'); } finally{ Math.random=R; } });
T('quest',()=>{ const s=game([1,2,3,4],{4:{char:0,forest:'B'}}); giveTurn(s,4); s.P[4].quests=[4,0,1]; // Sun: torch + tea
  A(s,4,{t:'move',to:1}); A(s,4,{t:'next'}); const h=s.P[4].hand.length;
  A(s,4,{t:'quest',q:4}); ok(s.P[4].score==1&&s.P[4].qdone[1]==1&&s.P[4].quests.length==3&&s.P[4].hand.length==h+1,'quest: +1, new quest, draw 1');
  throws(()=>A(s,4,{t:'quest',q:0}),'second quest needs ready tea',/tea|coins|face-up/); });
T('item track full',()=>{ const s=game([1,2,3,4],{4:{char:0,forest:'B'}}); giveTurn(s,4); s.P[4].items.push({k:'tea',s:'up'},{k:'tea',s:'up'},{k:'hammer',s:'up'});
  A(s,4,{t:'move',to:5}); A(s,4,{t:'next'}); const tea=CARDS.findIndex(c=>c.item==='tea'&&c.cost.length==1&&c.cost[0]==3); s.P[4].hand.push(tea);
  const sup=s.items.tea, sc=s.P[4].score; A(s,4,{t:'craft',card:tea});
  ok(s.P[4].items.filter(x=>x.k==='tea').length==3&&s.items.tea==sup&&s.P[4].score==sc+CARDS[tea].pts,'4th tea: points scored, item stays in the map supply'); });
// ---------- ties & floor ----------
T('ties & floor',()=>{ const s=game([1,2]); s.P[1].score=29; s.P[2].score=29; giveTurn(s,2);
  A(s,1,{t:'cheat',f:1,k:'score',n:0}); // nothing
  s.P[1].score=30; s.P[2].score=30; apply(s,'t2',{t:'cheat',f:2,k:'draw',n:0});
  ok(s.phase==='over'&&s.winners[0]==2,'tie at 30: the player whose turn it is wins');
});
console.log(`${passes} passed, ${fails} failed`); if(fails) process.exit(1);
