import { NextResponse, type NextRequest } from "next/server";
import {
  autorizarCron,
  paramsDoTick,
  rodarSaudeSnapshots,
  type JobContext,
  type JobResult,
} from "@/lib/jobs";
import { rodarLembretesRegistro } from "@/lib/jobs-lembretes-registro";
import { rodarLembretesTrilha } from "@/lib/jobs-lembretes-trilha";
import { rodarDigestSemanal } from "@/lib/jobs-digest";
import { rodarRetencaoProduto } from "@/lib/jobs-retencao";
import {
  rodarPlanoCiclo,
  rodarResumoDuplas,
} from "@/lib/jobs-resumo-dupla";
import { rodarCampanhaCreditos, rodarCampanhaD0 } from "@/lib/jobs-campanha";
import { rodarRetrospectivaRascunhos } from "@/lib/jobs-retrospectiva";

export const dynamic = "force-dynamic";
// o diário cabe folgado; a folga é pro backfill (dias corridos × duplas)
export const maxDuration = 60;

/** GET /api/jobs/tick — ÚNICO cron do vercel.json. O plano Hobby limita a
 *  quantidade de schedules do projeto, então um disparo diário (06:00 UTC =
 *  03:00 BRT, fora de uso e antes do dia útil) orquestra todos os jobs: os
 *  próximos (lembretes 168/169, digest 178) se registram no JOBS abaixo —
 *  uma linha cada — em vez de abrir cron próprio.
 *
 *  Auth: `Authorization: Bearer $CRON_SECRET` (a Vercel injeta quando a env
 *  existe). Sem env → 503; bearer errado/ausente → 401 JSON — nunca
 *  redirect: /api/jobs/* é pública no middleware de propósito.
 *
 *  Params:
 *    ?job=<nome>          roda um job só (disparo manual)
 *    ?desde=YYYY-MM-DD    backfill a partir do dia (≤60d sem confirm)
 *    &confirm=1           destrava backfill >60d
 *    retrospectiva_rascunhos: &modo=dry-run|persistir&cursor=<id>&limite=<n>
 *      (persistir exige confirm=1 + env de janela no deploy; a rota
 *      dedicada /api/jobs/retrospectiva-rascunhos é o caminho do cursor)
 */
const JOBS: Record<string, (ctx: JobContext) => Promise<JobResult>> = {
  saude_snapshots: rodarSaudeSnapshots,
  // REALIZA-169 — lembretes do prazo de 3 meses da trilha especialista
  // (15d/7d/vencida; ledger 0108 torna o re-run inócuo)
  lembretes_trilha: rodarLembretesTrilha,
  // REALIZA-214 — lembretes de registro pendente (24h/72h; ledger 0122)
  lembretes_registro: rodarLembretesRegistro,
  // REALIZA-178 — digest semanal da coordenação (só segunda; dedup por
  // emails_enviados enviados>0 na semana — re-run e não-segunda são inócuos)
  digest_semanal: rodarDigestSemanal,
  // REALIZA-417 fase B — rollup diário + retenção 90d do cru de
  // produto_eventos (0201; idempotente, rollup antes do delete)
  retencao_produto: rodarRetencaoProduto,
  // REALIZA-459 — ciclo do plano "ficar em dia" (0219): expira propostas
  // vencidas e conclui escopo coberto; antes do resumo pra ele já ler o
  // estado novo
  plano_ciclo: rodarPlanoCiclo,
  // REALIZA-459 — resumo consolidado por dupla (0221): só regrava quando
  // o fontes_hash muda, então o re-run diário é inócuo
  resumo_duplas: rodarResumoDuplas,
  // REALIZA-031 — consolidação diária da campanha; o D0 é one-shot operacional
  // e fica fora do run completo sem ?job= explícito (ver filtro abaixo)
  campanha_creditos: rodarCampanhaCreditos,
  campanha_d0: rodarCampanhaD0,
  // Lote F16 da retrospectiva (manual-first, chunk a chunk pela rota
  // dedicada ou ?job= aqui): fora do run diário completo de propósito —
  // dry-run primeiro, persistir só com confirm + env de janela no deploy.
  retrospectiva_rascunhos: rodarRetrospectivaRascunhos,
};

/** Jobs que nunca entram no run completo (só com ?job= explícito). */
const JOBS_MANUAIS = new Set(["campanha_d0", "retrospectiva_rascunhos"]);

async function tick(request: NextRequest): Promise<NextResponse> {
  const negado = autorizarCron(request);
  if (negado) return negado;

  const p = paramsDoTick(request.nextUrl.searchParams);
  if (!p.ok) return p.resposta;

  const soJob = request.nextUrl.searchParams.get("job");
  const alvos = Object.entries(JOBS).filter(
    ([nome]) =>
      (!soJob || nome === soJob) && (soJob != null || !JOBS_MANUAIS.has(nome)),
  );
  if (soJob && alvos.length === 0) {
    return NextResponse.json(
      { error: `Job desconhecido: ${soJob}`, jobs: Object.keys(JOBS) },
      { status: 404 }
    );
  }

  const jobs: Record<string, JobResult> = {};
  let ok = true;
  // sequencial de propósito: jobs dividem o mesmo banco free-tier — um burst
  // paralelo diário não compra nada e complica o log
  for (const [nome, run] of alvos) {
    try {
      const r = await run(p.ctx);
      jobs[nome] = r;
      if (!r.ok) ok = false;
    } catch (e) {
      ok = false;
      jobs[nome] = {
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      };
      console.error(`jobs/tick ${nome}:`, e);
    }
  }
  console.info(`jobs/tick hoje=${p.ctx.hoje} ok=${ok} ${JSON.stringify(jobs)}`);
  // 500 quando algum job falhou: o run aparece como falho no dashboard da
  // Vercel (e o retry/re-disparo manual é inócuo — os jobs são idempotentes)
  return NextResponse.json(
    { ok, hoje: p.ctx.hoje, jobs },
    { status: ok ? 200 : 500 }
  );
}

// GET = chamada do Vercel Cron; POST = disparo manual com o mesmo bearer
export const GET = tick;
export const POST = tick;
