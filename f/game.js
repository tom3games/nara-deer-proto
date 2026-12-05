// 試作F「せんべい泥棒を追え」: 二本足で立ち上がった奈良の鹿が、鹿せんべいの束を抱えて逃げる泥棒を路地で追う
import { THREE, makeStage, rng, clamp, $, show, hideLoad, loop, project } from '../shared/common.js'
import { bakeDeer, Herd } from './deer.js'
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js'
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js'
import { clone as skClone } from '../lib/utils/SkeletonUtils.js'
window.__jsUp = true
// 拡大止め（shared の guards と同じ。止められない touchend は止めようとしない＝Chromium の警告を出さない）
;(() => {
  const opt = { passive: false }, stop = e => { if (e.cancelable) e.preventDefault() }
  ;['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, stop, opt))
  document.addEventListener('touchmove', e => { if (e.touches && e.touches.length > 1) stop(e) }, opt)
  let last = 0
  document.addEventListener('touchend', e => { const n = Date.now(); if (n - last < 300 && !(e.target.closest && e.target.closest('button,a'))) stop(e); last = n }, opt)
  document.addEventListener('dblclick', stop, opt)
  addEventListener('wheel', e => { if (e.ctrlKey) stop(e) }, opt)
  addEventListener('contextmenu', stop)
})()

// ---- 文言 ----
const L = {
  ja: { sub: '奈良の鹿、二本足で走る', name: 'せんべい泥棒<span class="s2">を追え</span>', m1: 'なぞる: 左右に走る。こぼれたかけらを拾うと速くなる', m2: '上下にはらう: 跳ぶ・すべりこむ', m3: 'タップ: タックル。近づいたらタップで飛びかかる', start: '追いかける', credit: '3D: Quaternius / Kenney（CC0）。音: EZduzziteh・rubberduck・Kenney ほか（CC0・PD）', retry: 'もう一回', back: '試作の一覧へ', loading: '泥棒が走り出した', bl: '泥棒まで', pounce: 'タップ',
    hint: 'かけらを拾うと速くなる',
    got: '取り返した', lost: '逃げられた', gotSub: t => `${t}秒で追いついた`, lostSub: m => `いちばん近づいたのは ${m}m`, capGot: 'せんべい、みんなで分けました', capLost: '屋根の上で1枚かじられた',
    stat: r => `拾ったかけら ${r.picks}　タックル ${r.tackles}`,
    ranks: ['せんべいは屋根の上', '見送った鹿', '食い下がった鹿', 'あと一歩の鹿', '取り返した鹿', '奈良町の韋駄天'],
    share: (r) => r.caught ? `二本足の鹿になって、せんべい泥棒を${r.time}秒で捕まえた` : `二本足の鹿になって、せんべい泥棒を追った。あと${r.minGap}mで逃げられた`, title: 'せんべい泥棒を追え' },
  en: { sub: 'A Nara deer, on two legs', name: 'Catch the<span class="s2">Cracker Thief</span>', m1: 'Drag: run left/right. Grab dropped crumbs to speed up', m2: 'Flick up/down: jump, slide', m3: 'Tap: tackle. Tap when close to pounce', start: 'Chase', credit: '3D: Quaternius / Kenney (CC0). Sounds: EZduzziteh, rubberduck, Kenney etc. (CC0/PD)', retry: 'Again', back: 'All prototypes', loading: 'The thief is running', bl: 'TO THIEF', pounce: 'TAP',
    hint: 'Grab crumbs to speed up',
    got: 'Got them back', lost: 'He got away', gotSub: t => `Caught in ${t}s`, lostSub: m => `Closest: ${m}m`, capGot: 'Crackers for everyone', capLost: 'He ate one on the roof',
    stat: r => `Crumbs ${r.picks}  Tackles ${r.tackles}`,
    ranks: ['Crackers on the roof', 'Watched him go', 'Kept up', 'So close', 'Got them back', 'Fastest hooves in Naramachi'],
    share: (r) => r.caught ? `As a two-legged Nara deer I caught the cracker thief in ${r.time}s.` : `As a two-legged Nara deer I chased the cracker thief. Missed by ${r.minGap}m.`, title: 'Catch the Cracker Thief' },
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
const SKY = 0xe4e2d8
const stage = makeStage({ fov: 70, far: 420, fog: [SKY, 40, 135], bg: SKY })
const { scene, camera, renderer } = stage
const lam = c => new THREE.MeshLambertMaterial({ color: c })
let loaded = 0; const TOTAL = 6
const prog = () => { loaded++; const b = $('#loadbar'); if (b) b.style.width = Math.round(loaded / TOTAL * 100) + '%' }

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t
}
const tr = rng(11)
// 石畳（長方形の石を互い違いに）
const stoneTex = canvasTex(256, 512, (g, w, h) => {
  g.fillStyle = '#6f6a60'; g.fillRect(0, 0, w, h)
  let y = 0, row = 0
  while (y < h) { const rh = 34 + tr() * 18; let x = row++ % 2 ? -30 : -tr() * 20; while (x < w) { const rw = 52 + tr() * 40, l = 50 + tr() * 16; g.fillStyle = `hsl(${30 + tr() * 18},${6 + tr() * 8}%,${l}%)`; g.fillRect(x + 2, y + 2, rw - 4, rh - 4); x += rw } y += rh }
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(40,34,28,${tr() * 0.14})`; g.fillRect(tr() * w, tr() * h, 2, 2) }
}, 2, 3)
// 町家の格子（1階）
const latticeTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#2a1c12'; g.fillRect(0, 0, w, h)
  for (let x = 2; x < w; x += 7) { g.fillStyle = '#5a3a22'; g.fillRect(x, 0, 4, h) }
  g.fillStyle = '#3b2716'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 10, w, 10)
}, 3, 1)
// 2階の漆喰と虫籠窓
const plasterTex = canvasTex(128, 64, (g, w, h) => {
  g.fillStyle = '#e8e0cc'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(120,100,70,${tr() * 0.06})`; g.fillRect(tr() * w, tr() * h, 3, 3) }
  g.fillStyle = '#3a2a1a'; g.fillRect(30, 20, 68, 24)
  g.fillStyle = '#d9cfb8'; for (let x = 34; x < 96; x += 8) g.fillRect(x, 20, 4, 24)
}, 2, 1)
// 瓦
const tileTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#56575c'; g.fillRect(0, 0, w, h)
  for (let x = 0; x < w; x += 8) { g.fillStyle = '#6a6b71'; g.fillRect(x, 0, 4, h); g.fillStyle = '#3f4045'; g.fillRect(x + 6, 0, 2, h) }
}, 6, 1)
// 土塀（土色の壁に白い筋）
const wallTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#c9a66e'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(110,80,40,${tr() * 0.12})`; g.fillRect(tr() * w, tr() * h, 3, 2) }
  g.fillStyle = '#f2ead6'; for (let k = 0; k < 3; k++) g.fillRect(0, 30 + k * 16, w, 5)
}, 4, 1)
// 唐草の風呂敷
function karakusa(face) {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#2f7a3a'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#eef3e6'; g.lineWidth = 3.2; g.lineCap = 'round'
    const R = rng(5)
    for (let y = 8; y < h + 20; y += 26) for (let x = (y / 26 % 2) * 22; x < w + 30; x += 44) {
      g.beginPath(); for (let a = 0; a < 9; a += 0.25) { const r = 2 + a * 1.6; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9) } g.stroke()
      g.beginPath(); g.moveTo(x + 14, y + 4); g.quadraticCurveTo(x + 26, y + 16 + R() * 4, x + 40, y + 10); g.stroke()
    }
    if (face) {
      // 前（u=0.25）に顔の窓: 肌・目・鼻の下で結んだ布
      const cx = w * 0.25
      g.fillStyle = '#d9a77a'; g.beginPath(); g.ellipse(cx, h * 0.56, w * 0.085, h * 0.2, 0, 0, Math.PI * 2); g.fill()
      g.fillStyle = '#1b130c'; g.fillRect(cx - 14, h * 0.5, 7, 5); g.fillRect(cx + 7, h * 0.5, 7, 5)
      g.fillStyle = '#3d4a58'; g.globalAlpha = 0.55; g.beginPath(); g.ellipse(cx, h * 0.74, w * 0.07, h * 0.08, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1
      g.fillStyle = '#2f7a3a'; g.fillRect(cx - w * 0.09, h * 0.6, w * 0.18, h * 0.07)
    }
  })
}
const M = {
  skin: lam(0xd9a77a), edge: lam(0xa87a36), crate: lam(0xb08a58),
  wood: lam(0x4a3220), woodL: lam(0x7a5434), dark: lam(0x2a2420), white: lam(0xf2efe6), red: lam(0xc8321e), shu: lam(0xc8442a), indigo: lam(0x2b3a5c),
  stone: new THREE.MeshLambertMaterial({ map: stoneTex }), lattice: new THREE.MeshLambertMaterial({ map: latticeTex }), plaster: new THREE.MeshLambertMaterial({ map: plasterTex }),
  tile: new THREE.MeshLambertMaterial({ map: tileTex }), wall: new THREE.MeshLambertMaterial({ map: wallTex }), lant: lam(0x9d978a), bamboo: lam(0xc9a45a), grass: lam(0x9aa064),
  sugi: lam(0x2f5a3a), trunk: lam(0x5a4026), pine: lam(0x3f6a3a), towel: lam(0xe9e6dc), towel2: lam(0x6d88b0), cloth: new THREE.MeshLambertMaterial({ map: karakusa(false) }),
}
const lanternGeo = (() => mergeGeometries([
  new THREE.CylinderGeometry(0.42, 0.48, 0.3, 6).translate(0, 0.15, 0), new THREE.CylinderGeometry(0.15, 0.17, 1.0, 8).translate(0, 0.8, 0),
  new THREE.CylinderGeometry(0.34, 0.3, 0.12, 6).translate(0, 1.36, 0), new THREE.BoxGeometry(0.42, 0.42, 0.42).translate(0, 1.62, 0),
  new THREE.ConeGeometry(0.62, 0.42, 6).translate(0, 2.04, 0), new THREE.SphereGeometry(0.11, 8, 6).translate(0, 2.3, 0)].map(g => g.toNonIndexed())))()

// ---- 素材 ----
const gl = new GLTFLoader()
const BUF = {}
const loadGLB = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer() }).then(ab => { BUF[url] = ab; return new Promise((ok, ng) => gl.parse(ab, url.replace(/[^/]*$/, ''), g => { prog(); ok(g) }, ng)) })
const [runG, anim2G, deerG, manG, womanG] = await Promise.all(['../assets/f/runner.glb', '../assets/f/anim2.glb', '../assets/deer.glb', '../assets/people/man.glb', '../assets/people/woman.glb'].map(loadGLB))
// 群れの鹿は同じ glb をもう一度組み立てて焼く（読み込みは1回）
const baked = bakeDeer(await new Promise((ok, ng) => gl.parse(BUF['../assets/deer.glb'], '../assets/', ok, ng))); prog()
const herd = new Herd(scene, baked, 90)
const CLIPS = {}
for (const a of [...runG.animations, ...anim2G.animations]) CLIPS[a.name] = a
const UPPER = /^(spine_02|spine_03|clavicle|upperarm|lowerarm|hand|neck_01|Head)/
function part(name, upper) { const c = CLIPS[name]; return new THREE.AnimationClip(name + (upper ? '_U' : '_L'), c.duration, c.tracks.filter(t => UPPER.test(t.name.split('.')[0]) === upper)) }
// マネキンの頭（Head の骨に乗る頂点）を首の付け根に畳む。鹿の頭・泥棒の頭巾を代わりに付ける
runG.scene.updateMatrixWorld(true)
runG.scene.traverse(o => {
  if (!o.isSkinnedMesh) return
  const bones = o.skeleton.bones, hi = bones.findIndex(b => b.name === 'Head'), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, pos = o.geometry.attributes.position
  // 立ち姿では、ジオメトリの座標 = メッシュのローカル。骨の世界位置をローカルへ
  const hp2 = new THREE.Vector3().setFromMatrixPosition(bones[hi].matrixWorld).applyMatrix4(o.matrixWorld.clone().invert())
  for (let i = 0; i < pos.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === hi) w += sw.getComponent(i, k); if (w > 0.5) pos.setXYZ(i, hp2.x, hp2.y - 0.04, hp2.z) }
  pos.needsUpdate = true; o.geometry.computeBoundingSphere()
})
// 鹿の頭（Quaternius Deer の頭と耳の骨に乗る三角形）を切り出して、固定の形にする
const deerHead = (() => {
  const sc = deerG.scene; sc.updateMatrixWorld(true)
  const hb = sc.getObjectByName('Head'), hp = new THREE.Vector3(); hb.getWorldPosition(hp)
  const parts = [], v = new THREE.Vector3()
  sc.traverse(o => {
    if (!o.isSkinnedMesh) return
    const names = o.skeleton.bones.map(b => b.name), si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, n = si.count
    const keep = new Uint8Array(n)
    for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (/^(Head|Ear|Neck3)/.test(names[si.getComponent(i, k)])) w += sw.getComponent(i, k); keep[i] = w > 0.5 }
    const idx = o.geometry.index ? o.geometry.index.array : [...Array(n).keys()]
    const P = [], C = [], mat = Array.isArray(o.material) ? o.material[0] : o.material, col = mat.color, vc = o.geometry.attributes.color
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (!(keep[a] && keep[b] && keep[c])) continue
      for (const i of [a, b, c]) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld).sub(hp); P.push(v.x, v.y, v.z); const k = vc ? [vc.getX(i), vc.getY(i), vc.getZ(i)] : [1, 1, 1]; C.push(col.r * k[0], col.g * k[1], col.b * k[2]) }
    }
    if (!P.length) return
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); parts.push(g)
  })
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g
})()
const deerHeadMat = new THREE.MeshLambertMaterial({ vertexColors: true })
// 人（観光客）
function personProto(g) { const bb = new THREE.Box3().setFromObject(g.scene), sz = new THREE.Vector3(); bb.getSize(sz); return { g, sc: 1.68 / sz.y, clips: Object.fromEntries(g.animations.map(a => [a.name, a])) } }
const PEOPLE = [personProto(manG), personProto(womanG)]

// ---- 二本足の鹿と泥棒を組む ----
function attach(rig, bone, mesh, wx, wy, wz, rx = 0, ry = 0, rz = 0) {
  // 立ち姿（バインド）での世界の位置・向きを、骨のローカルに直して付ける
  const b = rig.bones[bone], inv = b.matrixWorld.clone().invert()
  const m = new THREE.Matrix4().compose(new THREE.Vector3(wx, wy, wz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)).premultiply(inv)
  m.decompose(mesh.position, mesh.quaternion, mesh.scale); b.add(mesh); return mesh
}
// 二本足の鹿の毛: 体は鹿色（背は濃く）・胸と腹は白・足先は黒い蹄・手先は畳んで蹄を付ける。関節の輪も同じ毛の色
const deerBodyMat = new THREE.MeshLambertMaterial({ vertexColors: true })
function furColors(o) {
  const g = o.geometry.clone(), pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = o.skeleton.bones, n = pos.count
  const col = new Float32Array(n * 3), R = rng(9), c = new THREE.Color(), base = new THREE.Color(0xa86f3a), dark = new THREE.Color(0x7c4d24), cream = new THREE.Color(0xeee2c6), hoof = new THREE.Color(0x26201c)
  const w = (i, re) => { let t = 0; for (let k = 0; k < 4; k++) if (re.test(bones[si.getComponent(i, k)].name)) t += sw.getComponent(i, k); return t }
  const handIdx = { l: bones.findIndex(b => b.name === 'hand_l'), r: bones.findIndex(b => b.name === 'hand_r') }
  const inv = o.matrixWorld.clone().invert(), hp = {}
  for (const s of ['l', 'r']) hp[s] = new THREE.Vector3().setFromMatrixPosition(bones[handIdx[s]].matrixWorld).applyMatrix4(inv)
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    // 手と指は手首に畳む（蹄を別に付ける）
    const wl = w(i, /^(hand_l|index_0\d_l|middle_0\d_l|pinky_0\d_l|ring_0\d_l|thumb_0\d_l)/), wr = w(i, /^(hand_r|index_0\d_r|middle_0\d_r|pinky_0\d_r|ring_0\d_r|thumb_0\d_r)/)
    if (wl > 0.5 || wr > 0.5) { const h = wl > 0.5 ? hp.l : hp.r; pos.setXYZ(i, h.x, h.y, h.z) }
    c.copy(base)
    if (z < -0.04 && y > 0.95) c.lerp(dark, clamp((-z - 0.04) * 6, 0, 0.8))
    if (z > 0.03 && y > 0.92 && y < 1.45) c.lerp(cream, clamp((z - 0.03) * 12, 0, 1) * clamp(1.3 - Math.abs(x) / 0.13, 0, 1))
    if (y < 0.55) c.lerp(dark, clamp((0.55 - y) * 2.5, 0, 0.6))
    if (w(i, /^(foot|ball)/) > 0.4 || y < 0.12) c.copy(hoof)
    if (w(i, /^lowerarm/) > 0.5) c.lerp(dark, 0.35)
    const v = 0.93 + R() * 0.12; col[i * 3] = c.r * v; col[i * 3 + 1] = c.g * v; col[i * 3 + 2] = c.b * v
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); pos.needsUpdate = true; g.computeVertexNormals(); return g
}
function makeRig(kind) {
  const root = new THREE.Group(), obj = skClone(runG.scene); root.add(obj)
  const rig = { root, obj, bones: {}, kind, acts: {}, cur: {}, mixer: new THREE.AnimationMixer(obj) }
  obj.traverse(o => {
    if (o.isBone) rig.bones[o.name] = o
    if (o.isMesh) { o.frustumCulled = false; const main = /Main/.test(o.material.name); if (kind === 'deer') { o.geometry = furColors(o); o.material = deerBodyMat } else o.material = new THREE.MeshLambertMaterial({ color: main ? 0x2c3140 : 0x1c2028 }) }
  })
  obj.updateMatrixWorld(true)
  const hy = new THREE.Vector3().setFromMatrixPosition(rig.bones.Head.matrixWorld).y
  if (kind === 'deer') {
    const h = new THREE.Mesh(deerHead, deerHeadMat); const k = 0.47; h.scale.setScalar(k)
    const g = new THREE.Group(); g.add(h); h.position.set(0, -0.02, 0.0)
    attach(rig, 'Head', g, 0, hy + 0.1, 0.03, -0.25, 0, 0)
    // 白いお尻と短い尻尾
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 8), M.white); rump.scale.set(1.05, 0.9, 0.24)
    attach(rig, 'pelvis', rump, 0, 0.97, -0.13)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.01, 4, 20, Math.PI), M.dark); attach(rig, 'pelvis', rim, 0, 0.962, -0.125)
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.15, 6), lam(0x5a3a1e)); attach(rig, 'pelvis', tail, 0, 1.03, -0.16, -2.5, 0, 0)
    // 前足の蹄（前腕の向きに、先が二つに割れた黒い蹄）
    for (const s of ['l', 'r']) {
      const hp = new THREE.Vector3().setFromMatrixPosition(rig.bones['hand_' + s].matrixWorld), lp = new THREE.Vector3().setFromMatrixPosition(rig.bones['lowerarm_' + s].matrixWorld)
      const dir = hp.clone().sub(lp).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), e = new THREE.Euler().setFromQuaternion(q)
      const hf = new THREE.Group()
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.06, 10).translate(0, 0.0, 0), lam(0x7c4d24)); hf.add(cuff)
      for (const t of [-1, 1]) { const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.1, 6).translate(0, 0.07, 0), M.dark); toe.position.x = t * 0.02; toe.rotation.z = -t * 0.08; hf.add(toe) }
      attach(rig, 'hand_' + s, hf, hp.x, hp.y, hp.z, e.x, e.y, e.z)
    }
  } else {
    // 唐草の頭巾（鼻の下で結ぶ）と、抱えた鹿せんべいの束、背中の風呂敷包み
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 12), M.cloth); hood.scale.set(1.08, 1.12, 1.12)
    attach(rig, 'Head', hood, 0, hy + 0.13, 0.0)
    // 顔（頭巾の前に出す）・目・鼻の下で結んだ布
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), M.skin); face.scale.set(1.05, 1.0, 0.62); attach(rig, 'Head', face, 0, hy + 0.1, 0.1)
    for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), M.dark); attach(rig, 'Head', eye, s * 0.032, hy + 0.13, 0.152) }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.022, 5, 20), M.cloth); attach(rig, 'Head', band, 0, hy + 0.075, 0.0, Math.PI / 2 - 0.25, 0, 0)
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), M.cloth); attach(rig, 'Head', knot, 0, hy + 0.055, 0.155)
    for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.11, 5), M.cloth); attach(rig, 'Head', ear, s * 0.06, hy + 0.04, 0.16, 0, 0, s * 2.1) }
    const stub = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6), lam(0x5b6470)); stub.scale.set(1.1, 0.7, 0.5); attach(rig, 'Head', stub, 0, hy + 0.035, 0.115)
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), M.cloth); sack.scale.set(1.15, 0.8, 0.65); attach(rig, 'spine_03', sack, 0, 1.0, -0.2)
    // 包みの口から鹿せんべいがのぞく（後ろから見ても何を盗んだか分かる）
    for (const [x, y, rz, rx] of [[-0.1, 1.1, 0.5, 0.2], [0.04, 1.13, -0.15, 0.1], [0.15, 1.09, -0.7, 0.3]]) { const d = senbeiDisc(0.11, 0.025); attach(rig, 'spine_03', d, x, y, -0.27, Math.PI / 2 + rx, 0, rz) }
    const bundle = senbeiBundle(); bundle.scale.setScalar(1.25); attach(rig, 'spine_03', bundle, 0, 1.22, 0.3); rig.bundle = bundle
    const hp = new THREE.Vector3().setFromMatrixPosition(rig.bones.hand_r.matrixWorld), one = senbeiDisc(0.16, 0.03); one.visible = false; attach(rig, 'hand_r', one, hp.x - 0.08, hp.y, hp.z + 0.05, 0, 0, Math.PI / 2); rig.one = one
  }
  // アニメ
  const A = (n, clip, loop = true) => { const a = rig.mixer.clipAction(clip); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; rig.acts[n] = a; return a }
  if (kind === 'deer') {
    for (const [n, c, lp] of [['run', 'Sprint_Loop', 1], ['jump', 'Jump_Loop', 1], ['vault', 'NinjaJump_Start', 0], ['slide', 'Slide_Loop', 1], ['roll', 'Roll', 0], ['hit', 'Hit_Chest', 0], ['idle', 'Idle_Loop', 1], ['yes', 'Yes', 1], ['dance', 'Dance_Loop', 1], ['land', 'Jump_Land', 0]]) A(n, CLIPS[c], lp)
  } else {
    A('runL', part('Sprint_Loop', false)); A('carryU', part('Walk_Carry_Loop', true)); A('throwU', part('OverhandThrow', true), false)
    for (const [n, c, lp] of [['jump', 'Jump_Loop', 1], ['climb', 'ClimbUp_1m', 0], ['eat', 'Consume', 1], ['knock', 'Hit_Knockback', 0], ['no', 'Idle_No_Loop', 1], ['idle', 'Idle_Loop', 1]]) A(n, CLIPS[c], lp)
  }
  scene.add(root); return rig
}
function senbeiDisc(r = 0.12, h = 0.022) {
  const g = new THREE.Group()
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), lam(0xcfa45c)))
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.92, h * 0.4, 4, 16).rotateX(Math.PI / 2), lam(0xa87a36)); g.add(ring)
  return g
}
function senbeiBundle() {
  // 鹿せんべいの束（10枚ほどを白い帯で留めたもの）を3つ
  const g = new THREE.Group()
  for (let b = 0; b < 3; b++) {
    const st = new THREE.Group(); st.position.set((b - 1) * 0.02, b * 0.16 - 0.16, 0)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.15, 16), lam(0xcfa45c)); st.add(col)
    for (let k = 0; k < 2; k++) { const ln = new THREE.Mesh(new THREE.CylinderGeometry(0.133, 0.133, 0.006, 16), M.edge); ln.position.y = -0.04 + k * 0.08; st.add(ln) }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.136, 0.136, 0.15, 16, 1, true, 0, 1.0), M.white); band.rotation.y = -0.5; st.add(band)
    st.rotation.z = Math.PI / 2; g.add(st)
  }
  return g
}
function play(rig, slot, name, fade = 0.12, ts = 1) {
  const a = rig.acts[name]; if (!a) return
  if (rig.cur[slot] === name) { a.timeScale = ts; return }
  const old = rig.acts[rig.cur[slot]]; a.reset(); a.timeScale = ts; a.setEffectiveWeight(1); a.play()
  if (old) old.crossFadeTo(a, fade, false); rig.cur[slot] = name
}
const deer = makeRig('deer'), thief = makeRig('thief')
deer.root.rotation.order = 'YXZ'
// 一部の骨を世界の軸で回す（振り向き・体の傾き）
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
function turnBone(b, axis, ang) { b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(_q1); b.getWorldQuaternion(_q2); _q3.setFromAxisAngle(axis, ang).multiply(_q2); b.quaternion.copy(_q1.invert().multiply(_q3)) }

// ---- 音 ----
Snd.def({
  hoof: ['../snd/f_hoof1.mp3', '../snd/f_hoof2.mp3', '../snd/f_hoof3.mp3', '../snd/f_hoof4.mp3', '../snd/f_hoof5.mp3'], land: '../snd/f_land.mp3', slide: '../snd/f_slide.mp3', fall: '../snd/f_fall.mp3', paper: '../snd/f_paper.mp3',
  leap: ['../snd/e_leap1.mp3', '../snd/e_leap2.mp3'], bonk: '../snd/e_bonk.mp3', crunch: ['../snd/e_crunch1.mp3', '../snd/e_crunch2.mp3', '../snd/e_crunch3.mp3'], win: '../snd/f_win.mp3', lose: '../snd/f_lose.mp3',
})
const sfx = (n, o) => { if (S && !S.sim) Snd.play(n, o) }

// ---- コース ----
// 道は -Z へまっすぐ。s = 走った距離（z = -s）。横は x（道の幅 ±2.9 を自由に動く）
const CH = 20, GOAL_CH = 50
const S_GOAL = GOAL_CH * CH + 6
const GO_T = 0.8, XMAX = 2.9
// 難しさ（検査の時は __ndF.tune で変えて回す）
const TUNE = { base: 10, thV: 10.85, panic: 0.4, rub: 0.03, rubAt: 12, late: 0.4, bit: 0.8, tau: 1.6, maxB: 5.5, drop: 0.3, pick: 0.42, stV: 6, stT: 0.45, detour: 0.5, reach: 4.2, trick: 0.4, dash: 2.5, tackCD: 0.8, rivN: 1, rivEvery: 12, wander: 0.35, thLat: 2.0, early: 0, gap0: 12.5, keep: 0.75, tkB: 0.8, lead: 9, headT: 0, head: 0, start0: 12, endB: 0.6, fresh: 3, freshEnd: 0.7 }
let S = null
const HGT = { taru: 0.85, kago: 0.8, kasa: 0.7, lantern: 1.45, sao: -1, nobori: -1, cart: 9, tourist: 9, herd: 9 }
const NEED = { taru: 'jump', kago: 'jump', kasa: 'jump', lantern: 'vault', sao: 'slide', nobori: 'slide', cart: 'wall', tourist: 'block', herd: 'block' }
const WID = { taru: 0.45, kago: 0.42, kasa: 0.5, lantern: 0.35, cart: 0.8, tourist: 0.32, herd: 0.85 }
// タックルで吹き飛ばせる物（人と鹿の群れは不可）
const SMASH = { taru: 1, kago: 1, kasa: 1, nobori: 1 }
function genCourse(R) {
  const ch = [{ type: 'start' }, { type: 'machi' }]
  let since = 0, prev = 'machi'
  while (ch.length < GOAL_CH) {
    if (since >= 4 && ch.length + 2 <= GOAL_CH && R() < 0.55) { ch.push({ type: 'fork', part: 0, side: R() < 0.5 ? -1 : 1, feint: R() < 0.3 }, { type: 'fork', part: 1 }); since = 0; continue }
    const opts = ['machi', 'dobei', 'sando'].filter(t => t !== prev), type = opts[Math.floor(R() * opts.length)], n = 2 + Math.floor(R() * 3)
    for (let k = 0; k < n && ch.length < GOAL_CH; k++) { ch.push({ type }); since++ }
    prev = type
  }
  ch.push({ type: 'goal' }, { type: 'goal2' }, { type: 'goal2' })
  ch.forEach((c, i) => { c.i = i; c.s0 = i * CH; c.built = null; c.deco = [] })
  for (let i = 0; i < ch.length; i++) if (ch[i].type === 'fork' && ch[i].part === 0) ch[i + 1].side = ch[i].side
  const forks = ch.filter(c => c.type === 'fork' && c.part === 0).map(c => ({ s0: c.s0 + 4, s1: c.s0 + 38, side: c.side, feint: c.feint, done: false }))
  const items = []
  const put = (s, x, kind) => items.push({ s, x, kind, w: WID[kind] || 9, h: HGT[kind], obj: null })
  let s = 30
  while (s < S_GOAL - 18) {
    const c = ch[Math.floor(s / CH)], f = s / S_GOAL
    const fk = forks.find(k => s > k.s0 - 6 && s < k.s1 + 4)
    if (fk) { if (!fk.row) { fk.row = true; for (const sd of [-1, 1]) { put(fk.s0 + 12 + R() * 4, sd * (1.6 + R() * 1.1), R() < 0.5 ? 'taru' : 'kago'); put(fk.s0 + 24 + R() * 4, sd * (1.6 + R() * 1.1), R() < 0.5 ? 'tourist' : 'kago') } } s = fk.s1 + 8; continue }
    // 列: 1〜3個を左右にばらけて置く（必ず通れる隙間を1つ残す）
    const p = R()
    if (p < 0.13 && c.type !== 'sando') put(s, 0, c.type === 'dobei' && R() < 0.5 ? 'nobori' : 'sao')
    else {
      const pool = c.type === 'sando' ? ['lantern', 'lantern', 'tourist', 'herd', 'kago'] : c.type === 'dobei' ? ['cart', 'taru', 'kago', 'herd', 'tourist'] : ['taru', 'kago', 'tourist', 'cart', 'herd', 'tourist']
      const n = 1 + (R() < 0.45 + f * 0.4 ? 1 : 0) + (f > 0.5 && R() < 0.25 ? 1 : 0), xs = []
      for (let k = 0; k < n * 4 && xs.length < n; k++) { const x = (R() - 0.5) * 5.2; if (xs.every(o => Math.abs(o - x) > 2.0)) xs.push(x) }
      for (const x of xs) { let kind = pool[Math.floor(R() * pool.length)]; if (kind === 'cart') { put(s, Math.sign(x || 1) * (2.0 + R() * 0.4), 'cart'); continue } put(s, x, kind) }
    }
    s += TUNE.gap0 - 4 * f + R() * 4
  }
  items.sort((a, b) => a.s - b.s)
  return { ch, forks, items }
}
const wallSide = s => { const c = S.course.ch[Math.floor(s / CH)]; return !!c && (c.type === 'machi' || c.type === 'dobei' || c.type === 'start' || c.type === 'fork') }
const forkAt = s => S.course.forks.find(k => s >= k.s0 && s <= k.s1)

// ---- 区切りの絵 ----
function house(g, sx, z0, len, R, opt = {}) {
  // 町家: 1階は格子、2階は漆喰と虫籠窓、手前に庇
  const d = 5, h1 = 2.7, h2 = 2.3 + R() * 0.8, x = sx * (3.5 + d / 2 + (opt.inset || 0))
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m }
  add(new THREE.BoxGeometry(d, h1, len), M.lattice, x, h1 / 2, z0 - len / 2)
  add(new THREE.BoxGeometry(d - 0.6, h2, len), M.plaster, x + sx * 0.3, h1 + h2 / 2, z0 - len / 2)
  // 庇（道側へ張り出す）
  const eave = add(new THREE.BoxGeometry(1.5, 0.12, len + 0.1), M.tile, sx * (3.5 - 0.35 + (opt.inset || 0)), h1 + 0.15, z0 - len / 2); eave.rotation.z = sx * 0.32
  // 大屋根
  const roof = add(new THREE.BoxGeometry(d + 0.8, 0.16, len + 0.2), M.tile, x - sx * 0.2, h1 + h2 + 0.55, z0 - len / 2); roof.rotation.z = sx * 0.42
  add(new THREE.BoxGeometry(0.3, 0.25, len + 0.2), lam(0x3f4045), x + sx * 1.6, h1 + h2 + 1.15, z0 - len / 2)
  const wx = sx * (3.5 + (opt.inset || 0))
  if (R() < 0.45) { // 暖簾
    const nz = z0 - len * (0.3 + R() * 0.4)
    for (let k = 0; k < 3; k++) add(new THREE.PlaneGeometry(0.34, 0.9).rotateY(-sx * Math.PI / 2), M.indigo, wx - sx * 0.04, 2.15, nz + (k - 1) * 0.37)
  }
  if (R() < 0.55) { // 身代わり申（赤いくくり猿）を軒に吊るす
    const nz = z0 - len * (0.2 + R() * 0.6)
    for (let k = 0; k < 5; k++) add(new THREE.SphereGeometry(0.085, 8, 6), M.red, wx - sx * 0.55, 2.75 - k * 0.2, nz)
    add(new THREE.CylinderGeometry(0.006, 0.006, 1.05, 4), M.dark, wx - sx * 0.55, 2.35, nz)
  }
  if (R() < 0.25) { // 杉玉
    const b = add(new THREE.IcosahedronGeometry(0.32, 1), lam(0x6b6a3a), wx - sx * 0.5, 2.5, z0 - len * 0.5); void b
  }
}
function trees(g, sx, z0, n, R, xmin = 6, xr = 10) {
  for (let j = 0; j < n; j++) {
    const x = sx * (xmin + R() * xr), z = z0 - R() * CH, s = 0.8 + R() * 0.7, sugi = R() < 0.6
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.4, 6).translate(0, 1.2, 0), M.trunk); t.position.set(x, 0, z); t.scale.setScalar(s); g.add(t)
    const top = new THREE.Mesh(sugi ? new THREE.ConeGeometry(1.6, 4.6, 7).translate(0, 4.4, 0) : new THREE.IcosahedronGeometry(2.1, 0).translate(0, 4.0, 0), sugi ? M.sugi : M.pine); top.position.copy(t.position); top.scale.setScalar(s); g.add(top)
  }
}
function build(c) {
  const g = new THREE.Group(), R = rng(c.i * 131 + 17), z0 = -c.s0
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m }
  add(new THREE.PlaneGeometry(c.type === 'sando' ? 9 : 7, CH).rotateX(-Math.PI / 2), M.stone, 0, 0.0, z0 - CH / 2)
  add(new THREE.PlaneGeometry(80, CH).rotateX(-Math.PI / 2), M.grass, 0, -0.03, z0 - CH / 2)
  if (c.type === 'machi' || c.type === 'start' || c.type === 'goal' || c.type === 'goal2' || c.type === 'fork') {
    for (const sx of [-1, 1]) { let z = z0; while (z > z0 - CH + 0.5) { const len = Math.min(5 + R() * 3, z - (z0 - CH)); house(g, sx, z, len, R); z -= len + 0.15 } }
  } else if (c.type === 'dobei') {
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(0.6, 2.5, CH), M.wall, sx * 3.8, 1.25, z0 - CH / 2)
      const cap = add(new THREE.BoxGeometry(1.3, 0.14, CH), M.tile, sx * 3.8, 2.62, z0 - CH / 2); cap.rotation.z = sx * 0.12
      trees(g, sx, z0, 3, R, 6, 6)
    }
  } else if (c.type === 'sando') {
    for (const sx of [-1, 1]) for (let z = 2; z < CH; z += 4) { const m = new THREE.Mesh(lanternGeo, M.lant); m.position.set(sx * 4.6, 0, z0 - z); g.add(m) }
    for (const sx of [-1, 1]) trees(g, sx, z0, 5, R, 7, 14)
    if (S.course.ch[c.i - 1] && S.course.ch[c.i - 1].type !== 'sando') {
      for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.26, 0.3, 6.2, 10).translate(0, 3.1, 0), M.shu, sx * 3.9, 0, z0 - 1)
      add(new THREE.BoxGeometry(10.4, 0.36, 0.5), M.dark, 0, 6.3, z0 - 1); add(new THREE.BoxGeometry(9, 0.3, 0.36), M.shu, 0, 5.4, z0 - 1)
    }
    for (let j = 0; j < 3; j++) { const sx = R() < 0.5 ? -1 : 1; c.deco.push(herd.add({ x: sx * (6 + R() * 6), z: z0 - R() * CH, yaw: R() * 6.28, pose: R() < 0.5 ? 'eat2' : 'idle', s: 1.2 + R() * 0.25, tint: 0.9 + R() * 0.15 })) }
  }
  if (c.type === 'fork') {
    const a = c.part === 0 ? 4 : 0, b = c.part === 0 ? CH : 18
    add(new THREE.BoxGeometry(2.3, 2.7, b - a), M.lattice, 0, 1.35, z0 - (a + b) / 2)
    add(new THREE.BoxGeometry(2.3, 2.4, b - a), M.plaster, 0, 3.9, z0 - (a + b) / 2)
    add(new THREE.ConeGeometry(2.3, 1.2, 4, 1).rotateY(Math.PI / 4).scale(1.1, 1, (b - a) / 3.2), M.tile, 0, 5.7, z0 - (a + b) / 2)
    if (c.part === 0) add(new THREE.BoxGeometry(0.9, 1.4, 0.08), M.woodL, 0, 0.9, z0 - a + 0.2)
  }
  if (c.type === 'goal') for (const [x, y, z] of [[2.4, 0, 3], [2.4, 0, 4], [2.6, 0.85, 3.5]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.85, 12).translate(0, 0.425, 0), M.woodL); m.position.set(x, y, z0 - z); g.add(m) }
  if (c.i === 0) {
    const st = new THREE.Group(); st.position.set(2.6, 0, z0 - 7)
    const tb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 2.2), M.woodL); tb.position.y = 0.45; st.add(tb)
    const cv = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 2.6), M.red); cv.position.y = 2.1; st.add(cv)
    for (const [x, z] of [[-0.55, -1.1], [0.55, -1.1], [-0.55, 1.1], [0.55, 1.1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.1, 0.07), M.wood); p.position.set(x, 1.05, z); st.add(p) }
    g.add(st)
  }
  for (const it of S.course.items) if (it.s >= c.s0 && it.s < c.s0 + CH && !it.thrown) makeItem(it)
  const mg = mergeByMaterial(g); scene.add(mg); c.built = mg
}
const VC = new THREE.MeshLambertMaterial({ vertexColors: true })
function mergeByMaterial(g) {
  g.updateMatrixWorld(true)
  const by = new Map(), out = new THREE.Group()
  g.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k)
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2))
    geo.applyMatrix4(o.matrixWorld)
    let key = o.material
    if (!o.material.map && !o.material.transparent) { key = VC; const c = o.material.color, n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)) }
    if (!by.has(key)) by.set(key, []); by.get(key).push(geo)
  })
  for (const [mat, list] of by) { out.add(new THREE.Mesh(mergeGeometries(list), mat)); for (const x of list) x.dispose() }
  return out
}
function dropItem(it) {
  if (it.obj) { scene.remove(it.obj); if (it.kind !== 'tourist') it.obj.traverse(o => { if (o.geometry) o.geometry.dispose() }); it.obj = null; it.mixer = null }
  if (it.deer) { for (const d of it.deer) { const k = herd.deer.indexOf(d); if (k >= 0) herd.deer.splice(k, 1) } it.deer = null }
}
function unbuild(c) {
  if (c.built) { scene.remove(c.built); c.built.traverse(o => { if (o.geometry) o.geometry.dispose() }); c.built = null }
  for (const d of c.deco) { const k = herd.deer.indexOf(d); if (k >= 0) herd.deer.splice(k, 1) }
  c.deco = []
  for (const it of S.course.items) if (it.s >= c.s0 && it.s < c.s0 + CH) dropItem(it)
}
function makeItem(it) {
  if (it.obj || it.deer) return
  const g = new THREE.Group()
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m }
  if (it.kind === 'herd') {
    // 道で休む四本足の鹿の群れ（よける。タックルしない）
    const R = rng(it.s * 13 | 0); it.deer = []
    for (let k = 0; k < 3; k++) it.deer.push(herd.add({ x: it.x + (k - 1) * 0.6 + (R() - 0.5) * 0.2, z: -it.s + (R() - 0.5) * 0.8, yaw: R() * 6.28, pose: R() < 0.5 ? 'eat2' : 'idle', s: 1.05 + R() * 0.25, tint: 0.9 + R() * 0.15 }))
    return
  }
  if (it.kind === 'taru') { add(new THREE.CylinderGeometry(0.42, 0.38, 0.85, 12).translate(0, 0.425, 0), M.woodL, 0, 0, 0); for (const y of [0.2, 0.65]) add(new THREE.TorusGeometry(0.415, 0.025, 4, 14).rotateX(Math.PI / 2), M.dark, 0, y, 0) }
  else if (it.kind === 'kago') { for (let k = 0; k < 2; k++) add(new THREE.CylinderGeometry(0.4, 0.3, 0.4, 10).translate(0, 0.2, 0), M.bamboo, (k - 0.5) * 0.12, k * 0.4, 0) }
  else if (it.kind === 'kasa') { const k = add(new THREE.ConeGeometry(0.62, 0.32, 14), M.shu, 0, 0.62, 0); k.rotation.z = 1.25; add(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), M.woodL, 0.2, 0.45, 0).rotation.z = 1.25 }
  else if (it.kind === 'lantern') { add(lanternGeo, M.lant, 0, 0, 0).scale.setScalar(0.64) }
  else if (it.kind === 'sao' || it.kind === 'nobori') {
    add(new THREE.CylinderGeometry(0.04, 0.04, 8, 6).rotateZ(Math.PI / 2), it.kind === 'sao' ? M.bamboo : M.woodL, 0, 1.25, 0)
    if (it.kind === 'sao') for (let k = -3; k <= 3; k++) if (k) add(new THREE.PlaneGeometry(0.5, 0.42), k % 2 ? M.towel : M.towel2, k * 0.95, 1.03, 0)
    if (it.kind === 'nobori') add(new THREE.PlaneGeometry(5.5, 0.5), M.red, 0.4, 1.1, 0.03)
  } else if (it.kind === 'cart') {
    add(new THREE.BoxGeometry(1.5, 0.12, 2.6), M.woodL, 0, 0.62, 0)
    for (const sx of [-1, 1]) add(new THREE.TorusGeometry(0.5, 0.06, 5, 14).rotateY(Math.PI / 2), M.wood, sx * 0.78, 0.5, 0.3)
    for (const [cx, cy, cz] of [[-0.3, 1.0, -0.5], [0.3, 1.0, 0.5], [0, 1.0, 0.2], [0, 1.55, -0.1]]) add(new THREE.BoxGeometry(0.7, 0.55, 0.7), M.crate, cx, cy, cz)
  } else if (it.kind === 'tourist') {
    const P = PEOPLE[(it.s * 7 | 0) % 2], o = skClone(P.g.scene); o.scale.setScalar(P.sc); o.traverse(m => { if (m.isMesh) m.frustumCulled = false }); g.add(o)
    it.mixer = new THREE.AnimationMixer(o); const a = it.mixer.clipAction(P.clips.Idle || Object.values(P.clips)[0]); a.play(); a.time = it.s % 3
    it.acts = { Idle: a, Wave: P.clips.Wave && it.mixer.clipAction(P.clips.Wave) }
  }
  const o = it.kind === 'tourist' ? g : mergeByMaterial(g)
  o.position.set(it.kind === 'sao' || it.kind === 'nobori' ? 0 : it.x, 0, -it.s); scene.add(o); it.obj = o
}
const pagoda = (() => {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x8a8a8c, fog: false }), m2 = new THREE.MeshBasicMaterial({ color: 0x6e6e72, fog: false })
  for (let k = 0; k < 5; k++) { const w = 11 - k * 1.3, y = k * 8; const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 5, w * 0.62), m); b.position.y = y + 2.5; g.add(b); const r = new THREE.Mesh(new THREE.ConeGeometry(w * 0.95, 2.2, 4).rotateY(Math.PI / 4), m2); r.position.y = y + 6.1; g.add(r) }
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 12, 6), m2); sp.position.y = 46; g.add(sp)
  scene.add(g); return g
})()

// ---- せんべいのかけら（泥棒がこぼす・拾うと速くなる）と、取り返した時の散らばり ----
const BITS = 260
const bitIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12), new THREE.MeshBasicMaterial({ color: 0xffd98a }), BITS); bitIM.count = 0; bitIM.frustumCulled = false; scene.add(bitIM)
const bitRim = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 12), new THREE.MeshBasicMaterial({ color: 0x5a3a12 }), BITS); bitRim.count = 0; bitRim.frustumCulled = false; scene.add(bitRim)
const CRUMBS = 40
const crumbIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 12), lam(0xcfa45c), CRUMBS); crumbIM.count = 0; crumbIM.frustumCulled = false; scene.add(crumbIM)
const dust = []
const dustGeo = new THREE.SphereGeometry(0.12, 6, 4), dustMat = new THREE.MeshBasicMaterial({ color: 0xcbb89a, transparent: true, opacity: 0.6, depthWrite: false })
function puff(x, y, z, n = 6, col) { if (!S || S.sim) return; for (let i = 0; i < n; i++) { const mt = dustMat.clone(); if (col) mt.color.setHex(col); const m = new THREE.Mesh(dustGeo, mt); m.position.set(x + (Math.random() - 0.5) * 0.6, y + 0.1, z + (Math.random() - 0.5) * 0.6); scene.add(m); dust.push({ m, vx: (Math.random() - 0.5) * 2, vy: 0.6 + Math.random(), vz: (Math.random() - 0.5) * 2 + 2, t: 0 }) } }

// ---- 開始 ----
function start(seed, opt = {}) {
  if (S) { for (const c of S.course.ch) unbuild(c); for (const it of S.thrown) dropItem(it) }
  herd.deer.length = 0; crumbIM.count = 0; bitIM.count = 0; bitRim.count = 0
  seed = seed ?? (Date.now() & 0xffffff)
  const R = rng(seed)
  S = { R, seed, t: 0, sim: !!opt.sim, preview: !!opt.preview, over: false, course: genCourse(R), thrown: [], bits: [], rivals: [],
    you: { s: 0, x: 0, tx: 0, v: 0, boost: 0, y: 0, st: 'run', stT: 0, air: null, stumbles: 0, picks: 0, tackles: 0, tackleHits: 0, cd: 0, lean: 0, wrong: false },
    th: { s: TUNE.start0, x: 1.6, tx: 1.6, v: 0, y: 0, st: 'run', look: 0, turn: 0, throwAt: 10 + R() * 3, throwing: 0, climb: 0, yaw: Math.PI, dropT: 0 },
    tricks: 0, minGap: 99, gap: TUNE.start0, caught: false, catchT: 0, endAt: 0, forksRight: 0, forksSeen: 0, events: [], photo: null, snapAt: -1, crumbs: [], swarm: [], rivalAt: 3 }
  if (S.preview) { for (const c of S.course.ch.slice(0, 5)) build(c); S.you.s = 14; S.you.x = 0.55; S.th.s = 16.6; S.th.x = -0.6; S.you.v = 10; S.th.v = 10.6; return }
  if (!S.sim) {
    Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.16); Snd.loop('city', '../snd/e_city.mp3', 0.1); Snd.loop('wind', '../snd/wind.mp3', 0.0001)
    show('none'); for (const id of ['#bar', '#rope', '#pad']) $(id).hidden = false; $('#topbtn').hidden = true
    hint(T('hint'))
  }
}
function hint(txt) { const h = $('#hint'); if (hint.last === txt) return; hint.last = txt; if (!txt) { h.hidden = true; return } $('#htx').textContent = txt; h.hidden = false }

// ---- 入力（指1本: なぞって左右・上下にはらって跳ぶ／すべる・タップでタックル） ----
const pad = $('#pad'); let fp = null
const K = () => 7.2 / Math.max(300, innerWidth)
// タップ: 指を動かさずに離した押し（はらいが出た押しは除く）。iOS の指は離す前に数px揺れるので 18px まではタップ。
// 押していた時間では切らない（iOS シミュレーターの操作では押してから離すまでが1〜2.5秒になり、時間で切ると全部落ちた）
const TAP_MOVE = 18
pad.addEventListener('pointerdown', e => {
  // 前の指の離しが届かなかった時も、新しい指で置きかえる（止まったままにしない）
  if (!S || S.over) return; e.preventDefault(); S.events.push(['pd', +S.t.toFixed(2)])
  const now = performance.now(); fp = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: now, ts0: e.timeStamp, ax: e.clientX, ay: e.clientY, at: now, moved: false, tx0: S.you.tx }
  try { pad.setPointerCapture(e.pointerId) } catch (er) {}
})
pad.addEventListener('pointermove', e => {
  if (!fp || e.pointerId !== fp.id || !S) return
  const now = performance.now(), dx = e.clientX - fp.x0, dy = e.clientY - fp.y0
  fp.far = Math.max(fp.far || 0, Math.hypot(dx, dy)); if (fp.far > TAP_MOVE) fp.moved = true
  // はらう: 短い時間に縦へ大きく動いた
  const fy = e.clientY - fp.ay, fx = e.clientX - fp.ax, th = Math.max(26, innerHeight * 0.035)
  if (Math.abs(fy) > th && Math.abs(fy) > Math.abs(fx) * 1.4 && now - fp.at < 280) { fp.flicked = true; act(fy < 0 ? 'up' : 'down'); fp.ax = e.clientX; fp.ay = e.clientY; fp.at = now + 120; fp.x0 += fx; return }
  if (now - fp.at > 280) { fp.ax = e.clientX; fp.ay = e.clientY; fp.at = now }
  steer(clamp(fp.tx0 + dx * K(), -XMAX, XMAX))
})
function padUp(e) {
  if (!fp || e.pointerId !== fp.id) return
  const durH = performance.now() - fp.t0, durE = e.timeStamp - fp.ts0, dur = durE > 0 && durE < 1e5 ? durE : durH, far = Math.max(fp.far || 0, Math.hypot(e.clientX - fp.x0, e.clientY - fp.y0))
  window.__lastTap = { dur: Math.round(dur), durH: Math.round(durH), far: Math.round(far), type: e.pointerType }
  if (!fp.flicked && far <= TAP_MOVE) act('tap')
  fp = null
}
// 離しは画面のどこで起きても拾う（指が #pad の外で離れても、取り込みが外れても）
addEventListener('pointerup', padUp, true); addEventListener('pointercancel', e => { if (fp && e.pointerId === fp.id) fp = null }, true)
addEventListener('keydown', e => {
  if (!S || S.over || S.preview) return
  const k = e.key
  if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); steer(clamp(S.you.tx + (k === 'ArrowLeft' ? -1 : 1), -XMAX, XMAX)) }
  else if (k === 'ArrowUp') { e.preventDefault(); act('up') } else if (k === 'ArrowDown') { e.preventDefault(); act('down') } else if (k === ' ') { e.preventDefault(); act('tap') }
})
function steer(x) { if (S && !S.over) S.you.tx = x }

function act(dir) {
  if (!S || S.over || S.preview || S.t < GO_T) return
  const y = S.you; S.events.push(['in', +S.t.toFixed(2), dir])
  if (S.caught || S.th.st === 'roof') return
  if (dir === 'tap') {
    if (canPounce()) { pounce(); return }
    // 今出せない時（跳ぶ・すべる・よろけ・間隔待ち）は覚えておき、出せる瞬間に出す
    if (!tackleReady()) { y.tapQ = S.t; S.events.push(['tapq', +S.t.toFixed(2)]); return }
    tackle(); return
  }
  if (y.st === 'stumble' || y.air || y.st === 'slide' || y.st === 'wall' || y.st === 'tackle') return
  if (dir === 'up') {
    const nx = nextNear(y.s, y.x, Math.max(8, y.v) * 1.1)
    if (Math.abs(y.x) > 1.9 && nx && NEED[nx.kind] && (NEED[nx.kind] === 'wall' || NEED[nx.kind] === 'block') && wallSide(y.s + 4)) { y.st = 'wall'; y.air = { t: 0, dur: 1.0, h: 1.35, kind: 'wall' }; sfx('leap', { vol: 0.6 }); return }
    const vault = nx && nx.kind === 'lantern'
    y.air = vault ? { t: 0, dur: 0.72, h: 2.1, kind: 'vault' } : { t: 0, dur: 0.62, h: 1.6, kind: 'jump' }; y.st = vault ? 'vault' : 'jump'
    sfx('leap', { vol: 0.5 }); return
  }
  if (dir === 'down') { y.st = 'slide'; y.slideT = 0; y.slideDur = 0.85; sfx('slide', { vol: 0.7 }) }
}
// x の近くで、次に来る障害
function nextNear(s, x, range) { for (const it of S.course.items) { if (it.s <= s + 0.3 || it.gone) continue; if (it.s > s + range) break; if (isFull(it) || Math.abs(it.x - x) < it.w + 0.5) return it } return null }
const isFull = it => it.kind === 'sao' || it.kind === 'nobori'
function tackleReady() { const y = S.you; return y.cd <= 0 && !y.air && y.st !== 'stumble' && y.st !== 'slide' && y.st !== 'tackle' && y.st !== 'wobble' }
function canPounce(r = TUNE.reach) { return !forkAt(S.th.s + 3) && !forkAt(S.th.s - 2) && S.gap < r && S.th.st !== 'roof' && S.th.climb < 0.45 && Math.abs(S.th.x - S.you.x) < 2.6 && S.t > GO_T + 2 }
// タックル: 肩から前へ短く突進。人が前にいたら止まる（人は突かない）
function tackle() {
  const y = S.you
  y.cd = TUNE.tackCD; S.events.push(['tackle', +S.t.toFixed(2)])
  const herdIt = S.course.items.find(it => it.kind === 'herd' && !it.gone && it.s > y.s && it.s < y.s + 7 && Math.abs(it.x - y.x) < it.w + 0.6)
  if (herdIt) { herdIt.gone = true; herdIt.split = 1; y.hitAny = true; y.boost = Math.min(TUNE.maxB, y.boost + TUNE.tkB); S.events.push(['split', +S.t.toFixed(2)]) }
  const person = S.course.items.find(it => it.kind === 'tourist' && !it.gone && it.s > y.s && it.s < y.s + 4 && Math.abs(it.x - y.x) < 1.0)
  if (person) { y.v = Math.min(y.v, 6); S.events.push(['tstop', +S.t.toFixed(2)]); return }
  y.st = 'tackle'; y.stT = 0.35; y.hitAny = false; y.tackles++
  sfx('leap', { vol: 0.7, rate: 0.8 })
}
function pounce() {
  const y = S.you; S.caught = true; S.catchT = S.t; y.st = 'pounce'; y.air = { t: 0, dur: 0.6, h: 1.1, kind: 'pounce' }
  S.events.push(['catch', +S.t.toFixed(2)]); S.endAt = S.t + (S.sim ? 0.1 : 5.2)
  if (!S.sim) { sfx('leap', { vol: 0.8 }); setTimeout(() => { if (S && S.caught) { sfx('paper', { vol: 0.9 }); Snd.play('win', { vol: 0.8, jitter: 0 }) } }, 380); S.snapAt = S.t + 1.6 }
  scatter()
}

// ---- 進める ----
function update(dt) {
  if (!S || S.over || S.preview) return
  S.t += dt
  if (S.bot) S.bot(dt)
  const y = S.you, th = S.th, go = S.t >= GO_T
  // 泥棒
  if (th.st === 'run') {
    const panic = (S.gap < 7 ? TUNE.panic + TUNE.early * Math.max(0, 1 - th.s / (S_GOAL * 0.6)) : 0) + TUNE.late * th.s / S_GOAL + TUNE.endB * Math.max(0, th.s / S_GOAL - 0.88) / 0.12 + TUNE.fresh * Math.max(0, 1 - th.s / (S_GOAL * TUNE.freshEnd)) - TUNE.rub * Math.min(1, th.s / (S_GOAL * 0.5)) * Math.max(0, S.gap - TUNE.rubAt) + (S.t < TUNE.headT ? TUNE.head : 0)
    const tgt = go ? TUNE.thV + panic - (th.throwing > 0 ? 1.4 : 0) : TUNE.lead
    th.v += (tgt - th.v) * Math.min(1, dt * 3); th.s += th.v * dt
    thiefThink(dt)
    if (th.s >= S_GOAL) { th.st = 'climb'; th.climb = 0; S.events.push(['roof', +S.t.toFixed(2)]) }
  } else if (th.st === 'climb') {
    th.climb += dt / 1.4; th.v = 0; th.x += (2.6 - th.x) * Math.min(1, dt * 4); th.y = Math.min(1, th.climb) * 3.25
    if (th.climb >= 1) { th.st = 'roof'; th.roofT = 0; if (!S.caught) { S.endAt = S.t + (S.sim ? 0.1 : 4.6); if (!S.sim) { S.snapAt = S.t + 2.2; setTimeout(() => { if (S && !S.caught) { sfx('crunch', { vol: 0.9 }); Snd.play('lose', { vol: 0.7, jitter: 0 }) } }, 1500) } } }
  } else if (th.st === 'roof') th.roofT += dt
  // 鹿
  const prevS = y.s, prevX = y.x
  y.cd = Math.max(0, y.cd - dt); y.lean = Math.max(0, y.lean - dt * 2.5)
  if (y.tapQ && !S.caught && S.th.st === 'run') { if (canPounce()) { y.tapQ = 0; pounce() } else if (S.t - y.tapQ > 0.9) y.tapQ = 0; else if (tackleReady()) { y.tapQ = 0; tackle() } }
  if (!S.caught) {
    if (y.st === 'stumble') { y.stT -= dt; y.v = Math.max(TUNE.stV, y.v - 25 * dt); if (y.stT <= 0) y.st = 'run' }
    else if (y.st === 'wobble') { y.stT -= dt; y.v = Math.min(y.v, TUNE.base * 0.8); if (y.stT <= 0) y.st = 'run' }
    else if (go && th.st === 'run' || th.st === 'climb') {
      const tgt = TUNE.base + y.boost + (y.st === 'tackle' ? TUNE.dash : 0)
      y.v += (tgt - y.v) * Math.min(1, dt * (y.v < TUNE.base ? (S.t < GO_T + 1.5 ? 1.8 : 2.6) : 5))
    } else if (th.st === 'roof') y.v = S.gap > 4.5 ? Math.min(9, y.v + 6 * dt) : Math.max(0, y.v - 14 * dt)
    if (y.st === 'tackle') { y.stT -= dt; if (y.stT <= 0) { if (!y.hitAny) { y.st = 'wobble'; y.stT = 0.4; S.events.push(['tmiss', +S.t.toFixed(2)]) } else y.st = 'run' } }
    y.boost *= Math.exp(-dt / TUNE.tau)
    let v = y.v; const fk = forkAt(y.s)
    if (fk && Math.sign(y.x) !== fk.side) { v *= TUNE.detour; y.wrong = true } else if (!fk) y.wrong = false
    y.s += v * dt
    if (th.st !== 'run' && y.s > th.s - 2.4) { y.s = th.s - 2.4; y.v = Math.min(y.v, 2) }
    if (y.s > th.s - 0.9 && th.st === 'run') { y.s = th.s - 0.9; y.v = Math.min(y.v, th.v) }
  } else {
    y.s += (th.s - 0.3 - y.s) * Math.min(1, dt * 5); y.v *= Math.exp(-dt * 2); th.v *= Math.exp(-dt * 3); th.s += th.v * dt * 0.3
    const side = th.x > 0 ? -1 : 1; y.x += ((th.x + side * 1.15) - y.x) * Math.min(1, dt * 6)
  }
  // 横: 指の位置へ（分かれ道の中は真ん中の町家を通れない）
  if (!S.caught) {
    const fk = forkAt(y.s + 0.5)
    let tx = y.st === 'wall' ? Math.sign(y.x || 1) * 2.95 : y.tx
    if (fk && y.s > fk.s0 - 0.5) { const sd = Math.sign(y.x) || 1; tx = sd * clamp(Math.abs(tx) * (Math.sign(tx) === sd ? 1 : 0), 1.5, XMAX) }
    y.x += clamp(tx - y.x, -11 * dt, 11 * dt)
  }
  // 分かれ道の角
  for (const k of S.course.forks) if (!k.done && prevS < k.s0 && y.s >= k.s0) {
    k.done = true; S.forksSeen++
    if (Math.abs(y.x) < 1.25) { stumble('bld'); const sd = y.x === 0 ? (S.R() < 0.5 ? -1 : 1) : Math.sign(y.x); y.x = sd * 1.5; y.tx = y.x }
    if (Math.sign(y.x) === k.side) S.forksRight++
    S.events.push(['fork', +S.t.toFixed(2), Math.sign(y.x), k.side])
  }
  // 空中・すべり
  if (y.air) {
    y.air.t += dt; const f = y.air.t / y.air.dur
    y.y = y.air.kind === 'wall' ? y.air.h * Math.min(1, Math.min(f, 1 - f) * 5) : 4 * y.air.h * f * (1 - f)
    if (f >= 1) { y.air = null; y.y = 0; if (y.st !== 'stumble' && y.st !== 'pounce') y.st = 'run'; if (!S.caught) sfx('land', { vol: 0.45 }) }
  }
  if (y.st === 'slide') { y.slideT += dt; if (y.slideT >= y.slideDur) y.st = 'run' }
  if (!S.caught) {
    // タックル中は前の物を先に弾く
    if (y.st === 'tackle') {
      for (const it of S.course.items) { if (it.s <= y.s) continue; if (it.s > y.s + 2.2) break; if (!it.gone && SMASH[it.kind] && (isFull(it) || Math.abs(it.x - y.x) < it.w + 0.45)) smash(it) }
      for (const r of S.rivals) if (!r.out && r.s > y.s - 0.5 && r.s < y.s + 2.4 && Math.abs(r.x - y.x) < 1.1) { r.pushT = 0.9; r.vx = (r.x >= y.x ? 1 : -1) * 6; r.v = 6; y.hitAny = true; y.boost = Math.min(TUNE.maxB, y.boost + TUNE.tkB); S.events.push(['push', +S.t.toFixed(2)]); sfx('bonk', { vol: 0.5, rate: 1.3 }) }
    }
    // 障害を越える瞬間（前のコマとの線で取る）
    for (const it of S.course.items) {
      if (it.s <= prevS) continue; if (it.s > y.s) break
      if (it.gone || (it.landAt && S.t < it.landAt)) continue
      const xa = prevX + (y.x - prevX) * ((it.s - prevS) / Math.max(1e-6, y.s - prevS))
      if (!isFull(it) && Math.abs(xa - it.x) > it.w + 0.28) continue
      cross(it)
    }
    // かけらを拾う
    for (const b of S.bits) {
      if (b.taken || b.s <= prevS) continue; if (b.s > y.s) break
      if (Math.abs(y.x - b.x) < TUNE.pick) { b.taken = 1; y.picks++; y.boost = Math.min(TUNE.maxB, y.boost + TUNE.bit); y.lean = 1; y.streak = S.t - (y.lastPick || -9) < 1.3 ? (y.streak || 0) + 1 : 1; y.lastPick = S.t; y.flash = 1; sfx('crunch', { vol: 0.3, rate: 1.2 + 0.09 * Math.min(10, y.streak), jitter: 0.02 }) }
    }
  }
  // ライバルの鹿（かけらを横取りしに来る）
  rivals(dt)
  for (const it of S.thrown) if (it.fly) { it.fly.t += dt; if (it.fly.t >= it.fly.dur) { it.fly = null; sfx('fall', { vol: 0.6 }) } }
  // 古いかけらを捨てる
  if (S.bits.length > 200) S.bits.splice(0, S.bits.findIndex(b => b.s > y.s - 5) || 1)
  S.gap = th.s - y.s
  if (S.t > GO_T + 2.5 && !S.caught && th.st === 'run') S.minGap = Math.min(S.minGap, Math.max(0, S.gap))
  if (S.endAt && S.t >= S.endAt) end()
  if (S.t > 140) end()
}
function cross(it) {
  const y = S.you, need = NEED[it.kind]
  let ok = false
  if (need === 'jump' || need === 'vault') ok = y.air && y.air.kind !== 'pounce' && y.y > it.h
  else if (need === 'slide') ok = y.st === 'slide'
  else ok = y.st === 'wall' && y.y > 0.9
  if (!ok) { stumble(need, it); return }
  S.tricks++; y.boost = Math.min(TUNE.maxB, y.boost + TUNE.trick)
  S.events.push(['trick', +S.t.toFixed(2), it.kind])
  if (!S.sim) puff(y.x, 0, -y.s, 4)
  if (it.kind === 'tourist' && it.acts && it.acts.Wave) { it.acts.Idle.fadeOut(0.1); it.acts.Wave.reset().fadeIn(0.1).play() }
}
function smash(it) {
  it.gone = true; S.you.hitAny = true; S.you.boost = Math.min(TUNE.maxB, S.you.boost + TUNE.tkB); S.events.push(['smash', +S.t.toFixed(2), it.kind])
  it.fling = { t: 0, vx: (it.x >= S.you.x ? 1 : -1) * (3 + Math.random() * 2), vy: 4, spin: (Math.random() - 0.5) * 12 }
  if (!S.sim) { sfx('fall', { vol: 0.7 }); puff(it.x, 0.4, -it.s, 6) }
}
function stumble(why, it) {
  const y = S.you; if (y.st === 'stumble') return
  y.st = 'stumble'; y.stT = TUNE.stT; y.air = null; y.y = 0; y.boost *= TUNE.keep; y.stumbles++
  S.events.push(['oops', +S.t.toFixed(2), why, it ? it.kind : ''])
  if (!S.sim) { sfx('bonk', { vol: 0.8 }); S.shake = 0.5; puff(y.x, 0, -y.s, 8) }
}
// 泥棒: 空いた所を通り、かけらをこぼし、分かれ道の前は行く側へ寄る（足と体はうそをつかない）
function thiefThink(dt) {
  const th = S.th, R = S.R
  const fk = S.course.forks.find(k => th.s > k.s0 - 40 && th.s < k.s1)
  th.look *= Math.exp(-dt * 3)
  if (fk) {
    const d = fk.s0 - th.s
    if (d < 30) { th.turn += (fk.side - th.turn) * Math.min(1, dt * 3); if (!fk.cued) { fk.cued = S.t; S.events.push(['cue', +S.t.toFixed(2), fk.side]) } }
    if (fk.feint && d > 25 && d < 28.5) th.look = -fk.side * 0.9
    else if (d > 9 && d < 21) th.look = fk.side * 0.9
    // かけらの道筋も行く側へ曲がる
    if (d < 22) th.tx = fk.side * clamp(2.2 - Math.max(0, d) * 0.04, 1.6, 2.4)
  } else {
    th.turn *= Math.exp(-dt * 4)
    // 次の列で空いている所を選ぶ（跳べる物は気にしない）
    const row = S.course.items.filter(it => !it.gone && it.s > th.s + 1 && it.s < th.s + 12 && !isFull(it))
    const bad = x => row.some(it => (NEED[it.kind] === 'block' || NEED[it.kind] === 'wall') && Math.abs(it.x - x) < it.w + 0.6)
    // ふらふらと左右に振れて走る（かけらの道筋が蛇行する）
    if (R() < dt * TUNE.wander) { const c = []; for (let x = -2.4; x <= 2.4; x += 0.4) if (!bad(x) && Math.abs(x - th.x) > 1.2) c.push(x); if (c.length) th.tx = c[Math.floor(R() * c.length)] }
    if (bad(th.tx)) { let best = th.tx, bd = 1e9; for (let x = -2.6; x <= 2.6; x += 0.4) { if (bad(x)) continue; const d = Math.abs(x - th.x) + R() * 0.8; if (d < bd) { bd = d; best = x } } th.tx = best }
  }
  th.x += clamp(th.tx - th.x, -TUNE.thLat * dt, TUNE.thLat * dt)
  if (!th.air) { const it = S.course.items.find(it => !it.gone && it.s > th.s && it.s < th.s + th.v * 0.3 && (isFull(it) || Math.abs(it.x - th.x) < it.w + 0.3) && (NEED[it.kind] === 'jump' || NEED[it.kind] === 'vault' || NEED[it.kind] === 'slide')); if (it) th.air = { t: 0, dur: 0.6 } }
  if (th.air) { th.air.t += dt; const f = th.air.t / th.air.dur; th.y = 4 * 1.4 * f * (1 - f); if (f >= 1) { th.air = null; th.y = 0 } }
  // かけらをこぼす
  th.dropT -= dt
  if (th.dropT <= 0 && S.t > GO_T) { th.dropT = TUNE.drop * (0.7 + R() * 0.6); S.bits.push({ s: th.s - 0.4, x: clamp(th.x + (R() - 0.5) * 0.5, -XMAX, XMAX), r: R() * 6 }) }
  // 投げる
  if (th.throwing > 0) { th.throwing -= dt; if (th.throwing <= 0.25 && !th.thrown) { th.thrown = true; throwItem() } }
  else if (S.t > th.throwAt) {
    const nearFork = S.course.forks.some(k => th.s > k.s0 - 50 && S.you.s < k.s1 + 5)
    if (S.gap > 8 && S.gap < 40 && !nearFork && th.s < S_GOAL - 40) { th.throwing = 0.7; th.thrown = false; S.events.push(['wind', +S.t.toFixed(2)]) }
    th.throwAt = S.t + 5 + R() * 4
  }
}
function throwItem() {
  const R = S.R, y = S.you, p = R(), kind = p < 0.4 ? 'kasa' : p < 0.75 ? 'kago' : 'nobori'
  const x = kind === 'nobori' ? 0 : clamp(y.x + (R() - 0.5) * 1.2, -2.6, 2.6)
  const s0 = y.s + Math.max(7, Math.min(Math.max(9, y.v) * 1.5, S.gap - 1.2))
  const s = [0, 2.5, -2.5, 5].map(d => s0 + d).find(c => c > y.s + 6.5 && c < S.th.s - 1 && !S.course.items.some(it => Math.abs(it.s - c) < 3) && !forkAt(c) && !forkAt(c + 6))
  if (s == null) return
  const it = { s, x, kind, w: WID[kind] || 9, h: HGT[kind], obj: null, thrown: true, landAt: S.t + 0.75, fly: { t: 0, dur: 0.75, fs: S.th.s, fx: S.th.x } }
  const k = S.course.items.findIndex(o => o.s > s); S.course.items.splice(k < 0 ? S.course.items.length : k, 0, it); S.thrown.push(it)
  S.events.push(['throw', +S.t.toFixed(2), kind, +x.toFixed(1), +(s - y.s).toFixed(1)])
  if (!S.sim) { makeItem(it); sfx('leap', { vol: 0.7, rate: 0.8 }) }
}
// ライバルの鹿: 2頭まで。横から来て、かけらを先に食べる。タックルで横へ押しのけられる（傷つけない）
function rivals(dt) {
  const y = S.you, R = S.R
  if (S.t > S.rivalAt && S.rivals.filter(r => !r.out).length < TUNE.rivN && S.th.st === 'run' && !forkAt(y.s + 10) && !forkAt(y.s)) {
    const r = { s: y.s + 3 + R() * 6, x: (R() < 0.5 ? -1 : 1) * 2.6, v: TUNE.base + 0.6, pushT: 0, vx: 0, ph: R() * 8, out: false }
    S.rivals.push(r); S.rivalAt = S.t + TUNE.rivEvery * (0.8 + R() * 0.5); r.life = 7 + R() * 3; S.events.push(['rival', +S.t.toFixed(2)])
    if (!S.sim) r.d = herd.add({ x: r.x, z: -r.s, yaw: Math.PI, pose: 'run0', s: 1.15, tint: 0.85 + R() * 0.2 })
  }
  for (const r of S.rivals) {
    if (r.out) continue
    if (r.pushT > 0) { r.pushT -= dt; r.x = clamp(r.x + r.vx * dt, -3.2, 3.2); r.vx *= Math.exp(-dt * 4); r.v = Math.max(3, r.v - 8 * dt) }
    else {
      // 前のかけらへ向かう
      const b = S.bits.find(b => !b.taken && b.s > r.s + 0.5 && b.s < r.s + 8)
      const tx = b ? b.x : r.x
      r.x += clamp(tx - r.x, -3.5 * dt, 3.5 * dt)
      if (!(r.eatT > 0)) r.v += ((y.s > r.s + 3 ? TUNE.base + 1 : TUNE.base + 0.6) - r.v) * Math.min(1, dt * 2)
    }
    const ps = r.s; r.s += r.v * dt; r.ph += dt * r.v * 0.9
    for (const b of S.bits) { if (b.taken || b.s <= ps) continue; if (b.s > r.s) break; if (Math.abs(b.x - r.x) < 0.5 && r.pushT <= 0 && !(r.eatT > 0)) { b.taken = 2; r.eatT = 0.7; S.events.push(['steal', +S.t.toFixed(2)]) } }
    // 食べている間は止まる（鹿は食べる時に立ち止まる）
    if (r.eatT > 0) { r.eatT -= dt; r.v = Math.max(2, r.v - 20 * dt) }
    // 前に立ちふさがると、ぶつかった方が少し遅くなる
    if (!S.caught && Math.abs(r.x - y.x) < 0.6 && r.s > y.s && r.s < y.s + 0.8 && y.st !== 'tackle') { y.v = Math.min(y.v, Math.max(r.v, TUNE.base * 0.8)); y.blocked = (y.blocked || 0) + dt }
    r.life -= dt; if (r.life < 0 && r.pushT <= 0) r.x += Math.sign(r.x || 1) * 3 * dt
    if (r.s < y.s - 10 || r.s > S.th.s - 1.5 || forkAt(r.s + 4) || Math.abs(r.x) > 3.4) { r.out = true; if (r.d) { const k = herd.deer.indexOf(r.d); if (k >= 0) herd.deer.splice(k, 1) } }
  }
}
function scatter() {
  if (S.sim) return
  const th = S.th
  for (let i = 0; i < CRUMBS; i++) S.crumbs.push({ x: th.x, y: 1.2, z: -th.s, vx: (Math.random() - 0.5) * 7, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.3) * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 20 })
  for (let i = 0; i < 26; i++) {
    const tgtx = clamp(th.x + (Math.random() - 0.5) * 4.5, -3, 3), tgtz = -th.s + (Math.random() - 0.5) * 5
    const fromBack = Math.random() < 0.55, sx = (Math.random() - 0.5) * 6
    S.swarm.push(herd.add({ x: sx, z: tgtz + (fromBack ? 1 : -1) * (8 + Math.random() * 14), yaw: 0, pose: 'run0', s: 1.0 + Math.random() * 0.35, tint: 0.88 + Math.random() * 0.2, tx: tgtx, tz: tgtz, delay: 0.3 + Math.random() * 1.2, ph: Math.random() * 8 }))
  }
}
function end() {
  if (S.over) return; S.over = true
  const r = { caught: S.caught, time: S.caught ? +(S.catchT - GO_T).toFixed(1) : null, minGap: +Math.max(0, S.minGap).toFixed(1), picks: S.you.picks, tricks: S.tricks, tackles: S.you.tackles, stumbles: S.you.stumbles, forks: `${S.forksRight}/${S.forksSeen}`, t: +S.t.toFixed(1) }
  r.score = r.caught ? 2000 - r.time * 10 : Math.round(1000 - r.minGap * 20 + r.picks * 2 - r.stumbles * 8)
  r.rank = r.caught ? (r.time < 50 ? 5 : 4) : r.score < 700 ? 0 : r.minGap > 14 ? 1 : r.minGap > 6 ? 2 : 3
  S.result = r; window.__ndFResult = r
  if (S.sim) return
  if (!S.photo) { try { stage.render(); S.photo = renderer.domElement.toDataURL('image/jpeg', 0.82) } catch (e) {} }
  for (const id of ['#bar', '#rope', '#pad', '#pounce', '#hint', '#thmark']) $(id).hidden = true
  fillResult(); makeShare()
  setTimeout(() => { show('result'); $('#topbtn').hidden = false }, 200)
}
function fillResult() {
  const r = S.result; if (!r) return
  const v = $('#rverd'); v.textContent = r.caught ? T('got') : T('lost'); v.classList.toggle('lost', !r.caught)
  $('#rsub').textContent = r.caught ? L[lang].gotSub(r.time) : L[lang].lostSub(r.minGap)
  $('#rrank').textContent = L[lang].ranks[r.rank]
  $('#rcap').textContent = r.caught ? T('capGot') : T('capLost')
  if (S.photo) $('#rphoto').src = S.photo
  $('#rstat').textContent = L[lang].stat(r)
}
let shareBlob = null
function makeShare() {
  shareBlob = null
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d'), r = S.result
  g.fillStyle = '#231c16'; g.fillRect(0, 0, 1080, 1350)
  const draw = img => {
    g.save(); g.translate(540, 500); g.rotate(0.025); g.fillStyle = '#fbf7ee'; g.fillRect(-470, -390, 940, 800)
    if (img) { const iw = 900, ih = 675, ar = img.width / img.height; let sw = img.width, sh = img.height, sx = 0, sy = 0; if (ar > iw / ih) { sw = img.height * iw / ih; sx = (img.width - sw) / 2 } else { sh = img.width * ih / iw; sy = (img.height - sh) / 2 } g.drawImage(img, sx, sy, sw, sh, -450, -370, iw, ih) }
    g.fillStyle = '#7a6a50'; g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.fillText(r.caught ? T('capGot') : T('capLost'), 0, 370); g.restore()
    g.textAlign = 'left'; g.fillStyle = '#fff3d6'; g.font = '900 60px "Hiragino Mincho ProN","Yu Mincho",serif'; g.fillText(T('title'), 70, 1030)
    g.font = '900 104px "Hiragino Mincho ProN",serif'; g.fillStyle = r.caught ? '#f0d38c' : '#e9dcc0'; g.fillText(r.caught ? `${T('got')} ${r.time}s` : `${T('lost')} ${r.minGap}m`, 70, 1160)
    g.font = '700 42px sans-serif'; g.fillStyle = '#fff3d6'; g.fillText(L[lang].stat(r), 70, 1250)
    c.toBlob(b => { shareBlob = b }, 'image/png')
  }
  if (S.photo) { const im = new Image(); im.onload = () => draw(im); im.onerror = () => draw(null); im.src = S.photo } else draw(null)
}
$('#share').addEventListener('click', async () => {
  const url = location.origin + location.pathname, text = L[lang].share(S.result)
  try { if (shareBlob && navigator.canShare) { const f = new File([shareBlob], 'thief.png', { type: 'image/png' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: text + ' ' + url }); return } } } catch (e) { if (e && e.name === 'AbortError') return }
  window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url), '_blank')
})

// ---- 描く ----
const fxc = $('#fx'), fxg = fxc.getContext('2d')
const streaks = Array.from({ length: 60 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), sp: 0.6 + Math.random() * 0.8 }))
let lastNow = performance.now(), stepPh = 0
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1)
function render() {
  const now = performance.now(), rdt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now
  if (S) {
    const y = S.you, th = S.th
    for (const c of S.course.ch) { const near = c.s0 < y.s + 125 && c.s0 + CH > y.s - 12; if (near && !c.built) build(c); else if (!near && c.built) unbuild(c) }
    const sp = S.preview ? 10 : y.v
    // 鹿
    deer.root.position.set(y.x, y.y, -y.s)
    let roll = 0, pitch = 0.18 * y.lean
    if (y.st === 'wall') { play(deer, 'a', 'run', 0.08, 1.35); roll = -Math.sign(y.x) * 0.85 }
    else if (y.st === 'stumble') play(deer, 'a', 'hit', 0.06, 1.6)
    else if (y.st === 'slide') play(deer, 'a', 'slide', 0.06, 1)
    else if (y.st === 'vault') play(deer, 'a', 'vault', 0.06, 1.25)
    else if (y.st === 'jump') play(deer, 'a', 'jump', 0.08, 1)
    else if (y.st === 'tackle') { play(deer, 'a', 'run', 0.05, 1.7); pitch = 0.55 }
    else if (y.st === 'wobble') { play(deer, 'a', 'run', 0.1, 0.8); roll = Math.sin(now / 60) * 0.18 }
    else if (y.st === 'pounce') { play(deer, 'a', 'jump', 0.1, 1); pitch = 0.55 }
    else if (S.caught) play(deer, 'a', 'yes', 0.3, 1)
    else if (th.st === 'roof' && y.v < 1) play(deer, 'a', 'idle', 0.3, 1)
    else play(deer, 'a', 'run', 0.15, clamp(0.6 + (sp - 8) * 0.17, 0.3, 2.1))
    if (S.caught && S.t - S.catchT > 0.7) { y.st = 'done'; play(deer, 'a', S.t - S.catchT > 1.6 ? 'dance' : 'yes', 0.3, 1) }
    const steerYaw = clamp((y.tx - y.x) * -0.12, -0.3, 0.3)
    deer.root.rotation.set(pitch, Math.PI + (S.caught ? 0 : steerYaw), roll)
    deer.mixer.update(rdt)
    const a = deer.acts.run
    if (deer.cur.a === 'run' && !S.preview) { const ph = (a.time / a.getClip().duration) * 2 % 1; if (ph < stepPh && y.boost > 1.8) puff(y.x, 0, -y.s + 0.3, 2); if (ph < stepPh) sfx('hoof', { vol: 0.4 + clamp((sp - 9) / 10, 0, 0.3), rate: 0.95 + Math.random() * 0.15 }); stepPh = ph }
    // 泥棒
    thief.root.position.set(th.x, th.y, -th.s)
    if (th.st === 'climb') play(thief, 'a', 'climb', 0.15, 1.1)
    else if (th.st === 'roof') play(thief, 'a', th.roofT > 0.6 ? 'eat' : 'idle', 0.25, 1)
    else if (S.caught) play(thief, 'a', S.t - S.catchT < 1.3 ? 'knock' : 'no', 0.2, 1)
    else if (th.air) play(thief, 'a', 'jump', 0.08, 1)
    else play(thief, 'a', 'runL', 0.12, clamp(th.v / 9.5, 0.3, 1.6))
    const upper = !S.caught && th.st === 'run' && !th.air ? (th.throwing > 0 ? 'throwU' : 'carryU') : null
    if (upper !== thief.cur.u) { if (thief.cur.u) thief.acts[thief.cur.u].fadeOut(0.12); if (upper) { const u = thief.acts[upper]; u.reset().fadeIn(0.12).play(); u.timeScale = upper === 'throwU' ? 1.6 : 1.4 } thief.cur.u = upper }
    const faceBack = th.st === 'roof' || th.throwing > 0
    th.yaw += ((faceBack ? 0 : Math.PI - (th.turn || 0) * 0.45) - th.yaw) * Math.min(1, rdt * (th.throwing > 0 ? 8 : 4))
    thief.root.rotation.set(0, th.yaw, th.st === 'run' ? clamp((th.tx - th.x) * -0.08, -0.2, 0.2) : 0)
    thief.mixer.update(rdt)
    thief.obj.updateMatrixWorld(true)
    if (Math.abs(th.look) > 0.05) turnBone(thief.bones.Head, UP, th.look * (th.yaw > 1.5 ? -1 : 1) * 1.1)
    thief.bundle.visible = !S.caught
    thief.one.visible = th.st === 'roof' && th.roofT > 0.6
    // 投げた物・弾いた物
    for (const it of S.course.items) {
      if (!it.obj) continue
      if (it.fling) { const f = it.fling; f.t += rdt; f.vy -= 12 * rdt; it.obj.position.x += f.vx * rdt; it.obj.position.y = Math.max(-1, it.obj.position.y + f.vy * rdt); it.obj.position.z -= y.v * 0.6 * rdt; it.obj.rotation.z += f.spin * rdt; if (f.t > 1.5) it.obj.visible = false; continue }
      if (it.fly) { const f = it.fly.t / it.fly.dur; it.obj.position.set(it.fly.fx + ((isFull(it) ? 0 : it.x) - it.fly.fx) * f, 2.4 * 4 * f * (1 - f) + 1.2 * (1 - f), -(it.fly.fs + (it.s - it.fly.fs) * f)); it.obj.rotation.x = f * 7 }
      else if (it.thrown) { it.obj.position.set(isFull(it) ? 0 : it.x, 0, -it.s); it.obj.rotation.x = 0 }
      if (it.mixer) it.mixer.update(rdt)
    }
    // かけら
    let n = 0
    // 道に寝かせず少し起こして、後ろのカメラから面が見えるように
    for (const b of S.bits) { if (b.taken || b.s < y.s - 3 || b.s > y.s + 60 || n >= BITS) continue; _e.set(0.85, b.r * 0.2, 0); _q.setFromEuler(_e); _p.set(b.x, 0.2, -b.s); _m4.compose(_p, _q, _one); bitIM.setMatrixAt(n, _m4); _p.z -= 0.025; _p.y -= 0.02; _m4.compose(_p, _q, _one); bitRim.setMatrixAt(n, _m4); n++ }
    bitIM.count = n; bitRim.count = n; bitIM.instanceMatrix.needsUpdate = true; bitRim.instanceMatrix.needsUpdate = true
    // ライバルの鹿
    // 道の鹿の群れ: 近いと首を上げてこちらを見る。割れた群れは左右へよける
    for (const it of S.course.items) if (it.deer) {
      const d = it.s - y.s
      it.deer.forEach((dd, k) => {
        if (dd.bx == null) { dd.bx = dd.x; dd.byaw = dd.yaw; dd.bpose = dd.pose }
        if (it.split) { const side = dd.bx >= it.x ? 1 : -1, t = Math.min(1, (it.splitT = (it.splitT || 0) + rdt / it.deer.length)); dd.x = dd.bx + side * 1.9 * Math.min(1, t * 3); dd.yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2; dd.pose = t * 3 < 1 ? 'run' + (Math.floor(now / 70 + k) % 8) : 'idle' }
        else if (d > 0 && d < 12) { dd.pose = 'idle'; dd.yaw = 0 }
        else { dd.pose = dd.bpose; dd.yaw = dd.byaw }
      })
    }
    for (const r of S.rivals) if (r.d) { r.d.x = r.x; r.d.z = -r.s; r.d.yaw = Math.PI + (r.pushT > 0 ? r.vx * 0.08 : 0); r.d.roll = r.pushT > 0 ? Math.sign(r.vx) * 0.3 : 0; r.d.pose = r.eatT > 0 ? 'eat3' : 'run' + (Math.floor(r.ph) % 8) }
    // 取り返した後
    if (S.crumbs.length) {
      let k = 0
      for (const c of S.crumbs) { if (c.y > 0.01 || c.vy > 0) { c.vy -= 9 * rdt; c.x += c.vx * rdt; c.y = Math.max(0.01, c.y + c.vy * rdt); c.z += c.vz * rdt; c.r += c.vr * rdt; if (c.y <= 0.01) { c.vy = 0; c.vx *= 0.3; c.vz *= 0.3; c.vr = 0 } } _e.set(c.r, c.r * 0.5, 0); _q.setFromEuler(_e); _p.set(c.x, c.y, c.z); _m4.compose(_p, _q, _one); crumbIM.setMatrixAt(k++, _m4) }
      crumbIM.count = k; crumbIM.instanceMatrix.needsUpdate = true
      for (const d of S.swarm) { if ((d.delay -= rdt) > 0) continue; const dx = d.tx - d.x, dz = d.tz - d.z, dist = Math.hypot(dx, dz); if (dist > 0.6) { const st = Math.min(dist, 9 * rdt); d.x += dx / dist * st; d.z += dz / dist * st; d.yaw = Math.atan2(dx, dz); d.ph += rdt * 10; d.pose = 'run' + (Math.floor(d.ph) % 8) } else d.pose = 'eat' + (3 + Math.floor((S.t + d.ph) * 4) % 2) }
    }
    for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.t += rdt; d.m.position.x += d.vx * rdt; d.m.position.y += d.vy * rdt; d.m.position.z += d.vz * rdt; d.m.material.opacity = 0.6 * (1 - d.t / 0.7); d.m.scale.setScalar(1 + d.t * 3); if (d.t > 0.7) { scene.remove(d.m); dust.splice(i, 1) } }
    // カメラ: 低く・後ろから。速いほど広角（止めたり寄ったりしない）
    const k = clamp((sp - 9) / 6, 0, 1)
    S.shake = Math.max(0, (S.shake || 0) - rdt * 1.5)
    const endCam = S.caught ? Math.min(1, (S.t - S.catchT) / 1.2) : th.st === 'roof' || th.st === 'climb' ? 1 : 0
    const sh = (S.shake || 0) * 0.25, bob = S.preview ? 0 : Math.sin(now / 1000 * sp * 1.25) * 0.04 * k
    S.camK = (S.camK ?? 0.55) + ((forkAt(y.s - 6) || forkAt(y.s + 3) ? 0.86 : 0.55) - (S.camK ?? 0.55)) * Math.min(1, rdt * 5)
    let cx = y.x * S.camK + (Math.random() - 0.5) * sh, cy = 2.6 + y.y * 0.6 - 0.35 * k + bob + (Math.random() - 0.5) * sh, cz = -y.s + 5.4 - 0.8 * k
    let lx = y.x * 0.35, ly = 1.0 + y.y * 0.3, lz = -y.s - 14
    if (S.preview) { cx = -0.1; cy = 1.0; cz = -y.s - 10.5; lx = -0.05; ly = 1.75; lz = -y.s - 1 }
    if (endCam > 0) {
      const ex = S.caught ? clamp(-th.x * 0.4, -1.8, 1.8) : clamp(y.x - 0.7, -2.6, 2.6), ey = S.caught ? 1.9 : 0.9, ez = S.caught ? -th.s - 4.6 : -y.s + 1.8
      cx += (ex - cx) * endCam; cy += (ey - cy) * endCam; cz += (ez - cz) * endCam
      const tlx = S.caught ? th.x * 0.6 : th.x, tly = S.caught ? 0.9 : th.y + 1.3, tlz = S.caught ? -th.s + 1.0 : -th.s
      lx += (tlx - lx) * endCam; ly += (tly - ly) * endCam; lz += (tlz - lz) * endCam
    }
    if (window.__ndF && window.__ndF.cam) { const c = window.__ndF.cam(y, th); cx = c[0]; cy = c[1]; cz = c[2]; lx = c[3]; ly = c[4]; lz = c[5] }
    camera.position.set(cx, cy, cz); camera.lookAt(lx, ly, lz)
    camera.rotation.z += y.st === 'wall' ? Math.sign(y.x) * 0.1 : 0
    const fov = S.preview ? 36 : 66 + 18 * k - (S.caught ? 8 : 34) * endCam
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix() }
    pagoda.position.set(70, -6, -y.s - 330)
    Snd.ctx && Snd.loops.wind && Snd.loops.wind.g && Snd.loops.wind.g.gain.setTargetAtTime(S.preview || S.over ? 0.0001 : 0.05 + 0.4 * k, Snd.ctx.currentTime, 0.2)
    drawFx(k + 0.4 * y.lean, rdt)
    if (!S.preview && !S.over) drawUI()
  }
  herd.update(); stage.render()
  if (S && S.snapAt > 0 && S.t >= S.snapAt) { S.snapAt = -1; try { S.photo = renderer.domElement.toDataURL('image/jpeg', 0.82) } catch (e) {} }
}
function drawFx(k, dt) {
  const W = fxc.clientWidth, H = fxc.clientHeight, pr = Math.min(devicePixelRatio || 1, 2)
  if (fxc.width !== Math.round(W * pr) || fxc.height !== Math.round(H * pr)) { fxc.width = Math.round(W * pr); fxc.height = Math.round(H * pr) }
  fxg.setTransform(pr, 0, 0, pr, 0, 0); fxg.clearRect(0, 0, W, H)
  if (S.preview || S.over || S.caught || k < 0.05) return
  const cx = W / 2, cy = H * 0.42, D = Math.hypot(W, H) * 0.6, kk = Math.min(1.4, k)
  fxg.strokeStyle = `rgba(255,250,235,${0.2 + 0.4 * Math.min(1, kk)})`; fxg.lineCap = 'round'
  const nOn = Math.round(streaks.length * Math.min(1, 0.35 + 0.5 * kk))
  for (let i = 0; i < nOn; i++) {
    const s = streaks[i]
    s.r += dt * s.sp * (0.8 + 2.4 * kk); if (s.r > 1) { s.r = 0.25 + Math.random() * 0.2; s.a = Math.random() * Math.PI * 2 }
    const r0 = D * s.r, r1 = r0 + D * (0.05 + 0.13 * kk) * s.r
    fxg.lineWidth = 1 + 2 * s.r; fxg.beginPath(); fxg.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0 * 0.8); fxg.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1 * 0.8); fxg.stroke()
  }
}
const BAR_M = 30
function drawUI() {
  const g = Math.max(0, S.gap), y = S.you
  // 距離のバー: 右端が泥棒、鹿の印が近づく。届く所は金色
  const bw = $('#btrack').clientWidth, f = clamp(1 - g / BAR_M, 0, 1)
  $('#bme').style.left = (f * bw) + 'px'; $('#bnum').style.left = (f * bw) + 'px'; $('#bnum').textContent = g < 10 ? g.toFixed(1) + 'm' : Math.round(g) + 'm'
  const inReach = canPounce() && !S.caught
  $('#bar').classList.toggle('reach', inReach)
  $('#breach').style.width = (TUNE.reach / BAR_M * 100) + '%'
  y.flash = Math.max(0, (y.flash || 0) - 1 / 20)
  const pips = $('#meter').children, lit = Math.round(y.boost / TUNE.maxB * pips.length + 0.3)
  for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < lit)
  $('#meter').classList.toggle('flash', y.flash > 0.3)
  $('#rme').style.left = (clamp(y.s / S_GOAL, 0, 1) * ($('#rope').clientWidth - 14)) + 'px'; $('#rth').style.left = (clamp(S.th.s / S_GOAL, 0, 1) * ($('#rope').clientWidth - 14)) + 'px'
  const pz = $('#pounce')
  if (inReach) { const p = project(camera, stage.cv, S.th.x, S.th.y + 1.1, -S.th.s); pz.hidden = false; pz.style.left = p.x + 'px'; pz.style.top = p.y + 'px' } else pz.hidden = true
  const mk = $('#thmark'), mp = project(camera, stage.cv, S.th.x, S.th.y + 2.15, -S.th.s)
  const showMk = g > 14 && S.th.st === 'run' && mp.y > 120 && mp.y < innerHeight - 60
  mk.hidden = !showMk; if (showMk) { mk.style.left = mp.x + 'px'; mk.style.top = mp.y + 'px' }
  hint(S.t < GO_T + 5 ? T('hint') : '')
}

const dbg = loop(update, render)
$('#start').addEventListener('click', () => start())
$('#retry').addEventListener('click', () => { Snd.init(); start() })
start(5, { preview: true }); show('title'); hideLoad()

// ---- 人の速さの bot（検査用） ----
// 見たものから決めて、指が動くのは 0.4〜0.7 秒あと。はらう瞬間は狙いからずれる
// pick: かけらを拾いながらよける／tackle: それに加えてタックル（ライバルと道の物）／novice: 初めての人（遅い・ずれる・拾い損ねる・読み違い）
// dodge: よけるだけ（かけらを狙わない）／idle: 何もしない／noread: 分かれ道を読まない
function makeBot(mode, seed) {
  const R = rng(seed * 7 + 3), pend = [], plan = new Set(), xq = []
  const base = { rt: [0.4, 0.7], sd: 0.13, xe: 0.2, pick: 1, read: 0.92, tackle: 0, wall: 1 }
  const cfg = Object.assign({}, base, { pick: {}, tackle: { tackle: 1 }, noread: { read: 0 }, novice: { rt: [0.5, 0.9], sd: 0.17, xe: 0.35, pick: 0.25, read: 0.8, miss: 0.05, wall: 0.5, tackle: 0 }, dodge: { pick: 0 } }[mode] || {})
  let next = 0, want = 0, forkSide = 0, lastAt = 0, lag = rt0()
  const gauss = () => (R() + R() + R() - 1.5) * 1.15
  const rt = () => cfg.rt[0] + R() * (cfg.rt[1] - cfg.rt[0])
  function rt0() { return (cfg.rt[0] + cfg.rt[1]) / 2 }
  return dt => {
    if (mode === 'idle' || S.t < GO_T) return
    const y = S.you, v = Math.max(3, y.v)
    // 決めた横の位置へ指を動かす（遅れて届く・指の速さに限りがある）
    while (xq.length && xq[0][0] <= S.t) want = xq.shift()[1]
    const lim = 9 * dt; steer(y.tx + clamp(want - y.tx, -lim, lim))
    for (let j = pend.length - 1; j >= 0; j--) { const p = pend[j]; if (S.t < p.at) continue; const tau = (p.s - y.s) / v; if (tau <= p.tau) { pend.splice(j, 1); act(p.dir) } else if (p.s < y.s) pend.splice(j, 1) }
    if (S.t < next) return
    next = S.t + 0.1
    const at = S.t + rt()
    if (canPounce(TUNE.reach - 0.6) && !plan.has('p' + Math.floor(S.t))) { plan.add('p' + Math.floor(S.t)); pend.push({ s: -1e9, tau: 1e12, dir: 'tap', at }) }
    // 分かれ道
    for (const k of S.course.forks) {
      if (plan.has(k) || k.s0 < y.s) continue
      if (cfg.read && k.cued && S.gap < 45) { plan.add(k); forkSide = R() < cfg.read ? k.side : (k.feint ? -k.side : (R() < 0.5 ? 1 : -1)); k.botAt = at }
      else if (k.s0 - y.s < (cfg.read ? 12 : 26)) { plan.add(k); forkSide = y.x === 0 ? (R() < 0.5 ? -1 : 1) : Math.sign(y.x); k.botAt = at }
    }
    const fk = S.course.forks.find(k => k.s0 > y.s - 1 && k.s0 - y.s < 34 && plan.has(k) && S.t >= k.botAt) || forkAt(y.s + 1)
    // 行きたい横の位置: かけら（拾う型）／今の位置
    let goal = want
    if (cfg.pick && R() < cfg.pick + 0.3) { const b = S.bits.find(b => !b.taken && b.s > y.s + v * 0.85 && b.s < y.s + v * 2); if (b) goal = b.x }
    if (fk) goal = forkSide * clamp(Math.abs(goal), 1.7, 2.6)
    // 危ない物: 跳ぶ・すべる・よける
    const ahead = S.course.items.filter(it => !it.gone && it.s > y.s + 1 && it.s < y.s + v * 1.6 && !(it.landAt && S.t < it.landAt - 0.6))
    for (const it of ahead) {
      const need = NEED[it.kind], tau = (it.s - y.s) / v, hits = isFull(it) || Math.abs(it.x - goal) < it.w + 0.45 || (tau < 1.0 && Math.abs(it.x - y.x) < it.w + 0.4)
      if (!hits) continue
      if (plan.has(it)) continue
      if (cfg.miss && R() < cfg.miss) { plan.add(it); continue }
      if (need === 'slide') { plan.add(it); if (cfg.tackle && it.kind === 'nobori' && R() < cfg.tackle) pend.push({ s: it.s, tau: 0.15 + gauss() * 0.05, dir: 'tap', at }); else if (mode !== 'dodge') pend.push({ s: it.s, tau: 0.42 + gauss() * cfg.sd, dir: 'down', at }); continue }
      if (mode !== 'dodge' && (need === 'jump' || need === 'vault')) {
        plan.add(it)
        if (cfg.tackle && SMASH[it.kind] && R() < cfg.tackle) pend.push({ s: it.s, tau: 0.15 + gauss() * 0.05, dir: 'tap', at })
        else pend.push({ s: it.s, tau: (need === 'vault' ? 0.36 : 0.31) + gauss() * cfg.sd, dir: 'up', at })
        continue
      }
      if (mode !== 'dodge' && (need === 'wall' || need === 'block') && Math.abs(goal) > 1.9 && wallSide(it.s) && R() < cfg.wall) { plan.add(it); pend.push({ s: it.s, tau: 0.5 + gauss() * cfg.sd, dir: 'up', at }); continue }
      // よける: 同じ列の物にかからない、いちばん近い位置
      const row = S.course.items.filter(o => !o.gone && Math.abs(o.s - it.s) < 1.5 && !isFull(o))
      let best = goal, bd = 1e9
      for (let x = -2.6; x <= 2.6; x += 0.2) { if (fk && (Math.sign(x) !== forkSide || Math.abs(x) < 1.5)) continue; if (row.some(o => Math.abs(o.x - x) < o.w + 0.55)) continue; const reach = Math.abs(x - y.x) / Math.max(0.3, tau - 0.15) < 8; if (!reach) continue; const d = Math.abs(x - goal) + Math.abs(x - y.x) * 0.3; if (d < bd) { bd = d; best = x } }
      goal = best
    }
    // ライバルの鹿: 前をふさいだらタックル
    if (cfg.tackle && y.cd <= 0) { const r = S.rivals.find(r => !r.out && r.pushT <= 0 && r.s > y.s && r.s < y.s + 2.2 && Math.abs(r.x - y.x) < 1.0); if (r && R() < cfg.tackle) pend.push({ s: -1e9, tau: 1e12, dir: 'tap', at }); const h = S.course.items.find(it => it.kind === 'herd' && !it.gone && !plan.has('h' + it.s) && it.s > y.s + 3 && it.s < y.s + 6.5 && Math.abs(it.x - goal) < it.w + 0.5); if (h && R() < cfg.tackle) { plan.add('h' + h.s); pend.push({ s: -1e9, tau: 1e12, dir: 'tap', at: S.t }) } }
    // 指の遅れは人ごとにほぼ一定（順番が入れ替わらない）
    lag += (rt() - lag) * 0.2; lastAt = Math.max(lastAt, S.t + lag); xq.push([lastAt, clamp(goal + gauss() * cfg.xe, -XMAX, XMAX)])
  }
}
function sim(mode, seed, trace = false) {
  dbg.pause(true)
  start(seed, { sim: true }); S.bot = makeBot(mode, seed)
  const dt = 1 / 60
  while (!S.over && S.t < 150) update(dt)
  const r = { mode, seed, ...S.result, ev: trace ? S.events : undefined }
  for (const c of S.course.ch) unbuild(c); herd.deer.length = 0; S = null
  dbg.pause(false); start(5, { preview: true }); show('title')
  return r
}

window.__ndF = {
  dbg, get S() { return S }, sim, act, steer, TUNE, deer, thief, THREE, start, renderer,
  autoplay: (mode = 'pick', seed = 1) => { if (S) S.bot = makeBot(mode, seed) },
  until: (kind, max = 9000) => { for (let i = 0; i < max && S && !S.over; i++) { const n = S.events.length; update(1 / 60); if (S.events.slice(n).some(e => e[0] === kind)) { render(); return true } } render(); return false },
  run: n => { for (let i = 0; i < n && S && !S.over; i++) update(1 / 60); render() },
  world: () => S ? { s: S.you.s, x: S.you.x, tx: S.you.tx, y: S.you.y, st: S.you.st, v: S.you.v, gap: S.gap, picks: S.you.picks, tackles: S.you.tackles, over: S.over, t: S.t, caught: S.caught } : null,
  endNow: () => { if (S) S.endAt = S.t + 0.01 },
}
window.__ndFReady = true
