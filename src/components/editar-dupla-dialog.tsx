"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PencilSimple } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { deleteDupla, updateDupla } from "@/lib/actions";
import type { Dupla, DuplaStatus } from "@/lib/types";
import { FormSurface } from "@/components/form-surface";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { TRILHA_LABEL, foraDoPrograma, podeSupervisionar, rotuloCronograma } from "@/lib/ciclo";
import {
  DESFECHOS,
  DESFECHO_LABEL,
  DESFECHO_MOTIVOS,
} from "@/lib/dupla-desfecho";
import type { AppRole, Cronograma, SituacaoMentorado } from "@/lib/types";

type Opt = {
  id: string;
  nome: string;
  nome_social?: string | null;
  role?: string | null;
  papeis?: AppRole[];
};
const NENHUM = "__nenhum";

/** Papéis efetivos com fallback no primário — embed `profile_papeis` vazio
 *  ou ausente cai no `role`. O papel de mentor pode existir SÓ em papeis
 *  (primário sup/coord): derivar a trilha do primário mandaria "dpp" no
 *  hidden e o server recusaria sem caminho de correção. */
const papeisDe = (m: Opt | null | undefined): AppRole[] =>
  m?.papeis?.length ? m.papeis : m?.role ? [m.role as AppRole] : [];

// sem items o trigger fechado mostra o value cru (UUID/enum). Rótulo do
// ENUM (o valor que o form grava), não a situação derivada — quem lê o
// desfecho pra separar Desistente × Encerrada é o SITUACAO_DUPLA_LABEL.
const STATUS_DUPLA: Record<string, string> = {
  ativa: "Ativa",
  pausada: "Pausada",
  concluida: "Concluída",
  encerrada: "Encerrada",
};

export function EditarDuplaDialog({
  dupla,
  trigger,
  open: openProp,
  onOpenChange: onOpenChangeProp,
}: {
  dupla: Dupla;
  /** null = controlled mode, no own trigger (a menu item owns the open
   *  state — same convention as RemanejarDuplaDialog). undefined = default
   *  "Editar" trigger. */
  trigger?: React.ReactElement | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openInt, setOpenInt] = useState(false);
  const open = openProp ?? openInt;
  const setOpen = onOpenChangeProp ?? setOpenInt;
  const [delOpen, setDelOpen] = useState(false);
  const [mentores, setMentores] = useState<Opt[]>([]);
  const [mentorados, setMentorados] = useState<Opt[]>([]);
  const [supervisores, setSupervisores] = useState<Opt[]>([]);
  // vagas por mentor E trilha (WP6b): o híbrido tem duas pools separadas
  const [emUso, setEmUso] = useState<Record<string, number>>({});
  const [capacidade, setCapacidade] = useState<
    Record<string, { dpp: number; esp: number }>
  >({});
  // mentorado ocupado POR TRILHA em outra dupla ativa/pausada — a de
  // especialista convive com a DPP do mesmo mentorado
  const [ocupacao, setOcupacao] = useState<Map<string, Set<string>>>(new Map());
  // carga de supervisão: quantas duplas ativas/pausadas cada supervisor já tem
  const [emSup, setEmSup] = useState<Record<string, number>>({});
  // cronogramas do select (0061) — o vínculo da dupla é o calendário oficial
  // que ela segue; mudar troca datas e semáforo
  const [cronogramas, setCronogramas] = useState<Cronograma[]>([]);
  // os Selects só montam com os items carregados — antes disso o trigger
  // exibiria o UUID cru do defaultValue
  const [pronto, setPronto] = useState(false);
  // fetch das opções com falha explícita — select vazio após erro não pode
  // parecer "ninguém cadastrado"
  const [falha, setFalha] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  // status escolhido agora — a nota de efeito (FR-3) reage à escolha, não ao valor salvo
  const [statusSel, setStatusSel] = useState<DuplaStatus>(dupla.status);
  // desfecho da dupla quando ela fecha (encerrada/concluída) — domínio em
  // src/lib/dupla-desfecho.ts. Prefill a partir da dupla atual.
  const [desfechoSel, setDesfechoSel] = useState<string>(dupla.desfecho ?? "");
  const [motivoSel, setMotivoSel] = useState<string>(dupla.desfecho_motivo ?? "");
  // mentor escolhido agora — supervisor/demanda reagem à trilha que ele impõe
  const [mentorSel, setMentorSel] = useState<string>(dupla.mentor.id);
  const [mentoradoSel, setMentoradoSel] = useState<string>(dupla.mentorado.id);
  // trilha escolhida (WP6b): só vale quando o mentor tem os dois papéis —
  // o default é manter a trilha atual da dupla, não o primário dele
  const [trilhaEsc, setTrilhaEsc] = useState<"dpp" | "especialista">(
    dupla.trilha === "especialista" ? "especialista" : "dpp"
  );
  const [pending, start] = useTransition();
  const router = useRouter();
  // estado fresco por abertura — edição abortada não pode vazar seleção pra
  // próxima vez. Ajuste durante o render na borda de subida do `open` (sem
  // frame de seleção velha): no modo controlado o item de menu abre de fora
  // e o Base UI não chama onOpenChange — a transição da prop é o evento
  // confiável (mesmo padrão do RemanejarDuplaDialog)
  const [abertoAntes, setAbertoAntes] = useState(open);
  if (open !== abertoAntes) {
    setAbertoAntes(open);
    if (open) {
      setStatusSel(dupla.status);
      setMentorSel(dupla.mentor.id);
      setMentoradoSel(dupla.mentorado.id);
      setDesfechoSel(dupla.desfecho ?? "");
      setMotivoSel(dupla.desfecho_motivo ?? "");
      setTrilhaEsc(dupla.trilha === "especialista" ? "especialista" : "dpp");
      setFalha(false);
    }
  }
  // 1ª carga com skeleton; refetch de reabertura usa o cache — falha ali vira
  // toast, não bloqueio (as opções já carregadas continuam valendo)
  const carregou = useRef(false);

  useEffect(() => {
    if (!open) return;
    let cancelado = false;
    (async () => {
      try {
        // sob demanda: o cliente só desce quando alguém abre o diálogo
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        const [perfis, ments, ds, mps, crons] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, nome, nome_social, role, profile_papeis(papel)")
            .in("role", ["mentor_dpp", "mentor_especialista", "supervisor", "coordenacao"])
            .eq("ativo", true)
            .order("nome"),
          supabase
            .from("mentorados")
            .select("id, nome, nome_social, situacao")
            .order("nome"),
          // sem filtro de status: a ocupação filtra em JS. A própria dupla
          // sai pelo .neq — senão o mentor atual apareceria lotado por ela
          supabase
            .from("duplas")
            .select("mentor_id, mentorado_id, supervisor_id, trilha, status")
            .neq("id", dupla.id),
          supabase
            .from("mentor_profiles")
            .select("profile_id, tipo, capacidade, capacidade_especialista"),
          supabase.from("cronogramas").select("*").order("turma").order("nome"),
        ]);
        const erro = [perfis, ments, ds, mps, crons].find((r) => r.error)?.error;
        if (erro) throw erro;
        if (cancelado) return;
        const lista = ((perfis.data ?? []) as (Opt & {
          profile_papeis?: { papel: AppRole }[];
        })[]).map((p) => ({
          ...p,
          papeis: (p.profile_papeis ?? []).map((r) => r.papel),
        }));
        // idem nova-dupla: coordenação veio no fetch só como supervisora
        // possível — mentor é quem TEM o papel (WP6b), nunca a equipe.
        // papeisDe une o primário ao embed: embed vazio (RLS/linha
        // faltando) não tira o mentor DPP puro da lista, e o papel
        // só-secundário entra
        const ms: Opt[] = lista.filter((p) => {
          const pp = papeisDe(p);
          return pp.includes("mentor_dpp") || pp.includes("mentor_especialista");
        });
        const ss: Opt[] = lista.filter((p) => podeSupervisionar(p.role));
        if (!ms.some((m) => m.id === dupla.mentor.id)) {
          // o "(atual)" ficou de fora do fetch (inativo ou primário fora
          // dos 4) e chega sem profile_papeis — declara o papel que a
          // TRILHA da dupla exige: sem ele uma dupla ESP de mentor
          // DPP-primário caía no primário e migrava pra DPP no submit
          // (e o inverso, uma DPP de mentor esp-primário)
          const papelDaTrilha: AppRole =
            dupla.trilha === "especialista"
              ? "mentor_especialista"
              : "mentor_dpp";
          ms.unshift({
            id: dupla.mentor.id,
            nome: `${dupla.mentor.nome_social ?? dupla.mentor.nome} (atual)`,
            role: dupla.mentor.role,
            papeis: dupla.mentor.role
              ? [...new Set<AppRole>([papelDaTrilha, dupla.mentor.role])]
              : [papelDaTrilha],
          });
        }
        const sup0 = dupla.supervisor;
        if (sup0 && !ss.some((s) => s.id === sup0.id)) {
          ss.unshift({
            id: sup0.id,
            nome: `${sup0.nome_social ?? sup0.nome} (atual)`,
          });
        }
        setMentores(ms);
        setSupervisores(ss);
        // fora do programa (0077) não é opção de remanejo — exceto o
        // mentorado atual da dupla, que precisa seguir selecionável
        const mts = ((ments.data ?? []) as (Opt & {
          situacao?: SituacaoMentorado | null;
        })[]).filter(
          (m) => m.id === dupla.mentorado.id || !foraDoPrograma(m)
        );
        if (!mts.some((m) => m.id === dupla.mentorado.id)) {
          mts.push({
            id: dupla.mentorado.id,
            nome: dupla.mentorado.nome_social ?? dupla.mentorado.nome,
          });
        }
        setMentorados(mts);
        const contagem: Record<string, number> = {};
        const ocup = new Map<string, Set<string>>();
        const sup: Record<string, number> = {};
        for (const d of (ds.data ?? []).filter((x) =>
          x.status === "ativa" || x.status === "pausada"
        )) {
          const chave = `${d.mentor_id}:${d.trilha ?? "dpp"}`;
          contagem[chave] = (contagem[chave] ?? 0) + 1;
          const trilhas = ocup.get(d.mentorado_id) ?? new Set<string>();
          trilhas.add(d.trilha ?? "dpp");
          ocup.set(d.mentorado_id, trilhas);
          if (d.supervisor_id) sup[d.supervisor_id] = (sup[d.supervisor_id] ?? 0) + 1;
        }
        // a query excluiu a própria dupla, mas ela conta na carga do
        // supervisor atual — só quando ocupa vaga (ativa/pausada)
        if (
          dupla.supervisor &&
          (dupla.status === "ativa" || dupla.status === "pausada")
        ) {
          sup[dupla.supervisor.id] = (sup[dupla.supervisor.id] ?? 0) + 1;
        }
        setEmUso(contagem);
        setOcupacao(ocup);
        setEmSup(sup);
        const porMentor: Record<string, { dpp: number; esp: number }> = {};
        for (const mp of mps.data ?? []) {
          // pools separadas por trilha (0073/WP6b) — o híbrido tem as duas
          porMentor[mp.profile_id] = {
            dpp: mp.capacidade ?? 1,
            esp: mp.capacidade_especialista ?? 1,
          };
        }
        setCapacidade(porMentor);
        setCronogramas((crons.data ?? []) as Cronograma[]);
        carregou.current = true;
        setPronto(true);
      } catch {
        if (cancelado) return;
        if (carregou.current) {
          toast.error(
            "Não foi possível atualizar as opções. As carregadas antes continuam valendo."
          );
        } else {
          setFalha(true);
        }
      }
    })();
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch por abertura/retry; dupla é prop estável por montagem
  }, [open, tentativa]);

  // trilha exibida = a escolhida agora — mentor com os dois papéis decide
  // explícito (default: manter a da dupla); com um só, nasce do papel dele.
  // Trocar de trilha migra a dupla — o server barra quando já há encontros.
  const mentorSelObj = mentores.find((m) => m.id === mentorSel);
  const papeisSel = papeisDe(mentorSelObj);
  const ehHibrido =
    papeisSel.includes("mentor_dpp") && papeisSel.includes("mentor_especialista");
  const trilhaSel: "dpp" | "especialista" = ehHibrido
    ? trilhaEsc
    : mentorSelObj
      ? papeisSel.includes("mentor_especialista")
        ? "especialista"
        : "dpp"
      : dupla.trilha === "especialista"
        ? "especialista"
        : "dpp";
  const ehEsp = trilhaSel === "especialista";
  const temEncontros = dupla.encontros.length > 0;
  // com encontros criados a trilha é imutável — quem não serve a trilha
  // atual some da seleção; o híbrido serve as duas, nunca bloqueia
  const trilhaBloqueada = (m: Opt) => {
    if (!temEncontros) return false;
    const papeis = papeisDe(m);
    if (papeis.includes("mentor_dpp") && papeis.includes("mentor_especialista")) {
      return false;
    }
    return (papeis.includes("mentor_especialista") ? "especialista" : "dpp") !== dupla.trilha;
  };
  /** Sufixo de papel efetivo no item do mentor — híbrido e "só
   *  especialista" (inclusive papel secundário com primário sup/coord)
   *  ganham o rótulo; o primário sozinho esconderia os dois casos. */
  const sufixoPapel = (m: Opt) => {
    const papeis = papeisDe(m);
    if (papeis.includes("mentor_dpp") && papeis.includes("mentor_especialista")) {
      return " · DPP e especialista";
    }
    return papeis.includes("mentor_especialista") ? " · especialista" : "";
  };
  const ocupadoEm = (id: string) => {
    if (id === dupla.mentorado.id) return null;
    const trilhas = ocupacao.get(id);
    return trilhas?.has(trilhaSel) ? trilhaSel : null;
  };
  const rotuloOcupado = (id: string) => {
    if (id === dupla.mentorado.id) return null;
    const trilhas = ocupacao.get(id);
    if (!trilhas) return null;
    const lista = [...trilhas].map((t) => (t === "especialista" ? "especialista" : "DPP"));
    return `em dupla ${lista.join(" e ")}`;
  };

  // selects longos (>7): relevância antes de alfabética — quem pode ser
  // escolhido aparece primeiro, disabled afunda, nome (pt-BR) só desempata
  // vagas usadas/teto na trilha que está selecionada agora
  const usoTrilha = (id: string) => emUso[`${id}:${trilhaSel}`] ?? 0;
  const capTrilha = (id: string) =>
    (trilhaSel === "especialista" ? capacidade[id]?.esp : capacidade[id]?.dpp) ?? 1;
  const mentoresOrd = [...mentores].sort(
    (a, b) =>
      Number(trilhaBloqueada(a)) - Number(trilhaBloqueada(b)) ||
      (capTrilha(b.id) - usoTrilha(b.id)) -
        (capTrilha(a.id) - usoTrilha(a.id)) ||
      a.nome.localeCompare(b.nome, "pt-BR")
  );
  const mentoradosOrd = [...mentorados].sort((a, b) => {
    const ocA = ocupadoEm(a.id) != null ? 1 : 0;
    const ocB = ocupadoEm(b.id) != null ? 1 : 0;
    return ocA - ocB || a.nome.localeCompare(b.nome, "pt-BR");
  });
  // supervisor com menos duplas primeiro — distribui a carga de acompanhamento
  const supervisoresOrd = [...supervisores].sort(
    (a, b) => (emSup[a.id] ?? 0) - (emSup[b.id] ?? 0) || a.nome.localeCompare(b.nome, "pt-BR")
  );

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (fd.get("supervisor_id") === NENHUM) fd.set("supervisor_id", "");
    if (fd.get("cronograma_id") === NENHUM) fd.set("cronograma_id", "");
    // especialista não tem cronograma — manda vazio explícito (o server
    // força null de qualquer jeito)
    if (ehEsp) fd.set("cronograma_id", "");
    start(async () => {
      try {
        const res = await updateDupla(dupla.id, fd);
        if (res?.error) toast.error(res.error);
        else {
          // toast nomeia a dupla — resolve pelos ids escolhidos (podem ter mudado)
          const mid = String(fd.get("mentor_id") ?? "");
          const did = String(fd.get("mentorado_id") ?? "");
          const mentorNome =
            mid === dupla.mentor.id
              ? (dupla.mentor.nome_social ?? dupla.mentor.nome)
              : (() => {
                  const m = mentores.find((m) => m.id === mid);
                  return m ? (m.nome_social ?? m.nome) : undefined;
                })();
          const mentoradoNome =
            did === dupla.mentorado.id
              ? (dupla.mentorado.nome_social ?? dupla.mentorado.nome)
              : (() => {
                  const m = mentorados.find((m) => m.id === did);
                  return m ? (m.nome_social ?? m.nome) : undefined;
                })();
          toast.success(
            mentorNome && mentoradoNome
              ? `Dupla atualizada: ${mentorNome} e ${mentoradoNome}.`
              : "Dupla atualizada."
          );
          setOpen(false);
          router.refresh();
        }
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  const registrosCount = dupla.encontros.filter((e) => e.registro).length;

  return (
    <>
      {/* o reset por abertura é o ajuste no render acima — aqui só flui o
          pedido de mudança do Base UI (fechar por Esc/backdrop/trigger) */}
      <FormSurface
        open={open}
        onOpenChange={setOpen}
        trigger={
          trigger === null
            ? undefined
            : (trigger ?? (
                <Button variant="outline" size="sm">
                  <PencilSimple size={15} /> Editar
                </Button>
              ))
        }
        titulo="Editar dupla"
        size="xl"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              className="text-destructive sm:me-auto"
              onClick={() => { setOpen(false); setDelOpen(true); }}
            >
              Excluir dupla
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="editar-dupla-form"
              disabled={pending || !pronto}
            >
              {pending
                ? "Salvando…"
                : statusSel === "encerrada" && dupla.status !== "encerrada"
                  ? "Encerrar dupla"
                  : "Salvar"}
            </Button>
          </>
        }
      >
        <form id="editar-dupla-form" onSubmit={submit} className="space-y-4">
            {falha && !pronto ? (
              // fetch das opções falhou — erro honesto com retry em vez de
              // selects vazios fingindo "ninguém cadastrado"
              <div
                role="alert"
                className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/5 px-3.5 py-3 text-sm"
              >
                <p className="font-medium">Não foi possível carregar as opções.</p>
                <p className="mt-0.5 text-muted-foreground">
                  Confira a conexão e{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setFalha(false);
                      setTentativa((t) => t + 1);
                    }}
                    className="rounded-sm font-medium text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    tente de novo
                  </button>
                  .
                </p>
              </div>
            ) : !pronto ? (
              <div className="space-y-4" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <div key={i} className="space-y-2">
                    <div className="h-4 w-20 animate-pulse rounded bg-muted" />
                    <div className="h-9 animate-pulse rounded-lg bg-muted" />
                  </div>
                ))}
                <div className="h-9 animate-pulse rounded-lg bg-muted" />
              </div>
            ) : (
            <>
            <div className="space-y-2">
              <Label id="edit-trilha-label">Tipo de mentoria</Label>
              {/* WP6b: mentor com os dois papéis não deixa a trilha ser
                  adivinhada — a coordenação escolhe. Com encontros criados a
                  trilha é imutável (numeração não migra entre calendários) */}
              {ehHibrido && !temEncontros ? (
                <Select
                  name="trilha"
                  value={trilhaEsc}
                  items={{
                    dpp: TRILHA_LABEL.dpp,
                    especialista: TRILHA_LABEL.especialista,
                  }}
                  onValueChange={(v) =>
                    setTrilhaEsc(v === "especialista" ? "especialista" : "dpp")
                  }
                >
                  <SelectTrigger id="edit-trilha-select" aria-labelledby="edit-trilha-label edit-trilha-select">
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dpp">{TRILHA_LABEL.dpp}</SelectItem>
                    <SelectItem value="especialista">{TRILHA_LABEL.especialista}</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <>
                  <input type="hidden" name="trilha" value={trilhaSel} />
                  <p className="flex h-11 items-center rounded-lg bg-muted/40 px-2.5 text-sm md:h-8">
                    {TRILHA_LABEL[trilhaSel]}
                  </p>
                </>
              )}
              <p className="text-xs text-muted-foreground">
                {ehHibrido && !temEncontros
                  ? "O mentor atua nas duas trilhas: escolha de qual será essa dupla."
                  : `Definido pelo papel do mentor${
                      temEncontros
                        ? ". Não muda mais, a dupla já tem encontros."
                        : ". Trocar o mentor por outro papel muda o tipo."
                    }`}
              </p>
            </div>
            {/* cronograma só existe na trilha DPP — a especialista não tem
                calendário oficial (o server força null nela, independente
                do que chegar) */}
            {!ehEsp ? (
              <div className="space-y-2">
                <Label id="edit-cronograma-label">Cronograma</Label>
                <Select
                  name="cronograma_id"
                  defaultValue={dupla.cronograma_id ?? NENHUM}
                  items={{
                    [NENHUM]: "Sem vínculo",
                    ...Object.fromEntries(
                      cronogramas.map((c) => [c.id, rotuloCronograma(c)])
                    ),
                  }}
                >
                  <SelectTrigger id="edit-cronograma-select" aria-labelledby="edit-cronograma-label edit-cronograma-select">
                    <SelectValue placeholder="Selecione o cronograma" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NENHUM}>Sem vínculo</SelectItem>
                    {cronogramas.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {rotuloCronograma(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {/* ativa/pausada sem vínculo não pode ficar assim — o server
                    resolve pro vigente ou recusa com erro claro; a nota avisa */}
                {!dupla.cronograma_id &&
                  (dupla.status === "ativa" || dupla.status === "pausada") && (
                    <p className="text-xs text-[var(--danger-text)]">
                      Dupla ativa sem cronograma: escolha um pra destravar
                      agenda e acompanhamento.
                    </p>
                  )}
              </div>
            ) : (
              <div className="space-y-2">
                <Label id="edit-cronograma-label">Cronograma</Label>
                <p className="flex h-11 items-center rounded-lg bg-muted/40 px-2.5 text-sm text-muted-foreground md:h-8">
                  Não se aplica à mentoria especializada
                </p>
              </div>
            )}
            <div className="space-y-2">
              <Label id="edit-mentor-label">Mentor</Label>
              <Select
                name="mentor_id"
                required
                defaultValue={dupla.mentor.id}
                items={Object.fromEntries(mentoresOrd.map((m) => [
                  m.id,
                  `${m.nome_social ?? m.nome} · ${usoTrilha(m.id)}/${capTrilha(m.id)}${sufixoPapel(m)}`,
                ]))}
                onValueChange={(v) => {
                  const id = v ?? dupla.mentor.id;
                  setMentorSel(id);
                  // troca pra híbrido: o Select de trilha aparece e o
                  // default volta a ser a trilha da própria dupla — nem a
                  // última escolha nem o primário dele (com um papel só
                  // trilhaEsc nem entra: trilhaSel deriva do papel efetivo)
                  const papeisNovo = papeisDe(
                    mentores.find((m) => m.id === id)
                  );
                  if (
                    papeisNovo.includes("mentor_dpp") &&
                    papeisNovo.includes("mentor_especialista")
                  ) {
                    setTrilhaEsc(
                      dupla.trilha === "especialista" ? "especialista" : "dpp"
                    );
                  }
                }}
              >
                <SelectTrigger id="edit-mentor-select" aria-labelledby="edit-mentor-label edit-mentor-select">
                  <SelectValue placeholder="Selecione o mentor" />
                </SelectTrigger>
                <SelectContent>
                  {mentoresOrd.map((m) => {
                    const usadas = usoTrilha(m.id);
                    const total = capTrilha(m.id);
                    return (
                      <SelectItem
                        key={m.id}
                        value={m.id}
                        disabled={(m.id !== dupla.mentor.id && usadas >= total) || trilhaBloqueada(m)}
                      >
                        {m.nome_social ?? m.nome} · {usadas}/{total}
                        {sufixoPapel(m)}
                        {trilhaBloqueada(m) ? " · outro tipo" : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label id="edit-mentorado-label">Mentorado</Label>
              <Select
                name="mentorado_id"
                required
                defaultValue={dupla.mentorado.id}
                onValueChange={(v) => setMentoradoSel(v ?? dupla.mentorado.id)}
                items={Object.fromEntries(mentoradosOrd.map((m) => [
                  m.id,
                  rotuloOcupado(m.id)
                    ? `${m.nome_social ?? m.nome} (${rotuloOcupado(m.id)})`
                    : (m.nome_social ?? m.nome),
                ]))}
              >
                <SelectTrigger id="edit-mentorado-select" aria-labelledby="edit-mentorado-label edit-mentorado-select">
                  <SelectValue placeholder="Selecione o mentorado" />
                </SelectTrigger>
                <SelectContent>
                  {mentoradosOrd.map((m) => {
                    // o da própria dupla nunca aparece ocupado (a query já a
                    // exclui; o guarda-chuva cobre dados inconsistentes)
                    const ocupado = ocupadoEm(m.id) != null;
                    return (
                      <SelectItem key={m.id} value={m.id} disabled={ocupado}>
                        {rotuloOcupado(m.id)
                          ? `${m.nome_social ?? m.nome} (${rotuloOcupado(m.id)})`
                          : (m.nome_social ?? m.nome)}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            {(mentorSel !== dupla.mentor.id ||
              mentoradoSel !== dupla.mentorado.id) && (
              // updateDupla mantém a mesma dupla: o histórico acompanha quem entra
              <p
                role="status"
                className="rounded-lg border border-[var(--warn)]/40 bg-[var(--warn)]/5 px-3.5 py-3 text-sm"
              >
                {mentoradoSel !== dupla.mentorado.id
                  ? `Quem entra passa a ver os encontros, as avaliações e o plano de ${dupla.mentorado.nome_social ?? dupla.mentorado.nome}. Se isso não pode acontecer, encerre esta dupla e forme uma nova.`
                  : "Encontros e registros continuam nesta dupla e passam a aparecer para quem entra."}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* supervisor só existe na trilha DPP — especialista segue sem */}
              {!ehEsp ? (
                <div className="space-y-2">
                  <Label id="edit-supervisor-label">Auxiliar executivo</Label>
                  <Select
                    name="supervisor_id"
                    defaultValue={dupla.supervisor?.id ?? NENHUM}
                    items={{ [NENHUM]: "Nenhum", ...Object.fromEntries(supervisoresOrd.map((s) => [s.id, s.nome_social ?? s.nome])) }}
                  >
                    <SelectTrigger id="edit-supervisor-select" aria-labelledby="edit-supervisor-label edit-supervisor-select">
                      <SelectValue placeholder="Selecione o auxiliar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NENHUM}>Nenhum</SelectItem>
                      {supervisoresOrd.map((s) => (
                        <SelectItem key={s.id} value={s.id}>{s.nome_social ?? s.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label id="edit-supervisor-label">Auxiliar executivo</Label>
                  <p className="flex h-11 items-center rounded-lg bg-muted/40 px-2.5 text-sm text-muted-foreground md:h-8">
                    Não se aplica à mentoria especializada
                  </p>
                </div>
              )}
              <div className="space-y-2">
                <Label id="edit-status-label">Status</Label>
                <Select
                  name="status"
                  defaultValue={dupla.status}
                  items={STATUS_DUPLA}
                  onValueChange={(v) => setStatusSel(v ?? dupla.status)}
                >
                  <SelectTrigger id="edit-status-select" aria-labelledby="edit-status-label edit-status-select">
                    <SelectValue placeholder="Selecione o status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativa">Ativa</SelectItem>
                    <SelectItem value="pausada">Pausada</SelectItem>
                    {/* concluída existe no enum (0037) mas não é escolha aqui:
                        a jornada conclui pelo rito da seção Encerramento —
                        o item só renderiza pra mostrar o estado atual */}
                    {dupla.status === "concluida" && (
                      <SelectItem value="concluida" disabled>
                        Concluída
                      </SelectItem>
                    )}
                    {/* trilha de especialista fecha pelo rito próprio
                        (EncerrarTrilhaDialog → RPC: motivo + devolutiva +
                        link da avaliação geral, 0104) — aqui só mostra o
                        estado atual, não oferece o bypass */}
                    {trilhaEsc === "especialista" ? (
                      dupla.status === "encerrada" && (
                        <SelectItem value="encerrada" disabled>
                          Encerrada
                        </SelectItem>
                      )
                    ) : (
                      <SelectItem value="encerrada">Encerrada</SelectItem>
                    )}
                  </SelectContent>
                </Select>
                {/* alto impacto mas reversível: declara o efeito antes de salvar */}
                {statusSel === "pausada" && (
                  <p className="text-xs text-muted-foreground">
                    Sai do acompanhamento até voltar para Ativa. Pedidos de
                    apoio continuam visíveis.
                  </p>
                )}
                {statusSel === "concluida" && (
                  <p className="text-xs text-muted-foreground">
                    A conclusão é registrada na seção Encerramento, com
                    checklist e resumo da jornada.
                  </p>
                )}
                {statusSel === "encerrada" && (
                  <p className="text-xs text-muted-foreground">
                    Sai do acompanhamento, inclusive pedidos de apoio. Mentor, jovem
                    e auxiliar são avisados. O histórico fica e dá para reabrir.
                  </p>
                )}
              </div>
            </div>
            {(statusSel === "encerrada" || statusSel === "concluida") && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label id="edit-desfecho-label">Como terminou</Label>
                  <Select
                    name="desfecho"
                    required
                    value={desfechoSel}
                    items={Object.fromEntries(
                      DESFECHOS.map((d) => [d, DESFECHO_LABEL[d]])
                    )}
                    onValueChange={(v) => {
                      const val = (v ?? "") as string;
                      setDesfechoSel(val);
                      setMotivoSel("");
                    }}
                  >
                    <SelectTrigger
                      id="edit-desfecho-select"
                      aria-labelledby="edit-desfecho-label edit-desfecho-select"
                    >
                      <SelectValue placeholder="Escolha como terminou" />
                    </SelectTrigger>
                    <SelectContent>
                      {DESFECHOS.map((d) => (
                        <SelectItem key={d} value={d}>
                          {DESFECHO_LABEL[d]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {desfechoSel && desfechoSel !== "concluida" && (
                  <div className="space-y-2">
                    {(DESFECHO_MOTIVOS[
                      desfechoSel as keyof typeof DESFECHO_MOTIVOS
                    ] ?? []).length > 0 ? (
                      <>
                        <Label id="edit-desfecho-motivo-label">Motivo</Label>
                        <Select
                          key={desfechoSel}
                          name="desfecho_motivo"
                          required
                          value={motivoSel}
                          items={Object.fromEntries(
                            (
                              DESFECHO_MOTIVOS[
                                desfechoSel as keyof typeof DESFECHO_MOTIVOS
                              ] ?? []
                            ).map((m) => [m, m])
                          )}
                          onValueChange={(v) => setMotivoSel(v ?? "")}
                        >
                          <SelectTrigger
                            id="edit-desfecho-motivo-select"
                            aria-labelledby="edit-desfecho-motivo-label edit-desfecho-motivo-select"
                          >
                            <SelectValue placeholder="Selecione o motivo" />
                          </SelectTrigger>
                          <SelectContent>
                            {(
                              DESFECHO_MOTIVOS[
                                desfechoSel as keyof typeof DESFECHO_MOTIVOS
                              ] ?? []
                            ).map((m) => (
                              <SelectItem key={m} value={m}>
                                {m}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </>
                    ) : (
                      // desfecho sem vocabulário ('outro'): o motivo é
                      // texto livre OBRIGATÓRIO no mesmo campo — antes a
                      // Observação assumia o papel e o motivo saía vazio.
                      // `key` re-inicializa ao trocar de desfecho; o
                      // prefill só vale quando o desfecho salvo é o mesmo
                      // ('legado' é o sentinela do backfill 0140, não motivo)
                      <>
                        <Label htmlFor="edit-desfecho-motivo-input">
                          Motivo
                        </Label>
                        <Input
                          key={desfechoSel}
                          id="edit-desfecho-motivo-input"
                          name="desfecho_motivo"
                          required
                          maxLength={300}
                          placeholder="Descreva o motivo"
                          defaultValue={
                            desfechoSel === (dupla.desfecho ?? "") &&
                            dupla.desfecho_motivo !== "legado"
                              ? (dupla.desfecho_motivo ?? "")
                              : ""
                          }
                        />
                      </>
                    )}
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="edit-desfecho-obs">Observação</Label>
                  <Textarea
                    id="edit-desfecho-obs"
                    name="desfecho_obs"
                    rows={3}
                    defaultValue={dupla.desfecho_obs ?? ""}
                    placeholder="Observações (opcional)"
                  />
                </div>
              </div>
            )}
            {ehEsp && (
              <div className="space-y-2">
                <Label htmlFor="edit-demanda">Contexto</Label>
                <Textarea
                  id="edit-demanda"
                  name="demanda"
                  rows={3}
                  defaultValue={dupla.demanda ?? ""}
                  placeholder="Por que essa mentoria existe: o que o mentorado precisa trabalhar com o especialista"
                />
                <p className="text-xs text-muted-foreground">
                  O contexto aparece na ficha da dupla pro especialista.
                </p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="inicio">Início da mentoria</Label>
              <Input id="inicio" name="iniciada_em" type="date" defaultValue={dupla.iniciada_em ?? ""} />
              <p className="text-xs text-muted-foreground">
                Em branco, mantém a data atual.
              </p>
            </div>
            </>
            )}
        </form>
      </FormSurface>

      <ConfirmDeleteButton
        open={delOpen}
        onOpenChange={setDelOpen}
        titulo="Excluir dupla?"
        acao="Excluir dupla"
        descricao={`Apaga a dupla ${dupla.mentor.nome_social ?? dupla.mentor.nome} e ${dupla.mentorado.nome_social ?? dupla.mentorado.nome} com ${dupla.encontros.length} ${dupla.encontros.length === 1 ? "encontro" : "encontros"} e ${registrosCount} ${registrosCount === 1 ? "registro" : "registros"}. Não dá para desfazer. Se já houver encerramento, pedido de especialista ou link de formulário, a exclusão é recusada.`}
        sucesso={`Dupla ${dupla.mentor.nome_social ?? dupla.mentor.nome} e ${dupla.mentorado.nome_social ?? dupla.mentorado.nome} excluída.`}
        onConfirm={async () => {
          const res = await deleteDupla(dupla.id);
          if (res?.ok) router.push("/duplas");
          return res;
        }}
      />
    </>
  );
}
