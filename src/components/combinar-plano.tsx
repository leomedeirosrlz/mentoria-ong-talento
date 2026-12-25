"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  Check,
  Handshake,
  SpinnerGap,
  SunHorizon,
  Warning,
} from "@phosphor-icons/react";
import {
  combinarPlano,
  salvarDisponibilidadePlano,
  simularPlano,
  type DecisaoRecesso,
  type SimulacaoPlano,
} from "@/lib/actions-plano";
import { disponibilidadesDaDupla } from "@/lib/actions";
import {
  escopoDaProposta,
  estadoArestaFusao,
  fusaoDeArestas,
  fusaoPedeAvisoPratica,
  rotuloRitmo,
} from "@/lib/plano-em-dia";
import { toDateStr } from "@/lib/ciclo";
import { montarDocCombinado } from "@/lib/plano-roteiros";
import { DocBlocos } from "@/components/material-documento";
import { diaCurto, listaEncontros } from "@/lib/plano-combinado";
import { toast } from "@/lib/toast";
import type { LadoPlano } from "@/lib/plano-servico";
import type { Disponibilidade, DuplaPlanoEscopo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CampoDisponibilidade } from "@/components/campos-pessoais";
import { Button } from "@/components/ui/button";
import { CheckboxLinha } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Etapa, FadeTroca, useTrocaDeEtapa } from "@/components/ui/etapa";
import { useDesktop } from "@/lib/use-desktop";

// "Combinar o plano" (518): a superfície que leva a dupla a UM gesto de
// proposta — uma pergunta por tela (ritmo livre, recesso, grade) e a
// projeção reage a cada resposta (simularPlano, sem gravar). Nada é
// commit antes do "Combinar" final: as respostas viajam juntas pra
// combinarPlano, que declara os recessos e propõe na mesma chamada.
// Proposta de lado da dupla já nasce valendo; a da equipe espera um
// aceite. A decisão de recesso é só da dupla — staff vê o estado e
// propõe mesmo assim: a proposta carrega a suposição (pausa, o padrão
// do calendário, a menos que a dupla já tenha decidido seguir) e ela
// confirma ou troca no aceite. Nada é escrito em nome da dupla na
// proposta — a RPC valida a suposição no escopo.

type PassoId = "ritmo" | "recesso" | "grade" | "sessao" | "confirmar";
type Sim = Extract<SimulacaoPlano, { ok: true }>;
type RecessoSim = Sim["recessos"][number];

/** Pílula-rádio da superfície (518): input nativo sr-only pra leitor de
 *  tela e teclado (setas navegam o grupo de graça), label estilizada com
 *  alvo >=44px. `has-checked`/`has-focus-visible` vestem o estado —
 *  status nunca por cor só: o texto da pílula já é a opção inteira. */
function OpcaoPilula({
  nome,
  valor,
  marcado,
  onChange,
  sugerido = false,
  children,
}: {
  nome: string;
  valor: string;
  marcado: boolean;
  onChange: () => void;
  sugerido?: boolean;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-center text-sm font-medium transition-colors",
        "border-border bg-card hover:bg-muted",
        "has-checked:border-foreground has-checked:bg-foreground has-checked:text-background",
        "has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
      )}
    >
      <input
        type="radio"
        name={nome}
        value={valor}
        checked={marcado}
        onChange={onChange}
        className="sr-only"
      />
      {children}
      {sugerido && <span className="text-xs font-normal opacity-75">sugerido</span>}
    </label>
  );
}

export function CombinarPlano({
  duplaId,
  aberto,
  onAberto,
  defaultOpen = false,
  lado: ladoInicial,
  rotulo = "Combinar o plano",
  variante = "default",
  onDone,
}: {
  duplaId: string;
  /** controlado: o pai abre/fecha (o gatilho interno some) */
  aberto?: boolean;
  onAberto?: (o: boolean) => void;
  /** abre já na montagem — o card pode apontar direto pra superfície */
  defaultOpen?: boolean;
  /** pista pro texto antes da primeira simulação; a resposta do banco
   *  decide de verdade */
  lado?: LadoPlano;
  rotulo?: string;
  variante?: "default" | "outline";
  onDone?: () => void;
}) {
  const router = useRouter();
  const controlado = aberto != null;
  const [interno, setInterno] = useState(defaultOpen);
  const open = controlado ? aberto : interno;
  const setOpen = (o: boolean) => {
    if (!controlado) setInterno(o);
    onAberto?.(o);
  };

  const desktop = useDesktop();

  const [sim, setSim] = useState<Sim | null>(null);
  const [erroSim, setErroSim] = useState<string | null>(null);
  const [simulando, iniciarSim] = useTransition();
  const [enviando, iniciarEnvio] = useTransition();
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  // a resposta mais nova sempre ganha: respostas em sequência não
  // competem entre si
  const chamada = useRef(0);
  const deb = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [ritmoSel, setRitmoSel] = useState<number | "outro" | null>(null);
  const [outroTxt, setOutroTxt] = useState("");
  const [sugestaoRitmo, setSugestaoRitmo] = useState<number | null>(null);
  const [decisoes, setDecisoes] = useState<Record<string, boolean>>({});
  const [semGrade, setSemGrade] = useState<boolean | null>(null);
  const [gradeNova, setGradeNova] = useState<Disponibilidade | null>(null);
  const [gradeSalva, setGradeSalva] = useState(false);
  const [grades, setGrades] = useState<{
    mentor: Disponibilidade | null;
    jovem: Disponibilidade | null;
    jovemNome: string | null;
  } | null>(null);
  const [lado, setLado] = useState<LadoPlano | null>(ladoInicial ?? null);
  // 018 — arestas de fusão escolhidas: fusaoSel[n] = "junta o nº com o
  // n+1º na mesma sessão de 2h". O aviso de prática exige um gesto
  // consciente: a assinatura dos grupos reconhecida viaja no aceite
  const [fusaoSel, setFusaoSel] = useState<Record<number, boolean>>({});
  const [avisoReconhecido, setAvisoReconhecido] = useState<string | null>(
    null
  );
  const [fusaoRecusada, setFusaoRecusada] = useState(false);

  const ritmoNum = useMemo(() => {
    if (ritmoSel === "outro") {
      const t = outroTxt.trim();
      return /^\d+$/.test(t) && Number(t) >= 1 ? Number(t) : null;
    }
    return ritmoSel;
  }, [ritmoSel, outroTxt]);

  const decisoesArr = (d = decisoes): DecisaoRecesso[] =>
    Object.entries(d).map(([cicloEventoId, usa]) => ({
      cicloEventoId,
      usa,
    }));

  const plano = sim?.plano;
  const aplicavel = plano?.aplicavel === true ? plano : null;
  // 018: os passos que o plano controla podem fundir (travado não —
  // a sessão move a data da row). Aresta = vizinhos n e n+1, os dois
  // fundíveis; a seleção vira grupos por corrente de arestas.
  const fundiveis = useMemo(
    () =>
      new Set(
        (aplicavel?.passos ?? [])
          .filter((p) => p.acao !== "travado")
          .map((p) => p.numero)
      ),
    [aplicavel]
  );
  const arestasFusao = useMemo(
    () =>
      [...fundiveis]
        .filter((n) => fundiveis.has(n + 1))
        .sort((a, b) => a - b),
    [fundiveis]
  );
  const gruposFusao = useMemo(
    () =>
      fusaoDeArestas(
        arestasFusao.filter((n) => fusaoSel[n] === true)
      ),
    [arestasFusao, fusaoSel]
  );
  const assinaturaFusao = JSON.stringify(gruposFusao);
  const precisaAvisoPratica = fusaoPedeAvisoPratica(gruposFusao);

  const passos = useMemo<PassoId[]>(() => {
    const p: PassoId[] = ["ritmo"];
    // staff não decide recesso (a resposta é autoral da dupla): a
    // suposição aparece na revisão, sem uma etapa interativa falsa
    if (sim && sim.recessos.length > 0 && sim.lado !== "staff")
      p.push("recesso");
    if (
      sim &&
      (!sim.grade.mentor || !sim.grade.jovem || sim.grade.diasComuns === 0)
    )
      p.push("grade");
    // 018: a pergunta da sessão só existe quando há vizinho fundível
    if (arestasFusao.length > 0) p.push("sessao");
    p.push("confirmar");
    return p;
  }, [sim, arestasFusao]);
  // wizard pelo kit (ui/etapa): slide direcional + foco no título da
  // pergunta nova — o índice já vem clampado (a lista pode encolher entre
  // simulações)
  const { etapa: passo, direcao, irPara, reiniciar, tituloEtapaRef } =
    useTrocaDeEtapa<HTMLHeadingElement>(passos.length);
  const passoId = passos[passo];

  const simular = (p: {
    ritmo?: number | null;
    decisoes?: Record<string, boolean>;
    semGrade?: boolean | null;
    fusao?: number[][] | null;
  } = {}) => {
    // o "Outro" ritmo simula com debounce e o timer guarda as respostas
    // do render em que foi armado: se outra resposta simula antes dele
    // disparar (o recesso respondido logo depois de digitar), o timer
    // viria depois com as respostas velhas e ganharia a corrida. Esta
    // chamada já leva o ritmo digitado, então o timer pendente sai
    if (deb.current) {
      clearTimeout(deb.current);
      deb.current = null;
    }
    const n = ++chamada.current;
    const ritmoEnviado =
      (p.ritmo !== undefined ? p.ritmo : ritmoNum) ?? undefined;
    const fusaoEnviada =
      p.fusao !== undefined
        ? (p.fusao ?? undefined)
        : gruposFusao.length
          ? gruposFusao
          : undefined;
    iniciarSim(async () => {
      const r = await simularPlano(duplaId, {
        ritmo: ritmoEnviado,
        decisoes: decisoesArr(p.decisoes ?? decisoes),
        semGrade:
          (p.semGrade !== undefined ? p.semGrade : semGrade) ?? undefined,
        fusao: fusaoEnviada,
      });
      if (n !== chamada.current) return;
      if ("error" in r) {
        setErroSim(r.error);
        return;
      }
      setErroSim(null);
      // com encontros juntos o cálculo pode zerar a dívida e responder
      // "em dia": sem isto o passo a passo virava um beco sem saída
      if (fusaoEnviada?.length && r.plano.aplicavel && r.plano.emDia) {
        setFusaoSel({});
        setFusaoRecusada(true);
        simular({
          ritmo: ritmoEnviado ?? null,
          decisoes: p.decisoes,
          semGrade: p.semGrade,
          fusao: null,
        });
        return;
      }
      // recesso recém-respondido deixa de ser pendente e ainda não está
      // gravado, então não volta na resposta: sem segurar aqui, a
      // pergunta sumia do meio do passo a passo e do resumo
      const respondidos = p.decisoes ?? decisoes;
      setSim((ant) => ({
        ...r,
        recessos: [
          ...r.recessos,
          ...(ant?.recessos.filter(
            (x) =>
              x.cicloEventoId in respondidos &&
              !r.recessos.some((y) => y.cicloEventoId === x.cicloEventoId)
          ) ?? []),
        ].sort((a, b) => a.inicio.localeCompare(b.inicio)),
      }));
      setLado(r.lado);
      // nasce marcada a sugestão, que é a mesma data do card; quem já
      // escolheu não é sobrescrito
      const ap = r.plano.aplicavel ? r.plano : null;
      if (ritmoEnviado == null && ap?.dataRecuperacao) {
        setSugestaoRitmo(ap.ritmo);
        setRitmoSel((v) => v ?? (ap.ritmo <= 5 ? ap.ritmo : "outro"));
        if (ap.ritmo > 5) setOutroTxt((t) => t || String(ap.ritmo));
      }
      // decisão já gravada vira valor inicial — a resposta desta
      // sessão (a que gerou a sim) sempre ganha
      setDecisoes((d) => {
        const prox = { ...d };
        for (const rec of r.recessos)
          if (rec.usa != null && prox[rec.cicloEventoId] == null)
            prox[rec.cicloEventoId] = rec.usa;
        return prox;
      });
    });
  };

  // reabrir recomeça a conversa: o reset mora no render (padrão
  // "adjust state"), o efeito fica só com o trabalho externo — setState
  // síncrono dentro de efeito cascateia render
  const [openAnterior, setOpenAnterior] = useState(open);
  if (open !== openAnterior) {
    setOpenAnterior(open);
    if (open) {
      reiniciar();
      setErroSim(null);
      setGradeSalva(false);
      setFusaoSel({});
      setFusaoRecusada(false);
      setAvisoReconhecido(null);
    }
  }

  // a projeção de abertura: simulação fresca a cada vez que a superfície
  // abre + as grades da dupla (o editor inline pré-carrega a do lado que
  // lê — pro jovem a leitura pública pode vir vazia e ele marca de novo)
  useEffect(() => {
    if (!open) return;
    simular();
    disponibilidadesDaDupla(duplaId)
      .then(setGrades)
      .catch(() =>
        setGrades({ mentor: null, jovem: null, jovemNome: null })
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, duplaId]);

  const recessoUsa = (r: RecessoSim) => decisoes[r.cicloEventoId] ?? r.usa;
  const pendentes =
    sim?.recessos.filter((r) => recessoUsa(r) == null) ?? [];
  const faltaDecisao = pendentes.length > 0;
  // staff propõe com suposição quando falta a resposta da dupla: o
  // pendente vira pausa (o padrão do calendário) e a decisão de seguir
  // que ela já deu viaja junto — ela confirma ou troca antes de aceitar
  const notaSuposicao = (() => {
    if (lado !== "staff" || !faltaDecisao || sim == null) return null;
    const recObj = pendentes.length > 1 ? "os recessos" : "o recesso";
    const recLoc = pendentes.length > 1 ? "nos recessos" : "no recesso";
    return `A dupla ainda não decidiu ${recObj}. Este plano foi montado prevendo pausa ${recLoc}. Antes de aceitar, confirmem a pausa ou escolham seguir se encontrando.`;
  })();
  const algumaGrade = Boolean(sim?.grade.mentor || sim?.grade.jovem);
  // 519: "usar a grade" só existe quando os DOIS lados marcaram — com um
  // lado só não há "em comum" e a simulação já roda sem grade no servidor
  const ambasGrades = Boolean(sim?.grade.mentor && sim?.grade.jovem);
  // a pergunta de grade existe quando falta grade de um lado ou quando a
  // interseção é vazia — perguntada, exige resposta antes de combinar
  const gradePerguntada =
    sim != null &&
    (!sim.grade.mentor || !sim.grade.jovem || sim.grade.diasComuns === 0);
  // sem pergunta a fazer: proposta já existe, nada a repor ou o card nem
  // caberia (trilha especialista, dupla parada) — a superfície só diz
  const terminal =
    sim != null &&
    (sim.planoVivo != null ||
      !aplicavel ||
      aplicavel.emDia);
  const podeAvancar =
    !simulando &&
    sim != null &&
    (passoId === "ritmo"
      ? ritmoNum != null
      : passoId === "recesso"
        ? lado === "staff" || !faltaDecisao
        : passoId === "grade"
          ? semGrade != null
          : passoId === "sessao"
            ? !precisaAvisoPratica || avisoReconhecido === assinaturaFusao
            : true);
  const podeCombinar =
    sim != null &&
    !simulando &&
    !enviando &&
    ritmoNum != null &&
    // staff propõe com suposição (pausa) quando falta a resposta — pra
    // dupla a decisão continua prévia ao combinado
    (lado === "staff" || !faltaDecisao) &&
    (!gradePerguntada || semGrade != null) &&
    aplicavel != null &&
    !aplicavel.emDia &&
    aplicavel.dataRecuperacao != null;

  const motivoBloqueio = (() => {
    if (simulando) return "Calculando as datas…";
    if (passoId === "ritmo" && ritmoNum == null)
      return "Escolha quantos encontros por semana.";
    if (passoId === "recesso" && !podeAvancar)
      return "Responda sobre o recesso para continuar.";
    if (passoId === "grade" && !podeAvancar)
      return "Escolha uma das opções sobre os dias livres.";
    if (passoId === "sessao" && !podeAvancar)
      return "Toque em “Continuar mesmo assim” ou desmarque a junção.";
    if (passoId === "confirmar" && !podeCombinar && !enviando) {
      if (lado !== "staff" && faltaDecisao)
        return "Falta responder sobre o recesso. Volte um passo.";
      return "Com essa escolha o plano não fecha. Volte e mude a resposta.";
    }
    return null;
  })();

  const salvarGrade = () => {
    setErroEnvio(null);
    iniciarEnvio(async () => {
      const r = await salvarDisponibilidadePlano(duplaId, gradeNova);
      if ("error" in r) {
        setErroEnvio(r.error);
        return;
      }
      toast.success("Períodos salvos.");
      setGradeSalva(true);
      setSemGrade(false);
      simular({ semGrade: false });
    });
  };

  const combinar = () => {
    if (ritmoNum == null) return;
    setErroEnvio(null);
    iniciarEnvio(async () => {
      const r = await combinarPlano(duplaId, {
        ritmo: ritmoNum,
        decisoes: decisoesArr(),
        semGrade: semGrade ?? undefined,
        fusao: gruposFusao.length ? gruposFusao : undefined,
      });
      if ("error" in r) {
        setErroEnvio(r.error);
        return;
      }
      toast.success(
        r.demo
          ? "Modo demo: nada é gravado de verdade."
          : r.status === "proposto"
            ? "Proposto. Falta um aceite da dupla."
            : "Plano valendo. O outro lado foi avisado."
      );
      setOpen(false);
      onDone?.();
      router.refresh();
    });
  };

  // ---------- perguntas ----------

  const perguntaRitmo = (
    <div>
      <h3
        ref={passoId === "ritmo" ? tituloEtapaRef : undefined}
        tabIndex={-1}
        className="text-sm font-semibold outline-none"
      >
        Quantos encontros por semana vocês conseguem?
      </h3>
      {sim && sim.grade.diasComuns > 0 && (
        <p className="mt-1 text-sm text-muted-foreground">
          {lado === "staff" ? "A dupla marcou" : "Vocês marcaram"} dias livres
          em comum em {sim.grade.diasComuns}{" "}
          {sim.grade.diasComuns === 1 ? "dia" : "dias"} da semana.
        </p>
      )}
      <fieldset className="mt-3">
        <legend className="sr-only">Encontros por semana</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <OpcaoPilula
              key={n}
              nome="ritmo"
              valor={String(n)}
              marcado={ritmoSel === n}
              sugerido={n === sugestaoRitmo}
              onChange={() => {
                setRitmoSel(n);
                setErroEnvio(null);
                simular({ ritmo: n });
              }}
            >
              <span className="text-base font-semibold">{n}</span>
              <span className="sr-only">
                {n === 1 ? "encontro" : "encontros"} por semana
              </span>
            </OpcaoPilula>
          ))}
          <OpcaoPilula
            nome="ritmo"
            valor="outro"
            marcado={ritmoSel === "outro"}
            onChange={() => {
              setRitmoSel("outro");
              setErroEnvio(null);
            }}
          >
            Outro
          </OpcaoPilula>
        </div>
      </fieldset>
      {ritmoSel === "outro" && (
        <div className="animate-enter mt-3">
          <Input
            inputMode="numeric"
            placeholder="Ex.: 8"
            aria-label="Outro número de encontros por semana"
            value={outroTxt}
            onChange={(e) => {
              const t = e.target.value;
              setOutroTxt(t);
              if (deb.current) clearTimeout(deb.current);
              const ok = /^\d+$/.test(t.trim()) && Number(t.trim()) >= 1;
              if (!ok) return;
              deb.current = setTimeout(
                () => simular({ ritmo: Number(t.trim()) }),
                300
              );
            }}
          />
          {outroTxt.trim() !== "" && ritmoNum == null && (
            <p role="status" className="mt-1.5 text-xs text-muted-foreground">
              Digite um número de encontros por semana (1 ou mais).
            </p>
          )}
        </div>
      )}
    </div>
  );

  const perguntaRecesso = sim ? (
    lado === "staff" ? (
      <div>
        <h3
          ref={passoId === "recesso" ? tituloEtapaRef : undefined}
          tabIndex={-1}
          className="text-sm font-semibold outline-none"
        >
          {sim.recessos.length > 1
            ? "Os recessos no caminho"
            : "O recesso no caminho"}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          A decisão é da dupla. A equipe acompanha e cobra, não responde
          por eles.
        </p>
        <ul className="mt-3 space-y-2">
          {sim.recessos.map((r) => (
            <li
              key={r.cicloEventoId}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg bg-muted/50 px-3.5 py-3 shadow-[var(--shadow-inset)]"
            >
              <p className="text-sm font-medium">
                {r.titulo} · {diaCurto(r.inicio)} a {diaCurto(r.fim)}
              </p>
              <p className="text-xs text-muted-foreground">
                {recessoUsa(r) == null
                  ? "a dupla ainda não decidiu"
                  : recessoUsa(r)
                    ? "vão pausar os encontros"
                    : "seguem se encontrando"}
              </p>
            </li>
          ))}
        </ul>
      </div>
    ) : (
      <div>
        <h3
          ref={passoId === "recesso" ? tituloEtapaRef : undefined}
          tabIndex={-1}
          className="text-sm font-semibold outline-none"
        >
          {sim.recessos.length > 1
            ? "Os recessos no caminho"
            : "O recesso no caminho"}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Vocês pausam os encontros ou seguem se encontrando? Um dos
          dois pode responder pela dupla.
        </p>
        <div className="mt-3 space-y-3">
          {sim.recessos.map((r) => (
            <fieldset
              key={r.cicloEventoId}
              className="rounded-lg border border-border px-3.5 pb-3 pt-1"
            >
              <legend className="px-1 text-sm font-medium">
                {r.titulo} · {diaCurto(r.inicio)} a {diaCurto(r.fim)}
              </legend>
              <div className="grid gap-2">
                <OpcaoPilula
                  nome={`recesso-${r.cicloEventoId}`}
                  valor="usa"
                  marcado={recessoUsa(r) === true}
                  onChange={() => {
                    const d = { ...decisoes, [r.cicloEventoId]: true };
                    setDecisoes(d);
                    simular({ decisoes: d });
                  }}
                >
                  <span className="flex flex-col items-center gap-0.5">
                    Vamos pausar os encontros
                    <span className="text-xs font-normal opacity-75">
                      nenhuma data cai no período
                    </span>
                  </span>
                </OpcaoPilula>
                <OpcaoPilula
                  nome={`recesso-${r.cicloEventoId}`}
                  valor="seguem"
                  marcado={recessoUsa(r) === false}
                  onChange={() => {
                    const d = { ...decisoes, [r.cicloEventoId]: false };
                    setDecisoes(d);
                    simular({ decisoes: d });
                  }}
                >
                  <span className="flex flex-col items-center gap-0.5">
                    Vamos seguir nos encontrando
                    <span className="text-xs font-normal opacity-75">
                      as datas podem cair no período
                    </span>
                  </span>
                </OpcaoPilula>
              </div>
            </fieldset>
          ))}
        </div>
      </div>
    )
  ) : null;

  const minhaGradeFalta =
    sim != null &&
    ((lado === "mentor" && !sim.grade.mentor) ||
      (lado === "mentorado" && !sim.grade.jovem));
  const nomeOutro =
    lado === "mentor"
      ? (grades?.jovemNome ?? "seu jovem")
      : lado === "mentorado"
        ? "seu mentor"
        : null;
  const copiaGrade = !sim
    ? null
    : !sim.grade.mentor && !sim.grade.jovem
      ? lado === "staff"
        ? "Ninguém da dupla marcou os períodos livres ainda."
        : "Vocês ainda não marcaram os períodos livres da semana."
      : !sim.grade.mentor || !sim.grade.jovem
        ? lado === "staff"
          ? `${!sim.grade.mentor ? "O mentor" : (grades?.jovemNome ?? "O jovem")} ainda não marcou os períodos livres.`
          : minhaGradeFalta
            ? "Você ainda não marcou os seus períodos livres."
            : `${nomeOutro} ainda não marcou os períodos livres.`
        : "Os períodos livres de vocês não coincidem em nenhum dia.";

  const perguntaGrade = sim ? (
    <div>
      <h3
        ref={passoId === "grade" ? tituloEtapaRef : undefined}
        tabIndex={-1}
        className="text-sm font-semibold outline-none"
      >
        Quando vocês podem se encontrar?
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">{copiaGrade}</p>
      {lado !== "staff" && (
        <div className="mt-3 rounded-lg border border-border px-3.5 py-3">
          <p className="text-sm font-medium">
            {minhaGradeFalta
              ? "Marque os seus períodos livres:"
              : "Se quiser, ajuste os seus períodos livres:"}
          </p>
          <div className="mt-2">
            <CampoDisponibilidade
              value={
                gradeNova ??
                (lado === "mentor"
                  ? (grades?.mentor ?? null)
                  : (grades?.jovem ?? null))
              }
              onChange={setGradeNova}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={enviando || simulando}
              onClick={salvarGrade}
            >
              {enviando ? "Salvando…" : "Salvar meus períodos"}
            </Button>
            {gradeSalva && (
              <p role="status" className="text-xs text-[var(--ok-text)]">
                Períodos salvos. As datas já consideram eles.
              </p>
            )}
          </div>
        </div>
      )}
      <fieldset className="mt-3">
        <legend className="sr-only">Usar os dias livres ou seguir sem eles</legend>
        <div className="grid gap-2">
          {ambasGrades && (
            <OpcaoPilula
              nome="grade"
              valor="com"
              marcado={semGrade === false}
              onChange={() => {
                setSemGrade(false);
                simular({ semGrade: false });
              }}
            >
              Usar os dias livres marcados
            </OpcaoPilula>
          )}
          <OpcaoPilula
            nome="grade"
            valor="sem"
            marcado={semGrade === true}
            onChange={() => {
              setSemGrade(true);
              simular({ semGrade: true });
            }}
          >
            Seguir sem os dias livres
          </OpcaoPilula>
        </div>
      </fieldset>
      <p className="mt-2 text-xs text-muted-foreground">
        Os dias livres são só uma preferência. Encontro fora deles
        acontece do mesmo jeito.
      </p>
      {lado === "staff" && (
        <p className="mt-1 text-xs text-muted-foreground">
          Cada um ajusta os próprios períodos.
        </p>
      )}
    </div>
  ) : null;

  const passosComData = aplicavel?.passos ?? [];
  const primeiroPasso = passosComData[0] ?? null;
  const ultimoPasso = passosComData.at(-1) ?? null;

  // 018: a data da sessão é a mais cedo do grupo — a mesma régua do
  // escopo, então a prévia aqui é a data que o combinado grava
  const dataDoGrupo = (g: readonly number[]) =>
    g
      .map(
        (n) =>
          passosComData.find((p) => p.numero === n)?.data ?? ""
      )
      .filter(Boolean)
      .sort()[0] ?? "";
  const alternarAresta = (n: number) => {
    const prox = { ...fusaoSel, [n]: !fusaoSel[n] };
    setFusaoSel(prox);
    setFusaoRecusada(false);
    const grupos = fusaoDeArestas(
      arestasFusao.filter((a) => prox[a] === true)
    );
    simular({ fusao: grupos });
  };

  // 526: o nome do encontro é o título do passo do guia — já viaja no
  // payload (PassoPlano.titulo); o número sozinho não dizia nada a quem
  // lia "juntar o 5º com o 6º"
  const tituloDoPasso = (n: number) =>
    passosComData.find((p) => p.numero === n)?.titulo ?? `${n}º encontro`;
  const dataDoPasso = (n: number) =>
    passosComData.find((p) => p.numero === n)?.data ?? "";
  const listaTitulos = (g: readonly number[]) => {
    const l = g.map((n) => `“${tituloDoPasso(n)}”`);
    if (l.length <= 2) return l.join(" e ");
    return `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`;
  };
  // feedback honesto da fusão (526): a caminhada não recomputa o "em
  // dia" (a fusão só carimba sessão), então o efeito que se promete é o
  // de calendário — cada grupo de k encontros vira 1 sessão, k−1 dias a
  // menos ocupados
  const encontrosFundidos = gruposFusao.reduce((s, g) => s + g.length, 0);
  const diasAMenos = encontrosFundidos - gruposFusao.length;

  // um gesto, duas partes: o aviso diz o que se perde (a semana de
  // prática entre os encontros) e o que fazer (a prática migra pras
  // reflexões do registro). Só some com o "Continuar mesmo assim".
  const avisoPratica = precisaAvisoPratica &&
    avisoReconhecido !== assinaturaFusao && (
      <div className="animate-enter mt-3 space-y-2 rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] px-3.5 py-3">
        <p className="flex items-start gap-1.5 text-sm text-[var(--warn-text)]">
          <Warning size={14} aria-hidden className="mt-0.5 shrink-0" />
          <span>
            <strong className="font-semibold">
              A semana de prática entre esses encontros não vai
              acontecer.
            </strong>{" "}
            O encontro seguinte já começa pela devolutiva de uma
            prática que ninguém fez.
          </span>
        </p>
        <p className="text-sm text-muted-foreground">
          Dá pra compensar: a prática entra nas reflexões do registro e
          do próprio plano, na semana que sobrar.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setAvisoReconhecido(assinaturaFusao)}
        >
          Continuar mesmo assim
        </Button>
      </div>
    );

  const pulaPratica = (n: number) =>
    estadoArestaFusao(n, passosComData, []).motivo?.startsWith(
      "pula a semana"
    ) ?? false;

  const perguntaSessao = sim ? (
    <div>
      <h3
        ref={passoId === "sessao" ? tituloEtapaRef : undefined}
        tabIndex={-1}
        className="text-sm font-semibold outline-none"
      >
        Querem juntar encontros numa sessão só?
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        É opcional. Dois encontros seguidos podem virar um só, de 2
        horas. Se não marcar nada, cada um fica no seu dia.
        {arestasFusao.some(pulaPratica) &&
          " Juntar onde há tarefa prática tira a semana para praticar."}
      </p>
      <fieldset className="mt-3">
        <legend className="sr-only">
          Encontros pra juntar na mesma sessão
        </legend>
        <div className="space-y-2">
          {arestasFusao.map((n) => {
            // 025: a aresta diz o que juntar custa — ótima vira verde
            // com chip; neutra fica neutra com o motivo em texto. Nada
            // nasce marcado e o estado nunca depende só de cor
            const estado = estadoArestaFusao(
              n,
              passosComData,
              arestasFusao.filter((a) => fusaoSel[a] === true)
            );
            return (
              <CheckboxLinha
                key={n}
                checked={fusaoSel[n] === true}
                onCheckedChange={() => alternarAresta(n)}
                className={cn(
                  "items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors hover:bg-muted",
                  estado.tom === "otima"
                    ? "border-[var(--ok)] bg-[var(--ok-bg)]"
                    : "border-border bg-card has-data-checked:bg-muted"
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    Juntar o {n}º e o {n + 1}º
                    {estado.tom === "otima" ? (
                      <span className="rounded-full border border-[var(--ok-border)] bg-[var(--ok-bg)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[var(--ok-text)]">
                        boa pra juntar
                      </span>
                    ) : (
                      !pulaPratica(n) && (
                        <span className="text-xs font-normal text-muted-foreground">
                          {estado.motivo}
                        </span>
                      )
                    )}
                  </span>
                  {/* número + nome do guia + a data sugerida — o "5º e 6º"
                      sozinho não dizia quais encontros eram (526) */}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {n}º · {tituloDoPasso(n)} · {diaCurto(dataDoPasso(n))}
                  </span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {n + 1}º · {tituloDoPasso(n + 1)} ·{" "}
                    {diaCurto(dataDoPasso(n + 1))}
                  </span>
                </span>
              </CheckboxLinha>
            );
          })}
        </div>
      </fieldset>
      {fusaoRecusada && (
        <p role="alert" className="mt-2 text-sm text-[var(--warn-text)]">
          Não conseguimos montar o plano com encontros juntos. Cada um
          ficou no seu dia.
        </p>
      )}
      {gruposFusao.length > 0 && (
        <div className="animate-enter mt-2 space-y-1">
          <ul className="space-y-1">
            {gruposFusao.map((g) => (
              <li
                key={g.join("-")}
                className="text-xs text-muted-foreground"
              >
                {listaTitulos(g)} saem juntos
                {dataDoGrupo(g) ? ` em ${diaCurto(dataDoGrupo(g))}` : ""} ·
                sessão de 2h
              </li>
            ))}
          </ul>
          {/* o efeito real da fusão é de calendário (526): N encontros
              viram M sessões e M−N dias a menos ocupados. O "em dia" a
              projeção não recomputa — dizer que adianta seria mentira */}
          <p role="status" className="text-xs font-medium text-foreground">
            {encontrosFundidos}{" "}
            {encontrosFundidos === 1 ? "encontro vira" : "encontros viram"}{" "}
            {gruposFusao.length}{" "}
            {gruposFusao.length === 1 ? "sessão" : "sessões"} de 2h:{" "}
            {diasAMenos} {diasAMenos === 1 ? "dia" : "dias"} a menos no
            calendário. O dia de ficar em dia segue o mesmo.
          </p>
        </div>
      )}
      {avisoPratica}
    </div>
  ) : null;

  // o documento projetado (020): montagem determinística do escopo que o
  // gesto vai gravar — preview pra dupla ler antes de combinar
  const docPreview = useMemo(() => {
    if (!aplicavel) return null;
    const e = escopoDaProposta(aplicavel, toDateStr(new Date()));
    if ("erro" in e) return null;
    return montarDocCombinado({
      status: "proposto",
      versao: sim?.planoVivo ? 2 : 1,
      quemPropos:
        (ladoInicial ?? sim?.lado) === "staff" ? "A equipe" : "Vocês",
      escopo: e.escopo as DuplaPlanoEscopo,
      recessos:
        sim?.recessos.map((r) => ({
          titulo: r.titulo,
          inicio: r.inicio,
          fim: r.fim,
          usa: recessoUsa(r),
        })) ?? null,
    });
    // recessoUsa lê `decisoes` — o doc acompanha as respostas do wizard
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aplicavel, sim, decisoes, ladoInicial]);

  const perguntaConfirmar = sim ? (
    <div>
      <h3
        ref={passoId === "confirmar" ? tituloEtapaRef : undefined}
        tabIndex={-1}
        className="text-sm font-semibold outline-none"
      >
        Revisar e combinar
      </h3>
      {aplicavel?.dataRecuperacao && (
        <p role="status" className="mt-2 text-lg font-semibold tracking-tight text-balance">
          Em dia a partir de {diaCurto(aplicavel.dataRecuperacao)}
        </p>
      )}
      <dl className="mt-2 divide-y divide-border/60 text-sm">
        {[
          {
            rotulo: "Ritmo",
            valor: ritmoNum != null ? rotuloRitmo(ritmoNum) : "…",
          },
          primeiroPasso &&
            ultimoPasso && {
              rotulo: "Encontros",
              valor: `${passosComData.length}, de ${diaCurto(primeiroPasso.data)} a ${diaCurto(ultimoPasso.data)}`,
            },
          ...sim.recessos.map((r) => ({
            rotulo: r.titulo,
            valor:
              recessoUsa(r) == null
                ? "a dupla ainda não decidiu"
                : recessoUsa(r)
                  ? "vão pausar os encontros"
                  : "seguem se encontrando",
          })),
          (semGrade === true || algumaGrade) && {
            rotulo: "Dias livres",
            valor:
              semGrade === true
                ? "sem considerar, as datas podem cair fora deles"
                : ambasGrades
                  ? "as datas preferem os dias em comum"
                  : "só um lado marcou, as datas ainda não preferem dia nenhum",
          },
          ...gruposFusao.map((g) => ({
            rotulo: "Juntos (2h)",
            valor: `${listaTitulos(g)}${dataDoGrupo(g) ? `, em ${diaCurto(dataDoGrupo(g))}` : ""} (${listaEncontros(g)} encontros)`,
          })),
        ]
          .filter((i) => !!i)
          .map((i) => (
            <div key={`${i.rotulo}-${i.valor}`} className="py-2">
              <dt className="text-xs text-muted-foreground">
                {i.rotulo}
              </dt>
              <dd className="mt-0.5">{i.valor}</dd>
            </div>
          ))}
      </dl>
      {faltaDecisao &&
        (notaSuposicao ? (
          <p
            role="status"
            className="animate-enter mt-2 text-sm text-muted-foreground"
          >
            {notaSuposicao}
          </p>
        ) : (
          <p
            role="status"
            className="animate-enter mt-2 text-sm text-[var(--warn-text)]"
          >
            Falta a dupla confirmar o recesso.
          </p>
        ))}
      {/* o documento do combinado (020): a dupla lê por escrito o que
          vai propor — a mesma montagem do doc persistido, com o escopo
          projetado do wizard */}
      {docPreview && (
        <Collapsible.Root className="mt-3 rounded-lg border border-border/60 px-3.5 py-2.5">
          <Collapsible.Trigger className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-0 [&[aria-expanded=true]>svg]:rotate-180">
            Ler o plano completo
            <CaretDown
              aria-hidden
              className="size-3.5 shrink-0 transition-transform"
            />
          </Collapsible.Trigger>
          {/* transition-[height] é a exceção canonizada da 028 — o doc é
              alto demais pra aparecer de uma vez (526) */}
          <Collapsible.Panel className="h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-150 data-ending-style:h-0 data-starting-style:h-0 [&[hidden]:not([hidden='until-found'])]:hidden">
            <div className="mt-3">
              <DocBlocos blocos={docPreview} tom="lima" />
            </div>
          </Collapsible.Panel>
        </Collapsible.Root>
      )}
      {avisoPratica}
      {/* recesso sem resposta: staff lê a suposição como aviso calmo;
          pra dupla a decisão continua prévia e o tom é de atenção */}
      {aplicavel && !aplicavel.emDia && aplicavel.dataRecuperacao == null && (
        <p role="status" className="animate-enter mt-2 text-sm text-[var(--warn-text)]">
          {ritmoNum != null
            ? `Com ${rotuloRitmo(ritmoNum)} o plano não fecha até o encerramento.`
            : "O plano não fecha até o encerramento."}{" "}
          Volte e escolha mais encontros por semana.
        </p>
      )}
    </div>
  ) : null;

  // ---------- a projeção viva ----------

  const painel = sim && (ritmoNum != null || !aplicavel || aplicavel.emDia) ? (
    <div className="rounded-lg bg-muted/50 px-3.5 py-3 shadow-[var(--shadow-inset)]">
      {!aplicavel ? (
        <p role="status" className="mt-1.5 text-sm text-muted-foreground">
          {plano && !plano.aplicavel ? plano.motivo : null}
        </p>
      ) : aplicavel.emDia ? (
        <p role="status" className="mt-1.5 text-sm text-muted-foreground">
          A dupla está em dia. Não tem plano pra combinar.
        </p>
      ) : (
        // a projeção reage a cada resposta (526): o texto novo não corta
        // seco — esmaece enquanto a simulação roda (o role=status segue)
        <div
          className={cn(
            "mt-1.5 space-y-1.5 transition-opacity",
            simulando && "opacity-60"
          )}
        >
          <p role="status" className="flex items-start gap-2 text-sm font-medium">
            {simulando && (
              <>
                <SpinnerGap
                  size={14}
                  aria-hidden
                  className="mt-0.5 shrink-0 animate-spin text-muted-foreground"
                />
                <span className="sr-only">Atualizando. </span>
              </>
            )}
            <span>
            {aplicavel.dataRecuperacao ? (
              <>
                Com {rotuloRitmo(ritmoNum ?? aplicavel.ritmo)},{" "}
                {lado === "staff" ? "a dupla fica" : "vocês ficam"} em dia em{" "}
                <span className="tabular-nums">
                  {diaCurto(aplicavel.dataRecuperacao)}
                </span>
                .
              </>
            ) : aplicavel.alternativaRitmo ? (
              <>
                Com {rotuloRitmo(ritmoNum ?? aplicavel.ritmo)} não fecha.
                Com {rotuloRitmo(aplicavel.alternativaRitmo.ritmo)} ficariam
                em dia em {diaCurto(aplicavel.alternativaRitmo.data)}.
              </>
            ) : (
              "Com essa quantidade por semana o plano não fecha até o encerramento."
            )}
            </span>
          </p>
          {aplicavel.estado === "conversa" && (
            <p className="text-sm text-muted-foreground">
              {aplicavel.sugestao}
            </p>
          )}
          {aplicavel.alternativaRecesso && (
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <SunHorizon
                size={14}
                aria-hidden
                className="mt-0.5 shrink-0"
              />
              {lado === "staff"
                ? "Se a dupla seguir"
                : "Se vocês seguirem"}{" "}
              se encontrando no recesso,{" "}
              {rotuloRitmo(aplicavel.alternativaRecesso.ritmo)} já basta: em
              dia em {diaCurto(aplicavel.alternativaRecesso.data)}.
            </p>
          )}
          {aplicavel.alternativaRitmo && ritmoNum != null && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="min-h-11 px-0 md:h-auto md:min-h-0"
              onClick={() => {
                const n = aplicavel.alternativaRitmo!.ritmo;
                if (n <= 5) setRitmoSel(n);
                else {
                  setRitmoSel("outro");
                  setOutroTxt(String(n));
                }
                simular({ ritmo: n });
              }}
            >
              Usar {rotuloRitmo(aplicavel.alternativaRitmo.ritmo)}
            </Button>
          )}
          {aplicavel.avisos.length > 0 && (
            <ul className="space-y-1">
              {aplicavel.avisos.map((a) => (
                <li
                  key={a}
                  className="flex items-start gap-1.5 text-xs text-muted-foreground"
                >
                  <Warning
                    size={12}
                    aria-hidden
                    className="mt-0.5 shrink-0"
                  />
                  {a}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  ) : null;

  // ---------- estados terminais (sem pergunta a fazer) ----------

  const conteudoTerminal = sim ? (
    sim.planoVivo != null ? (
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--destaque)]/15"
        >
          <Check size={18} />
        </span>
        <div>
          <p className="text-sm font-semibold">
            Já existe um plano valendo pra essa dupla.
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Para fazer outro, primeiro é preciso encerrar o atual.
          </p>
        </div>
      </div>
    ) : !aplicavel ? (
      <p className="text-sm text-muted-foreground">
        {plano && !plano.aplicavel ? plano.motivo : null}
      </p>
    ) : aplicavel.emDia ? (
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--ok-bg)] text-[var(--ok-text)]"
        >
          <Check size={18} />
        </span>
        <div>
          <p className="text-sm font-semibold">A dupla está em dia.</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Não tem plano pra combinar.
          </p>
        </div>
      </div>
    ) : null
  ) : null;

  const idx = passos.indexOf(passoId);

  // a troca de fase (carregando → wizard/terminal → erro) é crossfade do
  // kit — só no nível das fases: desmontar a Etapa perderia o rascunho
  // dos fieldsets montados sob `hidden` (gramática 028)
  const fase = erroSim ? "erro" : sim ? "conteudo" : "carregando";
  const corpo = (
    <FadeTroca chave={fase}>
      <div>
        {!sim && !erroSim && (
          <div
            className="flex items-center gap-2 text-sm text-muted-foreground"
            role="status"
          >
            <SpinnerGap size={16} aria-hidden className="animate-spin" />
            Calculando as datas…
          </div>
        )}
        {erroSim && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{erroSim}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => simular()}
            >
              Tentar de novo
            </Button>
          </div>
        )}
        {sim &&
          (terminal ? (
            <div className="space-y-4">{conteudoTerminal}</div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs font-medium text-muted-foreground">
                Pergunta {idx + 1} de {passos.length}
              </p>
              {/* perguntas montadas: a inativa leva `hidden` — voltar não
                  perde estado do DOM (o disclosure do aviso, a grade
                  editada). Um passo fora da lista fica inativo pra sempre:
                  `ativa` é quem filtra, o conteúdo não é recondicionado */}
              <Etapa ativa={passoId === "ritmo"} direcao={direcao}>
                {perguntaRitmo}
              </Etapa>
              <Etapa ativa={passoId === "recesso"} direcao={direcao}>
                {perguntaRecesso}
              </Etapa>
              <Etapa ativa={passoId === "grade"} direcao={direcao}>
                {perguntaGrade}
              </Etapa>
              <Etapa ativa={passoId === "sessao"} direcao={direcao}>
                {perguntaSessao}
              </Etapa>
              <Etapa ativa={passoId === "confirmar"} direcao={direcao}>
                {perguntaConfirmar}
              </Etapa>
              {passoId !== "confirmar" && painel}
              {erroEnvio && (
                <p role="alert" className="text-sm text-destructive">
                  {erroEnvio}
                </p>
              )}
            </div>
          ))}
      </div>
    </FadeTroca>
  );

  const bloqueado =
    idx < passos.length - 1 ? !podeAvancar : !podeCombinar;
  const rodape = (
    <div className="w-full space-y-2">
      {sim && !terminal && motivoBloqueio && (
        <p
          id="combinar-motivo"
          role="status"
          className="text-sm text-muted-foreground sm:text-right"
        >
          {motivoBloqueio}
        </p>
      )}
      <div className="flex items-center gap-2">
        {sim && !terminal && idx > 0 && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={enviando}
            onClick={() => irPara(idx - 1)}
          >
            <ArrowLeft aria-hidden />
            Voltar
          </Button>
        )}
        {terminal || !sim ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="ml-auto"
            onClick={() => setOpen(false)}
          >
            Fechar
          </Button>
        ) : idx < passos.length - 1 ? (
          <Button
            type="button"
            size="lg"
            className="ml-auto"
            disabled={bloqueado}
            aria-describedby={motivoBloqueio ? "combinar-motivo" : undefined}
            onClick={() => irPara(idx + 1)}
          >
            Avançar
            <ArrowRight aria-hidden />
          </Button>
        ) : (
          <Button
            type="button"
            size="lg"
            className="ml-auto"
            disabled={bloqueado}
            aria-describedby={motivoBloqueio ? "combinar-motivo" : undefined}
            onClick={combinar}
          >
            <Check aria-hidden />
            {enviando
              ? "Enviando…"
              : lado === "staff"
                ? "Propor plano"
                : "Combinar plano"}
          </Button>
        )}
      </div>
    </div>
  );

  const superficie = desktop ? (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Combinar o plano</DialogTitle>
          <DialogDescription className="sr-only">
            Perguntas sobre o plano da dupla.
          </DialogDescription>
        </DialogHeader>
        {corpo}
        <DialogFooter sticky className="sm:justify-start">
          {rodape}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ) : (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="bottom"
        closeLabel="Fechar"
        className="h-[min(85dvh,760px)] p-4"
      >
        <div className="pr-8">
          <SheetTitle>Combinar o plano</SheetTitle>
        </div>
        {/* sem min-h-0 (526): a caixa encolhia pra área livre e o conteúdo
            transbordava atrás do footer sticky — "botões no meio do texto".
            O scrollport é a folha inteira; o pb dá respiro acima do rodapé */}
        <div className="mt-4 flex-1 pb-6">{corpo}</div>
        <div className="sticky bottom-0 -mx-4 -mb-4 mt-4 border-t bg-sidebar p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {rodape}
        </div>
      </SheetContent>
    </Sheet>
  );

  return (
    <>
      {!controlado && (
        <Button
          type="button"
          variant={variante}
          size="lg"
          onClick={() => setOpen(true)}
        >
          <Handshake aria-hidden />
          {rotulo}
        </Button>
      )}
      {superficie}
    </>
  );
}
