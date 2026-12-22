// Service worker do push de navegador (Web Push). Só é registrado depois que
// a pessoa ativa os avisos no sininho e o navegador concede a permissão —
// nada aqui faz cache nem intercepta navegação (sem handler de fetch).

self.addEventListener("install", () => {
  // versão nova assume sem esperar abas antigas fecharem: o SW só trata push
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// só caminho interno: "/x" sim; "//host", "/\host" e URL absoluta não — o
// payload vem do nosso servidor, mas o clique nunca deve abrir outra origem
function urlInterna(url) {
  if (typeof url !== "string" || !/^\/(?![/\\])/.test(url)) return "/";
  if (/[\x00-\x1f\x7f]/.test(url)) return "/";
  return url;
}

self.addEventListener("push", (event) => {
  let dados = {};
  try {
    dados = event.data ? event.data.json() : {};
  } catch {
    dados = { body: event.data ? event.data.text() : "" };
  }
  const titulo =
    typeof dados.title === "string" && dados.title ? dados.title : "Realiza.vc";
  const opcoes = {
    body: typeof dados.body === "string" ? dados.body : "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url: urlInterna(dados.url) },
  };
  // tag agrupa: mesmo aviso reenviado substitui o anterior em vez de empilhar
  if (typeof dados.tag === "string" && dados.tag) {
    opcoes.tag = dados.tag;
    opcoes.renotify = true;
  }
  event.waitUntil(self.registration.showNotification(titulo, opcoes));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = new URL(
    urlInterna(event.notification.data && event.notification.data.url),
    self.location.origin
  ).href;
  event.waitUntil(
    (async () => {
      const abas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // reaproveita uma aba do app: foca e navega pro destino do aviso
      for (const aba of abas) {
        if (new URL(aba.url).origin !== self.location.origin) continue;
        await aba.focus();
        if (aba.url !== destino && "navigate" in aba) {
          try {
            await aba.navigate(destino);
          } catch {
            // aba não controlada por este SW não navega — abre uma nova
            await self.clients.openWindow(destino);
          }
        }
        return;
      }
      await self.clients.openWindow(destino);
    })()
  );
});
