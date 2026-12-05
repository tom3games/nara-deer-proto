// 試作F「せんべい泥棒を追え」: 二本足で立ち上がった奈良の鹿が、鹿せんべいの束を抱えて逃げる泥棒を路地で追う
import { THREE, makeStage, guards, rng, clamp, $, show, hideLoad, loop, project } from '../shared/common.js'
import { bakeDeer, Herd } from './deer.js'
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js'
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js'
import { clone as skClone } from '../lib/utils/SkeletonUtils.js'
window.__jsUp = true
guards()

// ---- 文言 ----
const L = {
  ja: { sub: '奈良の鹿、二本足で走る', name: 'せんべい泥棒<span class="s2">を追え</span>', m1: '上にはらう: 跳ぶ・灯籠飛び・壁走り', m2: '下にはらう: すべりこむ', m3: '左右: 道を変える。分かれ道は泥棒の動きを見て', start: '追いかける', credit: '3D: Quaternius / Kenney（CC0）。音: rubberduck・Kenney ほか（CC0・PD）', retry: 'もう一回', back: '試作の一覧へ', loading: '泥棒が走り出した', gapl: '泥棒まで', pounce: '上にはらって飛びかかる',
    ready: 'まてー', tricks: { jump: ['跳', '跳んだ'], slide: ['滑', 'すべりこみ'], wall: ['壁', '壁走り'], vault: ['灯', '灯籠飛び'] }, perfect: 'ばっちり', good: 'まあまあ',
    oops: { jump: 'つまずいた', slide: '竿に頭', wall: 'ぶつかった', block: 'ぶつかった', bld: '角にぶつかった' }, oopsS: { jump: '上にはらうと跳べる', slide: '下にはらうとすべれる', wall: '端の道なら上で壁を走れる', block: '左右によける', bld: '分かれ道は左か右へ' },
    detour: '遠回りだ', thrown: { kasa: '傘を投げた', kago: 'かごを投げた', nobori: 'のぼりを倒した' },
    h1: '上にはらって跳ぶ', h2: '下にはらってすべる', h3: '左右によける', h4: '泥棒の足が向いた側へ',
    got: '取り返した', lost: '逃げられた', gotSub: t => `${t}秒で追いついた`, lostSub: m => `いちばん近づいたのは ${m}m`, capGot: 'せんべい、みんなで分けました', capLost: '屋根の上で1枚かじられた',
    ranks: ['せんべいは屋根の上', '見送った鹿', '食い下がった鹿', 'あと一歩の鹿', '取り返した鹿', '奈良町の韋駄天'],
    share: (r) => r.caught ? `二本足の鹿になって、せんべい泥棒を${r.time}秒で捕まえた。技${r.tricks}回` : `二本足の鹿になって、せんべい泥棒を追った。あと${r.minGap}mで逃げられた`, title: 'せんべい泥棒を追え' },
  en: { sub: 'A Nara deer, on two legs', name: 'Catch the<span class="s2">Cracker Thief</span>', m1: 'Swipe up: jump, vault, wall-run', m2: 'Swipe down: slide', m3: 'Left/right: change lane. At forks, watch the thief', start: 'Chase', credit: '3D: Quaternius / Kenney (CC0). Sounds: rubberduck, Kenney etc. (CC0/PD)', retry: 'Again', back: 'All prototypes', loading: 'The thief is running', gapl: 'TO THIEF', pounce: 'Swipe up to pounce',
    ready: 'HEY!', tricks: { jump: ['跳', 'Jump'], slide: ['滑', 'Slide'], wall: ['壁', 'Wall run'], vault: ['灯', 'Lantern vault'] }, perfect: 'clean', good: 'ok',
    oops: { jump: 'Tripped', slide: 'Head meets pole', wall: 'Bonk', block: 'Bonk', bld: 'Hit the corner' }, oopsS: { jump: 'swipe up to jump', slide: 'swipe down to slide', wall: 'edge lane + up = wall run', block: 'go left or right', bld: 'pick left or right' },
    detour: 'Long way round', thrown: { kasa: 'Umbrella!', kago: 'Basket!', nobori: 'Banner!' },
    h1: 'Swipe up to jump', h2: 'Swipe down to slide', h3: 'Swipe left or right', h4: 'Go where his feet point',
    got: 'Got them back', lost: 'He got away', gotSub: t => `Caught in ${t}s`, lostSub: m => `Closest: ${m}m`, capGot: 'Crackers for everyone', capLost: 'He ate one on the roof',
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
  skin: lam(0xd9a77a), edge: lam(0xa87a36),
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
// 道は -Z へまっすぐ。s = 走った距離（z = -s）。車線は x = -2, 0, 2
const CH = 20, NCH = 46, GOAL_CH = 43, LW = 2
const S_GOAL = GOAL_CH * CH + 6
const GO_T = 1.3
// 難しさ（検査の時は __ndF.tune で変えて回す）
const TUNE = { thV: 11.15, panic: 0.7, gain: 1, tau: 1.5, stV: 5.5, stT: 0.5, rec: 2.4, rub: 0.1, rubAt: 12, good: 0.8, early: 3, pw: 1, late: 0, combo: 0, detour: 0.7, reach: 4.6, keep: 0, jh: 1, sl: 1 }
let S = null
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
  ch.forEach((c, i) => { c.i = i; c.s0 = i * CH; c.built = null; c.objs = []; c.deco = [] })
  for (let i = 0; i < ch.length; i++) if (ch[i].type === 'fork' && ch[i].part === 0) ch[i + 1].side = ch[i].side
  const forks = ch.filter(c => c.type === 'fork' && c.part === 0).map(c => ({ s0: c.s0 + 4, s1: c.s0 + 38, side: c.side, feint: c.feint, done: false }))
  // 障害の列
  const items = []
  const put = (s, lane, kind) => items.push({ s, lane, kind, h: HGT[kind], obj: null })
  // 最初の3つは操作の練習（真ん中に樽・竿・人）
  put(36, 0, 'taru'); put(62, 9, 'sao'); put(90, 0, 'tourist'); put(90, -1, 'kago')
  let s = 112
  while (s < S_GOAL - 18) {
    const c = ch[Math.floor(s / CH)], f = s / S_GOAL
    const inFork = forks.find(k => s > k.s0 - 10 && s < k.s1 + 6)
    if (inFork) { if (!inFork.row) { inFork.row = true; for (const ln of [-1, 1]) put(inFork.s0 + 16 + R() * 6, ln, R() < 0.5 ? 'taru' : 'kago') } s = inFork.s1 + 10; continue }
    const lanes = [-1, 0, 1].sort(() => R() - 0.5), p = R()
    if (c.type === 'sando') {
      if (p < 0.45) put(s, lanes[0], 'lantern')
      else if (p < 0.75) { put(s, lanes[0], 'lantern'); put(s, lanes[1], 'tourist') }
      else { put(s, lanes[0], 'lantern'); put(s, lanes[1], 'lantern') }
    } else if (c.type === 'dobei') {
      if (p < 0.35) { const e = R() < 0.5 ? -1 : 1; put(s, e, 'cart'); put(s, 0, R() < 0.5 ? 'taru' : 'kago') }
      else if (p < 0.6) { const e = R() < 0.5 ? -1 : 1; put(s, e, 'cart'); put(s, 0, 'tourist') }
      else if (p < 0.8) put(s, 9, 'sao')
      else { put(s, -1, 'cart'); put(s, 1, 'cart') }
    } else {
      if (p < 0.3) put(s, lanes[0], R() < 0.5 ? 'taru' : 'kago')
      else if (p < 0.5) put(s, 9, 'sao')
      else if (p < 0.7) { put(s, lanes[0], 'tourist'); put(s, lanes[1], R() < 0.5 ? 'taru' : 'kago') }
      else if (p < 0.85) { const e = R() < 0.5 ? -1 : 1; put(s, e, 'cart'); put(s, -e, 'tourist') }
      else { put(s, lanes[0], 'taru'); put(s, lanes[1], 'kago') }
    }
    s += 19 - 6 * f + R() * 5
  }
  items.sort((a, b) => a.s - b.s)
  return { ch, forks, items, tut: items.slice(0, 4) }
}
// 障害の高さと、越え方
const HGT = { taru: 0.85, kago: 0.8, kasa: 0.7, lantern: 1.45, sao: -1, nobori: -1, cart: 9, tourist: 9 }
const NEED = { taru: 'jump', kago: 'jump', kasa: 'jump', lantern: 'vault', sao: 'slide', nobori: 'slide', cart: 'wall', tourist: 'block' }
const wallSide = (s, x) => { const c = S.course.ch[Math.floor(s / CH)]; if (!c) return false; return c.type === 'machi' || c.type === 'dobei' || c.type === 'start' || (c.type === 'fork') }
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
  const wide = c.type === 'sando'
  add(new THREE.PlaneGeometry(wide ? 9 : 7, CH).rotateX(-Math.PI / 2), M.stone, 0, 0.0, z0 - CH / 2)
  add(new THREE.PlaneGeometry(80, CH).rotateX(-Math.PI / 2), M.grass, 0, -0.03, z0 - CH / 2)
  if (c.type === 'machi' || c.type === 'start' || c.type === 'goal' || c.type === 'goal2') {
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
    if (S.course.ch[c.i - 1] && S.course.ch[c.i - 1].type !== 'sando') { // 朱の鳥居
      for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.26, 0.3, 6.2, 10).translate(0, 3.1, 0), M.shu, sx * 3.9, 0, z0 - 1)
      add(new THREE.BoxGeometry(10.4, 0.36, 0.5), M.dark, 0, 6.3, z0 - 1); add(new THREE.BoxGeometry(9, 0.3, 0.36), M.shu, 0, 5.4, z0 - 1)
    }
    // 芝の上の鹿
    for (let j = 0; j < 3; j++) { const sx = R() < 0.5 ? -1 : 1; c.deco.push(herd.add({ x: sx * (6 + R() * 6), z: z0 - R() * CH, yaw: R() * 6.28, pose: R() < 0.5 ? 'eat2' : 'idle', s: 1.2 + R() * 0.25, tint: 0.9 + R() * 0.15 })) }
  } else if (c.type === 'fork') {
    for (const sx of [-1, 1]) { let z = z0; while (z > z0 - CH + 0.5) { const len = Math.min(5 + R() * 3, z - (z0 - CH)); house(g, sx, z, len, R); z -= len + 0.15 } }
    // 真ん中の町家（分かれ道の島）
    const a = c.part === 0 ? 4 : 0, b = c.part === 0 ? CH : 18
    add(new THREE.BoxGeometry(2.3, 2.7, b - a), M.lattice, 0, 1.35, z0 - (a + b) / 2)
    add(new THREE.BoxGeometry(2.3, 2.4, b - a), M.plaster, 0, 3.9, z0 - (a + b) / 2)
    const rf = add(new THREE.ConeGeometry(2.3, 1.2, 4, 1).rotateY(Math.PI / 4).scale(1.1, 1, (b - a) / 3.2), M.tile, 0, 5.7, z0 - (a + b) / 2); void rf
    if (c.part === 0) { // 角に立て看板
      add(new THREE.BoxGeometry(0.9, 1.4, 0.08), M.woodL, 0, 0.9, z0 - a + 0.2)
    }
  }
  if (c.type === 'goal') {
    // 泥棒が登る樽の山
    for (const [x, y, z] of [[2.4, 0, 3], [2.4, 0, 4], [2.6, 0.85, 3.5]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.85, 12).translate(0, 0.425, 0), M.woodL); m.position.set(x, y, z0 - z); g.add(m) }
  }
  if (c.i === 0) { // せんべい売りの屋台（盗まれた所）
    const st = new THREE.Group(); st.position.set(2.6, 0, z0 - 7)
    const tb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 2.2), M.woodL); tb.position.y = 0.45; st.add(tb)
    const cv = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 2.6), M.red); cv.position.y = 2.1; st.add(cv)
    for (const [x, z] of [[-0.55, -1.1], [0.55, -1.1], [-0.55, 1.1], [0.55, 1.1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.1, 0.07), M.wood); p.position.set(x, 1.05, z); st.add(p) }
    g.add(st)
  }
  // この区切りの障害
  for (const it of S.course.items) if (it.s >= c.s0 && it.s < c.s0 + CH && !it.thrown) makeItem(it)
  const mg = mergeByMaterial(g); scene.add(mg); c.built = mg
}
// 区切りの中の動かない形を、色（材質）ごとに1つにまとめる（描く回数を減らす。スマホ向け）
const VC = new THREE.MeshLambertMaterial({ vertexColors: true })
function mergeByMaterial(g) {
  g.updateMatrixWorld(true)
  const by = new Map(), out = new THREE.Group()
  g.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k)
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2))
    geo.applyMatrix4(o.matrixWorld)
    // 模様の無い材質は色を頂点に焼いて1つにまとめる
    let key = o.material
    if (!o.material.map && !o.material.transparent) { key = VC; const c = o.material.color, n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)) }
    if (!by.has(key)) by.set(key, []); by.get(key).push(geo)
  })
  for (const [mat, list] of by) { const m = new THREE.Mesh(mergeGeometries(list), mat); out.add(m); for (const x of list) x.dispose() }
  return out
}
function unbuild(c) {
  if (c.built) { scene.remove(c.built); c.built.traverse(o => { if (o.geometry) o.geometry.dispose() }); c.built = null }
  for (const d of c.deco) { const k = herd.deer.indexOf(d); if (k >= 0) herd.deer.splice(k, 1) }
  c.deco = []
  for (const it of S.course.items) if (it.s >= c.s0 && it.s < c.s0 + CH && it.obj) { scene.remove(it.obj); if (it.kind !== 'tourist') it.obj.traverse(o => { if (o.geometry) o.geometry.dispose() }); it.obj = null; it.mixer = null }
}
function makeItem(it) {
  if (it.obj) return
  const g = new THREE.Group(), x = it.lane === 9 ? 0 : it.lane * LW
  const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m }
  if (it.kind === 'taru') { add(new THREE.CylinderGeometry(0.42, 0.38, 0.85, 12).translate(0, 0.425, 0), M.woodL, 0, 0, 0); for (const y of [0.2, 0.65]) add(new THREE.TorusGeometry(0.415, 0.025, 4, 14).rotateX(Math.PI / 2), M.dark, 0, y, 0) }
  else if (it.kind === 'kago') { for (let k = 0; k < 2; k++) add(new THREE.CylinderGeometry(0.4, 0.3, 0.4, 10, 1, false).translate(0, 0.2, 0), M.bamboo, (k - 0.5) * 0.12, k * 0.4, 0) }
  else if (it.kind === 'kasa') { const k = add(new THREE.ConeGeometry(0.62, 0.32, 14), M.shu, 0, 0.62, 0); k.rotation.z = 1.25; add(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), M.woodL, 0.2, 0.45, 0).rotation.z = 1.25 }
  else if (it.kind === 'lantern') { const m = add(lanternGeo, M.lant, 0, 0, 0); m.scale.setScalar(0.64) }
  else if (it.kind === 'sao' || it.kind === 'nobori') {
    add(new THREE.CylinderGeometry(0.04, 0.04, 8, 6).rotateZ(Math.PI / 2), it.kind === 'sao' ? M.bamboo : M.woodL, 0, 1.25, 0)
    if (it.kind === 'sao') for (let k = -3; k <= 3; k++) if (k) add(new THREE.PlaneGeometry(0.5, 0.42), k % 2 ? M.towel : M.towel2, k * 0.95, 1.03, 0)
    if (it.kind === 'nobori') add(new THREE.PlaneGeometry(5.5, 0.5), lam(0xd6402a), 0.4, 1.1, 0.03)
  } else if (it.kind === 'cart') {
    add(new THREE.BoxGeometry(1.5, 0.12, 2.6), M.woodL, 0, 0.62, 0)
    for (const sx of [-1, 1]) { const w = add(new THREE.TorusGeometry(0.5, 0.06, 5, 14).rotateY(Math.PI / 2), M.wood, sx * 0.78, 0.5, 0.3); void w }
    for (const [cx, cy, cz] of [[-0.3, 1.0, -0.5], [0.3, 1.0, 0.5], [0, 1.0, 0.2], [0, 1.55, -0.1]]) add(new THREE.BoxGeometry(0.7, 0.55, 0.7), lam(0xb08a58), cx, cy, cz)
  } else if (it.kind === 'tourist') {
    const P = PEOPLE[(it.s * 7 | 0) % 2], o = skClone(P.g.scene); o.scale.setScalar(P.sc); o.traverse(m => { if (m.isMesh) m.frustumCulled = false }); g.add(o)
    it.mixer = new THREE.AnimationMixer(o); const a = it.mixer.clipAction(P.clips.Idle || Object.values(P.clips)[0]); a.play(); a.time = (it.s % 3)
    it.acts = { Idle: a, Wave: P.clips.Wave && it.mixer.clipAction(P.clips.Wave), Hit: P.clips.HitRecieve && it.mixer.clipAction(P.clips.HitRecieve) }
    o.rotation.y = 0
  }
  const o = it.kind === 'tourist' ? g : mergeByMaterial(g)
  o.position.set(x, 0, -it.s); scene.add(o); it.obj = o
}

// 遠くの五重塔（霧に溶けない）
const pagoda = (() => {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x8a8a8c, fog: false }), m2 = new THREE.MeshBasicMaterial({ color: 0x6e6e72, fog: false })
  for (let k = 0; k < 5; k++) { const w = 11 - k * 1.3, y = k * 8; const b = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 5, w * 0.62), m); b.position.y = y + 2.5; g.add(b); const r = new THREE.Mesh(new THREE.ConeGeometry(w * 0.95, 2.2, 4).rotateY(Math.PI / 4), m2); r.position.y = y + 6.1; g.add(r) }
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 12, 6), m2); sp.position.y = 46; g.add(sp)
  scene.add(g); return g
})()

// ---- せんべいの散らばり（取り返した時） ----
const CRUMBS = 40
const crumbIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 12), lam(0xcfa45c), CRUMBS); crumbIM.count = 0; crumbIM.frustumCulled = false; scene.add(crumbIM)
// 飛び散る土ぼこり（つまずき・着地）
const dust = []
const dustGeo = new THREE.SphereGeometry(0.12, 6, 4), dustMat = new THREE.MeshBasicMaterial({ color: 0xcbb89a, transparent: true, opacity: 0.6, depthWrite: false })
function puff(x, y, z, n = 6) { if (S && S.sim) return; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(dustGeo, dustMat.clone()); m.position.set(x + (Math.random() - 0.5) * 0.6, y + 0.1, z + (Math.random() - 0.5) * 0.6); scene.add(m); dust.push({ m, vx: (Math.random() - 0.5) * 2, vy: 0.6 + Math.random(), vz: (Math.random() - 0.5) * 2 + 2, t: 0 }) } }

// ---- 開始 ----
function start(seed, opt = {}) {
  if (S) for (const c of S.course.ch) unbuild(c)
  for (const it of S ? S.thrown : []) if (it.obj) scene.remove(it.obj)
  herd.deer.length = 0; crumbIM.count = 0
  seed = seed ?? (Date.now() & 0xffffff)
  const R = rng(seed)
  S = { R, seed, t: 0, sim: !!opt.sim, preview: !!opt.preview, over: false, course: genCourse(R), thrown: [],
    you: { s: 0, x: 0, lane: 0, v: 0, boost: 0, y: 0, st: 'run', stT: 0, air: null, combo: 0, stumbles: 0, wrong: false, detour: 0 },
    th: { s: 7.5, x: 2, lane: 1, v: 0, y: 0, st: 'run', look: 0, lean: 0, throwAt: 9 + R() * 3, throwing: 0, climb: 0, yaw: Math.PI },
    tricks: { jump: 0, slide: 0, wall: 0, vault: 0 }, perfect: 0, minGap: 99, gap: 7.5, caught: false, catchT: 0, endAt: 0, forksRight: 0, forksSeen: 0, events: [], photo: null, snapAt: -1, slow: 0, hintN: 0, crumbs: [], swarm: [] }
  if (S.preview) { for (const c of S.course.ch.slice(0, 5)) build(c); S.you.s = 14; S.you.x = 0.55; S.th.s = 16.6; S.th.x = -0.6; S.you.v = 10; S.th.v = 10.6; return }
  if (!S.sim) {
    Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.16); Snd.loop('city', '../snd/e_city.mp3', 0.1); Snd.loop('wind', '../snd/wind.mp3', 0.0001)
    show('none'); for (const id of ['#gap', '#rope', '#pad']) $(id).hidden = false; $('#topbtn').hidden = true
    cue(T('ready'), 1100)
  }
}
function cue(t, ms) { const c = $('#cue'); c.textContent = t; c.hidden = false; clearTimeout(cue.t); cue.t = setTimeout(() => { c.hidden = true }, ms) }
function oops(t, small) { if (S.sim) return; $('#stamp').classList.remove('on'); const o = $('#oops'); o.innerHTML = t + (small ? `<small>${small}</small>` : ''); o.classList.add('on'); clearTimeout(oops.t); oops.t = setTimeout(() => o.classList.remove('on'), 1100) }
function stamp(kind, perfect) { if (S.sim) return; $('#oops').classList.remove('on'); const [k, n] = L[lang].tricks[kind]; $('#stk').textContent = k; $('#stn').innerHTML = `${n}<small>${perfect ? T('perfect') : T('good')}</small>`; const e = $('#stamp'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on') }
function hint(svg, txt) { const h = $('#hint'); if (hint.last === txt) return; hint.last = txt; if (!txt) { h.hidden = true; return } $('#hsv').innerHTML = svg; $('#htx').textContent = txt; h.hidden = false }
const ARROW = { up: '<path d="M17 40V8M7 18l10-10 10 10" stroke="#fff8e6" stroke-width="4" fill="none" stroke-linecap="round"/>', down: '<path d="M17 6v32M7 28l10 10 10-10" stroke="#fff8e6" stroke-width="4" fill="none" stroke-linecap="round"/>', side: '<path d="M3 23h28M9 16l-6 7 6 7M25 16l6 7-6 7" stroke="#fff8e6" stroke-width="4" fill="none" stroke-linecap="round"/>' }

// ---- 入力（指1本: はらう方向で技） ----
const pad = $('#pad'); let fp = null
pad.addEventListener('pointerdown', e => { if (!S || S.over || fp) return; e.preventDefault(); fp = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), done: false }; try { pad.setPointerCapture(e.pointerId) } catch (er) {} })
pad.addEventListener('pointermove', e => {
  if (!fp || e.pointerId !== fp.id || fp.done) return
  const dx = e.clientX - fp.x, dy = e.clientY - fp.y, th = Math.max(22, Math.min(innerWidth, innerHeight) * 0.055)
  if (Math.hypot(dx, dy) < th) return
  fp.done = true; act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy < 0 ? 'up' : 'down'))
})
function padUp(e) { if (!fp || e.pointerId !== fp.id) return; if (!fp.done && performance.now() - fp.t < 350) act('tap'); fp = null }
pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', () => { fp = null })
addEventListener('keydown', e => { const k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ' ': 'up' }[e.key]; if (k && S && !S.over && !S.preview) { e.preventDefault(); act(k) } })

function act(dir) {
  if (!S || S.over || S.preview || S.t < GO_T) return
  const y = S.you; S.events.push(['in', +S.t.toFixed(2), dir])
  if (S.caught || S.th.st === 'roof') return
  if ((dir === 'up' || dir === 'tap') && canPounce() && y.st !== 'stumble') { pounce(); return }
  if (dir === 'left' || dir === 'right') {
    const d = dir === 'left' ? -1 : 1, fk = forkAt(y.s + 1)
    let nl = clamp(y.lane + d, -1, 1)
    if (fk && y.s > fk.s0 - 0.5 && nl === 0) return   // 真ん中は町家
    y.lane = nl; return
  }
  if (y.st === 'stumble' || y.air || y.st === 'slide' || y.st === 'wall') return
  if (dir === 'up') {
    const nx = nextIn(y.s, y.lane, 1.25 * Math.max(8, y.v))
    if (Math.abs(y.lane) === 1 && nx && (nx.kind === 'cart' || nx.kind === 'tourist') && wallSide(y.s + 4)) { y.st = 'wall'; y.air = { t: 0, dur: 1.0, h: 1.35, kind: 'wall' }; sfx('leap', { vol: 0.6 }); return }
    const vault = nx && nx.kind === 'lantern'
    y.air = vault ? { t: 0, dur: 0.72, h: 2.0 * TUNE.jh, kind: 'vault' } : { t: 0, dur: 0.62, h: 1.5 * TUNE.jh, kind: 'jump' }; y.st = vault ? 'vault' : 'jump'
    sfx('leap', { vol: 0.5 }); return
  }
  if (dir === 'down') { y.st = 'slide'; y.air = null; y.slideT = 0; y.slideDur = 0.8 * TUNE.sl; sfx('slide', { vol: 0.7 }) }
}
function nextIn(s, lane, range) { for (const it of allItems()) { if (it.s <= s + 0.3) continue; if (it.s > s + range) break; if (it.lane === 9 || it.lane === lane) return it } return null }
function allItems() { return S.course.items }
function canPounce(r = TUNE.reach) { return !forkAt(S.th.s + 3) && !forkAt(S.th.s - 2) && S.gap < r && S.th.st !== 'roof' && S.th.climb < 0.45 && Math.abs(S.th.x - S.you.x) < 2.8 && S.t > GO_T + 2 }
function pounce() {
  const y = S.you; S.caught = true; S.catchT = S.t; y.st = 'pounce'; y.air = { t: 0, dur: 0.6, h: 1.1, kind: 'pounce' }
  S.events.push(['catch', +S.t.toFixed(2)]); S.endAt = S.t + (S.sim ? 0.1 : 5.2)
  if (!S.sim) { S.slow = 0.9; sfx('leap', { vol: 0.8 }); setTimeout(() => { if (S && S.caught) { sfx('paper', { vol: 0.9 }); Snd.play('win', { vol: 0.8, jitter: 0 }) } }, 380); S.snapAt = S.t + 1.6 }
  scatter()
}

// ---- 進める ----
function update(dt0) {
  if (!S || S.over || S.preview) return
  let dt = dt0
  if (!S.sim && S.slow > 0) { S.slow = Math.max(0, S.slow - dt0); dt = dt0 * (S.caught ? 0.35 : 0.4) }
  S.t += dt
  if (S.bot) S.bot(dt)
  const y = S.you, th = S.th, go = S.t >= GO_T
  // 泥棒
  if (th.st === 'run') {
    const panic = (S.gap < 7 ? TUNE.panic + TUNE.early * Math.max(0, 1 - th.s / (S_GOAL * 0.75)) : 0) + TUNE.late * th.s / S_GOAL + TUNE.combo * Math.max(0, S.you.combo - 2)
    const tgt = go ? TUNE.thV + panic - TUNE.rub * Math.max(0, S.gap - TUNE.rubAt) - (th.throwing > 0 ? 1.6 : 0) : (S.t > 0.5 ? 6 : 0)
    th.v += (tgt - th.v) * Math.min(1, dt * 3); th.s += th.v * dt
    thiefThink(dt)
    if (th.s >= S_GOAL) { th.st = 'climb'; th.climb = 0; S.events.push(['roof', +S.t.toFixed(2)]) }
  } else if (th.st === 'climb') {
    th.climb += dt / 1.4; th.v = 0
    th.x += (2.6 - th.x) * Math.min(1, dt * 4)
    th.y = Math.min(1, th.climb) * 3.25
    if (th.climb >= 1) { th.st = 'roof'; th.roofT = 0; if (!S.caught) { S.endAt = S.t + (S.sim ? 0.1 : 4.6); if (!S.sim) { S.snapAt = S.t + 2.2; setTimeout(() => { if (S && !S.caught) { sfx('crunch', { vol: 0.9 }); Snd.play('lose', { vol: 0.7, jitter: 0 }) } }, 1500) } } }
  } else if (th.st === 'roof') th.roofT += dt
  // 鹿
  const prevS = y.s
  if (!S.caught) {
    if (y.st === 'stumble') { y.stT -= dt; y.v = Math.max(TUNE.stV, y.v - 20 * dt); if (y.stT <= 0) { y.st = 'run'; } }
    else if (go && th.st !== 'roof') {
      const base = 10.0, tgt = base + y.boost
      y.v += (tgt - y.v) * Math.min(1, dt * (y.v < base ? (S.t < GO_T + 1.5 ? 1.6 : TUNE.rec) : 4))
    } else if (th.st === 'roof') { y.v = S.gap > 4.5 ? Math.min(9, y.v + 6 * dt) : Math.max(0, y.v - 14 * dt) }
    y.boost *= Math.exp(-dt / TUNE.tau)
    let v = y.v; const fk = forkAt(y.s)
    if (fk && Math.sign(y.x) !== fk.side) { v *= TUNE.detour; if (!y.wrong) { y.wrong = true; if (!S.sim) oops(T('detour')) } } else if (!fk) y.wrong = false
    y.s += v * dt
    if (th.st !== 'run' && y.s > th.s - 2.4) { y.s = th.s - 2.4; y.v = Math.min(y.v, 2) }
    // 追い越さない（すぐ後ろでは泥棒が踏ん張る）
    if (y.s > th.s - 0.9 && th.st === 'run') { y.s = th.s - 0.9; y.v = Math.min(y.v, th.v) }
  } else {
    // 飛びかかり: 泥棒の背中へ
    y.s += (th.s - 0.3 - y.s) * Math.min(1, dt * 5); y.v *= Math.exp(-dt * 2); th.v *= Math.exp(-dt * 3); th.s += th.v * dt * 0.3
    const side = th.x > 0 ? -1 : 1; y.lane = clamp(Math.round((th.x + side * 1.2) / LW), -1, 1); y.x += ((th.x + side * 1.15) - y.x) * Math.min(1, dt * 6)
  }
  // 横移動
  const tx = y.st === 'wall' ? y.lane * 2.85 : y.lane * LW
  if (!S.caught) y.x += clamp(tx - y.x, -13 * dt, 13 * dt)
  // 分かれ道の角
  for (const k of S.course.forks) if (!k.done && prevS < k.s0 && y.s >= k.s0) {
    k.done = true; S.forksSeen++
    if (Math.abs(y.x) < 1.0) { stumble('bld'); y.lane = y.x === 0 ? (S.R() < 0.5 ? -1 : 1) : Math.sign(y.x); y.x = y.lane * 1.3 }
    if (Math.sign(y.lane) === k.side) S.forksRight++
    S.events.push(['fork', +S.t.toFixed(2), y.lane, k.side])
  }
  // 空中・すべり
  if (y.air) {
    y.air.t += dt; const f = y.air.t / y.air.dur
    y.y = y.air.kind === 'wall' ? y.air.h * Math.min(1, Math.min(f, 1 - f) * 5) : 4 * y.air.h * f * (1 - f)
    if (f >= 1) { y.air = null; y.y = 0; if (y.st !== 'stumble' && y.st !== 'pounce') y.st = 'run'; if (!S.caught) sfx('land', { vol: 0.5 }) }
  }
  if (y.st === 'slide') { y.slideT += dt; if (y.slideT >= y.slideDur) y.st = 'run' }
  // 障害を越える瞬間
  if (!S.caught) for (const it of S.course.items) {
    if (it.s <= prevS) continue; if (it.s > y.s) break
    if (it.landAt && S.t < it.landAt) continue
    if (it.lane !== 9 && Math.abs(y.x - it.lane * LW) > 1.05) continue
    cross(it)
  }
  // 投げた物
  for (const it of S.thrown) if (it.fly) { it.fly.t += dt; if (it.fly.t >= it.fly.dur) { it.fly = null; sfx('fall', { vol: 0.6 }) } }
  // 距離
  S.gap = th.s - y.s
  if (S.t > GO_T + 2.5 && !S.caught && th.st === 'run') S.minGap = Math.min(S.minGap, Math.max(0, S.gap))
  if (S.endAt && S.t >= S.endAt) end()
  if (S.t > 140) end()
}
function cross(it) {
  const y = S.you, need = NEED[it.kind]
  let ok = false, f = 0
  if (y.air) f = y.air.t / y.air.dur
  if (need === 'jump' || need === 'vault') ok = y.air && (y.air.kind === 'jump' || y.air.kind === 'vault' || y.air.kind === 'wall') && y.y > it.h
  else if (need === 'slide') { ok = y.st === 'slide'; f = y.slideT / y.slideDur }
  else if (need === 'wall' || need === 'block') ok = y.st === 'wall' && y.y > 0.9
  if (!ok) { stumble(need, it); return }
  const kind = y.air ? (y.air.kind === 'wall' ? 'wall' : y.air.kind === 'vault' ? 'vault' : 'jump') : 'slide'
  const perfect = Math.abs(f - 0.5) < (kind === 'wall' ? 0.25 : 0.18) * TUNE.pw
  y.combo = Math.min(5, y.combo + 1)
  const gain = (kind === 'wall' ? 2.6 : kind === 'vault' ? 2.2 : 1.8) * (perfect ? 1 : TUNE.good) * (1 + 0.08 * (y.combo - 1)) * TUNE.gain
  y.boost = Math.min(5, y.boost + gain); S.tricks[kind]++; if (perfect) S.perfect++
  S.events.push(['trick', +S.t.toFixed(2), kind, perfect ? 1 : 0, it.kind])
  stamp(kind, perfect)
  if (!S.sim && perfect) { S.slow = 0.22; S.punch = 1 }
  if (it.kind === 'tourist' && it.acts && it.acts.Wave) { it.acts.Idle.fadeOut(0.1); it.acts.Wave.reset().fadeIn(0.1).play() }
}
function stumble(why, it) {
  const y = S.you; if (y.st === 'stumble') return
  y.st = 'stumble'; y.stT = TUNE.stT; y.air = null; y.y = 0; y.boost *= TUNE.keep; y.combo = 0; y.stumbles++
  S.events.push(['oops', +S.t.toFixed(2), why, it ? it.kind : ''])
  if (!S.sim) { sfx('bonk', { vol: 0.8 }); oops(L[lang].oops[why] || L[lang].oops.block, S.you.stumbles <= 3 ? L[lang].oopsS[why] : ''); S.shake = 0.5; puff(y.x, 0, -y.s, 8) }
  if (it && it.kind === 'tourist' && it.acts && it.acts.Hit) { it.acts.Idle.fadeOut(0.1); it.acts.Hit.reset().fadeIn(0.1).play() }
}
// 泥棒の動き: 列の空いた所を選ぶ・分かれ道の前に寄る・振り返って物を投げる
function thiefThink(dt) {
  const th = S.th, R = S.R
  // 分かれ道: 3秒前ごろに見る（フェイントあり）→ 14m 手前で寄る
  const fk = S.course.forks.find(k => th.s > k.s0 - 40 && th.s < k.s1)
  th.look *= Math.exp(-dt * 3)
  th.turn = th.turn || 0; if (!fk) th.turn *= Math.exp(-dt * 4)
  if (fk) {
    const d = fk.s0 - th.s
    // 足と体は30m手前から本当の側へ向く（うそをつかない）。首はフェイントで反対をちらっと見ることがある（短い）。本当の側は長く見る
    if (d < 30) { th.turn += (fk.side - th.turn) * Math.min(1, dt * 3); if (!fk.cued) { fk.cued = S.t; S.events.push(['cue', +S.t.toFixed(2), fk.side]) } }
    if (fk.feint && d > 25 && d < 28.5) th.look = -fk.side * 0.9
    else if (d > 9 && d < 21) th.look = fk.side * 0.9
    if (d < 6) th.lane = fk.side
  } else {
    // 次の列を見て、通れる車線へ（樽なら跳ぶので気にしない）
    const nx = S.course.items.find(it => it.s > th.s + 2 && it.s < th.s + 14 && (it.lane === th.lane) && (it.kind === 'cart' || it.kind === 'tourist'))
    if (nx) { const free = [-1, 0, 1].filter(l => !S.course.items.some(it => Math.abs(it.s - nx.s) < 0.5 && it.lane === l && (it.kind === 'cart' || it.kind === 'tourist'))); if (free.length) th.lane = free.sort((a, b) => Math.abs(a - th.lane) - Math.abs(b - th.lane))[0] }
  }
  th.x += clamp(th.lane * LW - th.x, -6 * dt, 6 * dt)
  // 跳ぶ・くぐる（見た目）
  if (!th.air) { const it = S.course.items.find(it => it.s > th.s && it.s < th.s + th.v * 0.3 && (it.lane === 9 || it.lane === th.lane) && (NEED[it.kind] === 'jump' || NEED[it.kind] === 'vault')); if (it) th.air = { t: 0, dur: 0.6 } }
  if (th.air) { th.air.t += dt; const f = th.air.t / th.air.dur; th.y = 4 * 1.4 * f * (1 - f); if (f >= 1) { th.air = null; th.y = 0 } }
  // 投げる
  if (th.throwing > 0) { th.throwing -= dt; if (th.throwing <= 0.25 && !th.thrown) { th.thrown = true; throwItem() } }
  else if (S.t > th.throwAt) {
    const nearFork = S.course.forks.some(k => th.s > k.s0 - 50 && S.you.s < k.s1 + 5)
    if (S.gap > 8 && S.gap < 40 && !nearFork && th.s < S_GOAL - 40) { th.throwing = 0.7; th.thrown = false; S.events.push(['wind', +S.t.toFixed(2)]) }
    th.throwAt = S.t + 5 + R() * 4
  }
}
function throwItem() {
  const R = S.R, y = S.you, p = R(), kind = p < 0.36 ? 'kasa' : p < 0.7 ? 'kago' : 'nobori'
  const lane = kind === 'nobori' ? 9 : (R() < 0.7 ? y.lane : [-1, 0, 1][Math.floor(R() * 3)])
  const s0 = y.s + Math.max(7, Math.min(Math.max(9, y.v) * 1.5, S.gap - 1.2))
  const s = [0, 2.5, -2.5, 5].map(d => s0 + d).find(c => c > y.s + 6.5 && c < S.th.s - 1 && !S.course.items.some(it => Math.abs(it.s - c) < 4) && !forkAt(c) && !forkAt(c + 6))
  if (s == null) return
  const it = { s, lane, kind, h: HGT[kind], obj: null, thrown: true, landAt: S.t + 0.75, fly: { t: 0, dur: 0.75, fs: S.th.s, fx: S.th.x } }
  const k = S.course.items.findIndex(o => o.s > s); S.course.items.splice(k < 0 ? S.course.items.length : k, 0, it); S.thrown.push(it)
  S.events.push(['throw', +S.t.toFixed(2), kind, lane, +(s - y.s).toFixed(1)])
  if (!S.sim) { makeItem(it); sfx('leap', { vol: 0.7, rate: 0.8 }); if (!S.thrownSeen) { S.thrownSeen = 1; oops(L[lang].thrown[kind]) } }
}
function scatter() {
  if (S.sim) return
  const th = S.th
  for (let i = 0; i < CRUMBS; i++) S.crumbs.push({ x: th.x, y: 1.2, z: -th.s, vx: (Math.random() - 0.5) * 7, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.3) * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 20 })
  // 周りの四本足の鹿が一斉に来る
  for (let i = 0; i < 26; i++) {
    const tgtx = clamp(th.x + (Math.random() - 0.5) * 4.5, -3, 3), tgtz = -th.s + (Math.random() - 0.5) * 5
    const fromBack = Math.random() < 0.55, sx = (Math.random() - 0.5) * 6
    S.swarm.push(herd.add({ x: sx, z: tgtz + (fromBack ? 1 : -1) * (8 + Math.random() * 14), yaw: 0, pose: 'run0', s: 1.0 + Math.random() * 0.35, tint: 0.88 + Math.random() * 0.2, tx: tgtx, tz: tgtz, delay: 0.3 + Math.random() * 1.2, ph: Math.random() * 8 }))
  }
}
function end() {
  if (S.over) return; S.over = true
  const r = { caught: S.caught, time: S.caught ? +(S.catchT - GO_T).toFixed(1) : null, minGap: +Math.max(0, S.minGap).toFixed(1), tricks: Object.values(S.tricks).reduce((a, b) => a + b, 0), kinds: { ...S.tricks }, perfect: S.perfect, stumbles: S.you.stumbles, forks: `${S.forksRight}/${S.forksSeen}`, t: +S.t.toFixed(1) }
  r.score = r.caught ? 2000 - r.time * 10 : Math.round(1000 - r.minGap * 20 + r.tricks * 10 - r.stumbles * 8)
  r.rank = r.caught ? (r.time < 48 ? 5 : 4) : r.score < 700 ? 0 : r.minGap > 14 ? 1 : r.minGap > 6 ? 2 : 3
  S.result = r; window.__ndFResult = r
  if (S.sim) return
  if (!S.photo) { try { stage.render(); S.photo = renderer.domElement.toDataURL('image/jpeg', 0.82) } catch (e) {} }
  for (const id of ['#gap', '#rope', '#pad', '#pounce', '#hint', '#thmark']) $(id).hidden = true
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
  $('#rstamps').innerHTML = ['jump', 'slide', 'vault', 'wall'].map(k => `<div class="${r.kinds[k] ? '' : 'zero'}"><b>${L[lang].tricks[k][0]}</b>${r.kinds[k]}</div>`).join('')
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
    g.textAlign = 'left'; g.fillStyle = '#fff3d6'; g.font = '900 60px "Hiragino Mincho ProN","Yu Mincho",serif'; g.fillText(T('title'), 70, 1010)
    g.font = '900 104px "Hiragino Mincho ProN",serif'; g.fillStyle = r.caught ? '#f0d38c' : '#e9dcc0'; g.fillText(r.caught ? `${T('got')} ${r.time}s` : `${T('lost')} ${r.minGap}m`, 70, 1140)
    let x = 70; for (const k of ['jump', 'slide', 'vault', 'wall']) { g.strokeStyle = '#c8321e'; g.lineWidth = 6; g.fillStyle = '#fff8e6'; g.fillRect(x, 1190, 76, 76); g.strokeRect(x, 1190, 76, 76); g.fillStyle = '#c8321e'; g.font = '900 52px "Hiragino Mincho ProN",serif'; g.fillText(L[lang].tricks[k][0], x + 12, 1248); g.fillStyle = '#fff3d6'; g.font = '700 44px sans-serif'; g.fillText(String(r.kinds[k]), x + 90, 1245); x += 240 }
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
function render() {
  const now = performance.now(), rdt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now
  if (S) {
    const y = S.you, th = S.th, slowK = !S.sim && S.slow > 0 ? (S.caught ? 0.35 : 0.4) : 1, adt = rdt * slowK
    // 区切りの出し入れ
    for (const c of S.course.ch) { const near = c.s0 < y.s + 125 && c.s0 + CH > y.s - 12; if (near && !c.built) build(c); else if (!near && c.built) unbuild(c) }
    // 鹿
    const sp = S.preview ? 10 : y.v
    deer.root.position.set(y.x, y.y, -y.s)
    let roll = 0
    if (y.st === 'wall') { play(deer, 'a', 'run', 0.08, 1.35); roll = -Math.sign(y.lane) * 0.85 }
    else if (y.st === 'stumble') play(deer, 'a', 'roll', 0.06, 1.3)
    else if (y.st === 'slide') play(deer, 'a', 'slide', 0.06, 1)
    else if (y.st === 'vault') play(deer, 'a', 'vault', 0.06, 1.25)
    else if (y.st === 'jump') play(deer, 'a', 'jump', 0.08, 1)
    else if (y.st === 'pounce') play(deer, 'a', S.th.st === 'knock' ? 'yes' : 'jump', 0.1, 1)
    else if (S.caught) play(deer, 'a', 'yes', 0.3, 1)
    else if (th.st === 'roof' && y.v < 1) play(deer, 'a', 'idle', 0.3, 1)
    else play(deer, 'a', 'run', 0.15, clamp(sp / 9, 0.3, 1.6))
    if (S.caught && S.t - S.catchT > 0.7) { y.st = 'done'; play(deer, 'a', S.t - S.catchT > 1.6 ? 'dance' : 'yes', 0.3, 1) }
    deer.root.rotation.set(y.st === 'pounce' ? 0.55 : 0, Math.PI, roll)
    deer.mixer.update(adt)
    // 足音（走りの1周に2歩）
    const a = deer.acts.run
    if (deer.cur.a === 'run' && !S.preview) { const ph = (a.time / a.getClip().duration) * 2 % 1; if (ph < stepPh) sfx('hoof', { vol: 0.35 + clamp((sp - 9) / 10, 0, 0.3), rate: 1.0 + Math.random() * 0.1 }); stepPh = ph }
    // 泥棒
    thief.root.position.set(th.x, th.y, -th.s)
    if (th.st === 'climb') play(thief, 'a', 'climb', 0.15, 1.1)
    else if (th.st === 'roof') { play(thief, 'a', th.roofT > 0.6 ? 'eat' : 'idle', 0.25, 1) }
    else if (S.caught) { play(thief, 'a', S.t - S.catchT < 1.3 ? 'knock' : 'no', 0.2, 1) }
    else if (th.air) play(thief, 'a', 'jump', 0.08, 1)
    else play(thief, 'a', 'runL', 0.12, clamp(th.v / 9.5, 0.3, 1.6))
    const upper = !S.caught && th.st === 'run' && !th.air ? (th.throwing > 0 ? 'throwU' : 'carryU') : null
    if (upper !== thief.cur.u) { if (thief.cur.u) thief.acts[thief.cur.u].fadeOut(0.12); if (upper) { const u = thief.acts[upper]; u.reset().fadeIn(0.12).play(); u.timeScale = upper === 'throwU' ? 1.6 : 1.4 } thief.cur.u = upper }
    // 走りの下半身と上半身で別の動きを流す（全身のアニメに変わったら上半身は止める）
    const faceBack = th.st === 'roof' || th.throwing > 0
    th.yaw += ((faceBack ? 0 : Math.PI - (th.turn || 0) * 0.45) - th.yaw) * Math.min(1, rdt * (th.throwing > 0 ? 8 : 4))
    thief.root.rotation.set(0, th.yaw, th.st === 'run' ? (th.lane * LW - th.x) * -0.08 : 0)
    thief.mixer.update(adt)
    thief.obj.updateMatrixWorld(true)
    if (Math.abs(th.look) > 0.05) turnBone(thief.bones.Head, UP, th.look * (th.yaw > 1.5 ? -1 : 1) * 1.1)
    thief.bundle.visible = !S.caught
    thief.one.visible = th.st === 'roof' && th.roofT > 0.6
    // 投げた物の飛ぶ様子
    for (const it of S.thrown) if (it.obj) {
      if (it.fly) { const f = it.fly.t / it.fly.dur; it.obj.position.set(it.fly.fx + ((it.lane === 9 ? 0 : it.lane * LW) - it.fly.fx) * f, 2.4 * 4 * f * (1 - f) + 1.2 * (1 - f), -(it.fly.fs + (it.s - it.fly.fs) * f)); it.obj.rotation.x = f * 7 }
      else { it.obj.position.set(it.lane === 9 ? 0 : it.lane * LW, 0, -it.s); it.obj.rotation.x = 0 }
    }
    // 観光客
    for (const it of S.course.items) if (it.mixer) it.mixer.update(rdt)
    // 取り返した後: せんべいが散って、鹿が集まる
    if (S.crumbs.length) {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1); let n = 0
      for (const c of S.crumbs) { if (c.y > 0.01 || c.vy > 0) { c.vy -= 9 * adt; c.x += c.vx * adt; c.y = Math.max(0.01, c.y + c.vy * adt); c.z += c.vz * adt; c.r += c.vr * adt; if (c.y <= 0.01) { c.vy = 0; c.vx *= 0.3; c.vz *= 0.3; c.vr = 0 } } e.set(c.r, c.r * 0.5, 0); q.setFromEuler(e); p.set(c.x, c.y, c.z); m4.compose(p, q, one); crumbIM.setMatrixAt(n++, m4) }
      crumbIM.count = n; crumbIM.instanceMatrix.needsUpdate = true
      for (const d of S.swarm) { if ((d.delay -= adt) > 0) continue; const dx = d.tx - d.x, dz = d.tz - d.z, dist = Math.hypot(dx, dz); if (dist > 0.6) { const st = Math.min(dist, 9 * adt); d.x += dx / dist * st; d.z += dz / dist * st; d.yaw = Math.atan2(dx, dz); d.ph += adt * 10; d.pose = 'run' + (Math.floor(d.ph) % 8) } else d.pose = 'eat' + (3 + Math.floor((S.t + d.ph) * 4) % 2) }
    }
    // 土ぼこり
    for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.t += rdt; d.m.position.x += d.vx * rdt; d.m.position.y += d.vy * rdt; d.m.position.z += d.vz * rdt; d.m.material.opacity = 0.6 * (1 - d.t / 0.7); d.m.scale.setScalar(1 + d.t * 3); if (d.t > 0.7) { scene.remove(d.m); dust.splice(i, 1) } }
    // カメラ: 低く・後ろから。速いほど広角、技が決まると一瞬寄る
    const k = clamp((sp - 9) / 6, 0, 1)
    S.punch = Math.max(0, (S.punch || 0) - rdt * 3); S.shake = Math.max(0, (S.shake || 0) - rdt * 1.5)
    const endCam = S.caught ? Math.min(1, (S.t - S.catchT) / 1.2) : th.st === 'roof' || th.st === 'climb' ? 1 : 0
    const sh = (S.shake || 0) * 0.25, bob = S.preview ? 0 : Math.sin(now / 1000 * sp * 1.25) * 0.04 * k
    S.camK = (S.camK ?? 0.55) + ((forkAt(y.s - 6) || forkAt(y.s + 3) ? 0.86 : 0.55) - (S.camK ?? 0.55)) * Math.min(1, rdt * 5)
    let cx = y.x * S.camK + (Math.random() - 0.5) * sh, cy = 2.75 + y.y * 0.6 - 0.35 * k + bob + (Math.random() - 0.5) * sh, cz = -y.s + 5.6 - 0.8 * k - (S.punch || 0) * 1.4
    let lx = y.x * 0.35, ly = 1.05 + y.y * 0.3, lz = -y.s - 14
    if (S.preview) { cx = -0.1; cy = 1.0; cz = -y.s - 10.5; lx = -0.05; ly = 1.75; lz = -y.s - 1 }
    if (endCam > 0) {
      // 取り返した: 泥棒の前から振り返って撮る／逃げられた: 鹿の横から屋根を見上げる
      const ex = S.caught ? clamp(-th.x * 0.4, -1.8, 1.8) : clamp(y.x - 0.9, -2.6, 2.6), ey = S.caught ? 1.9 : 0.9, ez = S.caught ? -th.s - 4.6 : -y.s + 2.4
      cx += (ex - cx) * endCam; cy += (ey - cy) * endCam; cz += (ez - cz) * endCam
      const tlx = S.caught ? th.x * 0.6 : th.x * 0.85 + y.x * 0.15, tly = S.caught ? 0.9 : th.y + 0.9, tlz = S.caught ? -th.s + 1.0 : -th.s
      lx += (tlx - lx) * endCam; ly += (tly - ly) * endCam; lz += (tlz - lz) * endCam
    }
    if (window.__ndF && window.__ndF.cam) { const c = window.__ndF.cam(y, th); cx = c[0]; cy = c[1]; cz = c[2]; lx = c[3]; ly = c[4]; lz = c[5] }
    camera.position.set(cx, cy, cz); camera.lookAt(lx, ly, lz)
    camera.rotation.z += y.st === 'wall' ? Math.sign(y.lane) * 0.1 : 0
    const fov = S.preview ? 36 : 66 + 18 * k - 10 * (S.punch || 0) - (S.caught ? 8 : 30) * endCam
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix() }
    pagoda.position.set(70, -6, -y.s - 330)
    Snd.ctx && Snd.loops.wind && Snd.loops.wind.g && Snd.loops.wind.g.gain.setTargetAtTime(S.preview || S.over ? 0.0001 : 0.05 + 0.4 * k, Snd.ctx.currentTime, 0.2)
    drawFx(k, rdt)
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
  const cx = W / 2, cy = H * 0.42, D = Math.hypot(W, H) * 0.6
  fxg.strokeStyle = `rgba(255,250,235,${0.22 + 0.45 * k})`; fxg.lineCap = 'round'
  for (const s of streaks) {
    s.r += dt * s.sp * (0.8 + 2.2 * k); if (s.r > 1) { s.r = 0.25 + Math.random() * 0.2; s.a = Math.random() * Math.PI * 2 }
    const r0 = D * s.r, r1 = r0 + D * (0.05 + 0.12 * k) * s.r
    fxg.lineWidth = 1 + 2 * s.r; fxg.beginPath(); fxg.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0 * 0.8); fxg.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1 * 0.8); fxg.stroke()
  }
}
function drawUI() {
  const g = Math.max(0, S.gap), y = S.you
  $('#gapn').textContent = g < 10 ? g.toFixed(1) : Math.round(g)
  $('#gap').classList.toggle('near', g < 6)
  const W = Math.min(innerWidth * 0.62, 260) - 14
  $('#rme').style.left = (clamp(y.s / S_GOAL, 0, 1) * W) + 'px'; $('#rth').style.left = (clamp(S.th.s / S_GOAL, 0, 1) * W) + 'px'
  // 遠くの泥棒の目印（頭の上の小さな金の印）
  const mk = $('#thmark'), mp = project(camera, stage.cv, S.th.x, S.th.y + 2.15, -S.th.s)
  const showMk = g > 14 && S.th.st === 'run' && mp.y > 120 && mp.y < innerHeight - 60
  mk.hidden = !showMk; if (showMk) { mk.style.left = mp.x + 'px'; mk.style.top = mp.y + 'px' }
  const pz = $('#pounce'), can = canPounce(TUNE.reach - 0.8) && !S.caught
  if (can) { const p = project(camera, stage.cv, S.th.x, S.th.y + 1.1, -S.th.s); pz.hidden = false; pz.style.left = p.x + 'px'; pz.style.top = p.y + 'px' } else pz.hidden = true
  // 最初の3つの障害の前だけ、はらう向きを出す
  const tut = S.course.tut, nx = tut.find(it => it.s > y.s && it.s - y.s < 22)
  if (nx && !S.caught) { const map = { taru: ['up', 'h1'], sao: ['down', 'h2'], tourist: ['side', 'h3'], kago: ['side', 'h3'] }[nx.kind]; hint(ARROW[map[0]], T(map[1])) }
  else { const fk = S.course.forks[0]; if (fk && !fk.done && fk.s0 - y.s < 45 && fk.s0 - y.s > 0 && S.t < 40) hint(ARROW.side, T('h4')); else hint() }
}

const dbg = loop(update, render)
$('#start').addEventListener('click', () => start())
$('#retry').addEventListener('click', () => { Snd.init(); start() })
start(5, { preview: true }); show('title'); hideLoad()

// ---- 人の速さの bot（検査用） ----
// 見てから手が動くまで 0.4〜0.75 秒。はらう瞬間は狙いから ±σ 秒ずれる
// trick: 技で越える列を選ぶ・端の荷車は壁走り／run: 技を使わず左右によけるだけ／idle: 何もしない
// noread: 技は使うが分かれ道を読まない／novice: 初めての人（遅い・ずれが大きい・壁走りを知らない時がある・読み違い）
function makeBot(mode, seed) {
  const R = rng(seed * 7 + 3), plan = new Set(), pend = []
  const cfg = { trick: { rt: [0.4, 0.7], sd: 0.13, wall: 1, read: 0.92 }, noread: { rt: [0.4, 0.7], sd: 0.13, wall: 1, read: 0 }, novice: { rt: [0.5, 0.9], sd: 0.16, wall: 0.5, read: 0.8, miss: 0.05 }, run: { rt: [0.4, 0.7], sd: 0.13, wall: 0, read: 0.92, notrick: 1 } }[mode] || {}
  let want = 0, wantAt = 0, laneT = 0, next = 0, lastRowS = -1
  const lq = []
  const gauss = () => (R() + R() + R() - 1.5) * 1.15
  const rt = () => cfg.rt[0] + R() * (cfg.rt[1] - cfg.rt[0])
  const setLane = (L, at, afterS = -1) => { lq.push({ L, at, afterS }) }
  return dt => {
    if (mode === 'idle' || S.t < GO_T) return
    const y = S.you, v = Math.max(3, y.v)
    // 決めた車線へ（前の列を越えてから・1段ずつ）
    while (lq.length && S.t >= lq[0].at && y.s > lq[0].afterS) { const q0 = lq.shift(); want = q0.L; wantAt = q0.at }
    if (S.t >= wantAt && y.lane !== want && S.t >= laneT && y.st !== 'stumble') { act(want > y.lane ? 'right' : 'left'); laneT = S.t + 0.13 }
    // はらう: 障害までの時間が狙いになったら
    for (let j = pend.length - 1; j >= 0; j--) { const p = pend[j]; if (S.t < p.at) continue; const tau = (p.it.s - y.s) / v; if (tau <= p.tau) { pend.splice(j, 1); act(p.dir) } else if (p.it.s < y.s) pend.splice(j, 1) }
    if (canPounce(TUNE.reach - 0.8) && !plan.has('p')) { plan.add('p'); pend.push({ it: { s: 1e9 }, tau: 1e12, dir: 'up', at: S.t + rt() }); const t0 = S.t; plan.pt = t0 }
    if (plan.has('p') && S.t - plan.pt > 1.5) plan.delete('p')
    if (S.t < next) return
    next = S.t + 0.1
    // 分かれ道
    for (const k of S.course.forks) {
      if (plan.has(k) || k.s0 < y.s) continue
      if (cfg.read && k.cued && S.gap < 45 && S.t > k.cued + 0.05) { plan.add(k); setLane(R() < cfg.read ? k.side : (k.feint ? -k.side : (R() < 0.5 ? k.side : -k.side)), S.t + rt()) }
      else if (k.s0 - y.s < (cfg.read ? 14 : 28)) { plan.add(k); setLane(y.lane === 0 ? (R() < 0.5 ? -1 : 1) : y.lane, S.t + rt()) }
    }
    // 列を見て決める
    const rows = new Map()
    for (const it of S.course.items) { if (it.s <= y.s + 1) continue; if (it.s > y.s + 34) break; if (plan.has(it) || (it.landAt && S.t < it.landAt - 0.6)) continue; const key = Math.round(it.s * 2); if (!rows.has(key)) rows.set(key, []); rows.get(key).push(it) }
    for (const row of rows.values()) {
      for (const it of row) plan.add(it)
      const s = row[0].s, fk = forkAt(s), at = S.t + rt()
      if (cfg.miss && R() < cfg.miss) continue
      const full = row.find(it => it.lane === 9)
      if (full) { if (!cfg.notrick) pend.push({ it: full, tau: 0.4 + gauss() * cfg.sd, dir: 'down', at }); lastRowS = s; continue }
      const lanes = fk ? [-1, 1] : [-1, 0, 1], score = {}, cur = lq.length ? lq[lq.length - 1].L : want
      for (const L of lanes) {
        const it = row.find(o => o.lane === L), need = it ? NEED[it.kind] : null
        let sc = !it ? 1 : need === 'jump' ? 2 : need === 'vault' ? 2.4 : need === 'wall' || need === 'block' ? (Math.abs(L) === 1 && wallSide(s) && cfg.wall && R() < cfg.wall ? 3 : -9) : -9
        if (cfg.notrick && it) sc = -9
        sc -= Math.abs(L - cur) * 0.7
        if (fk && Math.sign(L) !== Math.sign(cur)) sc -= 20
        score[L] = sc
      }
      const best = +Object.keys(score).sort((a, b) => score[b] - score[a])[0]
      const plannedLane = lq.length ? lq[lq.length - 1].L : want
      if (best !== plannedLane) setLane(best, at, lastRowS + 0.3)
      lastRowS = s
      const it = row.find(o => o.lane === best); if (!it || cfg.notrick) continue
      const need = NEED[it.kind], half = need === 'wall' || need === 'block' ? 0.5 : need === 'vault' ? 0.36 : 0.31
      pend.push({ it, tau: half + gauss() * cfg.sd, dir: 'up', at })
    }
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
  dbg, get S() { return S }, sim, act, TUNE, deer, thief, THREE, start, renderer,
  autoplay: (mode = 'trick', seed = 1) => { if (S) S.bot = makeBot(mode, seed) },
  until: (kind, max = 9000) => { for (let i = 0; i < max && S && !S.over; i++) { const n = S.events.length; update(1 / 60); if (S.events.slice(n).some(e => e[0] === kind)) { render(); return true } } render(); return false },
  run: n => { for (let i = 0; i < n && S && !S.over; i++) update(1 / 60); render() },
  world: () => S ? { s: S.you.s, x: S.you.x, lane: S.you.lane, y: S.you.y, st: S.you.st, v: S.you.v, gap: S.gap, tricks: { ...S.tricks }, over: S.over, t: S.t, caught: S.caught } : null,
  endNow: () => { if (S) S.endAt = S.t + 0.01 },
}
window.__ndFReady = true
