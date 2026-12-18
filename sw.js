// Service worker antigo do Guerra dos Castelos: limpa o cache e se remove (o jogo mudou para guerra-dos-castelos.web.app)
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil((async function(){
  var ks=await caches.keys();await Promise.all(ks.filter(function(k){return k.indexOf('gdc-')===0}).map(function(k){return caches.delete(k)}));
  await self.registration.unregister();
  var cs=await self.clients.matchAll({type:'window'});cs.forEach(function(c){if(!/bomba-na-marmita/.test(c.url))c.navigate(c.url)});
})())});
