// 3D forest board (three.js). Mounted once; update() only rebuilds the pieces layer.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CSS2DRenderer, CSS2DObject} from 'three/addons/renderers/CSS2DRenderer.js';
import {CL,PATHS,FAC,SUITS,PIECE_MODEL,RUIN_CLEARINGS,V} from './data.js?v=2';
import {ruler} from './rules.js?v=2';

const W = c => new THREE.Vector3((CL[c].x-500)/50, 0, (CL[c].y-370)/50);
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

let fitKey='', renderer, labelR, scene, camera, controls, dyn, protos=null, riverSamples=[], hitMeshes=[], pending=false, last=null, insets={l:0,r:0,t:0,b:0}, host;
const matCache={}, dynLabels=[];

export function initBoard(el, onClick){
  host=el;
  renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.05;
  el.appendChild(renderer.domElement);
  labelR=new CSS2DRenderer(); labelR.domElement.className='labels'; el.appendChild(labelR.domElement);

  scene=new THREE.Scene();
  scene.background=new THREE.Color('#a9d4ee'); scene.fog=new THREE.Fog('#a9d4ee',48,95);
  camera=new THREE.PerspectiveCamera(38,1,.1,200); camera.position.set(0,19,15.5);
  controls=new OrbitControls(camera,renderer.domElement);
  controls.target.set(0,0,.8); controls.minDistance=9; controls.maxDistance=46;
  controls.minPolarAngle=.25; controls.maxPolarAngle=1.25; controls.screenSpacePanning=false;
  controls.addEventListener('change',()=>{ controls.target.clamp(new THREE.Vector3(-11,0,-8),new THREE.Vector3(11,0,8)); req(); });
  controls.update();

  scene.add(new THREE.HemisphereLight('#e4f3ff','#58733c',1.15));
  const sun=new THREE.DirectionalLight('#ffe0ad',2.7); sun.position.set(-11,22,9); sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-19,right:19,top:15,bottom:-15,near:1,far:60}); sun.shadow.mapSize.set(2048,2048); sun.shadow.bias=-.0004; sun.shadow.normalBias=.03;
  scene.add(sun);

  const curve=new THREE.CatmullRomCurve3(RIVER_PTS,false,'centripetal'); riverSamples=curve.getSpacedPoints(240);
  buildGround(); buildRiver(curve); buildPaths(); buildClearings();
  dyn=new THREE.Group(); scene.add(dyn);

  // click a clearing (ignore drags)
  let down=null; const ray=new THREE.Raycaster(), m=new THREE.Vector2();
  const pick=e=>{ const r=renderer.domElement.getBoundingClientRect(); m.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1); ray.setFromCamera(m,camera); return ray.intersectObjects(hitMeshes)[0]?.object.userData.c; };
  renderer.domElement.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
  renderer.domElement.addEventListener('pointerup',e=>{ if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<6){ const c=pick(e); if(c) onClick(c); } down=null; });
  renderer.domElement.addEventListener('pointermove',e=>{ if(!e.buttons) renderer.domElement.style.cursor=pick(e)?'pointer':''; });

  new ResizeObserver(resize).observe(el); resize();
  new GLTFLoader().load(`assets/models.glb?v=${V}`, g=>{
    protos={}; g.scene.children.forEach(o=>{ o.position.set(0,0,0); o.updateMatrix(); o.traverse(n=>{ if(n.isMesh){ n.castShadow=true; n.receiveShadow=true; } }); protos[o.name]=o; });
    scatterNature(); if(last) updateBoard(...last); req();
  }, undefined, e=>console.error('models.glb failed to load',e));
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
function req(){ if(pending) return; pending=true; requestAnimationFrame(()=>{ pending=false; renderer.render(scene,camera); labelR.render(scene,camera); }); }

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
  const dirt=new THREE.MeshStandardMaterial({color:'#b48b58',roughness:1,polygonOffset:true,polygonOffsetFactor:-2});
  for(const [a,b] of PATHS){ const A=W(a),B=W(b); ribbon([A,A.clone().lerp(B,.5),B],.5,.035,dirt); }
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
function scatterNature(){
  const r=rng(1234), spots={tree_pine:[],tree_round:[],bush:[],rock:[]};
  const clear=v=>{
    for(let c=1;c<=12;c++) if(v.distanceTo(W(c))<2.0) return false;
    for(const [a,b] of PATHS) if(segDist(v,W(a),W(b))<.6) return false;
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
function tinted(name,color){
  const o=protos[name].clone(true);
  o.traverse(n=>{ if(n.isMesh&&n.material.name==='Tint'){ const key=color; n.material=matCache[key]||(matCache[key]=Object.assign(n.material.clone(),{color:new THREE.Color(color)})); } });
  return o;
}
function put(obj,x,z,s,rotY=0){ obj.position.set(x,.27,z); obj.scale.setScalar(s); obj.rotation.y=rotY; dyn.add(obj); return obj; }
function label(text,x,y,z,cls='cnt'){ const el=document.createElement('div'); el.className=cls; el.textContent=text; const l=new CSS2DObject(el); l.position.set(x,y,z); dyn.add(l); dynLabels.push(l); }
function ring(p,r1,r2,color,y,opacity=1){ const m=new THREE.Mesh(new THREE.RingGeometry(r1,r2,48),new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,side:THREE.DoubleSide})); m.rotation.x=-Math.PI/2; m.position.set(p.x,y,p.z); dyn.add(m); }

export function updateBoard(S,sel,reach){
  last=[S,sel,reach];
  dynLabels.splice(0).forEach(l=>l.removeFromParent());
  dyn.clear();
  for(let c=1;c<=12;c++){
    const p=W(c);
    if(sel==c) ring(p,1.5,1.62,'#ffffff',.3);
    if(reach?.has(c)) ring(p,1.5,1.62,'#7cc4ff',.3,.85);
    if(!protos) continue;
    const pieces=S?S.map[c]:[], ruins=S?S.ruins[c]:RUIN_CLEARINGS.includes(c);
    const r=S?ruler(S,c):0; if(r) ring(p,1.42,1.62,FAC[r].color,.02);
    // buildings fill slots left to right, ruins take the last slot
    const slots=SLOT_POS[CL[c].slots], bs=pieces.filter(q=>q.k==='b');
    bs.forEach((b,i)=>{ const [dx,dz]=slots[i]; put(tinted(PIECE_MODEL[b.ty], /\d$/.test(b.ty)?SUITS[+b.ty.slice(-1)].c:FAC[b.f].color),p.x+dx,p.z+dz,SCALE.b,.3); });
    if(ruins){ const [dx,dz]=slots[slots.length-1]; put(protos.ruin.clone(true),p.x+dx,p.z+dz,SCALE.ruin,.6); }
    // warriors: up to 3 models per faction plus a count badge
    const fs=[...new Set(pieces.filter(q=>q.k==='w').map(q=>q.f))];
    fs.forEach((f,i)=>{ const n=pieces.filter(q=>q.f==f&&q.k==='w').length, cx=p.x+(i-(fs.length-1)/2)*.78, cz=p.z+.5;
      [[0,0],[-.2,.18],[.2,.18]].slice(0,Math.min(n,3)).forEach(([dx,dz],k)=>put(tinted(FAC[f].model,FAC[f].color),cx+dx,cz+dz-.12,SCALE.w,-.4+k*.4));
      if(n>1) label('×'+n,cx+.42,.5,cz+.2); });
    // tokens and the Drifter
    const tk={}; pieces.filter(q=>q.k==='t'||q.k==='p').forEach(q=>{ const k=q.f+q.ty; (tk[k]=tk[k]||{q,n:0}).n++; });
    Object.values(tk).forEach(({q,n},i,arr)=>{ const x=p.x+(i-(arr.length-1)/2)*.6, z=p.z-.05;
      if(q.k==='p') put(tinted(FAC[4].model,FAC[4].color),x,z,SCALE.p,-.3);
      else { put(tinted(PIECE_MODEL[q.ty],FAC[q.f].color),x,z,SCALE.t,.4); if(n>1) label(n,x,.75,z); } });
  }
  req();
}
