import type { Metadata } from "next";
import {
  audienciasDe,
  enriquecerMateriaisPorEncontro,
  materiaisDoNumero,
  veMaterial,
} from "@/lib/materiais";
import Link from "next/link";
import {
  getCicloEventos,
  getDuplas,
  getDuplasInfo,
  getMateriais,
  getMateriaisLidos,
  getMe,
  getPainelInstrumentosJornada,
} from "@/lib/queries";
import { getInstrumentosDaDupla } from "@/lib/forms/queries";
import { getTerceirosDaDupla } from "@/lib/terceiros/queries";
import { getUltimasInteracoes } from "@/lib/interacoes";
import {
  alvoAgendamento,
  avaliacaoCobreNumero,
  encontrosComRegularizacao,
  eventoDaSemana,
  eventosDoCronograma,
  maxNumeroEncontro,
} from "@/lib/ciclo";
import { EMAIL_ENVIO_LIBERADO } from "@/lib/email";
import { temPapel } from "@/lib/types";
import { FolderOpen } from "@phosphor-icons/react/dist/ssr";
import { NovoMaterialDialog } from "@/components/novo-material-dialog";
import { PageHeader } from "@/components/page-header";
import { BibliotecaLista } from "@/components/biblioteca-lista";
import {
  MateriaisAbas,
  type AbaMateriais,
  type AbaMaterialItem,
} from "@/components/materiais-abas";
import {
  InstrumentosPrograma,
  type JovemDoMentor,
} from "./instrumentos-programa";
import {
  particionarMateriais,
  titulosPorNumero,
} from "@/components/materiais-hub";
import { BuscaMateriais } from "@/components/materiais-busca";
import {
  MateriaisDaVez,
  type ProximoDoJovem,
} from "@/components/materiais-mentor-biblioteca";
import { momentoDoMentor } from "@/lib/mentor-proximo";
import {
  MENSAGEM_TEMPLATE_SLUGS,
  mensagemTemplateTexto,
} from "@/lib/ia/mensagem-templates";

export const metadata: Metadata = { title: "Materiais de apoio" };

export default async function MateriaisPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string }>;
}) {
  const { aba: abaParam } = await searchParams;
  const [materiais, me, eventos, lidos] = await Promise.all([
    getMateriais(),
    getMe(),
    getCicloEventos(),
    getMateriaisLidos(),
  ]);

  // coordenação por papel (não só o primário): o híbrido supervisor+coord
  // vê e faz o que a RLS (has_papel) e a RPC de lote já autorizam
  const ehCoord = temPapel(me, "coordenacao");

  const visiveis = materiais.filter((m) => veMaterial(audienciasDe(m), me));

  // encontro_num do material é por programa (o guia do 5º vale pras duas
  // turmas) — o teto é o maior nº que existe
  const maxEncontro = maxNumeroEncontro(eventos);
  const { porEncontro } = particionarMateriais(visiveis, maxEncontro);

  // encontro vigente do calendário oficial (com duas turmas defasadas fica o
  // menor nº): só responde quando o mentor não tem dupla viva
  const agora = new Date();
  const cronogramaIds = [...new Set(eventos.map((e) => e.cronograma_id))];
  const numsVigentes = cronogramaIds
    .map(
      (c) => eventoDaSemana(eventosDoCronograma(eventos, c), agora)?.numero
    )
    .filter((n): n is number => n != null);
  const encontroAtual = numsVigentes.length ? Math.min(...numsVigentes) : null;

  // WP7 — o painel "Progresso da jornada" é staff-only (a RPC valida
  // coord/supervisor; a chamada nem rola fora dos dois papéis). status +
  // whatsapp do mentor vem das duplas — o payload agregado não os carrega
  // e o Lembrar precisa dos dois (pausada não recebe nudge; o wa.me só
  // abre com telefone real). O cap de 48h lê só interações tipo nudge.
  // REALIZA-51 — pra coord os flags "tem e-mail" alimentam a prévia do
  // lote (o endereço em si nunca desce pro client; pro supervisor nem os
  // flags são usados — o botão não renderiza pra ele). REALIZA-194 — a
  // mesma lista de duplas alimenta o rodapé do mentor ("ficha da dupla")
  // da aba Instrumentos.
  const vePainel =
    me != null && (temPapel(me, "coordenacao") || temPapel(me, "supervisor"));
  const ehMentorDpp = me != null && temPapel(me, "mentor_dpp");
  const painelPromise =
    vePainel || ehMentorDpp
      ? vePainel
        ? getPainelInstrumentosJornada()
        : Promise.resolve([])
      : Promise.resolve([]);
  const [painel, duplasPainel, nudges] =
    vePainel || ehMentorDpp
      ? await Promise.all([
          painelPromise,
          // recorte enxuto: a página só lê vínculo/nome/contato — a árvore
          // de encontros do getDuplas não desce pra coorte inteira aqui
          getDuplasInfo(),
          painelPromise.then((p) =>
            p.length
              ? getUltimasInteracoes(
                  p.map((l) => l.dupla_id),
                  "nudge"
                )
              : {}
          ),
        ])
      : [[], [], {}];
  const duplasInfo = new Map(
    duplasPainel.map((d) => [
      d.id,
      {
        status: d.status,
        mentorWhatsapp: d.mentor?.whatsapp ?? null,
        jovemWhatsapp: d.mentorado?.whatsapp ?? null,
        jovemTemEmail: !!d.mentorado?.email?.trim(),
        mentorTemEmail: !!d.mentor?.email?.trim(),
      },
    ])
  );

  // REALIZA-194 — "Instrumentos do programa": a régua oficial DPP sai da
  // biblioteca genérica. Coord/supervisor/mentor DPP veem (especialista
  // não — a trilha dele é outra); o mapa sistema→form_id monta o "Ver
  // respostas" da coord (getFormularios é coord-only — nem chama pros
  // outros) e as duplas DPP vivas do mentor viram os deep links de ficha.
  const veInstrumentos =
    me != null &&
    (temPapel(me, "coordenacao") ||
      temPapel(me, "supervisor") ||
      ehMentorDpp);
  const papelInstrumentos = ehCoord
    ? ("coordenacao" as const)
    : vePainel
      ? ("supervisor" as const)
      : ("mentor" as const);
  // duas abas: Biblioteca (o que mentor e especialista mais usam) e
  // Instrumentos (a equipe abre aqui: quem não respondeu)
  const abas: AbaMaterialItem[] = [
    { id: "biblioteca" as const, rotulo: "Biblioteca" },
    ...(veInstrumentos
      ? [{ id: "instrumentos" as const, rotulo: "Instrumentos" }]
      : []),
  ];
  const padrao: AbaMateriais =
    painel.length > 0 && veInstrumentos ? "instrumentos" : "biblioteca";
  const ativa: AbaMateriais = abas.some((a) => a.id === abaParam)
    ? (abaParam as AbaMateriais)
    : padrao;

  const ehMentor =
    me != null &&
    !ehCoord &&
    (temPapel(me, "mentor_dpp") || temPapel(me, "mentor_especialista"));
  // o encontro da vez é o do jovem, não o da semana da turma: a mesma conta
  // do Início (encontro marcado, senão o primeiro passo pendente)
  const minhas = ehMentorDpp
    ? (await getDuplas())
        .filter(
          (d) =>
            d.trilha !== "especialista" &&
            (d.status === "ativa" || d.status === "pausada") &&
            d.mentor.id === me!.id
        )
        .map((d) => {
          const marcado = momentoDoMentor(
            encontrosComRegularizacao(d),
            null,
            agora
          ).proximo;
          const alvo = alvoAgendamento(d, eventos, agora);
          return {
            dupla: d,
            nome: (d.mentorado.nome_social || d.mentorado.nome).split(" ")[0]!,
            numero: marcado?.numero ?? alvo.proximoNumero,
            data: marcado?.data_hora ?? null,
            acabou: !marcado && alvo.cicloCompleto,
          };
        })
        .sort(
          (a, b) =>
            Number(a.dupla.status === "pausada") -
              Number(b.dupla.status === "pausada") ||
            (a.data ?? "9").localeCompare(b.data ?? "9")
        )
    : [];

  // trilha sem encontros numerados (especialista sem DPP): biblioteca plana
  const comFaixa = !ehMentor || ehMentorDpp;
  // o encontro herda o que o guia põe em jogo (roteiro, instrumentos,
  // técnicas), mesmo quando a linha do catálogo é geral
  const porEncontroCheio = comFaixa
    ? enriquecerMateriaisPorEncontro(new Map(porEncontro), eventos)
    : null;
  const titulos = titulosPorNumero(eventos);

  const proximos: ProximoDoJovem[] = minhas
    .filter((m) => !m.acabou)
    .map((m) => ({
      duplaId: m.dupla.id,
      jovem: m.nome,
      numero: m.numero,
      data: m.data,
      materiais: materiaisDoNumero({
        materiais: visiveis,
        eventosDaDupla: eventosDoCronograma(eventos, m.dupla.cronograma_id),
        trilha: m.dupla.trilha,
        numero: m.numero,
      }),
    }));
  // sem dupla viva o programa é a referência
  if (ehMentorDpp && minhas.length === 0 && encontroAtual != null) {
    proximos.push({
      duplaId: "semana",
      jovem: null,
      numero: encontroAtual,
      data: null,
      materiais: porEncontroCheio?.get(encontroAtual) ?? [],
    });
  }

  const mensagens: Record<string, string> = {};
  for (const slug of MENSAGEM_TEMPLATE_SLUGS) {
    const texto = mensagemTemplateTexto(slug)?.corpo;
    if (texto) mensagens[slug] = texto;
  }
  const opcoes = {
    ehCoord,
    maxEncontro,
    lidos,
    mensagens,
  };

  const jovens: JovemDoMentor[] =
    papelInstrumentos === "mentor" && ativa === "instrumentos"
      ? await Promise.all(
          minhas.map(async (m) => {
            const [instrumentos, terceiros] = await Promise.all([
              getInstrumentosDaDupla(m.dupla.id),
              getTerceirosDaDupla(m.dupla.id),
            ]);
            const realizados = m.dupla.encontros.filter(
              (e) => e.status === "realizado"
            );
            return {
              duplaId: m.dupla.id,
              nome: m.nome,
              pausada: m.dupla.status === "pausada",
              encontro: m.numero,
              instrumentos,
              // sessão combinada: a avaliação mora na âncora e cobre os demais
              avaliacoes: {
                feitas: realizados.filter((e) =>
                  m.dupla.encontros.some((x) =>
                    avaliacaoCobreNumero(x.avaliacao_jovem, e)
                  )
                ).length,
                realizados: realizados.length,
              },
              terceiros: {
                respondidos: terceiros.contatos.filter(
                  (c) => c.status === "respondido"
                ).length,
                total: terceiros.contatos.length,
              },
            };
          })
        )
      : [];

  return (
    <div className="max-w-3xl space-y-4">
      {/* biblioteca vazia: o CTA mora dentro do card de estado vazio, não
          aqui — por isso o actions some junto com o catálogo */}
      <PageHeader
        title={<span className="text-xl">Materiais de apoio</span>}
        actions={
          ehCoord && visiveis.length > 0 ? (
            <NovoMaterialDialog
              maxEncontro={maxEncontro}
              triggerVariant="outline"
              triggerLabel="Novo material"
            />
          ) : undefined
        }
      />

      <BuscaMateriais
        materiais={visiveis}
        porEncontro={porEncontroCheio}
        {...opcoes}
      >
        <MateriaisAbas abas={abas} ativa={ativa}>
          {ativa === "instrumentos" && veInstrumentos ? (
            <InstrumentosPrograma
              papel={papelInstrumentos}
              linhas={painel}
              eventos={eventos}
              duplasInfo={duplasInfo}
              envioLiberado={EMAIL_ENVIO_LIBERADO}
              jovens={jovens}
              nudges={nudges}
              meuNome={me?.nome_social || me?.nome || ""}
            />
          ) : visiveis.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 border-t border-border/60 px-4 py-12 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
              <FolderOpen size={18} aria-hidden />
            </span>
            <p className="text-sm font-medium">
              {ehCoord
                ? "Nenhum material publicado ainda"
                : "Nenhum material disponível para o seu perfil"}
            </p>
            <p className="text-sm text-muted-foreground">
              {ehCoord
                ? "Publique o primeiro guia, modelo ou instrumento do programa."
                : "Os guias e instrumentos do programa aparecem aqui quando a coordenação publicar."}
            </p>
            <div className="mt-3">
              {ehCoord ? (
                <NovoMaterialDialog maxEncontro={maxEncontro} />
              ) : (
                <Link
                  href="/agenda"
                  className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-2 transition-colors hover:text-muted-foreground md:pointer-fine:min-h-8"
                >
                  Ver a agenda
                </Link>
              )}
            </div>
          </div>
          ) : ehMentor ? (
            /* o marco "Resumo da biblioteca" é contrato dos specs do mentor */
            <section aria-label="Resumo da biblioteca" className="space-y-6">
              <MateriaisDaVez proximos={proximos} {...opcoes} />
              <BibliotecaLista
                materiais={visiveis}
                porEncontro={porEncontroCheio}
                daVez={proximos.map((p) => p.numero)}
                titulos={titulos}
                {...opcoes}
              />
            </section>
          ) : (
            /* equipe: a mesma biblioteca; a coordenação edita no ⋯ */
            <BibliotecaLista
              materiais={visiveis}
              porEncontro={porEncontroCheio}
              daVez={encontroAtual != null ? [encontroAtual] : []}
              titulos={titulos}
              {...opcoes}
            />
          )}
        </MateriaisAbas>
      </BuscaMateriais>
    </div>
  );
}
