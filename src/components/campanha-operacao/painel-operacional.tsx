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
  contestacaoPendente,
  estadoConquista,
  rotuloKit,
  rotuloStatusEntrega,
  type PainelOperacionalVM,
  type ParticipanteOperacionalVM,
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

  function participanteDaRegularizacao(profileId: string) {
    return dados.participantes.find((p) => p.profileId === profileId);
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
        <div><h2 id="revisoes-operacao" className="text-lg font-semibold">Regularizações e contestações</h2><p className="text-sm text-muted-foreground">Textos restritos à coordenação, com prazo de revisão de 72h.</p></div>
        {dados.regularizacoes.map((r) => {
          const p = participanteDaRegularizacao(r.participanteId);
          const pendente = p ? contestacaoPendente(p) : false;
          return (
            <Card key={r.id} size="sm" className="p-4">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{r.participanteNome}</h3><Badge variant="outline">{r.duplaRotulo}</Badge>{r.anuladaEm ? <Badge variant="destructive">Anulada</Badge> : <Badge variant="secondary">Viva</Badge>}</div>
              <p className="mt-1 text-sm text-muted-foreground">Passos {r.numeros.join(", ")} · enviada em {dataCurta(r.criadoEm)} · revisão até {dataCurta(r.prazo72hEm)}</p>
              {r.resumo && <p className="mt-2 text-sm"><span className="font-medium">Resumo:</span> {r.resumo}</p>}
              {r.combinado && <p className="mt-1 text-sm"><span className="font-medium">Combinado:</span> {r.combinado}</p>}
              {!r.anuladaEm && p && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <FormOperacao titulo="Contestar regularização" submitLabel="Contestar" pending={pending === `contestar:${r.id}`} onEnviar={async (f) => executar(`contestar:${r.id}`, contestarRegularizacaoKit({ campanhaId, profileId: r.participanteId, motivo: String(f.get("motivo") ?? "") }), "Contestação registrada.")}>{motivoInput()}</FormOperacao>
                  {pendente && <FormOperacao titulo="Rejeitar contestação" submitLabel="Rejeitar" pending={pending === `rejeitar:${r.id}`} onEnviar={async (f) => executar(`rejeitar:${r.id}`, rejeitarContestacaoKit({ campanhaId, profileId: r.participanteId, motivo: String(f.get("motivo") ?? "") }), "Contestação rejeitada.")}>{motivoInput()}</FormOperacao>}
                  <FormOperacao titulo="Anular regularização" submitLabel="Anular" pending={pending === `anular:${r.id}`} onEnviar={async (f) => executar(`anular:${r.id}`, anularRegularizacaoCampanha({ campanhaId, regularizacaoId: r.id, motivo: String(f.get("motivo") ?? "") }), "Regularização anulada.")}>{motivoInput()}</FormOperacao>
                </div>
              )}
            </Card>
          );
        })}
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
        <Card size="sm" className="p-4">
          <h3 className="font-semibold">Revogar cobertura existente</h3>
          <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground"><WarningCircle className="mt-0.5 shrink-0" aria-hidden />A leitura de coberturas aprovadas não tem view de coordenação na migration atual. Informe o id auditado da cobertura.</p>
          <FormOperacao titulo="Revogar cobertura" submitLabel="Revogar" pending={pending === "revogar-rematch"} onEnviar={async (f) => executar("revogar-rematch", revogarCoberturaRematchCampanha({ coberturaId: String(f.get("coberturaId") ?? ""), motivo: String(f.get("motivo") ?? "") }), "Cobertura revogada.")}>
            <Input name="coberturaId" required placeholder="Id da cobertura" aria-label="Id da cobertura" />
            {motivoInput()}
          </FormOperacao>
        </Card>
      </section>
    </div>
  );
}
