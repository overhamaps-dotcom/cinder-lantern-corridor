import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as BufferGeometryUtils from "three/addons/utils/BufferGeometryUtils.js";
import { AudioEngine } from "./audio.js";

// ------------------------------------------------------------------ utils
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

// ------------------------------------------------------------------ meta progression
const META_KEY = "jindeng_meta_v1";
const meta = Object.assign({ runs: 0, bestDepth: 0, totalKills: 0, wins: 0, souls: 0, unlocks: [], muted: false }, (() => { try { return JSON.parse(localStorage.getItem(META_KEY) || "{}"); } catch (e) { return {}; } })());
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {} }

// ------------------------------------------------------------------ content
const WEAPONS = {
  dagger: { id: "dagger", name: "仪式短刃", model: "weapon_ritual_dagger", dmg: 16, range: 2.5, arc: 1.25, cd: 0.34, knock: 0.6, desc: "迅捷的短刃，出手极快，可连续追击。" },
  bellstaff: { id: "bellstaff", name: "镇魂铃杖", model: "weapon_bell_staff", dmg: 22, range: 3.3, arc: 2.5, cd: 0.62, knock: 1.2, stun: 0.7, desc: "横扫大范围，铃声震慑妖物使其僵直。" },
  chain: { id: "chain", name: "锁魂链钩", model: "weapon_chain_hook", dmg: 20, range: 5.0, arc: 0.55, cd: 0.55, knock: 0.2, pull: true, desc: "远距离钩击，将敌人拖拽到灯前。" },
  censer: { id: "censer", name: "焚香香炉", model: "weapon_censer", dmg: 13, range: 3.8, arc: 1.0, cd: 0.5, knock: 0.4, burn: 4, desc: "喷吐香火，点燃敌人并灼烧畏光者。" },
};
const WEAPON_UNLOCK = { dagger: null, bellstaff: null, chain: { souls: 40 }, censer: { depth: 2 } };

const RELICS = [
  { id: "candle", name: "残烛", desc: "提灯光照范围 +35%。", apply: (p) => { p.mods.lightRadius *= 1.35; } },
  { id: "bloodpact", name: "血契", curse: true, desc: "伤害 +45%，最大生命 -20。", apply: (p) => { p.mods.dmg *= 1.45; p.maxHp -= 20; p.hp = Math.min(p.hp, p.maxHp); } },
  { id: "silentbell", name: "静默铃", desc: "熄灯时暴击率 +35%，暴击伤害 +50%。", apply: (p) => { p.mods.darkCrit += 0.35; p.mods.critMult += 0.5; } },
  { id: "emberheart", name: "灰烬心", desc: "点燃火盆时回复 25 生命并清空半格理智。", apply: (p) => { p.mods.brazierHeal += 25; } },
  { id: "bonewhistle", name: "骨哨", desc: "闪避冷却 -35%，闪避后下一次攻击必定暴击。", apply: (p) => { p.mods.dashCd *= 0.65; p.mods.dashCrit = true; } },
  { id: "coppercent", name: "铜钱串", desc: "打碎陶瓮与开启宝箱获得的魂火翻倍。", apply: (p) => { p.mods.loot *= 2; } },
  { id: "nighteye", name: "夜眼", desc: "熄灯时移动速度 +25%，理智流失减半。", apply: (p) => { p.mods.darkSpeed *= 1.25; p.mods.darkDrain *= 0.5; } },
  { id: "soulchain", name: "锁魂链环", desc: "锁链钩伤害 +60%；其他武器命中时拉近敌人。", apply: (p) => { p.mods.chainBonus = true; } },
  { id: "incense", name: "香灰囊", desc: "攻击附带灼烧；焚香香炉灼烧翻倍。", apply: (p) => { p.mods.burn += 3; } },
  { id: "martyr", name: "殉道印", curse: true, desc: "理智越低伤害越高（最多 +80%），理智上限 -15。", apply: (p) => { p.mods.martyr = true; p.maxSan -= 15; } },
  { id: "lamplighter", name: "守灯人誓", desc: "提灯亮起时伤害 +30%，并灼烧畏光的潜伏者。", apply: (p) => { p.mods.lightDmg *= 1.3; } },
  { id: "rotflesh", name: "腐肉", curse: true, desc: "击杀回复 4 生命，但理智持续流失。", apply: (p) => { p.mods.lifesteal += 4; p.mods.passiveDrain += 0.6; } },
  { id: "echobell", name: "回声铃", desc: "击杀时释放铃波，对周围敌人造成 18 伤害。", apply: (p) => { p.mods.echo += 18; } },
  { id: "abyssstep", name: "深渊阶", desc: "每次深入回廊，获得 20 魂火并回复全部生命。", apply: (p) => { p.mods.abyss = true; } },
  { id: "ironskin", name: "铁皮符", desc: "受到的伤害 -25%。", apply: (p) => { p.mods.armor *= 0.75; } },
  { id: "twinflame", name: "双子焰", desc: "攻击有 25% 几率追加一次焰击。", apply: (p) => { p.mods.twin += 0.25; } },
];

const ROOM_NAMES = { sanctuary: "庇护所", combat: "回廊厅", altar: "血祭坛", reliquary: "藏珍阁", vault: "诅咒宝库", boss: "司铃圣殿", secret: "秘龛", treasure: "遗物室" };

// ------------------------------------------------------------------ renderer
const canvas = $("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040305);
scene.fog = new THREE.FogExp2(0x060509, 0.048);
const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 140);
scene.add(camera);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => setTimeout(resize, 200));
resize();

// ------------------------------------------------------------------ assets
const loader = new GLTFLoader();
const models = {};
const MODEL_LIST = ["player_ritualist", "weapon_ritual_dagger", "weapon_bell_staff", "weapon_chain_hook", "weapon_censer",
  "enemy_stalker", "enemy_crawler", "enemy_bell_wraith", "boss_bell_matriarch",
  "prop_pillar", "prop_archway", "prop_altar", "prop_brazier", "prop_cursed_chest", "prop_chest", "prop_broken_statue",
  "prop_relic_pedestal", "prop_floor_tiles", "prop_debris", "prop_urn", "prop_wall", "prop_iron_gate", "prop_stairs", "prop_candles"];
async function loadModels() {
  let done = 0;
  await Promise.all(MODEL_LIST.map(async (n) => {
    const g = await loader.loadAsync("./assets/models/" + n + ".glb");
    g.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) { if (m.transparent) { m.depthWrite = false; } m.envMapIntensity = 0.4; }
      }
    });
    models[n] = g.scene;
    done++;
    $("loading-text").textContent = "正在点燃回廊… " + Math.round((done / MODEL_LIST.length) * 100) + "%";
  }));
}
function spawn(name, shadows = true) {
  const c = models[name].clone(true);
  if (!shadows) c.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return c;
}

// ------------------------------------------------------------------ world containers
const worldGroup = new THREE.Group(); scene.add(worldGroup);
const actorGroup = new THREE.Group(); scene.add(actorGroup);
const fxGroup = new THREE.Group(); scene.add(fxGroup);

// lights
const hemi = new THREE.HemisphereLight(0x4a5480, 0x1a0e0a, 0.55); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x6a78a8, 0.35); moon.position.set(-8, 18, 6); scene.add(moon);
const lanternLight = new THREE.SpotLight(0xffb060, 0, 26, Math.PI / 4.2, 0.55, 1.3);
lanternLight.castShadow = true; lanternLight.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
lanternLight.shadow.bias = -0.002; lanternLight.shadow.camera.near = 0.3; lanternLight.shadow.camera.far = 30;
scene.add(lanternLight); scene.add(lanternLight.target);
const lanternFill = new THREE.PointLight(0xff9a48, 0, 9, 1.6); scene.add(lanternFill);
const playerGlow = new THREE.PointLight(0xff8030, 0.0, 4, 2); scene.add(playerGlow);

// ash particles
const ASH_N = isTouch ? 700 : 1400;
const ashGeo = new THREE.BufferGeometry();
const ashPos = new Float32Array(ASH_N * 3);
const ashSeed = new Float32Array(ASH_N);
for (let i = 0; i < ASH_N; i++) { ashPos[i * 3] = rand(-20, 20); ashPos[i * 3 + 1] = rand(0, 9); ashPos[i * 3 + 2] = rand(-20, 20); ashSeed[i] = rand(TAU()); }
function TAU() { return Math.PI * 2; }
ashGeo.setAttribute("position", new THREE.BufferAttribute(ashPos, 3));
const ashMat = new THREE.PointsMaterial({ color: 0xd8c8b0, size: 0.055, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
const ash = new THREE.Points(ashGeo, ashMat); scene.add(ash);

// ------------------------------------------------------------------ layout generation
const ROOM_W = 20, ROOM_D = 20, PITCH = 30, WALL_H = 4.4, DOOR = 4.4;
let rng = Math.random;

function genFloor(depth) {
  // 3x3 grid with some rooms removed, always connected. Start at (1,2) bottom middle, boss far.
  const cells = [];
  for (let gx = 0; gx < 3; gx++) for (let gz = 0; gz < 3; gz++) cells.push({ gx, gz });
  const start = { gx: 1, gz: 2 };
  let removed = new Set();
  // remove 1-2 rooms that are not start, keeping connectivity
  const removable = cells.filter((c) => !(c.gx === start.gx && c.gz === start.gz));
  const nRemove = depth >= 2 ? 1 : (rng() < 0.6 ? 1 : 2);
  let tries = 0;
  while (removed.size < nRemove && tries++ < 40) {
    const c = pick(removable); const key = c.gx + "," + c.gz;
    if (removed.has(key)) continue;
    removed.add(key);
    if (!connected(cells.filter((k) => !removed.has(k.gx + "," + k.gz)), start)) removed.delete(key);
  }
  const rooms = cells.filter((c) => !removed.has(c.gx + "," + c.gz)).map((c, i) => ({
    id: i, gx: c.gx, gz: c.gz, cx: (c.gx - 1) * PITCH, cz: (c.gz - 1) * PITCH, type: "combat", doors: {}, visited: false, cleared: false, enemies: [],
  }));
  const at = (gx, gz) => rooms.find((r) => r.gx === gx && r.gz === gz);
  const startRoom = at(start.gx, start.gz); startRoom.type = "sanctuary";
  // boss: farthest by graph distance
  const distMap = graphDist(rooms, startRoom, at);
  let boss = null, bd = -1;
  for (const r of rooms) { if (r === startRoom) continue; const d = distMap.get(r); if (d > bd || (d === bd && rng() < 0.5)) { bd = d; boss = r; } }
  boss.type = "boss";
  const rest = rooms.filter((r) => r !== startRoom && r !== boss);
  // shuffle
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const types = ["altar", "reliquary", "vault", "secret"];
  rest.forEach((r, i) => { r.type = i < types.length ? types[i] : (rng() < 0.5 ? "treasure" : "combat"); });
  // neighbours
  for (const r of rooms) {
    r.n = { n: at(r.gx, r.gz - 1), s: at(r.gx, r.gz + 1), w: at(r.gx - 1, r.gz), e: at(r.gx + 1, r.gz) };
  }
  return { rooms, startRoom, boss, at };
}
function neighborsOf(r, list, at) {
  return [at(r.gx, r.gz - 1), at(r.gx, r.gz + 1), at(r.gx - 1, r.gz), at(r.gx + 1, r.gz)].filter((x) => x && list.includes(x));
}
function connected(list, start) {
  const s0 = list.find((c) => c.gx === start.gx && c.gz === start.gz); if (!s0) return false;
  const at = (gx, gz) => list.find((r) => r.gx === gx && r.gz === gz);
  const seen = new Set([s0]); const q = [s0];
  while (q.length) { const c = q.pop(); for (const n of neighborsOf(c, list, at)) if (!seen.has(n)) { seen.add(n); q.push(n); } }
  return seen.size === list.length;
}
function graphDist(rooms, start, at) {
  const m = new Map([[start, 0]]); const q = [start];
  while (q.length) { const c = q.shift(); for (const n of neighborsOf(c, rooms, at)) if (!m.has(n)) { m.set(n, m.get(c) + 1); q.push(n); } }
  return m;
}

// ------------------------------------------------------------------ collision
let colliders = []; // {x,z,r}
let walkRects = []; // {x0,x1,z0,z1}
function inWalkable(x, z, rad) {
  for (const r of walkRects) if (x > r.x0 + rad && x < r.x1 - rad && z > r.z0 + rad && z < r.z1 - rad) return true;
  return false;
}
function blockedByCollider(x, z, rad) {
  for (const c of colliders) if (dist2(x, z, c.x, c.z) < c.r + rad) return true;
  return false;
}
function canStand(x, z, rad) { return inWalkable(x, z, rad) && !blockedByCollider(x, z, rad); }
function moveEntity(e, dx, dz, rad) {
  const nx = e.x + dx, nz = e.z + dz;
  if (canStand(nx, nz, rad)) { e.x = nx; e.z = nz; return true; }
  let moved = false;
  if (canStand(nx, e.z, rad)) { e.x = nx; moved = true; }
  if (canStand(e.x, nz, rad)) { e.z = nz; moved = true; }
  return moved;
}

// ------------------------------------------------------------------ floor building
let floor = null;
let braziers = [], interactables = [], flames = [];
let wallInstances = [];

function clearWorld() {
  for (const g of [worldGroup, actorGroup, fxGroup]) { while (g.children.length) { const c = g.children[g.children.length - 1]; g.remove(c); c.traverse?.((o) => { if (o.isMesh && o.userData.fx) { o.geometry.dispose(); } }); } }
  colliders = []; walkRects = []; braziers = []; interactables = []; flames = []; enemies.length = 0; projectiles.length = 0; particles.length = 0;
}

function addProp(name, x, z, ry = 0, scale = 1, collide = 0, y = 0) {
  const o = spawn(name);
  o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(scale);
  worldGroup.add(o);
  if (collide > 0) colliders.push({ x, z, r: collide });
  o.userData.static = true;
  return o;
}

function buildFloor(depth) {
  clearWorld();
  floor = genFloor(depth);
  const rooms = floor.rooms;
  const hw = ROOM_W / 2, hd = ROOM_D / 2;
  // walkable rects
  for (const r of rooms) {
    walkRects.push({ x0: r.cx - hw, x1: r.cx + hw, z0: r.cz - hd, z1: r.cz + hd });
    const n = r.n;
    if (n.e) walkRects.push({ x0: r.cx + hw - 1.5, x1: n.e.cx - hw + 1.5, z0: r.cz - DOOR / 2, z1: r.cz + DOOR / 2 });
    if (n.s) walkRects.push({ x0: r.cx - DOOR / 2, x1: r.cx + DOOR / 2, z0: r.cz + hd - 1.5, z1: n.s.cz - hd + 1.5 });
  }
  // ground plane (dark base under everything)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.13; ground.receiveShadow = true; worldGroup.add(ground);

  // floor tiles instanced
  const tileProto = models["prop_floor_tiles"];
  const tileMeshes = [];
  tileProto.updateMatrixWorld(true);
  tileProto.traverse((o) => { if (o.isMesh) tileMeshes.push(o); });
  const tilePos = [];
  for (const r of rooms) {
    for (let ix = 0; ix < 5; ix++) for (let iz = 0; iz < 5; iz++) tilePos.push([r.cx - 8 + ix * 4, r.cz - 8 + iz * 4, 0]);
    if (r.n.e) for (let k = 0; k < 3; k++) tilePos.push([r.cx + hw + 1 + k * 3.2, r.cz, 0]);
    if (r.n.s) for (let k = 0; k < 3; k++) tilePos.push([r.cx, r.cz + hd + 1 + k * 3.2, 0]);
  }
  const dummy = new THREE.Object3D();
  for (const tm of tileMeshes) {
    const inst = new THREE.InstancedMesh(tm.geometry, tm.material, tilePos.length);
    inst.receiveShadow = true; inst.castShadow = false;
    tilePos.forEach((p, i) => {
      dummy.position.set(p[0], 0, p[1]); dummy.rotation.set(0, (Math.floor(rng() * 4) * Math.PI) / 2, 0); dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      const m = new THREE.Matrix4().multiplyMatrices(dummy.matrix, tm.matrixWorld);
      inst.setMatrixAt(i, m);
    });
    worldGroup.add(inst);
  }

  // walls: collect segments
  const segs = []; // {x,z,len,axis} axis 'x' means wall runs along x
  const addWallRun = (x0, x1, z, axis) => {
    const len = x1 - x0; if (len <= 0.05) return;
    const count = Math.max(1, Math.round(len / 4));
    const step = len / count;
    for (let i = 0; i < count; i++) segs.push({ x: axis === "x" ? x0 + step * (i + 0.5) : x0, z: axis === "x" ? z : x0 + step * (i + 0.5), axis, scale: step / 4 });
  };
  for (const r of rooms) {
    const x0 = r.cx - hw, x1 = r.cx + hw, z0 = r.cz - hd, z1 = r.cz + hd;
    // north (z0) & south (z1) run along x
    for (const [side, z] of [["n", z0], ["s", z1]]) {
      if (r.n[side]) { addWallRun(x0, r.cx - DOOR / 2, z, "x"); addWallRun(r.cx + DOOR / 2, x1, z, "x"); }
      else addWallRun(x0, x1, z, "x");
    }
    for (const [side, x] of [["w", x0], ["e", x1]]) {
      if (r.n[side]) { addWallRun(z0, r.cz - DOOR / 2, x, "z"); addWallRun(r.cz + DOOR / 2, z1, x, "z"); }
      else addWallRun(z0, z1, x, "z");
    }
    // corridor walls
    if (r.n.e) {
      const cx0 = x1, cx1 = r.n.e.cx - hw;
      segs.push({ x: (cx0 + cx1) / 2, z: r.cz - DOOR / 2, axis: "x", scale: (cx1 - cx0) / 4 });
      segs.push({ x: (cx0 + cx1) / 2, z: r.cz + DOOR / 2, axis: "x", scale: (cx1 - cx0) / 4 });
    }
    if (r.n.s) {
      const cz0 = z1, cz1 = r.n.s.cz - hd;
      segs.push({ x: r.cx - DOOR / 2, z: (cz0 + cz1) / 2, axis: "z", scale: (cz1 - cz0) / 4 });
      segs.push({ x: r.cx + DOOR / 2, z: (cz0 + cz1) / 2, axis: "z", scale: (cz1 - cz0) / 4 });
    }
  }
  const wallMeshes = [];
  models["prop_wall"].updateMatrixWorld(true);
  models["prop_wall"].traverse((o) => { if (o.isMesh) wallMeshes.push(o); });
  for (const wm of wallMeshes) {
    const inst = new THREE.InstancedMesh(wm.geometry, wm.material, segs.length);
    inst.castShadow = true; inst.receiveShadow = true;
    segs.forEach((s, i) => {
      dummy.position.set(s.x, 0, s.z); dummy.rotation.set(0, s.axis === "x" ? 0 : Math.PI / 2, 0); dummy.scale.set(s.scale, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(dummy.matrix, wm.matrixWorld));
    });
    worldGroup.add(inst);
  }

  // gothic stone ceiling + crossbeams (static, merged by mergeStaticWorld)
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x141115, roughness: 0.94, metalness: 0.08 });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x1d1613, roughness: 0.9, metalness: 0.12 });
  const addCeil = (x, z, w, d) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat);
    m.rotation.x = Math.PI / 2; m.position.set(x, WALL_H - 0.04, z);
    m.receiveShadow = true; m.castShadow = false; m.userData.static = true;
    worldGroup.add(m);
  };
  const addBeam = (x, z, w, h, d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), beamMat);
    m.position.set(x, WALL_H - h / 2 - 0.04, z);
    m.receiveShadow = true; m.castShadow = false; m.userData.static = true;
    worldGroup.add(m);
  };
  for (const r of rooms) {
    addCeil(r.cx, r.cz, ROOM_W + 0.8, ROOM_D + 0.8);
    for (const dz of [-5.5, 0, 5.5]) addBeam(r.cx, r.cz + dz, ROOM_W + 0.2, 0.34, 0.42);
    if (r.n.e) {
      const cx = (r.cx + hw + r.n.e.cx - hw) / 2;
      const cw = (r.n.e.cx - hw) - (r.cx + hw) + 1.2;
      addCeil(cx, r.cz, cw, DOOR + 0.8);
      addBeam(cx, r.cz, 0.36, 0.3, DOOR + 0.2);
    }
    if (r.n.s) {
      const cz = (r.cz + hd + r.n.s.cz - hd) / 2;
      const cd = (r.n.s.cz - hd) - (r.cz + hd) + 1.2;
      addCeil(r.cx, cz, DOOR + 0.8, cd);
      addBeam(r.cx, cz, DOOR + 0.2, 0.3, 0.36);
    }
  }

  // room contents
  for (const r of rooms) decorateRoom(r, depth);
  mergeStaticWorld();
}

const spinProps = [];
function mergeStaticWorld() {
  worldGroup.updateMatrixWorld(true);
  spinProps.length = 0;
  const groups = new Map();
  const remove = [];
  worldGroup.traverse((o) => { if (o.userData.spin) spinProps.push(o); });
  const roots = [];
  worldGroup.traverse((o) => { if (o.userData.static) roots.push(o); });
  for (const root of roots) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      let g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.index) { const n = g.attributes.position.count; const idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      // multi-material meshes: merge whole with first material (rare)
      const m = mats[0];
      const key = m.uuid + (o.castShadow ? "_s" : "");
      if (!groups.has(key)) groups.set(key, { mat: m, geos: [], shadow: o.castShadow });
      groups.get(key).geos.push(g);
    });
    remove.push(root);
  }
  for (const r of remove) worldGroup.remove(r);
  for (const { mat, geos, shadow } of groups.values()) {
    const merged = BufferGeometryUtils.mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    worldGroup.add(mesh);
  }
}

function addBrazier(x, z, lit) {
  const o = addProp("prop_brazier", x, z, rand(TAU()), 1, 0.6);
  const light = new THREE.PointLight(0xff7a2a, 0, 13, 1.7);
  light.position.set(x, 1.8, z);
  worldGroup.add(light);
  o.userData.static = false;
  const b = { x, z, lit, obj: o, light, phase: rand(TAU()), kind: "brazier" };
  o.traverse((m) => { if (m.isMesh && m.material && m.material.name === "brazier_ember") { m.material = m.material.clone(); b.ember = m.material; } });
  braziers.push(b);
  if (!lit) interactables.push(b);
  setBrazierLit(b, lit);
  return b;
}
function setBrazierLit(b, lit) {
  b.lit = lit;
  if (b.ember) b.ember.emissiveIntensity = lit ? 9 : 0.0;
  b.light.intensity = lit ? 45 : 0;
  if (lit) { const i = interactables.indexOf(b); if (i >= 0) interactables.splice(i, 1); }
}

function addFlameProp(name, x, z, ry = 0, scale = 1) {
  const o = addProp(name, x, z, ry, scale);
  flames.push({ obj: o, phase: rand(TAU()) });
  return o;
}

function decorateRoom(r, depth) {
  const { cx, cz } = r;
  const hw = ROOM_W / 2;
  // corner pillars
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    // skip pillar if near door? corners are fine
    addProp("prop_pillar", cx + sx * (hw - 2.2), cz + sz * (hw - 2.2), rand(TAU()), 0.9, 0.65);
  }
  // archways at doors
  for (const side of ["n", "s", "e", "w"]) {
    if (!r.n[side]) continue;
    if (side === "e" || side === "s") {
      const ax = side === "e" ? cx + hw : cx, az = side === "s" ? cz + hw : cz;
      addProp("prop_archway", ax, az, side === "e" ? Math.PI / 2 : 0, 1.0, 0);
    }
  }
  // debris scatter
  const nd = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < nd; i++) addProp("prop_debris", cx + rand(-7, 7), cz + rand(-7, 7), rand(TAU()), rand(0.7, 1.2));

  const addUrns = (n) => { for (let i = 0; i < n; i++) { const u = addProp("prop_urn", cx + rand(-7.5, 7.5), cz + rand(-7.5, 7.5), rand(TAU()), rand(0.9, 1.1), 0.45); u.userData.static = false; const it = { kind: "urn", x: u.position.x, z: u.position.z, obj: u }; interactables.push(it); u.userData.it = it; } };

  if (r.type === "sanctuary") {
    addBrazier(cx - 3.5, cz + 2.5, true);
    addBrazier(cx + 3.5, cz + 2.5, true);
    addFlameProp("prop_candles", cx, cz - 3, 0, 1.2);
    const st = addProp("prop_stairs", cx, cz + hw - 1.2, Math.PI, 1.0);
    r.stairs = st;
    addProp("prop_broken_statue", cx - 6.5, cz - 5, 0.6, 1);
    // weapon pedestals: offer alternative weapons
    const choices = Object.keys(WEAPONS).filter((w) => w !== player.weapon);
    choices.slice(0, 2).forEach((w, i) => {
      const px = cx + (i === 0 ? -4.5 : 4.5), pz = cz - 5.5;
      addProp("prop_relic_pedestal", px, pz, 0, 0.9, 0.6);
      const wm = spawn(WEAPONS[w].model); wm.userData.spin = true; wm.position.set(px, 1.7, pz); wm.rotation.z = Math.PI / 2; wm.scale.setScalar(1.3); worldGroup.add(wm);
      interactables.push({ kind: "weapon", weapon: w, x: px, z: pz, obj: wm });
    });
    r.visited = true;
  } else if (r.type === "altar") {
    addProp("prop_altar", cx, cz - 1, 0, 1.1, 1.6);
    addFlameProp("prop_candles", cx - 3, cz + 1.5, 0, 1);
    addFlameProp("prop_candles", cx + 3, cz + 1.5, 0, 1);
    interactables.push({ kind: "altar", x: cx, z: cz + 1.2, used: false });
    addBrazier(cx - 6.5, cz + 5.5, false);
    addUrns(2);
    spawnEnemiesFor(r, depth, 2);
  } else if (r.type === "reliquary") {
    addProp("prop_relic_pedestal", cx, cz, 0, 1.1, 0.7);
    interactables.push({ kind: "relic", x: cx, z: cz + 1.2, used: false });
    addProp("prop_broken_statue", cx - 5.5, cz - 4.5, 0.4, 1);
    addProp("prop_broken_statue", cx + 5.5, cz - 4.5, -0.4, 1);
    addBrazier(cx, cz + 6, false);
    addUrns(2);
    spawnEnemiesFor(r, depth, 3);
  } else if (r.type === "vault") {
    const c = addProp("prop_cursed_chest", cx, cz - 1, 0, 1.3, 1.0);
    interactables.push({ kind: "cursed", x: cx, z: cz + 0.8, used: false, obj: c });
    addProp("prop_iron_gate", cx - 5, cz - 6, 0, 1);
    addProp("prop_iron_gate", cx + 5, cz - 6, 0, 1);
    addUrns(3);
    spawnEnemiesFor(r, depth, 3);
  } else if (r.type === "secret") {
    addProp("prop_chest", cx, cz - 1, 0, 1.2, 0.9);
    interactables.push({ kind: "chest", x: cx, z: cz + 0.6, used: false });
    addFlameProp("prop_candles", cx + 2.5, cz - 1, 0, 1.3);
    addProp("prop_broken_statue", cx - 4, cz - 4, 1.2, 1.1);
    addUrns(2);
    spawnEnemiesFor(r, depth, 1);
  } else if (r.type === "treasure") {
    addProp("prop_chest", cx + 2, cz - 1, 0.3, 1.2, 0.9);
    interactables.push({ kind: "chest", x: cx + 2, z: cz + 0.6, used: false });
    addBrazier(cx - 4, cz + 3, false);
    addUrns(3);
    spawnEnemiesFor(r, depth, 3);
  } else if (r.type === "boss") {
    addBrazier(cx - 6, cz - 6, false); addBrazier(cx + 6, cz - 6, false);
    addBrazier(cx - 6, cz + 6, false); addBrazier(cx + 6, cz + 6, false);
    addProp("prop_altar", cx, cz - 6.5, 0, 1.0, 1.5);
    const b = spawnEnemy("boss", cx, cz - 1, depth);
    b.room = r; b.dormant = true; r.boss = b;
    r.descendPortal = null;
  } else {
    addBrazier(cx, cz, false);
    addUrns(3);
    spawnEnemiesFor(r, depth, 4);
  }
}

function spawnEnemiesFor(r, depth, base) {
  const n = base + Math.floor(depth / 2) + (rng() < 0.4 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const roll = rng();
    let type = roll < 0.4 ? "stalker" : roll < 0.75 ? "crawler" : "bellwraith";
    if (depth === 1 && type === "bellwraith" && rng() < 0.5) type = "stalker";
    const a = rand(TAU()), d = rand(3, 7);
    const e = spawnEnemy(type, r.cx + Math.cos(a) * d, r.cz + Math.sin(a) * d, depth);
    e.room = r; r.enemies.push(e);
  }
}

// ------------------------------------------------------------------ player
const player = {
  x: 0, z: 0, vx: 0, vz: 0, yaw: 0, hp: 100, maxHp: 100, san: 100, maxSan: 100, lantern: true, weapon: "dagger", weapons: ["dagger"],
  attackCd: 0, dashCd: 0, dashT: 0, dashDx: 0, dashDz: 0, iframes: 0, hurtT: 0, stepT: 0, relics: [], souls: 0, kills: 0,
  alive: true, attackAnim: 0, lanternLevel: 1, dashCritReady: false, radius: 0.42, bob: 0,
  mods: {},
};
function resetMods() {
  player.mods = { lightRadius: 1, dmg: 1, darkCrit: 0, critMult: 1, brazierHeal: 0, dashCd: 1, dashCrit: false, loot: 1, darkSpeed: 1, darkDrain: 1, chainBonus: false, burn: 0, martyr: false, lightDmg: 1, lifesteal: 0, passiveDrain: 0, echo: 0, abyss: false, armor: 1, twin: 0, speed: 1 };
}
let playerObj = null, playerParts = {}, weaponMount = null, currentWeaponObj = null;
let fpGroup = null, fpWeaponMount = null, fpWeaponObj = null, fpLanternGroup = null, fpFlameMat = null;

function buildFirstPersonRig() {
  if (fpGroup) return;
  fpGroup = new THREE.Group();
  fpGroup.visible = false;
  camera.add(fpGroup);
  fpWeaponMount = new THREE.Group();
  fpWeaponMount.position.set(0.36, -0.34, -0.58);
  fpGroup.add(fpWeaponMount);
  // Off-hand glowing ritual lantern on left side
  fpLanternGroup = new THREE.Group();
  fpLanternGroup.position.set(-0.42, -0.38, -0.56);
  fpLanternGroup.scale.setScalar(0.78);
  const cageMat = new THREE.MeshStandardMaterial({ color: 0x2a201b, roughness: 0.7, metalness: 0.65 });
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.04, 8), cageMat);
  topCap.position.y = 0.09;
  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.035, 8), cageMat);
  botCap.position.y = -0.09;
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.048, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: 0xffb868, emissive: 0xff7820, emissiveIntensity: 0.9, transparent: true, opacity: 0.45, roughness: 0.2 })
  );
  fpFlameMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), fpFlameMat);
  flame.scale.set(1, 1.5, 1);
  fpLanternGroup.add(topCap, botCap, glass, flame);
  fpGroup.add(fpLanternGroup);
}

function buildPlayerObject() {
  playerObj = spawn("player_ritualist");
  actorGroup.add(playerObj);
  playerParts = {};
  playerObj.traverse((o) => { playerParts[o.name] = o; });
  weaponMount = new THREE.Group();
  const hand = playerParts["hand_l"];
  if (hand) { hand.add(weaponMount); weaponMount.position.set(0, -0.02, 0); }
  else playerObj.add(weaponMount);
  buildFirstPersonRig();
  setWeaponModel();
}
function setWeaponModel() {
  if (currentWeaponObj && weaponMount) weaponMount.remove(currentWeaponObj);
  if (weaponMount) {
    currentWeaponObj = spawn(WEAPONS[player.weapon].model);
    currentWeaponObj.rotation.set(Math.PI / 2.2, 0, 0);
    weaponMount.add(currentWeaponObj);
  }
  if (fpWeaponMount) {
    if (fpWeaponObj) fpWeaponMount.remove(fpWeaponObj);
    fpWeaponObj = spawn(WEAPONS[player.weapon].model, false);
    fpWeaponObj.scale.setScalar(0.58);
    fpWeaponObj.rotation.set(-0.25, -0.35, 0.18);
    fpWeaponMount.add(fpWeaponObj);
  }
}

// ------------------------------------------------------------------ enemies
const enemies = [];
const projectiles = [];
const particles = [];
const ENEMY_DEF = {
  stalker: { model: "enemy_stalker", hp: 42, speed: 3.1, dmg: 12, r: 0.5, reach: 1.7, cd: 1.3, souls: 3, scale: 1 },
  crawler: { model: "enemy_crawler", hp: 26, speed: 4.6, dmg: 8, r: 0.55, reach: 1.4, cd: 0.9, souls: 2, scale: 1 },
  bellwraith: { model: "enemy_bell_wraith", hp: 36, speed: 2.2, dmg: 10, r: 0.55, reach: 8, cd: 2.4, souls: 4, scale: 1, ranged: true },
  boss: { model: "boss_bell_matriarch", hp: 900, speed: 2.0, dmg: 20, r: 1.5, reach: 3.6, cd: 2.2, souls: 60, scale: 1 },
};
function spawnEnemy(type, x, z, depth) {
  const def = ENEMY_DEF[type];
  const obj = spawn(def.model);
  obj.position.set(x, 0, z);
  actorGroup.add(obj);
  const parts = {}; obj.traverse((o) => { parts[o.name] = o; });
  const scale = 1 + (depth - 1) * 0.06;
  const hpMul = 1 + (depth - 1) * 0.35;
  const e = { type, def, obj, parts, x, z, hp: def.hp * hpMul * (type === "boss" ? 1 + (depth - 1) * 0.25 : 1), maxHp: def.hp * hpMul, yaw: rand(TAU()), r: def.r,
    cd: rand(0.5, 1.5), stun: 0, burn: 0, burnTick: 0, slow: 0, kx: 0, kz: 0, alive: true, t: rand(10), flash: 0, state: "idle", home: { x, z }, attackAnim: 0, phase: 1, dormant: false, scale };
  e.maxHp = e.hp;
  obj.scale.setScalar(scale);
  // clone materials for flash
  e.mats = [];
  obj.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => e.mats.push(m)); } });
  e.baseEmissive = e.mats.map((m) => m.emissive ? m.emissive.getHex() : 0);
  enemies.push(e);
  return e;
}

// ------------------------------------------------------------------ fx
function burst(x, y, z, color, n = 12, speed = 3, life = 0.6, size = 0.08) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 5, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData.fx = true;
    m.position.set(x, y, z);
    fxGroup.add(m);
    const a = rand(TAU()), s = rand(speed * 0.3, speed);
    particles.push({ m, vx: Math.cos(a) * s, vy: rand(0.5, speed), vz: Math.sin(a) * s, life: rand(life * 0.6, life), max: life });
  }
}
function ring(x, z, color, maxR = 3, life = 0.4) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.userData.fx = true; m.rotation.x = -Math.PI / 2; m.position.set(x, 0.08, z);
  fxGroup.add(m);
  particles.push({ m, ring: true, maxR, life, max: life, vx: 0, vy: 0, vz: 0 });
}
function slashArc(x, z, yaw, range, arc, color) {
  const geo = new THREE.RingGeometry(range * 0.45, range, 20, 1, -arc / 2 + Math.PI / 2 - yaw - Math.PI / 2, arc);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.userData.fx = true; m.rotation.x = -Math.PI / 2; m.position.set(x, 0.6, z);
  fxGroup.add(m);
  particles.push({ m, life: 0.18, max: 0.18, vx: 0, vy: 0, vz: 0, fade: true });
}

// ------------------------------------------------------------------ audio
const audio = new AudioEngine();

// ------------------------------------------------------------------ input
const input = { mx: 0, mz: 0, keys: {}, attack: false, dash: false, lantern: false, interact: false, swap: false, aimX: null, aimZ: null, mouseDown: false };
const stick = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
window.addEventListener("keydown", (e) => {
  input.keys[e.code] = true;
  if (["Space", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  if (e.code === "Space" || e.code === "KeyK" || e.code === "ShiftLeft") input.dash = true;
  if (e.code === "KeyJ") input.attack = true;
  if (e.code === "KeyF" || e.code === "KeyL") input.lantern = true;
  if (e.code === "KeyE") input.interact = true;
  if (e.code === "KeyQ") input.swap = true;
  if (e.code === "KeyV") toggleCamMode();
  if (e.code === "Escape" || e.code === "KeyP") togglePause();
  if (e.code === "Tab") minimapBig = !minimapBig;
});
window.addEventListener("keyup", (e) => { input.keys[e.code] = false; });
const mouse = new THREE.Vector2();
const mouseLook = { active: false, dragged: false, lx: 0, ly: 0 };
canvas.addEventListener("mousedown", (e) => {
  if (isTouch || state !== "playing") return;
  if (e.button === 0 || e.button === 2) {
    mouseLook.active = true; mouseLook.dragged = false; mouseLook.lx = e.clientX; mouseLook.ly = e.clientY;
  }
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("mousemove", (e) => {
  mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  if (mouseLook.active && state === "playing") {
    const dx = e.clientX - mouseLook.lx, dy = e.clientY - mouseLook.ly;
    if (Math.hypot(dx, dy) > 4) mouseLook.dragged = true;
    camYaw -= dx * 0.0055;
    camPitch = clamp(camPitch - dy * 0.003, -0.32, 0.24);
    mouseLook.lx = e.clientX; mouseLook.ly = e.clientY;
  }
});
window.addEventListener("mouseup", (e) => {
  if (mouseLook.active) {
    if (!mouseLook.dragged && e.button === 0 && state === "playing") input.attack = true;
    mouseLook.active = false;
  }
  input.mouseDown = false;
});

const stickZone = $("stick-zone"), stickEl = $("stick"), knob = $("stick-knob");
stickZone.addEventListener("pointerdown", (e) => {
  if (stick.id !== null) return;
  stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.dx = 0; stick.dy = 0;
  stickEl.classList.remove("hidden"); stickEl.style.left = e.clientX + "px"; stickEl.style.top = e.clientY + "px";
  knob.style.transform = "translate(0px,0px)";
  stickZone.setPointerCapture?.(e.pointerId);
  e.preventDefault();
});
stickZone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
  const len = Math.hypot(dx, dy), max = 52;
  if (len > max) { dx = dx / len * max; dy = dy / len * max; }
  stick.dx = dx / max; stick.dy = dy / max;
  knob.style.transform = "translate(" + dx + "px," + dy + "px)";
});
const endStick = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.dx = stick.dy = 0; stickEl.classList.add("hidden"); };
stickZone.addEventListener("pointerup", endStick); stickZone.addEventListener("pointercancel", endStick);

const lookZone = $("look-zone");
const lookDrag = { id: null, lx: 0, ly: 0 };
lookZone.addEventListener("pointerdown", (e) => {
  if (lookDrag.id !== null) return;
  lookDrag.id = e.pointerId; lookDrag.lx = e.clientX; lookDrag.ly = e.clientY;
  lookZone.setPointerCapture?.(e.pointerId);
  e.preventDefault();
});
lookZone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== lookDrag.id) return;
  const dx = e.clientX - lookDrag.lx, dy = e.clientY - lookDrag.ly;
  camYaw -= dx * 0.0068;
  camPitch = clamp(camPitch - dy * 0.0035, -0.32, 0.24);
  lookDrag.lx = e.clientX; lookDrag.ly = e.clientY;
});
const endLook = (e) => { if (e.pointerId === lookDrag.id) lookDrag.id = null; };
lookZone.addEventListener("pointerup", endLook); lookZone.addEventListener("pointercancel", endLook);
document.querySelectorAll(".tbtn").forEach((b) => {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault(); b.classList.add("pressed");
    const a = b.dataset.act; input[a] = true;
  });
  const up = () => b.classList.remove("pressed");
  b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("pointerleave", up);
});
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("dblclick", (e) => e.preventDefault());

// ------------------------------------------------------------------ fullscreen / orientation & camera mode
let camMode = "third"; // "third" (over-the-shoulder) | "first" (immersive 1st-person)
let camYaw = Math.PI, camPitch = -0.08, camCurDist = 3.5;

function setCamMode(mode, silent = false) {
  camMode = mode === "first" ? "first" : "third";
  camera.fov = camMode === "first" ? 72 : 62;
  camera.updateProjectionMatrix();
  const btn = $("btn-cam");
  if (btn) btn.textContent = camMode === "first" ? "第一人称" : "第三人称";
  const ret = $("reticle");
  if (ret) ret.classList.toggle("hidden", state !== "playing");
  if (fpGroup) fpGroup.visible = camMode === "first" && state === "playing";
  if (!silent) toast(camMode === "first" ? "已切换 · 第一人称沉浸视角" : "已切换 · 第三人称过肩视角");
}
function toggleCamMode() { setCamMode(camMode === "third" ? "first" : "third"); }
$("btn-cam").addEventListener("click", (e) => { e.stopPropagation(); toggleCamMode(); });

function enterImmersive() {
  // Always unlock audio immediately on user gesture, never block entry on fullscreen/orientation
  try { audio.unlock().catch(() => {}); } catch (e) {}
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (el.requestFullscreen) {
        const p = el.requestFullscreen({ navigationUI: "hide" });
        if (p && p.catch) p.catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    }
  } catch (e) {}
  try {
    if (screen.orientation && screen.orientation.lock) {
      const p = screen.orientation.lock("landscape");
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) {}
}
function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
$("btn-fs").addEventListener("click", () => { if (isFullscreen()) { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); } else enterImmersive(); });

let portrait = false;
let portraitDismissed = false;
function dismissPortraitGuard(tryFs) {
  portraitDismissed = true;
  $("rotate-guard").classList.add("hidden");
  if (tryFs) enterImmersive();
  else { try { audio.unlock().catch(() => {}); } catch (e) {} }
}
$("btn-rotate-fs").addEventListener("click", () => dismissPortraitGuard(true));
$("btn-portrait-play").addEventListener("click", () => dismissPortraitGuard(false));

function checkOrientation() {
  const p = window.innerHeight > window.innerWidth && Math.min(window.innerWidth, window.innerHeight) < 900;
  if (!p) portraitDismissed = false;
  portrait = p;
  $("rotate-guard").classList.toggle("hidden", !p || portraitDismissed);
  resize();
}
window.addEventListener("resize", checkOrientation);

// ------------------------------------------------------------------ game state
let state = "loading"; // loading, title, playing, modal, paused, summary
let depth = 1, runTime = 0, runSouls = 0, minimapBig = false;
let titleAngle = 0;
const runStats = { kills: 0, souls: 0, relics: 0, rooms: 0, depth: 1, time: 0 };

function toast(text, bad = false) {
  const d = document.createElement("div"); d.className = "toast" + (bad ? " bad" : ""); d.textContent = text;
  $("toasts").appendChild(d); setTimeout(() => d.remove(), 2900);
}

function startRun(weaponId) {
  depth = 1; runTime = 0;
  player.maxHp = 100; player.hp = 100; player.maxSan = 100; player.san = 100; player.souls = 0; player.kills = 0; player.relics = []; player.alive = true;
  player.weapons = [weaponId]; player.weapon = weaponId; player.lantern = true; resetMods();
  Object.assign(runStats, { kills: 0, souls: 0, relics: 0, rooms: 0, depth: 1, time: 0 });
  rng = mulberry32((Math.random() * 1e9) | 0);
  buildFloor(depth);
  if (!playerObj) buildPlayerObject();
  else if (playerObj.parent !== actorGroup) actorGroup.add(playerObj);
  setWeaponModel();
  const sr = floor.startRoom;
  player.x = sr.cx; player.z = sr.cz + 3;
  const openYaw = sr.n.n ? Math.PI : sr.n.e ? Math.PI / 2 : sr.n.w ? -Math.PI / 2 : 0;
  player.yaw = openYaw; camYaw = openYaw; camPitch = -0.06; camCurDist = 3.5;
  const cfx0 = Math.sin(camYaw), cfz0 = Math.cos(camYaw), rx0 = -cfz0, rz0 = cfx0;
  camera.position.set(player.x - cfx0 * 3.5 + rx0 * 0.42, 2.05, player.z - cfz0 * 3.5 + rz0 * 0.42);
  state = "playing";
  portraitDismissed = true;
  $("rotate-guard").classList.add("hidden");
  $("screen-title").classList.add("hidden"); $("screen-summary").classList.add("hidden"); $("hud").classList.remove("hidden");
  $("touch").classList.toggle("hidden", !isTouch);
  setCamMode(camMode, true);
  updateRelicHud();
  toast("回廊 第一层 · 庇护所");
  audio.bell(0.6);
}
function descend() {
  depth++;
  runStats.depth = Math.max(runStats.depth, depth);
  rng = mulberry32((Math.random() * 1e9) | 0);
  const keepRelics = player.relics.slice(), keepWeapons = player.weapons.slice(), keepWeapon = player.weapon, souls = player.souls;
  const mods = null;
  buildFloor(depth);
  if (!playerObj) buildPlayerObject();
  else if (playerObj.parent !== actorGroup) actorGroup.add(playerObj);
  player.relics = keepRelics; player.weapons = keepWeapons; player.weapon = keepWeapon; player.souls = souls;
  if (player.mods.abyss) { player.souls += 20; player.hp = player.maxHp; }
  else player.hp = Math.min(player.maxHp, player.hp + 30);
  player.san = Math.min(player.maxSan, player.san + 40);
  const sr2 = floor.startRoom;
  player.x = sr2.cx; player.z = sr2.cz + 3;
  const openYaw2 = sr2.n.n ? Math.PI : sr2.n.e ? Math.PI / 2 : sr2.n.w ? -Math.PI / 2 : 0;
  player.yaw = openYaw2; camYaw = openYaw2; camCurDist = 3.5;
  setWeaponModel(); updateRelicHud();
  audio.descend();
  toast("深入回廊 · 第 " + depth + " 层");
}

// ------------------------------------------------------------------ combat
function playerDamageMul() {
  let m = player.mods.dmg;
  if (player.lantern) m *= player.mods.lightDmg;
  if (player.mods.martyr) m *= 1 + (1 - player.san / player.maxSan) * 0.8;
  return m;
}
function doAttack() {
  if (player.attackCd > 0 || !player.alive) return;
  const w = WEAPONS[player.weapon];
  player.attackCd = w.cd; player.attackAnim = 0.25;
  // aim along camera facing (with subtle soft-assist for enemies right in front)
  let aimYaw = camYaw;
  let bestD = w.range + 1.6;
  for (const e of enemies) {
    if (!e.alive || e.dormant) continue;
    const d = dist2(e.x, e.z, player.x, player.z);
    if (d < bestD) {
      const a = Math.atan2(e.x - player.x, e.z - player.z);
      if (Math.abs(angDiff(a, camYaw)) < 0.65) { bestD = d; aimYaw = a; }
    }
  }
  player.yaw = aimYaw;
  audio.swing();
  if (w.id === "bellstaff") audio.bell(0.5);
  const critChance = (!player.lantern ? 0.2 + player.mods.darkCrit : 0.05) + (player.dashCritReady ? 1 : 0);
  const crit = Math.random() < critChance; player.dashCritReady = false;
  let dmg = w.dmg * playerDamageMul() * (crit ? 1.5 * player.mods.critMult : 1);
  if (w.id === "chain" && player.mods.chainBonus) dmg *= 1.6;
  const twin = Math.random() < player.mods.twin;
  if (twin) dmg *= 1.6;
  slashArc(player.x, player.z, player.yaw, w.range, Math.max(w.arc, 0.6), crit ? 0xffe0a0 : (w.id === "censer" ? 0xff7020 : 0xd8d0c0));
  let hits = 0;
  for (const e of enemies) {
    if (!e.alive || e.dormant) continue;
    const d = dist2(e.x, e.z, player.x, player.z);
    if (d > w.range + e.r) continue;
    const a = Math.atan2(e.x - player.x, e.z - player.z);
    if (Math.abs(angDiff(a, player.yaw)) > w.arc / 2 + Math.asin(Math.min(1, e.r / Math.max(d, 0.01))) * 0.8) continue;
    hits++;
    let dd = dmg;
    if (e.type === "stalker" && (w.burn || player.mods.burn)) dd *= 1.25;
    hurtEnemy(e, dd, crit);
    const kx = Math.sin(a), kz = Math.cos(a);
    if (w.pull || player.mods.chainBonus) { e.kx -= kx * 7; e.kz -= kz * 7; }
    else { e.kx += kx * w.knock * 4; e.kz += kz * w.knock * 4; }
    if (w.stun) e.stun = Math.max(e.stun, w.stun * (e.type === "bellwraith" ? 2 : 1));
    const burn = (w.burn || 0) * (player.mods.incense && w.id === "censer" ? 2 : 1) + player.mods.burn;
    if (burn > 0) e.burn = Math.max(e.burn, burn);
  }
  if (hits) { audio.hit(); if (hits > 1 && w.id === "bellstaff") audio.bell(0.4); }
  // break urns by attack
  for (const it of interactables.slice()) if (it.kind === "urn" && dist2(it.x, it.z, player.x, player.z) < w.range + 0.5) {
    const a = Math.atan2(it.x - player.x, it.z - player.z);
    if (Math.abs(angDiff(a, player.yaw)) < w.arc / 2 + 0.5) breakUrn(it);
  }
}
function hurtEnemy(e, dmg, crit) {
  if (!e.alive) return;
  e.hp -= dmg; e.flash = 0.12;
  burst(e.x, 1.0 * e.scale, e.z, crit ? 0xffd080 : 0xa01010, crit ? 14 : 8, 3, 0.5, 0.07);
  showDamage(e, dmg, crit);
  if (e.type === "boss") updateBossPhase(e);
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.alive = false; player.kills++; runStats.kills++;
  burst(e.x, 0.8, e.z, e.type === "bellwraith" ? 0x80c0ff : 0x601010, 26, 4, 0.9, 0.09);
  const souls = e.def.souls; player.souls += souls; runSouls += souls;
  if (player.mods.lifesteal) player.hp = Math.min(player.maxHp, player.hp + player.mods.lifesteal);
  if (player.mods.echo) { ring(e.x, e.z, 0xffd080, 4, 0.5); audio.bell(0.5); for (const o of enemies) if (o.alive && o !== e && dist2(o.x, o.z, e.x, e.z) < 4) hurtEnemy(o, player.mods.echo, false); }
  actorGroup.remove(e.obj);
  if (e.type === "boss") onBossDefeated(e);
  else checkRoomClear(e.room);
}
function updateBossPhase(e) {
  const f = e.hp / e.maxHp;
  const ph = f > 0.66 ? 1 : f > 0.33 ? 2 : 3;
  if (ph !== e.phase) {
    e.phase = ph; audio.sting();
    toast(ph === 2 ? "司铃圣母 · 第二相：唤铃" : "司铃圣母 · 第三相：万钟齐鸣", true);
    e.stun = 1.0;
    ring(e.x, e.z, 0xff8040, 8, 0.8);
    if (ph === 3) { player.san = Math.max(0, player.san - 10); }
  }
}
function onBossDefeated(e) {
  const r = e.room; r.cleared = true;
  toast("司铃圣母倒下了 · 深入之阶开启");
  audio.descend();
  // portal at stairs
  const px = r.cx, pz = r.cz + ROOM_D / 2 - 1.5;
  const st = addProp("prop_stairs", px, pz, Math.PI, 1.1);
  const glow = new THREE.PointLight(0x80a0ff, 20, 10, 1.6); glow.position.set(px, 1.5, pz - 1); worldGroup.add(glow);
  interactables.push({ kind: "descend", x: px, z: pz - 1.5 });
  player.souls += 25;
  openChoice("圣母的遗物", "从倒下的圣母身上，你拾起一件仍在低鸣的东西。", relicChoices(3));
}
function checkRoomClear(r) {
  if (!r || r.cleared) return;
  if (r.enemies.some((e) => e.alive)) return;
  if (r.type === "boss") return;
  r.cleared = true; runStats.rooms++;
  if (r.type === "sanctuary") return;
  audio.pickup();
  openChoice("厅堂已静", "妖物散尽。回廊向你递来一件东西。", relicChoices(3));
}
function relicChoices(n) {
  const pool = RELICS.filter((r) => !player.relics.includes(r.id));
  const out = [];
  while (out.length < n && pool.length) { const i = Math.floor(Math.random() * pool.length); out.push(pool.splice(i, 1)[0]); }
  return out.map((r) => ({ kind: r.curse ? "curse" : "relic", title: r.name, desc: r.desc, tag: r.curse ? "诅咒" : "遗物", action: () => giveRelic(r) }));
}
function giveRelic(r) {
  player.relics.push(r.id); r.apply(player); runStats.relics++;
  player.hp = clamp(player.hp, 1, player.maxHp); player.san = clamp(player.san, 0, player.maxSan);
  updateRelicHud(); audio.ritual();
  toast((r.curse ? "诅咒缠身：" : "获得遗物：") + r.name, r.curse);
}
function updateRelicHud() {
  const el = $("hud-relics"); el.innerHTML = "";
  for (const id of player.relics) { const r = RELICS.find((x) => x.id === id); const c = document.createElement("span"); c.className = "relic-chip" + (r.curse ? " curse" : ""); c.textContent = r.name; el.appendChild(c); }
}

function damagePlayer(dmg, src) {
  if (player.iframes > 0 || !player.alive) return;
  dmg *= player.mods.armor;
  player.hp -= dmg; player.iframes = 0.6; player.hurtT = 0.4;
  audio.hurt();
  $("fx-blood").style.opacity = "0.9"; setTimeout(() => { $("fx-blood").style.opacity = "0"; }, 250);
  if (src) { const a = Math.atan2(player.x - src.x, player.z - src.z); player.vx += Math.sin(a) * 4; player.vz += Math.cos(a) * 4; }
  if (player.hp <= 0) { player.hp = 0; player.alive = false; endRun(false); }
}

function breakUrn(it) {
  const i = interactables.indexOf(it); if (i < 0) return;
  interactables.splice(i, 1);
  worldGroup.remove(it.obj);
  const ci = colliders.findIndex((c) => Math.abs(c.x - it.x) < 0.01 && Math.abs(c.z - it.z) < 0.01); if (ci >= 0) colliders.splice(ci, 1);
  burst(it.x, 0.5, it.z, 0xb08060, 18, 3, 0.7, 0.08);
  audio.urn();
  const roll = Math.random();
  if (roll < 0.45) { const s = Math.round(rand(2, 6) * player.mods.loot); player.souls += s; toast("陶瓮碎裂 · 魂火 +" + s); }
  else if (roll < 0.7) { player.hp = Math.min(player.maxHp, player.hp + 12); toast("陶瓮中藏着残香 · 生命 +12"); }
  else if (roll < 0.85) { player.san = Math.min(player.maxSan, player.san + 15); toast("瓮中一缕清烟 · 理智 +15"); }
  else { toast("瓮中空无一物，只有低语…", true); player.san = Math.max(0, player.san - 5); }
}

// ------------------------------------------------------------------ interactions
function nearestInteractable() {
  let best = null, bd = 2.4;
  for (const it of interactables) {
    const d = dist2(it.x, it.z, player.x, player.z);
    const reach = it.kind === "altar" ? 3.0 : it.kind === "descend" ? 3.0 : 2.4;
    if (d < Math.max(bd, reach) && d < reach + 0.6 && (best === null || d < bd)) { best = it; bd = d; }
  }
  return best;
}
const PROMPTS = { brazier: "触 · 点燃火盆", urn: "斩 · 击碎陶瓮", altar: "触 · 血祭坛立契", relic: "触 · 取走遗物", cursed: "触 · 开启诅咒宝箱", chest: "触 · 打开宝箱", weapon: "触 · 拾取武器", descend: "触 · 深入下一层" };
function doInteract() {
  const it = nearestInteractable(); if (!it) return;
  if (it.kind === "brazier") {
    setBrazierLit(it, true); audio.brazier(); burst(it.x, 1.4, it.z, 0xff9030, 24, 2.5, 0.9);
    player.san = Math.min(player.maxSan, player.san + 20 + (player.mods.brazierHeal ? 10 : 0));
    if (player.mods.brazierHeal) player.hp = Math.min(player.maxHp, player.hp + player.mods.brazierHeal);
    toast("火盆燃起 · 安全区域 · 理智回升");
  } else if (it.kind === "urn") { breakUrn(it); }
  else if (it.kind === "altar") {
    if (it.used) { toast("祭坛已干涸"); return; }
    audio.ritual();
    openChoice("血祭坛", "祭坛上的血还温热。立契者，必有所偿。", [
      { kind: "blood", tag: "血之契", title: "以血换力", desc: "失去 25 生命，获得一件强力遗物。", action: () => { player.hp -= 25; it.used = true; if (player.hp <= 0) { player.hp = 1; } const c = relicChoices(1)[0]; c.action(); } },
      { kind: "curse", tag: "理智之契", title: "以神换宝", desc: "失去 35 理智，获得两件遗物供选择，并回复 15 生命。", action: () => { player.san = Math.max(0, player.san - 35); player.hp = Math.min(player.maxHp, player.hp + 15); it.used = true; setTimeout(() => openChoice("祭坛的回礼", "低语声中，两件东西浮出血面。", relicChoices(2)), 50); } },
      { kind: "relic", tag: "净化", title: "以火洗契", desc: "消耗 15 魂火，移除身上一件诅咒，理智 +30。", action: () => { const curses = player.relics.filter((id) => RELICS.find((r) => r.id === id).curse); if (player.souls < 15) { toast("魂火不足", true); return; } player.souls -= 15; player.san = Math.min(player.maxSan, player.san + 30); if (curses.length) { const id = curses[0]; player.relics.splice(player.relics.indexOf(id), 1); recomputeRelics(); toast("诅咒被洗去：" + RELICS.find((r) => r.id === id).name); } else toast("身上并无诅咒，心神却清明了"); } },
    ], true);
  } else if (it.kind === "relic") {
    if (it.used) return; it.used = true; interactables.splice(interactables.indexOf(it), 1);
    audio.pickup();
    openChoice("藏珍阁", "玉璧之下压着几页残卷。", relicChoices(3));
  } else if (it.kind === "cursed") {
    if (it.used) return; it.used = true; interactables.splice(interactables.indexOf(it), 1);
    audio.chest();
    const curse = RELICS.filter((r) => r.curse && !player.relics.includes(r.id));
    const good = RELICS.filter((r) => !r.curse && !player.relics.includes(r.id));
    const g1 = pick(good), g2 = pick(good.filter((x) => x !== g1));
    const c = curse.length ? pick(curse) : null;
    const opts = [g1, g2].filter(Boolean).map((r) => ({ kind: "relic", tag: "宝库遗物", title: r.name, desc: r.desc + (c ? "（同时承受诅咒：" + c.name + "）" : ""), action: () => { giveRelic(r); if (c) giveRelic(c); } }));
    opts.push({ kind: "curse", tag: "贪婪", title: "全部拿走", desc: "获得两件遗物" + (c ? "与诅咒「" + c.name + "」" : "") + "，理智 -20。", action: () => { if (g1) giveRelic(g1); if (g2) giveRelic(g2); if (c) giveRelic(c); player.san = Math.max(0, player.san - 20); } });
    openChoice("诅咒宝箱", "锁链滑落，箱中紫光如瞳。拿得越多，欠得越多。", opts);
  } else if (it.kind === "chest") {
    if (it.used) return; it.used = true; interactables.splice(interactables.indexOf(it), 1);
    audio.chest();
    const s = Math.round(rand(8, 16) * player.mods.loot); player.souls += s;
    if (Math.random() < 0.5) openChoice("宝箱", "箱中魂火 +" + s + "，还有一件旧物。", relicChoices(2));
    else { player.hp = Math.min(player.maxHp, player.hp + 20); toast("宝箱 · 魂火 +" + s + " · 生命 +20"); }
  } else if (it.kind === "weapon") {
    if (!player.weapons.includes(it.weapon)) player.weapons.push(it.weapon);
    player.weapon = it.weapon; setWeaponModel(); audio.sample("draw", 0.8);
    toast("换上：" + WEAPONS[it.weapon].name);
  } else if (it.kind === "descend") {
    descend();
  }
}
function recomputeRelics() {
  const ids = player.relics.slice();
  const hpRatio = player.hp / player.maxHp;
  player.maxHp = 100; player.maxSan = 100; resetMods();
  player.relics = [];
  for (const id of ids) { const r = RELICS.find((x) => x.id === id); player.relics.push(id); r.apply(player); }
  player.hp = clamp(hpRatio * player.maxHp, 1, player.maxHp);
  updateRelicHud();
}
function swapWeapon() {
  if (player.weapons.length < 2) { toast("只有一件武器 · 在庇护所石台上可拾取其他武器"); return; }
  const i = player.weapons.indexOf(player.weapon);
  player.weapon = player.weapons[(i + 1) % player.weapons.length];
  setWeaponModel(); audio.sample("draw", 0.7); toast(WEAPONS[player.weapon].name);
}
function toggleLantern() {
  player.lantern = !player.lantern;
  audio.lantern(player.lantern);
  $("tb-lantern").classList.toggle("off", !player.lantern);
  $("fx-dark").classList.toggle("on", !player.lantern);
  toast(player.lantern ? "提灯亮起" : "熄灯潜行 · 暴击提升，理智流失", !player.lantern);
}

// ------------------------------------------------------------------ modals
let modalQueue = [];
function openChoice(title, desc, options, skippable = false) {
  if (state === "modal") { modalQueue.push([title, desc, options, skippable]); return; }
  state = "modal";
  $("choice-title").textContent = title; $("choice-desc").textContent = desc;
  const cards = $("choice-cards"); cards.innerHTML = "";
  for (const o of options) {
    const b = document.createElement("button"); b.className = "card " + (o.kind || "");
    b.innerHTML = '<div class="kind">' + (o.tag || "") + '</div><h3></h3><p></p>';
    b.querySelector("h3").textContent = o.title; b.querySelector("p").textContent = o.desc;
    b.addEventListener("click", () => { closeChoice(); o.action && o.action(); });
    cards.appendChild(b);
  }
  $("choice-skip").classList.toggle("hidden", !skippable);
  $("screen-choice").classList.remove("hidden");
}
function closeChoice() {
  $("screen-choice").classList.add("hidden");
  state = "playing";
  if (modalQueue.length) { const q = modalQueue.shift(); setTimeout(() => openChoice(...q), 30); }
}
$("choice-skip").addEventListener("click", closeChoice);

function togglePause() {
  if (state === "playing") { state = "paused"; $("screen-pause").classList.remove("hidden"); $("pause-info").innerHTML = "第 " + depth + " 层 · 击杀 " + player.kills + " · 魂火 " + player.souls + "<br>遗物：" + (player.relics.map((id) => RELICS.find((r) => r.id === id).name).join("、") || "无"); }
  else if (state === "paused") { resumeGame(); }
}
function resumeGame() { state = "playing"; $("screen-pause").classList.add("hidden"); enterImmersive(); }
$("btn-pause").addEventListener("click", togglePause);
$("btn-resume").addEventListener("click", resumeGame);
$("btn-mute").addEventListener("click", () => { meta.muted = !meta.muted; audio.setMuted(meta.muted); saveMeta(); $("btn-mute").textContent = "声音：" + (meta.muted ? "关" : "开"); });
$("btn-quit").addEventListener("click", () => { $("screen-pause").classList.add("hidden"); endRun(false, true); });
document.addEventListener("visibilitychange", () => { if (document.hidden && state === "playing") togglePause(); });

function endRun(victory, quit = false) {
  state = "summary";
  audio.death();
  meta.runs++; meta.totalKills += player.kills; meta.bestDepth = Math.max(meta.bestDepth, depth); meta.souls += player.souls;
  const unlocks = [];
  if (!meta.unlocks.includes("chain") && meta.souls >= 40) { meta.unlocks.push("chain"); unlocks.push("锁魂链钩"); }
  if (!meta.unlocks.includes("censer") && meta.bestDepth >= 2) { meta.unlocks.push("censer"); unlocks.push("焚香香炉"); }
  saveMeta();
  $("sum-title").textContent = quit ? "退出回廊" : "灯灭 · 你留在了回廊";
  const mm = Math.floor(runTime / 60), ss = Math.floor(runTime % 60);
  $("sum-body").innerHTML = "到达层数 <b>" + depth + "</b> · 击杀 <b>" + player.kills + "</b> · 魂火 <b>" + player.souls + "</b><br>遗物 <b>" + player.relics.length + "</b> · 用时 <b>" + mm + ":" + String(ss).padStart(2, "0") + "</b><br>累计：局数 " + meta.runs + " · 最深层数 " + meta.bestDepth + " · 魂火 " + meta.souls;
  $("sum-unlock").textContent = unlocks.length ? "解锁新武器：" + unlocks.join("、") : "";
  $("hud").classList.add("hidden"); $("touch").classList.add("hidden"); $("reticle")?.classList.add("hidden"); if (fpGroup) fpGroup.visible = false;
  $("screen-summary").classList.remove("hidden");
  $("boss-bar").classList.add("hidden");
  renderWeaponSelect();
}
$("btn-again").addEventListener("click", () => { enterImmersive(); startRun(selectedWeapon); });
$("btn-title").addEventListener("click", () => { $("screen-summary").classList.add("hidden"); showTitle(); });

// ------------------------------------------------------------------ title
let selectedWeapon = "dagger";
function weaponUnlocked(id) { if (id === "chain") return meta.unlocks.includes("chain") || meta.souls >= 40; if (id === "censer") return meta.unlocks.includes("censer") || meta.bestDepth >= 2; return true; }
function renderWeaponSelect() {
  const el = $("weapon-select"); el.innerHTML = "";
  for (const id of Object.keys(WEAPONS)) {
    const w = WEAPONS[id]; const ok = weaponUnlocked(id);
    const b = document.createElement("button"); b.className = "wcard" + (id === selectedWeapon ? " sel" : "") + (ok ? "" : " locked");
    const lockText = id === "chain" ? "累计 40 魂火解锁" : "到达第 2 层解锁";
    b.innerHTML = "<b></b><small></small>";
    b.querySelector("b").textContent = w.name; b.querySelector("small").textContent = ok ? w.desc : "🔒 " + lockText;
    b.addEventListener("click", () => { if (!ok) return; selectedWeapon = id; renderWeaponSelect(); audio.sample("cloth", 0.4); });
    el.appendChild(b);
  }
  $("title-meta").textContent = meta.runs ? "已入廊 " + meta.runs + " 次 · 最深第 " + meta.bestDepth + " 层 · 累计魂火 " + meta.souls : "第一次踏入回廊";
}
function showTitle() {
  state = "title";
  $("screen-title").classList.remove("hidden"); $("hud").classList.add("hidden"); $("touch").classList.add("hidden"); $("reticle")?.classList.add("hidden"); if (fpGroup) fpGroup.visible = false;
  if (!floor) { rng = mulberry32(12345); resetMods(); buildFloor(1); if (!playerObj) buildPlayerObject(); player.x = floor.startRoom.cx; player.z = floor.startRoom.cz + 2; }
  renderWeaponSelect();
}
$("btn-start").addEventListener("click", () => { startRun(selectedWeapon); enterImmersive(); });

// ------------------------------------------------------------------ damage numbers (DOM)
const dmgLayer = document.createElement("div"); dmgLayer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:8;overflow:hidden;"; $("app").appendChild(dmgLayer);
const dmgTexts = [];
function showDamage(e, dmg, crit) {
  const d = document.createElement("div");
  d.textContent = Math.round(dmg) + (crit ? "!" : "");
  d.style.cssText = "position:absolute;font-family:serif;font-weight:bold;text-shadow:0 1px 3px #000;transform:translate(-50%,-50%);color:" + (crit ? "#ffd27a" : "#f0e0d0") + ";font-size:" + (crit ? 22 : 16) + "px;";
  dmgLayer.appendChild(d);
  dmgTexts.push({ d, x: e.x, y: 1.8 * e.scale, z: e.z, life: 0.8 });
}
const projV = new THREE.Vector3();
function updateDamageTexts(dt) {
  for (let i = dmgTexts.length - 1; i >= 0; i--) {
    const t = dmgTexts[i]; t.life -= dt; t.y += dt * 1.2;
    projV.set(t.x, t.y, t.z).project(camera);
    t.d.style.left = ((projV.x + 1) / 2 * window.innerWidth) + "px"; t.d.style.top = ((1 - projV.y) / 2 * window.innerHeight) + "px";
    t.d.style.opacity = String(clamp(t.life / 0.8, 0, 1));
    if (t.life <= 0) { t.d.remove(); dmgTexts.splice(i, 1); }
  }
}

// ------------------------------------------------------------------ current room
function currentRoom() {
  if (!floor) return null;
  let best = null, bd = 1e9;
  for (const r of floor.rooms) { const d = dist2(r.cx, r.cz, player.x, player.z); if (d < bd) { bd = d; best = r; } }
  return best;
}

// ------------------------------------------------------------------ minimap
const mm = $("minimap"), mmx = mm.getContext("2d");
function drawMinimap() {
  if (!floor) return;
  const W = mm.width, H = mm.height; mmx.clearRect(0, 0, W, H);
  const cell = 34, off = (W - cell * 3) / 2;
  const cur = currentRoom();
  for (const r of floor.rooms) {
    const x = off + r.gx * cell, y = off + r.gz * cell;
    // corridors
    mmx.strokeStyle = "rgba(200,170,120,0.35)"; mmx.lineWidth = 4;
    if (r.n.e) { mmx.beginPath(); mmx.moveTo(x + cell * 0.7, y + cell / 2); mmx.lineTo(x + cell * 1.3, y + cell / 2); mmx.stroke(); }
    if (r.n.s) { mmx.beginPath(); mmx.moveTo(x + cell / 2, y + cell * 0.7); mmx.lineTo(x + cell / 2, y + cell * 1.3); mmx.stroke(); }
  }
  for (const r of floor.rooms) {
    const x = off + r.gx * cell, y = off + r.gz * cell;
    const known = r.visited || player.mods.nighteye || !player.lantern === false && false;
    mmx.fillStyle = r.visited ? (r === cur ? "rgba(240,180,90,0.55)" : "rgba(120,90,60,0.45)") : "rgba(40,35,40,0.5)";
    mmx.fillRect(x + 5, y + 5, cell - 10, cell - 10);
    mmx.strokeStyle = r === cur ? "#ffd090" : "rgba(200,170,120,0.5)"; mmx.lineWidth = 1.5; mmx.strokeRect(x + 5, y + 5, cell - 10, cell - 10);
    if (r.visited || player.relics.includes("nighteye")) {
      mmx.fillStyle = "#e8d6b0"; mmx.font = "12px serif"; mmx.textAlign = "center"; mmx.textBaseline = "middle";
      const icon = { sanctuary: "庇", altar: "祭", reliquary: "珍", vault: "咒", boss: "铃", secret: "秘", treasure: "箱", combat: "·" }[r.type];
      mmx.fillText(icon, x + cell / 2, y + cell / 2 + 1);
    } else { mmx.fillStyle = "#807060"; mmx.font = "12px serif"; mmx.textAlign = "center"; mmx.fillText("?", x + cell / 2, y + cell / 2 + 1); }
  }
  if (cur) {
    const px = off + cur.gx * cell + cell / 2 + ((player.x - cur.cx) / ROOM_W) * (cell - 10);
    const py = off + cur.gz * cell + cell / 2 + ((player.z - cur.cz) / ROOM_D) * (cell - 10);
    mmx.fillStyle = "#ff6030"; mmx.beginPath(); mmx.arc(px, py, 3, 0, Math.PI * 2); mmx.fill();
  }
}

// ------------------------------------------------------------------ update
let lastFrameTime = performance.now();
let elapsed = 0;
const camTarget = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function updatePlayer(dt) {
  // Keyboard camera yaw rotation (ArrowLeft / ArrowRight)
  if (input.keys["ArrowLeft"]) camYaw += 2.3 * dt;
  if (input.keys["ArrowRight"]) camYaw -= 2.3 * dt;

  // Input in screen/stick space: inY < 0 is forward, inX > 0 is right
  let inX = 0, inY = 0;
  if (input.keys["KeyW"] || input.keys["ArrowUp"]) inY -= 1;
  if (input.keys["KeyS"] || input.keys["ArrowDown"]) inY += 1;
  if (input.keys["KeyA"]) inX -= 1;
  if (input.keys["KeyD"]) inX += 1;
  if (stick.id !== null) { inX = stick.dx; inY = stick.dy; }
  const ml = Math.hypot(inX, inY); if (ml > 1) { inX /= ml; inY /= ml; }

  // Transform input to world space relative to camYaw
  const cfx = Math.sin(camYaw), cfz = Math.cos(camYaw);
  const crx = -cfz, crz = cfx;
  const fwd = -inY, strafe = inX;
  const mx = cfx * fwd + crx * strafe;
  const mz = cfz * fwd + crz * strafe;
  if (input.mouseDown) input.attack = true;

  if (input.dash && player.dashCd <= 0) {
    let dx = mx, dz = mz; if (Math.hypot(dx, dz) < 0.1) { dx = cfx; dz = cfz; }
    const l = Math.hypot(dx, dz) || 1;
    player.dashDx = dx / l; player.dashDz = dz / l; player.dashT = 0.18; player.dashCd = 0.9 * player.mods.dashCd; player.iframes = Math.max(player.iframes, 0.32);
    if (player.mods.dashCrit) player.dashCritReady = true;
    audio.dash(); burst(player.x, 0.5, player.z, 0x806040, 8, 2, 0.4);
  }
  input.dash = false;
  if (input.attack) { doAttack(); input.attack = false; }
  if (input.lantern) { toggleLantern(); input.lantern = false; }
  if (input.interact) { doInteract(); input.interact = false; }
  if (input.swap) { swapWeapon(); input.swap = false; }

  let speed = 5.4 * player.mods.speed;
  if (!player.lantern) speed *= player.mods.darkSpeed;
  if (player.dashT > 0) { player.dashT -= dt; moveEntity(player, player.dashDx * 16 * dt, player.dashDz * 16 * dt, player.radius); }
  else {
    player.vx = lerp(player.vx, mx * speed, 1 - Math.pow(0.0001, dt));
    player.vz = lerp(player.vz, mz * speed, 1 - Math.pow(0.0001, dt));
    moveEntity(player, player.vx * dt, player.vz * dt, player.radius);
  }
  const moving = Math.hypot(player.vx, player.vz) > 0.5 || player.dashT > 0;
  if (camMode === "first") {
    player.yaw = camYaw;
  } else if (player.attackAnim <= 0) {
    const targetYaw = ml > 0.15 ? Math.atan2(mx, mz) : camYaw;
    player.yaw += angDiff(targetYaw, player.yaw) * (1 - Math.pow(0.0004, dt));
  }
  if (moving) { player.stepT -= dt; if (player.stepT <= 0) { audio.footstep(); player.stepT = 0.36; } player.bob += dt * 11; }

  player.attackCd -= dt; player.dashCd -= dt; player.iframes -= dt; player.hurtT -= dt; player.attackAnim -= dt;

  // lantern & sanity
  const room = currentRoom();
  if (room && !room.visited) { room.visited = true; if (room.type !== "sanctuary") toast(ROOM_NAMES[room.type]); if (room.type === "boss" && room.boss && room.boss.dormant) { room.boss.dormant = false; audio.sting(); toast("司铃圣母苏醒了", true); } }
  let safe = false;
  for (const b of braziers) if (b.lit && dist2(b.x, b.z, player.x, player.z) < 5.5) safe = true;
  let drain = player.mods.passiveDrain;
  if (!player.lantern) drain += 2.2 * player.mods.darkDrain;
  if (room && room.type === "boss" && room.boss && room.boss.alive) drain += 0.5;
  if (safe) { player.san = Math.min(player.maxSan, player.san + 4 * dt); }
  else player.san = Math.max(0, player.san - drain * dt);
  if (player.san <= 0) { player.hp -= 2.5 * dt; if (player.hp <= 0 && player.alive) { player.hp = 0; player.alive = false; endRun(false); } }
  if (room && room.type === "sanctuary") { player.hp = Math.min(player.maxHp, player.hp + 1.5 * dt); player.san = Math.min(player.maxSan, player.san + 3 * dt); }

  // visuals
  playerObj.position.set(player.x, moving ? Math.abs(Math.sin(player.bob)) * 0.06 : 0, player.z);
  playerObj.rotation.y = player.yaw;
  const swing = player.attackAnim > 0 ? Math.sin((1 - player.attackAnim / 0.25) * Math.PI) : 0;
  if (playerParts["arm_l"]) playerParts["arm_l"].rotation.x = -swing * 1.6;
  if (playerParts["arm_r"]) playerParts["arm_r"].rotation.x = moving ? Math.sin(player.bob) * 0.12 : 0;
  if (playerParts["leg_l"]) playerParts["leg_l"].rotation.x = moving ? Math.sin(player.bob) * 0.5 : 0;
  if (playerParts["leg_r"]) playerParts["leg_r"].rotation.x = moving ? -Math.sin(player.bob) * 0.5 : 0;
  if (playerParts["body"]) playerParts["body"].rotation.z = moving ? Math.sin(player.bob * 0.5) * 0.03 : 0;
  playerObj.visible = camMode !== "first" && !(player.iframes > 0 && Math.floor(elapsed * 20) % 2 === 0);

  // lantern flicker + cinematic forward corridor beam
  const target = player.lantern ? 1 : 0;
  player.lanternLevel = lerp(player.lanternLevel, target, 1 - Math.pow(0.001, dt));
  const flick = 0.90 + 0.06 * Math.sin(elapsed * 17.3) + 0.04 * Math.sin(elapsed * 31.7 + 1.3) + (Math.random() < 0.015 ? -0.18 : 0);
  const lowSan = player.san / player.maxSan;
  const radiusMul = player.mods.lightRadius * (0.78 + 0.22 * lowSan);
  const lfx = Math.sin(camYaw), lfz = Math.cos(camYaw);
  const lrx = -lfz, lrz = lfx;
  lanternLight.position.set(player.x + lrx * 0.24 + lfx * 0.35, 1.58, player.z + lrz * 0.24 + lfz * 0.35);
  lanternLight.target.position.set(player.x + lfx * 12, 1.05 + camPitch * 4.0, player.z + lfz * 12);
  lanternLight.intensity = 230 * player.lanternLevel * flick * radiusMul;
  lanternLight.distance = 28 * radiusMul;
  lanternLight.angle = Math.PI / 2.9;
  lanternLight.penumbra = 0.65;
  lanternFill.position.set(player.x + lfx * 0.4, 1.75, player.z + lfz * 0.4);
  lanternFill.intensity = 15 * player.lanternLevel * flick * radiusMul + 3.0;
  lanternFill.distance = 10 * radiusMul;
  // First-person viewmodel animation
  if (fpGroup) {
    fpGroup.visible = camMode === "first" && state === "playing";
    if (fpGroup.visible) {
      const bobX = moving ? Math.cos(player.bob * 0.5) * 0.022 : Math.sin(elapsed * 1.4) * 0.004;
      const bobY = moving ? Math.abs(Math.sin(player.bob)) * 0.024 : Math.cos(elapsed * 1.8) * 0.005;
      fpWeaponMount.position.set(0.36 + bobX - swing * 0.28, -0.34 - bobY + swing * 0.08, -0.58 - swing * 0.22);
      fpWeaponMount.rotation.set(-swing * 1.15, swing * 0.85, swing * 0.45);
      fpLanternGroup.position.set(-0.42 - bobX * 0.8, -0.38 - bobY * 0.9, -0.56);
      fpLanternGroup.rotation.z = Math.sin(elapsed * 2.2) * 0.05;
      if (fpFlameMat) fpFlameMat.color.setHex(player.lantern ? 0xffe4a0 : 0x332018);
    }
  }
  // lantern flame emissive
  const fl = playerParts["lantern_flame"];
  if (fl && fl.material) { fl.material.emissiveIntensity = 12 * (0.15 + 0.85 * player.lanternLevel) * flick; }
  const gl = playerParts["lantern_glass"];
  if (gl) { const m = Array.isArray(gl.material) ? gl.material[0] : gl.material; m.emissiveIntensity = 1.2 * player.lanternLevel * flick; }

  // interaction prompt
  const it = nearestInteractable();
  const pr = $("prompt");
  if (it) { pr.classList.remove("hidden"); pr.textContent = (isTouch ? "" : "[E] ") + PROMPTS[it.kind]; }
  else pr.classList.add("hidden");

  // HUD
  $("hp-fill").style.width = (player.hp / player.maxHp * 100) + "%";
  $("hp-text").textContent = "生命 " + Math.ceil(player.hp) + " / " + player.maxHp;
  $("san-fill").style.width = (player.san / player.maxSan * 100) + "%";
  $("san-text").textContent = "理智 " + Math.ceil(player.san) + " / " + player.maxSan;
  $("st-depth").textContent = "回廊 " + depth;
  $("st-souls").textContent = "魂火 " + player.souls;
  $("st-room").textContent = room ? ROOM_NAMES[room.type] + (safe ? " · 安全" : "") : "";
  $("fx-vignette").classList.toggle("low", lowSan < 0.35);
  const danger = enemies.some((e) => e.alive && !e.dormant && dist2(e.x, e.z, player.x, player.z) < 9);
  audio.update(dt, lowSan, danger);
  // boss bar
  const boss = floor.boss && floor.boss.boss;
  if (boss && boss.alive && !boss.dormant && room === floor.boss) {
    $("boss-bar").classList.remove("hidden");
    $("boss-fill").style.width = (boss.hp / boss.maxHp * 100) + "%";
    $("boss-phase").textContent = ["", "第一相 · 镇殿", "第二相 · 唤铃", "第三相 · 万钟齐鸣"][boss.phase];
  } else $("boss-bar").classList.add("hidden");
  $("objective").textContent = floor.boss.cleared ? "深入之阶已开启 · 前往圣殿北侧阶梯" : "自由探索回廊 · 击败司铃圣母以深入";
}

function updateEnemies(dt) {
  for (const e of enemies) {
    if (!e.alive) continue;
    e.t += dt;
    if (e.dormant) { e.obj.rotation.y = Math.PI; continue; }
    const dx = player.x - e.x, dz = player.z - e.z; const d = Math.hypot(dx, dz);
    const roomDist = d;
    e.stun -= dt; e.cd -= dt; e.flash -= dt; e.attackAnim -= dt;
    // burn
    if (e.burn > 0) { e.burn -= dt; e.burnTick -= dt; if (e.burnTick <= 0) { e.burnTick = 0.5; hurtEnemy(e, 3, false); if (!e.alive) continue; burst(e.x, 1, e.z, 0xff7020, 3, 1.5, 0.4, 0.06); } }
    // knockback
    if (Math.abs(e.kx) + Math.abs(e.kz) > 0.05) { moveEntity(e, e.kx * dt, e.kz * dt, e.r * 0.8); e.kx *= Math.pow(0.001, dt); e.kz *= Math.pow(0.001, dt); }
    let vx = 0, vz = 0;
    const active = d < 22 && player.alive;
    if (e.stun <= 0 && active) {
      const nx = dx / (d || 1), nz = dz / (d || 1);
      let speed = e.def.speed * (1 + (depth - 1) * 0.05);
      if (e.type === "stalker") {
        // light sensitive: lantern beam burns & slows; in darkness it hunts faster
        const lit = player.lantern && d < 9 * player.mods.lightRadius;
        if (lit) { speed *= 0.55; e.burnTick -= dt * 0; if (Math.random() < dt * 3) burst(e.x, 1.4, e.z, 0xffa040, 1, 1, 0.4, 0.05); e.lightBurn = (e.lightBurn || 0) + dt; if (e.lightBurn > 0.5) { e.lightBurn = 0; hurtEnemy(e, player.mods.lightDmg > 1 ? 4 : 2, false); if (!e.alive) continue; } }
        else if (!player.lantern) speed *= 1.35;
        vx = nx * speed; vz = nz * speed;
        if (d < e.def.reach && e.cd <= 0) { e.cd = e.def.cd; e.attackAnim = 0.3; damagePlayer(e.def.dmg * (player.lantern ? 1 : 1.3), e); }
      } else if (e.type === "crawler") {
        // zigzag rush
        const side = Math.sin(e.t * 5) * 0.6;
        vx = (nx - nz * side) * speed; vz = (nz + nx * side) * speed;
        if (d < e.def.reach && e.cd <= 0) { e.cd = e.def.cd; e.attackAnim = 0.25; damagePlayer(e.def.dmg, e); }
      } else if (e.type === "bellwraith") {
        if (d > 6) { vx = nx * speed; vz = nz * speed; } else if (d < 3.5) { vx = -nx * speed; vz = -nz * speed; }
        else { vx = -nz * speed * 0.7; vz = nx * speed * 0.7; }
        if (d < e.def.reach && e.cd <= 0) {
          e.cd = e.def.cd; e.attackAnim = 0.4; audio.bell(0.35);
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0x90d0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
          p.userData.fx = true; p.position.set(e.x, 1.3, e.z); fxGroup.add(p);
          const pl = new THREE.PointLight(0x80b0ff, 3, 4); p.add(pl);
          projectiles.push({ m: p, vx: nx * 6, vz: nz * 6, life: 3, dmg: e.def.dmg, src: e, hostile: true });
        }
      } else if (e.type === "boss") {
        updateBoss(e, dt, d, nx, nz);
        vx = e.bvx || 0; vz = e.bvz || 0;
      }
      // separation
      for (const o of enemies) { if (o === e || !o.alive) continue; const dd = dist2(o.x, o.z, e.x, e.z); if (dd < e.r + o.r && dd > 0.001) { vx += (e.x - o.x) / dd * 1.5; vz += (e.z - o.z) / dd * 1.5; } }
      if (vx || vz) { moveEntity(e, vx * dt, vz * dt, e.r * 0.8); e.yaw = Math.atan2(vx, vz); if (d < 12) e.yaw = Math.atan2(dx, dz); }
    } else if (!active && e.stun <= 0) {
      // wander home slowly
    }
    // braziers repel non-boss enemies
    if (e.type !== "boss") for (const b of braziers) if (b.lit) { const bd = dist2(b.x, b.z, e.x, e.z); if (bd < 3.2 && bd > 0.01) { moveEntity(e, (e.x - b.x) / bd * 3 * dt, (e.z - b.z) / bd * 3 * dt, e.r * 0.8); } }
    // visuals
    const hover = e.type === "bellwraith" ? 0.35 + Math.sin(e.t * 2) * 0.12 : 0;
    e.obj.position.set(e.x, hover + (e.type === "crawler" ? Math.abs(Math.sin(e.t * 12)) * 0.05 : 0), e.z);
    e.obj.rotation.y = e.yaw;
    const walk = Math.sin(e.t * (e.type === "crawler" ? 14 : 6));
    if (e.parts["leg_l"]) e.parts["leg_l"].rotation.x = walk * 0.45;
    if (e.parts["leg_r"]) e.parts["leg_r"].rotation.x = -walk * 0.45;
    const sw = e.attackAnim > 0 ? Math.sin((1 - e.attackAnim / 0.3) * Math.PI) : 0;
    if (e.parts["arm_l"]) e.parts["arm_l"].rotation.x = walk * 0.25 - sw * 1.2;
    if (e.parts["arm_r"]) e.parts["arm_r"].rotation.x = -walk * 0.25 - sw * 1.2;
    if (e.parts["body"] && e.type === "stalker") e.parts["body"].rotation.x = 0.05 + Math.sin(e.t * 3) * 0.03;
    for (let i = 1; i <= 6; i++) { const lp = e.parts["limb_" + i]; if (lp) lp.rotation.x = Math.sin(e.t * 14 + i) * 0.35; }
    // hit flash
    const fl = e.flash > 0;
    for (let i = 0; i < e.mats.length; i++) { const m = e.mats[i]; if (!m.emissive) continue; if (fl) { m.emissive.setHex(0xff3020); m.emissiveIntensity = 1.5; } else if (m.userData.flashed !== false && e.wasFlash) { m.emissive.setHex(e.baseEmissive[i]); m.emissiveIntensity = 1; } }
    e.wasFlash = fl;
  }
}

function updateBoss(e, dt, d, nx, nz) {
  e.bvx = 0; e.bvz = 0;
  e.skillCd = (e.skillCd ?? 3) - dt;
  const speed = e.def.speed * (e.phase === 3 ? 1.35 : e.phase === 2 ? 1.15 : 1);
  if (e.charge) {
    e.charge.t -= dt;
    e.bvx = e.charge.dx * 11; e.bvz = e.charge.dz * 11;
    if (d < 2.6) { damagePlayer(e.def.dmg, e); e.charge = null; }
    if (e.charge && e.charge.t <= 0) e.charge = null;
    return;
  }
  if (d > e.def.reach * 0.8) { e.bvx = nx * speed; e.bvz = nz * speed; }
  if (d < e.def.reach && e.cd <= 0) {
    e.cd = e.def.cd * (e.phase === 3 ? 0.7 : 1); e.attackAnim = 0.4;
    ring(e.x, e.z, 0xff6030, e.def.reach + 1, 0.45);
    audio.bell(0.8);
    setTimeout(() => { if (e.alive && dist2(player.x, player.z, e.x, e.z) < e.def.reach + 0.8) damagePlayer(e.def.dmg, e); }, 380);
  }
  if (e.skillCd <= 0) {
    e.skillCd = e.phase === 1 ? 5 : e.phase === 2 ? 4 : 3;
    const roll = Math.random();
    if (e.phase >= 2 && roll < 0.4) {
      // summon
      const n = e.phase === 3 ? 3 : 2;
      for (let i = 0; i < n; i++) { const a = rand(TAU()); const s = spawnEnemy(pick(["crawler", "stalker"]), e.x + Math.cos(a) * 3, e.z + Math.sin(a) * 3, depth); s.room = e.room; }
      toast("圣母摇铃 · 唤来仆从", true); audio.bell(1);
    } else if (roll < 0.75) {
      // radial bells
      const count = e.phase === 3 ? 16 : 10;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU() + e.t;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }));
        p.userData.fx = true; p.position.set(e.x, 1.6, e.z); fxGroup.add(p);
        projectiles.push({ m: p, vx: Math.sin(a) * 5.5, vz: Math.cos(a) * 5.5, life: 4, dmg: 12, src: e, hostile: true });
      }
      audio.bell(1); ring(e.x, e.z, 0xffc060, 6, 0.6);
    } else {
      e.charge = { t: 0.7, dx: nx, dz: nz };
      ring(player.x, player.z, 0xff3030, 2, 0.6);
    }
  }
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    const nx = p.m.position.x + p.vx * dt, nz = p.m.position.z + p.vz * dt;
    p.m.position.x = nx; p.m.position.z = nz;
    let dead = p.life <= 0 || !inWalkable(nx, nz, 0.05);
    if (!dead && dist2(nx, nz, player.x, player.z) < 0.55 + player.radius * 0.5) { damagePlayer(p.dmg, { x: nx - p.vx, z: nz - p.vz }); burst(nx, 1, nz, 0x90c0ff, 8, 2, 0.4); dead = true; }
    if (dead) { fxGroup.remove(p.m); projectiles.splice(i, 1); }
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life -= dt;
    if (p.ring) { const t = 1 - p.life / p.max; const s = 0.3 + t * p.maxR; p.m.scale.setScalar(s); p.m.material.opacity = 0.8 * (1 - t); }
    else { p.vy -= 6 * dt; p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; if (p.m.position.y < 0.05) { p.m.position.y = 0.05; p.vy *= -0.3; } p.m.material.opacity = clamp(p.life / p.max, 0, 1); }
    if (p.fade) p.m.material.opacity = 0.7 * clamp(p.life / p.max, 0, 1);
    if (p.life <= 0) { fxGroup.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); particles.splice(i, 1); }
  }
}

function updateEnvironment(dt) {
  for (const b of braziers) {
    if (!b.lit) continue;
    const f = 0.8 + 0.15 * Math.sin(elapsed * 13 + b.phase) + 0.08 * Math.sin(elapsed * 27 + b.phase * 2) + (Math.random() < 0.03 ? -0.2 : 0);
    b.light.intensity = 48 * f;
    if (b.ember) b.ember.emissiveIntensity = 9 * f;
  }
  // ash drift around camera
  const arr = ashGeo.attributes.position.array;
  for (let i = 0; i < ASH_N; i++) {
    arr[i * 3] += Math.sin(elapsed * 0.3 + ashSeed[i]) * dt * 0.25 + dt * 0.15;
    arr[i * 3 + 1] -= dt * (0.15 + (i % 5) * 0.04);
    arr[i * 3 + 2] += Math.cos(elapsed * 0.2 + ashSeed[i]) * dt * 0.2;
    if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 9;
    const cx = camera.position.x, cz = camera.position.z - 6;
    if (arr[i * 3] - cx > 20) arr[i * 3] -= 40; if (arr[i * 3] - cx < -20) arr[i * 3] += 40;
    if (arr[i * 3 + 2] - cz > 20) arr[i * 3 + 2] -= 40; if (arr[i * 3 + 2] - cz < -20) arr[i * 3 + 2] += 40;
  }
  ashGeo.attributes.position.needsUpdate = true;
}

function updateCamera(dt) {
  if (state === "title" || state === "summary") {
    titleAngle += dt * 0.12;
    const cx = player.x, cz = player.z;
    camera.position.lerp(new THREE.Vector3(cx + Math.sin(titleAngle) * 5.2, 2.3 + Math.sin(titleAngle * 0.7) * 0.25, cz + Math.cos(titleAngle) * 5.2), 1 - Math.pow(0.01, dt));
    camera.lookAt(cx, 1.3, cz);
    lanternLight.position.set(cx - 1.5, 2.8, cz - 1.5); lanternLight.target.position.set(cx, 0.8, cz);
    lanternLight.intensity = 140 * (0.9 + 0.1 * Math.sin(elapsed * 15));
    lanternFill.position.set(cx, 2.0, cz); lanternFill.intensity = 10;
    if (playerObj) { playerObj.position.set(player.x, 0, player.z); playerObj.rotation.y = titleAngle + Math.PI; playerObj.visible = true; }
    if (fpGroup) fpGroup.visible = false;
    return;
  }

  const cfx = Math.sin(camYaw), cfz = Math.cos(camYaw);
  const crx = -cfz, crz = cfx;
  const san = player.san / player.maxSan;
  const shakeAmt = (!player.lantern ? 0.018 : 0) + (san < 0.4 ? (0.4 - san) * 0.08 : 0) + (player.hurtT > 0 ? 0.09 : 0);

  if (camMode === "first") {
    const moving = Math.hypot(player.vx, player.vz) > 0.5;
    const headBob = moving ? Math.sin(player.bob) * 0.045 : 0;
    camera.position.set(
      player.x + (shakeAmt ? rand(-shakeAmt, shakeAmt) : 0),
      1.62 + headBob + (shakeAmt ? rand(-shakeAmt, shakeAmt) : 0),
      player.z
    );
    camTarget.set(player.x + cfx * 8.0, 1.58 + camPitch * 5.2, player.z + cfz * 8.0);
    camera.lookAt(camTarget);
    camera.rotation.z += !player.lantern ? Math.sin(elapsed * 0.8) * 0.01 : 0;
    return;
  }

  // Third-person over-the-shoulder with wall-collision pullback
  const maxDist = 3.45;
  const shoulderOff = 0.42;
  const anchorX = player.x + crx * shoulderOff;
  const anchorZ = player.z + crz * shoulderOff;
  // Find maximum safe distance inside walkable dungeon space (never clips behind walls)
  let safeDist = maxDist;
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const d = (maxDist * i) / steps;
    const sx = anchorX - cfx * d;
    const sz = anchorZ - cfz * d;
    if (!inWalkable(sx, sz, 0.42) || blockedByCollider(sx, sz, 0.22)) {
      safeDist = Math.max(0.75, (maxDist * (i - 1)) / steps);
      break;
    }
  }
  const distRate = safeDist < camCurDist ? 0.00005 : 0.008;
  camCurDist = lerp(camCurDist, safeDist, 1 - Math.pow(distRate, dt));

  const desiredX = anchorX - cfx * camCurDist;
  const desiredY = clamp(2.02 - camPitch * 0.85, 1.55, WALL_H - 0.65);
  const desiredZ = anchorZ - cfz * camCurDist;
  const smooth = 1 - Math.pow(0.00008, dt);
  camera.position.set(
    lerp(camera.position.x, desiredX, smooth) + (shakeAmt ? rand(-shakeAmt, shakeAmt) : 0),
    lerp(camera.position.y, desiredY, smooth) + (shakeAmt ? rand(-shakeAmt, shakeAmt) : 0),
    lerp(camera.position.z, desiredZ, smooth)
  );
  camTarget.set(
    player.x + cfx * 6.0 + crx * 0.30,
    1.42 + camPitch * 4.2,
    player.z + cfz * 6.0 + crz * 0.30
  );
  camera.lookAt(camTarget);
  camera.rotation.z += !player.lantern ? Math.sin(elapsed * 0.8) * 0.009 : 0;
}

let fpsAcc = 0, fpsN = 0;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;
  elapsed += dt;
  const active = state === "playing" && !(portrait && !portraitDismissed);
  if (active) {
    runTime += dt;
    updatePlayer(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
  }
  if (state !== "loading") {
    updateParticles(dt);
    updateEnvironment(dt);
    updateCamera(dt);
    updateDamageTexts(dt);
    if (state === "playing" || state === "modal" || state === "paused") drawMinimap();
    renderer.render(scene, camera);
  }
  // clear edge-triggered inputs when not active
  if (!active) { input.attack = input.dash = input.lantern = input.interact = input.swap = false; }
}

// ------------------------------------------------------------------ boot
(async function boot() {
  checkOrientation();
  try {
    await loadModels();
  } catch (e) {
    $("loading-text").textContent = "资源加载失败：" + (e && e.message ? e.message : e);
    console.error(e);
    return;
  }
  audio.setMuted(meta.muted);
  $("btn-mute").textContent = "声音：" + (meta.muted ? "关" : "开");
  showTitle();
  $("loading").classList.add("done");
  setTimeout(() => $("loading").remove(), 700);
  frame();
  window.__game = { player, enemies, get state() { return state; }, get floor() { return floor; }, get camMode() { return camMode; }, get camYaw() { return camYaw; }, setCamMode, toggleCamMode, startRun, renderer, scene, camera, models, canStand, moveEntity };
})();
