"use client";

import { useState } from "react";
import Link from "next/link";
import { DotsThree, VideoCamera } from "@phosphor-icons/react";
import { AgendarEncontroDialog } from "@/components/agendar-encontro-dialog";
import { CopiarChamada } from "@/components/copiar-chamada";
import { DuplaNomes } from "@/components/dupla-nomes";
import { EditarLinkDialog } from "@/components/editar-link-dialog";
import { EncontroDetalheDialog } from "@/components/encontro-detalhe-dialog";
import { NaoAconteceuButton } from "@/components/nao-aconteceu-button";
import { NotaEncontro } from "@/components/nota-encontro";
import { RevelarApos } from "@/components/revelar-apos";
import { Button, buttonVariants } from "@/components/ui/button";
import { Mais } from "@/components/ui/mais";
import { WhatsAppRapido, type DestinoWA } from "@/components/whatsapp-rapido";
import { cobertosDaDupla, encontroTemConteudo, linkSeguro, toDateStr } from "@/lib/ciclo";
import { dataCurta, horaDe } from "@/lib/calendario/datas";
import { acaoPrincipal, rotuloNumeros, type ItemAgenda } from "@/lib/calendario/modelo";
import { limboAberto } from "@/lib/agenda-minha";
import { msgsContato } from "@/lib/whatsapp-msgs";
import { nomeUsual, primeiroNome, type CtxCalendario } from "./contexto";
import { Preparar } from "./preparar";

export const ESTADO_ESCRITO: Record<ItemAgenda["estado"], { texto: string; cor: string }> = {
  agendado: { texto: "Agendado", cor: "text-foreground" },
  pendente: { texto: "Falta registrar", cor: "font-semibold text-[var(--warn-text)]" },
  registrado: { texto: "Registrado", cor: "text-[var(--ok-text)]" },
  regularizado: { texto: "Regularizado por resumo", cor: "text-muted-foreground" },
  nao_aconteceu: { texto: "Não aconteceu", cor: "text-muted-foreground" },
};

export function ItemEncontro({
  item,
  ctx,
  destaque,
}: {
  item: ItemAgenda;
  ctx: CtxCalendario;
  /** o primeiro que pede gesto no dia leva o botão lima */
  destaque: boolean;
}) {
  const { encontro, dupla, estado, numeros } = item;
  const { ehMentor, agoraMs } = ctx;
  const [outras, setOutras] = useState(false);
  const [detalhe, setDetalhe] = useState(false);

  const cobertos = cobertosDaDupla(dupla.encontros);
  const emAberto = encontro.status === "agendado" || encontro.status === "remarcado";
  const limbo = limboAberto(encontro, agoraMs, cobertos);
  const link = estado !== "regularizado" && emAberto ? linkSeguro(encontro.link) : null;
  const podeRegistrar =
    ehMentor &&
    !encontroTemConteudo(encontro, cobertos) &&
    estado !== "regularizado" &&
    (encontro.status === "realizado" || (emAberto && encontro.data_hora != null));
  const podeRemarcar =
    ehMentor && estado !== "regularizado" && estado !== "registrado" && encontro.status !== "realizado";
  const acao = acaoPrincipal(item, { ehMentor, hoje: ctx.hoje, temLink: link != null });
  const variante = destaque ? "default" : "outline";
  const ficha = `/duplas/${dupla.id}`;
  const especialista = dupla.trilha === "especialista";

  const registrar = (v: "default" | "outline") => (
    <Link href={`${ficha}/registrar/${encontro.id}`} prefetch={false} className={buttonVariants({ variant: v, size: "sm" })}>
      Registrar encontro
    </Link>
  );
  const remarcar = (v: "default" | "outline") => (
    <AgendarEncontroDialog
      duplaId={dupla.id}
      numero={encontro.numero}
      atual={encontro}
      piso={dupla.iniciada_em ?? undefined}
      jovemNome={primeiroNome(dupla.mentorado)}
      rotulo={especialista ? "sessão de especialista" : undefined}
      trigger={
        <Button variant={v} size="sm">
          Remarcar
        </Button>
      }
    />
  );
  const entrar = (v: "default" | "outline") => (
    <a href={link!} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: v, size: "sm" })}>
      <VideoCamera aria-hidden />
      Entrar na chamada
    </a>
  );
  const whatsapp = () => {
    const msgs = msgsContato(limbo ? "limbo" : "registro_pendente", {
      mentorNome: nomeUsual(dupla.mentor),
      mentoradoNome: nomeUsual(dupla.mentorado),
      autorNome: ctx.autorNome,
      extra: `${encontro.numero}º`,
    });
    const destinos: DestinoWA[] = [
      { rotulo: "Chamar mentor", telefone: dupla.mentor.whatsapp, mensagem: msgs.mentor ?? "", t: "nudge" },
      { rotulo: "Chamar mentorado", telefone: dupla.mentorado.whatsapp, mensagem: msgs.mentorado ?? "", t: "contato" },
    ];
    return <WhatsAppRapido compacto duplaId={dupla.id} destinos={destinos} />;
  };
  const detalhes = (
    <Button variant="outline" size="sm" aria-haspopup="dialog" onClick={() => setDetalhe(true)}>
      Detalhes
    </Button>
  );
  const abrirDupla = (
    <Link href={ficha} prefetch={false} className={buttonVariants({ variant: "outline", size: "sm" })}>
      Abrir dupla
    </Link>
  );

  const remarcacoes = encontro.remarcacoes ?? [];
  const ultima = [...remarcacoes].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const anterior = ultima && Number.isFinite(Date.parse(ultima.data_anterior))
    ? toDateStr(new Date(ultima.data_anterior))
    : null;
  const escrito = ESTADO_ESCRITO[estado];
  const passo = ctx.passoDe(dupla, encontro.numero);
  const nota = dupla.notas?.find((n) => n.numero === encontro.numero)?.texto ?? null;

  return (
    <li className="flex gap-3 py-3">
      <span className="w-11 shrink-0 text-sm font-semibold tabular-nums">{horaDe(item.instante)}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {ehMentor ? (
            nomeUsual(dupla.mentorado)
          ) : (
            <DuplaNomes mentor={nomeUsual(dupla.mentor)} mentorado={nomeUsual(dupla.mentorado)} />
          )}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          <span className={escrito.cor}>{escrito.texto}</span> · {rotuloNumeros(numeros)}
        </p>
        {remarcacoes.length > 0 && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            Remarcado {remarcacoes.length === 1 ? "" : `${remarcacoes.length} vezes `}
            {anterior ? `(antes ${dataCurta(anterior)})` : ""}
            {ultima?.motivo ? `. ${ultima.motivo}` : ""}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {acao === "registrar" && podeRegistrar && registrar(variante)}
          {acao === "entrar" && entrar(variante)}
          {acao === "remarcar" && podeRemarcar && remarcar(variante)}
          {acao === "chamar" && whatsapp()}
          {acao === "detalhes" && detalhes}
          {acao === "ver" && abrirDupla}
          {acao !== "ver" && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-expanded={outras}
              aria-label={`Mais opções do ${rotuloNumeros(numeros)} com ${primeiroNome(dupla.mentorado)}`}
              onClick={() => setOutras((v) => !v)}
            >
              <DotsThree aria-hidden weight="bold" />
            </Button>
          )}
        </div>
        {outras && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {podeRegistrar && acao !== "registrar" && (
              <RevelarApos from={encontro.data_hora!}>{registrar("outline")}</RevelarApos>
            )}
            {podeRemarcar && acao !== "remarcar" && remarcar("outline")}
            {link && acao !== "entrar" && (ehMentor ? entrar("outline") : <CopiarChamada url={link} />)}
            {ehMentor && estado !== "regularizado" && emAberto && (
              <EditarLinkDialog
                encontroId={encontro.id}
                linkAtual={encontro.link}
                trigger={
                  <Button variant="outline" size="sm">
                    Link da chamada
                  </Button>
                }
              />
            )}
            {ehMentor && limbo && <NaoAconteceuButton encontroId={encontro.id} duplaId={dupla.id} />}
            {acao === "chamar" && detalhes}
            {abrirDupla}
          </div>
        )}

        <Mais rotulo={ehMentor ? "Preparar este encontro" : "Sobre este encontro"} className="mt-1 text-muted-foreground">
          <div className="space-y-2 text-foreground">
            <Preparar
              numero={encontro.numero}
              evento={ctx.oficialDe(dupla, encontro.numero)}
              titulo={passo?.titulo}
              ehMentor={ehMentor}
              materiais={especialista ? [] : (ctx.materiaisPorNumero.get(encontro.numero) ?? [])}
            />
            {ehMentor && (
              <NotaEncontro duplaId={dupla.id} numero={encontro.numero} nota={nota} />
            )}
          </div>
        </Mais>
      </div>

      {!ehMentor && (
        <EncontroDetalheDialog
          encontro={encontro}
          dupla={dupla}
          evento={passo}
          souCoord={ctx.ehCoord}
          open={detalhe}
          onOpenChange={setDetalhe}
        />
      )}
    </li>
  );
}
