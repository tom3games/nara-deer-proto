// 試作E「転がるせんべいを追え」: 奈良の鹿になって、坂道を転がっていく鹿せんべいを追いかける
import { THREE, makeStage, loadDeer, Herd, guards, rng, clamp, $, show, hideLoad, loop, project } from '../shared/common.js'
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js'
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js'
import { clone as skClone } from '../lib/utils/SkeletonUtils.js'
window.__jsUp = true
guards()

// ---- 文言 ----
const L = {
  ja: { sub: '奈良の鹿になって', name: '転がる<br>せんべいを追え', k1: 'なぞる', v1: '左右に寄る', k2: 'タップ', v2: 'ぴょんと跳ぶ（追いつける）', k3: '赤信号', v3: '鹿は止まる。<br>せんべいは止まらない', start: '追いかける', credit: '鹿・人・車の3D: Quaternius / Kenney（CC0）。音: Wikimedia Commons ほか（CC0・PD）', eaten: '食べた', ran: '走った', mai: '枚', caution: '奈良の道では、鹿の飛び出しにご注意を。', retry: 'もう一回', back: '試作の一覧へ', loading: 'せんべいが転がっていく',
    hint1: '左右になぞって寄る<br>タップで跳ぶ', hintWait: '赤のうちにタップで飛び出す<br>待てば青で渡る', got: 'パリッ', drop: 'あっ',
    crush: '粉々', crushS: '車にひかれた', gutter: '溝に落ちた', far: '見失った', rival: 'ほかの鹿に食べられた', flipped: 'プーッ　ひっくり返った', flippedS: 'その間に、せんべいは行ってしまった', away: 'どこかへ転がっていった', honk: 'プーッ', flip: 'ひっくり返った', rtitle: '食べたせんべい', dist: m => `走った距離 ${m}m`, wait: 'まって', go: 'わたれ',
    ranks: ['せんべいは遠く', 'ひと口だけ', '追いかけ上手', '坂の鹿', '奈良いちばんの健脚'], cap: '奈良の道で', share: (n, m) => `奈良の鹿になって、転がるせんべいを${n}枚食べた（${m}m走った）` },
  en: { sub: 'You are a Nara deer', name: 'Chase the<br>Rolling Cracker', k1: 'Drag', v1: 'Move left / right', k2: 'Tap', v2: 'Leap forward', k3: 'Red light', v3: 'Deer stop. Crackers do not.', start: 'Chase it', credit: '3D: Quaternius / Kenney (CC0). Sounds: Wikimedia Commons etc. (CC0/PD)', eaten: 'Eaten', ran: 'Meters', mai: '', caution: 'In Nara, watch out for deer on the road.', retry: 'Again', back: 'All prototypes', loading: 'A cracker is rolling away',
    hint1: 'Drag to steer<br>Tap to leap', hintWait: 'Tap to dash on red<br>or wait for green', got: 'Crunch', drop: 'Oops',
    crush: 'Crushed', crushS: 'run over by a car', gutter: 'Into the gutter', far: 'Lost it', rival: 'Another deer got it', flipped: 'HONK! Flipped over', flippedS: 'and the cracker rolled away', away: 'Rolled away', honk: 'HONK', flip: 'Flipped over', rtitle: 'Crackers eaten', dist: m => `${m} m run`, wait: 'WAIT', go: 'GO',
    ranks: ['So far away', 'One bite', 'Good chaser', 'Hill deer', 'Fastest legs in Nara'], cap: 'on a Nara street', share: (n, m) => `I was a Nara deer and ate ${n} rolling deer crackers (${m} m).` },
}
let lang = /^ja/.test(navigator.language || 'ja') ? 'ja' : 'en'
try { const q = new URLSearchParams(location.search).get('lang'); if (q === 'en' || q === 'ja') lang = q } catch (e) {}
const T = k => L[lang][k]
function applyLang() {
  document.documentElement.lang = lang
  for (const el of document.querySelectorAll('[data-t]')) { const v = L[lang][el.dataset.t]; if (typeof v === 'string') el.innerHTML = v }
  $('#lang').textContent = lang === 'ja' ? 'EN' : 'JA'
}
applyLang()
$('#lang').addEventListener('click', () => { lang = lang === 'ja' ? 'en' : 'ja'; applyLang(); if (S && S.over) fillResult() })
let muted = false
$('#mute').addEventListener('click', () => { muted = !muted; Snd.setMute(muted); $('#mutewave').style.opacity = muted ? 0 : 1 })

// ---- 舞台 ----
const stage = makeStage({ fov: 60, far: 190, fog: [0xd9e2da, 45, 150], bg: 0xd3e0e2 })
const { scene, camera, renderer } = stage
const lam = c => new THREE.MeshLambertMaterial({ color: c })
let loaded = 0; const TOTAL = 9
const prog = () => { loaded++; const b = $('#loadbar'); if (b) b.style.width = Math.round(loaded / TOTAL * 100) + '%' }

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t
}
const tr = rng(3)
const stoneTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8f8b80'; g.fillRect(0, 0, w, h)
  let y = 0
  while (y < h) { const rh = 30 + tr() * 26; let x = -tr() * 40; while (x < w) { const rw = 40 + tr() * 50, l = 62 + tr() * 14; g.fillStyle = `hsl(${38 + tr() * 14},${8 + tr() * 8}%,${l}%)`; g.fillRect(x + 2, y + 2, rw - 4, rh - 4); x += rw } y += rh }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(60,50,40,${tr() * 0.12})`; g.fillRect(tr() * w, tr() * h, 2, 2) }
}, 2, 4)
const asphaltTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5b5d5f'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 5000; i++) { const l = 28 + tr() * 30; g.fillStyle = `hsla(30,4%,${l}%,.5)`; g.fillRect(tr() * w, tr() * h, 1 + tr() * 2, 1 + tr() * 2) }
}, 2, 4)
const grassTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#a7ad6b'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 2600; i++) { const l = 44 + tr() * 22, hh = 52 + tr() * 30; g.fillStyle = `hsla(${hh},${28 + tr() * 22}%,${l}%,.42)`; g.fillRect(tr() * w, tr() * h, 2 + tr() * 3, 2 + tr() * 5) }
}, 8, 4)
const woodTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#4b3424'; g.fillRect(0, 0, w, h)
  for (let x = 0; x < w; x += 8) { g.fillStyle = '#6a4a31'; g.fillRect(x, 0, 4, h) }
  g.fillStyle = '#3a281b'; g.fillRect(0, 60, w, 6)
}, 2, 1)

// 共通の形
const G = {
  plane: (w, l) => new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, 0, -l / 2),
}
// 石灯籠（台・竿・火袋・笠・宝珠）を1つの形に
const lanternGeo = (() => {
  const parts = [
    new THREE.CylinderGeometry(0.42, 0.48, 0.3, 6).translate(0, 0.15, 0),
    new THREE.CylinderGeometry(0.15, 0.17, 1.0, 8).translate(0, 0.8, 0),
    new THREE.CylinderGeometry(0.34, 0.3, 0.12, 6).translate(0, 1.36, 0),
    new THREE.BoxGeometry(0.42, 0.42, 0.42).translate(0, 1.62, 0),
    new THREE.ConeGeometry(0.62, 0.42, 6).translate(0, 2.04, 0),
    new THREE.SphereGeometry(0.11, 8, 6).translate(0, 2.3, 0),
  ].map(g => g.toNonIndexed())
  return mergeGeometries(parts)
})()
const lanternMat = lam(0x9d978a)
const treeTrunk = new THREE.CylinderGeometry(0.22, 0.32, 2.4, 6).translate(0, 1.2, 0)
const treeCone = new THREE.ConeGeometry(1.6, 4.6, 7).translate(0, 4.4, 0)
const treeBall = new THREE.IcosahedronGeometry(2.1, 0).translate(0, 4.0, 0)
const M = { trunk: lam(0x5a4026), sugi: lam(0x2f5a3a), leaf: lam(0x8c7a3a), curb: lam(0xb8b3a8), side: lam(0xa9a59b), white: lam(0xf2f2ee), gutter: lam(0x2c2a26), roof: lam(0x4a4a4e), wall: lam(0xe9e1cf), pole: lam(0x8a8d90), dark: lam(0x232426), wood: new THREE.MeshLambertMaterial({ map: woodTex }) }
const MAT = {
  stone: new THREE.MeshLambertMaterial({ map: stoneTex }),
  asphalt: new THREE.MeshLambertMaterial({ map: asphaltTex }),
  grass: new THREE.MeshLambertMaterial({ map: grassTex }),
}

// ---- 素材の読み込み ----
const baked = await loadDeer('../'); prog()
const herd = new Herd(scene, baked, 80)
// 影の丸（坂なので地面の高さに置く）
const shadows = (() => {
  const im = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1d2410, transparent: true, opacity: 0.3, depthWrite: false }), 80)
  im.frustumCulled = false; im.count = 0; im.renderOrder = 1; scene.add(im)
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3()
  return { update(list) { let n = 0; for (const d of list) { if (d.hidden || d.roll || n >= 80) continue; p.set(d.x, (S ? H(d.z) : 0) + 0.03, d.z); sc.set(0.5 * d.s, 1, 0.95 * d.s); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, d.yaw || 0); m.compose(p, q, sc); im.setMatrixAt(n++, m) } im.count = n; im.instanceMatrix.needsUpdate = true } }
})()
const gl = new GLTFLoader()
// fetch で丸ごと受け取ってから組み立てる（GLTFLoader.load の途中経過の読み方だと、Chromium が受け取り済みの通信を ERR_ABORTED と記録した）
const loadGLB = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer() }).then(ab => new Promise((ok, ng) => gl.parse(ab, url.replace(/[^/]*$/, ''), g => { prog(); ok(g) }, ng)))
const CAR_NAMES = ['sedan', 'taxi', 'van', 'delivery', 'hatchback-sports', 'suv']
const [manG, womanG, ...carGs] = await Promise.all([loadGLB('../assets/people/man.glb'), loadGLB('../assets/people/woman.glb'), ...CAR_NAMES.map(n => loadGLB(`../assets/cars/${n}.glb`))])
// 車: 長さ 4.2m・前が +X に向くように包む
const CAR_PROTOS = carGs.map(g => {
  const o = g.scene; const bb = new THREE.Box3().setFromObject(o), sz = new THREE.Vector3(); bb.getSize(sz)
  const longX = sz.x > sz.z, len = Math.max(sz.x, sz.z), sc = 4.2 / len
  const inner = new THREE.Group(); inner.add(o); o.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2)
  inner.scale.setScalar(sc); if (!longX) inner.rotation.y = Math.PI / 2   // Kenney の車は +Z が前 → +X へ
  const wrap = new THREE.Group(); wrap.add(inner); return { obj: wrap, width: (longX ? sz.z : sz.x) * sc }
})
// 人: 背 1.7m
function personProto(g) {
  const bb = new THREE.Box3().setFromObject(g.scene), sz = new THREE.Vector3(); bb.getSize(sz)
  return { g, sc: 1.68 / sz.y, clips: Object.fromEntries(g.animations.map(a => [a.name, a])) }
}
const PEOPLE = [personProto(manG), personProto(womanG)]
for (const p of PEOPLE) p.g.scene.traverse(o => { if (o.isMesh) o.frustumCulled = false })

// ---- 音 ----
Snd.def({
  ok: '../snd/ok.mp3', ng: '../snd/ng.mp3', step: ['../snd/step1.mp3', '../snd/step2.mp3'],
  horn: ['../snd/e_horn1.mp3', '../snd/e_horn2.mp3'], crunch: ['../snd/e_crunch1.mp3', '../snd/e_crunch2.mp3', '../snd/e_crunch3.mp3'],
  crack: ['../snd/e_crack1.mp3', '../snd/e_crack2.mp3'], carpass: '../snd/e_carpass.mp3', leap: ['../snd/e_leap1.mp3', '../snd/e_leap2.mp3'], bonk: '../snd/e_bonk.mp3',
})
const sfx = (n, o) => { if (!S || !S.sim) Snd.play(n, o) }

// ---- 道（20m ごとの区切り） ----
const CH = 20
const TYPE = { sando: { s: 0.07, acc: 0.85 }, town: { s: 0.045, acc: 0.55 }, cross: { s: 0, acc: -0.6 } }
let S = null
function chunkAt(z) { const i = Math.max(0, Math.floor(-z / CH)); ensure(i); return S.chunks[i] }
function H(z) { const c = chunkAt(z); return c.h0 - c.s * Math.max(0, c.z0 - z) }
function ensure(i) {
  while (S.chunks.length <= i) {
    const k = S.chunks.length, prev = S.chunks[k - 1], R = S.R
    let type
    if (k < 4) type = 'sando'
    else if (k === 4) type = 'town'
    else if (prev.type === 'cross') type = R() < 0.25 ? 'sando' : 'town'
    else if (prev.type === 'town' && S.chunks[k - 2].type !== 'cross') type = 'cross'
    else type = R() < 0.55 ? 'cross' : 'town'
    const c = { i: k, type, z0: -k * CH, h0: prev ? prev.h0 - prev.s * CH : 0, s: TYPE[type].s, acc: TYPE[type].acc, obs: [], steps: [], bumps: [], gutter: 0, built: null, deco: [] }
    const diff = Math.min(4, k / 5)
    if (type === 'sando') {
      for (let d = 2.5; d < CH; d += 5) for (const sx of [-1, 1]) c.obs.push({ x: sx * 4.05, z: c.z0 - d, r: 0.45, kind: 'lantern' })
      if (k > 1) { const n = Math.floor(R() * (1 + diff * 0.6)); for (let j = 0; j < n; j++) c.steps.push(c.z0 - 4 - R() * 13) }
      if (k > 0) { const n = Math.floor(R() * (1.2 + diff * 0.7)); for (let j = 0; j < n; j++) c.obs.push(tourist(c, (R() - 0.5) * 5.4, c.z0 - 3 - R() * 15, R() < 0.35 + diff * 0.08 ? (R() < 0.5 ? -1 : 1) * (0.7 + R() * 0.5) : 0)) }
    } else if (type === 'town') {
      c.gutter = R() < 0.6 ? (R() < 0.5 ? -1 : 1) : 0
      if (R() < 0.6) c.bumps.push(c.z0 - 3 - R() * 14)
      const n = Math.floor(R() * (0.6 + diff * 0.5)); for (let j = 0; j < n; j++) c.obs.push(tourist(c, (R() - 0.5) * 5, c.z0 - 3 - R() * 15, (R() < 0.5 ? -1 : 1) * (0.8 + R() * 0.5)))
    } else {
      // 横断歩道（d 8.5〜15.5 が交わる車道）。手前の車線は左へ、奥の車線は右へ（左側通行）
      c.cross = { zNear: c.z0 - 8.5, zFar: c.z0 - 15.5, zStop: c.z0 - 7.7, off: R() * 11, lanes: [{ z: c.z0 - 10.25, dir: -1, cars: [], next: R() * 1.5 }, { z: c.z0 - 13.75, dir: 1, cars: [], next: R() * 1.5 }], dens: 1 + diff * 0.22 }
      c.steps.push(c.cross.zNear, c.cross.zFar)
    }
    S.chunks.push(c)
  }
}
function tourist(c, x, z, vx) { return { x, z, r: 0.38, kind: 'tourist', vx, who: Math.floor(S.R() * 2), flinch: 0, obj: null, chunk: c } }

// 交差点の信号。go=鹿が渡れる。cars=車が動いてよい
// 1周11秒: 鹿の青3.6・点滅1.2・全赤0.5・車が流れる5.2・全赤0.5
const CYC = 11, GO = 3.6, BLINK = 4.8, CARS_END = CYC - 0.5
function sig(cr, t) { const tt = (t + cr.off) % CYC; return { go: tt < GO, blink: tt >= GO && tt < BLINK, cars: tt > BLINK + 0.5 && tt < CARS_END, left: tt < GO ? GO - tt : tt < BLINK ? BLINK - tt : CYC - tt, frac: tt < GO ? (GO - tt) / GO : tt < BLINK ? 0 : (CYC - tt) / (CYC - BLINK) } }

// 区切りの絵を作る
function build(c) {
  const g = new THREE.Group(); g.position.set(0, c.h0, c.z0); g.rotation.x = -Math.atan(c.s)
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m }
  add(G.plane(90, CH), MAT.grass, 0, -0.02, 0)
  if (c.type === 'sando') {
    add(G.plane(7.6, CH), MAT.stone, 0, 0.01, 0)
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.25, 0.14, CH).translate(0, 0.07, -CH / 2), M.curb, sx * 3.92, 0, 0)
    const lan = c.obs.filter(o => o.kind === 'lantern'), im = new THREE.InstancedMesh(lanternGeo, lanternMat, lan.length + 4)
    const m4 = new THREE.Matrix4(); let n = 0
    for (const o of lan) { m4.makeTranslation(o.x, 0, o.z - c.z0); im.setMatrixAt(n++, m4) }
    im.count = n; g.add(im)
    for (const z of c.steps) add(new THREE.BoxGeometry(7.6, 0.16, 0.5).translate(0, 0.08, 0), M.curb, 0, 0, z - c.z0)
    // 木
    const R = rng(c.i * 31 + 7)
    for (let j = 0; j < 9; j++) {
      const sx = R() < 0.5 ? -1 : 1, x = sx * (6.5 + R() * 14), z = -R() * CH, s = 0.8 + R() * 0.7, sugi = R() < 0.6
      add(treeTrunk, M.trunk, x, 0, z).scale.setScalar(s); add(sugi ? treeCone : treeBall, sugi ? M.sugi : M.leaf, x, 0, z).scale.setScalar(s)
    }
    if (c.i === 0) {   // せんべい売りの屋台
      const st = new THREE.Group(); st.position.set(-5.6, 0, -9)
      const tb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 2.2), M.wood); tb.position.y = 0.45; st.add(tb)
      const cv = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 2.6), lam(0xb3392b)); cv.position.y = 2.1; st.add(cv)
      for (const [x, z] of [[-0.55, -1.1], [0.55, -1.1], [-0.55, 1.1], [0.55, 1.1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.1, 0.07), M.wood); p.position.set(x, 1.05, z); st.add(p) }
      for (let j = 0; j < 6; j++) { const s = senbeiMesh(0.16); s.rotation.z = Math.PI / 2; s.position.set(0, 0.93 + j * 0.03, -0.6 + j * 0.25); st.add(s) }
      g.add(st)
    }
  } else {
    add(G.plane(7.6, CH), MAT.asphalt, 0, 0.01, 0)
    const isX = c.type === 'cross', X = c.cross
    const segs = isX ? [[0, 8.5], [15.5, CH]] : [[0, CH]]
    for (const [a, b] of segs) for (const sx of [-1, 1]) {
      const gut = c.gutter === sx
      if (gut) add(new THREE.BoxGeometry(0.55, 0.02, b - a).translate(0, 0.02, -(a + b) / 2), M.gutter, sx * 3.95, 0, 0)
      add(new THREE.BoxGeometry(2.2, 0.16, b - a).translate(0, 0.08, -(a + b) / 2), M.side, sx * (gut ? 5.3 : 5.0), 0, 0)
      // 町家
      const R = rng(c.i * 17 + (sx > 0 ? 3 : 9))
      for (let z = a + 0.5; z < b - 2; z += 4.5 + R() * 2) {
        const len = Math.min(b - 0.5 - z, 4 + R() * 2), hgt = 4 + R() * 1.6
        add(new THREE.BoxGeometry(4.5, hgt, len).translate(0, hgt / 2, -z - len / 2), R() < 0.5 ? M.wood : M.wall, sx * 8.7, 0, 0)
        const roof = add(new THREE.CylinderGeometry(0.01, 3.2, 1.4, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1, 1, len / 1.0).translate(0, hgt + 0.55, -z - len / 2), M.roof, sx * 8.7, 0, 0)
        roof.scale.z = 1
      }
      // 電柱
      add(new THREE.CylinderGeometry(0.12, 0.15, 8, 6).translate(0, 4, 0), M.pole, sx * 4.6, 0, -(a + 2))
    }
    if (isX) {
      add(new THREE.PlaneGeometry(160, 7).rotateX(-Math.PI / 2), MAT.asphalt, 0, 0.012, -12)
      for (let x = -3.3; x <= 3.3; x += 0.9) add(new THREE.PlaneGeometry(0.45, 6.4).rotateX(-Math.PI / 2), M.white, x, 0.03, -12)
      for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(76, 0.12).rotateX(-Math.PI / 2), lam(0xe8c547), sx * 42, 0.03, -12)
      for (const [sx, zz] of [[1, -10.25], [-1, -13.75]]) add(new THREE.PlaneGeometry(0.4, 3.3).rotateX(-Math.PI / 2), M.white, sx * 4.3, 0.03, zz)
      // 信号: 鹿の向きの歩行者信号と、車の信号
      const pole = (x, z) => add(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6).translate(0, 1.8, 0), M.pole, x, 0, z)
      pole(-4.3, -16.2); pole(4.3, -7.8)
      const box = add(new THREE.BoxGeometry(0.42, 0.9, 0.22), M.dark, -4.3, 3.0, -16.0)
      const red = add(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0x401010 }), -4.3, 3.22, -15.88)
      const blue = add(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0x0d3a33 }), -4.3, 2.8, -15.88)
      const cbox = add(new THREE.BoxGeometry(0.3, 0.32, 1.05), M.dark, 4.3, 3.4, -7.8)
      const cl = [0x2fd3b4, 0xffc23a, 0xff3b2a].map((col, j) => add(new THREE.PlaneGeometry(0.26, 0.26).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col }), 4.46, 3.4, -7.8 - 0.33 + j * 0.33))
      c.lamps = { red, blue, cl }
      void box; void cbox
    }
  }
  scene.add(g); c.built = g
  // 野良の鹿（芝の上・参道だけ）
  if (c.type === 'sando') { const R = rng(c.i * 7 + 1); for (let j = 0; j < 2; j++) { const sx = R() < 0.5 ? -1 : 1, z = c.z0 - R() * CH; c.deco.push(herd.add({ x: sx * (5.5 + R() * 5), z, y: 0, yaw: R() * 6.28, pose: R() < 0.5 ? 'eat2' : 'idle', s: 1.2 + R() * 0.25, tint: 0.9 + R() * 0.15, fixY: true })) } }
}
function unbuild(c) {
  if (c.built) { scene.remove(c.built); c.built = null }
  for (const d of c.deco) { const k = herd.deer.indexOf(d); if (k >= 0) herd.deer.splice(k, 1) }
  c.deco = []
  for (const o of c.obs) if (o.obj) { scene.remove(o.obj); o.obj = null }
  if (c.cross) for (const ln of c.cross.lanes) for (const car of ln.cars) if (car.obj) { scene.remove(car.obj); car.obj = null }
}

// ---- せんべい ----
function senbeiMesh(r = 0.2) {
  const g = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.22, 18), lam(0xcfa45c)); g.add(disc)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, r * 0.07, 4, 18).rotateX(Math.PI / 2), lam(0xa87a36)); g.add(ring)
  for (const sy of [1, -1]) { const dot = new THREE.Mesh(new THREE.CircleGeometry(r * 0.22, 10).rotateX(-sy * Math.PI / 2), lam(0x9a6a2c)); dot.position.y = sy * r * 0.115; g.add(dot) }
  return g
}
const sb = new THREE.Group(); const sbDisc = senbeiMesh(0.28); sbDisc.rotation.z = Math.PI / 2; const sbSpin = new THREE.Group(); sbSpin.add(sbDisc); sb.add(sbSpin); scene.add(sb); sb.visible = false
const sbShadow = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1d2410, transparent: true, opacity: 0.3, depthWrite: false })); scene.add(sbShadow)
// かけら（ひかれた時）
const crumbs = []
const crumbGeo = new THREE.BoxGeometry(0.09, 0.03, 0.07), crumbMat = lam(0xcfa45c)
function burst(x, y, z) {
  for (let j = 0; j < 16; j++) { const m = new THREE.Mesh(crumbGeo, crumbMat); m.position.set(x, y + 0.1, z); scene.add(m); const a = Math.random() * 6.28, sp = 1.5 + Math.random() * 3; crumbs.push({ m, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 2 + Math.random() * 3, life: 2.5 }) }
}

function vBase(k) { return 5.2 + 0.35 * k }
function vMax(k) { return 5.6 + 0.45 * k }
function spawnSenbei(fromTourist = true) {
  const d = S.deer, side = S.R() < 0.5 ? -1 : 1
  let z = d.z - 9
  const c = chunkAt(z); if (c.cross && z < c.cross.zNear + 1 && z > c.cross.zFar - 1) z = c.cross.zFar - 1.5
  const x = side * 2.6
  if (fromTourist) { const t = tourist(chunkAt(z), x, z, 0); t.dropper = true; t.r = 0.36; chunkAt(z).obs.push(t); t.waveT = 1.6 }
  S.s = { x: x - side * 0.5, z: z + 0.2, y: 1.05, vy: 0.6, v: vBase(S.k) * 0.6, vx: -side * 0.6, lean: -side * 0.12, roll: 0, flat: false, slowT: 0, dead: false, wob: 1 + 0.3 * S.k, t: 0 }
  if (!S.sim) { msg(T('drop'), 700) }
}

// ---- 鹿（自分） ----
const RUN = 5.2, LEAP_V = 11, LEAP_T = 0.5, LEAP_CD = 0.3, STA_COST = 0.4, STA_REGEN = 0.24
function newDeer() { return { x: 0, z: 0, y: 0, v: 0, st: 'idle', t: 0, cd: 0, trip: 0, goRed: null, roll: 0, ph: 0, steer: 0, sta: 1 } }

// ---- 開始・終わり ----
const deerMesh = { me: null }
function start(seed, opt = {}) {
  if (S) for (const c of S.chunks) unbuild(c)
  for (const cr of crumbs) scene.remove(cr.m); crumbs.length = 0
  herd.deer.length = 0
  seed = seed ?? (Date.now() & 0xffffff)
  S = { R: rng(seed), seed, t: 0, chunks: [], deer: newDeer(), s: null, k: 0, eaten: 0, misses: 0, why: [], over: false, sim: !!opt.sim, steerX: 0, nextAt: 1.2, hint1: 0, waitHinted: false, photo: null, photoCap: '', snapAt: -1, camx: 0, camz: 6, snap: [], events: [] }
  ensure(10)
  deerMesh.me = herd.add({ x: 0, z: 0, y: 0, yaw: Math.PI, pose: 'idle', s: 1.35, tint: 1.04 })
  // 最初のせんべい: 屋台の前の人が落とす
  S.k = 0; S.nextAt = 1.0; S.firstDrop = true
  if (opt.preview) { S.preview = true; for (const c of S.chunks) if (c.z0 > -160) build(c); return }
  if (!S.sim) {
    Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.22); Snd.loop('city', '../snd/e_city.mp3', 0.16)
    show('none'); for (const id of ['#hud', '#pad', '#lives']) $(id).hidden = false; $('#topbtn').hidden = true
    setLives(); $('#hEat').textContent = '0'; $('#hDist').textContent = '0'
    hint(T('hint1')); $('#finger').hidden = false; S.hint1 = 5
  }
}
function setLives() { [...$('#lives').children].forEach((e, i) => e.classList.toggle('x', i >= 3 - S.misses)) }
function hint(t) { const h = $('#hint'); h.innerHTML = t || ''; h.hidden = !t }
function msg(t, ms = 900, small = '') { const m = $('#msg'); m.innerHTML = t + (small ? `<small>${small}</small>` : ''); m.classList.add('on'); clearTimeout(msg.t); msg.t = setTimeout(() => m.classList.remove('on'), ms) }

function eat() {
  const s = S.s; s.dead = true; S.s = null; S.eaten++; S.k++
  S.deer.st = 'eat'; S.deer.t = 0.8; S.deer.v = 0
  S.nextAt = S.t + 0.9; S.events.push(['eat', S.t])
  sfx('crunch', { vol: 0.9 }); sfx('ok', { vol: 0.35, rate: 1.3 })
  if (!S.sim) { $('#hEat').textContent = S.eaten; msg(T('got'), 600); if (!S.photo || S.photoKind === 'eat') { S.snapAt = S.t + 0.15; S.snapKind = 'eat'; S.snapCap = T('got') } }
}
function lose(why) {
  const s = S.s; if (!s || s.dead) return
  s.dead = true; S.misses++; S.why.push(why); S.events.push([why, S.t])
  if (why === 'crush') { if (!S.sim) burst(s.x, H(s.z), s.z); sfx('crack', { vol: 0.9 }) }
  sfx('ng', { vol: 0.5 })
  if (!S.sim) { setLives(); msg(T(why), 1500, L[lang][why + 'S'] || ''); S.snapAt = S.t + (why === 'crush' ? 0.18 : why === 'flipped' ? 0.7 : 0.05); S.snapKind = why; S.snapCap = why === 'flipped' ? T('flip') : T(why); S.snapKindLock = true }
  S.lostS = s; S.lostAt = S.t; S.s = null
  if (S.misses >= 3) { S.endAt = S.t + 1.8 } else S.nextAt = S.t + 1.3
}
function end() {
  if (S.over) return; S.over = true
  S.result = { eaten: S.eaten, dist: Math.round(-S.deer.z), why: S.why.slice(), t: Math.round(S.t) }
  window.__ndEResult = S.result
  if (S.sim) return
  for (const id of ['#hud', '#pad', '#lives', '#sig', '#tag', '#finger']) $(id).hidden = true
  hint('')
  fillResult(); makeShare()
  setTimeout(() => { show('result'); $('#topbtn').hidden = false }, 300)
}
function rankOf(n) { return n >= 8 ? 4 : n >= 5 ? 3 : n >= 2 ? 2 : n >= 1 ? 1 : 0 }
function fillResult() {
  const r = S.result; if (!r) return
  $('#rtitle').textContent = T('rtitle'); $('#rcount').textContent = r.eaten; $('#rdist').textContent = L[lang].dist(r.dist)
  $('#rrank').textContent = L[lang].ranks[rankOf(r.eaten)]
  $('#rcap').textContent = S.photoCap || T('cap')
  if (S.photo) $('#rphoto').src = S.photo
}
// 共有の画像（縦 1080x1350）
let shareBlob = null
function makeShare() {
  shareBlob = null
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d')
  g.fillStyle = '#2a2320'; g.fillRect(0, 0, 1080, 1350)
  const draw = img => {
    g.save(); g.translate(540, 520); g.rotate(-0.03); g.fillStyle = '#fbf7ee'; g.fillRect(-470, -390, 940, 800)
    if (img) { const iw = 900, ih = 675, ar = img.width / img.height; let sw = img.width, sh = img.height, sx = 0, sy = 0; if (ar > iw / ih) { sw = img.height * iw / ih; sx = (img.width - sw) / 2 } else { sh = img.width * ih / iw; sy = (img.height - sh) / 2 } g.drawImage(img, sx, sy, sw, sh, -450, -370, iw, ih) }
    g.fillStyle = '#7a6a50'; g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.fillText(S.photoCap || T('cap'), 0, 370); g.restore()
    g.fillStyle = '#fff3d6'; g.textAlign = 'left'; g.font = '900 64px "Hiragino Mincho ProN","Yu Mincho",serif'
    g.fillText(lang === 'ja' ? '転がるせんべいを追え' : 'Chase the Rolling Cracker', 70, 1050)
    g.font = '900 120px "Hiragino Mincho ProN",serif'; g.fillStyle = '#f0d38c'; g.fillText(`${S.result.eaten}${lang === 'ja' ? '枚' : ''}`, 70, 1190)
    g.font = '700 44px sans-serif'; g.fillStyle = '#fff3d6'; g.fillText(L[lang].dist(S.result.dist) + '  ' + L[lang].ranks[rankOf(S.result.eaten)], 70, 1270)
    c.toBlob(b => { shareBlob = b }, 'image/png')
  }
  if (S.photo) { const im = new Image(); im.onload = () => draw(im); im.onerror = () => draw(null); im.src = S.photo } else draw(null)
}
$('#share').addEventListener('click', async () => {
  const url = location.origin + location.pathname, text = L[lang].share(S.result.eaten, S.result.dist)
  try { if (shareBlob && navigator.canShare) { const f = new File([shareBlob], 'senbei.png', { type: 'image/png' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: text + ' ' + url }); return } } } catch (e) { if (e && e.name === 'AbortError') return }
  window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url), '_blank')
})

// ---- 入力（指1本: 左右になぞる・タップ） ----
const pad = $('#pad'); let fp = null
pad.addEventListener('pointerdown', e => {
  if (!S || S.over || fp) return; e.preventDefault()
  fp = { id: e.pointerId, x0: e.clientX, s0: S.steerX, t0: performance.now(), moved: false }; try { pad.setPointerCapture(e.pointerId) } catch (er) {}
})
pad.addEventListener('pointermove', e => {
  if (!fp || e.pointerId !== fp.id || !S) return
  const dx = e.clientX - fp.x0; if (Math.abs(dx) > 9) fp.moved = true
  S.steerX = clamp(fp.s0 + dx * 11 / Math.max(320, innerWidth), -3.3, 3.3)
})
function padUp(e) { if (!fp || e.pointerId !== fp.id) return; const f = fp; fp = null; if (!f.moved && performance.now() - f.t0 < 350) tap() }
pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', e => { if (fp && e.pointerId === fp.id) fp = null })
function tap() {
  if (!S || S.over) return
  const d = S.deer
  if (d.st === 'wait') { d.goRed = S.waitCr; d.st = 'run'; d.cd = 0; S.events.push(['go', +S.t.toFixed(2)]) }
  if ((d.st === 'run') && d.cd <= 0 && d.sta >= STA_COST) { d.st = 'leap'; d.t = 0; d.cd = 99; d.sta -= STA_COST; sfx('leap', { vol: 0.5 }) }
  if (S.hint1 > 0 && !S.sim) { S.hint1 = Math.min(S.hint1, 1.2) }
}

// ---- 進める ----
function nextCross(z) { for (let i = Math.max(0, Math.floor(-z / CH) - 1); i < Math.floor(-z / CH) + 4; i++) { ensure(i); const c = S.chunks[i]; if (c.cross && c.cross.zFar < z) return c.cross } return null }
function update(dt) {
  if (!S || S.over || S.preview) return
  S.t += dt
  if (S.bot) S.bot(dt)
  const d = S.deer
  const di = Math.floor(-d.z / CH)
  ensure(di + 9)
  // 区切りの絵を出し入れ
  if (!S.sim) for (const c of S.chunks) { const near = c.z0 > d.z - 160 && c.z0 - CH < d.z + 30; if (near && !c.built) build(c); else if (!near && c.built) unbuild(c) }
  // せんべいを落とす
  if (!S.s && S.nextAt > 0 && S.t >= S.nextAt && !S.endAt) { S.nextAt = 0; spawnSenbei(); if (d.st === 'idle') d.st = 'run' }
  if (S.endAt && S.t >= S.endAt) { end(); return }
  // 交差点の車
  for (let i = Math.max(0, di - 2); i < di + 8; i++) { const c = S.chunks[i]; if (c && c.cross) cars(c, dt) }
  // 人（横切る人・びくっとする）
  for (let i = Math.max(0, di - 1); i < di + 7; i++) { const c = S.chunks[i]; if (!c) continue; for (const o of c.obs) if (o.kind === 'tourist') { if (o.vx) { o.x += o.vx * dt; if (Math.abs(o.x) > 6.5) o.vx = -o.vx } o.flinch = Math.max(0, o.flinch - dt); if (o.waveT) o.waveT = Math.max(0, o.waveT - dt) } }
  deerStep(d, dt)
  if (S.flipLose) { S.flipLose = false; if (S.s && !S.s.dead) lose('flipped') }
  if (S.trace && Math.floor(S.t * 2) !== S._tr) { S._tr = Math.floor(S.t * 2); S.events.push(['p', +S.t.toFixed(1), d.st, +d.z.toFixed(1), +d.x.toFixed(1), +d.v.toFixed(1), S.s ? +(d.z - S.s.z).toFixed(1) : null, S.s ? +S.s.x.toFixed(1) : null, S.s ? +S.s.v.toFixed(1) : null, +d.sta.toFixed(2), +S.steerX.toFixed(1)]) }
  if (S.s) senbeiStep(S.s, dt)
  if (S.s && !S.s.dead) catchCheck()
  for (let j = crumbs.length - 1; j >= 0; j--) { const p = crumbs[j]; p.life -= dt; p.vy -= 12 * dt; p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt; p.m.position.y = Math.max(H(p.m.position.z) + 0.02, p.m.position.y + p.vy * dt); if (p.life <= 0) { scene.remove(p.m); crumbs.splice(j, 1) } }
  if (!S.sim) {
    $('#hDist').textContent = Math.max(0, Math.round(-d.z))
    if (S.hint1 > 0) { S.hint1 -= dt; if (S.hint1 <= 0) { hint(''); $('#finger').hidden = true } }
  }
}
function obsNear(z, f) { const i0 = Math.max(0, Math.floor(-z / CH) - 1); for (let i = i0; i < i0 + 3; i++) { const c = S.chunks[i]; if (c) for (const o of c.obs) f(o, c) } }
function deerStep(d, dt) {
  const s = S.s
  d.cd = d.st === 'leap' ? d.cd : Math.max(0, d.cd - dt)
  if (d.st !== 'leap') d.sta = Math.min(1, d.sta + STA_REGEN * dt)
  const z0 = d.z
  if (d.st === 'idle') { d.v = 0 }
  else if (d.st === 'eat') { d.t -= dt; d.v = 0; if (d.t <= 0) d.st = 'run' }
  else if (d.st === 'flip' || d.st === 'stall') { d.t -= dt; d.v = Math.max(0, d.v - 30 * dt); if (d.t <= 0) { if (d.st === 'flip') d.bumpT = S.t + 1.5; d.st = 'run'; d.roll = 0 } }
  else if (d.st === 'leap') {
    d.t += dt; d.v = LEAP_V; d.y = 4 * 0.85 * (d.t / LEAP_T) * (1 - d.t / LEAP_T)
    if (d.t >= LEAP_T) {
      d.st = 'run'; d.y = 0; d.cd = LEAP_CD; sfx('step', { vol: 0.3 })
      // 着地の足もとにせんべい: 食べ損ねて蹴とばす（跳びすぎ・ずれた跳び）
      if (s && !s.dead && s.y < 0.4 && !s.flat) { const dd = Math.hypot(s.x - d.x, s.z - d.z); if (dd > 0.95 && dd < 1.7) { s.vy = 2.6; s.v += 2.2; s.vx += (s.x >= d.x ? 1 : -1) * (1.6 + S.R() * 1.6); s.lean = (S.R() - 0.5) * 0.8; S.events.push(['kick', S.t]); sfx('bonk', { vol: 0.35, rate: 1.4 }); if (!S.sim) msg(lang === 'ja' ? '蹴とばした' : 'Kicked it', 700) } }
    }
  } else {
    // 走る・止まる
    let want = RUN
    if (s && !s.dead && s.z > d.z + 0.6) want = 2.2          // せんべいが後ろ: 振り返って待つ
    if (!s) want = S.endAt ? 0 : RUN * 0.6
    if (d.trip > 0) { d.trip -= dt; want = Math.min(want, 2.0) }
    const cr = nextCross(d.z)
    if (cr && d.goRed !== cr && d.z > cr.zNear) {
      const sg = sig(cr, S.t)
      if (!sg.go) {
        const room = d.z - cr.zStop
        if (room < 0.15) { want = 0; if (d.st !== 'wait') { d.st = 'wait'; S.waitCr = cr; S.waitT0 = S.t; S.events.push(['wait', +S.t.toFixed(2), S.s ? +(d.z - S.s.z).toFixed(1) : null]); if (!S.waitHinted && !S.sim) { S.waitHinted = true; hint(T('hintWait')); S.hint1 = 3.5 } } }
        else want = Math.min(want, Math.sqrt(2 * 12 * room))
      }
    }
    if (d.st === 'wait') { const sg = sig(cr || S.waitCr, S.t); if (sg.go || !cr) { d.st = 'run'; S.events.push(['green', +S.t.toFixed(2), +(S.t - (S.waitT0 || S.t)).toFixed(1)]) } else want = 0 }
    if (cr) for (const ln of cr.lanes) for (const car of ln.cars) if (car.x != null && Math.abs(car.x - d.x) < 2.8 && d.z > ln.z && d.z - ln.z < 2.6) want = 0
    if (cr && d.goRed !== cr) for (const ln of cr.lanes) for (const car of ln.cars) {
      if (car.x == null) continue
      // 青でも、まだ渡りきっていない車が近い間は渡り始めない
      const togo = d.x * ln.dir - (car.p + 2.1)
      if (d.z > cr.zNear && d.z - cr.zStop < 1.5 && car.v > 1 && togo > -1 && togo < 14) want = 0
    }
    d.v += clamp(want - d.v, -14 * dt, 9 * dt)
  }
  if (d.goRed && d.z < d.goRed.zFar - 1) d.goRed = null
  // 横の動き（跳んでいる間は向きを変えない）
  if (d.st !== 'leap' && d.st !== 'flip' && d.st !== 'eat') d.x += clamp(S.steerX - d.x, -4.6 * dt, 4.6 * dt)
  d.z -= d.v * dt
  d.x = clamp(d.x, -3.4, 3.4)
  d.ph += d.v * dt
  // 段差（跳ばずに越えるとつまずく）
  const c = chunkAt(d.z)
  for (const zs of c.steps) if (z0 > zs && d.z <= zs && d.st !== 'leap' && d.v > 3) d.trip = 0.35
  // 灯籠・人
  if (d.st !== 'flip') obsNear(d.z, o => {
    const dx = d.x - o.x, dz = d.z - o.z, L2 = Math.hypot(dx, dz), R = o.r + 0.34
    if (L2 < R) {
      // 横へよけて抜ける（後ろから押し戻すと、指が向こうを向いたまま引っかかり続けた）
      const side = Math.sign(dx) || (o.x > 0 ? -1 : 1)
      d.x = o.x + side * Math.sqrt(Math.max(0, R * R - dz * dz)); d.x = clamp(d.x, -3.4, 3.4)
      if (Math.abs(d.x - o.x) < 0.2) d.z = Math.max(d.z, o.z + 0.1)
      if (d.st !== 'stall' && !(d.bumpT > S.t)) { d.st = 'stall'; d.t = 0.45; d.y = 0; d.bumpT = S.t + 1.0; sfx('bonk', { vol: 0.45 }); if (o.kind === 'tourist') o.flinch = 0.9 }
    }
  })
  // 車（当たらない。車が急ブレーキで止まり、鹿はびっくりして固まる）
  const cr = nextCross(d.z + 4)
  if (cr) for (const ln of cr.lanes) for (const car of ln.cars) {
    if (Math.abs(d.z - ln.z) < 0.95 + 0.4 && Math.abs(d.x - car.x) < 2.1 + 0.4) {
      // 鹿を車の手前（車線の外）へ戻す
      // 車線の外まで戻す（車線の中に残すと、車が鹿のために止まったまま動けず、起き上がった鹿がまたぶつかり続けた）
      d.z = d.z < ln.z ? Math.min(d.z, ln.z - 1.9) : Math.max(d.z, ln.z + 1.9)
      if (!(d.bumpT > S.t)) { S.flipSrc = 'body'; startle(d, car, 0); S.flipSrc = '' }
    }
  }
}
function startle(d, car, gap) {
  if (!car.honked) { car.honked = true; sfx('horn', { vol: 0.8 }); S.events.push(['honk', S.t]) }
  if (d.st === 'flip') return
  if (gap < 3.2) { d.st = 'flip'; d.t = 3.4; d.sta = 0; d.y = 0; d.roll = 0; if (S.s && !S.s.dead) S.flipLose = true; S.events.push(['flip', +S.t.toFixed(2), +d.x.toFixed(1), +d.z.toFixed(1), car.x == null ? null : +car.x.toFixed(1), S.flipSrc || '']); if (!S.sim) { msg(T('honk'), 900, T('flip')); if (!S.snapKindLock) { S.snapAt = S.t + 0.35; S.snapKind = 'flip'; S.snapCap = T('flip') } } }
  else if (d.st !== 'stall' && d.st !== 'leap') { d.st = 'stall'; d.t = 1.1 }
}
function cars(c, dt) {
  const X = c.cross, d = S.deer
  if (X.zFar > d.z + 45 || X.zNear < d.z - 140) { for (const ln of X.lanes) { for (const car of ln.cars) if (car.obj) { scene.remove(car.obj); car.obj = null } ln.cars.length = 0 } return }
  const sg = sig(X, S.t)
  for (const ln of X.lanes) {
    // 車の波: 車の青になるたびに、各車線へ2〜4台のかたまりが1つだけ来る。来る前か通った後に切れ目がある
    // 波は車の青の1.2秒前から遠くに見え始める（突然近くに湧かない。来るのが見える）
    const ci = Math.floor((S.t + X.off) / CYC), tt = (S.t + X.off) % CYC, lead = BLINK + 0.5 - tt
    if (tt >= GO - 1.5 && tt < CARS_END && X.wave !== ci) {
      // 両方の車線の波を同じ頃に来させる → 波の前か後ろに、両車線とも空いた切れ目ができる
      X.wave = ci
      const n = 2 + Math.floor(S.R() * (1 + X.dens * 0.6)), gapT = 0.7 + S.R() * 0.2
      const a = S.R() * Math.max(0, (CARS_END - BLINK - 0.5) - n * gapT - 0.6)
      X.lanes.forEach((L2, li) => {
        for (let j = 0; j < n; j++) {
          const v = 9.5 + S.R() * 2, arr = a + li * 0.45 + j * gapT
          L2.cars.push({ p: -3.6 - 2.1 - v * (arr + Math.max(0, lead)) - 1, v, vmax: v, model: Math.floor(S.R() * CAR_PROTOS.length), honked: false, obj: null, passed: false })
        }
      })
    }
    // 前の車から順に
    ln.cars.sort((a, b) => b.p - a.p)
    for (let j = 0; j < ln.cars.length; j++) {
      const car = ln.cars[j]; let lim = 1e9
      if (j > 0) lim = ln.cars[j - 1].p - 5.4
      const front = car.p + 2.1
      // 黄になった瞬間に、止まれる車は止まると決める（止まり損ねて青の間に横切らない）
      const cyc = Math.floor((S.t + X.off - CARS_END) / CYC)
      if (!sg.cars) { if (car.cyc !== cyc) { car.cyc = cyc; car.stop = front < -3.8 && car.v * car.v / 18 < -4.0 - front + 0.8 } } else car.cyc = -1
      if (!sg.cars && car.stop) lim = Math.min(lim, -4.0 - 2.1)
      // 鹿が車線にいる
      const pd = d.x * ln.dir
      let deerBlock = false
      // 止まる理由が鹿だけの時だけクラクション（もともと停止線で止まる車は鳴らさない）
      if (Math.abs(d.z - ln.z) < 1.75 && pd > front - 0.6) { const L2 = pd - 0.6 - 1.1 - 2.1; if (L2 < lim - 0.3) { lim = L2; deerBlock = pd - front < 18 } }
      const room = lim - car.p
      let v = Math.min(car.vmax, car.v + 4 * dt)
      if (room < 30) v = Math.min(v, Math.sqrt(Math.max(0, 2 * 9 * room)))
      if (deerBlock && car.v > 1.5 && !car.honked) { const gap = pd - 0.6 - front; if (gap < 14) startle(d, car, gap < 9 ? 0 : 9) }
      if (!deerBlock && Math.abs(d.z - ln.z) > 2.2) car.honked = false
      car.v = Math.max(0, v); const np = car.p + car.v * dt
      car.p = Math.max(car.p, Math.min(np, lim > car.p ? lim : car.p))
      car.x = car.p * ln.dir
      if (!car.passed && car.v > 3 && car.p > -24 && car.p < -4 && Math.abs(d.z - ln.z) < 16) { car.passed = true; sfx('carpass', { vol: 0.55, rate: 0.9 + car.vmax / 40 }) }
      // せんべいをひく
      const s = S.s
      if (s && !s.dead && s.y < 0.3 && Math.abs(s.z - ln.z) < 0.95 && Math.abs(s.x - car.x) < 2.1) {
        if (car.v > 0.6) lose('crush'); else if (!s.flat) { s.v = 0; s.flat = true; s.vx = 0 }
      }
    }
    for (let j = ln.cars.length - 1; j >= 0; j--) if (ln.cars[j].p > 48) { const car = ln.cars[j]; if (car.obj) scene.remove(car.obj); ln.cars.splice(j, 1) }
  }
}
function senbeiStep(s, dt) {
  s.t += dt
  const c = chunkAt(s.z), z0 = s.z
  if (s.flat) {
    s.y = 0
    const r = s.rival
    if (r) { const dx = s.x - r.x, dz = s.z - r.z, L = Math.hypot(dx, dz); if (L < 0.75) { lose('rival'); return } r.x += dx / L * r.v * dt; r.z += dz / L * r.v * dt }
    if (s.z > S.deer.z + 2.5) lose('far'); return
  }
  const ground = s.y <= 0.001 && s.vy <= 0
  if (ground) {
    s.v += c.acc * dt
    s.v = clamp(s.v, 0, vMax(S.k))
    if (s.v < 1.3) { s.slowT += dt; if (s.slowT > 0.7) { s.flat = true; s.v = 0; s.vx = 0; return } } else s.slowT = 0
    s.lean += (S.R() - 0.5) * 2.6 * s.wob * dt; s.lean *= 1 - 0.35 * dt; s.lean = clamp(s.lean, -0.5, 0.5)
    s.vx += s.lean * s.v * 0.5 * dt
  }
  s.vx *= 1 - 0.6 * dt
  s.x += s.vx * dt; s.z -= s.v * dt; s.roll += s.v * dt / 0.21
  if (s.y > 0 || s.vy > 0) { s.vy -= 13 * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; if (s.vy < -2.2) { s.vy = -s.vy * 0.33; s.vx += (S.R() - 0.5) * 1.2 } else s.vy = 0 } }
  // 端
  const lim = 3.72, side = Math.sign(s.x)
  if (Math.abs(s.x) > lim) {
    if (c.type === 'town' && c.gutter === side && s.y < 0.25) { lose('gutter'); return }
    const openCross = c.cross && s.z < c.cross.zNear && s.z > c.cross.zFar
    if (openCross) { if (Math.abs(s.x) > 7) { lose('away'); return } }
    else { s.x = side * lim; s.vx = -Math.abs(s.vx) * side * 0.55 - side * 0.7; s.lean = -side * (0.15 + S.R() * 0.2); if (s.y === 0) s.vy = 1.0 }
  }
  // 段差・マンホール
  for (const zs of c.steps) if (z0 > zs && s.z <= zs && s.y < 0.2) {
    if (c.cross && zs === c.cross.zFar && !s.rival) {
      // 向こう側の縁石に当たって倒れる。歩道にいたほかの鹿が気づいて取りに来る（待ちすぎると取られる）
      s.flat = true; s.v = 0; s.vx = 0; s.y = 0; s.vy = 0; s.z = zs - 0.9; s.x = clamp(s.x, -3, 3)
      const side = s.x >= 0 ? 1 : -1, T = Math.max(3.8, 5.4 + S.R() * 0.8 - S.k * 0.2)
      const rx = side * 6.5, rz = s.z - 1.5 - S.R() * 2
      s.rival = { x: rx, z: rz, v: Math.hypot(s.x - rx, s.z - rz) / T, me: S.sim ? null : herd.add({ x: rx, z: rz, y: 0, yaw: 0, pose: 'idle', s: 1.25, tint: 0.92, fixY: true }) }
      S.events.push(['rival', +S.t.toFixed(2), +T.toFixed(1)])
      return
    }
    s.vy = 2.4 + S.R() * 1.2; s.vx += (S.R() - 0.5) * 2.6; s.lean = (S.R() - 0.5) * 0.8
  }
  for (const zs of c.bumps) if (z0 > zs && s.z <= zs && s.y < 0.2 && Math.abs(s.x) < 1.8) { s.vy = 1.6; s.vx += (S.R() - 0.5) * 1.6 }
  // 灯籠・人の足
  obsNear(s.z, o => {
    const dx = s.x - o.x, dz = s.z - o.z, L2 = Math.hypot(dx, dz), R = o.r + 0.16
    if (L2 < R && s.y < 1.0) {
      const nx = dx / (L2 || 1); s.x = o.x + nx * R; s.z = o.z + (dz / (L2 || 1)) * R
      s.vx = nx * (2.2 + S.R() * 1.5) + (S.R() - 0.5); s.v *= 0.72; s.vy = Math.max(s.vy, 1.4); s.lean = -s.lean + (S.R() - 0.5) * 0.4
      if (o.kind === 'tourist') o.flinch = Math.max(o.flinch, 0.5)
    }
  })
  // 見失う
  if (s.z < S.deer.z - 32) lose('far')
}
function catchCheck() {
  const s = S.s, d = S.deer
  if (d.y > 0.35 || s.y > 0.5 || d.st === 'flip' || d.st === 'idle') return
  const dx = s.x - d.x, dz = s.z - d.z
  // 前のコマとの線分で取る（速いと抜けるのを防ぐ）
  const pdx = dx - (s.vx - 0) * (1 / 60), pdz = dz + (s.v - d.v) * (1 / 60)
  const ax = pdx, az = pdz, bx = dx - ax, bz = dz - az, bb = bx * bx + bz * bz
  const u = bb > 1e-9 ? clamp(-(ax * bx + az * bz) / bb, 0, 1) : 1
  const mx = ax + bx * u, mz = az + bz * u
  if (Math.hypot(mx, mz) < 0.95) eat()
}

// ---- 描画 ----
const V = new THREE.Vector3()
function render() {
  if (S) {
    const d = S.deer, me = deerMesh.me
    S.camx += (d.x * 0.55 - S.camx) * 0.08
    const cz = d.z + 6.0
    camera.position.set(S.camx, H(d.z) + 3.8, cz); camera.lookAt(S.camx * 0.8, H(d.z - 9) + 0.4, d.z - 9)
    me.x = d.x; me.z = d.z; me.y = H(d.z) + d.y + (d.st === 'flip' ? baked.height * 1.35 * Math.min(1, d.roll / Math.PI) * 0.92 : 0)
    me.yaw = Math.PI + (d.st === 'leap' ? 0 : clamp((S.steerX - d.x) * -0.12, -0.35, 0.35))
    me.pitch = d.st === 'leap' ? -0.18 : 0
    if (d.st === 'flip') { d.roll = Math.min(Math.PI, d.roll + 0.35); me.roll = d.roll } else me.roll = 0
    me.pose = d.st === 'eat' ? 'eat' + (3 + Math.floor(S.t * 8) % 2) : d.st === 'flip' ? 'idle2' : d.st === 'leap' ? 'run2' : d.v > 3.2 ? 'run' + (Math.floor(d.ph * 1.5) % 8) : d.v > 0.3 ? 'walk' + (Math.floor(d.ph * 3) % 8) : 'idle'
    for (const x of herd.deer) if (x.fixY) x.y = H(x.z)
    // せんべい
    const lw = S.why[S.why.length - 1]
    const s = S.s || (S.lostS && S.t - S.lostAt < 1.4 && lw !== 'crush' && lw !== 'gutter' ? S.lostS : null)
    sb.visible = !!s; sbShadow.visible = sb.visible
    if (s) {
      const h = H(s.z)
      sb.position.set(s.x, h + s.y + (s.flat ? 0.04 : 0.28), s.z)
      sb.rotation.set(0, 0, s.flat ? Math.PI / 2 : s.lean)
      sbSpin.rotation.x = s.flat ? 0 : -s.roll
      sbShadow.position.set(s.x, h + 0.02, s.z)
      if (s.flat) { sb.rotation.set(0, 0, 0); sbSpin.rotation.set(0, 0, 0); sbDisc.rotation.set(0, 0, 0) } else sbDisc.rotation.set(0, 0, Math.PI / 2)
    }
    drawPeople(); drawCars(); drawUI()
  }
  herd.update(); shadows.update(herd.deer.filter(x => !x.roll)); stage.render()
  if (S && S.snapAt > 0 && S.t >= S.snapAt) { S.snapAt = -1; try { S.photo = renderer.domElement.toDataURL('image/jpeg', 0.82); S.photoCap = S.snapCap; S.photoKind = S.snapKind } catch (e) {} }
}
const clock = { last: performance.now() }
function drawPeople() {
  const now = performance.now(), dt = Math.min(0.05, (now - clock.last) / 1000); clock.last = now
  const d = S.deer, i0 = Math.max(0, Math.floor(-d.z / CH) - 1)
  for (let i = i0; i < i0 + 9 && i < S.chunks.length; i++) for (const o of S.chunks[i].obs) {
    if (o.kind !== 'tourist') continue
    if (!o.obj) {
      const P = PEOPLE[o.who], obj = skClone(P.g.scene); obj.scale.setScalar(P.sc); scene.add(obj)
      o.obj = obj; o.mixer = new THREE.AnimationMixer(obj); o.acts = {}
      for (const n of ['Idle', 'Walk', 'Wave', 'HitRecieve']) if (P.clips[n]) { const a = o.mixer.clipAction(P.clips[n]); o.acts[n] = a }
      o.cur = null
    }
    const want = o.flinch > 0 ? 'HitRecieve' : o.waveT > 0 ? 'Wave' : o.vx ? 'Walk' : 'Idle'
    if (o.cur !== want) { const a = o.acts[want]; if (a) { a.reset(); a.fadeIn(0.15).play(); if (o.cur && o.acts[o.cur]) o.acts[o.cur].fadeOut(0.15) } o.cur = want; if (o.acts[o.cur]) o.acts[o.cur].time = Math.random() * 0.5 }
    o.mixer.update(dt)
    o.obj.position.set(o.x, H(o.z), o.z)
    o.obj.rotation.y = o.vx ? (o.vx > 0 ? Math.PI / 2 : -Math.PI / 2) : o.dropper ? (o.x > 0 ? -Math.PI / 2 : Math.PI / 2) : 0
  }
}
function drawCars() {
  const d = S.deer, i0 = Math.max(0, Math.floor(-d.z / CH) - 2)
  for (let i = i0; i < i0 + 9 && i < S.chunks.length; i++) {
    const c = S.chunks[i]; if (!c.cross) continue
    const sg = sig(c.cross, S.t)
    if (c.lamps) { c.lamps.red.material.color.setHex(sg.go || (sg.blink && Math.floor(S.t * 4) % 2) ? 0x401010 : 0xff3b2a); c.lamps.blue.material.color.setHex(sg.go || (sg.blink && Math.floor(S.t * 4) % 2) ? 0x2fd3b4 : 0x0d3a33); const cs = sg.cars ? 0 : (S.t + c.cross.off) % CYC > CYC - 0.3 ? 1 : 2; c.lamps.cl.forEach((m, j) => m.material.color.setHex(j === cs ? [0x2fd3b4, 0xffc23a, 0xff3b2a][j] : 0x222222)) }
    for (const ln of c.cross.lanes) for (const car of ln.cars) {
      if (!car.obj) { car.obj = CAR_PROTOS[car.model].obj.clone(); scene.add(car.obj) }
      car.obj.position.set(car.x, H(ln.z) + 0.01, ln.z); car.obj.rotation.y = ln.dir > 0 ? 0 : Math.PI
    }
  }
}
function drawUI() {
  const d = S.deer, s = S.s, tag = $('#tag')
  if (s && !S.over) {
    const p = project(camera, stage.cv, s.x, H(s.z) + s.y + 0.75, s.z), W = innerWidth
    const dist = Math.max(0, Math.round(d.z - s.z))
    tag.hidden = false; $('#tagd').textContent = dist + 'm'
    const top = Math.max(112, p.y)
    tag.style.left = clamp(p.x, 24, W - 24) + 'px'; tag.style.top = top + 'px'; tag.classList.toggle('far', dist > 18)
  } else tag.hidden = true
  const cr = nextCross(d.z), sigEl = $('#sig')
  if (cr && cr.zStop > d.z - 40 && !S.over) {
    const sg = sig(cr, S.t); sigEl.hidden = false
    const blinkOff = sg.blink && Math.floor(S.t * 4) % 2
    sigEl.querySelector('.red').classList.toggle('on', !sg.go && !sg.blink)
    sigEl.querySelector('.blue').classList.toggle('on', sg.go || (sg.blink && !blinkOff))
    sigEl.classList.toggle('go', sg.go || sg.blink)
    const bars = $('#sigbars'); if (!bars.children.length) for (let j = 0; j < 8; j++) bars.appendChild(document.createElement('b'))
    const n = Math.ceil(sg.frac * 8); [...bars.children].forEach((b, j) => b.classList.toggle('on', j < n))
    $('#siglbl').textContent = sg.go || sg.blink ? T('go') : T('wait')
  } else sigEl.hidden = true
}

const dbg = loop(update, render)
$('#start').addEventListener('click', () => start())
$('#retry').addEventListener('click', () => { Snd.init(); start() })
start(7, { preview: true }); show('title'); hideLoad()

// ---- 人の速さの bot（検査用） ----
// 見たものから決める（距離は目測のずれ付き）→ 手が動くのは 0.45〜0.9 秒あと。決めるのは 0.25〜0.45 秒おき。迷って見送ることもある
// mash: 同じ人の速さで、そろってなくても連打し、赤でも必ず飛び出す（読まない遊び方）
// waiter: 同じ人の速さで跳ぶが、赤では必ず青を待つ／blind: 同じ人の速さで、赤でも車を見ずに必ず飛び出す
function makeBot(mode, seed) {
  const R = rng(seed * 7 + 1), q = []
  let next = 0, finger = 0, waitDecide = 0
  const later = (dly, f) => q.push([S.t + dly, f])
  return dt => {
    const d = S.deer, s = S.s
    for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= S.t) { const f = q[j][1]; q.splice(j, 1); f() }
    S.steerX += clamp(finger - S.steerX, -7 * dt, 7 * dt)
    if (mode === 'idle' || S.t < next) return
    const rush = mode === 'rush', mash = mode === 'mash' || rush
    next = S.t + (rush ? 0.15 : 0.25 + R() * 0.2)
    const dly = rush ? 0.3 : 0.45 + R() * 0.45
    if (!s || s.dead) return
    // 狙う位置（人は横の流れを少しだけ読む）
    let tx = s.x + s.vx * (rush ? 0.2 : 0.4) + (R() - 0.5) * (rush ? 0.3 : 0.8)
    if (!rush) obsNear(d.z, o => { if (o.z < d.z && o.z > d.z - 5 && Math.abs(o.x - tx) < 1.0 && Math.abs(o.x - d.x) < 1.4) tx = o.x + (tx >= o.x ? 1.4 : -1.4) })
    later(dly * 0.7, () => { finger = clamp(tx, -3.3, 3.3) })
    const gap = (d.z - s.z) * (0.8 + R() * 0.4)
    if (d.st === 'wait') {
      if (mash || mode === 'blind') { later(dly, tap); return }
      if (mode === 'waiter') return
      if (S.t < waitDecide) return; waitDecide = S.t + 0.25 + R() * 0.2
      const cr = S.waitCr; let ok = true
      // 自分が車線に入る頃（反応の遅れ＋跳ぶ時間）に、その車線の車がどこにいるかを先読みする（目測のずれ付き）
      cr.lanes.forEach((ln, li) => { const te = dly + (li ? 0.7 : 0.25); for (const car of ln.cars) { const togo = (d.x * ln.dir) - (car.p + 2.1); if (togo < -5.5) continue; const est = car.v * (0.85 + R() * 0.3); for (const k of [-0.35, 0, 0.35]) { const f = togo - est * (te + k); if (f > -5.5 && f < 15) ok = false } } })
      if (S.trace) S.events.push(['chk', +S.t.toFixed(1), ok, cr.lanes.map(ln => ln.cars.map(c => [Math.round(d.x * ln.dir - (c.p + 2.1)), +c.v.toFixed(1)]))])
      if (ok) { later(dly, tap); waitDecide = S.t + dly + 0.3 }
      return
    }
    if (d.st === 'run' && d.cd <= 0) {
      const cr = nextCross(d.z), redAhead = cr && !sig(cr, S.t).go && d.z - cr.zStop < 5.5 && d.z > cr.zStop
      if (mash) { if (gap > 1.0) later(dly, tap) }
      else if (gap > 1.6 && Math.abs(tx - d.x) < 1.5 && !(redAhead && mode !== 'blind') && d.sta >= STA_COST && R() < 0.85) later(dly, tap)
    }
  }
}
function sim(mode, seed, maxT = 240, trace = false) {
  dbg.pause(true)
  start(seed, { sim: true }); S.trace = trace; S.bot = makeBot(mode, seed)
  const dt = 1 / 60
  while (!S.over && S.t < maxT) update(dt)
  const r = { mode, seed, eaten: S.eaten, dist: Math.round(-S.deer.z), why: S.why, t: Math.round(S.t), honks: S.events.filter(e => e[0] === 'honk').length, flips: S.events.filter(e => e[0] === 'flip').length, firstEat: (S.events.find(e => e[0] === 'eat') || [])[1], ev: S.trace ? S.events : undefined }
  // 片付け（表示用の S は残さない）
  for (const c of S.chunks) unbuild(c); herd.deer.length = 0; S = null
  dbg.pause(false); start(7, { preview: true }); show('title')
  return r
}

window.__ndE = {
  dbg, get S() { return S }, sim, tap,
  autoplay: (mode = 'human', seed = 1) => { if (S) S.bot = makeBot(mode, seed) },
  // 出来事が起きるまで進める（撮影用）
  until: (kind, max = 6000) => { for (let i = 0; i < max && S && !S.over; i++) { const n = S.events.length; dbg.step(1); if (S.events.slice(n).some(e => e[0] === kind)) return true } return false },
  world: () => S ? { dx: S.deer.x, dz: S.deer.z, st: S.deer.st, s: S.s ? { x: S.s.x, z: S.s.z, y: S.s.y } : null, eaten: S.eaten, misses: S.misses, over: S.over, t: S.t } : null,
  // 本物の指で押すための座標
  padXY: () => ({ x: innerWidth / 2, y: innerHeight * 0.62 }),
  forceCross: () => { const d = S.deer; const cr = nextCross(d.z - 60); return cr ? cr.zStop : null },
}
window.__ndEReady = true
