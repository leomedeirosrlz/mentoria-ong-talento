"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "@/lib/toast";
import {
  ArrowsCounterClockwise,
  Binoculars,
  CaretDown,
  CaretUp,
  Check,
  CircleNotch,
  Flask,
  Handshake,
  MapTrifold,
  SignOut,
  Student,
  UsersThree,
  type Icon,
} from "@phosphor-icons/react";
import { papelLabelComposto } from "@/lib/ciclo";
import {
  reverOnboardingDemo,
  sairDaDemo,
  trocarPapelDemo,
} from "@/lib/demo/actions";
import { DEMO_ROLES } from "@/lib/demo/shared";
import type { AppRole } from "@/lib/types";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Ícone por papel — o mesmo da landing /demo, pra leitura "ver como X". */
const PAPEL_ICON: Record<AppRole, Icon> = {
  coordenacao: Binoculars,
  supervisor: UsersThree,
  mentor_dpp: MapTrifold,
  mentor_especialista: Handshake,
  mentorado: Student,
};

/** Encaixe do desktop. O shell (AppShell / JovemShell) publica o nó do rodapé
 *  da sidebar: a pílula "float" entra ali em vez de flutuar sobre o conteúdo.
 *  undefined = sem shell (wizard de onboarding) → pílula fixa de canto;
 *  null = shell ainda sem o nó montado → não renderiza (evita piscar sobre a
 *  página no primeiro paint). */
const DemoSlotContext = createContext<HTMLElement | null | undefined>(undefined);

export function DemoSlotProvider({
  alvo,
  children,
}: {
  alvo: HTMLElement | null;
  children: ReactNode;
}) {
  return <DemoSlotContext.Provider value={alvo}>{children}</DemoSlotContext.Provider>;
}

/** Pill do modo demo — montada pelo layout do (app) quando o cookie
 *  demo_role está ativo, inclusive por cima do OnboardingFlow. As actions já
 *  navegam (redirect na server action); aqui só fecha o popover e toasta erro.
 *  variant="float": pill do desktop — dentro de um shell ela vive no rodapé da
 *  sidebar (ocupa lugar no layout); fora dele (onboarding) fica fixa no canto.
 *  Nunca fica por cima do conteúdo. variant="dock": pill compacta que vive
 *  dockada no header mobile / no header do wizard. */
export function DemoBar({
  papel,
  personas,
  papeis,
  variant = "float",
}: {
  papel: AppRole;
  personas: Record<AppRole, string>;
  /** Papéis efetivos de cada persona — o híbrido (DPP + especialista)
   *  rotula composto em vez de esconder o segundo papel. */
  papeis?: Partial<Record<AppRole, AppRole[]>>;
  variant?: "dock" | "float";
}) {
  const [aberto, setAberto] = useState(false);
  const [pending, start] = useTransition();
  const alvo = useContext(DemoSlotContext);
  const dock = variant === "dock";
  const naSidebar = !dock && !!alvo;

  function executar(acao: () => Promise<{ error: string } | void>) {
    start(async () => {
      setAberto(false);
      const res = await acao();
      if (res?.error) toast.error(res.error);
    });
  }

  const rotulo = `Demo · ${papelLabelComposto({ role: papel, papeis: papeis?.[papel] })}`;

  const conteudo = (
    <>
      {/* o popover fecha no clique, então o "trabalhando" mora na pill — sem
          ele a troca de papel parece não pegar enquanto a action+redirect roda */}
      {pending ? (
        <CircleNotch size={dock ? 14 : 15} className="shrink-0 animate-spin" aria-hidden />
      ) : (
        <Flask size={dock ? 14 : 15} weight="fill" className="shrink-0 text-[var(--destaque)]" aria-hidden />
      )}
      {/* nowrap: no header mobile o flex espremeria a pill em 2 linhas; em
          viewports <=344px (ex.: 320px) só o ícone + seta ficam visíveis e o
          aria-label mantém o nome completo; na sidebar trunca com tooltip */}
      <span
        className={cn(
          "whitespace-nowrap",
          dock && "max-[344px]:sr-only",
          naSidebar && "min-w-0 flex-1 truncate text-left"
        )}
        title={naSidebar ? rotulo : undefined}
      >
        {dock ? "Demo" : rotulo}
      </span>
      {dock ? (
        <CaretDown
          size={12}
          weight="bold"
          aria-hidden
          className={cn("shrink-0 transition-transform duration-200", aberto && "rotate-180")}
        />
      ) : (
        <CaretUp
          size={13}
          weight="bold"
          aria-hidden
          className={cn("shrink-0 transition-transform duration-200", aberto && "rotate-180")}
        />
      )}
    </>
  );

  const trigger = dock ? (
    /* dock mobile: botão mantém área de toque >=44px (min-h-11 min-w-11)
       enquanto a pílula visual fica em h-8, alinhada ao logo e ao avatar e
       compacta o bastante pra não invadir o sino em 360px */
    <PopoverTrigger
      aria-label={`Modo demonstração · ${papelLabelComposto({ role: papel, papeis: papeis?.[papel] })}. Abrir controles`}
      className="group inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full outline-none"
    >
      <span className="flex h-8 items-center gap-1 rounded-full bg-[var(--brand-ink)] px-2.5 text-xs font-semibold text-white ring-1 ring-foreground/10 transition-transform group-hover:scale-[1.03] group-focus-visible:ring-2 group-focus-visible:ring-[var(--brand-lime)] group-focus-visible:ring-offset-2 group-active:scale-[0.97] sm:gap-1.5 sm:px-3">
        {conteudo}
      </span>
    </PopoverTrigger>
  ) : (
    /* tinta, não lima: na sidebar a pill fica perto do item ativo e lima é
       reservado à ação/navegação ativa; o frasco em amarelo marca "demo" */
    <PopoverTrigger
      aria-label="Controles da demonstração"
      className={cn(
        "flex items-center rounded-full bg-[var(--brand-ink)] font-semibold text-white ring-1 ring-foreground/10 outline-none transition-transform hover:scale-[1.03] focus-visible:ring-2 focus-visible:ring-[var(--brand-lime)] focus-visible:ring-offset-2 active:scale-[0.97]",
        naSidebar && "min-h-11 w-full gap-2 px-3 text-sm",
        !naSidebar && "gap-2 px-4 py-2.5 text-sm shadow-lg"
      )}
    >
      {conteudo}
    </PopoverTrigger>
  );

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      {/* acima do bottom nav mobile (z-40) e do footer fixo do onboarding —
          a pill não pode ficar escondida em nenhum estado da demo */}
      {dock ? (
        trigger
      ) : alvo === undefined ? (
        <div className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 md:bottom-6">
          {trigger}
        </div>
      ) : alvo ? (
        createPortal(<div className="mb-3">{trigger}</div>, alvo)
      ) : null}
      <PopoverContent
        side={dock ? "bottom" : "top"}
        align={dock || naSidebar ? "start" : "end"}
        sideOffset={8}
        className="w-72 max-w-[calc(100vw-2rem)] p-0"
      >
          <div className="border-b border-border px-4 py-3">
            <PopoverTitle className="text-sm font-semibold">
              Modo demonstração
            </PopoverTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Dados fictícios · nada é gravado.
            </p>
          </div>

          <p className="px-4 pt-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Ver como
          </p>
          <div className="mt-1 pb-1.5">
            {DEMO_ROLES.map((role) => {
              const Icone = PAPEL_ICON[role];
              const ativo = role === papel;
              return (
                <button
                  key={role}
                  type="button"
                  disabled={pending}
                  aria-current={ativo || undefined}
                  onClick={() => executar(() => trocarPapelDemo(role))}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 disabled:pointer-events-none disabled:opacity-50"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--brand-lime)] text-[var(--brand-ink)]">
                    <Icone size={15} weight="fill" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {papelLabelComposto({ role, papeis: papeis?.[role] })}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {personas[role]}
                    </span>
                  </span>
                  {ativo && (
                    <Check
                      size={16}
                      weight="bold"
                      aria-hidden
                      className="shrink-0"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-border py-1.5">
            <button
              type="button"
              disabled={pending}
              onClick={() => executar(reverOnboardingDemo)}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 disabled:pointer-events-none disabled:opacity-50"
            >
              <ArrowsCounterClockwise
                size={16}
                aria-hidden
                className="shrink-0 text-muted-foreground"
              />
              Rever apresentação inicial
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => executar(sairDaDemo)}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-muted-foreground outline-none transition-colors hover:bg-muted/60 hover:text-destructive focus-visible:bg-muted/60 disabled:pointer-events-none disabled:opacity-50"
            >
              <SignOut size={16} aria-hidden className="shrink-0" />
              Sair da demonstração
            </button>
          </div>
      </PopoverContent>
    </Popover>
  );
}
