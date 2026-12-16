# Pendências de release: retrospectiva (PR #239)

**Branch:** `feat/retrospectiva-motor-destaques` · **Anotado em:** 16/dez/2026 · **Dono:** lead (Thiago)

O merge na `main` publica em produção. Os itens abaixo precisam estar resolvidos antes desse merge.
Agentes não criam nem aplicam migration (ver `docs/convencoes/agents-migrations.md`): o SQL aqui é sugestão para o lead.

## 1. Migrations que a branch leva

Nenhuma das três está na `main` hoje (conferido com `git cat-file` contra `origin/main` em 16/dez).

| Migration | O que faz | Staging | Produção |
|---|---|---|---|
| `0254_retro_abertura_turma.sql` | data oficial da turma na retrospectiva privada (spec 033), refaz `jovem_jornada()` | não confirmado | não confirmado |
| `0255_retrospectiva_geracoes.sql` | `retrospectiva_geracoes` + `retrospectiva_geracao_eventos`, views da fila e do leitor, RPC `retrospectiva_geracao_transicao` | **aplicada** em 16/dez | pendente: aplicar na janela do release, antes do merge |
| `0256_salvar_link_encontro_mentorado.sql` | o jovem troca só o link da chamada nas duas trilhas | não confirmado | não confirmado |

Antes do release, conferir no staging e na produção:

```sql
select version, name from supabase_migrations.schema_migrations
where version in ('0254', '0255', '0256') order by version;
```

O código da branch depende da 0255 (fila de revisão, publicação e leitura) e da 0256 (e2e de "Editar link da chamada").
Sem elas, a fila `/retrospectivas` e as leituras do jovem e do mentor quebram em produção.

**Bloqueador B1 (auditoria de 16/dez):** a auditoria do Thiago aponta 0254 a 0258 ausentes em produção.
Esta branch só tem arquivos até a `0256`; 0257 e 0258, se existem, vieram de outra branch ou do ledger remoto
e precisam ser conferidas no ledger de produção antes da janela. Ordem: aplicar todas, em sequência numérica,
na janela do release e imediatamente antes do deploy do app. Nenhum agente aplicou nada no banco.

```sql
select version, name from supabase_migrations.schema_migrations
where version between '0254' and '0258' order by version;
```

## 2. Migration nova sugerida: tipo `retrospectiva` em `emails_enviados`

O e-mail "Sua retrospectiva está pronta" (`src/lib/retrospectiva-aviso-email.ts`) sai na publicação individual,
mas não grava em `emails_enviados`, porque o check `emails_enviados_tipo_check` (última versão na 0188) não aceita
`retrospectiva`. Sem a migration, o envio funciona e só fica sem histórico. O dedup hoje vem do estado
(só avisa na primeira `publicada` do leitor naquela edição).

Sugestão (próximo número livre, hoje `0257`; conferir o conjunto vivo com `pg_get_constraintdef` antes):

```sql
begin;

alter table public.emails_enviados drop constraint if exists
  emails_enviados_tipo_check;
alter table public.emails_enviados add constraint emails_enviados_tipo_check
  check (tipo = any (array['comunicado','material','assinatura',
                           'apoio_jovem','chamado','instrumento','convite',
                           'digest','retrospectiva']));

-- um aviso por geração publicada
create unique index if not exists emails_enviados_retrospectiva_ref_uniq
  on public.emails_enviados (tipo, ref_id)
  where tipo = 'retrospectiva';

commit;
```

Depois de aplicada, o passo de código é gravar o log em `avisarRetrospectivaPublicada`
(`ref_id` = id da geração) e usar o índice como trava contra envio duplicado.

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
da 0254, que só reconhece `início`/`inicio`. Turmas com "Aula inaugural" ou "Kick-off" ficam sem a data ali.

Sugestão para uma migration nova que refaça `jovem_jornada()` trocando só o subselect de `inicio_turma`
(conferir antes a definição viva com `pg_get_functiondef('public.jovem_jornada()'::regprocedure)`):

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

- [ ] 0254, 0255 e 0256 aplicadas no staging (conferir o ledger)
- [ ] Migration do tipo `retrospectiva` escrita e aplicada pelo lead (staging, depois produção)
- [ ] 0254 a 0258 conferidas no ledger de produção e aplicadas em ordem na janela do release (B1)
- [ ] `RETROSPECTIVA_LOTE_PERSISTIR=1` em produção quando a janela do lote abrir (B2)
- [ ] Migration sugerida da `jovem_jornada()` decidida pelo lead (seção 5)
- [ ] Conta da Vercel desbloqueada
- [ ] `e2e-app / e2e` verde no PR
- [ ] Merge na `main` com autorização do Thiago
