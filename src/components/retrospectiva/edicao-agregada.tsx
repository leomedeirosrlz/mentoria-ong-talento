"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type {
  CartaoEdicao,
  CenaSpec,
  CenaSpecMomento,
} from "@/lib/retrospectiva-edicao-cenas";
import type { RetroMomento } from "@/lib/retrospectiva-momentos";
import { duracaoTexto } from "@/lib/retrospectiva-momentos";

// Renderer da edição agregada (D6): sequência de leitura contínua no
// repertório visual da retrospectiva — fundo da edição, papel claro,
// acento lima. Conector é item de apresentação na voz da Liza: cartão
// centrado com a mesma moldura de fala dela, sem chrome novo. Nada aqui
// decide conteúdo: a ordem e os textos vêm prontos do adaptador, este
// componente só apresenta.

function dataCurta(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const data = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(data.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(data);
}

function periodoTexto(
  inicio: string | null,
  fim: string | null,
): string | null {
  const a = dataCurta(inicio);
  const b = dataCurta(fim);
  if (a && b && a !== b) return `${a} a ${b}`;
  return a ?? b;
}

function MomentoCapa({ momento }: { momento: RetroMomento & { tipo: "capa" } }) {
  const periodo = periodoTexto(momento.inicio, momento.fim);
  return (
    <header className="space-y-2 border-b border-white/10 pb-6">
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#a0c644]">
        {momento.trilha === "especialista" ? "Trilha especialista" : "Mentoria"}
        {momento.emAndamento ? " em andamento" : ""}
      </p>
      <h2 className="text-2xl font-semibold tracking-tight">
        {momento.jovem ? `${momento.jovem} e ${momento.mentor}` : momento.mentor}
      </h2>
      {periodo && <p className="text-sm text-white/60">{periodo}</p>}
    </header>
  );
}

function MomentoNumeros({
  momento,
}: {
  momento: RetroMomento & { tipo: "numeros" };
}) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="text-4xl font-bold tabular-nums text-[#a0c644]">
        {momento.realizados}
      </span>
      <span className="text-sm text-white/70">
        de {momento.total} {momento.sessao ? "sessões" : "encontros"}
        {momento.duracao ? ` · ${duracaoTexto(momento.duracao)}` : ""}
      </span>
    </div>
  );
}

function MomentoTrilha({ momento }: { momento: RetroMomento & { tipo: "trilha" } }) {
  if (!momento.encontros.length) return null;
  return (
    <ul className="space-y-1.5">
      {momento.encontros.map((encontro) => (
        <li key={encontro.numero} className="flex gap-3 text-sm">
          <span className="w-14 shrink-0 tabular-nums text-white/45">
            {dataCurta(encontro.data) ?? "—"}
          </span>
          <span className="text-white/80">
            {encontro.tema ?? `${momento.sessao ? "Sessão" : "Encontro"} ${encontro.numero}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function MomentoGenerico({ item }: { item: CenaSpecMomento }) {
  const momento = item.momento;
  switch (momento.tipo) {
    case "capa":
      return <MomentoCapa momento={momento} />;
    case "numeros":
      return <MomentoNumeros momento={momento} />;
    case "trilha":
      return <MomentoTrilha momento={momento} />;
    case "registros":
      return (
        <div className="space-y-3">
          {momento.encontros.map((encontro) =>
            encontro.trechos.map((trecho, indice) => (
              <blockquote
                key={`${encontro.numero}-${indice}`}
                className="border-l-2 border-[#a0c644]/50 pl-4 text-sm leading-relaxed text-white/80"
              >
                {trecho.texto}
              </blockquote>
            )),
          )}
        </div>
      );
    case "sentimentos":
      return momento.media != null ? (
        <p className="text-sm text-white/75">
          Avaliação média dos encontros: {momento.media.toFixed(1)} de 5
        </p>
      ) : null;
    case "roda":
      return momento.deltas.length ? (
        <ul className="space-y-1 text-sm text-white/75">
          {momento.deltas.map((delta) => (
            <li key={delta.id}>
              {delta.label}: {delta.de} → {delta.para}
            </li>
          ))}
        </ul>
      ) : null;
    case "plano":
      return (
        <p className="text-sm text-white/75">
          Metas do plano: {momento.atingidas} de {momento.total} atingidas
        </p>
      );
    case "combinados":
      return momento.total ? (
        <div className="space-y-1.5">
          <p className="text-sm text-white/75">
            Combinados: {momento.feitos} de {momento.total} cumpridos
          </p>
          {momento.lista.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-white/65">
              {momento.lista.map((item, indice) => (
                <li key={indice}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      ) : null;
    case "competencias":
      return null;
    case "final":
      return (
        <p className="text-sm text-white/55">
          {momento.emAndamento
            ? "Este capítulo continua."
            : "Este capítulo se encerrou por aqui."}
        </p>
      );
    default:
      return null;
  }
}

function ItemConector({ texto }: { texto: string }) {
  return (
    <div className="flex justify-center py-2">
      <p className="max-w-md rounded-2xl border border-white/10 bg-white/5 px-6 py-4 text-center text-lg font-medium leading-snug text-[#FAF8F0]">
        {texto}
      </p>
    </div>
  );
}

function ItemCopy({ texto }: { texto: string }) {
  return (
    <p className="text-base leading-relaxed text-white/85">{texto}</p>
  );
}

function ItemCard({ payload }: { payload: CartaoEdicao }) {
  return (
    <footer className="space-y-3 rounded-3xl border border-[#a0c644]/30 bg-[#a0c644]/10 p-6 text-center">
      <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#a0c644]">
        Cartaz da edição
      </p>
      <p className="text-3xl font-bold tabular-nums">{payload.realizados}</p>
      <p className="text-sm text-white/70">
        {payload.sessoesEspecialista > 0 && payload.encontrosDpp > 0
          ? `${payload.encontrosDpp} encontros e ${payload.sessoesEspecialista} sessões`
          : payload.sessoesEspecialista > 0
            ? "sessões realizadas"
            : "encontros realizados"}
      </p>
      {payload.rotuloFase && (
        <p className="text-xs text-white/50">{payload.rotuloFase}</p>
      )}
    </footer>
  );
}

export function EdicaoAgregada({
  cenas,
  sairPara,
  ocultarFechar = false,
}: {
  cenas: CenaSpec[];
  sairPara: string;
  /** Na prévia da fila de revisão a edição aparece embutida numa página
   *  maior — o botão de fechar da leitura individual não faz sentido lá. */
  ocultarFechar?: boolean;
}) {
  const router = useRouter();
  // Quebras de capítulo pré-computadas fora do laço de render — mutar
  // variável durante o mapeamento é fora das regras de hooks do repo.
  const quebras = new Set<string>();
  {
    let capituloAtual = -1;
    for (const cena of cenas) {
      if (cena.indiceCapitulo != null) {
        if (cena.indiceCapitulo !== capituloAtual) quebras.add(cena.chave);
        capituloAtual = cena.indiceCapitulo;
      }
    }
  }
  return (
    <div
      role="region"
      aria-label="Edição da retrospectiva"
      className="relative h-full w-full overflow-y-auto bg-[#0B191B] text-[#FAF8F0]"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 78% 36% at 50% -6%, rgba(159, 199, 67, 0.11), transparent 72%)",
      }}
    >
      {!ocultarFechar && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => router.push(sairPara)}
          aria-label="Fechar retrospectiva"
          className="fixed right-4 top-4 z-20 rounded-full border border-white/15 bg-black/40 text-white/80 backdrop-blur hover:bg-black/60 hover:text-white"
        >
          <X size={18} />
        </Button>
      )}
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-14 sm:px-8">
        {cenas.map((cena) => {
          const novoCapitulo = quebras.has(cena.chave);
          const conteudo = (() => {
            switch (cena.tipo) {
              case "momento":
                return <MomentoGenerico item={cena} />;
              case "conector":
                return <ItemConector texto={cena.texto} />;
              case "copy":
                return <ItemCopy texto={cena.texto} />;
              case "card":
                return <ItemCard payload={cena.payload} />;
            }
          })();
          if (!conteudo) return null;
          return (
            <section
              key={cena.chave}
              className={novoCapitulo && cena.tipo !== "momento" ? "pt-4" : undefined}
            >
              {conteudo}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function EdicaoAgregadaPrivada({
  cenas,
  sairPara = "/jovem/materiais#retrospectiva",
}: {
  cenas: CenaSpec[];
  sairPara?: string;
}) {
  const tela = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = tela.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);
  return (
    <dialog
      ref={tela}
      aria-label="Sua retrospectiva"
      onCancel={(e) => e.preventDefault()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-[#22251e] p-0"
    >
      <EdicaoAgregada cenas={cenas} sairPara={sairPara} />
    </dialog>
  );
}
