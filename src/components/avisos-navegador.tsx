"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellRinging, BellSlash, ChatCircleText } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { demoAtivoClient } from "@/lib/demo/shared";
import { toast } from "@/lib/toast";
import {
  ativarPush,
  desativarPush,
  estadoPush,
  type EstadoPush,
} from "@/lib/push/cliente";

const TEXTO: Record<EstadoPush, string> = {
  "sem-suporte": "Este navegador não recebe avisos fora do app.",
  negada:
    "Avisos bloqueados neste navegador. Para liberar: toque no ícone de sino cortado na barra de endereços, escolha Notificações e depois Permitir. Em seguida, volte aqui.",
  inscrita: "Avisos neste navegador ativos.",
  disponivel:
    "Receba avisos neste navegador mesmo com o app fechado. Ao tocar em Ativar, o navegador pede permissão. Se nenhuma janela aparecer, toque no ícone de sino na barra de endereços e escolha Permitir.",
};

/** Opt-in do push de navegador, no rodapé do painel do sininho. Só pede
 *  permissão no clique em "Ativar"; sem suporte ou na demo não aparece. */
export function AvisosNavegador() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    // demo não tem profile real — não há onde guardar a inscrição
    if (demoAtivoClient()) return;
    void estadoPush().then((e) => {
      if (vivo) setEstado(e);
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (estado == null || estado === "sem-suporte") return null;

  async function alternar() {
    setOcupado(true);
    try {
      setEstado(estado === "inscrita" ? await desativarPush() : await ativarPush());
    } catch (e) {
      toast.error((e as Error).message || "Não foi possível mudar os avisos agora.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex items-center gap-3 border-t border-border px-4 py-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        {estado === "negada" ? <BellSlash size={14} aria-hidden /> : <BellRinging size={14} aria-hidden />}
      </span>
      <p role="status" className="min-w-0 flex-1 text-xs leading-snug text-muted-foreground">
        {TEXTO[estado]}
      </p>
      {estado !== "negada" && (
        <Button
          type="button"
          variant={estado === "inscrita" ? "ghost" : "outline"}
          size="xs"
          disabled={ocupado}
          aria-busy={ocupado || undefined}
          onClick={() => void alternar()}
          className="shrink-0"
        >
          {estado === "inscrita" ? "Desativar" : "Ativar"}
        </Button>
      )}
    </div>
  );
}

// ---------- lembrete na entrada (soft prompt nosso) ----------

/** Prazo pra reinsinuar depois de um "Agora não" (ou de ter respondido). */
export const LEMBRETE_PUSH_PRAZO_MS = 30 * 24 * 60 * 60 * 1000;

function chaveLembrete(contaId?: string) {
  return `realiza:push-lembrete:${contaId || "local"}`;
}

/** Elegível = navegador disponível (sem inscrição e sem bloqueio) e sem
 *  resposta recente. Marca futura (relógio do aparelho) não reinsinua. */
export function lembretePushElegivel(
  estado: EstadoPush,
  dispensadoEm: number | null,
  agora = Date.now(),
) {
  if (estado !== "disponivel") return false;
  return dispensadoEm == null || agora - dispensadoEm >= LEMBRETE_PUSH_PRAZO_MS;
}

function lerDispensado(contaId?: string): number | null {
  try {
    const bruto = window.localStorage.getItem(chaveLembrete(contaId));
    const n = bruto ? Number(bruto) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function gravarDispensado(contaId?: string) {
  try {
    window.localStorage.setItem(chaveLembrete(contaId), String(Date.now()));
  } catch {
    // localStorage indisponível (modo privado etc.): o lembrete só não
    // ganha memória entre entradas — nunca quebra a tela por isso.
  }
}

// ---------- fallback por navegador (puro, testável) ----------

export type FamiliaNavegadorPush =
  | "chromium-desktop"
  | "chrome-android"
  | "firefox"
  | "safari-macos"
  | "ios-app"
  | "desconhecido";

/** Família do navegador pela UA — pura, sem rede e sem globals (quem chama
 *  lê `navigator.userAgent`/`maxTouchPoints`). A ordem importa: Firefox
 *  antes de Android (a UA do Firefox Android traz os dois tokens, e
 *  Chrome Android não contém "firefox"); FxiOS no iPhone segue caindo em
 *  `ios-app` pela regra de iPhone primeiro. iPadOS se anuncia como Mac —
 *  o toque desempata, mesma heurística de `dispositivo.ts`. */
export function navegadorPushDe(ua: string, maxTouchPoints = 0): FamiliaNavegadorPush {
  if (/iphone|ipad|ipod/i.test(ua)) return "ios-app";
  if (/macintosh/i.test(ua) && maxTouchPoints > 1) return "ios-app";
  if (/firefox|fxios/i.test(ua)) return "firefox";
  if (/android/i.test(ua)) return "chrome-android";
  if (/edg|opr|brave|chrome|chromium|crios/i.test(ua)) return "chromium-desktop";
  if (/safari/i.test(ua)) return "safari-macos";
  return "desconhecido";
}

const PASSOS_PUSH: Record<FamiliaNavegadorPush, readonly string[]> = {
  "chromium-desktop": [
    "Toque no ícone de sino ou cadeado na barra de endereços.",
    "Escolha Notificações e depois Permitir.",
    "Volte aqui e toque em Já permiti, ativar agora.",
  ],
  "chrome-android": [
    "Toque no cadeado ao lado do endereço.",
    "Entre em Permissões do site e depois Notificações.",
    "Escolha Permitir, volte aqui e toque em Já permiti, ativar agora.",
  ],
  firefox: [
    "Toque no cadeado na barra de endereços.",
    "Entre em Permissões deste site e depois Notificações.",
    "Escolha Permitir, volte aqui e toque em Já permiti, ativar agora.",
  ],
  "safari-macos": [
    "No Safari, abra Ajustes e entre em Sites.",
    "Escolha Notificações e Mentoria Realiza.",
    "Marque Permitir, volte aqui e toque em Já permiti, ativar agora.",
  ],
  "ios-app": [
    "Abra os Ajustes do aparelho e toque no app Mentoria Realiza.",
    "Entre em Notificações e permita os avisos.",
    "Volte aqui e toque em Já permiti, ativar agora.",
  ],
  desconhecido: [
    "Na barra de endereços, abra as configurações do site.",
    "Libere as Notificações para este site.",
    "Volte aqui e toque em Já permiti, ativar agora.",
  ],
};

/** Passos curtos pra liberar a permissão no navegador detectado. */
export function passosPush(familia: FamiliaNavegadorPush): readonly string[] {
  return PASSOS_PUSH[familia];
}

const BENEFICIOS_PUSH = [
  { icone: Bell, texto: "O aviso chega mesmo com o app fechado" },
  { icone: ChatCircleText, texto: "Tocar no aviso abre a conversa indicada" },
  { icone: BellSlash, texto: "Dá para desligar quando quiser, no sininho" },
] as const;

/** Soft prompt NOSSO na entrada do app, no Dialog do kit — não é popup
 *  nativo: o navegador só mostra o pedido dele no clique em ativar
 *  (ativarPush, como no sino), e pode ser um prompt silencioso (ícone na
 *  barra) em vez de janela. Se a tentativa volta sem conceder
 *  (disponivel/negada), o mesmo popup troca para os passos do navegador
 *  detectado, com retry — só dentro desta sessão. Monta uma vez no
 *  NotificacoesProvider (shell autenticado dos dois lados), então login
 *  nunca vê e demo/sem-suporte ficam de fora. `sinal` sobe quando chega
 *  notificação nova com o app aberto (poll do provider): recheca a
 *  elegibilidade em vez de empilhar polling novo. "Agora não", Esc e
 *  clique fora gravam a marca por conta e só reinsinuam após 30 dias. */
export function LembretePushNavegador({
  contaId,
  sinal = 0,
}: {
  contaId?: string;
  sinal?: number;
}) {
  const [visivel, setVisivel] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [etapa, setEtapa] = useState<"convite" | "fallback">("convite");
  const sinalAnterior = useRef(sinal);

  const verificar = useCallback(() => {
    let vivo = true;
    void estadoPush().then((e) => {
      if (vivo && lembretePushElegivel(e, lerDispensado(contaId))) setVisivel(true);
    });
    return () => {
      vivo = false;
    };
  }, [contaId]);

  // entrada no app
  useEffect(() => {
    if (demoAtivoClient()) return;
    return verificar();
  }, [verificar]);

  // notificação nova com o app aberto (sinal do poll do provider)
  useEffect(() => {
    if (sinal <= sinalAnterior.current) return;
    sinalAnterior.current = sinal;
    if (demoAtivoClient()) return;
    return verificar();
  }, [sinal, verificar]);

  const dispensar = useCallback(() => {
    gravarDispensado(contaId);
    setEtapa("convite");
    setVisivel(false);
  }, [contaId]);

  async function ativar() {
    setOcupado(true);
    try {
      const resultado = await ativarPush();
      if (resultado === "inscrita") {
        // Respondeu ativando: encerra e ganha a mesma marca do "Agora não"
        // pra não reinsinuar logo depois de uma desinscrição no sino.
        gravarDispensado(contaId);
        setEtapa("convite");
        setVisivel(false);
      } else if (resultado === "disponivel" || resultado === "negada") {
        // O navegador não mostrou o pedido (quieto) ou bloqueou: o mesmo
        // popup vira os passos do navegador detectado, com retry aqui.
        setEtapa("fallback");
      } else {
        // sem-suporte no meio do caminho: inelegível, encerra sem marca e
        // volta a etapa ao convite, como os outros encerramentos.
        setEtapa("convite");
        setVisivel(false);
      }
    } catch (e) {
      toast.error((e as Error).message || "Não foi possível ativar os avisos agora.");
    } finally {
      setOcupado(false);
    }
  }

  const familia = navegadorPushDe(
    typeof navigator === "undefined" ? "" : navigator.userAgent,
    typeof navigator === "undefined" ? 0 : (navigator.maxTouchPoints ?? 0),
  );

  return (
    <Dialog
      open={visivel}
      onOpenChange={(aberto) => {
        // Esc, clique fora e gesto de voltar fecham pelo kit: dispensar
        // como "Agora não" (com marca), nunca durante o pedido em voo.
        if (!aberto && !ocupado) dispensar();
      }}
    >
      <DialogContent
        size="sm"
        showCloseButton={false}
        className="max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full max-sm:max-w-none max-sm:-translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none"
      >
        {etapa === "convite" ? (
          <>
            <div className="flex flex-col items-center text-center">
              <span className="grid size-12 place-items-center rounded-full bg-muted text-foreground">
                <BellRinging size={24} aria-hidden />
              </span>
              <DialogTitle className="mt-3">
                Receba notificações mesmo com o site fechado
              </DialogTitle>
              <DialogDescription className="mt-1.5">
                Fique por dentro dos avisos das suas duplas sem precisar abrir o app.
              </DialogDescription>
            </div>
            <ul className="space-y-2.5 text-sm">
              {BENEFICIOS_PUSH.map(({ icone: Icone, texto }) => (
                <li key={texto} className="flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                    <Icone size={16} aria-hidden />
                  </span>
                  {texto}
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button type="button" variant="ghost" disabled={ocupado} onClick={() => dispensar()}>
                Agora não
              </Button>
              <Button
                type="button"
                disabled={ocupado}
                aria-busy={ocupado || undefined}
                onClick={() => void ativar()}
              >
                Ativar avisos
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="flex flex-col items-center text-center">
              <span className="grid size-12 place-items-center rounded-full bg-muted text-foreground">
                <BellSlash size={24} aria-hidden />
              </span>
              <DialogTitle className="mt-3">Falta um toque no seu navegador</DialogTitle>
              <DialogDescription className="mt-1.5">
                O pedido não apareceu ou foi bloqueado. Libere assim:
              </DialogDescription>
            </div>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
              {passosPush(familia).map((passo) => (
                <li key={passo}>{passo}</li>
              ))}
            </ol>
            <DialogFooter>
              <Button type="button" variant="ghost" disabled={ocupado} onClick={() => dispensar()}>
                Agora não
              </Button>
              <Button
                type="button"
                disabled={ocupado}
                aria-busy={ocupado || undefined}
                onClick={() => void ativar()}
              >
                Já permiti, ativar agora
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
