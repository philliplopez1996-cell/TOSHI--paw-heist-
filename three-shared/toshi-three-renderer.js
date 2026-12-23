/* =========================================================================
   TOSHI: PAW HEIST — Full 3D Three.js Renderer (v3 Art Craft + All-Level Intros)
   -------------------------------------------------------------------------
   - Upgraded 3D articulated Toshi (whiskers, brows, hood/belt/cuffs, curved tail, toe-cap sneakers)
   - Upgraded 3D Bear Guards (vest, shoulder pads, cap trim, volumetric 3D flashlight beam)
   - Upgraded 3D Props: animated-fan vents, 3D berry bushes, 3D beehives, iron-corner crates,
     faceted 3D honey jars, spinning-wheel armored emerald vaults
   - 3D Scout-Bee & Vault Drop-In Intro on ALL 5 LEVELS + smooth Victory Orbit & Confetti
   ========================================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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

function easeQuint(x) {
  x = Math.max(0, Math.min(1, x));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/* ---- Procedural PBR rocky/stone normal + roughness map generator ---- */
function makeRockyMaps(img, bumpStrength = 3.2, grainAmt = 20) {
  const w = Math.min(256, img.width || 128);
  const h = Math.min(256, img.height || 128);
  const srcCv = document.createElement('canvas'); srcCv.width = w; srcCv.height = h;
  const sctx = srcCv.getContext('2d'); sctx.drawImage(img, 0, 0, w, h);
  const sd = sctx.getImageData(0, 0, w, h).data;

  const height = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const lum = (sd[i] * 0.299 + sd[i + 1] * 0.587 + sd[i + 2] * 0.114) / 255;
    const n1 = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    const n2 = Math.sin((x * 0.5) * 39.346 + (y * 0.5) * 11.135) * 24634.6345;
    const grain = (((n1 - Math.floor(n1)) * 0.65 + (n2 - Math.floor(n2)) * 0.35) - 0.5) * (grainAmt / 255);
    height[y * w + x] = Math.max(0, Math.min(1, lum + grain));
  }

  const nCv = document.createElement('canvas'); nCv.width = w; nCv.height = h;
  const nctx = nCv.getContext('2d'); const nImg = nctx.createImageData(w, h);
  const rCv = document.createElement('canvas'); rCv.width = w; rCv.height = h;
  const rctx = rCv.getContext('2d'); const rImg = rctx.createImageData(w, h);
  const sample = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
    const l  = sample(x - 1, y),                           r  = sample(x + 1, y);
    const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
    const dx = (tr + 2 * r + br - tl - 2 * l - bl) * bumpStrength;
    const dy = (bl + 2 * b + br - tl - 2 * t - tr) * bumpStrength;
    const inv = 1 / Math.hypot(dx, dy, 1.0);
    const idx = (y * w + x) * 4;
    nImg.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
    nImg.data[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
    nImg.data[idx + 2] = Math.round((1.0 * inv * 0.5 + 0.5) * 255);
    nImg.data[idx + 3] = 255;
    const rough = Math.round(Math.max(85, Math.min(242, (0.85 - height[y * w + x] * 0.36) * 255)));
    rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
    rImg.data[idx + 3] = 255;
  }
  nctx.putImageData(nImg, 0, 0); rctx.putImageData(rImg, 0, 0);
  const normalMap = new THREE.CanvasTexture(nCv); normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rCv); roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  return { normalMap, roughnessMap };
}

function makeTexture(img, { srgb = true, repeat = false } = {}) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

function makeShadowDiscTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(4,10,30,0.68)'); g.addColorStop(0.58, 'rgba(4,10,30,0.30)'); g.addColorStop(1, 'rgba(4,10,30,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makePillTex(text, color = '#ffcf3a', bg = 'rgba(12,18,38,0.92)', border = '#ffcf3a', maxFont = 30) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 72;
  const ctx = cv.getContext('2d');
  let fs = maxFont;
  ctx.font = `900 ${fs}px "Inter Tight", sans-serif`;
  while (fs > 15 && ctx.measureText(text).width > 450) { fs -= 2; ctx.font = `900 ${fs}px "Inter Tight", sans-serif`; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tw = Math.min(490, ctx.measureText(text).width + 44), x0 = (512 - tw) / 2;
  if (bg) {
    ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x0, 10, tw, 52, 18); ctx.fill();
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 4; ctx.stroke(); }
  }
  ctx.lineWidth = 6; ctx.strokeStyle = '#080e1f'; ctx.strokeText(text, 256, 37);
  ctx.fillStyle = color; ctx.fillText(text, 256, 37);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.font = '900 44px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 5; ctx.strokeStyle = '#0b1020'; ctx.strokeText('★', 32, 34);
  ctx.fillStyle = '#ffe066'; ctx.fillText('★', 32, 34);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* =========================================================================
   UPGRADED 3D ART CRAFT BUILDERS (Toshi, Bears, Scout Bee, Props, Vents)
   ========================================================================= */
function buildToshi3D() {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  const fallback = new THREE.Group();
  bodyRoot.add(fallback);
  root.add(bodyRoot);

  // Exact Official Toshi 2026 Brand Kit palette (#0052FF, #060D19, #9BDDFF, #DCE6EF, #FD8308, #0BC95F)
  const mBlue    = new THREE.MeshStandardMaterial({ color: '#0052FF', roughness: 0.42, metalness: 0.04, emissive: '#001858', emissiveIntensity: 0.35 });
  const mSky     = new THREE.MeshStandardMaterial({ color: '#9BDDFF', roughness: 0.40, emissive: '#17527a', emissiveIntensity: 0.22 });
  const mCloud   = new THREE.MeshStandardMaterial({ color: '#DCE6EF', roughness: 0.44, emissive: '#182433', emissiveIntensity: 0.14 });
  const mWhite   = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const mOrange  = new THREE.MeshStandardMaterial({ color: '#FD8308', roughness: 0.46, emissive: '#471e00', emissiveIntensity: 0.28 });
  const mOrgDark = new THREE.MeshStandardMaterial({ color: '#D46200', roughness: 0.56 });
  const mInk     = new THREE.MeshStandardMaterial({ color: '#060D19', roughness: 0.22, metalness: 0.14 });
  const mGold    = new THREE.MeshStandardMaterial({ color: '#FFD23F', roughness: 0.25, metalness: 0.85 });
  const mGreen   = new THREE.MeshStandardMaterial({ color: '#0BC95F', roughness: 0.42, emissive: '#04381a', emissiveIntensity: 0.22 });

  // Orange heist jumpsuit torso + emerald collar/drawstrings + belt + gold buckle
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.195, 0.25, 8, 16), mOrange);
  torso.position.y = 0.46; torso.castShadow = true; fallback.add(torso);

  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.042, 8, 18), mGreen);
  hoodRim.rotation.x = Math.PI / 2; hoodRim.position.y = 0.64; fallback.add(hoodRim);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.202, 0.202, 0.065, 16), mInk);
  belt.position.y = 0.34; fallback.add(belt);
  const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 10), mGold);
  buckle.rotation.x = Math.PI / 2; buckle.position.set(0, 0.34, 0.198); fallback.add(buckle);

  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.26, 0.028), mOrgDark);
  zip.position.set(0, 0.49, 0.185); fallback.add(zip);

  // Official Toshi 3D Head: wide sculpted silhouette, 3 #9BDDFF forehead wedges, cheek stripes, swept tufts, half-lidded eyes
  const head = new THREE.Group();
  head.position.y = 0.88;
  fallback.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.265, 22, 18), mBlue);
  skull.scale.set(1.12, 0.94, 1.0); skull.castShadow = true; head.add(skull);

  // Crisp #DCE6EF cloud-white lower muzzle & cheeks
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.195, 18, 14), mCloud);
  muzzle.scale.set(1.22, 0.68, 0.86); muzzle.position.set(0, -0.078, 0.12); head.add(muzzle);

  // 3 Official #9BDDFF Forehead Wedge Markings
  const fMid = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 4), mSky);
  fMid.position.set(0, 0.165, 0.175); fMid.rotation.set(0.68, 0, Math.PI); fMid.scale.set(1, 1, 0.32); head.add(fMid);
  for (const s of [-1, 1]) {
    const fSide = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.105, 4), mSky);
    fSide.position.set(s * 0.062, 0.162, 0.166); fSide.rotation.set(0.68, 0, Math.PI - s * 0.36); fSide.scale.set(1, 1, 0.3); head.add(fSide);
  }

  for (const s of [-1, 1]) {
    // Upper blue cheek tuft + wide sweeping #DCE6EF lower cheek tufts
    const tuftB = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.13, 5), mBlue);
    tuftB.position.set(s * 0.275, -0.025, 0.025); tuftB.rotation.z = -s * 1.28; head.add(tuftB);
    const tuftW = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.16, 5), mCloud);
    tuftW.position.set(s * 0.275, -0.078, 0.045); tuftW.rotation.z = -s * 1.45; head.add(tuftW);

    // 2 #9BDDFF cheek stripes per side
    for (let cs = 0; cs < 2; cs++) {
      const st = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.10, 4), mSky);
      st.position.set(s * (0.245 + cs * 0.014), 0.025 - cs * 0.04, 0.075);
      st.rotation.z = -s * (1.35 + cs * 0.15); st.scale.set(1, 1, 0.35); head.add(st);
    }

    // Large sculpted ears + #9BDDFF inner triangle
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.26, 5), mBlue);
    ear.position.set(s * 0.168, 0.235, 0.0); ear.rotation.z = -s * 0.30; ear.rotation.y = Math.PI / 4; ear.castShadow = true; head.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.165, 5), mSky);
    inner.position.set(s * 0.168, 0.22, 0.042); inner.rotation.z = -s * 0.30; inner.rotation.y = Math.PI / 4; head.add(inner);

    // Official #9BDDFF angled eyebrows
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.028, 0.026), mSky);
    brow.position.set(s * 0.098, 0.098, 0.228); brow.rotation.z = s * 0.14; head.add(brow);

    // Iconic Toshi half-lidded confident eyes (#060D19 glossy pupil + crisp white specular + horizontal upper lid)
    const eyeBg = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), mCloud);
    eyeBg.scale.set(1.0, 1.05, 0.55); eyeBg.position.set(s * 0.098, 0.028, 0.218); head.add(eyeBg);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 12), mInk);
    pupil.scale.set(0.96, 1.02, 0.55); pupil.position.set(s * 0.096, 0.025, 0.244); head.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), mWhite);
    glint.position.set(s * 0.096 - 0.014, 0.040, 0.264); head.add(glint);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.032, 0.046), mBlue);
    lid.position.set(s * 0.098, 0.066, 0.232); lid.rotation.z = s * 0.05; head.add(lid);
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.010, 0.050), mInk);
    lash.position.set(s * 0.098, 0.050, 0.236); lash.rotation.z = s * 0.05; head.add(lash);
  }

  // Crisp #060D19 triangular cat nose + subtle cat smirk
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.024, 3), mInk);
  nose.rotation.x = Math.PI; nose.position.set(0, -0.045, 0.275); head.add(nose);
  for (const s of [-1, 1]) {
    const sm = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.005, 5, 10, Math.PI), mInk);
    sm.rotation.z = Math.PI; sm.position.set(s * 0.020, -0.082, 0.265); head.add(sm);
  }

  // Arms: #FD8308 orange sleeves + #0BC95F emerald cuffs + #DCE6EF cloud mitts
  const makeArm = (side) => {
    const piv = new THREE.Group(); piv.position.set(side * 0.235, 0.58, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.16, 6, 10), mOrange); sleeve.position.y = -0.10; sleeve.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.036, 10), mGreen); cuff.position.y = -0.18;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 10), mCloud); paw.position.y = -0.23;
    piv.add(sleeve, cuff, paw); fallback.add(piv); return piv;
  };
  const armL = makeArm(-1), armR = makeArm(1);

  // Legs + Phill's signature #0BC95F Green Heist Sneakers with crisp white stripe, toe caps & soles
  const makeLeg = (side) => {
    const piv = new THREE.Group(); piv.position.set(side * 0.10, 0.26, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.14, 6, 10), mOrange); leg.position.y = -0.10; leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.09, 0.21), mGreen); shoe.position.set(0, -0.21, 0.04); shoe.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.02, 0.14), mCloud); stripe.position.set(0, -0.20, 0.045);
    const toe  = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), mCloud); toe.scale.set(1.0, 0.65, 0.7); toe.position.set(0, -0.22, 0.135);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.22), mCloud); sole.position.set(0, -0.248, 0.042);
    piv.add(leg, shoe, stripe, toe, sole); fallback.add(piv); return piv;
  };
  const legL = makeLeg(-1), legR = makeLeg(1);

  // Smooth 5-segment curved #0052FF / #9BDDFF striped tail
  const tailPivot = new THREE.Group(); tailPivot.position.set(0, 0.30, -0.18);
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.056 - i * 0.005, 10, 10), i % 2 === 0 ? mBlue : mSky);
    seg.position.set(0, Math.pow(i, 1.35) * 0.048, -i * 0.075);
    tailPivot.add(seg);
  }
  fallback.add(tailPivot);

  const out = { root, bodyRoot, head, armL, armR, legL, legR, tailPivot, glbRig: null };
  const glbHolder = new THREE.Group();
  bodyRoot.add(glbHolder);
  new GLTFLoader().load('assets/brand/toshi-3d.glb', (gltf) => {
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const sz = box.getSize(new THREE.Vector3());
    const targetH = 1.24;
    const sc = sz.y > 0.01 ? targetH / sz.y : 0.32;
    model.scale.setScalar(sc);
    model.position.y = -box.min.y * sc;
    const bones = {};
    const tailBones = [];
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
      if (o.isBone) {
        const key = o.name.replace(/\./g, '');
        bones[key] = o;
        o.userData.restQ = o.quaternion.clone();
        if (/^DEF-tail/i.test(key)) tailBones.push(o);
      }
    });
    tailBones.sort((a, b) => a.name.localeCompare(b.name));
    glbHolder.add(model);
    fallback.visible = false;

    // ---- Detached bones: in the official rig the palm / finger bones (and the ears) are NOT children of the
    // hand (or head) - they hang straight off the armature root. ~72% of each hand mesh is weighted to them,
    // so rotating the arm bones alone left the visible paws frozen in place. Re-pose them every frame with the
    // same world-space motion their driver bone (hand / head) received since the rest pose.
    model.updateMatrixWorld(true);
    for (const k in bones) { bones[k].userData.restP = bones[k].position.clone(); bones[k].userData.restW = bones[k].matrixWorld.clone(); bones[k].userData.restS = bones[k].scale.clone(); }
    const FOLLOW = {
      'DEF-handL': ['DEF-palm02L', 'DEF-palm03L', 'DEF-palm04L', 'DEF-f_index01L', 'DEF-f_middle01L', 'DEF-f_pinky01L', 'DEF-f_thumb01L'],
      'DEF-handR': ['DEF-palm02R', 'DEF-palm03R', 'DEF-palm04R', 'DEF-f_index01R', 'DEF-f_middle01R', 'DEF-f_pinky01R', 'DEF-f_thumb01R'],
      'DEF-head': ['DEF-ear_01L', 'DEF-ear_01R'],
    };
    const _fd = new THREE.Matrix4(), _fw = new THREE.Matrix4(), _fp = new THREE.Matrix4();
    const _fpos = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fs = new THREE.Vector3();
    const followDetached = () => {
      model.updateMatrixWorld(true);
      for (const drv in FOLLOW) {
        const d = bones[drv];
        if (!d || !d.userData.restW) continue;
        _fd.copy(d.matrixWorld).multiply(_fw.copy(d.userData.restW).invert());
        for (const nm of FOLLOW[drv]) {
          const b = bones[nm];
          if (!b || !b.userData.restW) continue;
          _fw.copy(_fd).multiply(b.userData.restW);
          _fp.copy(b.parent.matrixWorld).invert();
          _fw.premultiply(_fp);
          _fw.decompose(_fpos, _fq, _fs);
          b.position.copy(_fpos); b.quaternion.copy(_fq); b.scale.copy(_fs);
          b.updateMatrixWorld(true);
        }
      }
    };

    // ---- Natural skeletal walk controller (character-space axes, verified on the official rig) ----
    // Rig facts (measured): character forward = +Z, lateral = X. Rotating upper-arm / thigh about
    // character +X swings the hand / foot BACKWARD; negative swings FORWARD. Bone names lose dots in GLTFLoader.
    const AX_X = new THREE.Vector3(1, 0, 0), AX_Y = new THREE.Vector3(0, 1, 0), AX_Z = new THREE.Vector3(0, 0, 1);
    const _rootQ = new THREE.Quaternion(), _pw = new THREE.Quaternion(), _R = new THREE.Quaternion(), _axW = new THREE.Vector3();
    const swing = (b, axis, ang) => {
      if (!b || !b.userData.restQ || Math.abs(ang) < 1e-5) return;
      b.parent.updateWorldMatrix(true, false);
      model.getWorldQuaternion(_rootQ);
      _axW.copy(axis).applyQuaternion(_rootQ).normalize();
      _R.setFromAxisAngle(_axW, ang);
      b.parent.getWorldQuaternion(_pw);
      const local = _pw.clone().invert().multiply(_R).multiply(_pw);
      b.quaternion.multiply(local);   // bones start each frame from rest; compose several axes in order
    };
    const resetAll = () => { for (const k in bones) { const b = bones[k]; if (!b.userData.restQ) continue; b.quaternion.copy(b.userData.restQ); if (b.userData.restP) { b.position.copy(b.userData.restP); b.scale.copy(b.userData.restS); } } };
    const B = (n) => bones[n];
    const tailLocal = (tb, rx, ry) => { if (!tb) return; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)); tb.quaternion.copy(tb.userData.restQ).multiply(q); };
    /**
     * o = { t, phase, move (0..1 smoothed), sneak (0..1), carry, won }
     * phase advances with the stride; move blends idle <-> walk.
     */
    const animateRig = (o) => {
      const t = o.t, ph = o.phase, mv = o.move, sk = o.sneak || 0;
      const s = Math.sin(ph);                 // s > 0 : LEFT leg forward, RIGHT leg back
      resetAll();
      model.updateMatrixWorld(true);

      // --- torso: forward lean, counter-twist against the legs, breathing ---
      const breathe = Math.sin(t * 2.1);
      const lean = 0.05 * mv + 0.26 * sk + (o.carry ? 0.06 : 0);
      swing(B('DEF-spine'), AX_X, lean * 0.55 + breathe * 0.012 * (1 - mv));
      swing(B('DEF-spine001'), AX_X, lean * 0.45 + breathe * 0.014 * (1 - mv));
      swing(B('DEF-spine001'), AX_Y, -s * 0.10 * mv);          // chest twists opposite the hips
      swing(B('DEF-spine002'), AX_Y, -s * 0.06 * mv);
      swing(B('DEF-spine002'), AX_Z, Math.sin(ph) * 0.025 * mv);
      // head stabilizes: counters lean, gentle bob with each step, idle look-around
      const headBob = -Math.cos(ph * 2) * 0.035 * mv;
      swing(B('DEF-neck'), AX_X, -lean * 0.6 + headBob * 0.5 - 0.05 * sk);
      swing(B('DEF-head'), AX_X, headBob);
      swing(B('DEF-head'), AX_Y, Math.sin(t * 0.7) * 0.10 * (1 - mv) + s * 0.04 * mv);
      swing(B('DEF-spine003'), AX_X, -lean * 0.5 + headBob);    // face cards (eyes/nose/mouth) ride spine.003
      swing(B('DEF-spine003'), AX_Y, Math.sin(t * 0.7) * 0.08 * (1 - mv));
      // ears: bounce on each footfall, occasional idle twitch
      const earB = Math.sin(ph * 2 - 0.9) * 0.07 * mv + Math.sin(t * 1.6) * 0.02;
      const twitch = Math.pow(Math.max(0, Math.sin(t * 0.9)), 24) * 0.18;
      model.updateMatrixWorld(true);

      // --- legs: thigh stride, knee bend on the back swing / sneak crouch, foot keeps level ---
      const legAmp = (0.52 - 0.14 * sk) * mv;
      const thighL = -s * legAmp, thighR = s * legAmp;          // negative X = forward
      const backL = Math.max(0, -s) * mv, backR = Math.max(0, s) * mv;
      swing(B('DEF-thighL'), AX_X, thighL - 0.42 * sk);
      swing(B('DEF-thighR'), AX_X, thighR - 0.42 * sk);
      model.updateMatrixWorld(true);
      const kneeL = 0.12 * mv + 0.62 * backL + 0.75 * sk, kneeR = 0.12 * mv + 0.62 * backR + 0.75 * sk;
      swing(B('DEF-shinL'), AX_X, kneeL);
      swing(B('DEF-shinR'), AX_X, kneeR);
      model.updateMatrixWorld(true);
      swing(B('DEF-footL'), AX_X, -(thighL - 0.42 * sk) - kneeL * 0.8);
      swing(B('DEF-footR'), AX_X, -(thighR - 0.42 * sk) - kneeR * 0.8);

      // --- arms: opposite the legs, elbows, wrists with follow-through ---
      // left arm forward when s < 0 (right leg forward): swing angle about +X positive = backward => left arm angle = +s*amp
      const armAmp = (0.62 - 0.22 * sk) * mv;
      const idleSway = Math.sin(t * 2.1 + 0.6) * 0.035 * (1 - mv);
      let armL = s * armAmp + idleSway, armR = -s * armAmp + idleSway;
      let elbowBase = 0.22 + 0.10 * mv + 0.55 * sk;             // relaxed bend, more when sneaking
      if (o.won) { armL = -2.3; armR = -2.3; elbowBase = 0.35; }
      else if (o.carry) { armL = -1.15 + s * armAmp * 0.25; armR = -1.15 - s * armAmp * 0.25; elbowBase = 0.55; }
      else {
        // relaxed arms hang slightly forward of the body line, out from the torso
        armL -= 0.06; armR -= 0.06;
      }
      swing(B('DEF-upper_armL'), AX_X, armL);
      swing(B('DEF-upper_armR'), AX_X, armR);
      swing(B('DEF-shoulderL'), AX_X, armL * 0.18);
      swing(B('DEF-shoulderR'), AX_X, armR * 0.18);
      model.updateMatrixWorld(true);
      // elbow flexes more when the arm swings forward (negative angle = forward)
      const fwdL = Math.max(0, -armL), fwdR = Math.max(0, -armR);
      const elbowL = elbowBase + fwdL * (o.won || o.carry ? 0.2 : 0.55), elbowR = elbowBase + fwdR * (o.won || o.carry ? 0.2 : 0.55);
      swing(B('DEF-forearmL'), AX_X, -elbowL);
      swing(B('DEF-forearmR'), AX_X, -elbowR);
      model.updateMatrixWorld(true);
      // wrist follow-through: slight lag behind the forearm, small curl
      const lag = 0.55;
      const sLag = Math.sin(ph - lag);
      const wristL = (o.won || o.carry) ? -0.15 : sLag * 0.14 * mv + Math.sin(t * 2.1 + 1.2) * 0.03 * (1 - mv);
      const wristR = (o.won || o.carry) ? -0.15 : -sLag * 0.14 * mv + Math.sin(t * 2.1 + 1.2) * 0.03 * (1 - mv);
      swing(B('DEF-handL'), AX_X, wristL - 0.08);
      swing(B('DEF-handR'), AX_X, wristR - 0.08);
      // fingers relax/curl subtly with the swing
      followDetached();   // paws ride with the hands (detached palm/finger bones), ears ride with the head
      for (const f of ['DEF-f_index01L','DEF-f_middle01L','DEF-f_pinky01L']) swing(B(f), AX_X, 0.10 + fwdL * 0.12);
      for (const f of ['DEF-f_index01R','DEF-f_middle01R','DEF-f_pinky01R']) swing(B(f), AX_X, 0.10 + fwdR * 0.12);
      // ear bounce / twitch applied on top of the head-follow pose
      swing(B('DEF-ear_01L'), AX_X, earB + twitch); swing(B('DEF-ear_02L'), AX_X, earB * 0.6 + twitch * 0.5);
      swing(B('DEF-ear_01R'), AX_X, earB); swing(B('DEF-ear_02R'), AX_X, earB * 0.6);

      // --- tail: lifted into the lively S-curve, sways side to side with a travelling wave ---
      const swFreq = 2.6 + 4.2 * mv, swAmp = 0.12 + 0.10 * mv;
      tailBones.forEach((tb, idx) => {
        const lift = idx === 0 ? 0.38 : (idx < 4 ? 0.24 : 0.10);
        const wave = Math.sin(t * swFreq - idx * 0.45) * swAmp * (0.6 + idx * 0.12);
        tailLocal(tb, lift - 0.06 * sk, wave);
      });

      // --- whole-body bob: two bobs per stride (lowest at foot contact), breathing at idle, lowered when sneaking ---
      const bob = mv * Math.abs(Math.sin(ph)) * (0.05 - 0.02 * sk) + (1 - mv) * (breathe * 0.006 + 0.006);
      glbHolder.position.y = bob - 0.10 * sk;
    };

    const blend = { move: 0, phase: 0, last: null };
    const blend2 = { sneak: 0 };
    out.glbRig = {
      bones,
      update(a, moving, carrying, won, sneaking) {
        const dt = blend.last === null ? 1 / 60 : Math.min(0.1, Math.max(0, a - blend.last));
        blend.last = a;
        const k = 1 - Math.pow(0.0005, Math.max(dt, 1 / 240));
        blend.move += ((moving ? 1 : 0) - blend.move) * k;
        blend2.sneak += ((sneaking ? 1 : 0) - blend2.sneak) * k;
        blend.phase += dt * (moving ? (blend2.sneak > 0.5 ? 9 : 13) : 0);
        animateRig({ t: a, phase: blend.phase, move: blend.move, sneak: blend2.sneak, carry: !!carrying, won: !!won });
      }
    };
  }, undefined, (err) => { console.warn('Toshi GLB fallback active:', err); });
  return out;
}

function buildBear3D(isBoss = false) {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  const sc = isBoss ? 1.24 : 1.0;
  bodyRoot.scale.setScalar(sc);
  root.add(bodyRoot);

  const mFur     = new THREE.MeshStandardMaterial({ color: isBoss ? '#3c2e26' : '#6c5342', roughness: 0.76 });
  const mEarIn   = new THREE.MeshStandardMaterial({ color: '#9c7c63', roughness: 0.8 });
  const mSnout   = new THREE.MeshStandardMaterial({ color: '#d4b898', roughness: 0.7 });
  const mUniform = new THREE.MeshStandardMaterial({ color: '#1b2c4e', roughness: 0.62, metalness: 0.14 });
  const mVest    = new THREE.MeshStandardMaterial({ color: '#121f38', roughness: 0.55, metalness: 0.2 });
  const mCap     = new THREE.MeshStandardMaterial({ color: '#111d36', roughness: 0.52, metalness: 0.2 });
  const mGold    = new THREE.MeshStandardMaterial({ color: '#ffcf3a', roughness: 0.26, metalness: 0.88 });
  const mDark    = new THREE.MeshStandardMaterial({ color: '#0d111a', roughness: 0.38 });
  const mMetal   = new THREE.MeshStandardMaterial({ color: '#546885', roughness: 0.32, metalness: 0.85 });

  // Uniform torso + tactical vest + belt + gold badge
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.245, 0.28, 8, 14), mUniform);
  torso.position.y = 0.50; torso.castShadow = true; bodyRoot.add(torso);
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.25, 0.26, 14), mVest);
  vest.position.y = 0.52; bodyRoot.add(vest);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.256, 0.256, 0.08, 14), mDark);
  belt.position.y = 0.35; bodyRoot.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.05), mGold);
  buckle.position.set(0, 0.35, 0.242); bodyRoot.add(buckle);
  const chestBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 8), mGold);
  chestBadge.rotation.x = Math.PI / 2; chestBadge.position.set(-0.11, 0.58, 0.248); bodyRoot.add(chestBadge);

  // Sculpted Bear Head + Cap
  const head = new THREE.Group(); head.position.y = 0.95; bodyRoot.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.235, 16, 14), mFur);
  skull.scale.set(1.08, 0.98, 1.0); skull.castShadow = true; head.add(skull);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 12), mSnout);
  snout.scale.set(1.12, 0.85, 1.0); snout.position.set(0, -0.052, 0.195); head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), mDark);
  nose.scale.set(1.2, 0.85, 0.8); nose.position.set(0, -0.015, 0.30); head.add(nose);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), mFur); ear.position.set(s * 0.195, 0.175, -0.02); head.add(ear);
    const earIn = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), mEarIn); earIn.position.set(s * 0.195, 0.175, 0.03); head.add(earIn);
    const shade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.052, 0.04), mDark); shade.position.set(s * 0.082, 0.042, 0.215); head.add(shade);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.03), mDark); bridge.position.set(0, 0.048, 0.22); head.add(bridge);

  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.235, 0.12, 16), mCap); capTop.position.set(0, 0.195, 0); head.add(capTop);
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.238, 0.238, 0.03, 16), mGold); capBand.position.set(0, 0.148, 0); head.add(capBand);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.035, 0.17), mDark); visor.position.set(0, 0.142, 0.185); head.add(visor);
  const capBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.022, 8), mGold); capBadge.rotation.x = Math.PI / 2; capBadge.position.set(0, 0.205, 0.225); head.add(capBadge);

  // Arms + Shoulder Pads + Handheld 3D Flashlight + Volumetric Beam Cone!
  const armL = new THREE.Group(); armL.position.set(-0.295, 0.64, 0);
  const shL = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), mVest); armL.add(shL);
  const alMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.20, 6, 10), mUniform); alMesh.position.y = -0.13; alMesh.castShadow = true;
  const alPaw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mFur); alPaw.position.y = -0.26;
  armL.add(alMesh, alPaw); bodyRoot.add(armL);

  const armR = new THREE.Group(); armR.position.set(0.295, 0.64, 0);
  const shR = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), mVest); armR.add(shR);
  const arMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.18, 6, 10), mUniform); arMesh.rotation.x = -Math.PI * 0.36; arMesh.position.set(0, -0.06, 0.11); arMesh.castShadow = true;
  const arPaw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), mFur); arPaw.position.set(0, -0.11, 0.23);
  const flBody = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.25, 10), mMetal); flBody.rotation.x = Math.PI / 2; flBody.position.set(0, -0.11, 0.31);
  const flHead = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.046, 0.075, 10), mDark); flHead.rotation.x = Math.PI / 2; flHead.position.set(0, -0.11, 0.435);
  // Subtle 3D volumetric flashlight beam cone attached to the flashlight!
  const volBeamMat = new THREE.MeshBasicMaterial({
    color: '#ffd62e', transparent: true, opacity: 0.14,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const volBeam = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.3, 18, 1, true), volBeamMat);
  volBeam.rotation.x = -Math.PI / 2;
  volBeam.position.set(0, -0.11, 1.62);
  armR.add(arMesh, arPaw, flBody, flHead, volBeam);
  bodyRoot.add(armR);

  const makeLeg = (side) => {
    const piv = new THREE.Group(); piv.position.set(side * 0.12, 0.28, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.15, 6, 10), mUniform); leg.position.y = -0.11; leg.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.10, 0.235), mDark); boot.position.set(0, -0.23, 0.04); boot.castShadow = true;
    piv.add(leg, boot); bodyRoot.add(piv); return piv;
  };
  const legL = makeLeg(-1), legR = makeLeg(1);

  return { root, bodyRoot, head, armL, armR, legL, legR, volBeam, volBeamMat, scale: sc };
}

/* ---- 3D Scout Bee (for All-5-Levels Cinematic Dive Intro!) ---- */
function buildScoutBee3D() {
  const g = new THREE.Group();
  const mYellow = new THREE.MeshStandardMaterial({ color: '#ffcf33', emissive: '#ffae00', emissiveIntensity: 0.4, roughness: 0.35 });
  const mBlack  = new THREE.MeshStandardMaterial({ color: '#141824', roughness: 0.4 });
  const mWing   = new THREE.MeshBasicMaterial({ color: '#e6f7ff', transparent: true, opacity: 0.72, side: THREE.DoubleSide });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), mYellow);
  body.scale.set(0.85, 0.85, 1.25); g.add(body);
  for (const z of [-0.07, 0.07]) {
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.032, 8, 16), mBlack);
    stripe.position.z = z; g.add(stripe);
  }
  const wingL = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), mWing);
  wingL.position.set(-0.18, 0.14, 0.02); wingL.rotation.x = -Math.PI / 2;
  const wingR = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), mWing);
  wingR.position.set( 0.18, 0.14, 0.02); wingR.rotation.x = -Math.PI / 2;
  g.add(wingL, wingR);

  const glow = new THREE.PointLight('#ffcf3a', 2.2, 4.5, 1.5);
  g.add(glow);
  return { group: g, wingL, wingR };
}

function buildHoneyJar3D(scale = 1.0) {
  const g = new THREE.Group(); g.scale.setScalar(scale);
  const mHoney = new THREE.MeshStandardMaterial({ color: '#ffae1a', emissive: new THREE.Color('#ff9500'), emissiveIntensity: 0.6, roughness: 0.16, metalness: 0.16 });
  const mLabel = new THREE.MeshStandardMaterial({ color: '#fff4cf', roughness: 0.72 });
  const mLid   = new THREE.MeshStandardMaterial({ color: '#b56d2a', roughness: 0.62, metalness: 0.12 });
  const mGold  = new THREE.MeshStandardMaterial({ color: '#ffd447', roughness: 0.28, metalness: 0.75 });
  const pot  = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.158, 0.26, 8), mHoney); pot.position.y = 0.14; pot.castShadow = true;
  const lbl  = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.158, 0.10, 8), mLabel); lbl.position.y = 0.14;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.138, 0.055, 8), mGold); neck.position.y = 0.29;
  const lid  = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.122, 0.065, 10), mLid); lid.position.y = 0.34;
  g.add(pot, lbl, neck, lid);
  return g;
}

/* ---- 3D Layered Foliage Berry Bush ---- */
function buildBush3D(scale = 1.0) {
  const g = new THREE.Group(); g.scale.setScalar(scale);
  const mLeaf1 = new THREE.MeshStandardMaterial({ color: '#1f8a4c', roughness: 0.75 });
  const mLeaf2 = new THREE.MeshStandardMaterial({ color: '#2ea85d', roughness: 0.72 });
  const mBerry = new THREE.MeshStandardMaterial({ color: '#ff3864', emissive: '#a80f38', emissiveIntensity: 0.35, roughness: 0.3 });
  const puffs = [[0, 0.26, 0, 0.32, mLeaf1], [-0.20, 0.22, 0.14, 0.23, mLeaf2], [0.22, 0.24, 0.10, 0.24, mLeaf2], [0.05, 0.22, -0.20, 0.24, mLeaf1], [-0.12, 0.38, -0.05, 0.20, mLeaf2]];
  for (const [x, y, z, r, m] of puffs) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), m);
    s.position.set(x, y, z); s.castShadow = true; s.receiveShadow = true; g.add(s);
  }
  for (const [x, y, z] of [[-0.22, 0.34, 0.22], [0.20, 0.38, 0.18], [0.02, 0.48, 0.12], [-0.08, 0.28, -0.24]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), mBerry);
    b.position.set(x, y, z); g.add(b);
  }
  return g;
}

/* ---- 3D Layered Golden Beehive ---- */
function buildHive3D(scale = 1.0) {
  const g = new THREE.Group(); g.scale.setScalar(scale);
  const mWax  = new THREE.MeshStandardMaterial({ color: '#e6a520', roughness: 0.58, metalness: 0.1 });
  const mWax2 = new THREE.MeshStandardMaterial({ color: '#f5be3b', roughness: 0.54, metalness: 0.1 });
  const mHole = new THREE.MeshStandardMaterial({ color: '#1b1108', roughness: 0.9 });
  const rings = [[0.10, 0.24, mWax], [0.22, 0.28, mWax2], [0.34, 0.25, mWax], [0.45, 0.19, mWax2], [0.54, 0.12, mWax]];
  for (const [y, r, m] of rings) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.068, 8, 16), m);
    t.rotation.x = Math.PI / 2; t.position.y = y; t.castShadow = true; g.add(t);
  }
  const hole = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), mHole);
  hole.position.set(0, 0.24, 0.25); g.add(hole);
  return g;
}

/* ---- Upgraded 3D Recessed Steel Vent with Animated Exhaust Fan! ---- */
function buildVent3D() {
  const g = new THREE.Group();
  const mShaft = new THREE.MeshStandardMaterial({ color: '#070d1c', roughness: 0.95 });
  const mFrame = new THREE.MeshStandardMaterial({ color: '#7896bf', roughness: 0.28, metalness: 0.82 });
  const mSlat  = new THREE.MeshStandardMaterial({ color: '#4c678f', roughness: 0.34, metalness: 0.76 });
  const mBolt  = new THREE.MeshStandardMaterial({ color: '#cfe2ff', roughness: 0.22, metalness: 0.92 });
  const mFan   = new THREE.MeshStandardMaterial({ color: '#2b3e5e', roughness: 0.4, metalness: 0.75 });

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.76), mShaft); shaft.position.y = 0.01; g.add(shaft);

  // Spinning 4-blade exhaust fan inside the duct!
  const fan = new THREE.Group(); fan.position.y = 0.042;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 10), mBolt); fan.add(hub);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.09), mFan);
    const a = (i * Math.PI) / 2;
    blade.position.set(Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17);
    blade.rotation.y = -a;
    fan.add(blade);
  }
  g.add(fan);

  const fN = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.11, 0.11), mFrame); fN.position.set(0, 0.055, -0.415);
  const fS = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.11, 0.11), mFrame); fS.position.set(0, 0.055,  0.415);
  const fW = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.72), mFrame); fW.position.set(-0.415, 0.055, 0);
  const fE = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.72), mFrame); fE.position.set( 0.415, 0.055, 0);
  for (const f of [fN, fS, fW, fE]) { f.castShadow = true; f.receiveShadow = true; g.add(f); }

  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.026, 0.085), mSlat);
    slat.position.set(0, 0.075, i * 0.145); slat.rotation.x = 0.38; slat.castShadow = true; g.add(slat);
  }
  for (const [bx, bz] of [[-0.41, -0.41], [0.41, -0.41], [-0.41, 0.41], [0.41, 0.41]]) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 6), mBolt);
    bolt.position.set(bx, 0.115, bz); g.add(bolt);
  }

  const rimMat = new THREE.MeshBasicMaterial({ color: '#4de1ff', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 4), rimMat);
  rim.rotation.x = -Math.PI / 2; rim.rotation.z = Math.PI / 4; rim.position.y = 0.04; g.add(rim);

  return { group: g, rimMat, fan };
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
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#07153b');
    this.scene.fog = new THREE.FogExp2('#07153b', 0.012);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 160);

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(800, 600), 0.58, 0.44, 0.90);
    this.composer.addPass(this.bloomPass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.hemi = new THREE.HemisphereLight('#9cd0ff', '#0a1e56', 1.05);
    this.scene.add(this.hemi);

    this.dirLight = new THREE.DirectionalLight('#e2f1ff', 1.08);
    this.dirLight.position.set(8, 20, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 65;
    this.dirLight.shadow.bias = -0.0012;
    this.scene.add(this.dirLight, this.dirLight.target);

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

    // All-5-Levels 3D Scout-Bee Intro state
    this.intro = { active: false, t: 0, dur: 2.5, levelIdx: 0 };
    this.scoutBee = null;
    this.winBursted = false;
    this.winOrbitT = 0;

    this.shadowDiscTex = makeShadowDiscTex();
    this.starTex = makeStarTex();
    this.badgeAlertTex = makePillTex('!', '#ff4d5e', 'rgba(15,20,38,0.92)', '#ff4d5e', 38);
    this.badgeWarnTex  = makePillTex('?', '#ffcf3a', 'rgba(15,20,38,0.92)', '#ffcf3a', 38);
    this.badgeHeartTex = makePillTex('♥', '#ff7ab0', 'rgba(15,20,38,0.92)', '#ff7ab0', 38);
    this.textTexCache = new Map();

    this.coinMeshes = []; this.shelfJars = []; this.laserObjs = []; this.cameraObjs = [];
    this.dogObjs = []; this.propObjs = []; this.ventObjs = []; this.vaultObjs = [];
    this.startPad = null; this.sparkles = [];
    this.fxGroup = new THREE.Group();
    this.toshiObj = null; this.hideRing = null; this.aimRing = null; this.aimArc = null;
    this.promptSprite = null; this.promptText = '';
    this.vaultLabelSprite = null; this.vaultLabelText = '';
    this.alarmEl = null;
  }

  isIntroActive() { return this.intro.active; }
  setDiveReveal(r) { this.diveReveal = Math.max(0, Math.min(1, r)); }
  projectWorld(wx, wy, wz, w, h) {
    if (!this.camera) return null;
    const p = new THREE.Vector3(wx, wy, wz);
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h };
  }
  projectToshi(w, h) {
    if (!this.toshiObj || !this.camera) return null;
    const pos = this.toshiObj.group.position;
    return this.projectWorld(pos.x, pos.y + 1.05, pos.z, w, h);
  }
  projectTile(tx, ty, w, h) {
    return this.projectWorld(tx + 0.5, 1.0, ty + 0.5, w, h);
  }

  startLevelIntro(levelIndex, levelDef) {
    this.intro = { active: true, t: 0, dur: 2.5, levelIdx: levelIndex };
    const card = document.getElementById('level-intro-card');
    const kEl = document.getElementById('lic-kicker');
    const tEl = document.getElementById('lic-title');
    const sEl = document.getElementById('lic-sub');
    if (kEl) kEl.textContent = `VAULT 1-${levelIndex + 1} · HEIST DROP-IN`;
    if (tEl) tEl.textContent = levelDef ? levelDef.name : 'Vault';
    if (sEl) sEl.textContent = 'Crack the green vault · Escape back to START';
    if (card) card.classList.add('show');
  }

  skipIntro() {
    if (!this.intro.active) return;
    this.intro.active = false;
    this.intro.t = this.intro.dur;
    const card = document.getElementById('level-intro-card');
    if (card) card.classList.remove('show');
    if (this.scoutBee) this.scoutBee.group.visible = false;
  }

  getTextTex(text, color = '#ffcf3a', bg = 'rgba(12,18,38,0.92)', border = '#ffcf3a', size = 28) {
    const key = `${text}|${color}|${bg}|${border}|${size}`;
    let tex = this.textTexCache.get(key);
    if (!tex) {
      if (this.textTexCache.size > 96) {
        const first = this.textTexCache.keys().next().value;
        this.textTexCache.get(first).dispose(); this.textTexCache.delete(first);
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

    const floorANorm = makeRockyMaps(I.floorA, 3.0, 18);
    const floorBNorm = makeRockyMaps(I.floorB, 3.0, 18);
    const wallNorm   = makeRockyMaps(I.wallTex, 4.0, 26);

    this.matFloorA = new THREE.MeshStandardMaterial({ map: makeTexture(I.floorA, { srgb: true, repeat: true }), normalMap: floorANorm.normalMap, normalScale: new THREE.Vector2(1.0, 1.0), roughnessMap: floorANorm.roughnessMap, roughness: 0.66, metalness: 0.12 });
    this.matFloorB = new THREE.MeshStandardMaterial({ map: makeTexture(I.floorB, { srgb: true, repeat: true }), normalMap: floorBNorm.normalMap, normalScale: new THREE.Vector2(1.0, 1.0), roughnessMap: floorBNorm.roughnessMap, roughness: 0.66, metalness: 0.12 });
    this.matWallSide = new THREE.MeshStandardMaterial({ map: makeTexture(I.wallTex, { srgb: true, repeat: true }), color: new THREE.Color('#ccecff'), normalMap: wallNorm.normalMap, normalScale: new THREE.Vector2(1.3, 1.3), roughnessMap: wallNorm.roughnessMap, roughness: 0.78, metalness: 0.06 });
    this.matWallTop = new THREE.MeshStandardMaterial({ map: makeTexture(I.wallTex, { srgb: true, repeat: true }), color: new THREE.Color('#e0f6ff'), normalMap: wallNorm.normalMap, normalScale: new THREE.Vector2(1.0, 1.0), roughnessMap: wallNorm.roughnessMap, roughness: 0.70, metalness: 0.07 });
    this.matWallTrim = new THREE.MeshStandardMaterial({ color: '#17346e', roughness: 0.60, metalness: 0.25 });

    if (I.box || I.crate) {
      const cImg = I.box || I.crate, cNorm = makeRockyMaps(cImg, 2.6, 12);
      this.matCrate = new THREE.MeshStandardMaterial({ map: makeTexture(cImg, { srgb: true }), normalMap: cNorm.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.74, metalness: 0.05 });
    } else this.matCrate = new THREE.MeshStandardMaterial({ color: '#9c6631', roughness: 0.8 });

    this.matIron  = new THREE.MeshStandardMaterial({ color: '#273854', roughness: 0.38, metalness: 0.80 });
    this.matTable = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.68, metalness: 0.06 });
    this.matShelf = new THREE.MeshStandardMaterial({ color: '#7a4b24', roughness: 0.70, metalness: 0.06 });

    this.matCoinRim = new THREE.MeshStandardMaterial({ color: '#ffcf33', emissive: new THREE.Color('#ffb800'), emissiveIntensity: 1.25, roughness: 0.20, metalness: 0.88 });
    this.matCoinFace = I.coin
      ? new THREE.MeshStandardMaterial({ map: makeTexture(I.coin, { srgb: true }), emissive: new THREE.Color('#ffbe22'), emissiveIntensity: 0.50, roughness: 0.24, metalness: 0.75 })
      : this.matCoinRim;

    this.matLaserCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 0.22, 0.42), toneMapped: false });
    this.matLaserGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2d45'), transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false });
    this.matLaserWarn = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.95, 0.15), transparent: true, opacity: 0.7, toneMapped: false });

    this.alarmEl = document.getElementById('alarm-vignette');
    this.matsReady = true;
  }

  resize(vw, vh) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (vw === this.vw && vh === this.vh && dpr === this.dpr) return;
    this.vw = Math.max(1, vw); this.vh = Math.max(1, vh); this.dpr = dpr;
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(this.vw, this.vh, false);
    this.composer.setPixelRatio(dpr); this.composer.setSize(this.vw, this.vh);
    this.bloomPass.setSize(this.vw, this.vh);
    this.camera.aspect = this.vw / this.vh; this.camera.updateProjectionMatrix();
  }

  clearLevel() {
    while (this.levelRoot.children.length) this.levelRoot.remove(this.levelRoot.children[0]);
    this.coinMeshes = []; this.shelfJars = []; this.laserObjs = []; this.cameraObjs = [];
    this.dogObjs = []; this.propObjs = []; this.ventObjs = []; this.vaultObjs = [];
    this.startPad = null; this.sparkles = []; this.scoutBee = null;
    this.fxGroup = new THREE.Group();
    this.toshiObj = null; this.promptSprite = null; this.promptText = '';
    this.vaultLabelSprite = null; this.vaultLabelText = '';
    this.camInit = false; this.winBursted = false; this.winOrbitT = 0;
  }

  spawnBurst(wx, wz, count = 12, cashMix = false) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const spd = 1.4 + Math.random() * (cashMix ? 2.6 : 1.5);
      const isCash = cashMix && i % 2 === 0;
      const geo = isCash ? new THREE.BoxGeometry(0.18, 0.03, 0.10) : new THREE.OctahedronGeometry(0.085, 0);
      const col = isCash ? new THREE.Color(0.3, 2.3, 0.85) : new THREE.Color(2.6, 1.95, 0.35);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
      m.position.set(wx, 0.45, wz);
      this.levelRoot.add(m);
      this.sparkles.push({
        mesh: m, vx: Math.cos(ang) * spd, vy: 2.3 + Math.random() * 2.2, vz: Math.sin(ang) * spd,
        life: 0, maxLife: (cashMix ? 0.95 : 0.5) + Math.random() * 0.25,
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

    const apron = new THREE.Mesh(new THREE.PlaneGeometry(W + 38, H + 38), new THREE.MeshStandardMaterial({ color: '#0b2056', roughness: 0.9, metalness: 0.05 }));
    apron.rotation.x = -Math.PI / 2; apron.position.set(W / 2, -0.04, H / 2); apron.receiveShadow = true;
    this.levelRoot.add(apron);

    const floorACoords = [], floorBCoords = [], wallCoords = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (game.grid[y][x] === '#') wallCoords.push([x, y]);
      else if ((x + y) % 2 === 0) floorACoords.push([x, y]);
      else floorBCoords.push([x, y]);
    }

    const dummy = new THREE.Object3D();
    const tileGeo = new THREE.BoxGeometry(1, 0.12, 1);
    const instA = new THREE.InstancedMesh(tileGeo, this.matFloorA, floorACoords.length); instA.receiveShadow = true;
    floorACoords.forEach(([x, y], i) => { dummy.position.set(x + 0.5, -0.06, y + 0.5); dummy.updateMatrix(); instA.setMatrixAt(i, dummy.matrix); });
    const instB = new THREE.InstancedMesh(tileGeo, this.matFloorB, floorBCoords.length); instB.receiveShadow = true;
    floorBCoords.forEach(([x, y], i) => { dummy.position.set(x + 0.5, -0.06, y + 0.5); dummy.updateMatrix(); instB.setMatrixAt(i, dummy.matrix); });
    this.levelRoot.add(instA, instB);

    const instWall = new THREE.InstancedMesh(new THREE.BoxGeometry(1.002, wallH, 1.002), this.matWallSide, wallCoords.length); instWall.castShadow = true; instWall.receiveShadow = true;
    const instCap  = new THREE.InstancedMesh(new THREE.BoxGeometry(0.91, 0.085, 0.91), this.matWallTop, wallCoords.length); instCap.receiveShadow = true;
    const instBase = new THREE.InstancedMesh(new THREE.BoxGeometry(1.04, 0.11, 1.04), this.matWallTrim, wallCoords.length); instBase.receiveShadow = true;
    wallCoords.forEach(([x, y], i) => {
      dummy.position.set(x + 0.5, wallH / 2, y + 0.5); dummy.updateMatrix(); instWall.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + 0.5, wallH + 0.04, y + 0.5); dummy.updateMatrix(); instCap.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + 0.5, 0.055, y + 0.5); dummy.updateMatrix(); instBase.setMatrixAt(i, dummy.matrix);
    });
    this.levelRoot.add(instWall, instCap, instBase);

    // Special tiles: Iron-Cornered Crates (B), Tables (T), Animated-Fan Vents (V), Spinning-Wheel Armored Vaults (E)
    const crateGeo = new THREE.BoxGeometry(0.76, 0.66, 0.76);
    const strapGeo = new THREE.BoxGeometry(0.80, 0.065, 0.80);
    const postGeo  = new THREE.BoxGeometry(0.08, 0.68, 0.08);
    const tableTopGeo = new THREE.BoxGeometry(0.88, 0.10, 0.88);
    const tableLegGeo = new THREE.BoxGeometry(0.10, 0.46, 0.10);

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = game.grid[y][x];
      if (ch === 'B') {
        const cg = new THREE.Group();
        const m = new THREE.Mesh(crateGeo, this.matCrate); m.position.y = 0.33; m.castShadow = true; m.receiveShadow = true;
        const s1 = new THREE.Mesh(strapGeo, this.matIron); s1.position.y = 0.61;
        const s2 = new THREE.Mesh(strapGeo, this.matIron); s2.position.y = 0.07;
        cg.add(m, s1, s2);
        for (const [cx, cz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) {
          const p = new THREE.Mesh(postGeo, this.matIron); p.position.set(cx, 0.34, cz); cg.add(p);
        }
        cg.position.set(x + 0.5, 0, y + 0.5);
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
        const vo = buildVent3D(); vo.group.position.set(x + 0.5, 0, y + 0.5);
        this.levelRoot.add(vo.group);
        this.ventObjs.push({ x: x + 0.5, z: y + 0.5, rimMat: vo.rimMat, fan: vo.fan });
      } else if (ch === 'E') {
        const vg = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.96), new THREE.MeshStandardMaterial({ color: '#14293d', metalness: 0.78, roughness: 0.28 }));
        base.position.y = 0.07; base.castShadow = true; base.receiveShadow = true; vg.add(base);

        const lootGroup = new THREE.Group();
        const glowFloor = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 2.25, 1.0), toneMapped: false }));
        glowFloor.rotation.x = -Math.PI / 2; glowFloor.position.y = 0.145; lootGroup.add(glowFloor);

        const cashMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#10b981', emissiveIntensity: 0.48, roughness: 0.4 });
        const goldMat = new THREE.MeshStandardMaterial({ color: '#ffcf33', emissive: '#ffb800', emissiveIntensity: 0.75, metalness: 0.88, roughness: 0.22 });
        for (const [cx, cz, rot] of [[-0.16, -0.1, 0.2], [0.14, -0.14, -0.3], [-0.08, 0.16, 0.5]]) {
          const stack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.14), cashMat);
          stack.position.set(cx, 0.20, cz); stack.rotation.y = rot; lootGroup.add(stack);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.12), goldMat);
        bar.position.set(0.15, 0.20, 0.14); bar.rotation.y = -0.2; lootGroup.add(bar);
        vg.add(lootGroup);

        // Hinged armored lid with spinning golden vault wheel!
        const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.16, -0.44);
        const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.84), new THREE.MeshStandardMaterial({ color: '#1f445c', metalness: 0.80, roughness: 0.28, transparent: true, opacity: 0.58 }));
        lidMesh.position.set(0, 0, 0.42);
        const wheelGroup = new THREE.Group(); wheelGroup.position.set(0, 0.048, 0.42);
        const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 18), goldMat); wheelRim.rotation.x = Math.PI / 2; wheelGroup.add(wheelRim);
        for (let k = 0; k < 2; k++) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.022, 0.028), goldMat);
          spoke.rotation.y = (k * Math.PI) / 2; wheelGroup.add(spoke);
        }
        lidPivot.add(lidMesh, wheelGroup);
        vg.add(lidPivot);

        const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 28), new THREE.MeshBasicMaterial({ color: '#18c97a', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.16; vg.add(ring);

        const progRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.72, 32, 1, 0, 0.01), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.3), toneMapped: false, side: THREE.DoubleSide }));
        progRing.rotation.x = -Math.PI / 2; progRing.position.y = 0.18; progRing.visible = false; vg.add(progRing);

        const pt = new THREE.PointLight('#18c97a', 2.4, 4.8, 1.6); pt.position.y = 0.75; vg.add(pt);
        vg.position.set(x + 0.5, 0, y + 0.5);
        this.levelRoot.add(vg);
        this.vaultObjs.push({ group: vg, lootGroup, lidPivot, wheelGroup, ring, progRing, pt, x: x + 0.5, z: y + 0.5 });
      }
    }

    // Starting Extraction Pad
    {
      const sg = new THREE.Group();
      const padMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const pad = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.44, 24), padMat); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.04; sg.add(pad);
      const beamMat = new THREE.MeshBasicMaterial({ color: '#18c97a', transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 1.8, 18, 1, true), beamMat); beam.position.y = 0.92; sg.add(beam);
      const pt = new THREE.PointLight('#18c97a', 0, 5.5, 1.5); pt.position.y = 0.85; sg.add(pt);
      const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.getTextTex('ESCAPE HERE!', '#7dffb0', 'rgba(10,24,48,0.92)', '#18c97a', 28), transparent: true, depthTest: false }));
      lbl.scale.set(2.4, 0.52, 1); lbl.position.y = 1.65; lbl.visible = false; sg.add(lbl);
      sg.position.set(game.start.x + 0.5, 0, game.start.y + 0.5);
      this.levelRoot.add(sg);
      this.startPad = { group: sg, pad, padMat, beam, beamMat, pt, lbl };
    }

    // Shelves (H) + 3D Honey Jar
    for (const s of game.shelves) {
      const sg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.84, 0.86), this.matShelf); body.position.y = 0.42; body.castShadow = true; body.receiveShadow = true;
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.92), this.matTable); topTrim.position.y = 0.86; topTrim.castShadow = true;
      const jar = buildHoneyJar3D(1.12); jar.position.y = 0.90;
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.46, 18), new THREE.MeshStandardMaterial({ color: '#ffae1a', emissive: '#ff8800', emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.84 }));
      puddle.rotation.x = -Math.PI / 2; puddle.position.set(0.45, 0.03, 0.45); puddle.visible = false;
      sg.add(body, topTrim, jar, puddle); sg.position.set(s.tx + 0.5, 0, s.ty + 0.5);
      this.levelRoot.add(sg);
      this.shelfJars.push({ shelf: s, jar, puddle, bursted: false });
    }

    // 100% Real 3D Bear Decor Props (3D Honey Jars, 3D Berry Bushes, 3D Beehives!)
    for (const d of (game.def.decor || [])) {
      const px = d.at[0] + 0.5 + (d.ox || 0), pz = d.at[1] + 0.5 + (d.oy || 0);
      const match = game.props.find(p => p.d === d);
      const sc = d.scale || 1;
      if (d.kind === 'jar' || d.kind === 'jarTipped') {
        const jar = buildHoneyJar3D(1.15 * sc);
        jar.position.set(px, d.kind === 'jarTipped' ? 0.16 : 0.0, pz);
        if (d.kind === 'jarTipped') jar.rotation.z = Math.PI * 0.44;
        this.levelRoot.add(jar);
        this.propObjs.push({ mesh: jar, kind: 'jar', prop: match || null });
      } else if (d.kind === 'bush' || d.kind === 'bushRustled') {
        const bush = buildBush3D(1.05 * sc);
        bush.position.set(px, 0, pz);
        this.levelRoot.add(bush);
        this.propObjs.push({ mesh: bush, kind: 'bush', prop: match || null });
      } else if (d.kind === 'hive' || d.kind === 'hiveBroken') {
        const hive = buildHive3D(1.05 * sc);
        hive.position.set(px, 0, pz);
        if (d.kind === 'hiveBroken') { hive.rotation.z = 0.65; hive.position.y = 0.12; }
        this.levelRoot.add(hive);
        this.propObjs.push({ mesh: hive, kind: 'hive', prop: match || null });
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
      cg.add(mesh, halo); cg.position.set(c.x / T, 0.38, c.y / T);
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
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, len, 10), this.matLaserCore); core.rotation.z = Math.PI / 2; core.rotation.y = -ang; core.position.set(mx, 0.44, mz);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, len, 10), this.matLaserGlow); glow.rotation.z = Math.PI / 2; glow.rotation.y = -ang; glow.position.set(mx, 0.44, mz);
      const warn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 8), this.matLaserWarn); warn.rotation.z = Math.PI / 2; warn.rotation.y = -ang; warn.position.set(mx, 0.44, mz); warn.visible = false;
      const pt = new THREE.PointLight('#ff2d45', 2.0, 4.2, 1.7); pt.position.set(mx, 0.59, mz);
      lg.add(core, glow, warn, pt); this.levelRoot.add(lg);
      this.laserObjs.push({ laser: l, core, glow, warn, leds, pt });
    }

    // Pro Security Cameras
    for (const c of game.cameras) {
      const cg = new THREE.Group();
      cg.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.36), new THREE.MeshStandardMaterial({ color: '#273654', metalness: 0.65, roughness: 0.3 })));
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.2, 0.3), toneMapped: false }));
      led.position.set(0, 0.08, 0.16); cg.add(led); cg.position.set(c.x / T, 0.94, c.y / T);
      this.levelRoot.add(cg);
      const coneMat = new THREE.MeshBasicMaterial({ color: '#ffd62e', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const cone = new THREE.Mesh(new THREE.BufferGeometry(), coneMat);
      this.levelRoot.add(cone);
      this.cameraObjs.push({ cam: c, group: cg, cone, coneMat });
    }

    // Upgraded 3D Articulated Bear Guards
    for (const d of game.dogs) {
      const bear = buildBear3D(!!d.boss), dg = bear.root;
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

      const coneMat = new THREE.MeshBasicMaterial({ color: '#ffd62e', transparent: true, opacity: 0.30, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const coneMesh = new THREE.Mesh(new THREE.BufferGeometry(), coneMat);
      const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd62e', transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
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

    // Upgraded 3D Articulated Toshi Hero
    const toshi3D = buildToshi3D(), tg = toshi3D.root;
    const tShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.65), new THREE.MeshBasicMaterial({ map: this.shadowDiscTex, transparent: true, depthWrite: false }));
    tShadow.rotation.x = -Math.PI / 2; tShadow.position.y = 0.018; tg.add(tShadow);
    const tLight = new THREE.PointLight('#82c4ff', 1.25, 3.4, 2.0); tLight.position.y = 1.1; tg.add(tLight);

    const eyesGroup = new THREE.Group();
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.1, 0.5), toneMapped: false });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat); eyeL.position.set(-0.1, 0.28, 0);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat); eyeR.position.set( 0.1, 0.28, 0);
    eyesGroup.add(eyeL, eyeR); eyesGroup.visible = false; tg.add(eyesGroup);

    const carryJar = buildHoneyJar3D(0.95); carryJar.position.set(0, 1.26, 0.12); carryJar.visible = false; tg.add(carryJar);
    this.levelRoot.add(tg);
    this.toshiObj = { group: tg, model: toshi3D, shadow: tShadow, eyes: eyesGroup, carryJar, yaw: 0, prevX: game.toshi.x, prevY: game.toshi.y };

    // 3D Scout Bee for All-5-Levels Cinematic Intro
    this.scoutBee = buildScoutBee3D();
    this.scoutBee.group.visible = false;
    this.levelRoot.add(this.scoutBee.group);

    this.hideRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.51, 4), new THREE.MeshBasicMaterial({ color: '#ffcf3a', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    this.hideRing.rotation.x = -Math.PI / 2; this.hideRing.rotation.z = Math.PI / 4; this.hideRing.position.y = 0.06; this.hideRing.visible = false;
    this.aimRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.37, 20), new THREE.MeshBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    this.aimRing.rotation.x = -Math.PI / 2; this.aimRing.position.y = 0.07; this.aimRing.visible = false;
    this.aimArc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffc933', transparent: true, opacity: 0.85 })); this.aimArc.visible = false;
    this.promptSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })); this.promptSprite.scale.set(2.8, 0.44, 1); this.promptSprite.visible = false;
    this.vaultLabelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })); this.vaultLabelSprite.scale.set(3.0, 0.46, 1); this.vaultLabelSprite.visible = false;

    this.levelRoot.add(this.hideRing, this.aimRing, this.aimArc, this.promptSprite, this.vaultLabelSprite, this.fxGroup);
  }

  updateRaycastCone(mesh, game, ox, oy, startAng, fov, range, N = 36, y = 0.03) {
    const positions = new Float32Array((N + 2) * 3), indices = [];
    positions[0] = ox / T; positions[1] = y; positions[2] = oy / T;
    for (let i = 0; i <= N; i++) {
      const ang = startAng - fov / 2 + (fov * i) / N, r = game.castRay(ox, oy, ang, range), idx = (i + 1) * 3;
      positions[idx] = (ox + Math.cos(ang) * r) / T; positions[idx + 1] = y; positions[idx + 2] = (oy + Math.sin(ang) * r) / T;
      if (i > 0) indices.push(0, i, i + 1);
    }
    mesh.geometry.dispose();
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geo.setIndex(indices);
    mesh.geometry = geo;
  }

  updateCamera(game, dt) {
    const W = game.w, H = game.h, tx = game.toshi.x / T, tz = game.toshi.y / T;
    const stepDt = Math.max(0.016, Math.min(0.05, dt || 0.016));

    // 1. All-5-Levels 3D Scout-Bee & Vault Drop-In Intro Camera Swoop!
    if (this.intro.active) {
      this.intro.t += stepDt;
      const u = Math.min(1, this.intro.t / this.intro.dur);
      const e = easeQuint(u);

      const vx = this.vaultObjs[0] ? this.vaultObjs[0].x : W * 0.65;
      const vz = this.vaultObjs[0] ? this.vaultObjs[0].z : H * 0.5;
      const endTargetX = Math.max(3.2, Math.min(W - 3.2, tx));
      const endTargetZ = Math.max(2.2, Math.min(H - 2.2, tz));

      // Glide from high dramatic overview near the Green Vault down to Toshi at Start!
      const startPos = new THREE.Vector3((vx + W * 0.5) * 0.5, 16.5, (vz + H * 0.5) * 0.5 + 11.5);
      const endPos   = new THREE.Vector3(endTargetX, 9.8, endTargetZ + 8.4);
      const startTgt = new THREE.Vector3(vx, 0.4, vz);
      const endTgt   = new THREE.Vector3(endTargetX, 0.3, endTargetZ);

      this.camPos.lerpVectors(startPos, endPos, e);
      this.camTarget.lerpVectors(startTgt, endTgt, e);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      this.camInit = true;

      // Animate 3D Scout Bee swooping from high above the Green Vault down to Toshi!
      if (this.scoutBee) {
        this.scoutBee.group.visible = u < 0.96;
        const bx = vx + (tx - vx) * e + Math.sin(u * Math.PI * 2) * 1.1 * (1 - u);
        const bz = vz + (tz - vz) * e + Math.cos(u * Math.PI * 2) * 0.7 * (1 - u);
        const by = 5.2 * (1 - e) + 1.35 + Math.sin(u * Math.PI) * 1.8;
        this.scoutBee.group.position.set(bx, by, bz);
        this.scoutBee.group.rotation.y = Math.atan2(tx - vx, tz - vz);
        const flap = Math.sin(this.intro.t * 46) * 0.65;
        this.scoutBee.wingL.rotation.z = flap;
        this.scoutBee.wingR.rotation.z = -flap;
      }

      if (u >= 1) this.skipIntro();
      return;
    }

    // 2. Smooth 3D Victory Celebration Orbit when level is won!
    if (game.state === 'won') {
      this.winOrbitT += stepDt;
      const orbAng = Math.sin(this.winOrbitT * 0.9) * 0.45;
      const rad = 7.8;
      const desiredPos = new THREE.Vector3(tx + Math.sin(orbAng) * rad, 8.2, tz + Math.cos(orbAng) * rad);
      const desiredTgt = new THREE.Vector3(tx, 0.55, tz);
      const k = 1 - Math.exp(-stepDt * 3.5);
      this.camPos.lerp(desiredPos, k);
      this.camTarget.lerp(desiredTgt, k);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

    // 3. Normal silky gameplay camera with velocity look-ahead
    if (this.camInit) {
      const vx = (tx - this.lastToshiPos.x) / stepDt, vz = (tz - this.lastToshiPos.y) / stepDt;
      this.camLookAhead.lerp(new THREE.Vector3(Math.max(-1.0, Math.min(1.0, vx * 0.2)), 0, Math.max(-0.85, Math.min(0.85, vz * 0.2))), 1 - Math.exp(-stepDt * 4.5));
    } else this.camLookAhead.set(0, 0, 0);
    this.lastToshiPos.set(tx, tz);
    const k = this.camInit ? (1 - Math.exp(-stepDt * 6.5)) : 1;
    const targetX = Math.max(3.2, Math.min(W - 3.2, tx + this.camLookAhead.x));
    const targetZ = Math.max(2.2, Math.min(H - 2.2, tz + this.camLookAhead.z));
    this.camTarget.lerp(new THREE.Vector3(targetX, 0.3, targetZ), k);
    const diveLift = (1 - (this.diveReveal ?? 1)) * 3.8;
    this.camPos.lerp(new THREE.Vector3(targetX, 9.8 + diveLift, targetZ + 8.4 + diveLift * 0.55), k);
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

    // Celebratory 3D confetti burst when escaping!
    if (game.state === 'won' && !this.winBursted) {
      this.winBursted = true;
      this.spawnBurst(tx, tz, 28, true);
    }

    // 1. Animated-Fan Vents
    for (const v of this.ventObjs) {
      const dist = Math.hypot(v.x - tx, v.z - tz);
      v.rimMat.opacity = dist < 1.3 ? (0.55 + 0.3 * Math.sin(a * 6)) : 0.18;
      if (v.fan) v.fan.rotation.y = a * 4.2;
    }

    // 2. Green Vaults (spinning wheel + progress ring + loot burst + Start Extraction Pad)
    if (game.vaultBurst) {
      game.vaultBurst = false;
      for (const vo of this.vaultObjs) this.spawnBurst(vo.x, vo.z, 24, true);
    }
    const pct = Math.max(0, Math.min(1, (game.vaultProgress || 0) / (game.vaultTime || 1.85)));
    let showVaultLbl = false;
    for (const vo of this.vaultObjs) {
      vo.ring.scale.setScalar(1 + 0.12 * Math.sin(a * 4));
      vo.lootGroup.visible = !game.vaultLooted;
      vo.pt.intensity = game.vaultLooted ? 0.45 : 2.4;
      vo.lidPivot.rotation.x += ((game.vaultLooted ? -Math.PI * 0.62 : 0) - vo.lidPivot.rotation.x) * Math.min(1, stepDt * 8);
      if (vo.wheelGroup) vo.wheelGroup.rotation.y += stepDt * (pct > 0.01 && !game.vaultLooted ? 8.0 : 0.8);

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
      } else vo.progRing.visible = false;
    }
    if (!showVaultLbl) this.vaultLabelSprite.visible = false;

    if (this.startPad) {
      if (game.vaultLooted) {
        const pulse = 0.5 + 0.5 * Math.sin(a * 6);
        this.startPad.padMat.color.set('#18c97a'); this.startPad.padMat.opacity = 0.55 + 0.35 * pulse;
        this.startPad.pad.scale.setScalar(1.0 + 0.2 * pulse);
        this.startPad.beamMat.opacity = 0.16 + 0.12 * pulse;
        this.startPad.pt.intensity = 2.6 + 1.0 * pulse;
        this.startPad.lbl.visible = game.state !== 'won';
        this.startPad.lbl.position.y = 1.62 + Math.sin(a * 5) * 0.08;
      } else {
        this.startPad.padMat.color.set('#38bdf8'); this.startPad.padMat.opacity = 0.2;
        this.startPad.pad.scale.setScalar(1); this.startPad.beamMat.opacity = 0;
        this.startPad.pt.intensity = 0; this.startPad.lbl.visible = false;
      }
    }

    // 3. Shelf 3D Honey Jars
    for (const sj of this.shelfJars) {
      if (sj.shelf.full) {
        sj.jar.position.set(0, 0.90, 0); sj.jar.rotation.set(0, a * 0.6, 0); sj.puddle.visible = false;
      } else {
        const elapsed = Math.max(0, a - (sj.shelf.knockedAt != null ? sj.shelf.knockedAt : a - 1));
        const p = Math.min(1, elapsed / 0.38);
        sj.jar.position.set(0.45 * p, 0.90 * (1 - p * p) + 0.14 * p, 0.45 * p);
        sj.jar.rotation.set(p * Math.PI * 0.5, p * 2.2, p * Math.PI * 0.48);
        if (p >= 1) {
          sj.puddle.visible = true;
          if (!sj.bursted) { sj.bursted = true; this.spawnBurst(sj.shelf.tx + 0.95, sj.shelf.ty + 0.95, 10, false); }
        }
      }
    }

    // 4. Coins + 3D Sparkles
    for (const cm of this.coinMeshes) {
      if (cm.coin.taken && !cm.wasTaken) { cm.wasTaken = true; this.spawnBurst(cm.coin.x / T, cm.coin.y / T, 10, false); }
      cm.group.visible = !cm.coin.taken;
      if (!cm.coin.taken) {
        cm.group.position.y = 0.40 + Math.sin(a * 3.5 + cm.coin.phase) * 0.085;
        cm.mesh.rotation.z = a * 2.4 + cm.coin.phase;
        cm.halo.scale.setScalar(0.92 + 0.15 * Math.sin(a * 4 + cm.coin.phase));
      }
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i]; sp.life += stepDt;
      if (sp.life >= sp.maxLife) { this.levelRoot.remove(sp.mesh); sp.mesh.geometry.dispose(); sp.mesh.material.dispose(); this.sparkles.splice(i, 1); continue; }
      sp.vy -= 7.5 * stepDt; sp.mesh.position.x += sp.vx * stepDt; sp.mesh.position.y = Math.max(0.05, sp.mesh.position.y + sp.vy * stepDt); sp.mesh.position.z += sp.vz * stepDt;
      sp.mesh.rotation.x += 9 * stepDt; sp.mesh.rotation.y += 7 * stepDt; sp.mesh.scale.setScalar(Math.max(0.01, 1 - sp.life / sp.maxLife));
    }

    // 5. 3D Decor Props (jar pickup, bush rustle, hive break)
    for (const po of this.propObjs) {
      if (!po.prop) continue;
      if (po.kind === 'jar') po.mesh.visible = !po.prop.used;
      else if (po.kind === 'hive' && po.prop.used) { po.mesh.rotation.z = 0.72; po.mesh.position.y = 0.12; }
      else if (po.kind === 'bush' && po.prop.rustle > 0) po.mesh.rotation.z = Math.sin(a * 35) * 0.16 * po.prop.rustle;
      else if (po.kind === 'bush') po.mesh.rotation.z = 0;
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

    // 8. Upgraded 3D Bear Guards + Volumetric Flashlight Beam + Shadow SpotLights
    for (const go of this.dogObjs) {
      const d = go.dog, b = go.bear, gx = d.x / T, gz = d.y / T;
      go.group.position.set(gx, 0, gz);
      go.yaw = lerpAngle(go.yaw, Math.atan2(Math.cos(d.angle), Math.sin(d.angle)), Math.min(1, stepDt * 12));
      b.bodyRoot.rotation.y = go.yaw;

      const walkAmp = (d.moving && d.stun <= 0) ? 0.55 : 0, cyc = a * (d.state === 'panic' ? 16 : 9);
      b.legL.rotation.x = Math.sin(cyc) * walkAmp; b.legR.rotation.x = -Math.sin(cyc) * walkAmp;
      b.armL.rotation.x = -Math.sin(cyc) * walkAmp * 0.7;
      b.bodyRoot.position.y = Math.abs(Math.sin(cyc)) * (walkAmp ? 0.05 : 0);

      const activeLight = d.stun <= 0 && !d.distracted;
      go.spot.visible = activeLight; go.coneMesh.visible = activeLight; go.ringMesh.visible = activeLight; go.lens.visible = activeLight; go.motes.visible = activeLight;
      b.volBeam.visible = activeLight;
      if (activeLight) {
        const won = game.state === 'won';
        let hex = '#ffd62e';
        if (!won && (d.state === 'investigate' || d.state === 'search')) hex = '#fb8308';
        if (!won && d.suspicion > 0) hex = '#ff2d45';
        b.volBeamMat.color.set(hex);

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

    // 9. Upgraded 3D Articulated Toshi Hero (with drop-in during intro & victory hop on win!)
    const t = game.toshi, to = this.toshiObj, m = to.model;
    const dropY = this.intro.active ? Math.max(0, (1 - easeQuint(Math.min(1, this.intro.t / (this.intro.dur * 0.78)))) * 3.8) : 0;
    to.group.position.set(tx, dropY, tz);
    const mdx = t.x - to.prevX, mdy = t.y - to.prevY;
    if (Math.hypot(mdx, mdy) > 0.25) t.facingAngle = Math.atan2(mdx, mdy);
    to.prevX = t.x; to.prevY = t.y;
    to.yaw = lerpAngle(to.yaw, t.facingAngle || 0, Math.min(1, stepDt * 16));
    m.bodyRoot.rotation.y = to.yaw;

    const hideInBush = t.hidden && t.hideKind === 'bush';
    const graceBlink = t.grace > 0 && Math.floor(a * 16) % 2 === 0;
    const showModel = !hideInBush && !t.inVent && !t.hidden && !graceBlink;
    m.bodyRoot.visible = showModel; to.shadow.visible = showModel && dropY < 0.2;
    to.eyes.visible = (t.inVent || (t.hidden && t.hideKind !== 'bush')) && !graceBlink;
    to.carryJar.visible = !!(game.carrying && !t.hidden);

    if (showModel) {
      const cyc = a * 13;
      if (game.state === 'won') {
        m.bodyRoot.position.y = Math.abs(Math.sin(a * 8)) * 0.26;
        m.armL.rotation.x = -Math.PI * 0.75; m.armR.rotation.x = -Math.PI * 0.75;
        m.legL.rotation.x = 0; m.legR.rotation.x = 0;
      } else if (t.moving) {
        m.legL.rotation.x = Math.sin(cyc) * 0.72; m.legR.rotation.x = -Math.sin(cyc) * 0.72;
        if (game.carrying) { m.armL.rotation.x = -Math.PI * 0.85; m.armR.rotation.x = -Math.PI * 0.85; }
        else { m.armL.rotation.x = -Math.sin(cyc) * 0.65; m.armR.rotation.x = Math.sin(cyc) * 0.65; }
        m.bodyRoot.position.y = Math.abs(Math.sin(cyc)) * 0.065; m.bodyRoot.rotation.x = 0.14;
      } else {
        m.legL.rotation.x *= 0.8; m.legR.rotation.x *= 0.8;
        if (game.carrying) { m.armL.rotation.x = -Math.PI * 0.85; m.armR.rotation.x = -Math.PI * 0.85; }
        else { m.armL.rotation.x *= 0.8; m.armR.rotation.x *= 0.8; }
        m.bodyRoot.position.y = Math.sin(a * 3.2) * 0.02; m.bodyRoot.rotation.x *= 0.82;
      }
      m.tailPivot.rotation.y = Math.sin(a * (t.moving ? 9 : 4)) * 0.44;
      m.head.rotation.z = Math.sin(a * 2.4) * 0.04;
      if (m.glbRig) m.glbRig.update(a, t.moving, !!game.carrying, game.state === 'won', !!t.moving && !t.running);   // Shift / light stick = sneak
    }

    // 10. Prompts, Hide Highlight & Throw Arc
    if (game.canHide && !t.hidden && !this.intro.active) {
      this.hideRing.visible = true; this.hideRing.position.set(Math.floor(t.x / T) + 0.5, 0.06, Math.floor(t.y / T) + 0.5);
      this.hideRing.material.opacity = 0.5 + 0.4 * Math.sin(a * 6);
    } else this.hideRing.visible = false;

    const tm = TCB.Input && TCB.Input.touchMode;
    let wantPrompt = '', px = tx, pz = tz, py = 1.65;
    if (!this.intro.active && game.carrying && !t.hidden) {
      const tg = game.throwTarget();
      this.aimRing.visible = true; this.aimRing.position.set(tg.x / T, 0.07, tg.y / T);
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        pts.push(new THREE.Vector3((t.x + (tg.x - t.x) * u) / T, 0.65 + Math.sin(u * Math.PI) * 1.15 - u * 0.55, (t.y + (tg.y - t.y) * u) / T));
      }
      this.aimArc.geometry.dispose(); this.aimArc.geometry = new THREE.BufferGeometry().setFromPoints(pts); this.aimArc.visible = true;
      wantPrompt = tm ? 'THROW HONEY' : 'E: THROW HONEY'; py = 1.95;
    } else {
      this.aimRing.visible = false; this.aimArc.visible = false;
      if (!this.intro.active && game.nearShelf && !t.hidden) { wantPrompt = tm ? 'KNOCK HONEY' : 'E: KNOCK HONEY'; px = game.nearShelf.x / T; pz = game.nearShelf.y / T; py = 1.65; }
      else if (!this.intro.active && game.nearProp && !t.hidden) { wantPrompt = tm ? 'GRAB' : 'E: GRAB'; px = game.nearProp.x / T; pz = game.nearProp.y / T; py = 1.35; }
      else if (!this.intro.active && game.canHide && !t.hidden) { wantPrompt = tm ? 'HIDE' : 'SPACE: HIDE'; py = 1.65; }
    }
    if (wantPrompt && game.state === 'play') {
      if (wantPrompt !== this.promptText) {
        this.promptText = wantPrompt;
        this.promptSprite.material.map = this.getTextTex(wantPrompt, '#ffcf3a', 'rgba(12,18,38,0.92)', '#ffcf3a', 26);
        this.promptSprite.material.needsUpdate = true;
      }
      this.promptSprite.visible = true; this.promptSprite.position.set(px, py + Math.sin(a * 5) * 0.06, pz);
    } else this.promptSprite.visible = false;

    // 11. Dynamic Effects
    while (this.fxGroup.children.length) {
      const ch = this.fxGroup.children[0]; this.fxGroup.remove(ch);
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
        fj.rotation.set(p * 8, p * 5, 0); this.fxGroup.add(fj);
      } else if (e.type === 'text' && e.text) {
        const tex = this.getTextTex(e.text, e.color || '#ffcf3a', null, null, e.big ? 36 : 28);
        const sm = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 1 - p * p, depthTest: false }); sm._sharedTex = true;
        const sp = new THREE.Sprite(sm); sp.scale.set(e.big ? 3.2 : 2.5, e.big ? 0.5 : 0.38, 1);
        sp.position.set(e.x / T, 1.45 + p * 0.85, e.y / T); this.fxGroup.add(sp);
      }
    }

    if (this.alarmEl) {
      if (game.state === 'caught') this.alarmEl.style.opacity = String(0.65 * Math.min(1, (1.3 - game.stateTimer) * 3));
      else if (game.alarmT > 0) this.alarmEl.style.opacity = String(0.32 + 0.28 * Math.sin(a * 8));
      else this.alarmEl.style.opacity = '0';
    }

    this.updateCamera(game, dt);
    this.composer.render();
  }
}
