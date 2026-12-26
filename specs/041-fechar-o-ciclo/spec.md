# 041 — Fechar o ciclo do encontro

**Status:** Approved · **Origem:** diagnóstico de uso trazido pelo Thiago (26/dez/2026): recuperar duplas, aumentar a resposta da avaliação, aproximar o registro do encontro, tornar a ficha o lugar de trabalho e medir melhor.
**Fora de escopo:** schema, lembrete automático novo (e-mail, push ou aviso), mudança na régua de situação da dupla, lista ou ranking de pessoas.

## Decisões

1. **Jovem: confirmar leva à avaliação.** "Já aconteceu" abre a avaliação depois do ok do servidor. Fechar não perde nada: a pendência continua na lista. Com duas ou mais, "Avaliar em sequência" mostra a posição e abre a próxima.
2. **Ninguém recebe pergunta sem saída.** No último encontro a tela diz quem confirma. Link de avaliação vencido, com o jovem logado, leva à página dele; sem login o texto não muda.
3. **Registro sem regra escondida.** O mínimo aparece na etapa certa; o Salvar leva ao campo que falta. Tela e servidor usam a mesma função (`src/lib/registro-minimo.ts`).
4. **Registrar está perto do encontro.** "Já terminou? Registrar" aparece desde o início, no Início, na Agenda e na ficha.
5. **A pendência nunca esconde o próximo encontro.** Na janela da chamada, entrar é a ação principal; fora dela, o registro. Início e ficha usam a mesma régua (`src/lib/mentor-proximo.ts`).
6. **Uma dupla, uma linha na fila da equipe**, com o motivo, o último contato (quem e quando) e quem está com o pedido de apoio. "WhatsApp aberto" não vira "mensagem enviada". Proposta de plano perto do prazo sobe ao nível do risco.
7. **Medição que não promete.** Sem período anterior completo não há comparação. Telas abertas e toques ficam separados do que foi feito. Taxa de resposta conta só link com prazo encerrado, por quem responde. Link é "criado", não "enviado".
8. **Grupo com menos de 3 pessoas não mostra número**, nem por subtração do total, na tela e na IA.

## Para decidir

- Lembrete de avaliação ao jovem e a pergunta "Aconteceu?" por aviso.
- Subir a avaliação na fila do jovem; deixar o mentor enviar o link.
- Cartão da dupla acima dos destaques no Início do mentor.
