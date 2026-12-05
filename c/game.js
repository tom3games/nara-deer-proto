// 試作C「鹿の大行列」: 鹿せんべいを持った観光客になって歩くと、鹿が後ろに一列でついてくる。自分の行列にぶつかったら群がられて終わり
import { THREE, makeStage, addPark, addShadows, loadDeer, Herd, guards, clamp, rng, $, show, hideLoad, loop, project } from '../shared/common.js'
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js'
import { clone as skClone } from '../lib/utils/SkeletonUtils.js'
window.__jsUp = true
guards()

// ---- 文言 ----
const L = {
  ja: { sub: '鹿せんべいを持った観光客', name: '鹿の<br>大行列', k1: 'スティック', v1: '触った所から、なぞった向きへ歩く', k2: '行列', v2: '近くの鹿が後ろに一列でつく。長いほど良い', k3: 'アウト', v3: '自分の行列にぶつかる・立ち止まると群がられる', start: '歩きだす', credit: '鹿・人の3D: Quaternius（CC0）。音: Wikimedia Commons ほか（CC0）。奈良の鹿は国の天然記念物。鹿せんべい以外は与えない。', tLeft: '閉園まで', tBest: '最長', tLine: '頭の行列', cut: 'もうないよ', head: '頭', retry: 'もう一回', back: '試作の一覧へ', loading: '奈良公園へ',
    hint: '画面のどこかを押して、行きたい向きへなぞる', stop: '止まると群がられる', near: '行列が近い', hitSelf: '自分の行列にぶつかった', hitStop: '立ち止まって群がられた', closed: '閉園の時間', cutMsg: n => `${n}頭が帰っていった`, spot: (n, k) => `${n}の前を${k}頭で通った`, spotWait: n => `${n}まで あと少し`, rtitle: '最長の行列', cap: (n, s) => s ? `${s}の前で ${n}頭` : `奈良公園で ${n}頭`, note: (s, c) => `名所の写真 ${s}枚・もうないよ ${c}回`,
    ranks: ['ひとりで散歩', 'ちょっとした行列', '参道の行列', '奈良公園名物', '鹿の大行列'], spots: { gate: '南大門', ukimi: '浮見堂', stall: 'せんべい売り場' }, share: n => `鹿せんべいを持って奈良公園を歩いたら、${n}頭の鹿が後ろに並んだ`, group: '群れごとついてきた', kid: '子鹿が走ってきた', boss: 'ボス鹿が並んだ（列が太くなる）' },
  en: { sub: 'A tourist holding deer crackers', name: 'The Great<br>Deer Parade', k1: 'Stick', v1: 'Press anywhere and drag to walk', k2: 'Parade', v2: 'Nearby deer line up behind you. Longer is better.', k3: 'Out', v3: 'Bump into your own line, or stand still and get mobbed', start: 'Start walking', credit: '3D: Quaternius (CC0). Sounds: Wikimedia Commons etc. (CC0). Nara deer are protected; feed them deer crackers only.', tLeft: 'Closes in', tBest: 'Best', tLine: 'deer in line', cut: 'All gone', head: '', retry: 'Again', back: 'All prototypes', loading: 'To Nara Park',
    hint: 'Press anywhere and drag the way you want to go', stop: 'Stand still and they mob you', near: 'Line close by', hitSelf: 'You walked into your own line', hitStop: 'You stood still and got mobbed', closed: 'The park is closing', cutMsg: n => `${n} deer went home`, spot: (n, k) => `Passed ${n} with ${k} deer`, spotWait: n => `Almost at ${n}`, rtitle: 'Longest parade', cap: (n, s) => s ? `${n} deer at ${s}` : `${n} deer in Nara Park`, note: (s, c) => `Landmark photos ${s} / "All gone" ${c}`,
    ranks: ['A quiet walk', 'A small line', 'A path parade', 'Nara Park sight', 'The Great Deer Parade'], spots: { gate: 'Nandaimon', ukimi: 'Ukimido', stall: 'the cracker stand' }, share: n => `I walked through Nara Park with deer crackers and ${n} deer lined up behind me.`, group: 'A whole herd joined', kid: 'A fawn came running', boss: 'The big stag joined (the line gets wider)' },
}
let lang = /^ja/.test(navigator.language || 'ja') ? 'ja' : 'en'
try { const q = new URLSearchParams(location.search).get('lang'); if (q === 'en' || q === 'ja') lang = q } catch (e) {}
const T = k => L[lang][k]
function applyLang() { document.documentElement.lang = lang; for (const el of document.querySelectorAll('[data-t]')) { const v = L[lang][el.dataset.t]; if (typeof v === 'string') el.innerHTML = v } $('#lang').textContent = lang === 'ja' ? 'EN' : 'JA' }
applyLang()
$('#lang').addEventListener('click', () => { lang = lang === 'ja' ? 'en' : 'ja'; applyLang(); if (S && S.over) fillResult() })
let muted = false
$('#mute').addEventListener('click', () => { muted = !muted; Snd.setMute(muted); $('#mutewave').style.opacity = muted ? 0 : 1 })

// ---- 舞台 ----
const ARENA = 24, DUR = 120, SP = 0.95, GAP0 = 1.5, WALK = 3.4
const stage = makeStage({ fov: 50, far: 260, fog: [0xd6e4e0, 70, 170] })
const { scene, camera, renderer } = stage
addPark(scene, { radius: 60, trees: 120, spread: 1.7, tscale: 0.9, seed: 21 })
const lam = c => new THREE.MeshLambertMaterial({ color: c })
// 柵（石の縁）
{
  const geo = new THREE.BoxGeometry(1.1, 0.5, 0.5), N = 120, im = new THREE.InstancedMesh(geo, lam(0x9a968a), N)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1)
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; p.set(Math.cos(a) * (ARENA + 0.6), 0.25, Math.sin(a) * (ARENA + 0.6)); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a); m.compose(p, q, s); im.setMatrixAt(i, m) }
  scene.add(im)
}
// 障害物（丸い当たり）と名所
const OBS = []
const POND = { x: -10, z: -6, r: 5.2 }
{
  const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 40).rotateX(-Math.PI / 2), lam(0x5f8fa0)); pond.position.set(POND.x, 0.03, POND.z); scene.add(pond)
  const rim = new THREE.Mesh(new THREE.RingGeometry(POND.r, POND.r + 0.4, 40).rotateX(-Math.PI / 2), lam(0x8d877a)); rim.position.set(POND.x, 0.04, POND.z); scene.add(rim)
  // 浮見堂（池の上の六角堂）
  const g = new THREE.Group(); g.position.set(POND.x, 0, POND.z)
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.8, 6), lam(0x8b3a28)); p.position.set(Math.cos(a) * 1.3, 0.9, Math.sin(a) * 1.3); g.add(p) }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.2, 6), lam(0x3f3832)); roof.position.y = 2.3; g.add(roof)
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.15, 6), lam(0x6b4a30)); fl.position.y = 0.2; g.add(fl)
  scene.add(g)
  OBS.push({ x: POND.x, z: POND.z, r: POND.r + 0.3, kind: 'pond' })
  // 南大門（北の奥）
  const gate = new THREE.Group(); gate.position.set(4, 0, -ARENA + 1.5); const red = lam(0xa8452c), dk = lam(0x3b302a)
  for (const x of [-3, -1, 1, 3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), red); p.position.set(x, 2.1, 0); gate.add(p) }
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.5, 1.6), red); b1.position.y = 4; gate.add(b1)
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 3.2), dk); r1.position.y = 4.6; gate.add(r1)
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.6, 2.4), dk); r2.position.y = 5.5; gate.add(r2)
  scene.add(gate)
  for (const x of [-3, -1, 1, 3]) OBS.push({ x: 4 + x, z: -ARENA + 1.5, r: 0.5, kind: 'pillar' })
  // せんべい売り場
  const st = new THREE.Group(); st.position.set(12, 0, 9); const wood = lam(0x7a5233)
  const tb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.2), wood); tb.position.y = 0.45; st.add(tb)
  const cv = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 1.8), lam(0xb3392b)); cv.position.y = 2.1; st.add(cv)
  for (const [x, z] of [[-1.3, -0.7], [1.3, -0.7], [-1.3, 0.7], [1.3, 0.7]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.08), wood); p.position.set(x, 1.05, z); st.add(p) }
  scene.add(st); OBS.push({ x: 11.4, z: 9, r: 1.1, kind: 'stall' }, { x: 12.6, z: 9, r: 1.1, kind: 'stall' })
  // 石灯籠
  const stone = lam(0x9d978a)
  for (const [x, z] of [[-2, 10], [2, 10], [-2, 4], [2, 4], [8, -10], [8, -4], [-16, 12], [16, -14], [-6, -18], [14, 18]]) {
    const g2 = new THREE.Group(); g2.position.set(x, 0, z)
    for (const [geo, y] of [[new THREE.CylinderGeometry(0.34, 0.4, 0.3, 6), 0.15], [new THREE.CylinderGeometry(0.13, 0.15, 1.0, 6), 0.8], [new THREE.BoxGeometry(0.42, 0.42, 0.42), 1.5], [new THREE.ConeGeometry(0.6, 0.4, 6), 1.92]]) { const m = new THREE.Mesh(geo, stone); m.position.y = y; g2.add(m) }
    scene.add(g2); OBS.push({ x, z, r: 0.45, kind: 'lantern' })
  }
}
const SPOTS = [{ id: 'gate', x: 4, z: -ARENA + 5, r: 3.2 }, { id: 'ukimi', x: POND.x + POND.r + 2.2, z: POND.z, r: 2.8 }, { id: 'stall', x: 12, z: 11.8, r: 2.6 }]
for (const sp of SPOTS) { const ring = new THREE.Mesh(new THREE.RingGeometry(sp.r - 0.25, sp.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.55, depthWrite: false })); ring.position.set(sp.x, 0.05, sp.z); scene.add(ring); sp.ring = ring }

// ---- 素材 ----
const baked = await loadDeer('../')
const herd = new Herd(scene, baked, 320)
const shadows = addShadows(scene, 320)
const gl = new GLTFLoader()
const loadGLB = url => fetch(url).then(r => r.arrayBuffer()).then(ab => new Promise((ok, ng) => gl.parse(ab, url.replace(/[^/]*$/, ''), ok, ng)))
const [manG, womanG] = await Promise.all([loadGLB('../assets/people/man.glb'), loadGLB('../assets/people/woman.glb')])
const PEOPLE = [manG, womanG].map(g => { const bb = new THREE.Box3().setFromObject(g.scene), sz = new THREE.Vector3(); bb.getSize(sz); g.scene.traverse(o => { if (o.isMesh) o.frustumCulled = false }); return { g, sc: 1.7 / sz.y, clips: Object.fromEntries(g.animations.map(a => [a.name, a])) } })
function person(who) {
  const P = PEOPLE[who], o = skClone(P.g.scene); o.scale.setScalar(P.sc); scene.add(o)
  const mixer = new THREE.AnimationMixer(o), acts = {}; for (const n of ['Idle', 'Walk', 'Wave', 'HitRecieve']) if (P.clips[n]) acts[n] = mixer.clipAction(P.clips[n])
  return { o, mixer, acts, cur: null, play(n) { if (this.cur === n || !this.acts[n]) return; if (this.cur) this.acts[this.cur].fadeOut(0.2); this.acts[n].reset().fadeIn(0.2).play(); this.cur = n } }
}
// 鹿せんべいの束（証紙の帯で束ねた10枚）を手に持つ。見えるように少し大きく
function bundle() {
  const g = new THREE.Group(), r = 0.16
  for (let i = 0; i < 8; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.035, 14), lam(i % 2 ? 0xcfa45c : 0xc39548)); d.position.y = i * 0.037; g.add(d) }
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, r * 2.06), lam(0xf4ecd8)); band.position.y = 0.13; g.add(band)
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.32, 0.03), lam(0xb3392b)); line.position.y = 0.13; g.add(line)
  return g
}
const me = person(0)
const hand = me.o.getObjectByName('Wrist.R') || me.o.getObjectByName('LowerArm.R')
const bun = bundle(); bun.rotation.x = Math.PI / 2
if (hand) { const s = 1 / me.o.scale.x; bun.scale.setScalar(s * 1.5); bun.position.set(0, 0.12 * s, 0); hand.add(bun) } else { bun.position.set(0.3, 1.1, 0.2); me.o.add(bun) }
// ほかの観光客（ゆっくり歩く障害物）
const TOURISTS = [[-4, 14, 0.5], [9, -16, -0.6], [-15, -14, 0.7], [16, 2, -0.5]].map(([x, z, v], i) => { const p = person(1 - (i % 2)); p.play('Walk'); return { p, x, z, vx: v, vz: 0, home: [x, z] } })
for (const t of TOURISTS) OBS.push(t.obs = { x: t.x, z: t.z, r: 0.55, kind: 'tourist' })

// ---- 音 ----
Snd.def({ ok: '../snd/ok.mp3', ng: '../snd/ng.mp3', step: ['../snd/step1.mp3', '../snd/step2.mp3'], crunch: ['../snd/e_crunch1.mp3', '../snd/e_crunch2.mp3', '../snd/e_crunch3.mp3'], bonk: '../snd/e_bonk.mp3' })
const sfx = (n, o) => { if (S && !S.sim) Snd.play(n, o) }

// ---- 鹿 ----
// 普通・子鹿（速く走ってくる・小さく白っぽい）・群れ（4〜5頭がまとめてつく。そのぶん曲がりにくい）・ボス（大きく黒っぽい。列が太くなり、当たりやすい）
const KIND = {
  norm: { notice: 4.6, run: 3.8, s: 1.18, r: 0.42, col: null },
  kid: { notice: 6.5, run: 6.0, s: 0.82, r: 0.34, col: [1.25, 1.18, 1.05] },
  herd: { notice: 4.2, run: 3.4, s: 1.12, r: 0.42, col: [0.95, 0.88, 0.8] },
  boss: { notice: 4.0, run: 3.2, s: 1.75, r: 0.78, col: [0.62, 0.56, 0.5] },
}
let S = null
function addDeer(kind, x, z, grp = 0) {
  const K = KIND[kind]
  const d = { kind, K, x, z, yaw: S.R() * 6.28, st: 'wander', t: S.R() * 2, tx: x, tz: z, grp, ph: S.R() * 8, grace: 0, inst: null, sx: 0, sz: 0 }
  if (!S.sim) d.inst = herd.add({ x, z, yaw: d.yaw, pose: 'idle', s: K.s * (0.95 + S.R() * 0.1), tint: 0.92 + S.R() * 0.14, color: K.col ? new THREE.Color(...K.col) : null })
  S.deer.push(d); return d
}
function freeSpot() {
  for (let k = 0; k < 40; k++) {
    const a = S.R() * 6.283, r = Math.sqrt(S.R()) * (ARENA - 2), x = Math.cos(a) * r, z = Math.sin(a) * r
    if (Math.hypot(x - S.px, z - S.pz) < 7) continue
    if (OBS.some(o => Math.hypot(x - o.x, z - o.z) < o.r + 1)) continue
    return [x, z]
  }
  return [0, -ARENA + 4]
}
function spawn() {
  const r = S.R(), [x, z] = freeSpot()
  if (r < 0.14) { const g = ++S.grp, n = 4 + Math.floor(S.R() * 2); for (let i = 0; i < n; i++) addDeer('herd', x + (S.R() - 0.5) * 2, z + (S.R() - 0.5) * 2, g) }
  else if (r < 0.3) addDeer('kid', x, z)
  else if (r < 0.37) addDeer('boss', x, z)
  else addDeer('norm', x, z)
}

// ---- 開始・終わり ----
function start(seed, opt = {}) {
  herd.deer.length = 0
  seed = seed ?? (Date.now() & 0xffffff)
  S = { R: rng(seed), seed, t: 0, left: DUR, px: 0, pz: 6, vx: 0, vz: 0, face: Math.PI, deer: [], line: [], trail: [{ x: 0, z: 6, d: 0 }], td: 0, best: 0, idleT: 0, over: false, sim: !!opt.sim, preview: !!opt.preview, inp: { x: 0, y: 0 }, grp: 0, spots: 0, spotSeen: {}, cuts: 0, cutT: 0, camx: 0, camz: 6, camd: 20, photo: null, photoCap: '', snapAt: -1, events: [], why: '' }
  for (let i = 0; i < 46; i++) spawn()
  if (opt.preview) { for (let i = 0; i < 14; i++) { const d = S.deer[i]; S.line.push(d); d.st = 'line' } for (let i = 0; i < 40; i++) S.trail.push({ x: Math.sin(i * 0.3) * 3, z: 6 + i * 0.5, d: i * 0.55 }); S.trail.reverse(); S.trail.forEach((p, i) => p.d = i * 0.55); S.td = S.trail[S.trail.length - 1].d; S.px = S.trail[S.trail.length - 1].x; S.pz = S.trail[S.trail.length - 1].z; placeLine(1, true); return }
  if (!S.sim) {
    Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.28); Snd.loop('wind', '../snd/wind.mp3', 0.08)
    show('none'); for (const id of ['#hud', '#pad', '#count', '#cut']) $(id).hidden = false; $('#topbtn').hidden = true
    hint(T('hint')); S.hintT = 6; setCount()
  }
}
function hint(t) { const h = $('#hint'); h.innerHTML = t || ''; h.hidden = !t }
function msg(t, ms = 900, small = '') { const m = $('#msg'); m.innerHTML = t + (small ? `<small>${small}</small>` : ''); m.classList.add('on'); clearTimeout(msg.t); msg.t = setTimeout(() => m.classList.remove('on'), ms) }
function warn(t) { const w = $('#warn'); if (t) { w.textContent = t; w.classList.add('on') } else w.classList.remove('on') }
function setCount() { $('#cnum').textContent = S.line.length; $('#best').textContent = S.best }
// 終わり: 鹿たちがせんべいを持った人に群がる（暗くしない・止めない）
function out(why) {
  if (S.over) return
  S.over = true; S.why = why; S.events.push(['out', +S.t.toFixed(2), why, S.line.length])
  for (const d of S.line) { d.st = 'mob'; d.t = 0; const a = S.R() * 6.283, r = 0.7 + S.R() * 1.4; d.tx = S.px + Math.cos(a) * r; d.tz = S.pz + Math.sin(a) * r }
  for (const d of S.deer) if (d.st !== 'mob' && Math.hypot(d.x - S.px, d.z - S.pz) < 8) { d.st = 'mob'; const a = S.R() * 6.283, r = 1.5 + S.R() * 2; d.tx = S.px + Math.cos(a) * r; d.tz = S.pz + Math.sin(a) * r }
  S.result = { best: S.best, why, spots: S.spots, cuts: S.cuts, t: Math.round(S.t) }
  window.__ndCResult = S.result
  if (S.sim) return
  sfx(why === 'closed' ? 'ok' : 'ng', { vol: 0.6 }); if (why !== 'closed') sfx('crunch', { vol: 0.7 })
  me.play(why === 'closed' ? 'Wave' : 'HitRecieve')
  for (const id of ['#pad', '#stick', '#cut']) $(id).hidden = true; warn(''); hint('')
  msg(why === 'self' ? T('hitSelf') : why === 'stop' ? T('hitStop') : T('closed'), 1800)
  setTimeout(() => { $('#hud').hidden = true; $('#count').hidden = true; fillResult(); show('result'); $('#topbtn').hidden = false }, 2000)
}
function rankOf(n) { return n >= 80 ? 4 : n >= 50 ? 3 : n >= 25 ? 2 : n >= 8 ? 1 : 0 }
function fillResult() {
  const r = S.result; if (!r) return
  $('#rtitle').textContent = T('rtitle'); $('#rcount').textContent = r.best; $('#rrank').textContent = L[lang].ranks[rankOf(r.best)]
  $('#rnote').textContent = L[lang].note(r.spots, r.cuts)
  if (S.photo) $('#rphoto').src = S.photo
  $('#rcap').textContent = L[lang].cap(S.photoN || r.best, S.photoSpot ? L[lang].spots[S.photoSpot] : '')
}
// 上から見た行列の記念写真（行列ぜんぶが入る高さから）
const topCam = new THREE.PerspectiveCamera(50, 1, 0.5, 300)
function snapTop(spotId) {
  if (S.sim || !S.line.length) return
  let x0 = S.px, x1 = S.px, z0 = S.pz, z1 = S.pz
  for (const d of S.line) { x0 = Math.min(x0, d.x); x1 = Math.max(x1, d.x); z0 = Math.min(z0, d.z); z1 = Math.max(z1, d.z) }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, span = Math.max(x1 - x0, z1 - z0, 8) + 4
  topCam.position.set(cx, span / (2 * Math.tan(25 * Math.PI / 180)), cz + 0.01); topCam.lookAt(cx, 0, cz)
  const rt = new THREE.WebGLRenderTarget(512, 512), c = document.createElement('canvas'); c.width = c.height = 512
  renderer.setRenderTarget(rt); renderer.render(scene, topCam); renderer.setRenderTarget(null)
  const px = new Uint8Array(512 * 512 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 512, 512, px); rt.dispose()
  const g = c.getContext('2d'), img = g.createImageData(512, 512)
  for (let y = 0; y < 512; y++) img.data.set(px.subarray((511 - y) * 2048, (512 - y) * 2048), y * 2048)
  g.putImageData(img, 0, 0)
  S.photo = c.toDataURL('image/jpeg', 0.85); S.photoN = S.line.length; S.photoSpot = spotId || null
}
$('#share').addEventListener('click', async () => {
  const url = location.origin + location.pathname, text = L[lang].share(S.result.best)
  try { if (S.photo && navigator.canShare) { const blob = await (await fetch(S.photo)).blob(), f = new File([blob], 'deer-parade.jpg', { type: 'image/jpeg' }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: text + ' ' + url }); return } } } catch (e) { if (e && e.name === 'AbortError') return }
  window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url), '_blank')
})

// ---- 入力: 触った所に出るスティック ----
const pad = $('#pad'), stick = $('#stick'), knob = stick.firstElementChild, STICK_R = 52; let fp = null
pad.addEventListener('pointerdown', e => {
  if (!S || S.over || fp) return; e.preventDefault()
  fp = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { pad.setPointerCapture(e.pointerId) } catch (er) {}
  stick.hidden = false; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; knob.style.transform = ''
  if (S.hintT > 0) S.hintT = Math.min(S.hintT, 1)
})
pad.addEventListener('pointermove', e => {
  if (!fp || e.pointerId !== fp.id || !S) return
  let dx = e.clientX - fp.x, dy = e.clientY - fp.y; const L2 = Math.hypot(dx, dy)
  if (L2 > STICK_R) { dx = dx / L2 * STICK_R; dy = dy / L2 * STICK_R }
  knob.style.transform = `translate(${dx}px,${dy}px)`
  S.inp = L2 < 8 ? { x: 0, y: 0 } : { x: dx / STICK_R, y: dy / STICK_R }
})
function padUp(e) { if (!fp || e.pointerId !== fp.id) return; fp = null; stick.hidden = true; if (S) S.inp = { x: 0, y: 0 } }
pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', padUp); pad.addEventListener('lostpointercapture', padUp)
$('#cut').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); cutTail() })
// もうないよ: 手のひらを見せると、列の後ろ半分が帰っていく（身軽になる。最長の記録は残る）
function cutTail() {
  if (!S || S.over || S.t < S.cutT || S.line.length < 6) return false
  const n = Math.floor(S.line.length / 2), gone = S.line.splice(S.line.length - n)
  for (const d of gone) { d.st = 'wander'; d.grace = 9; d.t = 0; const a = Math.atan2(d.x - S.px, d.z - S.pz); d.tx = clamp(d.x + Math.sin(a) * 6, -ARENA + 2, ARENA - 2); d.tz = clamp(d.z + Math.cos(a) * 6, -ARENA + 2, ARENA - 2) }
  S.cuts++; S.cutT = S.t + 6; S.events.push(['cut', +S.t.toFixed(2), n])
  if (!S.sim) { me.play('Wave'); S.waveT = 0.9; msg(L[lang].cutMsg(n), 900); setCount(); sfx('step', { vol: 0.4 }) }
  return true
}

// ---- 行列 ----
function trailAt(dist) {
  const target = S.td - dist, Tr = S.trail
  if (target <= 0) return Tr[0]
  let lo = 0, hi = Tr.length - 1
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (Tr[mid].d <= target) lo = mid; else hi = mid - 1 }
  const a = Tr[lo], b = Tr[Math.min(lo + 1, Tr.length - 1)]
  if (a === b || b.d === a.d) return a
  const k = (target - a.d) / (b.d - a.d); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
}
function gapOf(i) { let g = GAP0; for (let j = 0; j < i; j++) g += S.line[j].kind === 'boss' ? SP * 1.5 : S.line[j].kind === 'kid' ? SP * 0.8 : SP; return g }
function placeLine(dt, snap) {
  let g = GAP0 * (S.squeeze || 1)
  for (let i = 0; i < S.line.length; i++) {
    const d = S.line[i], p = trailAt(g), pp = trailAt(g + 0.4)
    if (snap) { d.x = p.x; d.z = p.z } else { d.x += (p.x - d.x) * Math.min(1, dt * 12); d.z += (p.z - d.z) * Math.min(1, dt * 12) }
    if (Math.hypot(p.x - pp.x, p.z - pp.z) > 0.01) d.yaw = Math.atan2(p.x - pp.x, p.z - pp.z)
    g += d.kind === 'boss' ? SP * 1.5 : d.kind === 'kid' ? SP * 0.8 : SP
  }
}
function obstacle(x, z, r) { for (const o of OBS) { const dx = x - o.x, dz = z - o.z, L2 = Math.hypot(dx, dz); if (L2 < o.r + r) return { o, dx, dz, L2 } } return null }

function update(dt) {
  if (!S || S.preview) return
  if (S.over) { mobStep(dt); return }
  S.t += dt; S.left = DUR - S.t
  if (S.bot) S.bot(dt)
  // 曲がりやすさ: 群れの鹿が多いほど向きを変えにくい
  const herdN = S.line.reduce((a, d) => a + (d.kind === 'herd' ? 1 : 0), 0)
  const turn = 6.5 / (1 + herdN * 0.07)
  const mag = Math.min(1, Math.hypot(S.inp.x, S.inp.y))
  if (mag > 0.15) {
    const want = Math.atan2(S.inp.x, S.inp.y)
    let df = want - S.face; while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283
    S.face += clamp(df, -turn * dt, turn * dt)
  }
  const sp = WALK * (mag > 0.15 ? 0.45 + 0.55 * mag : 0)
  const tvx = Math.sin(S.face) * sp, tvz = Math.cos(S.face) * sp
  S.vx += (tvx - S.vx) * Math.min(1, dt * 10); S.vz += (tvz - S.vz) * Math.min(1, dt * 10)
  const px0 = S.px, pz0 = S.pz
  S.px += S.vx * dt; S.pz += S.vz * dt
  // 柵・障害物（すり抜けずに沿って滑る）
  const rr = Math.hypot(S.px, S.pz); if (rr > ARENA - 0.5) { S.px *= (ARENA - 0.5) / rr; S.pz *= (ARENA - 0.5) / rr }
  for (let k = 0; k < 2; k++) { const h = obstacle(S.px, S.pz, 0.35); if (h) { const l = h.L2 || 1; S.px = h.o.x + h.dx / l * (h.o.r + 0.36); S.pz = h.o.z + h.dz / l * (h.o.r + 0.36) } }
  const mv = Math.hypot(S.px - px0, S.pz - pz0), speed = mv / dt
  if (mv > 0.001) {
    const last = S.trail[S.trail.length - 1], dd = Math.hypot(S.px - last.x, S.pz - last.z)
    if (dd > 0.12) { S.td += dd; S.trail.push({ x: S.px, z: S.pz, d: S.td }); const keep = S.td - (gapOf(S.line.length) + 8); while (S.trail.length > 600 && S.trail[1].d < keep) S.trail.shift() }
  }
  // 立ち止まると、先頭の鹿がせんべいに迫って群がる
  if (speed < 0.5 && S.line.length) S.idleT += dt; else S.idleT = Math.max(0, S.idleT - dt * 2)
  S.squeeze = clamp(1 - Math.max(0, S.idleT - 0.6) * 0.5, 0.25, 1)
  if (S.idleT > 2.4) { out('stop'); return }
  placeLine(dt)
  // 自分の行列にぶつかる（先頭の数頭は除く）。ボスは太い
  let close = 99
  for (let i = 3; i < S.line.length; i++) { const d = S.line[i], L2 = Math.hypot(d.x - S.px, d.z - S.pz) - d.K.r; close = Math.min(close, L2); if (L2 < 0.32) { out('self'); return } }
  // 野良の鹿: 気づくと走ってきて列の後ろにつく
  for (const d of S.deer) {
    if (d.st === 'line') continue
    d.grace = Math.max(0, d.grace - dt)
    const L2 = Math.hypot(S.px - d.x, S.pz - d.z)
    if (d.st === 'wander') {
      d.t -= dt
      if (d.t <= 0) { const a = S.R() * 6.283, r = 2 + S.R() * 4; d.tx = clamp(d.x + Math.cos(a) * r, -ARENA + 2, ARENA - 2); d.tz = clamp(d.z + Math.sin(a) * r, -ARENA + 2, ARENA - 2); d.t = 2 + S.R() * 4; d.walk = S.R() < 0.5 }
      if (d.walk) mover(d, d.tx, d.tz, 0.8, dt)
      if (d.grace <= 0 && L2 < d.K.notice && speed > 0.5) {
        const grp = d.grp ? S.deer.filter(o => o.grp === d.grp && o.st === 'wander') : [d]
        for (const o of grp) { o.st = 'join'; o.alertT = 0.25 + S.R() * 0.2 }
        // 種類ごとに1回だけ知らせる（何度も出すとうるさい）
        if (!S.sim && d.kind !== 'norm' && !S['told_' + d.kind]) { S['told_' + d.kind] = true; msg(T(d.kind === 'herd' ? 'group' : d.kind === 'kid' ? 'kid' : 'boss'), 1100) }
      }
    } else if (d.st === 'join') {
      d.alertT -= dt
      const tail = S.line.length ? S.line[S.line.length - 1] : { x: S.px, z: S.pz }
      if (d.alertT <= 0) mover(d, tail.x, tail.z, d.K.run, dt)
      if (Math.hypot(tail.x - d.x, tail.z - d.z) < 1.2) { S.line.push(d); d.st = 'line'; if (S.line.length > S.best) { S.best = S.line.length; if (S.best % 10 === 0 || S.best === 5) S.snapAt = S.t + 0.1 } if (!S.sim) { setCount(); sfx('step', { vol: 0.22 }) } }
      if (L2 > d.K.notice * 3.2) d.st = 'wander'
    }
  }
  // ほかの観光客は行ったり来たり
  for (const t of TOURISTS) { t.x += t.vx * dt; if (Math.abs(t.x - t.home[0]) > 5) t.vx = -t.vx; t.obs.x = t.x; t.obs.z = t.z }
  // 名所の前を長い行列で通る: 記念写真（写真1枚・数えるだけで流れは止めない）
  for (const sp of SPOTS) {
    const inside = Math.hypot(S.px - sp.x, S.pz - sp.z) < sp.r
    if (inside && !sp.inside && S.line.length >= 8 && !(S.spotSeen[sp.id] > S.t - 20)) {
      S.spotSeen[sp.id] = S.t; S.spots++; S.events.push(['spot', +S.t.toFixed(2), sp.id, S.line.length])
      if (!S.sim) { msg(L[lang].spot(L[lang].spots[sp.id], S.line.length), 1200); sfx('ok', { vol: 0.5 }); snapTop(sp.id) }
      // 名所の前では、見物の鹿が2頭まとめて加わる
      for (let i = 0; i < 2; i++) { const [x, z] = freeSpot(); const d = addDeer('norm', x, z); d.st = 'join'; d.alertT = 0 }
    }
    sp.inside = inside
  }
  // 時間がたつほど鹿が増える
  if (S.R() < dt / Math.max(0.6, 1.6 - S.t / 120) && S.deer.length < 300) spawn()
  if (!S.sim) {
    $('#tleft').textContent = Math.max(0, Math.ceil(S.left))
    warn(S.idleT > 0.9 ? T('stop') : close < 1.6 ? T('near') : '')
    if (S.hintT > 0) { S.hintT -= dt; if (S.hintT <= 0) hint('') }
    $('#cut').disabled = S.t < S.cutT || S.line.length < 6
    const nx = SPOTS.find(sp => Math.hypot(S.px - sp.x, S.pz - sp.z) < sp.r + 6 && !(S.spotSeen[sp.id] > S.t - 20))
    $('#spot').textContent = nx && S.line.length >= 8 ? L[lang].spotWait(L[lang].spots[nx.id]) : ''
    if (S.waveT > 0) { S.waveT -= dt }
  }
  if (S.left <= 0) out('closed')
}
function mover(d, tx, tz, sp, dt) {
  const dx = tx - d.x, dz = tz - d.z, L2 = Math.hypot(dx, dz); if (L2 < 0.05) { d.sx = 0; return }
  const ty = Math.atan2(dx, dz); let dy = ty - d.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; d.yaw += clamp(dy, -8 * dt, 8 * dt)
  const v = Math.min(sp, L2 / dt); d.x += Math.sin(d.yaw) * v * dt; d.z += Math.cos(d.yaw) * v * dt; d.sx = v
  const h = obstacle(d.x, d.z, d.K.r * 0.6); if (h) { const l = h.L2 || 1; d.x = h.o.x + h.dx / l * (h.o.r + d.K.r * 0.6); d.z = h.o.z + h.dz / l * (h.o.r + d.K.r * 0.6) }
}
function mobStep(dt) { S.t += dt; for (const d of S.deer) if (d.st === 'mob') { mover(d, d.tx, d.tz, d.K.run, dt); if (Math.hypot(d.tx - d.x, d.tz - d.z) < 0.1) d.yaw = Math.atan2(S.px - d.x, S.pz - d.z) } }

// ---- 描画 ----
let lastT = performance.now()
function render() {
  const now = performance.now(), rdt = Math.min(0.05, (now - lastT) / 1000); lastT = now
  if (S) {
    // カメラ: 斜め上の後ろから。行列が長いほど引く
    const want = clamp(14 + S.line.length * 0.18, 14, 34)
    S.camd += (want - S.camd) * 0.03; S.camx += (S.px - S.camx) * 0.08; S.camz += (S.pz - S.camz) * 0.08
    camera.position.set(S.camx, S.camd * 0.9, S.camz + S.camd * 0.62); camera.lookAt(S.camx, 0, S.camz - 1)
    me.o.position.set(S.px, 0, S.pz); me.o.rotation.y = S.face
    const moving = Math.hypot(S.vx, S.vz) > 0.4
    if (!S.over && !(S.waveT > 0)) me.play(moving ? 'Walk' : 'Idle')
    me.mixer.update(rdt)
    for (const t of TOURISTS) { t.p.o.position.set(t.x, 0, t.z); t.p.o.rotation.y = t.vx > 0 ? Math.PI / 2 : -Math.PI / 2; t.p.mixer.update(rdt) }
    for (const d of S.deer) {
      const m = d.inst; if (!m) continue
      m.x = d.x; m.z = d.z; m.yaw = d.yaw
      const moveSp = d.st === 'line' ? Math.hypot(S.vx, S.vz) : d.sx || 0
      d.ph += moveSp * rdt
      m.pose = d.st === 'mob' && !(d.sx > 0.3) ? 'eat' + (2 + Math.floor(S.t * 6 + d.ph) % 3) : moveSp > 2.6 ? 'run' + (Math.floor(d.ph * 1.6) % 8) : moveSp > 0.3 ? 'walk' + (Math.floor(d.ph * 3) % 8) : d.st === 'line' && S.idleT > 0.6 ? 'eat1' : 'idle'
    }
  }
  herd.update(); shadows.update(herd.deer); stage.render()
  if (S && S.snapAt > 0 && S.t >= S.snapAt) { S.snapAt = -1; if (!S.photoSpot) snapTop(null) }
}
const dbg = loop(update, render)
$('#start').addEventListener('click', () => start())
$('#retry').addEventListener('click', () => { Snd.init(); start() })
start(5, { preview: true }); show('title'); hideLoad()

// ---- 人の速さの bot（検査用） ----
// avoid（避けながら集める）: 0.3〜0.5秒おきに見て、0.35〜0.7秒あとに手が動く。近くの野良の鹿へ向かうが、進む先に自分の行列・障害があればよける。立ち止まらない
// greedy（集めるだけ）: 同じ速さで、近くの鹿へまっすぐ向かう／idle: 何もしない
function makeBot(mode, seed) {
  const R = rng(seed * 7 + 3), q = []
  let next = 0, dir = { x: 0, y: -1 }
  const later = (dly, f) => q.push([S.t + dly, f])
  return () => {
    for (let j = q.length - 1; j >= 0; j--) if (q[j][0] <= S.t) { const f = q[j][1]; q.splice(j, 1); f() }
    if (mode === 'idle') return
    S.inp = dir
    if (S.t < next) return
    next = S.t + 0.3 + R() * 0.2
    const dly = 0.35 + R() * 0.35
    // 行き先: 近い野良の鹿（群れは少し良く見える）
    let best = null, bd = 1e9
    for (const d of S.deer) if (d.st === 'wander' && d.grace <= 0) { const L2 = Math.hypot(d.x - S.px, d.z - S.pz) - (d.grp ? 2 : 0); if (L2 < bd) { bd = L2; best = d } }
    let tx = best ? best.x : 0, tz = best ? best.z : 0
    let ax = tx - S.px, az = tz - S.pz; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al
    if (mode === 'avoid') {
      // 16方向を見て、進んだ先 5m までの「行列・柵・障害物との一番近い距離」が十分ある向きのうち、鹿のいる向きに近い物を選ぶ
      const clear = (vx, vz) => { let m = 9; for (let st = 0.5; st <= 5; st += 0.5) { const x = S.px + vx * st, z = S.pz + vz * st; m = Math.min(m, ARENA - 0.8 - Math.hypot(x, z)); const h = obstacle(x, z, 0.4); if (h) m = Math.min(m, 0); for (let i = 3; i < S.line.length; i++) { const d = S.line[i]; m = Math.min(m, Math.hypot(d.x - x, d.z - z) - d.K.r - 0.3 * (st / 5)) } } return m }
      let bestA = null, bestS = -1e9
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, vx = Math.sin(a), vz = Math.cos(a), c = clear(vx, vz); const sc = (c < 1.0 ? -10 + c : Math.min(c, 3) * 0.6) + (vx * ax + vz * az) * 1.5 + (vx * dir.x + vz * dir.y) * 0.4; if (sc > bestS) { bestS = sc; bestA = [vx, vz] } }
      ax = bestA[0]; az = bestA[1]
      const j = (R() - 0.5) * 0.25, c = Math.cos(j), s = Math.sin(j); const vx = ax * c - az * s, vz = ax * s + az * c; ax = vx; az = vz
      if (S.line.length > 50 && bestS < 0 && S.t >= S.cutT) later(dly, cutTail)
    }
    const nd = { x: ax, y: az }
    later(dly, () => { dir = nd })
  }
}
function sim(mode, seed, maxT = DUR + 1) {
  dbg.pause(true)
  start(seed, { sim: true }); S.bot = makeBot(mode, seed)
  while (!S.over && S.t < maxT) update(1 / 30)
  const r = { mode, seed, best: S.best, why: S.why, t: Math.round(S.t), spots: S.spots, cuts: S.cuts }
  S = null; herd.deer.length = 0; dbg.pause(false); start(5, { preview: true }); show('title')
  return r
}
window.__ndC = {
  dbg, get S() { return S }, sim, cutTail,
  autoplay: (mode = 'avoid', seed = 1) => { if (S) S.bot = makeBot(mode, seed) },
  endNow: () => { if (S && !S.over) out('closed') },
  world: () => S ? { px: S.px, pz: S.pz, line: S.line.length, best: S.best, over: S.over, t: S.t, why: S.why } : null,
}
window.__ndCReady = true
