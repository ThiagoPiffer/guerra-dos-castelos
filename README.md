# 🏰 Guerra dos Castelos 3D

Jogo multiplayer para 4 pessoas no navegador, no estilo Angry Birds: castelos, vento e leilão de tiros.

**Jogar:** https://thiagopiffer.github.io/guerra-dos-castelos/

- Quem cria a sala recebe um código de 5 letras e manda para os amigos (o botão "copiar" já copia o link com o código).
- A conexão entre os jogadores é direta (WebRTC via PeerJS). Não tem servidor nem banco de dados: o navegador de quem cria a sala comanda a partida.
- Leilão: cada jogador escolhe em qual carta dar o lance (secreto). Em cada carta o maior lance leva e paga; quem perde não paga e atira a Pedrinha básica.
- Voz: botão "Ligar microfone" para conversar durante a partida (use fone de ouvido).
- Teste local sem internet: abra `index.html?local` em 4 abas do mesmo navegador.
