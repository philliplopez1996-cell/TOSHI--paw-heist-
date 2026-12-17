/* =========================================================================
   TOSHI: PAW HEIST — Full 3D Three.js Renderer
   -------------------------------------------------------------------------
   PBR rocky blue checkered floor & light-blue stone walls, real-time
   shadow-casting bear flashlights with drifting dust motes, UnrealBloomPass
   on red lasers / spinning gold coins / emerald exit, smooth look-ahead
   camera, coin pickup bursts, and 100% restored in-world gameplay feedback.
   ========================================================================= */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const T = 32; // world units per tile in TCB.Game

/* ---- Procedural PBR rocky/stone normal + roughness map generator ---- */
function makeRockyMaps(img, bumpStrength = 3.0, grainAmt = 18) {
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
      const n1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const n2 = Math.sin((x * 0.5) * 39.346 + (y * 0.5) * 11.135) * 24634.6345;
      const grain = (((n1 - Math.floor(n1)) * 0.65 + (n2 - Math.floor(n2)) * 0.35) - 0.5) * (grainAmt / 255);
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

      const hv = height[y * w + x];
      const rough = Math.round(Math.max(85, Math.min(242, (0.85 - hv * 0.36) * 255)));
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

function makeTexture(img, { srgb = true, repeat = false } = {}) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeShadowDiscTex() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(4,10,30,0.68)');
  g.addColorStop(0.58, 'rgba(4,10,30,0.32)');
  g.addColorStop(1, 'rgba(4,10,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makePillTex(text, color = '#ffcf3a', bg = 'rgba(12,18,38,0.92)', border = '#ffcf3a', fontSize = 30) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = `900 ${fontSize}px "Inter Tight", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = Math.min(230, ctx.measureText(text).width + 38);
  const x0 = (256 - tw) / 2;
  if (bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x0, 10, tw, 44, 16);
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#080e1f';
  ctx.strokeText(text, 128, 33);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarTex() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = '900 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0b1020';
  ctx.strokeText('★', 32, 34);
  ctx.fillStyle = '#ffe066';
  ctx.fillText('★', 32, 34);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class ToshiThreeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.mode = '3d';
    this.is3D = true;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#081740');
    this.scene.fog = new THREE.FogExp2('#081740', 0.013);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 140);

    // Post-processing: RenderPass + UnrealBloomPass + OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(800, 600),
      0.58,  // strength
      0.44,  // radius
      0.90   // threshold — crisp stone floor/walls, vivid lasers & coins!
    );
    this.composer.addPass(this.bloomPass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Lighting rig: cool atmospheric vault fill + crisp directional key + soft rim
    this.hemi = new THREE.HemisphereLight('#96ccff', '#0a1d52', 0.96);
    this.scene.add(this.hemi);

    this.dirLight = new THREE.DirectionalLight('#dceeff', 1.0);
    this.dirLight.position.set(8, 19, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 60;
    this.dirLight.shadow.camera.left = -20;
    this.dirLight.shadow.camera.right = 20;
    this.dirLight.shadow.camera.top = 20;
    this.dirLight.shadow.camera.bottom = -20;
    this.dirLight.shadow.bias = -0.0012;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.levelRoot = new THREE.Group();
    this.scene.add(this.levelRoot);

    this.matsReady = false;
    this.currentGame = null;
    this.camPos = new THREE.Vector3();
    this.camTarget = new THREE.Vector3();
    this.camLookAhead = new THREE.Vector3();
    this.lastToshiPos = new THREE.Vector2();
    this.camInit = false;
    this.vw = 1; this.vh = 1; this.dpr = 1;

    this.shadowDiscTex = makeShadowDiscTex();
    this.starTex = makeStarTex();
    this.badgeAlertTex = makePillTex('!', '#ff4d5e', 'rgba(15,20,38,0.92)', '#ff4d5e', 38);
    this.badgeWarnTex  = makePillTex('?', '#ffcf3a', 'rgba(15,20,38,0.92)', '#ffcf3a', 38);
    this.badgeHeartTex = makePillTex('♥', '#ff7ab0', 'rgba(15,20,38,0.92)', '#ff7ab0', 38);
    this.textTexCache = new Map();

    // Dynamic pools
    this.coinMeshes = [];
    this.shelfBottles = [];
    this.laserObjs = [];
    this.cameraObjs = [];
    this.dogObjs = [];
    this.propObjs = [];
    this.exitObjs = [];
    this.sparkles = [];
    this.fxGroup = new THREE.Group();
    this.toshiObj = null;
    this.hideRing = null;
    this.aimRing = null;
    this.aimArc = null;
    this.promptSprite = null;
    this.promptText = '';
    this.alarmEl = null;
  }

  getTextTex(text, color = '#ffcf3a', bg = 'rgba(12,18,38,0.92)', border = '#ffcf3a', size = 28) {
    const key = `${text}|${color}|${bg}|${border}|${size}`;
    let tex = this.textTexCache.get(key);
    if (!tex) {
      if (this.textTexCache.size > 64) {
        const first = this.textTexCache.keys().next().value;
        this.textTexCache.get(first).dispose();
        this.textTexCache.delete(first);
      }
      tex = makePillTex(text, color, bg, border, size);
      this.textTexCache.set(key, tex);
    }
    return tex;
  }

  ensureMaterials() {
    if (this.matsReady) return;
    const I = window.TCB && TCB.Art && TCB.Art.images ? TCB.Art.images : {};
    if (!I.floorA || !I.floorB || !I.wallTex) return;

    const floorAMap = makeTexture(I.floorA, { srgb: true, repeat: true });
    const floorBMap = makeTexture(I.floorB, { srgb: true, repeat: true });
    const wallMap   = makeTexture(I.wallTex, { srgb: true, repeat: true });

    const floorANorm = makeRockyMaps(I.floorA, 2.8, 18);
    const floorBNorm = makeRockyMaps(I.floorB, 2.8, 18);
    const wallNorm   = makeRockyMaps(I.wallTex, 3.8, 24);

    this.matFloorA = new THREE.MeshStandardMaterial({
      map: floorAMap,
      normalMap: floorANorm.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: floorANorm.roughnessMap,
      roughness: 0.68,
      metalness: 0.10,
    });
    this.matFloorB = new THREE.MeshStandardMaterial({
      map: floorBMap,
      normalMap: floorBNorm.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: floorBNorm.roughnessMap,
      roughness: 0.68,
      metalness: 0.10,
    });

    this.matWallSide = new THREE.MeshStandardMaterial({
      map: wallMap,
      color: new THREE.Color('#ccecff'),
      normalMap: wallNorm.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: wallNorm.roughnessMap,
      roughness: 0.80,
      metalness: 0.05,
    });
    this.matWallTop = new THREE.MeshStandardMaterial({
      map: wallMap,
      color: new THREE.Color('#dcf4ff'),
      normalMap: wallNorm.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: wallNorm.roughnessMap,
      roughness: 0.72,
      metalness: 0.06,
    });
    this.matWallTrim = new THREE.MeshStandardMaterial({
      color: '#1b3b78',
      roughness: 0.65,
      metalness: 0.22,
    });

    if (I.box || I.crate) {
      const cImg = I.box || I.crate;
      const cTex = makeTexture(cImg, { srgb: true });
      const cNorm = makeRockyMaps(cImg, 2.4, 12);
      this.matCrate = new THREE.MeshStandardMaterial({
        map: cTex,
        normalMap: cNorm.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.76,
        metalness: 0.05,
      });
    } else {
      this.matCrate = new THREE.MeshStandardMaterial({ color: '#9c6631', roughness: 0.8 });
    }
    this.matIron = new THREE.MeshStandardMaterial({ color: '#27364f', roughness: 0.42, metalness: 0.75 });
    this.matTable = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.70, metalness: 0.06 });
    this.matVent  = new THREE.MeshStandardMaterial({ color: '#1b2a44', roughness: 0.52, metalness: 0.50 });

    if (I.shelfFull) {
      this.matShelf = new THREE.MeshStandardMaterial({
        map: makeTexture(I.shelfFull, { srgb: true }),
        roughness: 0.72,
        metalness: 0.08,
      });
    } else {
      this.matShelf = new THREE.MeshStandardMaterial({ color: '#6b4320', roughness: 0.8 });
    }

    this.matCoinRim = new THREE.MeshStandardMaterial({
      color: '#ffcf33',
      emissive: new THREE.Color('#ffb800'),
      emissiveIntensity: 1.2,
      roughness: 0.22,
      metalness: 0.88,
    });
    this.matCoinFace = I.coin
      ? new THREE.MeshStandardMaterial({
          map: makeTexture(I.coin, { srgb: true }),
          emissive: new THREE.Color('#ffbe22'),
          emissiveIntensity: 0.48,
          roughness: 0.25,
          metalness: 0.72,
        })
      : this.matCoinRim;

    // HDR neon red laser core (triggers UnrealBloomPass!)
    this.matLaserCore = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.6, 0.22, 0.42),
      toneMapped: false,
    });
    this.matLaserGlow = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff2d45'),
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.matLaserWarn = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 0.95, 0.15),
      transparent: true,
      opacity: 0.7,
      toneMapped: false,
    });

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

    this.propTex = {};
    for (const k of ['decorJar', 'decorJarTipped', 'decorBush', 'decorBushRustled', 'decorHive', 'decorHiveBroken', 'laserPost', 'camera']) {
      if (I[k]) this.propTex[k] = makeTexture(I[k], { srgb: true });
    }

    this.alarmEl = document.getElementById('alarm-vignette');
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
    this.camera.aspect = this.vw / this.vh;
    this.camera.updateProjectionMatrix();
  }

  clearLevel() {
    while (this.levelRoot.children.length) {
      this.levelRoot.remove(this.levelRoot.children[0]);
    }
    this.coinMeshes = [];
    this.shelfBottles = [];
    this.laserObjs = [];
    this.cameraObjs = [];
    this.dogObjs = [];
    this.propObjs = [];
    this.exitObjs = [];
    this.sparkles = [];
    this.fxGroup = new THREE.Group();
    this.toshiObj = null;
    this.promptSprite = null;
    this.promptText = '';
    this.camInit = false;
  }

  spawnCoinBurst(wx, wz) {
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.4 + Math.random() * 1.5;
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.085, 0),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.95, 0.35), toneMapped: false })
      );
      m.position.set(wx, 0.4, wz);
      this.levelRoot.add(m);
      this.sparkles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 2.2 + Math.random() * 1.6,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.18,
      });
    }
  }

  buildLevel(game) {
    this.clearLevel();
    this.currentGame = game;
    const W = game.w, H = game.h;
    const wallH = 1.08;

    this.dirLight.position.set(W * 0.5 + 7, 20, H * 0.5 + 9);
    this.dirLight.target.position.set(W * 0.5, 0, H * 0.5);
    const span = Math.max(W, H) * 0.72 + 4;
    this.dirLight.shadow.camera.left = -span;
    this.dirLight.shadow.camera.right = span;
    this.dirLight.shadow.camera.top = span;
    this.dirLight.shadow.camera.bottom = -span;
    this.dirLight.shadow.camera.updateProjectionMatrix();

    // Surround deep-blue stone apron
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 36, H + 36),
      new THREE.MeshStandardMaterial({ color: '#0c235c', roughness: 0.9, metalness: 0.05 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(W / 2, -0.04, H / 2);
    apron.receiveShadow = true;
    this.levelRoot.add(apron);

    const floorACoords = [], floorBCoords = [], wallCoords = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (game.grid[y][x] === '#') wallCoords.push([x, y]);
        else if ((x + y) % 2 === 0) floorACoords.push([x, y]);
        else floorBCoords.push([x, y]);
      }
    }

    const dummy = new THREE.Object3D();

    // Blue checkered rocky floor
    const tileGeo = new THREE.BoxGeometry(1, 0.12, 1);
    const instA = new THREE.InstancedMesh(tileGeo, this.matFloorA, floorACoords.length);
    instA.receiveShadow = true;
    floorACoords.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, -0.06, y + 0.5);
      dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0);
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

    // Light-blue rocky stone walls + dark-navy baseboard trim + beveled top cap
    const wallGeo = new THREE.BoxGeometry(1.002, wallH, 1.002);
    const instWall = new THREE.InstancedMesh(wallGeo, this.matWallSide, wallCoords.length);
    instWall.castShadow = true;
    instWall.receiveShadow = true;

    const capGeo = new THREE.BoxGeometry(0.92, 0.085, 0.92);
    const instCap = new THREE.InstancedMesh(capGeo, this.matWallTop, wallCoords.length);
    instCap.receiveShadow = true;

    const baseGeo = new THREE.BoxGeometry(1.04, 0.11, 1.04);
    const instBase = new THREE.InstancedMesh(baseGeo, this.matWallTrim, wallCoords.length);
    instBase.receiveShadow = true;

    wallCoords.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, wallH / 2, y + 0.5);
      dummy.updateMatrix();
      instWall.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + 0.5, wallH + 0.04, y + 0.5);
      dummy.updateMatrix();
      instCap.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + 0.5, 0.055, y + 0.5);
      dummy.updateMatrix();
      instBase.setMatrixAt(i, dummy.matrix);
    });
    this.levelRoot.add(instWall, instCap, instBase);

    // Special tiles: Crates (B), Tables (T), Vents (V), Exit (E)
    const crateGeo = new THREE.BoxGeometry(0.78, 0.68, 0.78);
    const strapGeo = new THREE.BoxGeometry(0.81, 0.07, 0.81);
    const tableTopGeo = new THREE.BoxGeometry(0.88, 0.10, 0.88);
    const tableLegGeo = new THREE.BoxGeometry(0.10, 0.46, 0.10);
    const ventGeo = new THREE.BoxGeometry(0.90, 0.06, 0.90);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ch = game.grid[y][x];
        if (ch === 'B') {
          const cg = new THREE.Group();
          const m = new THREE.Mesh(crateGeo, this.matCrate);
          m.position.y = 0.34;
          m.castShadow = true; m.receiveShadow = true;
          cg.add(m);
          const strapTop = new THREE.Mesh(strapGeo, this.matIron);
          strapTop.position.y = 0.62;
          const strapBot = new THREE.Mesh(strapGeo, this.matIron);
          strapBot.position.y = 0.08;
          cg.add(strapTop, strapBot);
          cg.position.set(x + 0.5, 0, y + 0.5);
          this.levelRoot.add(cg);
        } else if (ch === 'T') {
          const tg = new THREE.Group();
          const top = new THREE.Mesh(tableTopGeo, this.matTable);
          top.position.y = 0.48;
          top.castShadow = true; top.receiveShadow = true;
          tg.add(top);
          for (const [lx, lz] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) {
            const leg = new THREE.Mesh(tableLegGeo, this.matTable);
            leg.position.set(lx, 0.23, lz);
            leg.castShadow = true;
            tg.add(leg);
          }
          tg.position.set(x + 0.5, 0, y + 0.5);
          this.levelRoot.add(tg);
        } else if (ch === 'V') {
          const vm = new THREE.Mesh(ventGeo, this.matVent);
          vm.position.set(x + 0.5, 0.03, y + 0.5);
          vm.receiveShadow = true;
          this.levelRoot.add(vm);
          const barMat = new THREE.MeshStandardMaterial({ color: '#536d96', metalness: 0.72, roughness: 0.32 });
          for (let b = -0.3; b <= 0.31; b += 0.15) {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.045), barMat);
            bar.position.set(x + 0.5, 0.068, y + 0.5 + b);
            this.levelRoot.add(bar);
          }
        } else if (ch === 'E') {
          const eg = new THREE.Group();
          const frame = new THREE.Mesh(
            new THREE.BoxGeometry(0.92, 0.09, 0.92),
            new THREE.MeshStandardMaterial({ color: '#0f2438', metalness: 0.65, roughness: 0.35 })
          );
          frame.position.y = 0.045;
          eg.add(frame);
          const pad = new THREE.Mesh(
            new THREE.PlaneGeometry(0.72, 0.72),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 2.25, 1.05), toneMapped: false })
          );
          pad.rotation.x = -Math.PI / 2;
          pad.position.y = 0.095;
          eg.add(pad);
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.38, 0.50, 24),
            new THREE.MeshBasicMaterial({
              color: '#18c97a', transparent: true, opacity: 0.6,
              blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
            })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.11;
          eg.add(ring);
          const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.34, 0.42, 1.25, 16, 1, true),
            new THREE.MeshBasicMaterial({
              color: '#18c97a', transparent: true, opacity: 0.16,
              blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
            })
          );
          beam.position.y = 0.70;
          eg.add(beam);
          const pt = new THREE.PointLight('#18c97a', 2.4, 4.5, 1.6);
          pt.position.y = 0.65;
          eg.add(pt);
          eg.position.set(x + 0.5, 0, y + 0.5);
          this.levelRoot.add(eg);
          this.exitObjs.push({ group: eg, ring, beam });
        }
      }
    }

    // Shelves (H) + breakable milk bottle
    for (const s of game.shelves) {
      const sg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.86), this.matShelf);
      body.position.y = 0.43;
      body.castShadow = true; body.receiveShadow = true;
      sg.add(body);
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.15, 0.36, 10),
        new THREE.MeshStandardMaterial({ color: '#eef7ff', emissive: '#66b8ff', emissiveIntensity: 0.65, roughness: 0.18 })
      );
      bottle.position.y = 1.04;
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
      mesh.position.set(px, sz * 0.42, pz);
      mesh.rotation.x = -Math.PI * 0.28;
      if (d.flip) mesh.scale.x = -1;
      this.levelRoot.add(mesh);
      const match = game.props.find(p => p.d === d);
      this.propObjs.push({ mesh, mat, d, prop: match || null });
    }

    // Spinning 3D Glowing Toshi Coins
    const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.09, 20);
    const coinMats = [this.matCoinRim, this.matCoinFace, this.matCoinFace];
    const haloGeo = new THREE.RingGeometry(0.22, 0.34, 20);
    for (const c of game.coins) {
      const cg = new THREE.Group();
      const mesh = new THREE.Mesh(coinGeo, coinMats);
      mesh.rotation.x = Math.PI / 2;
      mesh.castShadow = true;
      cg.add(mesh);
      const halo = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.65, 1.25, 0.2),
          transparent: true, opacity: 0.45,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = -0.26;
      cg.add(halo);
      cg.position.set(c.x / T, 0.38, c.y / T);
      this.levelRoot.add(cg);
      this.coinMeshes.push({ coin: c, group: cg, mesh, halo, wasTaken: !!c.taken });
    }

    // Red Laser Grids (3D emitters + blooming neon beams + floor bounce light)
    const emitterGeo = new THREE.BoxGeometry(0.32, 0.68, 0.32);
    const emitterMat = new THREE.MeshStandardMaterial({ color: '#1b263d', metalness: 0.72, roughness: 0.32 });
    for (const l of game.lasers) {
      const ax = l.ax / T, az = l.ay / T, bx = l.bx / T, bz = l.by / T;
      const len = Math.hypot(bx - ax, bz - az);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const ang = Math.atan2(bz - az, bx - ax);
      const beamY = 0.44;

      const lg = new THREE.Group();
      const leds = [];
      for (const [ex, ez] of [[ax, az], [bx, bz]]) {
        const post = new THREE.Mesh(emitterGeo, emitterMat);
        post.position.set(ex, 0.34, ez);
        post.castShadow = true;
        lg.add(post);
        const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.2, 0.35), toneMapped: false });
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), ledMat);
        led.position.set(ex, beamY + 0.16, ez);
        lg.add(led);
        leds.push(ledMat);
      }

      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, len, 10), this.matLaserCore);
      core.rotation.z = Math.PI / 2;
      core.rotation.y = -ang;
      core.position.set(mx, beamY, mz);
      lg.add(core);

      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, len, 10), this.matLaserGlow);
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

      const pt = new THREE.PointLight('#ff2d45', 2.0, 4.2, 1.7);
      pt.position.set(mx, beamY + 0.15, mz);
      lg.add(pt);

      this.levelRoot.add(lg);
      this.laserObjs.push({ laser: l, core, glow, warn, leds, pt });
    }

    // Pro-mode Security Cameras
    for (const c of game.cameras) {
      const cg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.20, 0.36),
        new THREE.MeshStandardMaterial({ color: '#273654', metalness: 0.65, roughness: 0.3 })
      );
      cg.add(body);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.2, 0.3), toneMapped: false })
      );
      led.position.set(0, 0.08, 0.16);
      cg.add(led);
      cg.position.set(c.x / T, 0.94, c.y / T);
      this.levelRoot.add(cg);

      const coneMat = new THREE.MeshBasicMaterial({
        color: '#ffd62e', transparent: true, opacity: 0.28,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(new THREE.BufferGeometry(), coneMat);
      this.levelRoot.add(cone);
      this.cameraObjs.push({ cam: c, group: cg, cone, coneMat });
    }

    // Patrolling Bear Guards + Real-Time Shadow SpotLights + Dust Motes + Suspicion Bar + Bees + Dizzy Stars
    for (const d of game.dogs) {
      const dg = new THREE.Group();
      const bearTex = this.bearSheetTex ? this.bearSheetTex.clone() : null;
      if (bearTex) {
        bearTex.needsUpdate = true;
        bearTex.repeat.set(1 / 6, 1 / 10);
      }
      const scale = (d.boss ? 1.25 : 1.0) * 1.88;
      const spriteMat = new THREE.MeshStandardMaterial({
        map: bearTex,
        transparent: true,
        alphaTest: 0.18,
        roughness: 0.82,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      const sprite = new THREE.Mesh(new THREE.PlaneGeometry(scale, scale), spriteMat);
      sprite.rotation.x = -Math.PI * 0.28;
      sprite.position.y = scale * 0.42;
      dg.add(sprite);

      const sh = new THREE.Mesh(
        new THREE.PlaneGeometry(scale * 0.65, scale * 0.42),
        new THREE.MeshBasicMaterial({ map: this.shadowDiscTex, transparent: true, depthWrite: false })
      );
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.015;
      dg.add(sh);

      // Status icon badge (!, ?, ♥)
      const badgeMat = new THREE.SpriteMaterial({ map: this.badgeWarnTex, transparent: true, depthTest: false });
      const badge = new THREE.Sprite(badgeMat);
      badge.scale.set(0.85, 0.36, 1);
      badge.position.y = scale * 0.96;
      badge.visible = false;
      dg.add(badge);

      // Suspicion meter bar above guard
      const barGroup = new THREE.Group();
      const barBg = new THREE.Mesh(
        new THREE.PlaneGeometry(0.85, 0.11),
        new THREE.MeshBasicMaterial({ color: '#090e1c', transparent: true, opacity: 0.8, depthTest: false })
      );
      const barFillMat = new THREE.MeshBasicMaterial({ color: '#ffcf3a', depthTest: false });
      const barFill = new THREE.Mesh(new THREE.PlaneGeometry(0.81, 0.07), barFillMat);
      barFill.position.z = 0.005;
      barGroup.add(barBg, barFill);
      barGroup.position.y = scale * 0.78;
      barGroup.rotation.x = -Math.PI * 0.28;
      barGroup.visible = false;
      dg.add(barGroup);

      // Panic bee swarm (7 buzzing bees orbiting panicked guard)
      const beeGroup = new THREE.Group();
      const bees = [];
      for (let i = 0; i < 7; i++) {
        const bee = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 6, 6),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ffd62e' : '#222634' })
        );
        beeGroup.add(bee);
        bees.push(bee);
      }
      beeGroup.visible = false;
      dg.add(beeGroup);

      // Dizzy stars (3 stars orbiting stunned guard)
      const starGroup = new THREE.Group();
      const stars = [];
      for (let i = 0; i < 3; i++) {
        const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, transparent: true, depthTest: false }));
        st.scale.set(0.28, 0.28, 1);
        starGroup.add(st);
        stars.push(st);
      }
      starGroup.visible = false;
      dg.add(starGroup);

      this.levelRoot.add(dg);

      // Real-time shadow-casting SpotLight
      const spot = new THREE.SpotLight('#ffd62e', 10.2, (d.range / T) + 2.4, d.fov * 0.56, 0.52, 1.32);
      spot.castShadow = true;
      spot.shadow.mapSize.set(512, 512);
      spot.shadow.camera.near = 0.25;
      spot.shadow.camera.far = (d.range / T) + 3.2;
      spot.shadow.bias = -0.0018;
      this.levelRoot.add(spot);
      this.levelRoot.add(spot.target);

      // Raycast-clipped exact floor vision cone + close-sense ring
      const coneMat = new THREE.MeshBasicMaterial({
        color: '#ffd62e', transparent: true, opacity: 0.32,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const coneMesh = new THREE.Mesh(new THREE.BufferGeometry(), coneMat);
      this.levelRoot.add(coneMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#ffd62e', transparent: true, opacity: 0.26,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(new THREE.BufferGeometry(), ringMat);
      this.levelRoot.add(ringMesh);

      // Warm flashlight lens flare orb (subtle bloom)
      const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.1, 0.65), toneMapped: false });
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), lensMat);
      this.levelRoot.add(lens);

      // Drifting warm dust motes in the flashlight beam
      const moteGeo = new THREE.BufferGeometry();
      const motePos = new Float32Array(10 * 3);
      moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
      const moteMat = new THREE.PointsMaterial({
        color: '#fff6c8', size: 0.08, transparent: true, opacity: 0.75,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const motes = new THREE.Points(moteGeo, moteMat);
      this.levelRoot.add(motes);

      this.dogObjs.push({
        dog: d, group: dg, sprite, tex: bearTex, scale,
        badge, badgeMat, barGroup, barFill, barFillMat,
        beeGroup, bees, starGroup, stars,
        spot, coneMesh, coneMat, ringMesh, ringMat, lens, lensMat, motes, motePos,
      });
    }

    // Toshi Hero (Phill's real animated sprite sheet!)
    const tg = new THREE.Group();
    const toshiTex = this.toshiSheetTex ? this.toshiSheetTex.clone() : null;
    if (toshiTex) {
      toshiTex.needsUpdate = true;
      toshiTex.repeat.set(1 / 6, 1 / 15);
    }
    const tScale = 1.76;
    const tMat = new THREE.MeshStandardMaterial({
      map: toshiTex,
      transparent: true,
      alphaTest: 0.16,
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const tSprite = new THREE.Mesh(new THREE.PlaneGeometry(tScale, tScale), tMat);
    tSprite.rotation.x = -Math.PI * 0.28;
    tSprite.position.y = tScale * 0.42;
    tg.add(tSprite);

    const tShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.58),
      new THREE.MeshBasicMaterial({ map: this.shadowDiscTex, transparent: true, depthWrite: false })
    );
    tShadow.rotation.x = -Math.PI / 2;
    tShadow.position.y = 0.018;
    tg.add(tShadow);

    // Subtle cool hero rim light so Toshi always reads clearly
    const tLight = new THREE.PointLight('#78beff', 1.15, 3.2, 2.0);
    tLight.position.y = 0.95;
    tg.add(tLight);

    // Glowing eyes when inside vent or under table
    const eyesGroup = new THREE.Group();
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.1, 0.5), toneMapped: false });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    eyeL.position.set(-0.1, 0.28, 0);
    eyeR.position.set( 0.1, 0.28, 0);
    eyesGroup.add(eyeL, eyeR);
    eyesGroup.visible = false;
    tg.add(eyesGroup);

    // Carried honey jar sprite hovering above Toshi's head
    const carryMat = new THREE.SpriteMaterial({
      map: this.propTex.decorJar || null,
      transparent: true,
    });
    const carrySprite = new THREE.Sprite(carryMat);
    carrySprite.scale.set(0.62, 0.62, 1);
    carrySprite.position.y = 1.48;
    carrySprite.visible = false;
    tg.add(carrySprite);

    this.levelRoot.add(tg);
    this.toshiObj = { group: tg, sprite: tSprite, mat: tMat, tex: toshiTex, shadow: tShadow, eyes: eyesGroup, carry: carrySprite, baseY: tScale * 0.42 };

    // Hide-spot gold highlight ring
    this.hideRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.51, 4),
      new THREE.MeshBasicMaterial({ color: '#ffcf3a', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.hideRing.rotation.x = -Math.PI / 2;
    this.hideRing.rotation.z = Math.PI / 4;
    this.hideRing.position.y = 0.06;
    this.hideRing.visible = false;
    this.levelRoot.add(this.hideRing);

    // Honey-jar throw aim ring & curved trajectory arc
    this.aimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.37, 20),
      new THREE.MeshBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.aimRing.rotation.x = -Math.PI / 2;
    this.aimRing.position.y = 0.07;
    this.aimRing.visible = false;
    this.levelRoot.add(this.aimRing);

    const arcMat = new THREE.LineBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0.85 });
    this.aimArc = new THREE.Line(new THREE.BufferGeometry(), arcMat);
    this.aimArc.visible = false;
    this.levelRoot.add(this.aimArc);

    // In-world floating prompt bubble (SPACE: HIDE, E: KNOCK, E: GRAB, E: THROW)
    this.promptSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    this.promptSprite.scale.set(2.0, 0.5, 1);
    this.promptSprite.visible = false;
    this.levelRoot.add(this.promptSprite);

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
    const stepDt = Math.max(0.016, Math.min(0.05, dt || 0.016));

    // Smooth look-ahead in Toshi's movement direction
    if (this.camInit) {
      const vx = (tx - this.lastToshiPos.x) / stepDt;
      const vz = (tz - this.lastToshiPos.y) / stepDt;
      const wantLA = new THREE.Vector3(
        Math.max(-1.1, Math.min(1.1, vx * 0.22)),
        0,
        Math.max(-0.9, Math.min(0.9, vz * 0.22))
      );
      this.camLookAhead.lerp(wantLA, 1 - Math.exp(-stepDt * 4.5));
    } else {
      this.camLookAhead.set(0, 0, 0);
    }
    this.lastToshiPos.set(tx, tz);

    const k = this.camInit ? (1 - Math.exp(-stepDt * 6.5)) : 1;
    const targetX = Math.max(3.5, Math.min(W - 3.5, tx + this.camLookAhead.x));
    const targetZ = Math.max(2.5, Math.min(H - 2.5, tz + this.camLookAhead.z));
    const desiredTarget = new THREE.Vector3(targetX, 0.25, targetZ);
    const desiredPos = new THREE.Vector3(targetX, 10.6, targetZ + 9.0);

    this.camTarget.lerp(desiredTarget, k);
    this.camPos.lerp(desiredPos, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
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
    const stepDt = Math.max(0.016, Math.min(0.05, dt || 0.016));

    // 1. Exits
    for (const ex of this.exitObjs) {
      const s = 1 + 0.14 * Math.sin(a * 4);
      ex.ring.scale.set(s, s, 1);
      ex.beam.material.opacity = 0.12 + 0.08 * Math.sin(a * 3.5);
    }

    // 2. Shelf bottles
    for (const sb of this.shelfBottles) {
      sb.bottle.visible = !!sb.shelf.full;
    }

    // 3. Coins + coin pickup sparkle bursts
    for (const cm of this.coinMeshes) {
      if (cm.coin.taken && !cm.wasTaken) {
        cm.wasTaken = true;
        this.spawnCoinBurst(cm.coin.x / T, cm.coin.y / T);
      }
      cm.group.visible = !cm.coin.taken;
      if (!cm.coin.taken) {
        const bob = Math.sin(a * 3.5 + cm.coin.phase) * 0.085;
        cm.group.position.y = 0.40 + bob;
        cm.mesh.rotation.z = a * 2.4 + cm.coin.phase;
        const hs = 0.92 + 0.15 * Math.sin(a * 4 + cm.coin.phase);
        cm.halo.scale.set(hs, hs, 1);
      }
    }

    // Update active 3D sparkle burst particles
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.life += stepDt;
      if (sp.life >= sp.maxLife) {
        this.levelRoot.remove(sp.mesh);
        sp.mesh.geometry.dispose();
        sp.mesh.material.dispose();
        this.sparkles.splice(i, 1);
        continue;
      }
      sp.vy -= 7.5 * stepDt;
      sp.mesh.position.x += sp.vx * stepDt;
      sp.mesh.position.y = Math.max(0.05, sp.mesh.position.y + sp.vy * stepDt);
      sp.mesh.position.z += sp.vz * stepDt;
      sp.mesh.rotation.x += 9 * stepDt;
      sp.mesh.rotation.y += 7 * stepDt;
      const sc = 1 - sp.life / sp.maxLife;
      sp.mesh.scale.setScalar(Math.max(0.01, sc));
    }

    // 4. Decor props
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
        po.mesh.rotation.z = Math.sin(a * 35) * 0.14 * po.prop.rustle;
      } else {
        po.mesh.rotation.z = 0;
      }
    }

    // 5. Red Laser Grids
    for (const lo of this.laserObjs) {
      const l = lo.laser;
      const flicker = l.warn && Math.floor(a * 20) % 2 === 0;
      lo.core.visible = l.active;
      lo.glow.visible = l.active;
      lo.warn.visible = !l.active && flicker;
      lo.pt.intensity = l.active ? (2.0 + 0.45 * Math.sin(a * 16)) : (flicker ? 0.9 : 0);
      const ledCol = l.active ? new THREE.Color(3.4, 0.2, 0.35)
        : (l.warn ? new THREE.Color(2.4, 1.1, 0.15) : new THREE.Color(0.35, 0.15, 0.18));
      for (const lm of lo.leds) lm.color.copy(ledCol);
    }

    // 6. Pro Security Cameras
    for (const co of this.cameraObjs) {
      const c = co.cam;
      co.group.rotation.y = -c.angle + Math.PI / 2;
      this.updateRaycastCone(co.cone, game, c.x, c.y, c.angle, c.fov, c.range, 20, 0.032);
      co.coneMat.color.set(c.suspicion > 0 ? '#ff2d45' : '#ffd62e');
    }

    // 7. Bear Guards + Flashlights + Dust Motes + Suspicion Bar + Bees + Dizzy Stars
    for (const go of this.dogObjs) {
      const d = go.dog;
      game.guardPose(d, dt);
      if (d._px != null) d.walk = ((d.walk || 0) + Math.hypot(d.x - d._px, d.y - d._py) / TCB.BEAR_SHEET.stride) % 1;
      if (d.stun > 0) d.walk = ((d.walk || 0) + 0.02) % 1;
      d._px = d.x; d._py = d.y;

      const gx = d.x / T, gz = d.y / T;
      go.group.position.set(gx, 0, gz);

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

      const activeLight = d.stun <= 0 && !d.distracted;
      go.spot.visible = activeLight;
      go.coneMesh.visible = activeLight;
      go.ringMesh.visible = activeLight;
      go.lens.visible = activeLight;
      go.motes.visible = activeLight;

      if (activeLight) {
        const won = game.state === 'won';
        let hex = '#ffd62e';
        if (!won && (d.state === 'investigate' || d.state === 'search')) hex = '#fb8308';
        if (!won && d.suspicion > 0) hex = '#ff2d45';

        const lx = gx + Math.cos(d.angle) * 0.22;
        const lz = gz + Math.sin(d.angle) * 0.22;
        const ly = 0.54;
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

        // Update warm dust motes drifting down the flashlight beam
        for (let m = 0; m < 10; m++) {
          const frac = ((m * 0.13 + a * (0.14 + (m % 3) * 0.04)) % 0.92) + 0.08;
          const spread = (Math.sin(m * 7.3 + a * 0.8) * 0.42) * d.fov;
          const ang = d.angle + spread;
          const dist = Math.min(game.castRay(d.x, d.y, ang, d.range), d.range * frac) / T;
          go.motePos[m * 3]     = gx + Math.cos(ang) * dist;
          go.motePos[m * 3 + 1] = 0.20 + Math.sin(a * 1.9 + m * 1.7) * 0.14;
          go.motePos[m * 3 + 2] = gz + Math.sin(ang) * dist;
        }
        go.motes.geometry.attributes.position.needsUpdate = true;
      }

      // Panic bee swarm particles
      if (d.state === 'panic') {
        go.beeGroup.visible = true;
        for (let i = 0; i < go.bees.length; i++) {
          const ang = a * (5.5 + i * 0.7) + i * 0.9;
          const rr = 0.55 + 0.22 * Math.sin(a * 3.5 + i);
          go.bees[i].position.set(Math.cos(ang) * rr, 0.95 + Math.sin(ang * 1.7) * 0.25, Math.sin(ang) * rr);
        }
      } else {
        go.beeGroup.visible = false;
      }

      // Dizzy stars when stunned
      if (d.stun > 0) {
        go.starGroup.visible = true;
        for (let i = 0; i < go.stars.length; i++) {
          const ang = a * 4.2 + (i * Math.PI * 2) / 3;
          go.stars[i].position.set(Math.cos(ang) * 0.42, go.scale * 0.82 + Math.sin(ang * 2) * 0.05, Math.sin(ang) * 0.28);
        }
      } else {
        go.starGroup.visible = false;
      }

      // Suspicion bar
      if (game.state !== 'won' && d.suspicion > 0 && d.state !== 'honey' && d.state !== 'panic') {
        go.barGroup.visible = true;
        const frac = Math.max(0.05, Math.min(1, d.suspicion));
        go.barFill.scale.x = frac;
        go.barFill.position.x = -0.405 * (1 - frac);
        go.barFillMat.color.set(d.suspicion >= TCB.CONFIG.DETECT.spottedAt ? '#ff4d5e' : '#ffcf3a');
      } else {
        go.barGroup.visible = false;
      }

      // Status icon badge
      if (d.state === 'honey') {
        go.badge.visible = true;
        go.badgeMat.map = this.badgeHeartTex;
      } else if (game.state !== 'won' && d.state !== 'panic' && d.suspicion >= TCB.CONFIG.DETECT.spottedAt) {
        go.badge.visible = true;
        go.badgeMat.map = this.badgeAlertTex;
      } else if (game.state !== 'won' && d.state !== 'panic' && (d.suspicion > 0 || d.state === 'investigate' || d.state === 'search')) {
        go.badge.visible = true;
        go.badgeMat.map = this.badgeWarnTex;
      } else {
        go.badge.visible = false;
      }
    }

    // 8. Toshi Hero (with subtle walk bob + lean juice!)
    const t = game.toshi;
    const to = this.toshiObj;
    to.group.position.set(t.x / T, 0, t.y / T);
    const hideInBush = t.hidden && t.hideKind === 'bush';
    const graceBlink = t.grace > 0 && Math.floor(a * 16) % 2 === 0;
    const showSprite = !hideInBush && !t.inVent && !(t.hidden && t.hideKind === 'T') && !graceBlink;
    to.sprite.visible = showSprite;
    to.shadow.visible = showSprite;
    to.eyes.visible = (t.inVent || (t.hidden && t.hideKind === 'T')) && !graceBlink;
    to.carry.visible = !!(game.carrying && !t.hidden);
    if (to.carry.visible) {
      to.carry.position.y = 1.48 + Math.sin(a * 5) * 0.06;
    }

    if (showSprite) {
      const bob = t.moving ? Math.abs(Math.sin(a * 14)) * 0.065 : Math.sin(a * 3) * 0.015;
      to.sprite.position.y = to.baseY + bob;
      to.sprite.rotation.z = t.moving ? Math.sin(a * 14) * 0.045 : 0;
      if (to.tex) {
        const [animName, frame] = game.toshiAnim();
        const spec = TCB.TOSHI_SHEET.anims[animName] || TCB.TOSHI_SHEET.anims.idle;
        const col = ((spec.from || 0) + frame) % 6;
        const row = spec.row;
        const mirror = t.face < 0 && (animName === 'knock' || animName === 'coin');
        to.tex.repeat.set(mirror ? -1 / 6 : 1 / 6, 1 / 15);
        to.tex.offset.set(mirror ? (col + 1) / 6 : col / 6, 1 - (row + 1) / 15);
      }
    }

    // 9. Hide highlight, Throw trajectory arc, and In-World Floating Prompt Bubbles!
    if (game.canHide && !t.hidden) {
      this.hideRing.visible = true;
      this.hideRing.position.set(Math.floor(t.x / T) + 0.5, 0.06, Math.floor(t.y / T) + 0.5);
      this.hideRing.material.opacity = 0.5 + 0.4 * Math.sin(a * 6);
    } else {
      this.hideRing.visible = false;
    }

    const tm = TCB.Input && TCB.Input.touchMode;
    let wantPrompt = '', px = t.x / T, pz = t.y / T, py = 1.65;

    if (game.carrying && !t.hidden) {
      const tg = game.throwTarget();
      this.aimRing.visible = true;
      this.aimRing.position.set(tg.x / T, 0.07, tg.y / T);
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        pts.push(new THREE.Vector3(
          (t.x + (tg.x - t.x) * u) / T,
          0.65 + Math.sin(u * Math.PI) * 1.15 - u * 0.55,
          (t.y + (tg.y - t.y) * u) / T
        ));
      }
      this.aimArc.geometry.dispose();
      this.aimArc.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      this.aimArc.visible = true;
      wantPrompt = tm ? 'THROW' : 'E: THROW';
      py = 1.95;
    } else {
      this.aimRing.visible = false;
      this.aimArc.visible = false;
      if (game.nearShelf && !t.hidden) {
        wantPrompt = tm ? 'KNOCK' : 'E: KNOCK';
        px = game.nearShelf.x / T; pz = game.nearShelf.y / T; py = 1.55;
      } else if (game.nearProp && !t.hidden) {
        wantPrompt = tm ? 'GRAB' : 'E: GRAB';
        px = game.nearProp.x / T; pz = game.nearProp.y / T; py = 1.35;
      } else if (game.canHide && !t.hidden) {
        wantPrompt = tm ? 'HIDE' : 'SPACE: HIDE';
        py = 1.65;
      }
    }

    if (wantPrompt && game.state === 'play') {
      if (wantPrompt !== this.promptText) {
        this.promptText = wantPrompt;
        this.promptSprite.material.map = this.getTextTex(wantPrompt, '#ffcf3a', 'rgba(12,18,38,0.92)', '#ffcf3a', 26);
        this.promptSprite.material.needsUpdate = true;
      }
      this.promptSprite.visible = true;
      this.promptSprite.position.set(px, py + Math.sin(a * 5) * 0.06, pz);
    } else {
      this.promptSprite.visible = false;
    }

    // 10. Dynamic effects (rings, footsteps, smoke, honey spots, flying jars, floating text popups)
    while (this.fxGroup.children.length) {
      const ch = this.fxGroup.children[0];
      this.fxGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material && !ch.material._sharedTex) ch.material.dispose();
    }
    for (const hs of (game.honeySpots || [])) {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(0.46, 18),
        new THREE.MeshBasicMaterial({ color: '#ffae1a', transparent: true, opacity: 0.68, side: THREE.DoubleSide })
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
            transparent: true, opacity: (1 - p) * 0.65, side: THREE.DoubleSide,
          })
        );
        m.rotation.x = -Math.PI / 2;
        m.position.set(e.x / T, 0.05, e.y / T);
        this.fxGroup.add(m);
      } else if (e.type === 'smoke') {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.45 + p * 1.15, 12, 10),
          new THREE.MeshStandardMaterial({ color: '#cfd6ea', transparent: true, opacity: (1 - p) * 0.58, roughness: 1 })
        );
        m.position.set(e.x / T, 0.35 + p * 0.45, e.y / T);
        this.fxGroup.add(m);
      } else if (e.type === 'jar') {
        const x = (e.x0 + (e.x - e.x0) * p) / T;
        const z = (e.y0 + (e.y - e.y0) * p) / T;
        const y = 0.25 + Math.sin(p * Math.PI) * 1.15;
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 10),
          new THREE.MeshStandardMaterial({ color: '#ffb81c', emissive: '#ff8800', emissiveIntensity: 0.7 })
        );
        m.position.set(x, y, z);
        this.fxGroup.add(m);
      } else if (e.type === 'text' && e.text) {
        const tex = this.getTextTex(e.text, e.color || '#ffcf3a', null, null, e.big ? 38 : 30);
        const sm = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 1 - p * p, depthTest: false });
        sm._sharedTex = true;
        const sp = new THREE.Sprite(sm);
        sp.scale.set(e.big ? 2.4 : 1.7, e.big ? 0.6 : 0.42, 1);
        sp.position.set(e.x / T, 1.35 + p * 0.85, e.y / T);
        this.fxGroup.add(sp);
      }
    }

    // 11. Pro-mode pulsing red screen-edge alarm vignette / caught flash
    if (this.alarmEl) {
      if (game.state === 'caught') {
        this.alarmEl.style.opacity = String(0.65 * Math.min(1, (1.3 - game.stateTimer) * 3));
      } else if (game.alarmT > 0) {
        this.alarmEl.style.opacity = String(0.32 + 0.28 * Math.sin(a * 8));
      } else {
        this.alarmEl.style.opacity = '0';
      }
    }

    // 12. Camera & Render through EffectComposer (with UnrealBloomPass!)
    this.updateCamera(game, dt);
    this.composer.render();
  }
}
