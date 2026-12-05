# Contracts — RPCs da campanha “Deixa em dia”

**Spec:** `specs/031-campanha-deixa-em-dia/spec.md` · **Status:** implementado pelas migrations `0250_campanha_deixa_em_dia.sql` e `0251_campanha_overlay_anistia.sql`, aplicadas nos ambientes autorizados; divergência residual precisa ser corrigida explicitamente

Todas as RPCs de escrita devem ser `security definer`, com `search_path` fixo, validação server-side e erro mapeado pela action em pt-BR. Nenhuma RPC pode confiar em números de passo, papel ou identidade enviados pelo cliente quando esses dados já existem no servidor.

## 1. Convenções comuns

- Retorno técnico da RPC pode ser lançamento de erro controlado no banco; a server action converte para `{ ok: true, data }` ou `{ error: "mensagem em pt-BR" }` sem vazar SQL.
- Idempotência: repetir a mesma ação não duplica linha nem efeito.
- `my_profile_id()` e `my_role()` são a fonte de identidade/papel; parâmetro de ator nunca é aceito do cliente.
- `campanha_id` pode ser resolvido pela campanha ativa quando não houver necessidade de passar id; se for parâmetro, validar janela/flag.
- Toda RPC nova precisa de caso e2e permitido e negado.
- Nenhuma operação de configuração, bootstrap, estoque, ativação ou kill switch usa INSERT/UPDATE direto. O caminho autorizado é exclusivamente pelas RPCs operacionais auditadas abaixo.
- Toda RPC que altera pré-condição de liberação segue a lock matrix da §12.
- O ledger de pontos usa vocabulário fechado `origem in ('derivado','excecao')`; não existe origem `anistia`.

## 1.1 RPCs operacionais de bootstrap, estoque e superfícies

### `campanha_configurar`

```text
campanha_configurar(
  p_id text,
  p_inicio date,
  p_fim date,
  p_regra_versao text,
  p_superficies jsonb default '{"equipe":true,"jovem":true,"estudio3d":true}'::jsonb,
  p_motivo text default null
) returns void
```

Cria a campanha com `ativa=false` ou atualiza configuração somente antes do D0. Valida janela, versão e exatamente as chaves booleanas `equipe`, `jovem`, `estudio3d`; nunca altera `d0_em`, `entrega_liberada_em` ou participantes. Grava evento append-only `configuracao` em `campanha_config_eventos`.

### `campanha_kits_estoque_definir`

```text
campanha_kits_estoque_definir(p_campanha text, p_quantidade integer) returns void
```

Define o pool físico antes da liberação. A quantidade nunca pode ficar menor que o consumo já gravado; depois de `entrega_liberada_em`, qualquer edição falha. Grava evento `estoque_definido` com motivo/correção, sem dados pessoais.

### `campanha_ativar` e `campanha_desativar`

```text
campanha_ativar(p_campanha text, p_motivo text) returns void
campanha_desativar(p_campanha text, p_motivo text) returns void
```

`campanha_ativar` exige `d0_em is not null`, estoque definido, motivo 3–200 caracteres e respeita o índice de no máximo uma campanha ativa. `campanha_desativar` é o kill switch operacional e pode ocorrer a qualquer momento. Ambas gravam evento próprio e nunca apagam fatos, conquistas, pontos, anistias ou entregas.

### `campanha_superficies_definir`

```text
campanha_superficies_definir(p_campanha text, p_superficies jsonb, p_motivo text) returns void
```

Liga/desliga somente as três chaves booleanas aprovadas, com motivo 3–200 caracteres. A configuração-alvo inicial é `{"equipe":true,"jovem":true,"estudio3d":true}`; jovem e 3D estão ligados por decisão fechada. Incidentes jurídicos/licença/assets são mitigados por essa RPC ou kill switch, sem deploy e sem UPDATE direto.

### Autorização operacional

As cinco RPCs acima usam helper interno `campanha_assert_operacional()`:

- JWT `authenticated`: exige `public.my_role()='coordenacao'`;
- JWT `service_role`: permite caminho de job/operação;
- sem JWT: permite somente SQL administrativo com `session_user in ('postgres','supabase_admin')` e registra `ator_canal='sql_sem_jwt'`;
- demais canais são negados.

`session_user` é usado porque, dentro de `security definer`, `current_user` vira o owner da função. Grants: `anon=false`, `authenticated=true`, `service_role=true`, sempre com autorização fina no corpo.

## 2. Prévia e registro de regularização

### `campanha_anistia_previa`

```text
campanha_anistia_previa(p_dupla uuid)
returns table(numeros smallint[], quantidade integer, s0 integer)
```

**Quem chama:** mentor DPP da própria dupla ou coordenação.

**Valida:** usuário autenticado e autorização fina dentro da função; a campanha é resolvida no servidor por campanha ativa e janela vigente, sem `p_campanha`; a dupla existe e o chamador é o mentor DPP dela ou coordenação.

**Retorna:** somente os números atualmente regularizáveis, a quantidade exata e o `s0` congelado da dupla. Não devolve texto, dados de outra dupla, autor ou motivo, não usa service role na query do cliente e não grava nada.

**Casos negados:** mentor de outra dupla, jovem, especialista sem vínculo, supervisão e acesso anônimo.

### `campanha_anistia_registrar`

**Assinatura conceitual**

```text
campanha_anistia_registrar(
  p_dupla uuid,
  p_declarados integer,
  p_declarados_estimativa boolean,
  p_resumo text,
  p_combinado text
) returns uuid
```

**Quem chama:** mentor DPP da própria dupla ou coordenação.

**Valida:**

1. usuário autenticado e papel permitido;
2. campanha resolvida no servidor por `ativa` + janela vigente no instante do envio; a assinatura não recebe `p_campanha`;
3. dupla participante tinha `S0 > 0` no snapshot;
4. chamador é mentor da dupla ou coordenação;
5. `p_declarados` entre 0 e `S0`; `p_declarados_estimativa` é booleano obrigatório e persistido para relatórios;
6. resumo obrigatório de 20–300 caracteres e combinado obrigatório de 10–300 caracteres, sem obrigatoriedade de dados sensíveis;
7. os números cobertos vêm do snapshot congelado, nunca do cliente;
8. `participante_id` persistido é o mentor da dupla no envio, nunca um identificador vindo do cliente; se já existe regularização viva da dupla nesta campanha, a chamada é idempotente: devolve o `id` dessa regularização sem alterar texto, números nem âncora; se existe apenas regularização anulada, a chamada falha com erro de regra, sem escrita; caso contrário, cria a regularização.

**Efeitos:**

- cria a regularização ou, em repetição idempotente, devolve o `id` da regularização viva existente sem alterar texto, números nem âncora;
- conflito no índice parcial `campanha_anistias_viva_uk` por envio duplo simultâneo também devolve a regularização existente;
- efeito operacional imediato pelo overlay;
- não cria encontro/registro;
- Toda regularização atualiza a âncora conforme a invariante de âncora de `data-model.md` §2.2; a trava do kit completo via regularização exige 72h desde a âncora, independentemente da ordem em que os demais requisitos foram cumpridos.
- telemetria opcional sem texto livre.

**Erros visíveis:** campanha encerrada/inativa, dupla sem estoque elegível, sem permissão, conteúdo fora do limite.

## 3. `campanha_kit_contestar`

```text
campanha_kit_contestar(
  p_campanha text,
  p_profile uuid,
  p_motivo text
) returns void
```

**Quem chama:** somente coordenação.

**Valida:** participante existe, tem regularização viva e `kit_completo_em` nulo, ainda que os demais requisitos do kit completo estejam pendentes; motivo curto obrigatório; ainda não há contestação para o participante nesta campanha; a contestação acontece enquanto `agora < kit_completo_pendente_desde + 72h`, mesmo que esse vencimento ocorra depois do fim da campanha.

**Efeitos:** carimba `kit_completo_contestado_em`, autor e motivo; impede a trava enquanto não houver desfecho e exige revisão. A contestação nunca é sobrescrita, não anula regularização, não remove pontos e não é punição automática.

## 4. `campanha_kit_contestacao_rejeitar`

```text
campanha_kit_contestacao_rejeitar(
  p_campanha text,
  p_profile uuid,
  p_motivo text
) returns void
```

**Quem chama:** somente coordenação.

**Valida:** existe contestação pendente — `kit_completo_contestado_em` preenchido e `kit_completo_contestacao_desfecho` nulo; motivo curto obrigatório. A rejeição pode acontecer depois das 72h, porque o prazo curto vale para abrir a contestação, não para concluir a revisão.

**Efeitos:** grava `kit_completo_contestacao_desfecho='rejeitada'`, autor, motivo e timestamp; não altera a regularização nem os pontos. Rejeitada a contestação, a espera mantém a mesma âncora. O kit completo trava na primeira consolidação ocorrida em ou após `kit_completo_pendente_desde + 72h` em que os requisitos continuem cumpridos e não haja contestação pendente. A rejeição não reinicia, não encurta e não estende a espera; se ocorrer depois das 72h, a trava acontece na consolidação seguinte.

## 5. `campanha_anistia_anular`

```text
campanha_anistia_anular(p_campanha text, p_id uuid, p_motivo text) returns void
```

**Quem chama:** somente coordenação.

**Valida:** regularização pertencente a `p_campanha`, motivo curto obrigatório e campanha ainda auditável. Se ela já estiver anulada, a repetição é idempotente e não sobrescreve autor, motivo nem timestamp.

**Efeitos:**

- marca `anulada_em`, `anulada_por`, `anulada_motivo`;
- se houver contestação pendente do participante, grava atomicamente `kit_completo_contestacao_desfecho='procedente'` com autor, motivo e timestamp;
- remove overlay prospectivamente;
- não apaga pontos monotônicos já creditados;
- impede qualquer trava posterior ligada àquela regularização; não depende de contestação prévia e não apaga o histórico da contestação;
- se a trava já aconteceu, não apaga pontos nem reescreve `kit_completo_em` automaticamente; o painel passa a tratar a conquista como “em revisão/ajuste operacional” e a entrega física fica bloqueada/ajustável pela coordenação. Revogação digital da trava fica fora da v1 salvo decisão explícita do lead para abuso claro.

**Clarificação temporal:** A janela de contestação fecha em `âncora + 72h`, mesmo que a trava só aconteça na consolidação diária seguinte; até a trava, a anulação continua possível.

## 6. `campanha_entrega_registrar`

```text
campanha_entrega_registrar(
  p_campanha text,
  p_profile uuid,
  p_obs text default null
) returns void
```

**Quem chama:** coordenação.

**Valida:**

1. campanha existe e `p_profile` é participante dela;
2. `campanhas.entrega_liberada_em` já está preenchido; antes desse marco a RPC falha para qualquer participante;
3. `campanha_entregas.status='pendente'` e `kit_consumido_em` ainda é nulo, porque a entrega física é única por pessoa/campanha;
4. observação curta, sem endereço/dados excessivos;
5. entrega presencial/casa a casa, sem criar logística postal;
6. cliente não escolhe nível nem status: a assinatura não tem `p_kit` nem `p_status`; o servidor recalcula elegibilidade no instante da entrega;
7. o nível efetivo é o maior travado e liberado naquele instante: `completo` se `kit_completo_em` existir, não houver contestação pendente nem bloqueio pós-anulação e `rebaixado_para_padrao_em` for nulo; senão `padrao` se `kit_padrao_em` existir; sem nenhum dos dois, a RPC falha;
8. há saldo no pool físico único, medido pelo consumo total de `kit_consumido_em`, sem seleção nem reserva automática por nível.

**Efeitos:** na mesma transação, grava uma única vez `status='entregue'`, `kit_entregue` calculado no servidor, `entregue_em`, `entregue_por`, `kit_consumido_em` e `obs` em `campanha_entregas`, além de evento auditável append-only `entrega` em `campanha_entrega_eventos`. Progressão posterior para kit completo não altera uma entrega já consumida nem gera segundo consumo; permanece como conquista/painel.

**Fora desta assinatura:** bloqueio decorrente de anulação/revogação acontece na transação da RPC causadora. Desbloqueio, ajuste operacional, encerramento de ajuste, rebaixamento e eventual reversão usam RPCs próprias e auditadas da coordenação, nunca um status enviado a `campanha_entrega_registrar`.

```text
campanha_entrega_desbloquear(p_campanha text, p_profile uuid, p_motivo text) returns void
campanha_entrega_ajuste_registrar(p_campanha text, p_profile uuid, p_motivo text) returns void
campanha_entrega_ajuste_encerrar(p_campanha text, p_profile uuid, p_motivo text) returns void
campanha_entrega_rebaixar(p_campanha text, p_profile uuid, p_motivo text) returns void
campanha_entrega_rebaixamento_reverter(p_campanha text, p_profile uuid, p_motivo text) returns void
```

Essas RPCs exigem motivo curto e gravam evento append-only. `desbloquear` faz `bloqueada -> pendente`; `ajuste_registrar` faz `entregue -> ajuste_operacional` sem alterar consumo; `ajuste_encerrar` faz `ajuste_operacional -> entregue` sem alterar consumo; `rebaixar` grava `rebaixado_para_padrao_em`/motivo e impede seleção posterior de `completo`; `rebaixamento_reverter` zera essa marcação com motivo e evento auditáveis.

## 7. `campanha_excecao_conceder`

```text
campanha_excecao_conceder(
  p_campanha text,
  p_profile uuid,
  p_motivo text
) returns void
```

**Quem chama:** coordenação por default C04; mudança exige decisão antes da migration.

**Valida:**

1. participante existe e está na trilha aplicável;
2. exceção só para kit completo;
3. motivo curto obrigatório;
4. não cria pontos além do teto da trilha;
5. não substitui requisitos para papéis com caminho operacional real sem justificativa explícita.

**Efeitos:** registra `kit_completo_via='excecao'`, autor, motivo e trava auditável.

## 8. `campanha_feedback_enviar`

```text
campanha_feedback_enviar(p_respostas jsonb) returns void
```

**Quem chama:** participante para si.

**Valida:**

1. campanha dentro da janela ou período de encerramento definido;
2. participante elegível;
3. payload apenas com chaves fechadas e valores permitidos;
4. nenhum texto livre;
5. uma única resposta final por pessoa/campanha, com reenvio idempotente ou política explícita do lead.

**Uso condicional:** o F0.3 fecha que `formulario_respostas` serve por link manual nominado ou resposta autenticada, e link multiuso não serve. Esta RPC é apenas fallback quando nenhuma dessas duas formas for usada; pode ser descartada antes da migration.

## 9. `anistia_cobertura`

```text
anistia_cobertura(p_dupla uuid) returns table(numeros smallint[], d0_em timestamptz)
anistia_cobertura(p_duplas uuid[]) returns table(dupla_id uuid, numeros smallint[], d0_em timestamptz)
```

**Quem lê:** qualquer papel que já tenha acesso à dupla, incluindo jovem da própria dupla. Supervisão só lê quando `public.supervisiona_dupla(p_dupla)` for verdadeiro; esse é o máximo da C11 mínima.

**Retorna:** somente números cobertos e referência temporal. Nunca retorna resumo, combinado, motivo de anulação, autor ou dados pessoais.

**Uso:** fonte única do overlay para semáforo, jornada, lembretes, Liza, home do jovem, relatórios e demo.

## 10. Jobs internos, não RPC pública de participante

### `campanha_d0`

- roda uma única vez por campanha;
- carimba `d0_em`;
- congela trilha, participantes e `S0`;
- idempotente.

### `campanha_creditos`

- roda no tick diário e pode ser disparado manualmente com bearer no ambiente autorizado;
- captura `avaliadoEm` **antes da primeira leitura** e usa o mesmo cutoff em `campanha_kit_padrao_travar`, `campanha_kit_travar_regra` e `campanha_consolidacao_registrar`;
- processa participantes em batches determinísticos ordenados por `profile_id`; volume sintético de pelo menos 3× a escala esperada precisa caber com folga em `maxDuration=60` antes da release;
- é fail-fast: erro de RPC, token vencido ou falha de leitura interrompe a rodada e retorna `ok:false`; não existe catch por participante que transforme falha em skip;
- escritas parciais de créditos/travas são toleradas porque são idempotentes, mas `campanha_consolidacao_registrar` só é chamada quando a rodada inteira termina sem falha;
- calcula créditos derivados e grava chaves ainda ausentes;
- consolida travas de kit, incluindo espera de 72h; nunca trava com contestação pendente; rejeitada a contestação, trava na primeira consolidação em ou após `kit_completo_pendente_desde + 72h` com requisitos ainda cumpridos;
- espera aberta dentro da janela vence normalmente depois do fim da campanha; a consolidação de travas continua até a última espera vencer (72h + 1 consolidação), avaliando os requisitos como estavam no fim da janela; contestação e anulação continuam valendo dentro das 72h da espera;
- não credita pontos novos fora da janela;
- repetir não duplica nada.

### `campanha_ponto_creditar` e variante em lote

```text
campanha_ponto_creditar(
  p_campanha text,
  p_profile uuid,
  p_chave text,
  p_pontos smallint,
  p_origem text,
  p_fato_em timestamptz
) returns boolean

campanha_pontos_creditar_lote(p_campanha text, p_itens jsonb) returns integer
```

Internas (`anon=false`, `authenticated=false`, `service_role=true`). A elegibilidade temporal usa a data do fato convertida para `America/Sao_Paulo`, nunca `now()`, porque a consolidação pode rodar depois do fim da janela. A variante em lote recebe itens com `profile_id`, `chave`, `pontos`, `origem` e `fato_em` por item, validando cada fato contra a janela; caps e regras derivadas continuam no job/domínio. A inserção é idempotente por `(campanha_id, profile_id, chave)`.

### `campanha_consolidacao_registrar`

```text
campanha_consolidacao_registrar(p_campanha text, p_avaliado_em timestamptz) returns void
```

Interna (`anon=false`, `authenticated=false`, `service_role=true`). Faz `FOR UPDATE` na campanha, rejeita cutoff nulo/futuro e grava `ultima_consolidacao_em` monotonicamente. `p_avaliado_em` é o cutoff de leitura do job, não o timestamp de término.

### `campanha_entrega_liberar`

```text
campanha_entrega_liberar(p_campanha text) returns void
```

Liberação operacional somente após prova transacional suficiente: `FOR UPDATE` na campanha, D0 presente, zero contestações pendentes, zero entrega bloqueada sem decisão e `ultima_consolidacao_em` posterior ao maior entre fim da janela, última espera de 72h, último desfecho e última mutação relevante de overlay. Repetição exata é idempotente.

Esses jobs não recebem input de participante e não devem ser invocáveis sem `CRON_SECRET`/contexto autorizado.

## 11. R7/rematch pós-D0 e helpers internos

### `campanha_rematch_cobertura_aprovar`

Somente coordenação. Implementa o R7 fechado. Valida linhagem por `remanejada_de` com proteção contra ciclo, números contidos na anistia de origem viva e ausência de fato real posterior na sucessora. Não copia texto. Antes do D0, o efeito no snapshot acontece porque o D0 ainda não rodou; depois do D0, nunca recalcula `s0` nem escreve participação, estoque, entrega, pontos ou kit de mentor/adulto. Se houver jovem participante na sucessora, avança `kit_completo_pendente_desde` dele para `greatest(âncora atual, aprovado_em)`.

### `campanha_rematch_cobertura_revogar`

Wrapper de coordenação sobre o helper interno comum `campanha_rematch_cobertura_revogar_interno`. O helper faz `FOR UPDATE` na cobertura, é idempotente, grava autor/motivo uma única vez e, para jovem participante da sucessora que já tenha `kit_completo_em` com `via='regra'` e entrega pendente, marca entrega bloqueada + evento `bloqueio` na mesma transação. Não apaga pontos nem reescreve `kit_completo_em`. `campanha_anistia_anular` chama o mesmo helper para todas as coberturas vivas da origem na mesma transação.

### Helpers sem EXECUTE direto

- `campanha_rematch_numeros_kit(p_campanha,p_profile,p_dupla)`: fonte de cobertura de rematch na regra 16/12; retorna vazio fora de jovem participante;
- `campanha_participante_tem_regularizacao_viva(p_campanha,p_profile)`: vínculo para contestação/liberação, sem mentor da sucessora;
- `campanha_assert_operacional()` e triggers/guards: composição interna de RPCs definer.

## 12. Lock matrix obrigatória

Ordem canônica global:

```text
campanhas
→ campanha_kits_estoque
→ campanha_anistias
→ campanha_rematch_coberturas
→ campanha_participantes (ordenado por profile_id)
→ campanha_entregas (ordenado por profile_id)
→ inserts append-only (pontos/eventos/config_eventos)
```

| RPC/grupo | Locks obrigatórios em ordem |
|---|---|
| configuração, ativação, desativação, superfícies | `campanhas FOR UPDATE` |
| definição de estoque | `campanhas FOR SHARE` → `campanha_kits_estoque FOR UPDATE` |
| `campanha_d0_congelar` | `campanhas FOR UPDATE` → `campanha_kits_estoque FOR SHARE` → inserts de participantes/estoque/entregas |
| consolidação/liberação | `campanhas FOR UPDATE` |
| entrega registrada | `campanhas FOR SHARE` → estoque `FOR UPDATE` → participante `FOR UPDATE` → entrega `FOR UPDATE` |
| registro de anistia | `campanhas FOR SHARE` → participantes afetados `FOR UPDATE` ordenados |
| anulação de anistia | `campanhas FOR SHARE` → anistia `FOR UPDATE` → coberturas vivas ordenadas `FOR UPDATE` → participantes ordenados `FOR UPDATE` → entregas `FOR UPDATE` |
| aprovação de cobertura | `campanhas FOR SHARE` → anistia origem `FOR SHARE` → participante jovem da sucessora `FOR UPDATE`, se existir |
| revogação de cobertura | `campanhas FOR SHARE` → cobertura `FOR UPDATE` → participante jovem `FOR UPDATE` → entrega `FOR UPDATE` quando houver bloqueio |
| contestação/rejeição/exceção/rebaixamento/reversão/desbloqueio/ajustes | `campanhas FOR SHARE` → participante `FOR UPDATE` → entrega `FOR UPDATE` quando tocar estado/elegibilidade |
| travas automáticas de kit | `campanhas FOR SHARE` → participante `FOR UPDATE` |

Nenhuma RPC inverte essa ordem. Quando um nível não é necessário, ele é omitido; nunca é travado depois de nível inferior. O teste permanente precisa usar sessões concorrentes reais para liberação × trava, entrega × estoque, anulação × trava, revogação × trava e duas entregas simultâneas no pool de 40.

## 13. Enforcement SQL da C05

`registrar_produto_eventos` preserva as ações antigas e o comportamento da 0221, mas descarta no SQL qualquer ação `campanha_*` enviada por usuário cujo papel real é `mentorado`. O retorno conta somente inserções reais.

`campanha_produto_evento_server` valida whitelist, papel real em `profiles.role`, teto/chaves de `meta` e ausência de texto livre; retorna `false` sem inserir para `campanha_*` de mentorado. Grants: `anon=false`, `authenticated=false`, `service_role=true`. O filtro TypeScript/cliente é somente defesa em profundidade.

## 14. Runbook operacional autorizado

Sequência sem escrita direta:

1. `campanha_configurar(...)` com `ativa=false` e `superficies={"equipe":true,"jovem":true,"estudio3d":true}`;
2. `campanha_kits_estoque_definir(...,40)`;
3. disparar `campanha_d0` e conferir contagens;
4. `campanha_ativar(...)` somente após conferência;
5. ajustar superfícies/kill switch somente por `campanha_superficies_definir`/`campanha_desativar`;
6. após fim + esperas + consolidação final comprovada, `campanha_entrega_liberar`.

Pessoa fora do snapshot não é incluída por RPC pública. Exceção tardia exigindo correção para no runbook e escala ao lead.

## 15. Casos negados obrigatórios

| Caso | Resultado esperado |
|---|---|
| mentor de outra dupla registra regularização | 4xx/erro de permissão, sem escrita |
| jovem tenta registrar/anular regularização | negado |
| especialista sem papel de mentor da dupla registra regularização | negado |
| participante registra entrega, exceção ou contestação | negado |
| reenvio de regularização após anulação pelo fluxo comum | erro de regra, sem escrita |
| participante lê texto de regularização alheia | negado/sem dados |
| jovem lê `anistia_cobertura` de dupla alheia | negado/sem dados |
| supervisor escreve qualquer operação sensível, inclusive contestação/anulação | negado no default |
| supervisor lê texto da regularização | negado; no máximo números/estado neutro de dupla supervisionada pela C11 mínima |
| chamada sem sessão | negada, exceto superfície demo simulada em TypeScript |
