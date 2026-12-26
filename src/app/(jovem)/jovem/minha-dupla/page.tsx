import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CaretRight, WhatsappLogo } from "@phosphor-icons/react/dist/ssr";
import { Avatar } from "@/components/avatar";
import { AvaliarFila } from "@/components/jovem-para-fazer";
import { JovemCombinados } from "@/components/jovem-combinados";
import { ContatoLinha } from "@/components/jovem-rede";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Mais } from "@/components/ui/mais";
import { avatarPublicUrl } from "@/lib/avatar";
import {
  avaliacoesPendentesPorSessao,
  formatDate,
  formatDiaHora,
  formatDiaMes,
  passoEsp,
  rotuloPasso,
  toDateStr,
  waLink,
} from "@/lib/ciclo";
import { agrupaContatosPorPessoa } from "@/lib/jovem-contatos";
import { seloDuplaLabel, vinculoDeContato } from "@/lib/jovem-diretorio";
import { estadoLeituraPlano } from "@/lib/plano-combinado";
import { getMe } from "@/lib/queries";
import { getJovemAvaliacoes } from "@/lib/queries-avaliacao";
import { getPdmResumo } from "@/lib/queries-pdm";
import {
  getJovemContatos,
  getJovemDuplas,
  getJovemEncaminhamentos,
  getJovemEncontros,
  getJovemPlano,
} from "@/lib/queries-jovem";
import { turmaLonga } from "@/lib/turma";
import { cn } from "@/lib/utils";
import { msgApresentacaoJovem } from "@/lib/whatsapp-msgs";
import type { EncontroStatus } from "@/lib/types";
import { encontrosPrevistos } from "@/lib/proximo-encontro";

export const metadata: Metadata = { title: "Minha dupla" };

// "Sem confirmação" é o agendado cuja hora passou sem ninguém contar o
// desfecho — o jovem resolve o gesto na agenda, aqui é só leitura.
// remarcado é status legado: em aberto como agendado (mesma régua do
// emLimbo da ciclo), não merece rótulo próprio.
function statusEncontro(status: EncontroStatus, passado: boolean) {
  if (status === "realizado") return "Aconteceu";
  if (status === "nao_aconteceu") return "Não aconteceu";
  if (status === "cancelado") return "Cancelado";
  return passado ? "Sem confirmação" : "Agendado";
}

type ItemFazer = {
  id: string;
  titulo: string;
  detalhe?: string;
  /** sem href, a ação é a própria avaliação, aberta aqui mesmo */
  href?: string;
  rotulo: string;
};

/** Quem caminha primeiro no card — mentor, especialista, auxiliar. */
const ORDEM_PAPEL: Record<string, number> = {
  mentor: 0,
  especialista: 1,
  supervisor: 2,
};

/** Leitura própria do jovem: só projeções jovem_* e ações de navegação.
 *  Registros, notas do mentor, semáforo e dados de terceiros não entram na
 *  composição — a página nem importa essas fontes. */
export default async function MinhaDuplaPage() {
  const [me, duplas, contatos, encontros, combinados, plano, avaliacoes] =
    await Promise.all([
      getMe(),
      getJovemDuplas(),
      getJovemContatos(),
      getJovemEncontros(),
      getJovemEncaminhamentos(),
      getJovemPlano(),
      getJovemAvaliacoes(),
    ]);
  if (!me) notFound();

  const agora = new Date().getTime();
  const hoje = toDateStr(new Date());

  const vivas = duplas.filter((d) => d.status === "ativa" || d.status === "pausada");
  const dupla =
    vivas.find((d) => d.trilha !== "especialista") ?? vivas[0] ?? duplas[0] ?? null;
  // O PDM é da trilha DPP e /jovem/pdm cai em 404 fora dela — o card usa
  // o mesmo portão da página pra não prometer link morto.
  const duplaPdm =
    vivas.find((d) => d.id != null && d.trilha !== "especialista") ?? null;

  const porDupla = new Map(
    duplas.map((d) => [d.id, { status: d.status, trilha: d.trilha }])
  );
  const ids = new Set(duplas.map((d) => d.id).filter((id): id is string => id != null));
  const encontrosDaDupla = encontros.filter((e) => ids.has(e.dupla_id));
  // mesmo rótulo do início e da agenda: "Sessão N com Sofia" conta o passo
  // do guia, não a tentativa (e.numero)
  const nomeDoPasso = (e: (typeof encontrosDaDupla)[number]) => {
    const esp = porDupla.get(e.dupla_id)?.trilha === "especialista";
    const contato = esp
      ? contatos.find(
          (c) =>
            c.dupla_id === e.dupla_id &&
            (c.papel === "especialista" || c.papel === "mentor")
        )
      : null;
    return rotuloPasso({
      esp,
      numero: esp
        ? (passoEsp(
            e,
            encontrosDaDupla.filter((x) => x.dupla_id === e.dupla_id)
          ) ?? e.numero)
        : e.numero,
      com: esp
        ? ((contato?.nome_social || contato?.nome)?.split(" ")[0] ??
          "seu especialista")
        : null,
    });
  };

  const futurosIds = new Set(
    encontrosPrevistos(encontrosDaDupla, new Date(agora)).map((e) => e.id)
  );
  const proximos = encontrosDaDupla.filter((e) => futurosIds.has(e.id)).slice(0, 3);
  // tudo que não é futuro é histórico — inclusive o "estava marcado e
  // ninguém contou", que aparece com o selo Sem confirmação
  const anteriores = encontrosDaDupla
    .filter((e) => !futurosIds.has(e.id))
    .sort(
      (a, b) =>
        new Date(b.realizado_em ?? b.data_hora ?? 0).getTime() -
        new Date(a.realizado_em ?? a.data_hora ?? 0).getTime()
    )
    .slice(0, 5);
  const semDesfecho = encontrosDaDupla.filter(
    (e) =>
      (e.status === "agendado" || e.status === "remarcado") &&
      e.data_hora &&
      !futurosIds.has(e.id)
  );
  const pdm = duplaPdm?.id ? await getPdmResumo(duplaPdm.id).catch(() => null) : null;
  const nomeJovem = me.nome_social || me.nome;
  // uma linha por papel, a dupla mais viva carregando o selo — a mesma
  // dedup da home/perfil; o auxiliar executivo (supervisor) também é da dupla
  const adultos = agrupaContatosPorPessoa(
    contatos.filter(
      (c) =>
        c.id != null &&
        (c.papel === "mentor" || c.papel === "especialista" || c.papel === "supervisor") &&
        (c.dupla_id == null || ids.has(c.dupla_id))
    ),
    porDupla
  ).sort(
    (a, b) =>
      (ORDEM_PAPEL[a.papel ?? ""] ?? 9) - (ORDEM_PAPEL[b.papel ?? ""] ?? 9)
  );

  // o plano na régua única (estadoLeituraPlano): "proposto" sem o carimbo
  // do jovem pede o aceite dele — o gesto mora na agenda, não aqui
  const leituraPlano = plano
    ? estadoLeituraPlano({
        status: plano.status,
        meuLado: "mentorado",
        aceites: {
          mentor: plano.aceito_mentor === true || plano.aprovado_lado === "mentor",
          mentorado: plano.aceito_mentorado === true || plano.aprovado_lado === "mentorado",
        },
      })
    : null;
  const avalPendentes = avaliacoesPendentesPorSessao(encontrosDaDupla, avaliacoes);

  // "O que você precisa fazer" — só pendência real derivada dos dados já
  // lidos; cada item aponta a superfície onde o gesto mora.
  const fazer: ItemFazer[] = [];
  if (dupla?.status === "ativa") {
    for (const e of semDesfecho) {
      fazer.push({
        id: `encontro-${e.id}`,
        titulo: `${nomeDoPasso(e)} era em ${formatDiaMes(e.data_hora)}. Aconteceu?`,
        href: "/jovem/agenda",
        rotulo: "Responder na agenda",
      });
    }
    if (semDesfecho.length === 0 && proximos.length === 0) {
      fazer.push({
        id: "agendar",
        titulo: "O próximo encontro ainda não tem data marcada",
        href: "/jovem/agenda",
        rotulo: "Combinar na agenda",
      });
    }
  }
  if (leituraPlano === "proposto_staff_falta_meu") {
    fazer.push({
      id: "plano",
      titulo: "O plano pra ficar em dia espera seu aceite",
      href: "/jovem/agenda#plano",
      rotulo: "Ver o plano",
    });
  }
  if (avalPendentes.length > 0) {
    // mesma palavra do início e da agenda: encontro, sessão ou os dois
    const nSessoes = avalPendentes.filter(
      (p) => porDupla.get(p.encontro.dupla_id)?.trilha === "especialista"
    ).length;
    const [um, varios] =
      nSessoes === 0
        ? ["encontro", "encontros"]
        : nSessoes === avalPendentes.length
          ? ["sessão", "sessões"]
          : ["encontro ou sessão", "encontros e sessões"];
    fazer.push({
      id: "avaliacoes",
      titulo:
        avalPendentes.length === 1
          ? `1 ${um} esperando sua avaliação`
          : `${avalPendentes.length} ${varios} esperando sua avaliação`,
      detalhe: "1 min cada",
      rotulo: "Avaliar",
    });
  }

  const pendentesAvaliacao = avalPendentes.map(({ encontro: e, sessao }) => ({
    encontroId: e.id,
    numero: e.numero,
    realizado_em: e.realizado_em,
    trilha: porDupla.get(e.dupla_id)?.trilha ?? "dpp",
    duplaId: e.dupla_id,
    rotulo: nomeDoPasso(e),
    sessao: sessao.length > 1 ? sessao : undefined,
  }));
  // a média da dupla só existe a partir de 3 respostas
  const mediaPorDupla = new Map(
    [...ids].map((id) => [
      id,
      avaliacoes.filter((a) => a.dupla_id === id).length >= 3,
    ])
  );

  const principal = adultos[0] ?? null;
  const outros = adultos.slice(1);
  const nomePrincipal = principal
    ? principal.nome_social || principal.nome || "?"
    : "";
  const waPrincipal = principal
    ? waLink(principal.whatsapp, msgApresentacaoJovem(nomeJovem))
    : null;
  const [proximo, ...depois] = proximos;
  const linhaEncontro = (
    e: (typeof encontrosDaDupla)[number],
    passado: boolean
  ) => {
    const quando = e.realizado_em ?? e.data_hora;
    return (
      <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
        <span>
          {nomeDoPasso(e)} · {passado ? formatDiaMes(quando) : formatDiaHora(quando)}
        </span>
        <span className="text-xs text-muted-foreground">
          {statusEncontro(
            e.status,
            passado && (quando ? new Date(quando).getTime() < agora : true)
          )}
        </span>
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Minha dupla</h1>
      </header>

      <section aria-labelledby="mentor-titulo" className="space-y-3">
        {dupla?.status === "pausada" && (
          <p className="rounded-lg border border-[var(--warn)]/40 bg-[var(--warn)]/8 px-4 py-3 text-sm">
            <span className="font-semibold">Mentoria pausada.</span> A coordenação retoma quando for a hora.
          </p>
        )}
        {(dupla?.status === "concluida" || dupla?.status === "encerrada") && (
          <p className="rounded-lg border border-border/60 bg-muted/40 px-4 py-3 text-sm">
            <span className="font-semibold">
              {dupla.status === "concluida" ? "Mentoria concluída." : "Mentoria encerrada."}
            </span>{" "}
            {dupla.status === "concluida"
              ? "Vocês chegaram ao fim da jornada. O histórico continua aqui."
              : "A dupla terminou antes do previsto. O histórico continua aqui."}
          </p>
        )}
        {principal ? (
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-6">
              <div className="flex items-center gap-4">
                <Avatar
                  nome={nomePrincipal}
                  src={principal.avatar_path ? avatarPublicUrl(principal.avatar_path) : null}
                  size={72}
                />
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground">
                    {[
                      vinculoDeContato(principal),
                      seloDuplaLabel(
                        principal.dupla_id ? porDupla.get(principal.dupla_id)?.status : null,
                        principal.dupla_id ? porDupla.get(principal.dupla_id)?.trilha : null
                      ),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <h2 id="mentor-titulo" className="text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
                    {nomePrincipal}
                  </h2>
                </div>
              </div>
              {waPrincipal && (
                <a
                  href={waPrincipal}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Conversar com ${nomePrincipal} no WhatsApp`}
                  className={cn(buttonVariants({ size: "lg" }), "h-12 w-full sm:w-auto")}
                >
                  <WhatsappLogo size={20} aria-hidden />
                  WhatsApp
                  <span className="sr-only"> (abre em nova aba)</span>
                </a>
              )}
              <div className="flex flex-wrap items-center justify-between gap-x-4">
                <Link
                  href={`/jovem/pessoas/${principal.id}`}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center rounded-md text-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Ver perfil e e-mail
                </Link>
                {dupla && (
                  <p className="text-xs text-muted-foreground">
                    {[
                      dupla.trilha === "especialista"
                        ? dupla.demanda || "Trilha de especialista"
                        : turmaLonga(dupla.turma) || null,
                      dupla.iniciada_em ? `desde ${formatDate(dupla.iniciada_em)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <h2 id="mentor-titulo" className="text-lg font-semibold tracking-tight">
              Você ainda não tem uma dupla
            </h2>
            <p className="text-sm text-muted-foreground">
              Quando a coordenação formar a sua, seu mentor aparece aqui.
            </p>
          </>
        )}
        {outros.length > 0 && (
          <Mais
            rotulo="Quem mais apoia você"
            resumo={outros
              .map((c) => (c.nome_social || c.nome || "").split(" ")[0])
              .join(", ")}
          >
            <ul className="divide-y divide-border/60">
              {outros.map((c) => (
                <ContatoLinha
                  key={`${c.papel}-${c.id}`}
                  c={c}
                  selo={seloDuplaLabel(
                    c.dupla_id ? porDupla.get(c.dupla_id)?.status : null,
                    c.dupla_id ? porDupla.get(c.dupla_id)?.trilha : null
                  )}
                  vinculo={vinculoDeContato(c)}
                  nomeJovem={nomeJovem}
                />
              ))}
            </ul>
          </Mais>
        )}
      </section>

      {fazer.length > 0 && (
        <section aria-labelledby="fazer-titulo" className="space-y-2.5">
          <h2 id="fazer-titulo" className="text-lg font-semibold tracking-tight">
            O que você precisa fazer
          </h2>
          <Card mobileFlat="section">
            <CardContent className="divide-y divide-border/60 px-4 py-0">
              {fazer.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="text-sm font-semibold">{item.titulo}</p>
                    {item.detalhe && (
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.detalhe}</p>
                    )}
                  </div>
                  {item.href ? (
                    <Link href={item.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      {item.rotulo} <ArrowRight size={14} aria-hidden />
                    </Link>
                  ) : (
                    <AvaliarFila
                      pendentes={pendentesAvaliacao}
                      primeiroNome={(nomeJovem ?? "").split(" ")[0]}
                      mediaPorDupla={mediaPorDupla}
                      variant="outline"
                      rotulo={item.rotulo}
                    />
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      <section aria-labelledby="encontros-titulo" className="space-y-1">
        <h2 id="encontros-titulo" className="text-lg font-semibold tracking-tight">
          Próximo encontro
        </h2>
        {proximo ? (
          <ul>{linhaEncontro(proximo, false)}</ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum encontro agendado no momento.</p>
        )}
        {depois.length + anteriores.length > 0 && (
          <Mais
            rotulo="Outros encontros"
            resumo={String(depois.length + anteriores.length)}
          >
            <ul className="divide-y divide-border/60">
              {depois.map((e) => linhaEncontro(e, false))}
              {anteriores.map((e) => linhaEncontro(e, true))}
            </ul>
          </Mais>
        )}
        <Link href="/jovem/agenda" className="inline-flex min-h-11 items-center gap-1 rounded-lg text-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Ver agenda completa
        </Link>
      </section>

      <section aria-labelledby="plano-titulo" className="space-y-2.5">
        <h2 id="plano-titulo" className="text-lg font-semibold tracking-tight">
          Seus combinados
        </h2>
        <JovemCombinados
          itens={combinados}
          hoje={hoje}
          duplaId={
            dupla && (dupla.status === "ativa" || dupla.status === "pausada")
              ? dupla.id
              : null
          }
        />
        {plano && (
          <Link href="/jovem/combinado" className={LINHA}>
            <span>Ler o plano</span>
            <span className="text-muted-foreground">
              {leituraPlano === "proposto_staff_falta_meu"
                ? "falta o seu aceite"
                : leituraPlano === "proposto_staff_falta_outro"
                  ? "falta o aceite do mentor"
                  : leituraPlano === "contestado"
                    ? "vocês podem combinar um novo"
                    : `${plano.passos.length} passo${plano.passos.length === 1 ? "" : "s"}`}
            </span>
            <CaretRight size={14} aria-hidden className="ml-auto text-muted-foreground" />
          </Link>
        )}
        {duplaPdm && (
          <Link href="/jovem/pdm" className={LINHA}>
            <span>Abrir meu PDM</span>
            {pdm && pdm.total > 0 && (
              <span className="text-muted-foreground">
                {pdm.atingidas} de {pdm.total} {pdm.total === 1 ? "meta" : "metas"}
              </span>
            )}
            <CaretRight size={14} aria-hidden className="ml-auto text-muted-foreground" />
          </Link>
        )}
      </section>
    </div>
  );
}

const LINHA =
  "flex min-h-11 items-center gap-2 border-t border-border/60 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
