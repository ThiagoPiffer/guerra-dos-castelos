'use strict';
// ================= LISTA DE SALAS (diretório sem servidor) =================
// A primeira página aberta "vira" o diretório (um ID fixo no PeerJS). As outras se conectam nele.
// Cada anfitrião anuncia a sala a cada poucos segundos. Sala sem anúncio (anfitrião saiu) some da lista.
const DIR_ID=PREFIX+'diretorio-v1',DIR_TTL=12000,AD_MS=4000;
const DIR={on:false,peer:null,isDir:false,rooms:{},subs:new Map(),conn:null,list:[],retry:null,bc:null,adTimer:null,lastAd:'',srv:null};
function dirStart(){
  if(DIR.on)return;DIR.on=true;
  if(LOCAL){
    DIR.bc=new BroadcastChannel(PREFIX+'dir');
    DIR.bc.onmessage=e=>{const m=e.data;if(m.t==='ad'){DIR.rooms[m.code]=Object.assign({},m,{at:Date.now()});dirPublishLocal();}
      else if(m.t==='bye'){delete DIR.rooms[m.code];dirPublishLocal();}};
    DIR.srv=setInterval(dirPublishLocal,2000);return;
  }
  if(typeof Peer==='undefined')return;
  dirClaim();
}
function dirStop(){
  if(!DIR.on)return;DIR.on=false;clearTimeout(DIR.retry);clearInterval(DIR.srv);
  if(DIR.bc){try{DIR.bc.close();}catch(e){}DIR.bc=null;}
  try{DIR.peer&&DIR.peer.destroy();}catch(e){}DIR.peer=null;DIR.conn=null;DIR.isDir=false;DIR.subs.clear();
}
function dirPrune(){const now=Date.now();for(const c in DIR.rooms)if(now-DIR.rooms[c].at>DIR_TTL)delete DIR.rooms[c];}
function dirPublishLocal(){dirPrune();setRoomList(Object.values(DIR.rooms));}
function dirClaim(){
  if(!DIR.on)return;
  try{DIR.peer&&DIR.peer.destroy();}catch(e){}
  const p=new Peer(DIR_ID,PEER_OPTS);DIR.peer=p;DIR.isDir=false;
  p.on('open',()=>{if(DIR.peer!==p)return;DIR.isDir=true;DIR.rooms={};
    clearInterval(DIR.srv);DIR.srv=setInterval(()=>{dirPrune();const list=Object.values(DIR.rooms);
      for(const c of DIR.subs.keys())if(c.open)try{c.send({t:'list',rooms:list});}catch(e){}
      setRoomList(list);},2000);
    dirAdvertise(true);});
  p.on('connection',c=>{
    DIR.subs.set(c,new Set());
    c.on('open',()=>{try{c.send({t:'list',rooms:Object.values(DIR.rooms)});}catch(e){}});
    c.on('data',m=>{if(!m||m.t!=='ad'||typeof m.code!=='string')return;DIR.rooms[m.code]=Object.assign(cleanAd(m),{at:Date.now()});const s=DIR.subs.get(c);if(s)s.add(m.code);});
    const drop=()=>{const s=DIR.subs.get(c);DIR.subs.delete(c);if(s)for(const code of s)delete DIR.rooms[code];};
    c.on('close',drop);c.on('error',drop);
  });
  p.on('error',e=>{if(DIR.peer!==p)return;
    if(e&&e.type==='unavailable-id'){try{p.destroy();}catch(x){}dirJoin();}
    else if(!DIR.isDir){try{p.destroy();}catch(x){}DIR.retry=setTimeout(dirClaim,4000+Math.random()*3000);}});
  p.on('disconnected',()=>{setTimeout(()=>{try{if(!p.destroyed)p.reconnect();}catch(e){}},1500);});
}
function cleanAd(m){return{t:'ad',code:String(m.code).slice(0,8),host:String(m.host||'').slice(0,14),emoji:String(m.emoji||'🍱').slice(0,4),humans:+m.humans||0,bots:+m.bots||0,phase:String(m.phase||''),round:+m.round||0,max:MAX_PLAYERS};}
function dirJoin(){
  if(!DIR.on)return;
  const p=new Peer(undefined,PEER_OPTS);DIR.peer=p;DIR.isDir=false;
  const again=()=>{if(DIR.peer!==p||!DIR.on)return;try{p.destroy();}catch(x){}DIR.conn=null;clearTimeout(DIR.retry);DIR.retry=setTimeout(dirClaim,500+Math.random()*2500);};
  p.on('open',()=>{const c=p.connect(DIR_ID,{reliable:true,serialization:'json'});DIR.conn=c;
    c.on('open',()=>dirAdvertise(true));
    c.on('data',m=>{if(m&&m.t==='list'&&Array.isArray(m.rooms))setRoomList(m.rooms);});
    c.on('close',again);c.on('error',again);});
  p.on('error',e=>{if(DIR.peer!==p)return;again();});
}
// anúncio do anfitrião
function myAd(){
  if(!isHost||!HS)return null;const s=HS.s;const humans=s.players.filter(p=>!p.bot&&p.connected).length;
  if(!humans)return null; // ninguém na sala: ela morre
  const h=s.players.find(p=>p.cid==='self');
  return{t:'ad',code:HS.code,host:h?h.name:'',emoji:h?CHAR(h.char).e:'🍱',humans,bots:s.players.filter(p=>p.bot).length,phase:s.phase,round:s.round,max:MAX_PLAYERS};
}
function dirAdvertise(force){
  const ad=myAd();if(!ad)return;const k=JSON.stringify(ad);if(!force&&k===DIR.lastAd)return;DIR.lastAd=k;
  if(LOCAL){if(DIR.bc)DIR.bc.postMessage(ad);return;}
  if(DIR.isDir){DIR.rooms[ad.code]=Object.assign(cleanAd(ad),{at:Date.now()});}
  else if(DIR.conn&&DIR.conn.open)try{DIR.conn.send(ad);}catch(e){}
}
setInterval(()=>{if(isHost&&HS)dirAdvertise(true);},AD_MS);
addEventListener('pagehide',()=>{if(LOCAL&&isHost&&HS&&DIR.bc)DIR.bc.postMessage({t:'bye',code:HS.code});});
