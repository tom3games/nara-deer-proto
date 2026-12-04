import '../mute-auto.mjs'
import { chromium } from 'playwright'
const url = process.argv[2] || 'http://localhost:5671/c/index.html', mode = process.argv[3] || 'good', W = +(process.argv[4] || 390), H = +(process.argv[5] || 844)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const ctx = await b.newContext({ viewport: { width: W, height: H } })
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(url); await p.waitForFunction('window.__ndCReady')
await p.click('#start')
const sleep = ms => p.waitForTimeout(ms)
const t0 = Date.now(); let down = false, shots = 0, lastDrop = 0, react = []
const origin = { x: W * 0.4, y: H * 0.62 }
let lastWorld = null
while (Date.now() - t0 < 75000) {
  const w = await p.evaluate('window.__ndC.world()')
  if (!w || w.over) break
  if (mode === 'idle') { await sleep(500); continue }
  // 人の反応: 世界は 0.25 秒前のものを見て決める
  react.push(w); const wv = react.length > 4 ? react.shift() : w
  let fx = 0, fz = 0, threat = 0, near = 9
  for (const d of wv.deer) {
    const dx = wv.px - d.x, dz = wv.pz - d.z, L = Math.hypot(dx, dz) || 0.01
    const chase = d.st === 'chase' || d.st === 'alert'
    if (chase) { const wgt = 14 / (L * L + 1); fx += dx / L * wgt; fz += dz / L * wgt; threat++; near = Math.min(near, L) }
    else if (d.st === 'wander') {
      let ang = Math.atan2(dx, dz) - d.yaw; while (ang > Math.PI) ang -= 6.283; while (ang < -Math.PI) ang += 6.283
      if (L < 6.8 && Math.abs(ang) < 1.3) { const px = Math.cos(d.yaw), pz = -Math.sin(d.yaw); const side = (dx * px + dz * pz) > 0 ? 1 : -1; fx += px * side * 1.8 / (L * 0.4 + 1); fz += pz * side * 1.8 / (L * 0.4 + 1) }
      else if (L < 3) { fx += dx / L * 0.8; fz += dz / L * 0.8 }
    }
  }
  const rr = Math.hypot(wv.px, wv.pz)
  if (rr > 6.5) { const k = (rr - 6.5) * 0.9; fx -= wv.px / rr * k; fz -= wv.pz / rr * k; fx += -wv.pz / rr * 0.6 * (threat ? 1 : 0); fz += wv.px / rr * 0.6 * (threat ? 1 : 0) }
  if (threat) {
    let best = null, bd = 99; for (const pl of wv.piles) if (pl.life > 1) { const L = Math.hypot(pl.x - wv.px, pl.z - wv.pz); if (L < bd) { bd = L; best = pl } }
    if (best && bd < 4.5 && near > 1.8) { fx += (best.x - wv.px) / bd * 2; fz += (best.z - wv.pz) / bd * 2 }
  }
  if (threat && near < 3.6 && w.charges > 0 && Date.now() - lastDrop > 2500 && !w.hidden) { await p.evaluate('window.__ndC.dropNow()'); lastDrop = Date.now() }
  if (w.hidden) { fx = 0; fz = 0 }
  const L = Math.hypot(fx, fz); if (process.env.TRACE) console.log(((Date.now()-t0)/1000).toFixed(1), wv.px.toFixed(1), wv.pz.toFixed(1), fx.toFixed(1), fz.toFixed(1), threat, down)
  if (L < 0.15) { if (down) { await p.mouse.up(); down = false } }
  else {
    const k = threat ? 50 : Math.min(1, L / 1.5) * 46
    if (!down) { await p.mouse.move(origin.x, origin.y); await p.mouse.down(); down = true }
    await p.mouse.move(origin.x + fx / L * k, origin.y + fz / L * k)
  }
  if (shots < 3 && Date.now() - t0 > 12000 * (shots + 1)) await p.screenshot({ path: `shots/c_play${shots++}.png` })
  await sleep(110)
}
if (down) await p.mouse.up()
await sleep(1800)
console.log(JSON.stringify({ mode, result: await p.evaluate('window.__ndCResult'), errs: errs.slice(0, 5), ms: Date.now() - t0 }))
await p.screenshot({ path: `shots/c_result_${mode}.png` }); await b.close()
