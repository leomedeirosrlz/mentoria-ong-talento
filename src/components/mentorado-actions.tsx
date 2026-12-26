"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwise,
  Clock,
  DotsThreeVertical,
  FileText,
  IdentificationCard,
  MapPin,
  Paperclip,
  PaperPlaneTilt,
  PencilSimple,
  SignOut,
  Sparkle,
  Trash,
  Users,
  UserSwitch,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { deleteMentorado, marcarSaidaMentorado, updateMentorado } from "@/lib/actions";
import { convidarAcesso } from "@/lib/actions-convite";
import { avatarPublicUrl } from "@/lib/avatar";
import { FotoField } from "@/components/foto-field";
import {
  CampoDisponibilidade,
  CampoCorRaca,
  CampoEscolaridade,
  CampoGenero,
  CampoInteresses,
  CampoNascimento,
  CampoPrefGenero,
  CampoUf,
  SENTINEL_VAZIO,
} from "@/components/campos-pessoais";
import { FormSurface } from "@/components/form-surface";
import { useEditarPelaLinha } from "@/components/pessoa-dados";
import { WizardPassos, type PassoWizard } from "@/components/ui/etapa";
import { formatWhatsApp, foraDoPrograma } from "@/lib/ciclo";
import { cn, maskWhatsApp } from "@/lib/utils";
import type { Disponibilidade, Mentorado } from "@/lib/types";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { SaidaMentoradoDialog } from "@/components/saida-mentorado-dialog";
import { PromoverMentorDialog } from "@/components/promover-mentor-dialog";
import { DocumentoPessoa } from "@/components/documento-pessoa";
import { AssinaturasPessoa } from "@/components/assinaturas-pessoa";
import { DadosCivisFields } from "@/components/assinatura-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function MentoradoActions({
  mentorado,
  temDupla,
  duplaVivaId,
}: {
  mentorado: Mentorado;
  temDupla: boolean;
  /** Id da dupla ativa/pausada (0077) — quem tem par em andamento não pode
   *  marcar saída direto: o dialog bloqueia e aponta pro rito da dupla. */
  duplaVivaId?: string | null;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [sujo, setSujo] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [saidaOpen, setSaidaOpen] = useState(false);
  const [promoverOpen, setPromoverOpen] = useState(false);
  const [interesses, setInteresses] = useState<string[]>(mentorado.interesses ?? []);
  const [disponibilidade, setDisponibilidade] = useState<Disponibilidade | null>(mentorado.disponibilidade ?? null);
  // cidade/UF da ficha — controlados pro autofill do CEP (modo compacto
  // do DadosCivisFields) alcançar o passo "Onde vive e origem"
  const [cidade, setCidade] = useState(mentorado.cidade ?? "");
  const [uf, setUf] = useState(mentorado.uf ?? "");
  const [pending, start] = useTransition();
  const router = useRouter();
  const primeiroNome = (mentorado.nome_social || mentorado.nome).split(" ")[0];
  // fora do programa (0077): o menu troca "Marcar saída" por "Reativar" —
  // ação reversível, direta com toast (mesmo padrão do Reativar de profile)
  const fora = foraDoPrograma(mentorado);

  function reativar() {
    start(async () => {
      try {
        const res = await marcarSaidaMentorado(mentorado.id, "ativo", null);
        if (res?.error) toast.error(res.error);
        else {
          toast.success(
            `Cadastro de ${primeiroNome} reativado. De volta pra lista principal.`
          );
          router.refresh();
        }
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  // quem abre é o item do menu, por fora: o reset precisa morar aqui, senão
  // uma edição abandonada deixa chips, grade, cidade e UF pra próxima
  function abrirEdicao() {
    setSujo(false);
    setInteresses(mentorado.interesses ?? []);
    setDisponibilidade(mentorado.disponibilidade ?? null);
    setCidade(mentorado.cidade ?? "");
    setUf(mentorado.uf ?? "");
    setEditOpen(true);
  }

  useEditarPelaLinha(mentorado.id, abrirEdicao);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    start(async () => {
      try {
        const res = await updateMentorado(mentorado.id, new FormData(e.currentTarget));
        if (res?.error) toast.error(res.error);
        else {
          toast.success(`Cadastro de ${primeiroNome} atualizado.`);
          if (res?.aviso) toast.warning(res.aviso);
          setSujo(false);
          setEditOpen(false);
          router.refresh();
        }
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  // um passo por SecaoFicha — 7 seções seguidas de scroll viravam parede
  // de campos. Ordem: identidade/contato → operacional → dados pessoais
  // por último (interesses e objetivos fecham o wizard — REALIZA-384).
  // Anamnese é instrumento externo ao programa: o campo de notas saiu da UI.
  const passos: PassoWizard[] = [
    {
      titulo: "Identificação e contato",
      icone: IdentificationCard,
      conteudo: (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="em_nome">Nome completo</Label>
              <Input id="em_nome" name="nome" required autoCapitalize="words" defaultValue={mentorado.nome} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="em_social">Nome social</Label>
              <Input
                id="em_social" name="nome_social" maxLength={150}
                autoCapitalize="words"
                defaultValue={mentorado.nome_social ?? ""}
                placeholder="Nome de uso, se diferente"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="em_whatsapp">WhatsApp</Label>
              <Input
                id="em_whatsapp" name="whatsapp"
                type="tel" inputMode="tel" autoComplete="tel"
                maxLength={15} placeholder="(11) 99999-9999"
                onInput={(e) => { e.currentTarget.value = maskWhatsApp(e.currentTarget.value); }}
                defaultValue={formatWhatsApp(mentorado.whatsapp)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="em_email">E-mail</Label>
              <Input
                id="em_email" name="email" type="email"
                defaultValue={mentorado.email ?? ""}
              />
              {mentorado.profile_id && (
                <p className="text-xs text-muted-foreground">
                  Já entrou na plataforma. Trocar aqui muda o e-mail de
                  acesso.
                </p>
              )}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoNascimento id="em_nasc" defaultValue={mentorado.data_nascimento ?? ""} />
            <CampoGenero defaultValue={mentorado.genero ?? ""} />
          </div>
          <CampoCorRaca defaultValue={mentorado.cor_raca ?? ""} />
        </>
      ),
    },
    {
      titulo: "Onde vive e origem",
      icone: MapPin,
      conteudo: (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="em_cidade">Cidade</Label>
              <Input
                id="em_cidade"
                name="cidade"
                maxLength={100}
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
              />
            </div>
            <CampoUf
              value={uf}
              onChange={(v) => setUf(v === SENTINEL_VAZIO ? "" : v)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="em_ong">ONG de origem</Label>
              <Input id="em_ong" name="ong_origem" defaultValue={mentorado.ong_origem ?? ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="em_origem">Como chegou ao programa</Label>
              <Input
                id="em_origem" name="origem" maxLength={300}
                defaultValue={mentorado.origem ?? ""}
                placeholder="Escola, ONG, indicação…"
              />
            </div>
          </div>
          <CampoEscolaridade defaultValue={mentorado.escolaridade ?? ""} />
        </>
      ),
    },
    {
      titulo: "Disponibilidade semanal",
      icone: Clock,
      conteudo: (
        <CampoDisponibilidade value={disponibilidade} onChange={setDisponibilidade} />
      ),
    },
    {
      titulo: "Documentos do(a) jovem (termo de participação)",
      icone: FileText,
      conteudo: (
        <DadosCivisFields
          prefix="civis_"
          opcional
          compacto
          defaults={mentorado.dados_civis}
          onEndereco={(e) => {
            setCidade(e.cidade);
            setUf(e.uf);
          }}
        />
      ),
    },
    {
      titulo: "Responsável legal (autorização de menor)",
      icone: Users,
      conteudo: (
        <>
          <div className="space-y-2">
            <Label htmlFor="em_parentesco">Parentesco com o(a) jovem</Label>
            <Input
              id="em_parentesco" name="resp_parentesco" maxLength={60}
              autoCapitalize="sentences" placeholder="Mãe, pai, avó, tio…"
              defaultValue={mentorado.responsavel?.parentesco ?? ""}
            />
          </div>
          <DadosCivisFields
            prefix="resp_"
            opcional
            defaults={mentorado.responsavel}
          />
        </>
      ),
    },
    {
      titulo: "Arquivos",
      icone: Paperclip,
      conteudo: (
        <>
          <FotoField
            id="em_foto"
            defaultUrl={mentorado.avatar_path ? avatarPublicUrl(mentorado.avatar_path) : null}
          />
          <DocumentoPessoa
            tipo="mentorado"
            id={mentorado.id}
            documentoPath={mentorado.documento_path}
          />
          <AssinaturasPessoa
            tipo="mentorado"
            id={mentorado.id}
            nome={mentorado.nome_social || mentorado.nome}
            whatsapp={mentorado.whatsapp}
          />
        </>
      ),
    },
    {
      titulo: "Interesses e objetivos",
      icone: Sparkle,
      conteudo: (
        <>
          <CampoInteresses value={interesses} onChange={setInteresses} />
          <div className="space-y-2">
            <Label htmlFor="em_objetivos">Objetivos com a mentoria</Label>
            <Textarea
              id="em_objetivos" name="objetivos" rows={2} maxLength={2000}
              defaultValue={mentorado.objetivos ?? ""}
              placeholder="O que o jovem quer alcançar no programa"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="em_motivacao">Motivação</Label>
            <Textarea
              id="em_motivacao" name="motivacao" rows={2} maxLength={2000}
              defaultValue={mentorado.motivacao ?? ""}
              placeholder="O que motiva a participação"
            />
          </div>
          <CampoPrefGenero defaultValue={mentorado.pref_genero_par ?? ""} />
          <p className="text-xs text-muted-foreground">
            Nascimento, gênero, cor/raça, motivação e preferência de par ficam visíveis só pra coordenação.
          </p>
        </>
      ),
    },
  ];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Ações de "${mentorado.nome_social || mentorado.nome}"`}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "size-11 shrink-0 sm:size-8"
          )}
        >
          <DotsThreeVertical size={18} weight="bold" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={abrirEdicao}>
            <PencilSimple size={16} data-icon="inline-start" aria-hidden />{" "}
            Editar
          </DropdownMenuItem>
          {fora ? (
            <DropdownMenuItem disabled={pending} onClick={reativar}>
              <ArrowCounterClockwise
                size={16}
                data-icon="inline-start"
                aria-hidden
              />{" "}
              Reativar
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => setSaidaOpen(true)}>
              <SignOut size={16} data-icon="inline-start" aria-hidden /> Marcar
              saída…
            </DropdownMenuItem>
          )}
          {/* alumni → mentor (REALIZA-159): só quem concluiu — desistente
              volta pelo Reativar e conclui primeiro */}
          {mentorado.situacao === "concluido" && (
            <DropdownMenuItem onClick={() => setPromoverOpen(true)}>
              <UserSwitch size={16} data-icon="inline-start" aria-hidden />{" "}
              Promover a mentor…
            </DropdownMenuItem>
          )}
          {/* convite de acesso (0180): o link vai pro e-mail do cadastro e
              só vale ~1h — "Reenviar" cobre o token expirado. Sobe até a
              conta vinculada passar pelo onboarding (embed `conta`) */}
          {mentorado.email &&
            !fora &&
            !mentorado.conta?.onboarded_em && (
              <DropdownMenuItem
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    try {
                      const res = await convidarAcesso({
                        tipo: "mentorado",
                        id: mentorado.id,
                      });
                      if ("error" in res) toast.error(res.error);
                      else if ("demo" in res) {
                        toast.success("Modo demo: nada é enviado de verdade.");
                      } else {
                        toast.success(
                          `Convite enviado pra ${res.email}. O link vale ~1 hora. Se não chegar, peça pra conferir o spam.`
                        );
                        router.refresh();
                      }
                    } catch {
                      toast.error("Sem conexão. Tente de novo.");
                    }
                  })
                }
              >
                <PaperPlaneTilt
                  size={16}
                  data-icon="inline-start"
                  aria-hidden
                />{" "}
                {mentorado.profile_id
                  ? "Reenviar convite de acesso"
                  : "Enviar convite de acesso"}
              </DropdownMenuItem>
            )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={temDupla || !!mentorado.profile_id}
            onClick={() => setDelOpen(true)}
          >
            <Trash size={16} data-icon="inline-start" aria-hidden /> Excluir
            cadastro
          </DropdownMenuItem>
          {(temDupla || mentorado.profile_id) && (
            <p className="px-2 pb-1 text-xs leading-snug text-muted-foreground sm:text-[11px]">
              {temDupla
                ? "Tem dupla no histórico, mesmo que encerrada. Marque a saída em vez de excluir."
                : "Já entrou na plataforma. Marque a saída em vez de excluir."}
            </p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <FormSurface
        open={editOpen}
        onOpenChange={(o) => {
          setEditOpen(o);
          setSujo(false);
        }}
        titulo={`Editar ${primeiroNome}`}
        descricao="Dá para salvar em qualquer etapa."
        size="2xl"
        confirmarFechar={sujo && !pending}
      >
        <WizardPassos
          passos={passos}
          pending={pending}
          submitLabel="Salvar"
          saveAnywhere
          onDirtyChange={setSujo}
          onSubmit={submit}
        />
      </FormSurface>

      <SaidaMentoradoDialog
        mentorado={mentorado}
        open={saidaOpen}
        onOpenChange={setSaidaOpen}
        duplaVivaId={duplaVivaId}
      />

      {mentorado.situacao === "concluido" && (
        <PromoverMentorDialog
          mentorado={mentorado}
          open={promoverOpen}
          onOpenChange={setPromoverOpen}
        />
      )}

      <ConfirmDeleteButton
        open={delOpen}
        onOpenChange={setDelOpen}
        titulo={`Excluir ${mentorado.nome_social || mentorado.nome}?`}
        descricao="O cadastro, o currículo e os documentos anexados são apagados. Não dá para desfazer."
        sucesso={`Cadastro de ${mentorado.nome_social || mentorado.nome} excluído.`}
        acao="Excluir cadastro"
        onConfirm={() => deleteMentorado(mentorado.id)}
      />
    </>
  );
}
