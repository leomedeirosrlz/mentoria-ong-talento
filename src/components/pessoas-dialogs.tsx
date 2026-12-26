"use client";

import { useState, useTransition } from "react";
import type { ComponentProps } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Camera,
  Clock,
  DownloadSimple,
  DotsThree,
  FileArrowUp,
  FileText,
  Handshake,
  Heart,
  IdentificationCard,
  MapPin,
  Plus,
  Signature,
  Sparkle,
  UserPlus,
  Users,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { createMentorado, createPessoa } from "@/lib/actions";
import { DadosCivisFields } from "@/components/assinatura-form";
import { FotoField } from "@/components/foto-field";
import { ImportarCsvDialog } from "@/components/importar-csv-dialog";
import { EnviarTermosDialog } from "@/components/enviar-termos-dialog";
import {
  CampoConsentimento,
  CampoDisponibilidade,
  CampoEscolaridade,
  CampoGenero,
  CampoInteresses,
  CampoNascimento,
  CampoPrefGenero,
  CampoUf,
  SENTINEL_VAZIO,
} from "@/components/campos-pessoais";
import { FormSurface } from "@/components/form-surface";
import { WizardPassos, type PassoWizard } from "@/components/ui/etapa";
import type { Disponibilidade } from "@/lib/types";
import { maskWhatsApp } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

// labels dos papéis — registradas no Select pra o trigger fechado não mostrar
// o valor cru do enum ("mentor_dpp")
const PAPEL_LABEL: Record<string, string> = {
  mentor_dpp: "Mentor DPP",
  mentor_especialista: "Mentor especialista",
  mentor_hibrido: "Mentor DPP + especialista",
  supervisor: "Auxiliar executivo",
  coordenacao: "Coordenação",
};

function useSubmit(
  action: (fd: FormData) => Promise<{ error?: string; ok?: boolean; aviso?: string }>,
  okMsg: (nome: string) => string,
  close: () => void
) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nome = String(fd.get("nome") ?? "").trim().split(" ")[0];
    start(async () => {
      try {
        const res = await action(fd);
        if (res?.error) toast.error(res.error);
        else {
          toast.success(okMsg(nome));
          // cadastro salvo mas a foto não subiu → aviso separado, não erro
          if (res?.aviso) toast.warning(res.aviso);
          close();
          router.refresh();
        }
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  };
  return { submit, pending };
}

/** "Mais ações" do header de /pessoas — importação, disparo de termos e
 *  backups ficam recolhidos pra criação (Nova pessoa / Novo mentorado) ser
 *  a primária visível. Os exports são <a> de verdade dentro do menu (href
 *  real, download direto). */
export function PessoasMaisAcoes({
  termos,
}: {
  /** props do EnviarTermosDialog — mora aqui porque a emissão em lote cedeu
   *  lugar ao cadastro (onboarding cobre a assinatura no dia a dia) */
  termos: Omit<ComponentProps<typeof EnviarTermosDialog>, "open" | "onOpenChange">;
}) {
  const [importarOpen, setImportarOpen] = useState(false);
  const [termosOpen, setTermosOpen] = useState(false);
  const [mentoradoOpen, setMentoradoOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="sm" variant="outline">
              <DotsThree size={16} weight="bold" /> Mais ações
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={() => setMentoradoOpen(true)}>
            <Plus /> Novo mentorado
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setImportarOpen(true)}>
            <FileArrowUp /> Importar CSV
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setTermosOpen(true)}>
            <Signature /> Enviar termos
          </DropdownMenuItem>
          <DropdownMenuItem render={<a href="/api/export?tipo=pessoas" />}>
            <DownloadSimple /> Exportar CSV
          </DropdownMenuItem>
          <DropdownMenuItem
            render={<a href="/api/export?tipo=assinaturas" />}
            title="Planilha das assinaturas: status, evidências e link do PDF. Aceita ?status= e ?documento= na URL"
          >
            <DownloadSimple /> Exportar assinaturas (CSV)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NovoMentoradoDialog open={mentoradoOpen} onOpenChange={setMentoradoOpen} />
      <ImportarCsvDialog open={importarOpen} onOpenChange={setImportarOpen} />
      <EnviarTermosDialog
        {...termos}
        open={termosOpen}
        onOpenChange={setTermosOpen}
      />
    </>
  );
}

export function NovaPessoaDialog() {
  const [open, setOpen] = useState(false);
  const [sujo, setSujo] = useState(false);
  const [role, setRole] = useState("mentor_dpp");
  const [interesses, setInteresses] = useState<string[]>([]);
  const [disponibilidade, setDisponibilidade] = useState<Disponibilidade | null>(null);
  // cidade/UF da ficha — controlados pro autofill do CEP (modo compacto
  // do DadosCivisFields) alcançar o passo "Localização e perfil"
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const { submit, pending } = useSubmit(createPessoa, (n) => `Cadastro de ${n} salvo.`, () => {
    setSujo(false);
    setOpen(false);
  });
  const ehMentor = role === "mentor_dpp" || role === "mentor_especialista" || role === "mentor_hibrido";
  const hibrido = role === "mentor_hibrido";
  // um passo por SecaoFicha — a parede de campos virava um scroll só; a
  // "Ficha de mentor" entra/sai com o papel escolhido no passo 1. Ordem:
  // identidade/contato → operacional/papel → dados pessoais por último
  // (localização e interesses fecham o wizard — REALIZA-384)
  const passos: PassoWizard[] = [
    {
      titulo: "Identificação",
      icone: IdentificationCard,
      conteudo: (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="nome">Nome completo</Label>
              <Input id="nome" name="nome" required autoComplete="off" autoCapitalize="words" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="n_social">Nome social</Label>
              <Input id="n_social" name="nome_social" maxLength={150} autoCapitalize="words" placeholder="Nome de uso, se diferente" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" name="email" type="email" required autoComplete="email" autoCapitalize="none" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="whatsapp">WhatsApp</Label>
              <Input
                id="whatsapp" name="whatsapp" type="tel" inputMode="tel"
                autoComplete="tel" maxLength={15} placeholder="(11) 99999-9999"
                onInput={(e) => { e.currentTarget.value = maskWhatsApp(e.currentTarget.value); }}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoNascimento id="n_nasc" />
            <CampoGenero />
            <div className="space-y-2">
              <Label id="papel-label">Papel</Label>
              <Select
                name="role"
                required
                value={role}
                items={PAPEL_LABEL}
                onValueChange={(v) => setRole(v ?? "mentor_dpp")}
              >
                <SelectTrigger id="papel-select" aria-labelledby="papel-label papel-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PAPEL_LABEL).map(([v, l]) => (
                    <SelectItem key={v} value={v}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </>
      ),
    },
    {
      titulo: "Trabalho e origem",
      icone: Briefcase,
      conteudo: (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="n_cargo">Cargo</Label>
              <Input id="n_cargo" name="cargo" maxLength={120} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="n_empresa">Empresa</Label>
              <Input id="n_empresa" name="empresa" maxLength={150} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="n_origem">Como chegou ao programa</Label>
            <Input id="n_origem" name="origem" maxLength={300} placeholder="Indicação, ONG parceira, rede social…" />
          </div>
        </>
      ),
    },
    {
      titulo: ehMentor ? "Motivação e preferência" : "Motivação",
      icone: Heart,
      conteudo: (
        <>
          <div className="space-y-2">
            <Label htmlFor="n_motivacao">Motivação</Label>
            <Textarea id="n_motivacao" name="motivacao" rows={2} maxLength={2000} placeholder="O que traz a pessoa ao programa" />
          </div>
          {/* preferência de par só existe pra quem vai ser pareado
              (REALIZA-231) — coordenação/supervisão não têm par */}
          {ehMentor && <CampoPrefGenero />}
        </>
      ),
    },
    ...(ehMentor
      ? [{
          titulo: "Ficha de mentor",
          icone: Handshake,
          conteudo: (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {hibrido ? (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="n_cap">Capacidade (duplas DPP)</Label>
                      <Input id="n_cap" name="capacidade" type="number" min={1} max={10} defaultValue={1} required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="n_cap_esp">Capacidade (trilhas de especialista)</Label>
                      <Input id="n_cap_esp" name="capacidade_esp" type="number" min={1} max={10} defaultValue={1} required />
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="n_cap">
                      {role === "mentor_especialista"
                        ? "Capacidade (trilhas de especialista)"
                        : "Capacidade (duplas DPP)"}
                    </Label>
                    <Input id="n_cap" name="capacidade" type="number" min={1} max={10} defaultValue={1} required />
                  </div>
                )}
              </div>
              <CampoDisponibilidade value={disponibilidade} onChange={setDisponibilidade} />
              <div className="space-y-2">
                <Label htmlFor="n_exp">Experiência prévia como mentor</Label>
                <Textarea id="n_exp" name="experiencia_previa" rows={2} maxLength={2000} placeholder="Mentorias anteriores, mediação, ensino…" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="n_form">Formação e certificações externas</Label>
                <Textarea id="n_form" name="formacao_externa" rows={2} maxLength={2000} placeholder="Cursos e certificações relevantes" />
              </div>
            </>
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
            onEndereco={(e) => {
              setCidade(e.cidade);
              setUf(e.uf);
            }}
          />
          <p className="text-xs text-muted-foreground">
            RG, CPF e endereço preenchem o termo de adesão automaticamente: a pessoa só confere e assina.
          </p>
        </>
      ),
    },
    {
      titulo: "Foto e consentimento",
      icone: Camera,
      conteudo: (
        <>
          <FotoField id="foto" />
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            {/* voluntário é o caso comum (mentores/equipe) — não-voluntário
                é a exceção que a coord desmarca; desmarcado pula o termo */}
            <Checkbox name="voluntario" defaultChecked />
            É voluntário(a)
          </label>
          <CampoConsentimento />
          <p className="text-xs text-muted-foreground">
            O papel define o que a pessoa vê e pode ser alterado depois na lista.
            Nascimento, gênero, cor/raça, motivação e preferência de par ficam visíveis só pra coordenação.
          </p>
        </>
      ),
    },
    // dados pessoais por último — o que é dela fecha o cadastro
    {
      titulo: "Localização e perfil",
      icone: MapPin,
      conteudo: (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="n_cidade">Cidade</Label>
              <Input
                id="n_cidade"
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
          <CampoInteresses value={interesses} onChange={setInteresses} />
        </>
      ),
    },
  ];

  return (
    <FormSurface
      open={open}
      // os controlados (chips/grade/papel) sobrevivem ao fechar — reabrir
      // mostraria o cadastro anterior; reseta sempre que a superfície abre
      onOpenChange={(o) => {
        setOpen(o);
        setSujo(false);
        if (o) {
          setRole("mentor_dpp");
          setInteresses([]);
          setDisponibilidade(null);
          setCidade("");
          setUf("");
        }
      }}
      trigger={<Button size="sm"><UserPlus size={16} /> Nova pessoa</Button>}
      titulo="Cadastrar pessoa"
      descricao="A pessoa entra com o e-mail, por link de acesso."
      size="2xl"
      confirmarFechar={sujo && !pending}
    >
      <WizardPassos
        passos={passos}
        pending={pending}
        submitLabel="Cadastrar"
        saveAnywhere
        onDirtyChange={setSujo}
        onSubmit={submit}
      />
    </FormSurface>
  );
}

/** Sem props, traz o próprio botão; com `open`, quem chama abre (menu). */
export function NovoMentoradoDialog({
  open: aberto,
  onOpenChange,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  const [openInterno, setOpenInterno] = useState(false);
  const controlado = aberto !== undefined;
  const open = controlado ? aberto : openInterno;
  const setOpen = (o: boolean) => (controlado ? onOpenChange?.(o) : setOpenInterno(o));
  const [sujo, setSujo] = useState(false);
  const [interesses, setInteresses] = useState<string[]>([]);
  const [disponibilidade, setDisponibilidade] = useState<Disponibilidade | null>(null);
  // cidade/UF da ficha — controlados pro autofill do CEP (modo compacto
  // do DadosCivisFields) alcançar o passo "Onde vive e origem"
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const { submit, pending } = useSubmit(createMentorado, (n) => `Cadastro de ${n} salvo.`, () => {
    setSujo(false);
    setOpen(false);
  });

  // um passo por SecaoFicha — o form tinha 9 seções seguidas de scroll.
  // Ordem: identidade/contato → operacional → dados pessoais por último
  // (interesses e objetivos fecham o wizard — REALIZA-384). Anamnese é
  // instrumento externo ao programa: o campo de notas saiu da UI.
  const passos: PassoWizard[] = [
    {
      titulo: "Identificação",
      icone: IdentificationCard,
      conteudo: (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="m_nome">Nome completo</Label>
              <Input id="m_nome" name="nome" required autoComplete="off" autoCapitalize="words" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="m_social">Nome social</Label>
              <Input id="m_social" name="nome_social" maxLength={150} autoCapitalize="words" placeholder="Nome de uso, se diferente" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="m_whatsapp">WhatsApp</Label>
              <Input
                id="m_whatsapp" name="whatsapp" type="tel" inputMode="tel"
                autoComplete="tel" maxLength={15} placeholder="(11) 99999-9999"
                onInput={(e) => { e.currentTarget.value = maskWhatsApp(e.currentTarget.value); }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="m_email">E-mail (opcional)</Label>
              <Input id="m_email" name="email" type="email" autoComplete="email" autoCapitalize="none" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoNascimento id="m_nasc" />
            <CampoGenero />
          </div>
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
              <Label htmlFor="m_cidade">Cidade</Label>
              <Input
                id="m_cidade"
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
              <Label htmlFor="m_ong">ONG de origem</Label>
              <Input id="m_ong" name="ong_origem" placeholder="Juventude Solidária" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="m_origem">Como chegou ao programa</Label>
              <Input id="m_origem" name="origem" maxLength={300} placeholder="Escola, ONG, indicação…" />
            </div>
          </div>
          <CampoEscolaridade />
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
      titulo: "Documentos e foto",
      icone: FileText,
      conteudo: (
        <>
          <DadosCivisFields
            prefix="civis_"
            opcional
            compacto
            onEndereco={(e) => {
              setCidade(e.cidade);
              setUf(e.uf);
            }}
          />
          <p className="text-xs text-muted-foreground">
            Preenchem o termo de participação: o(a) jovem assina por link, sem precisar de conta.
          </p>
          <FotoField id="m_foto" />
        </>
      ),
    },
    {
      titulo: "Responsável legal (autorização de menor)",
      icone: Users,
      conteudo: (
        <>
          <div className="space-y-2">
            <Label htmlFor="m_parentesco">Parentesco com o(a) jovem</Label>
            <Input id="m_parentesco" name="resp_parentesco" maxLength={60} autoCapitalize="sentences" placeholder="Mãe, pai, avó, tio…" />
          </div>
          <DadosCivisFields prefix="resp_" opcional />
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
            <Label htmlFor="m_objetivos">Objetivos com a mentoria</Label>
            <Textarea id="m_objetivos" name="objetivos" rows={2} maxLength={2000} placeholder="O que o jovem quer alcançar no programa" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="m_motivacao">Motivação</Label>
            <Textarea id="m_motivacao" name="motivacao" rows={2} maxLength={2000} placeholder="O que motiva a participação" />
          </div>
          <CampoPrefGenero />
          <p className="text-xs text-muted-foreground">
            Nascimento, gênero, cor/raça, motivação e preferência de par ficam visíveis só pra coordenação.
          </p>
        </>
      ),
    },
  ];

  return (
    <FormSurface
      open={open}
      // mesma razão do NovaPessoaDialog: as chips de interesses são
      // controladas e não podem vazar pro próximo cadastro
      onOpenChange={(o) => {
        setOpen(o);
        setSujo(false);
        if (!o) {
          setInteresses([]);
          setDisponibilidade(null);
          setCidade("");
          setUf("");
        }
      }}
      trigger={controlado ? undefined : <Button size="sm" variant="outline"><Plus size={16} /> Novo mentorado</Button>}
      titulo="Cadastrar mentorado"
      size="2xl"
      confirmarFechar={sujo && !pending}
    >
      <WizardPassos
        passos={passos}
        pending={pending}
        submitLabel="Cadastrar"
        saveAnywhere
        onDirtyChange={setSujo}
        onSubmit={submit}
      />
    </FormSurface>
  );
}
