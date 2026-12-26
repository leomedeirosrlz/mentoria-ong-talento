"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type Session } from "@supabase/supabase-js";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { CircleNotch, EnvelopeSimple, Key, WarningCircle } from "@phosphor-icons/react";
import { createAuthClient, createOtpClient } from "@/lib/supabase/client";
import { limparCookiesDemo } from "@/lib/demo/shared";
import { SiteFooter } from "@/components/site-footer";
import { T, EASE } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { FadeTroca } from "@/components/ui/etapa";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { cn, pathInterno } from "@/lib/utils";
import { novoUuid } from "@/lib/uuid";
import {
  cooldownRestante,
  gravarPedido,
  JANELA_PEDIDO,
  lerPedido,
  limparPedido,
  type PedidoLogin,
} from "@/lib/login-pedido";
import {
  ehErroInfraSignup,
  GOOGLE_NAO_LIBERADO,
  INSTAVEL,
  mensagemErro,
  mensagemErroOauthParam,
  mensagemMotivoParam,
  NAO_CADASTRADO,
  pedirAcessoHref,
} from "@/lib/login-erros";
import {
  gravarUltimoMetodoClient,
  lerUltimoMetodoClient,
  SELO_ULTIMO,
  type MetodoLogin,
} from "@/lib/ultimo-metodo";

// janela do resend do supabase — quando o 429 traz "after N seconds" usa o N real
const COOLDOWN = 60;

export function LoginForm() {
  const params = useSearchParams();
  // ?e= pré-seleciona o e-mail — o rodapé do convite de acesso cai aqui com
  // o endereço pronto pra pedir link novo quando o do convite expira (0180)
  const [email, setEmail] = useState(() => params.get("e")?.trim() ?? "");
  const [senha, setSenha] = useState("");
  const [modo, setModo] = useState<"link" | "senha">("link");
  const [enviado, setEnviado] = useState(false);
  const [resetEnviado, setResetEnviado] = useState(false);
  const [resetEnviando, setResetEnviando] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  // aviso vindo da URL (?erro=google* ou ?motivo=sessao) já dispensado — a
  // chave é o par erro|motivo; a URL também é limpa, isto cobre o render
  // antes do useSearchParams acompanhar o replaceState
  const [avisoUrlDispensado, setAvisoUrlDispensado] = useState<string | null>(null);
  // método da última entrada bem-sucedida neste navegador (cookie local,
  // só o método) — lido depois do mount pra não divergir da hidratação
  const [ultimoMetodo, setUltimoMetodo] = useState<MetodoLogin | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const alertaErroRef = useRef<HTMLParagraphElement | null>(null);
  const router = useRouter();
  const supabase = useMemo(() => createAuthClient(), []);
  // client implícito só pro pedido do link — o ssr força pkce, que prende o
  // acesso ao browser que pediu (ver createOtpClient)
  const otp = useMemo(() => createOtpClient(), []);
  // o pedido vivo: h (nonce) viaja no link (?h=) — a aba que abre devolve
  // os tokens pro servidor, e esta aba os resgata no poll (login_handoffs,
  // 0049). É o que faz a sessão chegar na aba que pediu mesmo se o link
  // abrir em outro navegador/app de e-mail — cookies não atravessam, a RPC
  // atravessa. O e-mail do pedido acompanha porque os tokens resgatados são
  // bearer: a sessão só entra se o e-mail bater (fixação via depósito de
  // tokens alheios morre na checagem do poll). h+email+em vivem juntos num
  // objeto só — restaurar um sem o outro criaria mismatch (emailPedido
  // null) ou deadline errado; o em régua janela do link e o cooldown.
  // Espelhado na sessionStorage (login-pedido) pra sobreviver a reload.
  const pedidoRef = useRef<PedidoLogin | null>(null);

  // destino pós-login: ?next= do middleware (link protegido) + o #registrar-{id}
  // que o browser manteve na barra durante o redirect — o #error= do verify
  // expirado não é âncora da app e não pode vazar pro destino
  const destinoFinal = useCallback(() => {
    const next = params.get("next");
    // só âncoras da app são repassadas — #error=/#access_token= do GoTrue não
    const hash = /^#(registrar-|encontro-|intencoes|combinado|combinados|instrumentos|assinaturas|avisos)/.test(
      location.hash
    )
      ? location.hash
      : "";
    return (pathInterno(next) ?? "/") + hash;
  }, [params]);

  // url do estado "link inválido" — a mesma que o /auth/confirm produz
  const urlErroLink = useCallback(() => {
    const next = params.get("next");
    return `/login?erro=link-invalido${next ? `&next=${encodeURIComponent(next)}` : ""}`;
  }, [params]);

  // verify falhou (otp expirado/usado): o supabase despeja #error=… na raiz,
  // o middleware manda pra cá e o fragment sobrevive — normaliza pro mesmo
  // estado ?erro=link-invalido que o /auth/confirm já produz
  useEffect(() => {
    if (!location.hash.startsWith("#error=")) return;
    router.replace(urlErroLink());
  }, [router, urlErroLink]);

  // o pedido sobrevive a reload/reabertura da aba: remonta o painel e o
  // poll retoma de onde parou. NÃO no initializer — sessionStorage no SSR
  // não existe e o valor divergiria da hidratação; effect de mount é o
  // lugar certo. ?erro= na URL = link queimado consumido aqui: o pedido
  // morreu junto, limpa em vez de restaurar um nonce morto
  useEffect(() => {
    // restaurar mora em função própria como o falhar() do /auth/link —
    // setState direto no corpo do efeito cascateia render
    const restaurar = () => {
      if (params.get("erro") != null) {
        pedidoRef.current = null;
        limparPedido();
        return;
      }
      // restaura uma vez — um pedido já vivo (pedirLink desta montagem) não
      // é sobrescrito por uma row mais velha do storage
      if (pedidoRef.current) return;
      const pedido = lerPedido();
      if (!pedido) return;
      pedidoRef.current = pedido;
      setEmail(pedido.email);
      setEnviado(true);
      setCooldown(cooldownRestante(pedido.em));
    };
    restaurar();
  }, [params]);

  // destino pós-login com sessão: quem nunca definiu senha (nem dispensou o
  // onboarding) passa por ele primeiro — o desvio que o /auth/confirm fazia
  // no fluxo pkce, agora aplicado na aba que AGUARDA o link
  const entrar = useCallback(
    (session: Session | null, metodo?: MetodoLogin) => {
      // sessão real = saída terminal do funil — o pedido morre junto
      pedidoRef.current = null;
      limparPedido();
      // só entrada que deu certo grava o selo; sessão já existente ao abrir
      // a página não diz por qual método a pessoa entrou
      if (metodo) gravarUltimoMetodoClient(metodo);
      // login real venceu — a demo (se estava ativa) morre junto
      limparCookiesDemo();
      const destino = destinoFinal();
      const meta = session?.user?.user_metadata;
      const resolveuSenha = !!meta?.senha_em || !!meta?.senha_dispensada;
      router.push(
        resolveuSenha ? destino : `/auth/definir-senha?next=${encodeURIComponent(destino)}`
      );
    },
    [router, destinoFinal]
  );

  // sessão ativa ao abrir a página: quem já está logado não fica preso no
  // /login. O magic link implícito cai AQUI com #access_token quando o link
  // é antigo — esta aba NUNCA cria sessão com ele: sem o nonce (?h=) o link
  // não prova que veio do pedido feito aqui (um redirect_to adulterado
  // plantaria a conta de outra pessoa neste navegador). Com nonce ela só
  // devolve os tokens pra aba que pediu e mostra a confirmação
  useEffect(() => {
    let entrou = false;
    const ir = (session: Session | null) => {
      if (entrou || !session) return;
      entrou = true;
      entrar(session);
    };
    const frag = new URLSearchParams(location.hash.slice(1));
    const access_token = frag.get("access_token");
    const refresh_token = frag.get("refresh_token");
    // location.search, não useSearchParams — ver /auth/link
    const handoff = new URLSearchParams(location.search).get("h");
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN") ir(session);
    });
    if (access_token && refresh_token) {
      // tokens E nonce fora da barra/histórico antes de qualquer await
      history.replaceState(null, "", location.pathname);
      entrou = true;
      if (!handoff) {
        router.replace(urlErroLink());
      } else {
        // aba do e-mail: não grava nada (o refresh_token é de uso único e
        // pertence à aba original) — publica e confirma. Se a RPC falhar o
        // nonce morre marcado: nunca entra aqui
        void supabase
          .rpc("registrar_login_handoff", {
            p_nonce: handoff,
            p_access: access_token,
            p_refresh: refresh_token,
          })
          .then(({ error }) => {
            if (error) {
              void supabase
                .rpc("falhar_login_handoff", { p_nonce: handoff })
                .then(() => {}, () => {});
              router.replace(urlErroLink());
              return;
            }
            router.replace(
              `/auth/confirmado?next=${encodeURIComponent(destinoFinal())}`
            );
          });
      }
    } else {
      void supabase.auth.getSession().then(({ data }) => ir(data.session));
    }
    return () => subscription.unsubscribe();
  }, [supabase, entrar, router, urlErroLink, params, destinoFinal]);

  // countdown do reenvio — tick de 1s até zerar
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // a aba do e-mail só confirma e se fecha — quem entra é ESTA aba.
  // onAuthStateChange cobre o broadcast multi-tab do supabase-js; o poll +
  // visibilitychange/focus cobrem onde o broadcast não chega
  useEffect(() => {
    if (!enviado) return;
    let entrou = false;
    // o SIGNED_IN do próprio setSession do handoff não pode entrar antes da
    // checagem de e-mail — o evento dispara durante o await e correria o ir
    let conferindo = false;
    const ir = (session: Session | null) => {
      if (entrou || !session) return;
      entrou = true;
      entrar(session, "link");
    };
    const checar = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        ir(data.session);
        return;
      }
      // link aberto em outro navegador/app: a aba do e-mail depositou os
      // tokens no handoff — resgata aqui (uso único) e assina nesta aba
      const pedido = pedidoRef.current;
      if (!pedido) return;
      // deadline do pedido (em + janela): o link OTP vale 1h — passado
      // disso nem o clique mais válido resolve, e sem saída o painel gira
      // o poll até a pessoa desistir. Depois do getSession de propósito:
      // uma sessão que já chegou entra mesmo com o pedido vencido
      if (Date.now() - pedido.em > JANELA_PEDIDO) {
        entrou = true;
        pedidoRef.current = null;
        limparPedido();
        setEnviado(false);
        setErro("O link expirou. Peça um novo pra entrar.");
        return;
      }
      const { data: h } = await supabase.rpc("pegar_login_handoff", {
        p_nonce: pedido.h,
      });
      const tokens = h as {
        access_token?: string;
        refresh_token?: string;
        failed?: boolean;
        expired?: boolean;
      } | null;
      // a aba do e-mail achou o link queimado/expirado — para de esperar e
      // mostra o mesmo card de link inválido (aqui o "pedir novo link" faz
      // sentido: é o mesmo navegador)
      if (tokens?.failed) {
        entrou = true;
        pedidoRef.current = null;
        limparPedido();
        setEnviado(false);
        router.replace(urlErroLink());
        return;
      }
      // handoff publicado mas a aba dormiu além do TTL de 10min — os tokens
      // morreram no servidor e nunca vão chegar; esperar era spinner eterno
      if (tokens?.expired) {
        entrou = true;
        pedidoRef.current = null;
        limparPedido();
        setEnviado(false);
        setErro("O link expirou antes de ser aberto. Peça um novo link.");
        return;
      }
      if (!tokens?.access_token || !tokens.refresh_token) return;
      conferindo = true;
      const { data: s, error } = await supabase.auth.setSession({
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
      });
      // tokens rejeitados = nonce envenenado/morto — parar o poll e avisar;
      // esperar num nonce consumido não resolve nada
      if (error || !s.session) {
        entrou = true;
        pedidoRef.current = null;
        limparPedido();
        setEnviado(false);
        router.replace(urlErroLink());
        return;
      }
      // o nonce é bearer: quem conhece o h pode depositar tokens de OUTRA
      // conta (fixação). A sessão só vale se o e-mail bater com o que pediu
      // o link — mismatch derruba a sessão plantada na hora
      const { data: u } = await supabase.auth.getUser();
      const emailSessao = (u.user?.email ?? s.session.user.email)?.toLowerCase();
      if (emailSessao !== pedido.email) {
        entrou = true;
        pedidoRef.current = null;
        limparPedido();
        await supabase.auth.signOut();
        setEnviado(false);
        setErro("Este link não corresponde a este e-mail. Peça um novo.");
        return;
      }
      entrou = true;
      entrar(s.session, "link");
    };
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && !conferindo) ir(session);
    });
    const intervalo = setInterval(checar, 2500);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") checar();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    return () => {
      subscription.unsubscribe();
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
    };
  }, [enviado, supabase, entrar, router, urlErroLink]);

  const erroParam = params.get("erro");
  const motivoParam = params.get("motivo");
  // ?erro=google* (retorno OAuth) vence; ?motivo=sessao é o middleware
  // avisando que a sessão ilegível foi limpa — ambos pelo mapeamento central
  const avisoUrl = mensagemErroOauthParam(erroParam) ?? mensagemMotivoParam(motivoParam);
  const chaveAvisoUrl = `${erroParam ?? ""}|${motivoParam ?? ""}`;
  const erroVisivel = erro ?? (avisoUrlDispensado === chaveAvisoUrl ? null : avisoUrl);

  // dispensar = nova tentativa ou troca de modo: some da tela E da URL
  // (senão o refresh traz o aviso velho de volta). Só erro/motivo saem —
  // next, e e o resto da query ficam. replaceState mantém o estado do
  // router do Next e o useSearchParams acompanha
  function dispensarAvisoUrl() {
    setAvisoUrlDispensado(chaveAvisoUrl);
    const q = new URLSearchParams(location.search);
    if (!q.has("erro") && !q.has("motivo")) return;
    // link-invalido tem painel próprio, que já limpa pela própria saída
    if (q.get("erro") != null && !q.get("erro")!.startsWith("google")) return;
    q.delete("erro");
    q.delete("motivo");
    const busca = q.toString();
    history.replaceState(
      history.state,
      "",
      `${location.pathname}${busca ? `?${busca}` : ""}${location.hash}`
    );
  }

  async function pedirLink() {
    setLoading(true);
    setErro(null);
    dispensarAvisoUrl();
    try {
      const destino = destinoFinal();
      const handoff = novoUuid();
      const { error } = await otp.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: {
          // precisa ser true: pré-cadastrado existe em profiles mas ainda
          // não tem row em auth.users (o vínculo é no 1º login, via
          // handle_new_user). Com false o GoTrue não manda link nenhum pra
          // quem nunca entrou. Quem NÃO está na allowlist é barrado pelo
          // trigger 0045 — o 500 volta e vira "e-mail não cadastrado" no
          // mapeamento de erro
          shouldCreateUser: true,
          // implicit: a sessão chega no hash (#access_token) — o destino
          // precisa ser uma página de client, rota de servidor não vê hash.
          // /auth/link, não /login: lá o middleware desvia usuário já logado
          // (browser do e-mail com sessão antiga) antes da página rodar, e o
          // hash morreria no redirect. ?h= é o nonce do handoff (0049)
          emailRedirectTo: `${location.origin}/auth/link?next=${encodeURIComponent(destino)}&h=${handoff}`,
        },
      });
      if (error) {
        // 429 com "after N seconds" = cooldown por e-mail: um link acabou de
        // sair, honesto mostrar o painel. Sem os segundos é o limite global
        // de envios do projeto — nenhum e-mail saiu, o painel prometeria um
        // link que não vem (turma inteira logando junto bate nele)
        const seg = /after (\d+) seconds/.exec(error.message);
        if (seg) {
          setEnviado(true);
          setCooldown(Number(seg[1]));
        } else if (
          error.code === "over_email_send_rate_limit" ||
          error.code === "over_request_rate_limit"
        ) {
          // limite de envios/pedidos do GoTrue: pausa temporária, não erro
          // do e-mail — o cooldown segura o reenvio pra não martelar
          setErro("Muitos pedidos de uma vez. Tente de novo em alguns minutos.");
          setCooldown(COOLDOWN);
        } else if (ehErroInfraSignup(error)) {
          // 500 pelado do signup: allowlist-miss ou infra? A RPC anon
          // confere a allowlist de verdade; se ela falhar assume instável —
          // acusar "não cadastrado" numa pessoa cadastrada é o pior erro
          const { data: liberado } = await supabase.rpc("email_liberado", {
            p_email: email.trim().toLowerCase(),
          });
          setErro(liberado === false ? NAO_CADASTRADO : INSTAVEL);
        } else {
          setErro(mensagemErro(error, "link"));
        }
      } else {
        // o nonce só vale pro link que saiu de verdade — num 429 nenhum
        // e-mail novo carrega este h, e sobrescrever o ref (ou a storage)
        // orfanaria o nonce do link anterior que ainda pode ser clicado
        const pedido: PedidoLogin = {
          h: handoff,
          email: email.trim().toLowerCase(),
          em: Date.now(),
        };
        pedidoRef.current = pedido;
        gravarPedido(pedido);
        setEnviado(true);
        setCooldown(COOLDOWN);
      }
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  async function entrarComSenha(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErro(null);
    dispensarAvisoUrl();
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password: senha,
      });
      if (error) setErro(mensagemErro(error, "senha"));
      else {
        // login real venceu — sai da demo antes de entrar
        limparCookiesDemo();
        gravarUltimoMetodoClient("senha");
        router.push(destinoFinal());
      }
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  // recovery implícito (mesmo client do magic link, sem pkce): o link pousa
  // em /auth/definir-senha, que detecta #type=recovery e pede só a senha
  // nova. Caminho de quem deslogou e esqueceu — dentro do app o mesmo reset
  // mora no dialog de senha do perfil
  async function esqueciSenha() {
    const alvo = email.trim();
    if (!alvo) {
      setErro("Digite seu e-mail pra receber o link de redefinição.");
      return;
    }
    setErro(null);
    setResetEnviando(true);
    try {
      const { error } = await otp.auth.resetPasswordForEmail(alvo, {
        redirectTo: `${window.location.origin}/auth/definir-senha`,
      });
      if (error) {
        setErro("Não foi possível enviar o link de redefinição. Tente de novo.");
        return;
      }
      setResetEnviado(true);
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setResetEnviando(false);
    }
  }

  // selo "Usado por último": lê o cookie local depois do mount
  useEffect(() => {
    const ler = () => setUltimoMetodo(lerUltimoMetodoClient());
    ler();
  }, []);

  async function entrarComGoogle() {
    setGoogleLoading(true);
    setErro(null);
    dispensarAvisoUrl();
    try {
      const destino = destinoFinal();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${location.origin}/auth/confirm?next=${encodeURIComponent(destino)}&origem=oauth`,
        },
      });
      if (error) {
        // a copy fica genérica pra pessoa; o motivo real (provider
        // desabilitado, config) vai pro console pra quem investiga — só
        // código e mensagem do SDK, nada de e-mail
        console.error("login google: signInWithOAuth falhou", {
          code: (error as { code?: string }).code ?? null,
          name: error.name ?? null,
          status: (error as { status?: number }).status ?? null,
          message: error.message,
        });
        setErro("Não foi possível iniciar o acesso com o Google. Tente de novo.");
        setGoogleLoading(false);
      }
    } catch (e) {
      console.error("login google: signInWithOAuth lançou", e);
      setErro("Sem conexão. Tente de novo.");
      setGoogleLoading(false);
    }
  }

  // se a pessoa voltar pelo histórico (bfcache) após abrir o OAuth, destrava o botão
  useEffect(() => {
    const aoMostrar = (e: PageTransitionEvent) => {
      if (e.persisted) setGoogleLoading(false);
    };
    window.addEventListener("pageshow", aoMostrar);
    return () => window.removeEventListener("pageshow", aoMostrar);
  }, []);

  const mmss = `${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, "0")}`;
  // link expirado/usado chega como ?erro=link-invalido (de /auth/confirm ou
  // do normalizador de #error=) — merece tela própria, não o form com um aviso.
  // Erros ?erro=google* permanecem no formulário para permitir nova tentativa.
  const erroLink = erroParam != null && !erroParam.startsWith("google");
  const painel = erroLink ? "erro-link" : enviado ? "enviado" : "form";

  // erro de autenticação é a saída do submit: sem foco explícito o botão
  // desabilitado devolve document.activeElement pro body e a pessoa perde o fio
  useEffect(() => {
    if (erroVisivel) alertaErroRef.current?.focus();
  }, [erroVisivel, painel]);

  return (
    // flex + m-auto (não place-items-center): com o teclado virtual
    // encolhendo o viewport (resizes-content), o topo continua rolável.
    // flex, não grid: em grid o w-full do filho resolve contra o padding
    // box e vaza o padding lateral (1rem ou o safe-area, o que for maior)
    // lg:pl-[50%] reserva a metade esquerda pro painel fixo da marca
    // (LoginHero) — o form continua centrado na metade que sobra
    <div className="flex min-h-[100dvh] flex-col bg-background lg:pl-[50%]">
      <LoginHero />

      {/* cabeçalho mobile full-bleed: eco do painel desktop — fundo em
          gradiente ink→verde, glow lime que respira, wordmark centralizado e
          a colagem de fotos da turma; no lg+ o LoginHero assume esse papel e
          o form traz a própria marca */}
      <div className="relative overflow-hidden bg-[linear-gradient(165deg,var(--brand-ink),color-mix(in_srgb,var(--brand-ink)_80%,var(--brand-lime)))] px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] text-center sm:px-6 sm:pb-5 sm:pt-[calc(1.25rem+env(safe-area-inset-top))] lg:hidden">
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -top-12 left-1/2 size-72 -translate-x-1/2 rounded-full bg-[var(--brand-lime)]/25 blur-3xl"
          animate={{ scale: [1, 1.15, 1], opacity: [0.55, 0.85, 0.55] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        />
        <p className="relative text-2xl font-black italic tracking-tight sm:text-3xl">
          <span className="text-white">REALIZA</span>
          <span className="text-[var(--role-mentorado)]">.</span>
          <span className="text-[var(--brand-lime)]">VC</span>
        </p>
        <p className="relative mt-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60 sm:mt-1.5">
          Programa de Mentoria Social
        </p>
        <div className="relative mx-auto mt-2.5 flex max-w-md items-end justify-center gap-2.5 sm:mt-4 sm:gap-3">
          {FOTOS_MOBILE.map((f) => (
            <motion.div
              key={f.fotos[0].src}
              initial={{ opacity: 0, y: 18, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.5, ease: EASE, delay: f.entradaDelay }}
              className={f.cls}
            >
              <FotoCarrossel
                fotos={f.fotos}
                intervalo={f.intervalo}
                imgClassName="rounded-xl object-[50%_22%] sm:rounded-2xl sm:object-center"
              />
            </motion.div>
          ))}
        </div>
      </div>

      <div className="m-auto w-full max-w-sm pb-[calc(0.75rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-3 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pt-5 lg:max-w-md lg:pt-0">
        {/* marca já veio no painel/banda — aqui vai o título da ação */}
        <div className="lg:mb-8">
          <h1 className="text-xl font-semibold tracking-tight max-lg:sr-only">Entrar</h1>
          <p className="mt-1.5 hidden text-sm text-muted-foreground lg:block">
            Use o e-mail cadastrado no programa.
          </p>
        </div>

        {/* feedback: crossfade form ↔ confirmação — o painel sucede o form no
            mesmo espaço em vez de corte seco (§2). Troca de estado do kit:
            o painel entrante recebe o foco — menos o form, que tem autoFocus
            próprio no campo de e-mail */}
        <FadeTroca chave={painel} foco={painel !== "form"}>
          {painel === "erro-link" ? (
            <div className="rounded-xl bg-card shadow-[var(--shadow-border)] p-6 outline-none">
              <div className="grid size-10 place-items-center rounded-full bg-destructive/10 text-destructive">
                <WarningCircle size={20} weight="bold" aria-hidden="true" />
              </div>
              <p className="mt-4 font-medium">Link inválido ou expirado</p>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Cada link vale uma vez só e por pouco tempo. Peça um novo pra
                entrar.
              </p>
              <Button
                type="button"
                className="mt-5 w-full"
                onClick={() => {
                  // saída terminal: o card de erro é o fim deste pedido
                  pedidoRef.current = null;
                  limparPedido();
                  const next = params.get("next");
                  router.replace(
                    `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`
                  );
                }}
              >
                Pedir novo link
              </Button>
            </div>
          ) : painel === "enviado" ? (
            <div className="rounded-xl bg-card shadow-[var(--shadow-border)] p-6 outline-none">
              <div className="grid size-10 place-items-center rounded-full bg-[var(--brand-lime)] text-[var(--brand-ink)]">
                <EnvelopeSimple size={20} weight="bold" aria-hidden="true" />
              </div>
              <p className="mt-4 font-medium">Link enviado</p>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Enviamos um link para{" "}
                <span className="font-medium text-foreground">{email}</span>.
                Abra o e-mail e toque no link pra entrar. Se
                não chegar em alguns minutos, confira a pasta de spam ou lixo
                eletrônico.
              </p>
              {/* reenvio invalida o anterior — evita o clique no e-mail
                  velho que cai no card de link inválido */}
              <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
                Pediu mais de uma vez? Só o link mais recente funciona.
              </p>
              <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                <CircleNotch size={13} className="animate-spin shrink-0" aria-hidden="true" />
                Esta página entra sozinha quando você abrir o link.
              </p>
              <div className="mt-5 space-y-2">
                {/* falha do reenvio — o form está desmontado, o erro mora aqui */}
                {erro && (
                  <p
                    ref={alertaErroRef}
                    role="alert"
                    tabIndex={-1}
                    className="text-sm text-destructive outline-none"
                  >
                    {erro}{" "}
                    {erro === NAO_CADASTRADO && (
                      <a
                        href={pedirAcessoHref(email)}
                        className="inline-flex min-h-8 items-center font-medium text-foreground underline underline-offset-2"
                      >
                        Pedir acesso
                      </a>
                    )}
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={cooldown > 0 || loading}
                  onClick={pedirLink}
                >
                  {cooldown > 0 ? (
                    <span className="tabular-nums">Reenviar em {mmss}</span>
                  ) : loading ? (
                    "Enviando…"
                  ) : (
                    "Reenviar link"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    // troca de e-mail = pedido novo: o nonce anterior morre
                    // junto senão um clique no link velho entraria na conta
                    // errada depois de um novo pedido
                    pedidoRef.current = null;
                    limparPedido();
                    setEnviado(false);
                    setCooldown(0);
                    setErro(null);
                  }}
                >
                  Usar outro e-mail
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-6">
              {/* segmento concêntrico: raio externo = interno + padding (8+4=12).
                  escolha excludente → radio com legend (não tablist): setas e
                  estado "selecionado" vêm de graça, sem tabpanel nem roving tabindex */}
              <fieldset className="rounded-[0.875rem] bg-muted p-1 shadow-[var(--trilho)]">
                <legend className="sr-only">Forma de entrada</legend>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: "link", label: "Link por e-mail", icon: EnvelopeSimple },
                      { id: "senha", label: "Senha", icon: Key },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <label
                      key={id}
                      className={cn(
                        "relative flex h-11 cursor-pointer select-none items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 md:h-10",
                        modo === id
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <input
                        type="radio"
                        name="modo-login"
                        value={id}
                        checked={modo === id}
                        onChange={() => {
                          setModo(id);
                          setErro(null);
                          dispensarAvisoUrl();
                        }}
                        className="sr-only"
                      />
                      {/* continuidade espacial: o pill desliza entre as opções
                          no lugar do corte de bg (§2) */}
                      {modo === id && (
                        <motion.span
                          layoutId="login-modo"
                          transition={T.pill}
                          aria-hidden
                          className="absolute inset-0 rounded-lg bg-card shadow-[var(--shadow-border)]"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1.5 whitespace-nowrap text-[13px] sm:text-sm">
                        <Icon size={16} aria-hidden="true" />
                        {label}
                      </span>
                      {ultimoMetodo === id && (
                        <SeloUltimo className="-top-2.5 right-2 z-10" />
                      )}
                    </label>
                  ))}
                </div>
              </fieldset>

              <form
                onSubmit={modo === "link" ? (e) => { e.preventDefault(); void pedirLink(); } : entrarComSenha}
                className="mt-3 space-y-2.5 sm:mt-5 sm:space-y-4"
              >
                <div className="space-y-1 sm:space-y-2">
                  <Label htmlFor="email">E-mail</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {modo === "link" && (
                    <p className="text-xs text-muted-foreground">
                      A gente manda um link pra esse e-mail. Não precisa de senha.
                    </p>
                  )}
                </div>

                {/* continuidade: o campo cresce e empurra o submit — a altura
                    preserva a continuidade em vez de teleportar o layout (§2) */}
                <AnimatePresence initial={false}>
                  {modo === "senha" && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0, transition: T.micro }}
                      transition={T.panel}
                      className="overflow-hidden"
                    >
                      <div className="space-y-1 sm:space-y-2">
                        <Label htmlFor="senha">Senha</Label>
                        <PasswordInput
                          id="senha"
                          required
                          autoComplete="current-password"
                          value={senha}
                          onChange={(e) => setSenha(e.target.value)}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {erroVisivel && (
                  <p
                    ref={alertaErroRef}
                    role="alert"
                    tabIndex={-1}
                    className="text-sm text-destructive outline-none"
                  >
                    {erroVisivel}{" "}
                    {/* allowlist miss gets a real way out: the mailto carries
                        the typed email in the body so it is not retyped (REALIZA-35) */}
                    {(erroVisivel === NAO_CADASTRADO || erroVisivel === GOOGLE_NAO_LIBERADO) && (
                      <a
                        href={pedirAcessoHref(email)}
                        className="inline-flex min-h-8 items-center font-medium text-foreground underline underline-offset-2"
                      >
                        Pedir acesso
                      </a>
                    )}
                  </p>
                )}

                <Button type="submit" className="min-h-11 w-full" disabled={loading || googleLoading}>
                  {loading
                    ? modo === "link" ? "Enviando…" : "Entrando…"
                    : modo === "link" ? "Receber link de acesso" : "Entrar"}
                </Button>

                {modo === "senha" &&
                  (resetEnviado ? (
                    <p
                      role="status"
                      className="rounded-lg border border-border px-3 py-2.5 text-center text-xs leading-relaxed text-muted-foreground"
                    >
                      Se esse e-mail estiver cadastrado, o link de
                      redefinição chega em alguns minutos. Não chegou? Confira
                      o spam ou lixo eletrônico, ou entre pelo link de e-mail,
                      que não precisa de senha.
                    </p>
                  ) : (
                    <div className="space-y-0 sm:space-y-1">
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto min-h-11 w-full whitespace-normal px-1 py-1 text-balance leading-snug md:pointer-fine:min-h-7"
                        onClick={() => void esqueciSenha()}
                        disabled={resetEnviando}
                      >
                        {resetEnviando
                          ? "Enviando…"
                          : "Esqueci a senha"}
                      </Button>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto min-h-11 w-full whitespace-normal px-1 py-1 text-balance leading-snug text-muted-foreground md:pointer-fine:min-h-7"
                        onClick={() => {
                          setModo("link");
                          setErro(null);
                        }}
                      >
                        Entrar sem senha, pelo link de e-mail
                      </Button>
                    </div>
                  ))}
              </form>

              <div className="relative my-2.5 flex items-center sm:my-5" aria-hidden="true">
                <span className="w-full border-t border-border" />
                <span className="bg-card px-3 text-xs text-muted-foreground">ou</span>
                <span className="w-full border-t border-border" />
              </div>

              <Button
                type="button"
                variant="outline"
                className="relative min-h-11 w-full gap-2.5"
                disabled={loading || googleLoading}
                onClick={() => void entrarComGoogle()}
              >
                {googleLoading ? (
                  <CircleNotch size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <GoogleIcon />
                )}
                {googleLoading ? "Conectando com o Google…" : "Entrar com Google"}
                {ultimoMetodo === "google" && <SeloUltimo className="-top-2 right-3" />}
              </Button>
            </div>
          )}
        </FadeTroca>
        <p className="mt-2.5 text-center text-xs text-muted-foreground sm:mt-4">
          <span className="pointer-events-none block -mb-2.5 leading-5 md:pointer-fine:mb-0">
            Ao continuar, você concorda com os
          </span>{" "}
          <span className="inline-flex flex-wrap items-center justify-center gap-x-1">
            <Link
              href="/termos"
              className="inline-flex min-h-11 items-center rounded-sm px-0.5 font-medium text-foreground underline decoration-foreground/60 underline-offset-4 outline-none transition-colors hover:text-foreground/80 focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-fine:min-h-0 md:pointer-fine:px-0"
            >
              Termos de Uso
            </Link>{" "}
            <span>e a</span>{" "}
            <span className="inline-flex items-center">
              <Link
                href="/privacidade"
                className="inline-flex min-h-11 items-center rounded-sm pl-0.5 font-medium text-foreground underline decoration-foreground/60 underline-offset-4 outline-none transition-colors hover:text-foreground/80 focus-visible:ring-3 focus-visible:ring-ring/50 md:pointer-fine:min-h-0 md:pointer-fine:pl-0"
              >
                Política de Privacidade
              </Link>
              .
            </span>
          </span>
        </p>
        <SiteFooter
          linksLegais={false}
          className="mt-1 border-t border-border/50 pt-2 sm:mt-2 sm:pt-3.5 md:pointer-fine:mt-5 md:pointer-fine:pt-4"
        />
      </div>
    </div>
  );
}

/** Selo "Usado por último": chip no canto do controle do método (absolute
 *  — não empurra o layout nem o pill deslizante). aria-hidden: é reforço
 *  visual; o controle já é acessível pelo próprio rótulo. */
function SeloUltimo({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      data-selo-ultimo=""
      className={cn(
        "pointer-events-none absolute rounded-full bg-[var(--brand-lime)] px-1.5 py-px text-[10px] font-semibold leading-4 text-[var(--brand-ink)] shadow-[var(--tecla-pilula)]",
        className
      )}
    >
      {SELO_ULTIMO}
    </span>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.08.72-2.46 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.12A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.26A7.2 7.2 0 0 1 4.9 12c0-.78.14-1.54.38-2.26V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.12Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.12C6.23 6.89 8.88 4.78 12 4.78Z"
      />
    </svg>
  );
}

type Foto = { src: string; w: number; h: number; legenda?: string };

const SEDE: Foto = { src: "/login/parceiros.webp", w: 1400, h: 788, legenda: "Sede parceira" };
const DUPLA: Foto = { src: "/login/dupla.webp", w: 1300, h: 731, legenda: "Mentoria em dupla" };
const GRUPO: Foto = { src: "/login/grupo.webp", w: 1300, h: 731, legenda: "Primeira turma" };
const FORMACAO_TV: Foto = { src: "/login/formacao-tv.webp", w: 1300, h: 2311, legenda: "Formação" };
const CONVERSA: Foto = { src: "/login/conversa.webp", w: 1300, h: 2311, legenda: "Encontro de mentoria" };
const AULA: Foto = { src: "/login/aula.webp", w: 1300, h: 2311, legenda: "Aula do programa" };
const ALUNA: Foto = { src: "/login/aluna.webp", w: 900, h: 1600, legenda: "Aluna em atividade" };
const RETRATO: Foto = { src: "/login/retrato.webp", w: 900, h: 1600, legenda: "Voluntária" };
const EDUCADOR: Foto = { src: "/login/educador.webp", w: 900, h: 1600, legenda: "Formação de educadores" };
const ATIVIDADE: Foto = { src: "/login/atividade.webp", w: 900, h: 1600, legenda: "Roda da Vida" };
const FORMACAO: Foto = { src: "/login/formacao.webp", w: 900, h: 1600, legenda: "Equipe Realiza" };
const SELFIE: Foto = { src: "/login/selfie.webp", w: 900, h: 1600, legenda: "Turma 1" };

type SlotHero = {
  /** classes de posicionamento + rotação de repouso (propriedade `rotate`
   *  do CSS — compõe com o transform do float no filho) */
  pos: string;
  /** aspect-[a/b] + largura relativa */
  ar: string;
  largura: string;
  entradaDelay: number;
  bobDur: number;
  bobAmp: number;
  bobDelay: number;
  /** pool do carrossel — o slot alterna entre as fotos em crossfade */
  fotos: Foto[];
  intervalo: number;
};

const SLOTS: SlotHero[] = [
  {
    pos: "top-[2%] left-0 rotate-[-4deg]",
    ar: "aspect-[16/10]",
    largura: "w-[44%]",
    entradaDelay: 0.05,
    bobDur: 6.5,
    bobAmp: -9,
    bobDelay: 0,
    fotos: [SEDE, FORMACAO_TV, CONVERSA],
    intervalo: 6200,
  },
  {
    pos: "top-0 right-[1%] rotate-[3deg]",
    ar: "aspect-[3/4]",
    largura: "w-[29%]",
    entradaDelay: 0.2,
    bobDur: 7.5,
    bobAmp: -12,
    bobDelay: 0.8,
    fotos: [ALUNA, RETRATO, EDUCADOR],
    intervalo: 7800,
  },
  {
    pos: "bottom-[10%] left-[4%] rotate-[2.5deg]",
    ar: "aspect-[3/4]",
    largura: "w-[30%]",
    entradaDelay: 0.35,
    bobDur: 8.5,
    bobAmp: -8,
    bobDelay: 1.6,
    fotos: [ATIVIDADE, FORMACAO, SELFIE],
    intervalo: 8400,
  },
  {
    pos: "bottom-0 right-[5%] rotate-[-2.5deg]",
    ar: "aspect-[16/10]",
    largura: "w-[57%]",
    entradaDelay: 0.5,
    bobDur: 7,
    bobAmp: -10,
    bobDelay: 0.4,
    fotos: [DUPLA, GRUPO, AULA],
    intervalo: 7000,
  },
];

/** mesmos pools do painel, reduzidos pra 3 slots no mobile */
const FOTOS_MOBILE: { cls: string; entradaDelay: number; intervalo: number; fotos: Foto[] }[] = [
  { cls: "relative h-[74px] w-[42%] rotate-[-2deg] sm:h-28 sm:w-[46%]", entradaDelay: 0.05, intervalo: 6500, fotos: [DUPLA, AULA, GRUPO] },
  { cls: "relative h-[74px] w-[29%] rotate-[2.5deg] sm:h-28 sm:w-[27%]", entradaDelay: 0.18, intervalo: 8000, fotos: [ALUNA, EDUCADOR, RETRATO] },
  { cls: "relative h-[74px] w-[29%] rotate-[-3deg] sm:h-28 sm:w-[27%]", entradaDelay: 0.31, intervalo: 7300, fotos: [ATIVIDADE, SELFIE, FORMACAO] },
];

/** Carrossel de crossfade dentro de um slot da colagem: as fotos ficam
 *  empilhadas em absolute (o container segura o aspect) e a ativa sobe de
 *  opacidade; a legenda chip remonta junto. Com prefers-reduced-motion o
 *  intervalo nem liga — fica sempre a primeira foto. */
function FotoCarrossel({
  fotos,
  intervalo,
  legenda,
  imgClassName,
}: {
  fotos: Foto[];
  intervalo: number;
  legenda?: boolean;
  imgClassName?: string;
}) {
  const [i, setI] = useState(0);
  const reduzir = useReducedMotion();
  useEffect(() => {
    if (reduzir || fotos.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % fotos.length), intervalo);
    return () => clearInterval(t);
  }, [fotos.length, intervalo, reduzir]);
  const atual = fotos[i];
  return (
    <>
      {fotos.map((f, n) => (
        <motion.img
          key={f.src}
          src={f.src}
          alt=""
          width={f.w}
          height={f.h}
          initial={false}
          animate={{ opacity: n === i ? 1 : 0 }}
          transition={{ duration: 0.9, ease: "easeInOut" }}
          style={{ zIndex: n === i ? 1 : 0 }}
          className={cn(
            "absolute inset-0 h-full w-full rounded-2xl object-cover shadow-2xl ring-1 ring-white/15",
            imgClassName
          )}
        />
      ))}
      {legenda && atual.legenda && (
        <motion.span
          key={i}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
          className="absolute bottom-2.5 left-2.5 z-[2] rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm"
        >
          {atual.legenda}
        </motion.span>
      )}
    </>
  );
}

/** Painel institucional do /login — só desktop (lg+), position:fixed, metade
 *  esquerda da tela; a coluna reserva o espaço com lg:pl-[50%]. Superfície ink
 *  da marca com o wordmark centralizado sobre um glow lime que respira, e
 *  uma colagem em carrossel (FotoCarrossel) das fotos reais do programa com
 *  entrada escalonada + bob dessincronizado (com sway de rotação). Tudo
 *  decorativo (aria-hidden) e transform/motion: o MotionConfig
 *  reducedMotion="user" do layout zera a animação pra quem prefere menos
 *  movimento, e o carrossel desliga o intervalo via useReducedMotion. */
function LoginHero() {
  return (
    <aside
      aria-hidden="true"
      className="fixed inset-y-0 left-0 hidden w-1/2 flex-col overflow-hidden bg-[var(--brand-ink)] p-10 lg:flex xl:p-14"
    >
      {/* glow lime atrás do logo — disco borrado que respira devagar */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-4 size-80 -translate-x-1/2 rounded-full bg-[var(--brand-lime)]/20 blur-3xl"
        animate={{ scale: [1, 1.15, 1], opacity: [0.5, 0.85, 0.5] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* marca centralizada — wordmark em texto puro (o PNG some sobre ink
          no tema claro); mesma construção do SiteFooter/Logo dark */}
      <div className="relative mt-3 text-center">
        <p className="text-4xl font-black italic tracking-tight xl:text-5xl">
          <span className="text-white">REALIZA</span>
          <span className="text-[var(--role-mentorado)]">.</span>
          <span className="text-[var(--brand-lime)]">VC</span>
        </p>
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
          Programa de Mentoria Social
        </p>
        <p className="mx-auto mt-6 max-w-sm text-xl font-semibold tracking-tight text-balance text-white xl:text-2xl">
          A jornada da mentoria,{" "}
          <span className="text-[var(--brand-lime)]">toda num lugar só.</span>
        </p>
      </div>

      {/* colagem flutuante: cada slot sobe uma vez na entrada (wrapper com a
          rotação de repouso), o bob+sway mora no filho e o FotoCarrossel
          alterna as fotos em crossfade com cadência própria */}
      <div className="relative mt-4 min-h-0 flex-1">
        {SLOTS.map((f) => (
          <motion.div
            key={f.fotos[0].src}
            // a largura tem que morar no absolute (o pai shrink-wrap);
            // w-% no filho resolveria contra um pai que depende dele
            className={`absolute ${f.pos} ${f.largura}`}
            initial={{ opacity: 0, y: 26, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, ease: EASE, delay: f.entradaDelay }}
          >
            <motion.div
              animate={{ y: [0, f.bobAmp, 0], rotate: [0, 1.2, 0] }}
              transition={{
                duration: f.bobDur,
                repeat: Infinity,
                ease: "easeInOut",
                delay: f.bobDelay,
              }}
              className={`relative ${f.ar}`}
            >
              <FotoCarrossel fotos={f.fotos} intervalo={f.intervalo} legenda />
            </motion.div>
          </motion.div>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {["Coordenação", "Supervisoras", "Mentores", "Jovens", "Especialistas"].map(
          (papel) => (
            <span
              key={papel}
              className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-medium text-white/65"
            >
              {papel}
            </span>
          )
        )}
      </div>
    </aside>
  );
}
