# Spec — Campanha “Deixa em dia”: destaques, pontos, regularização e brindes

**Feature:** `specs/031-campanha-deixa-em-dia` · **Status:** Approved — aprovada pelo Thiago em 03/12/2026
**Fila:** campanha “Deixa em dia” · **Dono:** Thiago/Leo · **Data:** 03/12/2026
**Fontes:** `Shared/realiza-banner-brindes-spec.md` v4, `Shared/realiza-banner-brindes-plano-execucao.md` com nota v4, decisões do usuário transmitidas pelo orchestrator.

> O QUÊ e o POR QUÊ. Sem DDL e sem prescrever implementação. Decisões provisórias e datas limite estão em `clarify.md`; não há marcador de dúvida solto neste documento.

## Problema e resultado

- **Dor hoje:** termo, disponibilidade, documentos, avisos e pendências operacionais disputam a home como banners soltos; a campanha precisa incentivar regularização sem criar competição, sem empilhar mais uma faixa e sem depender de comunicação externa para explicar brindes.
- **Resultado observável:** mentor/staff e jovem veem uma superfície editorial única com o próximo passo; a campanha mostra progresso pessoal, explica os kits e converte regularização em operação real; a coordenação consegue auditar regularização, conquista e entrega.
- **Como saberemos que funcionou:** duplas voltam a registrar encontros depois do D0; pendências congeladas são resolvidas ou regularizadas com transparência; a home não acumula banners duplicados; nenhum participante precisa perguntar “o que falta para o meu kit?”.

## Decisões fechadas do usuário

1. Estoque físico fixo em **40 kits**, sem compra complementar automática.
2. Regularização tem **efeito operacional imediato**; **kit completo obtido por regularização** só trava após **72h sem contestação** da coordenação.
3. A meta de “duplas em dia” só conta dupla com **pelo menos 1 encontro registrado depois do D0**.
4. Jovem participa como premiado, com trilha de **70 pontos quando há encontro avaliável e 60 quando não há**; pela emenda D2 de 04/12/2026, o jovem converge para **kit padrão** e **kit completo**, sem nível físico paralelo.
5. Pontos são **somente gamificação** na v1; não destravam kit, prioridade material, cor ou benefício adicional.
6. Banners existentes viram cards adaptados; a campanha não é uma faixa nova empilhada.
7. Em 05/12/2026 ficaram fechados: R7/rematch pós-D0, C11 mínima de supervisão, ativação inicial com equipe/jovem/3D ligados e bootstrap operacional exclusivamente por RPCs auditadas.

## Emenda de 04/12/2026 — D2, copy e endereço da plataforma

1. **D2 — jovem com 2 kits:** não existe nível físico nem estoque `jovem`. O kit padrão do jovem exige onboarding concluído, disponibilidade preenchida e documento próprio assinado; autorização do responsável, quando aplicável e pendente, bloqueia a liberação física sem pontuar nem bloquear a trilha. O kit completo usa a regra 16/12 sobre conjuntos de números da dupla: `R` são encontros com fato real e `A` são regularizações vivas; o jovem completa quando `|R| + min(|A \ R|, 12) >= 16`. Assim, 12 regularizados + 4 reais completam; 13 regularizados + 3 reais ficam incompletos. Em rematch, `R` e `A` são uniões de números, nunca soma de cardinalidades.
2. **FR-026:** o vocabulário aprovado da prévia diária é **“em confirmação”**; “a consolidar” fica aposentado na interface.
3. **FR-033:** o kit em espera usa **“Passos concluídos · confirmação em [data]”** e contestação pendente usa **“Em análise pela coordenação”**.
4. **Contadores de encontros:** os rótulos de interface são **“Realizados com registro”**, **“Por plano”** e **“Regularizados”**.
5. **Endereço:** a campanha não coleta endereço em formulário próprio nem o copia para a entrega. Quando houver envio, a interface aponta para o endereço já cadastrado no perfil (`/perfil#endereco` ou `/jovem/perfil#endereco`) e nunca exibe o endereço na superfície da campanha.

## Emenda de 05/12/2026 — fechamento operacional, rematch e enforcement SQL

1. **R7/rematch pós-D0 fechado:** participação, `S0`, estoque da campanha, travas de kit e linhas de entrega ficam congelados no D0. Cobertura de rematch aprovada antes do D0 entra no snapshot; cobertura aprovada depois do D0 entra no overlay operacional e na regra 16/12 somente de jovem já participante, mas não reduz `S0`, não altera estoque, não cria participação ou entrega e não destrava kit de mentor/adulto.
2. **Exceção tardia:** pessoa fora do snapshot não entra por caminho automático nem self-service. Qualquer inclusão retroativa é exceção corretiva lead-only, transacional e com evidência no runbook/PR; não existe RPC pública de inclusão retroativa na v1.
3. **C11 mínima:** supervisão não tem painel, texto, motivo, autor nem escrita. Quando supervisiona a dupla, pode ler somente números/estado neutro por `anistia_cobertura`/`anistia_numeros_cobertos`, por meio de `public.supervisiona_dupla`.
4. **Bootstrap e ativação auditados:** configuração, estoque, ativação, kill switch e mudança de superfícies acontecem somente por RPCs auditadas (`campanha_configurar`, `campanha_kits_estoque_definir`, `campanha_ativar`, `campanha_desativar`, `campanha_superficies_definir`). O runbook não usa INSERT/UPDATE direto. A campanha nasce `ativa=false`; ativação exige D0 conferido e estoque definido.
5. **Superfícies-alvo:** a configuração inicial é `superficies={"equipe":true,"jovem":true,"estudio3d":true}`. Jovem e 3D estão ligados por decisão de produto; incidentes jurídicos, de licença ou assets são mitigados por kill switch de superfície, não por adiamento da decisão.
6. **Prova transacional de consolidação:** o job captura um único cutoff `avaliadoEm` antes da primeira leitura. Todas as travas usam esse cutoff; se qualquer mutação posterior ao cutoff invalidar a leitura, a RPC falha e a rodada inteira falha. `campanha_consolidacao_registrar` só é chamada após rodada completa sem falha, e a liberação de entregas exige consolidação posterior ao fim da janela, à última espera de 72h, ao último desfecho e à última mutação de overlay.
7. **Lock matrix obrigatória:** RPCs que alteram pré-condição de liberação seguram a linha da campanha `FOR SHARE`; liberação e consolidação seguram `FOR UPDATE`. A ordem canônica é campanhas → estoque → anistias → coberturas de rematch → participantes ordenados → entregas ordenadas → inserts append-only. Nenhuma RPC inverte essa ordem.
8. **C05 enforced no banco:** o cliente pode omitir telemetria do jovem, mas isso é só defesa em profundidade. `registrar_produto_eventos` descarta no SQL qualquer ação `campanha_*` enviada por mentorado; eventos server-side de campanha validam whitelist, papel real e payload mínimo, sem texto livre.
9. **Vocabulário do ledger:** `campanha_pontos.origem` usa somente `origem in ('derivado','excecao')`. Regularização não é uma origem de crédito distinta: créditos derivados de fatos permanecem `derivado`; exceções auditadas usam `excecao`.
10. **Migrations efetivas:** `supabase/migrations/0250_campanha_deixa_em_dia.sql` e `supabase/migrations/0251_campanha_overlay_anistia.sql` existem e estão aplicadas nos ambientes autorizados; em divergência residual entre especificação e SQL efetivo, a correção é registrada explicitamente em vez de tratada como nova proposta aberta.

## Fatos de domínio obrigatórios

1. `nao_aconteceu` não resolve item do estoque `S0`: sai da pendência de registro, mas continua contando como atraso/devido na régua atual.
2. `registros.cobertura` não pode representar regularização/anistia, porque cobertura faz o passo contar como realizado com conteúdo.
3. Data acordada só sai do atraso quando o plano está `aceito`/`ativo`, o número está no escopo e existe encontro `agendado`/`remarcado` futuro; plano só proposto não resolve.
4. O tick é diário, então pontos e requisitos visíveis na UI são **derivado agora ∪ ledger**; o job consolida depois.
5. Toda persistência, migration e DDL é somente proposta para o lead; nada aqui autoriza arquivo em `supabase/migrations/`.

## Fora de escopo

- Ranking, streak, comparação entre pessoas ou turmas, cadeados e punição visual.
- Economia permanente de pontos, loja, resgate ou escolha de variante por pontuação.
- Coleta de endereço no fluxo da campanha, envio postal ou logística automatizada de entrega.
- Compra automática de estoque ou promessa de quantidade ilimitada.
- Alterar a régua operacional de encontros criando registros falsos.
- Quitação de instrumentos por regularização.
- Rota pública nova; campanha exige sessão, exceto `/demo` já público.
- Plantão como tipo dedicado de card/componente; plantão só pode aparecer como conteúdo editorial de aviso, sem CTA novo.
- Implementação final de migrations por agente.

## Histórias de usuário

### US1 — Destaques editoriais sem pilha de banners (P1)

- **Por que P1:** sem unificar termo, disponibilidade, documentos e avisos, o card da campanha aumentaria ruído e consumo de scroll.
- **Restrição editorial:** plantão não vira tipo dedicado de card nem CTA novo; no máximo aparece como conteúdo editorial de aviso.
- **Teste independente:** abrir homes de mentor, coordenação/supervisão e jovem com a campanha desligada e com estados variados.
- **Cenários:**
  1. **Dado** um mentor com termo pendente **quando** a home carrega **então** o termo aparece como card adaptado ou passo do card da campanha, nunca como banner solto duplicado.
  2. **Dado** um jovem com disponibilidade vazia **quando** a home carrega **então** `ProximoEncontro` permanece acima dos destaques e o lembrete solto de grade não duplica o card.
  3. **Dado** exatamente um card disponível **quando** o carrossel renderiza **então** ele aparece sem setas, pílulas, peek ou autoplay.
  4. **Dado** aviso urgente e campanha ativa **quando** a curadoria ordena **então** o aviso urgente vem antes do card âncora da campanha e vence empate com conquista recém-travada.

### US2 — Participante entende progresso e requisito do kit (P1)

- **Por que P1:** é o núcleo da campanha: orientação pessoal sem competição.
- **Teste independente:** simular trilhas de mentor com dupla, mentor sem dupla, especialista, híbrido e jovem.
- **Cenários:**
  1. **Dado** um participante elegível **quando** abre o card ou página da campanha **então** vê “X de Y” pontos da própria trilha, separado dos requisitos binários dos kits.
  2. **Dado** uma pessoa com pontos altos e termo pendente **quando** o estado do kit é calculado **então** a UI diz qual requisito falta e não sugere que pontos destravam kit.
  3. **Dado** um DPP puro **quando** a trilha é montada **então** grade de especialista não aparece como pendência.
  4. **Dado** um híbrido **quando** a trilha é montada **então** os passos de mentor com dupla e especialista aparecem uma única vez cada.

### US3 — Mentor regulariza o passado sem falsificar operação (P1)

- **Por que P1:** estoque alto precisa de caminho honesto; sem ele, a campanha incentiva registro retroativo artificial.
- **Teste independente:** dupla com `S0` alto envia regularização e acompanha efeitos no semáforo, relatórios, Liza, lembretes e campanha.
- **Cenários:**
  1. **Dado** uma dupla com estoque retroativo no D0 **quando** o mentor abre “Regularizar o período” **então** período e quantidade exatos já vêm calculados do snapshot, sem edição livre dos números cobertos.
  2. **Dado** um envio confirmado **quando** a regularização é gravada **então** o efeito operacional é imediato, os itens ficam “regularizado por resumo” e nenhum encontro falso é criado.
  3. **Dado** uma regularização que completa os requisitos do kit completo **quando** ela é enviada **então** o kit completo permanece em espera e só trava após 72h sem contestação.
  4. **Dado** uma regularização anulada pela coordenação **quando** o overlay é recalculado **então** a cobertura some, sem apagar pontos monotônicos já creditados.
  5. **Dado** uma regularização viva **quando** relatórios são gerados **então** realizado com registro, resolvido por plano e regularizado por resumo aparecem separados.
  6. **Dado** uma contestação pendente **quando** o job consolida kits **então** ele nunca trava aquela conquista; rejeitada a contestação, a espera mantém a mesma âncora e o kit trava na primeira consolidação em ou após `pendente_desde + 72h` com requisitos ainda cumpridos.
  7. **Dado** uma regularização anulada **quando** o participante tenta reenviar **então** o fluxo comum recusa; correção excepcional é administrativa/lead e fora do fluxo do participante.
  8. **Dado** uma regularização enviada no dia 1 e os demais requisitos cumpridos só no dia 10 **quando** a coordenação contesta entre os dias 1 e 4 **então** a contestação é aceita; sem contestação, o kit trava na primeira consolidação após o dia 10; contestação tentada no dia 10 é recusada.

### US4 — Jovem participa sem pagar pela falta do mentor (P1)

- **Por que P1:** o usuário decidiu que o jovem é premiado; a trilha precisa ser justa e sob controle dele.
- **Teste independente:** jovem com e sem encontro avaliável, com termo/documentos em estados diferentes.
- **Cenários:**
  1. **Dado** um jovem elegível com onboarding concluído **quando** chega à home **então** o bloco de acesso é creditado uma vez e não vira pendência impossível.
  2. **Dado** um jovem sem encontro realizado na janela **quando** a trilha é calculada **então** participação por avaliação sai do `Y`, totalizando 60 pontos possíveis sem cobrança.
  3. **Dado** um encontro avaliável na janela **quando** o jovem envia a avaliação **então** o envio pontua, independentemente de nota ou conteúdo.
  4. **Dado** autorização do responsável pendente **quando** a trilha do jovem é avaliada **então** ela não bloqueia nem pontua o progresso pessoal; pode aparecer apenas como pendência informativa para encaminhamento.

### US5 — Coordenação opera conquista, entrega e exceções (P2)

- **Por que P2:** a campanha funciona para participantes antes do painel, mas entrega física e justiça operacional dependem desta história antes do go-live.
- **Teste independente:** conta de coordenação lista participantes, registra entrega, contesta regularização e concede exceção; papéis negados são testados.
- **Cenários:**
  1. **Dado** uma conquista travada **quando** a coordenação registra entrega **então** o status e a data ficam auditáveis sem copiar nem exibir endereço; o envio usa o endereço já cadastrado no perfil da pessoa.
  2. **Dado** uma regularização em janela de revisão **quando** a coordenação contesta com motivo **então** a trava do kit não ocorre, a revisão fica pendente e autor+motivo ficam auditados; procedente vira anulação auditada com desfecho `procedente`, improcedente vira desfecho `rejeitada` e a trava segue a âncora original.
  3. **Dado** um mentor sem dupla ativa **quando** a coordenação concede exceção **então** o kit completo é registrado como exceção com motivo curto e autor.
  4. **Dado** um participante comum **quando** tenta ler dados de outra pessoa ou registrar entrega **então** o banco nega a operação.
  5. **Dado** uma regularização viva em janela de revisão **quando** a coordenação abre o painel **então** ela aparece desde o envio, mesmo com demais requisitos do kit pendentes, com tempo restante até `âncora + 72h`; contestações pendentes aparecem separadas das regularizações sem contestação.

### US6 — Página dedicada e estúdio 3D explicam a campanha (P2)

- **Por que P2:** enriquece desejo e entendimento, mas a campanha pode operar com imagens se o 3D não for aprovado.
- **Teste independente:** abrir `/campanha` e `/jovem/campanha` com e sem WebGL, em desktop/mobile, sem impacto nas homes.
- **Cenários:**
  1. **Dado** um participante autenticado **quando** abre a página da campanha **então** vê requisitos, progresso, pontos, estado de entrega e explicação em popover.
  2. **Dado** um aparelho capaz **quando** o viewer carrega **então** o pôster aparece primeiro e a transição para o primeiro quadro 3D não salta.
  3. **Dado** ausência de WebGL2, contexto perdido, economia de dados ou escolha da pessoa **quando** a página carrega **então** uma galeria estática com 4 ângulos mantém paridade de informação.
  4. **Dado** qualquer home **quando** os assets são observados **então** nenhum GLB, chunk de three.js ou `/campanha/3d/*` é baixado.

## Casos de borda

- `S0=0`, `S0` pequeno, `S0` alto, dupla encerrada depois do D0, dupla sem cronograma e mentor sem dupla.
- Encontro adiantado, limbo, pendência de registro, `nao_aconteceu`, plano proposto sem aceite, data acordada fora do escopo, remarcação fora de plano e cobertura por sessão combinada.
- Instrumentos devidos não são encontros e nunca são quitados pela regularização.
- Jovem menor/recém-maior, termo com dados sensíveis e necessidade de validação jurídica da copy.
- Mais conquistas do que 40 kits físicos: o sistema registra conquista sem corrida; a alocação física é decisão operacional.
- Anulação depois de kit completo já travado: não apaga pontos nem reescreve a trava automaticamente; o painel mostra revisão/ajuste operacional e a entrega física fica bloqueada/ajustável pela coordenação.
- Espera que cruza o fim da campanha: a trava pode ocorrer depois do fim conforme a âncora; contestação/anulação valem dentro das 72h da espera e nenhum ponto novo é creditado.
- Repetição de submit, job executado duas vezes, edição/remoção posterior de registro e reabertura de dados.
- Reduced motion, mobile 375px, desktop 1440px, dark/light, falha de WebGL e headless sem GPU.
- Flag desligada antes, durante e depois da campanha.
- Cobertura de rematch aprovada antes e depois do D0, anulação da origem, revogação manual e sucessora com fato real posterior.
- Liberação concorrente com trava automática, entrega concorrente com definição de estoque e duas entregas simultâneas no pool de 40.
- Rodada do job interrompida por RPC/token/leitura: nenhuma consolidação parcial pode ser registrada.
- Mentorado forçando beacon `campanha_*`: o banco descarta mesmo quando o cliente falha em suprimir.

## Requisitos funcionais

- **FR-001:** o sistema DEVE apresentar destaques editoriais em um único formato de cards nas homes aplicáveis, adaptando banners existentes em vez de empilhá-los.
- **FR-002:** o carrossel DEVE usar scroll horizontal nativo com snap; JavaScript pode aprimorar mouse, indicador, pausa e camadas visuais, sem reimplementar a física de touch.
- **FR-003:** com um único card, o sistema NÃO DEVE mostrar controles de carrossel.
- **FR-004:** a curadoria DEVE ter no máximo 5 cards, meta editorial 2–3, e nunca incluir `ProximoEncontro`, `JovemParaFazer`, `PedirAjudaLinha`, cards de dupla, “Sua semana” ou filas operacionais.
- **FR-005:** o progresso DEVE aparecer como pontos da própria trilha (“X de Y”), sem ranking, comparação, streak, cadeado ou limiar universal.
- **FR-006:** pontos NÃO DEVEM destravar kit, prioridade material, cor ou benefício adicional na v1.
- **FR-007:** kit padrão DEVE exigir a base obrigatória do papel; kit completo DEVE exigir pendências zeradas ou equivalente operacional real do papel, incluindo exceção auditada para mentor sem dupla.
- **FR-008:** o catálogo de pontos DEVE seguir a trilha da spec v4: base, regularização, grade/prontidão, hábito repetível e feedback final aplicável.
- **FR-009:** `S0` DEVE ser congelado no D0 por participante/dupla e não pode crescer com atraso criado depois do D0.
- **FR-010:** regularização DEVE totalizar 60 pontos por marcos normalizados, independentemente do tamanho do `S0`; `S0=0` recebe 60 no D0.
- **FR-011:** somente registro de encontro realizado pode repetir pontos quando o encontro foi agendado com pelo menos 24h de antecedência e registrado até 24h depois, no fuso `America/Sao_Paulo`, com caps de 1 por dupla/dia, 2 por semana por pessoa e 4 por campanha.
- **FR-012:** pontos DEVEM ser monotônicos: editar/apagar depois não remove crédito, e a mesma chave não credita duas vezes.
- **FR-013:** o sistema DEVE representar regularização em estrutura própria e overlay de leitura, nunca como encontro realizado nem via `registros.cobertura`.
- **FR-014:** regularização DEVE cobrir apenas passos do `S0` sem encontro realizado; passo já realizado permanece realizado.
- **FR-015:** o envio da regularização DEVE mostrar contagem exata, declarados opcionalmente estimados, resumo curto e combinado de retomada, com aviso para não incluir dados sensíveis.
- **FR-016:** a regularização DEVE ter efeito operacional imediato, mas kit completo obtido por ela só pode travar após 72h sem contestação.
- **FR-017:** a meta “duplas em dia” DEVE contar apenas dupla com pelo menos 1 encontro registrado depois do D0.
- **FR-018:** regularização NÃO DEVE quitar instrumentos; instrumentos devidos voltam como passos futuros próprios.
- **FR-019:** a trilha de pontos do jovem DEVE usar apenas ações sob controle do próprio jovem; autorização do responsável não pontua nem bloqueia progresso, mas, quando aplicável e pendente, bloqueia a liberação física dos kits.
- **FR-020:** a avaliação do jovem DEVE pontuar envio, nunca nota/conteúdo; se não houver encontro avaliável, o item sai do denominador.
- **FR-021:** `/campanha` e `/jovem/campanha` DEVEM ser as rotas canônicas da mecânica completa, checklist, pontos, entrega e visual dos kits.
- **FR-022:** homes NÃO DEVEM carregar WebGL, GLB, three.js ou assets 3D da campanha.
- **FR-023:** o viewer 3D DEVE ser isolado, lazy, render on demand, com dispose completo e fallback estático de paridade informacional.
- **FR-024:** a campanha DEVE ter flags por superfície e kill switch que esconda card/rotas sem apagar conquistas.
- **FR-025:** ao fim da campanha, o sistema DEVE parar de incentivar novos passos e mostrar apenas resultado/entrega.
- **FR-026:** pontos exibidos antes da consolidação diária DEVEM ser tratados como **“em confirmação”**; só créditos presentes no ledger são garantidos como permanentes.
- **FR-027:** o autoplay finito DEVE usar 7,5s por slide, no máximo 2 ciclos, pausa por interação/foco/aba oculta/reduced motion; fallback aprovado é modo “só nudge” uma vez por sessão, sem reescrever cards.
- **FR-028:** a contestação DEVE ser única por participante × campanha, pode ser aberta a partir do envio da regularização mesmo que os demais requisitos do kit completo ainda não estejam cumpridos, é registrada apenas enquanto `agora < âncora + 72h` e nunca é sobrescrita; enquanto estiver pendente o job NUNCA DEVE travar o kit.
- **FR-029:** contestação procedente DEVE ser resolvida por `campanha_anistia_anular` com desfecho `procedente` atômico; contestação improcedente DEVE receber desfecho `rejeitada` por ação/RPC auditada. Rejeitada a contestação, a espera mantém a mesma âncora; o kit completo trava na primeira consolidação ocorrida em ou após `kit_completo_pendente_desde + 72h` em que os requisitos continuem cumpridos e não haja contestação pendente; a rejeição não reinicia, não encurta e não estende a espera.
- **FR-030:** espera aberta dentro da janela DEVE vencer normalmente depois do fim da campanha; a consolidação de travas continua até a última espera vencer, avaliando os requisitos como estavam no fim da janela, permitindo contestação/anulação dentro das 72h da espera e não creditando pontos novos.
- **FR-031:** anulação depois da trava NÃO DEVE apagar pontos nem reescrever `kit_completo_em` automaticamente; a conquista aparece como “em revisão/ajuste operacional” e a entrega física fica bloqueada/ajustável pela coordenação. Revogação digital da trava fica fora da v1 salvo decisão explícita do lead para abuso claro.
- **FR-032:** depois de anulação, o fluxo comum NÃO DEVE permitir reenvio pelo participante; correção excepcional é administrativa/lead e fora do fluxo comum.
- **FR-033:** antes de os requisitos estarem cumpridos, o participante vê apenas o que falta, sem copy de revisão/espera; no estado “kit em espera”, a copy DEVE ser “Passos concluídos · confirmação em [data]”; se houver contestação, DEVE ser “Em análise pela coordenação”, neutra e sem expor motivo.
- **FR-034:** o painel da coordenação DEVE listar regularizações vivas em janela de revisão desde o envio, mesmo que os demais requisitos do kit estejam pendentes, ordenadas ou sinalizadas pelo tempo restante/contagem regressiva até `âncora + 72h`; contestações pendentes DEVEM aparecer separadas das regularizações sem contestação.
- **FR-035:** cobertura de rematch aprovada depois do D0 DEVE alimentar o overlay operacional da sucessora e a regra 16/12 somente de jovem participante; NÃO DEVE alterar `S0`, estoque, participação, entrega nem kit de mentor/adulto.
- **FR-036:** bootstrap, estoque, ativação, kill switch e mudança de superfícies DEVEM ser executados somente por RPC auditada com evento append-only; escrita direta em `campanhas` ou estoque é proibida.
- **FR-037:** a campanha DEVE nascer inativa com `superficies={"equipe":true,"jovem":true,"estudio3d":true}`; `campanha_ativar` DEVE falhar antes do D0 e sem estoque definido.
- **FR-038:** supervisão NÃO DEVE ter painel nem texto/motivo/autor de regularização; quando autorizada pela dupla supervisionada, DEVE receber somente números/estado neutro pelo recorte de cobertura.
- **FR-039:** consolidação final DEVE ser prova transacional baseada em cutoff único do job; liberação de entregas DEVE falhar sem consolidação suficiente, com espera aberta, contestação pendente, desfecho/mutação posterior à consolidação ou entrega bloqueada.
- **FR-040:** toda mutação que altera pré-condição de liberação DEVE seguir a lock matrix canônica e segurar a campanha `FOR SHARE`; liberação/consolidação usam `FOR UPDATE`.
- **FR-041:** telemetria `campanha_*` de mentorado DEVE ser descartada no SQL; o filtro de cliente é apenas defesa em profundidade.
- **FR-042:** `campanha_pontos.origem` DEVE aceitar somente `derivado` ou `excecao`.

## Requisitos não funcionais

- **RLS:** leitura/escrita conforme `plan.md`; escrita sensível por RPC `security definer`; caso negado por papel é obrigatório.
- **Auth:** sem rota pública nova; `/demo` continua público por natureza e precisa de paridade sem mutação.
- **LGPD:** jovem pode ser menor; telemetria individual do jovem é mínima/agregada por default; texto livre da regularização tem aviso, limite e retenção; a campanha não coleta endereço nem copia esse dado para a entrega, apenas aponta para o endereço já cadastrado no perfil.
- **Demo:** `/demo` cobre mentor com pendências, mentor em dia, pontos altos sem termo, especialista, mentor sem dupla, híbrido e jovem com/sem encontro avaliável, com mutação bloqueada por `DEMO_MSG`.
- **A11y/perf:** carrossel APG, teclado, live region manual, reduced motion sem autoplay/parallax, alvos de 44px, CLS < 0,01, mobile 375px e desktop 1440px.
- **CSP:** CSP global inalterada; qualquer exceção restrita às rotas da campanha precisa ser comprovada por teste/`curl -I` e não afetar homes.
- **Jobs:** tick idempotente; UI mostra derivado agora ∪ ledger; job não é o único caminho de atualização visual.

## Entidades e dados

Em linguagem de domínio, sem DDL:

- **Campanha:** identificador, janela, D0 efetivo, ativação, superfícies ligadas e versão da regra.
- **Participante da campanha:** pessoa, trilha aplicável, estoque congelado por dupla, marcos de kit, exceção auditada e estado de entrega.
- **Crédito de pontos:** chave única, pontos, origem e carimbo; append-only/monotônico.
- **Regularização de período:** campanha, dupla, números cobertos vindos do snapshot, quantidade declarada, resumo, combinado, autor, anulação auditada.
- **Entrega:** status, data, quem registrou e observação curta; nunca copia nem expõe endereço.
- **Conquista:** kit padrão/completo, quando travou, origem regra/exceção e se passou pela espera de 72h.
- **Evento de configuração:** bootstrap, estoque, ativação, kill switch e superfícies, append-only, com motivo/canal/ator.
- **Cobertura de rematch:** números aprovados para a sucessora, sem texto copiado, com aprovação/revogação auditadas e efeito limitado pelo R7.

## Critérios de sucesso

- **SC-001:** nenhum banner antigo aparece duplicado quando a superfície nova está ativa; homes preservam a hierarquia operacional.
- **SC-002:** participante consegue dizer qual é o próximo passo e qual requisito falta sem ler regras externas.
- **SC-003:** testes reproduzem a simulação de trilhas e os casos `S0=0`, marcos de regularização, caps de hábito e monotonicidade.
- **SC-004:** relatórios e páginas separam os contadores “Realizados com registro”, “Por plano” e “Regularizados”.
- **SC-005:** homes não baixam 3D; página dedicada funciona com fallback em ambiente sem WebGL.
- **SC-006:** `/demo` e testes app cobrem permitido e negado por papel, com mutação bloqueada na demo.
- **SC-007:** kit completo obtido por regularização só muda para travado após 72h sem contestação pendente, e contestação/anulação/rejeição são auditáveis.
- **SC-008:** nenhum texto visível promete estoque infinito nem transforma pontos em corrida material.
- **SC-009:** teste SQL permanente cobre bootstrap por RPCs, ativação antes do D0 negada, C05 no banco, R7 antes/depois do D0, locks/corridas e pool de 40 sem consumo duplo.
- **SC-010:** a liberação só ocorre depois de consolidação comprovadamente posterior ao fim da janela, à última espera de 72h e à última mutação relevante.

## Premissas

- `S0`, “resolvido” e “pendências zeradas” seguem a proposta do plano executável até revisão do lead.
- A regularização é apresentada como “Regularizar o período” ou “Pôr o passado em dia”; “anistia” é termo interno/técnico.
- O estoque fixo de 40 kits não limita registros de conquista no sistema; limita a operação física, que precisa de decisão humana se houver excesso de demanda.
- A trilha do jovem usa 70/60 pontos; pela emenda D2, o jovem tem kit padrão e kit completo, este último pela regra 16/12.
- Datas, cores finais, amostras, validação jurídica e telemetria individual do jovem seguem defaults e datas limite de `clarify.md`.
