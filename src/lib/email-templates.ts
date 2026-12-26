import { SITE_URL } from "@/lib/email";
import type { ComunicadoPrioridade } from "@/lib/types";
import { vozChamado } from "@/lib/types";

// hex equivalentes das CSS vars da marca (globals.css) — e-mail não herda
// tokens, e cliente de e-mail só garante inline CSS
const INK = "#323232";
const LIME = "#a0c644"; // --brand-lime hsl(78 56% 53%)
const LIME_CLARO = "#b8d85f";
const AMARELO = "#ffd531"; // ponto do logo — --role-mentorado
const FUNDO = "#f5f5f6";
// texto secundário sobre branco precisa de 4,5:1; o claro fica só no rodapé ink
const MUTED = "#62626b";
const MUTED_NO_INK = "#b4b4bc";
const BORDA = "#ececef";
const CARD_SUAVE = "#fafafa";
const DANGER = "#c8321f";
const DANGER_BG = "#fdf0ee";
const WARN = "#b07a05";
const WARN_BG = "#fdf6e4";
const FONT = "'Mitr','Segoe UI',Helvetica,Arial,sans-serif";
/** Logo no bucket público do Supabase Storage — e-mail não depende do
 *  deploy do app pra carregar a marca. Override por EMAIL_LOGO_URL. */
const LOGO_BRANCO_URL =
  process.env.EMAIL_LOGO_URL ??
  "https://yhjzmxleotahijinjepl.supabase.co/storage/v1/object/public/email-assets/logo-realiza-branco.png";

/** Escape HTML — conteúdo digitado pela coordenação vai pra HTML de e-mail;
 *  exportada pro digest (relatorios/digest.ts), que monta o próprio corpo
 *  em vez de um template fechado daqui. */
export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Primeiro nome, ou "" quando o cadastro está sem nome. */
function primeiro(nome: string | null | undefined): string {
  return (nome ?? "").trim().split(/\s+/)[0] ?? "";
}

function p(html: string): string {
  return `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${INK};">${html}</p>`;
}

function oi(nome: string | null | undefined): string {
  const n = primeiro(nome);
  return p(n ? `Oi, ${esc(n)}!` : "Oi!");
}

const QUEM_SOMOS =
  "Quem escreve é o Instituto Realiza.vc, que organiza o Programa de Mentoria Social.";

function paragrafos(texto: string): string {
  return texto
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${INK};">${esc(p)}</p>`
    )
    .join("");
}

/** Casca única dos e-mails do sistema — card branco 600px sobre fundo
 *  cinza, com barra lime no topo, logo oficial (imagem) no header, título,
 *  conteúdo, CTA pill e rodapé ink com o logo branco. Só tabelas + CSS
 *  inline: o que o Gmail/Outlook respeitam. `tagline` vira o eyebrow sobre
 *  o título e `preheader` é o texto de prévia que a caixa de entrada mostra. */
export function emailLayout({
  titulo,
  conteudoHtml,
  ctaLabel,
  ctaHref,
  tagline,
  preheader,
  rodapeExtra,
}: {
  titulo: string;
  conteudoHtml: string;
  ctaLabel: string;
  ctaHref: string;
  tagline?: string;
  /** prévia da caixa de entrada: sem nome completo nem conteúdo de relato */
  preheader: string;
  rodapeExtra?: string;
}): string {
  const ctaRender = `<div style="text-align:center;margin:30px 0 8px;"><a href="${esc(ctaHref)}" target="_blank" style="display:inline-block;background:${LIME};color:${INK};text-decoration:none;font-family:${FONT};font-weight:600;padding:15px 34px;border-radius:999px;font-size:16px;letter-spacing:0.2px;box-shadow:0 2px 6px rgba(50,50,50,0.16);">${esc(ctaLabel)}</a></div>`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${esc(titulo)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Mitr:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  @media screen and (max-width:620px) {
    .email-header { padding:24px 22px 16px !important; }
    .email-body { padding:24px 22px !important; }
    .email-legal { padding:16px 22px 24px !important; }
    .email-extra { padding:0 22px 20px !important; }
    .email-logo { width:128px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${FUNDO};font-family:${FONT};color:${INK};-webkit-text-size-adjust:100%;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(preheader)}${"&#847;&zwnj;&nbsp;".repeat(80)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${FUNDO}" style="background:${FUNDO};">
<tr><td align="center" style="padding:32px 12px 0;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid ${BORDA};box-shadow:0 4px 24px rgba(0,0,0,0.06);">
    <tr>
      <td class="email-header" bgcolor="${INK}" style="background:${INK};padding:26px 36px 18px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td valign="top">
              <img src="${LOGO_BRANCO_URL}" alt="Realiza.vc" width="140" class="email-logo" style="display:block;width:140px;max-width:45%;height:auto;border:0;outline:none;">
              ${
                tagline
                  ? `<p style="margin:7px 0 0;font-family:${FONT};font-size:13px;font-weight:500;line-height:1.4;color:${AMARELO};">${esc(tagline)}</p>`
                  : ""
              }
            </td>
            <td valign="top" align="right" style="padding-left:16px;white-space:nowrap;">
              <span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${AMARELO};margin-left:8px;">&nbsp;</span><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${LIME};">&nbsp;</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr><td style="height:3px;line-height:3px;font-size:1px;background-color:${LIME};background-image:linear-gradient(90deg,${LIME} 0%,${LIME_CLARO} 100%);">&nbsp;</td></tr>
    <tr>
      <td class="email-body" style="padding:28px 36px;font-family:${FONT};font-size:15px;line-height:1.6;color:${INK};">
        <h1 style="margin:0 0 16px;font-family:${FONT};font-size:22px;line-height:1.35;font-weight:700;color:${INK};">${esc(titulo)}</h1>
        ${conteudoHtml}
        ${ctaRender}
      </td>
    </tr>
    <tr><td class="email-extra" style="padding:0 36px 24px;font-size:14px;line-height:1.55;color:${INK};"><p style="margin:0;color:${MUTED};">Equipe Realiza.vc</p></td></tr>
    <tr><td class="email-legal" bgcolor="${INK}" style="background:${INK};padding:20px 36px 24px;font-size:11px;line-height:1.6;color:${MUTED_NO_INK};text-align:center;">
      Instituto Realiza.vc &middot; Mentoria Social &middot; <a href="${esc(SITE_URL)}" style="color:${MUTED_NO_INK};text-decoration:underline;">${esc(SITE_URL.replace(/^https?:\/\//, ""))}</a>
      <br>Dúvidas? Escreva para <a href="mailto:mentoria@realiza.vc" style="color:${MUTED_NO_INK};text-decoration:underline;">mentoria@realiza.vc</a>.
      ${rodapeExtra ? `<br>${rodapeExtra}` : ""}
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

const PRIORIDADE_TEMA: Record<
  ComunicadoPrioridade,
  { texto: string; cor: string; fundo: string } | null
> = {
  urgente: { texto: "Urgente", cor: DANGER, fundo: DANGER_BG },
  importante: { texto: "Importante", cor: WARN, fundo: WARN_BG },
  normal: null,
};

/** Aviso da coordenação — prioridade vira uma faixa sutil com badge (urgente
 *  vermelha, importante âmbar, normal neutra) sobre o corpo em parágrafos. */
export function emailAviso({
  titulo,
  corpo,
  prioridade,
  ctaHref,
}: {
  titulo: string;
  corpo: string;
  prioridade: ComunicadoPrioridade;
  ctaHref?: string;
}): string {
  const tema = PRIORIDADE_TEMA[prioridade] ?? null;
  const faixa = tema
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;">
  <tr>
    <td style="width:5px;background:${tema.cor};border-radius:3px;">&nbsp;</td>
    <td style="padding:11px 16px;background:${tema.fundo};border-radius:0 10px 10px 0;">
      <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;color:${tema.cor};">${tema.texto}</span>
    </td>
  </tr>
</table>`
    : "";
  return emailLayout({
    titulo,
    conteudoHtml: `${faixa}${paragrafos(corpo)}`,
    ctaLabel: "Ler o aviso",
    ctaHref: ctaHref ?? `${SITE_URL}/#avisos`,
    tagline: "Aviso da coordenação",
    preheader: `${tema ? `${tema.texto}: ` : ""}${titulo}: ${corpo.slice(0, 90)}`,
    rodapeExtra:
      "Este aviso também está no painel, na tela inicial.",
  });
}

/** Aviso de material novo — card com chip do tipo + descrição e CTA pro
 *  destino real (documento nativo, arquivo assinado via /api/material ou
 *  o link externo). */
export function emailMaterial({
  titulo,
  descricao,
  tipoLabel,
  ctaHref,
}: {
  titulo: string;
  descricao: string | null;
  tipoLabel: string;
  ctaHref: string;
}): string {
  const card = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 6px;">
  <tr>
    <td style="padding:16px 18px;border:1px solid ${BORDA};border-left:4px solid ${LIME};border-radius:10px;background:${CARD_SUAVE};">
      <span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:${MUTED};">${esc(tipoLabel)}</span>
      <div style="margin-top:4px;font-size:16px;font-weight:700;line-height:1.4;color:${INK};">${esc(titulo)}</div>
      ${
        descricao
          ? `<div style="margin-top:6px;font-size:14px;line-height:1.55;color:${MUTED};">${esc(descricao)}</div>`
          : ""
      }
    </td>
  </tr>
</table>`;
  return emailLayout({
    titulo: `Novo material de apoio: ${titulo}`,
    conteudoHtml: `${p("Chegou um material de apoio novo. Abra quando puder:")}${card}`,
    ctaLabel: "Abrir o material",
    ctaHref,
    tagline: "Materiais de apoio",
    preheader: `Novo material de apoio: ${titulo}${descricao ? `. ${descricao.slice(0, 80)}` : ""}`,
    rodapeExtra:
      "O material também fica guardado em Materiais de apoio, no painel.",
  });
}

/** Link individual de assinatura (coord dispara no lote da /pessoas) — um
 *  e-mail por pessoa porque o link é o fator de posse. `nomePessoa` é o alvo
 *  do documento quando quem recebe não é o signatário (autorização do
 *  responsável → nome do(a) jovem); null = o doc é do próprio destinatário. */
export function emailDocumentoAssinatura({
  docTitulo,
  nomePessoa,
  primeiroNome,
  link,
}: {
  docTitulo: string;
  nomePessoa?: string | null;
  primeiroNome: string;
  link: string;
}): string {
  const nome = primeiro(primeiroNome);
  const titulo = `“${esc(docTitulo)}”`;
  const conteudoHtml =
    p(nome ? `Olá, ${esc(nome)}!` : "Olá!") +
    p(
      nomePessoa
        ? `O documento ${titulo}, de ${esc(nomePessoa)}, está esperando a sua assinatura.`
        : `O documento ${titulo} está esperando a sua assinatura.`
    ) +
    p(
      `${QUEM_SOMOS} ${
        nomePessoa
          ? `Você recebeu este e-mail porque está no cadastro como responsável por ${esc(primeiro(nomePessoa))}.`
          : "Você recebeu este e-mail porque participa do programa."
      }`
    ) +
    p("Os dados já vêm preenchidos. Confira, complete o que faltar e assine com o nome completo. Leva cerca de 1 minuto.");
  return emailLayout({
    titulo: "Falta a sua assinatura",
    conteudoHtml,
    ctaLabel: "Ler e assinar o documento",
    ctaHref: link,
    tagline: "Documento para assinar",
    preheader: "Leia e assine pelo celular ou computador. Leva cerca de 1 minuto.",
    rodapeExtra: `Se o botão não abrir, copie este endereço no navegador:<br><span style="word-break:break-all;">${esc(link)}</span><br>Este link é pessoal. Se ele expirar, peça um novo à coordenação.`,
  });
}

/** Notificação de segurança "senha alterada" — vai pro endereço da conta.
 *  Se não foi a pessoa, o caminho de volta é o login por link de e-mail +
 *  redefinir senha no perfil (o recovery não depende de lembrar a senha). */
export function emailSenhaAlterada({ email }: { email: string }): string {
  return emailLayout({
    titulo: "Sua senha foi alterada",
    tagline: "Segurança da conta",
    conteudoHtml:
      p(`A senha da conta ${email ? `<strong>${esc(email)}</strong> ` : ""}na <strong>Mentoria Social</strong> acabou de ser alterada.`) +
      p("Se foi você, está tudo certo. Não precisa fazer nada.") +
      p("Se <strong>não foi você</strong>, entre pelo link enviado por e-mail, troque a senha no seu perfil e avise a coordenação."),
    ctaLabel: "Entrar na minha conta",
    // /login serve a qualquer papel; o perfil muda de endereço entre jovem e equipe
    // quem já está logado passa direto pro next; /perfil manda o jovem pra casa dele
    ctaHref: `${SITE_URL}/login?next=%2Fperfil${email ? `&e=${encodeURIComponent(email)}` : ""}`,
    preheader: "Se não foi você, entre na conta e troque a senha agora.",
    rodapeExtra:
      "Você está recebendo este e-mail porque a senha da sua conta no Instituto Realiza.vc foi alterada.",
  });
}

/** Notificação "e-mail de acesso mudou" — vai pro endereço ANTIGO (é o
 *  sinal de segurança quando a sessão cai em mãos erradas: quem trocou já
 *  sabe; quem perdeu a conta descobre aqui). */
export function emailEmailAlterado({
  antigo,
  novo,
}: {
  antigo: string;
  novo: string;
}): string {
  return emailLayout({
    titulo: "Seu e-mail de acesso mudou",
    tagline: "Segurança da conta",
    conteudoHtml:
      p(`O e-mail de acesso da sua conta na <strong>Mentoria Social</strong> mudou de <strong>${esc(antigo)}</strong> para <strong>${esc(novo)}</strong>.`) +
      p("Se foi você, está tudo certo. Não precisa fazer nada.") +
      p("Se <strong>não foi você</strong>, sua conta pode estar em risco. Escreva para a coordenação agora."),
    // quem recebe já não entra por este endereço: o caminho é falar com a equipe
    ctaLabel: "Escrever para a coordenação",
    ctaHref: "mailto:mentoria@realiza.vc",
    preheader: "Se não foi você, escreva para a coordenação agora.",
    rodapeExtra:
      "Você está recebendo este e-mail porque o endereço de acesso da sua conta no Instituto Realiza.vc foi alterado.",
  });
}

/** Pedido de ajuda marcado pelo JOVEM na avaliação do encontro (0071) — o
 *  sino pode passar despercebido, então coord + supervisor da dupla levam
 *  o mesmo alerta por e-mail. É canal de segurança de menor: o texto leva
 *  o combinado do programa (responder em 1 dia útil) e o comentário que o
 *  jovem escreveu — nunca o nome do mentor no corpo: comentário livre pode
 *  citá-lo e o e-mail também vai pro supervisor, que já tem acesso pela
 *  RLS, mas a menos dados redundantes melhor pra não virar segunda via do
 *  formulário. */
export function emailApoioJovem({
  jovemNome,
  encontroNumero,
  estrelas,
  comentario,
  duplaId,
  chamadoHref,
  chamadoNumero,
}: {
  jovemNome: string;
  encontroNumero: number;
  estrelas: number;
  comentario: string | null;
  duplaId: string;
  /** 0084: quando o chamado já nasceu na mesma transação, o e-mail leva
   *  direto na fila — senão cai na ficha da dupla como antes. */
  chamadoHref?: string | null;
  chamadoNumero?: string | null;
}): string {
  const estrelasTxt =
    "★".repeat(estrelas) + "☆".repeat(Math.max(0, 5 - estrelas));
  return emailLayout({
    titulo: "Um pedido de ajuda espera resposta",
    tagline: "Canal de segurança",
    conteudoHtml:
      p(`<strong>${esc(jovemNome || "Uma pessoa mentorada")}</strong> avaliou ${encontroNumero > 0 ? `o ${encontroNumero}º encontro` : "um encontro"} e marcou <strong>“preciso de ajuda”</strong>. Responda em até <strong>1 dia útil</strong>.`) +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;background:${DANGER_BG};border-radius:10px;"><tr><td style="padding:14px 16px;font-size:15px;line-height:1.55;color:${INK};">` +
      `<span style="font-size:17px;letter-spacing:1px;color:${DANGER};">${estrelasTxt}</span>` +
      (comentario
        ? `<p style="margin:8px 0 0;font-size:14px;line-height:1.55;color:${INK};">“${esc(comentario)}”</p>`
        : "") +
      `</td></tr></table>` +
      p(chamadoHref
        ? `O chamado ${chamadoNumero ? `<strong>${esc(chamadoNumero)}</strong> ` : ""}já está na fila. Depois de falar com a pessoa, marque o pedido como atendido.`
        : "A página da dupla mostra a avaliação completa. Depois de falar com a pessoa, marque o pedido como atendido."),
    ctaLabel: chamadoHref ? "Responder o pedido" : "Abrir dupla",
    ctaHref: chamadoHref ?? `${SITE_URL}/duplas/${duplaId}`,
    preheader: "Responda em até 1 dia útil.",
    rodapeExtra:
      "Você está recebendo este e-mail porque acompanha a coordenação ou a supervisão do programa.",
  });
}

/** Link do instrumento da jornada pro JOVEM (REALIZA-51 — lote da
 *  coordenação). O e-mail leva só nome + instrumento + link: o token é o
 *  fator de posse, então nada de resposta/dado de outra pessoa no corpo.
 *  Copy "sem senha, no seu tempo" — a entrega que antes ia por WhatsApp
 *  agora tem canal próprio. */
export function emailInstrumentoJovem({
  primeiroNome,
  instrumento,
  link,
}: {
  primeiroNome: string;
  instrumento: string;
  link: string;
}): string {
  return emailLayout({
    titulo: instrumento,
    tagline: "Instrumento da jornada",
    conteudoHtml:
      oi(primeiroNome) +
      p(`Chegou a sua vez de responder <strong>${esc(instrumento)}</strong>, um exercício da sua mentoria.`) +
      p(`Responda no seu tempo pelo botão abaixo. Não precisa de senha nem de cadastro. ${QUEM_SOMOS}`),
    ctaLabel: "Responder o exercício",
    ctaHref: link,
    preheader: "Responda no seu tempo, sem senha.",
    rodapeExtra: `Se o botão não abrir, copie este endereço no navegador:<br><span style="word-break:break-all;">${esc(link)}</span><br>Este link é pessoal e só seu.`,
  });
}

/** Botão do repasse: abre o WhatsApp com a mensagem pronta, pra o mentor
 *  escolher o contato em vez de abrir o formulário que não é dele. */
function hrefRepasse(jovemNome: string, assunto: string, link: string): string {
  const n = primeiro(jovemNome);
  const texto = `Oi${n ? ` ${n}` : ""}! Chegou a sua vez de responder ${assunto}, do Programa de Mentoria Social. É sem senha: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

function rodapeRepasse(link: string): string {
  return `Se preferir outro caminho, copie este endereço e envie:<br><span style="word-break:break-all;">${esc(link)}</span><br>Este link é pessoal de quem vai responder.`;
}

/** Mesma entrega por repasse (decisão da issue): jovem sem e-mail
 *  cadastrado → o link chega ao MENTOR pra repassar. O texto deixa claro
 *  de quem é o exercício — o mentor é canal, não destinatário. */
export function emailInstrumentoRepasseMentor({
  mentorNome,
  jovemNome,
  instrumento,
  link,
}: {
  mentorNome: string;
  jovemNome: string;
  instrumento: string;
  link: string;
}): string {
  const alvo = primeiro(jovemNome);
  return emailLayout({
    titulo: alvo ? `Repasse este link para ${alvo}` : "Repasse este link",
    tagline: "Instrumento da jornada",
    conteudoHtml:
      oi(mentorNome) +
      p(`<strong>${esc(jovemNome || "A pessoa que você acompanha")}</strong> está sem e-mail no cadastro, então o link de <strong>${esc(instrumento)}</strong> veio para você.`) +
      p("Envie pelo WhatsApp. Quem responde é a pessoa, não você. O link abre direto, sem senha."),
    ctaLabel: "Repassar pelo WhatsApp",
    ctaHref: hrefRepasse(jovemNome, instrumento, link),
    preheader: "Falta só você enviar o link pelo WhatsApp.",
    rodapeExtra: rodapeRepasse(link),
  });
}

/** "Depois da mentoria" pro JOVEM (REALIZA-216 — lote da coordenação,
 *  6 meses depois da conclusão). Não é exercício da jornada: é a pergunta
 *  de desfecho — a copy lembra de onde ele conhece o programa e diz pra
 *  que serve a resposta (a finalidade LGPD do form, em linguagem simples). */
export function emailDesfechoJovem({
  primeiroNome,
  link,
}: {
  primeiroNome: string;
  link: string;
}): string {
  return emailLayout({
    titulo: "Conte como você está",
    tagline: "Depois da mentoria",
    conteudoHtml:
      oi(primeiroNome) +
      p("Faz um tempo que a sua mentoria terminou e queremos saber: <strong>como você está?</strong> Estudando, trabalhando, empreendendo?") +
      p(`São 2 perguntas rápidas, sem senha. ${QUEM_SOMOS}`) +
      p("A resposta ajuda o Instituto a saber se a mentoria funciona e a prestar contas a quem apoia o programa. Só publicamos números somados, nunca a sua resposta sozinha."),
    ctaLabel: "Contar como estou",
    ctaHref: link,
    preheader: "São 2 perguntas rápidas, sem senha.",
    rodapeExtra: `Se o botão não abrir, copie este endereço no navegador:<br><span style="word-break:break-all;">${esc(link)}</span><br>Este link é pessoal e só seu.`,
  });
}

/** Repasse do desfecho pelo mentor (jovem sem e-mail cadastrado) — mesmo
 *  arranjo do lote de instrumentos: o mentor é o canal, a resposta é da
 *  jovem. */
export function emailDesfechoRepasseMentor({
  mentorNome,
  jovemNome,
  link,
}: {
  mentorNome: string;
  jovemNome: string;
  link: string;
}): string {
  const alvo = primeiro(jovemNome);
  return emailLayout({
    titulo: alvo ? `Repasse este link para ${alvo}` : "Repasse este link",
    tagline: "Depois da mentoria",
    conteudoHtml:
      oi(mentorNome) +
      p(`<strong>${esc(jovemNome || "A pessoa que você acompanhou")}</strong> está sem e-mail no cadastro, então o link do questionário <strong>Depois da mentoria</strong> veio para você.`) +
      p("Envie pelo WhatsApp. São 2 perguntas sobre a vida depois da mentoria, e quem responde é a pessoa, não você."),
    ctaLabel: "Repassar pelo WhatsApp",
    ctaHref: hrefRepasse(jovemNome, "2 perguntas sobre como você está", link),
    preheader: "Falta só você enviar o link pelo WhatsApp.",
    rodapeExtra: rodapeRepasse(link),
  });
}

/** Access invite sent by the coordination (0180): the account already
 *  exists when the e-mail goes out (generateLink invite → handle_new_user
 *  binds the record on send), so the CTA is the token_hash straight into
 *  /auth/confirm — the page asks for the explicit gesture before planting
 *  the session. Two `trilha` variants: staff (mentor, supervisor,
 *  coordination) hears "what the platform has for you", the youth hears
 *  "your journey". The body states whose account the link opens (name +
 *  role + email, REALIZA-35): /auth/confirm cannot show identity before
 *  verifyOtp, so the email is the honest surface. The footer carries the
 *  copyable link and the plan B for the 1h token: ask for a new link at
 *  login, with the e-mail already filled (?e=). */
export function emailConviteAcesso({
  trilha,
  primeiroNome,
  nome,
  papel,
  link,
  email,
}: {
  trilha: "staff" | "jovem";
  primeiroNome: string;
  /** full display name (nome_social || nome) — whose account this is */
  nome: string;
  /** account role label (papelLabel) — what the access unlocks */
  papel: string;
  link: string;
  email: string;
}): string {
  const jovem = trilha === "jovem";
  const loginUrl = `${SITE_URL}/login?e=${encodeURIComponent(email)}`;
  return emailLayout({
    titulo: jovem
      ? "Sua jornada de mentoria começou"
      : "Sua conta na Mentoria Social está pronta",
    tagline: jovem ? "Sua jornada de mentoria" : "Boas-vindas",
    conteudoHtml:
      `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${INK};">Oi${primeiroNome ? `, ${esc(primeiroNome)}` : ""}!</p>` +
      `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${INK};">A coordenação do Instituto Realiza.vc preparou o seu acesso à <strong>Mentoria Social</strong>, o painel do programa de mentoria.</p>` +
      `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${INK};">O link abaixo é só seu: ele abre ${nome ? `a conta de <strong>${esc(nome)}</strong>` : "a sua conta"}${papel ? `, ${esc(papel)},` : ""} no e-mail ${esc(email)}.</p>` +
      `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${INK};">${
        jovem
          ? "Por lá você acompanha a sua jornada: os encontros, os instrumentos e a sua turma."
          : "Por lá você encontra a sua dupla, a agenda de encontros e os registros e materiais da jornada."
      }</p>` +
      `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${INK};">O primeiro acesso leva cerca de 1 minuto: é só abrir o link e confirmar a entrada.</p>`,
    ctaLabel: "Entrar na Mentoria Social",
    ctaHref: link,
    preheader: jovem
      ? "Sua jornada de mentoria começou: primeiro acesso em cerca de 1 minuto."
      : "Sua conta na Mentoria Social está pronta: primeiro acesso em cerca de 1 minuto.",
    rodapeExtra: `Se o botão não abrir, copie este endereço no navegador:<br><span style="word-break:break-all;">${esc(link)}</span><br>Este link é pessoal e vale por cerca de 1 hora. Se expirar, peça um novo em <a href="${esc(loginUrl)}" style="color:${MUTED_NO_INK};text-decoration:underline;">${esc(loginUrl)}</a>.`,
  });
}

// 0084 — chamados unificados: urgência/origem jovem avisa a equipe por
// e-mail (o sino não é garantia pra canal de segurança) e atualização
// pública chega ao autor também fora do app.

export function emailChamadoUrgencia({
  numero,
  assunto,
  categoria,
  autorNome,
  href,
}: {
  numero: string;
  assunto: string;
  categoria: string;
  autorNome: string;
  href: string;
}): string {
  const urgente = categoria === "urgencia";
  const chamado = numero ? `o chamado ${esc(numero)}` : "um chamado";
  return emailLayout({
    titulo: numero ? `Responda o chamado ${numero}` : "Responda um chamado novo",
    tagline: urgente ? "Chamado urgente" : "Novo chamado",
    conteudoHtml:
      p(`<strong>${esc(autorNome || "Uma pessoa do programa")}</strong> abriu ${chamado}${urgente ? " marcado como <strong>urgente</strong>" : ""}. Responda em até <strong>1 dia útil</strong>.`) +
      (assunto
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;background:${urgente ? DANGER_BG : CARD_SUAVE};border-radius:10px;"><tr><td style="padding:14px 16px;font-size:15px;line-height:1.55;color:${INK};">“${esc(assunto)}”</td></tr></table>`
        : ""),
    ctaLabel: "Responder o chamado",
    ctaHref: href,
    preheader: "Responda em até 1 dia útil.",
    rodapeExtra:
      "Você está recebendo este e-mail porque faz parte da coordenação ou supervisão do programa.",
  });
}

/** O nome do ticket na voz de quem abriu (R15) — o mesmo do app: o jovem
 *  tem um "pedido de ajuda", o mentor um "pedido de apoio" e a equipe um
 *  "chamado". Assunto e corpo do e-mail de atualização dividem o termo. */
export function rotuloPedidoAutor(
  papel: string | null | undefined
): string {
  const v = vozChamado(papel);
  return v === "jovem"
    ? "pedido de ajuda"
    : v === "mentor"
      ? "pedido de apoio"
      : "chamado";
}

export function emailChamadoAtualizacao({
  autorNome,
  texto,
  href,
  papel,
}: {
  autorNome: string;
  texto: string;
  href: string;
  /** role do autor — decide o substantivo ("pedido de ajuda" no jovem,
   *  "pedido de apoio" no mentor, "chamado" na equipe). */
  papel?: string | null;
}): string {
  const pedido = rotuloPedidoAutor(papel);
  return emailLayout({
    titulo: `Resposta no seu ${pedido}`,
    tagline: "Mentoria Social",
    conteudoHtml:
      oi(autorNome) +
      p(`A equipe respondeu o seu ${pedido}. Leia e, se precisar, escreva de volta:`) +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;background:${CARD_SUAVE};border-radius:10px;"><tr><td style="padding:14px 16px;font-size:15px;line-height:1.55;color:${INK};">${paragrafos(texto)}</td></tr></table>`,
    ctaLabel: "Ver a resposta",
    ctaHref: href,
    preheader: `A equipe respondeu o seu ${pedido}.`,
    rodapeExtra: `Você está recebendo este e-mail porque abriu um ${pedido} na Mentoria Social.`,
  });
}

/** O que a pessoa vai encontrar na edição, por papel de leitura — só o
 *  tipo de capítulo, nunca número, nome de dupla ou nota: o e-mail é
 *  convite, o conteúdo mora na plataforma (LGPD, minimização). */
const RETROSPECTIVA_CAPITULOS: Record<
  "jovem" | "mentor",
  { rotulo: string; cor: string; texto: string }[]
> = {
  jovem: [
    { rotulo: "Os encontros", cor: AMARELO, texto: INK },
    { rotulo: "As conversas", cor: LIME, texto: INK },
    { rotulo: "O seu crescimento", cor: INK, texto: "#ffffff" },
  ],
  mentor: [
    { rotulo: "As suas duplas", cor: AMARELO, texto: INK },
    { rotulo: "As conversas", cor: LIME, texto: INK },
    { rotulo: "A sua avaliação", cor: INK, texto: "#ffffff" },
  ],
};

/** "Sua retrospectiva está pronta" — sai uma vez por edição, na primeira
 *  publicação individual depois da revisão manual da coordenação. A capa
 *  imita os stories da própria retrospectiva (barrinhas de progresso no
 *  topo de um cartão amarelo); a única informação pessoal é o primeiro
 *  nome da saudação. */
export function emailRetrospectivaPronta({
  primeiroNome,
  papel,
  href,
}: {
  primeiroNome: string;
  papel: "jovem" | "mentor";
  href: string;
}): string {
  const nome = primeiro(primeiroNome);
  const capitulos = RETROSPECTIVA_CAPITULOS[papel];
  const barras = capitulos
    .map(
      (_, i) =>
        `<td style="padding:0 ${i < capitulos.length - 1 ? 6 : 0}px 0 0;"><div style="height:4px;line-height:4px;font-size:1px;border-radius:999px;background:${INK};opacity:${i === 0 ? "0.9" : "0.22"};">&nbsp;</div></td>`,
    )
    .join("");
  const capa = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
  <tr>
    <td bgcolor="${AMARELO}" style="background:${AMARELO};border-radius:18px;padding:18px 22px 24px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${barras}</tr></table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;">
        <tr>
          <td valign="top">
            <p style="margin:0;font-family:${FONT};font-size:13px;font-weight:500;letter-spacing:0.06em;text-transform:uppercase;color:${INK};opacity:0.72;">Mentoria Social</p>
            <p style="margin:6px 0 0;font-family:${FONT};font-size:30px;line-height:1.15;font-weight:700;color:${INK};">${nome ? `${esc(nome)}, a sua` : "A sua"}<br>retrospectiva</p>
          </td>
          <td valign="top" align="right" width="64" style="width:64px;">
            <span style="display:inline-block;width:22px;height:22px;border-radius:50%;background:${LIME};">&nbsp;</span><br>
            <span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${INK};margin:8px 18px 0 0;">&nbsp;</span>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
  const chips = capitulos
    .map(
      (c) =>
        `<span style="display:inline-block;margin:0 6px 8px 0;padding:8px 14px;border-radius:999px;background:${c.cor};color:${c.texto};font-family:${FONT};font-size:13px;font-weight:600;line-height:1.2;">${c.rotulo}</span>`,
    )
    .join("");
  const intro =
    papel === "jovem"
      ? "Juntamos o que aconteceu na sua mentoria numa história curtinha, contada em telas, do primeiro encontro até aqui."
      : "Juntamos o que aconteceu nas suas mentorias numa história curtinha, contada em telas, de dupla em dupla.";
  const conteudoHtml =
    capa +
    `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${INK};">${nome ? `Oi, ${esc(nome)}!` : "Oi!"}</p>` +
    `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${INK};">${intro}</p>` +
    `<p style="margin:0 0 10px;font-size:14px;line-height:1.5;color:${MUTED};">O que você vai encontrar:</p>` +
    `<div style="margin:0 0 6px;">${chips}</div>` +
    `<p style="margin:12px 0 0;font-size:14px;line-height:1.55;color:${INK};">É só tocar pra passar de uma tela pra outra, como nos stories.</p>`;
  return emailLayout({
    titulo: "Sua retrospectiva está pronta",
    tagline: "Retrospectiva da mentoria",
    conteudoHtml,
    ctaLabel: "Ver minha retrospectiva",
    ctaHref: href,
    preheader:
      papel === "jovem"
        ? "A história da sua mentoria, do primeiro encontro até aqui, em poucas telas."
        : "A história das suas mentorias, de dupla em dupla, em poucas telas.",
    rodapeExtra:
      "A retrospectiva fica na sua conta da plataforma: você pode voltar a ela quando quiser.",
  });
}
