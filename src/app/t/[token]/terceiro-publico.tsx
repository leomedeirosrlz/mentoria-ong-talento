"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  CheckCircle,
  CircleNotch,
  PaperPlaneRight,
} from "@phosphor-icons/react";
import { submeterRespostaTerceiro } from "@/lib/actions-terceiros";
import { primeiroNome } from "@/components/forms/link-shared";
import { Button } from "@/components/ui/button";
import { FadeTroca } from "@/components/ui/etapa";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// O form do respondente externo (0103): 2 perguntas abertas do guia —
// pontos fortes / aspectos a melhorar. Sem login, um submit por link (o
// gate atômico é do banco). O jovem indicou a pessoa pelo nome — a
// saudação usa o nome do convidado, as perguntas citam o jovem.

function capNome(nome: string | null | undefined): string {
  const p = primeiroNome(nome);
  return p ? p.charAt(0).toUpperCase() + p.slice(1) : "";
}

export function TerceiroPublico({
  token,
  convidadoNome,
  jovemNome,
}: {
  token: string;
  convidadoNome: string;
  jovemNome: string;
}) {
  const [pending, start] = useTransition();
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [erros, setErros] = useState<{ fortes?: string; melhorar?: string }>({});

  const convidado = capNome(convidadoNome);
  const jovem = capNome(jovemNome);

  // rascunho local — resposta longa no celular não pode morrer num reload
  // (molde rascunho:/f/<token>: inputs não-controlados, o DOM guarda o
  // valor e o rascunho restaura via ref); some quando a resposta sai
  const chaveRascunho = `rascunho:/t/${token}`;

  // restaura o rascunho depois do mount — localStorage nunca é lido no
  // render (SSR/abas privadas)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(chaveRascunho);
      if (!raw) return;
      const r = JSON.parse(raw) as { fortes?: string; melhorar?: string };
      const form = formRef.current;
      if (!form) return;
      // só campo vazio: o que foi digitado antes de a página responder vale
      // mais que o rascunho
      for (const nome of ["fortes", "melhorar"] as const) {
        const el = form.elements.namedItem(nome);
        const v = r[nome];
        if (typeof v === "string" && el instanceof HTMLTextAreaElement && !el.value)
          el.value = v;
      }
    } catch {
      // storage indisponível ou rascunho corrompido — o form segue vazio
    }
  }, [chaveRascunho]);

  function onFormChange(e: React.FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget);
    const fortes = String(fd.get("fortes") ?? "");
    const melhorar = String(fd.get("melhorar") ?? "");
    setErros((e) => ({
      fortes: fortes.trim() ? undefined : e.fortes,
      melhorar: melhorar.trim() ? undefined : e.melhorar,
    }));
    try {
      // apagou tudo: o rascunho antigo não pode voltar no próximo acesso
      if (!fortes && !melhorar) localStorage.removeItem(chaveRascunho);
      else
        localStorage.setItem(chaveRascunho, JSON.stringify({ fortes, melhorar }));
    } catch {
      // conveniência, não requisito
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const fortes = String(fd.get("fortes") ?? "");
    const melhorar = String(fd.get("melhorar") ?? "");
    const faltam = {
      fortes: fortes.trim() ? undefined : "Escreva sua resposta aqui.",
      melhorar: melhorar.trim() ? undefined : "Escreva sua resposta aqui.",
    };
    setErros(faltam);
    if (faltam.fortes || faltam.melhorar) {
      setErro(null);
      const el = e.currentTarget.elements.namedItem(
        faltam.fortes ? "fortes" : "melhorar"
      );
      if (el instanceof HTMLTextAreaElement) el.focus();
      return;
    }
    setErro(null);
    start(async () => {
      try {
        const r = await submeterRespostaTerceiro(
          token,
          fortes,
          melhorar,
          String(fd.get("website") ?? "")
        );
        if ("error" in r) {
          setErro(r.error ?? "Não foi possível enviar. Tente de novo.");
          return;
        }
        try {
          localStorage.removeItem(chaveRascunho);
        } catch {
          // idem — a resposta já foi pro servidor
        }
        setEnviado(true);
      } catch {
        setErro("Sem conexão. Confira a internet e tente de novo.");
      }
    });
  }

  return (
    // troca de estado do kit: o painel entrante recebe o foco — o botão
    // de envio desmonta junto (centralizar = página pública rolável)
    <FadeTroca chave={enviado ? "ok" : "form"} foco centralizar>
      {enviado ? (
        <div className="rounded-xl bg-card p-6 text-center shadow-[var(--shadow-border)] outline-none sm:p-8">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-[var(--brand-lime)] text-[var(--brand-ink)]">
            <CheckCircle size={24} weight="bold" aria-hidden />
          </div>
          <h1 className="mt-4 text-lg font-semibold">Resposta enviada!</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Obrigado{convidado ? `, ${convidado}` : ""}. Sua percepção ajuda{" "}
            {jovem} a construir o plano de desenvolvimento e chega ao
            mentor sem te expor. Pode fechar esta página.
          </p>
        </div>
      ) : (
        <form
          ref={formRef}
          onSubmit={submit}
          onChange={onFormChange}
          noValidate
          className="space-y-5 rounded-xl bg-card p-5 shadow-[var(--shadow-border)] sm:p-6"
        >
          <div>
            <h1 className="text-lg font-semibold leading-snug">
              {convidado ? `Olá, ${convidado}!` : "Olá!"} Como você vê{" "}
              {jovem}?
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {jovem} indicou você na avaliação por terceiros do Programa de
              Mentoria: são só 2 perguntas, leva poucos minutos. O mentor reúne as respostas de
              várias pessoas e entrega uma síntese anônima:{" "}
              <strong className="font-medium text-foreground">
                {jovem} nunca sabe quem disse o quê
              </strong>
              .
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fortes" className="text-sm font-medium">
              Quais são os pontos fortes de {jovem}?
            </Label>
            <p className="text-xs text-muted-foreground">
              Qualidades, talentos, jeitos de ser que fazem diferença.
            </p>
            <Textarea
              id="fortes"
              name="fortes"
              aria-invalid={erros.fortes ? true : undefined}
              aria-describedby={erros.fortes ? "fortes-erro" : undefined}
              rows={4}
              maxLength={4000}
              required
              placeholder="Ex.: persistente, criativo, bom ouvinte…"
            />
            {erros.fortes && (
              <p id="fortes-erro" className="text-sm text-destructive">
                {erros.fortes}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="melhorar" className="text-sm font-medium">
              E o que {jovem} poderia melhorar?
            </Label>
            <p className="text-xs text-muted-foreground">
              Comportamentos ou pontos cegos que, na sua visão, atrapalham.
            </p>
            <Textarea
              id="melhorar"
              name="melhorar"
              aria-invalid={erros.melhorar ? true : undefined}
              aria-describedby={erros.melhorar ? "melhorar-erro" : undefined}
              rows={4}
              maxLength={4000}
              required
              placeholder="Ex.: às vezes some quando está ocupado…"
            />
            {erros.melhorar && (
              <p id="melhorar-erro" className="text-sm text-destructive">
                {erros.melhorar}
              </p>
            )}
          </div>

          {/* honeypot anti-spam — mesmo molde do /f */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden"
          >
            <label>
              Site
              <input type="text" name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <p
            role="alert"
            className={cn(
              "rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive",
              !erro && "sr-only"
            )}
          >
            {erro}
          </p>

          <Button type="submit" className="h-11 w-full md:h-10" disabled={pending}>
            {pending ? (
              <CircleNotch size={16} className="animate-spin" aria-hidden />
            ) : (
              <PaperPlaneRight size={16} aria-hidden />
            )}
            {pending ? "Enviando…" : "Enviar resposta"}
          </Button>
        </form>
      )}
    </FadeTroca>
  );
}
