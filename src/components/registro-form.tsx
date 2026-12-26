"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CaretLeft,
  CaretRight,
  CheckCircle,
  LockSimple,
  Paperclip,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { marcaAcaoPropria } from "@/lib/acao-propria";
import { salvarRegistro } from "@/lib/actions";
import { abrirAncoraRegistro } from "@/lib/ancora-registro";
import { demoAtivoClient } from "@/lib/demo/shared";
import { faltaConteudoRegistro } from "@/lib/registro-minimo";
import {
  atualizarTentativa,
  concluirTentativa,
  iniciarTentativa,
} from "@/lib/tentativa-registro";
import {
  ATIVIDADES_ENCONTRO,
  formatDiaMes,
  formatTamanho,
  toDateStr,
  type PassoGuia,
} from "@/lib/ciclo";
import { mesmaSessao, type ProximoRegistro } from "@/lib/registro-contexto";
import type {
  Dificuldade,
  Encaminhamento,
  ProximoPasso,
  Registro,
  RegistroAnexo,
  Trilha,
} from "@/lib/types";
import { ESCOLHA_IRMA } from "@/components/ui/escolha";
import { cn } from "@/lib/utils";
import {
  ACCEPT_ANEXO,
  AnexosRegistro,
  enviarAnexo,
  recusaDoAnexo,
} from "@/components/anexos-registro";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { DicaLiza, marcarAcaoFeita } from "@/components/guia-liza";
import { Etapa, FadeTroca, useTrocaDeEtapa } from "@/components/ui/etapa";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { novoUuid } from "@/lib/uuid";
import { listaEncontros } from "@/lib/plano-combinado";
import { META_PASSOS_PLANO } from "@/lib/plano-em-dia.data";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type Enc = { id: string; descricao: string; responsavel: "mentor" | "mentorado"; prazo: string };

// sem items o trigger fechado mostra o value cru do enum ("aprendizagem")
const DIFICULDADE_OPCOES = [
  ["nenhuma", "Não"],
  ["aprendizagem", "De aprendizagem"],
  ["participacao", "De participação"],
  ["comportamental", "De comportamento"],
  ["organizacao", "De organização ou rotina"],
  ["outro", "Outra"],
] as const;

/** Chip de escolha única sobre um radio `sr-only` — o `relative` no label
 *  prende o input ali, senão o foco rolaria pra outro ponto da página. */
const CHIP = ESCOLHA_IRMA;

const RESPONSAVEL_OPCOES: Record<string, string> = {
  mentorado: "Mentorado",
  mentor: "Mentor",
};

// encontros.duracao_min — o guia fixa 1h por sessão, mas o registro é onde a
// duração real é informada (default 60 = o que o banco já assume)
export const REGISTRO_DURACAO_OPCOES: Record<string, string> = {
  "30": "30 min",
  "45": "45 min",
  "60": "1h",
  "90": "1h30",
  "120": "2h",
  "150": "2h30",
  "180": "3h",
  "240": "4h",
};

/** ISO do banco → valor do input datetime-local no fuso do programa
 *  (America/Sao_Paulo é UTC-3 fixo — mesma régua do parseDataHora). */
function paraDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

const ETAPAS = ["Como foi", "O que fizeram", "Combinados"] as const;

/** Rascunho local do form — autosave no localStorage pra refresh não perder tudo. */
type RegistroDraft = {
  savedAt: string;
  tema: string;
  ferramenta: string;
  duracaoMin: string;
  dataRealizada?: string;
  reflexoes: string;
  observacoes: string;
  atividades: string[];
  atividadeOutro: string;
  avaliacao: string;
  dificuldade: string;
  dificuldadeDetalhe: string;
  proximoPasso: string;
  proximoPassoDetalhe: string;
  precisaApoio: boolean;
  /** Encontros marcados como cobertos pela mesma sessão — rascunhos antigos
   *  não têm o campo. */
  cobertos?: number[];
  encaminhamentos: Enc[];
  concluirIds: string[];
};

/** Reads another encounter's saved draft — the double-session chain uses it
 *  to overlay shared fields without wiping partial work the mentor started. */
function rascunhoDoEncontro(encontroId: string): RegistroDraft | null {
  try {
    const raw = localStorage.getItem(`registro-draft-${encontroId}`);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && typeof d === "object" ? (d as RegistroDraft) : null;
  } catch {
    return null;
  }
}

export function RegistroForm({
  encontroId,
  duplaId,
  evento,
  trilha = null,
  registro = null,
  combinadosPendentes,
  combinadosDoRegistro,
  onSaved,
  embutido = false,
  origem,
  proximosRegistros = null,
  cobertura = null,
  sessaoGrupo = null,
  titulo = true,
  irParaAposSalvar,
  onEncadear,
  encontroDataHora = null,
  guia = null,
}: {
  encontroId: string;
  duplaId: string;
  /** Passo do guia da trilha — título/instrumentos (DPP) ou foco (especialista). */
  evento: PassoGuia | null;
  /** Trilha da dupla — decide a linha de privacidade (K6). Quando o host não
   *  repassa (ficha), o form resolve sozinho pela dupla. */
  trilha?: Trilha | null;
  registro?: Registro | null;
  /** data_hora agendada do encontro — default do campo "data em que
   *  aconteceu" no registro novo; host sem a row deixa o campo vazio e o
   *  servidor mantém o fallback atual. */
  encontroDataHora?: string | null;
  /** Encaminhamentos da dupla ainda não feitos (status !== "feito"), por prazo. */
  combinadosPendentes?: Encaminhamento[];
  /** Combinados gravados por ESTE registro (só edição) — hidratam a etapa 3
   *  com o id do banco, que volta no submit pro salvarRegistro casar por id. */
  combinadosDoRegistro?: Encaminhamento[];
  /** Chamado após toda gravação bem-sucedida — ex.: fechar o host. */
  onSaved?: () => void;
  /** Dentro de outra superfície (modal): sem moldura nem título próprios —
   *  o host fornece ambos. */
  embutido?: boolean;
  /** Telemetria (REALIZA-217): a superfície que abriu o form. Os hosts
   *  derivam de `encontro.origem` ("externo" = retroativo); sem a prop o
   *  form infere do `registro` (edição) — nunca afeta comportamento. */
  origem?: "novo" | "retroativo";
  /** Encontros ainda devendo registro, em ordem de nº (REALIZA-397): o
   *  pós-save oferece "Registrar o Nº também?" pro primeiro que a sessão
   *  NÃO cobriu — a cobertura já deu o registro dele. O clique abre a linha
   *  do encontro pela âncora `#registrar-{id}`; quando os dois foram no
   *  mesmo dia, os campos compartilhados já vão pelo rascunho. */
  proximosRegistros?: ProximoRegistro[] | null;
  /** Passos do guia que esta sessão pode cobrir junto (007 US11) — o
   *  checkbox marca nºs e cada um ganha o próprio registro com o mesmo
   *  conteúdo no salvarRegistro. Só criação DPP recebe (edição e trilha
   *  especialista ficam de fora). */
  cobertura?: { numero: number; titulo: string }[] | null;
  /** Demais membros do grupo sessao_id DESTE encontro (sessão planejada,
   *  018): entram travados na cobertura — grupo fechado, o servidor une
   *  mesmo sem checkbox, então a tela nasce marcada e não desmarca. */
  sessaoGrupo?: { numero: number; titulo: string }[] | null;
  /** Título interno "Registro do encontro" — a rota dedicada passa `false`
   *  porque o `h1` da página já nomeia a tarefa. */
  titulo?: boolean;
  /** Destino do "Concluir" quando o host tem uma URL própria: `replace`
   *  sem `refresh` (evita a corrida entre navegação e re-render). */
  irParaAposSalvar?: string;
  /** Encadear no próximo encontro: o rascunho compartilhado é gravado aqui e
   *  a navegação é do host (rota) — sem ele, o form segue escrevendo o hash
   *  da ficha (fallback do PR1). */
  onEncadear?: (encontroId: string) => void;
  /** Fatos da fala da Liza (038): só a rota de registro passa. */
  guia?: { jovem: string; registros: number } | null;
}) {
  // edição nasce com os combinados já gravados pelo registro — o id de
  // banco viaja na linha e volta no submit (o Adicionar usa uuid local,
  // que não casa nada no servidor e cai no insert)
  const [encaminhamentos, setEncaminhamentos] = useState<Enc[]>(() =>
    (combinadosDoRegistro ?? []).map((c) => ({
      id: c.id,
      descricao: c.descricao,
      responsavel: c.responsavel,
      prazo: c.prazo ?? "",
    }))
  );
  const [concluirIds, setConcluirIds] = useState<Set<string>>(new Set());
  const [dificuldade, setDificuldade] = useState(registro?.dificuldade ?? "nenhuma");
  const [proximoPasso, setProximoPasso] = useState(registro?.proximo_passo ?? "continuar");
  // duracao_min mora em `encontros`, não em `registros` — o form não recebe o
  // encontro, então o default é o padrão do guia (60). O salvarRegistro grava.
  const [duracaoMin, setDuracaoMin] = useState("60");
  // data em que aconteceu de fato — nasce na data_hora agendada e o mentor
  // corrige quando o encontro remarcado só se realizou dias depois
  const dataRealizadaPadrao = paraDatetimeLocal(encontroDataHora);
  const [dataRealizada, setDataRealizada] = useState(dataRealizadaPadrao);
  // sessão combinada (018): nºs marcados como cobertos — controlado pra o
  // aviso de prática reagir na hora e a duração sugerir 2h no primeiro check.
  // O grupo planejado nasce dentro: a sessão dele já está decidida no plano
  const [cobertosSel, setCobertosSel] = useState<Set<number>>(
    () => new Set((sessaoGrupo ?? []).map((g) => g.numero))
  );
  // par de passos adjacentes onde o de baixo pede prática (META 4–8): a
  // fusão na mesma sessão apaga a semana de exercício entre eles — aviso
  // pedagógico em duas partes, a marcação é a decisão consciente
  const sessaoCortaPratica = (() => {
    if (evento?.numero == null || cobertosSel.size === 0) return null;
    const grupo = new Set([evento.numero, ...cobertosSel]);
    const pares = [...grupo]
      .filter(
        (n) =>
          META_PASSOS_PLANO[n]?.exige === "pratica" && grupo.has(n + 1)
      )
      .sort((a, b) => a - b)
      .map((n) => `${n} e ${n + 1}`);
    return pares.length ? pares.join("; ") : null;
  })();
  const [restored, setRestored] = useState<RegistroDraft | null>(null);
  // avaliacao é o único obrigatório não-textual — erro inline pt-BR em vez do
  // balão nativo do browser (que nem indica qual campo faltou)
  const [erroAvaliacao, setErroAvaliacao] = useState(false);
  // régua mínima de conteúdo: o erro mora ao lado das atividades
  const [erroConteudo, setErroConteudo] = useState<string | null>(null);
  // wizard de 3 etapas pelo kit (ui/etapa): slide direcional + foco no
  // heading novo pós-commit — as etapas seguem montadas sob `hidden`
  const { etapa, direcao, irPara, tituloEtapaRef } =
    useTrocaDeEtapa<HTMLHeadingElement>(ETAPAS.length);
  const [pending, start] = useTransition();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const addEncRef = useRef<HTMLButtonElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoredOnce = useRef(false);
  // num desmonte o formRef já foi zerado quando o cleanup passivo roda — o
  // elemento destacado sobrevive aqui e o FormData ainda lê os campos dele
  const ultimoForm = useRef<HTMLFormElement | null>(null);
  // save bem-sucedido desmonta o form (criação vira card, edição recolhe) —
  // sem a flag o flush de desmonte regravaria o rascunho recém-limpo
  const salvoOk = useRef(false);
  const draftKey = `registro-draft-${encontroId}`;
  const hojeStr = toDateStr(new Date());
  // capturado no mount: na demo o rascunho não existe — nem lido nem gravado,
  // pro que um visitante digita não sobrar pro próximo (o flush de desmonte
  // roda depois do cookie ir embora, por isso não dá pra checar na hora)
  const [demo] = useState(demoAtivoClient);
  // etapa pós-save (K1): evidências anexadas no mesmo fluxo — o form vira a
  // tela "registro salvo" com o uploader. Só na criação (edição já tem o
  // bloco de anexos do host)
  const [posSave, setPosSave] = useState<{
    registroId: string;
    autorId: string;
    aviso?: string;
    /** o que já subiu do passo 3 — identidade estável enquanto a etapa
     *  vive (o AnexosRegistro deriva a lista da prop + deltas otimistas) */
    anexos: RegistroAnexo[];
    /** arquivos do passo 3 que não subiram — o uploader fica logo abaixo */
    falhas: number;
    /** chain target for a double session (REALIZA-397): the shared fields
     *  captured at save time — the next form opens prefilled through its
     *  own draft, each registro still saved independently */
    chain?: {
      encontroId: string;
      numero: number;
      /** ausente quando os encontros foram em dias diferentes */
      shared?: {
        duracaoMin: string;
        dataRealizada: string;
        avaliacao: string;
        dificuldade: string;
        proximoPasso: string;
      };
    };
  } | null>(null);
  // evidências escolhidas no passo 3 do registro NOVO — ficam no navegador
  // até o save: o FK do anexo exige a row do registro, então elas sobem
  // logo depois dele, no mesmo gesto de "Salvar registro"
  const [arquivos, setArquivos] = useState<File[]>([]);
  const arquivoRef = useRef<HTMLInputElement>(null);
  // "Concluir" num host sem onSaved (ficha) recolhe num "salvo" mínimo —
  // o refresh que vem em seguida troca o card; voltar pro form vazio leria
  // como registro perdido
  const [fechado, setFechado] = useState(false);
  // trilha pra linha de privacidade (K6) — quando o host não repassa
  const [trilhaForm, setTrilhaForm] = useState<Trilha | null>(trilha);
  // substantivo dos rótulos: "sessão" na trilha esp, "encontro" na DPP
  const sessao = trilhaForm === "especialista";
  // tema/instrumento são fatos do roteiro quando ele existe — o registro
  // carrega os valores sem cobrar digitação. Um desvio já salvo (ou um
  // rascunho legado) segue preservado no hidden; criar desvio novo não é
  // gesto do fluxo principal
  const temaRoteiro = evento ? (evento.foco ?? evento.titulo) : "";
  const instrumentosRoteiro = evento?.instrumentos.join(", ") ?? "";
  const temaManual = restored?.tema?.trim() || registro?.tema?.trim() || "";
  const ferramentaManual =
    restored?.ferramenta?.trim() || registro?.ferramenta?.trim() || "";

  // ---------- telemetria do preenchimento (REALIZA-217, fase 1) ----------
  // Uma linha por abertura do form; fire-and-forget — a RPC pode falhar ou
  // nunca resolver sem custo pro mentor. A origem resolve do `registro`
  // (edição) ou da prop que os hosts derivam de `encontro.origem` —
  // "externo" nasce no RegistrarRetroativoDialog (catch-up de encontro que
  // já rolou); o default é o fluxo novo.
  const tentativaId = useRef<string | null>(null);
  const tentativaIniciada = useRef(false);
  // marco zero da duração: o cliente mede (o server só carimba `inicio`) —
  // "quanto tempo o form ficou aberto até o salvar", o número da issue
  const inicioMs = useRef<number>(0);
  // tempo acumulado por passo do wizard — o estado `etapa` é 0-based, mas
  // no payload a chave casa com o "Passo N de 3" da interface
  const etapasMs = useRef<Record<number, number>>({});
  const etapaDesde = useRef<number>(0);
  const etapaMedida = useRef(0);
  // atividade desde a última batida — o heartbeat só sai se algo mudou
  const telemetriaDirty = useRef(false);
  // relógios de duração: inicializados no efeito (não no render) pra não
  // violar a pureza do React Compiler; o efeito roda antes de qualquer
  // interação que possa salvar
  useEffect(() => {
    const agora = Date.now();
    inicioMs.current = agora;
    etapaDesde.current = agora;
  }, []);

  /** {1..3: ms} das etapas — inclui o parcial da etapa corrente, pra última
   *  batida antes do abandono já contar o passo em andamento. */
  const etapasSnapshot = useCallback((): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(etapasMs.current)) {
      out[k] = Math.round(v);
    }
    const corrente = etapaMedida.current + 1;
    out[String(corrente)] = Math.round(
      (out[String(corrente)] ?? 0) + Date.now() - etapaDesde.current
    );
    return out;
  }, []);

  // abertura do form = uma tentativa. O id pode chegar depois das
  // primeiras interações — o flush ao resolver não perde a atividade que
  // já aconteceu (telemetriaDirty cobre a janela)
  useEffect(() => {
    // o form recusado (registro && !onSaved → null, mais abaixo) nunca
    // renderiza — contar tentativa poluiria a métrica com sessão fantasma
    if (demo || tentativaIniciada.current || (registro && onSaved == null)) return;
    tentativaIniciada.current = true;
    const o = registro ? "edicao" : (origem ?? "novo");
    iniciarTentativa(duplaId, encontroId, o)
      .then((id) => {
        tentativaId.current = id;
        if (id && telemetriaDirty.current) {
          telemetriaDirty.current = false;
          atualizarTentativa(id, etapasSnapshot());
        }
      })
      .catch(() => {});
  }, [demo, duplaId, encontroId, registro, origem, onSaved, etapasSnapshot]);

  // troca de passo: fecha a fatia da etapa anterior e já manda a batida —
  // a etapa em que o mentor desiste é o dado que o redesign precisa
  useEffect(() => {
    const agora = Date.now();
    const anterior = etapaMedida.current;
    etapasMs.current[anterior + 1] =
      (etapasMs.current[anterior + 1] ?? 0) + agora - etapaDesde.current;
    etapaDesde.current = agora;
    etapaMedida.current = etapa;
    telemetriaDirty.current = true;
    atualizarTentativa(tentativaId.current, etapasSnapshot());
  }, [etapa, etapasSnapshot]);

  // batida a cada 15s COM atividade — `ultima_atividade` é o sinal de
  // vida; abandono se mede pelo silêncio depois dela. Aba escondida tem o
  // intervalo estrangulado pelo browser: a batida do visibilitychange é a
  // que fecha a sessão no mobile (trocar de app é o fim real do
  // preenchimento)
  useEffect(() => {
    if (demo) return;
    const batida = () => {
      if (!telemetriaDirty.current || salvoOk.current) return;
      telemetriaDirty.current = false;
      atualizarTentativa(tentativaId.current, etapasSnapshot());
    };
    const timer = setInterval(batida, 15_000);
    const onHidden = () => {
      if (document.visibilityState === "hidden") batida();
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [demo, etapasSnapshot]);

  // host não passou a trilha (ex.: ficha monta o form só com ids) — busca
  // direto na dupla, uma vez. Sem ela a linha de privacidade fica neutra
  useEffect(() => {
    if (trilhaForm != null || demo) return;
    import("@/lib/supabase/client")
      .then(({ createClient }) =>
        createClient().from("duplas").select("trilha").eq("id", duplaId).single()
      )
      .then(({ data }) => {
        if (data?.trilha) setTrilhaForm(data.trilha as Trilha);
      })
      // sem rede, a linha de privacidade segue neutra
      .catch(() => {});
  }, [trilhaForm, demo, duplaId]);

  // ---------- rascunho local ----------

  // inputs nativos disparam onChange no form; selects Base UI e botões de
  // adicionar/remover linha não — por isso o autosave também roda no efeito
  // abaixo, a cada mudança de estado
  const saveDraftNow = useCallback(() => {
    if (demo) return;
    try {
      if (salvoOk.current) return;
      const form = formRef.current ?? ultimoForm.current;
      if (!form) return;
      ultimoForm.current = form;
      const fd = new FormData(form);
      const draft: RegistroDraft = {
        savedAt: new Date().toISOString(),
        tema: String(fd.get("tema") ?? ""),
        ferramenta: String(fd.get("ferramenta") ?? ""),
        duracaoMin: String(fd.get("duracao_min") ?? ""),
        dataRealizada: String(fd.get("data_realizada") ?? ""),
        reflexoes: String(fd.get("reflexoes") ?? ""),
        observacoes: String(fd.get("observacoes") ?? ""),
        atividades: fd.getAll("atividade").map(String),
        atividadeOutro: String(fd.get("atividade_outro") ?? ""),
        avaliacao: String(fd.get("avaliacao") ?? ""),
        dificuldade: String(fd.get("dificuldade") ?? ""),
        dificuldadeDetalhe: String(fd.get("dificuldade_detalhe") ?? ""),
        proximoPasso: String(fd.get("proximo_passo") ?? ""),
        proximoPassoDetalhe: String(fd.get("proximo_passo_detalhe") ?? ""),
        precisaApoio: fd.get("precisa_apoio") === "on",
        // o grupo planejado nasce marcado — só o que o mentor somou conta
        cobertos: [...cobertosSel].filter(
          (n) => !(sessaoGrupo ?? []).some((g) => g.numero === n)
        ),
        encaminhamentos,
        concluirIds: [...concluirIds],
      };
      const vazio =
        !draft.tema && !draft.ferramenta && !draft.reflexoes && !draft.observacoes &&
        !draft.atividades.length && !draft.atividadeOutro && !draft.avaliacao &&
        !draft.dificuldadeDetalhe && !draft.proximoPassoDetalhe && !draft.precisaApoio &&
        !draft.cobertos?.length &&
        (!draft.dificuldade || draft.dificuldade === "nenhuma") &&
        (!draft.proximoPasso || draft.proximoPasso === "continuar") &&
        (!draft.duracaoMin || draft.duracaoMin === "60") &&
        (!draft.dataRealizada || draft.dataRealizada === dataRealizadaPadrao) &&
        !draft.encaminhamentos.some((t) => t.descricao.trim()) &&
        !draft.concluirIds.length;
      // rascunho vazio não vale guardar (e evita banner fantasma na próxima abertura)
      if (vazio) {
        // o replay de mount do StrictMode (dev) roda o flush de desmonte
        // antes do restore ler o rascunho — apagar aqui sumiria um rascunho
        // que este form nem chegou a carregar (o semeado pelo "Registrar o
        // Nº também" é o caso real: nasce no clique anterior à navegação)
        if (!restoredOnce.current && !registro) return;
        localStorage.removeItem(draftKey);
      } else localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      // modo privado pode negar localStorage — falha silenciosa é ok aqui
    }
  }, [demo, draftKey, encaminhamentos, concluirIds, cobertosSel, sessaoGrupo, registro, dataRealizadaPadrao]);

  const scheduleSave = useCallback(() => {
    // toda mudança no form passa por aqui — a mesma marca alimenta o
    // heartbeat da telemetria (atividade desde a última batida)
    telemetriaDirty.current = true;
    // guarda o form a cada mudança — o flush de desmonte pode precisar dele
    // depois que o formRef for desanexado
    ultimoForm.current = formRef.current ?? ultimoForm.current;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(saveDraftNow, 500);
  }, [saveDraftNow]);

  useEffect(() => {
    scheduleSave();
  }, [scheduleSave, dificuldade, proximoPasso, duracaoMin, dataRealizada]);

  // a versão atual do save pro cleanup de desmonte (efeito com [] capturaria
  // a primeira — o ref sempre aponta pra última)
  const saveDraftNowRef = useRef(saveDraftNow);
  useEffect(() => {
    saveDraftNowRef.current = saveDraftNow;
  }, [saveDraftNow]);

  // desmonte: grava o rascunho na hora em vez de só cancelar o timer — os
  // últimos <500ms de digitação não se perdem numa navegação pra fora
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveDraftNowRef.current();
    };
  }, []);

  // restaura o rascunho uma única vez, só em form novo — com registro salvo o
  // form já nasce preenchido e o rascunho não se aplica. O timeout tira os
  // setStates do corpo síncrono do efeito (storage é sistema externo)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (demo || restoredOnce.current || registro) return;
      restoredOnce.current = true;
      try {
        const raw = localStorage.getItem(draftKey);
        if (!raw) return;
        const d = JSON.parse(raw) as Partial<RegistroDraft>;
        const form = formRef.current;
        if (!form || !d || typeof d !== "object") return;
        const setVal = (name: string, v: string | undefined) => {
          const el = form.elements.namedItem(name);
          if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
            el.value = v ?? "";
          }
        };
        setVal("tema", d.tema);
        setVal("atividade_outro", d.atividadeOutro);
        setVal("reflexoes", d.reflexoes);
        setVal("observacoes", d.observacoes);
        const atividades = Array.isArray(d.atividades) ? d.atividades : [];
        form.querySelectorAll<HTMLInputElement>('input[name="atividade"]').forEach((el) => {
          el.checked = atividades.includes(el.value);
        });
        form.querySelectorAll<HTMLInputElement>('input[name="avaliacao"]').forEach((el) => {
          el.checked = el.value === d.avaliacao;
        });
        const apoio = form.elements.namedItem("precisa_apoio");
        if (apoio instanceof HTMLInputElement) apoio.checked = d.precisaApoio === true;
        setCobertosSel(
          new Set([
            ...(sessaoGrupo ?? []).map((g) => g.numero),
            // nº que deixou de ser oferecido (já registrado por fora) cai
            ...(Array.isArray(d.cobertos) ? d.cobertos : []).filter((n) =>
              (cobertura ?? []).some((c) => c.numero === n)
            ),
          ])
        );
        setDificuldade((d.dificuldade || "nenhuma") as Dificuldade);
        setProximoPasso((d.proximoPasso || "continuar") as ProximoPasso);
        // fora das faixas conhecidas (rascunho editado à mão) cai no default —
        // valor solto renderizaria cru no Select
        setDuracaoMin(
          typeof d.duracaoMin === "string" && d.duracaoMin in REGISTRO_DURACAO_OPCOES
            ? d.duracaoMin
            : "60"
        );
        setDataRealizada(
          typeof d.dataRealizada === "string" && d.dataRealizada
            ? d.dataRealizada
            : dataRealizadaPadrao
        );
        setEncaminhamentos(
          (Array.isArray(d.encaminhamentos) ? d.encaminhamentos : [])
            .filter((t) => t && typeof t === "object" && typeof t.id === "string")
            .map((t) => ({
              id: t.id,
              descricao: String(t.descricao ?? ""),
              responsavel: t.responsavel === "mentor" ? ("mentor" as const) : ("mentorado" as const),
              prazo: String(t.prazo ?? ""),
            }))
        );
        // ignora ids de combinados que já não estão pendentes (feitos por outra via)
        const pendentes = new Set((combinadosPendentes ?? []).map((c) => c.id));
        const ids = Array.isArray(d.concluirIds) ? d.concluirIds : [];
        setConcluirIds(new Set(ids.filter((id) => pendentes.has(id))));
        setRestored({
          savedAt: new Date().toISOString(),
          tema: "", ferramenta: "", duracaoMin: "", dataRealizada: "", reflexoes: "", observacoes: "",
          atividades: [], atividadeOutro: "", avaliacao: "",
          dificuldade: "", dificuldadeDetalhe: "",
          proximoPasso: "", proximoPassoDetalhe: "",
          precisaApoio: false, encaminhamentos: [], concluirIds: [],
          ...d,
        });
      } catch {
        // rascunho corrompido ou storage indisponível — ignora
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [demo, draftKey, registro, combinadosPendentes, dataRealizadaPadrao, cobertura, sessaoGrupo]);

  function discardDraft() {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // storage indisponível — segue o jogo
    }
    formRef.current?.reset();
    setDificuldade(registro?.dificuldade ?? "nenhuma");
    setProximoPasso(registro?.proximo_passo ?? "continuar");
    setDuracaoMin("60");
    setDataRealizada(dataRealizadaPadrao);
    setEncaminhamentos([]);
    setConcluirIds(new Set());
    setCobertosSel(new Set((sessaoGrupo ?? []).map((g) => g.numero)));
    setErroAvaliacao(false);
    setErroConteudo(null);
    setRestored(null);
  }

  // o portão da avaliação foca o campo que faltou — a agenda de foco do hook
  // entrega depois do commit, com a etapa 1 já fora do `hidden`
  function focarAvaliacao() {
    const campo = formRef.current?.querySelector<HTMLElement>(
      'input[name="avaliacao"]'
    );
    campo?.focus({ preventScroll: true });
    // pergunta e erro juntos no meio da tela, longe do topo e do rodapé fixos
    campo?.closest("fieldset")?.scrollIntoView?.({ block: "center" });
  }

  function cobrarAvaliacao() {
    setErroAvaliacao(true);
    // Enter/submit fora da etapa 1 devolve o mentor pra lá — na própria
    // etapa 1 o mesmo irPara resolve o pendente na hora, sem navegar
    irPara(0, focarAvaliacao);
  }

  function focarConteudo() {
    const grupo = formRef.current?.querySelector<HTMLElement>(
      "[data-campo='atividades']"
    );
    grupo
      ?.querySelector<HTMLElement>("[role='checkbox']")
      ?.focus({ preventScroll: true });
    grupo?.scrollIntoView?.({ block: "center" });
  }

  function avancar() {
    const form = formRef.current;
    if (etapa === 0 && (!form || !new FormData(form).get("avaliacao"))) {
      cobrarAvaliacao();
      return;
    }
    irPara(etapa + 1);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Enter num input das etapas 1–2 avança, não salva — o submit implícito
    // do browser chega aqui por qualquer campo de texto
    if (etapa < ETAPAS.length - 1) {
      avancar();
      return;
    }
    const fd = new FormData(e.currentTarget);
    if (!fd.get("avaliacao")) {
      cobrarAvaliacao();
      return;
    }
    setErroAvaliacao(false);
    fd.set("encontro_id", encontroId);
    fd.set("dupla_id", duplaId);
    encaminhamentos
      .filter((t) => t.descricao.trim())
      .forEach((t) =>
        fd.append(
          "encaminhamento",
          JSON.stringify({ id: t.id, descricao: t.descricao, responsavel: t.responsavel, prazo: t.prazo })
        )
      );
    // edição: a lista acima é a COMPLETA (hidratada do registro) — só com
    // essa marca o servidor apaga o que sumiu. Form de registro novo nunca
    // manda: se outra aba já gravou o registro, o salvar vira edição no
    // servidor e não pode derrubar combinados que este form nem carregou
    if (registro) fd.append("combinados_completos", "1");
    // só manda ids que ainda aparecem como pendentes (a lista pode ter mudado)
    const pendentes = new Set((combinadosPendentes ?? []).map((c) => c.id));
    [...concluirIds]
      .filter((id) => pendentes.has(id))
      .forEach((id) => fd.append("concluir_encaminhamento", id));
    const falta = faltaConteudoRegistro(fd);
    setErroConteudo(falta);
    if (falta) {
      irPara(1, focarConteudo);
      return;
    }
    // a sessão já cobriu esses nºs no salvarRegistro — a fila do "registrar
    // também" pula os cobertos e oferece o primeiro pendente de verdade
    const cobertosForm = new Set(
      fd.getAll("cobriu_numero").map((v) => Number(String(v)))
    );
    const proximoPendente =
      proximosRegistros?.find((p) => !cobertosForm.has(p.numero)) ?? null;
    start(async () => {
      // duração da sessão até o gesto de salvar — o round-trip da action
      // não conta como tempo de preenchimento
      const duracaoMs = Math.max(0, Date.now() - inicioMs.current);
      // adianta o download sem segurar o salvar: sem ele o registro grava
      // do mesmo jeito, só os anexos ficam pra depois
      const clienteP = registro
        ? null
        : import("@/lib/supabase/client").catch(() => null);
      try {
        const res = await salvarRegistro(fd);
        if (res?.error) toast.error(res.error);
        else {
          if (res?.aviso) {
            toast.warning("Registro salvo.", { description: res.aviso });
          } else {
            const detalhes = [
              res?.concluidos
                ? res.concluidos === 1
                  ? "1 combinado marcado como feito."
                  : `${res.concluidos} combinados marcados como feitos.`
                : null,
              res?.cobertos?.length
                ? `Também cobriu ${res.cobertos
                    .map((n) => (sessao ? `a ${n}ª sessão` : `o ${n}º encontro`))
                    .join(" e ")}.`
                : null,
            ].filter(Boolean);
            toast.success("Registro salvo.", {
              description: detalhes.length ? detalhes.join(" ") : undefined,
            });
          }
          salvoOk.current = true;
          marcaAcaoPropria();
          marcarAcaoFeita("registrar");
          if (saveTimer.current) clearTimeout(saveTimer.current);
          try {
            localStorage.removeItem(draftKey);
          } catch {
            // storage indisponível — ok
          }
          setEncaminhamentos([]);
          setConcluirIds(new Set());
          setRestored(null);
          if (registro) {
            // edição inline recolhe depois de salvar — evidências já moram
            // no bloco de anexos do host
            concluirTentativa(tentativaId.current, registro.id, duracaoMs);
            onSaved?.();
            router.refresh();
          } else {
            // K1 — criação não fecha na hora: o fluxo continua na etapa de
            // evidências (o FK do anexo exige a row já gravada). O refresh
            // fica adiado pro fechamento — se rodasse agora, hosts como o
            // detalhe do dia desmontariam este form (a linha some com o
            // "sem registro") no meio do upload
            const modulo = await clienteP;
            const reg = modulo
              ? (
                  await modulo
                    .createClient()
                    .from("registros")
                    .select("id, created_by")
                    .eq("id", res?.registroId ?? "")
                    .maybeSingle()
                ).data
              : null;
            // fecha a sessão de preenchimento mesmo sem a row à mão — a
            // duração vale mais que o link pro registro
            concluirTentativa(tentativaId.current, reg?.id ?? null, duracaoMs);
            if (reg?.id && reg.created_by) {
              // as evidências do passo 3 sobem em série — o registro já
              // está salvo, falha aqui só vira aviso com o uploader à mão
              const enviados: RegistroAnexo[] = [];
              let falhas = 0;
              for (const file of arquivos) {
                const up = await enviarAnexo(reg.id, reg.created_by, file);
                if ("row" in up) enviados.push(up.row);
                else falhas++;
              }
              setArquivos([]);
              setPosSave({
                registroId: reg.id,
                autorId: reg.created_by,
                aviso: res?.aviso,
                anexos: enviados,
                falhas,
                chain: proximoPendente
                  ? {
                      encontroId: proximoPendente.encontroId,
                      numero: proximoPendente.numero,
                      shared: mesmaSessao(
                        String(fd.get("data_realizada") ?? ""),
                        proximoPendente.dataHora
                      )
                        ? {
                            duracaoMin: String(fd.get("duracao_min") ?? "60"),
                            dataRealizada: String(fd.get("data_realizada") ?? ""),
                            avaliacao: String(fd.get("avaliacao") ?? ""),
                            dificuldade,
                            proximoPasso,
                          }
                        : undefined,
                    }
                  : undefined,
              });
            } else {
              // sem a row à mão não dá pra montar o uploader — cai no fluxo
              // antigo; evidências seguem acessíveis na ficha da dupla
              if (arquivos.length > 0) {
                toast.warning("Registro salvo, mas os arquivos não subiram.", {
                  description: "Anexe de novo pela ficha da dupla.",
                });
              }
              onSaved?.();
              router.refresh();
            }
          }
        }
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  function fecharPosSave() {
    // host com URL própria (rota dedicada): replace e nenhum refresh — o
    // refresh antigo podia competir com a navegação e trocar o toast
    if (irParaAposSalvar) {
      router.replace(irParaAposSalvar);
      return;
    }
    // host com onSaved (detalhe do dia) fecha o dialog; sem callback
    // (ficha) o form recolhe no "salvo" mínimo e o refresh troca o card
    if (onSaved) onSaved();
    else setFechado(true);
    router.refresh();
  }

  // double session (REALIZA-397): seeds the next encounter's draft with the
  // shared fields and opens its own form — the hash anchor on the ficha, or
  // the host's own navigation on the dedicated route. The draft is what
  // carries the shared fields; each encounter is saved separately.
  function encadearProximo() {
    const chain = posSave?.chain;
    if (!chain) return;
    const { shared } = chain;
    if (!demo && shared) {
      try {
        const chave = `registro-draft-${chain.encontroId}`;
        // overlay the shared fields on any existing partial draft — a draft
        // the mentor started on the target must not be wiped by the chain
        const anterior = rascunhoDoEncontro(chain.encontroId);
        const draft: RegistroDraft = {
          ...(anterior ?? {
            tema: "", ferramenta: "", reflexoes: "", observacoes: "",
            atividades: [], atividadeOutro: "",
            dificuldadeDetalhe: "", proximoPassoDetalhe: "",
            precisaApoio: false, encaminhamentos: [], concluirIds: [],
          }),
          savedAt: new Date().toISOString(),
          duracaoMin: shared.duracaoMin,
          dataRealizada: shared.dataRealizada,
          avaliacao: shared.avaliacao,
          dificuldade: shared.dificuldade,
          proximoPasso: shared.proximoPasso,
        };
        localStorage.setItem(chave, JSON.stringify(draft));
      } catch {
        // storage indisponível — o próximo form abre vazio, segue o jogo
      }
    }
    if (onEncadear) {
      onEncadear(chain.encontroId);
      return;
    }
    // a âncora vai pelo pushState patcheado (location.hash = morria no
    // write hashless do HistoryUpdater pós-action) e o realiza:hash acorda
    // o RegistroInline da linha alvo — pushState não dispara hashchange
    abrirAncoraRegistro(chain.encontroId);
    fecharPosSave();
  }

  // o form da linha é superfície de CRIAÇÃO (o inline nunca passa onSaved —
  // quem edita é o EditarRegistro, sempre com callback). Chegando registro
  // — o refresh pós-save, uma âncora velha ou a gravação em outra aba —
  // quem exibe o salvo é o RegistroDetails: null esvazia o painel e o
  // empty:hidden colapsa a faixa. Exceção: o posSave em andamento — a
  // oferta "registrar o próximo também" sobrevive ao refresh que entregou
  // o registro (o form segue montado pra isso)
  if (registro && onSaved == null && (!posSave || fechado)) return null;

  const corpoForm = (
    <form
      ref={formRef}
      onSubmit={submit}
      onChange={(e) => {
        scheduleSave();
        // preencheu o que faltava: o aviso sai sem esperar o próximo Salvar
        if (!erroConteudo) return;
        const fd = new FormData(e.currentTarget);
        if (registro) fd.append("combinados_completos", "1");
        setErroConteudo(faltaConteudoRegistro(fd));
      }}
      // a página tem outro <form> no shell (a Liza) — o e2e escopa por aqui
      data-testid="registro-form"
      className={cn(
        "space-y-5",
        !embutido && "sm:rounded-xl sm:bg-card sm:p-5 sm:shadow-[var(--shadow-border)]"
      )}
    >
      <div>
        {!embutido && titulo && (
          <p className="text-sm font-medium">
            {registro
              ? "Editar registro"
              : sessao
                ? "Registro da sessão"
                : "Registro do encontro"}
          </p>
        )}
        {/* quem lê, honesto por trilha (K6): o jovem nunca lê registros; na
            trilha de especialista o mentor DPP do jovem lê o registro
            integral (decisão 0092). Com trilha desconhecida a linha fica
            no recorte mínimo garantido — equipe sim, jovem não */}
        <p className="mt-0.5 flex items-start gap-1.5 text-sm">
          <LockSimple size={16} aria-hidden className="mt-0.5 shrink-0 text-muted-foreground" />
          {trilhaForm === "especialista"
            ? "A equipe do programa e o mentor DPP do jovem leem este registro."
            : trilhaForm === "dpp"
              ? "Só você e a equipe do programa leem este registro. O jovem não vê."
              : "A equipe do programa lê este registro. O jovem não vê."}
        </p>
      </div>

      {restored && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <span>Rascunho de {formatDiaMes(restored.savedAt)} restaurado.</span>
          <button
            type="button"
            onClick={discardDraft}
            className="-my-2 min-h-11 rounded-md px-2 font-medium text-foreground underline underline-offset-2 hover:text-muted-foreground"
          >
            Descartar rascunho
          </button>
        </div>
      )}

      {/* o form oficial é longo — wizard de 3 etapas dá noção de progresso e
          mostra um bloco por vez. Todas ficam montadas: a inativa leva
          `hidden` (inputs display:none seguem no FormData e no autosave do
          rascunho — desmontar perderia os valores não-controlados) */}
      <div className="space-y-2">
        <h3 ref={tituloEtapaRef} tabIndex={-1} className="text-sm font-medium outline-none">
          Passo {etapa + 1} de {ETAPAS.length} · {ETAPAS[etapa]}
        </h3>
        <ol className="flex gap-1" aria-label="Etapas">
          {ETAPAS.map((nome, i) => (
            <li
              key={nome}
              aria-current={i === etapa ? "step" : undefined}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                i <= etapa ? "bg-primary" : "bg-muted"
              )}
            >
              <span className="sr-only">{nome}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* uma só, fora das etapas: as três ficam montadas */}
      {guia && !registro && (
        <DicaLiza
          guia="registrar"
          parada={String(etapa + 1)}
          fatos={{ ...guia, trilha: trilhaForm }}
        />
      )}

      <Etapa ativa={etapa === 0} direcao={direcao}>
        <div className="space-y-5">
          {/* "Aconteceu como planejado?" pergunta na linguagem do mentor e
              grava no mesmo `avaliacao` de 4 pontos que alimenta trajetória
              e semáforo: melhor que o planejado = excelente, sim = boa,
              em parte = regular, não = baixa. Fica no passo 1 porque é a
              única resposta obrigatória — o portão do Avançar cobre aqui */}
          <fieldset
            className="min-w-0 space-y-2"
            aria-describedby={erroAvaliacao ? `avaliacao-erro-${encontroId}` : undefined}
            onChange={() => setErroAvaliacao(false)}
          >
            <legend className="text-sm font-medium">Aconteceu como planejado?</legend>
            <div className="flex flex-wrap gap-2">
              {(["excelente", "boa", "regular", "baixa"] as const).map((v) => (
                <label key={v} className="relative cursor-pointer">
                  <input
                    type="radio"
                    name="avaliacao"
                    value={v}
                    defaultChecked={registro?.avaliacao === v}
                    className="peer sr-only"
                  />
                  <span className={CHIP}>
                    {v === "excelente"
                      ? "Melhor que o planejado"
                      : v === "boa"
                        ? "Sim"
                        : v === "regular"
                          ? "Em parte"
                          : "Não"}
                  </span>
                </label>
              ))}
            </div>
            {erroAvaliacao && (
              <p
                id={`avaliacao-erro-${encontroId}`}
                role="alert"
                className="text-sm font-medium text-[var(--danger-text)]"
              >
                Diga se aconteceu como planejado pra continuar.
              </p>
            )}
          </fieldset>

          <div className="space-y-2 sm:max-w-xs">
            <Label id="duracao-label">
              {sessao ? "Duração da sessão" : "Duração do encontro"}
            </Label>
            <Select
              name="duracao_min"
              value={duracaoMin}
              items={REGISTRO_DURACAO_OPCOES}
              onValueChange={(v) => setDuracaoMin(v ?? "60")}
            >
              <SelectTrigger id="duracao-select" aria-labelledby="duracao-label duracao-select"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30 min</SelectItem>
                <SelectItem value="45">45 min</SelectItem>
                <SelectItem value="60">1h</SelectItem>
                <SelectItem value="90">1h30</SelectItem>
                <SelectItem value="120">2h</SelectItem>
                <SelectItem value="150">2h30</SelectItem>
                <SelectItem value="180">3h</SelectItem>
                <SelectItem value="240">4h</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {!registro && (
            <div className="space-y-2 sm:max-w-xs">
              <Label htmlFor="data-realizada">
                {sessao ? "Data em que aconteceu a sessão" : "Data em que aconteceu"}
              </Label>
              <Input
                id="data-realizada"
                type="datetime-local"
                name="data_realizada"
                value={dataRealizada}
                onChange={(e) => setDataRealizada(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Se o encontro foi remarcado, vale a data em que ele realmente aconteceu.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="reflexoes">Principais reflexões</Label>
            <Textarea
              id="reflexoes"
              name="reflexoes"
              rows={3}
              defaultValue={registro?.reflexoes ?? ""}
              placeholder={
                sessao
                  ? "Suas observações sobre a sessão, combinados e próximos passos."
                  : "Suas observações sobre o encontro, combinados e próximos passos."
              }
            />
          </div>
        </div>
      </Etapa>

      <Etapa ativa={etapa === 1} direcao={direcao}>
        <div className="space-y-5">
          {evento && (
            <>
              <input type="hidden" name="tema_roteiro" defaultValue={temaRoteiro} />
              {temaManual && (
                <input
                  key={`tema-${temaManual}`}
                  type="hidden"
                  name="tema"
                  defaultValue={temaManual}
                />
              )}
              {instrumentosRoteiro && (
                <input
                  type="hidden"
                  name="ferramenta_roteiro"
                  defaultValue={instrumentosRoteiro}
                />
              )}
              {ferramentaManual && (
                <input
                  key={`ferramenta-${ferramentaManual}`}
                  type="hidden"
                  name="ferramenta"
                  defaultValue={ferramentaManual}
                />
              )}
            </>
          )}
          <fieldset
            data-campo="atividades"
            className="min-w-0 space-y-2"
            aria-describedby={`atividades-regra-${encontroId}`}
          >
            <legend className="text-sm font-medium">
              {sessao
                ? "O que foi realizado nesta sessão"
                : "O que foi realizado neste encontro"}
            </legend>
            {erroConteudo ? (
              <p
                id={`atividades-regra-${encontroId}`}
                role="alert"
                className="text-sm font-medium text-[var(--danger-text)]"
              >
                {erroConteudo}
              </p>
            ) : (
              <p
                id={`atividades-regra-${encontroId}`}
                className="text-xs text-muted-foreground"
              >
                Marque uma ou mais. Sem atividade, escreva uma reflexão ou
                observação.
              </p>
            )}
            <div className="grid gap-x-4 sm:grid-cols-2 md:gap-y-2">
              {ATIVIDADES_ENCONTRO.map((a) => (
                <label key={a} className="flex min-h-11 items-center gap-2 text-sm cursor-pointer md:min-h-0">
                  <Checkbox
                    name="atividade"
                    value={a}
                    defaultChecked={registro?.atividades.includes(a)}
                  />
                  {a}
                </label>
              ))}
            </div>
            <Input
              name="atividade_outro"
              placeholder="Outra atividade? Escreva aqui"
              aria-label="Qual atividade"
              className="mt-1"
              defaultValue={registro?.atividades.filter((a) => !(ATIVIDADES_ENCONTRO as readonly string[]).includes(a)).join(", ") ?? ""}
            />
          </fieldset>

          {/* sessão combinada (018): o encontro físico valeu por mais de um
              passo do guia — UM registro fica na âncora cobrindo os demais,
              que viram realizado na mesma sessão (sem registro próprio).
              Só na criação: editar depois não abre caminho pra cobrir
              retroativo. Com sessão PLANEJADA (sessaoGrupo) os membros do
              grupo entram travados — fechados no plano, não se desmarcam */}
          {!registro &&
            ((cobertura?.length ?? 0) > 0 || (sessaoGrupo?.length ?? 0) > 0) && (
            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-medium">
                Vocês adiantaram outro encontro nesta conversa?
              </legend>
              <p className="text-xs text-muted-foreground">
                {sessaoGrupo && sessaoGrupo.length > 0
                  ? `Os encontros ${listaEncontros(sessaoGrupo.map((g) => g.numero))} fazem parte desta conversa. Todos contam como realizados e mostram este mesmo registro, sem repetir o texto.${
                      (cobertura ?? []).filter(
                        (c) => !sessaoGrupo.some((g) => g.numero === c.numero)
                      ).length > 0
                        ? " Se adiantaram mais algum, marque também."
                        : ""
                    }`
                  : "Só marque se sim. Todos contam como realizados e mostram este mesmo registro, sem repetir o texto."}
              </p>
              <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                {(sessaoGrupo ?? []).map((g) => (
                  <label
                    key={`grupo-${g.numero}`}
                    className="flex min-h-11 min-w-0 items-center gap-3 py-1.5 text-sm md:min-h-0"
                  >
                    <Checkbox checked disabled />
                    {/* checkbox travado não posta — o hidden carrega o nº
                        pro salvarRegistro (que uniria o grupo de qualquer
                        jeito; aqui ele também aparece no payload) */}
                    <input type="hidden" name="cobriu_numero" value={g.numero} />
                    <span className="min-w-0">
                      {g.numero}º encontro
                      {g.titulo && (
                        <span className="text-muted-foreground"> · {g.titulo}</span>
                      )}
                    </span>
                  </label>
                ))}
                {(cobertura ?? [])
                  .filter(
                    (c) =>
                      !(sessaoGrupo ?? []).some((g) => g.numero === c.numero)
                  )
                  .map((c) => (
                  <label
                    key={c.numero}
                    // min-w-0 no item do grid: sem ele o título longo força a
                    // largura da coluna em vez de quebrar linha
                    className="flex min-h-11 min-w-0 items-center gap-3 py-1.5 text-sm cursor-pointer md:min-h-0"
                  >
                    <Checkbox
                      name="cobriu_numero"
                      value={String(c.numero)}
                      checked={cobertosSel.has(c.numero)}
                      onCheckedChange={(marcado) => {
                        setCobertosSel((prev) => {
                          const next = new Set(prev);
                          if (marcado) next.add(c.numero);
                          else next.delete(c.numero);
                          return next;
                        });
                        // sessão que cobre dois passos costuma durar 2h —
                        // sugere sem tirar a escolha (só no primeiro check)
                        if (marcado && cobertosSel.size === 0 && duracaoMin === "60") {
                          setDuracaoMin("120");
                        }
                      }}
                    />
                    <span className="min-w-0">
                      {sessao ? `sessão ${c.numero}` : `${c.numero}º encontro`}
                      <span className="text-muted-foreground"> · {c.titulo}</span>
                    </span>
                  </label>
                ))}
              </div>
              {/* aviso pedagógico (018): fundir um passo de prática com o
                  seguinte apaga a semana de exercício que a trilha pede
                  entre eles — o registro cobre mesmo assim, mas a dupla
                  decide sabendo o custo */}
              {sessaoCortaPratica && (
                <p className="text-xs text-[var(--warn-text)]">
                  Os encontros {sessaoCortaPratica} pedem uma semana de prática
                  entre eles, e numa conversa só essa semana não acontece. Se
                  vocês combinaram assim, pode marcar. Anote a prática nas
                  reflexões ou num combinado.
                </p>
              )}
            </fieldset>
          )}

          {!temaRoteiro && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="tema">Tema trabalhado</Label>
              <Input
                id="tema"
                name="tema"
                placeholder="Ex.: primeiras submetas do PDM"
                defaultValue={registro?.tema ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label id="ferramenta-label">Instrumento utilizado</Label>
              {/* key remonta o select quando o rascunho chega (defaultValue novo) */}
              <Select
                key={restored ? "restored" : "base"}
                name="ferramenta"
                defaultValue={restored?.ferramenta || registro?.ferramenta || undefined}
                onValueChange={scheduleSave}
              >
                <SelectTrigger id="ferramenta-select" aria-labelledby="ferramenta-label ferramenta-select"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {(evento?.instrumentos ?? []).map((i) => (
                    <SelectItem key={i} value={i}>{i}</SelectItem>
                  ))}
                  {["PDM", "Roda da Vida", "Perguntas Eficazes", "Feedback Construtivo", "Escuta Ativa", "Modelo SMART", "Nenhum específico"]
                    .concat(restored?.ferramenta ? [restored.ferramenta] : [])
                    .concat(registro?.ferramenta ? [registro.ferramenta] : [])
                    .filter((i, idx, arr) => arr.indexOf(i) === idx)
                    .filter((i) => !(evento?.instrumentos ?? []).includes(i))
                    .map((i) => (
                      <SelectItem key={i} value={i}>{i}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          )}

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">
              Alguma dificuldade que precisa de atenção?
            </legend>
            <div className="flex flex-wrap gap-2">
              {DIFICULDADE_OPCOES.map(([v, rotulo]) => (
                <label key={v} className="relative cursor-pointer">
                  <input
                    type="radio"
                    name="dificuldade"
                    value={v}
                    checked={dificuldade === v}
                    onChange={() => setDificuldade(v)}
                    className="peer sr-only"
                  />
                  <span className={CHIP}>{rotulo}</span>
                </label>
              ))}
            </div>
            {/* montado sempre: desmontar perdia o texto digitado e o disabled
                tira o campo do FormData quando não é "outro" */}
            <Input
              name="dificuldade_detalhe"
              placeholder="Qual dificuldade?"
              aria-label="Detalhe da dificuldade"
              hidden={dificuldade !== "outro"}
              disabled={dificuldade !== "outro"}
              defaultValue={restored?.dificuldadeDetalhe ?? registro?.dificuldade_detalhe ?? ""}
            />
          </fieldset>

          <label className="flex items-start gap-3 rounded-lg border border-[var(--warn)]/40 bg-[var(--warn)]/8 px-4 py-3 text-sm cursor-pointer">
            <Checkbox
              name="precisa_apoio"
              defaultChecked={registro?.precisa_apoio}
              tom="warn"
              className="mt-0.5"
            />
            <span>
              <span className="block font-medium">Preciso de apoio da coordenação</span>
              <span className="block text-muted-foreground">
                Marque se algo passou do seu papel de mentor. Avisamos a
                coordenação ou o auxiliar executivo.
              </span>
            </span>
          </label>
        </div>
      </Etapa>

      <Etapa ativa={etapa === 2} direcao={direcao}>
        <div className="space-y-5">
          {combinadosPendentes && combinadosPendentes.length > 0 && (
            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-medium">O que já foi feito dos combinados anteriores?</legend>
              {combinadosPendentes.map((c) => {
                const vencido = c.prazo != null && c.prazo < hojeStr;
                return (
                  <label key={c.id} className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
                    <Checkbox
                      checked={concluirIds.has(c.id)}
                      onCheckedChange={(marcado) =>
                        setConcluirIds((prev) => {
                          const next = new Set(prev);
                          if (marcado) next.add(c.id);
                          else next.delete(c.id);
                          return next;
                        })
                      }
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      {c.descricao}
                      <span className="text-muted-foreground">
                        {" "}· {c.responsavel === "mentor" ? "Mentor" : "Mentorado"}
                        {c.prazo && ` · até ${formatDiaMes(c.prazo)}`}
                      </span>
                      {vencido && <span className="text-[var(--warn-text)]"> (vencido)</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}

          <fieldset className="min-w-0 space-y-2 sm:max-w-2xl">
            <legend className="text-sm font-medium">O que fazer daqui pra frente?</legend>
            <div className="flex flex-wrap gap-2">
              {([
                ["continuar", "Continuar normalmente"],
                ["reforcar", "Reforçar conteúdo"],
                ["novo_feedback", "Dar um novo retorno"],
                ["acompanhar_de_perto", "Acompanhar de perto"],
                ["conversa_individual", "Conversa individual"],
                ["outro", "Outro"],
              ] as const).map(([v, rotulo]) => (
                <label key={v} className="relative cursor-pointer">
                  <input
                    type="radio"
                    name="proximo_passo"
                    value={v}
                    checked={proximoPasso === v}
                    onChange={() => setProximoPasso(v)}
                    className="peer sr-only"
                  />
                  <span className={CHIP}>
                    {rotulo}
                  </span>
                </label>
              ))}
            </div>
            <Input
              name="proximo_passo_detalhe"
              placeholder="Qual próximo passo?"
              aria-label="Detalhe do próximo passo"
              hidden={proximoPasso !== "outro"}
              disabled={proximoPasso !== "outro"}
              defaultValue={restored?.proximoPassoDetalhe ?? registro?.proximo_passo_detalhe ?? ""}
            />
          </fieldset>

          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Novos combinados</p>
                <p className="text-xs text-muted-foreground">
                  {sessao
                    ? "O que a dupla combinou de fazer até a próxima sessão."
                    : "O que a dupla combinou de fazer até o próximo encontro."}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                ref={addEncRef}
                onClick={() => setEncaminhamentos([...encaminhamentos, { id: novoUuid(), descricao: "", responsavel: "mentorado", prazo: "" }])}
              >
                <Plus size={14} /> Adicionar combinado
              </Button>
            </div>
            {encaminhamentos.map((t) => (
              <div key={t.id} className="grid grid-cols-1 gap-2 max-sm:border-t max-sm:border-border/60 max-sm:pt-3 sm:grid-cols-[minmax(0,1fr)_130px_150px_36px]">
                <Input
                  placeholder="O que fica combinado"
                  aria-label="Descrição do combinado"
                  value={t.descricao}
                  onChange={(e) => setEncaminhamentos(encaminhamentos.map((x) => (x.id === t.id ? { ...x, descricao: e.target.value } : x)))}
                />
                <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-[minmax(0,1fr)_9rem_2.75rem] sm:contents">
                  <div className="space-y-1">
                  <p aria-hidden className="text-xs font-medium sm:sr-only">Responsável</p>
                  <Select
                    value={t.responsavel}
                    items={RESPONSAVEL_OPCOES}
                    onValueChange={(v) => setEncaminhamentos(encaminhamentos.map((x) => (x.id === t.id ? { ...x, responsavel: v as Enc["responsavel"] } : x)))}
                  >
                    <SelectTrigger aria-label="Responsável" className="min-w-0"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mentorado">Mentorado</SelectItem>
                      <SelectItem value="mentor">Mentor</SelectItem>
                    </SelectContent>
                  </Select>
                  </div>
                  <div className="space-y-1">
                  <p aria-hidden className="text-xs font-medium sm:sr-only">Prazo</p>
                  <Input
                    type="date"
                    aria-label="Prazo"
                    value={t.prazo}
                    onChange={(e) => setEncaminhamentos(encaminhamentos.map((x) => (x.id === t.id ? { ...x, prazo: e.target.value } : x)))}
                  />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="justify-self-start text-muted-foreground sm:size-9 sm:justify-self-center sm:self-end sm:px-0"
                    onClick={() => {
                      setEncaminhamentos(encaminhamentos.filter((x) => x.id !== t.id));
                      // o botão desmonta consigo — devolve o foco pro Adicionar
                      addEncRef.current?.focus();
                    }}
                  >
                    <Trash size={15} aria-hidden />
                    <span className="sm:sr-only">Remover combinado</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <Label htmlFor="observacoes">Observações do mentor</Label>
            <Textarea
              id="observacoes"
              name="observacoes"
              rows={2}
              defaultValue={registro?.observacoes ?? ""}
              placeholder="Avanços, dificuldades e pontos de atenção a acompanhar."
            />
          </div>

          {/* evidência no próprio fluxo (feedback da mentora): quem chega ao
              fim do registro já vê onde anexar. Só no registro novo — na
              edição as evidências moram no bloco do registro, no card */}
          {!registro && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Fotos e arquivos</p>
                  <p className="text-xs text-muted-foreground">
                    {sessao ? "Foto da sessão" : "Foto do encontro"}, print ou
                    atividade feita. Opcional.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  disabled={pending}
                  onClick={() => arquivoRef.current?.click()}
                >
                  <Paperclip size={14} aria-hidden /> Anexar arquivo
                </Button>
                <input
                  ref={arquivoRef}
                  type="file"
                  accept={ACCEPT_ANEXO}
                  multiple
                  hidden
                  aria-label="Escolher arquivos"
                  onChange={(e) => {
                    const escolhidos = Array.from(e.target.files ?? []);
                    // limpa pra escolher o mesmo arquivo de novo disparar onChange
                    e.target.value = "";
                    const aceitos: File[] = [];
                    for (const f of escolhidos) {
                      const recusa = recusaDoAnexo(f);
                      if (recusa) toast.error(`${f.name}: ${recusa}`);
                      else aceitos.push(f);
                    }
                    if (aceitos.length) setArquivos((l) => [...l, ...aceitos]);
                  }}
                />
              </div>
              {arquivos.length > 0 && (
                <ul className="divide-y divide-border/60 rounded-lg border">
                  {arquivos.map((f, i) => (
                    <li
                      key={`${f.name}-${f.size}-${i}`}
                      className="flex items-center gap-2 py-1 pl-3 pr-1 text-sm"
                    >
                      <Paperclip
                        size={13}
                        aria-hidden
                        className="shrink-0 text-muted-foreground"
                      />
                      <span className="min-w-0 flex-1 truncate" title={f.name}>
                        {f.name}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {formatTamanho(f.size)}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Tirar ${f.name}`}
                        disabled={pending}
                        className="size-11 shrink-0 text-muted-foreground md:size-8"
                        onClick={() =>
                          setArquivos((l) => l.filter((_, j) => j !== i))
                        }
                      >
                        <X size={14} aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </Etapa>

      {/* rodapé do wizard — sticky pra Avançar/Salvar ficarem à mão no mobile
          (o painel inline usa overflow:clip — sem scrollport, o sticky segue
          valendo pro documento). No dialog é o DialogFooter compartilhado;
          inline (ficha da dupla) mantém o offset próprio pra pular a bottom
          nav fixa do app */}
      {(() => {
        const botoes = (
          <>
            {etapa > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                className="sm:me-auto"
                onClick={() => irPara(etapa - 1)}
              >
                <CaretLeft size={14} /> Voltar
              </Button>
            )}
            {etapa < ETAPAS.length - 1 ? (
              <>
                {/* sem submit visível antes da etapa 3, Enter num input de
                    texto não teria pra onde ir — este escondido mantém a
                    submissão implícita viva, e o portão da avaliação devolve
                    pra etapa 1 */}
                <button type="submit" hidden />
                <Button type="button" size="lg" className="flex-1 sm:flex-none" onClick={avancar}>
                  Avançar <CaretRight size={14} />
                </Button>
              </>
            ) : (
              <Button type="submit" size="lg" className="flex-1 sm:flex-none" disabled={pending}>
                {pending ? "Salvando…" : registro ? "Salvar alterações" : "Salvar registro"}
              </Button>
            )}
          </>
        );
        return embutido ? (
          // no dialog o bottom-0 é do scrollport do popup — a bottom nav da
          // página fica sob o overlay e não interfere
          <DialogFooter sticky>{botoes}</DialogFooter>
        ) : (
          // pr-16 no mobile: o FAB da Liza flutua nesta mesma faixa (acima
          // da bottom-nav, 530) — a faixa direita reserva o lugar dele e o
          // Avançar/Salvar nunca nasce coberto. No md+ o footer ancora no
          // painel e o FAB vai pro canto do viewport: sem reserva. Abaixo
          // de sm o form é plano (sem a casca p-5): o sangramento -mx-5 só
          // existe onde a casca existe, senão passava 4px da calha px-4 da
          // página e abria scroll horizontal em 390px
          <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] flex items-center gap-2 border-t bg-background py-3 pr-16 sm:-mx-5 sm:-mb-5 sm:rounded-b-xl sm:bg-card sm:pl-5 sm:justify-end md:bottom-0 md:pr-5">
            {botoes}
          </div>
        );
      })()}
    </form>
  );

  // K1 — criação bem-sucedida cede a tela pra etapa de evidências no mesmo
  // container (dialog da agenda ou card inline da ficha): o FK do anexo
  // exige a row gravada, por isso a etapa existe só depois do save. Troca de
  // estado por crossfade — e o painel novo recebe o foco, senão ele caía no
  // <body> quando o form (com o Salvar clicado) desmontava
  return (
    <FadeTroca
      chave={posSave ? (fechado ? "fechado" : "pos-save") : "form"}
      foco
    >
      {posSave ? (
        fechado ? (
          <p className="py-2 text-sm text-muted-foreground">
            Registro salvo. Os arquivos ficam na ficha da dupla.
          </p>
        ) : (
          <PosSaveRegistro
            registroId={posSave.registroId}
            duplaId={duplaId}
            autorId={posSave.autorId}
            aviso={posSave.aviso}
            anexos={posSave.anexos}
            falhas={posSave.falhas}
            proximoNumero={posSave.chain?.numero ?? null}
            onEncadear={posSave.chain ? encadearProximo : undefined}
            onFechar={fecharPosSave}
            embutido={embutido}
            sessao={sessao}
          />
        )
      ) : (
        corpoForm
      )}
    </FadeTroca>
  );
}

/** Etapa final do registro novo (K1): evidências no mesmo fluxo — foto do
 *  encontro, print, atividade feita. A row já está gravada, então o
 *  uploader trabalha sobre id real; os anexos sobem pelos inserts/storage
 *  do AnexosRegistro e aparecem nos slots da ficha quando o refresh do
 *  desmonte (Concluir ou o host fechando o dialog) chega. */
function PosSaveRegistro({
  registroId,
  duplaId,
  autorId,
  aviso,
  anexos,
  falhas,
  proximoNumero = null,
  onEncadear,
  onFechar,
  embutido = false,
  sessao = false,
}: {
  registroId: string;
  duplaId: string;
  autorId: string;
  aviso?: string;
  /** evidências que já subiram do passo 3 */
  anexos: RegistroAnexo[];
  /** quantas do passo 3 não subiram */
  falhas: number;
  /** trilha esp — a dica de evidência fala "foto da sessão" */
  sessao?: boolean;
  /** double session (REALIZA-397): outro encontro da dupla ainda deve
   *  registro — o botão encadeado abre o form dele já preenchido */
  proximoNumero?: number | null;
  onEncadear?: () => void;
  onFechar: () => void;
  /** dentro de dialog o rodapé é o DialogFooter compartilhado; inline ele
      segue a barrinha própria do card */
  embutido?: boolean;
}) {
  const router = useRouter();
  useEffect(() => () => router.refresh(), [router]);
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="flex items-center gap-2 text-base font-semibold">
          <CheckCircle size={20} weight="fill" aria-hidden className="shrink-0 text-[var(--ok-text)]" />
          {anexos.length > 0
            ? `Registro salvo com ${anexos.length} ${anexos.length === 1 ? "arquivo" : "arquivos"}`
            : "Registro salvo"}
        </p>
        {falhas > 0 ? (
          <p className="text-xs text-[var(--warn-text)]">
            {falhas === 1
              ? "1 arquivo não subiu. Anexe de novo abaixo."
              : `${falhas} arquivos não subiram. Anexe de novo abaixo.`}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            A equipe do programa já consegue ler. Se quiser, anexe agora{" "}
            {sessao ? "uma foto da sessão" : "uma foto do encontro"} ou uma
            atividade feita. Dá pra fazer depois, na ficha da dupla.
          </p>
        )}
        {aviso && <p className="text-xs text-muted-foreground">{aviso}</p>}
      </div>
      <AnexosRegistro
        registroId={registroId}
        duplaId={duplaId}
        autorId={autorId}
        podeAnexar
        podeRemover
        anexos={anexos}
      />
      {embutido ? (
        <DialogFooter>
          {onEncadear && proximoNumero != null && (
            <Button type="button" variant="outline" size="lg" onClick={onEncadear}>
              Registrar também {sessao ? "a" : "o"} {proximoNumero}{sessao ? "ª sessão" : "º encontro"}
            </Button>
          )}
          <Button type="button" size="lg" onClick={onFechar}>
            Concluir
          </Button>
        </DialogFooter>
      ) : (
        <div className="flex justify-end gap-2 border-t pt-3">
          {onEncadear && proximoNumero != null && (
            <Button type="button" variant="outline" size="lg" onClick={onEncadear}>
              Registrar também {sessao ? "a" : "o"} {proximoNumero}{sessao ? "ª sessão" : "º encontro"}
            </Button>
          )}
          <Button type="button" size="lg" onClick={onFechar}>
            Concluir
          </Button>
        </div>
      )}
    </div>
  );
}
