# Data model — Campanha “Deixa em dia”

**Spec:** `specs/031-campanha-deixa-em-dia/spec.md` · **Status:** implementado pelas migrations `0250_campanha_deixa_em_dia.sql` e `0251_campanha_overlay_anistia.sql`, aplicadas nos ambientes autorizados

> Este arquivo deriva da §6 do plano executável e documenta o modelo efetivo. **Não é migration.** Nenhum DDL aqui autoriza alteração nova; divergências contra o schema real (`information_schema`, `pg_policies`, `pg_enum`, `pg_get_functiondef`) voltam ao lead.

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
| `superficies` | jsonb | sim | exatamente `equipe`, `jovem`, `estudio3d`; alvo inicial todas true |
| `regra_versao` | text | sim | versão da configuração/economia |
| `ultima_consolidacao_em` | timestamptz | não | cutoff registrado somente por `campanha_consolidacao_registrar` |
| `entrega_liberada_em` | timestamptz | não | liberação operacional após prova de consolidação |

### 2.1.1 `campanha_config_eventos`

Ledger append-only de configuração operacional.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `id` | bigint identity PK | sim | técnico |
| `campanha_id` | text FK | sim | campanha |
| `tipo` | text | sim | `configuracao`, `ativacao`, `desativacao`, `superficies` ou `estoque_definido` |
| `motivo` | text | não | até 200 caracteres |
| `payload` | jsonb | sim | somente flags/dados operacionais, sem dados pessoais |
| `criado_por` | uuid FK | não | `my_profile_id()` quando autenticado; nulo em service/SQL lead |
| `ator_canal` | text | sim | `authenticated`, `service_role` ou `sql_sem_jwt`, derivado no servidor |
| `criado_em` | timestamptz | sim | default now |

Bootstrap, ativação, kill switch, superfícies e definição de estoque só acontecem por RPCs auditadas. Não há INSERT/UPDATE direto em `campanhas` nem `campanha_kits_estoque`. A campanha nasce `ativa=false` e só ativa depois do D0 conferido.

### 2.1.2 `campanha_rematch_coberturas`

Cobertura aprovada de números regularizados para dupla sucessora, sem texto copiado.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `id` | uuid PK | sim | identificador |
| `origem_anistia_id` | uuid FK | sim | anistia de origem; campanha é derivada dela |
| `dupla_id` | uuid FK | sim | dupla sucessora |
| `numero` | smallint | sim | número coberto contido na anistia de origem |
| `aprovado_por`/`aprovado_em` | uuid/timestamptz | sim | aprovação auditada |
| `revogado_por`/`revogado_em`/`revogado_motivo` | uuid/timestamptz/text | não | revogação manual ou automática pelo mesmo helper |

Invariantes R7:

- cobertura aprovada antes do D0 entra no cálculo do snapshot porque o D0 ainda não rodou;
- cobertura aprovada depois do D0 entra no overlay operacional (`anistia_numeros_cobertos`) e na regra 16/12 somente de jovem participante;
- cobertura pós-D0 nunca reduz `s0`, altera estoque, cria participação/entrega nem destrava kit de mentor/adulto;
- no máximo uma cobertura viva por `(dupla_id,numero)`;
- anulação da anistia de origem revoga coberturas na mesma transação pelo helper comum; revogação manual usa o mesmo caminho e efeito.

### 2.2 `campanha_participantes`

Uma linha por campanha × pessoa.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `campanha_id` | text FK | sim | parte da PK composta |
| `profile_id` | uuid FK | sim | parte da PK composta |
| `trilha` | text | sim | `mentor_com_dupla`, `mentor_sem_dupla`, `especialista`, `hibrido_com_dupla`, `jovem` |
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
| `feedback` | jsonb | não | fallback de respostas fechadas se nem link manual nominado nem resposta autenticada for usado |

Invariantes:

- unique `(campanha_id, profile_id)` pela PK composta;
- não há caminho automático nem RPC pública de inclusão retroativa depois do D0; exceção tardia é correção transacional lead-only com evidência no runbook;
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
- dados de exceção e observações operacionais de entrega não são expostos ao participante além do necessário.

### 2.3 `campanha_estoque`

Snapshot normalizado do passivo congelado no D0. É a fonte única de `campanha_anistia_previa`, `campanha_anistia_registrar` e do cálculo de números regularizáveis.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `campanha_id` | text | sim | parte da PK composta |
| `profile_id` | uuid FK | sim | participante dono daquele passivo no D0 |
| `dupla_id` | uuid FK | sim | parte da PK composta |
| `numero` | smallint | sim | número 1–24; parte da PK composta |
| `criado_em` | timestamptz | sim | inserção no D0 |

Invariantes:

- PK `(campanha_id, dupla_id, numero)`; uma linha por número devido no snapshot;
- `s0` do participante é contagem derivada dessas linhas, nunca input do cliente;
- depois do D0, insert/update/delete operacional é bloqueado fora da RPC autorizada;
- números já cobertos por anistia viva anterior ou rematch vivo não entram no snapshot.

### 2.4 `campanha_entregas`

Estado operacional e consumo da entrega física única. As travas de conquista continuam em `campanha_participantes`; esta tabela não representa uma segunda conquista.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `campanha_id` | text | sim | parte da PK composta |
| `profile_id` | uuid | sim | parte da PK composta e FK com participante |
| `status` | text | sim | `pendente`, `entregue`, `bloqueada` ou `ajuste_operacional` |
| `kit_entregue` | text | não | `padrao` ou `completo`, calculado pelo servidor no instante da entrega |
| `entregue_em` | timestamptz | não | consumo presencial efetivo |
| `entregue_por` | uuid FK | não | coordenação que registrou |
| `obs` | text | não | máximo curto; sem endereço |
| `kit_consumido_em` | timestamptz | não | consumo único do pool físico |
| `rebaixado_para_padrao_em` | timestamptz | não | rebaixamento operacional auditado |
| `rebaixado_motivo` | text | não | motivo curto do rebaixamento |
| `atualizado_em` | timestamptz | sim | trilha operacional |

Invariantes:

- unique `(campanha_id, profile_id)` pela PK composta;
- a linha nasce semeada no D0 na mesma transação de `campanha_d0_congelar`, ou por upsert transacional documentado pelo lead antes de qualquer evento/bloqueio/entrega;
- `campanha_entrega_registrar` só executa `pendente -> entregue`, depois de `campanhas.entrega_liberada_em`; cliente não envia nível nem status;
- o servidor escolhe o maior nível elegível no instante da entrega: `completo` somente se houver `kit_completo_em`, não houver contestação pendente nem bloqueio pós-anulação e `rebaixado_para_padrao_em` for nulo; senão `padrao` se houver `kit_padrao_em`;
- `kit_consumido_em`, `entregue_em` e `kit_entregue` são imutáveis depois de preenchidos; progressão posterior do completo não altera o consumo nem gera segunda entrega;
- consumo do pool físico é `count(kit_consumido_em)`, independentemente do nível; falta de composição por nível vira decisão operacional auditada, não seleção externa em `campanha_entrega_registrar`;
- `entregue -> ajuste_operacional` e `ajuste_operacional -> entregue` não alteram consumo;
- bloqueio por anulação/revogação acontece na transação da RPC causadora; desbloqueio, ajuste, rebaixamento e eventual reversão ficam em RPCs próprias;
- entrega é casa a casa; não persistir endereço, tentativa, ausência, retorno nem logística postal.

### 2.5 `campanha_entrega_eventos`

Ledger append-only da máquina de entrega.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `id` | bigint identity PK | sim | técnico |
| `campanha_id`/`profile_id` | text/uuid FK | sim | entrega afetada |
| `tipo` | text | sim | `trava_padrao`, `trava_completo`, `entrega`, `bloqueio`, `desbloqueio`, `ajuste_operacional`, `rebaixamento` ou `reversao_rebaixamento` |
| `kit` | text | não | `padrao` ou `completo` quando aplicável |
| `status` | text | não | estado registrado quando aplicável |
| `obs` | text | não | curto, sem endereço |
| `criado_por` | uuid FK | condicional | obrigatório para ação humana; nulo somente em evento automático explicitamente listado |
| `criado_em` | timestamptz | sim | default now |

O evento `entrega` é gravado na mesma transação de `campanha_entrega_registrar`. UPDATE/DELETE direto é proibido.

### 2.6 `campanha_kits_estoque`

Pool físico único da campanha, separado do snapshot operacional `S0`.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `campanha_id` | text PK/FK | sim | uma linha por campanha |
| `quantidade_inicial` | integer | sim | pool físico autorizado; no runbook inicial, 40 |

A quantidade nunca pode ficar menor que o consumo já gravado e não pode ser editada depois de `entrega_liberada_em`. Composição por nível pode existir para conferência operacional, mas não cria seleção, reserva, espera ou rebaixamento automático.

### 2.7 `campanha_pontos`

Ledger append-only.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `id` | bigint identity PK | sim | técnico |
| `campanha_id` | text FK | sim | campanha |
| `profile_id` | uuid FK | sim | dono dos pontos |
| `chave` | text | sim | ex.: `base:termo`, `reg:25`, `habito:<encontro_id>` |
| `pontos` | smallint | sim | positivo |
| `origem` | text | sim | somente `derivado` ou `excecao` |
| `criado_em` | timestamptz | sim | default now |

Invariantes:

- unique `(campanha_id, profile_id, chave)`;
- sem update/delete para participantes; correção não apaga crédito monotônico;
- caps são calculados no domínio e consolidados por chaves únicas;
- pontos são gamificação e não prova suficiente de kit.

### 2.8 `campanha_anistias`

Regularização de período. Nome técnico interno pode permanecer `anistia`; copy usa “regularizar o período”.

| Campo conceitual | Tipo proposto | Obrigatório | Notas |
|---|---|---|---|
| `id` | uuid PK | sim | identificador |
| `campanha_id` | text FK | sim | campanha |
| `dupla_id` | uuid FK | sim | dupla regularizada |
| `participante_id` | uuid FK | sim | mentor participante dono da regularização |
| `numeros` | smallint[] | sim | copiados do snapshot normalizado, nunca enviados livremente pelo cliente |
| `encontros_declarados` | integer | sim | informativo, sem efeito em pontos nem impacto |
| `declarados_estimativa` | boolean | sim | true quando a quantidade é estimativa declarada |
| `resumo` | text | sim | curto, 20–300 caracteres; aviso contra dados sensíveis |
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
  ultima_consolidacao_em timestamptz,
  entrega_liberada_em timestamptz,
  ativa boolean not null default false,
  superficies jsonb not null default '{"equipe":true,"jovem":true,"estudio3d":true}',
  regra_versao text not null,
  check (ativa = false or d0_em is not null),
  check (entrega_liberada_em is null or d0_em is not null)
);

create table public.campanha_participantes (
  campanha_id text references public.campanhas(id),
  profile_id uuid references public.profiles(id),
  trilha text not null,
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
  feedback jsonb,
  primary key (campanha_id, profile_id),
  check (kit_completo_em is null or kit_padrao_em is not null)
);

create table public.campanha_estoque (
  campanha_id text not null,
  profile_id uuid not null,
  dupla_id uuid not null references public.duplas(id),
  numero smallint not null check (numero between 1 and 24),
  criado_em timestamptz not null default now(),
  primary key (campanha_id, dupla_id, numero),
  foreign key (campanha_id, profile_id)
    references public.campanha_participantes(campanha_id, profile_id)
);

create table public.campanha_entregas (
  campanha_id text not null,
  profile_id uuid not null,
  status text not null default 'pendente'
    check (status in ('pendente','entregue','bloqueada','ajuste_operacional')),
  kit_entregue text check (kit_entregue in ('padrao','completo')),
  entregue_em timestamptz,
  entregue_por uuid references public.profiles(id),
  obs text check (obs is null or char_length(obs) <= 200),
  kit_consumido_em timestamptz,
  rebaixado_para_padrao_em timestamptz,
  rebaixado_motivo text check (rebaixado_motivo is null or char_length(rebaixado_motivo) <= 200),
  atualizado_em timestamptz not null default now(),
  primary key (campanha_id, profile_id),
  foreign key (campanha_id, profile_id)
    references public.campanha_participantes(campanha_id, profile_id),
  check ((entregue_em is null) = (kit_entregue is null)),
  check ((kit_consumido_em is null) = (entregue_em is null)),
  check (num_nulls(entregue_em, entregue_por) in (0,2)),
  check (num_nulls(rebaixado_para_padrao_em, rebaixado_motivo) in (0,2)),
  check ((status in ('entregue','ajuste_operacional')) = (kit_consumido_em is not null))
);

create table public.campanha_entrega_eventos (
  id bigint generated always as identity primary key,
  campanha_id text not null,
  profile_id uuid not null,
  tipo text not null check (tipo in ('trava_padrao','trava_completo','entrega','bloqueio','desbloqueio','ajuste_operacional','rebaixamento','reversao_rebaixamento')),
  kit text check (kit in ('padrao','completo')),
  status text check (status in ('pendente','entregue','bloqueada','ajuste_operacional')),
  obs text check (obs is null or char_length(obs) <= 200),
  criado_por uuid references public.profiles(id),
  criado_em timestamptz not null default now(),
  foreign key (campanha_id, profile_id)
    references public.campanha_entregas(campanha_id, profile_id),
  check (criado_por is not null or tipo in ('trava_padrao','trava_completo'))
);

create table public.campanha_kits_estoque (
  campanha_id text primary key references public.campanhas(id),
  quantidade_inicial integer not null check (quantidade_inicial >= 0)
);

create table public.campanha_pontos (
  id bigint generated always as identity primary key,
  campanha_id text references public.campanhas(id),
  profile_id uuid references public.profiles(id),
  chave text not null,
  pontos smallint not null check (pontos > 0),
  origem text not null check (origem in ('derivado','excecao')),
  criado_em timestamptz not null default now(),
  unique (campanha_id, profile_id, chave)
);

create table public.campanha_config_eventos (
  id bigint generated always as identity primary key,
  campanha_id text not null references public.campanhas(id),
  tipo text not null check (tipo in ('configuracao','ativacao','desativacao','superficies','estoque_definido')),
  motivo text check (motivo is null or char_length(motivo) <= 200),
  payload jsonb not null default '{}'::jsonb,
  criado_por uuid references public.profiles(id),
  ator_canal text not null check (ator_canal in ('authenticated','service_role','sql_sem_jwt')),
  criado_em timestamptz not null default now()
);

create table public.campanha_anistias (
  id uuid primary key default gen_random_uuid(),
  campanha_id text references public.campanhas(id),
  dupla_id uuid references public.duplas(id),
  participante_id uuid not null references public.profiles(id),
  numeros smallint[] not null,
  encontros_declarados int not null check (encontros_declarados >= 0),
  declarados_estimativa boolean not null default false,
  resumo text not null check (char_length(resumo) between 20 and 300),
  combinado text not null check (char_length(combinado) between 10 and 300),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  anulada_em timestamptz,
  anulada_por uuid,
  anulada_motivo text,
  foreign key (campanha_id, participante_id)
    references public.campanha_participantes(campanha_id, profile_id)
);

create table public.campanha_rematch_coberturas (
  id uuid primary key default gen_random_uuid(),
  origem_anistia_id uuid not null references public.campanha_anistias(id),
  dupla_id uuid not null references public.duplas(id),
  numero smallint not null,
  aprovado_por uuid not null,
  aprovado_em timestamptz not null default now(),
  revogado_por uuid,
  revogado_em timestamptz,
  revogado_motivo text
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
| `rematch_dupla` | R7/C15 fechados: preservar agrupamento de sessão e coberturas reais com mapa transacional de `sessao_id`; não copiar anistia, texto nem estoque de campanha; overlay operacional vem de `anistia_numeros_cobertos` |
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
5. Supervisão: C11 mínima fechada; sem view/painel e sem texto/motivo/autor. Somente números/estado neutro por `anistia_cobertura` quando `public.supervisiona_dupla` for verdadeiro.
6. Jovem lê números cobertos da própria dupla via `anistia_cobertura`, nunca texto.
7. Nenhum grant direto de insert/update/delete para cliente nas tabelas sensíveis.
8. `authenticated` não acessa diretamente as tabelas-base `campanha_entregas`/`campanha_entrega_eventos`; a coordenação lê por views `security_barrier`, e o participante lê somente recorte seguro sem `obs` nem `entregue_por`.
9. RPCs de escrita usam `security definer`, `search_path` fixo e validação de papel/membro.

### 4.1 Imutabilidade física/lógica do ledger

Escolha obrigatória do lead, sem ambiguidade:

1. grants select-only para clientes + escritas apenas por RPC/job `security definer`; ou
2. trigger `BEFORE UPDATE/DELETE` em `campanha_pontos` que impede alteração/remoção fora do contexto privilegiado.

A recomendação é combinar select-only/RPC com trigger de defesa em profundidade. O ledger é append-only na prática, não só por convenção.

## 5. Funções/RPCs propostas

Detalhes em `contracts/campanha-rpcs.md`.

| Nome | Tipo | Finalidade |
|---|---|---|
| `campanha_anistia_previa` | RPC leitura | devolve números, quantidade e `s0` da própria dupla sem service role no cliente |
| `campanha_anistia_registrar` | RPC escrita | cria regularização viva idempotente, resolvendo campanha ativa+janela no servidor |
| `campanha_anistia_anular` | RPC escrita | anula com motivo; apenas coordenação |
| `campanha_kit_contestar` | RPC escrita | contesta regularização em janela de revisão (até âncora + 72h), com autor/motivo; apenas coordenação |
| `campanha_kit_contestacao_rejeitar` | RPC escrita | grava desfecho `rejeitada` com autor/motivo/timestamp; apenas coordenação |
| `campanha_entrega_registrar` | RPC escrita | registra a entrega física única; servidor escolhe o maior nível elegível no instante |
| `campanha_entrega_rebaixar` | RPC coordenação | rebaixa a elegibilidade para `padrao` com motivo auditado |
| `campanha_entrega_rebaixamento_reverter` | RPC coordenação | reverte rebaixamento com motivo e evento auditáveis |
| `campanha_entrega_desbloquear` | RPC coordenação | desbloqueia entrega pendente com motivo auditado |
| `campanha_entrega_ajuste_registrar` | RPC coordenação | marca ajuste operacional sem alterar consumo |
| `campanha_entrega_ajuste_encerrar` | RPC coordenação | encerra ajuste operacional sem alterar consumo |
| `campanha_excecao_conceder` | RPC escrita | concede kit completo por exceção auditada |
| `campanha_feedback_enviar` | RPC escrita | fallback de respostas fechadas quando formulário nominado/autenticado não for usado |
| `anistia_cobertura` | função/view recorte | devolve números cobertos e D0, sem texto livre; supervisão só em dupla supervisionada |
| `campanha_configurar` | RPC operacional | cria/atualiza configuração antes do D0, sempre `ativa=false` no bootstrap |
| `campanha_kits_estoque_definir` | RPC operacional | define pool físico auditado antes da liberação |
| `campanha_ativar` / `campanha_desativar` | RPC operacional | ativação após D0/estoque e kill switch sem apagar fatos |
| `campanha_superficies_definir` | RPC operacional | ajuste auditado das 3 flags de superfície |
| `campanha_rematch_cobertura_aprovar` | RPC escrita | aprova números para sucessora sem copiar texto, limitado pelo R7 |
| `campanha_rematch_cobertura_revogar` | RPC escrita | wrapper da revogação manual pelo helper comum |
| `campanha_ponto_creditar` | RPC interna/service | crédito unitário idempotente usando `p_fato_em` na janela |
| `campanha_pontos_creditar_lote` | RPC interna/service | crédito em lote com `fato_em` validado item a item |
| `campanha_consolidacao_registrar` | RPC interna/service | registra cutoff monotônico da rodada completa |
| `campanha_entrega_liberar` | RPC coordenação | libera entregas somente com prova transacional suficiente |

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

## 6.2 Prova transacional de consolidação e liberação

1. O job captura `avaliadoEm` antes da primeira leitura e usa esse mesmo cutoff em todas as travas e em `campanha_consolidacao_registrar`.
2. `campanha_kit_padrao_travar` e `campanha_kit_travar_regra` falham se houver aprovação/revogação posterior ao cutoff. O job é fail-fast; não existe skip por participante.
3. Escritas parciais idempotentes podem existir, mas `campanha_consolidacao_registrar` só roda depois da rodada inteira terminar sem falha.
4. `campanha_entrega_liberar` exige `ultima_consolidacao_em` posterior ao maior entre fim da janela, última espera de 72h de participante com regularização viva, último desfecho de contestação e última mutação de overlay relevante.
5. Liberação também falha com contestação pendente, entrega bloqueada sem decisão ou consolidação insuficiente.

## 6.3 Lock matrix canônica

```text
campanhas
→ campanha_kits_estoque
→ campanha_anistias
→ campanha_rematch_coberturas
→ campanha_participantes (ordenado por profile_id)
→ campanha_entregas (ordenado por profile_id)
→ inserts append-only (pontos/eventos/config_eventos)
```

Configuração/ativação usam `campanhas FOR UPDATE`; mutações que alteram pré-condição de liberação usam `campanhas FOR SHARE` antes das travas específicas; consolidação/liberação usam `FOR UPDATE`. Participantes e entregas são travados ordenados por `profile_id`. Nenhuma RPC inverte a ordem. O teste permanente precisa provar corridas reais de liberação × trava, entrega × estoque, anulação × trava, revogação × trava e duas entregas simultâneas no pool de 40.

## 6.4 Guards, owners e vocabulário controlado

1. Tabelas de fatos/configuração não aceitam escrita direta de cliente; eventos de configuração/entrega são append-only.
2. Triggers/guards bloqueiam UPDATE/DELETE direto e escrita fora de RPC definer. O guard por `current_user` separa escrita direta de função definer, mas não identifica papel final do usuário.
3. O teste permanente compara owners de funções `security definer` e views com os owners reais do ambiente efêmero.
4. `campanha_pontos.origem` usa estritamente `origem in ('derivado','excecao')`. Créditos decorrentes de fatos, inclusive regularização operacional, permanecem `derivado`; somente exceção auditada usa `excecao`.

## 6.5 Telemetria C05 enforced no SQL

`registrar_produto_eventos` descarta ações `campanha_*` quando o papel real é `mentorado`, mesmo que o cliente envie o beacon. `campanha_produto_evento_server` valida whitelist, papel real, payload mínimo e não grava evento individual de mentorado. Filtro TypeScript/cliente é somente defesa em profundidade.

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

## 9. Estado de aplicação

1. `0250_campanha_deixa_em_dia.sql` e `0251_campanha_overlay_anistia.sql` existem e estão aplicadas nos ambientes autorizados.
2. Tipos regenerados pelo processo oficial.
3. Gates, e2e e revisão independente acompanham as fatias restantes de produto.
4. Qualquer correção futura exige migration nova do lead; este documento nunca autoriza edição de migration aplicada.
