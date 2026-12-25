"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleNotch } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { setPessoaRole } from "@/lib/actions";
import { EscopoAuxiliarDialog } from "@/components/escopo-auxiliar-dialog";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const ROLE_LABEL: Record<string, string> = {
  sem_papel: "Sem papel",
  mentor_dpp: "Mentor DPP",
  mentor_especialista: "Mentor especialista",
  // composto (REALIZA-262): existe desde antes nos dados (profile_papeis) —
  // o select materializa o híbrido que a área de pessoas não sabia nomear
  mentor_hibrido: "Mentor DPP + especialista",
  supervisor: "Auxiliar executivo",
  coordenacao: "Coordenação",
  // só pro trigger fechado quando a row já é mentorado (login do jovem,
  // 0066) — não é SelectItem: o papel vem do vínculo mentorados.profile_id,
  // setPessoaRole recusa atribuí-lo por aqui
  mentorado: "Mentorado",
};

/** Verbo do botão que confirma a troca. */
const ACAO_PAPEL: Record<string, string> = {
  sem_papel: "Remover o papel",
  mentor_dpp: "Tornar mentor DPP",
  mentor_especialista: "Tornar mentor especialista",
  mentor_hibrido: "Tornar DPP + especialista",
  coordenacao: "Dar acesso de coordenação",
  supervisor: "Tornar auxiliar executivo",
};

const APAGA_FICHA_MENTOR =
  "A ficha de mentor é apagada (capacidade, disponibilidade, termo e formação) e não volta.";

export function RoleSelect({ profileId, role, papeis, nome }: { profileId: string; role: string | null; papeis?: string[] | null; nome?: string }) {
  // o valor mostrado é composto: primário + secundários de mentor juntos —
  // sem isso o híbrido aparecia só como "Mentor DPP" e o dropdown não
  // admitia o estado que o banco já guardava
  const hibrido =
    !!papeis?.includes("mentor_dpp") && !!papeis?.includes("mentor_especialista");
  const valor = hibrido ? "mentor_hibrido" : (role ?? "sem_papel");
  // setPessoaRole apaga o mentor_profiles quando nenhum papel de mentor sobra
  const ehMentor = [role, ...(papeis ?? [])].some((p) => p?.startsWith("mentor_"));
  const [pending, start] = useTransition();
  // papel escolhido e ainda não aplicado: a consequência aparece na própria
  // janela e só o botão com o verbo grava
  const [escolha, setEscolha] = useState<string | null>(null);
  // auxiliar executivo pede o escopo (REALIZA-32): "só as duplas dele" ou
  // "toda a turma" — o dialog aplica papel + escopo juntos
  const [escopoAux, setEscopoAux] = useState(false);
  const router = useRouter();
  const quem = nome ?? "A pessoa";

  function aplicar(v: string) {
    start(async () => {
      try {
        const res = await setPessoaRole(profileId, v === "sem_papel" ? null : v);
        if (res?.error) toast.error(res.error);
        else {
          // papel aplica na hora — o toast declara o efeito junto com o novo papel
          const sujeito = nome ? `${nome} agora é` : "Papel atualizado para";
          toast.success(`${sujeito} ${ROLE_LABEL[v] ?? v}. O acesso muda na hora.`);
          setEscolha(null);
          router.refresh();
        }
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  const paraMentor = !!escolha?.startsWith("mentor_");
  const consequencia = [
    escolha === "coordenacao" &&
      "Passa a ver e editar tudo: dados sensíveis, documentos e assinaturas. Confirme só se a pessoa faz parte da equipe.",
    escolha === "sem_papel" && `${quem} deixa de ver o programa. O cadastro fica.`,
    escolha && ehMentor && !paraMentor && APAGA_FICHA_MENTOR,
    valor === "mentor_hibrido" &&
      paraMentor &&
      "Sai de uma das trilhas. A ficha de mentor continua.",
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-3">
      <Select
        value={escolha ?? valor}
        disabled={pending}
        // sem items o trigger fechado mostra o enum cru ("mentor_especialista")
        items={ROLE_LABEL}
        onValueChange={(v) => {
          const novo = v ?? "sem_papel";
          if (novo === "supervisor" && role !== "supervisor") {
            setEscolha(null);
            setEscopoAux(true);
          } else setEscolha(novo === valor ? null : novo);
        }}
      >
        <SelectTrigger aria-label="Papel" aria-busy={pending} className="h-11 text-xs md:h-8">
          {pending && <CircleNotch size={13} className="animate-spin text-muted-foreground" />}
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="sem_papel">Sem papel</SelectItem>
          <SelectItem value="mentor_dpp">Mentor DPP</SelectItem>
          <SelectItem value="mentor_especialista">Mentor especialista</SelectItem>
          <SelectItem value="mentor_hibrido">Mentor DPP + especialista</SelectItem>
          <SelectItem value="supervisor">Auxiliar executivo</SelectItem>
          <SelectItem value="coordenacao">Coordenação</SelectItem>
        </SelectContent>
      </Select>

      {escolha && (
        <>
          <div role="status" className="space-y-1 text-sm">
            {consequencia.map((c) => (
              <p key={c}>{c}</p>
            ))}
            {!consequencia.length && (
              <p className="text-muted-foreground">O acesso muda na hora.</p>
            )}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setEscolha(null)}>
              Voltar
            </Button>
            <Button disabled={pending} onClick={() => aplicar(escolha)}>
              {pending && <CircleNotch className="animate-spin" />}
              {ACAO_PAPEL[escolha]}
            </Button>
          </div>
        </>
      )}

      <EscopoAuxiliarDialog
        profileId={profileId}
        nome={nome}
        atribuir
        aviso={ehMentor ? APAGA_FICHA_MENTOR : undefined}
        open={escopoAux}
        onOpenChange={setEscopoAux}
      />
    </div>
  );
}
