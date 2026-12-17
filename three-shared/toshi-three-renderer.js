/* =========================================================================
   TOSHI: PAW HEIST — Full 3D Three.js Renderer (v2 Articulated 3D Edition)
   -------------------------------------------------------------------------
   - True 3D articulated Toshi & Bear Guards with 360-degree turning & walk cycles
   - Upgraded 3D recessed steel vents with angled louvers, bolts & proximity glow
   - 3D Honey Jars on shelves with falling/tumbling + honey puddle animation
   - Green Vault cracking (3D progress ring + cash/gold burst) + Start Extraction Pad
   - PBR rocky blue checkered floor & light-blue stone walls + SpotLight shadows + Bloom
   ========================================================================= */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const T = 32;

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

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

  const nCv = document.createElement('canvas'); nCv.width = w; nCv.height = h;
  const nctx = nCv.getContext('2d'); const nImg = nctx.createImageData(w, h);
  const rCv = document.createElement('canvas'); rCv.width = w; rCv.height = h;
  const rctx = rCv.getContext('2d'); const rImg = rctx.createImageData(w, h);
  const sample = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y),                           r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - tl - 2 * l - bl) * bumpStrength;
      const dy = (bl + 2 * b + br - tl - 2 * t - tr) * bumpStrength;
      const inv = 1 / Math.hypot(dx, dy, 1.0);
      const idx = (y * w + x) * 4;
      nImg.data[idx]     = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(( 1.0 * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const rough = Math.round(Math.max(85, Math.min(242, (0.85 - height[y * w + x] * 0.36) * 255)));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCv);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rCv);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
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
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(4,10,30,0.68)');
  g.addColorStop(0.58, 'rgba(4,10,30,0.30)');
  g.addColorStop(1, 'rgba(4,10,30,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---- Widened 512px auto-fit speech/prompt pill texture (zero clipping!) ---- */
function makePillTex(text, color = '#ffcf3a', bg = 'rgba(12,18,38,0.92)', border = '#ffcf3a', maxFont = 30) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 72;
  const ctx = cv.getContext('2d');
  let fs = maxFont;
  ctx.font = `900 ${fs}px "Inter Tight", sans-serif`;
  while (fs > 15 && ctx.measureText(text).width > 450) {
    fs -= 2;
    ctx.font = `900 ${fs}px "Inter Tight", sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = Math.min(490, ctx.measureText(text).width + 44);
  const x0 = (512 - tw) / 2;
  if (bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x0, 10, tw, 52, 18);
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#080e1f';
  ctx.strokeText(text, 256, 37);
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 37);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = '900 44px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 5; ctx.strokeStyle = '#0b1020'; ctx.strokeText('★', 32, 34);
  ctx.fillStyle = '#ffe066'; ctx.fillText('★', 32, 34);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* =========================================================================
   3D ARTICULATED CHARACTER BUILDERS (Toshi & Bear Guards)
   ========================================================================= */
function buildToshi3D() {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const mBlue    = new THREE.MeshStandardMaterial({ color: '#1a73ff', roughness: 0.55, metalness: 0.05 });
  const mLtBlue  = new THREE.MeshStandardMaterial({ color: '#7cc6ff', roughness: 0.55 });
  const mWhite   = new THREE.MeshStandardMaterial({ color: '#f5f9ff', roughness: 0.5 });
  const mOrange  = new THREE.MeshStandardMaterial({ color: '#fb8308', roughness: 0.62 });
  const mDark    = new THREE.MeshStandardMaterial({ color: '#10182a', roughness: 0.45 });
  const mPink    = new THREE.MeshStandardMaterial({ color: '#ff7fa6', roughness: 0.4 });
  const mGreen   = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.55 });

  // Torso (orange heist jumpsuit)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.24, 6, 12), mOrange);
  torso.position.y = 0.45;
  torso.castShadow = true;
  bodyRoot.add(torso);

  // Dark collar & zipper stripe
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 16), mDark);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.64;
  bodyRoot.add(collar);
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.30, 0.04), mDark);
  zip.position.set(0, 0.46, 0.175);
  bodyRoot.add(zip);

  // Head group (big expressive blue cat head!)
  const head = new THREE.Group();
  head.position.y = 0.85;
  bodyRoot.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.245, 16, 14), mBlue);
  skull.scale.set(1.06, 0.96, 1.0);
  skull.castShadow = true;
  head.add(skull);

  // White muzzle / cheek mask
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), mWhite);
  muzzle.scale.set(1.12, 0.72, 0.85);
  muzzle.position.set(0, -0.065, 0.12);
  head.add(muzzle);

  // Pointy cat ears + light-blue inner ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.20, 4), mBlue);
    ear.position.set(s * 0.15, 0.22, 0.0);
    ear.rotation.z = -s * 0.26;
    ear.rotation.y = Math.PI / 4;
    ear.castShadow = true;
    head.add(ear);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 4), mLtBlue);
    inner.position.set(s * 0.15, 0.205, 0.035);
    inner.rotation.z = -s * 0.26;
    inner.rotation.y = Math.PI / 4;
    head.add(inner);

    // Eyes (dark pupil + white sclera + glint)
    const eyeBg = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), mWhite);
    eyeBg.scale.set(0.95, 1.15, 0.55);
    eyeBg.position.set(s * 0.095, 0.03, 0.215);
    head.add(eyeBg);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), mDark);
    pupil.scale.set(0.9, 1.1, 0.6);
    pupil.position.set(s * 0.095, 0.03, 0.238);
    head.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), mWhite);
    glint.position.set(s * 0.095 + 0.015, 0.052, 0.256);
    head.add(glint);
  }

  // Cute pink nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), mPink);
  nose.scale.set(1.2, 0.85, 0.8);
  nose.position.set(0, -0.02, 0.255);
  head.add(nose);

  // Arms (pivoted at shoulders)
  const makeArm = (side) => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.23, 0.58, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.16, 4, 8), mOrange);
    sleeve.position.y = -0.10;
    sleeve.castShadow = true;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), mBlue);
    paw.position.y = -0.22;
    piv.add(sleeve, paw);
    bodyRoot.add(piv);
    return piv;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Legs + Green Sneakers (pivoted at hips)
  const makeLeg = (side) => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.10, 0.26, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.14, 4, 8), mOrange);
    leg.position.y = -0.10;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.21), mGreen);
    shoe.position.set(0, -0.21, 0.04);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.03, 0.215), mWhite);
    sole.position.set(0, -0.245, 0.04);
    piv.add(leg, shoe, sole);
    bodyRoot.add(piv);
    return piv;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Striped swishing cat tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.30, -0.18);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(0.055 - i * 0.006, 8, 8),
      i % 2 === 0 ? mBlue : mLtBlue
    );
    seg.position.set(0, i * 0.06, -i * 0.085);
    tailPivot.add(seg);
  }
  bodyRoot.add(tailPivot);

  return { root, bodyRoot, head, armL, armR, legL, legR, tailPivot };
}

function buildBear3D(isBoss = false) {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  const sc = isBoss ? 1.24 : 1.0;
  bodyRoot.scale.setScalar(sc);
  root.add(bodyRoot);

  const mFur     = new THREE.MeshStandardMaterial({ color: isBoss ? '#3e3028' : '#6e5645', roughness: 0.78 });
  const mSnout   = new THREE.MeshStandardMaterial({ color: '#c8ad90', roughness: 0.72 });
  const mUniform = new THREE.MeshStandardMaterial({ color: '#1b2b4a', roughness: 0.65, metalness: 0.12 });
  const mCap     = new THREE.MeshStandardMaterial({ color: '#111d36', roughness: 0.55, metalness: 0.18 });
  const mGold    = new THREE.MeshStandardMaterial({ color: '#ffcf3a', roughness: 0.3, metalness: 0.85 });
  const mDark    = new THREE.MeshStandardMaterial({ color: '#0d111a', roughness: 0.4 });
  const mMetal   = new THREE.MeshStandardMaterial({ color: '#45546e', roughness: 0.35, metalness: 0.82 });

  // Chunky security uniform torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.28, 6, 12), mUniform);
  torso.position.y = 0.50;
  torso.castShadow = true;
  bodyRoot.add(torso);

  // Utility belt + gold buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.08, 14), mDark);
  belt.position.y = 0.36;
  bodyRoot.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.05), mGold);
  buckle.position.set(0, 0.36, 0.235);
  bodyRoot.add(buckle);

  // Bear Head + Security Cap
  const head = new THREE.Group();
  head.position.y = 0.94;
  bodyRoot.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), mFur);
  skull.scale.set(1.06, 0.98, 1.0);
  skull.castShadow = true;
  head.add(skull);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), mSnout);
  snout.scale.set(1.1, 0.85, 1.0);
  snout.position.set(0, -0.05, 0.19);
  head.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mDark);
  nose.position.set(0, -0.015, 0.29);
  head.add(nose);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), mFur);
    ear.position.set(s * 0.19, 0.17, -0.02);
    head.add(ear);

    // Syndicate shades / stern eyes
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, 0.04), mDark);
    eye.position.set(s * 0.08, 0.04, 0.21);
    head.add(eye);
  }

  // Security cap + visor + gold badge
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.12, 14), mCap);
  capTop.position.set(0, 0.19, 0);
  head.add(capTop);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.16), mDark);
  visor.position.set(0, 0.145, 0.18);
  head.add(visor);
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 8), mGold);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0, 0.20, 0.22);
  head.add(badge);

  // Arms — Right arm holds the 3D flashlight forward!
  const armL = new THREE.Group();
  armL.position.set(-0.29, 0.64, 0);
  const alMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.20, 4, 8), mUniform);
  alMesh.position.y = -0.13; alMesh.castShadow = true;
  const alPaw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mFur);
  alPaw.position.y = -0.26;
  armL.add(alMesh, alPaw);
  bodyRoot.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.29, 0.64, 0);
  const arMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.18, 4, 8), mUniform);
  arMesh.rotation.x = -Math.PI * 0.36;
  arMesh.position.set(0, -0.06, 0.11); arMesh.castShadow = true;
  const arPaw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), mFur);
  arPaw.position.set(0, -0.11, 0.23);
  // Real 3D Flashlight in hand!
  const flBody = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.24, 10), mMetal);
  flBody.rotation.x = Math.PI / 2;
  flBody.position.set(0, -0.11, 0.31);
  const flHead = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.044, 0.07, 10), mDark);
  flHead.rotation.x = Math.PI / 2;
  flHead.position.set(0, -0.11, 0.43);
  armR.add(arMesh, arPaw, flBody, flHead);
  bodyRoot.add(armR);

  // Legs
  const makeLeg = (side) => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.12, 0.28, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.15, 4, 8), mUniform);
    leg.position.y = -0.11; leg.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.10, 0.23), mDark);
    boot.position.set(0, -0.23, 0.04); boot.castShadow = true;
    piv.add(leg, boot);
    bodyRoot.add(piv);
    return piv;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  return { root, bodyRoot, head, armL, armR, legL, legR, scale: sc };
}

/* ---- 3D Honey Jar Builder (replaces milk bottle everywhere!) ---- */
function buildHoneyJar3D(scale = 1.0) {
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  const mHoney = new THREE.MeshStandardMaterial({
    color: '#ffae1a',
    emissive: new THREE.Color('#ff9500'),
    emissiveIntensity: 0.55,
    roughness: 0.18,
    metalness: 0.15,
  });
  const mLabel = new THREE.MeshStandardMaterial({ color: '#fff4cf', roughness: 0.75 });
  const mLid   = new THREE.MeshStandardMaterial({ color: '#b56d2a', roughness: 0.65, metalness: 0.1 });
  const mGold  = new THREE.MeshStandardMaterial({ color: '#ffd447', roughness: 0.3, metalness: 0.7 });

  // Faceted amber honey pot body
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.26, 8), mHoney);
  pot.position.y = 0.14;
  pot.castShadow = true;
  g.add(pot);

  // Cream label band
  const lbl = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.156, 0.10, 8), mLabel);
  lbl.position.y = 0.14;
  g.add(lbl);

  // Neck + cork/gold lid
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.135, 0.055, 8), mGold);
  neck.position.y = 0.29;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.12, 0.065, 10), mLid);
  lid.position.y = 0.34;
  g.add(neck, lid);

  return g;
}

/* ---- Upgraded 3D Recessed Steel Vent Builder ---- */
function buildVent3D() {
  const g = new THREE.Group();

  const mShaft = new THREE.MeshStandardMaterial({ color: '#070d1c', roughness: 0.95 });
  const mFrame = new THREE.MeshStandardMaterial({ color: '#6b85ab', roughness: 0.32, metalness: 0.78 });
  const mSlat  = new THREE.MeshStandardMaterial({ color: '#465e82', roughness: 0.36, metalness: 0.72 });
  const mBolt  = new THREE.MeshStandardMaterial({ color: '#b8d0f0', roughness: 0.25, metalness: 0.9 });

  // Dark recessed duct well
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.76), mShaft);
  shaft.position.y = 0.01;
  g.add(shaft);

  // Beveled brushed-steel 4-sided outer frame
  const fN = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.11, 0.11), mFrame); fN.position.set(0, 0.055, -0.415);
  const fS = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.11, 0.11), mFrame); fS.position.set(0, 0.055,  0.415);
  const fW = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.72), mFrame); fW.position.set(-0.415, 0.055, 0);
  const fE = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.72), mFrame); fE.position.set( 0.415, 0.055, 0);
  for (const f of [fN, fS, fW, fE]) { f.castShadow = true; f.receiveShadow = true; g.add(f); }

  // 5 angled steel louver slats
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.028, 0.095), mSlat);
    slat.position.set(0, 0.065, i * 0.145);
    slat.rotation.x = 0.38;
    slat.castShadow = true;
    g.add(slat);
  }

  // 4 corner bolts
  for (const [bx, bz] of [[-0.41, -0.41], [0.41, -0.41], [-0.41, 0.41], [0.41, 0.41]]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 6), mBolt);
    bolt.position.set(bx, 0.115, bz);
    g.add(bolt);
  }

  // Subtle glowing cyan proximity rim
  const rimMat = new THREE.MeshBasicMaterial({
    color: '#4de1ff', transparent: true, opacity: 0.25,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 4), rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.rotation.z = Math.PI / 4;
  rim.position.y = 0.04;
  g.add(rim);

  return { group: g, rimMat };
}

export class ToshiThreeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.mode = '3d';
    this.is3D = true;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#081740');
    this.scene.fog = new THREE.FogExp2('#081740', 0.013);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 140);

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(800, 600), 0.58, 0.44, 0.90);
    this.composer.addPass(this.bloomPass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.hemi = new THREE.HemisphereLight('#96ccff', '#0a1d52', 1.02);
    this.scene.add(this.hemi);

    this.dirLight = new THREE.DirectionalLight('#dceeff', 1.05);
    this.dirLight.position.set(8, 19, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 60;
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

    this.coinMeshes = [];
    this.shelfJars = [];
    this.laserObjs = [];
    this.cameraObjs = [];
    this.dogObjs = [];
    this.propObjs = [];
    this.ventObjs = [];
    this.vaultObjs = [];
    this.startPad = null;
    this.sparkles = [];
    this.fxGroup = new THREE.Group();
    this.toshiObj = null;
    this.hideRing = null;
    this.aimRing = null;
    this.aimArc = null;
    this.promptSprite = null;
    this.promptText = '';
    this.vaultLabelSprite = null;
    this.vaultLabelText = '';
    this.alarmEl = null;
  }

  getTextTex(text, color = '#ffcf3a', bg = 'rgba(12,18,38,0.92)', border = '#ffcf3a', size = 28) {
    const key = `${text}|${color}|${bg}|${border}|${size}`;
    let tex = this.textTexCache.get(key);
    if (!tex) {
      if (this.textTexCache.size > 96) {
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
      map: floorAMap, normalMap: floorANorm.normalMap, normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: floorANorm.roughnessMap, roughness: 0.68, metalness: 0.10,
    });
    this.matFloorB = new THREE.MeshStandardMaterial({
      map: floorBMap, normalMap: floorBNorm.normalMap, normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: floorBNorm.roughnessMap, roughness: 0.68, metalness: 0.10,
    });
    this.matWallSide = new THREE.MeshStandardMaterial({
      map: wallMap, color: new THREE.Color('#ccecff'),
      normalMap: wallNorm.normalMap, normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: wallNorm.roughnessMap, roughness: 0.80, metalness: 0.05,
    });
    this.matWallTop = new THREE.MeshStandardMaterial({
      map: wallMap, color: new THREE.Color('#dcf4ff'),
      normalMap: wallNorm.normalMap, normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: wallNorm.roughnessMap, roughness: 0.72, metalness: 0.06,
    });
    this.matWallTrim = new THREE.MeshStandardMaterial({ color: '#1b3b78', roughness: 0.65, metalness: 0.22 });

    if (I.box || I.crate) {
      const cImg = I.box || I.crate;
      const cNorm = makeRockyMaps(cImg, 2.4, 12);
      this.matCrate = new THREE.MeshStandardMaterial({
        map: makeTexture(cImg, { srgb: true }), normalMap: cNorm.normalMap, normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.76, metalness: 0.05,
      });
    } else {
      this.matCrate = new THREE.MeshStandardMaterial({ color: '#9c6631', roughness: 0.8 });
    }
    this.matIron  = new THREE.MeshStandardMaterial({ color: '#27364f', roughness: 0.42, metalness: 0.75 });
    this.matTable = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.70, metalness: 0.06 });
    this.matShelf = new THREE.MeshStandardMaterial({ color: '#7a4b24', roughness: 0.72, metalness: 0.06 });

    this.matCoinRim = new THREE.MeshStandardMaterial({
      color: '#ffcf33', emissive: new THREE.Color('#ffb800'), emissiveIntensity: 1.2, roughness: 0.22, metalness: 0.88,
    });
    this.matCoinFace = I.coin
      ? new THREE.MeshStandardMaterial({ map: makeTexture(I.coin, { srgb: true }), emissive: new THREE.Color('#ffbe22'), emissiveIntensity: 0.48, roughness: 0.25, metalness: 0.72 })
      : this.matCoinRim;

    this.matLaserCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 0.22, 0.42), toneMapped: false });
    this.matLaserGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2d45'), transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false });
    this.matLaserWarn = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.95, 0.15), transparent: true, opacity: 0.7, toneMapped: false });

    this.propTex = {};
    for (const k of ['decorJar', 'decorJarTipped', 'decorBush', 'decorBushRustled', 'decorHive', 'decorHiveBroken']) {
      if (I[k]) this.propTex[k] = makeTexture(I[k], { srgb: true });
    }

    this.alarmEl = document.getElementById('alarm-vignette');
    this.matsReady = true;
  }

  resize(vw, vh) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (vw === this.vw && vh === this.vh && dpr === this.dpr) return;
    this.vw = Math.max(1, vw); this.vh = Math.max(1, vh); this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.vw, this.vh, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this.vw, this.vh);
    this.bloomPass.setSize(this.vw, this.vh);
    this.camera.aspect = this.vw / this.vh;
    this.camera.updateProjectionMatrix();
  }

  clearLevel() {
    while (this.levelRoot.children.length) this.levelRoot.remove(this.levelRoot.children[0]);
    this.coinMeshes = []; this.shelfJars = []; this.laserObjs = []; this.cameraObjs = [];
    this.dogObjs = []; this.propObjs = []; this.ventObjs = []; this.vaultObjs = [];
    this.startPad = null; this.sparkles = [];
    this.fxGroup = new THREE.Group();
    this.toshiObj = null; this.promptSprite = null; this.promptText = '';
    this.vaultLabelSprite = null; this.vaultLabelText = '';
    this.camInit = false;
  }

  spawnBurst(wx, wz, count = 10, cashMix = false) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const spd = 1.4 + Math.random() * (cashMix ? 2.4 : 1.5);
      const isCash = cashMix && i % 2 === 0;
      const geo = isCash ? new THREE.BoxGeometry(0.18, 0.03, 0.10) : new THREE.OctahedronGeometry(0.085, 0);
      const col = isCash ? new THREE.Color(0.3, 2.3, 0.8) : new THREE.Color(2.6, 1.95, 0.35);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
      m.position.set(wx, 0.42, wz);
      this.levelRoot.add(m);
      this.sparkles.push({
        mesh: m, vx: Math.cos(ang) * spd, vy: 2.3 + Math.random() * 2.0, vz: Math.sin(ang) * spd,
        life: 0, maxLife: (cashMix ? 0.85 : 0.5) + Math.random() * 0.25,
      });
    }
  }

  buildLevel(game) {
    this.clearLevel();
    this.currentGame = game;
    const W = game.w, H = game.h, wallH = 1.08;

    this.dirLight.position.set(W * 0.5 + 7, 20, H * 0.5 + 9);
    this.dirLight.target.position.set(W * 0.5, 0, H * 0.5);
    const span = Math.max(W, H) * 0.72 + 4;
    this.dirLight.shadow.camera.left = -span; this.dirLight.shadow.camera.right = span;
    this.dirLight.shadow.camera.top = span; this.dirLight.shadow.camera.bottom = -span;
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
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (game.grid[y][x] === '#') wallCoords.push([x, y]);
      else if ((x + y) % 2 === 0) floorACoords.push([x, y]);
      else floorBCoords.push([x, y]);
    }

    const dummy = new THREE.Object3D();
    const tileGeo = new THREE.BoxGeometry(1, 0.12, 1);
    const instA = new THREE.InstancedMesh(tileGeo, this.matFloorA, floorACoords.length);
    instA.receiveShadow = true;
    floorACoords.forEach(([x, y], i) => { dummy.position.set(x + 0.5, -0.06, y + 0.5); dummy.updateMatrix(); instA.setMatrixAt(i, dummy.matrix); });
    const instB = new THREE.InstancedMesh(tileGeo, this.matFloorB, floorBCoords.length);
    instB.receiveShadow = true;
    floorBCoords.forEach(([x, y], i) => { dummy.position.set(x + 0.5, -0.06, y + 0.5); dummy.updateMatrix(); instB.setMatrixAt(i, dummy.matrix); });
    this.levelRoot.add(instA, instB);

    const instWall = new THREE.InstancedMesh(new THREE.BoxGeometry(1.002, wallH, 1.002), this.matWallSide, wallCoords.length);
    instWall.castShadow = true; instWall.receiveShadow = true;
    const instCap  = new THREE.InstancedMesh(new THREE.BoxGeometry(0.92, 0.085, 0.92), this.matWallTop, wallCoords.length);
    instCap.receiveShadow = true;
    const instBase = new THREE.InstancedMesh(new THREE.BoxGeometry(1.04, 0.11, 1.04), this.matWallTrim, wallCoords.length);
    instBase.receiveShadow = true;
    wallCoords.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, wallH / 2, y + 0.5); dummy.updateMatrix(); instWall.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + 0.5, wallH + 0.04, y + 0.5); dummy.updateMatrix(); instCap.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + 0.5, 0.055, y + 0.5); dummy.updateMatrix(); instBase.setMatrixAt(i, dummy.matrix);
    });
    this.levelRoot.add(instWall, instCap, instBase);

    // Special tiles: Crates (B), Tables (T), Upgraded 3D Vents (V), Armored Green Vaults (E)
    const crateGeo = new THREE.BoxGeometry(0.78, 0.68, 0.78);
    const strapGeo = new THREE.BoxGeometry(0.81, 0.07, 0.81);
    const tableTopGeo = new THREE.BoxGeometry(0.88, 0.10, 0.88);
    const tableLegGeo = new THREE.BoxGeometry(0.10, 0.46, 0.10);

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = game.grid[y][x];
      if (ch === 'B') {
        const cg = new THREE.Group();
        const m = new THREE.Mesh(crateGeo, this.matCrate); m.position.y = 0.34; m.castShadow = true; m.receiveShadow = true;
        const s1 = new THREE.Mesh(strapGeo, this.matIron); s1.position.y = 0.62;
        const s2 = new THREE.Mesh(strapGeo, this.matIron); s2.position.y = 0.08;
        cg.add(m, s1, s2); cg.position.set(x + 0.5, 0, y + 0.5);
        this.levelRoot.add(cg);
      } else if (ch === 'T') {
        const tg = new THREE.Group();
        const top = new THREE.Mesh(tableTopGeo, this.matTable); top.position.y = 0.48; top.castShadow = true; top.receiveShadow = true;
        tg.add(top);
        for (const [lx, lz] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) {
          const leg = new THREE.Mesh(tableLegGeo, this.matTable); leg.position.set(lx, 0.23, lz); leg.castShadow = true; tg.add(leg);
        }
        tg.position.set(x + 0.5, 0, y + 0.5);
        this.levelRoot.add(tg);
      } else if (ch === 'V') {
        const vo = buildVent3D();
        vo.group.position.set(x + 0.5, 0, y + 0.5);
        this.levelRoot.add(vo.group);
        this.ventObjs.push({ x: x + 0.5, z: y + 0.5, rimMat: vo.rimMat });
      } else if (ch === 'E') {
        // Armored Green Floor Vault holding stacks of cash & gold!
        const vg = new THREE.Group();
        const base = new THREE.Mesh(
          new THREE.BoxGeometry(0.96, 0.14, 0.96),
          new THREE.MeshStandardMaterial({ color: '#14293d', metalness: 0.72, roughness: 0.32 })
        );
        base.position.y = 0.07; base.castShadow = true; base.receiveShadow = true;
        vg.add(base);

        // Glowing emerald vault interior + money stacks!
        const lootGroup = new THREE.Group();
        const glowFloor = new THREE.Mesh(
          new THREE.PlaneGeometry(0.72, 0.72),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 2.2, 1.0), toneMapped: false })
        );
        glowFloor.rotation.x = -Math.PI / 2; glowFloor.position.y = 0.145;
        lootGroup.add(glowFloor);

        const cashMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#10b981', emissiveIntensity: 0.45, roughness: 0.4 });
        const goldMat = new THREE.MeshStandardMaterial({ color: '#ffcf33', emissive: '#ffb800', emissiveIntensity: 0.7, metalness: 0.85, roughness: 0.25 });
        for (const [cx, cz, rot] of [[-0.16, -0.1, 0.2], [0.14, -0.14, -0.3], [-0.08, 0.16, 0.5]]) {
          const stack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.14), cashMat);
          stack.position.set(cx, 0.20, cz); stack.rotation.y = rot;
          lootGroup.add(stack);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.12), goldMat);
        bar.position.set(0.15, 0.20, 0.14); bar.rotation.y = -0.2;
        lootGroup.add(bar);
        vg.add(lootGroup);

        // Hinged armored vault door lid (swings open when cracked!)
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 0.16, -0.44);
        const lidMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 0.06, 0.84),
          new THREE.MeshStandardMaterial({ color: '#1f445c', metalness: 0.78, roughness: 0.3, transparent: true, opacity: 0.55 })
        );
        lidMesh.position.set(0, 0, 0.42);
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.028, 8, 16), goldMat);
        wheel.rotation.x = Math.PI / 2; wheel.position.set(0, 0.045, 0.42);
        lidPivot.add(lidMesh, wheel);
        vg.add(lidPivot);

        // Outer ambient beacon ring
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.54, 28),
          new THREE.MeshBasicMaterial({ color: '#18c97a', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.16;
        vg.add(ring);

        // 3D Vault Cracking Progress Ring (fills 0 -> 100% as Toshi holds on the vault!)
        const progMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.3), toneMapped: false, side: THREE.DoubleSide });
        const progRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.72, 32, 1, 0, 0.01), progMat);
        progRing.rotation.x = -Math.PI / 2; progRing.position.y = 0.18;
        progRing.visible = false;
        vg.add(progRing);

        const pt = new THREE.PointLight('#18c97a', 2.4, 4.8, 1.6);
        pt.position.y = 0.75;
        vg.add(pt);

        vg.position.set(x + 0.5, 0, y + 0.5);
        this.levelRoot.add(vg);
        this.vaultObjs.push({ group: vg, lootGroup, lidPivot, ring, progRing, pt, x: x + 0.5, z: y + 0.5 });
      }
    }

    // Starting Extraction Pad (subtle at start -> ignites into pulsing beacon once vault is looted!)
    {
      const sg = new THREE.Group();
      const padMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const pad = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.44, 24), padMat);
      pad.rotation.x = -Math.PI / 2; pad.position.y = 0.04;
      sg.add(pad);

      const beamMat = new THREE.MeshBasicMaterial({ color: '#ffcf3a', transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 1.8, 18, 1, true), beamMat);
      beam.position.y = 0.92;
      sg.add(beam);

      const pt = new THREE.PointLight('#ffcf3a', 0, 5.5, 1.5);
      pt.position.y = 0.85;
      sg.add(pt);

      const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.getTextTex('ESCAPE HERE!', '#7dffb0', 'rgba(10,24,48,0.92)', '#18c97a', 28), transparent: true, depthTest: false }));
      lbl.scale.set(2.4, 0.52, 1);
      lbl.position.y = 1.65;
      lbl.visible = false;
      sg.add(lbl);

      sg.position.set(game.start.x + 0.5, 0, game.start.y + 0.5);
      this.levelRoot.add(sg);
      this.startPad = { group: sg, pad, padMat, beam, beamMat, pt, lbl };
    }

    // Shelves (H) + 3D Honey Jar on top (replaces milk bottle!)
    for (const s of game.shelves) {
      const sg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.84, 0.86), this.matShelf);
      body.position.y = 0.42; body.castShadow = true; body.receiveShadow = true;
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.92), this.matTable);
      topTrim.position.y = 0.86; topTrim.castShadow = true;
      sg.add(body, topTrim);

      const jar = buildHoneyJar3D(1.08);
      jar.position.y = 0.90;
      sg.add(jar);

      // Glossy honey splatter puddle on floor when knocked down
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(0.46, 18),
        new THREE.MeshStandardMaterial({ color: '#ffae1a', emissive: '#ff8800', emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.82 })
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(0.45, 0.03, 0.45);
      puddle.visible = false;
      sg.add(puddle);

      sg.position.set(s.tx + 0.5, 0, s.ty + 0.5);
      this.levelRoot.add(sg);
      this.shelfJars.push({ shelf: s, jar, puddle, bursted: false });
    }

    // Bear decor props (3D Honey Jars for jars, textured planes for bushes & hives)
    for (const d of (game.def.decor || [])) {
      const px = d.at[0] + 0.5 + (d.ox || 0);
      const pz = d.at[1] + 0.5 + (d.oy || 0);
      const match = game.props.find(p => p.d === d);
      if (d.kind === 'jar' || d.kind === 'jarTipped') {
        const jar = buildHoneyJar3D(1.15 * (d.scale || 1));
        jar.position.set(px, d.kind === 'jarTipped' ? 0.16 : 0.0, pz);
        if (d.kind === 'jarTipped') jar.rotation.z = Math.PI * 0.44;
        this.levelRoot.add(jar);
        this.propObjs.push({ mesh: jar, mat: null, d, prop: match || null, is3DJar: true });
      } else {
        const spec = TCB.DECOR && TCB.DECOR[d.kind];
        if (!spec || !this.propTex[spec.img]) continue;
        const sz = (spec.scale || 0.9) * (d.scale || 1);
        const mat = new THREE.MeshStandardMaterial({ map: this.propTex[spec.img], transparent: true, alphaTest: 0.18, roughness: 0.72, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), mat);
        mesh.position.set(px, sz * 0.42, pz);
        mesh.rotation.x = -Math.PI * 0.28;
        if (d.flip) mesh.scale.x = -1;
        this.levelRoot.add(mesh);
        this.propObjs.push({ mesh, mat, d, prop: match || null, is3DJar: false });
      }
    }

    // Spinning 3D Glowing Toshi Coins
    const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.09, 20);
    const coinMats = [this.matCoinRim, this.matCoinFace, this.matCoinFace];
    const haloGeo = new THREE.RingGeometry(0.22, 0.34, 20);
    for (const c of game.coins) {
      const cg = new THREE.Group();
      const mesh = new THREE.Mesh(coinGeo, coinMats); mesh.rotation.x = Math.PI / 2; mesh.castShadow = true;
      const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 1.25, 0.2), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      halo.rotation.x = -Math.PI / 2; halo.position.y = -0.26;
      cg.add(mesh, halo);
      cg.position.set(c.x / T, 0.38, c.y / T);
      this.levelRoot.add(cg);
      this.coinMeshes.push({ coin: c, group: cg, mesh, halo, wasTaken: !!c.taken });
    }

    // Red Laser Grids
    const emitterGeo = new THREE.BoxGeometry(0.32, 0.68, 0.32);
    const emitterMat = new THREE.MeshStandardMaterial({ color: '#1b263d', metalness: 0.72, roughness: 0.32 });
    for (const l of game.lasers) {
      const ax = l.ax / T, az = l.ay / T, bx = l.bx / T, bz = l.by / T;
      const len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, ang = Math.atan2(bz - az, bx - ax);
      const lg = new THREE.Group(); const leds = [];
      for (const [ex, ez] of [[ax, az], [bx, bz]]) {
        const post = new THREE.Mesh(emitterGeo, emitterMat); post.position.set(ex, 0.34, ez); post.castShadow = true; lg.add(post);
        const ledMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.2, 0.35), toneMapped: false });
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), ledMat); led.position.set(ex, 0.60, ez); lg.add(led); leds.push(ledMat);
      }
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, len, 10), this.matLaserCore);
      core.rotation.z = Math.PI / 2; core.rotation.y = -ang; core.position.set(mx, 0.44, mz);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, len, 10), this.matLaserGlow);
      glow.rotation.z = Math.PI / 2; glow.rotation.y = -ang; glow.position.set(mx, 0.44, mz);
      const warn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 8), this.matLaserWarn);
      warn.rotation.z = Math.PI / 2; warn.rotation.y = -ang; warn.position.set(mx, 0.44, mz); warn.visible = false;
      const pt = new THREE.PointLight('#ff2d45', 2.0, 4.2, 1.7); pt.position.set(mx, 0.59, mz);
      lg.add(core, glow, warn, pt);
      this.levelRoot.add(lg);
      this.laserObjs.push({ laser: l, core, glow, warn, leds, pt });
    }

    // Pro Security Cameras
    for (const c of game.cameras) {
      const cg = new THREE.Group();
      cg.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.36), new THREE.MeshStandardMaterial({ color: '#273654', metalness: 0.65, roughness: 0.3 })));
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.2, 0.3), toneMapped: false }));
      led.position.set(0, 0.08, 0.16); cg.add(led);
      cg.position.set(c.x / T, 0.94, c.y / T);
      this.levelRoot.add(cg);
      const coneMat = new THREE.MeshBasicMaterial({ color: '#ffd62e', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const cone = new THREE.Mesh(new THREE.BufferGeometry(), coneMat);
      this.levelRoot.add(cone);
      this.cameraObjs.push({ cam: c, group: cg, cone, coneMat });
    }

    // True 3D Articulated Bear Guards + Shadow SpotLights + Dust Motes + Bees + Dizzy Stars
    for (const d of game.dogs) {
      const bear = buildBear3D(!!d.boss);
      const dg = bear.root;

      const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.95 * bear.scale, 0.72 * bear.scale), new THREE.MeshBasicMaterial({ map: this.shadowDiscTex, transparent: true, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.015; dg.add(sh);

      const badgeMat = new THREE.SpriteMaterial({ map: this.badgeWarnTex, transparent: true, depthTest: false });
      const badge = new THREE.Sprite(badgeMat); badge.scale.set(1.15, 0.38, 1); badge.position.y = 1.68 * bear.scale; badge.visible = false; dg.add(badge);

      const barGroup = new THREE.Group();
      const barBg = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.11), new THREE.MeshBasicMaterial({ color: '#090e1c', transparent: true, opacity: 0.85, depthTest: false }));
      const barFillMat = new THREE.MeshBasicMaterial({ color: '#ffcf3a', depthTest: false });
      const barFill = new THREE.Mesh(new THREE.PlaneGeometry(0.81, 0.07), barFillMat); barFill.position.z = 0.005;
      barGroup.add(barBg, barFill); barGroup.position.y = 1.42 * bear.scale; barGroup.rotation.x = -Math.PI * 0.28; barGroup.visible = false; dg.add(barGroup);

      const beeGroup = new THREE.Group(); const bees = [];
      for (let i = 0; i < 7; i++) {
        const bee = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ffd62e' : '#222634' }));
        beeGroup.add(bee); bees.push(bee);
      }
      beeGroup.visible = false; dg.add(beeGroup);

      const starGroup = new THREE.Group(); const stars = [];
      for (let i = 0; i < 3; i++) {
        const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, transparent: true, depthTest: false }));
        st.scale.set(0.28, 0.28, 1); starGroup.add(st); stars.push(st);
      }
      starGroup.visible = false; dg.add(starGroup);

      this.levelRoot.add(dg);

      const spot = new THREE.SpotLight('#ffd62e', 10.5, (d.range / T) + 2.4, d.fov * 0.56, 0.52, 1.32);
      spot.castShadow = true; spot.shadow.mapSize.set(512, 512); spot.shadow.camera.near = 0.25; spot.shadow.camera.far = (d.range / T) + 3.2; spot.shadow.bias = -0.0018;
      this.levelRoot.add(spot, spot.target);

      const coneMat = new THREE.MeshBasicMaterial({ color: '#ffd62e', transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const coneMesh = new THREE.Mesh(new THREE.BufferGeometry(), coneMat);
      const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd62e', transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const ringMesh = new THREE.Mesh(new THREE.BufferGeometry(), ringMat);
      const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.1, 0.65), toneMapped: false });
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), lensMat);

      const moteGeo = new THREE.BufferGeometry(); const motePos = new Float32Array(10 * 3);
      moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
      const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: '#fff6c8', size: 0.08, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.levelRoot.add(coneMesh, ringMesh, lens, motes);

      this.dogObjs.push({
        dog: d, bear, group: dg, yaw: Math.atan2(Math.cos(d.angle), Math.sin(d.angle)),
        badge, badgeMat, barGroup, barFill, barFillMat, beeGroup, bees, starGroup, stars,
        spot, coneMesh, coneMat, ringMesh, ringMat, lens, lensMat, motes, motePos,
      });
    }

    // True 3D Articulated Toshi Hero!
    const toshi3D = buildToshi3D();
    const tg = toshi3D.root;
    const tShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.65), new THREE.MeshBasicMaterial({ map: this.shadowDiscTex, transparent: true, depthWrite: false }));
    tShadow.rotation.x = -Math.PI / 2; tShadow.position.y = 0.018; tg.add(tShadow);
    const tLight = new THREE.PointLight('#78beff', 1.15, 3.2, 2.0); tLight.position.y = 1.05; tg.add(tLight);

    const eyesGroup = new THREE.Group();
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.1, 0.5), toneMapped: false });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat); eyeL.position.set(-0.1, 0.28, 0);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat); eyeR.position.set( 0.1, 0.28, 0);
    eyesGroup.add(eyeL, eyeR); eyesGroup.visible = false; tg.add(eyesGroup);

    const carryJar = buildHoneyJar3D(0.95);
    carryJar.position.set(0, 1.24, 0.12);
    carryJar.visible = false;
    tg.add(carryJar);

    this.levelRoot.add(tg);
    this.toshiObj = { group: tg, model: toshi3D, shadow: tShadow, eyes: eyesGroup, carryJar, yaw: 0, prevX: game.toshi.x, prevY: game.toshi.y };

    this.hideRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.51, 4), new THREE.MeshBasicMaterial({ color: '#ffcf3a', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    this.hideRing.rotation.x = -Math.PI / 2; this.hideRing.rotation.z = Math.PI / 4; this.hideRing.position.y = 0.06; this.hideRing.visible = false;
    this.aimRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.37, 20), new THREE.MeshBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    this.aimRing.rotation.x = -Math.PI / 2; this.aimRing.position.y = 0.07; this.aimRing.visible = false;
    this.aimArc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0.85 }));
    this.aimArc.visible = false;

    this.promptSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    this.promptSprite.scale.set(2.8, 0.44, 1); this.promptSprite.visible = false;

    this.vaultLabelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    this.vaultLabelSprite.scale.set(3.0, 0.46, 1); this.vaultLabelSprite.visible = false;

    this.levelRoot.add(this.hideRing, this.aimRing, this.aimArc, this.promptSprite, this.vaultLabelSprite, this.fxGroup);
  }

  updateRaycastCone(mesh, game, ox, oy, startAng, fov, range, N = 36, y = 0.03) {
    const positions = new Float32Array((N + 2) * 3);
    const indices = [];
    positions[0] = ox / T; positions[1] = y; positions[2] = oy / T;
    for (let i = 0; i <= N; i++) {
      const ang = startAng - fov / 2 + (fov * i) / N;
      const r = game.castRay(ox, oy, ang, range);
      const idx = (i + 1) * 3;
      positions[idx] = (ox + Math.cos(ang) * r) / T; positions[idx + 1] = y; positions[idx + 2] = (oy + Math.sin(ang) * r) / T;
      if (i > 0) indices.push(0, i, i + 1);
    }
    mesh.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    mesh.geometry = geo;
  }

  updateCamera(game, dt) {
    const W = game.w, H = game.h, tx = game.toshi.x / T, tz = game.toshi.y / T;
    const stepDt = Math.max(0.016, Math.min(0.05, dt || 0.016));
    if (this.camInit) {
      const vx = (tx - this.lastToshiPos.x) / stepDt, vz = (tz - this.lastToshiPos.y) / stepDt;
      this.camLookAhead.lerp(new THREE.Vector3(Math.max(-1.0, Math.min(1.0, vx * 0.2)), 0, Math.max(-0.85, Math.min(0.85, vz * 0.2))), 1 - Math.exp(-stepDt * 4.5));
    } else this.camLookAhead.set(0, 0, 0);
    this.lastToshiPos.set(tx, tz);
    const k = this.camInit ? (1 - Math.exp(-stepDt * 6.5)) : 1;
    const targetX = Math.max(3.2, Math.min(W - 3.2, tx + this.camLookAhead.x));
    const targetZ = Math.max(2.2, Math.min(H - 2.2, tz + this.camLookAhead.z));
    this.camTarget.lerp(new THREE.Vector3(targetX, 0.3, targetZ), k);
    this.camPos.lerp(new THREE.Vector3(targetX, 9.8, targetZ + 8.4), k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.camInit = true;
  }

  render(game, vw, vh, dt) {
    this.ensureMaterials();
    if (!this.matsReady) return;
    this.resize(vw, vh);
    if (this.currentGame !== game) this.buildLevel(game);

    const a = game.anim || 0;
    const stepDt = Math.max(0.016, Math.min(0.05, dt || 0.016));
    const tx = game.toshi.x / T, tz = game.toshi.y / T;

    // 1. Vents proximity glow
    for (const v of this.ventObjs) {
      const dist = Math.hypot(v.x - tx, v.z - tz);
      v.rimMat.opacity = dist < 1.3 ? (0.55 + 0.3 * Math.sin(a * 6)) : 0.18;
    }

    // 2. Green Vaults + 3D Cracking Progress Ring + Gold/Cash Explosion + Start Extraction Beacon
    if (game.vaultBurst) {
      game.vaultBurst = false;
      for (const vo of this.vaultObjs) this.spawnBurst(vo.x, vo.z, 24, true);
    }
    const pct = Math.max(0, Math.min(1, (game.vaultProgress || 0) / (game.vaultTime || 1.85)));
    let showVaultLbl = false;
    for (const vo of this.vaultObjs) {
      const s = 1 + 0.12 * Math.sin(a * 4);
      vo.ring.scale.set(s, s, 1);
      vo.lootGroup.visible = !game.vaultLooted;
      vo.pt.intensity = game.vaultLooted ? 0.45 : 2.4;
      const targetLidRot = game.vaultLooted ? -Math.PI * 0.62 : 0;
      vo.lidPivot.rotation.x += (targetLidRot - vo.lidPivot.rotation.x) * Math.min(1, stepDt * 8);

      if (!game.vaultLooted && pct > 0.01) {
        vo.progRing.visible = true;
        vo.progRing.geometry.dispose();
        vo.progRing.geometry = new THREE.RingGeometry(0.56, 0.72, 32, 1, Math.PI / 2, pct * Math.PI * 2);
        const label = `CRACKING VAULT... ${Math.round(pct * 100)}%`;
        if (label !== this.vaultLabelText) {
          this.vaultLabelText = label;
          this.vaultLabelSprite.material.map = this.getTextTex(label, '#7dffb0', 'rgba(8,22,44,0.92)', '#18c97a', 26);
          this.vaultLabelSprite.material.needsUpdate = true;
        }
        this.vaultLabelSprite.position.set(vo.x, 1.45, vo.z);
        this.vaultLabelSprite.visible = true;
        showVaultLbl = true;
      } else {
        vo.progRing.visible = false;
      }
    }
    if (!showVaultLbl) this.vaultLabelSprite.visible = false;

    if (this.startPad) {
      if (game.vaultLooted) {
        const pulse = 0.5 + 0.5 * Math.sin(a * 6);
        this.startPad.padMat.color.set('#18c97a');
        this.startPad.padMat.opacity = 0.55 + 0.35 * pulse;
        this.startPad.pad.scale.setScalar(1.0 + 0.2 * pulse);
        this.startPad.beamMat.color.set('#18c97a');
        this.startPad.beamMat.opacity = 0.16 + 0.12 * pulse;
        this.startPad.pt.color.set('#18c97a');
        this.startPad.pt.intensity = 2.6 + 1.0 * pulse;
        this.startPad.lbl.visible = true;
        this.startPad.lbl.position.y = 1.62 + Math.sin(a * 5) * 0.08;
      } else {
        this.startPad.padMat.color.set('#38bdf8');
        this.startPad.padMat.opacity = 0.2;
        this.startPad.pad.scale.setScalar(1);
        this.startPad.beamMat.opacity = 0;
        this.startPad.pt.intensity = 0;
        this.startPad.lbl.visible = false;
      }
    }

    // 3. Shelf 3D Honey Jars (tumbling fall + golden honey puddle when knocked!)
    for (const sj of this.shelfJars) {
      if (sj.shelf.full) {
        sj.jar.position.set(0, 0.90, 0);
        sj.jar.rotation.set(0, a * 0.6, 0);
        sj.puddle.visible = false;
      } else {
        const elapsed = Math.max(0, a - (sj.shelf.knockedAt != null ? sj.shelf.knockedAt : a - 1));
        const p = Math.min(1, elapsed / 0.38);
        sj.jar.position.set(0.45 * p, 0.90 * (1 - p * p) + 0.14 * p, 0.45 * p);
        sj.jar.rotation.set(p * Math.PI * 0.5, p * 2.2, p * Math.PI * 0.48);
        if (p >= 1) {
          sj.puddle.visible = true;
          if (!sj.bursted) {
            sj.bursted = true;
            this.spawnBurst(sj.shelf.tx + 0.95, sj.shelf.ty + 0.95, 10, false);
          }
        }
      }
    }

    // 4. Coins + pickup sparkles
    for (const cm of this.coinMeshes) {
      if (cm.coin.taken && !cm.wasTaken) {
        cm.wasTaken = true;
        this.spawnBurst(cm.coin.x / T, cm.coin.y / T, 10, false);
      }
      cm.group.visible = !cm.coin.taken;
      if (!cm.coin.taken) {
        cm.group.position.y = 0.40 + Math.sin(a * 3.5 + cm.coin.phase) * 0.085;
        cm.mesh.rotation.z = a * 2.4 + cm.coin.phase;
        const hs = 0.92 + 0.15 * Math.sin(a * 4 + cm.coin.phase);
        cm.halo.scale.set(hs, hs, 1);
      }
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.life += stepDt;
      if (sp.life >= sp.maxLife) {
        this.levelRoot.remove(sp.mesh); sp.mesh.geometry.dispose(); sp.mesh.material.dispose();
        this.sparkles.splice(i, 1); continue;
      }
      sp.vy -= 7.5 * stepDt;
      sp.mesh.position.x += sp.vx * stepDt;
      sp.mesh.position.y = Math.max(0.05, sp.mesh.position.y + sp.vy * stepDt);
      sp.mesh.position.z += sp.vz * stepDt;
      sp.mesh.rotation.x += 9 * stepDt; sp.mesh.rotation.y += 7 * stepDt;
      sp.mesh.scale.setScalar(Math.max(0.01, 1 - sp.life / sp.maxLife));
    }

    // 5. Decor props
    for (const po of this.propObjs) {
      if (!po.prop) continue;
      if (po.prop.kind === 'jar') po.mesh.visible = !po.prop.used;
      else if (po.prop.kind === 'hive' && po.prop.used && po.mat && this.propTex.decorHiveBroken) {
        if (po.mat.map !== this.propTex.decorHiveBroken) { po.mat.map = this.propTex.decorHiveBroken; po.mat.needsUpdate = true; }
      } else if (po.prop.kind === 'bush' && po.prop.rustle > 0) {
        po.mesh.rotation.z = Math.sin(a * 35) * 0.14 * po.prop.rustle;
      } else if (!po.is3DJar) po.mesh.rotation.z = 0;
    }

    // 6. Red Laser Grids
    for (const lo of this.laserObjs) {
      const l = lo.laser, flicker = l.warn && Math.floor(a * 20) % 2 === 0;
      lo.core.visible = l.active; lo.glow.visible = l.active; lo.warn.visible = !l.active && flicker;
      lo.pt.intensity = l.active ? (2.0 + 0.45 * Math.sin(a * 16)) : (flicker ? 0.9 : 0);
      const ledCol = l.active ? new THREE.Color(3.4, 0.2, 0.35) : (l.warn ? new THREE.Color(2.4, 1.1, 0.15) : new THREE.Color(0.35, 0.15, 0.18));
      for (const lm of lo.leds) lm.color.copy(ledCol);
    }

    // 7. Pro Security Cameras
    for (const co of this.cameraObjs) {
      co.group.rotation.y = -co.cam.angle + Math.PI / 2;
      this.updateRaycastCone(co.cone, game, co.cam.x, co.cam.y, co.cam.angle, co.cam.fov, co.cam.range, 20, 0.032);
      co.coneMat.color.set(co.cam.suspicion > 0 ? '#ff2d45' : '#ffd62e');
    }

    // 8. True 3D Articulated Bear Guards + Real-Time Flashlights
    for (const go of this.dogObjs) {
      const d = go.dog, b = go.bear;
      const gx = d.x / T, gz = d.y / T;
      go.group.position.set(gx, 0, gz);

      // Rotate 3D bear smoothly to face d.angle (game angle 0 = +X, PI/2 = +Z -> Three yaw = atan2(cos(a), sin(a)))
      const targetYaw = Math.atan2(Math.cos(d.angle), Math.sin(d.angle));
      go.yaw = lerpAngle(go.yaw, targetYaw, Math.min(1, stepDt * 12));
      b.bodyRoot.rotation.y = go.yaw;

      // Bear walk cycle
      const walkAmp = (d.moving && d.stun <= 0) ? 0.55 : 0;
      const cyc = a * (d.state === 'panic' ? 16 : 9);
      b.legL.rotation.x = Math.sin(cyc) * walkAmp;
      b.legR.rotation.x = -Math.sin(cyc) * walkAmp;
      b.armL.rotation.x = -Math.sin(cyc) * walkAmp * 0.7;
      b.bodyRoot.position.y = Math.abs(Math.sin(cyc)) * (walkAmp ? 0.05 : 0);

      const activeLight = d.stun <= 0 && !d.distracted;
      go.spot.visible = activeLight; go.coneMesh.visible = activeLight; go.ringMesh.visible = activeLight; go.lens.visible = activeLight; go.motes.visible = activeLight;
      if (activeLight) {
        const won = game.state === 'won';
        let hex = '#ffd62e';
        if (!won && (d.state === 'investigate' || d.state === 'search')) hex = '#fb8308';
        if (!won && d.suspicion > 0) hex = '#ff2d45';

        // Emit SpotLight from the tip of the 3D bear's handheld flashlight!
        const lx = gx + Math.cos(d.angle) * 0.44 * b.scale - Math.sin(d.angle) * 0.24 * b.scale;
        const lz = gz + Math.sin(d.angle) * 0.44 * b.scale + Math.cos(d.angle) * 0.24 * b.scale;
        const ly = 0.54 * b.scale;
        go.spot.position.set(lx, ly, lz);
        go.spot.target.position.set(gx + Math.cos(d.angle) * (d.range / T) * 0.85, 0, gz + Math.sin(d.angle) * (d.range / T) * 0.85);
        go.spot.color.set(hex); go.coneMat.color.set(hex); go.ringMat.color.set(hex);
        go.lens.position.set(lx, ly, lz); go.lensMat.color.set(hex).multiplyScalar(2.4);

        this.updateRaycastCone(go.coneMesh, game, d.x, d.y, d.angle, d.fov, d.range, 36, 0.028);
        this.updateRaycastCone(go.ringMesh, game, d.x, d.y, 0, Math.PI * 2, Math.min(game.mode.closeSense * T, d.range), 24, 0.022);

        for (let m = 0; m < 10; m++) {
          const frac = ((m * 0.13 + a * (0.14 + (m % 3) * 0.04)) % 0.92) + 0.08;
          const ang = d.angle + (Math.sin(m * 7.3 + a * 0.8) * 0.42) * d.fov;
          const dist = Math.min(game.castRay(d.x, d.y, ang, d.range), d.range * frac) / T;
          go.motePos[m * 3] = gx + Math.cos(ang) * dist; go.motePos[m * 3 + 1] = 0.22 + Math.sin(a * 1.9 + m * 1.7) * 0.14; go.motePos[m * 3 + 2] = gz + Math.sin(ang) * dist;
        }
        go.motes.geometry.attributes.position.needsUpdate = true;
      }

      if (d.state === 'panic') {
        go.beeGroup.visible = true;
        for (let i = 0; i < go.bees.length; i++) {
          const ang = a * (5.5 + i * 0.7) + i * 0.9, rr = 0.55 + 0.22 * Math.sin(a * 3.5 + i);
          go.bees[i].position.set(Math.cos(ang) * rr, 1.05 + Math.sin(ang * 1.7) * 0.25, Math.sin(ang) * rr);
        }
      } else go.beeGroup.visible = false;

      if (d.stun > 0) {
        go.starGroup.visible = true;
        for (let i = 0; i < go.stars.length; i++) {
          const ang = a * 4.2 + (i * Math.PI * 2) / 3;
          go.stars[i].position.set(Math.cos(ang) * 0.42, 1.38 * b.scale + Math.sin(ang * 2) * 0.05, Math.sin(ang) * 0.28);
        }
      } else go.starGroup.visible = false;

      if (game.state !== 'won' && d.suspicion > 0 && d.state !== 'honey' && d.state !== 'panic') {
        go.barGroup.visible = true;
        const frac = Math.max(0.05, Math.min(1, d.suspicion));
        go.barFill.scale.x = frac; go.barFill.position.x = -0.405 * (1 - frac);
        go.barFillMat.color.set(d.suspicion >= TCB.CONFIG.DETECT.spottedAt ? '#ff4d5e' : '#ffcf3a');
      } else go.barGroup.visible = false;

      if (d.state === 'honey') { go.badge.visible = true; go.badgeMat.map = this.badgeHeartTex; }
      else if (game.state !== 'won' && d.state !== 'panic' && d.suspicion >= TCB.CONFIG.DETECT.spottedAt) { go.badge.visible = true; go.badgeMat.map = this.badgeAlertTex; }
      else if (game.state !== 'won' && d.state !== 'panic' && (d.suspicion > 0 || d.state === 'investigate' || d.state === 'search')) { go.badge.visible = true; go.badgeMat.map = this.badgeWarnTex; }
      else go.badge.visible = false;
    }

    // 9. True 3D Articulated Toshi Hero (360-degree turning + walk cycle + tail swish + sneak lean!)
    const t = game.toshi, to = this.toshiObj, m = to.model;
    to.group.position.set(tx, 0, tz);
    const mdx = t.x - to.prevX, mdy = t.y - to.prevY;
    if (Math.hypot(mdx, mdy) > 0.25) {
      t.facingAngle = Math.atan2(mdx, mdy); // Three.js +Z forward yaw!
    }
    to.prevX = t.x; to.prevY = t.y;
    to.yaw = lerpAngle(to.yaw, t.facingAngle || 0, Math.min(1, stepDt * 16));
    m.bodyRoot.rotation.y = to.yaw;

    const hideInBush = t.hidden && t.hideKind === 'bush';
    const graceBlink = t.grace > 0 && Math.floor(a * 16) % 2 === 0;
    const showModel = !hideInBush && !t.inVent && !t.hidden && !graceBlink;
    m.bodyRoot.visible = showModel;
    to.shadow.visible = showModel;
    to.eyes.visible = (t.inVent || (t.hidden && t.hideKind !== 'bush')) && !graceBlink;
    to.carryJar.visible = !!(game.carrying && !t.hidden);

    if (showModel) {
      const cyc = a * 13;
      if (t.moving) {
        m.legL.rotation.x = Math.sin(cyc) * 0.72;
        m.legR.rotation.x = -Math.sin(cyc) * 0.72;
        if (game.carrying) {
          m.armL.rotation.x = -Math.PI * 0.85;
          m.armR.rotation.x = -Math.PI * 0.85;
        } else {
          m.armL.rotation.x = -Math.sin(cyc) * 0.65;
          m.armR.rotation.x = Math.sin(cyc) * 0.65;
        }
        m.bodyRoot.position.y = Math.abs(Math.sin(cyc)) * 0.065;
        m.bodyRoot.rotation.x = 0.14; // sleek sneaky forward lean!
      } else {
        m.legL.rotation.x *= 0.8; m.legR.rotation.x *= 0.8;
        if (game.carrying) {
          m.armL.rotation.x = -Math.PI * 0.85; m.armR.rotation.x = -Math.PI * 0.85;
        } else {
          m.armL.rotation.x *= 0.8; m.armR.rotation.x *= 0.8;
        }
        m.bodyRoot.position.y = Math.sin(a * 3.2) * 0.02;
        m.bodyRoot.rotation.x *= 0.82;
      }
      // Expressive swishing tail!
      m.tailPivot.rotation.y = Math.sin(a * (t.moving ? 9 : 4)) * 0.42;
      m.head.rotation.z = Math.sin(a * 2.4) * 0.04;
    }

    // 10. Prompts, Hide Highlight & Throw Arc
    if (game.canHide && !t.hidden) {
      this.hideRing.visible = true;
      this.hideRing.position.set(Math.floor(t.x / T) + 0.5, 0.06, Math.floor(t.y / T) + 0.5);
      this.hideRing.material.opacity = 0.5 + 0.4 * Math.sin(a * 6);
    } else this.hideRing.visible = false;

    const tm = TCB.Input && TCB.Input.touchMode;
    let wantPrompt = '', px = tx, pz = tz, py = 1.65;
    if (game.carrying && !t.hidden) {
      const tg = game.throwTarget();
      this.aimRing.visible = true; this.aimRing.position.set(tg.x / T, 0.07, tg.y / T);
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        pts.push(new THREE.Vector3((t.x + (tg.x - t.x) * u) / T, 0.65 + Math.sin(u * Math.PI) * 1.15 - u * 0.55, (t.y + (tg.y - t.y) * u) / T));
      }
      this.aimArc.geometry.dispose(); this.aimArc.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      this.aimArc.visible = true;
      wantPrompt = tm ? 'THROW HONEY' : 'E: THROW HONEY'; py = 1.95;
    } else {
      this.aimRing.visible = false; this.aimArc.visible = false;
      if (game.nearShelf && !t.hidden) { wantPrompt = tm ? 'KNOCK HONEY' : 'E: KNOCK HONEY'; px = game.nearShelf.x / T; pz = game.nearShelf.y / T; py = 1.65; }
      else if (game.nearProp && !t.hidden) { wantPrompt = tm ? 'GRAB' : 'E: GRAB'; px = game.nearProp.x / T; pz = game.nearProp.y / T; py = 1.35; }
      else if (game.canHide && !t.hidden) { wantPrompt = tm ? 'HIDE' : 'SPACE: HIDE'; py = 1.65; }
    }
    if (wantPrompt && game.state === 'play') {
      if (wantPrompt !== this.promptText) {
        this.promptText = wantPrompt;
        this.promptSprite.material.map = this.getTextTex(wantPrompt, '#ffcf3a', 'rgba(12,18,38,0.92)', '#ffcf3a', 26);
        this.promptSprite.material.needsUpdate = true;
      }
      this.promptSprite.visible = true;
      this.promptSprite.position.set(px, py + Math.sin(a * 5) * 0.06, pz);
    } else this.promptSprite.visible = false;

    // 11. Dynamic Effects (rings, smoke, honey spots, flying 3D honey jar, widened floating text)
    while (this.fxGroup.children.length) {
      const ch = this.fxGroup.children[0];
      this.fxGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material && !ch.material._sharedTex) ch.material.dispose();
    }
    for (const hs of (game.honeySpots || [])) {
      const m2 = new THREE.Mesh(new THREE.CircleGeometry(0.46, 18), new THREE.MeshBasicMaterial({ color: '#ffae1a', transparent: true, opacity: 0.72, side: THREE.DoubleSide }));
      m2.rotation.x = -Math.PI / 2; m2.position.set(hs.x / T, 0.035, hs.y / T); this.fxGroup.add(m2);
    }
    for (const e of (game.effects || [])) {
      const p = Math.min(1, e.t / e.dur);
      if (e.type === 'ring' || e.type === 'step') {
        const rr = Math.max(0.1, (e.r / T) * p);
        const m2 = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.02, rr - 0.08), rr, 24), new THREE.MeshBasicMaterial({ color: e.type === 'step' ? '#ffffff' : '#ffcf3a', transparent: true, opacity: (1 - p) * 0.65, side: THREE.DoubleSide }));
        m2.rotation.x = -Math.PI / 2; m2.position.set(e.x / T, 0.05, e.y / T); this.fxGroup.add(m2);
      } else if (e.type === 'smoke') {
        const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.45 + p * 1.15, 12, 10), new THREE.MeshStandardMaterial({ color: '#cfd6ea', transparent: true, opacity: (1 - p) * 0.58, roughness: 1 }));
        m2.position.set(e.x / T, 0.35 + p * 0.45, e.y / T); this.fxGroup.add(m2);
      } else if (e.type === 'jar') {
        const fj = buildHoneyJar3D(0.95);
        fj.position.set((e.x0 + (e.x - e.x0) * p) / T, 0.25 + Math.sin(p * Math.PI) * 1.2, (e.y0 + (e.y - e.y0) * p) / T);
        fj.rotation.set(p * 8, p * 5, 0);
        this.fxGroup.add(fj);
      } else if (e.type === 'text' && e.text) {
        const tex = this.getTextTex(e.text, e.color || '#ffcf3a', null, null, e.big ? 36 : 28);
        const sm = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 1 - p * p, depthTest: false });
        sm._sharedTex = true;
        const sp = new THREE.Sprite(sm);
        sp.scale.set(e.big ? 3.2 : 2.5, e.big ? 0.5 : 0.38, 1);
        sp.position.set(e.x / T, 1.45 + p * 0.85, e.y / T);
        this.fxGroup.add(sp);
      }
    }

    // 12. Alarm vignette
    if (this.alarmEl) {
      if (game.state === 'caught') this.alarmEl.style.opacity = String(0.65 * Math.min(1, (1.3 - game.stateTimer) * 3));
      else if (game.alarmT > 0) this.alarmEl.style.opacity = String(0.32 + 0.28 * Math.sin(a * 8));
      else this.alarmEl.style.opacity = '0';
    }

    this.updateCamera(game, dt);
    this.composer.render();
  }
}
