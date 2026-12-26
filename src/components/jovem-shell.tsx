"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { motion } from "motion/react";
import {
  CalendarDots,
  FolderOpen,
  Handshake,
  House,
  List,
  Question,
  Sparkle,
  UserCircle,
  Users,
} from "@phosphor-icons/react";
import { Avatar } from "@/components/avatar";
import { DemoSlotProvider } from "@/components/demo-bar";
import { Logo } from "@/components/logo";
import { T } from "@/components/motion";
import { NotificacoesBell, NotificacoesProvider } from "@/components/notificacoes";
import { SignOutButton } from "@/components/signout-button";
import { SiteFooter } from "@/components/site-footer";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { NotificacoesEstado, Profile } from "@/lib/types";
import {
  PullToRefreshIndicador,
  usePullToRefresh,
} from "@/components/pull-to-refresh";
import { cn } from "@/lib/utils";

/** Lado do jovem (REALIZA-108) — shell próprio, não o AppShell filtrado:
 *  oito destinos fixos e nada de navegação de staff. O acento da nav é o
 *  amarelo --role-mentorado (o verde fica pros adultos) — a mesma cor do
 *  avatar-iniciais do jovem no resto do app. */
const NAV = [
  { href: "/jovem", label: "Início", icon: House },
  { href: "/jovem/agenda", label: "Agenda", icon: CalendarDots },
  // FR-007 (010): o destino se chama Materiais — rótulo e ícone vestem
  // o que a página entrega (a estante de instrumentos + o Acervo)
  { href: "/jovem/materiais", label: "Materiais", icon: FolderOpen },
  // "Especialistas" não cabe na célula da bottom nav a 12px em 320px —
  // `curto` vale só pra ela; sidebar, menu e aria-label seguem completos
  { href: "/jovem/especialistas", label: "Especialistas", curto: "Espec.", icon: Sparkle },
  { href: "/jovem/pessoas", label: "Pessoas", icon: Users },
  { href: "/jovem/minha-dupla", label: "Minha dupla", icon: Handshake },
  { href: "/jovem/perfil", label: "Perfil", icon: UserCircle },
  // REALIZA-345: a Ajuda do jovem — fora do MOBILE_PRIMEIRO, mora no Menu
  { href: "/jovem/ajuda", label: "Ajuda", icon: Question },
] as const;

/** Bottom nav: 4 destinos fixos + Menu (REALIZA-221), na mesma prioridade
 *  da sidebar. Primárias = o que ela mais usa: home, a agenda, a jornada
 *  (é onde moram os links dos forms e o acervo) e o catálogo de
 *  especialistas. Pessoas, Minha dupla, Perfil e Ajuda ficam no menu
 *  lateral, que tem a navegação inteira. */
const MOBILE_PRIMEIRO = [
  "/jovem",
  "/jovem/agenda",
  "/jovem/materiais",
  "/jovem/especialistas",
] as const;

function ativo(pathname: string, href: string) {
  return href === "/jovem" ? pathname === "/jovem" : pathname.startsWith(href);
}

export function JovemShell({
  me,
  fotoUrl,
  gravatarUrl,
  notificacoes,
  demo,
  assistente,
  children,
}: {
  me: Profile;
  /** mentorados.avatar_path já resolvido pra URL pública — null cai nas
   *  iniciais (com o gravatar do e-mail como degrau do meio) */
  fotoUrl?: string | null;
  gravatarUrl?: string | null;
  notificacoes: NotificacoesEstado;
  /** pill compacta da DemoBar dockada no header mobile (no lugar do nome —
   *  mesmo trade-off do AppShell, que docka sobre o rótulo de papel) */
  demo?: React.ReactNode;
  /** bolha da Liza — montada depois da bottom-nav pra ganhar o empate de
   *  z-40 na ordem do DOM (mesma regra do AppShell; via children ela
   *  ficava dentro do <main>, antes da nav) */
  assistente?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [menuAberto, setMenuAberto] = useState(false);
  // rodapé da sidebar: a pílula "float" da demo se encaixa aqui no desktop
  const [slotDemo, setSlotDemo] = useState<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const indicadorPtrRef = usePullToRefresh(mainRef);
  const visiveis = MOBILE_PRIMEIRO.map((href) => NAV.find((i) => i.href === href)!);
  const menuAtivo = !visiveis.some((i) => ativo(pathname, i.href));

  // navegar pelo menu (ou por fora) fecha o painel — ajuste durante o
  // render (padrão "props mudaram", igual ao AppShell)
  const [ultimoPath, setUltimoPath] = useState(pathname);
  if (pathname !== ultimoPath) {
    setUltimoPath(pathname);
    setMenuAberto(false);
  }

  // nome de uso primeiro — o cadastro guarda o civil, mas a tela chama pelo
  // que a pessoa escolheu; o primeiro nome já basta de saudação no header
  const nomeTela = me.nome_social || me.nome;
  const primeiroNome = nomeTela.split(" ")[0];

  return (
    <NotificacoesProvider inicial={notificacoes} contaId={me.id}>
    <DemoSlotProvider alvo={slotDemo}>
      {/* coluna no mobile, linha no desktop — o flex sem gate estica a
          coluna de conteúdo (flex-1) a 100dvh e ancora o footer na borda
          inferior em página curta (mesmo fix do AppShell: o md:flex
          deixava o footer flutuando no mobile) */}
      <div className="flex min-h-dvh flex-col md:flex-row">
        {/* skip-link — mesmo contrato do shell de staff */}
        <a
          href="#conteudo"
          className="pointer-events-none fixed left-4 top-3 z-50 -translate-y-24 rounded-lg bg-[var(--brand-lime)] px-4 py-2.5 text-sm font-semibold text-[var(--brand-ink)] opacity-0 shadow-[var(--shadow-border)] transition-[transform,opacity] duration-200 focus:pointer-events-auto focus:translate-y-0 focus:opacity-100"
        >
          Pular pro conteúdo
        </a>

        {/* top bar mobile: logo + nome + sino + avatar→perfil — a mesma
            anatomia do AppShell do mentor (rodada 1125b, item 22). O Sair
            saiu daqui: a 320px o quarteto avatar+sino+sair+pill da demo
            não cabia; a saída mora no Menu, logo abaixo do bloco de perfil */}
        <header className="sticky top-0 z-40 flex min-h-14 items-center justify-between gap-2 border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] backdrop-blur sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] md:hidden">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              href="/jovem"
              className="flex min-h-11 shrink-0 items-center [&_img]:h-4 min-[400px]:[&_img]:h-5"
              aria-label="Início"
            >
              <Logo size="sm" />
            </Link>
            {demo ?? (
              <span
                className="truncate text-xs font-medium text-muted-foreground max-w-44"
                title={nomeTela}
              >
                {primeiroNome}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <NotificacoesBell side="bottom" align="end" />
            <Link
              href="/jovem/perfil"
              aria-label="Meu perfil"
              aria-current={ativo(pathname, "/jovem/perfil") ? "page" : undefined}
              className="grid size-11 place-items-center rounded-lg transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Avatar
                nome={nomeTela}
                papel="mentorado"
                src={fotoUrl}
                fallbackSrc={gravatarUrl}
                size={28}
              />
            </Link>
          </div>
        </header>

        {/* sidebar desktop — mesma linguagem do AppShell, oito destinos */}
        <aside className="hidden md:flex w-56 shrink-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex-col fixed inset-y-0">
          <div className="px-5 pt-6 pb-8">
            <Link href="/jovem" className="inline-block" aria-label="Início">
              <Logo />
            </Link>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground mt-2">
              Programa de Mentoria Social
            </p>
          </div>

          <nav aria-label="Navegação principal" data-rubber-y-inner="" className="min-h-0 flex-1 overflow-y-auto px-3 space-y-1">
            {NAV.map((item) => {
              const at = ativo(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-guia={item.href === "/jovem/ajuda" ? "nav-ajuda" : undefined}
                  aria-current={at ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-fine:min-h-9",
                    at
                      ? "text-[var(--destaque-foreground)] font-semibold"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                >
                  {at && (
                    <motion.span
                      layoutId="nav-jovem-side"
                      transition={T.pill}
                      aria-hidden
                      className="absolute inset-0 -z-10 rounded-[0.75rem] bg-[var(--role-mentorado)] shadow-[var(--tecla-pilula-amarela)]"
                    />
                  )}
                  <item.icon
                    size={18}
                    weight={at ? "fill" : "regular"}
                    aria-hidden
                    className="relative"
                  />
                  <span className="relative">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-sidebar-border px-3 pb-4 pt-4">
            {/* encaixe da pílula da demo (DemoBar float): vazio fora da demo,
                então não ocupa altura; em demo a pílula entra aqui, acima do usuário */}
            <div ref={setSlotDemo} />
            <div className="flex items-center gap-1">
              <Link
                href="/jovem/perfil"
                aria-current={ativo(pathname, "/jovem/perfil") ? "page" : undefined}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {/* o disco de iniciais amarelo segue o fallback — a foto
                    que ele sobe no perfil (REALIZA-419) aparece aqui */}
                <Avatar
                  nome={nomeTela}
                  papel="mentorado"
                  src={fotoUrl}
                  fallbackSrc={gravatarUrl}
                  size={32}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate" title={nomeTela}>
                    {nomeTela}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">Mentorado</p>
                </div>
              </Link>
              <NotificacoesBell side="right" align="end" />
            </div>
            <SignOutButton className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50" />
          </div>
        </aside>

        {/* coluna de conteúdo */}
        <div className="relative flex min-w-0 flex-1 flex-col md:ml-56">
          {/* pull-to-refresh: mesma regra do AppShell — fora do <main> */}
          <PullToRefreshIndicador indicadorRef={indicadorPtrRef} />
          <main ref={mainRef} id="conteudo" data-rubber-y="" tabIndex={-1} className="flex-1">
            {/* medida mobile-first que abre um degrau por breakpoint no
                desktop (mesma régua do AppShell, um degrau abaixo — a
                jornada do jovem é leitura, não planilha) */}
            <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 md:py-8 xl:max-w-5xl 2xl:max-w-6xl">
              {children}
            </div>
          </main>
          <SiteFooter tone="ink" />
        </div>

        {/* bottom nav mobile — 4 destinos + Menu lateral (mesmo padrão do
            AppShell; 6 labels a 375px colidiam) */}
        <nav
          aria-label="Navegação principal"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] md:hidden"
        >
          <div className="flex">
            {visiveis.map((item) => {
              const at = ativo(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={at ? "page" : undefined}
                  aria-label={"curto" in item ? item.label : undefined}
                  className={cn(
                    "relative flex flex-1 flex-col items-center gap-1.5 whitespace-nowrap py-2.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                    at
                      ? "font-semibold text-sidebar-foreground"
                      : "font-medium text-sidebar-foreground/75 active:text-sidebar-foreground",
                    "text-xs"
                  )}
                >
                  {at && (
                    <motion.span
                      layoutId="nav-jovem-bottom"
                      transition={T.pill}
                      aria-hidden
                      className="absolute top-1.5 h-7 w-14 rounded-full bg-[var(--role-mentorado)] shadow-[var(--tecla-pilula-amarela)]"
                    />
                  )}
                  <item.icon size={20} weight={at ? "fill" : "regular"} aria-hidden className={cn("relative", at && "text-[var(--destaque-foreground)]")} />
                  {"curto" in item ? item.curto : item.label}
                </Link>
              );
            })}
            <Sheet open={menuAberto} onOpenChange={setMenuAberto}>
              <SheetTrigger
                data-guia="nav-menu"
                aria-label={menuAtivo ? "Menu, seção atual fora da barra" : "Menu"}
                className={cn(
                  "relative flex flex-1 flex-col items-center gap-1.5 whitespace-nowrap py-2.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                  menuAtivo
                    ? "font-semibold text-sidebar-foreground"
                    : "font-medium text-sidebar-foreground/75 active:text-sidebar-foreground",
                  "text-xs"
                )}
              >
                {/* a rota atual mora no menu → o indicador viaja pra
                    cell Menu e ela veste o estilo ativo */}
                {menuAtivo && (
                  <motion.span
                    layoutId="nav-jovem-bottom"
                    transition={T.pill}
                    aria-hidden
                    className="absolute top-1.5 h-7 w-14 rounded-full bg-[var(--role-mentorado)] shadow-[var(--tecla-pilula-amarela)]"
                  />
                )}
                <List size={20} weight={menuAtivo ? "bold" : "regular"} aria-hidden className={cn("relative", menuAtivo && "text-[var(--destaque-foreground)]")} />
                Menu
              </SheetTrigger>
              <SheetContent side="left" className="pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
                <div className="px-5 pt-5 pb-5">
                  <SheetTitle className="sr-only">Menu</SheetTitle>
                  <Logo />
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    Programa de Mentoria Social
                  </p>
                </div>
                <nav aria-label="Menu" className="flex-1 space-y-1 px-3 pb-3">
                  {NAV.map((item) => {
                    const at = ativo(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={at ? "page" : undefined}
                        className={cn(
                          "relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          at
                            ? "font-semibold text-[var(--destaque-foreground)]"
                            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        )}
                      >
                        {at && (
                          <motion.span
                            layoutId="nav-jovem-sheet"
                            transition={T.pill}
                            aria-hidden
                            className="absolute inset-0 -z-10 rounded-[0.75rem] bg-[var(--role-mentorado)] shadow-[var(--tecla-pilula-amarela)]"
                          />
                        )}
                        <item.icon size={18} weight={at ? "fill" : "regular"} aria-hidden className="relative" />
                        <span className="relative">{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
                <div className="border-t border-sidebar-border px-3 pt-3 pb-4">
                  {/* bloco de perfil do rodapé, igual ao do AppShell: o item
                      "Perfil" continua na lista acima e aqui a zona de usuário
                      (avatar + nome + papel) ancora a saída — com o Sair fora
                      do topo, o Menu é o caminho sempre visível pra ela */}
                  <Link
                    href="/jovem/perfil"
                    aria-current={ativo(pathname, "/jovem/perfil") ? "page" : undefined}
                    className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 transition-colors outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <Avatar
                      nome={nomeTela}
                      papel="mentorado"
                      src={fotoUrl}
                      fallbackSrc={gravatarUrl}
                      size={32}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium" title={nomeTela}>
                        {nomeTela}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        Mentorado
                      </span>
                    </span>
                  </Link>
                  <SignOutButton className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50" />
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </nav>

        {assistente}
      </div>
    </DemoSlotProvider>
    </NotificacoesProvider>
  );
}
