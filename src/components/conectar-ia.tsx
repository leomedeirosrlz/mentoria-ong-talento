"use client";

// Levar o Realiza pro ChatGPT ou pro Claude: o endereço, o passo a passo de
// cada um e o que dá pra pedir. O caminho principal é entrar com a própria
// conta (o ChatGPT nem aceita token colado); o token fica guardado no fim,
// pra quem usa outro programa.

import { useState, useSyncExternalStore } from "react";
import { CaretDown, Check, Copy, ShieldCheck } from "@phosphor-icons/react";
import { TokensMcp, type TokensMcpTextos } from "@/components/tokens-mcp";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const semAssinatura = () => () => {};

type Programa = "chatgpt" | "claude";

const PROGRAMAS: Record<Programa, { nome: string; passos: string[] }> = {
  chatgpt: {
    nome: "ChatGPT",
    passos: [
      "No computador, abra chatgpt.com/plugins e toque no botão de mais.",
      "Escolha “Add custom MCP server”, dê o nome Realiza e cole o endereço acima.",
      "Em autenticação, deixe OAuth. Entre com a sua conta do Realiza e autorize.",
    ],
  },
  claude: {
    nome: "Claude",
    passos: [
      "Abra as configurações do Claude e entre em Conectores.",
      "Escolha adicionar um conector personalizado, dê o nome Realiza e cole o endereço acima.",
      "Toque em Conectar. Entre com a sua conta do Realiza e autorize.",
    ],
  },
};

export function ConectarIa({
  exemplos,
  textosToken,
  className,
}: {
  /** o que a pessoa pode pedir, na voz dela */
  exemplos: string[];
  textosToken: TokensMcpTextos;
  className?: string;
}) {
  const [programa, setPrograma] = useState<Programa>("chatgpt");
  const [copiado, setCopiado] = useState<"sim" | "falhou" | null>(null);
  const [verToken, setVerToken] = useState(false);
  const origem = useSyncExternalStore(
    semAssinatura,
    () => window.location.origin,
    () => ""
  );
  const endereco = `${origem}/api/mcp`;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(endereco);
      setCopiado("sim");
    } catch {
      setCopiado("falhou");
    }
    setTimeout(() => setCopiado(null), 2400);
  };

  return (
    <div className={cn("@container space-y-5", className)}>
      <div>
        <p className="text-sm font-medium" id="conectar-ia-endereco">
          Endereço do Realiza
        </p>
        <div className="mt-1.5 flex flex-col gap-2 @md:flex-row @md:items-center">
          <code
            aria-labelledby="conectar-ia-endereco"
            className="flex min-h-11 min-w-0 flex-1 items-center rounded-[0.875rem] bg-muted px-3.5 py-2 font-mono text-[0.8125rem] break-all select-all shadow-[var(--trilho)]"
          >
            {endereco}
          </code>
          <Button variant="outline" onClick={copiar} className="shrink-0">
            {copiado === "sim" ? (
              <Check aria-hidden className="text-[var(--ok-text)]" />
            ) : (
              <Copy aria-hidden />
            )}
            {copiado === "sim" ? "Copiado" : "Copiar endereço"}
          </Button>
        </div>
        <p role="status" className="text-xs text-muted-foreground">
          {copiado === "falhou" && (
            <span className="mt-1.5 block">
              Não consegui copiar. Selecione o endereço e copie.
            </span>
          )}
        </p>
      </div>

      <div>
        <div
          role="group"
          aria-label="Onde você quer usar"
          className="grid grid-cols-2 gap-1 rounded-[1rem] bg-muted p-1 shadow-[var(--trilho)] @md:inline-grid @md:min-w-64"
        >
          {(Object.keys(PROGRAMAS) as Programa[]).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={programa === p}
              onClick={() => setPrograma(p)}
              className={cn(
                "min-h-11 rounded-[0.75rem] px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-9",
                programa === p
                  ? "bg-(--tecla-fundo) text-foreground shadow-[var(--tecla)]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {PROGRAMAS[p].nome}
            </button>
          ))}
        </div>
        <ol className="mt-3.5 space-y-2.5">
          {PROGRAMAS[programa].passos.map((texto, i) => (
            <li key={texto} className="flex gap-3 text-sm leading-relaxed">
              <span
                aria-hidden
                className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
              >
                {i + 1}
              </span>
              {texto}
            </li>
          ))}
        </ol>
        {programa === "chatgpt" && (
          <p className="mt-2.5 text-xs text-muted-foreground">
            Nem toda conta do ChatGPT libera essa opção. Se ela não aparecer, use
            a Liza por aqui: ela faz as mesmas coisas.
          </p>
        )}
      </div>

      <div>
        <p className="text-sm font-medium">Depois é só pedir</p>
        <ul className="mt-1.5 space-y-1.5 text-sm text-muted-foreground">
          {exemplos.map((e) => (
            <li key={e}>“{e}”</li>
          ))}
        </ul>
      </div>

      <p className="flex gap-2.5 rounded-[0.875rem] bg-muted px-3.5 py-3 text-xs leading-relaxed">
        <ShieldCheck size={18} aria-hidden className="mt-px shrink-0" />
        <span>
          A IA vê só o que você já vê aqui. O que ela consultar passa pela
          empresa que faz essa IA: peça só o necessário e não compartilhe a
          conversa, porque ela pode ter dados de jovens.
        </span>
      </p>

      <div className="border-t border-border pt-1">
        <button
          type="button"
          aria-expanded={verToken}
          onClick={() => setVerToken((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg text-left text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          Usa outro programa? Conecte com um token
          <CaretDown
            size={14}
            aria-hidden
            className={cn("shrink-0 transition-transform", verToken && "rotate-180")}
          />
        </button>
        {verToken && <TokensMcp className="mt-2" textos={textosToken} />}
      </div>
    </div>
  );
}
