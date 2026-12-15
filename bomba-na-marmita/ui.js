'use strict';
// ================= CLIENTE: estado e interface =================
let MY=null,myPlan=[],selSize=3,hover=null,dest=null,lastFxSeq=-1,phaseKey='',timerEnd=0,overClosed=false,diceHideT=null;
const PH_LABEL={lobby:'🍱 Sala',hide:'🙈 Escondam-se!',attack:'💣 Ataque!',boom:'💥 Bombas caindo',shrink:'🔥 Mapa encolhendo',move:'🎲 Fuga!',gameover:'🏁 Fim de jogo'};

function lobbyMsg(t){$('lobbyMsg').textContent=t||'';}
function setBusy(b){document.querySelectorAll('#lobby button').forEach(x=>x.disabled=b);}
function show(id,on){$(id).classList.toggle('hidden',!on);}
let flashT=null;
function flash(t){const f=$('flash');f.textContent=t;f.classList.remove('go');void f.offsetWidth;f.classList.add('go');}
function showNet(t,on){const b=$('netBanner');b.textContent=t||'';b.classList.toggle('hidden',!t||!on);}
function updateNetBanner(){if(connState==='welcomed'||isHost)showNet('');}
const meP=()=>S&&me>=0?S.players[me]:null;

function applyState(s,my,pend,plan){
  const prev=S;S=s;MY=my;timerEnd=Date.now()+(s.timerLeft||0);
  if(s.phase!=='lobby'){
    const newGame=!BOARD||BOARD.n!==s.n||(prev&&(prev.phase==='lobby'||prev.phase==='gameover')&&s.phase!=='lobby'&&s.phase!=='gameover');
    if(newGame){buildBoard(s.n);updateBoard(true);heartsKey='';actorsKey='';}else updateBoard(false);
  }
  // fases
  const pk=s.phase+':'+s.round;
  if(pk!==phaseKey){phaseKey=pk;hover=null;
    myPlan=s.phase==='attack'&&plan?clone(plan):[];
    dest=(s.phase==='hide'||s.phase==='move')&&pend?{x:pend.x,y:pend.y}:null;
    const mp=s.players[me];
    if(prev){
      if(s.phase==='hide'){flash('🙈 Toque numa casa para se esconder!');sfx('tick');}
      else if(s.phase==='attack'){if(mp&&mp.alive){flash(`💣 Rodada ${s.round}: ataque!`);sfx('tick');}
        if(prev.phase!=='attack'&&s.round>1&&mp&&mp.alive)fitSel();}
      else if(s.phase==='move'&&mp&&mp.moving){setTimeout(()=>{if(S.phase==='move'&&meP()&&meP().moving)flash('🏃 Fuja! Toque numa casa verde');},DICE_MS);}
      else if(s.phase==='gameover'){overClosed=false;sfx(s.winner===me?'win':'tick');}
    }
    if(s.phase==='lobby'||s.phase==='gameover'){overClosed=s.phase==='lobby';}
    if(s.phase!=='move')hideDice();
  }
  // efeitos
  if(lastFxSeq<0||!prev){lastFxSeq=s.fxSeq||0;}
  else{for(const f of s.fx||[])if(f.seq>lastFxSeq){lastFxSeq=f.seq;playFx(f);}lastFxSeq=Math.max(lastFxSeq,s.fxSeq||0);}
  if(s.phase!=='lobby'){syncActors();syncHearts();}
  syncPlanBombs(s.phase==='attack'?myPlan:[]);
  refreshOverlay();updateUI();voiceSync();voiceUI();
}
function fitSel(){const left=BUDGET-planCost(myPlan);if(BOMBS[selSize].cost>left){selSize=left>=3?3:left>=2?2:1;}}

// ---- toques no mapa ----
function setHover(c){if((c&&hover&&c.x===hover.x&&c.y===hover.y)||(!c&&!hover))return;hover=c;refreshOverlay();}
function uiDest(){return S&&(S.phase==='hide'||S.phase==='move')&&dest?dest:null;}
function sendPlan(ready){act({t:'bombs',list:myPlan,ready:!!ready});}
function onCellTap(c){
  ensureAudio();const mp=meP();if(!S||!mp)return;
  if(S.phase==='lobby'||S.phase==='gameover')return;
  if(!mp.alive){flash('💀 Você está assistindo');return;}
  if(S.phase==='hide'){
    if(!walkable(S.n,S.k,c.x,c.y)){flash('🧱 Aí é um bloco!');return;}
    dest={x:c.x,y:c.y};act({t:'hide',x:c.x,y:c.y,ready:false});sfx('place');
  }else if(S.phase==='attack'){
    if(mp.ready){flash('Toque em ✏️ Mudar para editar');return;}
    const left=BUDGET-planCost(myPlan);
    if(BOMBS[selSize].cost>left){flash(left?'⚡ Pontos insuficientes para essa bomba':'⚡ Acabaram os pontos! Use ↩️ Desfazer');return;}
    const[x,y]=clampAnchor(selSize,c.x,c.y,S.n);myPlan.push({s:selSize,x,y});fitSel();sfx('place');sendPlan(false);
    syncPlanBombs(myPlan);
  }else if(S.phase==='move'){
    if(!mp.moving){flash('👀 Só quem foi atingido se move');return;}
    if(!MY)return;const R=reachable(S.n,S.k,MY.x,MY.y,sum(mp.dice));
    if(!R.has(c.x+','+c.y)){flash('🦶 Longe demais! Escolha uma casa verde');return;}
    dest={x:c.x,y:c.y};act({t:'move',x:c.x,y:c.y,ready:false});sfx('place');
  }else return;
  refreshOverlay();syncActors();updateBar();
}
function confirmAct(){
  const mp=meP();if(!mp)return;ensureAudio();
  if(S.phase==='hide'){if(!dest){flash('Toque numa casa primeiro!');return;}act({t:'hide',x:dest.x,y:dest.y,ready:true});}
  else if(S.phase==='attack'){sendPlan(true);sfx('tick');}
  else if(S.phase==='move'){const d=dest||MY;if(!d)return;act({t:'move',x:d.x,y:d.y,ready:true});}
}
function refreshOverlay(){
  const list=[];const mp=meP();
  if(S&&mp&&BOARD&&S.phase!=='lobby'&&S.phase!=='gameover'&&mp.alive){
    if(S.phase==='attack'){
      for(const b of myPlan)for(const[x,y]of bombCells(b,S.n))list.push({x,y,c:'#ff7a00'});
      if(hover&&!mp.ready){const[x,y]=clampAnchor(selSize,hover.x,hover.y,S.n);const ok=planCost(myPlan)+BOMBS[selSize].cost<=BUDGET;
        for(const[cx,cy]of bombCells({s:selSize,x,y},S.n))list.push({x:cx,y:cy,c:ok?'#ffe14d':'#ff3b3b'});}
    }else if(S.phase==='move'&&mp.moving&&MY){
      const R=reachable(S.n,S.k,MY.x,MY.y,sum(mp.dice));
      for(const k of R.keys()){const[x,y]=k.split(',').map(Number);list.push({x,y,c:'#5ee08a'});}
      if(hover&&R.has(hover.x+','+hover.y))list.push({x:hover.x,y:hover.y,c:'#ffe14d'});
      if(dest)list.push({x:dest.x,y:dest.y,c:'#2f80ed'});
    }else if(S.phase==='hide'){
      if(hover&&walkable(S.n,S.k,hover.x,hover.y))list.push({x:hover.x,y:hover.y,c:'#ffe14d'});
      if(dest)list.push({x:dest.x,y:dest.y,c:'#2f80ed'});
    }
  }
  setOverlay(list);
}

// ---- dados ----
function showDice(movers){
  const box=$('dice');clearTimeout(diceHideT);
  box.innerHTML='<h4>🎲 Hora de fugir!</h4>'+movers.map(m=>{const p=S.players[m.slot];
    return`<div class="drow ${m.slot===me?'mine':''}"><span style="font-size:26px">${CHAR(p.char).e}</span><span style="flex:1">${esc(p.name)}${m.slot===me?' (você)':''}</span>${m.dice.map(()=>'<span class="die roll">?</span>').join('')}<b class="tot"></b></div>`;}).join('');
  show('dice',true);sfx('dice');
  const rows=box.querySelectorAll('.drow');
  const iv=setInterval(()=>rows.forEach(r=>r.querySelectorAll('.die').forEach(d=>d.textContent=randInt(1,6))),80);
  setTimeout(()=>{clearInterval(iv);movers.forEach((m,i)=>{const r=rows[i];if(!r)return;r.querySelectorAll('.die').forEach((d,j)=>{d.classList.remove('roll');d.textContent=m.dice[j];});r.querySelector('.tot').textContent='= '+sum(m.dice);});sfx('place');},1100);
  diceHideT=setTimeout(hideDice,DICE_MS+600);
}
function hideDice(){clearTimeout(diceHideT);show('dice',false);}

// ---- render ----
function hpHtml(p){let h='';for(let i=0;i<MAX_HP;i++)h+=i<p.hp?'❤️':'<i>🤍</i>';return`<span class="hp">${h}</span>`;}
function statusIcon(p){
  if(!p.alive&&S.phase!=='lobby')return'💀';
  if(!p.bot&&!p.connected)return'📴';
  let s='';
  if(S.phase==='hide'||S.phase==='attack')s=p.ready?'✅':'🤔';
  else if(S.phase==='move')s=p.moving?(p.ready?'✅':'🏃'):'';
  if(p.dice&&p.diceRound===S.round&&(S.phase==='move'||S.phase==='attack'))s='🎲'+sum(p.dice)+' '+s;
  if(p.mic==='on')s='🎤'+s;else if(p.mic==='muted')s='🔇'+s;
  if(p.away)s+='💤';
  return s;
}
function playerRow(p,opts={}){
  const ch=CHAR(p.char);const tags=[];if(p.slot===0)tags.push('👑');if(p.bot)tags.push('🤖');if(p.slot===me)tags.push('você');
  return`<div class="pl ${p.slot===me?'me':''} ${!p.alive&&S.phase!=='lobby'?'dead':''} ${TALKING.has(p.slot)?'talk':''}" data-pslot="${p.slot}">
    <span class="em">${ch.e}</span><span class="nm">${esc(p.name)} <small>${tags.join(' ')}</small>${opts.hp?'<br>'+hpHtml(p):''}</span>${opts.hp?`<span class="hpn">${p.alive?'❤️'+p.hp:'💀'}</span>`:''}
    <span class="st">${opts.kick?`<button class="small" data-kick="${p.slot}">✖</button>`:statusIcon(p)}</span></div>`;
}
let roomKey='';
function updateUI(){
  const inGame=me>=0&&S;
  show('lobby',!inGame);
  if(!inGame){dirStart();return;}
  if(!isHost)dirStop();
  const lobby=S.phase==='lobby';
  show('room',lobby);
  // caixa de voz na sala ou no topo
  const vb=$('voiceBox');const want=lobby?$('voiceSlot'):$('top');
  if(vb.parentNode!==want){if(lobby)want.appendChild(vb);else want.insertBefore(vb,$('helpBtn3'));}
  if(lobby){renderRoom();return;}
  renderTop();renderPlayers();updateBar();renderLegend();
  if(S.phase==='gameover'&&!overClosed)renderOver();else show('over',false);
}
function renderRoom(){
  $('roomCode').textContent=roomCode;
  const used={};S.players.forEach(p=>used[p.char]=p);
  const mp=meP();
  $('charGrid').innerHTML=CHARS.map(c=>{const o=used[c.id];const mine=o&&o.slot===me;
    return`<button data-ch="${c.id}" class="${mine?'mine':o?'taken':''}" ${o&&!mine?'disabled':''} style="${mine?'':''}"><span class="e">${c.e}</span>${o?esc(o.name):c.n}</button>`;}).join('');
  $('charGrid').querySelectorAll('[data-ch]').forEach(b=>b.onclick=()=>{ensureAudio();act({t:'char',id:b.dataset.ch});sfx('place');});
  $('pcount').textContent=`(${S.players.length}/${MAX_PLAYERS})`;
  $('roomPlayers').innerHTML=S.players.map(p=>playerRow(p,{kick:isHost&&p.bot})).join('');
  $('roomPlayers').querySelectorAll('[data-kick]').forEach(b=>b.onclick=()=>act({t:'kick',slot:+b.dataset.kick}));
  let h='';
  if(isHost){
    h+=`<div class="row"><button style="flex:1" id="addBot" ${S.players.length>=MAX_PLAYERS||S.closing?'disabled':''}>🤖 + Bot</button>
      <button class="green" style="flex:2" id="startBtn" ${S.players.length<2||S.closing?'disabled':''}>${S.closing?'Começando...':'▶ Começar ('+S.players.length+')'}</button></div>`;
    if(S.players.length<2)h+=`<div class="empty" style="padding:8px">Chame a galera pela lista de salas ou mande o link. Dá pra testar com bots!</div>`;
  }else h+=`<div class="empty" style="padding:8px">${S.closing?'Começando! 💣':'Esperando o anfitrião começar...'}</div>`;
  if(LOCAL)h+=`<div class="empty" style="padding:6px;font-size:13px">Modo teste local (sem voz)</div>`;
  $('roomCtl').innerHTML=h;
  if($('addBot'))$('addBot').onclick=()=>act({t:'addbot'});
  if($('startBtn'))$('startBtn').onclick=()=>{ensureAudio();act({t:'start'});};
}
function renderTop(){
  $('tRound').textContent=S.round?`🍱 Rodada ${S.round}`:'🍱 Início';
  $('tPhase').textContent=PH_LABEL[S.phase]||S.phase;
  const side=S.n-2*S.k;let info=`Mapa ${side}×${side}`;
  if(S.phase!=='gameover'&&S.round>0){
    const r=S.round;const toS=(SHRINK_EVERY-r%SHRINK_EVERY)%SHRINK_EVERY;const pastS=S.phase==='move'||S.phase==='shrink';
    if(canShrink(S.n,S.k))info+=' · 🔥 '+(toS===0&&!pastS?'encolhe nesta rodada!':'encolhe em '+(toS===0?SHRINK_EVERY:toS));
    const toH=(HEART_EVERY-r%HEART_EVERY)%HEART_EVERY;info+=' · 💖 '+(toH===0?'vidas no fim da rodada':'vidas em '+toH);
  }
  if(S.hearts&&S.hearts.length)info+=` · ❤️×${S.hearts.length} no mapa`;
  $('tInfo').textContent=info;
}
function renderPlayers(){
  const order=[...S.players].sort((a,b)=>(b.alive-a.alive)||(a.slot===me?-1:b.slot===me?1:0)||(b.hp-a.hp));
  $('plist').innerHTML=order.map(p=>playerRow(p,{hp:true})).join('');
  $('log').innerHTML=S.log.slice(-8).reverse().map(t=>`<div>${esc(t)}</div>`).join('');
}
function renderLegend(){
  const p=S.phase;let t='';
  if(p==='attack')t='🟧 suas bombas · 🟨 prévia · casas escuras = já bombardeadas';
  else if(p==='move')t='🟩 alcance · 🟦 destino';
  else if(p==='hide')t='🟦 seu esconderijo';
  else t='👻 fantasma = onde alguém foi visto · 🎲 = quanto andou';
  $('legend').textContent=t;
}
let barKey='';
function updateBar(){
  const mp=meP();const b=$('bar');if(!mp)return;
  const p=S.phase;let h='',key=p+'|'+mp.alive+'|'+mp.ready+'|'+mp.moving+'|'+JSON.stringify(myPlan)+'|'+selSize+'|'+JSON.stringify(dest)+'|'+(mp.dice||[]).join();
  if(p==='move')key+='|'+S.players.map(q=>q.moving+''+q.ready).join();
  if(key===barKey)return;barKey=key;
  if(!mp.alive){h=`<div class="txt">💀 Você virou farofa. Assista e ajude na resenha!</div>`;}
  else if(p==='hide'){
    h=`<div class="txt">${mp.ready?'✅ Escondido! Esperando os outros...':dest?'Boa! Confirme ou toque em outra casa.':'🙈 Toque numa casa para se esconder'}</div>`;
    if(!mp.ready)h+=`<button class="green" id="okBtn" ${dest?'':'disabled'}>✅ Me escondi aqui</button>`;
  }else if(p==='attack'){
    const left=BUDGET-planCost(myPlan);
    if(mp.ready){h=`<div class="txt">✅ Ataque enviado (${myPlan.length} bomba${myPlan.length===1?'':'s'}). Esperando os outros...</div><button id="chgBtn">✏️ Mudar</button>`;}
    else{
      h=`<div class="txt"><span class="pips">${'⚡'.repeat(left)}<span style="opacity:.25">${'⚡'.repeat(BUDGET-left)}</span></span> &nbsp;Escolha a bomba e toque no mapa</div>`;
      for(const s of[1,2,3]){const cost=BOMBS[s].cost;h+=`<button class="bombBtn ${selSize===s?'sel':''}" data-sz="${s}" ${cost>left?'disabled':''}><span class="mini" style="grid-template-columns:repeat(${s},7px)">${'<i></i>'.repeat(s*s)}</span>${s}×${s} <small>⚡${cost}</small></button>`;}
      h+=`<button id="undoBtn" ${myPlan.length?'':'disabled'}>↩️</button><button class="primary" id="okBtn">${myPlan.length?'💣 Lançar!':'😴 Passar'}</button>`;
    }
  }else if(p==='move'){
    if(mp.moving){const st=sum(mp.dice);
      h=mp.ready?`<div class="txt">✅ Fugiu! Esperando os outros...</div>`:
        `<div class="txt">🎲 Você tirou ${mp.dice.join(' + ')} = <b>${st}</b> passo${st>1?'s':''}. Toque numa casa verde!</div><button class="green" id="okBtn">${dest?'🏃 Fugir pra lá':'🧍 Ficar aqui'}</button>`;
    }else{const mv=S.players.filter(q=>q.moving);
      h=`<div class="txt">👀 ${mv.map(q=>`${CHAR(q.char).e} ${esc(q.name)} (🎲${sum(q.dice)})${q.ready?' ✅':''}`).join(' · ')} fugindo...</div>`;}
  }else if(p==='boom')h=`<div class="txt">💥 Bombas caindo! Quem será que foi achado?</div>`;
  else if(p==='shrink')h=`<div class="txt">🔥 A borda virou chapa quente!</div>`;
  else if(p==='gameover')h=`<div class="txt">🏁 Fim de jogo!</div><button class="primary" id="scoreBtn">🏆 Placar</button>`;
  b.innerHTML=h;
  b.querySelectorAll('[data-sz]').forEach(x=>x.onclick=()=>{selSize=+x.dataset.sz;sfx('place');refreshOverlay();updateBar();});
  if($('okBtn'))$('okBtn').onclick=confirmAct;
  if($('undoBtn'))$('undoBtn').onclick=()=>{myPlan.pop();sfx('undo');fitSel();sendPlan(false);syncPlanBombs(myPlan);refreshOverlay();updateBar();};
  if($('chgBtn'))$('chgBtn').onclick=()=>sendPlan(false);
  if($('scoreBtn'))$('scoreBtn').onclick=()=>{overClosed=false;renderOver();};
}
function renderOver(){
  const w=S.winner>=0?S.players[S.winner]:null;
  const rank=[...S.players].sort((a,b)=>(a.place||99)-(b.place||99)||b.hp-a.hp);
  let h=w?`<div class="big">${CHAR(w.char).e}</div><h2 style="margin:4px 0">🏆 ${esc(w.name)} venceu!</h2>`:`<div class="big">🤝</div><h2>Empate!</h2>`;
  h+=`<div class="rank">${rank.map(p=>`<div class="pl ${p.slot===me?'me':''}"><b style="width:28px">${p.place?p.place+'º':'-'}</b><span class="em">${CHAR(p.char).e}</span><span class="nm">${esc(p.name)}</span><span class="st">💥${p.kills} ${p.alive?'❤️'+p.hp:'💀R'+p.diedRound}</span></div>`).join('')}</div>`;
  h+=`<div class="col"><button id="seeMap">🗺️ Ver onde todo mundo estava</button>`;
  if(isHost)h+=`<button class="primary" id="againBtn">🔁 Jogar de novo</button>`;else h+=`<div class="empty" style="padding:8px">O anfitrião pode começar outra partida.</div>`;
  h+=`</div>`;
  $('overCard').innerHTML=h;show('over',true);
  $('seeMap').onclick=()=>{overClosed=true;show('over',false);};
  if($('againBtn'))$('againBtn').onclick=()=>act({t:'restart'});
}
setInterval(()=>{
  if(!S||me<0||S.phase==='lobby')return;
  const left=timerEnd?Math.max(0,Math.ceil((timerEnd-Date.now())/1000)):0;
  const el=$('tTimer');const on=['hide','attack','move'].includes(S.phase)&&left>0;
  el.textContent=on?`⏱ ${left}s`:'--';el.classList.toggle('low',on&&left<=5);
},250);

// ---- lista de salas ----
let ROOMS=[];
function setRoomList(list){
  ROOMS=list||[];$('dirDot').classList.add('live');
  const box=$('rooms');
  const sorted=[...ROOMS].sort((a,b)=>(a.phase==='lobby'?0:1)-(b.phase==='lobby'?0:1)||b.humans-a.humans);
  if(!sorted.length){box.innerHTML='<div class="empty">Nenhuma sala aberta agora. Crie uma! 🍱</div>';return;}
  const sess=loadJSON('mb_sess');
  box.innerHTML=sorted.map(r=>{const open=r.phase==='lobby';const mine=sess&&sess.code===r.code;const full=r.humans+r.bots>=MAX_PLAYERS;
    const st=open?`${r.humans+r.bots}/${MAX_PLAYERS} jogadores${r.bots?' ('+r.bots+' bot'+(r.bots>1?'s':'')+')':''}`:r.phase==='gameover'?'fim de jogo':`em jogo · rodada ${r.round}`;
    const btn=open&&!full?`<button class="green small" data-room="${esc(r.code)}">Entrar</button>`:mine&&!open?`<button class="blue small" data-back="${esc(r.code)}">Voltar</button>`:`<button class="small" disabled>${full?'Cheia':'Jogando'}</button>`;
    return`<div class="room"><span class="em">${esc(r.emoji)}</span><div class="info"><b>Sala de ${esc(r.host)}</b><span>${st} · ${esc(r.code)}</span></div>${btn}</div>`;}).join('');
  box.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>{const n=getName();if(!n||!netOk())return;ensureAudio();micOn(true);startJoin(n,b.dataset.room,null);});
  box.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{const s=loadJSON('mb_sess');if(!s)return;ensureAudio();micOn(true);$('nameIn').value=s.name;startJoin(s.name,s.code,s.token);});
}

// ---- botões fixos ----
$('nameIn').value=(loadJSON('mb_sess')||{}).name||(()=>{try{return localStorage.getItem('mb_name')||'';}catch(e){return'';}})();
if(location.hash.length>1){$('codeIn').value=location.hash.slice(1).toUpperCase().slice(0,5);document.querySelector('details').open=true;}
$('btnCreate').onclick=()=>{const n=getName();if(!n||!netOk())return;ensureAudio();micOn(true);startHost(n);};
$('btnJoin').onclick=()=>{const n=getName();if(!n||!netOk())return;const c=$('codeIn').value.trim().toUpperCase();if(c.length<4){lobbyMsg('Digite o código da sala.');return;}ensureAudio();micOn(true);startJoin(n,c,null);};
$('codeIn').addEventListener('keydown',e=>{if(e.key==='Enter')$('btnJoin').click();});
$('copyBtn').onclick=()=>{const link=location.href.split('#')[0].split('?')[0]+(LOCAL?'?local':'')+'#'+roomCode;
  try{navigator.clipboard.writeText(link);$('copyBtn').textContent='✅ copiado!';setTimeout(()=>$('copyBtn').textContent='📋 copiar link',1500);}catch(e){}};
$('retryBtn').onclick=()=>{show('gone',false);connState='lost';reconnectStart=Date.now();showNet('📡 Reconectando...',true);scheduleRetry(0);};
$('homeBtn').onclick=()=>{location.href=location.href.split('#')[0];};
['helpBtn1','helpBtn2','helpBtn3'].forEach(id=>$(id).onclick=()=>show('help',true));
$('helpClose').onclick=()=>show('help',false);
$('zIn').onclick=()=>setZoom(CAM.zoom*0.8);$('zOut').onclick=()=>setZoom(CAM.zoom/0.8);
(function resumeOptions(){
  const box=$('resumeBox');const now=Date.now();let h='';
  const hs=loadJSON('mb_host'),cs=loadJSON('mb_sess');
  if(hs&&now-hs.at<30*60000&&hs.s&&hs.s.phase!=='gameover')h+=`<button class="green" id="resHost">👑 Retomar a sala ${esc(hs.code)} (você era o anfitrião)</button>`;
  box.innerHTML=h;
  if($('resHost'))$('resHost').onclick=()=>{if(!netOk())return;ensureAudio();micOn(true);resumeHost(hs);};
})();
if(LOCAL){const t=document.createElement('div');t.className='localTag';t.textContent='modo teste local';document.body.appendChild(t);}
fitCamera(true);requestAnimationFrame(loop);updateUI();
