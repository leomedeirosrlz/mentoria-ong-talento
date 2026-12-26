"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  Camera,
  CaretDown,
  FileArrowDown,
  PencilSimple,
  Signature,
} from "@phosphor-icons/react";
import { createClient, createOtpClient } from "@/lib/supabase/client";
import { emailValido, normEmail } from "@/lib/importar";
import { DEMO_MSG, demoAtivoClient } from "@/lib/demo/shared";
import { setAvatarPath, updateMeuPerfil } from "@/lib/actions";
import { avisarSenhaAlterada, trocarEmail } from "@/lib/actions-conta";
import {
  avatarPublicUrl,
  AVATAR_ACCEPT,
  AVATAR_MAX_BYTES,
  avisoImagemGrande,
} from "@/lib/avatar";
import { Avatar } from "@/components/avatar";
import { PessoaBanner } from "@/components/pessoa-banner";
import { SignOutButton } from "@/components/signout-button";
import { TagInput } from "@/components/tag-input";
import { TemaToggle } from "@/components/tema-toggle";
import { ConectarIa } from "@/components/conectar-ia";
import type { Tema } from "@/lib/tema";
import {
  CampoConsentimento,
  CampoDisponibilidade,
  CampoGenero,
  CampoInteresses,
  CampoNascimento,
  CampoPrefGenero,
  CampoUf,
  SecaoFicha,
} from "@/components/campos-pessoais";
import { FormSurface } from "@/components/form-surface";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AREAS_SUGESTOES,
  disponibilidadeTexto,
  disponibilidadeVazia,
  formatDate,
  formatMesAno,
  formatWhatsApp,
  GENERO_LABELS,
  idade,
  linkSeguro,
  papelLabel,
  PREF_GENERO_LABELS,
} from "@/lib/ciclo";
import { cn, maskWhatsApp, sessaoFresca } from "@/lib/utils";
import { temPapel } from "@/lib/types";
import { PAPEIS_MCP } from "@/lib/ia/mcp-papeis";
import type {
  Assinatura,
  Disponibilidade,
  Endereco,
  MentorProfile,
  Profile,
} from "@/lib/types";
import Link from "next/link";
import { novoUuid } from "@/lib/uuid";
import { enderecoCivilCompleto } from "@/lib/endereco-civil";

/** Chip "pendente" nas linhas do preview — a contagem do summary é a soma
 *  destes badges (completude se lê nos dados, não no modo). */
export function BadgePendente() {
  return (
    <Badge
      variant="outline"
      className="mt-0.5 shrink-0 border-[var(--warn)]/60 font-normal text-[var(--warn-text)]"
    >
      pendente
    </Badge>
  );
}

/** Linha "rótulo · valor" do preview — o mesmo padrão da ficha em
 *  /pessoas/[id]. No mobile o rótulo empilha sobre o valor (o dt fixo de
 *  128px esmagava a linha em telas estreitas); a partir de sm volta a ser
 *  coluna lateral. `empilhado` trava o modo vertical: é o caso do card de
 *  cadastro, que mora num rail de ~290px e ainda divide em 2 colunas — lá
 *  a coluna lateral nunca cabe. Só entra em <dl>. */
export function Linha({
  rotulo,
  valor,
  pendente,
  className,
  empilhado = false,
}: {
  rotulo: string;
  valor: React.ReactNode;
  pendente?: boolean;
  className?: string;
  /** rótulo sempre sobre o valor — pra <dl> dentro de containers estreitos */
  empilhado?: boolean;
}) {
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-0.5 text-sm",
          !empilhado && "sm:flex-row sm:gap-2"
        )}
      >
        <dt
          className={cn(
            "min-w-0 [overflow-wrap:anywhere] text-muted-foreground",
            !empilhado && "sm:w-32 sm:shrink-0"
          )}
        >
          {rotulo}
        </dt>
        <dd className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
          {valor}
        </dd>
      </div>
      {pendente && <BadgePendente />}
    </div>
  );
}

/** Tags estilo TagInput no modo leitura — mesmas pílulas, sem o gesto. */
export function ChipsTags({ itens }: { itens: string[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {itens.map((i) => (
        <Badge key={i} variant="secondary" className="font-normal">
          {i}
        </Badge>
      ))}
    </span>
  );
}

/** Leitura de um campo do cadastro no preview — texto já formatado ou
 *  chips; vazio cai no "—" (o chip pendente vem de `pendente`). */
type ValorSpec = {
  rotulo: string;
  texto?: string | null;
  chips?: string[];
};

/** Vazio em tom secundário: não se confunde com um dado preenchido. */
function NaoInformado({ children = "Não informado" }: { children?: string }) {
  return <span className="text-muted-foreground">{children}</span>;
}

export function Valor({ campo, pendente }: { campo: ValorSpec; pendente?: boolean }) {
  return (
    <Linha
      rotulo={campo.rotulo}
      pendente={pendente}
      // célula de ~140px no grid do rail — a coluna lateral nunca cabe
      empilhado
      valor={
        campo.chips?.length ? (
          <ChipsTags itens={campo.chips} />
        ) : (
          campo.texto?.trim() || <NaoInformado />
        )
      }
    />
  );
}

/** Um campo do cadastro em duas leituras: `valor` alimenta a <dl> do
 *  preview (sempre visível) e `node` é o input que aparece no Dialog de
 *  edição da seção. `ok` marca pendência no preview e na conta do summary. */
type CampoCadastroSpec = {
  key: string;
  ok: boolean;
  wide?: boolean;
  valor: ValorSpec;
  node: React.ReactNode;
};

/** "Editar" de seção — editar é por card, nunca um modo global. O texto fica
 *  visível (ícone sozinho não diz nada pra quem usa pouco o celular) e o
 *  aria-label nomeia a seção que o Dialog vai abrir. O `...props` é
 *  obrigatório: usado como `render` do DialogTrigger, ele recebe as props
 *  injetadas pelo base-ui (onClick, aria-haspopup, ref…) — sem repassar, o
 *  trigger vira um botão morto. */
export function BotaoLapis({
  label,
  className,
  ...props
}: { label: string } & Omit<
  React.ComponentProps<typeof Button>,
  "aria-label" | "children"
>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      {...props}
      aria-label={label}
      className={cn(
        "shrink-0 text-muted-foreground hover:text-foreground",
        className
      )}
    >
      <PencilSimple size={16} aria-hidden />
      Editar
    </Button>
  );
}

/** Clique no lápis dentro de <summary>: o gesto é só do Dialog — sem o
 *  preventDefault o activation behavior do summary abriria/fecharia a
 *  gaveta junto (o lápis é filho dela, e o toggle dispara em qualquer
 *  clique interno). Fica no onClick do summary pra rodar DEPOIS do handler
 *  do trigger (o Dialog já abriu quando o default morre aqui). */
export function cliqueSoDoDialog(e: React.MouseEvent<HTMLElement>) {
  if (
    (e.target as HTMLElement).closest(
      "[data-slot='dialog-trigger'], [data-slot='sheet-trigger']"
    )
  ) {
    e.preventDefault();
  }
}

/** <form> comum dos modais de seção — cada um manda só os próprios campos;
 *  o action grava patch parcial por chave presente (o que não veio no
 *  FormData não é tocado). Sucesso: toast + refresh + fecha o modal. */
export function FormSecao({
  aoSalvar,
  formId,
  onSalvandoChange,
  children,
}: {
  aoSalvar: () => void;
  /** Quando informado, associa o <form> ao footer externo (FormSurface) e
   *  não renderiza DialogFooter interno. */
  formId?: string;
  onSalvandoChange?: (salvando: boolean) => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSalvando(true);
    onSalvandoChange?.(true);
    try {
      const res = await updateMeuPerfil(new FormData(e.currentTarget));
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Alterações salvas.");
      aoSalvar();
      router.refresh();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
      onSalvandoChange?.(false);
    }
  }

  return (
    <form id={formId} onSubmit={salvar} className="space-y-4">
      {children}
      {/* fallback legado pros callers em Dialog puro (ex.: jovem/perfil) */}
      {!formId && (
        <DialogFooter sticky>
          <DialogClose render={<Button type="button" variant="outline" />}>
            Cancelar
          </DialogClose>
          <Button type="submit" disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </DialogFooter>
      )}
    </form>
  );
}

/** Corpo do Dialog "Perfil público" — os campos que a ficha em
 *  /pessoas/[id] mostra a quem alcança a página (hoje qualquer papel — a
 *  ficha do colega é o diretório interno).
 *  Monta a cada abertura do modal: os defaultValues vêm sempre do profile
 *  mais recente e os controlados (tags/grade) recomeçam limpos — fechar sem
 *  salvar descarta o rascunho sozinho. */
function FormPerfilPublico({
  me,
  formId,
  onSalvandoChange,
  aoSalvar,
}: {
  me: Profile;
  formId: string;
  onSalvandoChange: (v: boolean) => void;
  aoSalvar: () => void;
}) {
  const [bioLen, setBioLen] = useState(me.bio?.length ?? 0);
  const [volLen, setVolLen] = useState(me.voluntariado?.length ?? 0);
  const [areas, setAreas] = useState<string[]>(me.areas ?? []);
  const [interesses, setInteresses] = useState<string[]>(me.interesses ?? []);

  return (
    <FormSecao formId={formId} onSalvandoChange={onSalvandoChange} aoSalvar={aoSalvar}>
      <SecaoFicha>Sobre você</SecaoFicha>
      <div className="space-y-2">
        <Label htmlFor="nome_social">Nome social</Label>
        <Input
          id="nome_social"
          name="nome_social"
          maxLength={150}
          autoCapitalize="words"
          defaultValue={me.nome_social ?? ""}
          placeholder="Nome de uso, se diferente"
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 sm:grid-cols-3">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="cidade">Cidade</Label>
          <Input
            id="cidade"
            name="cidade"
            maxLength={100}
            defaultValue={me.cidade ?? ""}
          />
        </div>
        <CampoUf defaultValue={me.uf} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="cargo">Cargo</Label>
          <Input
            id="cargo"
            name="cargo"
            maxLength={120}
            defaultValue={me.cargo ?? ""}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="empresa">Empresa</Label>
          <Input
            id="empresa"
            name="empresa"
            maxLength={150}
            defaultValue={me.empresa ?? ""}
          />
        </div>
      </div>
      <SecaoFicha>Apresentação</SecaoFicha>
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="bio">Biografia</Label>
          <span aria-hidden className="text-xs tabular-nums text-muted-foreground">
            {bioLen}/1.000
          </span>
        </div>
        {/* apresentação profissional (0030) — alimenta também as áreas do
            select de especialista */}
        <Textarea
          id="bio"
          name="bio"
          rows={4}
          maxLength={1000}
          defaultValue={me.bio ?? ""}
          onChange={(e) => setBioLen(e.target.value.length)}
          placeholder="O que você faz, o que estudou, o que te trouxe ao programa."
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="linkedin">LinkedIn</Label>
        <Input
          id="linkedin"
          name="linkedin"
          type="url"
          inputMode="url"
          defaultValue={me.linkedin ?? ""}
          placeholder="https://linkedin.com/in/..."
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="voluntariado">Experiência com voluntariado</Label>
          <span aria-hidden className="text-xs tabular-nums text-muted-foreground">
            {volLen}/300
          </span>
        </div>
        <Input
          id="voluntariado"
          name="voluntariado"
          maxLength={300}
          defaultValue={me.voluntariado ?? ""}
          onChange={(e) => setVolLen(e.target.value.length)}
          placeholder="ex.: 2 anos como voluntário no Projeto X"
        />
      </div>
      <SecaoFicha>Áreas e interesses</SecaoFicha>
      <div className="space-y-2">
        {/* o hidden do TagInput manda JSON — camposApresentacao aceita JSON
            ou vírgula, então forms antigos continuam valendo */}
        <p className="text-sm font-medium">Áreas de atuação</p>
        <TagInput
          name="areas"
          sugestoes={AREAS_SUGESTOES}
          value={areas}
          visiveis={6}
          onChange={setAreas}
          placeholder="ex.: psicologia, idiomas…"
          inputLabel="Digite uma área e pressione Enter"
        />
        <p className="text-xs text-muted-foreground">
          Toque pra selecionar ou digite uma nova área.
        </p>
      </div>
      <CampoInteresses value={interesses} onChange={setInteresses} visiveis={6} />
    </FormSecao>
  );
}

/** Corpo do Dialog "Dados de cadastro" — o burocrático da ficha (contato,
 *  sensíveis do matching e LGPD). O e-mail entra só como leitura: é a
 *  credencial, trocável só pela coordenação — nunca vai pro FormData. */
function FormCadastro({
  me,
  campos,
  formId,
  onSalvandoChange,
  aoSalvar,
}: {
  me: Profile;
  campos: CampoCadastroSpec[];
  formId: string;
  onSalvandoChange: (v: boolean) => void;
  aoSalvar: () => void;
}) {
  return (
    <FormSecao formId={formId} onSalvandoChange={onSalvandoChange} aoSalvar={aoSalvar}>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" value={me.email} disabled />
        <p className="text-xs text-muted-foreground">
          O e-mail é sua credencial de acesso. A troca é na seção Conta,
          mais abaixo.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {campos.map((c) => (
          <div key={c.key} className={c.wide ? "sm:col-span-2" : undefined}>
            {c.node}
          </div>
        ))}
      </div>
    </FormSecao>
  );
}

/** Corpo do Dialog "Mentoria" — self-update cobre disponibilidade/
 *  experiência/formação; capacidade/tipo/validações seguem só com a coord. */
function FormMentoria({
  mentorProfile,
  formId,
  onSalvandoChange,
  aoSalvar,
}: {
  mentorProfile: MentorProfile;
  formId: string;
  onSalvandoChange: (v: boolean) => void;
  aoSalvar: () => void;
}) {
  const [disponibilidade, setDisponibilidade] = useState<Disponibilidade | null>(
    mentorProfile.disponibilidade ?? null
  );

  return (
    <FormSecao formId={formId} onSalvandoChange={onSalvandoChange} aoSalvar={aoSalvar}>
      <CampoDisponibilidade value={disponibilidade} onChange={setDisponibilidade} />
      <div className="space-y-2">
        <Label htmlFor="experiencia_previa">Experiência prévia como mentor</Label>
        <Textarea
          id="experiencia_previa"
          name="experiencia_previa"
          rows={3}
          maxLength={2000}
          defaultValue={mentorProfile.experiencia_previa ?? ""}
          placeholder="Mentorias anteriores, mediação, ensino…"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="formacao_externa">Formação e certificações</Label>
        <Textarea
          id="formacao_externa"
          name="formacao_externa"
          rows={3}
          maxLength={2000}
          defaultValue={mentorProfile.formacao_externa ?? ""}
          placeholder="Cursos e certificações relevantes pra mentoria"
        />
      </div>
    </FormSecao>
  );
}

/** Dialog da seção "Perfil público" — lápis no canto do card abre só os
 *  campos dela, com Salvar próprio (patch parcial no updateMeuPerfil). */
function DialogoPerfilPublico({ me }: { me: Profile }) {
  const [open, setOpen] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const formId = "form-perfil-publico";
  return (
    <FormSurface
      open={open}
      onOpenChange={setOpen}
      trigger={<BotaoLapis label="Editar perfil público" className="-mr-1.5 -my-1.5" />}
      titulo="Perfil público"
      descricao="É o que aparece na sua página em Pessoas, visível pra coordenação e auxiliares executivos."
      size="xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={formId} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </>
      }
    >
      <FormPerfilPublico
        me={me}
        formId={formId}
        onSalvandoChange={setSalvando}
        aoSalvar={() => setOpen(false)}
      />
    </FormSurface>
  );
}

/** Dialog da seção "Dados de cadastro" — o lápis mora dentro do <summary>
 *  da gaveta (o onClick dela segura o toggle — ver cliqueSoDoDialog). */
function DialogoCadastro({
  me,
  campos,
}: {
  me: Profile;
  campos: CampoCadastroSpec[];
}) {
  const [open, setOpen] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const formId = "form-dados-cadastro";
  return (
    <FormSurface
      open={open}
      onOpenChange={setOpen}
      trigger={
        <BotaoLapis
          label="Editar dados de cadastro"
          className="-my-3 ml-auto"
        />
      }
      titulo="Dados de cadastro"
      descricao="Os dados do seu cadastro no programa. A coordenação usa pra contato e pra formar as duplas."
      size="xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={formId} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </>
      }
    >
      <FormCadastro
        me={me}
        campos={campos}
        formId={formId}
        onSalvandoChange={setSalvando}
        aoSalvar={() => setOpen(false)}
      />
    </FormSurface>
  );
}

/** Dialog da seção "Mentoria" — idem, lápis dentro do <summary>. */
function DialogoMentoria({ mentorProfile }: { mentorProfile: MentorProfile }) {
  const [open, setOpen] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const formId = "form-mentoria-perfil";
  return (
    <FormSurface
      open={open}
      onOpenChange={setOpen}
      trigger={<BotaoLapis label="Editar mentoria" className="-my-3 ml-auto" />}
      titulo="Mentoria"
      descricao="A coordenação cruza sua disponibilidade com a do mentorado na hora de formar a dupla."
      size="2xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={formId} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </>
      }
    >
      <FormMentoria
        mentorProfile={mentorProfile}
        formId={formId}
        onSalvandoChange={setSalvando}
        aoSalvar={() => setOpen(false)}
      />
    </FormSurface>
  );
}

/** Uma linha de credencial na seção Conta — rótulo + descrição à esquerda,
 *  ação à direita; o padrão de settings que o <details> improvisava antes.
 *  Empilha pelo espaço do próprio card (@container), não pela viewport: no
 *  rail de 340px do /perfil o toggle de tema comia a descrição inteira
 *  (REALIZA-248). */
export function ContaLinha({
  titulo,
  descricao,
  acao,
  borda = false,
  className,
}: {
  titulo: string;
  descricao: React.ReactNode;
  acao: React.ReactNode;
  borda?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "@container flex flex-col gap-3 px-6 py-5 @[26rem]:flex-row @[26rem]:flex-wrap @[26rem]:items-center @[26rem]:justify-between",
        borda && "border-t border-border/60",
        className
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{titulo}</p>
        <p className="mt-0.5 text-xs text-pretty text-muted-foreground [overflow-wrap:anywhere]">
          {descricao}
        </p>
      </div>
      <div className="self-start @[26rem]:self-auto">{acao}</div>
    </div>
  );
}

type ErroCampo = { campo: string; texto: string };

const ariaErro = (erro: ErroCampo | null, campo: string) =>
  erro?.campo === campo
    ? { "aria-invalid": true, "aria-describedby": `${campo}-erro` }
    : {};

function MensagemErro({ erro, campo }: { erro: ErroCampo | null; campo: string }) {
  return erro?.campo === campo ? (
    <p id={`${campo}-erro`} role="alert" className="text-sm text-destructive">
      {erro.texto}
    </p>
  ) : null;
}

/** Troca de senha em Dialog — form de verdade no lugar do <form> escondido.
 *  Quem tem senha prova a posse com ela (o sign-in já renova a sessão pro
 *  updateUser); quem dispensou no onboarding usa sessão fresca. "Esqueci"
 *  dispara o recovery implícito — o link pousa em /auth/definir-senha com
 *  a sessão criada no navegador que abrir o e-mail (é o dono da caixa,
 *  então qualquer navegador serve). */
export function DialogoSenha({ email }: { email: string }) {
  const supabase = useMemo(() => createClient(), []);
  const otp = useMemo(() => createOtpClient(), []);
  const [open, setOpen] = useState(false);
  // quem dispensou a senha no onboarding não tem "senha atual" pra conferir
  // — o gate vira sessão fresca. Default true: na dúvida, exige a senha
  const [temSenha, setTemSenha] = useState(true);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [resetEnviado, setResetEnviado] = useState(false);
  const [erro, setErro] = useState<ErroCampo | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const meta = data.user?.user_metadata;
      if (meta?.senha_dispensada && !meta?.senha_em) setTemSenha(false);
    });
  }, [supabase]);

  function aoAbrir(v: boolean) {
    setOpen(v);
    if (!v) {
      setSenhaAtual("");
      setSenha("");
      setConfirmacao("");
      setResetEnviado(false);
      setErro(null);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const falha = (campo: string, texto: string) => {
      setErro({ campo, texto });
      document.getElementById(campo)?.focus();
    };
    if (temSenha && !senhaAtual) {
      falha("senha-atual", "Digite a sua senha atual.");
      return;
    }
    if (senha.length < 8) {
      falha("nova-senha", "A senha nova precisa de pelo menos 8 caracteres.");
      return;
    }
    if (senha !== confirmacao) {
      falha("confirma-senha", "As duas senhas estão diferentes. Digite de novo.");
      return;
    }
    setErro(null);
    setSalvando(true);
    try {
      if (temSenha) {
        // reautenticação: trocar credencial exige prova recente — a senha
        // atual é a prova (e o sign-in já renova a sessão pro updateUser)
        const { error: erroLogin } = await supabase.auth.signInWithPassword({
          email,
          password: senhaAtual,
        });
        if (erroLogin) {
          if (erroLogin.message === DEMO_MSG) toast.error(DEMO_MSG);
          else
            falha(
              "senha-atual",
              erroLogin.code === "invalid_credentials" ||
                /invalid (login )?credentials/i.test(erroLogin.message)
                ? "Senha atual incorreta."
                : "Não foi possível confirmar a senha atual. Tente de novo."
            );
          return;
        }
      } else {
        // sem senha pra conferir: só uma sessão recém-saída do magic link
        // pode criar uma — sessão velha pede reentrada
        const { data } = await supabase.auth.getSession();
        if (!sessaoFresca(data.session)) {
          toast.error(
            "Por segurança, entre de novo pelo link de e-mail e crie a senha logo em seguida."
          );
          return;
        }
      }
      const { error } = await supabase.auth.updateUser({
        password: senha,
        data: { senha_em: new Date().toISOString() },
      });
      if (error) {
        if (error.message === DEMO_MSG) toast.error(DEMO_MSG);
        else
          falha(
            "nova-senha",
            error.code === "weak_password"
              ? "Senha fraca: combine letras e números."
              : "Não foi possível trocar a senha. Tente de novo."
          );
      } else {
        setTemSenha(true);
        aoAbrir(false);
        toast.success("Senha atualizada.");
        // aviso de segurança pro e-mail da conta — a action nunca lança
        await avisarSenhaAlterada();
      }
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  async function esqueci() {
    setSalvando(true);
    try {
      // o client de recovery é sempre real (não desvia pro stub) — na demo
      // dispararia um e-mail de verdade pro domínio realiza.vc
      if (demoAtivoClient()) {
        toast.error(DEMO_MSG);
        return;
      }
      // recovery implícito (mesmo client do magic link): sem pkce o link
      // abre a sessão em qualquer navegador — é o dono da caixa de e-mail
      const { error } = await otp.auth.resetPasswordForEmail(email, {
        redirectTo: `${location.origin}/auth/definir-senha`,
      });
      if (error) {
        toast.error(
          error.message === DEMO_MSG
            ? DEMO_MSG
            : "Não foi possível enviar o link. Tente de novo."
        );
        return;
      }
      setResetEnviado(true);
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <FormSurface
      open={open}
      onOpenChange={aoAbrir}
      trigger={
        <Button variant="outline" size="sm" type="button">
          {temSenha ? "Trocar senha" : "Criar senha"}
        </Button>
      }
      titulo={temSenha ? "Trocar senha" : "Criar senha"}
      descricao="Entrar pelo link de e-mail continua funcionando mesmo com senha."
      size="lg"
      footer={
        resetEnviado ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => aoAbrir(false)}
          >
            Fechar
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => aoAbrir(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" form="form-trocar-senha" disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar senha"}
            </Button>
          </>
        )
      }
    >
      {resetEnviado ? (
        <div className="rounded-lg border border-border px-4 py-3">
          <p className="text-sm font-medium">Link enviado</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Confira {email}: o link abre a página de senha direto, sem
            precisar da senha atual.
          </p>
        </div>
      ) : (
        <form
          id="form-trocar-senha"
          onSubmit={salvar}
          noValidate
          className="min-w-0 space-y-4"
        >
          {temSenha ? (
            <div className="space-y-2">
              <Label htmlFor="senha-atual">Senha atual</Label>
              <PasswordInput
                id="senha-atual"
                required
                {...ariaErro(erro, "senha-atual")}
                autoComplete="current-password"
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
              />
              <MensagemErro erro={erro} campo="senha-atual" />
              {/* quem não lembra a atual não preenche o campo — o caminho
                  do recovery fica aqui, não no rodapé onde ninguém olha */}
              <Button
                type="button"
                variant="link"
                size="sm"
                className="min-h-11 px-0 underline md:h-auto md:min-h-0"
                onClick={() => void esqueci()}
                disabled={salvando}
              >
                Esqueci minha senha: enviar link por e-mail
              </Button>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Você entra pelo link de e-mail. Por segurança, a sessão
              precisa ser recente pra criar uma senha.
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor="nova-senha">Nova senha</Label>
            <PasswordInput
              id="nova-senha"
              required
              {...ariaErro(erro, "nova-senha")}
              minLength={8}
              autoComplete="new-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Pelo menos 8 caracteres, com letras e números.
            </p>
            <MensagemErro erro={erro} campo="nova-senha" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirma-senha">Confirmar nova senha</Label>
            <PasswordInput
              id="confirma-senha"
              required
              {...ariaErro(erro, "confirma-senha")}
              minLength={8}
              autoComplete="new-password"
              value={confirmacao}
              onChange={(e) => setConfirmacao(e.target.value)}
            />
            <MensagemErro erro={erro} campo="confirma-senha" />
          </div>
        </form>
      )}
    </FormSurface>
  );
}

/** Troca de e-mail por credencial — o padrão da indústria: prova a posse
 *  com a senha (ou com a sessão ativa pra quem é só-magic-link) e a
 *  mudança aplica na hora, sem link. A server action trocarEmail
 *  revalida a senha no servidor e chama auth.admin.updateUserById;
 *  o trigger sync_profile_email (0060) espelha em profiles. */
export function DialogoEmail({ email }: { email: string }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // quem dispensou a senha no onboarding confirma com a sessão ativa;
  // default true: na dúvida, pede a senha
  const [temSenha, setTemSenha] = useState(true);
  const [novo, setNovo] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<ErroCampo | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const meta = data.user?.user_metadata;
      if (meta?.senha_dispensada && !meta?.senha_em) setTemSenha(false);
    });
  }, [supabase]);

  function aoAbrir(v: boolean) {
    setOpen(v);
    if (!v) {
      setNovo("");
      setSenha("");
      setErro(null);
    }
  }

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const falha = (campo: string, texto: string) => {
      setErro({ campo, texto });
      document.getElementById(campo)?.focus();
    };
    const emailNovo = normEmail(novo);
    if (!emailValido(emailNovo)) {
      falha("email-novo", "Confira o e-mail. Exemplo: nome@exemplo.com");
      return;
    }
    if (emailNovo === email.toLowerCase()) {
      falha("email-novo", "Esse já é o seu e-mail.");
      return;
    }
    if (temSenha && !senha) {
      falha("senha-email", "Digite a sua senha atual.");
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      const res = await trocarEmail({
        email: emailNovo,
        senha: temSenha ? senha : undefined,
      });
      if ("error" in res) {
        if (res.error === DEMO_MSG) {
          toast.error(DEMO_MSG);
          return;
        }
        falha(temSenha && /senha/i.test(res.error ?? "") ? "senha-email" : "email-novo", res.error ?? "");
        return;
      }
      aoAbrir(false);
      toast.success("E-mail atualizado. Você já pode entrar com ele.");
      router.refresh();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <FormSurface
      open={open}
      onOpenChange={aoAbrir}
      trigger={
        <Button variant="outline" size="sm" type="button">
          Trocar e-mail
        </Button>
      }
      titulo="Trocar e-mail"
      descricao={
        temSenha
          ? "Confirme sua senha pra trocar na hora. O próximo acesso já é pelo endereço novo."
          : "Sua sessão ativa confirma a posse. A troca aplica na hora e o próximo acesso já é pelo endereço novo."
      }
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => aoAbrir(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form="form-trocar-email" disabled={enviando}>
            {enviando ? "Trocando…" : "Trocar e-mail"}
          </Button>
        </>
      }
    >
      <form
        id="form-trocar-email"
        onSubmit={enviar}
        noValidate
        className="space-y-4"
      >
        <div className="space-y-2">
          <Label htmlFor="email-atual">E-mail atual</Label>
          <Input id="email-atual" value={email} disabled />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email-novo">Novo e-mail</Label>
          <Input
            id="email-novo"
            {...ariaErro(erro, "email-novo")}
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
            placeholder="novo@exemplo.com"
          />
          <MensagemErro erro={erro} campo="email-novo" />
        </div>
        {temSenha && (
          <div className="space-y-2">
            <Label htmlFor="senha-email">Senha atual</Label>
            <PasswordInput
              id="senha-email"
              required
              {...ariaErro(erro, "senha-email")}
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
            <MensagemErro erro={erro} campo="senha-email" />
          </div>
        )}
      </form>
    </FormSurface>
  );
}

export function PerfilForm({
  me,
  tema,
  mentorProfile,
  avatarUrl,
  gravatarUrl,
  assinaturaTermo,
  enderecoCivil,
  enderecoSecao,
  horarios,
}: {
  me: Profile;
  /** preferência de tema do cookie (lida na page) — alimenta o TemaToggle */
  tema: Tema;
  mentorProfile: MentorProfile | null;
  avatarUrl: string | null;
  /** Gravatar já confirmado no server — null = iniciais direto. */
  gravatarUrl: string | null;
  /** Termo de voluntariado do próprio usuário — pendência do cadastro que
   *  não é campo de form (a assinatura é outra página, /assinar). */
  assinaturaTermo: Assinatura | null;
  /** Somente o subobjeto de endereço: RG/CPF nunca entram nesta página. */
  enderecoCivil: Endereco | null;
  /** Cartão de endereço montado na page — composição RSC evita ciclo com
   *  BotaoLapis. */
  enderecoSecao: React.ReactNode;
  /** Seção "Quando você pode atender" — node pronto da page, só existe pra
   *  quem tem o papel de especialista (inclusive o híbrido DPP+esp). */
  horarios?: React.ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState<string | null>(avatarUrl);
  const [uploading, setUploading] = useState(false);
  // troca de e-mail já pedida, esperando o clique no link — o profile da
  // página segue com o e-mail antigo até a confirmação (comportamento certo)
  const [emailPendente, setEmailPendente] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmailPendente(data.user?.new_email ?? null);
    });
  }, [supabase]);

  // ---------- pendência × preenchido ----------
  // Os sensíveis (nascimento/gênero/motivação/pref. de par) chegam
  // pré-preenchidos pra todo papel — a page mergea a RPC self-scoped
  // meus_dados_pessoais (0048) por cima do getMe. Conta simples: vazio/null
  // = pendente; e-mail não entra (credencial, sempre presente).
  const tem = (v: string | null | undefined) => Boolean(v?.trim());
  // pareamento só existe pra quem vai ser pareado: mentor tem par (ficha ou
  // papel, híbrido incluso) — coordenação e supervisão não têm, então a
  // preferência de gênero do par some do cadastro delas (REALIZA-231). O
  // dado já gravado não é apagado: o save de /perfil é parcial.
  const ehMentor =
    Boolean(mentorProfile) ||
    temPapel(me, "mentor_dpp") ||
    temPapel(me, "mentor_especialista");
  // PAT do MCP é de todo papel do programa — perfil sem papel esconde a
  // seção (o endpoint negaria com 403 de qualquer jeito)
  const papelMcp = PAPEIS_MCP.some((p) => temPapel(me, p));
  const enderecoOk = enderecoCivilCompleto(enderecoCivil);
  const anosNasc = idade(me.data_nascimento);
  // `valor` é a leitura do campo no <dl> do preview; `node` é o input que o
  // Dialog da seção renderiza — a mesma ordem nos dois lugares
  const camposCadastro: CampoCadastroSpec[] = [
    {
      key: "nome",
      ok: tem(me.nome),
      valor: { rotulo: "Nome completo", texto: me.nome },
      node: (
        <div className="space-y-2">
          <Label htmlFor="nome">Nome completo</Label>
          <Input id="nome" name="nome" required defaultValue={me.nome} autoComplete="name" autoCapitalize="words" />
        </div>
      ),
    },
    {
      key: "whatsapp",
      ok: tem(me.whatsapp),
      valor: { rotulo: "WhatsApp", texto: formatWhatsApp(me.whatsapp) },
      node: (
        <div className="space-y-2">
          <Label htmlFor="whatsapp">WhatsApp</Label>
          {/* máscara só na exibição — normWhatsapp re-normaliza no save,
              então salvar sem editar não corrompe o número */}
          <Input
            id="whatsapp"
            name="whatsapp"
            type="tel"
            inputMode="tel"
            maxLength={15}
            defaultValue={formatWhatsApp(me.whatsapp)}
            onInput={(e) => { e.currentTarget.value = maskWhatsApp(e.currentTarget.value); }}
            placeholder="(11) 99999-9999"
            autoComplete="tel"
          />
        </div>
      ),
    },
    {
      key: "nascimento",
      ok: tem(me.data_nascimento),
      valor: {
        rotulo: "Nascimento",
        texto: me.data_nascimento
          ? `${formatDate(me.data_nascimento)}${anosNasc != null ? ` (${anosNasc} anos)` : ""}`
          : null,
      },
      node: <CampoNascimento id="nasc" defaultValue={me.data_nascimento ?? ""} />,
    },
    {
      key: "genero",
      ok: Boolean(me.genero),
      valor: {
        rotulo: "Gênero",
        texto: me.genero ? GENERO_LABELS[me.genero] : null,
      },
      node: <CampoGenero defaultValue={me.genero} />,
    },
    {
      key: "origem",
      ok: tem(me.origem),
      valor: { rotulo: "Como chegou ao programa", texto: me.origem },
      node: (
        <div className="space-y-2">
          <Label htmlFor="origem">Como você chegou ao programa</Label>
          <Input
            id="origem" name="origem" maxLength={300}
            defaultValue={me.origem ?? ""}
            placeholder="Indicação, ONG parceira, rede social…"
          />
        </div>
      ),
    },
    {
      key: "pref_genero_par",
      ok: Boolean(me.pref_genero_par),
      valor: {
        rotulo: "Preferência para a dupla",
        texto: me.pref_genero_par ? PREF_GENERO_LABELS[me.pref_genero_par] : null,
      },
      node: <CampoPrefGenero defaultValue={me.pref_genero_par} />,
    },
    {
      key: "motivacao",
      ok: tem(me.motivacao),
      wide: true,
      valor: { rotulo: "Motivação", texto: me.motivacao },
      node: (
        <div className="space-y-2">
          <Label htmlFor="motivacao">O que te traz ao programa</Label>
          <Textarea
            id="motivacao" name="motivacao" rows={2} maxLength={2000}
            defaultValue={me.motivacao ?? ""}
            placeholder="Sua motivação pra participar da mentoria"
          />
        </div>
      ),
    },
    {
      key: "consent_lgpd",
      ok: Boolean(me.consent_lgpd_em),
      wide: true,
      valor: {
        rotulo: "Uso dos seus dados",
        texto: me.consent_lgpd_em
          ? `Autorizado em ${formatDate(me.consent_lgpd_em)}`
          : null,
      },
      node: <CampoConsentimento carimbadoEm={me.consent_lgpd_em} />,
    },
  ].filter((c) => ehMentor || c.key !== "pref_genero_par");
  const cadPendentes = camposCadastro.filter((c) => !c.ok);
  // o termo de voluntariado entra na conta de pendências da gaveta mesmo
  // não sendo campo — cadastro completo = dados + assinatura. Quem não é
  // voluntário (flag do cadastro) não tem o que assinar: conta como ok.
  const termoOk =
    me.voluntario === false || assinaturaTermo?.status === "assinado";
  const atalhoPendencia = !enderecoOk
    ? { href: "#endereco", rotulo: "Falta o seu endereço" }
    : cadPendentes.length > 0
      ? { href: "#cadastro", rotulo: "Completar o cadastro" }
      : null;

  // ficha de mentor: disponibilidade sem nenhuma célula conta como pendente
  // (é o dado que o matching cruza), igual os textos vazios
  const dispOk = !disponibilidadeVazia(mentorProfile?.disponibilidade);
  const experienciaOk = tem(mentorProfile?.experiencia_previa);
  const formacaoOk = tem(mentorProfile?.formacao_externa);
  const mentPendentes = mentorProfile
    ? [!dispOk, !experienciaOk, !formacaoOk].filter(Boolean).length
    : 0;

  // LinkedIn vira link quieto quando a URL é http(s) — texto cru senão
  const linkedinUrl = linkSeguro(me.linkedin);
  const linkedinPreview = me.linkedin?.trim() ? (
    linkedinUrl ? (
      <a
        href={linkedinUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
      >
        {me.linkedin}
      </a>
    ) : (
      me.linkedin
    )
  ) : (
    <NaoInformado>Ainda sem LinkedIn. Toque em Editar pra colocar.</NaoInformado>
  );

  // ---------- capa ----------
  // o h1 da página é o nome de uso — social quando existe, civil senão
  const nomeExibicao = me.nome_social?.trim() || me.nome;
  // mentores ganham o dot lime no chip de papel — "quem age" na dupla,
  // mesma convenção do board de matching e da lista de pessoas
  const isMentor =
    temPapel(me, "mentor_dpp") || temPapel(me, "mentor_especialista");
  // linha meta do header: cada segmento só entra com dado — created_at é
  // opcional no tipo (selects parciais podem omitir), então "no programa
  // desde" é condicional
  const metaItens = [
    [me.cargo?.trim(), me.empresa?.trim()].filter(Boolean).join(" · ") || null,
    [me.cidade?.trim(), me.uf?.trim()].filter(Boolean).join(" · ") || null,
    me.created_at ? `no programa desde ${formatMesAno(me.created_at)}` : null,
  ].filter((s): s is string => Boolean(s));

  async function trocarFoto(file: File) {
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error(avisoImagemGrande(file.size));
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
      const path = `${me.id}/${novoUuid()}.${ext}`;
      const { error } = await supabase.storage
        .from("avatares")
        .upload(path, file, { contentType: file.type });
      if (error) {
        toast.error("Não foi possível enviar a foto. Tente de novo.");
        return;
      }
      const res = await setAvatarPath(path);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      setSrc(avatarPublicUrl(path));
      toast.success("Foto atualizada.");
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removerFoto() {
    setUploading(true);
    try {
      const res = await setAvatarPath(null);
      if ("error" in res) toast.error(res.error);
      else {
        setSrc(null);
        toast.success("Foto removida.");
      }
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* capa estilo rede social: banner ink com brilho lime + avatar
          sobreposto, nome como h1 e linha meta (papel, trabalho, cidade,
          entrada no programa). A foto segue o gesto instantâneo das redes —
          o overlay de câmera fica sempre à vista e o upload é direto,
          sem modo edição nem botão de save */}
      <header className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-border)]">
        {/* o mesmo banner generativo da ficha — a identidade da pessoa não
            muda entre "eu me vejo" e "colegas me veem" */}
        <PessoaBanner
          papel={me.role}
          nome={me.nome}
          cidade={me.cidade}
          uf={me.uf}
          areas={
            // mesma precedência da ficha: só áreas PROFISSIONAIS — sem
            // nenhuma, a linha mono fica só cidade·uf (interesses são
            // hobbies, não atuação)
            me.areas?.length
              ? me.areas
              : (mentorProfile?.areas ?? [])
          }
          seed={me.id}
        />
        <div className="px-4 pb-5 sm:px-6 sm:pb-6">
          <div className="flex items-end justify-between gap-3">
            {/* relative z-10: o wrapper posicionado já ganhava a pintura do
                banner; o z explícito segura a sobreposição se o banner um
                dia ganhar camada própria */}
            <div className="relative z-10 -mt-10 shrink-0 sm:-mt-12">
              {/* size-20!/sm:size-24! sobem por cima do style inline que o
                  Avatar fixa via prop (width/height) — a prop segue ditando
                  fontSize e o fallback de 80px abaixo de sm */}
              <Avatar
                nome={me.nome}
                src={src}
                fallbackSrc={gravatarUrl}
                size={80}
                className="size-20! ring-4 ring-card outline outline-1 outline-[var(--brand-ink)]/15 sm:size-24!"
              />
              <input
                ref={fileRef}
                type="file"
                accept={AVATAR_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void trocarFoto(f);
                }}
              />
              <button
                type="button"
                aria-label="Trocar foto"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="absolute -right-2 -bottom-2 grid size-11 place-items-center rounded-full bg-card text-foreground shadow-[var(--shadow-border)] transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:-right-1 sm:-bottom-1 sm:size-9"
              >
                <Camera size={15} aria-hidden />
              </button>
            </div>
            {src && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploading}
                onClick={removerFoto}
                className="text-muted-foreground"
              >
                Remover foto
              </Button>
            )}
          </div>
          <h1 className="mt-3 text-xl font-semibold tracking-tight sm:text-2xl">
            {nomeExibicao}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-muted-foreground">
            <Badge variant="outline" className="gap-1.5 font-normal">
              {isMentor && (
                <span
                  aria-hidden
                  className="size-1.5 rounded-full bg-[var(--role-mentor)]"
                />
              )}
              {papelLabel(me.role)}
            </Badge>
            {metaItens.length > 0 && <span>{metaItens.join(" · ")}</span>}
          </div>
          {/* o termo tem cartão próprio logo abaixo; o resto ganha atalho */}
          {atalhoPendencia && (
            <a
              href={atalhoPendencia.href}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "mt-3 border-[var(--warn)]/60 text-[var(--warn-text)]"
              )}
            >
              {atalhoPendencia.rotulo}
              <CaretDown aria-hidden />
            </a>
          )}
          {!src && (
            <p className="mt-3 text-xs text-muted-foreground">
              Sem foto, usamos a do seu e-mail.
            </p>
          )}
        </div>
      </header>

      {!termoOk && (
        <section className="flex flex-col gap-3 rounded-xl border border-[var(--warn)]/60 bg-[var(--warn-bg)] p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">Falta assinar o seu termo</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Termo de Adesão ao Trabalho Voluntário. Leia, confira seus dados e
              assine por aqui mesmo.
            </p>
          </div>
          <Link href="/assinar" className={buttonVariants({ size: "lg" })}>
            <Signature aria-hidden />
            Ler e assinar
          </Link>
        </section>
      )}

      {/* xl e não lg: a 1024px o rail deixaria a ficha com ~390px e
          esmagaria os dt — a quebra só vale quando a coluna respira */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* coluna principal — antes do rail no DOM: no mobile a ficha
            pública empilha primeiro, logo abaixo da capa */}
        <div className="min-w-0 space-y-6">
          {/* perfil público — os campos que a ficha em /pessoas/[id] mostra
              a quem alcança a página (pra profile: coordenação e
              supervisão). Preview é sempre a <dl>; a edição acontece no
              FormSurface do lápis, nunca inline */}
          <section className="sm:rounded-xl sm:bg-card sm:p-6 sm:shadow-[var(--shadow-border)]">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold">
                  Perfil público
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  É o que aparece na sua página em Pessoas, visível pra
                  coordenação e auxiliares executivos.
                </p>
              </div>
              <DialogoPerfilPublico me={me} />
            </div>
            <dl className="mt-4 space-y-4">
              {me.nome_social?.trim() && (
                <Linha rotulo="Nome social" valor={me.nome_social} />
              )}
              <Linha rotulo="Biografia" valor={me.bio?.trim() || <NaoInformado />} />
              <Linha rotulo="LinkedIn" valor={linkedinPreview} />
              <Linha
                rotulo="Áreas de atuação"
                valor={
                  me.areas?.length ? (
                    <ChipsTags itens={me.areas} />
                  ) : (
                    <NaoInformado>Diga em que você pode ajudar, em Editar.</NaoInformado>
                  )
                }
              />
              <Linha
                rotulo="Interesses"
                valor={
                  me.interesses?.length ? <ChipsTags itens={me.interesses} /> : <NaoInformado />
                }
              />
              <div className="grid gap-4 sm:grid-cols-3">
                <Linha
                  rotulo="Cidade"
                  valor={me.cidade?.trim() || <NaoInformado />}
                  className="sm:col-span-2"
                />
                <Linha rotulo="UF" valor={me.uf?.trim() || <NaoInformado />} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Linha rotulo="Cargo" valor={me.cargo?.trim() || <NaoInformado />} />
                <Linha rotulo="Empresa" valor={me.empresa?.trim() || <NaoInformado />} />
              </div>
              <Linha
                rotulo="Voluntariado"
                valor={me.voluntariado?.trim() || <NaoInformado />}
              />
            </dl>
          </section>

          {/* ficha de mentor (0034) — gaveta com os dados que o matching
              cruza; a edição é o Dialog do lápis no summary */}
          {mentorProfile && (
            <details
              className="group/mentoria max-sm:border-t max-sm:border-border max-sm:pt-3 sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-border)]"
              open={mentPendentes > 0}
            >
              <summary
                onClick={cliqueSoDoDialog}
                className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-0 py-2 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-open/mentoria:rounded-b-none sm:px-6 sm:py-4 [&::-webkit-details-marker]:hidden"
              >
                <span className="text-sm font-semibold">Mentoria</span>
                {mentPendentes > 0 ? (
                  <Badge
                    variant="outline"
                    className="border-[var(--warn)]/60 font-normal text-[var(--warn-text)]"
                  >
                    {mentPendentes} {mentPendentes === 1 ? "pendente" : "pendentes"}
                  </Badge>
                ) : (
                  <span className="text-xs text-[var(--ok-text)]">completo</span>
                )}
                <DialogoMentoria mentorProfile={mentorProfile} />
                <CaretDown
                  size={15}
                  aria-hidden
                  className="shrink-0 text-muted-foreground transition-transform group-open/mentoria:rotate-180"
                />
              </summary>
              <div className="border-t border-border px-0 pb-2 pt-4 sm:px-6 sm:pb-6 sm:pt-5">
                <dl className="space-y-4">
                  <Linha
                    rotulo="Horários livres"
                    valor={disponibilidadeTexto(mentorProfile.disponibilidade) ?? <NaoInformado />}
                    pendente={!dispOk}
                  />
                  <Linha
                    rotulo="Experiência"
                    valor={mentorProfile.experiencia_previa?.trim() || <NaoInformado />}
                    pendente={!experienciaOk}
                  />
                  <Linha
                    rotulo="Formação"
                    valor={mentorProfile.formacao_externa?.trim() || <NaoInformado />}
                    pendente={!formacaoOk}
                  />
                </dl>
                <p className="mt-4 text-xs text-muted-foreground">
                  A coordenação cruza sua disponibilidade com a do mentorado
                  na hora de formar a dupla.
                </p>
              </div>
            </details>
          )}

          {/* horários do especialista — seção própria, vem montada da page
              (undefined pros demais papéis) */}
          {horarios}
        </div>

        {/* rail — o burocrático (cadastro + termo) e a conta */}
        <div className="min-w-0 space-y-6">
          {enderecoSecao}

          {/* dados de cadastro — o burocrático recolhido: com buracos abre e
              avisa no summary; completo fica a um gesto de distância. O chip
              da capa ancora aqui (scroll-mt respeita o header) */}
          <details
            id="cadastro"
            className="group/cadastro scroll-mt-20 max-sm:border-t max-sm:border-border max-sm:pt-3 sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-border)]"
            open={cadPendentes.length > 0}
          >
            <summary
              onClick={cliqueSoDoDialog}
              className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-0 py-2 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-open/cadastro:rounded-b-none sm:px-6 sm:py-4 [&::-webkit-details-marker]:hidden"
            >
              <span className="text-sm font-semibold">Dados de cadastro</span>
              {cadPendentes.length > 0 ? (
                <Badge
                  variant="outline"
                  className="border-[var(--warn)]/60 font-normal text-[var(--warn-text)]"
                >
                  {cadPendentes.length} {cadPendentes.length === 1 ? "pendente" : "pendentes"}
                </Badge>
              ) : (
                <span className="text-xs text-[var(--ok-text)]">completo</span>
              )}
              <DialogoCadastro me={me} campos={camposCadastro} />
              <CaretDown
                size={15}
                aria-hidden
                className="shrink-0 text-muted-foreground transition-transform group-open/cadastro:rotate-180"
              />
            </summary>
            <div className="border-t border-border px-0 pb-2 pt-4 sm:px-6 sm:pb-6 sm:pt-5">
              {/* ordem fixa no preview: o que falta ganha badge "pendente"
                  inline em vez de mudar de lugar (o split "pendentes × já
                  cadastrados" fazia o campo sumir depois do save) */}
              <dl className="space-y-4">
                {/* rail estreito: tudo aqui empilha rótulo sobre valor */}
                <Linha rotulo="E-mail" valor={me.email} empilhado />
                <div className="grid gap-4 sm:grid-cols-2">
                  {camposCadastro.map((c) => (
                    <div key={c.key} className={c.wide ? "sm:col-span-2" : undefined}>
                      <Valor campo={c.valor} pendente={!c.ok} />
                    </div>
                  ))}
                </div>
              </dl>
              {/* assinado: a via fica aqui; pendente, o cartão do topo cuida */}
              {me.voluntario !== false && termoOk && (
                <div className="mt-5 flex items-center gap-3 rounded-lg border border-border px-3.5 py-3">
                  <Signature
                    size={18}
                    aria-hidden
                    className="shrink-0 text-[var(--ok-text)]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      Termo de Adesão ao Trabalho Voluntário
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Assinado em{" "}
                      {new Date(assinaturaTermo!.assinado_em!).toLocaleDateString("pt-BR")}.
                    </p>
                  </div>
                  <a
                    href={`/api/assinatura/${assinaturaTermo!.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      buttonVariants({ variant: "link", size: "sm" }),
                      "shrink-0 text-muted-foreground"
                    )}
                  >
                    <FileArrowDown aria-hidden />
                    Ver PDF
                    <span className="sr-only"> (abre em nova aba)</span>
                  </a>
                </div>
              )}
            </div>
          </details>

          {/* conta — credenciais no mesmo card: e-mail, senha e saída são
              o mesmo assunto. Cada linha abre um FormSurface com o form real */}
          <section className="max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-border)]">
            <h2 className="px-0 text-base font-semibold sm:px-6 sm:pt-5">
              Conta
            </h2>
            <ContaLinha
              titulo="E-mail"
              descricao={
                emailPendente ? (
                  <>
                    {me.email}: confirmação pendente em{" "}
                    <span className="text-[var(--warn-text)]">{emailPendente}</span>
                  </>
                ) : (
                  me.email
                )
              }
              acao={<DialogoEmail email={me.email} />}
              className="max-sm:px-0"
            />
            <ContaLinha
              titulo="Senha"
              descricao="O link de e-mail continua valendo mesmo com senha definida."
              acao={<DialogoSenha email={me.email} />}
              borda
              className="max-sm:px-0"
            />
            {/* aparência é preferência do dispositivo — vive junto das
                credenciais (Conta), não dos dados do programa */}
            <ContaLinha
              titulo="Aparência"
              descricao="Tema da interface neste dispositivo."
              acao={<TemaToggle tema={tema} />}
              borda
              className="max-sm:px-0"
            />
            {/* saída — junto das outras credenciais */}
            <ContaLinha
              titulo="Sessão"
              descricao="Encerra o acesso da sua conta neste dispositivo."
              acao={
                <SignOutButton
                  variant="outline"
                  size="sm"
                  iconSize={15}
                  formClassName="contents"
                />
              }
              borda
              className="max-sm:px-0"
            />
          </section>

          {/* o mesmo que a Liza faz, de dentro do ChatGPT ou do Claude */}
          {papelMcp && (
            <section
              id="conectar-ia"
              className="scroll-mt-20 max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:p-6 sm:shadow-[var(--shadow-border)]"
            >
              <h2 className="text-base font-semibold">
                Realiza no ChatGPT e no Claude
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Peça por lá o que você pede pra Liza. A IA mostra uma prévia
                antes de mudar qualquer coisa.
              </p>
              <ConectarIa
                className="mt-4"
                exemplos={
                  temPapel(me, "mentor_dpp")
                    ? [
                        "Faz uma síntese dos encontros com meu jovem",
                        "Que horários batem com ele esta semana?",
                        "Anota o combinado: refazer o currículo até sexta",
                      ]
                    : [
                        "Quais duplas precisam de atenção esta semana?",
                        "Faz uma síntese dos encontros desta dupla",
                        "Quais combinados estão vencidos?",
                      ]
                }
                textosToken={{
                  gerar: "Gerar token",
                  campoRotulo: {
                    label: "Nome do programa",
                    placeholder: "ex.: Cursor",
                  },
                }}
              />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
