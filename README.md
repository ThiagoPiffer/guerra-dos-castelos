# 🏰 Guerra dos Castelos 3D

Jogo multiplayer no navegador (2 a 10 jogadores), no estilo Angry Birds: castelos, vento, leilão de tiros e vingança.

**Jogar:** https://thiagopiffer.github.io/guerra-dos-castelos/

- Salas abertas aparecem numa lista na tela inicial (anúncio via broker MQTT público; some quando o anfitrião sai). Também dá para entrar pelo código/link.
- Mapa e posições dos castelos são sorteados a cada partida.
- Dinheiro: começa com $20; cada castelo inimigo acertado vale +$10.
- Leilão: metade dos jogadores vivos em cartas (máx. 5). Cada um escolhe uma carta e dá lance secreto ($1 em $1). Maior lance leva e paga; quem perde não paga e atira a Pedrinha. Empate: disputa de novo só valendo lance maior.
- Vingança: ataques levados entre uma vez e outra viram tiros extras (1, 2, 4, 8...).
- Voz: botão "Ligar microfone".
- Conexão direta entre os jogadores (WebRTC via PeerJS), sem servidor nem banco de dados.
- Teste local sem internet: `index.html?local` em várias abas do mesmo navegador.

---

**Também aqui:** 💣🍱 [Bomba na Marmita](https://thiagopiffer.github.io/guerra-dos-castelos/bomba-na-marmita/), um esconde-esconde explosivo estilo Bomberman com personagens de comida.
