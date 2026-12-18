export function criarPrograma(gl: WebGL2RenderingContext, vertice: string, fragmento: string) {
  const programa = gl.createProgram();
  if (!programa) return null;

  for (const [tipo, fonte] of [[gl.VERTEX_SHADER, vertice], [gl.FRAGMENT_SHADER, fragmento]] as const) {
    const shader = gl.createShader(tipo);
    if (!shader) {
      gl.deleteProgram(programa);
      return null;
    }
    gl.shaderSource(shader, fonte);
    gl.compileShader(shader);
    gl.attachShader(programa, shader);
    gl.deleteShader(shader);
  }

  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
    gl.deleteProgram(programa);
    return null;
  }
  gl.useProgram(programa);
  return programa;
}
