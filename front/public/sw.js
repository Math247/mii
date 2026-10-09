// O service worker do Mii (ADR 0019).
//
// Ele existe para uma coisa só: receber o aviso da véspera com o Mii fechado.
// O serviço de push do celular acorda este script, que mostra a notificação;
// o toque nela abre o Mii em Meu campo.
//
// De propósito, ele NÃO guarda páginas em cache nem intercepta pedidos (não há
// `fetch` aqui). Um cache de service worker serve páginas velhas até alguém
// lembrar de invalidá-lo, e o Mii não precisa funcionar sem internet: os dados
// estão no servidor de qualquer jeito.
//
// Fica em /sw.js, na raiz, porque o service worker só controla o que está
// abaixo do caminho dele. Não passa pelo Vite: é copiado como está.

self.addEventListener("push", (evento) => {
  let dados = {};
  try {
    dados = evento.data ? evento.data.json() : {};
  } catch {
    dados = {};
  }
  evento.waitUntil(
    self.registration.showNotification(dados.titulo || "Mii", {
      body: dados.corpo || "",
      icon: "/icone-192.png",
      lang: "pt-BR",
      // Um aviso de cada tipo por vez: o segundo da véspera substitui o primeiro,
      // mas a enquete do dia não apaga o aviso da véspera.
      tag: dados.tag || "aviso-da-vespera",
      data: { url: dados.url || "/meu-campo" },
    }),
  );
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  // Só endereços do próprio Mii: a URL vem da mensagem, e a origem é a nossa.
  const alvo = new URL(evento.notification.data?.url || "/", self.location.origin);
  const url = alvo.origin === self.location.origin ? alvo.href : self.location.origin;
  evento.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: "window" });
      const aberta = janelas.find((j) => j.url.startsWith(self.location.origin));
      if (aberta) {
        await aberta.focus();
        return aberta.navigate(url);
      }
      return self.clients.openWindow(url);
    })(),
  );
});
