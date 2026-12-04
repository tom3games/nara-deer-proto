import { THREE, makeStage, addPark, addShadows, loadDeer, Herd, guards, rand, clamp, rng, setupSound, $, show, hideLoad, loop } from '../shared/common.js'
guards()

const DUR = 60
const DEEP_MIN = 0.4         // これ以上の長押しは深いお辞儀
const stage = makeStage({ fov: 54, fog: [0xd9e6e3, 24, 80] })
const { scene, camera } = stage
addPark(scene, { radius: 60, forestAt: -32, trees: 140, spread: 1.3, tscale: 0.7 })
camera.position.set(0, 3.0, 7.2); camera.lookAt(0, 0.8, -4)
const baked = await loadDeer('../')
const herd = new Herd(scene, baked, 340)
const shadows = addShadows(scene, 340)
setupSound('../')
let R = rng(Date.now())
let S = null
let leader = null

// 礼の種類: 0=なし 1=浅 2=深 3=ダブル（浅2回）
const TELL = { 2: 'low', 3: 'idle2' }
function pickType(k) {
  if (k < 3) return k === 0 ? 1 : k === 1 ? 2 : 1   // 最初は見て覚える
  const r = R()
  const hard = S.t > 24
  if (r < 0.14) return 0
  if (r < 0.46) return 1
  if (r < (hard ? 0.76 : 0.84)) return 2
  return 3
}
function spot(i) {
  // 先頭の後ろに、段ごとに広がる群れ。段の頭数は 3→9
  let r = 0, n = 3, left = i
  while (left >= n) { left -= n; r++; n = Math.min(3 + r, 9) }
  const step = 0.68, x = (left - (n - 1) / 2) * step + (r % 2 ? 0.2 : -0.1)
  return { x: x + rand(-0.12, 0.12), z: -1.5 - r * 0.78 + rand(-0.15, 0.15) }
}
function addFollower() {
  const i = S.herd.length, sp = spot(i)
  const d = herd.add({ x: sp.x, z: sp.z, yaw: rand(-0.5, 0.5), pose: 'idle', s: 0.85 * rand(0.92, 1.08), tint: rand(0.9, 1.08), lag: R() * 0.14, base: 'idle', pz: 0 })
  S.herd.push(d); return d
}
function start() {
  Snd.init(); Snd.loop('amb', '../snd/birds.mp3', 0.3); Snd.loop('wind', '../snd/wind.mp3', 0.1)
  herd.deer.length = 0
  R = rng(Date.now() & 0xffffff)
  S = { t: 0, left: DUR, count: 1, herd: [], combo: 0, best: 0, lives: 3, beats: [], pend: [], taps: [], over: false, T: 1.3, started: true, unison: false, mirror: { pose: null, t: 0 }, down: false, wins: 0, miss: 0, kBeat: 0 }
  leader = herd.add({ x: 0, z: 0, yaw: 0, pose: 'idle', s: 1.55, tint: 1 })
  for (let i = 0; i < 5; i++) addFollower()
  S.count = 1 + S.herd.length
  $('#count').textContent = S.count
  show('none'); for (const id of ['#hud', '#lives', '#bow', '#holdbar']) $(id).hidden = false
  setLives(); hint('鹿のお辞儀を見て、次の拍で同じ深さで返す')
  S.hintT = 6; S.next = 1.4; S.nextType = 1   // 最初の礼までの時間
}
function setLives() { [...$('#lives').children].forEach((e, i) => e.classList.toggle('x', i >= S.lives)) }
function hint(t) { const h = $('#hint'); h.textContent = t; h.hidden = !t }
function msg(t, ms = 700) { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msg.t); msg.t = setTimeout(() => m.classList.remove('on'), ms) }

// ---- 入力 ----
const btn = $('#bow'); let pid = null, downAt = 0
btn.addEventListener('pointerdown', e => {
  if (!S || S.over || pid !== null) return; e.preventDefault(); pid = e.pointerId
  try { btn.setPointerCapture(e.pointerId) } catch (er) {}
  downAt = performance.now(); S.down = true; S.downT = S.t; btn.classList.add('on'); S.hintT = 0; hint('')
})
function rel(e) {
  if (pid === null || (e && e.pointerId !== undefined && e.pointerId !== pid)) return
  pid = null; btn.classList.remove('on'); $('#holdbar b').style.width = '0'
  if (!S || !S.down) return; S.down = false
  const dur = (performance.now() - downAt) / 1000
  S.taps.push({ t: S.downT, dur, deep: dur >= DEEP_MIN }); S.mirror = { pose: null, t: S.t }
}
btn.addEventListener('pointerup', rel); btn.addEventListener('pointercancel', rel); btn.addEventListener('lostpointercapture', rel)

// ---- 判定 ----
function resolveTaps() {
  // タップのまとまり: 浅い2回が0.55秒以内ならダブル。最後の離しから0.6秒たつか、深い礼は即確定
  while (S.taps.length) {
    const a = S.taps[0]; let g
    if (a.deep) { g = { type: 2, t0: a.t }; S.taps.shift() }
    else {
      const b = S.taps[1]
      if (b && !b.deep && b.t - a.t < 0.6) { g = { type: 3, t0: a.t }; S.taps.splice(0, 2) }
      else if (S.t - (a.t + a.dur) > 0.62) { g = { type: 1, t0: a.t }; S.taps.shift() }
      else break
    }
    judge(g)
  }
}
function judge(g) {
  const i = S.pend.findIndex(p => g.t0 >= p.early && g.t0 <= p.late)
  if (i < 0) return miss('ずれた')
  const p = S.pend.splice(i, 1)[0]
  if (p.type !== g.type) return miss('深さがちがう')
  ok(p)
}
function ok(p) {
  S.combo++; S.best = Math.max(S.best, S.combo); S.wins++
  const gain = [0, 2, 3, 4][p.type] + Math.min(Math.floor(S.combo / 3), 5)
  for (let k = 0; k < gain; k++) if (S.herd.length < 330) addFollower()
  S.count = 1 + S.herd.length; $('#count').textContent = S.count
  Snd.play('ok', { vol: 0.55 })
  if (S.combo === 5) { S.unison = true; msg('礼が そろった！', 1100) } else if (S.combo > 5 && S.combo % 5 === 0) msg(`${S.combo}れんぞく！`, 800)
}
function miss(why) {
  S.combo = 0; S.unison = false; S.lives--; S.miss++; setLives()
  Snd.play('ng', { vol: 0.6 })
  msg(why, 800)
  S.shake = 0.7
  // 群れの1頭が気まずそうに去る
  const d = S.herd.pop(); if (d) { d.hidden = true; const i = herd.deer.indexOf(d); if (i >= 0) herd.deer.splice(i, 1) }
  S.count = 1 + S.herd.length; $('#count').textContent = S.count
  if (S.lives <= 0) end()
}
function end() {
  if (S.over) return; S.over = true; hint('')
  for (const id of ['#bow', '#holdbar', '#hud', '#lives']) $(id).hidden = true
  const c = 1 + S.herd.length
  $('#rcount').textContent = S.count
  $('#rtitle').textContent = S.left <= 0.01 ? 'お辞儀合戦 おしまい' : '礼が 続かなかった'
  $('#rrank').textContent = S.count >= 110 ? '奈良一の礼儀' : S.count >= 60 ? '礼がそろう群れ' : S.count >= 25 ? 'ちゃんと返せた' : 'まだ会釈'
  $('#rnote').textContent = `返した礼 ${S.wins}回  最高れんぞく ${S.best}`
  setTimeout(() => show('result'), 900); window.__ndBResult = S.count
}

// ---- 更新 ----
function bowPose(type, tt) {
  // tt: 礼の始まりからの秒。{pose, pitch}
  if (type === 1) return tt >= 0.05 && tt < 0.65 ? { pose: 'eat0', pitch: 0.08 } : null
  if (type === 2) return tt >= 0.05 && tt < 1.0 ? { pose: 'eat2', pitch: 0.16 } : null
  if (type === 3) return (tt >= 0.05 && tt < 0.4) || (tt >= 0.6 && tt < 0.95) ? { pose: 'eat0', pitch: 0.08 } : null
  return null
}
function update(dt) {
  if (!S || !S.started) return
  S.t += dt
  if (!S.over) {
    S.left -= dt; if (S.left <= 0) { S.left = 0; end() }
    $('#tleft').textContent = Math.ceil(S.left)
    S.T = 1.3 - 0.35 * (S.t / DUR)
    if (S.hintT > 0) { S.hintT -= dt; if (S.hintT <= 0) hint('') }
    // 次の拍を予約
    while (S.next <= S.t + 0.01 && S.left > 2.2) {
      const k = S.beats.length, type = S.nextType
      const b = { k, t: S.next, type }
      S.beats.push(b)
      if (type) S.pend.push({ type, early: b.t + 0.55, late: b.t + S.T + 0.7, beat: b })
      S.next += S.T; S.nextType = pickType(S.beats.length)
    }
    // 返せなかった礼
    for (let i = S.pend.length - 1; i >= 0; i--) if (S.t > S.pend[i].late) { S.pend.splice(i, 1); miss('返しそびれた') }
    resolveTaps()
    if (S.down) $('#holdbar b').style.width = Math.min(100, (performance.now() - downAt) / 1000 / 0.8 * 100) + '%'
  }
  // 先頭の鹿の動き: 直近の拍
  let lp = { pose: 'idle', pitch: 0 }
  for (let i = S.beats.length - 1; i >= Math.max(0, S.beats.length - 2); i--) {
    const b = S.beats[i]; if (!b.type) continue
    const tt = S.t - b.t
    const bp = bowPose(b.type, tt)
    if (bp) { lp = bp; break }
  }
  // 礼の前のしぐさ（先読み用）: 次の礼の約0.55秒前から、深い礼なら首を少し下げ、ダブルなら首を振る
  if (lp.pose === 'idle' && !S.over && S.next - S.t < 0.55 && S.next - S.t > 0) { const tl = TELL[S.nextType]; if (tl) lp = { pose: tl, pitch: 0.03 } }
  leader.pose = lp.pose; leader.pitch = lp.pitch
  if (S.shake > 0) { S.shake -= dt; leader.yaw = Math.sin(S.t * 30) * 0.35 * S.shake } else leader.yaw = 0
  // 群れ
  const mir = S.down ? ((performance.now() - downAt) / 1000 >= DEEP_MIN ? { pose: 'eat2', pitch: 0.16 } : { pose: 'eat0', pitch: 0.08 }) : null
  for (let i = 0; i < S.herd.length; i++) {
    const d = S.herd[i]
    if (mir) { d.pose = mir.pose; d.pitch = mir.pitch }
    else if (S.unison && !S.over) { d.pose = lp.pose === 'eat0' || lp.pose === 'eat2' ? lp.pose : 'idle'; d.pitch = d.pose === 'idle' ? 0 : lp.pitch }
    else { d.pitch = 0; if (S.t > d.pz) { d.pz = S.t + 1.5 + R() * 4; d.base = ['idle', 'idle', 'idle2', 'eat3'][Math.floor(R() * 4)] } d.pose = d.base }
  }
}
function render() { herd.update(); shadows.update(herd.deer); stage.render() }
const dbg = loop(update, render)
$('#start').addEventListener('click', start)
$('#retry').addEventListener('click', () => { Snd.init(); show('none'); start() })
show('title'); hideLoad()
window.__ndB = {
  dbg, get S() { return S }, DEEP_MIN,
  pending: () => S ? S.pend.map(p => ({ type: p.type, early: p.early, late: p.late })) : [],
  now: () => S ? S.t : 0,
  btnXY: () => { const r = btn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } },
  count: () => S ? S.count : 0,
}
window.__ndBReady = true
