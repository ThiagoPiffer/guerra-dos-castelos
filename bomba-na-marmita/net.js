'use strict';
// ================= REDE (transporte) =================
const $=id=>document.getElementById(id);
function genCode(){const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<5;i++)s+=A[Math.floor(Math.random()*A.length)];return s;}
function peerHost(code,h){
  const peer=new Peer(PREFIX+code,PEER_OPTS);const conns={};let n=0;
  peer.on('call',c=>{try{voiceIncoming(c);}catch(e){console.warn(e);}});
  peer.on('open',()=>h.onReady());
  peer.on('error',e=>h.onError(e));
  peer.on('disconnected',()=>{setTimeout(()=>{try{if(!peer.destroyed)peer.reconnect();}catch(e){}},1000);});
  peer.on('connection',c=>{const cid='c'+(++n);conns[cid]=c;
    c.on('open',()=>h.onConn(cid,c.peer));c.on('data',d=>h.onData(cid,d));
    c.on('close',()=>{if(conns[cid]){delete conns[cid];h.onClose(cid);}});c.on('error',()=>{});});
  return{peer,send(cid,m){const c=conns[cid];if(c&&c.open)try{c.send(m);}catch(e){}},close(){try{peer.destroy();}catch(e){}}};
}
function peerClient(code,h){
  const peer=new Peer(undefined,PEER_OPTS);let conn=null;
  peer.on('call',c=>{try{voiceIncoming(c);}catch(e){console.warn(e);}});
  peer.on('open',()=>{conn=peer.connect(PREFIX+code,{reliable:true,serialization:'json'});
    conn.on('open',()=>h.onOpen());conn.on('data',d=>h.onData(d));conn.on('close',()=>h.onClose());conn.on('error',e=>h.onError(e));});
  peer.on('error',e=>h.onError(e));
  return{peer,send(m){if(conn&&conn.open)try{conn.send(m);}catch(e){}},close(){try{peer.destroy();}catch(e){}}};
}
function localHost(code,h){
  const bc=new BroadcastChannel(PREFIX+code),known=new Set();
  bc.onmessage=e=>{const m=e.data;if(m.to!=='host')return;
    if(m.k==='hello'){known.add(m.from);bc.postMessage({to:m.from,k:'ack'});h.onConn(m.from,null);}
    else if(m.k==='data'&&known.has(m.from))h.onData(m.from,m.d);
    else if(m.k==='bye'&&known.has(m.from)){known.delete(m.from);h.onClose(m.from);}};
  setTimeout(()=>h.onReady(),30);
  addEventListener('pagehide',()=>bc.postMessage({to:'*',k:'hostbye'}));
  return{send(cid,d){bc.postMessage({to:cid,k:'data',d});},close(){bc.close();}};
}
function localClient(code,h){
  const id='L'+rid(),bc=new BroadcastChannel(PREFIX+code);let open=false,closed=false;
  bc.onmessage=e=>{if(closed)return;const m=e.data;
    if(m.to===id&&m.k==='ack'&&!open){open=true;h.onOpen();}
    else if(m.to===id&&m.k==='data')h.onData(m.d);
    else if(m.k==='hostbye'&&open){h.onClose();}};
  bc.postMessage({to:'host',from:id,k:'hello'});
  setTimeout(()=>{if(!open&&!closed)h.onError({type:'peer-unavailable'});},6000);
  addEventListener('pagehide',()=>bc.postMessage({to:'host',from:id,k:'bye'}));
  return{send(d){if(!closed)bc.postMessage({to:'host',from:id,k:'data',d});},close(){closed=true;bc.close();}};
}

let net=null,isHost=false,roomCode='',myToken=null,myName='';
function sendTo(cid,msg){
  if(!cid)return;
  if(cid==='self'){const c=clone(msg);setTimeout(()=>onClientData(c),0);}
  else if(net)net.send(cid,msg);
}
function act(msg){if(isHost)setTimeout(()=>hostOnData('self',msg),0);else if(net)net.send(msg);}

// ================= CLIENTE: conexão =================
let me=-1,S=null;
let connState='idle',lastHostMsg=0,reconnectStart=0,reconnectTimer=null,hiddenAt=0;
function saveSess(){try{localStorage.setItem('mb_sess',JSON.stringify({code:roomCode,token:myToken,name:myName,at:Date.now()}));}catch(e){}}
function loadJSON(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}}

function clientConnect(code,first){
  connState='connecting';
  const n=(LOCAL?localClient:peerClient)(code,{
    onOpen(){if(net!==n)return;connState='open';lastHostMsg=Date.now();n.send({t:'join',name:myName,token:myToken});},
    onData(m){if(net!==n)return;lastHostMsg=Date.now();onClientData(m);},
    onClose(){if(net!==n)return;connLost();},
    onError(e){if(net!==n)return;
      if(first&&me<0){lobbyMsg(e&&e.type==='peer-unavailable'?'Sala não encontrada. Confira o código.':'Erro de conexão: '+(e&&e.type||e));setBusy(false);try{n.close();}catch(x){}net=null;connState='idle';}
      else if(connState!=='welcomed')scheduleRetry();}
  });
  net=n;
  if(first)setTimeout(()=>{if(net===n&&me<0&&connState!=='welcomed'){lobbyMsg('Não consegui conectar. Confira o código e tente de novo.');try{n.close();}catch(x){}net=null;setBusy(false);}},15000);
}
function connLost(){
  if(isHost||me<0||connState==='lost')return;
  connState='lost';reconnectStart=Date.now();
  showNet('📡 Conexão perdida. Reconectando...',true);scheduleRetry(300);
}
function scheduleRetry(delay=2500){
  clearTimeout(reconnectTimer);
  reconnectTimer=setTimeout(()=>{
    if(connState==='welcomed')return;
    if(Date.now()-reconnectStart>90000){giveUp();return;}
    try{net&&net.close();}catch(e){}
    clientConnect(roomCode,false);const n=net;
    setTimeout(()=>{if(net===n&&connState!=='welcomed')scheduleRetry();},8000);
  },delay);
}
function giveUp(){connState='dead';try{net&&net.close();}catch(e){}$('goneTxt').textContent='Não consegui reconectar com o anfitrião. Ele pode ter fechado a sala.';show('gone',true);showNet('');}
setInterval(()=>{
  if(isHost||me<0)return;
  if(connState==='welcomed'){const quiet=Date.now()-lastHostMsg;
    if(quiet>HB_TIMEOUT)connLost();
    else if(quiet>7000)showNet('⏳ O anfitrião não está respondendo...',true);
    else updateNetBanner();}
},1000);

function onClientData(m){
  if(!m)return;
  switch(m.t){
    case 'welcome':me=m.you;lobbyMsg('');setBusy(false);
      if(!isHost){if(connState!=='welcomed'&&reconnectStart)flash('🔌 Reconectado!');connState='welcomed';reconnectStart=0;clearTimeout(reconnectTimer);saveSess();}
      keepAwake();if(S)updateUI();updateNetBanner();if(VOICE.stream)act({t:'mic',v:VOICE.muted?'muted':'on'});voiceUI();break;
    case 'reject':lobbyMsg(m.reason);setBusy(false);try{net.close();}catch(e){}net=null;connState='idle';break;
    case 'rejoin':if(net&&!isHost)net.send({t:'join',name:myName,token:myToken});break;
    case 'ping':if(net&&!isHost)net.send({t:'pong'});break;
    case 'state':applyState(m.s,m.my,m.pend,m.plan);break;
  }
}

let wakeLock=null;
async function keepAwake(){try{if('wakeLock'in navigator&&!wakeLock&&document.visibilityState==='visible'){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null;});}}catch(e){}}
document.addEventListener('visibilitychange',()=>{
  const hidden=document.hidden;
  if(me>=0)act({t:'vis',away:hidden});
  if(hidden)hiddenAt=Date.now();
  else{keepAwake();
    if(isHost&&S&&S.phase!=='lobby'&&hiddenAt&&Date.now()-hiddenAt>2000)flash('👑 Deixe esta aba aberta!');
    if(!isHost&&me>=0&&connState==='welcomed'&&Date.now()-lastHostMsg>HB_TIMEOUT)connLost();}
});
addEventListener('beforeunload',e=>{if(isHost&&S&&S.phase!=='lobby'&&S.phase!=='gameover'){e.preventDefault();e.returnValue='';}});

// ---- entrar / criar ----
function getName(){const n=$('nameIn').value.trim();if(!n){lobbyMsg('Digite seu nome primeiro!');$('nameIn').focus();return null;}try{localStorage.setItem('mb_name',n);}catch(e){}return n;}
function netOk(){if(!LOCAL&&typeof Peer==='undefined'){lobbyMsg('Não consegui carregar a parte de rede. Precisa estar conectado à internet.');return false;}return true;}
function startHost(name){
  const code=genCode();lobbyMsg('Criando sala...');setBusy(true);myName=name;myToken=rid();
  try{localStorage.removeItem('mb_host');}catch(e){}
  const h={
    onReady(){isHost=true;roomCode=code;hostInit(code);hostOnData('self',{t:'join',name,token:myToken});lobbyMsg('');history.replaceState(null,'','#'+code);},
    onError(e){if(e&&e.type==='unavailable-id'&&!isHost){try{net.close();}catch(x){}startHost(name);return;}
      if(!isHost){lobbyMsg('Erro ao criar a sala: '+(e&&e.type||e));setBusy(false);}else console.warn(e);},
    onConn(cid,pid){HS_PIDS[cid]=pid;},onData:hostOnData,onClose:hostOnClose};
  net=LOCAL?localHost(code,h):peerHost(code,h);
}
function resumeHost(saved){
  lobbyMsg('Recuperando a sala...');setBusy(true);let tries=0;myName=saved.name||'';myToken=saved.token;
  const go=()=>{
    const h={
      onReady(){
        isHost=true;roomCode=saved.code;hostInit(saved.code);
        Object.assign(HS,{s:saved.s,priv:saved.priv||{},pend:saved.pend||{},plans:saved.plans||{},pendingHits:saved.pendingHits||null});const s=HS.s;
        s.hostAway=false;
        if(s.phase==='lobby'){s.players=s.players.filter(p=>p.token===myToken||p.bot);s.players.forEach((p,i)=>p.slot=i);}
        s.players.forEach(p=>{if(p.bot)return;p.mic='off';p.pid=null;if(p.token===myToken){p.cid='self';p.connected=true;p.away=false;}else{p.cid=null;p.connected=false;p.goneAt=Date.now();p.away=false;}});
        if(s.phase!=='lobby'&&s.phase!=='gameover')hlog('🔁 O anfitrião voltou! Reconectando jogadores...');
        hostOnData('self',{t:'join',token:myToken,name:myName});
        resumePhase();setTimeout(graceCheck,GRACE_MS+200);lobbyMsg('');history.replaceState(null,'','#'+saved.code);
      },
      onError(e){if(!isHost&&e&&e.type==='unavailable-id'&&tries++<20){try{net.close();}catch(x){}lobbyMsg(`Recuperando a sala... (tentativa ${tries})`);setTimeout(go,2500);}
        else if(!isHost){lobbyMsg('Não consegui recuperar a sala: '+(e&&e.type||e));setBusy(false);}else console.warn(e);},
      onConn(cid,pid){HS_PIDS[cid]=pid;},onData:hostOnData,onClose:hostOnClose};
    net=LOCAL?localHost(saved.code,h):peerHost(saved.code,h);
  };
  go();
}
function startJoin(name,code,token){
  lobbyMsg('Conectando...');setBusy(true);myName=name;roomCode=code;myToken=token||rid();
  try{localStorage.removeItem('mb_host');}catch(e){}
  clientConnect(code,true);
}

// ================= VOZ =================
const VOICE={stream:null,muted:false,calls:{},audios:{},an:{},failAt:{},blocked:false,myAn:null,deaf:false,asked:false};
function myPeer(){return net&&net.peer&&!net.peer.destroyed?net.peer:null;}
async function micOn(silent){
  if(LOCAL){if(!silent)flash('Sem voz no modo teste');return;}
  if(VOICE.stream)return;
  VOICE.asked=true;ensureAudio();
  try{VOICE.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});}
  catch(e){if(!silent)flash('🎤 Microfone bloqueado. Libere nas permissões do navegador.');voiceUI(true);return;}
  VOICE.muted=false;
  try{const src=AC.createMediaStreamSource(VOICE.stream),an=AC.createAnalyser();an.fftSize=512;src.connect(an);VOICE.myAn={an,buf:new Uint8Array(512)};}catch(e){}
  for(const pid in VOICE.calls){const c=VOICE.calls[pid];delete VOICE.calls[pid];try{c.close();}catch(e){}}
  if(me>=0)act({t:'mic',v:'on'});voiceSync();voiceUI(true);
}
function micMute(){if(!VOICE.stream){micOn();return;}VOICE.muted=!VOICE.muted;VOICE.stream.getAudioTracks().forEach(t=>t.enabled=!VOICE.muted);act({t:'mic',v:VOICE.muted?'muted':'on'});voiceUI(true);}
function toggleDeaf(){VOICE.deaf=!VOICE.deaf;for(const pid in VOICE.audios)VOICE.audios[pid].muted=VOICE.deaf;voiceUI(true);}
function voiceSync(){
  const pr=myPeer();if(!pr||!S||!VOICE.stream)return;
  const want=new Set(S.players.filter(p=>p.slot!==me&&!p.bot&&p.connected&&p.pid).map(p=>p.pid));
  for(const pid of want){if(VOICE.calls[pid]||Date.now()-(VOICE.failAt[pid]||0)<5000)continue;
    try{const c=pr.call(pid,VOICE.stream);if(c)setupCall(c,true);}catch(e){VOICE.failAt[pid]=Date.now();}}
  for(const pid in VOICE.calls)if(!want.has(pid)){const c=VOICE.calls[pid];try{c.close();}catch(e){}dropCall(pid,c);}
}
function setupCall(c,out){c._out=out;c._t=Date.now();VOICE.calls[c.peer]=c;
  c.on('stream',st=>playStream(c.peer,st));
  c.on('close',()=>dropCall(c.peer,c));
  c.on('error',()=>{VOICE.failAt[c.peer]=Date.now();dropCall(c.peer,c);});}
function voiceIncoming(c){
  const old=VOICE.calls[c.peer],pr=myPeer();
  if(old){
    if(old._out&&Date.now()-old._t<4000&&pr&&pr.id<c.peer){try{c.close();}catch(e){}return;}
    delete VOICE.calls[c.peer];try{old.close();}catch(e){}
  }
  try{c.answer(VOICE.stream||undefined);}catch(e){return;}
  setupCall(c,false);
}
function dropCall(pid,c){
  if(VOICE.calls[pid]===c)delete VOICE.calls[pid];
  if(!VOICE.calls[pid]){const a=VOICE.audios[pid];if(a){a.srcObject=null;a.remove();delete VOICE.audios[pid];}delete VOICE.an[pid];}
  voiceUI();
}
function playStream(pid,st){
  let a=VOICE.audios[pid];
  if(!a){a=document.createElement('audio');a.autoplay=true;a.setAttribute('playsinline','');document.body.appendChild(a);VOICE.audios[pid]=a;}
  a.muted=VOICE.deaf;a.srcObject=st;const pp=a.play();if(pp&&pp.catch)pp.catch(()=>{VOICE.blocked=true;voiceUI();});
  try{ensureAudio();const src=AC.createMediaStreamSource(st),an=AC.createAnalyser();an.fftSize=512;src.connect(an);VOICE.an[pid]={an,buf:new Uint8Array(512)};}catch(e){}
  voiceUI();
}
function unblockAudio(){ensureAudio();VOICE.blocked=false;for(const pid in VOICE.audios){const p=VOICE.audios[pid].play();if(p&&p.catch)p.catch(()=>{VOICE.blocked=true;voiceUI();});}voiceUI();}
let voiceKey='';
function voiceUI(force){
  const box=$('voiceBox');const on=me>=0;
  box.classList.toggle('hidden',!on);if(!on)return;
  const n=Object.keys(VOICE.audios).length;
  const k=[!!VOICE.stream,VOICE.muted,VOICE.blocked,VOICE.deaf,n,soundOn].join('|');if(k===voiceKey&&!force)return;voiceKey=k;
  let h='';
  if(VOICE.blocked)h+=`<button class="vb primary" id="vUnblock">🔊 Toque p/ ouvir</button>`;
  if(!LOCAL){
    if(!VOICE.stream)h+=`<button class="vb" id="vOn">🎤 Ligar mic</button>`;
    else h+=`<button class="vb ${VOICE.muted?'mut':'on'}" id="vMute">${VOICE.muted?'🔇 Mic mudo':'🎤 Mic aberto'}</button>`;
    h+=`<button class="vb ${VOICE.deaf?'mut':''}" id="vDeaf" title="Ouvir as vozes">${VOICE.deaf?'🙉 Vozes off':'👂 Vozes'}${n?' ('+n+')':''}</button>`;
  }
  h+=`<button class="vb ${soundOn?'':'mut'}" id="vSfx" title="Efeitos sonoros">${soundOn?'🔔':'🔕'}</button>`;
  box.innerHTML=h;
  if($('vOn'))$('vOn').onclick=()=>micOn(false);if($('vMute'))$('vMute').onclick=micMute;if($('vUnblock'))$('vUnblock').onclick=unblockAudio;
  if($('vDeaf'))$('vDeaf').onclick=toggleDeaf;$('vSfx').onclick=()=>{soundOn=!soundOn;try{localStorage.setItem('mb_sfx',soundOn?'1':'0');}catch(e){}voiceUI(true);};
}
function level(o){o.an.getByteTimeDomainData(o.buf);let s=0;for(let i=0;i<o.buf.length;i+=4){const v=(o.buf[i]-128)/128;s+=v*v;}return Math.sqrt(s/(o.buf.length/4));}
let TALKING=new Set();
setInterval(()=>{
  if(!S||me<0)return;
  const talking=new Set();
  if(!VOICE.deaf)for(const pid in VOICE.an){try{if(level(VOICE.an[pid])>0.035){const p=S.players.find(q=>q.pid===pid);if(p)talking.add(p.slot);}}catch(e){}}
  if(VOICE.myAn&&!VOICE.muted){try{if(level(VOICE.myAn)>0.035)talking.add(me);}catch(e){}}
  TALKING=talking;
  document.querySelectorAll('[data-pslot]').forEach(el=>el.classList.toggle('talk',talking.has(+el.dataset.pslot)));
},150);

// ================= ÁUDIO =================
let AC=null,NOISE=null,soundOn=(()=>{try{return localStorage.getItem('mb_sfx')!=='0';}catch(e){return true;}})();
function ensureAudio(){try{if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();const b=AC.createBuffer(1,AC.sampleRate,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;NOISE=b;}if(AC.state==='suspended')AC.resume();}catch(e){}}
let lastBoomSfx=0;
function tone(fr,t,dur,type='square',vol=0.08,to){const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(fr,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+dur);
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+0.01);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+dur+0.02);}
function noise(t,dur,ftype,f0,f1,vol){const src=AC.createBufferSource();src.buffer=NOISE;const f=AC.createBiquadFilter();f.type=ftype;f.frequency.setValueAtTime(f0,t);if(f1)f.frequency.exponentialRampToValueAtTime(f1,t+dur);
  const g=AC.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.001,t+dur);src.connect(f);f.connect(g);g.connect(AC.destination);src.start(t);src.stop(t+dur);}
function sfx(type){
  if(!AC||!NOISE||!soundOn)return;const t=AC.currentTime;
  try{
  if(type==='boom'){const now=performance.now();if(now-lastBoomSfx<70)return;lastBoomSfx=now;noise(t,0.7,'lowpass',1000,70,0.45);tone(95,t,0.45,'sine',0.35,38);}
  else if(type==='whistle')tone(1400,t,0.45,'sine',0.04,500);
  else if(type==='hit'){tone(520,t,0.12,'square',0.09,260);tone(300,t+0.1,0.2,'square',0.09,120);}
  else if(type==='heart'){[784,988,1319].forEach((f,i)=>tone(f,t+i*0.08,0.14,'triangle',0.1));}
  else if(type==='dice'){for(let i=0;i<7;i++)noise(t+i*0.07,0.05,'bandpass',2500+Math.random()*1500,0,0.18);}
  else if(type==='tick')[660,880].forEach((f,i)=>tone(f,t+i*0.09,0.12,'square',0.07));
  else if(type==='shrink'){noise(t,1.2,'highpass',600,3000,0.12);tone(200,t,0.9,'sawtooth',0.05,80);}
  else if(type==='win')[523,659,784,1047].forEach((f,i)=>tone(f,t+i*0.13,0.25,'triangle',0.12));
  else if(type==='place')tone(440,t,0.06,'square',0.05,660);
  else if(type==='undo')tone(500,t,0.06,'square',0.05,300);
  }catch(e){}
}
