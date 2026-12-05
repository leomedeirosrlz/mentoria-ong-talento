#!/usr/bin/env node
// Escolhe uma porta livre para o app e2e local. A faixa começa em 3200 para
// nunca colidir com o self-host realiza-prod-app-1 em 3100 nem com o dev em 3000.

import { createServer } from "node:net";

const candidatas = Array.from({ length: 20 }, (_, i) => 3200 + i);

function livre(porta) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen(porta, "127.0.0.1");
  });
}

for (const porta of candidatas) {
  if (await livre(porta)) {
    console.log(porta);
    process.exit(0);
  }
}

console.error(`nenhuma porta livre em ${candidatas[0]}-${candidatas.at(-1)}`);
process.exit(2);
