"use client";

// O ⋯ real da linha de dupla (DuplaLinha): um dropdown Base UI com as
// ações que o contexto do caller sustenta — a linha inteira já navega
// pelo link esticado, então o menu só traz ação real ("Ver ficha" saiu:
// era o mesmo destino do clique na linha). Os itens só aparecem quando
// os dados do caller dão conta: o catálogo de formulários carrega do
// banco na 1ª abertura (a linha não pagava um fetch por card), e
// editar/remanejar/encerrar leem status e trilha da própria dupla.
//
// O wrapper no DuplaLinha põe o trigger em z-20, acima do link
// esticado: o clique abre o menu, nunca navega. Os dialogs ficam fora do
// popup, controlados por estado — mesmo padrão do "Mais" da ficha
// (REALIZA-157): fechar o menu não os desmonta e o foco volta pro ⋯.
// Sem nenhum item o componente rende nada.

import { useState } from "react";
import {
  ArrowsLeftRight,
  DotsThree,
  FlagCheckered,
  PaperPlaneTilt,
  PencilSimple,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import type { Dupla } from "@/lib/types";
import { waChatLink } from "@/lib/ciclo";
import { createClient } from "@/lib/supabase/client";
import type { FormularioSistema } from "@/lib/forms/schema";
import {
  EnviarFormularioDialog,
  type FormularioOpcao,
} from "@/components/enviar-formulario-dialog";
import { EditarDuplaDialog } from "@/components/editar-dupla-dialog";
import { EncerrarTrilhaDialog } from "@/components/encerrar-trilha-dialog";
import { RemanejarDuplaDialog } from "@/components/remanejar-dupla-dialog";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type DialogId = "editar" | "form" | "remanejar" | "encerrar";

// tamanho e cor explícitos — é o que alinha o texto do item com o da linha
// (mesma norma do ICONE do Mais da ficha)
const ICONE = "size-4 shrink-0 text-muted-foreground";

export function DuplaLinhaMenu({
  dupla,
  editar = false,
  formulario = false,
  remanejar = false,
  encerrar = false,
  contato,
}: {
  dupla: Dupla;
  /** "Editar dupla" — a edição completa da coordenação (o mesmo dialog
   *  do cabeçalho da ficha) */
  editar?: boolean;
  /** "Enviar formulário" (dupla viva) — o catálogo dos ativos carrega na
   *  1ª abertura do dialog, sem fetch na montagem da linha */
  formulario?: boolean;
  /** "Remanejar dupla" (dupla viva) — a troca de ponta da coordenação */
  remanejar?: boolean;
  /** "Encerrar trilha" — o caller decide (trilha de especialista ainda
   *  aberta); o dialog trava motivo e devolutiva */
  encerrar?: boolean;
  /** "Chamar Ana no WhatsApp": a conversa direta, sem texto pronto. Sem número o
   *  item não aparece. */
  contato?: { nome: string; whatsapp: string | null };
}) {
  const [aberto, setAberto] = useState<DialogId | null>(null);
  const [forms, setForms] = useState<FormularioOpcao[] | null>(null);
  const [carregandoForms, setCarregandoForms] = useState(false);

  // remanejo troca ponta de dupla viva; formulário vale também em dupla
  // fechada — pesquisa de saída e follow-up são casos reais e o dialog
  // só precisa dos contatos. encerrar já chega decidido pelo caller
  const viva = dupla.status === "ativa" || dupla.status === "pausada";
  const temForm = formulario;
  const temRemanejar = remanejar && viva;

  async function carregarFormularios() {
    setCarregandoForms(true);
    try {
      const { data, error } = await createClient()
        .from("formularios")
        .select("id, titulo, sistema")
        .eq("ativo", true)
        .order("created_at", { ascending: false });
      if (error) {
        toast.error("Não consegui carregar os formulários.");
        return;
      }
      setForms(
        (data ?? []).map((f) => ({
          id: f.id,
          titulo: f.titulo,
          sistema: f.sistema as FormularioSistema | null,
        }))
      );
    } finally {
      setCarregandoForms(false);
    }
  }

  function abrir(id: DialogId) {
    setAberto(id);
    // o catálogo não veio no payload da linha — busca só quando pedem e
    // guarda pras próximas aberturas
    if (id === "form" && forms == null && !carregandoForms) {
      void carregarFormularios();
    }
  }

  // mesmo redirect dos outros botões: registra o contato, fora do cap de 48h
  const wa = waChatLink(contato?.whatsapp);
  const hrefWa = wa
    ? `/api/nudge?d=${encodeURIComponent(dupla.id)}&to=${encodeURIComponent(wa)}&t=contato`
    : null;

  if (!hrefWa && !editar && !temForm && !temRemanejar && !encerrar) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Ações da dupla"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "min-h-11 w-11 shrink-0 px-0 text-muted-foreground md:pointer-fine:min-h-8"
          )}
        >
          <DotsThree weight="bold" aria-hidden />
        </DropdownMenuTrigger>
        {/* w-56: o popup é mais largo que o trigger — a âncora ficaria
            apertada pros labels de ação (mesma norma do Mais da ficha) */}
        <DropdownMenuContent align="end" className="w-56">
          {hrefWa && (
            <DropdownMenuItem
              render={<a href={hrefWa} target="_blank" rel="noopener noreferrer" />}
            >
              <WhatsappLogo aria-hidden className={ICONE} />
              Chamar {contato?.nome.split(" ")[0]} no WhatsApp
            </DropdownMenuItem>
          )}
          {editar && (
            <DropdownMenuItem
              aria-haspopup="dialog"
              onClick={() => abrir("editar")}
            >
              <PencilSimple aria-hidden className={ICONE} />
              Editar dupla
            </DropdownMenuItem>
          )}
          {temForm && (
            <DropdownMenuItem
              aria-haspopup="dialog"
              onClick={() => abrir("form")}
            >
              <PaperPlaneTilt aria-hidden className={ICONE} />
              Enviar formulário
            </DropdownMenuItem>
          )}
          {/* o que troca gente ou fecha a dupla fica separado do dia a dia */}
          {(temRemanejar || encerrar) && (editar || temForm) && (
            <DropdownMenuSeparator />
          )}
          {temRemanejar && (
            <DropdownMenuItem
              aria-haspopup="dialog"
              onClick={() => abrir("remanejar")}
            >
              <ArrowsLeftRight aria-hidden className={ICONE} />
              Remanejar dupla
            </DropdownMenuItem>
          )}
          {encerrar && (
            <DropdownMenuItem
              aria-haspopup="dialog"
              onClick={() => abrir("encerrar")}
            >
              <FlagCheckered aria-hidden className={ICONE} />
              Encerrar trilha
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* fora do popup, controlados — fechar o menu não desmonta o dialog
          e o foco volta pro ⋯ ao sair */}
      {editar && (
        <EditarDuplaDialog
          dupla={dupla}
          trigger={null}
          open={aberto === "editar"}
          onOpenChange={(o) => setAberto(o ? "editar" : null)}
        />
      )}
      {temForm && (
        <EnviarFormularioDialog
          formularios={forms ?? []}
          carregando={carregandoForms && forms == null}
          duplaId={dupla.id}
          mentor={{
            id: dupla.mentor.id,
            nome: dupla.mentor.nome_social ?? dupla.mentor.nome,
            whatsapp: dupla.mentor.whatsapp,
          }}
          mentorado={{
            id: dupla.mentorado.id,
            nome: dupla.mentorado.nome_social ?? dupla.mentorado.nome,
            whatsapp: dupla.mentorado.whatsapp,
          }}
          trigger={null}
          open={aberto === "form"}
          onOpenChange={(o) => setAberto(o ? "form" : null)}
        />
      )}
      {temRemanejar && (
        <RemanejarDuplaDialog
          dupla={dupla}
          trigger={null}
          open={aberto === "remanejar"}
          onOpenChange={(o) => setAberto(o ? "remanejar" : null)}
        />
      )}
      {encerrar && (
        <EncerrarTrilhaDialog
          duplaId={dupla.id}
          trigger={null}
          open={aberto === "encerrar"}
          onOpenChange={(o) => setAberto(o ? "encerrar" : null)}
        />
      )}
    </>
  );
}
