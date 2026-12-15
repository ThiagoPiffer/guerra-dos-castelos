# 🏰 Guerra dos Castelos 3D

Jogo multiplayer no navegador (2 a 10 jogadores), no estilo Angry Birds: castelos, vento, leilão de tiros e vingança.

**Jogar:** https://thiagopiffer.github.io/guerra-dos-castelos/

- Salas abertas aparecem numa lista na tela inicial (anúncio via broker MQTT público; some quando o anfitrião sai). Também dá para entrar pelo código/link.
- Mapa e posições dos castelos são sorteados a cada partida.
- Gold: começa com 2; +1 por rodada; +1 por acerto. Comprar o mesmo item de ataque 3 vezes dá ataque duplo.
- A cada 3 rodadas entra um item de defesa no leilão: Escudo, Vida, Cortina de Fumaça, Espelho, Armadura.
- Item que ninguém levou vai para repescagem entre quem ficou sem nada.
- Leilão: metade dos jogadores vivos em cartas (máx. 5). Cada um escolhe uma carta e dá lance secreto em gold. Maior lance leva e paga; quem perde não paga e atira a Pedrinha. Empate: disputa de novo só valendo lance maior.
- Vingança: ataques levados entre uma vez e outra viram tiros extras (1, 2, 4, 8...).
- Voz: botão "Ligar microfone".
- Conexão direta entre os jogadores (WebRTC via PeerJS), sem servidor nem banco de dados.
- Teste local sem internet: `index.html?local` em várias abas do mesmo navegador.

---

**Também aqui:** 💣🍱 [Bomba na Marmita](https://thiagopiffer.github.io/guerra-dos-castelos/bomba-na-marmita/), um esconde-esconde explosivo estilo Bomberman com personagens de comida.
