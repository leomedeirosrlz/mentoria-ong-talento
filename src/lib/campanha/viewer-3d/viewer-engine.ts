// Motor imperativo 3D isolado em Three.js puro para a VitrineKit3D (Campanha 031).
// Recursos herdados e hardened do spike T004/T005:
// - Carregamento dinâmico + MeshoptDecoder (WASM inline)
// - Plugin CSP_SAFE_DIRECT_BITMAP: decodifica bufferView embutido direto via createImageBitmap(blob)
//   (zero URL.createObjectURL / fetch(blob:) -> 0 violações de CSP sem alterar next.config.ts)
// - Fallback automático para modo imagem (T0) quando createImageBitmap não existe ou rejeita WebP (Safari iOS < 17)
// - Composição T2 (conjunto completo em estúdio nivelado em y = 0 via Box3) vs T1 (1 item em foco por vez, sem shadow map, DPR <= 1.5)
// - Render sob demanda (para completamente em repouso e em visibilitychange) + dispose() integral
//
// GATE DE LICENÇA COMERCIAL TRIPO:
// Os 4 arquivos .glb em /public/campanha-031/3d/ (cde78.glb, cjk01-estojo.glb, cjk01-canetas.glb, cpo86.glb)
// foram gerados via Tripo Studio (possível plano Free CC BY 4.0 não comercial).
// Confirmar ativação do plano comercial antes do deploy em produção; o modo imagem (T0) funciona independente.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import CameraControls from "camera-controls";
import {
  MODELO_3D_URLS,
  avaliarSondaQuadros,
  calcularP95,
  normalizarFocoParaKit,
  presetDoFoco,
  type FocoKit3DId,
  type KitTipo3D,
  type ModeloItem3D,
  type NivelViewer3D,
} from "./tiering";

let controlsInstalled = false;
function ensureCameraControlsInstalled() {
  if (!controlsInstalled) {
    CameraControls.install({ THREE });
    controlsInstalled = true;
  }
}

export interface TelemetryKitViewer3D {
  nivel: NivelViewer3D;
  renderCalls: number;
  triangles: number;
  geometriesMemory: number;
  texturesMemory: number;
  firstFrameMs: number | null;
  p95FrameMs: number | null;
  dprEfetivo: number;
  ativoNoLoop: boolean;
}

export type ModoCenaKit3D =
  | { tipo: "conjunto"; kit: KitTipo3D }
  | { tipo: "unico"; modelo: ModeloItem3D; url: string };

export interface OpcoesMountKitViewer3D {
  previaPublica?: boolean;
  cena: ModoCenaKit3D;
  kit: KitTipo3D;
  nivelInicial: Exclude<NivelViewer3D, "T0">;
  focoInicial?: FocoKit3DId;
  reducedMotion?: boolean;
  onFirstFrame?: (telemetria: TelemetryKitViewer3D) => void;
  onTelemetry?: (telemetria: TelemetryKitViewer3D) => void;
  onTierDowngrade?: (novoNivel: NivelViewer3D, motivo: string) => void;
  onWebpUnsupported?: (erro: Error) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onError?: (erro: Error) => void;
}

export interface InstanciaKitViewer3D {
  irParaFoco: (foco: FocoKit3DId, instantaneo?: boolean) => void;
  girarPasso: (deltaAzimuthRad: number) => void;
  aproximarPasso: (deltaZoom: number) => void;
  lerTelemetria: () => TelemetryKitViewer3D;
  dispose: () => void;
}

interface GLTFParserLike {
  json?: {
    images?: Array<{ bufferView?: number; mimeType?: string; uri?: string }>;
  };
  sourceCache: Record<number, Promise<THREE.Texture>>;
  getDependency: (type: string, index: number) => Promise<ArrayBuffer>;
  loadImageSource: (
    sourceIndex: number,
    loader: unknown
  ) => Promise<THREE.Texture>;
}

interface VistaCamera {
  pos: [number, number, number];
  target: [number, number, number];
  minDistance: number;
  maxDistance: number;
}

const CAMERA_FOV = 34;

function criarErroWebp(causa: unknown): Error {
  const err = new Error(
    causa instanceof Error
      ? `Decodificação WebP indisponível: ${causa.message}`
      : "Decodificação WebP indisponível neste navegador."
  );
  err.name = "WebpBitmapUnsupportedError";
  return err;
}

function ehErroWebp(erro: unknown): boolean {
  return erro instanceof Error && erro.name === "WebpBitmapUnsupportedError";
}

/** Cria ambiente procedural neutro de softboxes de estúdio via PMREM (zero HDRI externo). */
function criarAmbienteEstudio(renderer: THREE.WebGLRenderer): {
  envRT: THREE.WebGLRenderTarget;
} {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xeae9e4);

  const addSoftbox = (
    pos: [number, number, number],
    rot: [number, number, number],
    size: [number, number],
    intensity: number,
    colorHex: number
  ) => {
    const geo = new THREE.PlaneGeometry(size[0], size[1]);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    envScene.add(mesh);
  };

  addSoftbox([-2.2, 2.4, 2.0], [0.55, 0.75, 0], [2.4, 2.8], 2.05, 0xfaf9f5);
  addSoftbox([2.6, 1.5, 1.4], [0.3, -0.95, 0], [2.0, 2.2], 1.15, 0xf2f5f8);
  addSoftbox([0.2, 2.8, -2.4], [1.1, 0, 0], [3.2, 1.4], 1.35, 0xffffff);
  addSoftbox([0, -2.0, 0], [-Math.PI / 2, 0, 0], [4.5, 4.5], 0.6, 0xebebe6);

  const envRT = pmrem.fromScene(envScene, 0.04);

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
  pmrem.dispose();

  return { envRT };
}

/** Sombra de contato radial sutil no piso (usada no modo leve T1 sem shadowMap). */
function criarSombraContatoProcedural(raio = 0.24): {
  mesh: THREE.Mesh;
  texture: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, "rgba(32, 32, 30, 0.26)");
    grad.addColorStop(0.55, "rgba(32, 32, 30, 0.10)");
    grad.addColorStop(1, "rgba(32, 32, 30, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(raio, raio);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.0004, 0);
  return { mesh, texture };
}

/** Posiciona um objeto pelo Box3 garantindo base exata em y = 0 e centro XZ em (x, z). */
function nivelarNoChao(
  obj: THREE.Object3D,
  x: number,
  z: number
): THREE.Box3 {
  obj.position.set(0, 0, 0);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const center = box.getCenter(new THREE.Vector3());
  obj.position.set(x - center.x, -box.min.y, z - center.z);
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj);
}

/** Corta o tufo triplicado gerado na extremidade metálica das canetas (artefato do GLB). */
function aplicarCortePontasCanetas(raiz: THREE.Object3D) {
  raiz.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(raiz);
  const comprimento = Math.max(0.001, box.max.z - box.min.z);
  const zLimite = box.max.z - comprimento * 0.13;
  const planoMundo = new THREE.Plane(new THREE.Vector3(0, 0, -1), zLimite);
  raiz.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      mat.clippingPlanes = [planoMundo.clone()];
      mat.clipShadows = true;
      mat.needsUpdate = true;
    }
  });
}

function descartarObjeto3D(raiz: THREE.Object3D) {
  raiz.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const val of Object.values(mat)) {
          if (val instanceof THREE.Texture) {
            if (
              typeof ImageBitmap !== "undefined" &&
              val.image instanceof ImageBitmap
            ) {
              val.image.close();
            }
            val.dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

function calcularVistaUnica(
  modelo: ModeloItem3D,
  kit: KitTipo3D
): VistaCamera {
  const foco: FocoKit3DId =
    modelo === "caderneta"
      ? "caderneta"
      : modelo === "estojo"
        ? "estojo"
        : "copo";
  const preset = presetDoFoco(kit, foco);
  if (modelo === "caderneta") {
    return {
      pos: [0.06, 0.21, 0.26],
      target: [0, 0.015, 0],
      minDistance: preset.minDistance,
      maxDistance: preset.maxDistance,
    };
  }
  if (modelo === "estojo") {
    return {
      pos: [0.08, 0.19, 0.26],
      target: [0, 0.01, 0],
      minDistance: Math.max(0.24, preset.minDistance),
      maxDistance: preset.maxDistance,
    };
  }
  return {
    pos: [0.06, 0.14, 0.39],
    target: [0, 0.088, 0],
    minDistance: preset.minDistance,
    maxDistance: preset.maxDistance,
  };
}

function calcularVistaConjunto(
  kit: KitTipo3D,
  foco: FocoKit3DId,
  alvos: Partial<Record<ModeloItem3D | "canetas", THREE.Box3>>
): VistaCamera {
  const focoSeguro = normalizarFocoParaKit(kit, foco);
  const preset = presetDoFoco(kit, focoSeguro);

  if (focoSeguro === "caderneta" && alvos.caderneta) {
    const c = alvos.caderneta.getCenter(new THREE.Vector3());
    return {
      pos: [c.x + 0.07, c.y + 0.2, c.z + 0.24],
      target: [c.x, c.y, c.z],
      minDistance: preset.minDistance,
      maxDistance: preset.maxDistance,
    };
  }

  if (focoSeguro === "estojo" && alvos.estojo) {
    const boxUniao = alvos.estojo.clone();
    if (alvos.canetas) boxUniao.union(alvos.canetas);
    const c = boxUniao.getCenter(new THREE.Vector3());
    return {
      pos: [c.x + 0.07, c.y + 0.19, c.z + 0.24],
      target: [c.x, c.y, c.z],
      minDistance: Math.max(0.24, preset.minDistance),
      maxDistance: preset.maxDistance,
    };
  }

  if (focoSeguro === "copo" && alvos.copo) {
    const c = alvos.copo.getCenter(new THREE.Vector3());
    return {
      pos: [c.x + 0.075, c.y + 0.065, c.z + 0.375],
      target: [c.x, c.y + 0.004, c.z],
      minDistance: preset.minDistance,
      maxDistance: preset.maxDistance,
    };
  }

  if (kit === "completo") {
    return {
      pos: [0.09, 0.31, 0.5],
      target: [0.02, 0.072, -0.02],
      minDistance: preset.minDistance,
      maxDistance: preset.maxDistance,
    };
  }

  return {
    pos: [0.055, 0.26, 0.35],
    target: [0.02, 0.02, 0.025],
    minDistance: preset.minDistance,
    maxDistance: preset.maxDistance,
  };
}

export async function mountKitViewer(
  canvas: HTMLCanvasElement,
  opcoes: OpcoesMountKitViewer3D
): Promise<InstanciaKitViewer3D> {
  ensureCameraControlsInstalled();

  const tInicio = performance.now();
  let nivel: Exclude<NivelViewer3D, "T0"> = opcoes.nivelInicial;
  let reducedMotion = opcoes.reducedMotion ?? false;
  let disposed = false;
  let contextLost = false;
  let firstFrameSent = false;
  let modelosNaCena = false;
  let firstFrameMs: number | null = null;
  let renderCalls = 0;
  let rafId: number | null = null;
  let sweepActive = !reducedMotion && nivel === "T2";
  const sweepInicio = performance.now();
  const SWEEP_DURACAO_MS = 2400;

  const amostrasQuadros: number[] = [];
  let sondaEncerrada = false;
  let ultimoFrameTs = performance.now();

  const calcularDpr = (n: Exclude<NivelViewer3D, "T0">, forcar1 = false) => {
    const devDpr =
      typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    if (forcar1) return 1;
    return n === "T2" ? Math.min(devDpr, 2) : Math.min(devDpr, 1.5);
  };

  let dprEfetivo = calcularDpr(nivel);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = nivel === "T2";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.setPixelRatio(dprEfetivo);

  const rectInicial = canvas.getBoundingClientRect();
  const widthInicial = Math.max(1, Math.round(rectInicial.width || 640));
  const heightInicial = Math.max(1, Math.round(rectInicial.height || 480));
  renderer.setSize(widthInicial, heightInicial, false);

  const scene = new THREE.Scene();
  const { envRT } = criarAmbienteEstudio(renderer);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.88;

  const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.65);
  const KEY_BASE_POS = new THREE.Vector3(-0.32, 0.58, 0.42);
  keyLight.position.copy(KEY_BASE_POS);
  keyLight.castShadow = nivel === "T2";
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.1;
  keyLight.shadow.camera.far = 1.8;
  keyLight.shadow.camera.left = -0.28;
  keyLight.shadow.camera.right = 0.28;
  keyLight.shadow.camera.top = 0.28;
  keyLight.shadow.camera.bottom = -0.24;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xeef4f8, 0.58);
  fillLight.position.set(0.45, 0.3, 0.32);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xffffff, 0.68);
  rimLight.position.set(0.12, 0.45, -0.45);
  scene.add(rimLight);

  const hemiLight = new THREE.HemisphereLight(0xfaf9f5, 0xd8d6cf, 0.48);
  scene.add(hemiLight);

  const shadowFloorGeo = new THREE.PlaneGeometry(1.1, 1.1);
  const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.14 });
  const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = 0;
  shadowFloor.receiveShadow = true;
  shadowFloor.visible = nivel === "T2";
  scene.add(shadowFloor);

  const contato = criarSombraContatoProcedural(
    opcoes.cena.tipo === "conjunto" ? 0.42 : 0.24
  );
  contato.mesh.visible = nivel === "T1";
  scene.add(contato.mesh);

  const camera = new THREE.PerspectiveCamera(
    CAMERA_FOV,
    widthInicial / heightInicial,
    0.02,
    5
  );

  const controls = new CameraControls(camera, canvas);
  controls.dampingFactor = reducedMotion ? 1 : 0.12;
  controls.draggingDampingFactor = reducedMotion ? 1 : 0.18;
  controls.minPolarAngle = 0.24;
  controls.maxPolarAngle = Math.PI * 0.51;
  controls.truckSpeed = 0;

  const aplicarVista = (vista: VistaCamera, animar: boolean) => {
    controls.minDistance = vista.minDistance;
    controls.maxDistance = vista.maxDistance;
    controls.setLookAt(
      vista.pos[0],
      vista.pos[1],
      vista.pos[2],
      vista.target[0],
      vista.target[1],
      vista.target[2],
      animar
    );
  };

  const focoInicial = normalizarFocoParaKit(
    opcoes.kit,
    opcoes.focoInicial ?? "conjunto"
  );
  const alvosConjunto: Partial<Record<ModeloItem3D | "canetas", THREE.Box3>> =
    {};

  const vistaInicial =
    opcoes.cena.tipo === "unico"
      ? calcularVistaUnica(opcoes.cena.modelo, opcoes.kit)
      : calcularVistaConjunto(opcoes.kit, focoInicial, alvosConjunto);
  aplicarVista(vistaInicial, false);

  let dirty = true;

  const lerTelemetria = (): TelemetryKitViewer3D => ({
    nivel,
    renderCalls,
    triangles: renderer.info.render.triangles,
    geometriesMemory: renderer.info.memory.geometries,
    texturesMemory: renderer.info.memory.textures,
    firstFrameMs,
    p95FrameMs:
      amostrasQuadros.length > 0
        ? Number(calcularP95(amostrasQuadros).toFixed(2))
        : null,
    dprEfetivo,
    ativoNoLoop: rafId !== null,
  });

  const renderOnce = () => {
    if (disposed || contextLost) return;
    renderer.render(scene, camera);
    renderCalls += 1;
    if (modelosNaCena && !firstFrameSent) {
      firstFrameSent = true;
      firstFrameMs = Math.round(performance.now() - tInicio);
      opcoes.onFirstFrame?.(lerTelemetria());
    }
    opcoes.onTelemetry?.(lerTelemetria());
  };

  const stopLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
      opcoes.onTelemetry?.(lerTelemetria());
    }
  };

  const clock = new THREE.Clock();

  const tick = (now: number) => {
    if (disposed || contextLost) {
      stopLoop();
      return;
    }
    if (typeof document !== "undefined" && document.hidden) {
      stopLoop();
      return;
    }

    const delta = Math.min(clock.getDelta(), 0.1);
    const controlsUpdated = controls.update(delta);

    let lightMoving = false;
    if (sweepActive && !reducedMotion && nivel === "T2") {
      const elapsed = now - sweepInicio;
      const t = Math.min(1, elapsed / SWEEP_DURACAO_MS);
      const ease = 1 - Math.pow(1 - t, 3);
      const offsetX = Math.sin(ease * Math.PI) * 0.22;
      keyLight.position.set(
        KEY_BASE_POS.x + offsetX,
        KEY_BASE_POS.y,
        KEY_BASE_POS.z
      );
      if (t >= 1) {
        sweepActive = false;
        keyLight.position.copy(KEY_BASE_POS);
      } else {
        lightMoving = true;
      }
    }

    if (controlsUpdated || lightMoving || dirty) {
      dirty = false;
      const frameDeltaMs = now - ultimoFrameTs;
      ultimoFrameTs = now;

      renderOnce();

      if (
        !sondaEncerrada &&
        controlsUpdated &&
        frameDeltaMs > 0 &&
        frameDeltaMs < 250
      ) {
        amostrasQuadros.push(frameDeltaMs);
        if (amostrasQuadros.length >= 60) {
          sondaEncerrada = true;
          const p95 = calcularP95(amostrasQuadros);
          const avaliacao = avaliarSondaQuadros(nivel, p95);
          if (avaliacao.nivelRecomendado !== nivel && avaliacao.nivelRecomendado !== "T0") {
            nivel = avaliacao.nivelRecomendado;
            dprEfetivo = calcularDpr(nivel, avaliacao.reduzirDpr);
            renderer.setPixelRatio(dprEfetivo);
            renderer.shadowMap.enabled = false;
            keyLight.castShadow = false;
            shadowFloor.visible = false;
            contato.mesh.visible = true;
            sweepActive = false;
            keyLight.position.copy(KEY_BASE_POS);
            opcoes.onTierDowngrade?.(
              nivel,
              `Sonda de quadros (p95 = ${p95.toFixed(1)} ms)`
            );
          } else if (avaliacao.reduzirDpr) {
            dprEfetivo = 1;
            renderer.setPixelRatio(1);
          }
          opcoes.onTelemetry?.(lerTelemetria());
        }
      }
    }

    if (controlsUpdated || lightMoving || dirty) {
      rafId = requestAnimationFrame(tick);
    } else {
      stopLoop();
    }
  };

  const requestRender = () => {
    if (disposed || contextLost) return;
    if (typeof document !== "undefined" && document.hidden) return;
    dirty = true;
    if (rafId === null) {
      clock.getDelta();
      ultimoFrameTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };

  const onControlUpdate = () => requestRender();
  controls.addEventListener("control", onControlUpdate);

  const onVisibilityChange = () => {
    if (document.hidden) {
      stopLoop();
    } else {
      requestRender();
    }
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  const mq =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  const onReducedMotionChange = () => {
    reducedMotion = Boolean(mq?.matches);
    controls.dampingFactor = reducedMotion ? 1 : 0.12;
    controls.draggingDampingFactor = reducedMotion ? 1 : 0.18;
    if (reducedMotion) {
      sweepActive = false;
      keyLight.position.copy(KEY_BASE_POS);
    }
    requestRender();
  };
  mq?.addEventListener("change", onReducedMotionChange);

  const resizeObserver = new ResizeObserver((entries) => {
    if (disposed || contextLost) return;
    const entry = entries[0];
    if (!entry) return;
    const w = Math.max(1, Math.round(entry.contentRect.width));
    const h = Math.max(1, Math.round(entry.contentRect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    requestRender();
  });
  resizeObserver.observe(canvas);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    stopLoop();
    opcoes.onContextLost?.();
  };
  const onContextRestored = () => {
    contextLost = false;
    opcoes.onContextRestored?.();
    requestRender();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    stopLoop();

    resizeObserver.disconnect();
    controls.removeEventListener("control", onControlUpdate);
    controls.dispose();
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    mq?.removeEventListener("change", onReducedMotionChange);

    descartarObjeto3D(scene);

    envRT.dispose();
    contato.texture.dispose();
    keyLight.shadow.dispose();
    scene.clear();

    renderer.renderLists.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    opcoes.onTelemetry?.(lerTelemetria());
  };

  // Plugin CSP_SAFE_DIRECT_BITMAP: decodifica bufferView direto via createImageBitmap(blob).
  // Em Safari iOS < 17 ou navegadores sem suporte a createImageBitmap WebP, falha de forma explícita
  // para acionar o fallback automático para fotos WebP (T0) sem tentar blob: URL (violaria CSP).
  const loader = new GLTFLoader();
  await MeshoptDecoder.ready;
  loader.setMeshoptDecoder(MeshoptDecoder);

  loader.register((parser) => {
    const p = parser as unknown as GLTFParserLike;
    const origLoadImageSource = p.loadImageSource.bind(p);
    p.loadImageSource = function (
      sourceIndex: number,
      texLoader: unknown
    ): Promise<THREE.Texture> {
      const sourceDef = p.json?.images?.[sourceIndex];
      const isKtx2 = Boolean(
        (texLoader as { isKTX2Loader?: boolean } | null)?.isKTX2Loader
      );
      if (!isKtx2 && sourceDef?.bufferView !== undefined) {
        if (typeof createImageBitmap !== "function") {
          return Promise.reject(
            criarErroWebp("createImageBitmap indisponível.")
          );
        }
        const cached = p.sourceCache[sourceIndex];
        if (cached !== undefined) {
          return cached.then((t) => t.clone());
        }
        const promise = p
          .getDependency("bufferView", sourceDef.bufferView)
          .then((bufferView) => {
            const blob = new Blob([bufferView], {
              type: sourceDef.mimeType || "image/webp",
            });
            return createImageBitmap(blob, {
              colorSpaceConversion: "none",
              premultiplyAlpha: "none",
            }).catch((err: unknown) => {
              throw criarErroWebp(err);
            });
          })
          .then((bitmap) => {
            const texture = new THREE.Texture(bitmap);
            texture.needsUpdate = true;
            texture.userData.mimeType = sourceDef.mimeType;
            return texture;
          });
        p.sourceCache[sourceIndex] = promise;
        return promise;
      }
      return origLoadImageSource(sourceIndex, texLoader);
    };
    return { name: "CSP_SAFE_DIRECT_BITMAP" };
  });

  const grupoRaiz = new THREE.Group();
  scene.add(grupoRaiz);
  const carregar = (url: string) => loader.loadAsync(opcoes.previaPublica ? `/demo${url}` : url);

  try {
    if (opcoes.cena.tipo === "unico") {
      const gltf = await carregar(opcoes.cena.url);
      if (disposed) {
        descartarObjeto3D(gltf.scene);
      } else {
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = nivel === "T2";
            obj.receiveShadow = nivel === "T2";
          }
        });
        nivelarNoChao(gltf.scene, 0, 0);
        grupoRaiz.add(gltf.scene);
      }
    } else {
      const urls = [
        carregar(MODELO_3D_URLS.caderneta),
        carregar(MODELO_3D_URLS.estojo),
        carregar(MODELO_3D_URLS.canetas),
        ...(opcoes.cena.kit === "completo"
          ? [carregar(MODELO_3D_URLS.copo)]
          : []),
      ];
      const carregados = await Promise.all(urls);
      if (disposed) {
        carregados.forEach((g) => descartarObjeto3D(g.scene));
      } else {
        const [gltfCaderneta, gltfEstojo, gltfCanetas, gltfCopo] = carregados;
        const ativarSombras = (obj: THREE.Object3D) => {
          obj.traverse((filho) => {
            if (filho instanceof THREE.Mesh) {
              filho.castShadow = nivel === "T2";
              filho.receiveShadow = nivel === "T2";
            }
          });
        };

        // 1. Caderneta A5 deitada à esquerda
        const caderneta = gltfCaderneta.scene;
        ativarSombras(caderneta);
        caderneta.rotation.y = 0.12;
        alvosConjunto.caderneta = nivelarNoChao(caderneta, -0.055, 0.02);
        grupoRaiz.add(caderneta);

        // 2. Estojo kraft deitado à direita da caderneta
        const estojo = gltfEstojo.scene;
        ativarSombras(estojo);
        estojo.rotation.y = -0.08;
        alvosConjunto.estojo = nivelarNoChao(estojo, 0.068, 0.03);
        grupoRaiz.add(estojo);

        // 3. Canetas (no arquivo vêm em pé; rotacionar para repousarem deitadas no tampo com Box3 em y = 0)
        const canetas = gltfCanetas.scene;
        ativarSombras(canetas);
        canetas.rotation.set(-Math.PI / 2, 0, 0.14);
        alvosConjunto.canetas = nivelarNoChao(canetas, 0.132, 0.04);
        grupoRaiz.add(canetas);
        aplicarCortePontasCanetas(canetas);

        // 4. Copo 350 ml atrás e à direita da caderneta (exclusivo do kit completo)
        if (gltfCopo) {
          const copo = gltfCopo.scene;
          ativarSombras(copo);
          copo.rotation.y = -0.25;
          alvosConjunto.copo = nivelarNoChao(copo, 0.085, -0.105);
          grupoRaiz.add(copo);
        }

        const vistaConjunto = calcularVistaConjunto(
          opcoes.kit,
          focoInicial,
          alvosConjunto
        );
        aplicarVista(vistaConjunto, false);
      }
    }

    if (!disposed) {
      modelosNaCena = true;
      renderOnce();
      if (sweepActive) {
        requestRender();
      }
    }
  } catch (err) {
    if (!disposed) {
      const error = err instanceof Error ? err : new Error(String(err));
      dispose();
      if (ehErroWebp(err)) {
        opcoes.onWebpUnsupported?.(error);
      } else {
        opcoes.onError?.(error);
      }
    }
  }

  return {
    irParaFoco(foco, instantaneo) {
      if (disposed || contextLost) return;
      if (opcoes.cena.tipo === "unico") {
        const vista = calcularVistaUnica(opcoes.cena.modelo, opcoes.kit);
        aplicarVista(vista, !(instantaneo ?? reducedMotion));
        requestRender();
        return;
      }
      const vista = calcularVistaConjunto(opcoes.kit, foco, alvosConjunto);
      aplicarVista(vista, !(instantaneo ?? reducedMotion));
      requestRender();
    },
    girarPasso(deltaAzimuthRad) {
      if (disposed || contextLost) return;
      controls.rotate(deltaAzimuthRad, 0, !reducedMotion);
      requestRender();
    },
    aproximarPasso(deltaZoom) {
      if (disposed || contextLost) return;
      controls.dolly(deltaZoom, !reducedMotion);
      requestRender();
    },
    lerTelemetria,
    dispose,
  };
}
