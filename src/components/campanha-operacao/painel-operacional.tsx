"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { CircleNotch, Package, WarningCircle } from "@phosphor-icons/react";
import {
  anularRegularizacaoCampanha,
  aprovarCoberturaRematchCampanha,
  concederExcecaoKit,
  contestarRegularizacaoKit,
  desbloquearEntregaKit,
  encerrarAjusteEntregaKit,
  liberarEntregasCampanha,
  registrarAjusteEntregaKit,
  registrarEntregaKit,
  rebaixarKitParaPadrao,
  rejeitarContestacaoKit,
  reverterRebaixamentoKit,
  revogarCoberturaRematchCampanha,
} from "@/lib/actions-campanha";
import {
  acoesEntregaDisponiveis,
  estadoConquista,
  estadoRevisaoRegularizacao,
  janelaContestacaoAberta,
  rotuloDesfechoContestacao,
  rotuloKit,
  rotuloPapelParticipante,
  rotuloStatusEntrega,
  adicionar72h,
  type PainelOperacionalVM,
  type ParticipanteOperacionalVM,
  type ParticipanteRegularizacaoVM,
  type RegularizacaoOperacionalVM,
} from "@/lib/campanha-operacional";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const inputMotivo = "mt-2 w-full";

type ResultadoAction = { ok?: boolean; error?: string };

function dataCurta(iso: string | null | undefined) {
  if (!iso) return "Sem data";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}

function FormOperacao({
  titulo,
  descricao,
  submitLabel,
  pending,
  children,
  onEnviar,
}: {
  titulo: string;
  descricao?: string;
  submitLabel: string;
  pending: boolean;
  children?: ReactNode;
  onEnviar: (form: FormData) => Promise<void>;
}) {
  const [aberto, setAberto] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    await onEnviar(new FormData(form));
    form.reset();
  }
  if (!aberto) {
    return <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => setAberto(true)}>{titulo}</Button>;
  }
  return (
    <form onSubmit={submit} className="min-w-64 space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <div>
        <p className="text-sm font-medium">{titulo}</p>
        {descricao && <p className="text-xs text-muted-foreground">{descricao}</p>}
      </div>
      {children}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <CircleNotch className="animate-spin" aria-hidden /> : null}
          {submitLabel}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setAberto(false)}>Cancelar</Button>
      </div>
    </form>
  );
}

function motivoInput() {
  return <Textarea name="motivo" required minLength={3} maxLength={200} placeholder="Motivo operacional" aria-label="Motivo operacional" className={inputMotivo} />;
}

export function PainelOperacionalCampanha({ dados }: { dados: PainelOperacionalVM }) {
  const [pending, setPending] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const campanhaId = dados.campanha.id;

  async function executar(chave: string, action: Promise<ResultadoAction>, sucesso: string) {
    setPending(chave);
    setAviso(null);
    try {
      const r = await action;
      setAviso(r.error ? { tipo: "erro", texto: r.error } : { tipo: "ok", texto: sucesso });
    } catch {
      setAviso({ tipo: "erro", texto: "Não foi possível concluir a operação. Tente de novo." });
    } finally {
      setPending(null);
    }
  }

  function acoesParticipante(p: ParticipanteOperacionalVM) {
    const acoes = acoesEntregaDisponiveis({
      entregaLiberada: dados.campanha.entregaLiberadaEm != null,
      participante: p,
    });
    const base = { campanhaId, profileId: p.profileId };
    return (
      <div className="flex flex-wrap gap-2">
        {acoes.registrar && (
          <FormOperacao titulo="Registrar entrega" submitLabel="Registrar" pending={pending === `entrega:${p.profileId}`} onEnviar={async (f) => executar(`entrega:${p.profileId}`, registrarEntregaKit({ ...base, obs: String(f.get("obs") ?? "") }), "Entrega registrada.")}>
            <Input name="obs" maxLength={200} placeholder="Observação curta opcional" aria-label="Observação da entrega" />
          </FormOperacao>
        )}
        {acoes.desbloquear && (
          <FormOperacao titulo="Desbloquear entrega" submitLabel="Desbloquear" pending={pending === `desbloqueio:${p.profileId}`} onEnviar={async (f) => executar(`desbloqueio:${p.profileId}`, desbloquearEntregaKit({ ...base, motivo: String(f.get("motivo") ?? "") }), "Entrega desbloqueada.")}>{motivoInput()}</FormOperacao>
        )}
        {acoes.registrarAjuste && (
          <FormOperacao titulo="Registrar ajuste" submitLabel="Registrar ajuste" pending={pending === `ajuste:${p.profileId}`} onEnviar={async (f) => executar(`ajuste:${p.profileId}`, registrarAjusteEntregaKit({ ...base, motivo: String(f.get("motivo") ?? "") }), "Ajuste registrado.")}>{motivoInput()}</FormOperacao>
        )}
        {acoes.encerrarAjuste && (
          <FormOperacao titulo="Encerrar ajuste" submitLabel="Encerrar" pending={pending === `encerrar:${p.profileId}`} onEnviar={async (f) => executar(`encerrar:${p.profileId}`, encerrarAjusteEntregaKit({ ...base, motivo: String(f.get("motivo") ?? "") }), "Ajuste encerrado.")}>{motivoInput()}</FormOperacao>
        )}
        {acoes.rebaixar && (
          <FormOperacao titulo="Rebaixar para padrão" submitLabel="Rebaixar" pending={pending === `rebaixar:${p.profileId}`} onEnviar={async (f) => executar(`rebaixar:${p.profileId}`, rebaixarKitParaPadrao({ ...base, motivo: String(f.get("motivo") ?? "") }), "Kit rebaixado para padrão.")}>{motivoInput()}</FormOperacao>
        )}
        {acoes.reverterRebaixamento && (
          <FormOperacao titulo="Reverter rebaixamento" submitLabel="Reverter" pending={pending === `reverter:${p.profileId}`} onEnviar={async (f) => executar(`reverter:${p.profileId}`, reverterRebaixamentoKit({ ...base, motivo: String(f.get("motivo") ?? "") }), "Rebaixamento revertido.")}>{motivoInput()}</FormOperacao>
        )}
        {p.trilha !== "jovem" && !p.kitCompletoEm && (
          <FormOperacao titulo="Conceder exceção" submitLabel="Conceder" pending={pending === `excecao:${p.profileId}`} onEnviar={async (f) => executar(`excecao:${p.profileId}`, concederExcecaoKit({ ...base, motivo: String(f.get("motivo") ?? "") }), "Exceção concedida.")}>{motivoInput()}</FormOperacao>
        )}
      </div>
    );
  }

  function blocoParticipanteRegularizacao(r: RegularizacaoOperacionalVM, p: ParticipanteRegularizacaoVM) {
    const pendente = p.contestadoEm != null && p.contestacaoDesfecho == null;
    const janelaAte = p.pendenteDesde ? adicionar72h(p.pendenteDesde) : null;
    const janelaAberta = janelaContestacaoAberta(p.pendenteDesde, new Date());
    return (
      <div key={p.profileId} className="mt-3 rounded-lg border border-border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium">{p.nome}</p>
          <Badge variant="outline">{rotuloPapelParticipante(p.papel)}</Badge>
          {pendente
            ? <Badge variant="destructive">Contestação pendente</Badge>
            : p.contestadoEm
              ? <Badge variant="secondary">{rotuloDesfechoContestacao(p.contestacaoDesfecho)}</Badge>
              : <Badge variant="outline">Sem contestação</Badge>}
          {!p.emCampanha && <Badge variant="outline">Fora desta campanha</Badge>}
        </div>
        {p.pendenteDesde && (
          <p className="mt-1 text-sm text-muted-foreground">
            Janela de contestação {janelaAberta ? "aberta" : "encerrada"} até {dataCurta(janelaAte)}
          </p>
        )}
        {p.contestadoEm && (
          <div className="mt-2 text-sm">
            <p><span className="font-medium">Contestada por {p.contestadoPorNome ?? "Coordenação"} em {dataCurta(p.contestadoEm)}:</span> {p.contestadoMotivo}</p>
            {p.contestacaoDesfecho && (
              <p className="mt-1"><span className="font-medium">{rotuloDesfechoContestacao(p.contestacaoDesfecho)} por {p.desfechoPorNome ?? "Coordenação"} em {dataCurta(p.desfechoEm)}:</span> {p.desfechoMotivo}</p>
            )}
          </div>
        )}
        {!r.anuladaEm && p.emCampanha && (
          <div className="mt-3 flex flex-wrap gap-2">
            {!p.contestadoEm && !p.kitCompletoEm && (
              <FormOperacao titulo={`Contestar kit de ${p.nome}`} submitLabel="Contestar" pending={pending === `contestar:${r.id}:${p.profileId}`} onEnviar={async (f) => executar(`contestar:${r.id}:${p.profileId}`, contestarRegularizacaoKit({ campanhaId, profileId: p.profileId, motivo: String(f.get("motivo") ?? "") }), "Contestação registrada.")}>{motivoInput()}</FormOperacao>
            )}
            {pendente && (
              <FormOperacao titulo={`Rejeitar contestação de ${p.nome}`} submitLabel="Rejeitar" pending={pending === `rejeitar:${r.id}:${p.profileId}`} onEnviar={async (f) => executar(`rejeitar:${r.id}:${p.profileId}`, rejeitarContestacaoKit({ campanhaId, profileId: p.profileId, motivo: String(f.get("motivo") ?? "") }), "Contestação rejeitada.")}>{motivoInput()}</FormOperacao>
            )}
          </div>
        )}
      </div>
    );
  }

  function cartaoRegularizacao(r: RegularizacaoOperacionalVM) {
    return (
      <Card key={r.id} size="sm" className="p-4">
        <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold">{r.duplaRotulo}</h4>{r.anuladaEm ? <Badge variant="destructive">Anulada</Badge> : <Badge variant="secondary">Viva</Badge>}</div>
        <p className="mt-1 text-sm text-muted-foreground">Passos {r.numeros.join(", ")} · enviada por {r.participanteNome} em {dataCurta(r.criadoEm)} · revisão até {dataCurta(r.prazo72hEm)}</p>
        {r.resumo && <p className="mt-2 text-sm"><span className="font-medium">Resumo:</span> {r.resumo}</p>}
        {r.combinado && <p className="mt-1 text-sm"><span className="font-medium">Combinado:</span> {r.combinado}</p>}
        {r.participantesDupla.map((p) => blocoParticipanteRegularizacao(r, p))}
        {r.participantesDupla.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Dupla não identificada nesta campanha.</p>}
        {!r.anuladaEm && (
          <div className="mt-3 flex flex-wrap gap-2">
            <FormOperacao titulo="Anular regularização" submitLabel="Anular" pending={pending === `anular:${r.id}`} onEnviar={async (f) => executar(`anular:${r.id}`, anularRegularizacaoCampanha({ campanhaId, regularizacaoId: r.id, motivo: String(f.get("motivo") ?? "") }), "Regularização anulada.")}>{motivoInput()}</FormOperacao>
          </div>
        )}
      </Card>
    );
  }

  const gruposRevisao = (["pendente", "sem_contestacao", "resolvida"] as const).map((estado) => ({
    estado,
    titulo: estado === "pendente"
      ? "Contestações pendentes"
      : estado === "sem_contestacao"
        ? "Regularizações sem contestação"
        : "Contestações resolvidas",
    itens: dados.regularizacoes.filter((r) => estadoRevisaoRegularizacao(r) === estado),
  }));

  return (
    <div className="space-y-6">
      <div aria-live="polite">
        {aviso && (
          <Card size="sm" className={aviso.tipo === "erro" ? "border-destructive/40 p-3 text-sm text-destructive" : "border-[var(--ok-border)] bg-[var(--ok-bg)] p-3 text-sm text-[var(--ok-text)]"}>
            {aviso.texto}
          </Card>
        )}
      </div>

      <section className="grid gap-3 md:grid-cols-4" aria-label="Resumo operacional">
        <Card size="sm" className="p-4"><p className="text-xs text-muted-foreground">Prévia de separação</p><p className="mt-1 text-xl font-semibold">{dados.previaContagens.total}</p><p className="text-xs text-muted-foreground">{dados.previaContagens.padrao} padrão · {dados.previaContagens.completo} completo</p></Card>
        <Card size="sm" className="p-4"><p className="text-xs text-muted-foreground">Participantes</p><p className="mt-1 text-xl font-semibold">{dados.participantes.length}</p></Card>
        <Card size="sm" className="p-4"><p className="text-xs text-muted-foreground">Regularizações</p><p className="mt-1 text-xl font-semibold">{dados.regularizacoes.length}</p></Card>
        <Card size="sm" className="p-4">
          <p className="text-xs text-muted-foreground">Liberação</p>
          <p className="mt-1 text-sm font-medium">{dados.campanha.entregaLiberadaEm ? `Liberada em ${dataCurta(dados.campanha.entregaLiberadaEm)}` : "Ainda não liberada"}</p>
          {!dados.campanha.entregaLiberadaEm && (
            <Button className="mt-3" size="sm" disabled={pending === "liberar"} onClick={() => executar("liberar", liberarEntregasCampanha(campanhaId), "Entregas liberadas.")}>
              {pending === "liberar" ? <CircleNotch className="animate-spin" aria-hidden /> : <Package aria-hidden />}
              Liberar entregas
            </Button>
          )}
        </Card>
      </section>

      <section className="space-y-3" aria-labelledby="participantes-operacao">
        <div>
          <h2 id="participantes-operacao" className="text-lg font-semibold">Participantes e entregas</h2>
          <p className="text-sm text-muted-foreground">Toda operação chama a RPC auditada correspondente.</p>
        </div>
        <div className="space-y-3">
          {dados.participantes.map((p) => (
            <Card key={p.profileId} size="sm" className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{p.nome}</h3><Badge variant="outline">{p.trilha}</Badge><Badge variant="secondary">{estadoConquista(p)}</Badge></div>
                  <p className="mt-1 text-sm text-muted-foreground">S0 {p.s0} · {p.pontos} pontos · prévia: {rotuloKit(p.kitPrevisto)}</p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-medium">{rotuloStatusEntrega(p.entregaStatus)}</p>
                  <p className="text-muted-foreground">{p.kitEntregue ? rotuloKit(p.kitEntregue) : "Kit não entregue"}</p>
                </div>
              </div>
              {p.excecaoMotivo && <p className="mt-2 text-sm text-muted-foreground">Exceção: {p.excecaoMotivo}</p>}
              {p.entregaObs && <p className="mt-2 text-sm text-muted-foreground">Observação: {p.entregaObs}</p>}
              <div className="mt-3">{acoesParticipante(p)}</div>
            </Card>
          ))}
          {dados.participantes.length === 0 && <Card className="p-6 text-sm text-muted-foreground">Nenhum participante congelado nesta campanha.</Card>}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="revisoes-operacao">
        <div><h2 id="revisoes-operacao" className="text-lg font-semibold">Regularizações e contestações</h2><p className="text-sm text-muted-foreground">Textos restritos à coordenação. A contestação é por participante e a janela de 72h abre para mentor e jovem da dupla.</p></div>
        {gruposRevisao.map(({ estado, titulo, itens }) => itens.length === 0 ? null : (
          <div key={estado} className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h3>
            {itens.map((r) => cartaoRegularizacao(r))}
          </div>
        ))}
        {dados.regularizacoes.length === 0 && <Card className="p-6 text-sm text-muted-foreground">Nenhuma regularização registrada.</Card>}
      </section>

      <section className="space-y-3" aria-labelledby="rematch-operacao">
        <div><h2 id="rematch-operacao" className="text-lg font-semibold">Coberturas de rematch</h2><p className="text-sm text-muted-foreground">Aprovação disponível quando a dupla regularizada tem sucessora por remanejo.</p></div>
        {dados.rematches.map((r) => (
          <Card key={`${r.regularizacaoId}:${r.duplaSucessoraId}`} size="sm" className="p-4">
            <h3 className="font-semibold">{r.duplaOrigemRotulo} para {r.duplaSucessoraRotulo}</h3>
            <FormOperacao titulo="Aprovar cobertura" submitLabel="Aprovar" pending={pending === `rematch:${r.regularizacaoId}`} onEnviar={async (f) => executar(`rematch:${r.regularizacaoId}`, aprovarCoberturaRematchCampanha({ duplaId: r.duplaSucessoraId, origemAnistiaId: r.regularizacaoId, numeros: f.getAll("numeros").map(Number), motivo: String(f.get("motivo") ?? "") }), "Cobertura de rematch aprovada.")}>
              <fieldset className="max-h-36 overflow-y-auto rounded-lg border border-border p-2"><legend className="px-1 text-xs text-muted-foreground">Passos cobertos</legend><div className="grid grid-cols-6 gap-2">{r.numeros.map((n) => <label key={n} className="flex items-center gap-1 text-sm"><Checkbox name="numeros" value={String(n)} defaultChecked />{n}</label>)}</div></fieldset>
              {motivoInput()}
            </FormOperacao>
          </Card>
        ))}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Coberturas vivas</h3>
          {!dados.coberturasDisponiveis && (
            <Card size="sm" className="p-4">
              <p className="flex items-start gap-2 text-sm text-muted-foreground"><WarningCircle className="mt-0.5 shrink-0" aria-hidden />A revogação sem digitação de id depende da view campanha_rematch_coberturas_coordenacao. Ela já existe no SQL, mas pode ainda não ter sido aplicada neste ambiente ou recarregada no cache do PostgREST durante a janela de deploy. Esta tela já segue o contrato combinado e lista as coberturas assim que a view responde.</p>
            </Card>
          )}
          {dados.coberturasDisponiveis && dados.coberturas.length === 0 && (
            <Card className="p-6 text-sm text-muted-foreground">Nenhuma cobertura viva nesta campanha.</Card>
          )}
          {dados.coberturas.map((g) => (
            <Card key={g.chave} size="sm" className="p-4">
              <h4 className="font-semibold">{g.duplaOrigemRotulo} para {g.duplaSucessoraRotulo}</h4>
              <p className="mt-1 text-sm text-muted-foreground">Passos {g.numeros.join(", ")} · aprovada por {g.aprovadoPorNome} em {dataCurta(g.aprovadoEm)}</p>
              <p className="mt-1 text-sm"><span className="font-medium">Motivo:</span> {g.motivo}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <FormOperacao titulo="Revogar cobertura" descricao={`Revoga os passos ${g.numeros.join(", ")} em uma única operação.`} submitLabel="Revogar" pending={pending === `revogar:${g.chave}`} onEnviar={async (f) => executar(`revogar:${g.chave}`, revogarCoberturaRematchCampanha({ coberturaIds: g.coberturaIds, motivo: String(f.get("motivo") ?? "") }), "Cobertura revogada.")}>
                  {motivoInput()}
                </FormOperacao>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
