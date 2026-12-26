# 042 — Achar em 3 segundos, e conquista que comemora

**Status:** Approved · **Origem:** pedido do Thiago (26/dez/2026): as telas têm informação demais, tudo tem o mesmo peso e é preciso ler cada texto; a pessoa deve achar o que quer em até 3 segundos; conquistas com animação de desbloqueio.
**Fora de escopo:** schema, sequência de dias, ranking, mudança na régua de situação ou de "em dia", tirar os destaques do topo do Início.

## Régua

A de `docs/convencoes/conventions-ui.md`, seção "Achar em 3 segundos". Alvo por tela, na primeira dobra: um elemento de nível 1, até 60 palavras no celular e 110 no computador (listas e tabelas: 80 e 150), até um quarto do texto em negrito, um botão lima.

## Telas

| Tela | A pessoa chega perguntando | O que responde | Ação | Sai do primeiro olhar |
|---|---|---|---|---|
| Início, mentor | O que faço agora com o meu jovem? | O cartão da dupla: o próximo passo em uma frase | Registrar, entrar ou marcar | auxiliar, legenda da trilha, combinados e roteiro (recolhidos) |
| Ficha da dupla | Como está e o que falta? | Nomes e estado em uma frase | a do estado | bolinhas de avaliação (aba Encontros), ações secundárias (Mais) |
| Início, equipe | Quem precisa de mim hoje? | Placar de risco e atenção, com a fila logo abaixo | abrir a dupla | turmas em frase, pausadas e encerradas |
| Duplas | Onde está a dupla X, quem está mal? | Busca e placar que filtra | abrir ou lembrar | importar, exportar, legenda, barra repetida |
| Agenda, equipe | O que está travado nesta semana? | Placar de urgentes, sem data e sem registro | lembrar | frase que repete os filtros |
| Agenda, mentor e jovem | Quando é o próximo? | Data e hora do próximo, grandes | entrar ou marcar | histórico e motivos |
| Início, jovem | O que eu faço agora? | O próximo encontro ou a tarefa da vez | uma | plano repetido, explicações |
| Minha dupla | Como falo com meu mentor? | A pessoa e o botão de mensagem | WhatsApp | encontros anteriores |
| Plano (PDM) | Qual meta estou fazendo? | A meta da vez e quantas já foram | marcar passo | metas fechadas, critérios |
| Materiais | O que uso neste encontro? | O material da semana | abrir | acervo |
| Registros | Quem não registrou? | Placar e lista | abrir | gráficos (abaixo ou em aba) |
| Relatórios | Qual planilha eu quero? | Escolha por nome | baixar | colunas e recortes avançados |
| Uso da plataforma | Estão usando? | Placar | ver detalhe | seções recolhidas |
| Pessoas | Onde está a pessoa X? | Busca e lista | abrir | filtros secundários, fila de pareamento |
| Chamados | Qual atendo primeiro? | A lista, o sem dono no topo | assumir | textos de origem |
| Perfil | Onde mudo meus dados? | Grupos com nome; a linha inteira abre a edição | editar | explicações, endereço e horários (recolhidos) |
| Perfil do jovem | O que ganhei, e onde troco meu contato? | Conquistas em grupos recolhidos, com a próxima à vista; dados em linhas | editar a linha | estante inteira aberta |
| Ficha da pessoa, equipe | Como falo com ela e o que falta no cadastro? | Contato, duplas e cadastro em linhas | editar a linha | textos longos (3 linhas, com "Ver mais") |
| Calendário da agenda | Que dia tem encontro, e com quem? | A semana ou o mês, com o próximo em destaque | abrir o dia | legenda, filtros e listas repetidas |
| Turma | Em que encontro ela está? | O encontro da semana | abrir | etapas que já passaram |

## Conquistas

1. Desbloquear abre em tela cheia: a peça chega apagada, acende, comemora e diz o que foi feito, com um botão para continuar. A força da festa segue a raridade.
2. Abre sozinha só logo depois do que a própria pessoa fez. Fora disso, um cartão "Conquista nova" espera o toque. Nunca por cima de boas-vindas, cadastro ou outra janela.
3. O aparelho guarda quais chaves já foram vistas (o conjunto, não a contagem). Na primeira visita guarda em silêncio. Várias de uma vez: mostra uma e diz quantas mais.
4. Toda conquista ganha pode ser revista a partir do detalhe dela.
5. No perfil, conquistas vêm antes dos dados pessoais, com a estante aberta e a próxima em destaque.
6. Mentor: os marcos da dupla usam a mesma comemoração. Sem comparar pessoas.
7. Vale na demonstração, com uma conquista esperando o toque.
8. Quem pede menos movimento vê a peça já acesa.

## Atritos

1. "Registrar" abre o formulário em um toque, de qualquer tela, e salvar devolve a pessoa para onde ela estava.
2. O Início do mentor mostra todos os registros que faltam, começa pelo mais antigo e oferece o próximo ao salvar.
3. Emendar um registro no outro só leva data, duração e avaliação quando os dois encontros foram no mesmo dia.
4. Voltar de um material cai no encontro de onde a pessoa saiu.
5. Início, Duplas e Agenda da equipe usam a mesma ordem e o mesmo motivo principal.
6. O menu da dupla diz o nome de quem será chamado no WhatsApp.
7. Na avaliação do jovem só a nota é obrigatória, e "Enviar" fica sempre à vista.

## Verificação

- Medida antes e depois por tela (palavras, negrito, níveis, botões).
- Teste de achar: alguém que não conhece a tela recebe só a foto da primeira dobra e uma tarefa, e diz onde tocaria. Erro refaz a tela.
- Suíte, tipos, lint, e2e e contraste nos dois temas.
