// 試作E「せんべい争奪」: 奈良の鹿になって、観光客が落とした鹿せんべいをライバルの鹿と取り合う
import { THREE, makeStage, loadDeer, Herd, guards, rng, clamp, $, show, hideLoad, loop, project } from '../shared/common.js'
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js'
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js'
import { clone as skClone } from '../lib/utils/SkeletonUtils.js'
window.__jsUp = true
guards()

// ---- 文言 ----
const L = {
  ja: { sub: '奈良の鹿になって', name: 'せんべい<br>争奪', k1: 'スティック', v1: '上で走る・左右で寄る', k4: 'タックル', v4: '右下のボタンで体当たり', tkb: 'タックル', k3: '取る', v3: '落ちてきた所に口を出す。<br>浮いている時は鼻で弾く', start: 'はじめる', credit: '鹿・人・車の3D: Quaternius / Kenney（CC0）。音: Wikimedia Commons ほか（CC0・PD）', eaten: 'あなた', ran: 'のこり', mai: '枚', caution: '奈良の道では、鹿の飛び出しにご注意を。', retry: 'もう一回', back: '試作の一覧へ', loading: 'せんべいが転がっていく',
    hint1: 'スティックを上へ倒して走る<br>左右で寄る', got: 'パリッ', drop: 'あっ', bump: '鼻で弾いた', tackle: 'タックル', tackled: 'ぶつかられた', dodge: 'ひょいっ', hint2: 'タックルボタンで横の鹿に体当たり',
    crush: '粉々', crushS: '車にひかれた', gutter: '溝に落ちた', far: '見失った', honk: 'プーッ', flip: 'ひっくり返った', rtitle: 'あなたが取ったせんべい', wait: 'まって', go: 'わたれ',
    who: { boss: 'オス', kid: '子鹿', sly: 'ずる', you: 'あなた' }, took: n => `${n}に取られた`, tally: '取られた内訳', none: 'だれも取れなかった',
    ranks: ['ぜんぶ取られた', 'ひと口だけ', 'なかなかの鹿', '参道の顔役', '奈良いちばんの食いしん坊'], cap: '奈良の道で', share: (n, t) => `奈良の鹿になって、せんべい争奪で${t}枚中${n}枚取った` },
  en: { sub: 'You are a Nara deer', name: 'Cracker<br>Scramble', k1: 'Stick', v1: 'Up to run, sideways to steer', k4: 'Tackle', v4: 'Bottom-right button shoves a rival', tkb: 'TACKLE', k3: 'Catch', v3: 'Bite as it lands.<br>Mid-air, you nose it away.', start: 'Start', credit: '3D: Quaternius / Kenney (CC0). Sounds: Wikimedia Commons etc. (CC0/PD)', eaten: 'You', ran: 'Left', mai: '', caution: 'In Nara, watch out for deer on the road.', retry: 'Again', back: 'All prototypes', loading: 'A cracker is rolling away',
    hint1: 'Push the stick up to run<br>Sideways to steer', got: 'Crunch', drop: 'Oops', bump: 'Nosed it away', tackle: 'TACKLE', tackled: 'Tackled', dodge: 'Dodged', hint2: 'Tap TACKLE to shove a rival',
    crush: 'Crushed', crushS: 'run over by a car', gutter: 'Into the gutter', far: 'Lost it', honk: 'HONK', flip: 'Flipped over', rtitle: 'Crackers you got', wait: 'WAIT', go: 'GO',
    who: { boss: 'Stag', kid: 'Fawn', sly: 'Sly', you: 'You' }, took: n => `${n} got it`, tally: 'Taken by', none: 'Nobody got it',
    ranks: ['All taken', 'One bite', 'Decent deer', 'Boss of the path', 'Hungriest deer in Nara'], cap: 'on a Nara street', share: (n, t) => `I was a Nara deer and got ${n} of ${t} crackers in Cracker Scramble.` },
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
const TYPE = { sando: { s: 0.07, acc: 0.5 }, town: { s: 0.045, acc: 0.35 }, cross: { s: 0, acc: 0 } }
let S = null
function chunkAt(z) { const i = Math.max(0, Math.floor(-z / CH)); ensure(i); return S.chunks[i] }
function H(z) { const c = chunkAt(z); return c.h0 - c.s * Math.max(0, c.z0 - z) }
function ensure(i) {
  while (S.chunks.length <= i) {
    const k = S.chunks.length, prev = S.chunks[k - 1], R = S.R
    let type
    if (k < 2) type = 'sando'
    else if (k === 2) type = 'town'
    else if (k === 3) type = 'cross'
    else if (prev.type === 'cross') type = R() < 0.25 ? 'sando' : 'town'
    else type = 'cross'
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
const sb = new THREE.Group(); const sbDisc = senbeiMesh(0.3); sbDisc.rotation.z = Math.PI / 2; const sbSpin = new THREE.Group(); sbSpin.add(sbDisc); sb.add(sbSpin); scene.add(sb); sb.visible = false
// 縁取り（裏側だけ描いた少し大きい濃い円盤。遠くでも形が分かる）
const sbEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 18), new THREE.MeshBasicMaterial({ color: 0x3b2810, side: THREE.BackSide })); sbEdge.rotation.z = Math.PI / 2; sbSpin.add(sbEdge)
const sbShadow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1d1408, transparent: true, opacity: 0.38, depthWrite: false })); scene.add(sbShadow)
const meRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.55, depthWrite: false })); scene.add(meRing)
const crumbs = []
const crumbGeo = new THREE.BoxGeometry(0.09, 0.03, 0.07), crumbMat = lam(0xcfa45c)
function burst(x, y, z) {
  for (let j = 0; j < 16; j++) { const m = new THREE.Mesh(crumbGeo, crumbMat); m.position.set(x, y + 0.1, z); scene.add(m); const a = Math.random() * 6.28, sp = 1.5 + Math.random() * 3; crumbs.push({ m, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 2 + Math.random() * 3, life: 2.5 }) }
}

// ---- 鹿たち ----
// 自分と、性格の違うライバル3頭。突かない・噛まない。肩で並んで押し合うだけ
// 2026-12-05 本人「走るのも遅い・疾走感ほしい」→ 速さを全部 SPD 倍に（鹿・せんべい・ブレーキ）
const SPD = 1.6
const ROUNDS = 10, YOU_RUN = 4.6 * SPD, LOW = 0.13
const KINDS = {
  you: { vmax: YOU_RUN, acc: 9 * SPD, mass: 1, r: 0.42, s: 1.35, tint: 1.04 },
  boss: { vmax: 4.4 * SPD, acc: 5 * SPD, mass: 3.2, r: 0.55, s: 1.75, tint: 0.78, obey: true, timing: 0.25 },     // 角の大きいオス: 遅いが体が重い
  kid: { vmax: 5.8 * SPD, acc: 11 * SPD, mass: 0.6, r: 0.34, s: 0.95, tint: 1.22, obey: true, timing: 0.15, burst: true },   // 子鹿: 速いがすぐ止まる
  sly: { vmax: 3.9 * SPD, acc: 7 * SPD, mass: 1, r: 0.42, s: 1.3, tint: 0.95, obey: false, timing: 0.4, color: [0.86, 0.8, 0.74] },   // ずる賢い鹿: 信号を見ない・落ちる所を待つ
}
function newDeer(id, x, z) {
  const k = KINDS[id]
  const d = { id, x, z, v: 0, st: 'run', t: 0, roll: 0, ph: S.R() * 5, cd: 0, ...k, me: null, burstT: 1 + S.R(), pauseT: 0, aim: x, react: 0, bumpT: 0 }
  if (!S.sim) d.me = herd.add({ x, z, y: 0, yaw: Math.PI, pose: 'idle', s: k.s, tint: k.tint, color: k.color ? new THREE.Color(...k.color) : null })
  return d
}

// ---- 勝負（観光客が落とす1枚を取り合う） ----
function vMax() { return (3.9 + 0.07 * S.round) * SPD }
function startRound() {
  // 毎回、次の横断歩道の手前で観光客が落とす。せんべいは信号を無視して道を渡り、向こう側の縁石で勢いを失う
  const you = S.you
  let cr = null; for (let i = Math.max(0, Math.floor(-you.z / CH)); !cr; i++) { ensure(i + 1); const c = S.chunks[i]; if (c.cross && c.cross.zStop < you.z - 4) cr = c.cross }
  const z = cr.zStop + 3.2, side = S.R() < 0.5 ? -1 : 1, x = side * 2.6
  // 信号の頃合い: せんべいが渡る頃に鹿の青が終わり、鹿たちが着く頃は赤（車の波がこれから来る）
  // 1本目は練習: 青のうちに渡れる
  cr.off = S.round === 0 ? ((-S.t) % CYC + CYC) % CYC : ((GO - 2.6 + (S.R() - 0.4) * 2.0 - S.t) % CYC + CYC) % CYC
  for (const ln of cr.lanes) { for (const car of ln.cars) if (car.obj) scene.remove(car.obj); ln.cars.length = 0 }
  cr.wave = -1
  const t = tourist(chunkAt(z), x, z, 0); t.dropper = true; t.r = 0.36; t.waveT = 1.6; chunkAt(z).obs.push(t)
  S.s = { x: x - side * 0.5, z: z + 0.2, y: 1.05, vy: 0.6, v: 3.6, vx: -side * 0.7, lean: -side * 0.12, roll: 0, hopT: 0.6, dead: false, t: 0, flat: false }
  // 鹿たちは、落とした所の9mほど手前から（場面が変わる）
  const z0 = z + 9 * SPD   // 速くした分、遠くから（着く頃に赤と車の波）
  const spots = [[0, z0], [-2.2, z0 - 0.3], [1.8, z0 + 0.1], [3.0, z0 - 0.5]]
  S.all.forEach((d, k) => { d.x = spots[k][0]; d.z = spots[k][1]; d.v = 0; d.bumpT = 0; if (!(d.st === 'flip' && S.round < d.downUntil)) { d.st = 'run'; d.roll = 0 } })
  S.steerX = 0; S.jumpT = S.t + 0.35
  // ライバルも「あっ」と気づくまでに人と同じくらいかかる
  for (const r of S.rivals) r.wake = S.t + 0.55 + S.R() * 0.45 + (S.round === 0 ? 0.6 : 0)
  // 前の勝負で車にひっくり返った鹿は、次の勝負の始めもまだ目が回っている（4秒）
  for (const d of S.all) if (d.dizzyRound === S.round - 1) d.dizzy = S.t + 4
  S.roundT0 = S.t; S.events.push(['drop', +S.t.toFixed(2), S.round])
  if (!S.sim && S.round === 1) { hint(T('hint2')); S.hint1 = 4 }
  if (!S.sim) { msg(T('drop'), 700); $('#hDist').textContent = ROUNDS - S.round }
}
function endRound(who, why) {
  const s = S.s; if (!s || s.dead) return
  s.dead = true; S.lastS = s; S.lastAt = S.t; S.s = null
  S.taken[who] = (S.taken[who] || 0) + 1; S.log.push(who); S.events.push(['end', +S.t.toFixed(2), who, why || '', S.round, +(S.t - S.roundT0).toFixed(1)])
  S.round++
  if (who === 'you') { sfx('crunch', { vol: 0.9 }); sfx('ok', { vol: 0.35, rate: 1.3 }) }
  else if (who === 'none') { if (why === 'crush') { if (!S.sim) burst(s.x, H(s.z), s.z); sfx('crack', { vol: 0.9 }) } sfx('ng', { vol: 0.4 }) }
  else { sfx('crunch', { vol: 0.55, rate: 0.9 }); sfx('ng', { vol: 0.45 }) }
  if (!S.sim) {
    $('#hEat').textContent = S.taken.you || 0
    if (who === 'you') { msg(T('got'), 800); S.snapAt = S.t + 0.15; S.snapCap = T('got'); S.snapKeep = true }
    else if (who === 'none') { msg(T(why), 1300, why === 'crush' ? T('crushS') : ''); if (!S.snapKeep) { S.snapAt = S.t + 0.2; S.snapCap = T(why) } }
    else { msg(L[lang].took(L[lang].who[who]), 1200); if (!S.snapKeep) { S.snapAt = S.t + 0.1; S.snapCap = L[lang].took(L[lang].who[who]) } }
  }
  if (S.round >= ROUNDS) S.endAt = S.t + 1.8; else S.nextAt = S.t + 1.6
}

// ---- 開始・終わり ----
function start(seed, opt = {}) {
  if (S) for (const c of S.chunks) unbuild(c)
  for (const cr of crumbs) scene.remove(cr.m); crumbs.length = 0
  herd.deer.length = 0
  for (const e of document.querySelectorAll('.rtag')) e.remove()
  seed = seed ?? (Date.now() & 0xffffff)
  S = { R: rng(seed), seed, t: 0, chunks: [], s: null, round: 0, taken: { you: 0, boss: 0, kid: 0, sly: 0, none: 0 }, log: [], over: false, sim: !!opt.sim, hold: false, steerX: 0, nextAt: 1.0, hint1: 0, photo: null, photoCap: '', snapAt: -1, camx: 0, events: [] }
  ensure(10)
  S.you = newDeer('you', 0, 0)
  S.rivals = [newDeer('boss', -1.8, 1.0), newDeer('kid', 1.6, 1.4), newDeer('sly', 2.6, 0.8)]
  S.all = [S.you, ...S.rivals]
  if (opt.preview) { S.preview = true; for (const c of S.chunks) if (c.z0 > -160) build(c); return }
  if (!S.sim) {
    Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.22); Snd.loop('city', '../snd/e_city.mp3', 0.16)
    show('none'); for (const id of ['#hud', '#pad', '#tkb']) $(id).hidden = false; $('#topbtn').hidden = true
    $('#hEat').textContent = '0'; $('#hDist').textContent = ROUNDS
    hint(T('hint1')); S.hint1 = 5
    for (const r of S.rivals) { const e = document.createElement('div'); e.className = 'rtag'; e.textContent = L[lang].who[r.id]; e.dataset.id = r.id; $('#app').appendChild(e); r.tag = e }
  }
}
function hint(t) { const h = $('#hint'); h.innerHTML = t || ''; h.hidden = !t }
function msg(t, ms = 900, small = '') { const m = $('#msg'); m.innerHTML = t + (small ? `<small>${small}</small>` : ''); m.classList.add('on'); clearTimeout(msg.t); msg.t = setTimeout(() => m.classList.remove('on'), ms) }
function end() {
  if (S.over) return; S.over = true
  S.result = { you: S.taken.you, taken: { ...S.taken }, rounds: ROUNDS, log: S.log.slice(), t: Math.round(S.t) }
  window.__ndEResult = S.result
  if (S.sim) return
  for (const id of ['#hud', '#pad', '#sig', '#tag', '#finger', '#tkb', '#stick']) $(id).hidden = true; fp = null
  for (const e of document.querySelectorAll('.rtag')) e.hidden = true
  hint(''); fillResult(); makeShare()
  setTimeout(() => { show('result'); $('#topbtn').hidden = false }, 300)
}
function rankOf(n) { return n >= 6 ? 4 : n >= 4 ? 3 : n >= 2 ? 2 : n >= 1 ? 1 : 0 }
function tallyText(r) { const w = L[lang].who; return ['boss', 'kid', 'sly'].map(k => `${w[k]} ${r.taken[k] || 0}`).join('　') + (r.taken.none ? `　${lang === 'ja' ? '粉々など' : 'lost'} ${r.taken.none}` : '') }
function fillResult() {
  const r = S.result; if (!r) return
  $('#rtitle').textContent = T('rtitle'); $('#rcount').textContent = r.you; $('#rdist').textContent = `${T('tally')}　${tallyText(r)}`
  $('#rrank').textContent = L[lang].ranks[rankOf(r.you)]
  $('#rcap').textContent = S.photoCap || T('cap')
  if (S.photo) $('#rphoto').src = S.photo
}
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
    g.fillText(lang === 'ja' ? 'せんべい争奪' : 'Cracker Scramble', 70, 1040)
    g.font = '900 120px "Hiragino Mincho ProN",serif'; g.fillStyle = '#f0d38c'; g.fillText(`${S.result.you} / ${ROUNDS}`, 70, 1180)
    g.font = '700 40px sans-serif'; g.fillStyle = '#fff3d6'; g.fillText(tallyText(S.result), 70, 1265)
    c.toBlob(b => { shareBlob = b }, 'image/png')
  }
  if (S.photo) { const im = new Image(); im.onload = () => draw(im); im.onerror = () => draw(null); im.src = S.photo } else draw(null)
}
$('#share').addEventListener('click', async () => {
  const url = location.origin + location.pathname, text = L[lang].share(S.result.you, ROUNDS)
  try { if (shareBlob && navigator.canShare) { const f = new File([shareBlob], 'senbei.png', { type: 'image/png' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: text + ' ' + url }); return } } } catch (e) { if (e && e.name === 'AbortError') return }
  window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url), '_blank')
})

// ---- 入力: 触った所に出るスティック（上で走る・左右で寄る）とタックルのボタン ----
// 2026-12-05 本人「スティックで移動して。タックルはボタンで」
const pad = $('#pad'), stickEl = $('#stick'), knob = stickEl.querySelector('i'), tkb = $('#tkb'); let fp = null
const STICK_R = 50
function stickSet(dx, dy) {
  const L = Math.hypot(dx, dy), k = L > STICK_R ? STICK_R / L : 1; dx *= k; dy *= k
  knob.style.transform = `translate(${dx}px,${dy}px)`
  if (!S) return
  S.stickX = dx / STICK_R
  const up = clamp(-dy / STICK_R, 0, 1)
  S.runAmt = up < 0.18 ? 0 : 0.35 + 0.65 * (up - 0.18) / 0.82
  S.hold = S.runAmt > 0
  S.steerX = clamp(S.you.x + S.stickX * 2.6, -3.3, 3.3)
}
pad.addEventListener('pointerdown', e => {
  if (!S || S.over || fp) return; e.preventDefault()
  fp = { id: e.pointerId, x0: e.clientX, y0: e.clientY }; try { pad.setPointerCapture(e.pointerId) } catch (er) {}
  stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px'; stickEl.hidden = false; stickSet(0, 0)
  if (S.hint1 > 0) S.hint1 = Math.min(S.hint1, 1.5)
})
pad.addEventListener('pointermove', e => { if (!fp || e.pointerId !== fp.id || !S) return; stickSet(e.clientX - fp.x0, e.clientY - fp.y0) })
function padUp(e) { if (!fp || e.pointerId !== fp.id) return; fp = null; stickEl.hidden = true; if (S) { S.hold = false; S.runAmt = 0; S.stickX = 0; S.steerX = S.you.x } }
pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', padUp); pad.addEventListener('lostpointercapture', padUp)
// スティックを倒している間は、寄る先を毎コマ自分の位置から決め直す（倒しっぱなしで寄り続ける）
function stickTick() { if (S && fp && S.stickX) S.steerX = clamp(S.you.x + S.stickX * 2.6, -3.3, 3.3) }
// タックル: スティックを横に倒していればその向き。倒していなければ一番近い横の鹿の方へ
function tackleBtn() {
  if (!S || S.over) return
  const you = S.you; let dir = Math.abs(S.stickX || 0) > 0.2 ? Math.sign(S.stickX) : 0
  if (!dir) { let best = 1e9; for (const r of S.rivals) { const d = Math.hypot(r.x - you.x, r.z - you.z); if (d < best && Math.abs(r.z - you.z) < 2) { best = d; dir = Math.sign(r.x - you.x) || 1 } } }
  if (tackle(you, dir || 1)) { tkb.classList.add('on'); setTimeout(() => tkb.classList.remove('on'), 120) }
}
tkb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tackleBtn() })

// ---- 進める ----
function nextCross(z) { for (let i = Math.max(0, Math.floor(-z / CH) - 1); i < Math.floor(-z / CH) + 4; i++) { ensure(i); const c = S.chunks[i]; if (c.cross && c.cross.zFar < z) return c.cross } return null }
function obsNear(z, f) { const i0 = Math.max(0, Math.floor(-z / CH) - 1); for (let i = i0; i < i0 + 3; i++) { const c = S.chunks[i]; if (c) for (const o of c.obs) f(o, c) } }
function update(dt) {
  if (!S || S.over || S.preview) return
  S.t += dt
  if (S.bot) S.bot(dt)
  stickTick()
  const you = S.you, di = Math.floor(-you.z / CH)
  ensure(di + 9)
  if (!S.sim) for (const c of S.chunks) { const near = c.z0 > you.z - 160 && c.z0 - CH < Math.max(you.z, S.camz == null ? you.z : S.camz) + 30; if (near && !c.built) build(c); else if (!near && c.built) unbuild(c) }
  if (!S.s && S.nextAt > 0 && S.t >= S.nextAt && !S.endAt) { S.nextAt = 0; startRound() }
  if (S.endAt && S.t >= S.endAt) { end(); return }
  for (let i = Math.max(0, di - 2); i < di + 8; i++) { const c = S.chunks[i]; if (c && c.cross) cars(c, dt) }
  for (let i = Math.max(0, di - 1); i < di + 7; i++) { const c = S.chunks[i]; if (!c) continue; for (const o of c.obs) if (o.kind === 'tourist') { if (o.vx) { o.x += o.vx * dt; if (Math.abs(o.x) > 6.5) o.vx = -o.vx } o.flinch = Math.max(0, o.flinch - dt); if (o.waveT) o.waveT = Math.max(0, o.waveT - dt) } }
  for (const r of S.rivals) rivalThink(r, dt)
  for (const d of S.all) deerStep(d, dt)
  shoulders()
  if (S.s) senbeiStep(S.s, dt)
  if (S.trace && Math.floor(S.t * 2) !== S._tr) { S._tr = Math.floor(S.t * 2); S.events.push(['p', +S.t.toFixed(1), S.all.map(d => d.id[0] + ':' + d.st[0] + ':' + d.x.toFixed(1) + ',' + d.z.toFixed(1) + ',' + d.v.toFixed(1)).join(' '), S.s ? [+S.s.x.toFixed(1), +S.s.z.toFixed(1), +S.s.y.toFixed(2), +S.s.v.toFixed(1)] : null, S.hold]) }
  if (S.s) for (const d of S.all) { if (mouth(d)) break }
  for (let j = crumbs.length - 1; j >= 0; j--) { const p = crumbs[j]; p.life -= dt; p.vy -= 12 * dt; p.m.position.x += p.vx * dt; p.m.position.z += p.vz * dt; p.m.position.y = Math.max(H(p.m.position.z) + 0.02, p.m.position.y + p.vy * dt); if (p.life <= 0) { scene.remove(p.m); crumbs.splice(j, 1) } }
  if (!S.sim && S.hint1 > 0) { S.hint1 -= dt; if (S.hint1 <= 0) { hint(''); $('#finger').hidden = true } }
}
// 信号を守る鹿は、赤なら停止線で止まる。青でも目の前を車が通る間は出ない
function lightStop(d, want) {
  const cr = nextCross(d.z); if (!cr) return want
  for (const ln of cr.lanes) for (const car of ln.cars) if (car.x != null && Math.abs(car.x - d.x) < 2.9 && d.z > ln.z && d.z - ln.z < 2.6) want = 0
  if (d.z > cr.zNear && d.z - cr.zStop < 6) {
    const sg = sig(cr, S.t)
    let stop = !sg.go
    for (const ln of cr.lanes) for (const car of ln.cars) { const togo = d.x * ln.dir - (car.p + 2.1); if (car.v > 1 && togo > -1 && togo < 12) stop = true }
    if (stop) { const room = d.z - cr.zStop; want = Math.min(want, room < 0.15 ? 0 : Math.sqrt(2 * 10 * room)) }
  }
  return want
}
function rivalThink(r, dt) {
  const s = S.s, you = S.you
  let want = r.vmax
  if (s && S.t < r.wake) want = 0
  if (!s) { want = you.z < r.z - 2 ? 2.2 : 0.6; r.aim = clamp(you.x + (r.id === 'boss' ? -1.5 : r.id === 'kid' ? 1.5 : 2.5), -3, 3) }
  else {
    r.react -= dt
    if (r.react <= 0) { r.react = 0.25 + S.R() * 0.15; r.aim = clamp(s.x + s.vx * 0.3 + (S.R() - 0.5) * 0.3, -3.3, 3.3) }
    const dz = r.z - s.z, dist = Math.hypot(s.x - r.x, dz)
    if (dz < -0.3) want = -1.2                     // せんべいが後ろ: 振り返って戻る
    if (r.burst) { if (r.pauseT > 0) { r.pauseT -= dt; want = 0 } else { r.burstT -= dt; if (r.burstT <= 0) { r.pauseT = 0.7 + S.R() * 0.7; r.burstT = 1.0 + S.R() * 1.0 } } }
    // 落ちてくる所を待つ（性格で上手い下手）
    if (dist < 1.8 && s.y > LOW && dz > 0 && (r.tm ?? (r.tm = S.R())) < r.timing) want = Math.min(want, s.v * 0.6)
    if (dist > 2.2) r.tm = null
    // オスは自分の進路に体を寄せてくる
    if (r.id === 'boss' && Math.abs(you.z - r.z) < 2.5 && Math.abs(you.x - s.x) < Math.abs(r.x - s.x) + 1) r.aim = clamp((r.aim + you.x) / 2, -3.3, 3.3)
  }
  if (r.obey) want = lightStop(r, want)
  r.want = want
  if (s && r.st === 'run' && Math.hypot(s.x - r.x, s.z - r.z) < 5) {
    for (const o of S.all) if (o !== r && o.st === 'run' && Math.abs(o.z - r.z) < 1.0 && Math.abs(o.x - r.x) < 1.6 && Math.abs(o.x - s.x) < Math.abs(r.x - s.x) + 0.6) {
      if (S.R() < dt * (r.id === 'boss' ? 1.6 : r.id === 'sly' ? 1.2 : 0.6)) tackle(r, Math.sign(o.x - r.x) || 1)
      break
    }
  }
}
function deerStep(d, dt) {
  d.cd = Math.max(0, d.cd - dt)
  const z0 = d.z
  if (d.st === 'eat' || d.st === 'flip' || d.st === 'stall') {
    d.t -= dt; d.v *= Math.max(0, 1 - 10 * dt)
    if (d.t <= 0 && !(d.st === 'flip' && S.round < d.downUntil)) { if (d.st === 'flip') { d.bumpT = S.t + 1.5; d.dizzy = S.t + 5; d.dizzyRound = S.round } d.st = 'run' }
  } else {
    let want = d.id === 'you' ? (S.hold ? YOU_RUN * (S.runAmt == null ? 1 : S.runAmt) : 0) : d.want
    if (d.dizzy > S.t || d.dizzyRound === S.round) want *= 0.45   // 起き上がっても目が回ってふらふら（5秒）
    if (d.id === 'you') { const s = S.s; if (s && s.z > d.z + 0.3 && S.hold) want = 0 }   // 追い越したら止まって待つ
    d.v += clamp(want - d.v, -(d.id === 'you' ? 26 : 14) * SPD * dt, d.acc * dt)
    // 横断歩道の手前で離したら、停止線でぴたりと止まる（車道に半分はみ出して止まらない）
    if (d.id === 'you' && !S.hold) { const cr = nextCross(d.z); if (cr && d.z > cr.zNear - 0.3 && d.z - cr.zStop < 4) { d.v = Math.min(d.v, Math.sqrt(2 * 30 * SPD * Math.max(0, d.z - cr.zStop))); if (d.z < cr.zStop) d.z = Math.min(cr.zStop, d.z + 3 * dt) } }
    const aim = d.id === 'you' ? S.steerX : d.aim
    const latSp = (d.id === 'you' ? 4.2 : 3.2) * 1.3
    if (d.tkT > 0) { d.tkT -= dt; d.x += d.tkDir * 10 * dt; tackleHits(d) }
    else d.x += clamp(aim - d.x, -latSp * dt, latSp * dt)
  }
  if (d.slx) { d.x += d.slx * dt; d.slx *= Math.max(0, 1 - 5 * dt); if (Math.abs(d.slx) < 0.05) d.slx = 0 }
  d.z -= d.v * dt; d.x = clamp(d.x, -3.4, 3.4); d.ph += Math.abs(d.v) * dt
  // 灯籠・人: 横へよけて抜ける
  if (d.st !== 'flip') obsNear(d.z, o => {
    const dx = d.x - o.x, dz = d.z - o.z, L2 = Math.hypot(dx, dz), R = o.r + d.r * 0.8
    if (L2 < R) {
      const side = Math.sign(dx) || (o.x > 0 ? -1 : 1)
      d.x = clamp(o.x + side * Math.sqrt(Math.max(0, R * R - dz * dz)), -3.4, 3.4)
      if (Math.abs(d.x - o.x) < 0.2) d.z = Math.max(d.z, o.z + 0.1)
      if (o.kind === 'tourist' && !(o.flinch > 0)) o.flinch = 0.9
    }
  })
  // 車の胴にぶつかりそうなら車線の外へ戻る（当たらない）
  const cr = nextCross(d.z + 4)
  if (cr) for (const ln of cr.lanes) for (const car of ln.cars) {
    if (Math.abs(d.z - ln.z) < 0.95 + d.r && Math.abs(d.x - car.x) < 2.1 + d.r) {
      d.z = d.z < ln.z ? Math.min(d.z, ln.z - 1.9) : Math.max(d.z, ln.z + 1.9)
      if (!(d.bumpT > S.t)) startle(d, car, 0)
    }
  }
  void z0
}
// 肩で押し合う（重い方が押し勝つ）
function shoulders() {
  const A = S.all
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = A[i], b = A[j], dx = b.x - a.x, dz = b.z - a.z, L2 = Math.hypot(dx, dz), R = a.r + b.r
    if (L2 < R && L2 > 1e-4) {
      const o = R - L2, wa = b.mass / (a.mass + b.mass), wb = a.mass / (a.mass + b.mass), nx = dx / L2, nz = dz / L2
      const sx = Math.sign(nx) || 1   // 前後に重なっても横へずれる（前へ押し出して車道へ入れない）
      a.x -= sx * o * wa; b.x += sx * o * wb
      a.x = clamp(a.x, -3.4, 3.4); b.x = clamp(b.x, -3.4, 3.4)
      if (o > 0.12 && (a.id === 'you' || b.id === 'you') && !(S.shT > S.t)) { S.shT = S.t + 0.6; S.events.push(['shove', +S.t.toFixed(2), a.id === 'you' ? b.id : a.id]); sfx('step', { vol: 0.35, rate: 0.8 }) }
    }
  }
}
// タックル: 横へ肩から飛び込む。当たった相手はよろけて横へ滑る（重いオスは少しだけ）。外すと自分がよろける
function tackle(d, dir) {
  if (!S || S.over || !S.s || d.st !== 'run' || (d.tkCd || 0) > S.t) return false
  d.tkT = 0.32; d.tkDir = dir; d.tkCd = S.t + 1.1; d.tkHit = false
  if (d.id === 'you') { S.steerX = clamp(d.x + dir * 2.4, -3.3, 3.3); S.events.push(['tackle', +S.t.toFixed(2), 'you']); if (!S.sim) msg(T('tackle'), 500) }
  sfx('step', { vol: 0.6, rate: 0.7 })
  return true
}
function tackleHits(d) {
  if (!(d.tkT > 0) || d.tkHit) return
  for (const o of S.all) {
    if (o === d || o.st === 'flip') continue
    if (Math.abs(o.z - d.z) < 1.3 && (o.x - d.x) * d.tkDir > -0.2 && Math.abs(o.x - d.x) < d.r + o.r + 0.5) {
      d.tkHit = true
      const heavy = o.mass > d.mass * 2
      o.st = 'stall'; o.t = heavy ? 0.35 : 1.1; o.slx = d.tkDir * (heavy ? 1.5 : 6.5); o.v *= 0.3
      o.tkT = 0
      if (heavy) { d.st = 'stall'; d.t = 0.6; d.slx = -d.tkDir * 3; d.tkT = 0 }
      S.events.push(['hit', +S.t.toFixed(2), d.id, o.id]); sfx('bonk', { vol: 0.7, rate: 0.8 })
      if (!S.sim) { if (o.id === 'you') msg(T('tackled'), 700); else if (d.id === 'you') msg(T('tackle') + '!', 600) }
      return
    }
  }
}
// 口で取る: 低い所（落ちてきた所）で当たれば食べる。浮いている時に当たると鼻で弾く
function mouth(d) {
  const s = S.s; if (!s || s.dead || d.st === 'flip' || d.st === 'eat' || d.cd > 0 || d.dizzyRound === S.round) return false
  const mx = d.x, mz = d.z - 0.5 * d.s / 1.35, dist = Math.hypot(s.x - mx, s.z - mz)
  if (dist > 0.66 + d.s * 0.08) return false
  // 落ちてきた所（低い時）に口が届けば取れる。浮いている時に当たると鼻で弾く
  if (s.y < LOW) { d.st = 'eat'; d.t = 0.9; endRound(d.id); return true }
  // 鼻で弾く
  s.vy = Math.max(s.vy, 3.0); s.v = Math.min(vMax(), s.v + 1.6); s.vx += (s.x >= d.x ? 1 : -1) * (2.2 + S.R() * 2.2); s.lean = (S.R() - 0.5) * 0.9
  d.cd = 0.8; d.st = 'stall'; d.t = 0.65
  S.events.push(['bump', +S.t.toFixed(2), d.id]); sfx('bonk', { vol: 0.35, rate: 1.4 })
  if (d.id === 'you' && !S.sim) msg(T('bump'), 600)
  return false
}
function startle(d, car, gap) {
  if (!car.honked) { car.honked = true; sfx('horn', { vol: d.id === 'you' ? 0.8 : 0.5 }); S.events.push(['honk', +S.t.toFixed(2), d.id]) }
  if (d.st === 'flip' || d.st === 'eat') return
  if (gap < 6 && car.v > 5) {   // ゆっくり動く車（信号の変わり目に残った車）ではひっくり返らない。クラクションで止まるだけ
    // ひっくり返って少し固まり、起き上がる（2026-12-05 本人「ひっくり返ったまま」→ 次の勝負まで寝たままをやめた）
    d.st = 'flip'; d.t = 3.2; d.roll = 0; d.downUntil = 0; S.events.push(['flip', +S.t.toFixed(2), d.id])
    if (!S.sim && d.id === 'you') { msg(T('honk'), 900, T('flip')); if (!S.snapKeep) { S.snapAt = S.t + 0.4; S.snapCap = T('flip') } }
  } else if (d.st !== 'stall') { d.st = 'stall'; d.t = 0.9 }
}
function cars(c, dt) {
  const X = c.cross, you = S.you
  if (X.zFar > you.z + 45 || X.zNear < you.z - 140) { for (const ln of X.lanes) { for (const car of ln.cars) if (car.obj) { scene.remove(car.obj); car.obj = null } ln.cars.length = 0 } return }
  const sg = sig(X, S.t)
  const ci = Math.floor((S.t + X.off) / CYC), tt = (S.t + X.off) % CYC, lead = BLINK + 0.5 - tt
  // 車の波: 車の青の少し前から遠くに見え始め、両車線とも同じ頃に来る。波の前か後ろに切れ目がある
  if (tt >= GO - 1.5 && tt < CARS_END && X.wave !== ci) {
    X.wave = ci
    // 波は2〜3台で短く、通り過ぎた後に青まで2秒ほど空く（見ていれば、波の後ろについて渡れる）
    const n = 3 + Math.floor(S.R() * (1.5 + X.dens * 0.5)), gapT = 0.6 + S.R() * 0.15
    const a = S.R() * Math.max(0, (CARS_END - BLINK - 0.5) - n * gapT - 2.2)
    X.lanes.forEach((L2, li) => { for (let j = 0; j < n; j++) { const v = 9.5 + S.R() * 2, arr = a + li * 0.45 + j * gapT; L2.cars.push({ p: -3.6 - 2.1 - v * (arr + Math.max(0, lead)) - 1, v, vmax: v, model: Math.floor(S.R() * CAR_PROTOS.length), honked: false, obj: null, passed: false }) } })
  }
  for (const ln of X.lanes) {
    ln.cars.sort((a, b) => b.p - a.p)
    for (let j = 0; j < ln.cars.length; j++) {
      const car = ln.cars[j]; let lim = 1e9
      if (j > 0) lim = ln.cars[j - 1].p - 5.4
      const front = car.p + 2.1
      const cyc = Math.floor((S.t + X.off - CARS_END) / CYC)
      if (!sg.cars) { if (car.cyc !== cyc) { car.cyc = cyc; car.stop = front < -3.8 && car.v * car.v / 18 < -4.0 - front + 0.8 } } else car.cyc = -1
      if (!sg.cars && car.stop) lim = Math.min(lim, -4.0 - 2.1)
      // 鹿（自分でもライバルでも）が車線にいたら止まる。止まる理由が鹿の時だけクラクション
      let blocker = null, bgap = 0
      for (const d of S.all) {
        const pd = d.x * ln.dir
        if (Math.abs(d.z - ln.z) < 1.5 && pd > front - 0.6) { const L2 = pd - 0.6 - 1.1 - 2.1; if (L2 < lim - 0.3) { lim = L2; if (pd - front < 18) { blocker = d; bgap = pd - 0.6 - front } } }
      }
      const room = lim - car.p
      let v = Math.min(car.vmax, car.v + 4 * dt)
      if (room < 30) v = Math.min(v, Math.sqrt(Math.max(0, 2 * 9 * room)))
      if (blocker && car.v > 1.5 && !car.honked && bgap < 10) startle(blocker, car, bgap)
      if (!blocker && S.all.every(d => Math.abs(d.z - ln.z) > 2.2)) car.honked = false
      car.v = Math.max(0, v); const np = car.p + car.v * dt
      car.p = Math.max(car.p, Math.min(np, lim > car.p ? lim : car.p))
      car.x = car.p * ln.dir
      if (!car.passed && car.v > 3 && car.p > -24 && car.p < -4 && Math.abs(you.z - ln.z) < 16) { car.passed = true; sfx('carpass', { vol: 0.55, rate: 0.9 + car.vmax / 40 }) }
      const s = S.s
      if (s && !s.dead && s.y < 0.3 && Math.abs(s.z - ln.z) < 0.95 && Math.abs(s.x - car.x) < 2.1) {
        // 浮いている時と、タイヤの間を抜けた時（半分）は風にあおられて向こうへ飛ぶだけ。地面でタイヤに当たった時だけ粉々
        if (car.v > 0.6) { if (s.y > 0.35 || (s.safeT || 0) > S.t || S.R() < 0.5) { if (!((s.safeT || 0) > S.t)) { s.safeT = S.t + 0.8; s.vy = 3.2; s.v = 2.2 * SPD; s.vx *= 0.3; S.events.push(['whoosh', +S.t.toFixed(2)]) } } else endRound('none', 'crush') } else if (!s.flat) { s.v = 0; s.flat = true; s.vx = 0 }
      }
    }
    for (let j = ln.cars.length - 1; j >= 0; j--) if (ln.cars[j].p > 48) { const car = ln.cars[j]; if (car.obj) scene.remove(car.obj); ln.cars.splice(j, 1) }
  }
}
function senbeiStep(s, dt) {
  s.t += dt
  const c = chunkAt(s.z), z0 = s.z
  if (s.flat) { s.y = 0 } else {
    const ground = s.y <= 0.001 && s.vy <= 0
    if (ground) {
      s.v += c.acc * SPD * dt; s.v = s.slow ? clamp(s.v, 0.5, 1.0) : clamp(s.v, 1.4 * SPD, vMax())
      s.lean += (S.R() - 0.5) * 2.4 * dt; s.lean *= 1 - 0.35 * dt; s.lean = clamp(s.lean, -0.45, 0.45)
      s.vx += s.lean * s.v * 0.5 * dt
      // 転がりながら跳ねる（落ちてきた所が取りどき）
      s.hopT -= dt; if (s.hopT <= 0) { s.vy = 2.7 + S.R() * 0.9; s.hopT = 0.15 + S.R() * 0.35 }
    }
    // 逃げスキル: 口が近づくとジャンプでよける。6割は鹿の頭を跳び越えて後ろへ（勝負が進むほど上手い。続けては出せない）
    s.dcd = (s.dcd || 0) - dt
    if (s.dcd <= 0 && s.y < 0.3 && !s.flat) {
      let near = null; for (const d of S.all) { if (d.st !== 'run') continue; const mz = d.z - 0.5 * d.s / 1.35; if (Math.hypot(s.x - d.x, s.z - mz) < 1.5 && d.z > s.z - 0.4) { near = d; break } }
      if (near) {
        s.dcd = 0.25
        if ((s.nd || 0) < 2 + (S.round >> 2) && S.R() < 0.55 + 0.03 * S.round) { s.nd = (s.nd || 0) + 1; let side = s.x >= near.x ? 1 : -1; if (c.type === 'town' && c.gutter === side && Math.abs(s.x) > 1.5) side = -side; s.vy = 5.0 + S.R() * 0.8; s.vx = side * (0.8 + S.R() * 1.2); s.v = !s.slow && S.R() < 0.6 ? -(1.2 + S.R() * 1.2) * SPD : Math.max(s.v, 2.0 * SPD);  s.dcd = 1.0; s.spin = 1; S.events.push(['dodge', +S.t.toFixed(2), near.id]); sfx('bonk', { vol: 0.3, rate: 1.9 }); if (!S.sim && near.id === 'you') msg(T('dodge'), 600) }
      }
    }
    s.vx *= 1 - 0.6 * dt
    s.x += s.vx * dt; s.z -= s.v * dt; s.roll += s.v * dt / 0.3
    if (s.y > 0 || s.vy > 0) { s.vy -= 13 * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; if (s.vy < -3.2) s.vy = -s.vy * 0.3; else s.vy = 0 } }
    const lim = 3.72, side = Math.sign(s.x)
    if (Math.abs(s.x) > lim) {
      // 溝に落ちる時は3回に1回（残りは溝のふちで跳ね返る）
      if (c.type === 'town' && c.gutter === side && s.y < 0.25 && !s.gutChk) { s.gutChk = true; if (S.R() < 0.33) { endRound('none', 'gutter'); return } }
      const openCross = c.cross && s.z < c.cross.zNear && s.z > c.cross.zFar
      if (openCross) { if (Math.abs(s.x) > 7) { endRound('none', 'far'); return } }
      else { s.gutChk = false; s.x = side * lim; s.vx = -Math.abs(s.vx) * side * 0.55 - side * 0.7; s.lean = -side * (0.15 + S.R() * 0.2) }
    }
    for (const zs of c.steps) if (z0 > zs && s.z <= zs && s.y < 0.5) {
      // 渡りきった先の縁石に当たって倒れる → 青になるのを待つ鹿と、車の切れ目に飛び出す鹿の勝負
      if (c.cross && zs === c.cross.zFar) { s.slow = true; s.v = 0.8; s.vx *= 0.3; s.vy = 2.6; s.x = clamp(s.x, -3, 3); S.events.push(['curb', +S.t.toFixed(2)]); break }
      s.vy = 2.2 + S.R() * 1.0; s.vx += (S.R() - 0.5) * 2.2; s.lean = (S.R() - 0.5) * 0.8
    }
    for (const zs of c.bumps) if (z0 > zs && s.z <= zs && s.y < 0.2 && Math.abs(s.x) < 1.8) { s.vy = 1.6; s.vx += (S.R() - 0.5) * 1.6 }
    obsNear(s.z, o => {
      const dx = s.x - o.x, dz = s.z - o.z, L2 = Math.hypot(dx, dz), R = o.r + 0.18
      if (L2 < R && s.y < 1.0) { const nx = dx / (L2 || 1); s.x = o.x + nx * R; s.z = o.z + (dz / (L2 || 1)) * R; s.vx = nx * (2.0 + S.R() * 1.2); s.v *= 0.75; s.vy = Math.max(s.vy, 1.4); s.lean = -s.lean; if (o.kind === 'tourist') o.flinch = Math.max(o.flinch, 0.5) }
    })
  }
  let zmin = 1e9, zmax = -1e9; for (const d of S.all) { zmin = Math.min(zmin, d.z); zmax = Math.max(zmax, d.z) }
  if (s.z < zmin - 30 * SPD || s.z > zmax + 12 || S.t - S.roundT0 > 40) endRound('none', 'far')
}

// ---- 描画 ----
function render() {
  if (S) {
    const you = S.you
    S.camx += (you.x * 0.55 - S.camx) * 0.08
    const k = clamp(Math.abs(you.v) / YOU_RUN, 0, 1); S.camk = (S.camk || 0) + (k - (S.camk || 0)) * 0.06
    const fov = 60 + 16 * S.camk; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix() }
    const bob = Math.sin(you.ph * 2.2) * 0.07 * S.camk
    // 次の勝負の場所へは暗くせず、カメラが前へ滑って追いつく（2026-12-05 本人「あっの時に暗くなるのやめて」）
    if (S.camz == null || Math.abs(S.camz - you.z) > 80) S.camz = you.z; S.camz += (you.z - S.camz) * 0.14
    const cz = S.camz
    camera.position.set(S.camx, H(cz) + 4.4 - 0.9 * S.camk + bob, cz + 6.6 - 1.4 * S.camk); camera.lookAt(S.camx * 0.8, H(cz - 8) + 0.3, cz - 8)
    for (const d of S.all) {
      const me = d.me; if (!me) continue
      if (d.st === 'flip') d.roll = d.t < 0.45 ? Math.max(0, d.roll - 0.3) : Math.min(Math.PI, d.roll + 0.35); else d.roll = Math.max(0, d.roll - 0.3)
      me.roll = d.roll
      me.x = d.x; me.z = d.z; me.y = H(d.z) + baked.height * d.s * Math.min(1, d.roll / Math.PI) * 0.92
      const aim = d.id === 'you' ? S.steerX : d.aim
      me.yaw = Math.PI + clamp((aim - d.x) * -0.15, -0.4, 0.4) + (d.v < -0.2 ? Math.PI : 0)
      const sp = Math.abs(d.v)
      me.pose = d.st === 'eat' ? 'eat' + (3 + Math.floor(S.t * 8) % 2) : d.st === 'flip' ? 'idle2' : sp > 3.2 ? 'run' + (Math.floor(d.ph * 1.5 / SPD) % 8) : sp > 0.3 ? 'walk' + (Math.floor(d.ph * 3) % 8) : 'idle'
    }
    for (const x of herd.deer) if (x.fixY) x.y = H(x.z)
    meRing.position.set(you.x, H(you.z) + 0.03, you.z); meRing.visible = !S.over
    tkb.classList.toggle('cd', (S.you.tkCd || 0) > S.t)
    const s = S.s || (S.lastS && S.t - S.lastAt < 0.25 ? S.lastS : null)
    sb.visible = !!s && !(s === S.lastS && S.log[S.log.length - 1] === 'none'); sbShadow.visible = sb.visible
    if (s) {
      const h = H(s.z)
      sb.position.set(s.x, h + s.y + (s.flat ? 0.05 : 0.3), s.z)
      if (s.flat) { sb.rotation.set(0, 0, 0); sbSpin.rotation.set(0, 0, 0); sbDisc.rotation.set(0, 0, 0); sbEdge.rotation.set(0, 0, 0) }
      else { sb.rotation.set(0, 0, s.lean); sbSpin.rotation.x = -s.roll; sbDisc.rotation.set(0, 0, Math.PI / 2); sbEdge.rotation.set(0, 0, Math.PI / 2) }
      sbShadow.position.set(s.x, h + 0.025, s.z); const k = clamp(1 - s.y * 0.5, 0.4, 1); sbShadow.scale.setScalar(k)
    }
    drawPeople(); drawCars(); drawUI()
  }
  herd.update(); shadows.update(herd.deer.filter(x => !x.roll)); stage.render()
  if (S && S.snapAt > 0 && S.t >= S.snapAt) { S.snapAt = -1; try { S.photo = renderer.domElement.toDataURL('image/jpeg', 0.82); S.photoCap = S.snapCap } catch (e) {} }
}
const clock = { last: performance.now() }
function drawPeople() {
  const now = performance.now(), dt = Math.min(0.05, (now - clock.last) / 1000); clock.last = now
  const i0 = Math.max(0, Math.floor(-S.you.z / CH) - 1)
  for (let i = i0; i < i0 + 9 && i < S.chunks.length; i++) for (const o of S.chunks[i].obs) {
    if (o.kind !== 'tourist') continue
    if (!o.obj) {
      const P = PEOPLE[o.who], obj = skClone(P.g.scene); obj.scale.setScalar(P.sc); scene.add(obj)
      o.obj = obj; o.mixer = new THREE.AnimationMixer(obj); o.acts = {}
      for (const n of ['Idle', 'Walk', 'Wave', 'HitRecieve']) if (P.clips[n]) o.acts[n] = o.mixer.clipAction(P.clips[n])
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
  const i0 = Math.max(0, Math.floor(-S.you.z / CH) - 2)
  for (let i = i0; i < i0 + 9 && i < S.chunks.length; i++) {
    const c = S.chunks[i]; if (!c.cross) continue
    const sg = sig(c.cross, S.t), bl = sg.blink && Math.floor(S.t * 4) % 2
    if (c.lamps) { c.lamps.red.material.color.setHex(sg.go || bl ? 0x401010 : 0xff3b2a); c.lamps.blue.material.color.setHex(sg.go || bl ? 0x2fd3b4 : 0x0d3a33); const cs = sg.cars ? 0 : (S.t + c.cross.off) % CYC > CARS_END - 0.6 && (S.t + c.cross.off) % CYC < CARS_END ? 1 : 2; c.lamps.cl.forEach((m, j) => m.material.color.setHex(j === cs ? [0x2fd3b4, 0xffc23a, 0xff3b2a][j] : 0x222222)) }
    for (const ln of c.cross.lanes) for (const car of ln.cars) {
      if (!car.obj) {
        car.obj = CAR_PROTOS[car.model].obj.clone()
        // ライトの光が道に映る（近づく車が遠くからでも分かる）
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.9).rotateX(-Math.PI / 2).translate(5.6, 0.04, 0), new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.32, depthWrite: false }))
        car.obj.add(beam); scene.add(car.obj)
      }
      car.obj.position.set(car.x, H(ln.z) + 0.01, ln.z); car.obj.rotation.y = ln.dir > 0 ? 0 : Math.PI
    }
  }
}
function drawUI() {
  const you = S.you, s = S.s, tag = $('#tag')
  if (s && !S.over) {
    const p = project(camera, stage.cv, s.x, H(s.z) + s.y + 0.85, s.z), W = innerWidth
    const dist = Math.max(0, Math.round(you.z - s.z))
    tag.hidden = false; $('#tagd').textContent = dist + 'm'
    tag.style.left = clamp(p.x, 24, W - 24) + 'px'; tag.style.top = Math.max(112, p.y) + 'px'
    tag.classList.toggle('low', s.y < LOW)   // 低い＝取りどき（緑）、浮いている＝赤
  } else tag.hidden = true
  for (const r of S.rivals) if (r.tag) {
    const p = project(camera, stage.cv, r.x, H(r.z) + baked.height * r.s + 0.35, r.z)
    const on = !S.over && p.y > 90 && p.y < innerHeight - 40 && p.x > 10 && p.x < innerWidth - 10 && r.z < you.z + 5
    r.tag.hidden = !on; if (on) { r.tag.style.left = p.x + 'px'; r.tag.style.top = p.y + 'px'; r.tag.classList.toggle('flip', r.st === 'flip') }
  }
  const cr = nextCross(you.z), sigEl = $('#sig')
  if (cr && cr.zStop > you.z - 40 && !S.over) {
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
// 見たものから決め、手が動くのは 0.45〜0.9 秒あと。決めるのは 0.25〜0.45 秒おき
// human（読む）: 赤や車の波を見て停止線で止まる・切れ目で出る／浮いているせんべいに近づいたら少し離して落ちるのを待つ
// hold（押しっぱなし）: ずっと押してせんべいへ寄るだけ／idle: 何もしない
function makeBot(mode, seed) {
  const R = rng(seed * 7 + 1), q = []
  let next = 0, finger = 0
  const later = (dly, f) => q.push([S.t + dly, f])
  return dt => {
    const d = S.you, s = S.s
    for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= S.t) { const f = q[j][1]; q.splice(j, 1); f() }
    S.steerX += clamp(finger - S.steerX, -7 * dt, 7 * dt)
    if (mode === 'idle' || S.t < next) return
    next = S.t + 0.25 + R() * 0.2
    const dly = 0.45 + R() * 0.45
    if (!s || s.dead) { later(dly, () => { S.hold = false }); return }
    let tx = s.x + s.vx * 0.4 + (R() - 0.5) * 0.8
    if (mode !== 'hold') obsNear(d.z, o => { if (o.z < d.z && o.z > d.z - 5 && Math.abs(o.x - tx) < 1.0 && Math.abs(o.x - d.x) < 1.4) tx = o.x + (tx >= o.x ? 1.4 : -1.4) })
    later(dly * 0.7, () => { finger = clamp(tx, -3.3, 3.3) })
    if (mode === 'hold') { later(dly, () => { S.hold = true }); return }
    let go = true
    // 横断歩道: 赤で車が見えるなら停止線で待つ
    const cr = nextCross(d.z)
    // 車道に入ってしまったら止まらず渡りきる。入る前だけ、出る／止まるを決める
    if (cr && d.z > cr.zNear + (d.v < 1 ? -1.2 : 0.2) && d.z - cr.zStop < 11 * SPD) {
      // 人の読み方: 青なら出る。赤なら、動いている車が25m以内に見える間は待ち、見えなくなったら出る（止まって待っている車は、車の信号が赤なら気にしない）
      const sgp = sig(cr, S.t)
      if (!sgp.go) for (const ln of cr.lanes) for (const car of ln.cars) { const togo = d.x * ln.dir - (car.p + 2.1); const seen = togo * (0.85 + R() * 0.3); if (seen > -5 && seen < 14 && (car.v > 0.5 || sgp.cars)) go = false }
      // 止まると決めたら、自分の遅れの分だけ早めに離す（線の手前で止まる）
      if (!go) go = d.z - cr.zStop > 4 + d.v * (dly + 0.3)
      if (S.trace) S.events.push(['dec', +S.t.toFixed(2), go, +(d.z - cr.zStop).toFixed(1), sig(cr, S.t).go, cr.lanes.map(ln => ln.cars.map(c => Math.round(d.x * ln.dir - (c.p + 2.1)) + '/' + c.v.toFixed(0)).join(' '))])
    }
    // 追いついたら離して止まり、落ちてくる所を口で取る（見込みは目測。早すぎ・遅すぎもある）
    const dist = Math.hypot(s.x - d.x, s.z - d.z)
    // 横に並んだライバルが自分よりせんべいに近ければ、タックルで押しのける
    if (dist < 6) for (const r of S.rivals) if (r.st === 'run' && Math.abs(r.z - d.z) < 1.0 && Math.abs(r.x - d.x) < 1.6 && Math.abs(r.x - s.x) < Math.abs(d.x - s.x) && R() < 0.7) { const dir = Math.sign(r.x - d.x) || 1; later(dly, () => tackle(S.you, dir)); break }
    later(dly, () => { S.hold = go })
  }
}
function sim(mode, seed, trace = false) {
  dbg.pause(true)
  start(seed, { sim: true }); S.trace = trace; S.bot = makeBot(mode, seed)
  const dt = 1 / 60
  while (!S.over && S.t < 400) update(dt)
  const ev = S.events
  const r = { mode, seed, you: S.taken.you, taken: { ...S.taken }, first: S.log[0], flips: ev.filter(e => e[0] === 'flip' && e[2] === 'you').length, rivalFlips: ev.filter(e => e[0] === 'flip' && e[2] !== 'you').length, bumps: ev.filter(e => e[0] === 'bump' && e[2] === 'you').length, t: Math.round(S.t), ev: trace ? ev : undefined }
  for (const c of S.chunks) unbuild(c); herd.deer.length = 0; S = null
  dbg.pause(false); start(7, { preview: true }); show('title')
  return r
}

window.__ndE = {
  dbg, get S() { return S }, sim,
  autoplay: (mode = 'human', seed = 1) => { if (S) S.bot = makeBot(mode, seed) },
  until: (kind, max = 6000, who) => { for (let i = 0; i < max && S && !S.over; i++) { const n = S.events.length; dbg.step(1); if (S.events.slice(n).some(e => e[0] === kind && (!who || e[2] === who))) return true } return false },
  world: () => S ? { dx: S.you.x, dz: S.you.z, v: S.you.v, st: S.you.st, hold: S.hold, s: S.s ? { x: S.s.x, z: S.s.z, y: S.s.y } : null, you: S.taken.you, round: S.round, over: S.over, t: S.t } : null,
  endNow: () => { if (S) { S.endAt = S.t + 0.01 } },
}
window.__ndEReady = true
