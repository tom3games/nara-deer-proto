import { THREE, makeStage, addPark, addShadows, loadDeer, Herd, guards, rand, clamp, rng, setupSound, $, show, hideLoad, loop, project } from '../shared/common.js'
guards()

const DUR = 70, ARENA = 18, P_SPEED = 4.0, SP = 0.9, GAP0 = 1.7
const stage = makeStage({ fov: 62, fog: [0xd6e4e0, 40, 100] })
const { scene, camera } = stage
addPark(scene, { radius: 46, trees: 110, spread: 1.7, tscale: 0.8, seed: 11 })
const baked = await loadDeer('../')
const herd = new Herd(scene, baked, 220)
const shadows = addShadows(scene, 220)
setupSound('../')

const tan = new THREE.MeshLambertMaterial({ color: 0xd9b36a })
const lam = c => new THREE.MeshLambertMaterial({ color: c })
function senbeiMesh(r = 0.45) {
  const g = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 14), tan); disc.position.y = 0.08; g.add(disc)
  const band = new THREE.Mesh(new THREE.BoxGeometry(r * 0.42, 0.14, r * 2.04), lam(0xf2ead2)); band.position.y = 0.085; g.add(band)
  const line = new THREE.Mesh(new THREE.BoxGeometry(r * 0.1, 0.02, r * 2.04), lam(0xb3392b)); line.position.y = 0.16; g.add(line)
  return g
}
const player = senbeiMesh(0.5); player.position.y = 1.1; scene.add(player)
const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.8, depthWrite: false })); ring.position.y = 0.04; scene.add(ring)
// 柵の石
{
  const geo = new THREE.DodecahedronGeometry(0.34, 0), N = 90, im = new THREE.InstancedMesh(geo, lam(0x9a9a90), N)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; p.set(Math.cos(a) * (ARENA + 0.8), 0.12, Math.sin(a) * (ARENA + 0.8)); s.set(0.7 + (i % 3) * 0.2, 0.5, 0.7); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, i); m.compose(p, q, s); im.setMatrixAt(i, m) }
  scene.add(im)
}
// 名所
const SPOTS = [
  { name: '南大門', mk() { const g = new THREE.Group(); const red = lam(0xb5482f), dk = lam(0x3d2f26)
      for (const x of [-1.7, 1.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.2, 0.6), red); p.position.set(x, 2.1, 0); g.add(p) }
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.8), red); b1.position.y = 3.6; g.add(b1)
      const r = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 1.8), dk); r.position.y = 4.2; g.add(r)
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 1.2), dk); r2.position.y = 4.7; g.add(r2); return g } },
  { name: '浮見堂', mk() { const g = new THREE.Group()
      const pond = new THREE.Mesh(new THREE.CircleGeometry(3.4, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6f9fb0 })); pond.position.y = 0.03; g.add(pond)
      for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 6), lam(0x8b3a28)); p.position.set(x, 0.9, z); g.add(p) }
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.1, 4), lam(0x4a4038)); roof.position.y = 2.1; roof.rotation.y = Math.PI / 4; g.add(roof); return g } },
  { name: '若草山', mk() { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.SphereGeometry(3.6, 16, 10), lam(0x8fa857)); m.scale.set(1, 0.55, 1); g.add(m); return g } },
]
const spotMeshes = SPOTS.map(s => { const m = s.mk(); m.visible = false; scene.add(m); return m })
// せんべい屋の台（手持ちが1枚増える）
const stalls = []
function stallMesh() { const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.9), lam(0x8a5b32)); t.position.y = 0.35; g.add(t); for (let i = 0; i < 4; i++) { const s = senbeiMesh(0.34); s.position.set(-0.3 + i * 0.2, 0.74 + i * 0.1, 0); g.add(s) } return g }
const markMat = new THREE.MeshBasicMaterial({ color: 0xd8321f })
const decoyMeshes = []

let S = null, R = rng(5)
const IDLE_POSES = ['idle', 'idle2', 'eat3']

function spawnDeer(near) {
  let x, z
  for (let k = 0; k < 40; k++) {
    const a = R() * 6.283, d = near ? 6 + R() * 6 : R() * ARENA
    x = S.px + Math.cos(a) * d; z = S.pz + Math.sin(a) * d
    if (Math.hypot(x, z) < ARENA - 1 && Math.hypot(x - S.px, z - S.pz) > 5) break
  }
  const d = herd.add({ x, z, yaw: R() * 6.28, pose: 'idle', s: rand(1.1, 1.25), tint: rand(0.9, 1.08), ph: R() * 8 })
  Object.assign(d, { st: 'wander', tx: x, tz: z, wait: R() * 2, grace: 0, ph: R() * 8 })
  S.deer.push(d); return d
}
function newSpot() {
  const prev = S.spot ? S.spot.i : -1; let i; do { i = Math.floor(R() * 3) } while (i === prev)
  for (let k = 0; k < 30; k++) { const a = R() * 6.283, d = 11 + R() * 5; var x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x - S.px, z - S.pz) > 9 && Math.hypot(x, z) < ARENA - 3) break }
  spotMeshes.forEach(m => m.visible = false); const m = spotMeshes[i]; m.position.set(x, 0, z); m.rotation.y = Math.atan2(S.px - x, S.pz - z); m.visible = true
  S.spot = { i, x, z, name: SPOTS[i].name }
}
function addStall() {
  const g = stallMesh(); for (let k = 0; k < 30; k++) { const a = R() * 6.283, d = 4 + R() * 12; g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); if (Math.hypot(g.position.x - S.px, g.position.z - S.pz) > 5) break }
  scene.add(g); S.stalls.push({ x: g.position.x, z: g.position.z, mesh: g })
}
function setHand() { [...$('#lives').children].forEach((e, i) => e.classList.toggle('x', i >= S.hand)); while ($('#lives').children.length < S.hand) $('#lives').appendChild(document.createElement('i')); [...$('#lives').children].forEach((e, i) => e.classList.toggle('x', i >= S.hand)) }
function start() {
  Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.25); Snd.loop('wind', '../snd/wind.mp3', 0.1)
  herd.deer.length = 0
  if (S) { for (const st of S.stalls) scene.remove(st.mesh); for (const m of decoyMeshes) scene.remove(m) }
  decoyMeshes.length = 0
  R = rng(Date.now() & 0xffffff)
  S = { t: 0, left: DUR, px: 0, pz: 0, vx: 0, vz: 0, deer: [], line: [], trail: [{ x: 0, z: 0, d: 0 }], td: 0, hand: 4, idleT: 0, gap: GAP0, over: false, inp: { x: 0, y: 0 }, maxLine: 0, visits: 0, score: 0, stalls: [], decoys: [], camx: 0, camz: 0, spot: null, steals: 0, face: 0 }
  for (let i = 0; i < 34; i++) spawnDeer(false)
  newSpot(); addStall(); addStall()
  player.visible = true; ring.visible = true
  show('none'); for (const id of ['#hud', '#drop', '#pad', '#lives']) $(id).hidden = false
  $('#charges').textContent = ''; setHand()
  hint('画面を押して歩く。鹿が寄ってきて、後ろに並ぶ'); S.hintT = 6
}
function hint(t) { const h = $('#hint'); h.textContent = t; h.hidden = !t }
function msg(t, ms = 900) { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msg.t); msg.t = setTimeout(() => m.classList.remove('on'), ms) }

// ---- 入力 ----
const pad = $('#pad'), stick = $('#stick'); let sp = null
pad.addEventListener('pointerdown', e => {
  if (!S || S.over || sp) return; e.preventDefault()
  sp = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { pad.setPointerCapture(e.pointerId) } catch (er) {}
  stick.hidden = false; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; hint('')
})
pad.addEventListener('pointermove', e => {
  if (!sp || e.pointerId !== sp.id) return
  let dx = e.clientX - sp.x, dy = e.clientY - sp.y; const L = Math.hypot(dx, dy), M = 56
  if (L > M) { dx = dx / L * M; dy = dy / L * M }
  stick.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`
  S.inp = L < 8 ? { x: 0, y: 0 } : { x: dx / M, y: dy / M }
})
function padUp(e) { if (!sp || e.pointerId !== sp.id) return; sp = null; stick.hidden = true; stick.firstElementChild.style.transform = ''; if (S) S.inp = { x: 0, y: 0 } }
pad.addEventListener('pointerup', padUp); pad.addEventListener('pointercancel', padUp); pad.addEventListener('lostpointercapture', padUp)
$('#drop').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); dropDecoy() })
// 囮: せんべいを1枚地面に置く。行列の後ろ半分がそこで止まって切れる
function dropDecoy() {
  if (!S || S.over || S.hand <= 1 || S.line.length < 2) { if (S && !S.over && S.hand <= 1) msg('最後の1枚は置けない', 700); return }
  S.hand--; setHand()
  const m = senbeiMesh(0.28); m.position.set(S.px, 0, S.pz); scene.add(m); decoyMeshes.push(m)
  const d0 = { x: S.px, z: S.pz, life: 5, mesh: m }; S.decoys.push(d0)
  const cut = Math.ceil(S.line.length * 0.5)
  const gone = S.line.splice(cut)
  for (const d of gone) { d.st = 'lure'; d.tx = d0.x + rand(-0.8, 0.8); d.tz = d0.z + rand(-0.8, 0.8); d.lureT = 0 }
  Snd.play('ok', { vol: 0.35, rate: 1.4 }); msg(`${gone.length}頭が囮にひかれた`, 900)
}

// ---- 行列 ----
function trailAt(dist) {
  // 先頭（プレイヤー）から dist だけ後ろの点
  const target = S.td - dist, T = S.trail
  if (target <= 0) return T[0]
  let lo = 0, hi = T.length - 1
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (T[mid].d <= target) lo = mid; else hi = mid - 1 }
  const a = T[lo], b = T[Math.min(lo + 1, T.length - 1)]
  if (a === b || b.d === a.d) return a
  const k = (target - a.d) / (b.d - a.d); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
}
function steal(d) {
  if (S.inv > 0 && d !== S.line[0]) return
  S.inv = 1.6
  const i = S.line.indexOf(d); if (i >= 0) S.line.splice(i, 1)
  d.st = 'wander'; d.grace = 4; d.wait = 1.2; S.steals++
  S.hand--; setHand(); S.gap = GAP0; S.idleT = 0
  Snd.play('ng', { vol: 0.6 }); msg('せんべいを取られた', 900)
  if (S.hand <= 0) end('もうないよ')
}

function norm(a) { while (a > Math.PI) a -= 6.283; while (a < -Math.PI) a += 6.283; return a }
function turnTo(d, ang, rate, dt) { d.yaw += clamp(norm(ang - d.yaw), -rate * dt, rate * dt) }
function update(dt) {
  if (!S) return
  if (S.over) return
  S.t += dt; S.left -= dt; S.inv = Math.max(0, (S.inv || 0) - dt); if (S.hintT > 0) { S.hintT -= dt; if (S.hintT <= 0) hint('') }
  $('#tleft').textContent = Math.max(0, Math.ceil(S.left))
  const sp = P_SPEED
  S.vx += (S.inp.x * sp - S.vx) * Math.min(1, dt * 14); S.vz += (S.inp.y * sp - S.vz) * Math.min(1, dt * 14)
  const px0 = S.px, pz0 = S.pz
  S.px += S.vx * dt; S.pz += S.vz * dt
  const rr = Math.hypot(S.px, S.pz); if (rr > ARENA) { S.px *= ARENA / rr; S.pz *= ARENA / rr }
  const mv = Math.hypot(S.px - px0, S.pz - pz0)
  const speed = mv / dt
  if (mv > 0.001) {
    const last = S.trail[S.trail.length - 1], dd = Math.hypot(S.px - last.x, S.pz - last.z)
    if (dd > 0.12) { S.td += dd; S.trail.push({ x: S.px, z: S.pz, d: S.td }); const keep = S.td - ((S.line.length + 4) * SP + GAP0 + 6); while (S.trail.length > 400 && S.trail[1].d < keep) S.trail.shift() }
    S.face = Math.atan2(S.px - px0, S.pz - pz0)
  }
  // 止まりすぎると先頭の鹿がせんべいに迫る
  if (speed < 0.6 && S.line.length) S.idleT += dt; else S.idleT = 0
  if (S.idleT > 1.4) S.gap = Math.max(0.5, S.gap - 1.5 * dt); else S.gap = Math.min(GAP0, S.gap + 3 * dt)
  // 行列の位置
  S.line.forEach((d, i) => {
    const p = trailAt(S.gap + i * SP), pp = trailAt(S.gap + i * SP + 0.4)
    d.x = p.x; d.z = p.z
    if (Math.hypot(p.x - pp.x, p.z - pp.z) > 0.01) turnTo(d, Math.atan2(p.x - pp.x, p.z - pp.z), 12, dt)
    d.pose = speed > 0.6 ? 'walk' + Math.floor(((S.t * 7) + d.ph) % 8) : (d.pose.startsWith('walk') ? 'idle' : d.pose)
    d.pitch = 0
  })
  if (S.line.length && S.gap < 0.75) steal(S.line[0])
  if (S.over) return
  // 折り返して列にぶつかる
  if (speed > 0.8) for (let i = 3; i < S.line.length; i++) { const d = S.line[i]; if (Math.hypot(d.x - S.px, d.z - S.pz) < 0.5) { steal(d); break } }
  if (S.over) return
  // 野良の鹿
  const rec = 5.5 + S.line.length * 0.04
  for (const d of S.deer) {
    if (S.line.includes(d)) continue
    const dx = S.px - d.x, dz = S.pz - d.z, L = Math.hypot(dx, dz)
    d.grace = Math.max(0, d.grace - dt)
    if (d.st === 'wander') {
      if (d.wait > 0) { d.wait -= dt; d.pose = d.idleP || 'idle' }
      else {
        const ex = d.tx - d.x, ez = d.tz - d.z, el = Math.hypot(ex, ez)
        if (el < 0.4) { d.wait = 1 + R() * 2.5; d.idleP = IDLE_POSES[Math.floor(R() * 3)]; const a = R() * 6.283, r = Math.sqrt(R()) * (ARENA - 1); d.tx = Math.cos(a) * r; d.tz = Math.sin(a) * r }
        else { turnTo(d, Math.atan2(ex, ez), 2.2, dt); d.x += Math.sin(d.yaw) * 1.1 * dt; d.z += Math.cos(d.yaw) * 1.1 * dt; d.pose = 'walk' + Math.floor(((S.t * 6) + d.ph) % 8) }
      }
      if (d.grace <= 0 && L < rec) { d.st = 'join'; d.alertT = 0.25 }
    } else if (d.st === 'join') {
      d.alertT -= dt
      const tailP = S.line.length ? S.line[S.line.length - 1] : { x: S.px, z: S.pz }
      const ex = tailP.x - d.x, ez = tailP.z - d.z, el = Math.hypot(ex, ez)
      if (d.alertT > 0) d.pose = 'idle2'
      else {
        turnTo(d, Math.atan2(ex, ez), 8, dt); d.x += Math.sin(d.yaw) * 4.2 * dt; d.z += Math.cos(d.yaw) * 4.2 * dt; d.pose = 'run' + Math.floor(((S.t * 10) + d.ph) % 8)
        if (el < 1.1 && S.line.length < 200) { S.line.push(d); d.st = 'line'; S.maxLine = Math.max(S.maxLine, S.line.length); Snd.play('step', { vol: 0.25 }) }
      }
      if (L > rec * 2.4) d.st = 'wander'
    } else if (d.st === 'lure') {
      const ex = d.tx - d.x, ez = d.tz - d.z, el = Math.hypot(ex, ez)
      if (el > 0.5) { turnTo(d, Math.atan2(ex, ez), 8, dt); d.x += Math.sin(d.yaw) * 3.6 * dt; d.z += Math.cos(d.yaw) * 3.6 * dt; d.pose = 'run' + Math.floor(((S.t * 10) + d.ph) % 8) }
      else { d.pose = 'eat2'; d.lureT += dt; if (d.lureT > 4) { d.st = 'wander'; d.grace = 6; d.wait = 0.4 } }
    }
  }
  // 鹿どうし（野良）が重ならない程度に
  $('#alert').textContent = S.line.length
  // 補充
  const free = S.deer.length - S.line.length
  if (free < 30 && S.deer.length < 210) spawnDeer(true)
  // 名所
  if (S.spot && Math.hypot(S.spot.x - S.px, S.spot.z - S.pz) < 2.8) {
    const n = S.line.length, mult = 1 + Math.floor(n / 15) * 0.5, pts = Math.round(n * mult * 10)
    S.score += pts; S.visits++
    msg(`${S.spot.name}  行列${n}頭 ×${mult}`, 1400); Snd.play('ok', { vol: 0.7 })
    newSpot()
  }
  // せんべい屋
  for (const st of S.stalls) if (Math.hypot(st.x - S.px, st.z - S.pz) < 1.5) {
    if (S.hand < 6) { S.hand++; setHand(); Snd.play('ok', { vol: 0.4, rate: 1.2 }); msg('せんべいを1枚買った', 800) }
    scene.remove(st.mesh); S.stalls.splice(S.stalls.indexOf(st), 1); setTimeout(() => { if (S && !S.over) addStall() }, 7000)
    break
  }
  for (const dc of S.decoys) { dc.life -= dt; if (dc.life <= 0) scene.remove(dc.mesh) }
  S.decoys = S.decoys.filter(d => d.life > 0)
  if (S.left <= 0) end('時間いっぱい')
}
function end(why) {
  if (S.over) return; S.over = true
  Snd.play(why === 'もうないよ' ? 'ng' : 'ok', { vol: 0.6 })
  for (const id of ['#hud', '#drop', '#pad', '#stick', '#lives']) $(id).hidden = true
  hint(''); $('#state').textContent = ''; document.querySelectorAll('.arrow').forEach(a => a.style.display = 'none')
  if (why === 'もうないよ') { msg('手のひらを見せて「もうないよ」', 1600); for (const d of S.line) { d.pose = 'idle'; d.st = 'wander'; d.grace = 99; d.wait = 5 } }
  $('#rtitle').textContent = why === 'もうないよ' ? 'もうないよ  行列は解散' : '時間いっぱい'
  $('#rcount').textContent = S.maxLine
  const sc = S.score
  $('#rrank').textContent = S.maxLine >= 100 ? '奈良公園の大行列' : S.maxLine >= 50 ? '行列の名人' : S.maxLine >= 20 ? '人気者の観光客' : S.maxLine >= 6 ? 'ちいさな行列' : 'まだ一頭ずつ'
  $('#rnote').textContent = `名所 ${S.visits}か所  得点 ${sc}  取られたせんべい ${S.steals}枚`
  setTimeout(() => show('result'), why === 'もうないよ' ? 1500 : 500); window.__ndCResult = { maxLine: S.maxLine, visits: S.visits, score: sc, why }
}

// ---- 描画 ----
function render() {
  if (S) {
    S.camx += (S.px - S.camx) * 0.08; S.camz += (S.pz - S.camz) * 0.08
    camera.position.set(S.camx * 0.85, 7.6, S.camz * 0.85 + 8.8); camera.lookAt(S.camx * 0.85, 0, S.camz * 0.85 - 2)
    player.position.set(S.px, 1.1 + Math.sin(S.t * 6) * 0.05, S.pz); player.rotation.y = S.t * 0.8
    ring.position.set(S.px, 0.04, S.pz)
    arrow()
  }
  herd.update(); shadows.update(herd.deer); stage.render()
}
let arrowEl = null
function arrow() {
  if (!arrowEl) { arrowEl = document.createElement('div'); arrowEl.className = 'arrow'; $('#arrows').appendChild(arrowEl) }
  if (S.over || !S.spot) { arrowEl.style.display = 'none'; return }
  const p = project(camera, stage.cv, S.spot.x, 1.5, S.spot.z), W = innerWidth, H = innerHeight
  const dist = Math.round(Math.hypot(S.spot.x - S.px, S.spot.z - S.pz))
  $('#state').textContent = `${S.spot.name}  ${dist}m`
  if (p.x > 14 && p.x < W - 14 && p.y > 100 && p.y < H - 130) { arrowEl.style.display = 'none'; return }
  const cx = W / 2, cy = H / 2, dx = p.x - cx, dy = p.y - cy, sc = Math.min((W / 2 - 22) / Math.abs(dx || 1), (H / 2 - 130) / Math.abs(dy || 1))
  arrowEl.style.display = 'block'; arrowEl.style.left = (cx + dx * sc - 11) + 'px'; arrowEl.style.top = (cy + dy * sc - 10) + 'px'; arrowEl.style.transform = `rotate(${Math.atan2(dy, dx) * 180 / Math.PI + 90}deg)`
}
const dbg = loop(update, render)
$('#start').addEventListener('click', start)
$('#retry').addEventListener('click', () => { Snd.init(); show('none'); start() })
show('title'); hideLoad()
window.__ndC = {
  dbg, get S() { return S }, ARENA,
  dropNow: () => dropDecoy(),
  dropXY: () => { const r = $('#drop').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } },
  world: () => S ? { px: S.px, pz: S.pz, hand: S.hand, charges: S.hand, left: S.left, over: S.over, line: S.line.length, spot: S.spot, deer: S.deer.filter(d => !S.line.includes(d)).map(d => ({ x: d.x, z: d.z, st: d.st })), stalls: S.stalls.map(s => ({ x: s.x, z: s.z })) } : null,
}
window.__ndCReady = true
