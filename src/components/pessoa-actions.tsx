"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DotsThreeVertical,
  FileText,
  Handshake,
  IdentificationCard,
  Paperclip,
  PaperPlaneTilt,
  PencilSimple,
  Prohibit,
  Trash,
  User,
  UserSwitch,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { deletePessoa, setPessoaAtivo, updatePessoa } from "@/lib/actions";
import { convidarAcesso } from "@/lib/actions-convite";
import { createClient } from "@/lib/supabase/client";
import { EscopoAuxiliarDialog } from "@/components/escopo-auxiliar-dialog";
import { RoleSelect } from "@/components/role-select";
import { avatarPublicUrl } from "@/lib/avatar";
import { FotoField } from "@/components/foto-field";
import {
  CampoConsentimento,
  CampoDisponibilidade,
  CampoCorRaca,
  CampoGenero,
  CampoNascimento,
  CampoPrefGenero,
  CampoUf,
  SENTINEL_VAZIO,
} from "@/components/campos-pessoais";
import { FormSurface } from "@/components/form-surface";
import { useEditarPelaLinha } from "@/components/pessoa-dados";
import { WizardPassos, type PassoWizard } from "@/components/ui/etapa";
import { formatWhatsApp } from "@/lib/ciclo";
import { cn, maskWhatsApp } from "@/lib/utils";
import { temPapel } from "@/lib/types";
import type { Disponibilidade, Profile } from "@/lib/types";
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { DocumentoPessoa } from "@/components/documento-pessoa";
import { AssinaturasPessoa } from "@/components/assinaturas-pessoa";
import { DadosCivisFields } from "@/components/assinatura-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// subset do mentor_profile que a coordenação edita — a parte operacional
// da ficha de matching da 0034 (disponibilidade/áreas) e os dois pools de
// capacidade da 0073 (o híbrido edita os dois, um por trilha — WP6b). Os
// textos autodeclarados (experiência prévia, formação externa) ficam fora:
// são da pessoa, ela edita no próprio perfil
type MentorProfile = {
  capacidade: number;
  capacidade_especialista: number | null;
  areas: string[];
  termo_ok: boolean;
  formacao_ok: boolean;
  disponibilidade: Disponibilidade | null;
} | null;

export function PessoaActions({
  pessoa,
  podeExcluir,
}: {
  pessoa: Profile;
  podeExcluir: boolean;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [sujo, setSujo] = useState(false);
  const [papelOpen, setPapelOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  // escopo do auxiliar (REALIZA-32) — "só as duplas dele" × "toda a turma"
  const [escopoOpen, setEscopoOpen] = useState(false);
  // desativar com duplas em andamento pede confirmação — o server devolve a
  // contagem num primeiro chamado e esse dialog conclui com forcar=true
  const [duplasEmCurso, setDuplasEmCurso] = useState(0);
  const [mp, setMp] = useState<MentorProfile | undefined>(undefined);
  const [disponibilidade, setDisponibilidade] = useState<Disponibilidade | null>(null);
  // cidade/UF da ficha — controlados pro autofill do CEP (modo compacto
  // do DadosCivisFields) alcançar o passo "Dados pessoais"; o reset na
  // abertura re-lê o valor fresco da pessoa
  const [cidade, setCidade] = useState(pessoa.cidade ?? "");
  const [uf, setUf] = useState(pessoa.uf ?? "");
  const [pending, start] = useTransition();
  const router = useRouter();
  const ehDpp = temPapel(pessoa, "mentor_dpp");
  const ehEsp = temPapel(pessoa, "mentor_especialista");
  const ehAuxiliar = temPapel(pessoa, "supervisor");
  const ehMentor = ehDpp || ehEsp;
  const hibrido = ehDpp && ehEsp;
  const primeiroNome = (pessoa.nome_social || pessoa.nome).split(" ")[0];

  useEffect(() => {
    if (!editOpen || !ehMentor) return;
    createClient()
      .from("mentor_profiles")
      .select("capacidade, capacidade_especialista, areas, termo_ok, formacao_ok, disponibilidade")
      .eq("profile_id", pessoa.id)
      .maybeSingle()
      .then(({ data, error }) => {
        // falha na leitura mantém a seção escondida — defaults renderizados
        // aqui sobrescreveriam os valores reais no save
        if (error) {
          toast.error("Não foi possível carregar os dados do mentor.");
          return;
        }
        setMp(data);
        setDisponibilidade(data?.disponibilidade ?? null);
      });
  }, [editOpen, ehMentor, pessoa.id]);

  // quem abre é o item do menu, por fora: o reset precisa morar aqui, senão
  // uma edição abandonada deixa grade, cidade e UF pra próxima
  function abrirEdicao() {
    setSujo(false);
    setMp(undefined);
    setDisponibilidade(null);
    setCidade(pessoa.cidade ?? "");
    setUf(pessoa.uf ?? "");
    setEditOpen(true);
  }

  useEditarPelaLinha(pessoa.id, abrirEdicao);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    start(async () => {
      try {
        const res = await updatePessoa(pessoa.id, new FormData(e.currentTarget));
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

  // um passo por tema — o scroll de seções virava parede de campos; a
  // "Ficha de mentor" entra quando o mentor_profiles carrega (salvar
  // antes disso não zera nada: a action só toca o que veio no FormData).
  // Ordem: identidade/contato → operacional/papel → dados pessoais por
  // último (REALIZA-384)
  const passos: PassoWizard[] = [
    {
      titulo: "Identificação e contato",
      icone: IdentificationCard,
      conteudo: (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="e_nome">Nome completo</Label>
              <Input id="e_nome" name="nome" required autoCapitalize="words" defaultValue={pessoa.nome} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e_social">Nome social</Label>
              <Input
                id="e_social" name="nome_social" maxLength={150}
                autoCapitalize="words"
                defaultValue={pessoa.nome_social ?? ""}
                placeholder="Nome de uso, se diferente"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="e_whatsapp">WhatsApp</Label>
              <Input
                id="e_whatsapp" name="whatsapp"
                type="tel" inputMode="tel" autoComplete="tel"
                maxLength={15} placeholder="(11) 99999-9999"
                onInput={(e) => { e.currentTarget.value = maskWhatsApp(e.currentTarget.value); }}
                defaultValue={formatWhatsApp(pessoa.whatsapp)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="e_email">E-mail</Label>
              <Input
                id="e_email"
                name="email"
                type="email"
                defaultValue={pessoa.email}
              />
            </div>
          </div>
          {pessoa.user_id && (
            <p className="text-xs text-muted-foreground -mt-2">
              Trocar o e-mail muda o endereço de acesso da pessoa; a senha que
              ela já tem continua valendo.
            </p>
          )}
        </>
      ),
    },
    ...(ehMentor && mp !== undefined
      ? [{
          titulo: "Ficha de mentor",
          icone: Handshake,
          conteudo: (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {hibrido ? (
                  // duas pools independentes (WP6b): uma por trilha servida
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="e_cap">Capacidade (duplas DPP)</Label>
                      <Input
                        id="e_cap" name="capacidade" type="number" min={1} max={10}
                        required
                        defaultValue={mp?.capacidade ?? 1}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="e_cap_esp">Capacidade (trilhas de especialista)</Label>
                      <Input
                        id="e_cap_esp" name="capacidade_esp" type="number" min={1} max={10}
                        required
                        defaultValue={mp?.capacidade_especialista ?? 1}
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="e_cap">
                      {ehEsp
                        ? "Capacidade (trilhas de especialista)"
                        : "Capacidade (duplas DPP)"}
                    </Label>
                    <Input
                      id="e_cap" name="capacidade" type="number" min={1} max={10}
                      required
                      defaultValue={
                        (ehEsp ? mp?.capacidade_especialista : mp?.capacidade) ?? 1
                      }
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="e_areas">Áreas (separadas por vírgula)</Label>
                  <Input
                    id="e_areas" name="areas"
                    defaultValue={(mp?.areas ?? []).join(", ")}
                    placeholder="tecnologia, finanças"
                  />
                </div>
              </div>
              {/* preferência de par é campo de profiles (0034), não do
                  mentor_profile — mas é dado de pareamento, então vive
                  aqui junto da capacidade/disponibilidade */}
              <CampoPrefGenero defaultValue={pessoa.pref_genero_par ?? ""} />
              <CampoDisponibilidade value={disponibilidade} onChange={setDisponibilidade} />
              <div className="flex flex-wrap gap-x-6 gap-y-3">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox name="termo_ok" defaultChecked={mp?.termo_ok} />
                  Termo assinado
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox name="formacao_ok" defaultChecked={mp?.formacao_ok} />
                  Formação concluída
                </label>
              </div>
            </div>
          ),
        }]
      : []),
    {
      titulo: "Documentos (termo de adesão)",
      icone: FileText,
      conteudo: (
        <>
          <DadosCivisFields
            prefix="civis_"
            opcional
            compacto
            defaults={pessoa.dados_civis}
            onEndereco={(e) => {
              setCidade(e.cidade);
              setUf(e.uf);
            }}
          />
          <p className="text-xs text-muted-foreground">
            Preenchem o termo de adesão automaticamente: a pessoa só confere e assina.
          </p>
        </>
      ),
    },
    {
      titulo: "Arquivos e consentimento",
      icone: Paperclip,
      conteudo: (
        <>
          <FotoField
            id="e_foto"
            defaultUrl={pessoa.avatar_path ? avatarPublicUrl(pessoa.avatar_path) : null}
          />
          {/* o termo legado só existe pra voluntário — não-voluntário não
              tem documento oficial a anexar (o flag vem logo abaixo) */}
          {pessoa.voluntario !== false && (
            <DocumentoPessoa
              tipo="profile"
              id={pessoa.id}
              documentoPath={pessoa.documento_path}
            />
          )}
          <AssinaturasPessoa
            tipo="profile"
            id={pessoa.id}
            nome={pessoa.nome_social || pessoa.nome}
            whatsapp={pessoa.whatsapp}
            voluntario={pessoa.voluntario}
          />
          {pessoa.role !== "mentorado" && (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              {/* checkbox desmarcado não posta — a sentinela diz que o campo
                  estava na tela, senão a desmarcação nunca chega ao banco */}
              <input type="hidden" name="decl_voluntario" value="1" />
              <Checkbox
                name="voluntario"
                defaultChecked={pessoa.voluntario !== false}
              />
              É voluntário(a)
            </label>
          )}
          <CampoConsentimento carimbadoEm={pessoa.consent_lgpd_em} />
        </>
      ),
    },
    {
      // dados pessoais por último — a coordenação abre o cadastro pelo que
      // usa no dia a dia (nome, zap, e-mail) e só desce pro resto quando
      // precisa. Os campos autodeclarados (interesses, motivação,
      // cargo/empresa, origem, apresentação) saíram da edição da
      // coordenação: são da pessoa — ela preenche no onboarding/perfil e
      // a ficha (/pessoas/[id]) segue exibindo tudo pra leitura
      titulo: "Dados pessoais",
      icone: User,
      conteudo: (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoNascimento id="e_nasc" defaultValue={pessoa.data_nascimento ?? ""} />
            <CampoGenero defaultValue={pessoa.genero ?? ""} />
          </div>
          <CampoCorRaca defaultValue={pessoa.cor_raca ?? ""} />
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="e_cidade">Cidade</Label>
              <Input
                id="e_cidade"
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
        </>
      ),
    },
  ];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Ações de "${pessoa.nome_social || pessoa.nome}"`}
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
          {/* papel era um select inline na linha — ação rara (não é do dia
              a dia): vive no menu e abre o dialog com o select dentro,
              mantendo as confirmações de coordenação e escopo auxiliar */}
          <DropdownMenuItem onClick={() => setPapelOpen(true)}>
            <UserSwitch size={16} data-icon="inline-start" aria-hidden />{" "}
            Alterar papel
          </DropdownMenuItem>
          {/* convite de acesso (0180): só com papel (é o que libera a
              conta) e só até o onboarding — "Reenviar" cobre o link de 1h
              expirado depois do 1º envio */}
          {pessoa.ativo && pessoa.role != null && !pessoa.onboarded_em && (
            <DropdownMenuItem
              disabled={pending}
              onClick={() =>
                start(async () => {
                  try {
                    const res = await convidarAcesso({
                      tipo: "profile",
                      id: pessoa.id,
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
              <PaperPlaneTilt size={16} data-icon="inline-start" aria-hidden />{" "}
              {pessoa.user_id
                ? "Reenviar convite de acesso"
                : "Enviar convite de acesso"}
            </DropdownMenuItem>
          )}
          {ehAuxiliar && (
            <DropdownMenuItem onClick={() => setEscopoOpen(true)}>
              <PencilSimple size={16} data-icon="inline-start" aria-hidden />{" "}
              Escopo do auxiliar
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            disabled={pending}
            onClick={() =>
              start(async () => {
                try {
                  const res = await setPessoaAtivo(pessoa.id, !pessoa.ativo);
                  if (res?.error) toast.error(res.error);
                  else if (res?.pendente) setDuplasEmCurso(res.pendente);
                  else {
                    toast.success(
                      pessoa.ativo
                        ? `Cadastro de ${primeiroNome} desativado. Acesso cortado na hora.`
                        : `Cadastro de ${primeiroNome} reativado. Acesso liberado na hora.`
                    );
                    router.refresh();
                  }
                } catch {
                  toast.error("Sem conexão. Tente de novo.");
                }
              })
            }
          >
            <Prohibit size={16} data-icon="inline-start" aria-hidden />{" "}
            {pessoa.ativo ? "Desativar acesso" : "Reativar acesso"}
          </DropdownMenuItem>
          {/* efeito declarado antes do clique — ação reversível mas de alto impacto */}
          {pessoa.ativo && (
            <p className="px-2 pb-1 text-xs leading-snug text-muted-foreground sm:text-[11px]">
              Vale na hora. Dá para reativar.
            </p>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={!podeExcluir}
            onClick={() => setDelOpen(true)}
          >
            <Trash size={16} data-icon="inline-start" aria-hidden /> Excluir
            cadastro
          </DropdownMenuItem>
          {!podeExcluir && (
            <p className="px-2 pb-1 text-xs leading-snug text-muted-foreground sm:text-[11px]">
              {pessoa.user_id
                ? "Já entrou na plataforma. Desative em vez de excluir."
                : "Tem dupla vinculada. Desative em vez de excluir."}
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

      <Dialog open={papelOpen} onOpenChange={setPapelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar papel de {primeiroNome}</DialogTitle>
            <DialogDescription>
              O papel define o que a pessoa vê. Nada muda antes de confirmar.
            </DialogDescription>
          </DialogHeader>
          <RoleSelect
            profileId={pessoa.id}
            role={pessoa.role}
            papeis={pessoa.papeis}
            nome={pessoa.nome_social || pessoa.nome}
          />
        </DialogContent>
      </Dialog>

      <EscopoAuxiliarDialog
        profileId={pessoa.id}
        nome={pessoa.nome_social || pessoa.nome}
        open={escopoOpen}
        onOpenChange={setEscopoOpen}
      />

      <ConfirmDeleteButton
        open={delOpen}
        onOpenChange={setDelOpen}
        titulo={`Excluir ${pessoa.nome_social || pessoa.nome}?`}
        descricao="O cadastro e os documentos anexados são apagados. Não dá para desfazer."
        sucesso={`Cadastro de ${pessoa.nome_social || pessoa.nome} excluído.`}
        acao="Excluir cadastro"
        onConfirm={() => deletePessoa(pessoa.id)}
      />

      {/* confirmação de impacto — desativar mentor/supervisor com duplas em
          andamento deixa elas sem responsável até a coordenação remanejar */}
      <ConfirmDeleteButton
        open={duplasEmCurso > 0}
        onOpenChange={(o) => !o && setDuplasEmCurso(0)}
        titulo={`Desativar ${pessoa.nome_social || pessoa.nome}?`}
        descricao={`${primeiroNome} está em ${duplasEmCurso} ${duplasEmCurso === 1 ? "dupla" : "duplas"} em andamento. O acesso é cortado e a dupla fica sem responsável até o remanejo. O histórico fica e dá para reativar.`}
        sucesso={`Cadastro de ${primeiroNome} desativado.`}
        acao="Desativar acesso"
        onConfirm={async () => {
          const res = await setPessoaAtivo(pessoa.id, false, true);
          if (!res.error) router.refresh();
          return res;
        }}
      />
    </>
  );
}
