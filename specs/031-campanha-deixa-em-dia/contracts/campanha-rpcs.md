# Contracts — RPCs da campanha “Deixa em dia”

**Spec:** `specs/031-campanha-deixa-em-dia/spec.md` · **Status:** proposta, não implementar antes da migration do lead

Todas as RPCs de escrita devem ser `security definer`, com `search_path` fixo, validação server-side e erro mapeado pela action em pt-BR. Nenhuma RPC pode confiar em números de passo, papel ou identidade enviados pelo cliente quando esses dados já existem no servidor.

## 1. Convenções comuns

- Retorno técnico da RPC pode ser lançamento de erro controlado no banco; a server action converte para `{ ok: true, data }` ou `{ error: "mensagem em pt-BR" }` sem vazar SQL.
- Idempotência: repetir a mesma ação não duplica linha nem efeito.
- `my_profile_id()` e `my_role()` são a fonte de identidade/papel; parâmetro de ator nunca é aceito do cliente.
- `campanha_id` pode ser resolvido pela campanha ativa quando não houver necessidade de passar id; se for parâmetro, validar janela/flag.
- Toda RPC nova precisa de caso e2e permitido e negado.

## 2. `campanha_anistia_registrar`

**Assinatura conceitual**

```text
campanha_anistia_registrar(
  p_dupla uuid,
  p_declarados integer,
  p_declarados_estimativa boolean,
  p_resumo text,
  p_combinado text
) returns uuid ou registro da regularização viva
```

**Quem chama:** mentor DPP da própria dupla ou coordenação.

**Valida:**

1. usuário autenticado e papel permitido;
2. campanha ativa e dentro da janela;
3. dupla participante tinha `S0 > 0` no snapshot;
4. chamador é mentor da dupla ou coordenação;
5. `p_declarados` entre 0 e `S0`; `p_declarados_estimativa` é booleano obrigatório e persistido para relatórios;
6. resumo/combinado dentro dos limites e sem obrigatoriedade de dados sensíveis;
7. os números cobertos vêm do snapshot congelado, nunca do cliente;
8. se já existe regularização viva da dupla nesta campanha, a chamada é idempotente: devolve essa regularização sem alterar texto, números nem âncora; se existe apenas regularização anulada, a chamada falha com erro de regra, sem escrita; caso contrário, cria a regularização.

**Efeitos:**

- cria a regularização ou, em repetição idempotente, devolve a regularização viva existente sem alterar texto, números nem âncora;
- conflito no índice parcial `campanha_anistias_viva_uk` por envio duplo simultâneo também devolve a regularização existente;
- efeito operacional imediato pelo overlay;
- não cria encontro/registro;
- Toda regularização atualiza a âncora conforme a invariante 1; a trava do kit completo via regularização exige 72h desde a âncora, independentemente da ordem em que os demais requisitos foram cumpridos.
- telemetria opcional sem texto livre.

**Erros visíveis:** campanha encerrada/inativa, dupla sem estoque elegível, sem permissão, conteúdo fora do limite.

## 3. `campanha_kit_contestar`

```text
campanha_kit_contestar(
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
  p_profile uuid,
  p_motivo text
) returns void
```

**Quem chama:** somente coordenação.

**Valida:** existe contestação pendente — `kit_completo_contestado_em` preenchido e `kit_completo_contestacao_desfecho` nulo; motivo curto obrigatório. A rejeição pode acontecer depois das 72h, porque o prazo curto vale para abrir a contestação, não para concluir a revisão.

**Efeitos:** grava `kit_completo_contestacao_desfecho='rejeitada'`, autor, motivo e timestamp; não altera a regularização nem os pontos. Rejeitada a contestação, a espera mantém a mesma âncora. O kit completo trava na primeira consolidação ocorrida em ou após `kit_completo_pendente_desde + 72h` em que os requisitos continuem cumpridos e não haja contestação pendente. A rejeição não reinicia, não encurta e não estende a espera; se ocorrer depois das 72h, a trava acontece na consolidação seguinte.

## 5. `campanha_anistia_anular`

```text
campanha_anistia_anular(p_id uuid, p_motivo text) returns void
```

**Quem chama:** somente coordenação.

**Valida:** regularização viva, motivo curto obrigatório, campanha ainda auditável.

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
  p_profile uuid,
  p_status text,
  p_obs text default null
) returns void
```

**Quem chama:** coordenação.

**Valida:**

1. participante existe na campanha;
2. status permitido pela máquina de entrega definida pelo lead;
3. observação curta, sem endereço/dados excessivos;
4. entrega presencial/operacional, sem criar logística postal.

**Efeitos:** atualiza `entrega_status`, `entregue_em`, `entregue_por`, `entrega_obs` de forma auditável.

## 7. `campanha_excecao_conceder`

```text
campanha_excecao_conceder(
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
anistia_cobertura(p_dupla uuid) returns table(numeros int[], d0_em timestamptz)
```

**Quem lê:** qualquer papel que já tenha acesso à dupla, incluindo jovem da própria dupla.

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
- calcula créditos derivados e grava chaves ainda ausentes;
- consolida travas de kit, incluindo espera de 72h; nunca trava com contestação pendente; rejeitada a contestação, trava na primeira consolidação em ou após `kit_completo_pendente_desde + 72h` com requisitos ainda cumpridos;
- espera aberta dentro da janela vence normalmente depois do fim da campanha; a consolidação de travas continua até a última espera vencer (72h + 1 consolidação), avaliando os requisitos como estavam no fim da janela; contestação e anulação continuam valendo dentro das 72h da espera;
- não credita pontos novos fora da janela;
- repetir não duplica nada.

Esses jobs não recebem input de participante e não devem ser invocáveis sem `CRON_SECRET`/contexto autorizado.

## 11. Casos negados obrigatórios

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
| supervisor lê texto da regularização | negado no default; no máximo números/estado se C11 for aprovada |
| chamada sem sessão | negada, exceto superfície demo simulada em TypeScript |
