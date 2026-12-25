/** Um modal aberto = uma entrada empilhada no histórico. O gesto/botão de
 *  voltar fecha o topo em vez de sair da rota. Fechar pela UI desfaz a
 *  entrada empurrada (um `history.back()` silencioso).
 *
 *  Esse passo silencioso não pode chegar ao roteador do Next: para ele todo
 *  popstate é navegação, e ela descarta a navegação ou o refresh disparado
 *  junto com o fechamento. O Chrome chama os ouvintes de popstate na ordem
 *  de registro (captura não passa na frente), então `ouvirVoltar` roda no
 *  `instrumentation-client.ts`, antes de o roteador registrar o dele.
 *
 *  A pilha é de módulo porque os dialogs não têm um provider comum. */

type Entrada = {
  id: string;
  rota: string;
  fechar: () => void;
};

const pilha: Entrada[] = [];
const pendentes = new Map<string, symbol>();
let voltaSilenciosa: string | null = null;
let ouvindo = false;

const rotaAtual = () => window.location.pathname + window.location.search;

function aoVoltar(evento: PopStateEvent) {
  if (voltaSilenciosa) {
    const id = voltaSilenciosa;
    voltaSilenciosa = null;
    // parar no próprio modal quer dizer que outra rota entrou no meio do
    // caminho: aí o endereço mudou de verdade e o roteador precisa saber
    if (window.history.state?.__modalVoltar !== id) {
      evento.stopImmediatePropagation();
    }
    return;
  }
  const topo = pilha.pop();
  topo?.fechar();
}

export function ouvirVoltar() {
  if (ouvindo) return;
  ouvindo = true;
  window.addEventListener("popstate", aoVoltar);
}

export function empilharModal(id: string, fechar: () => void) {
  pilha.push({ id, rota: rotaAtual(), fechar });
  pendentes.delete(id);
  ouvirVoltar();
  // StrictMode: o cleanup do primeiro mount pode ter deixado o marker no
  // histórico sem ter voltado ainda; não empurra outro.
  if (window.history.state?.__modalVoltar !== id) {
    window.history.pushState({ __modalVoltar: id }, "");
  }
}

/** O token do `setTimeout` cobre o replay de efeitos do StrictMode: o cleanup
 *  agenda o back e o setup seguinte cancela antes de ele rodar. */
export function desempilharModal(id: string) {
  const i = pilha.findIndex((e) => e.id === id);
  if (i < 0) return;
  const eraTopo = i === pilha.length - 1;
  const [{ rota }] = pilha.splice(i, 1);
  if (!eraTopo) return;
  const token = Symbol();
  pendentes.set(id, token);
  setTimeout(() => {
    if (pendentes.get(id) !== token) return;
    pendentes.delete(id);
    if (window.history.state?.__modalVoltar === id && rotaAtual() === rota) {
      voltaSilenciosa = id;
      window.history.back();
    }
  }, 0);
}
