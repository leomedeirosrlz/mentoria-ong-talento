# Checklist — regularização/anistia · Campanha “Deixa em dia”

**Propósito:** revisar requisitos e riscos da regularização, não implementação.
**Feature:** `specs/031-campanha-deixa-em-dia/spec.md` · **Revisor:** pendente
**Semântica:** `[x]` = critério revisado e satisfeito; não significa código pronto.

## Modelo de domínio

- [ ] CHK-A01 `S0` é congelado no D0 por snapshot próprio e não cresce com atraso criado depois.
- [ ] CHK-A02 `S0` distingue atraso de pendência de registro/limbo, sem tratá-los como a mesma coisa.
- [ ] CHK-A03 `nao_aconteceu` não é tratado como resolvido nem como encontro feito.
- [ ] CHK-A04 Data acordada só resolve quando o plano está `aceito`/`ativo`, o número está no escopo e existe encontro `agendado`/`remarcado` futuro.
- [ ] CHK-A05 `registros.cobertura` não é usada para regularização, porque representa sessão real com conteúdo.
- [ ] CHK-A06 Regularização não cria encontro, registro, clone nem conteúdo operacional falso.
- [ ] CHK-A07 Instrumentos não são quitados pela regularização.

## Fluxo e auditoria

- [ ] CHK-A08 Período e quantidade cobertos vêm do snapshot, não do cliente.
- [ ] CHK-A09 A confirmação mostra a contagem exata antes do envio.
- [ ] CHK-A10 O formulário avisa para não incluir dados sensíveis e limita texto.
- [ ] CHK-A11 Encontros declarados são métrica informativa “não verificada”, nunca impacto nem pontos.
- [ ] CHK-A12 Um formulário por dupla/campanha é idempotente; após anulação o participante não reenvia no fluxo comum.
- [ ] CHK-A13 Anulação é exceção administrativa com motivo/autor, não edição livre.
- [ ] CHK-A14 Pontos monotônicos não são apagados por anulação; a copy operacional explica isso.

## Efeito operacional e campanha

- [ ] CHK-A15 A regularização tem efeito operacional imediato no overlay.
- [ ] CHK-A16 O kit completo obtido por regularização só trava após 72h sem contestação pendente.
- [ ] CHK-A17 A meta “duplas em dia” exige pelo menos um encontro registrado depois do D0.
- [ ] CHK-A18 Semáforo, jornada, lembretes, Liza, home do jovem, relatórios e demo usam a mesma fonte de cobertura.
- [ ] CHK-A19 Lembretes não cobram item regularizado.
- [ ] CHK-A20 Relatórios separam realizado com registro, resolvido por plano e regularizado por resumo.

## Recon obrigatório antes da implementação

- [ ] CHK-A21 A matriz F0.3 canônica do adendo foi incorporada e qualquer divergência nova voltou ao lead.
- [ ] CHK-A22 Toda divergência conhecida entre `devidosDaDupla`, semáforo e pendência de registro está documentada no teste de paridade.
- [ ] CHK-A23 O estado visual do jovem é neutro e não transforma regularização em conquista do jovem.
- [ ] CHK-A24 Contestação é única por participante × campanha, aberta só antes de `âncora + 72h`, tem autor e motivo auditáveis, não é sobrescrita, bloqueia a trava e não anula automaticamente.
- [ ] CHK-A25 Ledger é imutável fisicamente/logicamente por select-only+RPC ou trigger `BEFORE UPDATE/DELETE`.
- [ ] CHK-A26 `processar_lembretes_registro`, `plano_propor`, `plano_aplicar_passo`/`sessao`, `plano_ciclo` e `rematch_dupla` foram tratados na migration do lead.
- [ ] CHK-A27 A decisão de rematch está registrada: migra, expira ou recalcula; default é recalcular sem copiar texto livre.
- [ ] CHK-A28 Contestação procedente grava desfecho `procedente` por anulação auditada; improcedente grava desfecho `rejeitada` com autor, motivo e timestamp.
- [ ] CHK-A29 Rejeição de contestação mantém a mesma âncora; o kit trava na primeira consolidação em ou após `âncora + 72h` com requisitos cumpridos e sem contestação pendente.
- [ ] CHK-A30 Anulação após trava não apaga pontos nem reescreve `kit_completo_em`; entrega física fica bloqueada/ajustável e revogação digital depende de decisão explícita do lead.
- [ ] CHK-A31 O limite do resumo foi confirmado pelo lead por causa da divergência v4 300 × esboço 500 caracteres.
- [ ] CHK-A32 Espera aberta dentro da janela pode vencer depois do fim; consolidação continua até a última espera, sem crédito de pontos novos.
- [ ] CHK-A33 Participante com várias duplas usa âncora monotônica pelo maior `criado_em`, vivas ou anuladas; nova regularização não reabre contestação.
- [ ] CHK-A34 O D0 contou participantes com 2+ duplas com `S0>0` e a coordenação atribuiu dono/prazo interno para contestações pendentes.
- [ ] CHK-A35 Janela de revisão e kit em espera são estados separados: contestação vale a partir do envio até `âncora + 72h`, mesmo com demais requisitos pendentes; copy de espera só aparece quando os requisitos estão cumpridos.
- [ ] CHK-A36 O painel lista regularizações em janela de revisão desde o envio, com tempo restante/contagem regressiva até `âncora + 72h`, e separa contestações pendentes das regularizações sem contestação.

## Notas

- F0.3 canônico do adendo já está incorporado como baseline; divergências novas voltam ao lead antes da implementação.
