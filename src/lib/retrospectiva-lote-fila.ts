// Disparo do lote F16 pela fila da coordenação: guarda de papel,
// confirmação explícita para persistir, auditoria do ator em log
// estruturado e cursor opaco para o browser.
//
// A coordenação dispara e revisa — nunca lê dado de leitor com a própria
// sessão: as cargas continuam sob a sessão efêmera de cada leitor dentro
// do runner (jobs-retrospectiva.ts). O cursor do runner é um id de
// perfil; entre servidor e browser ele trafega só assinado (HMAC com a
// service_role do deploy, que nunca sai do servidor) e nunca aparece em
// log nem na UI.

import { createHmac, timingSafeEqual } from "node:crypto";
import {
  ERRO_PERSISTIR_RECUSADO,
  executarChunkRetrospectiva,
  type ContadoresChunkRetrospectiva,
  type DependenciasChunkRetrospectiva,
  type ModoLoteRetrospectiva,
  type ResultadoChunkRetrospectiva,
} from "./jobs-retrospectiva";

export const ERRO_SOMENTE_COORDENACAO =
  "Somente a coordenação pode acessar a fila de retrospectivas.";
export const ERRO_CONFIRMACAO_PERSISTIR =
  "Persistir exige confirmação explícita.";
export const ERRO_CURSOR_INVALIDO =
  "Cursor do lote inválido ou expirado — recomece o lote.";

/** Papel primário + ativo, espelho do my_role() do banco (0003): papel
 *  secundário em profile_papeis não abre a fila porque as RPCs/views da
 *  0255 também leem só o primário. Fail-closed para qualquer outro perfil. */
export function atorCoordenacao(
  eu: { id?: string; role?: string | null; ativo?: boolean | null } | null | undefined,
): { ok: true; atorId: string } | { ok: false } {
  if (!eu?.id || eu.role !== "coordenacao" || eu.ativo === false) {
    return { ok: false };
  }
  return { ok: true, atorId: eu.id };
}

/** Auditoria do disparo no padrão de log estruturado do repo (o tick
 *  imprime JobResult em console.info): quem disparou, quando, modo e
 *  contadores — nunca cursor, nome ou id de leitor. A trilha por geração
 *  continua no ledger da 0255, gravada pela própria RPC de registro. */
export function registrarDisparoLote(
  atorId: string,
  modo: ModoLoteRetrospectiva,
  contadores: ContadoresChunkRetrospectiva,
  temProximo: boolean,
): void {
  console.info(
    `retrospectiva-lote-disparo ator=${atorId} modo=${modo} em=${new Date().toISOString()} temProximo=${temProximo} contadores=${JSON.stringify(contadores)}`,
  );
}

export type ResultadoDisparoFila =
  | { ok: true; resultado: ResultadoChunkRetrospectiva }
  | { ok: false; error: string };

/** Um chunk por disparo, pela MESMA lib do job. Dry-run é livre para a
 *  coordenação; persistir exige confirmação explícita da UI E a flag de
 *  janela do deploy — as duas, fail-closed. */
export async function executarDisparoFila(
  entrada: {
    modo: ModoLoteRetrospectiva;
    confirmado?: boolean;
    cursor?: string | null;
    limite?: number;
  },
  eu: { id?: string; role?: string | null; ativo?: boolean | null } | null | undefined,
  deps: DependenciasChunkRetrospectiva,
): Promise<ResultadoDisparoFila> {
  const ator = atorCoordenacao(eu);
  if (!ator.ok) return { ok: false, error: ERRO_SOMENTE_COORDENACAO };
  if (entrada.modo === "persistir") {
    if (entrada.confirmado !== true) {
      return { ok: false, error: ERRO_CONFIRMACAO_PERSISTIR };
    }
    if (process.env.RETROSPECTIVA_LOTE_PERSISTIR !== "1") {
      return { ok: false, error: ERRO_PERSISTIR_RECUSADO };
    }
  }
  const resultado = await executarChunkRetrospectiva(
    {
      modo: entrada.modo,
      cursor: entrada.cursor ?? null,
      limite: entrada.limite,
    },
    deps,
  );
  registrarDisparoLote(
    ator.atorId,
    entrada.modo,
    resultado.contadores,
    resultado.proximoCursor !== null,
  );
  return { ok: true, resultado };
}

// --- cursor opaco assinado (servidor -> browser -> servidor) ---

const CURSOR_TTL_MS = 2 * 60 * 60 * 1000;

function chaveCursor(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
}

export function codificarCursor(cursor: string): string {
  const payload = Buffer.from(
    JSON.stringify({ c: cursor, exp: Date.now() + CURSOR_TTL_MS }),
    "utf8",
  ).toString("base64url");
  const mac = createHmac("sha256", chaveCursor()).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function lerCursor(
  token: string | null | undefined,
): { ok: true; cursor: string | null } | { ok: false } {
  if (token == null || token === "") return { ok: true, cursor: null };
  const chave = chaveCursor();
  if (!chave) return { ok: false };
  const [payload, mac] = token.split(".", 2);
  if (!payload || !mac) return { ok: false };
  const esperado = createHmac("sha256", chave).update(payload).digest();
  let recebido: Buffer;
  try {
    recebido = Buffer.from(mac, "base64url");
  } catch {
    return { ok: false };
  }
  if (
    recebido.length !== esperado.length ||
    !timingSafeEqual(recebido, esperado)
  ) {
    return { ok: false };
  }
  try {
    const dados = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { c?: unknown; exp?: unknown };
    if (typeof dados.c !== "string" || typeof dados.exp !== "number") {
      return { ok: false };
    }
    if (Date.now() > dados.exp) return { ok: false };
    return { ok: true, cursor: dados.c };
  } catch {
    return { ok: false };
  }
}
