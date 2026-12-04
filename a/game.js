import { THREE, makeStage, addPark, addShadows, loadDeer, Herd, guards, rand, clamp, rng, setupSound, $, show, hideLoad, loop, project } from '../shared/common.js'
import { Horn } from '../shared/horn.js'
guards()

const DUR = 60
const SHORT_MAX = 0.4       // これ未満は短、以上は長
const SLOTS = [{ x: -2.5, z: -7.2, rate: 0.89 }, { x: 0, z: -9.5, rate: 1 }, { x: 2.5, z: -7.2, rate: 1.26 }]
const POSES_IDLE = ['idle', 'idle2', 'eat3']

const stage = makeStage({ fov: 52, fog: [0xd6e4e6, 26, 70] })
const { scene, camera } = stage
addPark(scene, { radius: 70, forestAt: -18, trees: 150, spread: 1.4, tscale: 0.6 })
camera.position.set(0, 4.6, 8.5); camera.lookAt(0, 0.7, -5)
const baked = await loadDeer('../')
const herd = new Herd(scene, baked, 420)
const shadows = addShadows(scene, 420)
const horn = new Horn(); setupSound('../')
const boards = $('#boards')
let R = rng(Date.now())
let S = null   // 1プレイの状態

function newPhrase(len) { const p = []; for (let i = 0; i < len; i++) p.push(R() < 0.5 ? 0 : 1); return p }
const key = p => p.join('')
function pickPhrases(level) {
  const lenLo = level < 1 ? 2 : 3, lenHi = level < 1 ? 3 : 4
  const out = []
  let tries = 0
  while (out.length < 3 && tries++ < 200) {
    const p = newPhrase(lenLo + Math.floor(R() * (lenHi - lenLo + 1)))
    if (out.some(o => key(o).startsWith(key(p)) || key(p).startsWith(key(o)))) continue
    out.push(p)
  }
  return out
}

function meadowSpot(i) {
  // 呼んだ順に、手前の草地へ並べる（螺旋。頭数が増えるほど小さく）
  const a = i * 2.39996, d = Math.sqrt(i + 0.5) * 0.62
  return { x: clamp(Math.cos(a) * d * 0.95, -4.6, 4.6), z: clamp(1.6 + Math.sin(a) * d * 0.5, -3, 5.2) }
}

function mkHerd(slot, phrases, size, startDelay = 0) {
  const sl = SLOTS[slot]
  const h = { slot, phrase: phrases, size, state: 'spawn', t: -startDelay, deer: [], board: null, pt: R() * 2, lit: -1 }
  const n = Math.min(size, 5)
  for (let i = 0; i < n; i++) {
    const lead = i === 0
    const d = herd.add({ x: sl.x + (lead ? 0 : rand(-1.6, 1.6)), z: sl.z + (lead ? 0 : rand(-2.4, -0.8)) - 8, yaw: lead ? 0 : rand(-0.6, 0.6) + Math.PI * 0.0, pose: 'walk0', s: lead ? 1.9 : rand(0.9, 1.15), tint: rand(0.9, 1.08), ph: R() * 8, home: null, hidden: true })
    d.home = { x: sl.x + (lead ? 0 : rand(-1.7, 1.7)), z: sl.z + (lead ? 0 : rand(-2.6, -0.7)) }
    d.lead = lead; h.deer.push(d)
  }
  const el = document.createElement('div'); el.className = 'board'
  for (const k of h.phrase[0]) { const s = document.createElement('span'); s.className = k ? 'l' : 's'; el.appendChild(s) }
  boards.appendChild(el); h.board = el; el.style.opacity = 0
  return h
}

function start() {
  Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.3); Snd.loop('wind', '../snd/wind.mp3', 0.12)
  if (!horn.buf) horn.load('../')
  for (const d of herd.deer) d.hidden = true
  herd.deer.length = 0; boards.innerHTML = ''
  R = rng(Date.now() & 0xffffff)
  const ph = pickPhrases(0)
  S = { t: 0, left: DUR, count: 0, combo: 0, level: 0, herds: [], meadow: [], seq: [], down: null, lastRel: -9, msgT: 0, over: false, miss: 0, hold: 0 }
  for (let i = 0; i < 3; i++) S.herds.push(mkHerd(i, [ph[i]], 6, i * 0.5))
  // 先頭の1群は最初から読める位置にいる
  S.started = true
  show('none'); $('#hud').hidden = false; $('#horn').hidden = false; $('#holdbar').hidden = false
  hint('群れの先頭が首を下げる長さを まねて押す')
  S.hintT = 6
}
function hint(t) { const h = $('#hint'); h.textContent = t; h.hidden = !t }
function msg(t, ms = 900) { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msg.t); msg.t = setTimeout(() => m.classList.remove('on'), ms) }

// ---- 入力: ホルンボタンの長押し ----
const btn = $('#horn'); let voice = null, downAt = 0, pid = null
function press(e) {
  if (!S || S.over || pid !== null) return
  e && e.preventDefault(); pid = e ? e.pointerId : 0
  try { e && btn.setPointerCapture(e.pointerId) } catch (er) {}
  downAt = performance.now(); S.down = true; btn.classList.add('on')
  voice = horn.start(1, 0.85, false, 0)
  S.hintT = 0; hint('')
}
function release(e) {
  if (pid === null) return
  if (e && e.pointerId !== undefined && e.pointerId !== pid) return
  pid = null; btn.classList.remove('on'); voice && voice.stop(); voice = null
  if (!S || !S.down) return
  S.down = false
  const dur = (performance.now() - downAt) / 1000
  note(dur >= SHORT_MAX ? 1 : 0, dur)
  $('#holdbar b').style.width = '0'
}
btn.addEventListener('pointerdown', press)
btn.addEventListener('pointerup', release); btn.addEventListener('pointercancel', release); btn.addEventListener('lostpointercapture', release)

// 吹いた1音を受け付ける。どの群れの節の頭にも合わなくなったらその場で失敗
function note(kind, dur) {
  if (S.over) return
  S.seq.push(kind); S.lastRel = S.t
  const alive = S.herds.filter(h => h.state === 'wait')
  const match = alive.filter(h => key(h.phrase[0]).startsWith(key(S.seq)))
  const done = alive.find(h => key(h.phrase[0]) === key(S.seq))
  S.herds.forEach(h => h.board && h.board.classList.toggle('sel', match.includes(h)))
  if (done) { success(done); return }
  if (!match.length) fail()
}
function success(h) {
  S.seq.length = 0; S.combo++; S.level++
  Snd.play('ok', { vol: 0.8 })
  h.state = 'come'; h.t = 0
  const bonus = h.size + Math.min(S.combo - 1, 6) * 2
  h.bring = bonus
  // 呼ばれた頭数ぶんの鹿を草地へ（見た目は先頭＋数頭が走り、残りは後ろから湧く）
  const base = S.meadow.length
  for (let k = 0; k < bonus; k++) {
    const sp = meadowSpot(base + k)
    let d
    if (k < h.deer.length) d = h.deer[k]
    else d = herd.add({ x: h.deer[0].home.x + rand(-2, 2), z: SLOTS[h.slot].z - 6 - rand(0, 4), yaw: 0, pose: 'run0', s: 0.9, tint: rand(0.9, 1.08), ph: R() * 8, hidden: false })
    d.target = sp; d.lead = false; d.delay = k * 0.045; d.s = 0.8; S.meadow.push(d)
    d.mode = 'run'
  }
  S.count += bonus; $('#count').textContent = S.count
  S.board = h.board; h.board.style.opacity = 0
  msg(S.combo >= 3 ? `${S.combo}れんぞく！` : 'あつまった', 800)
}
function fail() {
  S.seq.length = 0; S.combo = 0; S.miss++
  S.herds.forEach(h => h.board && h.board.classList.remove('sel'))
  Snd.play('ng', { vol: 0.7 })
  S.left = Math.max(0, S.left - 2)
  for (const h of S.herds) if (h.state === 'wait') h.shrug = 1.2
  msg('節がちがう  -2秒', 900)
}

function respawn(h) {
  const ph = pickPhrases(S.level)
  const used = S.herds.filter(o => o !== h && o.state !== 'gone').map(o => o.phrase[0])
  let p = ph.find(x => !used.some(u => key(u).startsWith(key(x)) || key(x).startsWith(key(u)))) || ph[0]
  const nh = mkHerd(h.slot, [p], 5 + Math.min(S.level, 8), 0.3)
  S.herds[S.herds.indexOf(h)] = nh
}

function end() {
  S.over = true; hint(''); $('#horn').hidden = true; $('#holdbar').hidden = true; $('#hud').hidden = true
  for (const h of S.herds) h.board && (h.board.style.opacity = 0)
  const c = S.count
  $('#rcount').textContent = c
  $('#rrank').textContent = c >= 160 ? '鹿寄せ名人' : c >= 90 ? '飛火野の主' : c >= 40 ? '森に届く音' : c >= 10 ? 'はじめの一吹き' : 'どんぐり待ち'
  $('#rnote').textContent = S.miss ? `外した回数 ${S.miss}` : '一度も外さず'
  Snd.duck(0.5, 1)
  setTimeout(() => show('result'), 1200)
  window.__ndAResult = c
}

// ---- 更新 ----
function walkPose(d, t, run) { const f = Math.floor((t * (run ? 9 : 6) + d.ph) % 8); return (run ? 'run' : 'walk') + f }
function update(dt) {
  if (!S || !S.started) { idleHerd(dt); return }
  S.t += dt
  if (!S.over) { S.left -= dt; if (S.left <= 0) { S.left = 0; end() } }
  $('#tleft').textContent = Math.ceil(S.left)
  if (S.hintT > 0) { S.hintT -= dt; if (S.hintT <= 0) hint('') }
  // 吹いている最中の長さ表示
  if (S.down) { const w = Math.min(1, (performance.now() - downAt) / 1000 / 0.8); $('#holdbar b').style.width = (w * 100) + '%' }
  // 節の途中で止まったら、1.1秒の沈黙でやり直し
  if (S.seq.length && !S.down && S.t - S.lastRel > 1.4) { S.seq.length = 0; S.herds.forEach(h => h.board && h.board.classList.remove('sel')) }
  for (const h of S.herds) herdStep(h, dt)
  // 草地の鹿
  for (const d of S.meadow) meadowStep(d, dt)
  // 音で距離感: 群れが節を示す時にホルンが遠くで鳴る
}
function idleHerd(dt) {}

function herdStep(h, dt) {
  const sl = SLOTS[h.slot]
  h.t += dt
  if (h.state === 'spawn') {
    if (h.t < 0) return
    let arrived = true
    for (const d of h.deer) {
      d.hidden = false
      const dx = d.home.x - d.x, dz = d.home.z - d.z, dist = Math.hypot(dx, dz)
      if (dist > 0.12) { arrived = false; const v = 2.4 * dt; d.x += dx / dist * v; d.z += dz / dist * v; d.yaw = Math.atan2(dx, dz); d.pose = walkPose(d, h.t, false) } else { d.yaw = d.lead ? 0 : d.yaw; d.pose = 'idle' }
    }
    if (arrived) { h.state = 'wait'; h.t = 0; h.pt = 0.5 + R() * 1.2; h.board.style.opacity = 1 }
    return
  }
  if (h.state === 'wait') {
    // 先頭が首を下げて節を見せる（短=0.25秒 長=0.75秒）
    const lead = h.deer[0]
    const ph = h.phrase[0]
    const gap = 0.32, tail = 1.9
    let cyc = ph.reduce((a, k) => a + (k ? 0.75 : 0.25) + gap, 0) + tail
    let tt = h.pt % cyc, acc = 0, lit = -1, down = false
    for (let i = 0; i < ph.length; i++) { const L = ph[i] ? 0.75 : 0.25; if (tt >= acc && tt < acc + L) { lit = i; down = true } acc += L + gap }
    if (lit !== h.lit) {
      if (lit >= 0 && h.deer[0]) {
        // 遠くでホルンが同じ長さ鳴る（群れごとに高さが違う）
        const v = horn.start(SLOTS[h.slot].rate, 0.12, true, h.slot); setTimeout(() => v.stop(), ph[lit] ? 700 : 220)
      }
      h.lit = lit; [...h.board.children].forEach((s, i) => s.classList.toggle('lit', i === lit))
    }
    h.pt += dt
    lead.pose = h.shrug > 0 ? 'eat2' : down ? 'eat2' : 'idle'
    if (h.shrug > 0) { h.shrug -= dt; lead.pitch = Math.sin(h.t * 22) * 0.04; lead.yaw = Math.sin(h.t * 9) * 0.4 } else { lead.pitch = 0; lead.yaw = 0 }
    // 後ろの鹿は草を食べたり顔を上げたりする
    h.deer.forEach((d, i) => { if (i === 0) return; if (!d.pz || d.pz < h.t) { d.pz = h.t + 1.5 + R() * 3; d.pose = POSES_IDLE[Math.floor(R() * 3)] } })
    // 板の位置
    const p = project(camera, stage.cv, lead.x, 2.1, lead.z)
    const bw = h.board.offsetWidth / 2 + 6; h.board.style.left = clamp(p.x, bw, innerWidth - bw) + 'px'; h.board.style.top = p.y + 'px'
    return
  }
  if (h.state === 'come') {
    for (const d of h.deer) d.hidden = false
    // 先頭の群れの鹿は meadowStep が動かす
    if (h.t > 0.1) { h.state = 'gone'; setTimeout(() => { if (S && !S.over) respawn(h) }, 1800) }
  }
}

function meadowStep(d, dt) {
  d.hidden = false
  if (d.delay > 0) { d.delay -= dt; d.hidden = d.mode === 'run' && d.fresh; if (d.delay > 0) { d.pose = d.pose || 'idle'; return } }
  const t = S.t
  if (d.mode === 'run') {
    const dx = d.target.x - d.x, dz = d.target.z - d.z, dist = Math.hypot(dx, dz)
    if (dist > 0.1) {
      const sp = Math.min(7.5, 2 + dist * 1.2); d.x += dx / dist * sp * dt; d.z += dz / dist * sp * dt
      d.yaw = Math.atan2(dx, dz); d.pose = walkPose(d, t, true)
    } else { d.mode = 'rest'; d.rt = t + R() * 2; d.yaw = rand(-1, 1) + Math.PI * (R() < 0.5 ? 0 : 1); d.pose = 'idle' }
  } else if (t > d.rt) {
    d.rt = t + 1.5 + R() * 4; d.pose = POSES_IDLE[Math.floor(R() * 3)]; if (R() < 0.25) d.yaw += rand(-1, 1)
  }
}

function render() { herd.update(); shadows.update(herd.deer); stage.render() }
const dbg = loop(update, render)
$('#start').addEventListener('click', start)
$('#retry').addEventListener('click', () => { Snd.init(); show('none'); start() })
show('title'); hideLoad()
window.__ndA = {
  dbg, get S() { return S }, SHORT_MAX, herd,
  phrases: () => S ? S.herds.filter(h => h.state === 'wait').map(h => ({ slot: h.slot, phrase: h.phrase[0].slice() })) : [],
  point: h => { const lead = h.deer[0]; return project(camera, stage.cv, lead.x, 1, lead.z) },
  btnXY: () => { const r = btn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } },
  count: () => S ? S.count : 0,
}
window.__ndAReady = true
