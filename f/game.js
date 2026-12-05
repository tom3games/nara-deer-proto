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
  ja: { sub: '奈良の鹿、二本足で走る', name: 'せんべい泥棒<span class="s2">を追え</span>', m1: '左のスティック: 走る。右をなぞる: 見回す', m2: '跳ぶ: 低い物は走って当たれば乗り越える。縁に届けばつかんで登る。壁ぞいに跳ぶと壁走り', m3: 'タックル: 近づいて押すと飛びかかる。こぼれたかけらを拾うと速くなる', start: '追いかける', credit: '3D: Quaternius / Kenney（CC0）。音: EZduzziteh・rubberduck・Kenney ほか（CC0・PD）', retry: 'もう一回', back: '試作の一覧へ', loading: '泥棒が走り出した', bl: '泥棒まで', pounce: 'タックル',
    hint: 'かけらを拾うと速くなる。屋根の上も道',
    got: '取り返した', lost: '逃げられた', gotSub: t => t < 60 ? `${Math.round(t)}秒で追いついた` : `${Math.floor(t / 60)}分${Math.round(t % 60)}秒で追いついた`, lostSub: m => `いちばん近づいたのは ${m}m`, capGot: 'せんべい、みんなで分けました', capLost: '屋根の上で1枚かじられた',
    stat: r => `技 ${r.tricks}（乗り越え${r.kinds.vault}・登り${r.kinds.climb}・壁走り${r.kinds.wall}・壁蹴り${r.kinds.kick}・前転${r.kinds.roll}・竿${r.kinds.swing}）　かけら ${r.picks}`,
    ranks: ['せんべいは屋根の上', '見送った鹿', '食い下がった鹿', 'あと一歩の鹿', '取り返した鹿', '奈良町の韋駄天'],
    share: (r) => r.caught ? `二本足の鹿になって、奈良町の屋根を走ってせんべい泥棒を${Math.round(r.time)}秒で捕まえた。技${r.tricks}` : `二本足の鹿になって、せんべい泥棒を追った。あと${r.minGap}mで逃げられた`, title: 'せんべい泥棒を追え' },
  en: { sub: 'A Nara deer, on two legs', name: 'Catch the<span class="s2">Cracker Thief</span>', m1: 'Left stick: run. Drag right side: look', m2: 'Jump: run into low things to vault, grab ledges to climb, jump along walls to wall-run', m3: 'Tackle: pounce when close. Grab dropped crumbs to speed up', start: 'Chase', credit: '3D: Quaternius / Kenney (CC0). Sounds: EZduzziteh, rubberduck, Kenney etc. (CC0/PD)', retry: 'Again', back: 'All prototypes', loading: 'The thief is running', bl: 'TO THIEF', pounce: 'TACKLE',
    hint: 'Grab crumbs to speed up. Roofs are paths too',
    got: 'Got them back', lost: 'He got away', gotSub: t => `Caught in ${Math.round(t)}s`, lostSub: m => `Closest: ${m}m`, capGot: 'Crackers for everyone', capLost: 'He ate one on the roof',
    stat: r => `Moves ${r.tricks}  Crumbs ${r.picks}`,
    ranks: ['Crackers on the roof', 'Watched him go', 'Kept up', 'So close', 'Got them back', 'Fastest hooves in Naramachi'],
    share: (r) => r.caught ? `As a two-legged Nara deer I ran the rooftops and caught the cracker thief in ${Math.round(r.time)}s.` : `As a two-legged Nara deer I chased the cracker thief. Missed by ${r.minGap}m.`, title: 'Catch the Cracker Thief' },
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
const stage = makeStage({ fov: 64, far: 420, fog: [SKY, 60, 160], bg: SKY })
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
const namakoTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#2b2b30'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f2efe6'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w / 2, 0); g.lineTo(w, h / 2); g.lineTo(w / 2, h); g.closePath(); g.stroke() })
const kuraTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(120,110,90,.06)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3) } })
const M = {
  rim: lam(0xeadfc4),
  namako: new THREE.MeshLambertMaterial({ map: namakoTex }), kura: new THREE.MeshLambertMaterial({ map: kuraTex }),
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
    if (o.isMesh) { o.frustumCulled = false; const main = /Main/.test(o.material.name); if (kind === 'deer') { o.geometry = furColors(o); o.material = deerBodyMat } else o.material = new THREE.MeshLambertMaterial({ color: main ? 0x3557b8 : 0x22356e }) }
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
    for (const [n, c, lp] of [['run', 'Sprint_Loop', 1], ['jump', 'Jump_Loop', 1], ['vault', 'NinjaJump_Start', 0], ['slide', 'Slide_Loop', 1], ['roll', 'Roll', 0], ['hit', 'Hit_Chest', 0], ['idle', 'Idle_Loop', 1], ['yes', 'Yes', 1], ['dance', 'Dance_Loop', 1], ['land', 'Jump_Land', 0], ['walk', 'Walk_Loop', 1], ['jog', 'Jog_Fwd_Loop', 1], ['climb', 'ClimbUp_1m', 0], ['hang', 'NinjaJump_Idle_Loop', 1]]) A(n, CLIPS[c], lp)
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

// ---- 地図（奈良町の1ブロック。当たり判定は軸に沿った箱） ----
// 真ん中に十字の路地で4つに分かれた町家の島、そのまわりを環の通り、外側にも町家。屋根の上も道
let S = null
const TUNE = { walk: 3.2, run: 9.4, acc: 30, airAcc: 9, g: 26, jumpV: 9.4, thV: 11.0, panic: 0.6, bit: 0.15, maxB: 1.0, tau: 1.8, trickB: 1.0, reach: 4.2, dash: 3, time: 150, dropT: 0.6, crowd: 0.88, detour: 0.45, climbT: 0.36, turnV: 2, early: 6, earlyT: 82, late: 0.8, dropRoof: 1.0, roofV: 1.0, teleD: 30, forkEvery: 10 }
const R0 = 0.35, HH = 1.75, STEP = 0.45, TUNE_CROWD = 48
TUNE.gates8 = 1
const B = []   // {x0,x1,y0,y1,z0,z1,k}
const box = (x0, x1, y0, y1, z0, z1, k = 'b') => { const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), k }; B.push(b); return b }
const IN = 18, ST = 25, OUT = 31, AL = 1.6, WIDE = 4.25   // 島の外周・外の町家の内側・外の端・十字路地の半幅・壁走りの路地の半幅
const roofs = []   // 島の屋根 {b, cx, cz, h, q, i, j}
const QS = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
const HQ = [[3.0, 3.8], [4.2, 3.4]]
QS.forEach(([sx, sz], q) => {
  for (const i of [0, 1]) for (const j of [0, 1]) {
    const xa = i ? 10.05 : AL, xb = i ? IN : 9.55, za = j ? 10.05 : (i ? WIDE : AL), zb = j ? IN : 9.55
    const h = q === 1 && i && j ? 5.6 : HQ[i][j] + ((q % 2) ? 0.4 : 0) * (i ^ j ? -1 : 1)
    const b = box(sx * xa, sx * xb, 0, h, sz * za, sz * zb, 'house')
    roofs.push({ b, cx: sx * (xa + xb) / 2, cz: sz * (za + zb) / 2, h, q, i, j, sx, sz })
  }
})
// 外の町家（通りの外側）と、地図の端の壁
const outer = []
for (const side of [0, 1, 2, 3]) {
  for (let a = -OUT; a < OUT - 0.1;) {
    const len = 5 + ((a * 7 + side * 13) % 3 + 3) % 3, b2 = Math.min(OUT, a + len), h = 3.6 + (((a * 3 + side) % 4 + 4) % 4) * 0.5
    const b = side === 0 ? box(ST, OUT, 0, h, a, b2) : side === 1 ? box(-OUT, -ST, 0, h, a, b2) : side === 2 ? box(a, b2, 0, h, ST, OUT) : box(a, b2, 0, h, -OUT, -ST)
    b.k = 'house'; outer.push(b); a = b2 + 0.4
  }
}
box(-OUT - 1, OUT + 1, 0, 12, OUT, OUT + 1, 'edge'); box(-OUT - 1, OUT + 1, 0, 12, -OUT - 1, -OUT, 'edge'); box(OUT, OUT + 1, 0, 12, -OUT, OUT, 'edge'); box(-OUT - 1, -OUT, 0, 12, -OUT, OUT, 'edge')
// 蔵（白壁に海鼠壁）: 広い路地の真ん中にまたがって立つ。この壁ぞいに跳ぶと壁走りで向かいの屋根へ渡れる
const BARS = [{ x0: -AL - 0.6, x1: AL + 0.6, z: -14.0, y: 6.2 }]
const kuras = [1, -1].map(sx => box(sx * 14 - 0.35, sx * 14 + 0.35, 0, 7.2, -WIDE - 2.6, WIDE + 2.6, 'kura'))
// 屋根へ上がる木箱の段（島の外の面に1つずつ。走って当たれば自動で乗り越えて上がれる）
const stacks = []
QS.forEach(([sx, sz], q) => {
  const onX = q % 2 === 0, c = 13.5
  if (onX) { const x = sx * IN; box(x, x + sx * 1.0, 0, 1.0, sz * (c - 0.9), sz * (c + 0.9), 'crate'); box(x + sx * 1.0, x + sx * 2.0, 0, 2.0 * 0 + 1.0, sz * (c - 0.9), sz * (c + 0.9), 'crate'); B[B.length - 2].y1 = 2.0; stacks.push({ q, x: x + sx * 2.6, z: sz * c, wx: x, wz: sz * c, nx: -sx, nz: 0 }) }
  else if (q === 1) { const z = sz * IN; for (const dx of [-1.25, 1.25]) box(sx * c + dx - 0.22, sx * c + dx + 0.22, 0, 6.0, z, z + sz * 3.2, 'chim'); stacks.push({ q, x: sx * c, z: z + sz * 3.8, wx: sx * c, wz: z, kick: true }) }
  else { const z = sz * IN; box(sx * (c - 0.9), sx * (c + 0.9), 0, 2.0, z, z + sz * 1.0, 'crate'); box(sx * (c - 0.9), sx * (c + 0.9), 0, 1.0, z + sz * 1.0, z + sz * 2.0, 'crate'); stacks.push({ q, x: sx * c, z: z + sz * 2.6, wx: sx * c, wz: z, nx: 0, nz: -sz }) }
})
// 通りの障害（低い物は乗り越える。人と鹿の群れはよける）
const props = []
const prop = (kind, x, z, w, d, h) => { const b = box(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2, kind); props.push({ kind, x, z, b }); return b }
const MID = (IN + ST) / 2
for (const [a, off, kind] of [[-12, 1.2, 'taru'], [4, -2.0, 'wall'], [15, 1.8, 'cart'], [-4, -1.5, 'lantern'], [9, 2.2, 'tourist'], [-17, -2.2, 'herd']]) {
  for (let side = 0; side < 4; side++) {
    const t = ((a + side * 7 + 22) % 44) - 22, o = off * (side % 2 ? -1 : 1)
    const [x, z] = side === 0 ? [MID + o, t] : side === 1 ? [-MID - o, -t] : side === 2 ? [t, MID + o] : [-t, -MID - o]
    const alongX = side >= 2
    if (kind === 'taru') prop('taru', x, z, 0.85, 0.85, 0.9)
    else if (kind === 'wall') prop('wall', x, z, alongX ? 0.4 : 3.2, alongX ? 3.2 : 0.4, 1.2)
    else if (kind === 'cart') prop('cart', x, z, alongX ? 2.4 : 1.4, alongX ? 1.4 : 2.4, 1.4)
    else if (kind === 'lantern') prop('lantern', x, z, 0.7, 0.7, 1.45)
    else if (kind === 'tourist') prop('tourist', x, z, 0.6, 0.6, 1.75)
    else prop('herd', x, z, alongX ? 2.2 : 1.2, alongX ? 1.2 : 2.2, 1.4)
  }
}
// 人出（通りと路地は混む。屋根の上は誰もいない）
{ const Rc = rng(77); for (let k = 0; k < TUNE_CROWD; k++) { const side = k % 4, t = (Rc() - 0.5) * 40, o = (Rc() - 0.5) * 4.6; const [x, z] = side === 0 ? [MID + o, t] : side === 1 ? [-MID - o, t] : side === 2 ? [t, MID + o] : [t, -MID - o]; if (B.some(b => x > b.x0 - 1.2 && x < b.x1 + 1.2 && z > b.z0 - 1.2 && z < b.z1 + 1.2)) continue; prop(Rc() < 0.7 ? 'tourist' : 'herd', x, z, 0.6, 0.6, 1.75) }
  for (let k = 0; k < 0; k++) { const t = 0, o = 0, [x, z] = k % 2 ? [t, o] : [o, t]; if (B.some(b => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1)) continue; prop('tourist', x, z, 0.6, 0.6, 1.75) } }
// 十字路地の口は高い土塀（地面からは抜けられない。屋根の上を越えるのが近道）
for (const [x, z, w, d] of [[IN + 0.2, 0, 0.5, 3.4], [-IN - 0.2, 0, 0.5, 3.4], [0, IN + 0.2, 3.4, 0.5], [0, -IN - 0.2, 3.4, 0.5]]) prop('dobei', x, z, w, d, 2.7)
const SMASH = { taru: 1, lantern: 0, cart: 0 }

// ---- 道筋の点（泥棒と bot が使う）。y は立つ高さ ----
const N = [], E = []
const node = (x, y, z, tag = '') => { N.push({ id: N.length, x, y, z, tag, e: [] }); return N.length - 1 }
const edge = (a, b, type = 'run') => { const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z) + Math.abs(N[a].y - N[b].y) * (type === 'climb' ? 1.5 : 0.3); const e1 = { a, b, type, d }; N[a].e.push(e1); E.push(e1); if (type === 'run' || type === 'jump' || type === 'wallrun' || type === 'bar') { const e2 = { a: b, b: a, type, d }; N[b].e.push(e2); E.push(e2) } }
// 環の通り（16点）
const ring = []
for (let k = 0; k < 16; k++) { const s = k / 16 * 4, side = Math.floor(s), f = s - side, t = -MID + f * 2 * MID; const [x, z] = side === 0 ? [MID, t] : side === 1 ? [-t, MID] : side === 2 ? [-MID, -t] : [t, -MID]; ring.push(node(x, 0, z, 'ring')) }
for (let k = 0; k < 16; k++) edge(ring[k], ring[(k + 1) % 16])
// 通りをふさぐ土塀の門（泥棒は小さなくぐり戸を抜ける。鹿は登って越えるか、屋根を回る）
const gates = []
for (const [x, z, w, d] of [[MID, -5.4, ST - IN, 0.5], [-MID, 5.4, ST - IN, 0.5], [5.4, MID, 0.5, ST - IN], [-5.4, -MID, 0.5, ST - IN], ...(TUNE.gates8 ? [[MID, 9.6, ST - IN, 0.5], [-MID, -9.6, ST - IN, 0.5], [-9.6, MID, 0.5, ST - IN], [9.6, -MID, 0.5, ST - IN]] : [])]) { const b = box(x - w / 2, x + w / 2, 0, 2.5, z - d / 2, z + d / 2, 'dobei'); gates.push(b) }
for (const e of E) { const a = N[e.a], b2 = N[e.b]; for (const g of gates) { const mx = (a.x + b2.x) / 2, mz = (a.z + b2.z) / 2; if (Math.min(a.x, b2.x) <= g.x1 && Math.max(a.x, b2.x) >= g.x0 && Math.min(a.z, b2.z) <= g.z1 && Math.max(a.z, b2.z) >= g.z0) { e.gate = g; e.d += 4 } void mx; void mz } }
// 十字の路地
// 屋根: 各建物の真ん中の点。同じ島の隣どうしは走って（段差は自動で乗り越える）、十字路地をはさむ向かいとは跳んで
const rn = roofs.map(r => node(r.cx, r.h, r.cz, 'roof'))
roofs.forEach((r, a) => roofs.forEach((o, b) => {
  if (b <= a) return
  const sameQ = r.q === o.q, adj = sameQ && (r.i === o.i) !== (r.j === o.j)
  if (adj) { if (Math.abs(r.h - o.h) < 1.5) edge(rn[a], rn[b], 'run'); return }
  // 十字路地の向かい（同じ i,j の並び・隣の島）
  const across = !sameQ && ((r.sx === o.sx && r.i === o.i && r.j === 0 && o.j === 0 && Math.abs(r.cx - o.cx) < 0.1) || (r.sz === o.sz && r.j === o.j && r.i === 0 && o.i === 0 && Math.abs(r.cz - o.cz) < 0.1))
  if (across && Math.abs(r.h - o.h) <= 0.9) { const wide = r.i === 1 && r.j === 0 && o.j === 0; edge(rn[a], rn[b], wide ? 'wallrun' : 'jump'); if (wide) E[E.length - 1].kura = E[E.length - 2].kura = r.sx * 14 }
}))
// 物干し竿の下の跳び越え（南の路地）は、竿につかまって渡る道
for (const e of E) { const a = N[e.a], b = N[e.b]; if (e.type === 'jump' && Math.abs(a.z + 14.0) < 0.1 && Math.abs(b.z + 14.0) < 0.1 && a.x * b.x < 0) e.type = 'bar' }
// 十字の真ん中を斜めに跳び越える（屋根の近道。路地を回るよりずっと短い）
roofs.forEach((r, a) => roofs.forEach((o, b) => { if (b <= a || r.i || r.j || o.i || o.j) return; if (r.sx === -o.sx && r.sz === -o.sz && Math.abs(r.h - o.h) < 0.5) edge(rn[a], rn[b], 'jump') }))
// 木箱の段から屋根へ（上がる）と、屋根の縁から通りへ（降りる）
stacks.forEach(st => {
  const g = node(st.x, 0, st.z, 'stack'), near = ring.reduce((m, k) => Math.hypot(N[k].x - st.x, N[k].z - st.z) < Math.hypot(N[m].x - st.x, N[m].z - st.z) ? k : m, ring[0])
  edge(g, near)
  const ri = roofs.findIndex(r => st.wx >= r.b.x0 - 0.01 && st.wx <= r.b.x1 + 0.01 && st.wz >= r.b.z0 - 0.01 && st.wz <= r.b.z1 + 0.01)
  if (ri >= 0) edge(g, rn[ri], st.kick ? 'kick' : 'climb')
})
roofs.forEach((r, a) => {
  if (!r.i && !r.j) return
  // 外向きの縁から通りへ飛び降りる
  const ox = r.i ? r.sx * (IN + 1.5) : r.cx, oz = r.j && !r.i ? r.sz * (IN + 1.5) : r.cz
  const g = node(r.i ? r.sx * (IN + 2.4) : r.cx, 0, r.i ? r.cz : r.sz * (IN + 2.4), 'drop')
  void ox; void oz
  edge(rn[a], g, 'drop')
  const near = ring.reduce((m, k) => Math.hypot(N[k].x - N[g].x, N[k].z - N[g].z) < Math.hypot(N[m].x - N[g].x, N[m].z - N[g].z) ? k : m, ring[0]); edge(g, near)
})
const nearestNode = (x, y, z, filt) => { let best = -1, bd = 1e9; for (const n of N) { if (filt && !filt(n)) continue; const d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - y) * 2; if (d < bd) { bd = d; best = n.id } } return best }
function path(from, to, allow) {
  const dist = new Map([[from, 0]]), prev = new Map(), open = new Set([from])
  while (open.size) {
    let u = -1, du = 1e9; for (const k of open) if (dist.get(k) < du) { du = dist.get(k); u = k }
    open.delete(u); if (u === to) break
    for (const e of N[u].e) { if (allow && !allow(e)) continue; const nd = du + e.d; if (nd < (dist.has(e.b) ? dist.get(e.b) : 1e9)) { dist.set(e.b, nd); prev.set(e.b, e); open.add(e.b) } }
  }
  if (!dist.has(to)) return null
  const out = []; let k = to; while (k !== from) { const e = prev.get(k); out.unshift(e); k = e.a }
  return { edges: out, d: dist.get(to) }
}

// ---- 地図の絵（動かない物は全部まとめて描く） ----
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
// 面の大きさに合わせて模様を繰り返す箱
function tbox(w, h, d, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile) }
  return g
}
for (const t of [stoneTex, latticeTex, plasterTex, tileTex, wallTex, namakoTex, kuraTex]) t.repeat.set(1, 1)
function buildMap() {
  const g = new THREE.Group(), R = rng(4)
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m }
  const ground = new THREE.PlaneGeometry(70, 70).rotateX(-Math.PI / 2); const uv = ground.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 22, uv.getY(i) * 22); add(ground, M.stone, 0, 0, 0)
  for (const b of B) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2
    if (b.k === 'house') {
      // 町家: 1階は格子、上は漆喰、屋根は瓦（少し張り出す）、棟
      const h1 = Math.min(2.6, h - 0.5)
      add(tbox(w, h1, d, 2.4), M.lattice, cx, h1 / 2, cz)
      add(tbox(w - 0.1, h - h1, d - 0.1, 3), M.plaster, cx, h1 + (h - h1) / 2, cz)
      add(tbox(w + 0.5, 0.14, d + 0.5, 1.2), M.tile, cx, h - 0.05, cz)
      if (R() < 0.6) add(new THREE.BoxGeometry(w > d ? w * 0.8 : 0.25, 0.22, w > d ? 0.25 : d * 0.8), M.dark, cx, h + 0.1, cz)
      // 庇と、軒の身代わり申・暖簾
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (R() < 0.45) continue
        // 壁蹴りの路地に面した所には庇を付けない（上から見下ろした時に鹿を隠す）
        if (b.y1 > 5.5) continue
        const fx = nx ? (nx > 0 ? b.x1 : b.x0) : cx, fz = nz ? (nz > 0 ? b.z1 : b.z0) : cz, len = (nx ? d : w) * 0.9
        const ev = add(new THREE.BoxGeometry(nx ? 0.9 : len, 0.1, nx ? len : 0.9), M.tile, fx + nx * 0.4, Math.min(2.75, h - 0.3), fz + nz * 0.4); ev.rotation[nx ? 'z' : 'x'] = (nx || nz) * (nx ? -0.3 : 0.3)
        if (R() < 0.35) for (let k = 0; k < 4; k++) add(new THREE.SphereGeometry(0.08, 6, 5), M.red, fx + nx * 0.55 + (nz ? (k - 1.5) * 0.04 : 0), 2.45 - k * 0.18, fz + nz * 0.55)
        else if (R() < 0.4) for (let k = 0; k < 3; k++) add(new THREE.PlaneGeometry(0.34, 0.85).rotateY(nx ? Math.PI / 2 * nx : (nz < 0 ? Math.PI : 0)), M.indigo, fx + nx * 0.03 + (nz ? (k - 1) * 0.37 : 0), 2.1, fz + nz * 0.03 + (nx ? (k - 1) * 0.37 : 0))
      }
    } else if (b.k === 'chim') { add(tbox(w, h * 0.3, d, 1.2), M.namako, cx, h * 0.15, cz); add(tbox(w, h * 0.7, d, 3), M.kura, cx, h * 0.3 + h * 0.35, cz); add(tbox(w + 0.3, 0.25, d + 0.3, 1.2), M.tile, cx, h + 0.12, cz) }
    else if (b.k === 'kura') { add(tbox(w, h * 0.35, d, 1.2), M.namako, cx, h * 0.175, cz); add(tbox(w, h * 0.65, d, 3), M.kura, cx, h * 0.35 + h * 0.325, cz); add(tbox(w + 0.6, 0.3, d + 0.4, 1.2), M.tile, cx, h + 0.15, cz) }
    else if (b.k === 'crate') add(tbox(w, h, d, 1), M.crate, cx, h / 2, cz)
    else if (b.k === 'taru') { add(new THREE.CylinderGeometry(0.42, 0.38, h, 12), M.woodL, cx, h / 2, cz); add(new THREE.TorusGeometry(0.415, 0.025, 4, 14).rotateX(Math.PI / 2), M.dark, cx, h * 0.25, cz) }
    else if (b.k === 'wall' || b.k === 'dobei') { add(tbox(w, h, d, 1.5), M.wall, cx, h / 2, cz); add(new THREE.BoxGeometry(w + 0.2, 0.1, d + 0.2), M.tile, cx, h + 0.05, cz) }
    else if (b.k === 'cart') { add(new THREE.BoxGeometry(w, 0.12, d), M.woodL, cx, 0.62, cz); for (const [ox, oz] of [[-0.25, -0.3], [0.25, 0.3], [0, 0]]) add(new THREE.BoxGeometry(Math.min(w, d) * 0.45, 0.55, Math.min(w, d) * 0.45), M.crate, cx + ox * (w > d ? 1.6 : 0.6), 0.95 + (ox === 0 ? 0.25 : 0), cz + oz * (w > d ? 0.6 : 1.6)); for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.45, 0.06, 5, 14).rotateY(w > d ? 0 : Math.PI / 2), M.wood, cx + (w > d ? 0 : s * w / 2), 0.45, cz + (w > d ? s * d / 2 : 0)) }
    else if (b.k === 'lantern') add(lanternGeo, M.lant, cx, 0, cz).scale.setScalar(0.63)
  }
  // 物干し竿と手ぬぐい（十字路地の上）
  for (const [x, z, alongX] of [[0, 5.5, true], [-5.5, 0, false]]) { add(new THREE.CylinderGeometry(0.035, 0.035, 3.6, 5).rotateZ(alongX ? Math.PI / 2 : 0).rotateX(alongX ? 0 : Math.PI / 2), M.bamboo, x, 3.3, z); for (let k = -1; k <= 1; k++) add(new THREE.PlaneGeometry(0.45, 0.5).rotateY(alongX ? 0 : Math.PI / 2), k ? M.towel : M.towel2, x + (alongX ? k * 0.9 : 0), 3.0, z + (alongX ? 0 : k * 0.9)) }
  // 走れる屋根: 縁に明るい線（ここで落ちる）、跳び移る所に赤い提灯（ここから跳ぶ）
  for (const r of roofs) { const b = r.b, w = b.x1 - b.x0, d = b.z1 - b.z0, y0 = b.y1 + 0.06; for (const [x, z, ww, dd] of [[(b.x0 + b.x1) / 2, b.z0 + 0.06, w, 0.12], [(b.x0 + b.x1) / 2, b.z1 - 0.06, w, 0.12], [b.x0 + 0.06, (b.z0 + b.z1) / 2, 0.12, d], [b.x1 - 0.06, (b.z0 + b.z1) / 2, 0.12, d]]) add(new THREE.BoxGeometry(ww, 0.06, dd), M.rim, x, y0, z) }
  for (const e of E) { if (!['jump', 'wallrun', 'bar'].includes(e.type)) continue; const a = N[e.a], b2 = N[e.b], r = roofs.find(o => Math.abs(o.cx - a.x) < 0.01 && Math.abs(o.cz - a.z) < 0.01); if (!r) continue; const px = clamp((a.x + b2.x) / 2, r.b.x0 + 0.4, r.b.x1 - 0.4), pz = clamp((a.z + b2.z) / 2, r.b.z0 + 0.4, r.b.z1 - 0.4); add(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 5), M.dark, px, a.y + 0.6, pz); add(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 10), M.red, px, a.y + 1.3, pz); add(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 10), M.dark, px, a.y + 1.53, pz) }
  // 壁蹴りの路地の目印: 左右の壁に交互に赤い布
  for (const b of B) if (b.k === 'chim') { const inner = b.x0 + 0.22 < -13.5 ? b.x1 : b.x0, side = inner === b.x1 ? 1 : -1; for (const hy of side > 0 ? [1.4, 3.6] : [2.5, 4.7]) add(new THREE.PlaneGeometry(0.9, 0.5).rotateY(side * Math.PI / 2), M.red, inner + side * 0.02, hy, (b.z0 + b.z1) / 2) }
  // ぶら下がれる物干し竿（太く・赤い布を巻く）
  for (const b of BARS) { add(new THREE.CylinderGeometry(0.06, 0.06, b.x1 - b.x0 + 0.6, 8).rotateZ(Math.PI / 2), M.bamboo, (b.x0 + b.x1) / 2, b.y, b.z); for (const x of [b.x0 - 0.3, b.x1 + 0.3]) add(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 6), M.woodL, x, b.y - 0.4, b.z); for (let k = -1; k <= 1; k++) add(new THREE.PlaneGeometry(0.4, 0.5), M.red, (b.x0 + b.x1) / 2 + k * 0.9, b.y - 0.3, b.z) }
  // 外の町家の向こうの杉
  for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2, r = 38 + R() * 8, s = 1.2 + R() * 0.8; const t = add(new THREE.ConeGeometry(2.0, 7, 7), M.sugi, Math.cos(a) * r, 4.5 * s, Math.sin(a) * r); t.scale.setScalar(s) }
  const mg = mergeByMaterial(g); mg.traverse(o => { if (o.isMesh) o.receiveShadow = true }); scene.add(mg)
  // 観光客（よける。当たらない）と、通りで休む鹿の群れ
  for (const p of props) {
    if (p.kind === 'tourist') { const P = PEOPLE[(Math.abs(p.x * 3 + p.z) | 0) % 2], o = skClone(P.g.scene); o.scale.setScalar(P.sc); o.position.set(p.x, 0, p.z); o.rotation.y = Math.atan2(-p.x, -p.z); o.traverse(m => { if (m.isMesh) m.frustumCulled = true }); scene.add(o); p.obj = o; p.mixer = new THREE.AnimationMixer(o); const a = p.mixer.clipAction(P.clips.Idle || Object.values(P.clips)[0]); a.play(); a.time = Math.abs(p.x) % 2 }
    if (p.kind === 'herd') { p.deer = []; for (let k = 0; k < 3; k++) p.deer.push(herd.add({ x: p.x + (k - 1) * 0.55 * ((p.b.x1 - p.b.x0) > 1.5 ? 1 : 0.2), z: p.z + (k - 1) * 0.55 * ((p.b.z1 - p.b.z0) > 1.5 ? 1 : 0.2), yaw: k * 2.1, pose: k % 2 ? 'eat2' : 'idle', s: 1.1, tint: 0.92 + k * 0.05 })) }
  }
}
buildMap()
const pagoda = (() => {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x8a8a8c, fog: false }), m2 = new THREE.MeshBasicMaterial({ color: 0x6e6e72, fog: false })
  for (let k = 0; k < 5; k++) { const w = 11 - k * 1.3, y = k * 8; const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 5, w * 0.62), m); b.position.y = y + 2.5; g.add(b); const r = new THREE.Mesh(new THREE.ConeGeometry(w * 0.95, 2.2, 4).rotateY(Math.PI / 4), m2); r.position.y = y + 6.1; g.add(r) }
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 12, 6), m2); sp.position.y = 46; g.add(sp)
  g.position.set(90, -4, -140); scene.add(g); return g
})()
scene.fog.near = 60; scene.fog.far = 160

// ---- 当たり判定（カプセルを円柱とみなして、箱と） ----
const tops = (x, z, r, maxY) => { let t = 0; for (const b of B) { if (b.y1 > maxY || b.k === 'tourist' || b.k === 'herd') continue; const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1); if ((x - cx) ** 2 + (z - cz) ** 2 < r * r && b.y1 > t) t = b.y1 } return t }
// 点 (x,z) を含む箱のうち、y の高さで当たる物のいちばん上
function topAt(x, z, y) { let t = -1, hit = null; for (const b of B) { if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue; if (b.y1 > y + 0.05 && b.y0 < y + HH && b.y1 > t) { t = b.y1; hit = b } } return { t, b: hit } }
function rayBox(o, d, maxT) { let best = maxT; for (const b of B) { if (b.k === 'edge') continue; let t0 = 0, t1 = best, ok = true; for (const [oa, da, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) { if (Math.abs(da) < 1e-6) { if (oa < lo || oa > hi) { ok = false; break } continue } let a = (lo - oa) / da, c = (hi - oa) / da; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) { ok = false; break } } if (ok && t0 < best) best = t0 } return best }

// ---- 鹿の動き ----
function newPlayer() { return { x: MID, y: 0, z: -MID + 6, vx: 0, vy: 0, vz: 0, yaw: Math.PI, ground: true, st: 'run', stT: 0, air: 0, coyote: 0, jumpBuf: 0, boost: 0, wall: null, wallT: 0, kickT: 0, scr: null, cd: 0, lean: 0, flash: 0, picks: 0, streak: 0, lastPick: -9, tricks: { vault: 0, climb: 0, wall: 0, kick: 0, roll: 0, swing: 0 }, falls: 0, dash: 0 } }
function trick(kind) { const y = S.you; y.tricks[kind]++; y.boost = Math.min(TUNE.maxB, y.boost + TUNE.trickB); S.events.push(['trick', +S.t.toFixed(2), kind]); if (!S.sim) { puff(y.x, y.y, y.z, 5); S.shake = Math.max(S.shake || 0, 0.25) } }
function moveInput() { return S.bot ? S.botIn : S.inp }
function stepPlayer(dt) {
  const y = S.you, inp = moveInput()
  y.bump = Math.max(0, (y.bump || 0) - dt); if (!y.bump) y.bumpSnd = 0
  y.cd = Math.max(0, y.cd - dt); y.lean = Math.max(0, y.lean - dt * 2); y.jumpBuf = Math.max(0, y.jumpBuf - dt); y.kickT = Math.max(0, y.kickT - dt); y.dash = Math.max(0, y.dash - dt)
  y.boost *= Math.exp(-dt / TUNE.tau)
  // 入力（カメラの向きからの世界の向き）
  let mx = inp.x, mz = inp.z; const mag = Math.min(1, Math.hypot(mx, mz))
  if (y.scr) { scripted(dt); return }
  if (y.st === 'land' || y.st === 'catch') { y.stT -= dt; y.vx *= 0.85; y.vz *= 0.85; if (y.stT <= 0 && y.st === 'land') y.st = 'run'; integrate(dt, 0); return }
  if (y.st === 'roll') { y.stT -= dt; if (y.stT <= 0) y.st = 'run' }
  // 倒す量で歩き〜全力。かけらと技の分だけ速い
  const top = mag < 0.15 ? 0 : mag < 0.55 ? TUNE.walk * mag / 0.55 : TUNE.walk + (TUNE.run + y.boost - TUNE.walk) * (mag - 0.55) / 0.45
  const want = mag > 0.01 ? { x: mx / Math.max(1e-6, Math.hypot(mx, mz)), z: mz / Math.max(1e-6, Math.hypot(mx, mz)) } : { x: 0, z: 0 }
  if (y.dash > 0) { want.x = Math.sin(y.yaw); want.z = Math.cos(y.yaw) }
  const topB = y.bump > 0 ? Math.min(top, 4) : top
  const tvx = want.x * Math.max(topB, y.dash > 0 ? TUNE.dash + 6 : 0), tvz = want.z * Math.max(topB, y.dash > 0 ? TUNE.dash + 6 : 0)
  if (y.st === 'wall') { wallrun(dt); return }
  if (y.st === 'hang') { const b = y.bar; y.x += y.hangDir * 4.6 * dt; y.y = b.y - 1.95; y.z = b.z; y.vx = y.hangDir * 4.6; y.vz = 0; y.vy = 0; if ((y.hangDir > 0 && y.x > b.x1 + 0.4) || (y.hangDir < 0 && y.x < b.x0 - 0.4)) { y.st = 'run'; y.vx = y.hangDir * 7.5; y.vy = 3.5; y.yaw = Math.atan2(y.vx, 0.0001) } return }
  // 竿の下で跳ぶと、つかまって渡る
  if (!y.ground && y.st === 'run') for (const b of BARS) { const dy = b.y - y.y; if (Math.abs(y.z - b.z) < 0.6 && y.x > b.x0 - 0.3 && y.x < b.x1 + 0.3 && dy > 1.3 && dy < 2.7) { y.st = 'hang'; y.bar = b; y.hangDir = Math.abs(y.vx) > 0.5 ? Math.sign(y.vx) : (y.x < (b.x0 + b.x1) / 2 ? 1 : -1); trick('swing'); sfx('land', { vol: 0.4, rate: 1.3 }); return } }
  const a = y.ground ? TUNE.acc : TUNE.airAcc
  const dvx = tvx - y.vx, dvz = tvz - y.vz, dl = Math.hypot(dvx, dvz), st = a * dt
  if (dl > 0) { const k = Math.min(1, st / dl); y.vx += dvx * k; y.vz += dvz * k }
  if (y.ground && mag < 0.1) { y.vx *= Math.exp(-dt * 8); y.vz *= Math.exp(-dt * 8) }
  const hs = Math.hypot(y.vx, y.vz)
  if (hs > 0.5) y.yaw = Math.atan2(y.vx, y.vz)
  // 跳ぶ（少し早く押しても・縁から落ちた直後でも跳べる）
  if (y.jumpBuf > 0 && (y.ground || y.coyote > 0)) {
    y.jumpBuf = 0; y.vy = TUNE.jumpV; y.ground = false; y.coyote = 0; S.events.push(['jump', +S.t.toFixed(2)]); sfx('leap', { vol: 0.45 })
    // 横に高い壁があれば、そのまま壁走りに入る
    if (hs > 4) { const f = fwd(); for (const sd of [1, -1]) { const px = y.x - f.z * sd * (R0 + 0.55), pz = y.z + f.x * sd * (R0 + 0.55), w = topAt(px, pz, y.y); if (w.b && w.b.k !== 'tourist' && w.b.k !== 'herd' && w.t > y.y + 2.2) { y.st = 'wall'; y.wallT = 0; y.wall = { n: { x: f.z * sd, z: -f.x * sd }, t: { x: f.x, z: f.z }, sp: Math.max(hs, 8.5) }; y.vy = 4.2; trick('wall'); sfx('hoof', { vol: 0.5 }); break } } }
  }
  // 両側が高い壁の狭い所で、空中で跳ぶと壁を蹴って上がる
  if (!y.ground && y.jumpBuf > 0 && y.st === 'run') {
    const f = want.x || want.z ? want : fwd(), side = []
    for (const sd of [1, -1]) { for (let dd = 0.4; dd <= 2.4; dd += 0.25) { const w = topAt(y.x - f.z * sd * dd, y.z + f.x * sd * dd, y.y); if (w.b && w.b.k !== 'tourist' && w.b.k !== 'herd' && w.t > y.y + 1.0) { side.push([sd, dd]); break } } }
    if (side.length === 2) { const [sd] = side[0][1] < side[1][1] ? side[0] : side[1]; y.jumpBuf = 0; y.vy = 8.0; const ax = f.z * sd, az = -f.x * sd; y.vx = ax * 2.5 + (want.x || f.x) * 2.2; y.vz = az * 2.5 + (want.z || f.z) * 2.2; trick('kick'); sfx('leap', { vol: 0.55, rate: 1.15 }); S.events.push(['kickup', +S.t.toFixed(2)]) }
  }
  // 低い物に走って当たると自動で乗り越える・届く縁はつかんで登る
  if (hs > 2.5 || y.jumpBuf > 0 || !y.ground) if (parkour(hs)) return
  integrate(dt, TUNE.g)
}
function fwd() { const y = S.you, hs = Math.hypot(y.vx, y.vz); return hs > 0.3 ? { x: y.vx / hs, z: y.vz / hs } : { x: Math.sin(y.yaw), z: Math.cos(y.yaw) } }
function parkour(hs) {
  const y = S.you, f = fwd()
  const px = y.x + f.x * (R0 + 0.3), pz = y.z + f.z * (R0 + 0.3)
  const o = topAt(px, pz, y.y + 0.0)
  if (!o.b || o.b.k === 'tourist' || o.b.k === 'herd' || o.b.k === 'edge') return false
  const rel = o.t - y.y
  if (y.ground && rel > STEP && rel <= 1.55 && hs > 2.5) {
    // 奥行きの薄い物は飛び越える、厚い物（木箱・屋根）は上に乗る
    let ex = 0; for (let d = 0.2; d < 3; d += 0.2) { const q = topAt(y.x + f.x * (R0 + 0.3 + d), y.z + f.z * (R0 + 0.3 + d), y.y); if (!q.b || q.t < y.y + STEP) { ex = d; break } }
    const over = ex > 0 && ex <= 1.6
    const dist = over ? R0 + 0.3 + ex + R0 + 0.15 : R0 + 0.75
    startScr('vault', 0.34 + rel * 0.08, y.x + f.x * dist, over ? y.y : o.t, y.z + f.z * dist, o.t + 0.25, Math.max(hs, 6))
    trick('vault'); sfx('leap', { vol: 0.35, rate: 1.2 }); return true
  }
  if (!y.ground && rel > 0.5 && rel <= 3.0 && y.vy < 6) {
    // 縁をつかんで登る（腕が届く高さ）
    const dist = R0 + 0.7
    startScr('climb', TUNE.climbT + Math.max(0, rel - 1.5) * 0.08, y.x + f.x * dist, o.t, y.z + f.z * dist, o.t + 0.1, Math.max(4, hs * 0.8))
    trick('climb'); sfx('land', { vol: 0.4, rate: 0.8 }); return true
  }
  return false
}
// 決まった動き（乗り越え・登り）。終わったら勢いを保って走り出す
function startScr(kind, T, tx, ty, tz, peak, keep) { const y = S.you; y.scr = { kind, T, t: 0, sx: y.x, sy: y.y, sz: y.z, tx, ty, tz, peak, keep }; y.st = kind; y.vy = 0; y.ground = false }
function scripted(dt) {
  const y = S.you, s = y.scr; s.t += dt; const f = Math.min(1, s.t / s.T)
  if (s.kind === 'vault') { y.x = s.sx + (s.tx - s.sx) * f; y.z = s.sz + (s.tz - s.sz) * f; const base = s.sy + (s.ty - s.sy) * f; y.y = Math.max(base, s.sy + (s.peak - s.sy) * Math.sin(Math.PI * Math.min(1, f * 1.15))) }
  else { const up = Math.min(1, f / 0.65); y.y = s.sy + (s.peak - s.sy) * (1 - (1 - up) * (1 - up)); const fw = Math.max(0, (f - 0.55) / 0.45); y.x = s.sx + (s.tx - s.sx) * fw; y.z = s.sz + (s.tz - s.sz) * fw }
  if (f >= 1) { const fv = fwd(); y.scr = null; y.x = s.tx; y.z = s.tz; y.y = Math.max(s.ty, y.y); y.vx = fv.x * s.keep; y.vz = fv.z * s.keep; y.vy = 0; y.st = 'run'; y.ground = false }
}
// 壁走り: 空中で壁に沿って走っている時。跳ぶで反対へ壁蹴り
function wallrun(dt) {
  const y = S.you, w = y.wall
  y.wallT += dt
  const t = w.t, sp = Math.max(8.5, w.sp)
  y.vx = t.x * sp; y.vz = t.z * sp; y.vy = Math.max(-3, y.vy - 9 * dt)
  if (y.jumpBuf > 0) { y.jumpBuf = 0; y.vx = w.n.x * 6.5 + t.x * 7; y.vz = w.n.z * 6.5 + t.z * 7; y.vy = 8.6; y.st = 'run'; y.wall = null; y.kickT = 0.35; trick('kick'); sfx('leap', { vol: 0.55, rate: 1.1 }); integrate(dt, TUNE.g); return }
  integrate(dt, 0)
  // 壁が続いているか
  const still = topAt(y.x - w.n.x * (R0 + 0.25), y.z - w.n.z * (R0 + 0.25), y.y).t > y.y + 1.2
  if (!still || y.wallT > 1.35 || y.ground) { y.st = 'run'; y.wall = null }
}
function integrate(dt, g) {
  const y = S.you
  y.vy -= g * dt
  const ox = y.x, oz = y.z
  y.x += y.vx * dt; y.z += y.vz * dt
  // 横: 体の高さにかかる箱から押し出す
  let hitN = null
  for (let it = 0; it < 2; it++) for (const b of B) {
    if (b.y1 <= y.y + STEP || b.y0 >= y.y + HH || b.k === 'tourist' || b.k === 'herd') continue
    const cx = clamp(y.x, b.x0, b.x1), cz = clamp(y.z, b.z0, b.z1), dx = y.x - cx, dz = y.z - cz, d2 = dx * dx + dz * dz
    if (d2 >= R0 * R0) continue
    let nx, nz, pen
    if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = R0 - d }
    else { const l = y.x - b.x0, r = b.x1 - y.x, n = b.z1 - y.z, s = y.z - b.z0, m = Math.min(l, r, n, s); nx = m === l ? -1 : m === r ? 1 : 0; nz = m === s ? -1 : m === n ? 1 : 0; pen = m + R0 }
    y.x += nx * pen; y.z += nz * pen
    const vn = y.vx * nx + y.vz * nz; if (vn < 0) { y.vx -= vn * nx; y.vz -= vn * nz }
    hitN = { x: nx, z: nz, b, vn }
  }
  void ox; void oz
  // 人と鹿の群れ: ぶつからずに、横へよけて少し遅くなる（人は近づくと一歩よける）
  for (const p of props) { if (p.kind !== 'tourist' && p.kind !== 'herd') continue; if (y.y > 1.2) continue; const dx = y.x - (p.x + (p.ox || 0)), dz = y.z - (p.z + (p.oz || 0)), d = Math.hypot(dx, dz), r = p.kind === 'herd' ? 1.3 : 0.75; if (d < r && d > 1e-4) { const k = (r - d) * 0.5; y.x += dx / d * k; y.z += dz / d * k; y.bump = 0.3; if (p.kind === 'tourist') { p.ox = clamp((p.ox || 0) - dx / d * dt * 3, -0.9, 0.9); p.oz = clamp((p.oz || 0) - dz / d * dt * 3, -0.9, 0.9) } } }
  // 縦
  const wasG = y.ground, vyBefore = y.vy
  y.y += y.vy * dt
  const gr = tops(y.x, y.z, R0 * 0.8, y.y + STEP)
  if (y.vy <= 0 && y.y <= gr + 0.001) {
    if (!wasG) land(vyBefore)
    y.y = gr; y.vy = 0; y.ground = true; y.coyote = 0.12
  } else if (y.ground && y.y - gr < STEP && y.vy <= 0) { y.y = gr; y.vy = 0 }
  else { if (y.ground) { y.ground = false; y.coyote = 0.12 } else y.coyote = Math.max(0, y.coyote - dt) }
  if (y.y < 0) { y.y = 0; y.vy = 0; y.ground = true }
  // 空中で壁に当たった: 沿って走っていれば壁走り、正面なら少し駆け上がる
  if (hitN && !y.ground && y.st === 'run' && y.kickT <= 0 && hitN.b.y1 > y.y + 1.6 && hitN.b.k !== 'edge') {
    const hs = Math.hypot(y.vx, y.vz) + Math.abs(hitN.vn)
    const vd = { x: y.vx, z: y.vz }, vl = Math.hypot(vd.x, vd.z)
    if (hs > 4 && vl > 3) {
      const tx = vd.x / vl, tz = vd.z / vl
      y.st = 'wall'; y.wallT = 0; y.wall = { n: { x: hitN.x, z: hitN.z }, t: { x: tx, z: tz }, sp: vl }; y.vy = Math.max(y.vy, 3.2); trick('wall'); sfx('hoof', { vol: 0.5 })
    } else if (y.vy > 0 && !y.upT) { y.vy += 3.5; y.upT = 1 }
  }
  if (y.ground) y.upT = 0
}
function land(vy) {
  const y = S.you, hs = Math.hypot(y.vx, y.vz)
  S.events.push(['land', +S.t.toFixed(2), +vy.toFixed(1)])
  if (vy < -13) {
    // 高い所から: 前へ走っていれば前転して勢いを保つ。止まっていると転ぶ
    if (hs > 3.5) { y.st = 'roll'; y.stT = 0.5; trick('roll'); sfx('slide', { vol: 0.5, rate: 1.3 }) }
    else { y.st = 'land'; y.stT = 0.55; y.falls++; S.events.push(['fall', +S.t.toFixed(2)]); sfx('bonk', { vol: 0.7 }); if (!S.sim) S.shake = 0.5 }
  } else if (!S.sim) sfx('land', { vol: 0.35 })
  if (!S.sim && vy < -6) puff(y.x, y.y, y.z, 4)
}

// ---- 泥棒 ----
// 環の通りを回り、20〜30秒ごとに「屋根へ行くか、通りを行くか」の分かれ目に来る。
// 曲がる1〜2秒前に予兆（振り向く・体の向き・かけらの落ち方・屋根なら木箱へ寄る）。
// 先回りされた時だけ、分かれ目（交差点）か門の前で引き返す（その時は止まって振り返るので大きく縮まる）
const forks = stacks.map(st => { const g = N.find(n => n.tag === 'stack' && Math.abs(n.x - st.x) < 0.01 && Math.abs(n.z - st.z) < 0.01); const rk = g.e.find(e => N[e.b].tag === 'ring'); return { st, g: g.id, ring: rk.b } })
function newThief() { const n0 = ring[6]; return { x: N[n0].x, y: 0, z: N[n0].z, node: n0, e: null, f: 0, v: 0, st: 'run', yaw: 0, turn: 0, look: 0, dropT: 0, air: 0, climb: 0, roofT: 0, cnt: 0, dir: 1, nextFork: 14, fork: null, intent: null, turnT: -9, landT: -9, cuts: 0 } }
function ringRoute(from, dir, n) { const es = []; let k = ring.indexOf(from); for (let j = 0; j < n; j++) { const nk = (k + dir + 16) % 16, e = N[ring[k]].e.find(x => x.b === ring[nk]); if (e) es.push(e); k = nk } return es }
function thiefPlan() {
  const th = S.th, R = S.R
  const at = th.node, ri = ring.indexOf(at)
  let route = null
  if (ri < 0) {
    // 屋根の上・木箱の前など: 決めておいた降り口へ、無ければ通りへ
    const p = path(at, th.exit != null ? th.exit : nearestNode(th.x, 0, th.z, n => n.tag === 'ring')); route = p ? p.edges : [N[at].e[0]]
    th.exit = null
  } else if (S.t >= th.nextFork && !th.fork) {
    // 次の分かれ目（木箱の段の前）を、進む向きの先3つまでで探す
    let k = ri; for (let j = 1; j <= 4 && !route; j++) { k = (k + th.dir + 16) % 16; const fk = forks.find(f => f.ring === ring[k]); if (fk) { th.fork = fk; th.intent = R() < 0.5 ? 'roof' : 'ring'; th.nextFork = S.t + TUNE.forkEvery * (0.8 + R() * 0.5); route = ringRoute(at, th.dir, j); S.events.push(['fork', +S.t.toFixed(2), th.intent]) } }
  }
  if (!route && th.fork && at === th.fork.ring) {
    const fk = th.fork
    if (th.intent === 'roof') {
      // 屋根を越えて、島の反対側の降り口へ
      let best = null, bd = -1; for (const n of N) if (n.tag === 'drop') { const d = Math.hypot(n.x - N[at].x, n.z - N[at].z); if (d > bd) { const p = path(fk.g, n.id); if (p && p.edges.some(e => e.type === 'climb' || e.type === 'kick')) { bd = d; best = n.id } } }
      const p0 = N[at].e.find(e => e.b === fk.g), p1 = path(fk.g, best)
      route = [p0, ...p1.edges]; th.exit = null
    } else route = ringRoute(at, th.dir, 4)
    th.fork = null
  }
  if (!route) route = ringRoute(ri >= 0 ? at : nearestNode(th.x, 0, th.z, n => n.tag === 'ring'), th.dir, 4)
  th.route = route; th.cnt++
  S.events.push(['plan', +S.t.toFixed(2), route.length, route.some(e => e.type === 'climb' || e.type === 'kick') ? 'roof' : 'ring'])
}
function thiefPick() { const th = S.th; if (!th.route || !th.route.length) thiefPlan(); return th.route.shift() }
// 引き返す: 止まって振り返り、反対へ（先回りした鹿のごほうび）
function thiefTurn(why) {
  const th = S.th
  th.dir = -th.dir; th.fork = null; th.route = null; th.v = TUNE.turnV; th.turnT = S.t; th.cuts++
  S.events.push(['cut', +S.t.toFixed(2), why]); if (!S.sim) { sfx('bonk', { vol: 0.25, rate: 0.7 }) }
}
function stepThief(dt) {
  const th = S.th, y = S.you
  if (th.st === 'climbOut') { th.climb += dt / 1.4; th.y = th.cy + Math.min(1, th.climb) * (th.top - th.cy); if (th.climb >= 1) { th.st = 'roof'; th.roofT = 0 } return }
  if (th.st === 'roof') { th.roofT += dt; return }
  if (S.caught) { th.v *= Math.exp(-dt * 3); return }
  const dist = Math.hypot(th.x - y.x, th.z - y.z, th.y - y.y)
  const onRoof = th.y > 1.5
  const tgt = TUNE.thV * (onRoof ? TUNE.roofV : TUNE.crowd) + (dist < 7 ? TUNE.panic + TUNE.early * Math.max(0, 1 - S.t / TUNE.earlyT) : 0) + TUNE.late * S.t / TUNE.time
  th.v += (tgt - th.v) * Math.min(1, dt * (S.t - th.turnT < 0.8 ? 0.6 : 3))
  if (!th.e) {
    // 交差点で: 行く先に鹿が先回りしていたら引き返す（屋根の上なら別の降り口へ）
    if (th.route && th.route.length) {
      const nb = N[th.route[0].b], me = Math.hypot(nb.x - y.x, nb.z - y.z), his = Math.hypot(nb.x - th.x, nb.z - th.z)
      const ahead = ((nb.x - th.x) * (y.x - th.x) + (nb.z - th.z) * (y.z - th.z)) / ((his || 1) * (Math.hypot(y.x - th.x, y.z - th.z) || 1))
      if (me < 8 && me < his - 1 && ahead > 0.5 && Math.abs(nb.y - y.y) < 3) {
        if (ring.includes(th.node)) thiefTurn('cross')
        else if (th.route.some(e => e.type === 'drop')) { th.exit = N.filter(n => n.tag === 'drop').sort((a, b) => Math.hypot(b.x - y.x, b.z - y.z) - Math.hypot(a.x - y.x, a.z - y.z))[0].id; th.route = null; th.turnT = S.t; th.cuts++; th.v = TUNE.turnV; S.events.push(['cut', +S.t.toFixed(2), 'roof']) }
      }
    }
    th.e = thiefPick(); th.f = 0
  }
  // 門の前に鹿が立ちふさがっていたら引き返す
  if (th.e.gate && S.t - th.turnT > 1.5) { const g = th.e.gate, gx = (g.x0 + g.x1) / 2, gz = (g.z0 + g.z1) / 2; if (Math.hypot(gx - y.x, gz - y.z) < 3.5 && Math.hypot(gx - th.x, gz - th.z) > 1.8 && (gx - th.x) * (N[th.e.b].x - N[th.e.a].x) + (gz - th.z) * (N[th.e.b].z - N[th.e.a].z) > 0) { const back = N[th.e.b].e.find(x => x.b === th.e.a); if (back) { th.e = back; th.f = 1 - th.f; thiefTurn('gate') } } }
  const e = th.e, a = N[e.a], b = N[e.b], len = Math.max(0.5, Math.hypot(b.x - a.x, b.z - a.z) + (e.type === 'climb' ? 2 : 0))
  th.f += th.v * (e.type === 'climb' || e.type === 'kick' ? 1.4 : 1) * dt / len
  const f = Math.min(1, th.f)
  th.x = a.x + (b.x - a.x) * f; th.z = a.z + (b.z - a.z) * f
  if (e.type === 'jump' || e.type === 'wallrun' || e.type === 'bar') th.y = a.y + (b.y - a.y) * f + Math.sin(Math.PI * f) * 1.6
  else if (e.type === 'drop') th.y = f < 0.35 ? a.y + Math.sin(f / 0.35 * Math.PI / 2) * 0.6 : Math.max(b.y, a.y + 0.6 - (f - 0.35) / 0.65 * (a.y + 0.6 - b.y) * ((f - 0.35) / 0.65))
  else if (e.type === 'climb' || e.type === 'kick') th.y = a.y + (b.y - a.y) * Math.min(1, Math.max(0, (f - 0.25) / 0.5))
  else th.y = a.y + (b.y - a.y) * f
  th.air = e.type === 'jump' || e.type === 'wallrun' || e.type === 'bar' || (e.type === 'drop' && f > 0.2 && f < 0.95) ? 1 : (e.type === 'climb' || e.type === 'kick') && f > 0.25 && f < 0.75 ? 2 : 0
  if (e.gate) { const gx = (e.gate.x0 + e.gate.x1) / 2, gz = (e.gate.z0 + e.gate.z1) / 2, dg = Math.hypot(th.x - gx, th.z - gz); if (dg < 1.6) { th.y = Math.max(th.y, 2.6 * Math.cos(dg / 1.6 * Math.PI / 2)); th.air = 1 } }
  th.yaw = Math.atan2(b.x - a.x, b.z - a.z)
  // 予兆: 分かれ目の14m手前から、屋根へ行くなら木箱の方へ体を向けて振り向く・かけらが木箱側へ寄る
  th.tele = null; th.look *= Math.exp(-dt * 3)
  if (th.fork && ring.includes(e.b)) { const fr = N[th.fork.ring], dfk = Math.hypot(fr.x - th.x, fr.z - th.z); if (dfk < TUNE.teleD) { th.tele = th.intent; if (!th.fork.sent) { th.fork.sent = 1; S.events.push(['tele', +S.t.toFixed(2), th.intent, +S.gap.toFixed(1)]) } const gn = N[th.fork.g], side = Math.sign((gn.x - th.x) * Math.cos(th.yaw) - (gn.z - th.z) * Math.sin(th.yaw)) || 1; if (th.intent === 'roof') { th.yaw += -side * 0.35 * (1 - dfk / TUNE.teleD); th.look = -side * 0.9 } else th.look = 0 } }
  if (f >= 1) { if (e.type === 'drop') th.landT = S.t; th.back = N[e.b].e.find(x => x.b === e.a); th.node = e.b; th.e = null }
  // かけら: 通りでは多く、屋根の上では少し。予兆の間は行く側へ寄る
  th.dropT -= dt
  if (th.dropT <= 0) {
    th.dropT = (th.y > 1.5 ? TUNE.dropRoof : TUNE.dropT) * (0.7 + S.R() * 0.6)
    let ox = (S.R() - 0.5) * 0.5, oz = (S.R() - 0.5) * 0.5
    if (th.tele === 'roof') { const gn = N[th.fork.g]; const l = Math.hypot(gn.x - th.x, gn.z - th.z) || 1; ox += (gn.x - th.x) / l * 1.2; oz += (gn.z - th.z) / l * 1.2 }
    S.bits.push({ x: th.x + ox, y: th.y, z: th.z + oz, r: S.R() * 6, t: S.t })
  }
  if (S.bits.length > 260) S.bits.splice(0, 40)
}

// ---- かけら・取り返した時の散らばり・土ぼこり ----
const BITS = 260
const bitIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12), new THREE.MeshBasicMaterial({ color: 0xffd98a }), BITS); bitIM.count = 0; bitIM.frustumCulled = false; scene.add(bitIM)
const bitRim = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 12), new THREE.MeshBasicMaterial({ color: 0x5a3a12 }), BITS); bitRim.count = 0; bitRim.frustumCulled = false; scene.add(bitRim)
const CRUMBS = 40
const crumbIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 12), lam(0xcfa45c), CRUMBS); crumbIM.count = 0; crumbIM.frustumCulled = false; scene.add(crumbIM)
const dust = []
const dustGeo = new THREE.SphereGeometry(0.12, 6, 4), dustMat = new THREE.MeshBasicMaterial({ color: 0xcbb89a, transparent: true, opacity: 0.6, depthWrite: false })
function puff(x, y, z, n = 6) { if (!S || S.sim) return; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(dustGeo, dustMat.clone()); m.position.set(x + (Math.random() - 0.5) * 0.6, y + 0.1, z + (Math.random() - 0.5) * 0.6); scene.add(m); dust.push({ m, vx: (Math.random() - 0.5) * 2, vy: 0.6 + Math.random(), vz: (Math.random() - 0.5) * 2, t: 0 }) } }
function scatter() {
  if (S.sim) return
  const th = S.th
  for (let i = 0; i < CRUMBS; i++) S.crumbs.push({ x: th.x, y: th.y + 1.2, z: th.z, gy: th.y, vx: (Math.random() - 0.5) * 7, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 7, r: Math.random() * 6, vr: (Math.random() - 0.5) * 20 })
  for (let i = 0; i < 22; i++) { const a = Math.random() * Math.PI * 2, d = 9 + Math.random() * 9, tx = th.x + (Math.random() - 0.5) * 4, tz = th.z + (Math.random() - 0.5) * 4; S.swarm.push(herd.add({ x: tx + Math.cos(a) * d, z: tz + Math.sin(a) * d, y: th.y, yaw: 0, pose: 'run0', s: 1.0 + Math.random() * 0.3, tint: 0.88 + Math.random() * 0.2, tx, tz, delay: 0.2 + Math.random() * 1.0, ph: Math.random() * 8 })) }
}

// ---- 開始・入力 ----
function start(seed, opt = {}) {
  seed = seed ?? (Date.now() & 0xffffff)
  if (S && S.swarm) for (const d of S.swarm) { const k = herd.deer.indexOf(d); if (k >= 0) herd.deer.splice(k, 1) }
  crumbIM.count = 0
  S = { R: rng(seed), seed, t: 0, sim: !!opt.sim, preview: !!opt.preview, over: false, you: newPlayer(), th: newThief(), bits: [], crumbs: [], swarm: [], events: [], caught: false, catchT: 0, endAt: 0, minGap: 99, gap: 30, inp: { x: 0, z: 0 }, botIn: { x: 0, z: 0 }, photo: null, snapAt: -1, camYaw: 0, camPitch: 0.42, camIdle: 9 }
  S.camYaw = Math.atan2(S.you.x - S.th.x, S.you.z - S.th.z); S.you.yaw = S.camYaw + Math.PI
  if (S.preview) { S.you.x = MID + 0.5; S.you.z = 3; S.you.y = 0; S.th.x = MID - 0.7; S.th.z = 5.6; S.th.yaw = 0; return }
  if (!S.sim) {
    Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.16); Snd.loop('city', '../snd/e_city.mp3', 0.1); Snd.loop('wind', '../snd/wind.mp3', 0.0001)
    show('none'); for (const id of ['#bar', '#pad', '#ctl', '#clock']) $(id).hidden = false; $('#topbtn').hidden = true
    hint(T('hint'))
  }
}
function hint(txt) { const h = $('#hint'); if (hint.last === txt) return; hint.last = txt; if (!txt) { h.hidden = true; return } $('#htx').textContent = txt; h.hidden = false }
function jump() { if (!S || S.over || S.preview) return; S.you.jumpBuf = 0.15; S.events.push(['in', +S.t.toFixed(2), 'jump']) }
function tackleBtn() {
  if (!S || S.over || S.preview || S.caught) return
  const y = S.you; S.events.push(['in', +S.t.toFixed(2), 'tackle'])
  if (canPounce()) { pounce(); return }
  if (y.cd > 0 || y.scr) { y.tapQ = S.t; return }
  y.cd = 0.8; y.dash = 0.3; S.events.push(['dash', +S.t.toFixed(2)]); sfx('leap', { vol: 0.6, rate: 0.85 })
}
function canPounce() { const th = S.th, y = S.you; return !S.caught && th.st === 'run' && Math.hypot(th.x - y.x, th.z - y.z) < reachNow() && Math.abs(th.y - y.y) < 1.6 }
// 届く距離: 泥棒が足を止めた時・引き返した直後・飛び降りた直後に広がる（距離のバーの金色で見える）
function reachNow() { const th = S.th; let r = 1.6; if (th.air === 2) r += 1.4; if (th.v < 6) r += 2.0; if (S.t - th.turnT < 1.6) r += 1.0; if (S.t - th.landT < 0.9) r += 1.2; return Math.min(4.4, r) }
function pounce() {
  const y = S.you; S.caught = true; S.catchT = S.t; y.st = 'catch'; y.stT = 99; y.scr = null
  S.events.push(['catch', +S.t.toFixed(2)]); S.endAt = S.t + (S.sim ? 0.1 : 5)
  if (!S.sim) { sfx('leap', { vol: 0.8 }); setTimeout(() => { if (S && S.caught) { sfx('paper', { vol: 0.9 }); Snd.play('win', { vol: 0.8, jitter: 0 }) } }, 380); S.snapAt = S.t + 1.6 }
  scatter()
}
// 左下のスティック・右のドラッグでカメラ・右下のボタン（指は何本でも同時に）
const pad = $('#pad'), touches = new Map()
const stickEl = $('#stick'), knobEl = $('#knob')
pad.addEventListener('pointerdown', e => {
  if (!S || S.over || S.preview) return; e.preventDefault()
  const left = e.clientX < innerWidth * 0.5
  touches.set(e.pointerId, { kind: left ? 'stick' : 'cam', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY })
  try { pad.setPointerCapture(e.pointerId) } catch (er) {}
  if (left) { stickEl.hidden = false; stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px'; knobEl.style.transform = 'translate(-50%,-50%)' }
})
pad.addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId); if (!t || !S) return
  if (t.kind === 'stick') { const R = Math.min(70, innerWidth * 0.16); let dx = e.clientX - t.x0, dy = e.clientY - t.y0; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l } t.sx = dx / R; t.sy = dy / R; knobEl.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))` }
  else { S.camYaw -= (e.clientX - t.x) * 0.0075; S.camPitch = clamp(S.camPitch + (e.clientY - t.y) * 0.005, -0.15, 0.95); S.camIdle = 0 }
  t.x = e.clientX; t.y = e.clientY
})
function upP(e) { const t = touches.get(e.pointerId); if (!t) return; touches.delete(e.pointerId); if (t.kind === 'stick') stickEl.hidden = true }
addEventListener('pointerup', upP, true); addEventListener('pointercancel', upP, true)
for (const [id, f] of [['#bjump', jump], ['#btack', tackleBtn]]) { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f(); el.classList.add('down') }); el.addEventListener('pointerup', () => el.classList.remove('down')); el.addEventListener('pointerleave', () => el.classList.remove('down')) }
const keys = new Set()
let mouseDrag = null
addEventListener('keydown', e => { if (!S || S.preview) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'e', 'k', 'q'].includes(k)) e.preventDefault(); if (e.repeat) return; keys.add(k); if (k === ' ') jump(); if (k === 'e' || k === 'k') tackleBtn() })
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()))
// 画面を離れたら、押しっぱなしのキーとスティックを全部離す
function releaseAll() { keys.clear(); touches.clear(); stickEl.hidden = true; mouseDrag = null; if (S) { S.inp.x = 0; S.inp.z = 0 } }
addEventListener('blur', releaseAll); document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') releaseAll() })
$('#cv').addEventListener('mousedown', e => { mouseDrag = { x: e.clientX, y: e.clientY } })
addEventListener('mousemove', e => { if (!mouseDrag || !S) return; S.camYaw -= (e.clientX - mouseDrag.x) * 0.006; S.camPitch = clamp(S.camPitch + (e.clientY - mouseDrag.y) * 0.004, -0.15, 0.95); mouseDrag.x = e.clientX; mouseDrag.y = e.clientY; S.camIdle = 0 })
addEventListener('mouseup', () => { mouseDrag = null })
function readInput() {
  // スティック（画面の上＝カメラの向こう）
  let ix = 0, iz = 0
  for (const t of touches.values()) if (t.kind === 'stick' && t.sx != null) { ix = t.sx; iz = -t.sy }
  if (keys.has('w') || keys.has('arrowup')) iz += 1; if (keys.has('s') || keys.has('arrowdown')) iz -= 1; if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1
  const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l }
  // 世界の向き: カメラは鹿の後ろ（camYaw の方向）にいる
  const fx = -Math.sin(S.camYaw), fz = -Math.cos(S.camYaw), rx = -fz, rz = fx
  S.inp.x = fx * iz + rx * ix; S.inp.z = fz * iz + rz * ix
}

// ---- 進める ----
function update(dt) {
  if (!S || S.over || S.preview) return
  S.t += dt
  if (!S.sim && !S.bot) readInput()
  if (S.bot) S.bot(dt)
  const y = S.you
  if (y.tapQ && S.t - y.tapQ < 0.8 && y.cd <= 0 && !y.scr) { y.tapQ = 0; tackleBtn() }
  { const ox = y.x, oz = y.z; stepPlayer(dt); const d = Math.hypot(y.x - ox, y.z - oz); if (y.y > 2.2) y.roofM = (y.roofM || 0) + d; else y.streetM = (y.streetM || 0) + d }
  stepThief(dt)
  // かけらを拾う
  for (const b of S.bits) { if (b.taken) continue; if (Math.abs(b.x - y.x) < 0.7 && Math.abs(b.z - y.z) < 0.7 && Math.abs(b.y - y.y) < 1.4) { b.taken = 1; y.picks++; y.boost = Math.min(TUNE.maxB, y.boost + TUNE.bit); y.lean = 1; y.flash = 1; y.streak = S.t - y.lastPick < 1.3 ? y.streak + 1 : 1; y.lastPick = S.t; if (y.streak >= 5) { S.xray = S.t + 3; y.streak = 0; S.events.push(['xray', +S.t.toFixed(2)]) } sfx('crunch', { vol: 0.3, rate: 1.2 + 0.09 * Math.min(10, y.streak), jitter: 0.02 }) } }
  S.gap = Math.hypot(S.th.x - y.x, S.th.z - y.z)
  if (!S.caught && S.th.st === 'run') S.minGap = Math.min(S.minGap, S.gap)
  // 時間切れ: 泥棒は屋根へ登って1枚かじる
  if (!S.caught && S.t >= TUNE.time && S.th.st === 'run') { { const th = S.th; let bb = null, bd = 1e9; for (const b of B) { if (b.k !== 'house') continue; const cx = clamp(th.x, b.x0, b.x1), cz = clamp(th.z, b.z0, b.z1), d = Math.hypot(cx - th.x, cz - th.z); if (d < bd) { bd = d; bb = b } } if (bb && bd < 6) { th.x = clamp(th.x, bb.x0 + 0.3, bb.x1 - 0.3); th.z = clamp(th.z, bb.z0 + 0.3, bb.z1 - 0.3); th.cy = 0; th.top = bb.y1 } else { th.cy = th.y; th.top = th.y + 3 } } S.th.st = 'climbOut'; S.th.climb = 0; S.events.push(['roof', +S.t.toFixed(2)]); S.endAt = S.t + (S.sim ? 0.1 : 4.6); if (!S.sim) { S.snapAt = S.t + 2.4; setTimeout(() => { if (S && !S.caught) { sfx('crunch', { vol: 0.9 }); Snd.play('lose', { vol: 0.7, jitter: 0 }) } }, 1800) } }
  if (S.endAt && S.t >= S.endAt) end()
}
function end() {
  if (S.over) return; S.over = true
  const y = S.you, tr = Object.values(y.tricks).reduce((a, b) => a + b, 0)
  const roofM = Math.round(y.roofM || 0), streetM = Math.round(y.streetM || 0), route = roofM > streetM * 0.5 ? 'roof' : 'street'
  const r = { roofM, streetM, cuts: S.th.cuts, route, caught: S.caught, time: S.caught ? +S.catchT.toFixed(1) : null, minGap: +S.minGap.toFixed(1), tricks: tr, kinds: { ...y.tricks }, picks: y.picks, falls: y.falls, t: +S.t.toFixed(1) }
  r.score = r.caught ? 3000 - r.time * 10 + tr : Math.round(1000 - r.minGap * 15 + tr * 3 + r.picks)
  r.rank = r.caught ? (r.time < 90 ? 5 : 4) : r.minGap > 25 ? 0 : r.minGap > 12 ? 1 : r.minGap > 6 ? 2 : 3
  S.result = r; window.__ndFResult = r
  if (!S.sim && r.caught) { try { const k = 'ndF_best_' + route, b0 = +localStorage.getItem(k) || 0; r.best = b0 && b0 < r.time ? b0 : r.time; r.newBest = !b0 || r.time < b0; if (r.newBest) localStorage.setItem(k, r.time) } catch (e) {} }
  if (S.sim) return
  if (!S.photo) { try { stage.render(); S.photo = renderer.domElement.toDataURL('image/jpeg', 0.82) } catch (e) {} }
  for (const id of ['#bar', '#pad', '#ctl', '#clock', '#hint', '#thmark', '#stick']) $(id).hidden = true
  touches.clear()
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
  const ic = { roof: '<svg viewBox="0 0 20 20"><path d="M1 11 10 3l9 8" stroke="#fff8e6" stroke-width="2.4" fill="none"/><path d="M4 11h12v7H4z" fill="#fff8e6" opacity=".5"/></svg>', street: '<svg viewBox="0 0 20 20"><path d="M6 19 8 1M14 19 12 1" stroke="#fff8e6" stroke-width="2.4"/><path d="M10 4v2M10 9v2M10 14v2" stroke="#fff8e6" stroke-width="2"/></svg>', cut: '<svg viewBox="0 0 20 20"><path d="M15 5a6 6 0 1 0 1 7" stroke="#fff8e6" stroke-width="2.4" fill="none"/><path d="M15 1v5h-5" stroke="#fff8e6" stroke-width="2.4" fill="none"/></svg>' }
  $('#rstat').innerHTML = `<span>${ic.roof}${r.roofM}m</span><span>${ic.street}${r.streetM}m</span><span>${ic.cut}${r.cuts}</span>` + (r.best ? `<span class="best">${r.route === 'roof' ? ic.roof : ic.street}${Math.floor(r.best / 60)}:${String(Math.round(r.best % 60)).padStart(2, '0')}${r.newBest ? '＊' : ''}</span>` : '')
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
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _d = new THREE.Vector3()
deer.root.rotation.order = 'YXZ'
const sun = scene.children.find(o => o.isDirectionalLight)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.002; scene.add(sun.target)
for (const r of [deer, thief]) r.root.traverse(o => { if (o.isMesh) o.castShadow = true })
function render() {
  const now = performance.now(), rdt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now
  if (S) {
    const y = S.you, th = S.th, hs = S.preview ? 9 : Math.hypot(y.vx, y.vz)
    // 鹿
    deer.root.position.set(y.x, y.y, y.z)
    let roll = 0, pitch = 0.16 * y.lean
    const st = y.st
    if (st === 'vault') play(deer, 'a', 'vault', 0.06, 1.5)
    else if (st === 'climb') play(deer, 'a', 'climb', 0.06, 1.6)
    else if (st === 'wall') { play(deer, 'a', 'run', 0.08, 1.4); roll = (y.wall ? -(y.wall.n.x * Math.cos(y.yaw) - y.wall.n.z * Math.sin(y.yaw)) : 0) * 0.45 }
    else if (st === 'roll') play(deer, 'a', 'roll', 0.05, 1.5)
    else if (st === 'hang') play(deer, 'a', 'hang', 0.08, 1)
    else if (st === 'land') play(deer, 'a', 'hit', 0.06, 1.3)
    else if (st === 'catch') play(deer, 'a', S.t - S.catchT > 1.6 ? 'dance' : S.t - S.catchT > 0.6 ? 'yes' : 'jump', 0.2, 1)
    else if (S.th.st === 'roof' && hs < 1) play(deer, 'a', 'idle', 0.3, 1)
    else if (!y.ground && !S.preview) play(deer, 'a', 'jump', 0.12, 1)
    else if (hs > 5.5) play(deer, 'a', 'run', 0.15, clamp(0.55 + (hs - 7) * 0.13, 0.6, 1.9))
    else if (hs > 2.2) play(deer, 'a', 'jog', 0.15, clamp(hs / 4.5, 0.6, 1.4))
    else if (hs > 0.4) play(deer, 'a', 'walk', 0.15, clamp(hs / 1.6, 0.6, 1.6))
    else play(deer, 'a', 'idle', 0.25, 1)
    if (y.dash > 0) pitch = 0.5
    deer.root.rotation.set(pitch, S.preview ? 0.12 : y.yaw, roll)
    deer.mixer.update(rdt)
    const a = deer.acts.run
    if (deer.cur.a === 'run' && !S.preview) { const ph = (a.time / a.getClip().duration) * 2 % 1; if (ph < stepPh) { sfx('hoof', { vol: 0.35 + clamp((hs - 8) / 10, 0, 0.3), rate: 0.95 + Math.random() * 0.15 }); if (y.boost > 1.6) puff(y.x, y.y, y.z, 2) } stepPh = ph }
    // 泥棒
    thief.root.position.set(th.x, th.y, th.z)
    if (th.st === 'climbOut') play(thief, 'a', 'climb', 0.15, 1.1)
    else if (th.st === 'roof') play(thief, 'a', th.roofT > 0.6 ? 'eat' : 'idle', 0.25, 1)
    else if (S.caught) play(thief, 'a', S.t - S.catchT < 1.3 ? 'knock' : 'no', 0.2, 1)
    else if (th.air === 2) play(thief, 'a', 'climb', 0.08, 1.6)
    else if (th.air) play(thief, 'a', 'jump', 0.08, 1)
    else play(thief, 'a', 'runL', 0.12, clamp(th.v / 8.5, 0.3, 1.6))
    const upper = !S.caught && th.st === 'run' && !th.air ? 'carryU' : null
    if (upper !== thief.cur.u) { if (thief.cur.u) thief.acts[thief.cur.u].fadeOut(0.12); if (upper) { const u = thief.acts[upper]; u.reset().fadeIn(0.12).play(); u.timeScale = 1.4 } thief.cur.u = upper }
    const faceBack = th.st === 'roof' || S.caught
    const tyaw = faceBack ? Math.atan2(y.x - th.x, y.z - th.z) : th.yaw
    let dyaw = ((tyaw - (thief.root.rotation.y || 0) + Math.PI * 3) % (Math.PI * 2)) - Math.PI
    thief.root.rotation.set(0, (thief.root.rotation.y || 0) + dyaw * Math.min(1, rdt * 8), 0)
    thief.mixer.update(rdt)
    thief.bundle.visible = !S.caught
    const xr = S.xray && S.t < S.xray; if (xr !== thief.xr) { thief.xr = xr; thief.obj.traverse(o => { if (o.isMesh) { o.material.depthTest = !xr; o.renderOrder = xr ? 9 : 0 } }) }
    thief.one.visible = th.st === 'roof' && th.roofT > 0.6
    for (const p of props) if (p.obj) { p.obj.position.set(p.x + (p.ox || 0), 0, p.z + (p.oz || 0)); const near = !S.preview && Math.hypot(p.x - camera.position.x, p.z - camera.position.z) < 32; p.obj.visible = near; if (near) p.mixer.update(rdt) }
    // 道の鹿の群れは近いと首を上げてこちらを見る
    for (const p of props) if (p.deer) { const near = Math.hypot(p.x - y.x, p.z - y.z) < 7; p.deer.forEach((d, k) => { if (d.by == null) { d.by = d.yaw; d.bp = d.pose } d.pose = near ? 'idle' : d.bp; d.yaw = near ? Math.atan2(y.x - d.x, y.z - d.z) : d.by }) }
    // かけら
    let n = 0
    for (const b of S.bits) { if (b.taken || n >= BITS) continue; _e.set(0, b.r + now / 600, 0.9); _q.setFromEuler(_e); _p.set(b.x, b.y + 0.3, b.z); _m4.compose(_p, _q, _one); bitIM.setMatrixAt(n, _m4); _p.y -= 0.02; _m4.compose(_p, _q, _one); bitRim.setMatrixAt(n, _m4); n++ }
    bitIM.count = n; bitRim.count = n; bitIM.instanceMatrix.needsUpdate = true; bitRim.instanceMatrix.needsUpdate = true
    if (S.crumbs.length) {
      let k = 0
      for (const c of S.crumbs) { if (c.y > c.gy + 0.01 || c.vy > 0) { c.vy -= 9 * rdt; c.x += c.vx * rdt; c.y = Math.max(c.gy + 0.01, c.y + c.vy * rdt); c.z += c.vz * rdt; c.r += c.vr * rdt; if (c.y <= c.gy + 0.01) { c.vy = 0; c.vx *= 0.3; c.vz *= 0.3; c.vr = 0 } } _e.set(c.r, c.r * 0.5, 0); _q.setFromEuler(_e); _p.set(c.x, c.y, c.z); _m4.compose(_p, _q, _one); crumbIM.setMatrixAt(k++, _m4) }
      crumbIM.count = k; crumbIM.instanceMatrix.needsUpdate = true
      for (const d of S.swarm) { if ((d.delay -= rdt) > 0) continue; const dx = d.tx - d.x, dz = d.tz - d.z, dist = Math.hypot(dx, dz); if (dist > 0.6) { const st2 = Math.min(dist, 9 * rdt); d.x += dx / dist * st2; d.z += dz / dist * st2; d.yaw = Math.atan2(dx, dz); d.ph += rdt * 10; d.pose = 'run' + (Math.floor(d.ph) % 8) } else d.pose = 'eat' + (3 + Math.floor((S.t + d.ph) * 4) % 2) }
    }
    for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.t += rdt; d.m.position.x += d.vx * rdt; d.m.position.y += d.vy * rdt; d.m.position.z += d.vz * rdt; d.m.material.opacity = 0.6 * (1 - d.t / 0.7); d.m.scale.setScalar(1 + d.t * 3); if (d.t > 0.7) { scene.remove(d.m); dust.splice(i, 1) } }
    // カメラ: 鹿の後ろの少し上。止まると走る向きの後ろへ戻る。壁があれば縮める
    S.camIdle += rdt
    if (!S.preview && !S.caught && S.camIdle > 1.5) {
      const tg = S.gap < 28 && Math.abs(th.y - y.y) < 6 ? Math.atan2(y.x - th.x, y.z - th.z) : hs > 3 ? y.yaw + Math.PI : null
      if (tg != null) { let d = (tg - S.camYaw + Math.PI * 3) % (Math.PI * 2) - Math.PI; S.camYaw += d * Math.min(1, rdt * (S.gap < 28 ? 1.4 : 1.6)) }
    }

    const k = clamp((hs - 7) / 5, 0, 1)
    S.shake = Math.max(0, (S.shake || 0) - rdt * 1.5)
    const tgt = _v.set(y.x, y.y + 1.6, y.z), dist0 = 5.8 + 0.8 * k
    // 狭い所では、壁で縮める代わりにカメラを上へ逃がして見下ろす（自分の体が画面の下半分に入る）
    const ray = p => { _d.set(Math.sin(S.camYaw) * Math.cos(p), Math.sin(p), Math.cos(S.camYaw) * Math.cos(p)); return Math.min(dist0, rayBox(tgt, _d, dist0 + 0.3) - 0.3) }
    let want = S.camPitch
    if (ray(want) < dist0 * 0.85) for (const p of [0.8, 1.0, 1.15, 1.3]) { if (p <= want) continue; want = p; if (ray(p) >= dist0 * 0.85) break }
    S.camPE = (S.camPE ?? want) + (want - (S.camPE ?? want)) * Math.min(1, rdt * (want > (S.camPE ?? want) ? 12 : 2))
    const cp = S.camPE, dist = Math.max(0.8, ray(cp)), up = clamp((cp - S.camPitch) / 1.0, 0, 1)
    let cx = tgt.x + _d.x * dist, cy = tgt.y + _d.y * dist, cz = tgt.z + _d.z * dist, lx = tgt.x - Math.sin(S.camYaw) * 0.6 * up, ly = tgt.y + 0.2 + 0.2 * up, lz = tgt.z - Math.cos(S.camYaw) * 0.6 * up
    // 壁蹴りの路地の中: カメラを路地の真ん中の上に置いて見下ろす（壁の頭で画面がふさがらない）
    const ch = stacks.find(q2 => q2.kick)
    if (ch && Math.abs(y.x - ch.wx) < 1.1 && (y.z - ch.wz) * Math.sign(ch.z - ch.wz) > -0.2 && (y.z - ch.wz) * Math.sign(ch.z - ch.wz) < 3.4 && y.y < 5.4) { const sz2 = Math.sign(ch.z - ch.wz); S.chimK = Math.min(1, (S.chimK || 0) + rdt * 4); const k2 = S.chimK; cx += (ch.wx - cx) * k2; cz += (ch.wz + sz2 * 4.2 - cz) * k2; cy += (y.y + 6.2 - cy) * k2; lx += (ch.wx - lx) * k2; lz += (ch.wz - sz2 * 1.2 - lz) * k2; ly += (y.y + 1.8 - ly) * k2 } else S.chimK = Math.max(0, (S.chimK || 0) - rdt * 3)
    const sh = (S.shake || 0) * 0.2; cx += (Math.random() - 0.5) * sh; cy += (Math.random() - 0.5) * sh
    if (S.preview) { cx = MID - 0.2; cy = 1.0; cz = 14.5; lx = MID - 0.1; ly = 1.75; lz = 4 }
    const endCam = S.caught ? Math.min(1, (S.t - S.catchT) / 1.2) : th.st === 'roof' || th.st === 'climbOut' ? 1 : 0
    if (endCam > 0) {
      const ang = Math.atan2(y.x - th.x, y.z - th.z) + 1.1, ex = th.x + Math.sin(ang) * 4.5, ez = th.z + Math.cos(ang) * 4.5
      cx += (ex - cx) * endCam; cy += (th.y + (S.caught ? 2 : 0.9) - cy) * endCam; cz += (ez - cz) * endCam
      lx += (th.x - lx) * endCam; ly += (th.y + (S.caught ? 0.8 : 1.5) - ly) * endCam; lz += (th.z - lz) * endCam
    }
    if (window.__ndF && window.__ndF.cam) { const c = window.__ndF.cam(y, th); cx = c[0]; cy = c[1]; cz = c[2]; lx = c[3]; ly = c[4]; lz = c[5] }
    camera.position.set(cx, cy, cz); camera.lookAt(lx, ly, lz)
    sun.position.set(y.x - 12, y.y + 20, y.z + 10); sun.target.position.set(y.x, y.y, y.z)
    const fov = S.preview ? 42 : 64 + 14 * k
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix() }
    Snd.ctx && Snd.loops.wind && Snd.loops.wind.g && Snd.loops.wind.g.gain.setTargetAtTime(S.preview || S.over ? 0.0001 : 0.04 + 0.35 * k, Snd.ctx.currentTime, 0.2)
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
  const cx = W / 2, cy = H * 0.45, D = Math.hypot(W, H) * 0.6, kk = Math.min(1.4, k)
  fxg.strokeStyle = `rgba(255,250,235,${0.18 + 0.4 * Math.min(1, kk)})`; fxg.lineCap = 'round'
  const nOn = Math.round(streaks.length * Math.min(1, 0.3 + 0.5 * kk))
  for (let i = 0; i < nOn; i++) { const s = streaks[i]; s.r += dt * s.sp * (0.8 + 2.4 * kk); if (s.r > 1) { s.r = 0.3 + Math.random() * 0.2; s.a = Math.random() * Math.PI * 2 } const r0 = D * s.r, r1 = r0 + D * (0.05 + 0.12 * kk) * s.r; fxg.lineWidth = 1 + 2 * s.r; fxg.beginPath(); fxg.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0 * 0.8); fxg.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1 * 0.8); fxg.stroke() }
}
const BAR_M = 40
function drawUI() {
  const g = S.gap, y = S.you
  const bw = $('#btrack').clientWidth, f = clamp(1 - g / BAR_M, 0, 1)
  $('#bme').style.left = (f * bw) + 'px'; $('#bnum').style.left = (f * bw) + 'px'; $('#bnum').textContent = g < 10 ? g.toFixed(1) + 'm' : Math.round(g) + 'm'
  const inReach = canPounce()
  $('#bar').classList.toggle('reach', inReach); $('#btack').classList.toggle('reach', inReach)
  $('#breach').style.width = (reachNow() / BAR_M * 100) + '%'
  y.flash = Math.max(0, (y.flash || 0) - 1 / 20)
  const pips = $('#meter').children, lit = Math.round(y.boost / TUNE.maxB * pips.length + 0.3)
  for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < lit)
  $('#meter').classList.toggle('flash', y.flash > 0.3)
  const left = Math.max(0, TUNE.time - S.t), ct = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`
  if ($('#clock').textContent !== ct) $('#clock').textContent = ct
  $('#clock').classList.toggle('low', left < 20)
  const mk = $('#thmark'), mp = project(camera, stage.cv, S.th.x, S.th.y + 2.2, S.th.z)
  _v.set(S.th.x, S.th.y + 2.2, S.th.z).project(camera)
  const onScr = _v.z < 1 && mp.y > 110 && mp.y < innerHeight - 40 && mp.x > 10 && mp.x < innerWidth - 10
  mk.hidden = !onScr || S.caught; if (onScr) { mk.style.left = mp.x + 'px'; mk.style.top = mp.y + 'px' }
  // 画面の外にいる時は、端に向きの矢印
  const ar = $('#tharrow')
  if (!onScr && !S.caught && S.th.st === 'run') { const ang = Math.atan2(S.th.x - camera.position.x, S.th.z - camera.position.z) - Math.atan2(-Math.sin(S.camYaw), -Math.cos(S.camYaw)); const a2 = -ang; const dy = S.th.y - S.you.y; ar.classList.toggle('up', dy > 1.5); ar.classList.toggle('down', dy < -1.5); ar.hidden = false; ar.style.transform = `translate(-50%,-50%) rotate(${a2}rad) translateY(-${Math.min(innerWidth, innerHeight) * 0.36}px)` } else ar.hidden = true
  hint(S.t < 5 ? T('hint') : '')
}

const dbg = loop(update, render)
$('#start').addEventListener('click', () => start())
$('#retry').addEventListener('click', () => { Snd.init(); start() })
start(5, { preview: true }); show('title'); hideLoad()

// ---- 人の速さの bot（検査用） ----
// 道筋の点をたどって泥棒の先回りをする。short: 屋根・木箱・路地越えも使う／alley: 地面だけ／idle: 何もしない
// 0.5秒ごとに道筋を決め直す（見てから決めるまで0.35秒）。曲がりは指の速さに限りがある
function makeBot(mode, seed) {
  const R = rng(seed * 7 + 3)
  let plan = null, k = 0, replanAt = 0, stuckT = 0, lastD = 1e9, jumpedFor = null
  const nov = mode === 'novice', kickM = mode === 'kick'
  const ground = e => N[e.b].tag !== 'roof' && N[e.a].tag !== 'roof' && e.type !== 'climb' && e.type !== 'kick'
  // short: 屋根の近道も使う（壁蹴り・竿・壁走りは避ける時もある）／kick: 壁蹴りと竿の道を好んで使う／novice: 初めての人（決めるのが遅い・屋根は半分くらい・跳ぶのが遅れる）
  let allow = mode === 'short' || kickM || mode === 'read' || mode === 'guess' ? null : mode === 'alley' || mode === 'chase' ? ground : null
  return dt => {
    const y = S.you, th = S.th
    S.botIn.x = 0; S.botIn.z = 0
    if (mode === 'idle' || S.caught) return
    if (canPounce() && R() < dt * (nov ? 1.4 : 4)) { tackleBtn(); return }
    // 近くて同じ高さなら、まっすぐ追う
    const direct = S.gap < 7 && Math.abs(th.y - y.y) < 1.0
    if (S.t >= replanAt) {
      replanAt = S.t + (nov ? 2.4 : 1.0)
      if (nov) allow = R() < 0.65 ? ground : null
      // 泥棒が向かっている点（読み: 体の向いている先）へ、近道があれば先回り
      const tn = th.e ? th.e.b : th.node
      // 泥棒の行き先（体の向きと道筋から読む）: これから通る点と、そこに着く時間
      const ahead = [[tn, th.e ? Math.hypot(N[tn].x - th.x, N[tn].z - th.z) / TUNE.thV : 0]]
      let t0 = ahead[0][1]; for (const e2 of (th.route || []).slice(0, 6)) { t0 += e2.d / TUNE.thV; ahead.push([e2.b, t0]) }
      // 読む型: 予兆（振り向き・体の向き・かけらの寄り）が見えたら、その先の出口へ先回り
      if ((mode === 'read' || mode === 'guess') && th.tele && th.fork) { const fr = th.fork.ring; let ex
        // 読まない型は、予兆を見ずに当てずっぽうで決める
        const it = mode === 'read' ? th.tele : (th.fork.guess = th.fork.guess || (R() < 0.5 ? 'roof' : 'ring'))
        // 屋根へ行くなら木箱の段の前、通りを行くなら分かれ目の先の点で待ち伏せる
        if (it === 'roof') ex = th.fork.g
        else ex = null
        if (ex != null) { const dd = Math.hypot(N[ex].x - th.x, N[ex].z - th.z); ahead.length = 0; ahead.push([ex, dd / TUNE.thV + 1]) } }
      // 追うだけの型: 泥棒の次の点だけ
      if (mode === 'chase') { ahead.length = 0; ahead.push([th.e ? th.e.a : th.node, 0]) }
      const cand = N.filter(n => (n.tag !== 'roof') && Math.abs(n.y - y.y) < 1.5).map(n => [n.id, Math.hypot(n.x - y.x, n.z - y.z)]).sort((p, q) => p[1] - q[1]).slice(0, 3)
      let best = null, bd = 1e9
      for (const [from, d0] of cand) for (const [goal, tth] of ahead) { const p2 = path(from, goal, allow); if (!p2) continue; const tme = (d0 + p2.d - (kickM || mode === 'short' || mode === 'read' || mode === 'guess' ? p2.edges.filter(x => x.type === 'kick' || x.type === 'bar').length * 30 : 0)) / (TUNE.run + 0.5); const sc = tme <= tth + 0.5 ? tme : tme + 100 + tth; if (sc < bd) { bd = sc; best = p2; best.from = from } }
      plan = best; k = 0; jumpedFor = null
    }
    let tx, tz, ty = y.y
    if (plan && plan.from != null && k === 0 && plan.edges.length) { const n0 = N[plan.from]; if (Math.hypot(n0.x - y.x, n0.z - y.z) > 1.2) { plan.pre = n0 } }
    if (direct || !plan || !plan.edges.length) { tx = th.x; tz = th.z }
    else if (plan.pre && Math.hypot(plan.pre.x - y.x, plan.pre.z - y.z) > 1.2 && Math.hypot(N[plan.edges[0].b].x - y.x, N[plan.edges[0].b].z - y.z) > Math.hypot(N[plan.edges[0].b].x - plan.pre.x, N[plan.edges[0].b].z - plan.pre.z)) { tx = plan.pre.x; tz = plan.pre.z }
    else {
      while (k < plan.edges.length) { const nb = N[plan.edges[k].b]; if (Math.hypot(nb.x - y.x, nb.z - y.z) < 1.2 && Math.abs(nb.y - y.y) < 1.3) k++; else break }
      if (k >= plan.edges.length) { tx = th.x; tz = th.z }
      else {
        const e = plan.edges[k], nb = N[e.b]; tx = nb.x; tz = nb.z; ty = nb.y
        if (e.type === 'wallrun' && e.kura != null && y.y > 2) { const na = N[e.a], sz = Math.sign(na.z), tpx = e.kura + Math.sign(na.x - e.kura || 1) * 0.85; if (Math.abs(y.x - tpx) > 0.35 && Math.sign(y.z) === sz) { tx = tpx; tz = sz * 6 } else { tx = tpx; tz = nb.z; if (y.ground && Math.abs(y.z) < WIDE + 0.9 && jumpedFor !== e) { jump(); jumpedFor = e } } }
        // 跳ぶ: 路地越えは縁の手前で、登りは壁の前で
        const dxy = Math.hypot(nb.x - y.x, nb.z - y.z)
        if (e.type === 'jump' && y.ground && jumpedFor !== e) { const r = roofs.find(o => o.b.y1 === N[e.a].y && y.x >= o.b.x0 - 0.3 && y.x <= o.b.x1 + 0.3 && y.z >= o.b.z0 - 0.3 && y.z <= o.b.z1 + 0.3); if (r) { const ex = Math.min(y.x - r.b.x0, r.b.x1 - y.x, y.z - r.b.z0, r.b.z1 - y.z); if (ex < 0.9 + R() * 0.3) { jump(); jumpedFor = e } } }
        if (e.type === 'climb' && y.ground && dxy < 4.2 && y.y > 1.5 && jumpedFor !== e) { jump(); jumpedFor = e }
        if (e.type === 'kick') { const st = stacks.find(q2 => q2.kick); tx = st.wx; if (y.ground && Math.abs(y.z - st.wz) < 1.3 && Math.abs(y.x - st.wx) < 0.8) jump(); else if (!y.ground && y.vy < 0.8 && y.y < N[e.b].y - 0.5) jump() }
        if (e.type === 'bar' && y.ground && jumpedFor !== e) { const r = roofs.find(o => Math.abs(o.b.y1 - y.y) < 0.15 && y.x >= o.b.x0 - 0.3 && y.x <= o.b.x1 + 0.3 && y.z >= o.b.z0 - 0.3 && y.z <= o.b.z1 + 0.3); if (r && Math.min(y.x - r.b.x0, r.b.x1 - y.x) < 0.9) { jump(); jumpedFor = e } }
        if (nov && y.jumpBuf > 0 && R() < 0.15) y.jumpBuf = 0
        if (ty > y.y + 3 && y.ground && dxy < 2.5) jump()
        if (e.gate && y.ground && jumpedFor !== e.gate) { const gx = clamp(y.x, e.gate.x0, e.gate.x1), gz = clamp(y.z, e.gate.z0, e.gate.z1); if (Math.hypot(gx - y.x, gz - y.z) < 1.6) { jump(); jumpedFor = e.gate } }
      }
    }
    // 詰まったら跳ぶ・決め直す
    const dnow = Math.hypot(tx - y.x, tz - y.z)
    stuckT = dnow > lastD - 0.02 ? stuckT + dt : 0; lastD = dnow
    if (stuckT > 0.8) { jump(); replanAt = 0; stuckT = 0 }
    const l = Math.max(1e-6, Math.hypot(tx - y.x, tz - y.z)), noise = (R() - 0.5) * 0.15
    S.botIn.x = (tx - y.x) / l + noise; S.botIn.z = (tz - y.z) / l - noise
  }
}
function sim(mode, seed, trace = false) {
  dbg.pause(true)
  start(seed, { sim: true }); S.bot = makeBot(mode, seed)
  const dt = 1 / 60
  while (!S.over && S.t < TUNE.time + 10) update(dt)
  const r = { mode, seed, ...S.result, ev: trace ? S.events : undefined }
  S = null; dbg.pause(false); start(5, { preview: true }); show('title')
  return r
}
window.__ndF = {
  dbg, get S() { return S }, sim, TUNE, deer, thief, THREE, start, renderer, camera, jump, tackle: tackleBtn, N, B,
  autoplay: (mode = 'short', seed = 1) => { if (S) S.bot = makeBot(mode, seed) },
  until: (kind, max = 9000) => { for (let i = 0; i < max && S && !S.over; i++) { const n = S.events.length; update(1 / 60); if (S.events.slice(n).some(e => e[0] === kind)) { render(); return true } } render(); return false },
  run: n => { for (let i = 0; i < n && S && !S.over; i++) update(1 / 60); render() },
  place: (x, y, z, yaw) => { const p = S.you; p.x = x; p.y = y; p.z = z; p.vx = p.vy = p.vz = 0; p.yaw = yaw; S.camYaw = yaw + Math.PI },
  world: () => S ? { x: S.you.x, y: S.you.y, z: S.you.z, vx: S.you.vx, vz: S.you.vz, vy: S.you.vy, st: S.you.st, ground: S.you.ground, gap: S.gap, tricks: { ...S.you.tricks }, camYaw: S.camYaw, over: S.over, t: S.t, caught: S.caught } : null,
  endNow: () => { if (S) S.endAt = S.t + 0.01 },
}
window.__ndFReady = true
