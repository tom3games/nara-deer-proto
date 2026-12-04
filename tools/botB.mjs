import '../mute-auto.mjs'
import { chromium } from 'playwright'
const url = process.argv[2] || 'http://localhost:5671/b/index.html', mode = process.argv[3] || 'good', W = +(process.argv[4] || 390), H = +(process.argv[5] || 844)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const ctx = await b.newContext({ viewport: { width: W, height: H } })
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(url); await p.waitForFunction('window.__ndBReady')
await p.click('#start')
const sleep = ms => p.waitForTimeout(ms)
const t0 = Date.now(); let shots = 0; const done = new Set(), seen = new Set()
let st = 0
while (Date.now() - t0 < 70000) {
  if (await p.evaluate('window.__ndB.S && window.__ndB.S.over')) break
  if (mode === 'idle') { await sleep(500); continue }
  const pend = await p.evaluate('window.__ndB.pending()'), now = await p.evaluate('window.__ndB.now()')
  const xy = await p.evaluate('window.__ndB.btnXY()')
  const nxt = pend.find(q => !done.has(q.early.toFixed(3)))
  if (!nxt) { await sleep(60); continue }
  const react = 0.25 + Math.random() * 0.35   // 人の反応遅れ
  const target = nxt.early + react + (mode === 'late' ? 1.5 : 0)
  if (now < target) { await sleep(Math.max(20, (target - now) * 1000 - 30)); continue }
  done.add(nxt.early.toFixed(3))
  let type = nxt.type
  if (mode === 'wrong') type = type === 2 ? 1 : 2
  const press = async d => { await p.mouse.move(xy.x, xy.y); await p.mouse.down(); await sleep(d); await p.mouse.up() }
  if (type === 1) await press(120 + Math.random() * 120)
  else if (type === 2) await press(560 + Math.random() * 200)
  else { await press(110); await sleep(150); await press(110) }
  const c = await p.evaluate('window.__ndB.count()')
  if (shots < 3 && c > 15 + shots * 20) await p.screenshot({ path: `shots/b_play${shots++}.png` })
}
await sleep(1800)
console.log(JSON.stringify({ mode, result: await p.evaluate('window.__ndBResult'), errs: errs.slice(0, 5), ms: Date.now() - t0, S: await p.evaluate('({w:window.__ndB.S.wins,m:window.__ndB.S.miss,best:window.__ndB.S.best})') }))
await p.screenshot({ path: `shots/b_result_${mode}.png` }); await b.close()
