import '../mute-auto.mjs'
import { chromium } from 'playwright'
const url = process.argv[2] || 'http://localhost:5673/c/', mode = process.argv[3] || 'good', W = 390, H = 844
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: W, height: H } })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(url); await p.waitForFunction('window.__ndCReady'); await p.click('#start')
const sleep = ms => p.waitForTimeout(ms)
const t0 = Date.now(); let down = false, shots = 0; const origin = { x: W * 0.4, y: H * 0.62 }
let wander = 0
while (Date.now() - t0 < 80000) {
  const w = await p.evaluate('window.__ndC.world()'); if (!w || w.over) break
  if (mode === 'idle') { await sleep(500); continue }
  let tx = w.spot.x, tz = w.spot.z
  if (w.hand <= 2) { let best = null, bd = 99; for (const s of w.stalls) { const d = Math.hypot(s.x - w.px, s.z - w.pz); if (d < bd) { bd = d; best = s } } if (best && bd < 9) { tx = best.x; tz = best.z } }
  // 野良の鹿が近くにいれば少し寄り道（行列を伸ばす）
  if (w.line < 60) { let near = null, nd = 6; for (const d of w.deer) { const L = Math.hypot(d.x - w.px, d.z - w.pz); if (d.st === 'wander' && L < nd && L > 1.5) { nd = L; near = d } } if (near && w.hand >= 3) { tx = (tx + near.x * 2) / 3; tz = (tz + near.z * 2) / 3 } }
  let dx = tx - w.px, dz = tz - w.pz; const L = Math.hypot(dx, dz) || 1
  if (mode === 'zigzag') { wander += 0.4; dx += Math.sin(wander) * 8; dz += Math.cos(wander) * 8 }
  if (mode === 'stopper' && Math.floor(w.left / 5) % 2 === 0) { if (down) { await p.mouse.up(); down = false } await sleep(150); continue }
  const k = 50, n = Math.hypot(dx, dz) || 1
  if (!down) { await p.mouse.move(origin.x, origin.y); await p.mouse.down(); down = true }
  await p.mouse.move(origin.x + dx / n * k, origin.y + dz / n * k)
  if (shots < 3 && Date.now() - t0 > 18000 * (shots + 1)) await p.screenshot({ path: `shots/c_play${shots++}.png` })
  await sleep(110 + Math.random() * 60)
}
if (down) await p.mouse.up(); await sleep(1800)
console.log(JSON.stringify({ mode, result: await p.evaluate('window.__ndCResult'), errs: errs.slice(0, 5), ms: Date.now() - t0 }))
await p.screenshot({ path: `shots/c_result_${mode}.png` }); await b.close()
