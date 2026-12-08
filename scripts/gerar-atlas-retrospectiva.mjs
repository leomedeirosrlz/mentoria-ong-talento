import sharp from "sharp";
import { GRADE_ATLAS, LADO_CHAPA, MARGEM_ATLAS, MATRIZES, ORDEM_MATRIZES } from "../src/lib/retrospectiva-shader/matrizes.ts";

// A textura guarda banho e luz nos canais vermelho e verde. O navegador
// decodifica uma imagem pronta ao abrir a edição, inclusive em WebGL móvel.
const lado = LADO_CHAPA;
const largura = GRADE_ATLAS[0] * lado;
const altura = GRADE_ATLAS[1] * lado;
const pixels = Buffer.alloc(largura * altura * 3);
const margem = 100 * MARGEM_ATLAS;
const campo = 100 + 2 * margem;
for (const [index, id] of ORDEM_MATRIZES.entries()) {
  const x = (index % GRADE_ATLAS[0]) * lado;
  const y = Math.floor(index / GRADE_ATLAS[0]) * lado;
  for (const [canal, nome] of ["banho", "luz"].entries()) {
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="-${margem} -${margem} ${campo} ${campo}"><path fill="white" fill-rule="evenodd" d="${MATRIZES[id][nome]}"/></svg>`);
    const mascara = sharp(svg).flatten({ background: "black" }).greyscale();
    const [difuso, meio, borda] = await Promise.all([12, 4, 0].map(raio => {
      const camada = mascara.clone();
      return (raio ? camada.blur(raio) : camada).raw().toBuffer();
    }));
    for (let i = 0; i < lado * lado; i++) {
      const pos = 3 * ((y + Math.floor(i / lado)) * largura + x + i % lado);
      pixels[pos + canal] = Math.round(.34 * difuso[i] + .48 * meio[i] + .18 * borda[i]);
    }
  }
}
const destino = new URL("../src/lib/retrospectiva-shader/chapas.webp", import.meta.url);
await sharp(pixels, { raw: { width: largura, height: altura, channels: 3 } })
  .webp({ lossless: true, effort: 6 }).toFile(destino.pathname);
