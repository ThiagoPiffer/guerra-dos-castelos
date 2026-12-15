'use strict';
// ================= CONFIG =================
const MAX_HP=7,MAX_PLAYERS=10,BUDGET=3,DICE_CAP=8,MAX_ROUNDS=60;
const HIDE_MS=35000,ATTACK_MS=40000,HITS_MS=2600,SHRINK_MS=2800,DICE_MS=2600,MOVE_MS=25000;
const GRACE_MS=20000,HB_MS=2500,HB_TIMEOUT=13000;
const SHRINK_EVERY=3,HEART_EVERY=6;
const PREFIX='marmitabomba-';
const QS=new URLSearchParams(location.search);
const LOCAL=QS.has('local');
const PEER_OPTS=QS.get('ps')?{host:QS.get('ps').split(':')[0],port:+QS.get('ps').split(':')[1],path:'/',secure:false,debug:1}:{debug:1};
const CHARS=[
  {id:'morango',e:'🍓',n:'Morango',c:'#e63946'},
  {id:'melancia',e:'🍉',n:'Melancia',c:'#2bb673'},
  {id:'banana',e:'🍌',n:'Banana',c:'#e0b400'},
  {id:'abacaxi',e:'🍍',n:'Abacaxi',c:'#f08c00'},
  {id:'burger',e:'🍔',n:'Hambúrguer',c:'#8d5a2b'},
  {id:'pizza',e:'🍕',n:'Pizza',c:'#ff6b1a'},
  {id:'cafe',e:'☕',n:'Café',c:'#6f4e37'},
  {id:'biscoito',e:'🍪',n:'Biscoito',c:'#c68642'},
  {id:'sushi',e:'🍣',n:'Sushi',c:'#ff5fa2'},
  {id:'onigiri',e:'🍙',n:'Onigiri',c:'#4a4e69'},
  {id:'lamen',e:'🍜',n:'Lámen',c:'#d62828'},
  {id:'donut',e:'🍩',n:'Donut',c:'#9b51e0'},
];
const CHAR=id=>CHARS.find(c=>c.id===id)||{id:'?',e:'❓',n:'?',c:'#888888'};
const BOMBS={1:{cost:1,name:'Mini 1×1'},2:{cost:2,name:'Média 2×2'},3:{cost:3,name:'Mega 3×3'}};

// ================= UTIL =================
const rid=()=>Math.random().toString(36).slice(2,10);
const clone=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const randInt=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const sum=a=>(a||[]).reduce((x,y)=>x+y,0);
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

// ================= REGRAS (compartilhadas) =================
function sizeFor(n){return Math.min(17,7+2*Math.ceil(Math.max(2,n)/2));} // 2→9 ... 10→17
function isPillar(x,y){return x%2===1&&y%2===1;}
function inZone(n,k,x,y){return x>=k&&y>=k&&x<n-k&&y<n-k;}
function walkable(n,k,x,y){return inZone(n,k,x,y)&&!isPillar(x,y);}
function canShrink(n,k){return n-2*(k+1)>=3;}
function rollsFor(h){return h<=0?0:Math.min(DICE_CAP,2**(h-1));}
function bombBox(b){const o=b.s===3?1:0;return{x0:b.x-o,y0:b.y-o,x1:b.x-o+b.s-1,y1:b.y-o+b.s-1};}
function covers(b,x,y){const r=bombBox(b);return x>=r.x0&&x<=r.x1&&y>=r.y0&&y<=r.y1;}
function bombCells(b,n){const r=bombBox(b),out=[];for(let y=r.y0;y<=r.y1;y++)for(let x=r.x0;x<=r.x1;x++)if(x>=0&&y>=0&&x<n&&y<n)out.push([x,y]);return out;}
function clampAnchor(s,x,y,n){
  if(s===3)return[Math.max(1,Math.min(n-2,x)),Math.max(1,Math.min(n-2,y))];
  if(s===2)return[Math.max(0,Math.min(n-2,x)),Math.max(0,Math.min(n-2,y))];
  return[Math.max(0,Math.min(n-1,x)),Math.max(0,Math.min(n-1,y))];
}
function planCost(list){return sum((list||[]).map(b=>BOMBS[b.s]?BOMBS[b.s].cost:99));}
function reachable(n,k,sx,sy,steps){
  const D=new Map();D.set(sx+','+sy,0);const q=[[sx,sy]];let qi=0;
  while(qi<q.length){const[x,y]=q[qi++];const d=D.get(x+','+y);if(d>=steps)continue;
    for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,key=nx+','+ny;
      if(D.has(key)||!walkable(n,k,nx,ny))continue;D.set(key,d+1);q.push([nx,ny]);}}
  return D;
}

// ================= ANFITRIÃO (regras) =================
let HS=null;const HS_PIDS={};
function hostInit(code){HS={code,s:{phase:'lobby',players:[],round:0,n:9,k:0,hearts:[],ghosts:{},scorch:{},fx:[],fxSeq:0,timerEnd:0,timerLeft:0,log:[],winner:-1,closing:false,reveal:null,hostAway:false},priv:{},pend:{},plans:{},pendingHits:null,timer:null,startTimer:null,botT:[],pids:HS_PIDS};}
function hlog(t){const L=HS.s.log;L.push(t);if(L.length>14)L.shift();}
function addFx(o){const s=HS.s;o.seq=++s.fxSeq;s.fx.push(o);if(s.fx.length>8)s.fx.shift();}
function hostSave(){try{localStorage.setItem('mb_host',JSON.stringify({code:HS.code,at:Date.now(),s:HS.s,priv:HS.priv,pend:HS.pend,plans:HS.plans,pendingHits:HS.pendingHits,token:myToken,name:myName}));}catch(e){}}
function hbroadcast(){
  const s=HS.s;s.timerLeft=s.timerEnd?Math.max(0,s.timerEnd-Date.now()):0;
  for(const p of s.players)if(p.connected&&!p.bot&&p.cid)
    sendTo(p.cid,{t:'state',s,my:HS.priv[p.slot]||null,pend:HS.pend[p.slot]||null,plan:HS.plans[p.slot]||null});
  hostSave();dirAdvertise(false);
}
function setTimer(ms,fn){clearTimeout(HS.timer);HS.s.timerEnd=Date.now()+ms;HS.timer=setTimeout(fn,ms);}
function clearTimer(){clearTimeout(HS.timer);HS.timer=null;HS.s.timerEnd=0;}
function botLater(ms,fn){HS.botT.push(setTimeout(fn,ms));}
function clearBots(){HS.botT.forEach(clearTimeout);HS.botT=[];}
function newPlayer(slot,name,cid,token,bot){return{slot,name,cid,token,bot:!!bot,char:null,hp:MAX_HP,alive:true,ready:false,hits:0,dice:null,diceRound:0,moving:false,connected:true,away:false,mic:'off',pid:null,goneAt:0,lastSeen:Date.now(),kills:0,place:0,diedRound:0};}
function reslot(){HS.s.players.forEach((p,i)=>{p.slot=i;if(p.connected&&!p.bot)sendTo(p.cid,{t:'welcome',you:i});});}
const isGone=p=>!p.bot&&!p.connected&&Date.now()-p.goneAt>=GRACE_MS;
function pidFor(cid){return cid==='self'?(net&&net.peer?net.peer.id:null):(HS.pids[cid]||null);}
function freeChar(){const used=new Set(HS.s.players.map(p=>p.char));const f=CHARS.filter(c=>!used.has(c.id));return f.length?f[randInt(0,f.length-1)].id:CHARS[0].id;}
function walkCells(){const s=HS.s,out=[];for(let y=0;y<s.n;y++)for(let x=0;x<s.n;x++)if(walkable(s.n,s.k,x,y))out.push([x,y]);return out;}
function randCell(){const c=walkCells();return c[randInt(0,c.length-1)];}
function nearestWalk(x,y){let best=[],bd=1e9;for(const c of walkCells()){const d=Math.abs(c[0]-x)+Math.abs(c[1]-y);if(d<bd){bd=d;best=[c];}else if(d===bd)best.push(c);}return best[randInt(0,best.length-1)];}
function validCell(m){return m&&Number.isInteger(m.x)&&Number.isInteger(m.y);}

function hostOnData(cid,m){
  if(!HS||!m||typeof m!=='object')return;const s=HS.s;
  const p=s.players.find(q=>q.cid===cid&&!q.bot);
  if(p)p.lastSeen=Date.now();
  if(m.t==='join'){
    const old=m.token?s.players.find(q=>q.token===m.token&&!q.bot):null;
    if(old){const was=!old.connected;old.cid=cid;old.pid=pidFor(cid);old.connected=true;old.goneAt=0;old.away=false;old.lastSeen=Date.now();
      sendTo(cid,{t:'welcome',you:old.slot});if(was&&cid!=='self')hlog(`🔌 ${old.name} voltou!`);hbroadcast();return;}
    if(p)return;
    if(s.phase!=='lobby'||s.closing||s.players.length>=MAX_PLAYERS){sendTo(cid,{t:'reject',reason:s.phase==='lobby'?'A sala está cheia!':'O jogo já começou.'});return;}
    const name=String(m.name||'').trim().slice(0,14)||'Jogador';
    const np=newPlayer(s.players.length,name,cid,String(m.token||rid()),false);np.pid=pidFor(cid);np.char=freeChar();s.players.push(np);
    sendTo(cid,{t:'welcome',you:np.slot});hlog(`👋 ${name} entrou na sala`);
    hbroadcast();return;
  }
  if(!p){sendTo(cid,{t:'rejoin'});return;}
  switch(m.t){
    case 'pong':break;
    case 'start':if(cid==='self'&&s.phase==='lobby'&&!s.closing&&s.players.length>=2){s.closing=true;hlog('🔒 Sala fechada! Começando...');hbroadcast();HS.startTimer=setTimeout(hostStartGame,1200);}break;
    case 'char':if(s.phase==='lobby'&&CHARS.some(c=>c.id===m.id)&&!s.players.some(q=>q!==p&&q.char===m.id)){p.char=m.id;hbroadcast();}break;
    case 'addbot':if(cid==='self'&&s.phase==='lobby'&&!s.closing&&s.players.length<MAX_PLAYERS){
      const ch=freeChar();const b=newPlayer(s.players.length,'Bot '+CHAR(ch).n,null,'bot'+rid(),true);b.char=ch;s.players.push(b);hlog(`🤖 ${b.name} entrou`);hbroadcast();}break;
    case 'kick':if(cid==='self'&&s.phase==='lobby'&&!s.closing){const q=s.players[m.slot];if(q&&q.bot){s.players.splice(m.slot,1);reslot();hbroadcast();}}break;
    case 'hide':if(s.phase==='hide'&&p.alive&&validCell(m)&&walkable(s.n,s.k,m.x,m.y)){HS.pend[p.slot]={x:m.x,y:m.y};p.ready=!!m.ready;hbroadcast();checkAdvance();}break;
    case 'bombs':if(s.phase==='attack'&&p.alive&&Array.isArray(m.list)){
      const list=[];let cost=0;
      for(const b of m.list.slice(0,3)){const sz=+b.s;if(!BOMBS[sz]||!validCell(b))continue;if(cost+BOMBS[sz].cost>BUDGET)continue;cost+=BOMBS[sz].cost;
        const[x,y]=clampAnchor(sz,b.x,b.y,s.n);list.push({s:sz,x,y});}
      HS.plans[p.slot]=list;p.ready=!!m.ready;hbroadcast();checkAdvance();}break;
    case 'move':if(s.phase==='move'&&p.alive&&p.moving&&validCell(m)){const pos=HS.priv[p.slot];
      if(pos&&reachable(s.n,s.k,pos.x,pos.y,sum(p.dice)).has(m.x+','+m.y)){HS.pend[p.slot]={x:m.x,y:m.y};p.ready=!!m.ready;hbroadcast();checkAdvance();}}break;
    case 'vis':{const a=!!m.away;if(p.away!==a){p.away=a;if(cid==='self')s.hostAway=a;hbroadcast();}break;}
    case 'mic':{const v=['on','muted','off'].includes(m.v)?m.v:'off';if(p.mic!==v){p.mic=v;hbroadcast();}break;}
    case 'restart':if(cid==='self'&&s.phase==='gameover')hostRestart();break;
  }
}
function hostOnClose(cid){if(!HS)return;const p=HS.s.players.find(q=>q.cid===cid&&!q.bot);if(p)hostLost(p);}
function hostLost(p){
  const s=HS.s;
  if(s.phase==='lobby'){s.players.splice(s.players.indexOf(p),1);hlog(`🚪 ${p.name} saiu`);
    if(s.closing){clearTimeout(HS.startTimer);s.closing=false;}reslot();hbroadcast();return;}
  if(!p.connected)return;
  p.connected=false;p.cid=null;p.pid=null;p.mic='off';p.goneAt=Date.now();p.away=false;
  hlog(`📴 ${p.name} caiu, esperando voltar...`);hbroadcast();setTimeout(graceCheck,GRACE_MS+200);
}
function graceCheck(){if(!HS)return;hbroadcast();checkAdvance();}
setInterval(()=>{
  if(!HS||!isHost)return;const now=Date.now();
  for(const p of HS.s.players){if(p.bot||p.cid==='self'||!p.connected)continue;
    sendTo(p.cid,{t:'ping'});
    if(now-(p.lastSeen||now)>HB_TIMEOUT)hostLost(p);}
},HB_MS);

function waiting(p){const ph=HS.s.phase;return p.alive&&!p.ready&&!isGone(p)&&(ph!=='move'||p.moving);}
function checkAdvance(){
  const s=HS.s;if(!['hide','attack','move'].includes(s.phase))return;
  if(s.players.some(waiting))return;
  if(s.phase==='hide')endHide();else if(s.phase==='attack')resolveAttack();else resolveMove();
}

function hostStartGame(){
  const s=HS.s;s.closing=false;clearBots();
  s.n=sizeFor(s.players.length);s.k=0;s.round=0;s.hearts=[];s.ghosts={};s.scorch={};s.winner=-1;s.reveal=null;s.fx=[];
  HS.priv={};HS.pend={};HS.plans={};HS.pendingHits=null;
  s.players.forEach(p=>{if(!p.char)p.char=freeChar();Object.assign(p,{hp:MAX_HP,alive:true,ready:false,hits:0,dice:null,diceRound:0,moving:false,kills:0,place:0,diedRound:0});});
  s.phase='hide';hlog(`🙈 Escondam-se! Mapa ${s.n}×${s.n}`);
  for(const p of s.players)if(p.bot)botLater(randInt(1500,5000),()=>{if(s.phase!=='hide')return;const c=randCell();HS.pend[p.slot]={x:c[0],y:c[1]};p.ready=true;hbroadcast();checkAdvance();});
  setTimer(HIDE_MS,endHide);hbroadcast();
}
function endHide(){
  const s=HS.s;if(s.phase!=='hide')return;clearTimer();clearBots();
  for(const p of s.players){const c=HS.pend[p.slot];if(c&&walkable(s.n,s.k,c.x,c.y))HS.priv[p.slot]={x:c.x,y:c.y};else{const r=randCell();HS.priv[p.slot]={x:r[0],y:r[1]};}}
  HS.pend={};hlog('🤫 Todo mundo escondido!');startRound();
}
function startRound(){
  const s=HS.s;clearTimer();clearBots();s.round++;s.phase='attack';HS.plans={};HS.pend={};
  for(const p of s.players){p.ready=!p.alive;p.hits=0;p.moving=false;}
  hlog(`🔔 Rodada ${s.round}: hora do ataque!`);
  for(const p of s.players)if(p.bot&&p.alive)botLater(randInt(2000,7000),()=>{if(s.phase!=='attack'||!p.alive)return;HS.plans[p.slot]=botPlan(p);p.ready=true;hbroadcast();checkAdvance();});
  setTimer(ATTACK_MS,resolveAttack);hbroadcast();
}
function resolveAttack(){
  const s=HS.s;if(s.phase!=='attack')return;clearTimer();clearBots();
  const bombs=[];
  for(const p of s.players){if(!p.alive)continue;for(const b of HS.plans[p.slot]||[])bombs.push({slot:p.slot,s:b.s,x:b.x,y:b.y});}
  shuffle(bombs);
  const hits=[];
  for(const p of s.players){if(!p.alive)continue;const pos=HS.priv[p.slot];if(!pos)continue;
    const by=bombs.filter(b=>b.slot!==p.slot&&covers(b,pos.x,pos.y)).map(b=>b.slot);
    if(by.length)hits.push({slot:p.slot,n:by.length,x:pos.x,y:pos.y,by:[...new Set(by)]});}
  HS.pendingHits={hits,bombs};HS.plans={};
  for(const p of s.players)p.ready=false;
  hlog(bombs.length?`💣 ${bombs.length} bomba${bombs.length>1?'s':''} caindo!`:'😶 Ninguém jogou bomba...');
  addFx({type:'bombs',round:s.round,bombs});
  s.phase='boom';
  setTimer(dropMs(bombs.length),applyHits);hbroadcast();
}
function dropMs(n){return 900+Math.min(n,40)*90+600;}
function applyHits(){
  const s=HS.s;if(s.phase!=='boom'||!HS.pendingHits)return;clearTimer();
  const{hits,bombs}=HS.pendingHits;HS.pendingHits=null;
  for(const b of bombs)for(const[x,y]of bombCells(b,s.n))s.scorch[x+','+y]=s.round;
  const deaths=[];
  for(const h of hits){const p=s.players[h.slot];p.hits=h.n;p.hp=Math.max(0,p.hp-h.n);s.ghosts[h.slot]={x:h.x,y:h.y,r:s.round};
    const who=h.by.map(i=>s.players[i].name).join(', ');
    hlog(`💥 ${p.name} levou ${h.n} bomba${h.n>1?'s':''} (${who})`);}
  for(const h of hits){const p=s.players[h.slot];if(p.hp<=0){killPlayer(p,h.by);deaths.push(h.slot);}}
  if(!hits.length&&bombs.length)hlog('💨 Ninguém foi atingido!');
  addFx({type:'hits',hits,deaths});
  setTimer(hits.length?HITS_MS:900,afterBoom);hbroadcast();
}
function killPlayer(p,by){
  const s=HS.s;p.alive=false;p.hp=0;p.diedRound=s.round;p.moving=false;p.ready=true;
  const g=s.ghosts[p.slot]||(HS.priv[p.slot]?{x:HS.priv[p.slot].x,y:HS.priv[p.slot].y,r:s.round}:null);if(g){g.dead=true;s.ghosts[p.slot]=g;}
  p.place=s.players.filter(q=>q.alive).length+1;
  for(const i of by)if(i!==p.slot)s.players[i].kills++;
  const who=by.filter(i=>i!==p.slot).map(i=>s.players[i].name);
  hlog(`💀 ${p.name} virou farofa${who.length?' ('+who.join(', ')+')':''}!`);
}
function afterBoom(){
  const s=HS.s;if(s.phase!=='boom')return;clearTimer();
  if(checkGameOver())return;
  if(s.round%SHRINK_EVERY===0&&canShrink(s.n,s.k)){doShrink();return;}
  startMove();
}
function doShrink(){
  const s=HS.s;s.k++;const hurt=[],deaths=[];const side=s.n-2*s.k;
  hlog(`🔥 A chapa esquentou! Mapa agora é ${side}×${side}`);
  s.hearts=s.hearts.filter(h=>inZone(s.n,s.k,h.x,h.y));
  for(const p of s.players){if(!p.alive)continue;const pos=HS.priv[p.slot];if(!pos||inZone(s.n,s.k,pos.x,pos.y))continue;
    hurt.push({slot:p.slot,x:pos.x,y:pos.y});p.hp=Math.max(0,p.hp-1);p.hits+=1;s.ghosts[p.slot]={x:pos.x,y:pos.y,r:s.round};
    const c=nearestWalk(pos.x,pos.y);HS.priv[p.slot]={x:c[0],y:c[1]};
    if(p.hp<=0){killPlayer(p,[]);deaths.push(p.slot);}else hlog(`🔥 ${p.name} queimou o pé na borda!`);}
  addFx({type:'shrink',k:s.k,hurt,deaths});s.phase='shrink';
  setTimer(SHRINK_MS,()=>{if(HS.s.phase!=='shrink')return;clearTimer();if(!checkGameOver())startMove();});
  hbroadcast();
}
function startMove(){
  const s=HS.s;const movers=s.players.filter(p=>p.alive&&p.hits>0);
  if(!movers.length){endRound([]);return;}
  HS.pend={};const list=[];
  for(const p of s.players){p.moving=false;p.ready=true;}
  for(const p of movers){const r=rollsFor(p.hits);p.dice=Array.from({length:r},()=>randInt(1,6));p.diceRound=s.round;p.moving=true;p.ready=false;
    list.push({slot:p.slot,dice:p.dice});hlog(`🎲 ${p.name} rolou ${p.dice.join(' + ')} = ${sum(p.dice)} passos`);}
  addFx({type:'dice',movers:list});s.phase='move';
  for(const p of movers)if(p.bot)botLater(DICE_MS+randInt(1200,4500),()=>{if(s.phase!=='move'||!p.moving)return;const c=botMove(p);HS.pend[p.slot]={x:c[0],y:c[1]};p.ready=true;hbroadcast();checkAdvance();});
  setTimer(DICE_MS+MOVE_MS,resolveMove);hbroadcast();
}
function resolveMove(){
  const s=HS.s;if(s.phase!=='move')return;clearTimer();clearBots();
  for(const p of s.players){if(p.moving){const c=HS.pend[p.slot];if(c)HS.priv[p.slot]={x:c.x,y:c.y};}p.moving=false;}
  HS.pend={};
  const picks=[];
  for(const h of[...s.hearts]){
    const here=shuffle(s.players.filter(p=>p.alive&&HS.priv[p.slot]&&HS.priv[p.slot].x===h.x&&HS.priv[p.slot].y===h.y));
    if(!here.length)continue;const p=here[0];p.hp=Math.min(MAX_HP,p.hp+1);s.hearts.splice(s.hearts.indexOf(h),1);
    picks.push({slot:p.slot,x:h.x,y:h.y});hlog(`💖 ${p.name} pegou uma vida!`);}
  endRound(picks);
}
function endRound(picks){
  const s=HS.s;
  if(picks.length)addFx({type:'pickup',list:picks});
  for(const p of s.players)p.hits=0;
  if(s.round%HEART_EVERY===0)spawnHearts();
  if(checkGameOver())return;
  startRound();
}
function spawnHearts(){
  const s=HS.s;const alive=s.players.filter(p=>p.alive).length;const want=Math.max(1,Math.round(alive/3));
  const taken=new Set(s.hearts.map(h=>h.x+','+h.y));
  for(const p of s.players)if(p.alive&&HS.priv[p.slot])taken.add(HS.priv[p.slot].x+','+HS.priv[p.slot].y);
  const free=shuffle(walkCells().filter(c=>!taken.has(c[0]+','+c[1])));
  const add=free.slice(0,want).map(c=>({x:c[0],y:c[1]}));
  s.hearts.push(...add);
  if(add.length){addFx({type:'hearts',list:add});hlog(`💖 Apareceu${add.length>1?'ram':''} ${add.length} vida${add.length>1?'s':''} no mapa!`);}
}
function checkGameOver(){
  const s=HS.s;const alive=s.players.filter(p=>p.alive);
  if(alive.length>1&&s.round<MAX_ROUNDS)return false;
  clearTimer();clearBots();s.phase='gameover';
  if(alive.length===1){s.winner=alive[0].slot;alive[0].place=1;hlog(`🏆 ${alive[0].name} venceu!`);}
  else if(alive.length===0){s.winner=-1;hlog('🤝 Empate! Todo mundo virou farofa.');}
  else{alive.sort((a,b)=>b.hp-a.hp);alive.forEach((p,i)=>p.place=i+1);
    if(alive[0].hp>alive[1].hp){s.winner=alive[0].slot;hlog(`🏆 ${alive[0].name} venceu com mais vida!`);}else{s.winner=-1;hlog('🤝 Empate!');}}
  s.reveal={};for(const p of s.players)if(HS.priv[p.slot])s.reveal[p.slot]=HS.priv[p.slot];
  hbroadcast();return true;
}
function hostRestart(){
  const s=HS.s;clearTimer();clearBots();
  s.players=s.players.filter(p=>p.bot||p.connected);reslot();
  Object.assign(s,{phase:'lobby',round:0,k:0,hearts:[],ghosts:{},scorch:{},fx:[],winner:-1,reveal:null,closing:false});
  s.players.forEach(p=>Object.assign(p,{hp:MAX_HP,alive:true,ready:false,hits:0,dice:null,moving:false,kills:0,place:0}));
  HS.priv={};HS.pend={};HS.plans={};hlog('🔁 Nova partida! Escolham os personagens.');hbroadcast();
}
function resumePhase(){
  const s=HS.s;clearTimer();
  const left=Math.max(4000,s.timerLeft||0);
  if(s.phase==='hide')setTimer(left,endHide);
  else if(s.phase==='attack')setTimer(left,resolveAttack);
  else if(s.phase==='boom'){if(HS.pendingHits)setTimer(1500,applyHits);else setTimer(1500,afterBoom);}
  else if(s.phase==='shrink')setTimer(1500,()=>{if(HS.s.phase!=='shrink')return;clearTimer();if(!checkGameOver())startMove();});
  else if(s.phase==='move')setTimer(left,resolveMove);
  if(s.phase==='lobby')s.closing=false;
  // bots voltam a agir
  if(s.phase==='hide')for(const p of s.players)if(p.bot&&!p.ready){const c=randCell();HS.pend[p.slot]={x:c[0],y:c[1]};p.ready=true;}
  if(s.phase==='attack')for(const p of s.players)if(p.bot&&p.alive&&!p.ready){HS.plans[p.slot]=botPlan(p);p.ready=true;}
  if(s.phase==='move')for(const p of s.players)if(p.bot&&p.moving&&!p.ready){const c=botMove(p);HS.pend[p.slot]={x:c[0],y:c[1]};p.ready=true;}
  hbroadcast();
}

// ================= BOTS =================
function botPlan(p){
  const s=HS.s,n=s.n;const targets=[];
  for(const q of s.players){if(!q.alive||q.slot===p.slot)continue;const g=s.ghosts[q.slot];
    if(g&&!g.dead&&s.round-g.r<=3)targets.push({x:g.x,y:g.y,spread:q.diceRound>=g.r&&q.dice?sum(q.dice):0});}
  const pickNear=t=>{if(!t.spread)return[t.x,t.y];const R=[...reachable(n,s.k,t.x,t.y,t.spread).keys()];const c=R[randInt(0,R.length-1)].split(',').map(Number);return c;};
  const fresh=()=>{const c=walkCells().filter(c=>s.scorch[c[0]+','+c[1]]===undefined||s.round-s.scorch[c[0]+','+c[1]]>3);const a=c.length?c:walkCells();return a[randInt(0,a.length-1)];};
  const plan=[];
  if(targets.length&&Math.random()<0.8){
    const t=targets[randInt(0,targets.length-1)];const c=pickNear(t);
    if(Math.random()<0.6)plan.push({s:3,x:c[0],y:c[1]});
    else{plan.push({s:2,x:c[0],y:c[1]});const d=pickNear(t);plan.push({s:1,x:d[0],y:d[1]});}
  }else{
    const opt=[[3],[2,1],[1,1,1]][randInt(0,2)];
    for(const sz of opt){const c=fresh();plan.push({s:sz,x:c[0],y:c[1]});}
  }
  return plan.map(b=>{const[x,y]=clampAnchor(b.s,b.x,b.y,n);return{s:b.s,x,y};});
}
function botMove(p){
  const s=HS.s;const pos=HS.priv[p.slot];const steps=sum(p.dice);
  const R=reachable(s.n,s.k,pos.x,pos.y,steps);
  const heart=s.hearts.find(h=>R.has(h.x+','+h.y));
  if(heart&&Math.random()<0.7)return[heart.x,heart.y];
  const all=[...R.entries()];const far=all.filter(([k,d])=>d>=Math.max(1,Math.floor(steps*0.6)));
  const pick=(far.length?far:all)[randInt(0,(far.length?far:all).length-1)][0].split(',').map(Number);
  return pick;
}
