import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { demoRole } from "./demo/mode";
import { chamarModelo, providerConfigurado } from "./ia/provider";
import { getMe } from "./queries";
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
    const [mensagens, materiais, eventos] = await Promise.allSettled([
      supabase
        .from("ia_eventos")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", me.id)
        .eq("canal", "chat")
        .eq("tool", "mensagem")
        .eq("ok", true)
        .gte("created_at", janela.inicio)
        .lte("created_at", janela.fim),
      supabase
        .from("material_leituras")
        .select("ref", { count: "exact", head: true })
        .eq("profile_id", me.id)
        .gte("lido_em", janela.inicio)
        .lte("lido_em", janela.fim),
      visitasPessoais(supabase, me.id, janela.visitasDesde, janela.fim),
    ]);
    const qtd = (
      r: PromiseSettledResult<{ error: unknown; count: number | null }>,
    ) => (r.status === "fulfilled" && !r.value.error ? r.value.count : null);
    const opcoes = fatosDaAtividade(
      eventos.status === "fulfilled" ? eventos.value : [],
      qtd(materiais),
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
      liza: bilheteDaLiza(qtd(mensagens), disponivel),
    };
  },
);
