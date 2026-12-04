"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Camera, CaretDown, CheckCircle, PencilSimple } from "@phosphor-icons/react";
import { Avatar, type PapelVisual } from "@/components/avatar";
import {
  CampoConsentimento,
  CampoDisponibilidade,
  CampoEscolaridade,
  CampoGenero,
  CampoNascimento,
  CampoPrefGenero,
  SecaoFicha,
  SENTINEL_VAZIO,
} from "@/components/campos-pessoais";
import { EnderecoCivilFields } from "@/components/endereco-civil-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckboxLinha } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { setAvatarPath, updateMeuPerfil } from "@/lib/actions";
import {
  confirmarMeuCadastro,
  salvarMeuEnderecoCivil,
} from "@/lib/actions-cadastro";
import {
  salvarDisponibilidadeJovem,
  salvarFichaJovem,
  setAvatarJovem,
} from "@/lib/actions-jovem";
import {
  AVATAR_ACCEPT,
  AVATAR_MAX_BYTES,
  avatarPublicUrl,
  avisoImagemGrande,
} from "@/lib/avatar";
import type {
  LacunaCadastroId,
  ResumoCadastroDinamico,
} from "@/lib/cadastro-lacunas";
import {
  disponibilidadeTexto,
  disponibilidadeVazia,
  ESCOLARIDADE_LABELS,
  formatDate,
  formatWhatsApp,
  GENERO_LABELS,
  PREF_GENERO_LABELS,
} from "@/lib/ciclo";
import { demoAtivoClient } from "@/lib/demo/shared";
import {
  enderecoCivilCompleto,
  formatarEnderecoResumo,
} from "@/lib/endereco-civil";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import type {
  AppRole,
  Disponibilidade,
  Endereco,
  Escolaridade,
  Genero,
  PrefGeneroPar,
} from "@/lib/types";
import { maskWhatsApp } from "@/lib/utils";
import { novoUuid } from "@/lib/uuid";

/** Campos próprios e acionáveis carregados pelo servidor quando o modal
 *  precisa montar. Por regra LGPD, nunca inclui rg, cpf, nome_civil nem
 *  mentorados.responsavel. */
export type DadosIniciaisModalCadastro = {
  profileId: string;
  nomeExibicao: string;
  papel: AppRole | null;
  /** Adultos com papel de mentor (incl. híbridos) possuem preferência de par. */
  ehMentor?: boolean;
  endereco: Endereco | null;
  whatsapp: string | null;
  disponibilidade: Disponibilidade | null;
  avatarPath: string | null;
  avatarUrl: string | null;
  bio: string | null;
  // Dados pessoais do adulto
  dataNascimento?: string | null;
  genero?: Genero | null;
  origem?: string | null;
  motivacao?: string | null;
  prefGeneroPar?: PrefGeneroPar | null;
  consentLgpdEm?: string | null;
  // Preservados no updateMeuPerfil quando disponibilidade do adulto é salva,
  // já que camposMentor reenvia experiencia_previa e formacao_externa juntos.
  mentorExperienciaPrevia?: string | null;
  mentorFormacaoExterna?: string | null;
  // Ficha do programa do jovem
  objetivos?: string | null;
  escolaridade?: Escolaridade | null;
};

export type CadastroDinamicoModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resumo: ResumoCadastroDinamico;
  dadosIniciais: DadosIniciaisModalCadastro;
  perfilHref: "/perfil" | "/jovem/perfil";
};

const END_PREFIX = "end_";
const END_CAMPOS = [
  "sem_cep_br",
  "cep",
  "logradouro",
  "numero",
  "complemento",
  "bairro",
  "cidade",
  "uf",
] as const;

function papelVisualDe(papel: AppRole | null, ehMentor?: boolean): PapelVisual {
  if (papel === "mentorado") return "mentorado";
  if (ehMentor || papel === "mentor_dpp" || papel === "mentor_especialista") {
    return "mentor";
  }
  return "equipe";
}

function rotuloGrupo(id: LacunaCadastroId, modo: "adulto" | "jovem"): string {
  switch (id) {
    case "endereco":
      return modo === "jovem" ? "Seu endereço" : "Endereço";
    case "whatsapp":
      return "WhatsApp";
    case "disponibilidade":
      return "Disponibilidade";
    case "foto":
      return "Foto";
    case "bio":
      return "Sobre você";
    case "dados_pessoais":
      return modo === "jovem" ? "Ficha do programa" : "Dados pessoais";
  }
}

function tituloModal(resumo: ResumoCadastroDinamico): string {
  if (resumo.lacunas.length === 0) return "Confira seu cadastro";
  if (resumo.lacunas.length > 1) return "Complete seu cadastro";
  switch (resumo.lacunas[0].id) {
    case "endereco":
      return "Complete seu endereço";
    case "whatsapp":
      return "Informe seu WhatsApp";
    case "disponibilidade":
      return "Conte quando você pode";
    case "foto":
      return "Adicione sua foto";
    case "bio":
      return "Conte um pouco sobre você";
    case "dados_pessoais":
      return resumo.modo === "jovem"
        ? "Complete sua ficha do programa"
        : "Complete seus dados pessoais";
  }
}

function rotuloBotaoPrincipal(
  resumo: ResumoCadastroDinamico,
  temAjustes: boolean,
  soFoto: boolean,
  fotoEnviada: boolean
): string {
  if (resumo.lacunas.length === 0) {
    return temAjustes
      ? "Salvar ajustes e confirmar"
      : "Está tudo certo, confirmar";
  }
  if (soFoto) {
    if (resumo.precisaConfirmar && fotoEnviada) return "Confirmar cadastro";
    return fotoEnviada ? "Concluir" : "Fechar";
  }
  if (resumo.lacunas.length === 1 && !temAjustes) {
    if (resumo.lacunas[0].id === "endereco") return "Salvar endereço";
    if (resumo.lacunas[0].id === "disponibilidade") return "Salvar horários";
  }
  return "Salvar alterações";
}

function extrairEnderecoFormData(formData: FormData): FormData {
  const out = new FormData();
  for (const campo of END_CAMPOS) {
    const chave = `${END_PREFIX}${campo}`;
    if (formData.has(chave)) {
      out.set(campo, String(formData.get(chave) ?? ""));
    }
  }
  return out;
}

export function CadastroDinamicoModal({
  open,
  onOpenChange,
  resumo,
  dadosIniciais,
  perfilHref,
}: CadastroDinamicoModalProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const fileRef = useRef<HTMLInputElement>(null);

  const [salvando, setSalvando] = useState(false);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [gruposEditando, setGruposEditando] = useState<LacunaCadastroId[]>([]);

  // Estados controlados dos grupos editáveis
  const [whatsapp, setWhatsapp] = useState(formatWhatsApp(dadosIniciais.whatsapp));
  const [disponibilidade, setDisponibilidade] = useState<Disponibilidade | null>(
    dadosIniciais.disponibilidade
  );
  const [fotoPath, setFotoPath] = useState<string | null>(dadosIniciais.avatarPath);
  const [fotoUrl, setFotoUrl] = useState<string | null>(dadosIniciais.avatarUrl);
  const [bio, setBio] = useState(dadosIniciais.bio ?? "");

  // Adulto: dados pessoais
  const [dataNascimento, setDataNascimento] = useState(
    dadosIniciais.dataNascimento ?? ""
  );
  const [genero, setGenero] = useState<string>(dadosIniciais.genero ?? "");
  const [origem, setOrigem] = useState(dadosIniciais.origem ?? "");
  const [motivacao, setMotivacao] = useState(dadosIniciais.motivacao ?? "");
  const [prefGeneroPar, setPrefGeneroPar] = useState<string>(
    dadosIniciais.prefGeneroPar ?? ""
  );
  const [consentLgpd, setConsentLgpd] = useState(
    Boolean(dadosIniciais.consentLgpdEm)
  );

  // Jovem: ficha do programa
  const [objetivos, setObjetivos] = useState(dadosIniciais.objetivos ?? "");
  const [escolaridade, setEscolaridade] = useState<string>(
    dadosIniciais.escolaridade ?? ""
  );

  const modoConferencia = resumo.lacunas.length === 0 && resumo.precisaConfirmar;
  const lacunaIds = useMemo(
    () => new Set<LacunaCadastroId>(resumo.lacunas.map((l) => l.id)),
    [resumo.lacunas]
  );
  const gruposAtivos = useMemo(
    () => new Set<LacunaCadastroId>([...lacunaIds, ...gruposEditando]),
    [lacunaIds, gruposEditando]
  );

  const soFotoSemAjuste =
    resumo.lacunas.length === 1 &&
    resumo.lacunas[0].id === "foto" &&
    gruposEditando.length === 0;

  function alternarAjuste(id: LacunaCadastroId) {
    setGruposEditando((atual) =>
      atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]
    );
  }

  async function trocarFoto(file: File) {
    setErro(null);
    if (file.size > AVATAR_MAX_BYTES) {
      const msg = avisoImagemGrande(file.size);
      setErro(msg);
      toast.error(msg);
      return;
    }
    setUploadingFoto(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
      const path = `${dadosIniciais.profileId}/${novoUuid()}.${ext}`;
      if (!demoAtivoClient()) {
        const { error } = await supabase.storage
          .from("avatares")
          .upload(path, file, { contentType: file.type });
        if (error) {
          const msg = "Não foi possível enviar a foto. Tente de novo.";
          setErro(msg);
          toast.error(msg);
          return;
        }
      }
      const res =
        resumo.modo === "jovem"
          ? await setAvatarJovem(path)
          : await setAvatarPath(path);
      if ("error" in res && res.error) {
        setErro(res.error);
        toast.error(res.error);
        return;
      }
      setFotoPath(path);
      setFotoUrl(avatarPublicUrl(path));
      toast.success("Foto atualizada.");
      router.refresh();
    } catch {
      const msg = "Sem conexão. Tente de novo.";
      setErro(msg);
      toast.error(msg);
    } finally {
      setUploadingFoto(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);

    if (soFotoSemAjuste && !resumo.precisaConfirmar) {
      onOpenChange(false);
      return;
    }

    const formRaw = new FormData(e.currentTarget);
    setSalvando(true);
    let algumSalvou = false;
    let enderecoSalvoNesteSubmit = false;

    try {
      // 1. Endereço civil: FormData isolado para nunca tocar em profiles.cidade/uf
      if (gruposAtivos.has("endereco")) {
        const endRes = await salvarMeuEnderecoCivil(
          extrairEnderecoFormData(formRaw)
        );
        if ("error" in endRes) {
          setErro(endRes.error);
          return;
        }
        algumSalvou = true;
        enderecoSalvoNesteSubmit = true;
      }

      // 2. Campos de profiles (e disponibilidade do adulto mentor) via patch parcial
      const precisaUpdatePerfil =
        gruposAtivos.has("whatsapp") ||
        gruposAtivos.has("bio") ||
        (resumo.modo === "adulto" &&
          (gruposAtivos.has("dados_pessoais") ||
            gruposAtivos.has("disponibilidade")));

      if (precisaUpdatePerfil) {
        const perfilFd = new FormData();
        if (gruposAtivos.has("whatsapp")) {
          perfilFd.set("whatsapp", whatsapp);
        }
        if (gruposAtivos.has("bio")) {
          perfilFd.set("bio", bio);
        }
        if (resumo.modo === "adulto" && gruposAtivos.has("dados_pessoais")) {
          perfilFd.set("data_nascimento", dataNascimento);
          perfilFd.set("genero", genero || SENTINEL_VAZIO);
          perfilFd.set("origem", origem);
          perfilFd.set("motivacao", motivacao);
          if (dadosIniciais.ehMentor) {
            perfilFd.set("pref_genero_par", prefGeneroPar || SENTINEL_VAZIO);
          }
          if (!dadosIniciais.consentLgpdEm && consentLgpd) {
            perfilFd.set("consent_lgpd", "on");
          }
        }
        if (resumo.modo === "adulto" && gruposAtivos.has("disponibilidade")) {
          perfilFd.set(
            "disponibilidade",
            JSON.stringify(disponibilidade ?? { celulas: [] })
          );
          // Preserva campos irmãos da ficha de mentor porque camposMentor em
          // updateMeuPerfil espera o conjunto completo de mentor_profiles.
          perfilFd.set(
            "experiencia_previa",
            dadosIniciais.mentorExperienciaPrevia ?? ""
          );
          perfilFd.set(
            "formacao_externa",
            dadosIniciais.mentorFormacaoExterna ?? ""
          );
        }

        const perfilRes = await updateMeuPerfil(perfilFd);
        if ("error" in perfilRes && perfilRes.error) {
          setErro(perfilRes.error);
          if (algumSalvou) router.refresh();
          return;
        }
        algumSalvou = true;
      }

      // 3. Disponibilidade do jovem (RPC própria)
      if (resumo.modo === "jovem" && gruposAtivos.has("disponibilidade")) {
        const dispRes = await salvarDisponibilidadeJovem(disponibilidade);
        if ("error" in dispRes && dispRes.error) {
          setErro(dispRes.error);
          if (algumSalvou) router.refresh();
          return;
        }
        algumSalvou = true;
      }

      // 4. Ficha do programa do jovem (RPC jovem_update_ficha)
      if (resumo.modo === "jovem" && gruposAtivos.has("dados_pessoais")) {
        const fichaFd = new FormData();
        fichaFd.set("objetivos", objetivos);
        fichaFd.set("motivacao", motivacao);
        fichaFd.set("escolaridade", escolaridade || SENTINEL_VAZIO);
        const fichaRes = await salvarFichaJovem(fichaFd);
        if ("error" in fichaRes && fichaRes.error) {
          setErro(fichaRes.error);
          if (algumSalvou) router.refresh();
          return;
        }
        algumSalvou = true;
      }

      function lacunaFechada(id: LacunaCadastroId): boolean {
        switch (id) {
          case "endereco":
            return (
              enderecoSalvoNesteSubmit ||
              enderecoCivilCompleto(dadosIniciais.endereco)
            );
          case "whatsapp":
            return Boolean(whatsapp.trim());
          case "bio":
            return Boolean(bio.trim());
          case "foto":
            return Boolean(fotoPath);
          case "disponibilidade":
            return !disponibilidadeVazia(disponibilidade);
          case "dados_pessoais":
            if (resumo.modo === "jovem") {
              return Boolean(
                objetivos.trim() && motivacao.trim() && escolaridade
              );
            }
            return Boolean(
              dataNascimento &&
                genero &&
                origem.trim() &&
                motivacao.trim() &&
                (dadosIniciais.consentLgpdEm || consentLgpd) &&
                (!dadosIniciais.ehMentor || prefGeneroPar)
            );
        }
      }

      // 5. Carimbo de confirmação só no modo conferência explícito ou quando
      // todas as lacunas acionáveis do modal foram efetivamente fechadas.
      const todasLacunasFechadas = resumo.lacunas.every((l) =>
        lacunaFechada(l.id)
      );
      let confirmou = false;
      if (
        resumo.precisaConfirmar &&
        (modoConferencia || todasLacunasFechadas)
      ) {
        const confRes = await confirmarMeuCadastro();
        if ("error" in confRes) {
          setErro(confRes.error);
          if (algumSalvou) router.refresh();
          return;
        }
        confirmou = true;
      }

      if (algumSalvou || confirmou) {
        const mensagemSucesso =
          modoConferencia && gruposEditando.length === 0
            ? "Cadastro confirmado."
            : resumo.lacunas.length === 1 &&
                resumo.lacunas[0].id === "endereco" &&
                gruposEditando.length === 0
              ? "Endereço salvo."
              : "Cadastro atualizado.";
        toast.success(mensagemSucesso);
        onOpenChange(false);
        router.refresh();
      } else {
        onOpenChange(false);
      }
    } catch {
      setErro("Sem conexão. Tente de novo.");
      if (algumSalvou) router.refresh();
    } finally {
      setSalvando(false);
    }
  }

  function renderEditorGrupo(id: LacunaCadastroId) {
    switch (id) {
      case "endereco":
        return (
          <div className="space-y-3">
            {resumo.modo === "jovem" && (
              <p className="text-xs text-muted-foreground">
                Seu endereço pessoal é usado apenas pela coordenação do programa.
                Não aparece para colegas e não altera os dados do responsável.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <EnderecoCivilFields
                prefix={END_PREFIX}
                defaults={dadosIniciais.endereco}
              />
            </div>
          </div>
        );

      case "whatsapp":
        return (
          <div className="space-y-2">
            <Label htmlFor="cdm-whatsapp">WhatsApp</Label>
            <Input
              id="cdm-whatsapp"
              name="cdm_whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={15}
              value={whatsapp}
              onChange={(ev) => setWhatsapp(maskWhatsApp(ev.target.value))}
              placeholder="(11) 91234-5678"
            />
          </div>
        );

      case "disponibilidade":
        return (
          <CampoDisponibilidade
            value={disponibilidade}
            onChange={setDisponibilidade}
          />
        );

      case "foto":
        return (
          <div className="flex flex-wrap items-center gap-4">
            <Avatar
              nome={dadosIniciais.nomeExibicao}
              papel={papelVisualDe(dadosIniciais.papel, dadosIniciais.ehMentor)}
              src={fotoUrl}
              size={64}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs text-muted-foreground">
                {fotoPath
                  ? "Foto enviada. Você pode trocar quando quiser."
                  : "Envie uma foto nítida do seu rosto (PNG, JPG ou WebP até 10 MB)."}
              </p>
              <input
                ref={fileRef}
                type="file"
                accept={AVATAR_ACCEPT}
                aria-label="Escolher foto de perfil"
                className="hidden"
                onChange={(ev) => {
                  const f = ev.target.files?.[0];
                  if (f) void trocarFoto(f);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingFoto || salvando}
                onClick={() => fileRef.current?.click()}
              >
                <Camera size={15} aria-hidden />
                {uploadingFoto
                  ? "Enviando foto…"
                  : fotoPath
                    ? "Trocar foto"
                    : "Escolher foto"}
              </Button>
            </div>
          </div>
        );

      case "bio":
        return (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="cdm-bio">Sobre você</Label>
              <span
                aria-hidden
                className="text-xs tabular-nums text-muted-foreground"
              >
                {bio.length}/1.000
              </span>
            </div>
            <Textarea
              id="cdm-bio"
              name="cdm_bio"
              rows={3}
              maxLength={1000}
              value={bio}
              onChange={(ev) => setBio(ev.target.value)}
              placeholder={
                resumo.modo === "jovem"
                  ? "O que você estuda, o que curte fazer e o que quer aprender na mentoria."
                  : "Um pouco da sua trajetória e do que você gosta de compartilhar."
              }
            />
          </div>
        );

      case "dados_pessoais":
        if (resumo.modo === "jovem") {
          return (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="cdm-objetivos">
                  Seus objetivos com a mentoria
                </Label>
                <Textarea
                  id="cdm-objetivos"
                  name="cdm_objetivos"
                  rows={3}
                  maxLength={2000}
                  value={objetivos}
                  onChange={(ev) => setObjetivos(ev.target.value)}
                  placeholder="O que você quer alcançar no programa"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cdm-motivacao-jovem">
                  O que te motiva a participar
                </Label>
                <Textarea
                  id="cdm-motivacao-jovem"
                  name="cdm_motivacao_jovem"
                  rows={3}
                  maxLength={2000}
                  value={motivacao}
                  onChange={(ev) => setMotivacao(ev.target.value)}
                  placeholder="O que te trouxe até aqui"
                />
              </div>
              <CampoEscolaridade
                id="cdm-escolaridade"
                value={escolaridade}
                onChange={(v) =>
                  setEscolaridade(v === SENTINEL_VAZIO ? "" : v)
                }
              />
            </div>
          );
        }
        return (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoNascimento
                id="cdm-nascimento"
                value={dataNascimento}
                onChange={setDataNascimento}
              />
              <CampoGenero
                id="cdm-genero"
                value={genero}
                onChange={(v) => setGenero(v === SENTINEL_VAZIO ? "" : v)}
              />
              <div className="space-y-2">
                <Label htmlFor="cdm-origem">Como você chegou ao programa</Label>
                <Input
                  id="cdm-origem"
                  name="cdm_origem"
                  maxLength={300}
                  value={origem}
                  onChange={(ev) => setOrigem(ev.target.value)}
                  placeholder="Indicação, ONG parceira, rede social…"
                />
              </div>
              {dadosIniciais.ehMentor && (
                <CampoPrefGenero
                  id="cdm-pref-genero"
                  value={prefGeneroPar}
                  onChange={(v) =>
                    setPrefGeneroPar(v === SENTINEL_VAZIO ? "" : v)
                  }
                />
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="cdm-motivacao">O que te traz ao programa</Label>
              <Textarea
                id="cdm-motivacao"
                name="cdm_motivacao"
                rows={2}
                maxLength={2000}
                value={motivacao}
                onChange={(ev) => setMotivacao(ev.target.value)}
                placeholder="Sua motivação para participar da mentoria"
              />
            </div>
            {dadosIniciais.consentLgpdEm ? (
              <CampoConsentimento carimbadoEm={dadosIniciais.consentLgpdEm} />
            ) : (
              <CheckboxLinha
                name="cdm_consent_lgpd"
                checked={consentLgpd}
                onCheckedChange={(marcado) => setConsentLgpd(marcado)}
              >
                <span className="text-sm">
                  Concordo com o uso dos dados do meu cadastro no programa
                  (LGPD).
                </span>
              </CheckboxLinha>
            )}
          </div>
        );
    }
  }

  function renderResumoValor(id: LacunaCadastroId): React.ReactNode {
    switch (id) {
      case "endereco": {
        const texto = formatarEnderecoResumo(dadosIniciais.endereco);
        return (
          <div className="flex flex-wrap items-center gap-2">
            <span>{texto ?? "Não informado"}</span>
            {dadosIniciais.endereco?.sem_cep_br === true && (
              <Badge variant="outline" className="text-[11px] font-normal">
                Exterior (sem CEP BR)
              </Badge>
            )}
          </div>
        );
      }
      case "whatsapp":
        return formatWhatsApp(dadosIniciais.whatsapp) || "Não informado";
      case "disponibilidade":
        return (
          disponibilidadeTexto(dadosIniciais.disponibilidade) || "Não informada"
        );
      case "foto":
        return (
          <span className="inline-flex items-center gap-2">
            <Avatar
              nome={dadosIniciais.nomeExibicao}
              papel={papelVisualDe(dadosIniciais.papel, dadosIniciais.ehMentor)}
              src={fotoUrl}
              size={28}
            />
            <span>{fotoPath ? "Foto cadastrada" : "Sem foto"}</span>
          </span>
        );
      case "bio":
        return dadosIniciais.bio?.trim() || "Não informada";
      case "dados_pessoais": {
        if (resumo.modo === "jovem") {
          const escLabel = dadosIniciais.escolaridade
            ? ESCOLARIDADE_LABELS[dadosIniciais.escolaridade]
            : null;
          const partes = [
            escLabel ? `Escolaridade: ${escLabel}` : null,
            dadosIniciais.objetivos?.trim()
              ? `Objetivos: ${dadosIniciais.objetivos.trim()}`
              : null,
            dadosIniciais.motivacao?.trim()
              ? `Motivação: ${dadosIniciais.motivacao.trim()}`
              : null,
          ].filter(Boolean);
          return partes.length ? partes.join(" · ") : "Preenchido";
        }
        const partes = [
          dadosIniciais.dataNascimento
            ? `Nascimento: ${formatDate(dadosIniciais.dataNascimento)}`
            : null,
          dadosIniciais.genero
            ? `Gênero: ${GENERO_LABELS[dadosIniciais.genero]}`
            : null,
          dadosIniciais.origem?.trim()
            ? `Origem: ${dadosIniciais.origem.trim()}`
            : null,
          dadosIniciais.ehMentor && dadosIniciais.prefGeneroPar
            ? `Preferência de par: ${PREF_GENERO_LABELS[dadosIniciais.prefGeneroPar]}`
            : null,
          dadosIniciais.consentLgpdEm
            ? `LGPD: ${formatDate(dadosIniciais.consentLgpdEm)}`
            : null,
        ].filter(Boolean);
        return partes.length ? partes.join(" · ") : "Preenchido";
      }
    }
  }

  function renderListaConferencia(grupos: LacunaCadastroId[]) {
    return (
      <dl className="divide-y divide-border/60">
        {grupos.map((id) => {
          const editando = gruposEditando.includes(id);
          const rotulo = rotuloGrupo(id, resumo.modo);
          return (
            <div key={id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    {rotulo}
                  </dt>
                  {!editando && (
                    <dd className="text-sm text-foreground [overflow-wrap:anywhere]">
                      {renderResumoValor(id)}
                    </dd>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => alternarAjuste(id)}
                  className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
                >
                  <PencilSimple size={14} aria-hidden />
                  {editando ? "Cancelar ajuste" : "Ajustar"}
                </Button>
              </div>
              {editando && (
                <div className="mt-3 rounded-lg border border-border/80 bg-card p-3.5">
                  {renderEditorGrupo(id)}
                </div>
              )}
            </div>
          );
        })}
      </dl>
    );
  }

  const textoBotaoPrincipal = rotuloBotaoPrincipal(
    resumo,
    gruposEditando.length > 0,
    soFotoSemAjuste,
    Boolean(fotoPath)
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>{tituloModal(resumo)}</DialogTitle>
          <DialogDescription>
            {modoConferencia
              ? "A coordenação pré-preencheu seus dados. Confirme se está tudo certo ou ajuste o que precisar."
              : resumo.modo === "jovem"
                ? "Preencha apenas o que falta no seu cadastro. O que já está preenchido continua salvo."
                : "Preencha apenas os itens pendentes. Seus dados já salvos não serão alterados."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-5">
          {erro && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger-text)]"
            >
              {erro}
            </div>
          )}

          {modoConferencia ? (
            <div className="rounded-xl border border-border/80 bg-muted/20 p-4">
              {renderListaConferencia(resumo.gruposParaConferir)}
            </div>
          ) : (
            <>
              <div className="space-y-5">
                {resumo.lacunas.map((lacuna) => (
                  <section
                    key={lacuna.id}
                    aria-label={rotuloGrupo(lacuna.id, resumo.modo)}
                    className="space-y-3"
                  >
                    <SecaoFicha>
                      {rotuloGrupo(lacuna.id, resumo.modo)}
                    </SecaoFicha>
                    {renderEditorGrupo(lacuna.id)}
                  </section>
                ))}
              </div>

              {resumo.precisaConfirmar && resumo.gruposParaConferir.length > 0 && (
                <details className="group rounded-xl border border-border/80 bg-muted/20 p-3.5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-foreground">
                    <span>
                      Dados já preenchidos pela coordenação (conferir)
                    </span>
                    <CaretDown
                      size={16}
                      aria-hidden
                      className="shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
                    />
                  </summary>
                  <div className="mt-3 border-t border-border/60 pt-3">
                    {renderListaConferencia(resumo.gruposParaConferir)}
                  </div>
                </details>
              )}
            </>
          )}

          <DialogFooter
            sticky
            className="sm:items-center sm:justify-between"
          >
            <Link
              href={perfilHref}
              onClick={() => onOpenChange(false)}
              className="inline-flex min-h-11 items-center text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground sm:min-h-8"
            >
              Abrir perfil completo
            </Link>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <DialogClose render={<Button type="button" variant="outline" />}>
                Fechar
              </DialogClose>
              <Button
                type="submit"
                disabled={salvando || uploadingFoto}
              >
                {modoConferencia && gruposEditando.length === 0 && (
                  <CheckCircle size={16} aria-hidden />
                )}
                {salvando ? "Salvando…" : textoBotaoPrincipal}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
