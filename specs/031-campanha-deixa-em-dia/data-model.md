# Data model — Campanha “Deixa em dia”

**Spec:** `specs/031-campanha-deixa-em-dia/spec.md` · **Status:** proposta ao lead, não aplicar

> Este arquivo deriva da §6 do plano executável. **Não é migration.** Nenhum DDL aqui está autorizado. O lead deve conferir o schema real (`information_schema`, `pg_policies`, `pg_enum`, `pg_get_functiondef`), escolher número livre, escrever o arquivo final e aplicar no ambiente autorizado.

## 1. Princípios de dados

1. Nada muda em `encontros` nem em `registros`.
2. Regularização/anistia é overlay explícito; `registros.cobertura` é proibido para esse uso porque transforma passo coberto em realizado com conteúdo.
3. Pontos e travas de kit são escritos por job/service role ou RPC auditável; cliente nunca se concede pontos.
4. `campanha_pontos` é append-only/monotônico por chave única.
5. UI mostra **derivado agora ∪ ledger** porque o tick é diário; o ledger não é condição para a interface parecer viva.
6. Jovem nunca lê texto livre da regularização; recebe apenas números cobertos por função de recorte.
7. Nenhum endereço ou dado de entrega postal é persistido.

## 2. Entidades

### 2.1 `campanhas`

Configuração e kill switch.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `id` | text PK | sim | ex.: `deixa-em-dia-2026` |
| `inicio` | date | sim | início da janela |
| `fim` | date | sim | `fim >= inicio` |
| `d0_em` | timestamptz | não | carimbado uma vez pelo job do D0 |
| `ativa` | boolean | sim | false esconde card e rotas sem apagar dados |
| `superficies` | jsonb | sim | ex.: equipe, jovem, estudio3d |
| `regra_versao` | text | sim | versão da configuração/economia |

### 2.2 `campanha_participantes`

Uma linha por campanha × pessoa.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `campanha_id` | text FK | sim | parte da PK composta |
| `profile_id` | uuid FK | sim | parte da PK composta |
| `trilha` | text | sim | `mentor_com_dupla`, `mentor_sem_dupla`, `especialista`, `hibrido_com_dupla`, `jovem` |
| `estoque` | jsonb | sim | snapshot por dupla/passos congelados no D0 |
| `s0` | integer | sim | total de itens congelados |
| `kit_padrao_em` | timestamptz | não | primeira trava do kit padrão |
| `kit_completo_em` | timestamptz | não | primeira trava do kit completo |
| `kit_completo_via` | text | não | `regra` ou `excecao` |
| `kit_completo_pendente_desde` | timestamptz | não | âncora da espera de 72h; ver invariantes |
| `kit_completo_contestado_em` | timestamptz | não | contestação aberta dentro da janela de revisão |
| `kit_completo_contestado_por` | uuid | não | autor da contestação |
| `kit_completo_contestado_motivo` | text | não | motivo curto da contestação |
| `kit_completo_contestacao_desfecho` | text | não | `rejeitada` ou `procedente`; nulo enquanto pendente |
| `kit_completo_contestacao_desfecho_em` | timestamptz | não | timestamp do desfecho |
| `kit_completo_contestacao_desfecho_por` | uuid | não | coordenação que registrou o desfecho |
| `kit_completo_contestacao_desfecho_motivo` | text | não | motivo curto do desfecho |
| `excecao_motivo` | text | não | curto, auditável |
| `excecao_por` | uuid | não | quem concedeu |
| `entrega_status` | text | sim | pendente/entregue/bloqueada/ajuste operacional conforme máquina aprovada pelo lead |
| `entregue_em` | timestamptz | não | data da entrega presencial |
| `entregue_por` | uuid | não | coordenação que registrou |
| `entrega_obs` | text | não | máximo curto; sem endereço |
| `feedback` | jsonb | não | fallback de respostas fechadas se nem link manual nominado nem resposta autenticada for usado |

Invariantes:

- unique `(campanha_id, profile_id)` pela PK composta;
- **âncora:** `kit_completo_pendente_desde` é o maior `criado_em` entre as regularizações do participante na campanha, vivas ou anuladas; é monotônica e anulação nunca a faz recuar;
- **espera:** kit completo obtido com regularização viva só trava quando `agora ≥ âncora + 72h`;
- **contestação:** única por participante × campanha, aberta só enquanto `agora < âncora + 72h`, nunca sobrescrita; regularização posterior de outra dupla move a âncora, mas não reabre contestação — a coordenação usa anulação;
- **desfecho:** contestação fica pendente enquanto houver `kit_completo_contestado_em` e `kit_completo_contestacao_desfecho` nulo; `campanha_anistia_anular` grava `procedente` de forma atômica quando houver contestação pendente do participante;
- **rejeição:** rejeitada a contestação, a espera mantém a mesma âncora; o kit completo trava na primeira consolidação ocorrida em ou após `kit_completo_pendente_desde + 72h` em que os requisitos continuem cumpridos e não haja contestação pendente; a rejeição não reinicia, não encurta e não estende a espera e, se ocorrer depois das 72h, a trava acontece na consolidação seguinte;
- **fim da campanha:** espera aberta dentro da janela vence normalmente depois do fim; a consolidação de travas continua até a última espera vencer; requisitos são avaliados como estavam no fim da janela; contestação e anulação continuam valendo dentro das 72h da espera; nenhum ponto novo é creditado nesse período;
- **janela de contestação:** fecha em `âncora + 72h`, mesmo que a trava só aconteça na consolidação diária seguinte; até a trava, a anulação continua possível;
- **janela de revisão:** a regularização é contestável desde o envio até `âncora + 72h`, enquanto `kit_completo_em` for nulo e houver regularização viva do participante, mesmo que os demais requisitos do kit completo ainda estejam pendentes;
- **kit em espera (estado do participante):** requisitos do kit completo cumpridos, `kit_completo_em` nulo e `agora < âncora + 72h` ou contestação pendente;
- travas de kit nunca retrocedem por efeito automático; anulação após trava não apaga pontos nem reescreve `kit_completo_em`, e a entrega física entra em bloqueio/ajuste operacional;
- revogação digital de trava já consolidada fica fora da v1 salvo decisão explícita do lead para abuso claro;
- exceção exige motivo e autor;
- dados de exceção/entrega observacional não são expostos ao participante além do necessário.

### 2.3 `campanha_pontos`

Ledger append-only.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `id` | bigint identity PK | sim | técnico |
| `campanha_id` | text FK | sim | campanha |
| `profile_id` | uuid FK | sim | dono dos pontos |
| `chave` | text | sim | ex.: `base:termo`, `reg:25`, `habito:<encontro_id>` |
| `pontos` | smallint | sim | positivo |
| `origem` | text | sim | `derivado`, `anistia`, `excecao` ou outra controlada |
| `criado_em` | timestamptz | sim | default now |

Invariantes:

- unique `(campanha_id, profile_id, chave)`;
- sem update/delete para participantes; correção não apaga crédito monotônico;
- caps são calculados no domínio e consolidados por chaves únicas;
- pontos são gamificação e não prova suficiente de kit.

### 2.4 `campanha_anistias`

Regularização de período. Nome técnico interno pode permanecer `anistia`; copy usa “regularizar o período”.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `id` | uuid PK | sim | identificador |
| `campanha_id` | text FK | sim | campanha |
| `dupla_id` | uuid FK | sim | dupla regularizada |
| `numeros` | int[] | sim | copiados do snapshot, nunca enviados livremente pelo cliente |
| `encontros_declarados` | integer | sim | informativo, sem efeito em pontos nem impacto |
| `declarados_estimativa` | boolean | sim | true quando a quantidade é estimativa declarada |
| `resumo` | text | sim | curto; aviso contra dados sensíveis; teto do resumo permanece aberto em C20 |
| `combinado` | text | sim | curto; retomada |
| `criado_por` | uuid | sim | autor |
| `criado_em` | timestamptz | sim | envio |
| `anulada_em` | timestamptz | não | anulação |
| `anulada_por` | uuid | não | coordenação |
| `anulada_motivo` | text | não | motivo auditável |

Invariantes:

- a estrutura permite no máximo uma regularização viva por campanha × dupla; o fluxo/RPC comum recusa qualquer reenvio depois de anulação;
- correção excepcional é administrativa/lead, fora do fluxo comum, e exige decisão específica de armazenamento/auditoria e de espera/contestação antes de existir;
- números cobertos nunca vêm do cliente;
- texto livre não é exposto ao jovem.

## 3. Esboço SQL para revisão do lead

O bloco abaixo é **rascunho conceitual**, não verbatim final. Ele existe para o lead entender forma e invariantes; deve ser reescrito após conferir o schema real e padrões recentes de migration.

```sql
-- ESBOÇO PARA REVISÃO DO LEAD — NÃO APLICAR
create table public.campanhas (
  id text primary key,
  inicio date not null,
  fim date not null check (fim >= inicio),
  d0_em timestamptz,
  ativa boolean not null default false,
  superficies jsonb not null default '{"equipe":true,"jovem":false,"estudio3d":false}',
  regra_versao text not null
);

create table public.campanha_participantes (
  campanha_id text references public.campanhas(id),
  profile_id uuid references public.profiles(id),
  trilha text not null,
  estoque jsonb not null default '[]',
  s0 int not null default 0,
  kit_padrao_em timestamptz,
  kit_completo_em timestamptz,
  kit_completo_via text check (kit_completo_via in ('regra','excecao')),
  kit_completo_pendente_desde timestamptz,
  kit_completo_contestado_em timestamptz,
  kit_completo_contestado_por uuid,
  kit_completo_contestado_motivo text,
  kit_completo_contestacao_desfecho text check (kit_completo_contestacao_desfecho in ('rejeitada','procedente')),
  kit_completo_contestacao_desfecho_em timestamptz,
  kit_completo_contestacao_desfecho_por uuid,
  kit_completo_contestacao_desfecho_motivo text,
  excecao_motivo text,
  excecao_por uuid,
  entrega_status text not null default 'pendente',
  entregue_em timestamptz,
  entregue_por uuid,
  entrega_obs text check (char_length(entrega_obs) <= 200),
  feedback jsonb,
  primary key (campanha_id, profile_id)
);

create table public.campanha_pontos (
  id bigint generated always as identity primary key,
  campanha_id text references public.campanhas(id),
  profile_id uuid references public.profiles(id),
  chave text not null,
  pontos smallint not null check (pontos > 0),
  origem text not null check (origem in ('derivado','anistia','excecao')),
  criado_em timestamptz not null default now(),
  unique (campanha_id, profile_id, chave)
);

create table public.campanha_anistias (
  id uuid primary key default gen_random_uuid(),
  campanha_id text references public.campanhas(id),
  dupla_id uuid references public.duplas(id),
  numeros int[] not null,
  encontros_declarados int not null check (encontros_declarados >= 0),
  declarados_estimativa boolean not null default false,
  resumo text not null check (char_length(resumo) >= 20), -- C20: teto 300/500 a confirmar pelo lead antes da migration
  combinado text not null check (char_length(combinado) between 10 and 300),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  anulada_em timestamptz,
  anulada_por uuid,
  anulada_motivo text
);

create unique index campanha_anistias_viva_uk
  on public.campanha_anistias (campanha_id, dupla_id)
  where anulada_em is null;
```

## 3.1 Overlay SQL existente que o lead terá de reescrever

A migration não pode tratar só as tabelas novas. Estas funções existentes precisam de decisão/rewrite explícito:

| Objeto | Tratamento proposto |
|---|---|
| `processar_lembretes_registro` | suprimir lembrete por número regularizado |
| `plano_propor` | excluir regularizado do escopo de novos planos |
| `plano_aplicar_passo`/`sessao` | ignorar ou recusar número regularizado, sem reintroduzir dívida |
| `plano_ciclo` | tratar regularizado como estado neutro que não vira realizado nem impede conclusão quando o restante está cumprido |
| `rematch_dupla` | decisão C15; default recalcular overlay na sucessora sem copiar texto livre |
| `dupla_encerramento_auto` | **sem overlay**; regularizado nunca vira realizado nem fecha jornada |
| `marcar_aconteceu_mentorado` | **sem overlay**; fato real prevalece e não é bloqueado por regularização |
| `plano_responder` | **sem overlay**; contestação automática por realizado posterior continua correta |
| `jovem_plano` | **sem regra própria**; herda estado persistido do plano |
| cobertura/avaliação | **sem overlay**; continuam ligados apenas a sessão real realizada |

Snapshots históricos como `dupla_saude_snapshots` e `dupla_resumo_ia` não são reescritos; permanecem factuais ao tempo. Apenas novos snapshots/resumos aplicam overlay.

## 4. RLS e grants propostos

1. Todas as tabelas novas com RLS enabled.
2. Participante lê a própria linha por view/recorte seguro, sem campos operacionais desnecessários.
3. Participante lê o próprio ledger.
4. Coordenação lê todas as linhas necessárias à operação.
5. Supervisão: default pendente C11; se permitida, somente duplas supervisionadas e sem texto da regularização.
6. Jovem lê números cobertos da própria dupla via `anistia_cobertura`, nunca texto.
7. Nenhum grant direto de insert/update/delete para cliente nas tabelas sensíveis.
8. RPCs de escrita usam `security definer`, `search_path` fixo e validação de papel/membro.

### 4.1 Imutabilidade física/lógica do ledger

Escolha obrigatória do lead, sem ambiguidade:

1. grants select-only para clientes + escritas apenas por RPC/job `security definer`; ou
2. trigger `BEFORE UPDATE/DELETE` em `campanha_pontos` que impede alteração/remoção fora do contexto privilegiado.

A recomendação é combinar select-only/RPC com trigger de defesa em profundidade. O ledger é append-only na prática, não só por convenção.

## 5. Funções/RPCs propostas

Detalhes em `contracts/campanha-rpcs.md`.

| Nome | Tipo | Finalidade |
|---|---|---|
| `campanha_anistia_registrar` | RPC escrita | cria regularização viva, idempotente, com números do snapshot |
| `campanha_anistia_anular` | RPC escrita | anula com motivo; apenas coordenação |
| `campanha_kit_contestar` | RPC escrita | contesta regularização em janela de revisão (até âncora + 72h), com autor/motivo; apenas coordenação |
| `campanha_kit_contestacao_rejeitar` | RPC escrita | grava desfecho `rejeitada` com autor/motivo/timestamp; apenas coordenação |
| `campanha_entrega_registrar` | RPC escrita | registra entrega presencial |
| `campanha_excecao_conceder` | RPC escrita | concede kit completo por exceção auditada |
| `campanha_feedback_enviar` | RPC escrita | fallback de respostas fechadas quando formulário nominado/autenticado não for usado |
| `anistia_cobertura` | função/view recorte | devolve números cobertos e D0, sem texto livre |

## 6. `S0`, “resolvido” e kit completo

Proposta para revisão do lead:

- Unidade de `S0`: passo/número de dupla ativa no D0.
- Entra no `S0` se no D0 estiver em atraso, pendência de registro ou limbo conforme a régua operacional. Pendência/limbo representa confirmação ou registro devido, não slot de data do planner.
- Resolve quando vira `realizado` com conteúdo, recebe regularização viva ou fica acordado em plano `aceito`/`ativo`, com o número dentro do escopo e encontro `agendado`/`remarcado` futuro.
- Não resolve: `nao_aconteceu`, plano apenas proposto, data fora do escopo nem remarcação fora de plano.
- Kit completo exige base do papel, `S0` resolvido e nenhuma dívida atual conforme os requisitos estavam no fim da janela; esperas abertas dentro da janela podem vencer depois do fim sem gerar pontos novos.
- Depois de travado, kit não é revogado por edição de dados operacionais. Contestação dentro da janela de 72h impede a trava inicial de kit obtido por regularização e exige revisão; anular a regularização é uma decisão administrativa separada e auditada.

## 6.0.1 Checagem operacional do D0

No runbook do D0, contar participantes com 2 ou mais duplas com `S0 > 0`. Se houver algum, as invariantes de âncora monotônica, contestação única por participante × campanha e desfecho explícito já cobrem o caso na v1.

## 6.1 Feedback final

`formulario_respostas` serve somente quando houver link manual nominado por participante ou resposta autenticada com `respondido_por_profile_id`. Link multiuso/intake não identifica a pessoa e não serve. O primeiro submit elegível ainda grava crédito no ledger próprio.

## 7. Retenção e LGPD propostas

A decidir pelo lead antes da migration:

- texto livre da regularização purgado 90 dias após o fim da campanha;
- ledger e participantes mantidos 180 dias para auditoria;
- entrega sem endereço;
- feedback sem texto livre;
- telemetria individual do jovem desligada por default.

A migration aprovada deve ser acompanhada de atualização de `docs/lgpd/inventario-dados.md` na mesma PR.

## 8. Telemetria

A whitelist de `produto_eventos` precisa admitir ou reutilizar ações para:

- carrossel visto/trocado;
- clique no próximo passo;
- página da campanha aberta;
- 3D carregado/fallback com motivo técnico;
- conquista travada;
- entrega registrada.

Payload sem texto livre nem PII. Eventos do jovem agregados/mínimos por default.

## 9. Ordem de aplicação proposta

1. Lead revisa esta proposta e matriz.
2. Lead confere schema real e escreve migration nova.
3. Migration aplicada apenas no Supabase efêmero/local para validação.
4. Tipos regenerados pelo processo oficial.
5. Gates, e2e e revisão independente.
6. Staging com autorização; produção somente na janela de release.
