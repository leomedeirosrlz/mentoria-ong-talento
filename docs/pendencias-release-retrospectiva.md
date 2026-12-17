# Pendências de release: retrospectiva (PR #239)

**Branch:** `feat/retrospectiva-integracao-2026-12-16` (integra `feat/retrospectiva-motor-destaques` e a preview 3099) · **Anotado em:** 16/dez/2026 · **Dono:** lead (Thiago)

O merge na `main` publica em produção. Os itens abaixo precisam estar resolvidos antes desse merge.
Agentes não criam nem aplicam migration (ver `docs/convencoes/agents-migrations.md`): o SQL aqui é sugestão para o lead.

## 1. Migrations que a branch leva

Ledger conferido em 16/dez às 19h (só leitura, `list_migrations` nos dois projetos). Nenhum agente aplicou nada.

| Migration | O que faz | Staging (`realiza-staging`) | Produção (`realiza.vc`) |
|---|---|---|---|
| `0253_campanha_anistia_existe.sql` | prova de regularização já enviada (campanha + dupla) | aplicada | **pendente** |
| `0254_retro_abertura_turma.sql` | data oficial da turma na retrospectiva privada (spec 033), refaz `jovem_jornada()` | aplicada | **pendente** |
| `0255_retrospectiva_geracoes.sql` | `retrospectiva_geracoes` + eventos, views da fila e do leitor, RPC `retrospectiva_geracao_transicao` | aplicada | **pendente** |
| `0256_salvar_link_encontro_mentorado.sql` | o jovem troca só o link da chamada nas duas trilhas | aplicada | **pendente** |
| `0257_retrospectiva_regeneracao_explicita.sql` | "Regenerar" da fila força versão nova dentro de `retrospectiva_geracao_registrar` | **pendente** | **pendente** |
| `0258_retro_abertura_por_conteudo.sql` | refaz `jovem_jornada()`: retrospectiva abre com 1 encontro realizado, não no 16º | **pendente** | **pendente** |
| `0259_retrospectiva_email_config.sql` | liga/desliga o e-mail "Sua retrospectiva está pronta" (row singleton em `retrospectiva_email_config`) | **pendente** (só e2e local) | **pendente** |
| `0260_emails_retrospectiva.sql` | aceita tipo `retrospectiva` no check de `emails_enviados` + índice único por geração | **pendente** (só e2e local) | **pendente** |

A produção para na `0252`. O staging para na `0256`.

O que quebra sem cada uma:

- **0255:** a fila `/retrospectivas`, a publicação e as leituras do jovem e do mentor.
- **0256:** o e2e de "Editar link da chamada".
- **0257:** "Regenerar" e "Regenerar todas" na fila caem no no-op de mesma `fontes_hash` e não refazem a edição.
- **0258:** o app já abre a retrospectiva com 1 encontro realizado (`retrospectivaDesbloqueada`), mas a RPC
  da 0254 só devolve `inicio_turma` depois do 16º. Sem a 0258, a página privada da jovem abre sem a data
  de início da turma em quem ainda não chegou ao 16º encontro.
- **0259:** o código novo lê `retrospectiva_email_config` antes de enviar; sem a tabela a leitura falha e o
  aviso de retrospectiva pronta não sai (fail-safe). Aplicar antes do deploy do app.
- **0260:** sem ela o aviso continua saindo, mas o insert em `emails_enviados` falha no check e o histórico
  do e-mail fica sem registro (a publicação não é desfeita).

Ordem no release: aplicar as que faltam em sequência numérica, primeiro no staging (0257 a 0260) e,
na janela do release, na produção (0253 a 0260), imediatamente antes do deploy do app.

```sql
select version, name from supabase_migrations.schema_migrations
where version between '0253' and '0260' order by version;
```

## 2. Tipo `retrospectiva` em `emails_enviados` (migration 0260)

O e-mail "Sua retrospectiva está pronta" (`src/lib/retrospectiva-aviso-email.ts`) grava, depois de o
provedor aceitar o envio, uma row `tipo='retrospectiva'` com `ref_id` = id da geração publicada,
`autor_id` = quem publicou, `audiencia` = `['mentorado']` ou `['mentor']`, `destinatarios=1`,
`enviados=1` e `falhas=[]` (sem e-mail em claro). O toggle desligado continua retornando antes de
buscar perfil, enviar ou gravar log.

A `0260_emails_retrospectiva.sql` alarga `emails_enviados_tipo_check` para aceitar `retrospectiva` e cria
`emails_enviados_retrospectiva_ref_uniq` em `(tipo, ref_id) where tipo = 'retrospectiva'`. A regra de um
aviso por edição continua no código (checagem das publicadas da mesma `leitor_profile_id` + papel +
`edicao_key`), porque `edicao_key` é texto (hash de 24 hex) e não cabe em `ref_id` sem inventar coluna.
O código também consulta o log da geração antes de enviar: repetição para a mesma geração vira
`ja_avisado`, sem reenvio. Falha ao gravar o log não desfaz a publicação nem dispara reenvio automático:
o retorno fica `{ status: 'enviado', log: { ok: false, motivo } }` e o erro é registrado no servidor.

Status: escrita na branch e aplicada **somente** no `supabase_db_realiza-e2e` local em 17/dez. Conferir
`pg_get_constraintdef` no alvo antes de aplicar em staging e produção (o conjunto vivo esperado é o
superset da 0188 + `retrospectiva`).

## 3. Vercel: "Account is blocked"

Os checks da Vercel marcam "Account is blocked" na `main`, no #238 e no #239. Isso não vem do código da branch,
mas pode impedir o deploy de produção depois do merge. Resolver na conta da Vercel antes da janela do release.

## 4. Flags do lote (desligadas por padrão)

- **Bloqueador B2:** `RETROSPECTIVA_LOTE_PERSISTIR=1` não está no ambiente de produção. Sem ela, o job
  `/api/jobs/retrospectiva-rascunhos` só roda em dry-run e recusa `confirm=1` com
  "persistir recusado: exige confirm=1 e RETROSPECTIVA_LOTE_PERSISTIR=1 no deploy". Definir no deploy de produção
  só quando o lead abrir a janela do lote; nenhum agente mexeu em variável de ambiente.

- `RETROSPECTIVA_APELIDO_IA=1`: apelido da dupla por modelo.
- `RETROSPECTIVA_NOTAS_IA=1`: títulos e resumos das notas internas do mentor por modelo (autorizado pelo Thiago em 16/dez). Lê as notas de cada mentor sob a sessão dele e manda ao provedor já sem nomes e contatos; só o resumo validado vai para o rascunho, que a coordenação revisa antes de publicar.
- As duas exigem provedor configurado (`IA_API_BASE`, `IA_API_KEY`, `IA_MODEL`). Ligue em staging primeiro e rode o lote em dry-run antes de persistir.

## 5. SQL sugerido: início da turma na leitura privada do jovem

Na leitura publicada (lote e fila) o início da turma usa `aberturaDaTurma`
(`src/lib/retrospectiva-conversas.ts`), que aceita "Início", "Início da turma", "Abertura do programa",
"Aula inaugural" e "Kick-off" e ignora "Início das inscrições". Na página privada do jovem os títulos do
cronograma não chegam ao cliente (RLS de `ciclo_eventos`, 0065), então a data vem da RPC `jovem_jornada()`
da 0254, refeita pela 0258 com o mesmo subselect, que só reconhece `início`/`inicio`. Turmas com "Aula inaugural" ou "Kick-off" ficam sem a data ali.

Sugestão para uma migration nova que refaça `jovem_jornada()` trocando só o subselect de `inicio_turma`
(partir do corpo da 0258, a última que define a função, e conferir a definição viva com `pg_get_functiondef('public.jovem_jornada()'::regprocedure)`):

```sql
'inicio_turma', case when v_desbloqueada then (
  select e.data
    from ciclo_eventos e
   cross join lateral (
     select translate(
              lower(regexp_replace(btrim(e.titulo), '[-_[:space:]]+', ' ', 'g')),
              'áàâãéêíóôõúç', 'aaaaeeiooouc') as t
   ) n
   where e.cronograma_id = v_dupla.cronograma_id
     and e.tipo = 'etapa_preparacao' and e.data is not null
     and n.t !~ 'inscri'
     and n.t ~ '^((inicio|abertura)( d[aoe]s? .+)?|aula inaugural( .+)?|kick ?off( .+)?)$'
   order by e.data, e.ordem, e.id
   limit 1
) end,
```

Depois de aplicada, o teste de regressão é o mesmo conjunto de títulos de `aberturaDaTurma`.

## 6. Pontos da auditoria que ficam como estão

- **Cache de leitura:** a publicação agora também revalida `/minha-retrospectiva` e `/jovem/materiais` no servidor.
  O que sobra é o cache do roteador no navegador (`staleTimes.dynamic: 30` em `next.config.ts`): quem já estava
  com a página aberta pode ver a versão anterior por até 30 s, ou até recarregar. É o comportamento do app inteiro,
  por isso não mudou aqui.
- **Não verificado por agente:** banco de produção hospedado, Playwright local e o modo agregado no e2e.
  Ficam para o QA manual e para o check `e2e-app / e2e` do PR.

## Checklist do release

- [x] 0253 a 0256 aplicadas no staging (ledger conferido em 16/dez)
- [ ] 0257 e 0258 aplicadas no staging
- [x] 0259 e 0260 escritas na branch e aplicadas somente no `supabase_db_realiza-e2e` local
- [ ] 0259 e 0260 aplicadas pelo lead (staging, depois produção; 0259 antes do deploy do app)
- [ ] 0253 a 0260 aplicadas em ordem na produção na janela do release (B1; produção parada na 0252 em 16/dez)
- [ ] `RETROSPECTIVA_LOTE_PERSISTIR=1` em produção quando a janela do lote abrir (B2)
- [ ] Migration sugerida da `jovem_jornada()` decidida pelo lead (seção 5)
- [ ] Conta da Vercel desbloqueada
- [ ] `e2e-app / e2e` verde no PR
- [ ] Merge na `main` com autorização do Thiago
