import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { demoRole } from "./demo/mode";
import { chamarModelo, providerConfigurado } from "./ia/provider";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMe, getMeComCliente } from "./queries";
import { createClient } from "./supabase/server";
import {
  bilheteDaLiza,
  escolherFato,
  fatosDaAtividade,
  janelaDaAtividade,
  type AtividadeRetro,
  type FatoDaEdicao,
  type MarcasDaJornada,
} from "./retrospectiva-atividade";

// A chave compartilhada reúne apenas tipos de fatos e suas quantidades.
// A consulta pessoal, o período e a fala ficam no escopo da requisição.
const editarOrdem = unstable_cache(
  async (opcoes: Pick<FatoDaEdicao, "id" | "quantidade">[]) => {
    const res = await chamarModelo(
      [
        {
          role: "system",
          content:
            "Escolha a lembrança mais marcante para uma retrospectiva de mentoria. semanas são semanas consecutivas de visitas. materiais são conteúdos distintos abertos, meta é a contagem de metas atingidas, roda é a diferença entre duas respostas na mesma área. Valorize conquistas concretas, mudanças expressivas e regularidade sustentada. Responda só com um id da lista.",
        },
        { role: "user", content: JSON.stringify(opcoes) },
      ],
      undefined,
      {
        papeis: [],
        tools: [],
        esforco: "baixo",
        maxTokens: 48,
        timeoutMs: 1800,
      },
    );
    return res.ok && !res.truncado
      ? (res.mensagem.content?.trim() ?? null)
      : null;
  },
  ["retro-escolha-de-lembranca-v1"],
  { revalidate: 86400 * 30 },
);

async function visitasPessoais(
  supabase: Awaited<ReturnType<typeof createClient>>,
  perfil: string,
  inicio: string,
  fim: string,
) {
  if (inicio > fim) return [];
  const datas: string[] = [];
  const tamanho = 500;
  for (let offset = 0; offset < 15000; offset += tamanho) {
    const { data, error } = await supabase
      .from("produto_eventos")
      .select("created_at")
      .eq("profile_id", perfil)
      .eq("papel", "mentorado")
      .eq("acao", "pageview")
      .eq("superficie", "jovem")
      .gte("created_at", inicio)
      .lte("created_at", fim)
      .order("created_at")
      .order("id")
      .range(offset, offset + tamanho - 1);
    if (error || !data) return [];
    datas.push(...data.map((e) => e.created_at));
    if (data.length < tamanho) return datas;
  }
  return []; // A página cortada não sustenta uma sequência completa.
}

/** Contagem crua da atividade pessoal na janela — as mesmas três leituras
 *  da edição legada (mensagens da Liza, materiais lidos, pageviews da
 *  superfície jovem), sem LLM nem projeção editorial. Cada fonte degrada
 *  sozinha: erro/ausência vira null naquele campo, nunca quebra a carga. */
async function contarAtividadeNaJanela(
  supabase: Awaited<ReturnType<typeof createClient>>,
  perfil: string,
  janela: NonNullable<ReturnType<typeof janelaDaAtividade>>,
): Promise<{
  visitas: string[];
  materiais: number | null;
  mensagensLiza: number | null;
}> {
  const [mensagens, materiais, eventos] = await Promise.allSettled([
    supabase
      .from("ia_eventos")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", perfil)
      .eq("canal", "chat")
      .eq("tool", "mensagem")
      .eq("ok", true)
      .gte("created_at", janela.inicio)
      .lte("created_at", janela.fim),
    supabase
      .from("material_leituras")
      .select("ref", { count: "exact", head: true })
      .eq("profile_id", perfil)
      .gte("lido_em", janela.inicio)
      .lte("lido_em", janela.fim),
    visitasPessoais(supabase, perfil, janela.visitasDesde, janela.fim),
  ]);
  const qtd = (
    r: PromiseSettledResult<{ error: unknown; count: number | null }>,
  ) => (r.status === "fulfilled" && !r.value.error ? r.value.count : null);
  return {
    visitas: eventos.status === "fulfilled" ? eventos.value : [],
    materiais: qtd(materiais),
    mensagensLiza: qtd(mensagens),
  };
}

/** Fonte crua de atividade por capítulo da edição agregada (Fatia E/FD-3):
 *  alimenta os fatos atividade:semanas, atividade:materiais e
 *  liza:mensagens da engine. Mesmas queries da edição legada, janela do
 *  capítulo — só existe pro recorte da própria jovem (o pageview é
 *  filtrado por superfície jovem e não há caminho legado de atividade do
 *  mentor; a fonte ausente simplesmente não emite fato). Null sem janela. */
export async function carregarContagemAtividadeRetro(
  inicio: string | null,
  fim: string | null,
  cliente?: SupabaseClient,
): Promise<{
  visitas: string[];
  materiais: number | null;
  mensagensLiza: number | null;
} | null> {
  if (!cliente && (await demoRole())) return null;
  const me = cliente ? await getMeComCliente(cliente) : await getMe();
  if (!me) return null;
  const janela = janelaDaAtividade(inicio, fim);
  if (!janela) return null;
  const supabase = cliente ?? (await createClient());
  return contarAtividadeNaJanela(supabase, me.id, janela);
}

/** Só é chamado pela edição privada da própria jovem, quando ela a abre. */
export const carregarAtividadeRetro = cache(
  async (
    inicio: string | null,
    fim: string | null,
    jornada: MarcasDaJornada,
  ): Promise<AtividadeRetro> => {
    const vazio: AtividadeRetro = {
      liza: null,
      destaque: escolherFato(fatosDaAtividade([], null, jornada)),
    };
    if (await demoRole()) return vazio;
    const me = await getMe();
    if (!me) return { liza: null, destaque: null };
    const janela = janelaDaAtividade(inicio, fim);
    const disponivel = process.env.IA_BOLHA === "1" && providerConfigurado();
    if (!janela) return { ...vazio, liza: bilheteDaLiza(null, disponivel) };
    const supabase = await createClient();
    const contagem = await contarAtividadeNaJanela(supabase, me.id, janela);
    const opcoes = fatosDaAtividade(
      contagem.visitas,
      contagem.materiais,
      jornada,
    );
    const id =
      opcoes.length > 1 && disponivel
        ? await editarOrdem(
            opcoes.map(({ id, quantidade }) => ({ id, quantidade })),
          ).catch(() => null)
        : null;
    return {
      destaque: escolherFato(opcoes, id),
      liza: bilheteDaLiza(contagem.mensagensLiza, disponivel),
    };
  },
);
