# Spec: motor de destaques da retrospectiva agregada

**Feature:** `specs/034-retrospectiva-motor-de-destaques` · **Status:** Clarified
**Fila:** pedido do Thiago na revisão da retrospectiva (16/12/2026) · **Dono:** Thiago · **Data:** 16/12/2026

Continua as specs 032 e 033 (entregues), sem reescrevê-las.

## Problema e resultado

- **Dor hoje:** a edição agregada é a que a jovem e o mentor recebem de verdade. Ela perdeu quatro momentos que a demonstração individual já tinha:
  - o caminho do início da turma até o primeiro encontro;
  - as horas em dupla;
  - os assuntos que se abrem para mostrar os encontros;
  - o apelido da dupla.

  A carga do banco já calcula esses fatos, mas eles só aparecem como falas soltas da Liza. A abertura também parece corrida. E o mentor vê "sessões com especialista" quando foi ele quem deu as sessões.
- **Resultado observável:** cada pessoa recebe uma história com os destaques que os seus próprios dados sustentam, na ordem da conversa, sem repetir o mesmo fato em duas telas.
- **Como saberemos que funcionou:** a mesma carga produz destaques diferentes para duplas diferentes. Uma dupla com 1, 3 ou 14 encontros vê só o que os seus dados sustentam. O cartaz traz as horas quando elas são conhecidas.

## Fora de escopo

- Tabela, coluna, policy ou RPC nova. Tudo é derivado da carga que a RLS do leitor já entrega e viaja no jsonb da montagem (`retrospectiva_geracoes.montagem_cenas`).
- Texto livre gerado por modelo fora do apelido da dupla.
- Mudanças no player individual de Materiais, além dos componentes compartilhados.

## Histórias de usuário

### US1: abertura e primeiro dia (P1)

- **Por que P1:** é a primeira impressão, e o pedido aponta uma regressão.
- **Teste independente:** demo agregada da jovem e do mentor, telas 1 e 2.
- **Cenários:**
  1. **Dado** a abertura, **quando** a marca se forma e a Liza pousa, **então** a Liza diz "Oi, {primeiro nome}!" e só depois aparece a frase do convite. No mentor, o nome é o dele, nunca o da jovem.
  2. **Dado** uma turma com o marco "Início" datado antes do primeiro encontro, **quando** a pergunta do primeiro dia termina, **então** a tela mostra o dia em que a turma começou e caminha até o dia do primeiro encontro, com o tema desse encontro.
  3. **Dado** uma turma sem esse marco, **quando** a tela abre, **então** ela mostra só o dia do primeiro encontro.

### US2: horas em dupla (P1)

- **Cenários:**
  1. **Dado** que toda sessão de uma trilha tem duração registrada, **quando** a história chega às contagens, **então** uma tela mostra o total de horas de conversa e diz a que trilha ele se refere (mentoria, especialistas ou o programa todo).
  2. **Dado** uma sessão sem duração, **então** a trilha dela fica fora da soma. Sem nenhuma trilha completa, a tela não existe.
  3. **Dado** que as horas existem, **então** o cartaz compartilhável oferece um modelo com as horas, e a fala da Liza sobre as horas daquela etapa deixa de ser dita.

### US3: assuntos que se abrem e apelido da dupla (P1)

- **Cenários:**
  1. **Dado** ao menos dois encontros classificados num assunto, ou dois assuntos, **quando** a história chega aos assuntos, **então** a lista mostra cada assunto com a sua contagem, e tocar num assunto mostra a data e o tema de cada encontro dele.
  2. **Dado** um assunto dominante (dois encontros ou mais), **então** a tela seguinte pergunta "Se sua dupla tivesse um apelido?" e responde com o apelido e a frase que o justifica. Empate vira "Mil assuntos".
  3. **Dado** que a tela de assuntos ou de apelido existe, **então** a fala da Liza sobre o assunto que mais voltou deixa de ser dita.
  4. **Dado** o mentor, **então** os assuntos vêm só dos registros dele. O apelido aparece só quando a edição tem uma única dupla de mentoria.

### US4: apelido sugerido por modelo, revisado (P2)

- **Cenários:**
  1. **Dado** o lote com a geração por modelo ligada, **quando** o rascunho é montado, **então** o modelo recebe só o identificador e a contagem de cada assunto e devolve um apelido curto. A resposta passa pela validação de copy e cai no apelido de regra se falhar.
  2. **Dado** uma versão publicada com apelido de modelo, **quando** a leitura viva recalcula a edição, **então** o apelido revisado volta à tela enquanto o assunto dominante for o mesmo. Se o fato mudou, a tela usa o apelido de regra até a próxima revisão.

### US5: rótulos do mentor (P1)

1. **Dado** o mentor com capítulo na trilha especialista, **então** a pergunta, a contagem, o card e o cartaz dizem que ele deu as sessões "como especialista".

## Casos de borda

- Edição só com trilha especialista: sem primeiro dia de turma, sem apelido. Horas só se todas as sessões tiverem duração.
- Rematch: os assuntos somam as duplas de mentoria da jovem. O apelido vem da dupla com mais encontros.
- Dados parciais (`periodo.parcial`): a tela do primeiro dia não aparece (regra da 032).
- Edição salva antes desta spec: a leitura viva recalcula a partir da carga. A base publicada continua válida.
- Modelo indisponível, lento ou com resposta inválida: apelido de regra e omissão registrada.

## Requisitos funcionais

- **FR-001:** o motor DEVE derivar os destaques (`horas`, `assuntos`, `persona` e o início da turma na capa) só da carga do leitor, por capítulo, de forma pura e determinística.
- **FR-002:** cada destaque DEVE ter um limiar mínimo de dados. Abaixo dele, o destaque não existe; não há placeholder.
- **FR-003:** um fato DEVE alimentar uma única tela. Se a tela de horas existe, a fala de horas some. Se a tela de assunto ou de apelido existe, a fala de tema some.
- **FR-004:** a história pessoal DEVE seguir esta ordem: abertura, primeiro dia, encontros, tempo, sessões, horas, assuntos, apelido, sentimentos e o restante.
- **FR-005:** o apelido por modelo DEVE ficar desligado por padrão, rodar só no lote e passar pela fila de revisão. Só a versão publicada pode reaplicá-lo na leitura viva.
- **FR-006:** a demonstração DEVE produzir os destaques pelas mesmas funções, a partir de dados fictícios.

## Requisitos não funcionais

- **RLS:** sem mudança. As leituras já são da sessão do leitor; a coordenação revisa pela fila existente.
- **Auth:** sem rota nova.
- **LGPD:** nenhum dado pessoal novo. A chamada ao modelo recebe só identificadores de categoria e contagens, sem nome, data ou texto livre.
- **Demo:** `/demo/minha-retrospectiva?modo=agregado-jovem|agregado-mentor|breve-jovem`.
- **A11y:** os assuntos são botões com foco gerenciado. O balão da Liza é texto. Com movimento reduzido, tudo aparece de imediato.

## Critérios de sucesso

- **SC-001:** as fixtures de crescimento (1, 3 e 14 encontros, só mentor, só especialista, sem duração) produzem os destaques esperados, verificados em teste.
- **SC-002:** nenhuma história repete uma etapa de fundo nem diz o mesmo fato em duas telas.

## Premissas

- A duração registrada por encontro (`duracao_min`) é a fonte das horas, como no player individual.
- "Início" no cronograma da turma é o marco oficial (spec 033).
