"use client";

import { useState, useTransition, type ReactElement } from "react";
import {
  ChatsCircle,
  CircleNotch,
  Lightning,
  Monitor,
  Tag,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { DicaLiza, marcarAcaoFeita } from "@/components/guia-liza";
import { abrirChamado } from "@/lib/actions-chamados";
import { CHAMADO_CATEGORIA_LABEL } from "@/lib/ciclo";
import { vozChamado, type ChamadoCategoria } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FormSurface } from "@/components/form-surface";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CAT_ICON,
  rotuloAberturaChamado,
  rotuloEnvioChamado,
} from "@/components/chamados-shared";

// Dialog de abertura de chamado — mesmo canal pros 4 papéis. O jovem vê
// opções na linguagem dele; mentor/equipe veem as 5 categorias. No celular
// abre como folha de baixo, com o envio sempre à mão.

const CATS_STAFF: ChamadoCategoria[] = [
  "agenda",
  "metodologia",
  "plataforma",
  "outro",
  "urgencia",
];

/** O mentor lê o assunto em palavras de gente; a equipe tria pelos nomes
 *  da fila. */
const ROTULO_MENTOR: Record<ChamadoCategoria, string> = {
  agenda: "Encontros e horários",
  metodologia: "Como conduzir a mentoria",
  plataforma: "Problema no app",
  outro: "Outro assunto",
  urgencia: "É urgente",
};

type OpcaoJovem = "mentor" | "plataforma" | "outra" | "urgente";
const OPCOES_JOVEM: {
  v: OpcaoJovem;
  rotulo: string;
  Icone: typeof Tag;
}[] = [
  { v: "mentor", rotulo: "Com meu mentor", Icone: ChatsCircle },
  { v: "plataforma", rotulo: "Com o app", Icone: Monitor },
  { v: "outra", rotulo: "Outra coisa", Icone: Tag },
  { v: "urgente", rotulo: "É urgente", Icone: Lightning },
];

/** Chip de categoria: a urgência só fica vermelha depois de marcada, senão
 *  lê como alarme já ligado. */
function chipCls(ativo: boolean, urgente: boolean) {
  return cn(
    "h-auto min-h-11 gap-1.5 rounded-full px-4 font-medium md:pointer-fine:h-auto md:pointer-fine:min-h-9 md:pointer-fine:rounded-full",
    ativo &&
      (urgente
        ? "bg-destructive text-white shadow-none hover:bg-destructive hover:text-white hover:shadow-none"
        : "bg-foreground text-background shadow-[var(--tecla-tinta)] hover:bg-foreground hover:text-background hover:shadow-[var(--tecla-tinta)]")
  );
}

export function NovoChamadoDialog({
  papel,
  trigger,
  duplaId,
  duplas,
  onAberto,
  open: openProp,
  onOpenChange,
  inicial,
}: {
  papel: string;
  /** `null` suprime o trigger embutido — o host abre de forma controlada
   *  (item do ⋯ do cabeçalho da ficha). */
  trigger: React.ReactNode;
  /** Dupla travada (ficha da dupla) ou select quando vier lista. */
  duplaId?: string;
  duplas?: { id: string; label: string }[];
  onAberto?: (r: { id?: string; numero?: string }) => void;
  /** Modo controlado (opcional) — mesmo padrão do AgendarEncontroDialog. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Rascunho pré-preenchido (staff): quem abre de um contexto pronto,
   *  como a conversa do plano "ficar em dia", só revisa e envia. */
  inicial?: { categoria: ChamadoCategoria; assunto: string; mensagem?: string };
}) {
  const [openInterno, setOpenInterno] = useState(false);
  const open = openProp ?? openInterno;
  function setOpen(o: boolean) {
    setOpenInterno(o);
    onOpenChange?.(o);
  }
  const [pending, start] = useTransition();
  const jovem = papel === "mentorado";
  const [cat, setCat] = useState<ChamadoCategoria | "">(inicial?.categoria ?? "");
  const [opcaoJovem, setOpcaoJovem] = useState<OpcaoJovem | "">("");
  const [assunto, setAssunto] = useState(inicial?.assunto ?? "");
  const [mensagem, setMensagem] = useState(inicial?.mensagem ?? "");
  const [dupla, setDupla] = useState(duplaId ?? "");
  const [tentou, setTentou] = useState(false);
  const mentor = vozChamado(papel) === "mentor";
  const temDuplas = !jovem && !duplaId && !!duplas && duplas.length > 0;

  const categoriaFinal: ChamadoCategoria | null = jovem
    ? opcaoJovem === "urgente"
      ? "urgencia"
      : opcaoJovem === "plataforma"
        ? "plataforma"
        : opcaoJovem === "mentor" || opcaoJovem === "outra"
          ? "outro"
          : null
    : cat || null;

  // o CHECK do banco exige descricao_outro em "outro": em vez de pedir o
  // assunto duas vezes, ele mesmo vira a descrição ("com meu mentor" tem
  // a dele fixa, que a equipe usa pra triar)
  const descricaoFinal =
    categoriaFinal !== "outro"
      ? undefined
      : jovem && opcaoJovem === "mentor"
        ? "Sobre o meu mentor / a mentoria"
        : assunto.trim();

  const faltaAssunto = assunto.trim().length < 2;

  function limpar() {
    setCat(inicial?.categoria ?? "");
    setOpcaoJovem("");
    setAssunto(inicial?.assunto ?? "");
    setMensagem(inicial?.mensagem ?? "");
    setTentou(false);
    if (!duplaId) setDupla("");
  }

  function enviar() {
    if (faltaAssunto || !categoriaFinal) {
      setTentou(true);
      document
        .getElementById(faltaAssunto ? "chamado-assunto" : "chamado-categorias")
        ?.focus();
      return;
    }
    start(async () => {
      const r = await abrirChamado({
        categoria: categoriaFinal,
        assunto: assunto.trim(),
        mensagem: mensagem.trim() || undefined,
        descricaoOutro: descricaoFinal || undefined,
        duplaId: jovem ? undefined : dupla || undefined,
      }).catch(() => null);
      // rede caída: o texto fica no form pra tentar de novo
      if (!r) {
        toast.error("Sem conexão. Tente de novo.");
        return;
      }
      if (r.error) {
        toast.error(r.error);
        return;
      }
      marcarAcaoFeita(jovem ? "jovem-ajuda" : "apoio");
      toast.success(
        jovem || mentor
          ? "Pedido enviado. A equipe foi avisada e responde em até 1 dia útil."
          : `Chamado ${r.numero ?? ""} aberto. A equipe foi avisada.`
      );
      setOpen(false);
      limpar();
      onAberto?.(r);
      // abrirChamado revalida as telas de chamado: a resposta da action já
      // traz a página atual re-renderizada
    });
  }

  return (
    <FormSurface
      open={open}
      onOpenChange={setOpen}
      trigger={trigger === null ? undefined : (trigger as ReactElement)}
      titulo={rotuloAberturaChamado(papel)}
      descricao={
        mentor
          ? "A equipe do programa responde em até 1 dia útil."
          : undefined
      }
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="novo-chamado-form"
            disabled={pending}
          >
            {pending && <CircleNotch className="animate-spin" aria-hidden />}
            {rotuloEnvioChamado(papel)}
          </Button>
        </>
      }
    >
      <form
        id="novo-chamado-form"
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
      >
          {mentor && <DicaLiza guia="apoio" />}
          {jovem && <DicaLiza guia="jovem-ajuda" />}
          <div className="space-y-1.5">
            <Label htmlFor="chamado-assunto">
              {jovem || mentor ? "O que aconteceu?" : "Assunto"}
            </Label>
            <Input
              id="chamado-assunto"
              autoFocus
              value={assunto}
              onChange={(e) => setAssunto(e.target.value)}
              maxLength={200}
              placeholder={
                jovem
                  ? "Ex.: não consigo falar com meu mentor"
                  : "Ex.: registro do encontro 5 não abre"
              }
              aria-invalid={(tentou && faltaAssunto) || undefined}
              aria-describedby={
                tentou && faltaAssunto ? "chamado-assunto-erro" : undefined
              }
            />
            {tentou && faltaAssunto && (
              <p
                id="chamado-assunto-erro"
                role="alert"
                className="text-sm text-destructive"
              >
                {assunto.trim()
                  ? "Escreva um pouco mais."
                  : "Escreva aqui o que aconteceu."}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="chamado-mensagem">
              Detalhes{" "}
              <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Textarea
              id="chamado-mensagem"
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              rows={3}
              maxLength={5000}
              placeholder={
                jovem
                  ? "Conte do seu jeito. A equipe lê tudo."
                  : "Conte o que já tentou e o que precisa"
              }
            />
          </div>

          <fieldset
            id="chamado-categorias"
            tabIndex={-1}
            className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <legend className="text-sm font-medium">
              {jovem || mentor ? "Sobre o quê?" : "Categoria"}
            </legend>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {jovem
                ? OPCOES_JOVEM.map(({ v, rotulo, Icone }) => (
                    <Button
                      key={v}
                      type="button"
                      variant="outline"
                      aria-pressed={opcaoJovem === v}
                      onClick={() => setOpcaoJovem(v)}
                      className={chipCls(opcaoJovem === v, v === "urgente")}
                    >
                      <Icone
                        weight={v === "urgente" ? "fill" : "regular"}
                        aria-hidden
                      />
                      {rotulo}
                    </Button>
                  ))
                : CATS_STAFF.map((c) => {
                    const Icone = CAT_ICON[c];
                    const urg = c === "urgencia";
                    return (
                      <Button
                        key={c}
                        type="button"
                        variant="outline"
                        aria-pressed={cat === c}
                        onClick={() => setCat(c)}
                        className={chipCls(cat === c, urg)}
                      >
                        <Icone weight={urg ? "fill" : "regular"} aria-hidden />
                        {mentor ? ROTULO_MENTOR[c] : CHAMADO_CATEGORIA_LABEL[c]}
                      </Button>
                    );
                  })}
            </div>
            {/* confiança do jovem: o mentor não lê o que ele escreve aqui */}
            {jovem && opcaoJovem === "mentor" && (
              <p className="mt-2 text-xs text-muted-foreground">
                Seu mentor não vê este pedido. Só a equipe da Realiza.vc.
              </p>
            )}
            {tentou && !categoriaFinal && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {jovem || mentor
                  ? "Toque em um dos assuntos acima."
                  : "Escolha uma categoria."}
              </p>
            )}
          </fieldset>

          {temDuplas && (
            <div className="space-y-1.5">
              <Label htmlFor="chamado-dupla">
                Sobre qual dupla?{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </Label>
              <Select
                value={dupla}
                // sem items o trigger fechado mostra o value cru (uuid)
                items={Object.fromEntries(duplas!.map((d) => [d.id, d.label]))}
                onValueChange={(v) => setDupla(v ?? "")}
              >
                <SelectTrigger id="chamado-dupla" className="w-full">
                  <SelectValue placeholder="Nenhuma em especial" />
                </SelectTrigger>
                <SelectContent>
                  {duplas!.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
      </form>
    </FormSurface>
  );
}
