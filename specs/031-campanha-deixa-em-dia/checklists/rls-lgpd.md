# Checklist — RLS, LGPD e rotas · Campanha “Deixa em dia”

**Propósito:** revisar requisitos de autorização, privacidade e superfície antes da implementação.
**Feature:** `specs/031-campanha-deixa-em-dia/spec.md` · **Revisor:** pendente
**Semântica:** `[x]` = critério revisado e satisfeito; não significa código pronto.

## RLS e autorização

- [ ] CHK-R01 Toda tabela nova tem RLS enabled e nenhuma escrita direta de cliente em tabela sensível.
- [ ] CHK-R02 Toda RPC sensível é `security definer` com `search_path` fixo.
- [ ] CHK-R03 Participante lê apenas a própria linha/ledger e somente campos necessários.
- [ ] CHK-R04 Coordenação lê dados operacionais necessários; supervisão só entra se C11 for aprovada, com escopo e sem texto.
- [ ] CHK-R05 Mentor só registra regularização da própria dupla.
- [ ] CHK-R06 Especialista sem vínculo de mentor da dupla não registra regularização.
- [ ] CHK-R07 Jovem nunca lê resumo/combinado/motivo da regularização; lê apenas números cobertos da própria dupla.
- [ ] CHK-R08 Entrega, exceção, contestação, rejeição de contestação e anulação são exclusivas da coordenação no default.
- [ ] CHK-R09 Cada operação permitida e negada da matriz tem caso e2e.
- [ ] CHK-R10 Service role não aparece em contexto de jovem fora de job/RPC controlado.

## LGPD e menores

- [ ] CHK-L01 Inventário em `docs/lgpd/inventario-dados.md` cobre participante, ledger, regularização, feedback, entrega e telemetria na mesma PR da migration.
- [ ] CHK-L02 Nenhum endereço ou dado de envio postal é coletado.
- [ ] CHK-L03 Texto livre da regularização tem aviso, limite, retenção e acesso restrito.
- [ ] CHK-L04 Feedback final não aceita texto livre.
- [ ] CHK-L05 Telemetria individual do jovem fica desligada por default; qualquer exceção é decisão explícita.
- [ ] CHK-L06 Copy do termo/documento do jovem foi validada juridicamente antes do go-live.
- [ ] CHK-L07 Autorização do responsável não bloqueia nem pontua a trilha pessoal do jovem.
- [ ] CHK-L08 Relatórios não misturam “encontros declarados não verificados” com métricas de impacto.

## Rotas, demo e CSP

- [ ] CHK-P01 `/campanha`, `/campanha/anistia/[duplaId]` e `/jovem/campanha` são autenticadas e cobertas pelo proxy/middleware.
- [ ] CHK-P02 Nenhuma rota pública nova entra em `isPublic`.
- [ ] CHK-P03 `/demo` replica os estados por papel e bloqueia mutações com `DEMO_MSG`.
- [ ] CHK-P04 CSP global permanece idêntica nas homes.
- [ ] CHK-P05 Qualquer exceção de CSP fica restrita às rotas da campanha e é comprovada por `curl -I` + coletor Playwright.
- [ ] CHK-P06 Homes não baixam GLB, chunk de three.js nem `/campanha/3d/*`.
- [ ] CHK-P07 Página da campanha tem fallback de informação completa sem WebGL.
- [ ] CHK-P08 Flag desligada remove links/cards e impede acesso às rotas sem apagar dados.

## Notas

- A matriz final depende da migration do lead e da resposta de C11.
