"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Collapsible } from "@base-ui/react/collapsible";
import {
  ArrowsLeftRight,
  CaretDown,
  Check,
  Info,
  MagnifyingGlass,
  Sparkle,
  Student,
  UsersThree,
  Warning,
} from "@phosphor-icons/react";
import type { Mentorado, MentorProfile, Profile } from "@/lib/types";
import type { FilaItem } from "@/lib/fila";
import { textoEspera, tetoMentor } from "@/lib/fila";
import { comparaNome } from "@/lib/ciclo";
import { useBuscaAntesDeHidratar } from "@/lib/use-busca-antes-de-hidratar";
import { fuzzyMatch } from "@/lib/fuzzy";
import {
  turmasDePessoa,
  type AlvoPessoa,
  type MapasTurma,
} from "@/lib/pessoas-status";
import { turmaCurta } from "@/lib/turma";
import {
  ranquearCandidatosMatching,
  temasMatchingPar,
  type RankCandidato,
} from "@/lib/actions-matching";
import { msgAguardandoPar } from "@/lib/whatsapp-msgs";
import { avatarPublicUrl } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import {
  docOkMentorado,
  docsDevidosMentorado,
  type SlugDocMentorado,
} from "@/lib/pessoas-status";
import { Avatar, type PapelVisual } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { WhatsAppRapido } from "@/components/whatsapp-rapido";
import { MentoradoActions } from "@/components/mentorado-actions";
import { PessoaActions } from "@/components/pessoa-actions";
import type { DocsPessoa } from "@/components/pessoas-listas";
import {
  AfinidadePar,
  type DocJovemStatus,
} from "@/components/matching-afinidade";
import { CapacidadeMentorDialog } from "@/components/capacidade-mentor-dialog";
import { NovaDuplaDialog } from "@/components/nova-dupla-dialog";
import { FadeTroca } from "@/components/ui/etapa";
import { Input } from "@/components/ui/input";
import { FilterChipRow, filterChipCls } from "@/components/ui/filter-chip";

/** Sugestões visíveis de uma vez no bloco do topo — o "carregar mais"
 *  revela mais SUG_POR_VEZ; abaixo do limiar a ordem ainda vale, só o
 *  selo não aparece. Limiar calibrado no staging (360 pares): mediana
 *  ~0.50, p95 ~0.62 — 0.58 marca mais ou menos o decil superior da
 *  distribuição; revisar depois do backfill de prod. */
const SUG_POR_VEZ = 3;
const SUG_SIM_MIN = 0.58;
// busca/recorte dentro do card (REALIZA-446): fila curta não ganha controles
// — aparecem quando o recorte ajuda (várias pessoas ou mais de uma turma)
const FILTRO_ITENS_MIN = 5;
const SEM_TURMA = "__sem_turma__";

/** Card "Aguardando par" — fila de espera + pareamento num lugar só
 *  (REALIZA-101 + rodada fev/2026). Dois estados no mesmo card:
 *
 *  - Fila: quem nunca teve par (mentorados) + mentores DPP com vaga livre —
 *    o contexto da decisão (tempo de espera, origem, contato). A linha tem
 *    um "parear" que já entra no outro estado com a pessoa escolhida.
 *  - Parear: as mesmas duas colunas viram o seletor — clica no jovem, clica
 *    no mentor, a afinidade aparece embaixo e "Formar dupla" abre o dialog
 *    já com os dois escolhidos. O pool aqui é o completo: mentorado livre
 *    inclui remanejo e o mentor cheio afunda marcado "sem vaga" (comparar
 *    a afinidade dele ainda vale — a saída pode ser aumentar a capacidade).
 *
 *  Só DPP: especialista pareja por demanda no mural, não nesta fila — o
 *  híbrido entra pelo papel DPP. */
export function FilaEspera({
  mentorados,
  mentores,
  mentoradosPorId,
  pessoasPorId,
  semHistorico,
  euNome,
  mentoradosLivres,
  mentoresDpp,
  mentorProfiles,
  ocupacao,
  assinaturas,
  mapasTurma,
  esperaDesdePorId,
}: {
  mentorados: FilaItem[];
  mentores: FilaItem[];
  /** Fichas completas por id — o ⋯ de cada linha abre as mesmas ações das
   *  listas abaixo, sem a coord ter que procurar a pessoa duas vezes. */
  mentoradosPorId: ReadonlyMap<string, Mentorado>;
  pessoasPorId: ReadonlyMap<string, Profile>;
  /** Ids com qualquer dupla (até encerrada) — mesma guarda do podeExcluir
   *  das linhas principais; no Parear marca o remanejo. */
  semHistorico: ReadonlySet<string>;
  /** Nome de quem opera — assina a mensagem pronta do WhatsApp. */
  euNome?: string | null;
  /** Pool completo do modo Parear — todo mentorado sem dupla viva (inclui
   *  quem já teve par) e todo mentor DPP ativo, com ou sem vaga. */
  mentoradosLivres: Mentorado[];
  mentoresDpp: Profile[];
  mentorProfiles: Record<string, MentorProfile>;
  /** Ocupação por `${mentorId}:${trilha}` — aqui só a chave :dpp interessa. */
  ocupacao: Record<string, number>;
  /** Resumo de assinaturas por id de pessoa — alimenta a restrição dos
   *  documentos devidos do jovem no card de afinidade (status real:
   *  emitida, enviada, assinada). Mesmo mapa dos badges da lista. */
  assinaturas?: Record<string, DocsPessoa>;
  /** Filiação por turma (mesmos mapas da lista de pessoas) — alimenta o
   *  recorte por turma dentro do card. */
  mapasTurma?: MapasTurma;
  /** id → ISO do início da espera atual (mesma régua do "há N dias" da
   *  fila) — no modo Parear o pool é maior que a fila (inclui remanejo e
   *  mentor cheio), então a espera chega derivada por id. */
  esperaDesdePorId?: Record<string, string | null>;
}) {
  const total = mentorados.length + mentores.length;
  // congelado na hidratação — o "há N dias" não pode divergir do SSR
  const [agoraMs] = useState(() => Date.now());
  // fechada: a tela responde "onde está a pessoa X?". A contagem na linha
  // basta, e quem vem pelo link #aguardando-par já chega com ela aberta
  const [open, setOpen] = useState(false);
  const abrirPeloLink = useCallback((el: HTMLElement | null) => {
    if (el && window.location.hash === "#aguardando-par") setOpen(true);
  }, []);

  const [modo, setModo] = useState<"fila" | "parear">("fila");
  const [selMentorado, setSelMentorado] = useState<string | null>(null);
  const [selMentor, setSelMentor] = useState<string | null>(null);
  // ranking semântico (REALIZA-338): a seleção de um lado ranqueia o pool
  // oposto. `para` registra a seleção dona do resultado — a leitura efetiva
  // só vale enquanto a seleção for a mesma (invalida sem effect de reset)
  const [rankMentorados, setRankMentorados] = useState<{
    para: string;
    rank: RankCandidato[];
  } | null>(null);
  const [rankMentores, setRankMentores] = useState<{
    para: string;
    rank: RankCandidato[];
  } | null>(null);
  const [sugMentorados, setSugMentorados] = useState(SUG_POR_VEZ);
  const [sugMentores, setSugMentores] = useState(SUG_POR_VEZ);
  const [temasPar, setTemasPar] = useState<{
    mentorId: string;
    mentoradoId: string;
    mentor: string[];
    mentorado: string[];
  } | null>(null);
  // recorte dentro do card (REALIZA-446): busca por nome + chip de turma —
  // o mesmo filtro vale pra fila e pro Parear
  const [busca, setBusca] = useState("");
  const [buscaDebounced, setBuscaDebounced] = useState(busca);
  const refBusca = useBuscaAntesDeHidratar(setBusca);
  const [turmaSel, setTurmaSel] = useState<string | null>(null);

  /** Atalho da linha da fila: entra no modo Parear com a pessoa já marcada. */
  function iniciarParear(lado: "mentor" | "mentorado", id: string) {
    if (lado === "mentorado") setSelMentorado(id);
    else setSelMentor(id);
    setModo("parear");
  }

  // seleção efetiva = a marcada só enquanto estiver no pool — dupla
  // formada dispara refresh e o jovem some dos livres; id apontando pra
  // ninguém deixaria o "Formar dupla" morto sem explicação
  const selMentoradoEf =
    selMentorado && mentoradosLivres.some((m) => m.id === selMentorado)
      ? selMentorado
      : null;
  const selMentorEf =
    selMentor && mentoresDpp.some((m) => m.id === selMentor)
      ? selMentor
      : null;

  // seleção de um lado → ranqueia o pool oposto (efeito é por lado). O
  // rank guarda pra qual seleção foi calculado — a leitura efetiva abaixo
  // invalida sozinha quando a seleção muda, sem setState de reset no
  // effect (set-state-in-effect). Flag viva contra corrida de cliques.
  useEffect(() => {
    if (!selMentoradoEf) return;
    let viva = true;
    void ranquearCandidatosMatching("mentorado", selMentoradoEf).then((r) => {
      if (!viva) return;
      setRankMentores({ para: selMentoradoEf, rank: r.rank });
      setSugMentores(SUG_POR_VEZ);
    });
    return () => {
      viva = false;
    };
  }, [selMentoradoEf]);

  useEffect(() => {
    if (!selMentorEf) return;
    let viva = true;
    void ranquearCandidatosMatching("mentor", selMentorEf).then((r) => {
      if (!viva) return;
      setRankMentorados({ para: selMentorEf, rank: r.rank });
      setSugMentorados(SUG_POR_VEZ);
    });
    return () => {
      viva = false;
    };
  }, [selMentorEf]);

  // temas dos dois lados pro "temas em comum" do card — mesmo esquema:
  // validade deriva da seleção armazenada junto do resultado
  useEffect(() => {
    if (!selMentorEf || !selMentoradoEf) return;
    let viva = true;
    void temasMatchingPar(selMentorEf, selMentoradoEf).then((t) => {
      if (!viva) return;
      setTemasPar({
        mentorId: selMentorEf,
        mentoradoId: selMentoradoEf,
        mentor: t.mentor,
        mentorado: t.mentorado,
      });
    });
    return () => {
      viva = false;
    };
  }, [selMentorEf, selMentoradoEf]);

  // rank/temas só valem pra seleção que os gerou — troca de seleção zera a
  // leitura até a nova resposta chegar (nada de sugestão stale piscando)
  const rankMentoresEf =
    selMentoradoEf && rankMentores?.para === selMentoradoEf
      ? rankMentores.rank
      : null;
  const rankMentoradosEf =
    selMentorEf && rankMentorados?.para === selMentorEf
      ? rankMentorados.rank
      : null;
  // seleção feita mas o rank ainda não chegou → só o bloco de sugestões
  // mostra a linha "buscando"; a lista fixa embaixo nunca some
  const carregandoMentores = selMentoradoEf != null && rankMentoresEf === null;
  const carregandoMentorados = selMentorEf != null && rankMentoradosEf === null;
  const temasParEf =
    selMentorEf &&
    selMentoradoEf &&
    temasPar?.mentorId === selMentorEf &&
    temasPar?.mentoradoId === selMentoradoEf
      ? temasPar
      : null;
  // loading de decisão unificado: sugestão pendente no lado oposto OU os
  // temas do par ainda não chegaram — o rodapé cobre o "selecionei e ainda
  // não sei" inteiro, não só um sub-bloco
  const carregandoDecisao =
    carregandoMentores ||
    carregandoMentorados ||
    (selMentorEf != null && selMentoradoEf != null && temasParEf === null);

  // ————— derivação do modo Parear —————
  const tetoDe = (id: string) => {
    const p = mentoresDpp.find((m) => m.id === id);
    if (!p) return 1;
    return tetoMentor(p, mentorProfiles[id], "dpp");
  };
  const usadasDe = (id: string) => ocupacao[`${id}:dpp`] ?? 0;
  // espera do candidato no Parear — mesma régua do "há N dias" da fila;
  // quem chega sem carimbo ordena pro fim (porEspera da fila faz igual)
  const esperaDe = (id: string) => esperaDesdePorId?.[id] ?? null;
  const esperaTxtDe = (id: string) => {
    const d = esperaDe(id);
    return d ? textoEspera(d, agoraMs) : null;
  };
  const msEsperaDe = (id: string) => {
    const d = esperaDe(id);
    return d ? Date.parse(d) : Infinity;
  };
  // listas FIXAS: a ordem não muda quando o rank semântico chega; as
  // sugestões vivem num bloco próprio no topo, não reordenam a lista.
  // Mentorados por espera primeiro (a fila é promessa por ordem de
  // chegada); mentores por vagas livres, espera antes do alfabético
  const mentoradosLivresOrd = [...mentoradosLivres].sort(
    (a, b) =>
      msEsperaDe(a.id) - msEsperaDe(b.id) || comparaNome(a.nome, b.nome)
  );
  const mentoresOrd = [...mentoresDpp].sort(
    (a, b) =>
      tetoDe(b.id) - usadasDe(b.id) - (tetoDe(a.id) - usadasDe(a.id)) ||
      msEsperaDe(a.id) - msEsperaDe(b.id) ||
      comparaNome(a.nome, b.nome)
  );
  // sugestões: ranqueados acima do limiar na ordem do rank — bloco
  // próprio acima da lista fixa, com "carregar mais" em lotes de
  // SUG_POR_VEZ. O selo na lista fixa marca quem também aparece no bloco.
  const idsSugMentores = (rankMentoresEf ?? [])
    .filter((r) => r.similaridade >= SUG_SIM_MIN)
    .map((r) => r.id);
  const idsSugMentorados = (rankMentoradosEf ?? [])
    .filter((r) => r.similaridade >= SUG_SIM_MIN)
    .map((r) => r.id);
  const sugeridosMentores = new Set(idsSugMentores);
  const sugeridosMentorados = new Set(idsSugMentorados);
  // meta da linha é a mesma no bloco de sugestões e na lista fixa — a
  // pessoa não muda de cara conforme aparece num lugar ou outro
  const metaMentorado = (m: Mentorado) =>
    [semHistorico.has(m.id) ? "remanejo" : null, m.ong_origem ?? m.origem]
      .filter(Boolean)
      .join(" · ") || null;
  const metaMentor = (id: string) => {
    const livres = tetoDe(id) - usadasDe(id);
    return `${usadasDe(id)}/${tetoDe(id)}${
      livres <= 0 ? " · sem vaga" : ` · ${livres} ${livres === 1 ? "vaga" : "vagas"}`
    }`;
  };
  const mentorSelObj = mentoresDpp.find((m) => m.id === selMentorEf) ?? null;
  const mentoradoSelObj =
    mentoradosLivres.find((m) => m.id === selMentoradoEf) ?? null;
  const mpSel = mentorSelObj ? mentorProfiles[mentorSelObj.id] : undefined;
  const mentorLotado =
    mentorSelObj != null && usadasDe(mentorSelObj.id) >= tetoDe(mentorSelObj.id);

  // status real dos documentos devidos do jovem — mesma régua dos badges
  // da lista: menor deve os dois (o próprio termo e a autorização do
  // responsável, que o documento_path também quita), maior só o termo.
  // Cada "assinado" resolve a sua ponta; o que falta vira aviso antes
  // de formar a dupla (a autorização é o gate jurídico do menor).
  const docsSel = mentoradoSelObj
    ? assinaturas?.[mentoradoSelObj.id]
    : undefined;
  const docsJovem = mentoradoSelObj
    ? docsDevidosMentorado(mentoradoSelObj).map(
        (slug): { slug: SlugDocMentorado; status: DocJovemStatus } => ({
          slug,
          status: docOkMentorado(mentoradoSelObj, slug, docsSel)
            ? "assinado"
            : docsSel?.pendente.includes(slug)
              ? "enviado"
              : "nao_emitido",
        })
      )
    : undefined;

  // o par veio de uma sugestão semântica — seja o mentor sugerido pro
  // jovem marcado, seja o jovem sugerido pro mentor
  const sugeridoSemantico =
    (selMentorEf != null && sugeridosMentores.has(selMentorEf)) ||
    (selMentoradoEf != null && sugeridosMentorados.has(selMentoradoEf));

  // ————— recorte do card: busca por nome + chip de turma (REALIZA-446) —————
  // debounce 300ms — mesmo padrão da busca da lista (REALIZA-318)
  useEffect(() => {
    const t = setTimeout(() => setBuscaDebounced(busca), 300);
    return () => clearTimeout(t);
  }, [busca]);
  const qBusca = buscaDebounced.trim();

  const mapas: MapasTurma = mapasTurma ?? {
    duplas: [],
    inscricoes: [],
    papeisEscopo: [],
  };
  // alvo de filiação — mentorado basta o id; mentor precisa de role+papeis
  // (a regra "especialista sem DPP não espera par" mora na derivação)
  const alvoDe = (lado: "mentor" | "mentorado", id: string): AlvoPessoa | null =>
    lado === "mentorado"
      ? { tipo: "mentorado", id }
      : (() => {
          const p = pessoasPorId.get(id) ?? mentoresDpp.find((m) => m.id === id);
          return p
            ? { tipo: "profile", id: p.id, role: p.role, papeis: p.papeis }
            : null;
        })();
  const turmasItem = (lado: "mentor" | "mentorado", id: string): string[] => {
    const a = alvoDe(lado, id);
    return a ? turmasDePessoa(a, mapas).map((t) => t.turma) : [];
  };
  // turmas presentes no pool ATIVO (a contagem do chip é de pessoas, não de
  // linhas — quem tem duas turmas conta nas duas)
  const poolTurma: { lado: "mentor" | "mentorado"; id: string }[] =
    modo === "fila"
      ? [
          ...mentorados.map((p) => ({ lado: "mentorado" as const, id: p.id })),
          ...mentores.map((p) => ({ lado: "mentor" as const, id: p.id })),
        ]
      : [
          ...mentoradosLivres.map((m) => ({
            lado: "mentorado" as const,
            id: m.id,
          })),
          ...mentoresDpp.map((m) => ({ lado: "mentor" as const, id: m.id })),
        ];
  const turmasContagem = new Map<string, number>();
  let semTurmaN = 0;
  for (const p of poolTurma) {
    const ts = turmasItem(p.lado, p.id);
    if (!ts.length) {
      semTurmaN++;
      continue;
    }
    for (const t of new Set(ts))
      turmasContagem.set(t, (turmasContagem.get(t) ?? 0) + 1);
  }
  const turmasPresentes = [...turmasContagem.keys()].sort((a, b) =>
    b.localeCompare(a, "pt-BR", { numeric: true })
  );
  // deep-state defensivo: turma escolhida que não existe mais no pool cai
  // no neutro em vez de esvaziar as colunas sem explicação
  const turmaSelEf =
    turmaSel === SEM_TURMA
      ? semTurmaN > 0
        ? SEM_TURMA
        : null
      : turmaSel && turmasPresentes.includes(turmaSel)
        ? turmaSel
        : null;

  const filtroAtivo = qBusca !== "" || turmaSelEf != null;
  const filtroOk = (lado: "mentor" | "mentorado", id: string, nome: string) => {
    if (qBusca && !(fuzzyMatch(qBusca, nome)?.score ?? 0)) return false;
    if (turmaSelEf == null) return true;
    const ts = turmasItem(lado, id);
    return turmaSelEf === SEM_TURMA
      ? ts.length === 0
      : ts.includes(turmaSelEf);
  };
  const mentoradosVis = mentorados.filter((p) =>
    filtroOk("mentorado", p.id, p.nome)
  );
  const mentoresVis = mentores.filter((p) => filtroOk("mentor", p.id, p.nome));
  const mentoradosLivresVis = mentoradosLivresOrd.filter((m) =>
    filtroOk("mentorado", m.id, m.nome)
  );
  const mentoresOrdVis = mentoresOrd.filter((m) =>
    filtroOk("mentor", m.id, m.nome)
  );
  // sugestões seguem o mesmo recorte da lista fixa — filtradas ANTES do
  // slice, senão o "carregar mais" contava sugestão que o recorte escondeu
  const idsSugMentoradosVis = idsSugMentorados.filter((id) => {
    const m = mentoradosLivres.find((x) => x.id === id);
    return m != null && filtroOk("mentorado", m.id, m.nome);
  });
  const idsSugMentoresVis = idsSugMentores.filter((id) => {
    const m = mentoresDpp.find((x) => x.id === id);
    return m != null && filtroOk("mentor", m.id, m.nome);
  });
  const sugObjsMentoradosVis = idsSugMentoradosVis
    .slice(0, sugMentorados)
    .map((id) => mentoradosLivres.find((m) => m.id === id))
    .filter((m): m is Mentorado => m != null);
  const sugObjsMentoresVis = idsSugMentoresVis
    .slice(0, sugMentores)
    .map((id) => mentoresDpp.find((m) => m.id === id))
    .filter((m): m is Profile => m != null);
  const poolAtivo =
    modo === "fila" ? total : mentoradosLivres.length + mentoresDpp.length;
  const mostraFiltro =
    poolAtivo >= FILTRO_ITENS_MIN || turmasPresentes.length > 1;

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <section
        ref={abrirPeloLink}
        id="aguardando-par"
        aria-labelledby="fila-espera-titulo"
        className="scroll-mt-20 rounded-xl bg-card shadow-[var(--shadow-border)] overflow-hidden"
      >
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 sm:px-5">
          <Collapsible.Trigger
            aria-expanded={open}
            className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
              <span id="fila-espera-titulo" className="text-sm font-semibold">
                Aguardando par
              </span>
              {/* a contagem separa os dois lados — "3 mentorados · 2
                  mentores com vaga" responde o que falta pra parear, não
                  só quantos esperam */}
              <span className="text-xs text-muted-foreground tabular-nums">
                {total === 0
                  ? "Ninguém aguardando"
                  : `${mentorados.length} ${
                      mentorados.length === 1 ? "mentorado" : "mentorados"
                    } · ${mentores.length} ${
                      mentores.length === 1
                        ? "mentor com vaga"
                        : "mentores com vaga"
                    }`}
              </span>
            </span>
            <CaretDown
              aria-hidden
              size={16}
              className={cn(
                "shrink-0 transition-transform duration-200",
                open && "rotate-180"
              )}
            />
          </Collapsible.Trigger>
          {open && (
            <div
              role="group"
              aria-label="Modo do card"
              className="flex shrink-0 rounded-[0.875rem] bg-muted p-1 shadow-[var(--trilho)]"
            >
              {(["fila", "parear"] as const).map((m) => (
                <Button
                  key={m}
                  type="button"
                  variant="ghost"
                  aria-pressed={modo === m}
                  onClick={() => setModo(m)}
                  className={cn(
                    "h-auto min-h-11 rounded-[0.625rem] px-3 py-1.5 text-sm md:h-auto md:pointer-fine:min-h-8",
                    modo === m
                      ? "bg-(--tecla-fundo) font-semibold text-foreground shadow-[var(--tecla)] hover:bg-(--tecla-fundo)"
                      : "text-muted-foreground"
                  )}
                >
                  {m === "fila" ? "Fila" : "Parear"}
                </Button>
              ))}
            </div>
          )}
        </div>

        <Collapsible.Panel
          keepMounted
          className="h-[var(--collapsible-panel-height)] overflow-hidden opacity-100 transition-[height,opacity] duration-200 data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 [&[hidden]:not([hidden='until-found'])]:hidden"
        >
          <div className="px-4 pb-4 sm:px-5">
            {/* recorte do card: busca por nome + chip de turma — só aparece
                quando o recorte ajuda (fila longa ou mais de uma turma) */}
            {mostraFiltro && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3">
                <div className="relative min-w-[9rem] flex-1 sm:max-w-56">
                  <MagnifyingGlass
                    aria-hidden
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    ref={refBusca}
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar por nome"
                    aria-label="Buscar na fila por nome"
                    className="pl-9"
                  />
                </div>
                {(turmasPresentes.length > 0 || semTurmaN > 0) && (
                  <FilterChipRow
                    role="group"
                    aria-label="Filtrar a fila por turma"
                    className="min-w-0 flex-1"
                  >
                    <Button
                      type="button"
                      variant="outline"
                      aria-pressed={turmaSelEf == null}
                      onClick={() => setTurmaSel(null)}
                      className={cn("h-auto", filterChipCls(turmaSelEf == null))}
                    >
                      Todas
                    </Button>
                    {turmasPresentes.map((t) => (
                      <Button
                        key={t}
                        type="button"
                        variant="outline"
                        aria-pressed={turmaSel === t}
                        onClick={() =>
                          setTurmaSel(turmaSel === t ? null : t)
                        }
                        className={cn("h-auto", filterChipCls(turmaSel === t))}
                      >
                        {turmaCurta(t)}
                        <span className="tabular-nums">
                          {" "}
                          · {turmasContagem.get(t)}
                        </span>
                      </Button>
                    ))}
                    {semTurmaN > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        aria-pressed={turmaSel === SEM_TURMA}
                        onClick={() =>
                          setTurmaSel(
                            turmaSel === SEM_TURMA ? null : SEM_TURMA
                          )
                        }
                        className={cn(
                          "h-auto",
                          filterChipCls(turmaSel === SEM_TURMA)
                        )}
                      >
                        Sem turma
                        <span className="tabular-nums"> · {semTurmaN}</span>
                      </Button>
                    )}
                  </FilterChipRow>
                )}
                {filtroAtivo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setBusca("");
                      setTurmaSel(null);
                    }}
                  >
                    Limpar
                  </Button>
                )}
              </div>
            )}
            {/* troca de estado do kit: o painel entrante recebe o foco — o
                "Parear agora" que disparou desmonta junto com a fila */}
            <FadeTroca chave={modo} foco>
              {modo === "fila" ? (
                total === 0 ? (
                  <div className="flex flex-col items-center gap-1.5 py-8 text-center">
                    <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
                      <UsersThree aria-hidden size={18} />
                    </span>
                    <p className="text-sm font-medium">Todo mundo pareado</p>
                    <p className="max-w-sm text-sm text-muted-foreground">
                      Quando uma inscrição chegar ou um mentor abrir vaga, a
                      espera aparece aqui, com quanto tempo a pessoa aguarda.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* "o que falta pra parear" — um lado vazio não é só uma
                        coluna quieta, é a explicação do bloqueio e o atalho
                        pra resolver */}
                    {mentorados.length > 0 && mentores.length === 0 && (
                      <p className="flex items-start gap-1.5 text-sm text-[var(--warn-text)]">
                        <Warning
                          aria-hidden
                          size={14}
                          className="mt-0.5 shrink-0"
                        />
                        <span>
                          Tem mentorado esperando, mas nenhum mentor com vaga
                          livre agora. No Parear, selecione um mentor cheio pra
                          comparar afinidade e{" "}
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={() => setModo("parear")}
                            className="-my-2 sm:my-0"
                          >
                            aumentar a capacidade dele →
                          </Button>
                        </span>
                      </p>
                    )}
                    {mentores.length > 0 && mentorados.length === 0 && (
                      <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                        <Info aria-hidden size={14} className="mt-0.5 shrink-0" />
                        <span>
                          Há {mentores.length}{" "}
                          {mentores.length === 1
                            ? "mentor com vaga"
                            : "mentores com vaga"}
                          , mas nenhum mentorado aguardando. A próxima
                          inscrição ou remanejo aparece aqui.
                        </span>
                      </p>
                    )}
                    <div
                      // re-key no container: trocar o recorte re-anima as
                      // linhas (mesma régua do enter de lista)
                      key={`fila-${qBusca}|${turmaSelEf}`}
                      className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2"
                    >
                      <FilaColuna
                        titulo="Mentorados"
                        itens={mentoradosVis}
                        totalBruto={mentorados.length}
                        filtrando={filtroAtivo}
                        lado="mentorado"
                        vazio="Nenhum mentorado aguardando."
                        mentoradosPorId={mentoradosPorId}
                        pessoasPorId={pessoasPorId}
                        semHistorico={semHistorico}
                        euNome={euNome}
                        agoraMs={agoraMs}
                        onParear={iniciarParear}
                      />
                      <FilaColuna
                        titulo="Mentores com vaga"
                        itens={mentoresVis}
                        totalBruto={mentores.length}
                        filtrando={filtroAtivo}
                        lado="mentor"
                        vazio="Nenhum mentor com vaga livre."
                        mentoradosPorId={mentoradosPorId}
                        pessoasPorId={pessoasPorId}
                        semHistorico={semHistorico}
                        euNome={euNome}
                        agoraMs={agoraMs}
                        onParear={iniciarParear}
                      />
                    </div>
                    <div className="flex justify-end pt-1">
                      <Button size="sm" variant="outline" onClick={() => setModo("parear")}>
                        <ArrowsLeftRight size={15} aria-hidden />
                        Parear agora
                      </Button>
                    </div>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  <div
                    key={`parear-${qBusca}|${turmaSelEf}`}
                    className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-2"
                  >
                    <ParearColuna
                      rotulo="Mentorados livres"
                      vazio={
                        filtroAtivo
                          ? "Nenhum mentorado nesse recorte."
                          : "Nenhum mentorado livre pra parear."
                      }
                      carregandoSugestoes={carregandoMentorados}
                      sugestoes={
                        <BlocoSugestoes
                          carregando={carregandoMentorados}
                          total={idsSugMentoradosVis.length}
                          restantes={
                            idsSugMentoradosVis.length -
                            sugObjsMentoradosVis.length
                          }
                          onVerMais={() =>
                            setSugMentorados((v) => v + SUG_POR_VEZ)
                          }
                        >
                          {sugObjsMentoradosVis.map((m, i) => (
                            <ParearLinha
                              key={m.id}
                              indice={i}
                              selecionado={selMentoradoEf === m.id}
                              onSelecionar={() =>
                                setSelMentorado(
                                  selMentoradoEf === m.id ? null : m.id
                                )
                              }
                              nome={m.nome}
                              avatarPath={m.avatar_path}
                              papel="mentorado"
                              selo="sugerido"
                              meta={metaMentorado(m)}
                              destaqueMeta={esperaTxtDe(m.id)}
                            />
                          ))}
                        </BlocoSugestoes>
                      }
                    >
                      {mentoradosLivresVis.map((m, i) => (
                        <ParearLinha
                          key={m.id}
                          indice={i}
                          selecionado={selMentoradoEf === m.id}
                          onSelecionar={() =>
                            setSelMentorado(
                              selMentoradoEf === m.id ? null : m.id
                            )
                          }
                          nome={m.nome}
                          avatarPath={m.avatar_path}
                          papel="mentorado"
                          selo={
                            sugeridosMentorados.has(m.id)
                              ? "sugerido"
                              : undefined
                          }
                          meta={metaMentorado(m)}
                          destaqueMeta={esperaTxtDe(m.id)}
                        />
                      ))}
                    </ParearColuna>
                    <ParearColuna
                      rotulo="Mentores DPP"
                      vazio={
                        filtroAtivo
                          ? "Nenhum mentor nesse recorte."
                          : "Nenhum mentor DPP ativo."
                      }
                      carregandoSugestoes={carregandoMentores}
                      sugestoes={
                        <BlocoSugestoes
                          carregando={carregandoMentores}
                          total={idsSugMentoresVis.length}
                          restantes={
                            idsSugMentoresVis.length - sugObjsMentoresVis.length
                          }
                          onVerMais={() =>
                            setSugMentores((v) => v + SUG_POR_VEZ)
                          }
                        >
                          {sugObjsMentoresVis.map((m, i) => (
                            <ParearLinha
                              key={m.id}
                              indice={i}
                              selecionado={selMentorEf === m.id}
                              onSelecionar={() =>
                                setSelMentor(selMentorEf === m.id ? null : m.id)
                              }
                              nome={m.nome}
                              avatarPath={m.avatar_path}
                              papel="mentor"
                              selo="sugerido"
                              meta={metaMentor(m.id)}
                            />
                          ))}
                        </BlocoSugestoes>
                      }
                    >
                      {mentoresOrdVis.map((m, i) => (
                        <ParearLinha
                          key={m.id}
                          indice={i}
                          selecionado={selMentorEf === m.id}
                          onSelecionar={() =>
                            setSelMentor(selMentorEf === m.id ? null : m.id)
                          }
                          nome={m.nome}
                          avatarPath={m.avatar_path}
                          papel="mentor"
                          selo={
                            sugeridosMentores.has(m.id) ? "sugerido" : undefined
                          }
                          meta={metaMentor(m.id)}
                        />
                      ))}
                    </ParearColuna>
                  </div>

                  {mentorSelObj && mentorLotado && (
                    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-[var(--warn-text)]">
                      <Warning size={14} aria-hidden className="shrink-0" />
                      {mentorSelObj.nome.split(" ")[0]} está sem vaga (
                      {usadasDe(mentorSelObj.id)}/{tetoDe(mentorSelObj.id)} duplas
                      em andamento). Se a afinidade fechar,{" "}
                      <CapacidadeMentorDialog
                        mentorId={mentorSelObj.id}
                        nome={mentorSelObj.nome}
                        atual={tetoDe(mentorSelObj.id)}
                        emUso={usadasDe(mentorSelObj.id)}
                        trilha="dpp"
                        trigger={
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="-my-2 sm:my-0"
                          >
                            aumentar capacidade →
                          </Button>
                        }
                      />
                    </p>
                  )}

                  {mentorSelObj && mentoradoSelObj ? (
                    <AfinidadePar
                      temasMentor={temasParEf?.mentor}
                      temasMentorado={temasParEf?.mentorado}
                      docsJovem={docsJovem}
                      sugeridoSemantico={sugeridoSemantico}
                      mentor={{
                        id: mentorSelObj.id,
                        nome: mentorSelObj.nome,
                        interesses: mentorSelObj.interesses,
                        cidade: mentorSelObj.cidade,
                        uf: mentorSelObj.uf,
                        genero: mentorSelObj.genero ?? null,
                        cor_raca: mentorSelObj.cor_raca ?? null,
                        pref_genero_par: mentorSelObj.pref_genero_par ?? null,
                        motivacao: mentorSelObj.motivacao ?? null,
                        disponibilidade: mpSel?.disponibilidade ?? null,
                        trilha: "dpp",
                        areas: mpSel?.areas ?? null,
                      }}
                      mentorado={{
                        id: mentoradoSelObj.id,
                        nome: mentoradoSelObj.nome,
                        interesses: mentoradoSelObj.interesses,
                        cidade: mentoradoSelObj.cidade,
                        uf: mentoradoSelObj.uf,
                        genero: mentoradoSelObj.genero ?? null,
                        cor_raca: mentoradoSelObj.cor_raca ?? null,
                        pref_genero_par: mentoradoSelObj.pref_genero_par ?? null,
                        motivacao: mentoradoSelObj.motivacao ?? null,
                        objetivos: mentoradoSelObj.objetivos,
                        escolaridade: mentoradoSelObj.escolaridade,
                        data_nascimento: mentoradoSelObj.data_nascimento,
                        disponibilidade: mentoradoSelObj.disponibilidade ?? null,
                      }}
                    />
                  ) : selMentorEf || selMentoradoEf ? null : (
                    <p className="text-sm text-muted-foreground">
                      Toque num jovem e num mentor pra comparar interesses,
                      cor/raça, preferências e agenda antes de formar a dupla.
                    </p>
                  )}

                  {/* rodapé de decisão sempre visível: o que falta (ou quem é
                      o par pronto) à esquerda, a ação primária à direita — a
                      coord não varre as duas colunas atrás do botão */}
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border/60 pt-3">
                    <p
                      aria-live="polite"
                      className="min-w-0 text-sm text-muted-foreground"
                    >
                      {carregandoDecisao ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkle
                            aria-hidden
                            size={14}
                            className="animate-pulse"
                          />
                          Buscando sugestões e comparando afinidade…
                        </span>
                      ) : mentorSelObj && mentoradoSelObj ? (
                        <>
                          Par pronto:{" "}
                          <span className="font-medium text-foreground">
                            {mentoradoSelObj.nome.split(" ")[0]} +{" "}
                            {mentorSelObj.nome.split(" ")[0]}
                          </span>
                        </>
                      ) : selMentoradoEf || selMentorEf ? (
                        `Falta escolher ${
                          selMentoradoEf ? "o mentor" : "o mentorado"
                        }.`
                      ) : (
                        "Nenhum lado escolhido ainda."
                      )}
                    </p>
                    <NovaDuplaDialog
                      mentorIdInicial={selMentorEf}
                      mentoradoIdInicial={selMentoradoEf}
                      trigger={
                        <Button
                          size="sm"
                          disabled={!mentorSelObj || !mentoradoSelObj}
                        >
                          <ArrowsLeftRight size={15} aria-hidden />
                          Formar dupla
                        </Button>
                      }
                    />
                  </div>
                </div>
              )}
            </FadeTroca>
          </div>
        </Collapsible.Panel>
      </section>
    </Collapsible.Root>
  );
}

function FilaColuna({
  titulo,
  itens,
  totalBruto,
  filtrando,
  lado,
  vazio,
  mentoradosPorId,
  pessoasPorId,
  semHistorico,
  euNome,
  agoraMs,
  onParear,
}: {
  titulo: string;
  itens: FilaItem[];
  /** contagem do lado sem recorte — sob filtro a coluna mostra "X de Y" */
  totalBruto: number;
  /** recorte ativo — coluna zerada vira "nada nesse recorte", não vazio de verdade */
  filtrando: boolean;
  lado: "mentor" | "mentorado";
  vazio: string;
  mentoradosPorId: ReadonlyMap<string, Mentorado>;
  pessoasPorId: ReadonlyMap<string, Profile>;
  semHistorico: ReadonlySet<string>;
  euNome?: string | null;
  agoraMs: number;
  onParear: (lado: "mentor" | "mentorado", id: string) => void;
}) {
  // min-w-0: a coluna cede largura ao grid em vez de herdar o nowrap da linha
  return (
    <div className="min-w-0 space-y-1">
      <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground tabular-nums">
        {lado === "mentorado" ? (
          <Student aria-hidden size={14} />
        ) : (
          <UsersThree aria-hidden size={14} />
        )}
        {titulo} (
        {filtrando && itens.length !== totalBruto
          ? `${itens.length} de ${totalBruto}`
          : itens.length}
        )
      </p>
      {itens.length === 0 ? (
        <p className="px-1 py-3 text-sm text-muted-foreground">
          {filtrando && totalBruto > 0 ? "Nada nesse recorte." : vazio}
        </p>
      ) : (
        <ul className="divide-y divide-border/60">
          {itens.map((p, i) => (
            <FilaLinha
              key={p.id}
              p={p}
              indice={i}
              lado={lado}
              mentoradosPorId={mentoradosPorId}
              pessoasPorId={pessoasPorId}
              semHistorico={semHistorico}
              euNome={euNome}
              agoraMs={agoraMs}
              onParear={onParear}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

/** Miolo visual da linha — avatar + nome + meta, compartilhado entre a
 *  linha-link da fila e a linha-botão do parear. */
function LinhaConteudo({
  nome,
  avatarPath,
  papel,
  meta,
  destaqueMeta,
}: {
  nome: string;
  avatarPath: string | null | undefined;
  papel?: PapelVisual;
  meta: string | null;
  /** prefixo do meta em destaque (o "há N dias" da espera) */
  destaqueMeta?: string | null;
}) {
  return (
    <>
      <Avatar
        nome={nome}
        src={avatarPath ? avatarPublicUrl(avatarPath) : null}
        papel={papel}
        size={30}
      />
      <span className="min-w-0">
        {/* nome quebra linha em vez de truncar (título de item não trunca) */}
        <span className="block break-words text-sm font-medium underline-offset-4 transition-colors group-hover:underline">
          {nome}
        </span>
        <span
          className="block truncate text-xs text-muted-foreground"
          title={meta || undefined}
        >
          {destaqueMeta && (
            <span className="font-medium text-foreground">
              {destaqueMeta}
              {meta ? " · " : ""}
            </span>
          )}
          {meta || (!destaqueMeta ? "cadastro sem data de inscrição" : "")}
        </span>
      </span>
    </>
  );
}

/** Linha da fila — avatar+nome linkam pra ficha, meta carrega espera +
 *  origem (+ vagas do mentor), WhatsApp no canto e o "parear" como atalho
 *  pro modo Parear já com a pessoa marcada. */
function FilaLinha({
  p,
  indice,
  lado,
  mentoradosPorId,
  pessoasPorId,
  semHistorico,
  euNome,
  agoraMs,
  onParear,
}: {
  p: FilaItem;
  indice: number;
  lado: "mentor" | "mentorado";
  mentoradosPorId: ReadonlyMap<string, Mentorado>;
  pessoasPorId: ReadonlyMap<string, Profile>;
  semHistorico: ReadonlySet<string>;
  euNome?: string | null;
  agoraMs: number;
  onParear: (lado: "mentor" | "mentorado", id: string) => void;
}) {
  const primeiroNome = p.nome.trim().split(/\s+/)[0];
  const espera = p.desde ? textoEspera(p.desde, agoraMs) : null;
  const resto = [
    p.origem,
    p.vagas != null
      ? `${p.vagas} ${p.vagas === 1 ? "vaga livre" : "vagas livres"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const meta = [resto].filter(Boolean).join(" · ") || null;
  return (
    <li
      className="animate-enter flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 sm:flex-nowrap sm:py-2"
      style={{ "--i": Math.min(indice, 10) } as CSSProperties}
    >
      <Link
        href={`/pessoas/${p.id}`}
        prefetch={false}
        aria-label={`Abrir perfil de ${p.nome}`}
        className="group -my-1 flex min-w-[12rem] flex-1 basis-48 items-center gap-2.5 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LinhaConteudo
          nome={p.nome}
          avatarPath={p.avatar_path}
          papel={
            lado === "mentorado"
              ? "mentorado"
              : lado === "mentor"
                ? "mentor"
                : undefined
          }
          meta={meta}
          destaqueMeta={espera}
        />
      </Link>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {/* "parear" é a ação da linha — rótulo visível, não ícone de canto
            que só o leitor de tela anunciava */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Parear ${primeiroNome}`}
          onClick={() => onParear(lado, p.id)}
          className="shrink-0"
        >
          <ArrowsLeftRight size={14} aria-hidden />
          Parear
        </Button>
        <WhatsAppRapido
          icone
          destinos={[
            {
              rotulo: `Chamar ${primeiroNome} no WhatsApp`,
              telefone: p.whatsapp,
              mensagem: msgAguardandoPar(lado, p.nome, euNome ?? undefined),
              t: "contato",
            },
          ]}
        />
        {/* ⋯ direto na fila — quem aguarda par é exatamente quem precisa de
            edição/saída; mesma guarda de exclusão das linhas principais */}
        {lado === "mentorado"
          ? (() => {
              const m = mentoradosPorId.get(p.id);
              return m ? (
                <MentoradoActions
                  mentorado={m}
                  temDupla={false}
                  duplaVivaId={null}
                />
              ) : null;
            })()
          : (() => {
              const pr = pessoasPorId.get(p.id);
              return pr ? (
                <PessoaActions
                  pessoa={pr}
                  podeExcluir={!pr.user_id && !semHistorico.has(p.id)}
                />
              ) : null;
            })()}
      </div>
    </li>
  );
}

/** Bloco de sugestões semânticas — fora do scroll da lista fixa, ela
 *  não desce quando o rank chega. No loading ainda não há dado: uma
 *  linha fina sinaliza a busca sem roubar o lugar da lista (antes a
 *  coluna inteira virava esqueleto — sumia até a linha recém-selecionada
 *  do outro lado). */
function BlocoSugestoes({
  carregando,
  total,
  restantes,
  onVerMais,
  children,
}: {
  carregando: boolean;
  total: number;
  restantes: number;
  onVerMais: () => void;
  children: React.ReactNode;
}) {
  if (carregando)
    return (
      <p className="flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground">
        <Sparkle size={12} aria-hidden className="animate-pulse" />
        Buscando sugestões pela afinidade…
      </p>
    );
  if (total === 0) return null;
  return (
    <div className="shrink-0 pb-1.5">
      <p className="flex items-center gap-1.5 px-2 pb-0.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        <Sparkle size={12} aria-hidden />
        {total} {total === 1 ? "sugerido" : "sugeridos"} pela afinidade
      </p>
      {/* o bloco tem teto próprio — muitas sugestões rolam internamente em
          vez de comer o orçamento de altura da lista fixa */}
      <ul className="scroll-fina max-h-36 divide-y divide-border/60 overflow-y-auto pr-1">{children}</ul>
      {restantes > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onVerMais}
          className="h-auto w-full py-1.5 text-sm text-muted-foreground"
        >
          Carregar mais sugestões ({restantes})
        </Button>
      )}
    </div>
  );
}

/** Coluna do modo Parear — radiogroup em dois planos dentro de UM teto de
 *  altura só: sugestões pinadas no topo (rank semântico, scroll próprio) e
 *  a lista fixa completa embaixo rolando no que sobrar. As duas colunas
 *  dividem o mesmo orçamento — antes as sugestões somavam em cima do
 *  max-h da lista e a coluna sem sugestão esticava com espaço vazio. */
function ParearColuna({
  rotulo,
  vazio,
  carregandoSugestoes,
  sugestoes,
  children,
}: {
  rotulo: string;
  vazio: string;
  carregandoSugestoes?: boolean;
  sugestoes?: React.ReactNode;
  children: React.ReactNode;
}) {
  const itens = Array.isArray(children) ? children.length : children ? 1 : 0;
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-sm font-medium text-muted-foreground">{rotulo}</p>
      <div
        role="radiogroup"
        aria-label={rotulo}
        aria-busy={carregandoSugestoes || undefined}
        className="flex max-h-[28rem] flex-col"
      >
        {sugestoes}
        {itens === 0 ? (
          <p className="px-1 py-3 text-sm text-muted-foreground">{vazio}</p>
        ) : (
          <ul className="scroll-fina min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto pr-1">
            {children}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Linha selecionável do Parear — o radio propriamente dito. Selecionada
 *  ganha o anel da marca e um check; o clique repete pra desselecionar.
 *  `selo` é a marca do ranqueamento semântico — chip discreto, nunca um
 *  número (similaridade de cosseno não é porcentagem de compatibilidade). */
function ParearLinha({
  nome,
  avatarPath,
  papel,
  meta,
  destaqueMeta,
  selo,
  selecionado,
  onSelecionar,
  indice,
}: {
  nome: string;
  avatarPath: string | null | undefined;
  papel?: PapelVisual;
  meta: string | null;
  /** prefixo do meta em destaque — o "há N dias" da espera no parear */
  destaqueMeta?: string | null;
  selo?: string;
  selecionado: boolean;
  onSelecionar: () => void;
  indice: number;
}) {
  return (
    <li
      className="animate-enter"
      style={{ "--i": Math.min(indice, 10) } as CSSProperties}
    >
      <Button
        type="button"
        variant="ghost"
        role="radio"
        aria-checked={selecionado}
        onClick={onSelecionar}
        className={cn(
          "group h-auto w-full justify-start whitespace-normal rounded-lg px-2 py-2 text-left md:h-auto",
          selecionado
            ? "bg-[var(--brand-lime)]/15 ring-1 ring-[var(--brand-lime)]/60 hover:bg-[var(--brand-lime)]/20"
            : selo
              ? "bg-[var(--brand-lime)]/[0.05] hover:bg-[var(--brand-lime)]/10"
              : null
        )}
      >
        <LinhaConteudo
          nome={nome}
          avatarPath={avatarPath}
          papel={papel}
          meta={meta}
          destaqueMeta={destaqueMeta}
        />
        {selo && (
          <span className="ml-auto shrink-0 rounded-full border border-[var(--brand-lime)]/60 bg-[var(--brand-lime)]/15 px-2 py-0.5 text-[11px] font-medium leading-4 text-foreground">
            {selo}
          </span>
        )}
        {selecionado && (
          <Check
            size={16}
            weight="bold"
            aria-hidden
            className={cn("shrink-0 text-foreground", selo ? "ml-1" : "ml-auto")}
          />
        )}
      </Button>
    </li>
  );
}
