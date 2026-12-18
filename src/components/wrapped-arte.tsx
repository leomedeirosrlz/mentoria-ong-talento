import { hashSeed, rand } from "@/lib/banner";

// REALIZA-379 — a capa generativa da retrospectiva: o vocabulário do
// PessoaBanner (arcos concêntricos seedados) aplicado à dupla. Cada jornada
// desenha a sua — mesma seed, mesma arte, na tela e no PNG exportado.
// Cores em hex de propósito: o card passa pelo Satori, que não resolve
// var(--…). São as constantes de marca, que não mudam com o tema.

export const WRAPPED_COR = {
  ink: "#333333",
  inkFundo: "#1f1f1f",
  lime: "#9FC743",
  amarelo: "#FFD633",
  branco: "#FFFFFF",
} as const;

/** A arte em si: campo escuro, dois sistemas de órbitas e o colar dos
 *  encontros (um ponto por encontro da trilha — cheio quando realizado).
 *  `slice` no viewBox quadrado: preenche retrato e paisagem sem distorcer. */
export function WrappedArte({
  seed,
  total,
  realizados,
  width,
  height,
  className,
}: {
  seed: string;
  total: number;
  realizados: number[];
  /** só o Satori precisa de dimensão explícita; no DOM o CSS manda */
  width?: number;
  height?: number;
  className?: string;
}) {
  const r = rand(hashSeed(seed));
  const feitos = new Set(realizados);
  const C = WRAPPED_COR;

  // sistema principal: alto à direita; o eco: baixo à esquerda
  const cx = 620 + r() * 260;
  const cy = 140 + r() * 220;
  const aneis = 5 + Math.floor(r() * 3);
  const passo = 70 + r() * 30;
  const ex = 80 + r() * 200;
  const ey = 760 + r() * 160;

  // o colar: arco aberto em torno do centro principal, raio entre os anéis
  const slots = Math.max(total, realizados.length, 1);
  const raioColar = passo * (2.5 + r() * 1.5);
  const inicioAng = Math.PI * (0.55 + r() * 0.2);
  const arco = Math.PI * 1.15;

  return (
    <svg
      viewBox="0 0 1000 1000"
      preserveAspectRatio="xMidYMid slice"
      width={width}
      height={height}
      className={className}
      aria-hidden
      focusable="false"
    >
      <rect width="1000" height="1000" fill={C.ink} />
      <circle cx={cx} cy={cy} r={900} fill={C.inkFundo} opacity={0.55} />
      {Array.from({ length: aneis }, (_, i) => (
        <circle
          key={`a${i}`}
          cx={cx}
          cy={cy}
          r={passo * (i + 1)}
          fill="none"
          stroke={i % 3 === 1 ? C.amarelo : i % 3 === 2 ? C.branco : C.lime}
          strokeOpacity={i % 3 === 2 ? 0.14 : 0.32 - i * 0.025}
          strokeWidth={i === 0 ? 3 : 2}
          strokeDasharray={i % 2 === 1 ? "4 14" : undefined}
          strokeLinecap="round"
        />
      ))}
      {Array.from({ length: 4 }, (_, i) => (
        <circle
          key={`e${i}`}
          cx={ex}
          cy={ey}
          r={60 + i * 58}
          fill="none"
          stroke={i === 1 ? C.amarelo : C.lime}
          strokeOpacity={0.22 - i * 0.04}
          strokeWidth={2}
        />
      ))}
      {Array.from({ length: slots }, (_, i) => {
        const ang = inicioAng + (arco * i) / Math.max(slots - 1, 1);
        const x = cx + Math.cos(ang) * raioColar;
        const y = cy + Math.sin(ang) * raioColar;
        const feito = feitos.has(i + 1);
        return feito ? (
          <circle key={`p${i}`} cx={x} cy={y} r={9} fill={C.amarelo} />
        ) : (
          <circle
            key={`p${i}`}
            cx={x}
            cy={y}
            r={7}
            fill="none"
            stroke={C.branco}
            strokeOpacity={0.4}
            strokeWidth={2}
          />
        );
      })}
      <circle cx={cx} cy={cy} r={14} fill={C.lime} />
    </svg>
  );
}
