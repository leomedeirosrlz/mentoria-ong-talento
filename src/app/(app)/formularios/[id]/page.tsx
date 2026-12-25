import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getMe, getMentorados, getPessoas } from "@/lib/queries";
import { getFormulario } from "@/lib/forms/queries";
import {
  CAMPO_TIPO_LABEL,
  camposPerguntas,
  linkStatus,
  SISTEMA_LABEL,
  SISTEMAS_REGUA,
  type LinkStatus,
} from "@/lib/forms/schema";
import { formatDate } from "@/lib/ciclo";
import { Badge } from "@/components/ui/badge";
import {
  InstrumentoEmblema,
  ehInstrumentoChave,
} from "@/components/instrumento-icone";
import { PageHeader } from "@/components/page-header";
import { VoltarLink } from "@/components/voltar-link";
import { FormularioAcoes, FormularioExcluir } from "../formulario-acoes";
import { FormularioBuilderDetails } from "../formulario-builder";
import { FormularioLinks, type DestinoOpcao } from "../formulario-links";
import { FormularioPreview } from "../formulario-preview";
import { IntakeLinkSection } from "../intake-link-section";
import { IntakeRespostas } from "../intake-respostas";
import { RespostasSection } from "../respostas-section";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  if (!UUID_RE.test(id)) return { title: "Formulário" };
  try {
    // cache() divide a leitura com a página — sem query dupla; RLS coord-only
    // faz não-coord cair no título genérico em vez de vazar o nome do form
    const detalhe = await getFormulario(id);
    return { title: detalhe?.formulario.titulo ?? "Formulário" };
  } catch {
    return { title: "Formulário" };
  }
}

export default async function FormularioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await getMe();
  if (me?.role !== "coordenacao") redirect("/");

  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const [detalhe, pessoas, mentorados] = await Promise.all([
    getFormulario(id),
    getPessoas(),
    getMentorados(),
  ]);
  if (!detalhe) notFound();
  const { formulario: f, links, anexos } = detalhe;
  // forms oficiais de intake (0115): um link multi_uso recebe inscrições
  // anônimas — UI própria (link de inscrição + fila de candidatos)
  const ehIntake =
    f.sistema === "intake_mentor" || f.sistema === "intake_mentorado";

  // elegíveis = todo mundo ativo menos a própria coordenação (ela opera o
  // form, nunca responde). O papel alimenta o agrupamento do dialog — por
  // isso não se repete no detalhe da linha: profile mostra nada além do
  // título do grupo; mentorado traz a ONG, que o grupo não diz.
  // conta de jovem já entra pela ficha — a linha de profile duplicaria a
  // pessoa e o link sairia com dest_profile_id, fora da âncora da jornada
  const vinculados = new Set(
    mentorados.map((m) => m.profile_id).filter((id): id is string => Boolean(id))
  );
  const destinatarios: DestinoOpcao[] = [
    ...pessoas
      .filter(
        (p) =>
          p.ativo &&
          p.role !== "coordenacao" &&
          !(p.role === "mentorado" && vinculados.has(p.id))
      )
      .map((p) => ({
        tipo: "profile" as const,
        id: p.id,
        nome: p.nome,
        whatsapp: p.whatsapp,
        papel: p.role,
        detalhe: null,
      })),
    ...mentorados.map((m) => ({
      tipo: "mentorado" as const,
      id: m.id,
      nome: m.nome,
      whatsapp: m.whatsapp,
      papel: "mentorado" as const,
      detalhe: m.ong_origem ?? null,
    })),
  ];

  // conta respostas (não links respondidos): no intake um único link
  // multi_uso carrega todas as inscrições recebidas
  const respondidos = links.reduce((n, l) => n + l.respostas.length, 0);
  const status: Record<LinkStatus, number> = {
    pendente: 0,
    respondido: 0,
    expirado: 0,
  };
  for (const l of links) {
    // link de intake vigente não é "pendente" no sentido manual (ninguém
    // deve responder) — conta como link vivo, não como falta. usado_em é
    // sempre null nele, então linkStatus já devolve expirado/pendente
    // certinho (e mantém Date.now() fora do render — react-hooks/purity)
    if (l.multi_uso) {
      if (linkStatus(l) === "expirado") status.expirado++;
      continue;
    }
    status[linkStatus(l)]++;
  }
  const inscricoes = respondidos;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader
        kicker={<VoltarLink fallback="/formularios" />}
        media={
          ehInstrumentoChave(f.sistema) ? (
            <InstrumentoEmblema instrumento={f.sistema} size={44} />
          ) : undefined
        }
        title={
          <>
            {f.titulo}
            {f.ativo ? (
              <Badge className="bg-[var(--ok)]/15 text-[var(--ok-text)]">
                Ativo
              </Badge>
            ) : (
              <Badge variant="secondary">Encerrado</Badge>
            )}
            {f.sistema && (
              <Badge
                variant="outline"
                className="border-[var(--brand-lime)]/60 bg-[var(--brand-lime)]/10"
              >
                oficial · {SISTEMA_LABEL[f.sistema]}
              </Badge>
            )}
            {f.versao > 1 && (
              <Badge variant="outline">v{f.versao}</Badge>
            )}
          </>
        }
        meta={
          <>
            {f.descricao && (
              <p className="max-w-xl leading-relaxed">{f.descricao}</p>
            )}
            <p className="mt-1.5 text-xs">
              Criado em {formatDate(f.created_at)}
              {" · "}
              {camposPerguntas(f.campos).length}{" "}
              {camposPerguntas(f.campos).length === 1
                ? "pergunta"
                : "perguntas"}
            </p>
          </>
        }
        actions={
          <>
            <FormularioPreview
              titulo={f.titulo}
              descricao={f.descricao}
              campos={f.campos}
              sistema={f.sistema}
            />
            <FormularioAcoes
              id={f.id}
              ativo={f.ativo}
              pendentes={ehIntake ? 0 : status.pendente}
            />
          </>
        }
      />

      {/* faixa de status dos links — completude primeiro ("2 de 5
          responderam"), depois o que falta; o pendente fica em warn só
          enquanto o form coleta (encerrado o torna inacionável). Abaixo,
          âncoras pras três seções — a página é longa e a coord entra aqui
          pra resolver uma coisa só */}
      <div className="space-y-1.5">
        {links.length > 0 &&
          (ehIntake ? (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {inscricoes}{" "}
                {inscricoes === 1
                  ? "inscrição recebida"
                  : "inscrições recebidas"}
              </span>
              {" · "}
              {status.expirado === 0 ? "link de inscrição ativo" : "link desativado"}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {status.respondido} de {links.length}{" "}
                {status.respondido === 1 ? "respondeu" : "responderam"}
              </span>
              {" · "}
              <span
                className={
                  status.pendente > 0 && f.ativo
                    ? "font-medium text-[var(--warn-text)]"
                    : undefined
                }
              >
                {status.pendente}{" "}
                {status.pendente === 1 ? "pendente" : "pendentes"}
              </span>
              {" · "}
              {status.expirado}{" "}
              {status.expirado === 1 ? "expirado" : "expirados"}
            </p>
          ))}
        <nav
          aria-label="Seções do formulário"
          className="text-sm text-muted-foreground"
        >
          <a
            href="#sec-perguntas"
            className="underline underline-offset-2 transition-colors hover:text-foreground"
          >
            Perguntas
          </a>
          {" · "}
          <a
            href="#sec-links"
            className="underline underline-offset-2 transition-colors hover:text-foreground"
          >
            Links ({links.length})
          </a>
          {" · "}
          <a
            href="#sec-respostas"
            className="underline underline-offset-2 transition-colors hover:text-foreground"
          >
            {ehIntake ? "Inscrições" : "Respostas"} ({respondidos})
          </a>
        </nav>
      </div>

      <section aria-labelledby="sec-perguntas">
        <h2
          id="sec-perguntas"
          className="mb-3 text-base font-semibold"
        >
          Perguntas
        </h2>
        {/* leitura por padrão — editar versiona o form e é job raro, então
            o editor fica atrás de um details ("edição por intenção") */}
        <div className="rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5">
          {f.sistema && (
            // instrumento oficial — a definição é catálogo (imutável via
            // trigger, 0042). Os da régua (199) ganham a ponte de volta
            // pra casa nova: a régua de "Instrumentos do programa" mora
            // em /materiais e chega aqui pelo "Ver respostas"
            <p className="mb-3 text-xs text-muted-foreground">
              Formulário oficial do programa. As perguntas vêm do guia e não
              são editáveis. Pra mudar alguma, fale com a equipe técnica.
              {SISTEMAS_REGUA.includes(f.sistema) && (
                <>
                  {" "}
                  Ele também aparece na régua de{" "}
                  <Link
                    href="/materiais"
                    className="font-medium underline underline-offset-2 hover:text-foreground"
                  >
                    Instrumentos do programa
                  </Link>{" "}
                  em Materiais de apoio.
                </>
              )}
            </p>
          )}
          <ol className="space-y-2">
            {/* numeração só nas perguntas — 'secao' é linha-divisória sem
                número, igual ao que o respondente vê em /f/<token> */}
            {(() => {
              const numeroPorId = new Map(
                camposPerguntas(f.campos).map((c, i) => [c.id, i + 1])
              );
              return f.campos.map((c) => {
                if (c.tipo === "secao") {
                  return (
                    <li key={c.id} className="pt-2">
                      <p className="text-sm font-semibold">
                        {c.label}
                      </p>
                      {c.descricao && (
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {c.descricao}
                        </p>
                      )}
                    </li>
                  );
                }
                return (
                  // meta na linha de baixo no mobile — o "Texto longo ·
                  // obrigatória" shrink-0 esmagava o enunciado
                  <li
                    key={c.id}
                    className="flex flex-wrap items-baseline gap-x-2 text-sm"
                  >
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {numeroPorId.get(c.id)}.
                    </span>
                    <span className="min-w-0 flex-1">
                      {c.label}
                      {!!c.opcoes?.length && (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {c.opcoes.join(" · ")}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 order-3 basis-full text-xs text-muted-foreground sm:order-none sm:basis-auto">
                      {CAMPO_TIPO_LABEL[c.tipo]}
                      {c.obrigatorio && " · obrigatória"}
                    </span>
                  </li>
                );
              });
            })()}
          </ol>
        </div>
        {!f.sistema && (
          // o builder monta lazy ao abrir o details — dentro de um details
          // fechado os Reorder.Item medem 0×0 e o primeiro arraste sai
          // errado (o mount adiado também poupa o form que nunca se edita)
          <FormularioBuilderDetails
            formulario={{
              id: f.id,
              titulo: f.titulo,
              descricao: f.descricao,
              campos: f.campos,
              versao: f.versao,
            }}
          />
        )}
      </section>

      <section aria-labelledby="sec-links">
        <h2
          id="sec-links"
          className="mb-3 text-base font-semibold"
        >
          {ehIntake ? "Link de inscrição" : "Links de resposta"}
        </h2>
        {ehIntake ? (
          <IntakeLinkSection
            formularioId={f.id}
            formularioAtivo={f.ativo}
            links={links}
          />
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              Cada link é único e de uso único. A pessoa responde sem login,
              num endereço só dela.
            </p>
            <FormularioLinks
              formularioId={f.id}
              formularioTitulo={f.titulo}
              formularioAtivo={f.ativo}
              formularioSistema={f.sistema}
              links={links}
              destinatarios={destinatarios}
            />
          </>
        )}
      </section>

      <section aria-labelledby="sec-respostas">
        <h2
          id="sec-respostas"
          className="mb-3 text-base font-semibold"
        >
          {ehIntake ? "Inscrições" : "Respostas"}
          {respondidos > 0 && ` (${respondidos})`}
        </h2>
        {ehIntake ? (
          <IntakeRespostas campos={f.campos} links={links} anexos={anexos} />
        ) : (
          <RespostasSection
            campos={f.campos}
            links={links}
            sistema={f.sistema ?? null}
            formularioTitulo={f.titulo}
            mentorados={mentorados.map((m) => ({ id: m.id, nome: m.nome }))}
          />
        )}
      </section>

      {/* zona de perigo — destrutivo no fim da página, fora do header */}
      {!f.sistema && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
            Excluir apaga o formulário junto com todos os links e todas as
            respostas recebidas. Não dá pra desfazer.
          </p>
          <FormularioExcluir
            id={f.id}
            titulo={f.titulo}
            links={links.length}
            respostas={respondidos}
          />
        </div>
      )}
    </div>
  );
}
