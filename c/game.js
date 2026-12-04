import { THREE, makeStage, addPark, addShadows, loadDeer, Herd, guards, rand, clamp, rng, setupSound, $, show, hideLoad, loop, project } from '../shared/common.js'
guards()

const DUR = 60, ARENA = 10, P_SPEED = 4.3, VIS_R = 6, VIS_HALF = 1.05, HEAR_R = 1.7
const stage = makeStage({ fov: 62, fog: [0xd6e4e0, 40, 95] })
const { scene, camera } = stage
addPark(scene, { radius: 40, trees: 90, spread: 1.4, tscale: 0.8, seed: 11 })
const baked = await loadDeer('../')
const herd = new Herd(scene, baked, 80)
const shadows = addShadows(scene, 80)
setupSound('../')

// ---- 3D の小物 ----
const tan = new THREE.MeshLambertMaterial({ color: 0xd9b36a }), tan2 = new THREE.MeshLambertMaterial({ color: 0xc39a4d })
function senbeiMesh(r = 0.45) {
  const g = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 14), tan); disc.position.y = 0.08; g.add(disc)
  const band = new THREE.Mesh(new THREE.BoxGeometry(r * 0.42, 0.14, r * 2.04), new THREE.MeshLambertMaterial({ color: 0xf2ead2 })); band.position.y = 0.085; g.add(band)
  const line = new THREE.Mesh(new THREE.BoxGeometry(r * 0.1, 0.02, r * 2.04), new THREE.MeshLambertMaterial({ color: 0xb3392b })); line.position.y = 0.16; g.add(line)
  return g
}
const player = senbeiMesh(0.5); scene.add(player)
const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.8, depthWrite: false })); ring.position.y = 0.04; scene.add(ring)
// 山: せんべいを積んだ物
const pileMat = new THREE.MeshLambertMaterial({ color: 0xcfa75d })
function pileMesh() {
  const g = new THREE.Group()
  for (let i = 0; i < 11; i++) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 12), i % 2 ? tan : pileMat)
    const a = i * 2.4, rr = i < 6 ? 0.45 : i < 9 ? 0.22 : 0
    m.position.set(Math.cos(a) * rr * (0.6 + 0.4 * ((i * 7) % 3) / 2), 0.06 + (i < 6 ? 0 : i < 9 ? 0.1 : 0.2) + 0.05 * (i % 3), Math.sin(a) * rr)
    m.rotation.set((i % 3 - 1) * 0.12, a, (i % 2 - 0.5) * 0.15); g.add(m)
  }
  return g
}
// 柵の石（アリーナの縁）
{
  const geo = new THREE.DodecahedronGeometry(0.34, 0), N = 64, im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x9a9a90 }), N)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; p.set(Math.cos(a) * (ARENA + 0.8), 0.15, Math.sin(a) * (ARENA + 0.8)); s.set(0.7 + (i % 3) * 0.2, 0.5, 0.7); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, i); m.compose(p, q, s); im.setMatrixAt(i, m) }
  scene.add(im)
}
// 視線の扇（鹿の前方。範囲に入ると気づかれる）
const fan = (() => {
  const seg = 14, pos = [0, 0, 0]
  for (let i = 0; i <= seg; i++) { const a = -VIS_HALF + (i / seg) * VIS_HALF * 2; pos.push(Math.sin(a), 0, Math.cos(a)) }
  const idx = []; for (let i = 1; i <= seg; i++) idx.push(0, i + 1, i)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
  const im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xfff3a8, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), 80)
  im.frustumCulled = false; im.count = 0; im.renderOrder = 2; scene.add(im); return im
})()
const markGeo = new THREE.ConeGeometry(0.22, 0.5, 6).rotateX(Math.PI)
const marks = new THREE.InstancedMesh(markGeo, new THREE.MeshBasicMaterial({ color: 0xd8321f }), 80); marks.frustumCulled = false; marks.count = 0; scene.add(marks)
const crumbMeshes = []

let S = null, R = rng(5)
const DEER_POSES_IDLE = ['idle', 'idle2', 'eat3']

function spawnDeer(edge) {
  let x, z
  for (let tries = 0; tries < 30; tries++) {
    if (edge) { const a = R() * 6.283; x = Math.cos(a) * (ARENA - 0.5); z = Math.sin(a) * (ARENA - 0.5) } else { const a = R() * 6.283, d = 4 + R() * 4.5; x = Math.cos(a) * d; z = Math.sin(a) * d }
    if (Math.hypot(x - S.px, z - S.pz) > 6.5) break
  }
  const d = herd.add({ x, z, yaw: R() * 6.28, pose: 'idle', s: rand(1.15, 1.3), tint: rand(0.9, 1.08), ph: R() * 8 })
  Object.assign(d, { st: 'wander', tx: x, tz: z, wait: R() * 2, seen: 0, chaseT: 0, rest: 0, grace: 1, spd: rand(2.9, 3.3), vx: 0, vz: 0 })
  S.deer.push(d)
}
function start() {
  Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.25); Snd.loop('wind', '../snd/wind.mp3', 0.1)
  herd.deer.length = 0
  for (const m of crumbMeshes) scene.remove(m); crumbMeshes.length = 0
  if (S) for (const p of S.piles) scene.remove(p.mesh)
  R = rng(Date.now() & 0xffffff)
  S = { t: 0, left: DUR, px: 0, pz: 0, vx: 0, vz: 0, deer: [], crumbs: [], piles: [], charges: 3, chargeT: 0, hidden: false, hideT: 0, over: false, inp: { x: 0, y: 0 }, spawnT: 0, hides: 0, drops: 0, eaten: false, camx: 0, camz: 0 }
  // 山を6つ（中心から離す）
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * 6.283 + R() * 0.5, d = 3.4 + R() * 4.4
    const m = pileMesh(); m.scale.setScalar(1.15); m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); scene.add(m)
    S.piles.push({ x: m.position.x, z: m.position.z, mesh: m, life: 7, max: 7 })
  }
  for (let i = 0; i < 7; i++) spawnDeer(false)
  show('none'); for (const id of ['#hud', '#drop', '#pad']) $(id).hidden = false
  $('#charges').textContent = S.charges; $('#drop').classList.remove('empty')
  hint('画面を押して動く。黄色い視線に入らない'); S.hintT = 6
  S.camx = 0; S.camz = 0
}
function hint(t) { const h = $('#hint'); h.textContent = t; h.hidden = !t }
function msg(t, ms = 800) { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msg.t); msg.t = setTimeout(() => m.classList.remove('on'), ms) }

// ---- 入力: 触った所から動くスティック ----
const pad = $('#pad'), stick = $('#stick'); let sp = null
pad.addEventListener('pointerdown', e => {
  if (!S || S.over || sp) return; e.preventDefault()
  sp = { id: e.pointerId, x: e.clientX, y: e.clientY }; pad.setPointerCapture(e.pointerId)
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
$('#drop').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); dropCrumb() })
function dropCrumb() {
  if (!S || S.over || S.charges <= 0) return
  S.charges--; S.drops++; $('#charges').textContent = S.charges; $('#drop').classList.toggle('empty', S.charges === 0)
  const m = senbeiMesh(0.22); m.position.set(S.px, 0, S.pz); scene.add(m); crumbMeshes.push(m)
  S.crumbs.push({ x: S.px, z: S.pz, life: 6, mesh: m })
  Snd.play('ok', { vol: 0.35, rate: 1.5 })
  // 近くの気づいた鹿を、かけらへ向ける
  for (const d of S.deer) if ((d.st === 'chase' || d.st === 'alert') && Math.hypot(d.x - S.px, d.z - S.pz) < 8.5) { d.st = 'lure'; d.tx = S.px; d.tz = S.pz; d.lureT = 0 }
}

// ---- 更新 ----
function norm(a) { while (a > Math.PI) a -= 6.283; while (a < -Math.PI) a += 6.283; return a }
function turnTo(d, ang, rate, dt) { d.yaw += clamp(norm(ang - d.yaw), -rate * dt, rate * dt) }
function update(dt) {
  if (!S) return
  if (S.over) { tickDeerVisual(dt); return }
  S.t += dt; S.left -= dt; if (S.hintT > 0) { S.hintT -= dt; if (S.hintT <= 0) hint('') }
  $('#tleft').textContent = Math.max(0, Math.ceil(S.left))
  // 回復: かけらは9秒に1つ
  if (S.charges < 3) { S.chargeT += dt; if (S.chargeT > 9) { S.chargeT = 0; S.charges++; $('#charges').textContent = S.charges; $('#drop').classList.remove('empty') } }
  // 増える鹿
  S.spawnT += dt; if (S.spawnT > 6 && S.deer.length < 18) { S.spawnT = 0; spawnDeer(true) }
  // 動き
  const sp = P_SPEED * (S.hidden ? 0.6 : 1)
  S.vx += (S.inp.x * sp - S.vx) * Math.min(1, dt * 14); S.vz += (S.inp.y * sp - S.vz) * Math.min(1, dt * 14)
  S.px += S.vx * dt; S.pz += S.vz * dt
  const rr = Math.hypot(S.px, S.pz); if (rr > ARENA) { S.px *= ARENA / rr; S.pz *= ARENA / rr }
  // 山に紛れる
  const onPile = S.piles.find(p => p.life > 0 && Math.hypot(p.x - S.px, p.z - S.pz) < 1.15)
  const wasHidden = S.hidden; S.hidden = !!onPile
  if (S.hidden && !wasHidden) { S.hides++; Snd.play('ok', { vol: 0.3, rate: 0.8 }) }
  if (onPile) { onPile.life -= dt; const k = onPile.life / onPile.max; onPile.mesh.scale.setScalar(0.4 + 0.6 * Math.max(0, k)); if (onPile.life <= 0) { onPile.mesh.visible = false; msg('山がなくなった', 900) } }
  for (const c of S.crumbs) { c.life -= dt; if (c.life <= 0) { scene.remove(c.mesh) } }
  S.crumbs = S.crumbs.filter(c => c.life > 0)
  // 鹿
  let alerts = 0
  for (const d of S.deer) { deerStep(d, dt); if (d.st === 'chase' || d.st === 'alert') alerts++ }
  // 鹿どうしが重ならない
  for (let i = 0; i < S.deer.length; i++) for (let j = i + 1; j < S.deer.length; j++) {
    const a = S.deer[i], b = S.deer[j], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz)
    if (L < 0.9 && L > 0.001) { const push = (0.9 - L) * 0.5; a.x -= dx / L * push; a.z -= dz / L * push; b.x += dx / L * push; b.z += dz / L * push }
  }
  $('#alert').textContent = alerts
  $('#state').textContent = S.hidden ? '山に紛れている' : ''
  // 捕まる
  for (const d of S.deer) if (!S.hidden && (d.st === 'chase') && Math.hypot(d.x - S.px, d.z - S.pz) < 0.75) { caught(d); return }
  if (S.left <= 0) win()
}
function inCone(d) {
  const dx = S.px - d.x, dz = S.pz - d.z, L = Math.hypot(dx, dz)
  if (L > VIS_R) return false
  return Math.abs(norm(Math.atan2(dx, dz) - d.yaw)) < VIS_HALF
}
function deerStep(d, dt) {
  const dx = S.px - d.x, dz = S.pz - d.z, L = Math.hypot(dx, dz)
  d.grace = Math.max(0, d.grace - dt)
  let moving = 0, run = false
  if (d.st === 'wander') {
    if (d.wait > 0) { d.wait -= dt; if (d.wait <= 0 || !d.pz2) { } d.pose = d.pz2 || 'idle'; if (!d.pz2Done) d.pz2Done = 0 }
    if (d.wait > 0) { d.pose = d.idleP || 'idle' }
    else {
      const ex = d.tx - d.x, ez = d.tz - d.z, el = Math.hypot(ex, ez)
      if (el < 0.4) { d.wait = 1.2 + R() * 2.5; d.idleP = DEER_POSES_IDLE[Math.floor(R() * 3)]; const q = pickTarget(d); d.tx = q.x; d.tz = q.z }
      else { turnTo(d, Math.atan2(ex, ez), 2.2, dt); d.x += Math.sin(d.yaw) * 1.1 * dt; d.z += Math.cos(d.yaw) * 1.1 * dt; moving = 1 }
    }
    // 気づく: 視線の扇か、足音の距離
    if (d.grace <= 0 && !S.hidden) {
      const hear = L < HEAR_R && (Math.hypot(S.vx, S.vz) > 0.8)
      if (inCone(d) || hear) d.seen += dt * (hear ? 3 : 2.2 * (1.3 - L / VIS_R)); else d.seen = Math.max(0, d.seen - dt * 0.8)
      if (d.seen > 0.8 && S.t > 3) { d.st = 'alert'; d.alertT = 0.3; d.seen = 0 }
    } else d.seen = 0
  } else if (d.st === 'alert') {
    d.alertT -= dt; d.pose = 'idle2'; turnTo(d, Math.atan2(dx, dz), 9, dt)
    if (S.hidden) { d.st = 'search'; d.searchT = 1.5; d.tx = S.px; d.tz = S.pz }
    else if (d.alertT <= 0) { d.st = 'chase'; d.chaseT = 0 }
  } else if (d.st === 'chase') {
    d.chaseT += dt
    if (S.hidden) { d.lostT = (d.lostT || 0) + dt; if (d.lostT > 0.7) { d.st = 'search'; d.searchT = 1.8; d.tx = S.px; d.tz = S.pz; d.lostT = 0 } } else d.lostT = 0
    if (L > 12) { d.st = 'wander'; d.grace = 2; d.wait = 1 }
    const spd = d.spd * Math.min(1, 0.55 + d.chaseT * 1.2)
    turnTo(d, Math.atan2(dx, dz), 7, dt); d.x += Math.sin(d.yaw) * spd * dt; d.z += Math.cos(d.yaw) * spd * dt; moving = 2; run = true
    if (d.chaseT > 2.5) { d.st = 'rest'; d.rest = 2 }
  } else if (d.st === 'rest') {
    d.rest -= dt; d.pose = 'eat0'; d.pitch = 0.05
    if (d.rest <= 0) { d.pitch = 0; d.st = 'wander'; d.grace = 0.2; d.wait = 0.1 }
  } else if (d.st === 'search') {
    d.searchT -= dt; const ex = d.tx - d.x, ez = d.tz - d.z, el = Math.hypot(ex, ez)
    if (el > 0.8) { turnTo(d, Math.atan2(ex, ez), 6, dt); d.x += Math.sin(d.yaw) * 2.2 * dt; d.z += Math.cos(d.yaw) * 2.2 * dt; moving = 1 } else d.pose = 'eat2'
    if (d.searchT <= 0) { d.st = 'wander'; d.grace = 1.8; d.wait = 0.5 }
  } else if (d.st === 'lure') {
    const c = S.crumbs.find(c => Math.hypot(c.x - d.tx, c.z - d.tz) < 0.1)
    if (!c) { d.st = 'wander'; d.grace = 1.5; d.wait = 0.3 }
    else {
      const ex = d.tx - d.x, ez = d.tz - d.z, el = Math.hypot(ex, ez)
      if (el > 0.7) { turnTo(d, Math.atan2(ex, ez), 7, dt); d.x += Math.sin(d.yaw) * 3.4 * dt; d.z += Math.cos(d.yaw) * 3.4 * dt; moving = 2; run = true }
      else { d.pose = 'eat2'; d.lureT += dt; if (d.lureT > 3) { d.st = 'wander'; d.grace = 1.5; d.wait = 0.5 } }
    }
  }
  if (d.st !== 'rest') d.pitch = 0
  if (moving) d.pose = (run ? 'run' : 'walk') + Math.floor(((S.t * (run ? 10 : 6)) + d.ph) % 8)
  // 縁を出ない
  const rr = Math.hypot(d.x, d.z); if (rr > ARENA - 0.4) { d.x *= (ARENA - 0.4) / rr; d.z *= (ARENA - 0.4) / rr }
}
function pickTarget(d) {
  // 山のそばへ行きやすい（草を食べに）。山は危ない場所
  if (S.piles.length && R() < 0.4) { const p = S.piles[Math.floor(R() * S.piles.length)]; if (p.life > 0) return { x: p.x + rand(-1.4, 1.4), z: p.z + rand(-1.4, 1.4) } }
  const a = R() * 6.283, r = Math.sqrt(R()) * (ARENA - 1.5); return { x: Math.cos(a) * r, z: Math.sin(a) * r }
}
function tickDeerVisual(dt) { for (const d of S.deer) { if (d.st === 'chase' && S.eaten) d.pose = 'eat0' } }
function caught(d) {
  S.over = true; S.eaten = true; player.visible = false; ring.visible = false
  Snd.play('ng', { vol: 0.8, rate: 0.8 }); msg('パクッ', 1200)
  d.pose = 'eat2'; d.x = S.px; d.z = S.pz; d.yaw = Math.atan2(S.px - d.x, 1)
  const sec = Math.floor(S.t)
  finish(false, sec)
}
function win() { S.over = true; Snd.play('ok', { vol: 0.8 }); finish(true, 60) }
function finish(clear, sec) {
  for (const id of ['#hud', '#drop', '#pad', '#stick']) $(id).hidden = true
  hint(''); $('#state').textContent = ''; document.querySelectorAll('.arrow').forEach(a => a.style.display = 'none')
  $('#rtitle').textContent = clear ? '逃げ切った' : '食べられた'
  $('#rcount').textContent = sec
  $('#rrank').textContent = clear ? '芝の上の伝説' : sec >= 45 ? 'あと少しで逃げ切り' : sec >= 25 ? 'しぶとい一枚' : sec >= 10 ? 'ひとかじり' : 'すぐ食べられた'
  $('#rnote').textContent = `かけら ${S.drops}回  山に紛れた ${S.hides}回`
  setTimeout(() => show('result'), clear ? 600 : 1300); window.__ndCResult = { clear, sec }
}

// ---- 描画 ----
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler()
function render() {
  if (S) {
    S.camx += (S.px - S.camx) * 0.08; S.camz += (S.pz - S.camz) * 0.08
    camera.position.set(S.camx * 0.85, 7.2, S.camz * 0.85 + 8.4); camera.lookAt(S.camx * 0.85, 0, S.camz * 0.85 - 1.8)
    player.position.set(S.px, S.hidden ? 0.0 : 0.02 + Math.abs(Math.sin(S.t * 8)) * 0.04 * Math.min(1, Math.hypot(S.vx, S.vz)), S.pz)
    player.scale.setScalar(S.hidden ? 0.7 : 1); player.rotation.y = S.t * 0.6
    ring.position.set(S.px, 0.04, S.pz); ring.material.opacity = S.hidden ? 0.15 : 0.7
    // 視線の扇と印
    let n = 0, mk = 0
    for (const d of S.deer) {
      if (d.st === 'wander' || d.st === 'alert' || d.st === 'search') {
        _p.set(d.x, 0.05, d.z); _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, d.yaw); _s.setScalar(VIS_R); _m.compose(_p, _q, _s); fan.setMatrixAt(n++, _m)
      }
      if (d.st === 'alert' || d.st === 'chase') { _p.set(d.x, 1.9 + Math.sin(S.t * 10) * 0.08, d.z); _q.identity(); _s.setScalar(d.st === 'alert' ? 1.3 : 1); _m.compose(_p, _q, _s); marks.setMatrixAt(mk++, _m) }
    }
    fan.count = n; fan.instanceMatrix.needsUpdate = true; marks.count = mk; marks.instanceMatrix.needsUpdate = true
    arrows()
  }
  herd.update(); shadows.update(herd.deer); stage.render()
}
const arrowEls = []
function arrows() {
  const host = $('#arrows'); let k = 0
  const W = innerWidth, H = innerHeight
  if (!S.over) for (const d of S.deer) {
    if (d.st !== 'chase' && d.st !== 'alert') continue
    const p = project(camera, stage.cv, d.x, 0.8, d.z)
    if (p.x > 14 && p.x < W - 14 && p.y > 90 && p.y < H - 14) continue
    if (k >= 8) break
    let el = arrowEls[k]; if (!el) { el = arrowEls[k] = document.createElement('div'); el.className = 'arrow'; host.appendChild(el) }
    const cx = W / 2, cy = H / 2, dx = p.x - cx, dy = p.y - cy, sc = Math.min((W / 2 - 22) / Math.abs(dx || 1), (H / 2 - 40) / Math.abs(dy || 1))
    const ax = cx + dx * sc, ay = cy + dy * sc
    el.style.display = 'block'; el.style.left = (ax - 11) + 'px'; el.style.top = (ay - 10) + 'px'; el.style.transform = `rotate(${Math.atan2(dy, dx) * 180 / Math.PI + 90}deg)`
    k++
  }
  for (let i = k; i < arrowEls.length; i++) arrowEls[i].style.display = 'none'
}
const dbg = loop(update, render)
$('#start').addEventListener('click', start)
$('#retry').addEventListener('click', () => { Snd.init(); player.visible = true; ring.visible = true; show('none'); start() })
show('title'); hideLoad()
window.__ndC = {
  dropNow: () => dropCrumb(),
  dbg, get S() { return S }, ARENA, P_SPEED,
  padXY: () => ({ x: innerWidth * 0.5, y: innerHeight * 0.72 }),
  dropXY: () => { const r = $('#drop').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } },
  // bot 用: 鹿の位置・状態
  world: () => S ? { ARENA, px: S.px, pz: S.pz, hidden: S.hidden, left: S.left, charges: S.charges, over: S.over, deer: S.deer.map(d => ({ x: d.x, z: d.z, yaw: d.yaw, st: d.st })), piles: S.piles.map(p => ({ x: p.x, z: p.z, life: p.life })) } : null,
}
window.__ndCReady = true
