/* =========================================================================
   TOSHI: PAW HEIST — Shared Three.js Renderer (3D Perspective + 2D Ortho)
   -------------------------------------------------------------------------
   Powers BOTH /3d/ (PerspectiveCamera) and /2d/ (OrthographicCamera) from
   the exact same Three.js WebGL2 + PBR + Shadow + UnrealBloomPass pipeline.
   Reads live state directly from TCB.Game without modifying game logic.
   ========================================================================= */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const T = 32; // world units per tile in TCB.Game

/* ---- Procedural PBR rocky/stone normal + roughness map generator ---- */
function makeRockyMaps(img, bumpStrength = 2.6, grainAmt = 14) {
  const w = Math.min(256, img.width || 128);
  const h = Math.min(256, img.height || 128);
  const srcCv = document.createElement('canvas');
  srcCv.width = w; srcCv.height = h;
  const sctx = srcCv.getContext('2d');
  sctx.drawImage(img, 0, 0, w, h);
  const sd = sctx.getImageData(0, 0, w, h).data;

  const height = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const lum = (sd[i] * 0.299 + sd[i + 1] * 0.587 + sd[i + 2] * 0.114) / 255;
      // deterministic micro-stone grain
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = ((n - Math.floor(n)) - 0.5) * (grainAmt / 255);
      height[y * w + x] = Math.max(0, Math.min(1, lum + grain));
    }
  }

  const nCv = document.createElement('canvas');
  nCv.width = w; nCv.height = h;
  const nctx = nCv.getContext('2d');
  const nImg = nctx.createImageData(w, h);

  const rCv = document.createElement('canvas');
  rCv.width = w; rCv.height = h;
  const rctx = rCv.getContext('2d');
  const rImg = rctx.createImageData(w, h);

  const sample = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y),                           r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - tl - 2 * l - bl) * bumpStrength;
      const dy = (bl + 2 * b + br - tl - 2 * t - tr) * bumpStrength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      nImg.data[idx]     = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(( dz * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // Roughness: crevices rougher, raised stone slightly smoother
      const hv = height[y * w + x];
      const rough = Math.round(Math.max(95, Math.min(240, (0.86 - hv * 0.34) * 255)));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCv);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCv);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

function makeTexture(img, { srgb = true, repeat = false, nearest = false } = {}) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (nearest) {
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeShadowDiscTex() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(4,10,30,0.62)');
  g.addColorStop(0.6, 'rgba(4,10,30,0.28)');
  g.addColorStop(1, 'rgba(4,10,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeBadgeTex(text, color = '#fff', bg = 'rgba(12,18,36,0.88)', border = '#ffcf3a') {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = '900 36px "Inter Tight", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(14, 10, 100, 44, 14);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#090e1c';
  ctx.strokeText(text, 64, 33);
  ctx.fillStyle = color;
  ctx.fillText(text, 64, 33);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ToshiThreeRenderer {
  constructor(canvas, mode = '3d') {
    this.canvas = canvas;
    this.mode = mode === '2d' ? '2d' : '3d';
    this.is3D = this.mode === '3d';

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#091b48');
    if (this.is3D) {
      this.scene.fog = new THREE.FogExp2('#091b48', 0.014);
    }

    this.camera = this.is3D
      ? new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 140)
      : new THREE.OrthographicCamera(-10, 10, 6, -6, 0.1, 80);

    if (!this.is3D) {
      this.camera.up.set(0, 0, -1);
    }

    // Post-processing: RenderPass + UnrealBloomPass + OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(800, 600),
      this.is3D ? 0.56 : 0.46,  // strength
      0.42,                      // radius
      0.92                       // threshold — keeps floor/walls crisp while lasers & coins glow!
    );
    this.composer.addPass(this.bloomPass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Lighting rig: cool night-vault ambient + crisp directional key so blue stone reads clearly
    this.hemi = new THREE.HemisphereLight('#8dc4ff', '#0b1e54', this.is3D ? 0.92 : 1.15);
    this.scene.add(this.hemi);

    this.dirLight = new THREE.DirectionalLight('#d7ebff', this.is3D ? 0.95 : 0.85);
    this.dirLight.position.set(8, 18, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 55;
    this.dirLight.shadow.camera.left = -18;
    this.dirLight.shadow.camera.right = 18;
    this.dirLight.shadow.camera.top = 18;
    this.dirLight.shadow.camera.bottom = -18;
    this.dirLight.shadow.bias = -0.0012;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.levelRoot = new THREE.Group();
    this.scene.add(this.levelRoot);

    this.texCache = {};
    this.matsReady = false;
    this.currentGame = null;
    this.camPos = new THREE.Vector3();
    this.camTarget = new THREE.Vector3();
    this.camInit = false;
    this.vw = 1; this.vh = 1; this.dpr = 1;

    this.shadowDiscTex = makeShadowDiscTex();
    this.badgeAlertTex = makeBadgeTex('!', '#ff4d5e', 'rgba(15,20,38,0.9)', '#ff4d5e');
    this.badgeWarnTex  = makeBadgeTex('?', '#ffcf3a', 'rgba(15,20,38,0.9)', '#ffcf3a');
    this.badgeHeartTex = makeBadgeTex('♥', '#ff7ab0', 'rgba(15,20,38,0.9)', '#ff7ab0');

    // Reusable per-level dynamic pools
    this.coinMeshes = [];
    this.shelfBottles = [];
    this.laserObjs = [];
    this.cameraObjs = [];
    this.dogObjs = [];
    this.propObjs = [];
    this.exitObjs = [];
    this.fxGroup = new THREE.Group();
    this.toshiObj = null;
    this.hideRing = null;
    this.aimLine = null;
    this.aimRing = null;
  }

  ensureMaterials() {
    if (this.matsReady) return;
    const I = window.TCB && TCB.Art && TCB.Art.images ? TCB.Art.images : {};
    if (!I.floorA || !I.floorB || !I.wallTex) return; // wait until Art.load finishes

    const floorAMap = makeTexture(I.floorA, { srgb: true, repeat: true });
    const floorBMap = makeTexture(I.floorB, { srgb: true, repeat: true });
    const wallMap   = makeTexture(I.wallTex, { srgb: true, repeat: true });

    const floorANorm = makeRockyMaps(I.floorA, 2.4, 16);
    const floorBNorm = makeRockyMaps(I.floorB, 2.4, 16);
    const wallNorm   = makeRockyMaps(I.wallTex, 3.4, 22);

    this.matFloorA = new THREE.MeshStandardMaterial({
      map: floorAMap,
      normalMap: floorANorm.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: floorANorm.roughnessMap,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.matFloorB = new THREE.MeshStandardMaterial({
      map: floorBMap,
      normalMap: floorBNorm.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: floorBNorm.roughnessMap,
      roughness: 0.72,
      metalness: 0.08,
    });

    this.matWallSide = new THREE.MeshStandardMaterial({
      map: wallMap,
      color: new THREE.Color('#ccecff'),
      normalMap: wallNorm.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: wallNorm.roughnessMap,
      roughness: 0.82,
      metalness: 0.05,
    });
    this.matWallTop = new THREE.MeshStandardMaterial({
      map: wallMap,
      color: new THREE.Color('#d8f2ff'),
      normalMap: wallNorm.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: wallNorm.roughnessMap,
      roughness: 0.75,
      metalness: 0.06,
    });

    if (I.crate || I.box) {
      const cImg = I.box || I.crate;
      const cTex = makeTexture(cImg, { srgb: true });
      const cNorm = makeRockyMaps(cImg, 2.2, 10);
      this.matCrate = new THREE.MeshStandardMaterial({
        map: cTex,
        normalMap: cNorm.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 0.78,
        metalness: 0.04,
      });
    } else {
      this.matCrate = new THREE.MeshStandardMaterial({ color: '#9c6631', roughness: 0.8 });
    }

    this.matTable = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.72, metalness: 0.05 });
    this.matVent  = new THREE.MeshStandardMaterial({ color: '#1b2a44', roughness: 0.55, metalness: 0.45 });

    if (I.shelfFull) {
      this.matShelf = new THREE.MeshStandardMaterial({
        map: makeTexture(I.shelfFull, { srgb: true }),
        roughness: 0.75,
        metalness: 0.08,
      });
    } else {
      this.matShelf = new THREE.MeshStandardMaterial({ color: '#6b4320', roughness: 0.8 });
    }

    this.matCoinRim = new THREE.MeshStandardMaterial({
      color: '#ffcf33',
      emissive: new THREE.Color('#ffb800'),
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.85,
    });
    if (I.coin) {
      this.matCoinFace = new THREE.MeshStandardMaterial({
        map: makeTexture(I.coin, { srgb: true }),
        emissive: new THREE.Color('#ffbe22'),
        emissiveIntensity: 0.42,
        roughness: 0.28,
        metalness: 0.7,
      });
    } else {
      this.matCoinFace = this.matCoinRim;
    }

    // HDR neon red laser core (triggers UnrealBloomPass!)
    this.matLaserCore = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.6, 0.22, 0.42),
      toneMapped: false,
    });
    this.matLaserGlow = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff2d45'),
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.matLaserWarn = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 0.9, 0.15),
      transparent: true,
      opacity: 0.65,
      toneMapped: false,
    });

    // Sprite textures (Phill's own art!)
    if (I.toshiSheet) {
      this.toshiSheetTex = makeTexture(I.toshiSheet, { srgb: true });
      this.toshiSheetTex.wrapS = THREE.RepeatWrapping;
      this.toshiSheetTex.wrapT = THREE.RepeatWrapping;
    }
    if (I.bearSheet) {
      this.bearSheetTex = makeTexture(I.bearSheet, { srgb: true });
      this.bearSheetTex.wrapS = THREE.RepeatWrapping;
      this.bearSheetTex.wrapT = THREE.RepeatWrapping;
    }

    // Decor prop textures
    this.propTex = {};
    for (const k of ['decorJar', 'decorJarTipped', 'decorBush', 'decorBushRustled', 'decorHive', 'decorHiveBroken', 'laserPost', 'camera']) {
      if (I[k]) this.propTex[k] = makeTexture(I[k], { srgb: true });
    }

    this.matsReady = true;
  }

  resize(vw, vh) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (vw === this.vw && vh === this.vh && dpr === this.dpr) return;
    this.vw = Math.max(1, vw);
    this.vh = Math.max(1, vh);
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.vw, this.vh, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.vw, this.vh);
    this.bloomPass.setSize(this.vw, this.vh);
    if (this.is3D) {
      this.camera.aspect = this.vw / this.vh;
      this.camera.updateProjectionMatrix();
    }
  }

  clearLevel() {
    while (this.levelRoot.children.length) {
      const ch = this.levelRoot.children[0];
      this.levelRoot.remove(ch);
    }
    this.coinMeshes = [];
    this.shelfBottles = [];
    this.laserObjs = [];
    this.cameraObjs = [];
    this.dogObjs = [];
    this.propObjs = [];
    this.exitObjs = [];
    this.fxGroup = new THREE.Group();
    this.toshiObj = null;
    this.camInit = false;
  }

  buildLevel(game) {
    this.clearLevel();
    this.currentGame = game;
    const W = game.w, H = game.h;
    const wallH = this.is3D ? 1.05 : 0.32;

    // Position directional light centered on the vault
    this.dirLight.position.set(W * 0.5 + 7, 19, H * 0.5 + 9);
    this.dirLight.target.position.set(W * 0.5, 0, H * 0.5);
    const span = Math.max(W, H) * 0.72 + 4;
    this.dirLight.shadow.camera.left = -span;
    this.dirLight.shadow.camera.right = span;
    this.dirLight.shadow.camera.top = span;
    this.dirLight.shadow.camera.bottom = -span;
    this.dirLight.shadow.camera.updateProjectionMatrix();

    // Surround stone apron outside the map
    const apronGeo = new THREE.PlaneGeometry(W + 32, H + 32);
    const apronMat = new THREE.MeshStandardMaterial({
      color: '#0e2869',
      roughness: 0.9,
      metalness: 0.05,
    });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(W / 2, -0.04, H / 2);
    apron.receiveShadow = true;
    this.levelRoot.add(apron);

    // Count floor A, floor B, and walls for InstancedMeshes
    const floorACoords = [], floorBCoords = [], wallCoords = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = game.grid[y][x];
        if (ch === '#') {
          wallCoords.push([x, y]);
        } else {
          if ((x + y) % 2 === 0) floorACoords.push([x, y]);
          else floorBCoords.push([x, y]);
        }
      }
    }

    const dummy = new THREE.Object3D();

    // Checkered blue rocky floor
    const tileGeo = new THREE.BoxGeometry(1, 0.12, 1);
    const instA = new THREE.InstancedMesh(tileGeo, this.matFloorA, floorACoords.length);
    instA.receiveShadow = true;
    floorACoords.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, -0.06, y + 0.5);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      instA.setMatrixAt(i, dummy.matrix);
    });
    this.levelRoot.add(instA);

    const instB = new THREE.InstancedMesh(tileGeo, this.matFloorB, floorBCoords.length);
    instB.receiveShadow = true;
    floorBCoords.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, -0.06, y + 0.5);
      dummy.updateMatrix();
      instB.setMatrixAt(i, dummy.matrix);
    });
    this.levelRoot.add(instB);

    // Light-blue rocky stone walls + top bevel cap
    const wallGeo = new THREE.BoxGeometry(1.002, wallH, 1.002);
    const instWall = new THREE.InstancedMesh(wallGeo, this.matWallSide, wallCoords.length);
    instWall.castShadow = true;
    instWall.receiveShadow = true;
    const capGeo = new THREE.BoxGeometry(0.94, 0.08, 0.94);
    const instCap = new THREE.InstancedMesh(capGeo, this.matWallTop, wallCoords.length);
    instCap.receiveShadow = true;
    wallCoords.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, wallH / 2, y + 0.5);
      dummy.updateMatrix();
      instWall.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + 0.5, wallH + 0.035, y + 0.5);
      dummy.updateMatrix();
      instCap.setMatrixAt(i, dummy.matrix);
    });
    this.levelRoot.add(instWall);
    this.levelRoot.add(instCap);

    // Special tiles: Box (B), Table (T), Shelf (H), Vent (V), Exit (E)
    const crateH = this.is3D ? 0.68 : 0.24;
    const crateGeo = new THREE.BoxGeometry(0.8, crateH, 0.8);
    const tableTopGeo = new THREE.BoxGeometry(0.88, 0.1, 0.88);
    const tableLegGeo = new THREE.BoxGeometry(0.1, 0.45, 0.1);
    const ventGeo = new THREE.BoxGeometry(0.9, 0.06, 0.9);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = game.grid[y][x];
        if (ch === 'B') {
          const m = new THREE.Mesh(crateGeo, this.matCrate);
          m.position.set(x + 0.5, crateH / 2, y + 0.5);
          m.castShadow = true;
          m.receiveShadow = true;
          this.levelRoot.add(m);
        } else if (ch === 'T') {
          const tg = new THREE.Group();
          const top = new THREE.Mesh(tableTopGeo, this.matTable);
          top.position.y = this.is3D ? 0.48 : 0.2;
          top.castShadow = true; top.receiveShadow = true;
          tg.add(top);
          if (this.is3D) {
            for (const [lx, lz] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) {
              const leg = new THREE.Mesh(tableLegGeo, this.matTable);
              leg.position.set(lx, 0.22, lz);
              leg.castShadow = true;
              tg.add(leg);
            }
          }
          tg.position.set(x + 0.5, 0, y + 0.5);
          this.levelRoot.add(tg);
        } else if (ch === 'V') {
          const vm = new THREE.Mesh(ventGeo, this.matVent);
          vm.position.set(x + 0.5, 0.03, y + 0.5);
          vm.receiveShadow = true;
          this.levelRoot.add(vm);
          // metallic louver bars
          const barMat = new THREE.MeshStandardMaterial({ color: '#4d658a', metalness: 0.7, roughness: 0.35 });
          for (let b = -0.3; b <= 0.31; b += 0.15) {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.045), barMat);
            bar.position.set(x + 0.5, 0.065, y + 0.5 + b);
            this.levelRoot.add(bar);
          }
        } else if (ch === 'E') {
          const eg = new THREE.Group();
          const frame = new THREE.Mesh(
            new THREE.BoxGeometry(0.92, 0.08, 0.92),
            new THREE.MeshStandardMaterial({ color: '#0f2438', metalness: 0.6, roughness: 0.4 })
          );
          frame.position.y = 0.04;
          eg.add(frame);
          const padMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(0.18, 2.2, 1.05),
            toneMapped: false,
          });
          const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), padMat);
          pad.rotation.x = -Math.PI / 2;
          pad.position.y = 0.085;
          eg.add(pad);
          const ringMat = new THREE.MeshBasicMaterial({
            color: '#18c97a', transparent: true, opacity: 0.55,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
          });
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.5, 24), ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.1;
          eg.add(ring);
          const pt = new THREE.PointLight('#18c97a', 2.2, 4.2, 1.6);
          pt.position.y = 0.6;
          eg.add(pt);
          eg.position.set(x + 0.5, 0, y + 0.5);
          this.levelRoot.add(eg);
          this.exitObjs.push({ group: eg, ring, padMat });
        }
      }
    }

    // Shelves (H) + breakable milk bottle
    const shelfH = this.is3D ? 0.85 : 0.28;
    for (const s of game.shelves) {
      const sg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, shelfH, 0.86), this.matShelf);
      body.position.y = shelfH / 2;
      body.castShadow = true; body.receiveShadow = true;
      sg.add(body);
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.15, 0.34, 10),
        new THREE.MeshStandardMaterial({ color: '#eef7ff', emissive: '#66b8ff', emissiveIntensity: 0.5, roughness: 0.2 })
      );
      bottle.position.y = shelfH + 0.17;
      bottle.castShadow = true;
      sg.add(bottle);
      sg.position.set(s.tx + 0.5, 0, s.ty + 0.5);
      this.levelRoot.add(sg);
      this.shelfBottles.push({ shelf: s, bottle });
    }

    // Bear decor props (honey jars, berry bushes, beehives)
    for (const d of (game.def.decor || [])) {
      const spec = TCB.DECOR && TCB.DECOR[d.kind];
      if (!spec || !this.propTex[spec.img]) continue;
      const sz = (spec.scale || 0.9) * (d.scale || 1);
      const mat = new THREE.MeshStandardMaterial({
        map: this.propTex[spec.img],
        transparent: true,
        alphaTest: 0.18,
        roughness: 0.72,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), mat);
      const px = d.at[0] + 0.5 + (d.ox || 0);
      const pz = d.at[1] + 0.5 + (d.oy || 0);
      if (this.is3D) {
        mesh.position.set(px, sz * 0.42, pz);
        mesh.rotation.x = -Math.PI * 0.28;
      } else {
        mesh.position.set(px, 0.08, pz);
        mesh.rotation.x = -Math.PI / 2;
      }
      if (d.flip) mesh.scale.x = -1;
      this.levelRoot.add(mesh);
      // match to interactive prop if any
      const match = game.props.find(p => p.d === d);
      this.propObjs.push({ mesh, mat, d, prop: match || null });
    }

    // Glowing Loot Coins (3D spinning gold coins with bloom!)
    const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.09, 20);
    const coinMats = [this.matCoinRim, this.matCoinFace, this.matCoinFace];
    const haloGeo = new THREE.RingGeometry(0.22, 0.34, 20);
    for (const c of game.coins) {
      const cg = new THREE.Group();
      const mesh = new THREE.Mesh(coinGeo, coinMats);
      if (this.is3D) {
        mesh.rotation.x = Math.PI / 2;
      }
      mesh.castShadow = true;
      cg.add(mesh);
      const haloMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.65, 1.25, 0.2),
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.26;
      cg.add(halo);
      cg.position.set(c.x / T, this.is3D ? 0.36 : 0.22, c.y / T);
      this.levelRoot.add(cg);
      this.coinMeshes.push({ coin: c, group: cg, mesh, halo });
    }

    // Red Laser Grids (emitters + blooming laser beams)
    const emitterGeo = new THREE.BoxGeometry(0.32, this.is3D ? 0.65 : 0.26, 0.32);
    const emitterMat = new THREE.MeshStandardMaterial({ color: '#1b263d', metalness: 0.7, roughness: 0.35 });
    for (const l of game.lasers) {
      const ax = l.ax / T, az = l.ay / T, bx = l.bx / T, bz = l.by / T;
      const len = Math.hypot(bx - ax, bz - az);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const ang = Math.atan2(bz - az, bx - ax);
      const beamY = this.is3D ? 0.44 : 0.24;

      const lg = new THREE.Group();
      const leds = [];
      for (const [ex, ez] of [[ax, az], [bx, bz]]) {
        const post = new THREE.Mesh(emitterGeo, emitterMat);
        post.position.set(ex, (this.is3D ? 0.65 : 0.26) / 2, ez);
        post.castShadow = true;
        lg.add(post);
        const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.2, 0.35), toneMapped: false });
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), ledMat);
        led.position.set(ex, beamY + 0.14, ez);
        lg.add(led);
        leds.push(ledMat);
      }

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, len, 10), this.matLaserCore);
      core.rotation.z = Math.PI / 2;
      core.rotation.y = -ang;
      core.position.set(mx, beamY, mz);
      lg.add(core);

      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, len, 10), this.matLaserGlow);
      glow.rotation.z = Math.PI / 2;
      glow.rotation.y = -ang;
      glow.position.set(mx, beamY, mz);
      lg.add(glow);

      const warn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 8), this.matLaserWarn);
      warn.rotation.z = Math.PI / 2;
      warn.rotation.y = -ang;
      warn.position.set(mx, beamY, mz);
      warn.visible = false;
      lg.add(warn);

      // Dynamic red laser point light at midpoint for floor bounce
      const pt = new THREE.PointLight('#ff2d45', 1.8, 3.8, 1.8);
      pt.position.set(mx, beamY + 0.15, mz);
      lg.add(pt);

      this.levelRoot.add(lg);
      this.laserObjs.push({ laser: l, core, glow, warn, leds, pt });
    }

    // Pro-mode Security Cameras
    for (const c of game.cameras) {
      const cg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.2, 0.36),
        new THREE.MeshStandardMaterial({ color: '#273654', metalness: 0.65, roughness: 0.3 })
      );
      cg.add(body);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.2, 0.3), toneMapped: false })
      );
      led.position.set(0, 0.08, 0.16);
      cg.add(led);
      cg.position.set(c.x / T, this.is3D ? 0.92 : 0.35, c.y / T);
      this.levelRoot.add(cg);

      const coneGeo = new THREE.BufferGeometry();
      const coneMat = new THREE.MeshBasicMaterial({
        color: '#ffd62e', transparent: true, opacity: 0.28,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      this.levelRoot.add(cone);
      this.cameraObjs.push({ cam: c, group: cg, cone, coneMat });
    }

    // Patrolling Bear Guards + Real-Time Shadow-Casting SpotLights + Raycast Cones
    for (const d of game.dogs) {
      const dg = new THREE.Group();
      const bearTex = this.bearSheetTex ? this.bearSheetTex.clone() : null;
      if (bearTex) {
        bearTex.needsUpdate = true;
        bearTex.repeat.set(1 / 6, 1 / 10);
      }
      const scale = (d.boss ? 1.25 : 1.0) * (this.is3D ? 1.85 : 1.65);
      const spriteMat = new THREE.MeshStandardMaterial({
        map: bearTex,
        transparent: true,
        alphaTest: 0.18,
        roughness: 0.85,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      const sprite = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), spriteMat);
      if (this.is3D) {
        sprite.rotation.x = -Math.PI * 0.28;
        sprite.position.y = scale * 0.42;
      } else {
        sprite.rotation.x = -Math.PI / 2;
        sprite.position.y = 0.26;
      }
      dg.add(sprite);

      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(scale * 0.65, scale * 0.42),
        new THREE.MeshBasicMaterial({ map: this.shadowDiscTex, transparent: true, depthWrite: false })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.015;
      dg.add(sh);

      // Status icon badge above bear's head
      const badgeMat = new THREE.SpriteMaterial({ map: this.badgeWarnTex, transparent: true, depthTest: false });
      const badge = new THREE.Sprite(badgeMat);
      badge.scale.set(0.7, 0.35, 1);
      badge.position.y = this.is3D ? scale * 0.92 : 0.7;
      badge.visible = false;
      dg.add(badge);

      this.levelRoot.add(dg);

      // Real-time shadow-casting SpotLight (the bear's flashlight!)
      const spot = new THREE.SpotLight('#ffd62e', this.is3D ? 9.5 : 7.5, (d.range / T) + 2.2, d.fov * 0.56, 0.52, 1.35);
      spot.castShadow = true;
      spot.shadow.mapSize.set(512, 512);
      spot.shadow.camera.near = 0.25;
      spot.shadow.camera.far = (d.range / T) + 3.0;
      spot.shadow.bias = -0.0018;
      this.levelRoot.add(spot);
      this.levelRoot.add(spot.target);

      // Raycast-clipped floor vision cone (exact gameplay stealth boundary!)
      const coneMat = new THREE.MeshBasicMaterial({
        color: '#ffd62e',
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const coneMesh = new THREE.Mesh(new THREE.BufferGeometry(), coneMat);
      this.levelRoot.add(coneMesh);

      // Close-sense ring around the guard's feet
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#ffd62e',
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(new THREE.BufferGeometry(), ringMat);
      this.levelRoot.add(ringMesh);

      // Warm flashlight lens flare orb (subtle bloom)
      const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 0.65), toneMapped: false });
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), lensMat);
      this.levelRoot.add(lens);

      this.dogObjs.push({
        dog: d, group: dg, sprite, tex: bearTex, badge, badgeMat,
        spot, coneMesh, coneMat, ringMesh, ringMat, lens, lensMat,
      });
    }

    // Toshi Hero (Phill's real animated sprite sheet!)
    const tg = new THREE.Group();
    const toshiTex = this.toshiSheetTex ? this.toshiSheetTex.clone() : null;
    if (toshiTex) {
      toshiTex.needsUpdate = true;
      toshiTex.repeat.set(1 / 6, 1 / 15);
    }
    const tScale = this.is3D ? 1.72 : 1.56;
    const tMat = new THREE.MeshStandardMaterial({
      map: toshiTex,
      transparent: true,
      alphaTest: 0.16,
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const tSprite = new THREE.Mesh(new THREE.PlaneGeometry(tScale, tScale), tMat);
    if (this.is3D) {
      tSprite.rotation.x = -Math.PI * 0.28;
      tSprite.position.y = tScale * 0.42;
    } else {
      tSprite.rotation.x = -Math.PI / 2;
      tSprite.position.y = 0.28;
    }
    tg.add(tSprite);

    const tShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.58),
      new THREE.MeshBasicMaterial({ map: this.shadowDiscTex, transparent: true, depthWrite: false })
    );
    tShadow.rotation.x = -Math.PI / 2;
    tShadow.position.y = 0.018;
    tg.add(tShadow);

    // Subtle hero rim light so Toshi always pops in dark corners
    const tLight = new THREE.PointLight('#6db6ff', 1.1, 3.0, 2.0);
    tLight.position.y = 0.9;
    tg.add(tLight);

    // Vent / hidden glowing eyes
    const eyesGroup = new THREE.Group();
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 0.5), toneMapped: false });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    eyeL.position.set(-0.1, 0.26, 0);
    eyeR.position.set( 0.1, 0.26, 0);
    eyesGroup.add(eyeL, eyeR);
    eyesGroup.visible = false;
    tg.add(eyesGroup);

    this.levelRoot.add(tg);
    this.toshiObj = { group: tg, sprite: tSprite, mat: tMat, tex: toshiTex, shadow: tShadow, eyes: eyesGroup };

    // Hide-spot highlight ring
    this.hideRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, 4),
      new THREE.MeshBasicMaterial({ color: '#ffcf3a', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    this.hideRing.rotation.x = -Math.PI / 2;
    this.hideRing.rotation.z = Math.PI / 4;
    this.hideRing.position.y = 0.06;
    this.hideRing.visible = false;
    this.levelRoot.add(this.hideRing);

    // Honey-jar throw aim ring
    this.aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.36, 20),
      new THREE.MeshBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    this.aimRing.rotation.x = -Math.PI / 2;
    this.aimRing.position.y = 0.07;
    this.aimRing.visible = false;
    this.levelRoot.add(this.aimRing);

    this.levelRoot.add(this.fxGroup);
  }

  updateRaycastCone(mesh, game, ox, oy, startAng, fov, range, N = 36, y = 0.03) {
    const positions = new Float32Array((N + 2) * 3);
    const indices = [];
    positions[0] = ox / T;
    positions[1] = y;
    positions[2] = oy / T;
    for (let i = 0; i <= N; i++) {
      const ang = startAng - fov / 2 + (fov * i) / N;
      const r = game.castRay(ox, oy, ang, range);
      const px = (ox + Math.cos(ang) * r) / T;
      const pz = (oy + Math.sin(ang) * r) / T;
      const idx = (i + 1) * 3;
      positions[idx]     = px;
      positions[idx + 1] = y;
      positions[idx + 2] = pz;
      if (i > 0) indices.push(0, i, i + 1);
    }
    mesh.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    mesh.geometry = geo;
  }

  updateCamera(game, dt) {
    const W = game.w, H = game.h;
    const tx = game.toshi.x / T;
    const tz = game.toshi.y / T;
    const k = this.camInit ? (1 - Math.pow(0.0015, Math.max(0.016, dt || 0.016))) : 1;

    if (this.is3D) {
      // Elevated 3/4 stealth perspective following Toshi smoothly
      const targetX = Math.max(3.5, Math.min(W - 3.5, tx));
      const targetZ = Math.max(2.5, Math.min(H - 2.5, tz));
      const desiredTarget = new THREE.Vector3(targetX, 0.25, targetZ);
      const desiredPos = new THREE.Vector3(targetX, 10.8, targetZ + 9.2);

      this.camTarget.lerp(desiredTarget, k);
      this.camPos.lerp(desiredPos, k);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
    } else {
      // 2D Top-Down Three.js OrthographicCamera!
      const aspect = this.vw / this.vh;
      const hudFrac = Math.min(0.16, (game.topPad || 54) / Math.max(1, this.vh));
      const availH = H / (1 - hudFrac);
      // Fit full map on wide screens, zoom & follow on narrow screens (matching game.js feel)
      const minSpanX = Math.min(W + 1.2, Math.max(11, W * 0.75));
      let frustumH = Math.max(availH + 0.8, (minSpanX) / aspect);
      if (frustumH * aspect < W + 0.8 && this.vw >= 760) {
        frustumH = (W + 0.8) / aspect;
      }
      const frustumW = frustumH * aspect;

      this.camera.left   = -frustumW / 2;
      this.camera.right  =  frustumW / 2;
      this.camera.top    =  frustumH / 2;
      this.camera.bottom = -frustumH / 2;
      this.camera.updateProjectionMatrix();

      const cx = frustumW >= W ? W / 2 : Math.max(frustumW / 2, Math.min(W - frustumW / 2, tx));
      const cz = frustumH >= H ? (H / 2 - hudFrac * frustumH * 0.35) : Math.max(frustumH / 2 - 0.8, Math.min(H - frustumH / 2 + 0.5, tz));
      const desired = new THREE.Vector3(cx, 24, cz);
      this.camPos.lerp(desired, k);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camPos.x, 0, this.camPos.z);
    }
    this.camInit = true;
  }

  render(game, vw, vh, dt) {
    this.ensureMaterials();
    if (!this.matsReady) return;
    this.resize(vw, vh);

    if (this.currentGame !== game) {
      this.buildLevel(game);
    }

    const a = game.anim || 0;

    // 1. Update Exits
    for (const ex of this.exitObjs) {
      const s = 1 + 0.14 * Math.sin(a * 4);
      ex.ring.scale.set(s, s, 1);
    }

    // 2. Update Shelf breakable bottles
    for (const sb of this.shelfBottles) {
      sb.bottle.visible = !!sb.shelf.full;
    }

    // 3. Update Coins (spin + bob + collect)
    for (const cm of this.coinMeshes) {
      cm.group.visible = !cm.coin.taken;
      if (!cm.coin.taken) {
        const bob = Math.sin(a * 3.4 + cm.coin.phase) * 0.08;
        cm.group.position.y = (this.is3D ? 0.38 : 0.24) + bob;
        if (this.is3D) {
          cm.mesh.rotation.z = a * 2.2 + cm.coin.phase;
        } else {
          cm.mesh.rotation.y = a * 1.8 + cm.coin.phase;
        }
        const hs = 0.92 + 0.15 * Math.sin(a * 4 + cm.coin.phase);
        cm.halo.scale.set(hs, hs, 1);
      }
    }

    // 4. Update Props (jar grabbed, bush rustled, hive broken)
    for (const po of this.propObjs) {
      if (!po.prop) continue;
      if (po.prop.kind === 'jar') {
        po.mesh.visible = !po.prop.used;
      } else if (po.prop.kind === 'hive' && po.prop.used && this.propTex.decorHiveBroken) {
        if (po.mat.map !== this.propTex.decorHiveBroken) {
          po.mat.map = this.propTex.decorHiveBroken;
          po.mat.needsUpdate = true;
        }
      } else if (po.prop.kind === 'bush' && po.prop.rustle > 0) {
        po.mesh.rotation.z = Math.sin(a * 35) * 0.12 * po.prop.rustle;
      } else {
        po.mesh.rotation.z = 0;
      }
    }

    // 5. Update Lasers
    for (const lo of this.laserObjs) {
      const l = lo.laser;
      const flicker = l.warn && Math.floor(a * 20) % 2 === 0;
      lo.core.visible = l.active;
      lo.glow.visible = l.active;
      lo.warn.visible = !l.active && flicker;
      lo.pt.intensity = l.active ? (1.8 + 0.4 * Math.sin(a * 16)) : (flicker ? 0.8 : 0);
      const ledCol = l.active ? new THREE.Color(3.4, 0.2, 0.35)
        : (l.warn ? new THREE.Color(2.4, 1.1, 0.15) : new THREE.Color(0.35, 0.15, 0.18));
      for (const lm of lo.leds) lm.color.copy(ledCol);
    }

    // 6. Update Pro Security Cameras
    for (const co of this.cameraObjs) {
      const c = co.cam;
      co.group.rotation.y = -c.angle + Math.PI / 2;
      this.updateRaycastCone(co.cone, game, c.x, c.y, c.angle, c.fov, c.range, 20, 0.032);
      const col = c.suspicion > 0 ? '#ff2d45' : '#ffd62e';
      co.coneMat.color.set(col);
    }

    // 7. Update Bear Guards + Real-Time Shadow-Casting SpotLights + Vision Cones
    for (const go of this.dogObjs) {
      const d = go.dog;
      game.guardPose(d, dt);
      if (d._px != null) d.walk = ((d.walk || 0) + Math.hypot(d.x - d._px, d.y - d._py) / TCB.BEAR_SHEET.stride) % 1;
      if (d.stun > 0) d.walk = ((d.walk || 0) + 0.02) % 1;
      d._px = d.x; d._py = d.y;

      const gx = d.x / T, gz = d.y / T;
      go.group.position.set(gx, 0, gz);

      // UV frame from Phill's bear-guard-sheet.webp (6 cols x 10 rows)
      if (go.tex) {
        const B = TCB.BEAR_SHEET;
        const facing = d.facing || 'down';
        let row = B.rows[facing] != null ? B.rows[facing] : 0;
        let col = 0;
        if (d.moving || d.stun > 0) {
          col = Math.floor((d.walk || 0) * B.cols) % B.cols;
        } else if (facing === 'down') {
          row = B.idleRow;
          col = Math.floor((d.t || 0) * B.idleFps) % B.cols;
        }
        go.tex.offset.set(col / 6, 1 - (row + 1) / 10);
      }

      // Flashlight SpotLight & Vision Cone
      const activeLight = d.stun <= 0 && !d.distracted;
      go.spot.visible = activeLight;
      go.coneMesh.visible = activeLight;
      go.ringMesh.visible = activeLight;
      go.lens.visible = activeLight;

      if (activeLight) {
        const won = game.state === 'won';
        let hex = '#ffd62e';
        if (!won && (d.state === 'investigate' || d.state === 'search')) hex = '#fb8308';
        if (!won && d.suspicion > 0) hex = '#ff2d45';

        const lx = gx + Math.cos(d.angle) * 0.22;
        const lz = gz + Math.sin(d.angle) * 0.22;
        const ly = this.is3D ? 0.52 : 0.45;
        go.spot.position.set(lx, ly, lz);
        go.spot.target.position.set(
          gx + Math.cos(d.angle) * (d.range / T) * 0.85,
          0.0,
          gz + Math.sin(d.angle) * (d.range / T) * 0.85
        );
        go.spot.color.set(hex);
        go.coneMat.color.set(hex);
        go.ringMat.color.set(hex);
        go.lens.position.set(lx, ly, lz);
        go.lensMat.color.set(hex).multiplyScalar(2.4);

        this.updateRaycastCone(go.coneMesh, game, d.x, d.y, d.angle, d.fov, d.range, 36, 0.028);
        const cr = Math.min(game.mode.closeSense * T, d.range);
        this.updateRaycastCone(go.ringMesh, game, d.x, d.y, 0, Math.PI * 2, cr, 24, 0.022);
      }

      // Status badge (!, ?, ♥)
      if (d.state === 'honey') {
        go.badge.visible = true;
        go.badgeMat.map = this.badgeHeartTex;
      } else if (game.state !== 'won' && d.suspicion >= TCB.CONFIG.DETECT.spottedAt) {
        go.badge.visible = true;
        go.badgeMat.map = this.badgeAlertTex;
      } else if (game.state !== 'won' && (d.suspicion > 0 || d.state === 'investigate' || d.state === 'search')) {
        go.badge.visible = true;
        go.badgeMat.map = this.badgeWarnTex;
      } else {
        go.badge.visible = false;
      }
    }

    // 8. Update Toshi Hero
    const t = game.toshi;
    const to = this.toshiObj;
    to.group.position.set(t.x / T, 0, t.y / T);
    const hideInBush = t.hidden && t.hideKind === 'bush';
    const graceBlink = t.grace > 0 && Math.floor(a * 16) % 2 === 0;
    const showSprite = !hideInBush && !t.inVent && !(t.hidden && t.hideKind === 'T') && !graceBlink;
    to.sprite.visible = showSprite;
    to.shadow.visible = showSprite;
    to.eyes.visible = (t.inVent || (t.hidden && t.hideKind === 'T')) && !graceBlink;

    if (showSprite && to.tex) {
      const [animName, frame] = game.toshiAnim();
      const spec = TCB.TOSHI_SHEET.anims[animName] || TCB.TOSHI_SHEET.anims.idle;
      const col = ((spec.from || 0) + frame) % 6;
      const row = spec.row;
      const mirror = t.face < 0 && (animName === 'knock' || animName === 'coin');
      to.tex.repeat.set(mirror ? -1 / 6 : 1 / 6, 1 / 15);
      to.tex.offset.set(mirror ? (col + 1) / 6 : col / 6, 1 - (row + 1) / 15);
    }

    // Hide-spot indicator & throw aim indicator
    if (game.canHide && !t.hidden) {
      this.hideRing.visible = true;
      this.hideRing.position.set(Math.floor(t.x / T) + 0.5, 0.06, Math.floor(t.y / T) + 0.5);
      this.hideRing.material.opacity = 0.45 + 0.4 * Math.sin(a * 6);
    } else {
      this.hideRing.visible = false;
    }

    if (game.carrying && !t.hidden) {
      const tg = game.throwTarget();
      this.aimRing.visible = true;
      this.aimRing.position.set(tg.x / T, 0.07, tg.y / T);
    } else {
      this.aimRing.visible = false;
    }

    // 9. Update dynamic effects (rings, smoke, honey spots)
    while (this.fxGroup.children.length) {
      const ch = this.fxGroup.children[0];
      this.fxGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }
    for (const hs of (game.honeySpots || [])) {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(0.45, 18),
        new THREE.MeshBasicMaterial({ color: '#ffae1a', transparent: true, opacity: 0.65, side: THREE.DoubleSide })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(hs.x / T, 0.035, hs.y / T);
      this.fxGroup.add(m);
    }
    for (const e of (game.effects || [])) {
      const p = Math.min(1, e.t / e.dur);
      if (e.type === 'ring' || e.type === 'step') {
        const rr = Math.max(0.1, (e.r / T) * p);
        const m = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(0.02, rr - 0.08), rr, 24),
          new THREE.MeshBasicMaterial({
            color: e.type === 'step' ? '#ffffff' : '#ffcf3a',
            transparent: true, opacity: (1 - p) * 0.6, side: THREE.DoubleSide,
          })
        );
        m.rotation.x = -Math.PI / 2;
        m.position.set(e.x / T, 0.05, e.y / T);
        this.fxGroup.add(m);
      } else if (e.type === 'smoke') {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.4 + p * 1.1, 12, 10),
          new THREE.MeshStandardMaterial({ color: '#cfd6ea', transparent: true, opacity: (1 - p) * 0.55, roughness: 1 })
        );
        m.position.set(e.x / T, 0.35 + p * 0.4, e.y / T);
        this.fxGroup.add(m);
      } else if (e.type === 'jar') {
        const x = (e.x0 + (e.x - e.x0) * p) / T;
        const z = (e.y0 + (e.y - e.y0) * p) / T;
        const y = 0.25 + Math.sin(p * Math.PI) * 1.1;
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 10),
          new THREE.MeshStandardMaterial({ color: '#ffb81c', emissive: '#ff8800', emissiveIntensity: 0.6 })
        );
        m.position.set(x, y, z);
        this.fxGroup.add(m);
      }
    }

    // 10. Camera & Render through EffectComposer (with UnrealBloomPass!)
    this.updateCamera(game, dt);
    this.composer.render();
  }
}
