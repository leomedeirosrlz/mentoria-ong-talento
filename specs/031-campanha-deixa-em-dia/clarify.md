# Clarify — Campanha “Deixa em dia”

**Spec:** `specs/031-campanha-deixa-em-dia/spec.md` · **Data:** 03/12/2026

Estado: decisões de produto principais já fechadas pelo usuário. Abaixo ficam apenas confirmações operacionais/jurídicas e defaults provisórios para permitir aprovação do lead sem inventar regra.

## Decisões abertas com default provisório

| # | Decisão aberta | Default provisório usado na spec | Data limite | Bloqueia |
|---|---|---|---|---|
| C01 | Numeração oficial e índice. O índice já aponta próximo livre 032, mas as duas pastas `030-*` continuam sem linha no índice. | Manter `031-campanha-deixa-em-dia`; não renumerar histórico. Lead decide se/quando indexa as duas `030-*`. | Antes da aprovação do lead | Numeração/índice |
| C02 | Datas oficiais de início, fim e go/no-go do 3D. | Sem data no código; configurar por linha da campanha e flag. D0 só após janela de release. | Antes do runbook do D0 | Comunicação e ativação |
| C03 | Composição exata do prêmio do jovem: “mesmo kit físico” não diz se é kit padrão, completo ou ambos. | Jovem elegível pode receber o mesmo item físico aplicável ao requisito binário da trilha dele; não usar trilha de pontos como requisito. Confirmar se haverá kit completo para jovem. | Antes da copy e do painel de entrega | Copy/estoque/entrega |
| C04 | Quem concede exceção auditada para mentor sem dupla e casos de justiça. | Coordenação. | Antes da migration/RPC | Permissão da RPC |
| C05 | Telemetria individual do jovem. **Fechado em 05/12/2026:** nenhum evento individual `campanha_*` de mentorado. | O cliente suprime por defesa em profundidade; o enforcement obrigatório é SQL em `registrar_produto_eventos` e na função server-side. | Antes da migration/T009 | Telemetria |
| C06 | Validação jurídica da copy que incentiva termo/documento de menor ou recém-maior. | Copy neutra, sem urgência/vergonha, com apoio pelo app/ONG; validação obrigatória antes do go-live do jovem. | Antes do go-live do jovem | Go-live do jovem |
| C07 | Amostras, cores finais e direito de uso de fotos do fornecedor. | Modelos/cutouts provisórios rotulados; usar unidade do lote para fotos/medidas quando disponível. | Antes de assets finais | Assets finais |
| C08 | Alocação física se mais de 40 pessoas cumprirem requisitos. | Sistema registra conquistas sem corrida; coordenação/usuário decide fora do sistema. Copy não promete estoque infinito. | Antes da comunicação de entrega | Entrega/comunicação |
| C09 | Teste em iPhone e Android médio. | Duas janelas curtas do Thiago: spike inicial e QA final. | Antes de go do carrossel/3D | Go visual |
| C10 | Feedback final da campanha. **Fechado pelo F0.3:** `formulario_respostas` serve somente por link manual nominado ou resposta autenticada; link multiuso/intake não serve. | Emitir link manual nominado por participante ou usar resposta autenticada; primeiro submit elegível ainda grava crédito no ledger. | Antes do F2.3/F2.6 | Feedback final |
| C11 | Acesso da supervisão ao painel de campanha/anistias. **Fechado em 05/12/2026 como mínimo.** | Supervisão não tem painel nem escrita; lê somente números/estado neutro via `anistia_cobertura` para dupla coberta por `public.supervisiona_dupla`, sem texto/motivo/autor. | Antes da migration/RLS | Matriz de permissão |
| C12 | Como passos regularizados aparecem na trilha visual do jovem. | Estado neutro “período regularizado”, sem conquista nem culpa. | Antes do aceite visual do jovem | UI do jovem |
| C13 | Matriz F0.3 de leitores de pendência/atraso/limbo. **Resolvido documentalmente:** o adendo canônico em `Shared/realiza-banner-brindes-recon-adendo-leitores-testes.md` cobre TS, SQL/RPCs, jobs, Liza, demo e testes frágeis. | Implementação usa essa matriz como baseline; divergência nova volta ao lead. | Antes de F2.2/F2.5 | Implementação do overlay e lembretes |
| C14 | Máquina de contestação. **Decisão editorial:** contestar e anular são ações separadas. | Contestação única por participante × campanha, aberta só antes de `âncora + 72h`, nunca sobrescrita; pendente impede trava. Procedente grava desfecho por anulação; improcedente grava desfecho `rejeitada`, mantendo a âncora original. | Antes da migration/RPC | Contrato de contestação/anulação |
| C15 | Em rematch, a regularização da dupla antiga migra, expira ou é recalculada. **Fechado pelo R7 em 05/12/2026.** | Cobertura aprovada antes do D0 entra no snapshot; depois do D0 entra só no overlay operacional e na regra 16/12 de jovem participante, sem alterar `S0`, estoque, participação, entrega ou kit adulto. Não copiar texto livre. | Antes da migration | `rematch_dupla` |
| C16 | Um passo regularizado pode entrar em plano vivo. | Default: não entra em novo escopo; se já estava em plano vivo, vira estado neutro regularizado e não bloqueia conclusão. | Antes da migration/RPC | `plano_propor`, `plano_aplicar_passo`, `plano_ciclo` |
| C17 | Snapshots históricos (`dupla_saude_snapshots`, `dupla_resumo_ia`) devem ser reescritos. | Default: não reescrever histórico; snapshots permanecem factuais ao tempo e só novos aplicam overlay. | Antes do job/resumo | Retroativo |
| C18 | Como regularização aparece na exportação CSV. | Default: coluna/estado separado “regularizado por resumo”, nunca contado como realizado nem impacto verificado. | Antes da exportação/painel | Exportação CSV |
| C19 | Revogação digital de kit completo já travado quando abuso é descoberto depois. | Default conservador: fora da v1; anulação posterior não reescreve `kit_completo_em`, mas bloqueia/ajusta entrega física e marca revisão operacional. Lead decide se abuso claro terá revogação digital auditada. | Antes da migration/painel | Máquina pós-trava |
| C20 | Limite do resumo da regularização: v4 diz até 300 caracteres; esboço atual propõe 500. | Não decidir na spec; lead confirma limite antes da migration. | Antes da migration | DDL/formulário |
| C21 | Contestação pendente na operação. | Pendência operacional: cada contestação precisa de dono e prazo interno na coordenação para não virar fila silenciosa; não é requisito de código novo. | Antes do runbook | Operação |

## Fechamentos de 05/12/2026 que não voltam à pergunta

1. **R7/rematch pós-D0:** participação, `S0`, estoque, travas e entregas congelam no D0. Cobertura posterior só opera no overlay corrente e na regra 16/12 de jovem participante.
2. **C11 mínima:** supervisão não tem painel, texto, motivo, autor nem escrita; no máximo números/estado neutro de dupla supervisionada.
3. **Bootstrap/ativação:** sem INSERT/UPDATE direto. `campanha_configurar` → `campanha_kits_estoque_definir` → D0 → `campanha_ativar`; kill switch/superfícies por RPC auditada.
4. **Ativação-alvo:** nasce `ativa=false` com `superficies={"equipe":true,"jovem":true,"estudio3d":true}`; jovem e 3D ligados são decisão fechada, com kill switch operacional.
5. **Consolidação e locks:** cutoff único por rodada, fail-fast, `campanha_consolidacao_registrar` somente após rodada completa, mutações com `FOR SHARE` e liberação/consolidação com `FOR UPDATE` conforme lock matrix.
6. **C05:** descarte de evento `campanha_*` de mentorado acontece no SQL, não apenas no cliente.
7. **Ledger:** `campanha_pontos.origem in ('derivado','excecao')`.
8. **Migrations efetivas:** `0250_campanha_deixa_em_dia.sql` e `0251_campanha_overlay_anistia.sql` existem e estão aplicadas nos ambientes autorizados; o desenho deixa de ser proposta pendente de migration.

## Contradições ou ambiguidades encontradas

1. **Numeração speckit:** `specs/README.md` já aponta próximo livre 032, mas as duas pastas `030-*` não estão indexadas. Default é manter `031` sem resolver histórico.
2. **“Mesmo kit físico” do jovem:** resolvido pela emenda D2 de 04/12/2026: o jovem converge para kit padrão e kit completo pela regra 16/12. C03 resta apenas como confirmação operacional de estoque/copy, não como dúvida de regra.
3. **Pontos visíveis × não competitivos:** a v4 substitui explicitamente a v1 e decide mostrar “X de Y” pessoal. A proteção contra competição vira requisito de UI/copy, não ausência de pontos.
4. **Feedback final opcional × possível requisito binário:** a spec trata feedback como gamificação opcional e não como requisito de kit; se produto quiser exigir, precisa nova decisão.
5. **Autoplay finito × atenção/a11y:** a spec escolhe autoplay finito porque o usuário pediu animação idle; o spike pode reprovar e trocar para modo “só nudge” sem mudar o modelo de produto.

## Defaults já fechados que não voltam à pergunta

- Estoque fixo em 40 kits.
- Regularização opera imediatamente; kit completo obtido por regularização trava só após 72h sem contestação pendente.
- Regularização enviada dentro da janela da campanha, inclusive nas últimas 72h, tem espera que vence normalmente após o fim; se houver silêncio da coordenação, o kit completo trava sem crédito de pontos novos.
- Contestação é única por participante × campanha, não é sobrescrita e tem desfecho auditado: `procedente` por anulação ou `rejeitada` por revisão.
- Participante não reenvia regularização após anulação no fluxo comum; correção excepcional é administrativa/lead.
- Meta de duplas em dia exige ≥1 encontro registrado depois do D0.
- `nao_aconteceu` não resolve `S0`.
- `cobertura` não representa regularização.
- Pontos são gamificação e não destravam kit.
- Banners existentes são adaptados, não empilhados.
