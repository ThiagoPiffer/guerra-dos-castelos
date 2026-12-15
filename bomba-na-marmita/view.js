'use strict';
// ================= 3D =================
const stageEl=$('stage'),cv=$('cv');
const isTouch=matchMedia('(pointer:coarse)').matches;
const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true});
renderer.setPixelRatio(Math.min(isTouch?1.75:2,window.devicePixelRatio||1));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xffe1b0);
const camera=new THREE.PerspectiveCamera(38,1,0.1,300);
scene.add(new THREE.HemisphereLight(0xfff8ee,0xa07850,0.78));
const sun=new THREE.DirectionalLight(0xffffff,0.62);sun.position.set(-7,16,9);sun.castShadow=true;
sun.shadow.mapSize.set(isTouch?1024:2048,isTouch?1024:2048);sun.shadow.bias=-0.0015;
Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:50});
scene.add(sun);scene.add(sun.target);
// mesa
const table=new THREE.Mesh(new THREE.PlaneGeometry(120,120),new THREE.MeshLambertMaterial({color:0xd39a5f}));
table.rotation.x=-Math.PI/2;table.position.y=-0.62;table.receiveShadow=true;scene.add(table);
{ // listras de madeira
  const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d');g.fillStyle='#d39a5f';g.fillRect(0,0,512,512);
  for(let i=0;i<16;i++){g.fillStyle=i%2?'#c98d52':'#d8a36b';g.fillRect(0,i*32,512,30);}
  g.globalAlpha=0.15;g.strokeStyle='#8a5a2b';for(let i=0;i<60;i++){g.beginPath();const y=Math.random()*512;g.moveTo(0,y);g.bezierCurveTo(170,y+8,340,y-8,512,y);g.stroke();}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(10,10);table.material.map=t;table.material.needsUpdate=true;
}

const W=(n,x)=>x-n/2+0.5; // grade -> mundo
let BOARD=null;
const TILE_A=new THREE.Color(0xfff3dc),TILE_B=new THREE.Color(0xf5a99a),GRILL=new THREE.Color(0x3b2b27),SCORCH=new THREE.Color(0x5a3a22);
const PILLARS=[
  {body:0xd99a52,top:0xf3d49a},  // torrada
  {body:0x3aa655,top:0xff5a5f},  // melancia
  {body:0xfaf6ea,top:0xff8c69},  // sushi
  {body:0x6b3e26,top:0xf7c6d9},  // bolo de chocolate c/ glacê
  {body:0xffcc33,top:0xffe27a},  // queijo
];
const tileGeo=new THREE.BoxGeometry(0.96,0.3,0.96);
const pillarBodyGeo=new THREE.BoxGeometry(0.84,0.72,0.84),pillarTopGeo=new THREE.BoxGeometry(0.9,0.14,0.9);
const _m=new THREE.Matrix4(),_c=new THREE.Color();
function buildBoard(n){
  if(BOARD){scene.remove(BOARD.group);BOARD.group.traverse(o=>{if(o.material&&o.material.dispose)o.material.dispose();});}
  const g=new THREE.Group();
  const tiles=new THREE.InstancedMesh(tileGeo,new THREE.MeshLambertMaterial({color:0xffffff}),n*n);tiles.receiveShadow=true;
  const tileY=new Float32Array(n*n),tileYT=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;tileY[i]=tileYT[i]=-0.15;_m.makeTranslation(W(n,x),-0.15,W(n,y));tiles.setMatrixAt(i,_m);tiles.setColorAt(i,(x+y)%2?TILE_B:TILE_A);}
  g.add(tiles);
  const rimMat=new THREE.MeshLambertMaterial({color:0xb0482f}),T=0.35,H=0.68,e=n/2+T/2;
  for(const[w,d,x,z]of[[n+2*T,T,0,-e],[n+2*T,T,0,e],[T,n,-e,0],[T,n,e,0]]){const r=new THREE.Mesh(new THREE.BoxGeometry(w,H,d),rimMat);r.position.set(x,-0.62+H/2,z);r.castShadow=r.receiveShadow=true;g.add(r);}
  const base=new THREE.Mesh(new THREE.BoxGeometry(n,0.04,n),new THREE.MeshLambertMaterial({color:0x2a1d1a}));base.position.y=-0.6;g.add(base);
  const pillars={};const mats=PILLARS.map(p=>[new THREE.MeshLambertMaterial({color:p.body}),new THREE.MeshLambertMaterial({color:p.top})]);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(isPillar(x,y)){
    const st=(x*7+y*13)%PILLARS.length;const pg=new THREE.Group();
    const b=new THREE.Mesh(pillarBodyGeo,mats[st][0]);b.position.y=0.36;b.castShadow=true;b.receiveShadow=true;
    const t=new THREE.Mesh(pillarTopGeo,mats[st][1]);t.position.y=0.76;t.castShadow=true;
    pg.add(b,t);pg.position.set(W(n,x),0,W(n,y));pg.userData.yt=0;g.add(pg);pillars[x+','+y]=pg;}
  scene.add(g);
  BOARD={n,group:g,tiles,tileY,tileYT,pillars,k:0};
  sun.shadow.camera.left=sun.shadow.camera.bottom=-(n/2+2);sun.shadow.camera.right=sun.shadow.camera.top=n/2+2;sun.shadow.camera.updateProjectionMatrix();
  fitCamera(true);
}
function scorchAmt(r,round){if(r===undefined)return 0;const a=round-r;return a<=0?0.6:a===1?0.42:a===2?0.3:a<=4?0.2:0.12;}
function updateBoard(instant){
  if(!BOARD||!S)return;const n=BOARD.n,k=S.k||0;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;const z=inZone(n,k,x,y);
    if(!z){_c.copy(GRILL);if((x+y)%2)_c.offsetHSL(0,0,0.04);BOARD.tileYT[i]=-0.42;}
    else{_c.copy((x+y)%2?TILE_B:TILE_A);const a=scorchAmt(S.scorch?S.scorch[x+','+y]:undefined,S.round);if(a)_c.lerp(SCORCH,a);BOARD.tileYT[i]=-0.15;}
    BOARD.tiles.setColorAt(i,_c);if(instant)BOARD.tileY[i]=BOARD.tileYT[i]+0.0001;}
  BOARD.tiles.instanceColor.needsUpdate=true;
  for(const key in BOARD.pillars){const[x,y]=key.split(',').map(Number);const pg=BOARD.pillars[key];pg.userData.yt=inZone(n,k,x,y)?0:-1.1;if(instant)pg.position.y=pg.userData.yt;}
  BOARD.k=k;
}
function tileTop(x,y){if(!BOARD)return 0;const i=y*BOARD.n+x;return(BOARD.tileY[i]||-0.15)+0.15;}
function animBoard(dt){
  if(!BOARD)return;let ch=false;const n=BOARD.n;const f=Math.min(1,dt*3);
  for(let i=0;i<n*n;i++){const d=BOARD.tileYT[i]-BOARD.tileY[i];if(Math.abs(d)>0.0005){BOARD.tileY[i]+=d*f;ch=true;_m.makeTranslation(W(n,i%n),BOARD.tileY[i],W(n,Math.floor(i/n)));BOARD.tiles.setMatrixAt(i,_m);}}
  if(ch)BOARD.tiles.instanceMatrix.needsUpdate=true;
  for(const key in BOARD.pillars){const pg=BOARD.pillars[key];const d=pg.userData.yt-pg.position.y;if(Math.abs(d)>0.001)pg.position.y+=d*f;}
}

// ---- overlay (casas destacadas) ----
const ovGeo=new THREE.PlaneGeometry(0.9,0.9);ovGeo.rotateX(-Math.PI/2);
const overlay=new THREE.InstancedMesh(ovGeo,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.6,depthWrite:false}),800);
overlay.count=0;overlay.renderOrder=3;overlay.setColorAt(0,new THREE.Color(1,1,1));overlay.frustumCulled=false;scene.add(overlay);
function setOverlay(list){
  if(!BOARD){overlay.count=0;return;}const n=BOARD.n;let c=0;
  for(const o of list){if(c>=800)break;if(o.x<0||o.y<0||o.x>=n||o.y>=n)continue;
    const top=isPillar(o.x,o.y)&&inZone(n,S?S.k:0,o.x,o.y)?0.85:tileTop(o.x,o.y);
    _m.makeTranslation(W(n,o.x),top+0.015+(c%7)*0.0007,W(n,o.y));overlay.setMatrixAt(c,_m);overlay.setColorAt(c,_c.set(o.c));c++;}
  overlay.count=c;overlay.instanceMatrix.needsUpdate=true;if(overlay.instanceColor)overlay.instanceColor.needsUpdate=true;
}

// ---- texturas ----
const texCache={};
const EMOJI_FONT='"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
function emojiTex(e){
  if(texCache[e])return texCache[e];const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
  g.font=`96px ${EMOJI_FONT}`;g.textAlign='center';g.textBaseline='middle';g.fillText(e,64,70);
  const t=new THREE.CanvasTexture(c);t.anisotropy=4;texCache[e]=t;return t;
}
function textTex(txt,color,bg,big){
  const c=document.createElement('canvas');const fs=big?54:38;const g=c.getContext('2d');g.font=`900 ${fs}px system-ui,sans-serif,${EMOJI_FONT}`;
  const w=Math.ceil(g.measureText(txt).width)+28;c.width=w;c.height=fs+24;
  g.font=`900 ${fs}px system-ui,sans-serif,${EMOJI_FONT}`;g.textAlign='center';g.textBaseline='middle';
  if(bg){g.fillStyle=bg;const r=14;g.beginPath();g.moveTo(r,0);g.arcTo(w,0,w,c.height,r);g.arcTo(w,c.height,0,c.height,r);g.arcTo(0,c.height,0,0,r);g.arcTo(0,0,w,0,r);g.fill();}
  else{g.lineWidth=8;g.strokeStyle='rgba(60,30,10,.85)';g.strokeText(txt,w/2,c.height/2+2);}
  g.fillStyle=color;g.fillText(txt,w/2,c.height/2+2);
  const t=new THREE.CanvasTexture(c);return{t,aspect:w/c.height};
}
function sprite(tex,scale,opacity=1){const m=new THREE.SpriteMaterial({map:tex,transparent:true,opacity,depthWrite:false});const s=new THREE.Sprite(m);s.scale.set(scale,scale,1);return s;}
function textSprite(txt,color,bg,h=0.42,big){const{t,aspect}=textTex(txt,color,bg,big);const m=new THREE.SpriteMaterial({map:t,transparent:true,depthWrite:false,depthTest:false});const s=new THREE.Sprite(m);s.scale.set(h*aspect,h,1);s.renderOrder=10;return s;}
function disposeObj(o){o.traverse(x=>{if(x.material){if(x.material.map&&!Object.values(texCache).includes(x.material.map))x.material.map.dispose();x.material.dispose();}if(x.geometry&&x.userData.ownGeo)x.geometry.dispose();});}
const shadowGeo=new THREE.CircleGeometry(0.32,20);shadowGeo.rotateX(-Math.PI/2);
const shadowMat=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.22,depthWrite:false});

// ---- personagens ----
const actorsGroup=new THREE.Group();scene.add(actorsGroup);
let myActor=null;
function makeActor(ch,opts={}){
  const g=new THREE.Group();
  const sh=new THREE.Mesh(shadowGeo,shadowMat);sh.position.y=0.02;g.add(sh);
  const sp=sprite(emojiTex(ch.e),opts.scale||0.95,opts.opacity==null?1:opts.opacity);sp.position.y=0.55;g.add(sp);g.userData.sp=sp;
  if(opts.ring){const r=new THREE.Mesh(new THREE.TorusGeometry(0.4,0.05,8,28),new THREE.MeshBasicMaterial({color:opts.ring}));r.rotation.x=Math.PI/2;r.position.y=0.04;r.userData.ownGeo=true;g.add(r);g.userData.ring=r;}
  if(opts.label){const l=textSprite(opts.label,opts.labelColor||'#fff',opts.labelBg||null,0.3);l.position.y=1.18;g.add(l);}
  if(opts.badge){const b=sprite(emojiTex(opts.badge),0.42);b.position.set(0.32,0.95,0);g.add(b);}
  return g;
}
let actorsKey='';
function syncActors(){
  if(!BOARD||!S)return;const n=BOARD.n;
  const ghosts=[];
  if(S.phase==='gameover'&&S.reveal){
    S.players.forEach(p=>{const pos=S.reveal[p.slot];const g=S.ghosts[p.slot];
      if(p.alive&&pos)ghosts.push({slot:p.slot,x:pos.x,y:pos.y,op:1,label:p.slot===S.winner?'👑 '+p.name:p.name,badge:p.slot===S.winner?'👑':null});
      else if(!p.alive&&g)ghosts.push({slot:p.slot,x:g.x,y:g.y,op:0.75,label:p.name,badge:'💀'});});
  }else{
    for(const p of S.players){const g=S.ghosts[p.slot];if(!g||hideGhosts.has(p.slot))continue;
      const dice=p.diceRound>=g.r&&p.dice&&!g.dead?' 🎲'+sum(p.dice):'';
      ghosts.push({slot:p.slot,x:g.x,y:g.y,op:g.dead?0.8:0.42,label:g.dead?p.name:`R${g.r}${dice}`,badge:g.dead?'💀':null,ghost:!g.dead});}
  }
  const key=JSON.stringify(ghosts)+n;
  if(key!==actorsKey){actorsKey=key;
    while(actorsGroup.children.length){const o=actorsGroup.children[0];actorsGroup.remove(o);disposeObj(o);}
    for(const gh of ghosts){const p=S.players[gh.slot];const a=makeActor(CHAR(p.char),{opacity:gh.op,label:gh.label,labelBg:gh.ghost?'rgba(40,25,15,.72)':'rgba(255,255,255,.9)',labelColor:gh.ghost?'#fff':'#3a2418',badge:gh.badge,scale:gh.ghost?0.85:0.95});
      a.position.set(W(n,gh.x),tileTop(gh.x,gh.y),W(n,gh.y));a.userData.phase=Math.random()*6;actorsGroup.add(a);}
  }
  // meu boneco
  const mp=me>=0&&S.players[me];
  const show=mp&&mp.alive&&MY&&S.phase!=='gameover'&&S.phase!=='lobby';
  if(show){
    if(!myActor||myActor.userData.char!==mp.char){if(myActor){scene.remove(myActor);disposeObj(myActor);}
      myActor=makeActor(CHAR(mp.char),{ring:0x22c55e,label:'VOCÊ',labelBg:'#22c55e',labelColor:'#fff'});myActor.userData.char=mp.char;scene.add(myActor);
      myActor.position.set(W(n,MY.x),tileTop(MY.x,MY.y),W(n,MY.y));}
    myActor.userData.tx=W(n,MY.x);myActor.userData.tz=W(n,MY.y);myActor.userData.gx=MY.x;myActor.userData.gy=MY.y;myActor.visible=true;
  }else if(myActor)myActor.visible=false;
  // prévia do destino (esconder/fugir)
  syncPreview();
}
let previewActor=null;
function syncPreview(){
  const mp=me>=0&&S&&S.players[me];const dest=uiDest();
  if(mp&&dest&&BOARD){
    if(!previewActor||previewActor.userData.char!==mp.char){if(previewActor){scene.remove(previewActor);disposeObj(previewActor);}previewActor=makeActor(CHAR(mp.char),{opacity:0.55,ring:0x2f80ed});previewActor.userData.char=mp.char;scene.add(previewActor);}
    previewActor.position.set(W(BOARD.n,dest.x),tileTop(dest.x,dest.y),W(BOARD.n,dest.y));previewActor.visible=true;
  }else if(previewActor)previewActor.visible=false;
}

// ---- corações ----
const heartsGroup=new THREE.Group();scene.add(heartsGroup);let heartsKey='';
function syncHearts(){
  if(!BOARD||!S)return;const key=JSON.stringify(S.hearts)+BOARD.n;if(key===heartsKey)return;heartsKey=key;
  while(heartsGroup.children.length){const o=heartsGroup.children[0];heartsGroup.remove(o);disposeObj(o);}
  for(const h of S.hearts||[]){const g=new THREE.Group();const sh=new THREE.Mesh(shadowGeo,shadowMat);sh.scale.setScalar(0.7);sh.position.y=0.02;g.add(sh);
    const sp=sprite(emojiTex('❤️'),0.62);sp.position.y=0.5;g.add(sp);g.userData.sp=sp;g.userData.phase=Math.random()*6;
    g.position.set(W(BOARD.n,h.x),tileTop(h.x,h.y),W(BOARD.n,h.y));heartsGroup.add(g);}
}

// ---- bombas planejadas (só eu vejo) ----
const planGroup=new THREE.Group();scene.add(planGroup);
const bombGeo=new THREE.SphereGeometry(0.26,18,14),fuseGeo=new THREE.CylinderGeometry(0.03,0.03,0.18,6);
const bombMat=new THREE.MeshLambertMaterial({color:0x2b2b33}),fuseMat=new THREE.MeshLambertMaterial({color:0xc8a165});
function makeBomb(color,scale=1){
  const g=new THREE.Group();const b=new THREE.Mesh(bombGeo,bombMat);b.castShadow=true;g.add(b);
  const f=new THREE.Mesh(fuseGeo,fuseMat);f.position.set(0.08,0.27,0);f.rotation.z=-0.5;g.add(f);
  const band=new THREE.Mesh(new THREE.TorusGeometry(0.255,0.035,6,20),new THREE.MeshBasicMaterial({color}));band.rotation.x=Math.PI/2;band.userData.ownGeo=true;g.add(band);
  const sp=sprite(emojiTex('✨'),0.3);sp.position.set(0.14,0.42,0);g.add(sp);g.userData.spark=sp;
  g.scale.setScalar(scale);return g;
}
function bombCenter(b,n){const r=bombBox(b);return{x:(W(n,r.x0)+W(n,r.x1))/2,z:(W(n,r.y0)+W(n,r.y1))/2};}
let planKey='';
function syncPlanBombs(list){
  const key=JSON.stringify(list||[]);if(key===planKey)return;planKey=key;
  while(planGroup.children.length){const o=planGroup.children[0];planGroup.remove(o);disposeObj(o);}
  if(!BOARD||!list)return;const mp=S&&S.players[me];const col=mp?CHAR(mp.char).c:'#f80';
  for(const b of list){const c=bombCenter(b,BOARD.n);const m=makeBomb(col,0.8+0.25*b.s);m.position.set(c.x,0.3+0.15*b.s,c.z);m.userData.phase=Math.random()*6;planGroup.add(m);}
}

// ---- efeitos ----
const FX=[];const fxGroup=new THREE.Group();scene.add(fxGroup);
let shake=0;
const flameGeo=new THREE.BoxGeometry(0.92,1,0.92);
function addFloat(x,y,txt,color,big){
  if(!BOARD)return;const s=textSprite(txt,color,null,big?0.62:0.48,true);s.position.set(W(BOARD.n,x),1.3,W(BOARD.n,y));fxGroup.add(s);
  FX.push({t:0,dur:1.9,upd(f){s.position.y=1.3+f*1.2;s.material.opacity=f<0.7?1:1-(f-0.7)/0.3;},end(){fxGroup.remove(s);disposeObj(s);}});
}
function explodeAt(b,n){
  const cells=bombCells(b,n);const P=S&&S.players[b.slot];const col=new THREE.Color(P?CHAR(P.char).c:'#ff8800');
  for(const[x,y]of cells){
    const m=new THREE.Mesh(flameGeo,new THREE.MeshBasicMaterial({color:0xffb020,transparent:true,opacity:0.95}));
    const top=isPillar(x,y)&&inZone(n,S.k,x,y)?0.85:tileTop(x,y);m.position.set(W(n,x),top,W(n,y));m.scale.set(0.2,0.05,0.2);fxGroup.add(m);
    const ph=Math.random()*0.15;
    FX.push({t:-ph,dur:0.75,upd(f){const e=Math.sin(Math.min(1,f*1.6)*Math.PI/2);m.scale.set(0.3+0.7*e,0.1+1.3*e*(1-f*0.6),0.3+0.7*e);m.position.y=top+m.scale.y/2;
      m.material.color.setRGB(1,0.85-0.6*f,0.3-0.3*f);m.material.opacity=1-f*f;},end(){fxGroup.remove(m);m.material.dispose();}});
  }
  // anel colorido de quem jogou
  const c=bombCenter(b,n);const ring=new THREE.Mesh(new THREE.RingGeometry(0.3,0.42,28),new THREE.MeshBasicMaterial({color:col,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2;ring.position.set(c.x,0.05,c.z);fxGroup.add(ring);
  FX.push({t:0,dur:0.8,upd(f){const s=1+f*b.s*1.6;ring.scale.set(s,s,s);ring.material.opacity=1-f;},end(){fxGroup.remove(ring);ring.geometry.dispose();ring.material.dispose();}});
  for(let i=0;i<5;i++){const sp=sprite(emojiTex(['💨','✨','🔥'][i%3]),0.5);sp.position.set(c.x,0.4,c.z);fxGroup.add(sp);const vx=(Math.random()-0.5)*2.5*b.s*0.6,vz=(Math.random()-0.5)*2.5*b.s*0.6,vy=2+Math.random()*2;
    FX.push({t:0,dur:0.9,upd(f){sp.position.set(c.x+vx*f,0.4+vy*f-2.5*f*f,c.z+vz*f);sp.material.opacity=1-f;},end(){fxGroup.remove(sp);sp.material.dispose();}});}
  shake=Math.min(0.35,shake+0.06*b.s);sfx('boom');
}
function dropBomb(b,delay){
  if(!BOARD)return;const n=BOARD.n;const c=bombCenter(b,n);const P=S&&S.players[b.slot];
  const m=makeBomb(P?CHAR(P.char).c:'#f80',0.8+0.25*b.s);m.visible=false;fxGroup.add(m);
  const sh=new THREE.Mesh(shadowGeo,shadowMat.clone());sh.position.set(c.x,0.03,c.z);sh.scale.setScalar(0.1);fxGroup.add(sh);
  let whistled=false;
  FX.push({t:-delay,dur:0.55,upd(f){m.visible=true;if(!whistled){whistled=true;sfx('whistle');}m.position.set(c.x,0.3+7*(1-f)*(1-f),c.z);m.rotation.z=f*3;sh.scale.setScalar(0.3+f*b.s*0.9);sh.material.opacity=0.1+0.3*f;},
    end(){fxGroup.remove(m);disposeObj(m);fxGroup.remove(sh);sh.material.dispose();explodeAt(b,n);}});
}
let hideGhosts=new Set();
function playFx(f){
  if(!BOARD||!S)return;
  if(f.type==='bombs'){
    const stag=Math.min(0.09,3.5/Math.max(1,f.bombs.length));
    f.bombs.forEach((b,i)=>dropBomb(b,0.35+i*stag));
    if(!f.bombs.length)flash('😶 Ninguém atacou!');
  }else if(f.type==='hits'){
    hideGhosts=new Set();
    for(const h of f.hits){const p=S.players[h.slot];addFloat(h.x,h.y,`-${h.n} 💥`,'#ff4d2e',true);
      const a=makeActor(CHAR(p.char),{});a.position.set(W(BOARD.n,h.x),tileTop(h.x,h.y),W(BOARD.n,h.y));fxGroup.add(a);
      FX.push({t:0,dur:1.3,upd(q){const s=q<0.2?q/0.2*1.4:1.4-0.4*(q-0.2);a.scale.setScalar(s);a.userData.sp.material.opacity=1-Math.max(0,q-0.5)*1.8;},end(){fxGroup.remove(a);disposeObj(a);}});}
    if(f.hits.length){sfx('hit');const mine=f.hits.find(h=>h.slot===me);
      if(mine)flash(f.deaths.includes(me)?'💀 Você virou farofa!':`😱 Te acharam! -${mine.n} ❤️`);
      else flash('🎯 '+f.hits.map(h=>CHAR(S.players[h.slot].char).e+' '+S.players[h.slot].name).join(', ')+(f.hits.length>1?' foram achados!':' foi achado!'));}
    else flash('💨 Ninguém foi atingido!');
  }else if(f.type==='shrink'){
    sfx('shrink');flash('🔥 A chapa esquentou! O mapa encolheu');
    for(const h of f.hurt)addFloat(h.x,h.y,'-1 🔥','#ff7a1a',true);
  }else if(f.type==='dice'){showDice(f.movers);}
  else if(f.type==='pickup'){sfx('heart');for(const p of f.list){addFloat(p.x,p.y,'+1 ❤️','#ff3b6b',true);}}
  else if(f.type==='hearts'){sfx('heart');flash('💖 Apareceram vidas no mapa!');}
}

// ---- câmera ----
const CAM={zoom:1,tx:0,tz:0,dist:20,pitch:1.0};
const _v=new THREE.Vector3();
function placeCam(d,tx,tz){camera.position.set(tx,Math.sin(CAM.pitch)*d,tz+Math.cos(CAM.pitch)*d);camera.lookAt(tx,0,tz);camera.updateMatrixWorld();}
function fitCamera(reset){
  const w=Math.max(50,stageEl.clientWidth),h=Math.max(50,stageEl.clientHeight);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  CAM.pitch=w/h<0.85?1.3:1.08;
  const n=BOARD?BOARD.n:9,e=n/2+0.4;
  const pts=[[-e,0,-e],[e,0,-e],[-e,0,e],[e,0,e],[-e,0.9,-e],[e,0.9,-e]];
  let lo=2,hi=300;
  for(let it=0;it<28;it++){const mid=(lo+hi)/2;placeCam(mid,0,0);let ok=true;
    for(const p of pts){_v.set(p[0],p[1],p[2]).project(camera);if(Math.abs(_v.x)>0.97||Math.abs(_v.y)>0.95){ok=false;break;}}
    if(ok)hi=mid;else lo=mid;}
  CAM.dist=hi;if(reset){CAM.zoom=1;CAM.tx=0;CAM.tz=0;}clampPan();applyCam();
}
function clampPan(){const n=BOARD?BOARD.n:9;const lim=n/2*(1-CAM.zoom)+0.5*(CAM.zoom<1?1:0);CAM.tx=Math.max(-lim,Math.min(lim,CAM.tx));CAM.tz=Math.max(-lim,Math.min(lim,CAM.tz));}
function applyCam(){const sx=shake?(Math.random()-0.5)*shake:0,sz=shake?(Math.random()-0.5)*shake:0;placeCam(CAM.dist*CAM.zoom,CAM.tx+sx,CAM.tz+sz);}
function setZoom(z){CAM.zoom=Math.max(0.35,Math.min(1,z));clampPan();applyCam();}
addEventListener('resize',()=>fitCamera(false));
if(window.ResizeObserver)new ResizeObserver(()=>fitCamera(false)).observe(stageEl);

// ---- clique / toque ----
const ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0),_hit=new THREE.Vector3(),_ndc=new THREE.Vector2();
function pickCell(cx,cy){
  if(!BOARD)return null;const r=cv.getBoundingClientRect();_ndc.set((cx-r.left)/r.width*2-1,-(cy-r.top)/r.height*2+1);
  ray.setFromCamera(_ndc,camera);if(!ray.ray.intersectPlane(plane,_hit))return null;
  const n=BOARD.n;const x=Math.floor(_hit.x+n/2),y=Math.floor(_hit.z+n/2);
  if(x<0||y<0||x>=n||y>=n)return null;return{x,y};
}
const PTR={down:new Map(),drag:false,pinch:0,startZoom:1};
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);PTR.down.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY});
  if(PTR.down.size===1)PTR.drag=false;
  if(PTR.down.size===2){const[a,b]=[...PTR.down.values()];PTR.pinch=Math.hypot(a.x-b.x,a.y-b.y);PTR.startZoom=CAM.zoom;PTR.drag=true;}});
cv.addEventListener('pointermove',e=>{
  const d=PTR.down.get(e.pointerId);
  if(!d){if(e.pointerType==='mouse'){const c=pickCell(e.clientX,e.clientY);setHover(c);}return;}
  const dx=e.clientX-d.x,dy=e.clientY-d.y;d.x=e.clientX;d.y=e.clientY;
  if(PTR.down.size===2){const[a,b]=[...PTR.down.values()];const dist=Math.hypot(a.x-b.x,a.y-b.y);if(PTR.pinch>0)setZoom(PTR.startZoom*PTR.pinch/dist);return;}
  if(!PTR.drag&&Math.hypot(e.clientX-d.sx,e.clientY-d.sy)>10)PTR.drag=true;
  if(PTR.drag&&CAM.zoom<1){const wpp=2*CAM.dist*CAM.zoom*Math.tan(camera.fov*Math.PI/360)/cv.clientHeight;CAM.tx-=dx*wpp;CAM.tz-=dy*wpp/Math.sin(CAM.pitch);clampPan();applyCam();}
  if(e.pointerType==='mouse'&&!PTR.drag)setHover(pickCell(e.clientX,e.clientY));
});
function ptrEnd(e,cancel){const d=PTR.down.get(e.pointerId);PTR.down.delete(e.pointerId);
  if(d&&!cancel&&!PTR.drag&&PTR.down.size===0){const c=pickCell(e.clientX,e.clientY);if(c)onCellTap(c);}
  if(PTR.down.size===0)PTR.pinch=0;}
cv.addEventListener('pointerup',e=>ptrEnd(e,false));
cv.addEventListener('pointercancel',e=>ptrEnd(e,true));
cv.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')setHover(null);});
cv.addEventListener('wheel',e=>{e.preventDefault();setZoom(CAM.zoom*(e.deltaY>0?1.12:0.89));},{passive:false});

// ---- loop ----
let lastT=performance.now();
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(0.05,(now-lastT)/1000);lastT=now;const t=now/1000;
  animBoard(dt);
  for(let i=FX.length-1;i>=0;i--){const f=FX[i];f.t+=dt;if(f.t<0)continue;const q=Math.min(1,f.t/f.dur);f.upd(q);if(q>=1){FX.splice(i,1);f.end&&f.end();}}
  if(shake>0){shake=Math.max(0,shake-dt*0.8);}
  applyCam();
  for(const a of actorsGroup.children){const sp=a.userData.sp;if(sp)sp.position.y=0.55+Math.sin(t*2+a.userData.phase)*0.04;}
  for(const h of heartsGroup.children){const sp=h.userData.sp;sp.position.y=0.5+Math.sin(t*3+h.userData.phase)*0.1;const s=0.62+Math.sin(t*6+h.userData.phase)*0.04;sp.scale.set(s,s,1);}
  for(const b of planGroup.children){b.rotation.y=Math.sin(t*3+b.userData.phase)*0.2;const sp=b.userData.spark;sp.material.opacity=0.6+0.4*Math.sin(t*20+b.userData.phase);}
  if(myActor&&myActor.visible){const u=myActor.userData;const p=myActor.position;p.x+=(u.tx-p.x)*Math.min(1,dt*6);p.z+=(u.tz-p.z)*Math.min(1,dt*6);
    p.y=tileTop(u.gx,u.gy)+Math.abs(Math.sin(t*4))*0.06;if(u.ring)u.ring.scale.setScalar(1+Math.sin(t*4)*0.06);}
  if(previewActor&&previewActor.visible)previewActor.userData.sp.position.y=0.55+Math.sin(t*5)*0.06;
  renderer.render(scene,camera);
}
