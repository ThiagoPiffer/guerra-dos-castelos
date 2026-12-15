# 💣🍱 Bomba na Marmita

Esconde-esconde explosivo no navegador, estilo Bomberman, com personagens de comida. De 2 a 10 jogadores, com voz.

**Jogar:** https://thiagopiffer.github.io/guerra-dos-castelos/bomba-na-marmita/

- Tela inicial lista as **salas abertas**: é só tocar em "Entrar". Também dá para entrar por código ou link.
- A sala some da lista quando o anfitrião fecha a aba (não sobra ninguém para segurar a sala).
- Voz: o microfone liga ao entrar (botão para mutar o mic e para silenciar as vozes).
- Cada um esconde seu boneco em segredo. 7 ❤️ para cada um.
- Ataque por rodada: ⚡3 pontos. Bomba 1×1 = 1, 2×2 = 2, 3×3 = 3. Cada bomba tira 1 ❤️.
- Quem é atingido aparece no mapa e rola dados para fugir: 1 bomba = 1 dado, 2 = 2, 3 = 4, 4 = 8. Todos veem o número, só ele sabe o destino.
- A cada 3 rodadas o mapa perde uma borda (-1 ❤️ para quem estiver nela). A cada 6 rodadas aparecem ❤️ no mapa.
- O mapa cresce com o número de jogadores (9×9 até 17×17), para durar ~15 rodadas.
- Bots para testar sozinho. Teste local sem internet: `index.html?local` em várias abas.
- Conexão direta entre os jogadores (WebRTC via PeerJS), sem servidor. A lista de salas também roda pelo PeerJS: a primeira página aberta vira o "diretório" e as outras se conectam nela.
