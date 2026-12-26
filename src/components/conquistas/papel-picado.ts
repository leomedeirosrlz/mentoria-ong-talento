import type { RaridadeConquista } from "@/lib/conquistas";

// Papel picado num canvas só: cai, gira e o laço para quando o último some.

const CORES = ["#FFD531", "#A0C644", "#4CA9C2", "#F3AD42", "#91C868", "#6DC6C6"];
const QUANTOS: Record<RaridadeConquista, number> = {
  inicial: 28,
  constancia: 56,
  marco_grande: 90,
  lendaria: 130,
};

type Pedaco = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  giro: number;
  vg: number;
  w: number;
  h: number;
  cor: string;
  espera: number;
};

export function soltarPapel(
  canvas: HTMLCanvasElement,
  forca: RaridadeConquista,
  origem: { x: number; y: number }
): () => void {
  const ctx = canvas.getContext("2d");
  const largura = canvas.clientWidth;
  const altura = canvas.clientHeight;
  if (!ctx || !largura) return () => {};
  // 1.5 basta para papel e poupa preenchimento em tela densa
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = largura * dpr;
  canvas.height = altura * dpr;

  const pedaco = (x: number, y: number, angulo: number, v: number, espera: number): Pedaco => ({
    x,
    y,
    vx: Math.cos(angulo) * v,
    vy: Math.sin(angulo) * v,
    giro: Math.random() * Math.PI,
    vg: (Math.random() - 0.5) * 14,
    w: 6 + Math.random() * 5,
    h: 9 + Math.random() * 7,
    cor: CORES[Math.floor(Math.random() * CORES.length)],
    espera,
  });

  const n = QUANTOS[forca];
  const pedacos = Array.from({ length: n }, () =>
    pedaco(
      origem.x,
      origem.y,
      -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.7,
      220 + Math.random() * 420,
      0
    )
  );
  // na maior festa, dois canhões laterais chegam depois do estouro
  if (forca === "lendaria")
    for (let i = 0; i < 60; i++) {
      const esquerda = i % 2 === 0;
      pedacos.push(
        pedaco(
          esquerda ? 0 : largura,
          altura * 0.75,
          -Math.PI / 2 + (esquerda ? 1 : -1) * (0.2 + Math.random() * 0.45),
          520 + Math.random() * 380,
          0.45
        )
      );
    }

  let quadro = 0;
  let antes = performance.now();
  let idade = 0;
  const passo = (agora: number) => {
    const dt = Math.min(0.033, (agora - antes) / 1000);
    antes = agora;
    idade += dt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, largura, altura);
    let vivos = 0;
    const some = Math.max(0, Math.min(1, (2.3 - idade) / 0.6));
    for (const p of pedacos) {
      if (p.espera > idade) {
        vivos++;
        continue;
      }
      p.vy += 900 * dt;
      p.vx *= 1 - 1.6 * dt;
      p.vy *= 1 - 1.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.giro += p.vg * dt;
      if (p.y > altura + 20 || some === 0) continue;
      vivos++;
      const c = Math.cos(p.giro);
      const s = Math.sin(p.giro);
      // a largura "vira" como papel de verdade
      const vira = Math.cos(p.giro * 1.7);
      ctx.setTransform(dpr * c, dpr * s, -dpr * s * vira, dpr * c * vira, dpr * p.x, dpr * p.y);
      ctx.globalAlpha = some;
      ctx.fillStyle = p.cor;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.globalAlpha = 1;
    if (vivos) quadro = requestAnimationFrame(passo);
    else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };
  quadro = requestAnimationFrame(passo);
  return () => cancelAnimationFrame(quadro);
}
