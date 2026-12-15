import { NextResponse, type NextRequest } from "next/server";
import { autorizarCron, paramsDoTick } from "@/lib/jobs";
import {
  ERRO_PERSISTIR_RECUSADO,
  executarChunkPeloContexto,
} from "@/lib/jobs-retrospectiva";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET|POST /api/jobs/retrospectiva-rascunhos — lote F16 da retrospectiva
 *  agregada, UM chunk por chamada (manual-first, dry-run padrão):
 *
 *    ?modo=dry-run|persistir   (default dry-run; persistir exige
 *                               confirm=1 + RETROSPECTIVA_LOTE_PERSISTIR=1
 *                               no deploy, senão 403 sem rodar nada)
 *    &cursor=<pessoaId>        último processado da chamada anterior
 *    &limite=<n>               1..200 (default 25)
 *
 *  Mesmo bearer CRON_SECRET do tick. A resposta traz contadores e o
 *  proximoCursor para o disparador encadear os chunks; o LOG imprime só
 *  os contadores — cursor é id de perfil e não vai para log.
 */
async function run(request: NextRequest): Promise<NextResponse> {
  const negado = autorizarCron(request);
  if (negado) return negado;

  const p = paramsDoTick(request.nextUrl.searchParams);
  if (!p.ok) return p.resposta;

  const resultado = await executarChunkPeloContexto(p.ctx).catch((e) => {
    console.error(
      "jobs/retrospectiva-rascunhos:",
      e instanceof Error ? e.message : "falha desconhecida",
    );
    return null;
  });
  if (!resultado) {
    return NextResponse.json(
      { ok: false, error: "falha ao executar o chunk" },
      { status: 500 },
    );
  }
  console.info(
    `jobs/retrospectiva-rascunhos modo=${resultado.modo} ${JSON.stringify(resultado.contadores)}`,
  );
  if (!resultado.ok && resultado.erro === ERRO_PERSISTIR_RECUSADO) {
    return NextResponse.json(
      { ok: false, error: resultado.erro, modo: resultado.modo },
      { status: 403 },
    );
  }
  return NextResponse.json(
    { ok: resultado.ok, hoje: p.ctx.hoje, resultado },
    { status: resultado.ok ? 200 : 500 },
  );
}

export const GET = run;
export const POST = run;
