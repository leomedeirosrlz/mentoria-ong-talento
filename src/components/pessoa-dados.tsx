"use client";

import { CaretRight } from "@phosphor-icons/react";
import { useEffect, useState, type ReactNode } from "react";
import { GrupoDados, LinhaDado } from "@/components/perfil/linha-dado";

const EVENTO = "editar-ficha";

/** Onde o campo mora no formulário de edição: título do passo e seletor. */
export type CampoDaFicha = { passo: string; campo: string };

export type LinhaDaFichaDado = {
  rotulo: string;
  valor: string | null | undefined;
  /** ausente = quem está vendo não edita este campo por aqui */
  editar?: CampoDaFicha;
};

function focar(passo: string, campo: string, tentativa = 0) {
  setTimeout(() => {
    const bolinha = document.querySelector<HTMLElement>(
      `[role="dialog"] button[title="${passo}"]`
    );
    const alvo = document.querySelector<HTMLElement>(`[role="dialog"] ${campo}`);
    // o passo do mentor só existe depois da leitura do mentor_profile
    if (!bolinha || !alvo) {
      if (tentativa < 30) focar(passo, campo, tentativa + 1);
      return;
    }
    bolinha.click();
    // depois da troca de passo, que leva o foco pro título dele
    setTimeout(() => {
      // Select guarda o valor num input escondido: o foco vai no botão ao lado
      const visivel = alvo.matches('[aria-hidden="true"], [type="hidden"]')
        ? alvo.parentElement?.querySelector<HTMLElement>('[role="combobox"]')
        : alvo;
      visivel?.focus();
    }, 250);
  }, 100);
}

/** O menu ⋯ é quem tem o formulário: a linha só pede pra ele abrir ali. Todos
 *  os passos seguem montados, então o envio leva a ficha inteira. */
export function useEditarPelaLinha(pessoaId: string, abrir: () => void) {
  useEffect(() => {
    function ouvir(e: Event) {
      const d = (e as CustomEvent<CampoDaFicha & { pessoaId: string }>).detail;
      if (d.pessoaId !== pessoaId) return;
      abrir();
      focar(d.passo, d.campo);
    }
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
  });
}

/** Grupo de linhas da ficha, irmão do perfil que o jovem vê. Campo vazio só
 *  aparece, como "Adicionar", pra quem pode preencher. */
export function GrupoDaFicha({
  titulo,
  pessoaId,
  linhas,
  children,
}: {
  titulo: string;
  pessoaId: string;
  linhas: LinhaDaFichaDado[];
  children?: ReactNode;
}) {
  const visiveis = linhas.filter((l) => l.valor || l.editar);
  if (!visiveis.length && !children) return null;
  return (
    <>
      <GrupoDados nome={titulo}>
        {visiveis.map((l) => (
          <LinhaDaFicha key={l.rotulo} pessoaId={pessoaId} {...l} />
        ))}
      </GrupoDados>
      {children}
    </>
  );
}

export function LinhaDaFicha({
  pessoaId,
  rotulo,
  valor,
  editar,
}: LinhaDaFichaDado & { pessoaId: string }) {
  const aoTocar = editar
    ? () =>
        window.dispatchEvent(
          new CustomEvent(EVENTO, { detail: { pessoaId, ...editar } })
        )
    : undefined;
  // texto longo não pode ser cortado numa linha: a equipe precisa ler
  if (valor && rotulo.length + valor.length > 36)
    return <LinhaLonga rotulo={rotulo} valor={valor} aoTocar={aoTocar} />;
  return <LinhaDado rotulo={rotulo} valor={valor ?? ""} aoTocar={aoTocar} />;
}

function LinhaLonga({
  rotulo,
  valor,
  aoTocar,
}: {
  rotulo: string;
  valor: string;
  aoTocar?: () => void;
}) {
  const [tudo, setTudo] = useState(false);
  // o mesmo critério corta e oferece "Ver mais": nada some sem saída
  const longo = valor.length > 100 || valor.split("\n").length > 3;
  const texto = (
    <span className="min-w-0 flex-1">
      <span className="block text-muted-foreground">{rotulo}</span>
      <span
        className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${longo && !tudo ? "line-clamp-3" : "block"}`}
      >
        {valor}
      </span>
    </span>
  );
  const classe = "flex min-h-11 w-full items-center gap-3 py-1 text-left text-sm";
  return (
    <li>
      {aoTocar ? (
        <button
          type="button"
          onClick={aoTocar}
          className={`${classe} cursor-pointer rounded-md outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring`}
        >
          {texto}
          <CaretRight size={14} aria-hidden className="shrink-0 text-muted-foreground" />
        </button>
      ) : (
        <div className={classe}>{texto}</div>
      )}
      {longo && (
        <button
          type="button"
          aria-expanded={tudo}
          onClick={() => setTudo(!tudo)}
          className="min-h-11 rounded-sm text-sm underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
        >
          {tudo ? "Ver menos" : "Ver mais"}
        </button>
      )}
    </li>
  );
}
