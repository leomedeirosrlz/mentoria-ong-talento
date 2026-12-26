"use client";

import { type ReactElement, type ReactNode, useState } from "react";
import Link from "next/link";
import { AgendarEncontroDialog } from "@/components/agendar-encontro-dialog";
import { ChamadaFormacao } from "@/components/chamada-formacao";
import { DuplaNomes } from "@/components/dupla-nomes";
import { NotaEncontro } from "@/components/nota-encontro";
import { RegistrarRetroativoDialog } from "@/components/registrar-retroativo-dialog";
import { Button } from "@/components/ui/button";
import { Mais } from "@/components/ui/mais";
import { WhatsAppRapido } from "@/components/whatsapp-rapido";
import {
  coberturaEncontro,
  duplasSemEncontroDoNumero,
  numerosRegularizadosDaDupla,
  toDateStr,
  type AlvoAgendamento,
} from "@/lib/ciclo";
import { dataCurta, dataExtenso, diaDaSemana, horaDe, numeroDoDia, SEMANA_LONGA, somarDias } from "@/lib/calendario/datas";
import { isoDoEncontro, rotuloNumeros, rotuloOficial, type ItemAgenda, type Oficial, type Remarcado } from "@/lib/calendario/modelo";
import { msgsContato } from "@/lib/whatsapp-msgs";
import type { MentorChamada } from "@/lib/queries-presenca";
import type { Dupla } from "@/lib/types";
import { comQuem, nomeUsual, primeiroNome, type CtxCalendario } from "./contexto";
import { ItemEncontro } from "./item-encontro";
import { Preparar } from "./preparar";

/** Prop estável: um `{}` novo a cada render reiniciaria os otimistas da chamada. */
const SEM_PRESENCAS: Record<string, boolean> = {};

export function Dia({
  dia,
  itens,
  oficiais,
  remarcados,
  proximo,
  livre,
  ctx,
  duplas,
  alvos,
  mentores,
  presencas,
  irPara,
  comTitulo = true,
}: {
  dia: string;
  itens: ItemAgenda[];
  oficiais: Oficial[];
  remarcados: Remarcado[];
  proximo: ItemAgenda | null;
  livre: string | null;
  ctx: CtxCalendario;
  duplas: Dupla[];
  alvos: Map<string, AlvoAgendamento>;
  mentores: MentorChamada[];
  presencas: Record<string, Record<string, boolean>>;
  irPara: (dia: string) => void;
  comTitulo?: boolean;
}) {
  const { hoje, ehMentor } = ctx;
  const destaque = itens.find((i) => i.estado === "pendente") ?? itens.find((i) => dia === hoje && i.estado === "agendado");
  const semItem = itens.length === 0;
  const vazio = semItem && oficiais.length === 0;

  return (
    <div>
      {comTitulo && (
        <h2 className="text-lg font-semibold tracking-tight">
          {dataExtenso(dia)}
          {dia === hoje && <span className="font-normal text-muted-foreground"> · hoje</span>}
        </h2>
      )}
      {livre && <p className="mt-1 text-sm text-muted-foreground">{livre}</p>}
      {semItem && (
        <div className="mt-1">
          <p className="text-sm text-muted-foreground">{dia === hoje ? "Nada hoje." : vazio ? "Nada neste dia." : "Nenhum encontro marcado neste dia."}</p>
          {proximo && proximo.dia !== dia && (
            <button
              type="button"
              onClick={() => irPara(proximo.dia)}
              className="flex min-h-11 w-full cursor-pointer items-center rounded-lg text-left text-sm underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Próximo: {proximoEscrito(proximo, hoje)}, {comQuem(proximo.dupla, ehMentor)}
            </button>
          )}
        </div>
      )}
      {!semItem && (
        <ul className="mt-1 divide-y divide-border/60">
          {itens.map((i) => (
            <ItemEncontro key={i.id} item={i} ctx={ctx} destaque={i === destaque} />
          ))}
        </ul>
      )}
      {ehMentor && <Marcar dia={dia} itens={itens} ctx={ctx} duplas={duplas} alvos={alvos} />}
      {oficiais.length > 0 && (
        <ul className="mt-3 divide-y divide-border/60 border-t border-border/60">
          {oficiais.map((o) => (
            <LinhaOficial
              key={o.id}
              o={o}
              itens={itens}
              ctx={ctx}
              duplas={duplas}
              mentores={mentores}
              presencas={presencas}
            />
          ))}
        </ul>
      )}
      {remarcados.map((r) => {
        // a data atual, nunca o salto intermediário de quem remarcou de novo
        const atual = isoDoEncontro(r.encontro);
        const quando = atual && Number.isFinite(Date.parse(atual)) ? new Date(atual) : null;
        return (
          <p key={r.rem.id} className="mt-2 text-xs text-muted-foreground">
            Remarcado: {r.encontro.numero}º encontro com {comQuem(r.dupla, ehMentor)} saiu deste dia
            {quando ? ` e agora é ${dataCurta(toDateStr(quando))}, ${horaDe(quando)}` : " e está sem nova data"}
            {r.rem.motivo ? `. ${r.rem.motivo}` : ""}
          </p>
        );
      })}
    </div>
  );
}

/** "hoje, 19:00", "segunda, 19:00" ou, além de uma semana, "seg 4 jan, 19:00". */
export function proximoEscrito(i: ItemAgenda, hoje: string): string {
  const quando =
    i.dia === hoje
      ? "hoje"
      : i.dia < somarDias(hoje, 7)
        ? `${SEMANA_LONGA[diaDaSemana(i.dia)]} ${numeroDoDia(i.dia)}`
        : dataCurta(i.dia);
  return `${quando}, ${horaDe(i.instante)}`;
}

/** Botão que, com mais de um jovem, primeiro pergunta com quem. */
function ComQuem({
  duplas,
  rotulo,
  children,
}: {
  duplas: Dupla[];
  rotulo: string;
  children: (dupla: Dupla, trigger: ReactElement) => ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  if (duplas.length === 0) return null;
  if (duplas.length === 1)
    return (
      <>
        {children(
          duplas[0],
          <Button variant="outline" size="sm">
            {rotulo}
          </Button>
        )}
      </>
    );
  return (
    <>
      <Button variant="outline" size="sm" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
        {rotulo}
      </Button>
      {aberto &&
        duplas.map((d) => (
          <span key={d.id}>
            {children(
              d,
              <Button variant="outline" size="sm">
                Com {primeiroNome(d.mentorado)}
              </Button>
            )}
          </span>
        ))}
    </>
  );
}

/** Marcar pelo dia (e, em dia passado, registrar o que aconteceu sem marcar). */
function Marcar({
  dia,
  itens,
  ctx,
  duplas,
  alvos,
}: {
  dia: string;
  itens: ItemAgenda[];
  ctx: CtxCalendario;
  duplas: Dupla[];
  alvos: Map<string, AlvoAgendamento>;
}) {
  const { hoje } = ctx;
  const passado = dia < hoje;
  const jaNoDia = new Set(itens.map((i) => i.dupla.id));
  const livres = duplas.filter((d) => d.status === "ativa" && !jaNoDia.has(d.id));
  const agendaveis = livres.filter((d) => {
    const alvo = alvos.get(d.id);
    if (!alvo || alvo.suprimirCtaOperacional) return false;
    // a sessão de especialista nasce de pedido aceito, não do calendário
    return d.trilha !== "especialista" || alvo.encontroAlvo != null;
  });
  const registraveis = passado ? livres.filter((d) => (alvos.get(d.id)?.faltantes.length ?? 0) > 0) : [];
  if (!agendaveis.length && !registraveis.length) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <ComQuem duplas={registraveis} rotulo="Registrar o que já aconteceu">
        {(d, trigger) => (
          <RegistrarRetroativoDialog
            duplaId={d.id}
            faltantes={alvos.get(d.id)!.faltantes}
            numeroInicial={alvos.get(d.id)!.faltantes[0].numero}
            quandoPadrao={d.iniciada_em != null && dia < d.iniciada_em ? d.iniciada_em : dia}
            esp={d.trilha === "especialista"}
            trigger={trigger}
          />
        )}
      </ComQuem>
      <ComQuem duplas={agendaveis} rotulo={passado ? "Marcar um encontro" : "Marcar neste dia"}>
        {(d, trigger) => {
          const alvo = alvos.get(d.id)!;
          const quando = passado ? hoje : dia;
          return (
            <AgendarEncontroDialog
              duplaId={d.id}
              numero={alvo.proximoNumero}
              atual={alvo.encontroAlvo}
              sugerido={quando}
              proposta={alvo.encontroAlvo ? quando : undefined}
              piso={d.iniciada_em ?? undefined}
              jovemNome={primeiroNome(d.mentorado)}
              rotulo={d.trilha === "especialista" ? "sessão de especialista" : undefined}
              trigger={trigger}
            />
          );
        }}
      </ComQuem>
    </div>
  );
}

function LinhaOficial({
  o,
  itens,
  ctx,
  duplas,
  mentores,
  presencas,
}: {
  o: Oficial;
  itens: ItemAgenda[];
  ctx: CtxCalendario;
  duplas: Dupla[];
  mentores: MentorChamada[];
  presencas: Record<string, Record<string, boolean>>;
}) {
  const e = o.evento;
  const { ehMentor, ehCoord } = ctx;
  const ehEncontro = e.tipo === "encontro" && e.numero != null;
  const cronogramas = new Set(o.eventos.map((x) => x.cronograma_id));
  const minhas = duplas.filter(
    (d) => d.status === "ativa" && d.trilha !== "especialista" && cronogramas.has(d.cronograma_id ?? "")
  );
  // o encontro da dupla no mesmo dia já traz o "Preparar" dele
  const coberto = itens.some(
    (i) => i.numeros.includes(e.numero ?? -1) && cronogramas.has(i.dupla.cronograma_id ?? "")
  );
  const cobertura =
    !ehMentor && ehEncontro
      ? o.eventos.reduce(
          (soma, ev) => {
            const c = coberturaEncontro(duplas, ev);
            return { registraram: soma.registraram + c.registraram, total: soma.total + c.total };
          },
          { registraram: 0, total: 0 }
        )
      : null;
  const faltam =
    !ehMentor && ehEncontro
      ? o.eventos.flatMap((ev) =>
          duplasSemEncontroDoNumero(duplas, ev).filter(
            (d) => !numerosRegularizadosDaDupla(d).has(ev.numero!)
          )
        )
      : [];
  const rotulo = rotuloOficial(o, ctx.variasTurmas);
  const materiais = ehEncontro ? (ctx.materiaisPorNumero.get(e.numero!) ?? []) : [];

  return (
    <li className="py-3">
      <p className="text-sm">
        {rotulo}
        {e.data_fim && (
          <span className="text-muted-foreground">
            {" "}
            · {dataCurta(e.data)} a {dataCurta(e.data_fim)}
          </span>
        )}
      </p>
      {rotulo !== e.titulo && <p className="text-xs text-muted-foreground">{e.titulo}</p>}
      {!ehEncontro && e.observacao && <p className="text-xs text-muted-foreground">{e.observacao}</p>}
      {cobertura != null && cobertura.total > 0 && (
        <p className="text-xs text-muted-foreground">
          {cobertura.registraram} de {cobertura.total} {cobertura.total === 1 ? "dupla registrou" : "duplas registraram"}
        </p>
      )}
      {ehEncontro && !coberto && (
        <Mais rotulo={ehMentor ? "Preparar este encontro" : "Sobre este encontro"} className="text-muted-foreground">
          <div className="space-y-2 text-foreground">
            <Preparar
              numero={e.numero}
              evento={e}
              ehMentor={ehMentor}
              materiais={materiais}
              comTitulo={false}
            />
            {ehMentor &&
              minhas.map((d) => (
                <NotaEncontro
                  key={d.id}
                  duplaId={d.id}
                  numero={e.numero!}
                  nota={d.notas?.find((n) => n.numero === e.numero)?.texto ?? null}
                  rotulo={minhas.length > 1 ? nomeUsual(d.mentorado) : undefined}
                />
              ))}
          </div>
        </Mais>
      )}
      {faltam.length > 0 && (
        <Mais rotulo="Sem encontro marcado" resumo={`${faltam.length} ${faltam.length === 1 ? "dupla" : "duplas"}`}>
          <ul>
            {faltam.map((d) => (
              <SemEncontro key={d.id} dupla={d} numero={e.numero!} autorNome={ctx.autorNome} />
            ))}
          </ul>
        </Mais>
      )}
      {ehCoord &&
        e.tipo === "formacao" &&
        o.eventos.map((ev) => (
          <ChamadaFormacao
            key={ev.id}
            eventoId={ev.id}
            mentores={mentores}
            presentes={presencas[ev.id] ?? SEM_PRESENCAS}
          />
        ))}
    </li>
  );
}

export function SemEncontro({ dupla, numero, autorNome }: { dupla: Dupla; numero: number; autorNome?: string }) {
  const msgs = msgsContato("sem_encontro", {
    mentorNome: nomeUsual(dupla.mentor),
    mentoradoNome: nomeUsual(dupla.mentorado),
    autorNome,
    extra: `${numero}º`,
  });
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm">
      <Link href={`/duplas/${dupla.id}`} prefetch={false} className="min-w-0 hover:underline">
        <DuplaNomes mentor={nomeUsual(dupla.mentor)} mentorado={nomeUsual(dupla.mentorado)} />
      </Link>
      <span className="sr-only">{rotuloNumeros([numero])} sem data</span>
      <WhatsAppRapido
        compacto
        duplaId={dupla.id}
        destinos={[
          { rotulo: "Chamar mentor", telefone: dupla.mentor.whatsapp, mensagem: msgs.mentor ?? "", t: "nudge" },
          { rotulo: "Chamar mentorado", telefone: dupla.mentorado.whatsapp, mensagem: msgs.mentorado ?? "", t: "nudge" },
        ]}
      />
    </li>
  );
}
