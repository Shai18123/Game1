// All names, cards, map and faction data. Rules use numeric ids; names are display only.
export const NET_VERSION = 10;
export const V = 10; // cache-bust: bump with every release (also in index.html and imports)

export const SUITS = {
  1:{n:'Sun',   c:'#e9b949', i:'☀'},
  2:{n:'Ember', c:'#e0674f', i:'▲'},
  3:{n:'Brook', c:'#4f9de6', i:'≈'},
  4:{n:'Moon',  c:'#a98be8', i:'☾'}, // wild
};
const SN = k => SUITS[k].n;

// ---- cards ----
export const CARDS = [];
function add(s,type,name,cost,extra={},n=1){for(let i=0;i<n;i++)CARDS.push({id:CARDS.length,s,type,name,cost,...extra})}
const item=(s,name,cost,it,pts)=>add(s,'item',name,cost,{item:it,pts,text:`Item: ${it}, ${pts} pt${pts>1?'s':''}`});
// Moon (wild)
add(4,'ambush','Ambush',null,{text:'Works in any clearing'},2);
add(4,'dom','Claim of the Corners',null,{text:'Win if you rule 2 opposite corners at start of turn'});
item(4,'Bag',[3],'bag',1); item(4,'Boots',[2],'boots',1); item(4,'Sword',[1,1],'sword',2); item(4,'Crossbow',[1],'crossbow',1);
add(4,'perm','Shield',[1],{text:'In a battle, discard to ignore all dice hits you take'},2);
add(4,'perm','Guard',[3],{text:'When defending, discard to deal +1 hit'},2);
add(4,'perm','Brutal',[1,1],{text:'Attacking: may deal +1 hit, defender scores 1'},2);
add(4,'perm','Census',['any','any','any','any'],{text:'Start of turn: discard to score 1 per clearing you rule'});
// Sun
add(1,'ambush','Ambush',null,{text:`${SN(1)} clearings only`});
add(1,'dom',`Claim of the ${SN(1)}`,null,{text:`Win if you rule 3 ${SN(1)} clearings at start of turn`});
item(1,'Bag',[3],'bag',1); item(1,'Tea',[3],'tea',2); item(1,'Boots',[2],'boots',1); item(1,'Coins',[2,2],'coins',3); item(1,'Sword',[1,1],'sword',2); item(1,'Hammer',[1],'hammer',2);
add(1,'perm','Thief',[3,3,3],{text:'Start of turn: take a random card from another player; they score 1'},2);
add(1,'perm','Levy',[1,2,3],{text:'Once in Phase 2: remove one of your warriors to draw a card'},3);
add(1,'once',`Sunfall`,[1,1,1],{text:`Remove ALL enemy pieces in every ${SN(1)} clearing`});
// Ember
add(2,'ambush','Ambush',null,{text:`${SN(2)} clearings only`});
add(2,'dom',`Claim of the ${SN(2)}`,null,{text:`Win if you rule 3 ${SN(2)} clearings at start of turn`});
item(2,'Bag',[3],'bag',1); item(2,'Tea',[3],'tea',2); item(2,'Boots',[2],'boots',1); item(2,'Coins',[2,2],'coins',3);
add(2,'perm','Skirmish',[2,2],{text:'At start of Phase 2 you may start a battle'},2);
add(2,'perm','Exchange',[2,2],{text:'Start of turn: you and another player each draw a card'},2);
add(2,'perm','March',[2,2],{text:'At start of Phase 3 you may take one move'},2);
add(2,'once',`Wildfire`,[2,2,2],{text:`Remove ALL enemy pieces in every ${SN(2)} clearing`});
// Brook
add(3,'ambush','Ambush',null,{text:`${SN(3)} clearings only`});
add(3,'dom',`Claim of the ${SN(3)}`,null,{text:`Win if you rule 3 ${SN(3)} clearings at start of turn`});
item(3,'Bag',[3],'bag',1); item(3,'Tea',[3],'tea',2); item(3,'Boots',[2],'boots',1); item(3,'Coins',[2,2],'coins',3); item(3,'Sword',[1,1],'sword',2); item(3,'Crossbow',[1],'crossbow',1);
add(3,'perm','Scouts',[3,3],{text:'When attacking, ambush cards don\'t affect you'},2);
add(3,'perm','Spy',[3],{text:'Once in Phase 2: look at another player\'s hand'},2);
add(3,'once',`Flood`,[3,3,3],{text:`Remove ALL enemy pieces in every ${SN(3)} clearing`});
export const DECK_SIZE = CARDS.length; // 54
add(4,'fixed','Royal Seal',null,{text:'Moth Court fixed edict'},2); // ids 54,55

export const QUESTS = [
  [1,'tea','coins'],[1,'tea','boots'],[1,'torch','hammer'],[1,'boots','bag'],[1,'torch','tea'],
  [2,'torch','sword'],[2,'tea','boots'],[2,'torch','tea'],[2,'torch','crossbow'],[2,'sword','sword'],
  [3,'torch','sword'],[3,'boots','boots'],[3,'boots','bag'],[3,'torch','crossbow'],[3,'sword','sword']];
export const ITEM_SUPPLY = {bag:2,boots:2,crossbow:1,hammer:1,sword:2,tea:2,coins:2};
export const LEADERS = [
  {n:'The Warlord',  cols:['move','battle'],t:'+1 hit when attacking'},
  {n:'The Architect',cols:['move','build'], t:'+1 pt when you remove a building/token in battle'},
  {n:'The Patron',   cols:['recruit','move'],t:'Crafted items give full points'},
  {n:'The Herald',   cols:['recruit','battle'],t:'Each rally places 2 warriors'}];
export const CHARS = [
  {n:'Pilgrim',  items:['boots','torch','tea','sword'],t:'Take a random card from a player in your clearing'},
  {n:'Mender',   items:['boots','torch','bag','hammer'],t:'Take a matching-suit card from the discard'},
  {n:'Warden',   items:['boots','torch','crossbow','sword'],t:'Repair 3 items, then end Phase 2'},
  {n:'Sellsword',items:['boots','torch','sword','sword'],t:'Defenders may hire you (+1 pt, swords add to their cap)'},
  {n:'Firebrand',items:['boots','boots','torch','crossbow'],t:'Torch a clearing: destroy all buildings, nothing can enter'},
  {n:'Trickster',items:['coins','torch','boots'],t:'Pick attacker & defender, roll, you assign hits'}];

// ---- map ----
export const CL = [null,
  {x:120,y:105,s:1,slots:1},{x:500,y:85,s:2,slots:2},{x:880,y:105,s:3,slots:2},
  {x:330,y:255,s:2,slots:2},{x:115,y:385,s:3,slots:2},{x:480,y:395,s:1,slots:2},
  {x:740,y:340,s:3,slots:3},{x:890,y:440,s:1,slots:2},{x:600,y:555,s:3,slots:2},
  {x:120,y:640,s:2,slots:1},{x:380,y:675,s:1,slots:2},{x:880,y:645,s:2,slots:1}];
export const PATHS = [[1,2],[1,4],[1,5],[2,3],[3,4],[3,8],[4,6],[5,6],[5,10],[6,7],[6,9],[6,10],[7,8],[7,12],[8,12],[9,11],[9,12],[10,11]];
export const RIVER = [[2,4],[4,7],[7,9],[9,10]];
export const RUIN_CLEARINGS = [4,5,6,8];
export const CORNERS = [[1,12],[3,10]];
// Forests (only the Drifter may stand in one): clearings on its edge and forests next to it
export const FORESTS = {
  A:{cl:[1,2,3,4],adj:['B','C']}, B:{cl:[1,4,5,6],adj:['A','C','D']}, C:{cl:[3,4,6,7,8],adj:['A','B','F','G']},
  D:{cl:[5,6,10],adj:['B','E']}, E:{cl:[6,9,10,11],adj:['D','F']}, F:{cl:[6,7,9,12],adj:['C','E','G']}, G:{cl:[7,8,12],adj:['C','F']}};
export const RIVER_CLEARINGS = [2,4,7,9,10];

// ---- every number printed on the faction boards (rules section 10). Change them here. ----
export const TRACKS = {
  ironbark:{ cost:[0,1,2,3,3,4],                       // cube cost of the 1st..6th building of a type
    pts:{mill:[0,1,2,3,4,5], shop:[0,2,2,3,4,5], post:[0,1,2,3,3,4]},
    drawAt:{post:[3,5]} },                             // draw bonus once this many barracks are on the map
  moths:{ pts:[0,0,1,2,3,4,4,5], drawAt:[3,6] },        // points by roosts on the map (index = count)
  thorns:{ cost:[1,1,1,2,2,2,3,3,3,3], pts:[1,1,2,2,2,2,4,4,5,6] }, // by banner # placed
  drifter:{ need:[1,2,3], pts:[1,2,2], allyHelp:2 },     // helps needed / points for Neutral→1→2→Allied
  glowcaps:{ pts:[0,0,2,2,3,4], drawAt:{1:2,2:3,3:4} },  // points by shrines of that suit on the map
  guild:{ pts:[1,2,3], prices:[1,2,3,4] },               // 1st/2nd/3rd dock of a suit
};
export const SERVICES = {A:'Take a card from the Guild',B:'River pass (rivers are paths this turn)',C:'Hire the Guild (their pieces fight for you)'};

export const has=(list,a,b)=>list.some(([x,y])=>(x==a&&y==b)||(x==b&&y==a));
export const nbrs=(c,river)=>[...PATHS,...(river?RIVER:[])].filter(p=>p.includes(c)).map(p=>p[0]==c?p[1]:p[0]);

// ---- factions ---- pieces: type:[kind, count, display name, short label]
export const FAC = {
 1:{name:'Ironbark Legion',short:'Ironbark',color:'#e8833a',model:'warrior_1',look:'Stout golems of stacked logs with ember eyes',desc:'Builds sawmills, forges and barracks; runs on timber',
    pieces:{warrior:['w',25,'Golem'],wood:['t',8,'Timber','W'],mill:['b',6,'Sawmill','M'],shop:['b',6,'Forge','F'],post:['b',6,'Barracks','B'],home:['t',1,'Heartwood Keep','K']},
    craft:['shop'],zones:{perm:'Lasting cards'},counters:{}},
 2:{name:'Moth Court',short:'Moths',color:'#4a86e8',model:'warrior_2',look:'Velvet-winged moth nobles in blue regalia',desc:'Must obey a growing list of royal edicts',
    pieces:{warrior:['w',20,'Moth'],nest:['b',7,'Roost','R']},
    craft:['nest'],zones:{recruit:'Edict: Rally',move:'Edict: March',battle:'Edict: Strike',build:'Edict: Raise',perm:'Lasting cards'},counters:{}},
 3:{name:'Thorn Uprising',short:'Thorns',color:'#3fb27a',model:'warrior_3',look:'Small bramble sprites with leaf hoods and thorn spears',desc:'Raise banners, then rise up in revolt',
    pieces:{warrior:['w',10,'Sprite'],base1:['b',1,`Hideout (${SN(1)})`,'H'],base2:['b',1,`Hideout (${SN(2)})`,'H'],base3:['b',1,`Hideout (${SN(3)})`,'H'],support:['t',10,'Banner','✦']},
    craft:['support'],zones:{sup:'Backers',perm:'Lasting cards'},counters:{}},
 4:{name:'The Drifter',short:'Drifter',color:'#c9b27f',model:'pawn_4',look:'A hooded wanderer carrying a lantern',desc:'One lone traveller with items and errands',
    pieces:{pawn:['p',1,'Drifter','★']},craft:[],zones:{perm:'Lasting cards'},counters:{}},
 5:{name:'Glowcap Cult',short:'Glowcaps',color:'#c062b8',model:'warrior_5',look:'Mushroom folk with glowing violet caps',desc:'Reveals cards instead of spending them (expansion)',
    pieces:{warrior:['w',25,'Glowcap'],garden1:['b',5,`Shrine (${SN(1)})`,'S'],garden2:['b',5,`Shrine (${SN(2)})`,'S'],garden3:['b',5,`Shrine (${SN(3)})`,'S']},
    craft:['garden1','garden2','garden3'],zones:{rev:'Revealed',perm:'Lasting cards'},counters:{}},
 6:{name:'Reedwater Guild',short:'Guild',color:'#2fb3b8',model:'warrior_6',look:'Frog merchants in teal vests and reed hats',desc:'Sells services and rides the river (expansion)',
    pieces:{warrior:['w',15,'Frog'],tpost1:['t',3,`Dock (${SN(1)})`,'D'],tpost2:['t',3,`Dock (${SN(2)})`,'D'],tpost3:['t',3,`Dock (${SN(3)})`,'D']},craft:[],zones:{perm:'Lasting cards'},counters:{}},
};
// 3D model for each building/token type
export const PIECE_MODEL = {mill:'b_mill',shop:'b_forge',post:'b_barracks',nest:'b_roost',base1:'b_hideout',base2:'b_hideout',base3:'b_hideout',
  garden1:'b_shrine',garden2:'b_shrine',garden3:'b_shrine',tpost1:'b_dock',tpost2:'b_dock',tpost3:'b_dock',wood:'t_timber',home:'t_keep',support:'t_banner'};

// ---- plain-language help ----
export const PHASES = [{n:'Dawn',i:'🌅',t:'Start of turn'},{n:'Day',i:'☀️',t:'Main actions'},{n:'Dusk',i:'🌙',t:'End of turn'}];
// What to do in each phase. {t, chk}: chk ticks the step automatically (begun | drew | hand5).
const END={t:'Press “Finish turn”: you draw your cards automatically. Over 5 cards? Drag the extras onto 🗑 Discard.',chk:'drew'};
const BUY='Before Dawn starts you may buy Guild services in the panel (only at the very start).';
export const GUIDE = {
 1:[[{t:'Timber appears at every sawmill automatically when Dawn starts.',chk:'begun'},'Press “Done → Day”.'],
    ['Craft first: drag a card onto ⚒ Craft (needs forges in clearings of the card’s colors). You can’t craft after your first action.','You have 3 actions. Each costs 1: 👣 move twice · ⚔ battle · 🏠 build (pays timber) · 🛡 recruit at every barracks (once per turn) · 🪵 spend a card for 1 timber at a sawmill.','Drag a ☾ Moon card onto “+1 action” for one more.','Press “Done → Dusk”.'],
    [END]],
 2:[['Drag 1 or 2 cards onto your order columns (at most one ☾ Moon card). If you have no roosts, a roost + 3 moths arrive when you press Done.','Press “Done → Day”.'],
    ['Craft first (uses roosts).','Carry out every order, column by column, left to right, in a clearing of that card’s color: Rally · March · Strike · Raise. Select a clearing to see the order buttons.','If an order can’t be done, the list fails automatically: you lose points and pick a new leader.','Press “Done → Dusk”.'],
    ['You score for your roosts automatically.',END]],
 3:[['Revolt (2 matching backers) in a banner clearing, then raise banners next to your banners. You can’t revolt after raising a banner.','Press “Done → Day”.'],
    ['Craft (uses banners). Drag cards onto 📥 Backers, or onto “Train captain” (card matching a hideout).','Press “Done → Dusk”.'],
    ['One action per captain: 👣 move · ⚔ battle · 🛡 recruit at a hideout · 🚩 swap a sprite for a banner.',END]],
 4:[['Refresh items: 3 (+2 per tea). Click used items in your panel, or press Done to refresh automatically.','One free step: click a clearing or 🌲 forest next to you.','Press “Done → Day”.'],
    ['Each action turns items face down: 👢 move (2 if hostile warriors are there) · ⚔ battle · 🏹 shoot · 🔦 search ruins · 🔨 repair · 🧺 help · 📜 errand · character action.','In Day you can’t enter forests or craft in one.','Press “Done → Dusk”.'],
    ['In a forest? All items are repaired.',END]],
 5:[['Your favored suit updates automatically from the spent pile.','Spend zealots in favored-suit clearings: 2 = move+battle or battle · 2 = convert a warrior · 3 = swap a building for a shrine (1 less when strong).','Press “Done → Day”.'],
    ['Reveal cards (drag them): shrine · warrior · score a suit (spend a 2nd card) · ☾ Moon = +1 zealot. Moon is not wild for you.','Press “Done → Dusk”.'],
    ['Revealed cards return to your hand. Craft with shrines.',END]],
 6:[['The till pays you automatically: score 1 per 2 saved pearls (if you have a dock), then the till becomes pearls.','Press “Done → Day”.'],
    ['Each pearl: 👣 move · ⚔ battle · 🂠 draw. Recruit in a river clearing (1 pearl). Dock: 2 pearls of whoever controls the clearing.','Craft with docks (or craft any card for +1 to the till).','Press “Done → Dusk”.'],
    ['Set your service prices (1–4).','Press “Finish turn” — you draw no cards in Dusk.']],
};
export const POWERS = {
 1:['Only you may put pieces in your Keep clearing.','When an enemy removes a golem, you may spend a card to put it in the Keep instead.','Your Day gives you 3 actions (+1 for each Moon card you spend). Building costs timber reached through clearings you control.'],
 2:['You rule clearings where you are tied (but not empty ones).','Crafted items give you only 1 point (except under The Patron).','You must do every edict each turn. If one fails, the court collapses: lose 1 point per Moon card in the edicts, discard them, and pick a new ruler.'],
 3:['When defending you use the higher die.','Anger rule: anyone who removes your banner or walks into a banner clearing must give you a matching card as a backer.','Backers are a separate pile, not your hand, and are only spent for their own color.','Losing a hideout throws away backers of its color and halves your captains.'],
 4:['Just one Drifter. It can never be removed and moves no matter who rules.','Items: face up = ready, face down = used, damaged = broken.','Battle hits damage your items. With no good sword you take +1 hit.','Helping a faction makes friends. Hurting them makes them hostile.'],
 5:['Moon cards are NOT wild for you.','You rule every clearing with one of your shrines.','Glowcaps removed while defending become devotees.','Losing a shrine throws away a random card from your hand.'],
 6:['Rivers count as paths for you.','Everyone can see your hand.','Other players pay you pearls for services: take a card, use rivers, or hire your frogs.','Losing a dock halves your pearls.'],
};
export const HELP = [
 ['🏆 Goal','Be the first to reach 30 points. Or play a Claim card (needs 10+ points) and complete it.'],
 ['🌲 The board','12 round clearings joined by dirt paths. The blue river is a fast road only the Reedwater Guild can use for free.'],
 ['🎨 Colors','Every clearing has a color: ☀ Sun (yellow), ▲ Ember (red), ≈ Brook (blue). Cards have the same colors. ☾ Moon cards are wild and count as any color — except for the Glowcap Cult.'],
 ['👑 Who rules','Whoever has the most warriors + buildings in a clearing rules it. A colored ring on the ground shows who.'],
 ['🔄 Your turn','Three phases: 🌅 Dawn → ☀️ Day → 🌙 Dusk. The box on the left of the board tells you exactly what to do. Press “Done” to go on.'],
 ['👣 Moving','Click a clearing with your warriors, then click a glowing clearing next to it (or drag from one to the other). Pick how many. You must rule where you leave or where you arrive. Every move is paid for the way your faction’s rules say.'],
 ['🃏 Cards','Drag a card from your hand onto a target: ⚒ Craft and whatever your faction can do with it. Greyed targets show why they’re not allowed right now. The small colored squares at the bottom of a card are its craft cost: you need that many crafting buildings in clearings of those colors.'],
 ['⚔ Battles','Select a clearing and press Attack. Questions (ambush, shields, which piece to lose) pop up for whoever must decide. Then two dice roll: the attacker deals the higher number, the defender the lower.'],
 ['🔢 Numbers','Left column = score track (0–30). “🂠 3” next to a player = how many cards they hold. White bubbles on the board = how many warriors stand there.'],
];
