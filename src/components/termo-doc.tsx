import { CaretDown } from "@phosphor-icons/react/dist/ssr";
import {
  ANEXO_I_PARAGRAFOS,
  ANEXO_I_TITULO,
  AUTORIZACAO_TITULO,
  civisPreview,
  CLAUSULAS_AUTORIZACAO,
  CLAUSULAS_MENTORANDO,
  CLAUSULAS_TERMO,
  dataPorExtenso,
  FECHO_AUTORIZACAO,
  FECHO_MENTORANDO,
  FECHO_TERMO,
  MENTORANDO_TITULO,
  preambuloAutorizacao,
  preambuloMentorando,
  preambuloTermo,
  TERMO_TITULO,
} from "@/lib/documentos/texto";
import type { DadosAutorizacao, DadosCivis } from "@/lib/types";

/** Documento integral do termo de adesão ao trabalho voluntário — extraído
 *  da página /assinar pra reutilizar no passo de termo do onboarding. O que
 *  se lê é exatamente o que se assina: a fonte é documentos/texto, a mesma
 *  que o PDF renderiza. Componente universal (só dados + <details> nativo):
 *  renderiza no servidor na página /assinar e no cliente no wizard. */
export function TermoVoluntarioDoc({
  civis,
  id,
  continuar,
}: {
  /** dados civis da qualificação do signatário — parcial/null vira blank
   *  sublinhado, como no papel (civisPreview) */
  civis?: Partial<DadosCivis> | null;
  /** âncora da seção — /assinar usa "termo" no índice de etapas */
  id?: string;
  /** link de rodapé dentro do documento (ex.: "Continuar para seus dados ↓"
   *  apontando pro bloco do form) — omitido quando não faz sentido */
  continuar?: { href: string; rotulo: string };
}) {
  return (
    <section
      id={id}
      aria-label="Texto completo do termo"
      className="scroll-mt-4 max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-border)]"
    >
      {/* documento integral inline — nada de scroll interno cortando
          cláusula no meio */}
      <div className="sm:px-8 sm:py-6">
        {/* text-left no mobile — a ~46ch o justificado gera rios de espaço
            em pt-BR; a partir de sm o alinhamento formal do documento volta */}
        <div className="space-y-4 font-serif text-[15px] leading-relaxed">
          <h2 className="text-center font-bold uppercase tracking-wide">
            {TERMO_TITULO}
          </h2>
          {preambuloTermo(civisPreview(civis)).map((p, i) => (
            <p key={i} className="text-left sm:text-justify">
              {p}
            </p>
          ))}
          {CLAUSULAS_TERMO.map(([titulo, paragrafos]) => (
            <div key={titulo} className="space-y-2">
              <h3 className="font-bold uppercase">{titulo}</h3>
              {paragrafos.map((p, i) => (
                <p key={i} className="text-left sm:text-justify">
                  {p}
                </p>
              ))}
            </div>
          ))}
          <p className="text-left sm:text-justify">{FECHO_TERMO}</p>
          {/* o anexo é transcrição legal de apoio — <details> nativo tira
              meia página de lei do caminho sem esconder que ela existe;
              título e parágrafos seguem verbatim a fonte oficial */}
          <details className="group/anexo border-t border-border pt-4">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-lg text-sm font-medium transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <CaretDown
                size={16}
                aria-hidden
                className="shrink-0 text-muted-foreground transition-transform group-open/anexo:rotate-180"
              />
              Anexo I · transcrição integral da Lei nº 9.608/1998
            </summary>
            <div className="mt-3 space-y-3">
              <h3 className="text-center font-bold uppercase">
                {ANEXO_I_TITULO}
              </h3>
              {ANEXO_I_PARAGRAFOS.map((p, i) => (
                <p key={i} className="text-left sm:text-justify">
                  {p}
                </p>
              ))}
            </div>
          </details>
        </div>
        {continuar && (
          <p className="mt-6 border-t border-border pt-5 text-center font-sans">
            <a
              href={continuar.href}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground underline decoration-[var(--brand-lime)] decoration-2 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              {continuar.rotulo}
            </a>
          </p>
        )}
      </div>
    </section>
  );
}

/** Documento integral da autorização do responsável (0070) — assinada pelo
 *  responsável legal no link público. Gramática própria (sans, mais leve
 *  que o serif dos termos): morava inline na página /assinar/[token] e
 *  veio pra cá pra o preview vivo interpolar parentesco e civis enquanto
 *  a pessoa digita (REALIZA-497) — mesma fonte única documentos/texto. */
export function AutorizacaoDoc({
  dados,
  id,
  continuar,
}: {
  /** dados do preview — mentorado pelo nome + responsável com blanks
   *  sublinhados onde a digitação ainda não chegou */
  dados: DadosAutorizacao;
  id?: string;
  continuar?: { href: string; rotulo: string };
}) {
  return (
    <section
      id={id}
      className="scroll-mt-4 max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:p-8 sm:shadow-[var(--shadow-border)]"
    >
      <h2 className="text-center text-sm font-semibold uppercase tracking-[0.06em]">
        {AUTORIZACAO_TITULO}
      </h2>
      <div className="mt-5 space-y-3 text-sm leading-relaxed">
        {preambuloAutorizacao(dados).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        {CLAUSULAS_AUTORIZACAO.map(([titulo, paragrafos]) => (
          <div key={titulo} className="pt-1">
            <h3 className="font-semibold">{titulo}</h3>
            {paragrafos.map((p) => (
              <p key={p} className="mt-1.5">
                {p}
              </p>
            ))}
          </div>
        ))}
        <p>{FECHO_AUTORIZACAO}</p>
        <p>{dataPorExtenso(new Date())}</p>
      </div>
      {continuar && (
        <p className="mt-6 border-t border-border pt-5 text-center">
          <a
            href={continuar.href}
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground underline decoration-[var(--brand-lime)] decoration-2 underline-offset-4 transition-colors hover:decoration-foreground"
          >
            {continuar.rotulo}
          </a>
        </p>
      )}
    </section>
  );
}

/** Documento integral do termo de adesão e participação do(a) mentorado(a)
 *  — o jovem assina. Mesma gramática visual do TermoVoluntarioDoc (serif,
 *  cláusulas, fecho + data por extenso, link de continuar): um doc só, duas
 *  portas de entrada (/assinar/[token] e o passo de termo do onboarding do
 *  jovem). A autorização do responsável não entra aqui — ela é assinada por
 *  fora, no link público. */
export function TermoMentorandoDoc({
  civis,
  id,
  continuar,
}: {
  civis?: Partial<DadosCivis> | null;
  id?: string;
  continuar?: { href: string; rotulo: string };
}) {
  return (
    <section
      id={id}
      aria-label="Texto completo do termo"
      className="scroll-mt-4 max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-border)]"
    >
      <div className="sm:px-8 sm:py-6">
        <div className="space-y-4 font-serif text-[15px] leading-relaxed">
          <h2 className="text-center font-bold uppercase tracking-wide">
            {MENTORANDO_TITULO}
          </h2>
          {preambuloMentorando(civisPreview(civis)).map((p, i) => (
            <p key={i} className="text-left sm:text-justify">
              {p}
            </p>
          ))}
          {CLAUSULAS_MENTORANDO.map(([titulo, paragrafos]) => (
            <div key={titulo} className="space-y-2">
              <h3 className="font-bold uppercase">{titulo}</h3>
              {paragrafos.map((p, i) => (
                <p key={i} className="text-left sm:text-justify">
                  {p}
                </p>
              ))}
            </div>
          ))}
          <p className="text-left sm:text-justify">{FECHO_MENTORANDO}</p>
          <p className="text-left sm:text-justify">
            {dataPorExtenso(new Date())}
          </p>
        </div>
        {continuar && (
          <p className="mt-6 border-t border-border pt-5 text-center font-sans">
            <a
              href={continuar.href}
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-foreground underline decoration-[var(--brand-lime)] decoration-2 underline-offset-4 transition-colors hover:decoration-foreground"
            >
              {continuar.rotulo}
            </a>
          </p>
        )}
      </div>
    </section>
  );
}
