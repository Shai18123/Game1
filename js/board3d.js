// 3D forest board (three.js). Mounted once; update() only rebuilds the pieces layer.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CSS2DRenderer, CSS2DObject} from 'three/addons/renderers/CSS2DRenderer.js';
import {CL,PATHS,FAC,SUITS,PIECE_MODEL,RUIN_CLEARINGS,FORESTS,V} from './data.js?v=10';
import {ruler} from './rules.js?v=10';

const WC = c => new THREE.Vector3((CL[c].x-500)/50, 0, (CL[c].y-370)/50);
// a forest's spot = the middle of the clearings around it (only the Drifter can stand there)
const FPOS = Object.fromEntries(Object.entries(FORESTS).map(([k,f])=>[k,f.cl.reduce((v,c)=>v.add(WC(c)),new THREE.Vector3()).divideScalar(f.cl.length)]));
const W = c => typeof c==='string'?FPOS[c].clone():WC(c);
const P2 = (x,y) => new THREE.Vector3((x-500)/50, 0, (y-370)/50);
const RIVER_PTS = [P2(470,-120),W(2),W(4),W(7),W(9),P2(360,575),W(10),P2(20,705)];
const LAKE = {p:P2(20,705), r:1.7}, POND = {p:P2(985,720), r:1.2};
const SLOT_POS = {1:[[0,-.78]], 2:[[-.48,-.68],[.48,-.68]], 3:[[-.82,-.42],[0,-.86],[.82,-.42]]};
const SCALE = {w:.58, p:.66, b:.64, t:.5, ruin:.6};

function segDist(p,a,b){ const ab=b.clone().sub(a), t=Math.max(0,Math.min(1,p.clone().sub(a).dot(ab)/ab.lengthSq())); return p.distanceTo(a.clone().addScaledVector(ab,t)); }
function rng(seed){ return ()=>{ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const noise=(x,z)=>Math.sin(x*.7+Math.sin(z*.5))*.5+Math.sin(z*.9+x*.3)*.5;
const outside=(x,z)=>Math.max(0,Math.abs(x)-13.5,(Math.abs(z)-10.5)*1.2);
const heightAt=(x,z)=>noise(x,z)*.05+Math.min(outside(x,z),6)*.55*(.7+.3*noise(x*.4,z*.4)); // hills frame the board

let fitKey='', renderer, labelR, scene, camera, controls, piecesG, marksG, arrowG, protos=null, riverSamples=[], hitMeshes=[], pending=false, last=null, insets={l:0,r:0,t:0,b:0}, host, sun, hemi;
const matCache={}, dynLabels=[];
let snap=null, sig='', phase=0, cb={};

// ---- tiny tween engine: renders every frame only while something animates ----
const tweens=[]; let looping=false;
const easeOutBack=t=>1+2.7*(t-1)**3+1.7*(t-1)**2, easeInOut=t=>t<.5?2*t*t:1-(-2*t+2)**2/2;
function tween(ms,delay,step,done){ step(0); tweens.push({t0:performance.now()+delay,ms,step,done}); loop(); }
function loop(){ if(looping) return; looping=true;
  const f=now=>{ for(let i=tweens.length-1;i>=0;i--){ const tw=tweens[i], k=(now-tw.t0)/tw.ms; if(k<0) continue; tw.step(Math.min(1,k)); if(k>=1){ tweens.splice(i,1); tw.done?.(); } }
    renderer.render(scene,camera); labelR.render(scene,camera);
    if(tweens.length) requestAnimationFrame(f); else looping=false; };
  requestAnimationFrame(f); }

export function initBoard(el, callbacks){
  host=el; cb=callbacks;
  renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.05;
  el.appendChild(renderer.domElement);
  labelR=new CSS2DRenderer(); labelR.domElement.className='labels'; el.appendChild(labelR.domElement);

  scene=new THREE.Scene();
  scene.background=new THREE.Color(LIGHTS[2].sky); scene.fog=new THREE.Fog(LIGHTS[2].sky,48,95);
  camera=new THREE.PerspectiveCamera(38,1,.1,200); camera.position.set(0,19,15.5);
  controls=new OrbitControls(camera,renderer.domElement);
  controls.target.set(0,0,.8); controls.minDistance=9; controls.maxDistance=46;
  controls.minPolarAngle=.25; controls.maxPolarAngle=1.25; controls.screenSpacePanning=false;
  controls.addEventListener('change',()=>{ controls.target.clamp(new THREE.Vector3(-11,0,-8),new THREE.Vector3(11,0,8)); req(); });
  controls.update();

  hemi=new THREE.HemisphereLight(); scene.add(hemi);
  sun=new THREE.DirectionalLight(); sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-19,right:19,top:15,bottom:-15,near:1,far:70}); sun.shadow.mapSize.set(2048,2048); sun.shadow.bias=-.0004; sun.shadow.normalBias=.03;
  scene.add(sun); applyLight(LIGHTS[2],LIGHTS[2],1);

  const curve=new THREE.CatmullRomCurve3(RIVER_PTS,false,'centripetal'); riverSamples=curve.getSpacedPoints(240);
  buildGround(); buildRiver(curve); buildPaths(); buildClearings(); buildForests();
  piecesG=new THREE.Group(); marksG=new THREE.Group(); arrowG=new THREE.Group(); scene.add(piecesG,marksG,arrowG);

  // click a clearing, or drag from one clearing to another to move
  let down=null, dragFrom=null; const ray=new THREE.Raycaster(), m=new THREE.Vector2(), plane=new THREE.Plane(new THREE.Vector3(0,1,0),-.3), hitP=new THREE.Vector3();
  const aim=e=>{ const r=renderer.domElement.getBoundingClientRect(); m.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1); ray.setFromCamera(m,camera); };
  const pick=e=>{ aim(e); return ray.intersectObjects(hitMeshes)[0]?.object.userData.c; };
  const cv=renderer.domElement;
  cv.addEventListener('pointerdown',e=>{ down=[e.clientX,e.clientY]; const c=e.button===0&&pick(e); if(c&&cb.canDrag?.(c)){ dragFrom=c; controls.enabled=false; } });
  cv.addEventListener('pointermove',e=>{
    if(dragFrom){ const h=pick(e); if(h&&h!==dragFrom) drawArrow(W(dragFrom),W(h),cb.canMove?.(dragFrom,h)); else { aim(e); ray.ray.intersectPlane(plane,hitP); drawArrow(W(dragFrom),hitP.clone(),null); } return; }
    if(!e.buttons){ const c=pick(e); cv.style.cursor=c?(cb.canDrag?.(c)?'grab':'pointer'):''; } });
  cv.addEventListener('pointerup',e=>{
    const moved=down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>=6, c=pick(e);
    if(dragFrom){ controls.enabled=true; arrowG.clear(); req(); if(moved&&c&&c!==dragFrom) cb.onDrag?.(dragFrom,c,e.clientX,e.clientY); else if(!moved&&c) cb.onClick?.(c,e.clientX,e.clientY); }
    else if(!moved&&c) cb.onClick?.(c,e.clientX,e.clientY);
    dragFrom=null; down=null; });

  new ResizeObserver(resize).observe(el); resize();
  new GLTFLoader().load(`assets/models.glb?v=${V}`, g=>{
    protos={}; g.scene.children.forEach(o=>{ o.position.set(0,0,0); o.updateMatrix(); o.traverse(n=>{ if(n.isMesh){ n.castShadow=true; n.receiveShadow=true; } }); protos[o.name]=o; });
    scatterNature(); sig=''; if(last) updateBoard(...last); req();
  }, undefined, e=>console.error('models.glb failed to load',e));
}
function drawArrow(a,b,ok){
  arrowG.clear();
  const mid=a.clone().lerp(b,.5); mid.y=1.6; const A=a.clone().setY(.6), B=b.clone().setY(.6);
  const curve=new THREE.QuadraticBezierCurve3(A,mid,B);
  const mat=new THREE.MeshBasicMaterial({color:ok===false?'#ff7a6b':ok?'#7cc4ff':'#ffffff',transparent:true,opacity:.9,depthTest:false});
  const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,24,.08,6),mat); tube.renderOrder=10; arrowG.add(tube);
  const head=new THREE.Mesh(new THREE.ConeGeometry(.28,.6,10),mat); head.renderOrder=10; head.position.copy(B);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),curve.getTangent(1)); arrowG.add(head); req();
}

// ---- phase lighting: Dawn / Day / Dusk ----
const LIGHTS={
  1:{sunC:'#ffb27a',sunI:2.1,pos:[16,7,-4],sky:'#f3c7a6',hs:'#ffe0c4',hg:'#6d6a3c',hI:.95,exp:1.0},
  2:{sunC:'#ffe6bd',sunI:2.8,pos:[-11,22,9],sky:'#a9d4ee',hs:'#e4f3ff',hg:'#58733c',hI:1.15,exp:1.05},
  3:{sunC:'#ff8a5c',sunI:1.7,pos:[-17,6,-5],sky:'#3d4a7c',hs:'#8a98d6',hg:'#3a4530',hI:1.0,exp:1.05}};
const cA=new THREE.Color(), cB=new THREE.Color();
const mix=(a,b,t)=>cA.set(a).lerp(cB.set(b),t);
function applyLight(A,B,t){
  sun.color.copy(mix(A.sunC,B.sunC,t)); sun.intensity=A.sunI+(B.sunI-A.sunI)*t;
  sun.position.set(...A.pos.map((v,i)=>v+(B.pos[i]-v)*t));
  hemi.color.copy(mix(A.hs,B.hs,t)); hemi.groundColor.copy(mix(A.hg,B.hg,t)); hemi.intensity=A.hI+(B.hI-A.hI)*t;
  scene.background.copy(mix(A.sky,B.sky,t)); scene.fog.color.copy(scene.background);
  renderer.toneMappingExposure=A.exp+(B.exp-A.exp)*t;
}
function setPhase(p){
  if(p===phase) return; const from=LIGHTS[phase]||LIGHTS[2], to=LIGHTS[p]; phase=p;
  tween(1600,0,t=>applyLight(from,to,easeInOut(t)));
}

export function setInsets(l,r,t,b){ insets={l,r,t,b}; resize(); }
function resize(){
  const w=host.clientWidth, h=host.clientHeight; if(!w||!h) return;
  renderer.setSize(w,h); labelR.setSize(w,h);
  camera.aspect=w/h; camera.setViewOffset(w,h,(insets.r-insets.l)/2,(insets.b-insets.t)/2,w,h); camera.updateProjectionMatrix();
  // zoom so the whole board fits the free area between the HUD panels
  const key=[w,h,insets.l,insets.r,insets.t,insets.b].join();
  if(key!==fitKey){ fitKey=key;
    const t=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)), fw=(w-insets.l-insets.r)/w, fh=(h-insets.t-insets.b)/h;
    const d=Math.min(44,Math.max(12, 21/(2*t*camera.aspect*fw), 14/(2*t*fh)));
    camera.position.sub(controls.target).setLength(d).add(controls.target); controls.update(); }
  req();
}
function req(){ if(pending||looping) return; pending=true; requestAnimationFrame(()=>{ pending=false; renderer.render(scene,camera); labelR.render(scene,camera); }); }

// ---------- static scenery ----------
function buildGround(){
  const g=new THREE.PlaneGeometry(64,50,192,150); g.rotateX(-Math.PI/2);
  const pos=g.attributes.position, col=[], c=new THREE.Color(), v=new THREE.Vector3();
  const grassA=new THREE.Color('#66a447'), grassB=new THREE.Color('#86bf55'), dark=new THREE.Color('#457f37'), sand=new THREE.Color('#d8c48c');
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i);
    const out=outside(v.x,v.z);
    let y=heightAt(v.x,v.z);
    let rd=Infinity; for(const p of riverSamples) rd=Math.min(rd,Math.hypot(v.x-p.x,v.z-p.z));
    rd=Math.min(rd, v.distanceTo(LAKE.p)-LAKE.r+.45, v.distanceTo(POND.p)-POND.r+.45);
    if(rd<.55) y-=.28*(1-rd/.55);
    pos.setY(i,y);
    c.copy(grassA).lerp(grassB,(noise(v.x*1.7,v.z*1.3)+1)/2).lerp(dark,Math.min(1,out/4));
    if(rd<.95) c.lerp(sand,1-Math.max(0,rd-.35)/.6);
    col.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3)); g.computeVertexNormals();
  const ground=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1})); ground.receiveShadow=true; scene.add(ground);
}
function ribbon(pts,width,y,mat){
  const p=[],idx=[];
  pts.forEach((a,i)=>{ const b=pts[Math.min(i+1,pts.length-1)], o=pts[Math.max(i-1,0)], d=b.clone().sub(o).normalize(), n=new THREE.Vector3(-d.z,0,d.x).multiplyScalar(width/2);
    p.push(a.x+n.x,y,a.z+n.z, a.x-n.x,y,a.z-n.z); if(i) idx.push(2*i-2,2*i-1,2*i, 2*i-1,2*i+1,2*i); });
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.setIndex(idx); g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat); m.receiveShadow=true; scene.add(m); return m;
}
function buildRiver(curve){
  const water=new THREE.MeshStandardMaterial({color:'#3d9be0',roughness:.12,metalness:.05,emissive:'#0d3a5c',emissiveIntensity:.35,side:THREE.DoubleSide});
  ribbon(riverSamples,.95,-.06,water);
  for(const L of [LAKE,POND]){ const m=new THREE.Mesh(new THREE.CircleGeometry(L.r,40),water); m.rotation.x=-Math.PI/2; m.position.set(L.p.x,-.06,L.p.z); scene.add(m); }
}
function buildPaths(){
  const edge=new THREE.MeshStandardMaterial({color:'#7a5a36',roughness:1,polygonOffset:true,polygonOffsetFactor:-2});
  const dirt=new THREE.MeshStandardMaterial({color:'#d2ad74',roughness:1,polygonOffset:true,polygonOffsetFactor:-4});
  const dots=[];
  for(const [a,b] of PATHS){ const A=W(a),B=W(b), L=A.distanceTo(B);
    ribbon([A,A.clone().lerp(B,.5),B],.9,.07,edge); ribbon([A,A.clone().lerp(B,.5),B],.62,.08,dirt);
    const n=Math.max(1,Math.round((L-3.1)/.75)); // stepping stones between the two clearing rims
    for(let i=0;i<=n;i++) dots.push(A.clone().lerp(B,(1.55+i*(L-3.1)/n)/L)); }
  const st=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.18,.06,10),new THREE.MeshStandardMaterial({color:'#f4ecd8',roughness:.8}),dots.length);
  const m=new THREE.Matrix4(); dots.forEach((v,i)=>{ m.makeTranslation(v.x,.11,v.z); st.setMatrixAt(i,m); }); st.receiveShadow=true; scene.add(st);
}
function buildClearings(){
  const side=new THREE.MeshStandardMaterial({color:'#8a6a45',roughness:1}), top=new THREE.MeshStandardMaterial({color:'#98cb69',roughness:1});
  const pad=new THREE.MeshStandardMaterial({color:'#c9c0ad',roughness:.9});
  const hitMat=new THREE.MeshBasicMaterial({visible:false});
  for(let c=1;c<=12;c++){
    const p=W(c), su=SUITS[CL[c].s];
    const base=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.42,.24,32),[side,top,side]); base.position.set(p.x,.12,p.z); base.receiveShadow=base.castShadow=true; scene.add(base);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(1.31,.07,6,48),new THREE.MeshStandardMaterial({color:su.c,emissive:su.c,emissiveIntensity:.25,roughness:.5})); rim.rotation.x=Math.PI/2; rim.position.set(p.x,.245,p.z); scene.add(rim);
    for(const [dx,dz] of SLOT_POS[CL[c].slots]){ const s=new THREE.Mesh(new THREE.BoxGeometry(.66,.05,.66),pad); s.position.set(p.x+dx,.265,p.z+dz); s.receiveShadow=true; scene.add(s); }
    const hit=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.5,1.2,16),hitMat); hit.position.set(p.x,.4,p.z); hit.userData.c=c; scene.add(hit); hitMeshes.push(hit);
    const el=document.createElement('div'); el.className='clbl'; el.style.setProperty('--sc',su.c); el.innerHTML=`<b>${c}</b><span>${su.i} ${su.n}</span>`;
    const l=new CSS2DObject(el); l.position.set(p.x-1.05,.3,p.z+1.05); scene.add(l);
  }
}
const forestLabels=[];
function buildForests(){
  const hitMat=new THREE.MeshBasicMaterial({visible:false});
  for(const k in FPOS){ const p=FPOS[k];
    const hit=new THREE.Mesh(new THREE.CylinderGeometry(.9,.9,1.2,12),hitMat); hit.position.set(p.x,.4,p.z); hit.userData.c=k; scene.add(hit); hitMeshes.push(hit);
    const el=document.createElement('div'); el.className='flbl'; el.textContent='🌲 '+k; const l=new CSS2DObject(el); l.position.set(p.x,.2,p.z+.55); l.visible=false; scene.add(l); forestLabels.push(l); }
}
function scatterNature(){
  const r=rng(1234), spots={tree_pine:[],tree_round:[],bush:[],rock:[]};
  const clear=v=>{
    for(let c=1;c<=12;c++) if(v.distanceTo(W(c))<2.0) return false;
    for(const k in FPOS) if(v.distanceTo(FPOS[k])<.75) return false;
    for(const [a,b] of PATHS) if(segDist(v,W(a),W(b))<.85) return false;
    for(const p of riverSamples) if(Math.hypot(v.x-p.x,v.z-p.z)<.95) return false;
    return v.distanceTo(LAKE.p)>LAKE.r+.6&&v.distanceTo(POND.p)>POND.r+.5;
  };
  for(let i=0;i<1400;i++){
    const v=new THREE.Vector3(r()*40-20,0,r()*32-16); if(!clear(v)) continue;
    const out=Math.abs(v.x)>13.5||Math.abs(v.z)>10.5; if(!out&&r()<.35) continue;
    const t=r(), kind=t<.45?'tree_pine':t<.8?'tree_round':t<.94?'bush':'rock';
    spots[kind].push({v:new THREE.Vector3(v.x,heightAt(v.x,v.z)-.05,v.z),s:(kind.startsWith('tree')?.55:.6)+r()*.35,rot:r()*6.28});
  }
  const mtx=new THREE.Matrix4(), q=new THREE.Quaternion(), up=new THREE.Vector3(0,1,0);
  for(const kind in spots){
    const list=spots[kind]; if(!list.length) continue;
    protos[kind].traverse(n=>{ if(!n.isMesh) return;
      const im=new THREE.InstancedMesh(n.geometry,n.material,list.length); im.castShadow=im.receiveShadow=true;
      list.forEach((o,i)=>{ q.setFromAxisAngle(up,o.rot); mtx.compose(o.v,q,new THREE.Vector3(o.s,o.s,o.s)); mtx.multiply(n.matrix); im.setMatrixAt(i,mtx); });
      scene.add(im); });
  }
  // flowers in the meadows
  const fl=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.06,0),new THREE.MeshStandardMaterial({roughness:.8}),700), cols=['#ffffff','#ffe066','#ff9ec7','#9ec5ff'].map(x=>new THREE.Color(x));
  let k=0; for(let i=0;i<5000&&k<700;i++){ const v=new THREE.Vector3(r()*30-15,.04,r()*24-12); if(!clear(v)) continue; mtx.makeTranslation(v.x,.05,v.z); fl.setMatrixAt(k,mtx); fl.setColorAt(k,cols[k%4]); k++; }
  fl.count=k; scene.add(fl);
}

// ---------- pieces ----------
const modelOf=(f,ty)=>ty==='warrior'?FAC[f].model:ty==='pawn'?FAC[4].model:PIECE_MODEL[ty];
const colorOf=(f,ty)=>/\d$/.test(ty)?SUITS[+ty.slice(-1)].c:FAC[f].color;
const kindScale=(f,ty)=>{ const k=FAC[f].pieces[ty][0]; return k==='w'?SCALE.w:k==='p'?SCALE.p:k==='b'?SCALE.b:SCALE.t; };
function tinted(name,color){
  const o=protos[name].clone(true);
  o.traverse(n=>{ if(n.isMesh&&n.material.name==='Tint') n.material=matCache[color]||(matCache[color]=Object.assign(n.material.clone(),{color:new THREE.Color(color)})); });
  return o;
}
function put(g,obj,x,z,s,rotY=0){ obj.position.set(x,.27,z); obj.scale.setScalar(s); obj.rotation.y=rotY; obj.userData.s=s; g.add(obj); return obj; }
function label(g,text,x,y,z,cls='cnt'){ const el=document.createElement('div'); el.className=cls; el.textContent=text; const l=new CSS2DObject(el); l.position.set(x,y,z); g.add(l); dynLabels.push(l); return l; }
function ring(p,r1,r2,color,y,opacity=1){ const m=new THREE.Mesh(new THREE.RingGeometry(r1,r2,48),new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,side:THREE.DoubleSide})); m.rotation.x=-Math.PI/2; m.position.set(p.x,y,p.z); marksG.add(m); }
const clusterPos=(c,i,n)=>{ const p=W(c); return new THREE.Vector3(p.x+(i-(n-1)/2)*.78,.27,p.z+.5); };

function snapshot(S){ const o={}; if(!S) return o;
  for(let c=1;c<=12;c++){ for(const q of S.map[c]) o[`${c}|${q.f}|${q.ty}`]=(o[`${c}|${q.f}|${q.ty}`]||0)+1; if(S.ruins[c]) o[`${c}|0|ruin`]=1; }
  if(S.pawnF) o[`${S.pawnF}|4|pawn`]=1;
  return o; }

export function updateBoard(S,sel,reach,step){
  last=[S,sel,reach,step];
  setPhase(S?.phase==='play'?step:2);
  marksG.clear();
  for(let c=1;c<=12;c++){
    const p=W(c);
    if(sel==c) ring(p,1.5,1.64,'#ffffff',.3);
    if(reach?.has(c)) ring(p,1.5,1.64,'#7cc4ff',.3,.9);
    const r=S?ruler(S,c):0; if(r) ring(p,1.42,1.62,FAC[r].color,.02);
    if(S?.burned?.includes(c)) ring(p,.2,1.3,'#2a1208',.26,.75);
  }
  const drifter=!!S?.P?.[4]; forestLabels.forEach(l=>l.visible=drifter);
  if(drifter) for(const k in FPOS){ const p=FPOS[k]; if(sel===k) ring(p,.62,.74,'#ffffff',.3); if(reach?.has(k)) ring(p,.62,.74,'#7cc4ff',.3,.9); }
  if(!protos){ req(); return; }
  const nsig=S?JSON.stringify([S.map,S.ruins,S.pawnF,S.burned]):'lobby';
  if(nsig!==sig){ sig=nsig; rebuildPieces(S); }
  req();
}

function rebuildPieces(S){
  const old=snap; snap=S?snapshot(S):null;
  dynLabels.splice(0).forEach(l=>l.removeFromParent());
  piecesG.clear();
  const groups={}; const reg=(key,o)=>(groups[key]=groups[key]||[]).push(o);
  for(let c=1;c<=12;c++){
    const p=W(c), pieces=S?S.map[c]:[], ruins=S?S.ruins[c]:RUIN_CLEARINGS.includes(c);
    const slots=SLOT_POS[CL[c].slots], bs=pieces.filter(q=>q.k==='b');
    bs.forEach((b,i)=>{ const [dx,dz]=slots[i]; reg(`${c}|${b.f}|${b.ty}`,put(piecesG,tinted(PIECE_MODEL[b.ty],colorOf(b.f,b.ty)),p.x+dx,p.z+dz,SCALE.b,.3)); });
    if(ruins){ const [dx,dz]=slots[slots.length-1]; reg(`${c}|0|ruin`,put(piecesG,protos.ruin.clone(true),p.x+dx,p.z+dz,SCALE.ruin,.6)); }
    const fs=[...new Set(pieces.filter(q=>q.k==='w').map(q=>q.f))];
    fs.forEach((f,i)=>{ const n=pieces.filter(q=>q.f==f&&q.k==='w').length, cp=clusterPos(c,i,fs.length);
      [[0,0],[-.2,.18],[.2,.18]].slice(0,Math.min(n,3)).forEach(([dx,dz],k)=>reg(`${c}|${f}|warrior`,put(piecesG,tinted(FAC[f].model,FAC[f].color),cp.x+dx,cp.z+dz-.12,SCALE.w,-.4+k*.4)));
      if(n>1) reg(`${c}|${f}|badge`,label(piecesG,'×'+n,cp.x+.42,.5,cp.z+.2)); });
    const tk={}; pieces.filter(q=>q.k==='t'||q.k==='p').forEach(q=>{ const k=q.f+'|'+q.ty; (tk[k]=tk[k]||{q,n:0}).n++; });
    Object.values(tk).forEach(({q,n},i,arr)=>{ const x=p.x+(i-(arr.length-1)/2)*.6, z=p.z-.05;
      reg(`${c}|${q.f}|${q.ty}`,put(piecesG,tinted(modelOf(q.f,q.ty),colorOf(q.f,q.ty)),x,z,kindScale(q.f,q.ty),q.k==='p'?-.3:.4));
      if(n>1) label(piecesG,n,x,.75,z); });
  }
  if(S?.pawnF){ const p=FPOS[S.pawnF]; reg(`${S.pawnF}|4|pawn`,put(piecesG,tinted(modelOf(4,'pawn'),colorOf(4,'pawn')),p.x,p.z,kindScale(4,'pawn'),-.3)); }
  if(!S) return;
  if(!old){ // game start: everything pops in, clearing by clearing
    Object.entries(groups).forEach(([key,objs])=>objs.forEach((o,i)=>o.isObject3D&&!o.isCSS2DObject&&pop(o,((+key.split('|')[0])||6)*70+i*60)));
    return; }
  animateDiff(old,snap,groups);
}

function animateDiff(A,B,groups){
  const keys=new Set([...Object.keys(A),...Object.keys(B)]), pos={}, neg={};
  for(const k of keys){ const d=(B[k]||0)-(A[k]||0); if(!d) continue; const [c,f,ty]=k.split('|'), t=f+'|'+ty;
    (d>0?pos:neg)[t]=(d>0?pos:neg)[t]||[]; (d>0?pos:neg)[t].push({c:isNaN(c)?c:+c,n:Math.abs(d)}); }
  // pair removals with additions of the same piece type = a move
  for(const t in pos) for(const P of pos[t]){
    const [f,ty]=t.split('|'), objs=(groups[`${P.c}|${t}`]||[]).filter(o=>!o.isCSS2DObject), fresh=objs.slice(-Math.min(P.n,objs.length));
    let left=P.n, delay=0;
    for(const N of neg[t]||[]){ if(!left||!N.n) continue; const k=Math.min(left,N.n); left-=k; N.n-=k;
      travel(+f,ty,N.c,P.c,k,delay); delay+=120; }
    const arrive=P.n-left>0?780:0;
    fresh.forEach((o,i)=>i<fresh.length-Math.min(left,fresh.length)?reveal(o,arrive+i*90):pop(o,i*90));
    if(left>0) floatText(P.c,`+${left}`,colorOf(+f,ty),arrive);
    const badge=groups[`${P.c}|${f}|badge`]; if(badge&&arrive) badge.forEach(l=>{ l.visible=false; setTimeout(()=>{ l.visible=true; req(); },arrive); });
  }
  for(const t in neg) for(const N of neg[t]) if(N.n){ const [f,ty]=t.split('|'); poof(+f,ty,N.c,N.n); if(ty!=='ruin') floatText(N.c,`−${N.n}`,'#ff9c8a',0); }
}
// a piece hops along an arc from one clearing to another
function travel(f,ty,from,to,n,delay){
  const a=clusterPos(from,0,1), b=clusterPos(to,0,1);
  for(let i=0;i<Math.min(n,3);i++){
    const o=tinted(modelOf(f,ty),colorOf(f,ty)), off=new THREE.Vector3((i-1)*.22,0,(i%2)*.18), s=kindScale(f,ty);
    put(piecesG,o,a.x,a.z,s); o.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);
    tween(700,delay+i*70,t=>{ const e=easeInOut(t); o.position.lerpVectors(a,b,e).add(off); o.position.y=.27+Math.sin(Math.PI*e)*1.4; },()=>o.removeFromParent());
  }
}
function reveal(o,delay){ o.visible=false; const s=o.userData.s; tween(260,delay,t=>{ if(t>0) o.visible=true; o.scale.setScalar(s*(1+.25*Math.sin(Math.PI*t))); }); }
function pop(o,delay){ const s=o.userData.s, p=o.position.clone();
  tween(480,delay,t=>{ o.scale.setScalar(Math.max(.001,s*easeOutBack(t))); o.position.y=p.y+Math.sin(Math.PI*t)*.5; });
  setTimeout(()=>sparkle(p),delay); }
function sparkle(p){
  const m=new THREE.Mesh(new THREE.RingGeometry(.3,.42,32),new THREE.MeshBasicMaterial({color:'#fff6c8',transparent:true,side:THREE.DoubleSide,depthWrite:false}));
  m.rotation.x=-Math.PI/2; m.position.set(p.x,.32,p.z); piecesG.add(m);
  tween(500,0,t=>{ m.scale.setScalar(1+t*1.6); m.material.opacity=1-t; },()=>m.removeFromParent());
}
function floatText(c,text,color,delay){
  const p=W(c), el=document.createElement('div'); el.className='float'; el.style.color=color; el.textContent=text;
  const l=new CSS2DObject(el); l.position.set(p.x,1.2,p.z); piecesG.add(l); el.style.opacity=0;
  tween(1100,delay,t=>{ l.position.y=1.2+t*1.4; el.style.opacity=t<.15?t/.15:1-(t-.15)/.85; },()=>l.removeFromParent());
}
const puffGeo=new THREE.IcosahedronGeometry(.12,0);
function poof(f,ty,c,n){
  const p=W(c), at=new THREE.Vector3(p.x,.27,p.z+(ty==='warrior'?.5:ty==='ruin'?-.7:0));
  if(ty!=='ruin'&&protos[modelOf(f,ty)]) for(let i=0;i<Math.min(n,3);i++){
    const o=put(piecesG,tinted(modelOf(f,ty),colorOf(f,ty)),at.x+(i-1)*.25,at.z,kindScale(f,ty)), s=o.userData.s;
    tween(520,i*60,t=>{ o.scale.setScalar(Math.max(.001,s*(1-t))); o.rotation.y=t*6; o.position.y=.27+t*.6; },()=>o.removeFromParent()); }
  for(let i=0;i<8;i++){
    const m=new THREE.Mesh(puffGeo,new THREE.MeshBasicMaterial({color:'#f2efe6',transparent:true,depthWrite:false})), a=i/8*Math.PI*2;
    m.position.copy(at); piecesG.add(m);
    tween(600,80,t=>{ m.position.set(at.x+Math.cos(a)*t*.9,.4+t*.7,at.z+Math.sin(a)*t*.9); m.scale.setScalar(1+t*1.5); m.material.opacity=1-t; },()=>m.removeFromParent());
  }
}
export const boardDebug=()=>({tweens:tweens.length,pieces:piecesG.children.length,looping}); // for console testing
