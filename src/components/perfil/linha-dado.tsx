import { CaretRight, Check, Plus } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";

// Lista de dados no jeito de tela de ajustes: rótulo à esquerda, valor à
// direita. Sem "use client" e sem action, para servir também onde só se lê.

export function GrupoDados({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <>
      <h3 className="mt-3 text-xs text-muted-foreground">{nome}</h3>
      <ul aria-label={nome} className="divide-y divide-border/60">
        {children}
      </ul>
    </>
  );
}

const LINHA = "flex min-h-11 w-full items-center gap-3 py-1 text-left text-sm";

/** Com `aoTocar` a linha inteira é o botão, e o vazio vira "Adicionar". Sem
 *  ele é só leitura. */
export function LinhaDado({
  rotulo,
  valor,
  aoTocar,
  salvo = false,
  incompleto = false,
  id,
}: {
  rotulo: string;
  valor: string;
  aoTocar?: () => void;
  salvo?: boolean;
  /** tem valor, mas ainda falta parte */
  incompleto?: boolean;
  id?: string;
}) {
  const texto = (
    <>
      <span className="shrink-0 text-muted-foreground">{rotulo}</span>
      <span className="min-w-0 flex-1 truncate text-right">
        {valor ||
          (aoTocar ? (
            <span className="inline-flex items-center gap-1 font-semibold">
              <Plus size={13} weight="bold" aria-hidden />
              Adicionar
            </span>
          ) : (
            <span className="text-muted-foreground">Não informado</span>
          ))}
      </span>
    </>
  );

  return (
    <li id={id} className="scroll-mt-20">
      {aoTocar ? (
        <button
          type="button"
          onClick={aoTocar}
          className={`${LINHA} cursor-pointer rounded-md outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring`}
        >
          {texto}
          {salvo ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs text-[var(--ok-text)]">
              <Check size={14} weight="bold" aria-hidden />
              Salvo
            </span>
          ) : (
            <>
              {incompleto && valor && (
                <span className="shrink-0 text-xs text-[var(--warn-text)]">
                  incompleto
                </span>
              )}
              <CaretRight size={14} aria-hidden className="shrink-0 text-muted-foreground" />
            </>
          )}
        </button>
      ) : (
        <div className={LINHA}>{texto}</div>
      )}
    </li>
  );
}
