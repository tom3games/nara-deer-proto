import '../mute-auto.mjs'
import { chromium } from 'playwright'
const url = process.argv[2] || 'http://localhost:5671/a/index.html', mode = process.argv[3] || 'good', W = +(process.argv[4] || 390), H = +(process.argv[5] || 844)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: false })
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(url); await p.waitForFunction('window.__ndAReady')
await p.click('#start')
const sleep = ms => p.waitForTimeout(ms)
const t0 = Date.now(); let shots = 0, tries = 0, ok = 0
while (Date.now() - t0 < 66000) {
  const over = await p.evaluate('window.__ndA.S && window.__ndA.S.over')
  if (over) break
  const ph = await p.evaluate('window.__ndA.phrases()')
  if (!ph.length) { await sleep(300); continue }
  if (mode === 'idle') { await sleep(1000); continue }
  const target = ph[Math.floor(Math.random() * ph.length)]
  const seq = mode === 'wrong' ? [0, 0, 0, 0, 0] : target.phrase
  const xy = await p.evaluate('window.__ndA.btnXY()')
  await sleep(600 + Math.random() * 400)   // 人の反応
  tries++
  for (const k of seq) {
    await p.mouse.move(xy.x, xy.y); await p.mouse.down()
    await sleep(mode === 'sloppy' ? (k ? 400 + Math.random() * 450 : 130 + Math.random() * 290) : (k ? 650 + Math.random() * 200 : 150 + Math.random() * 120))
    await p.mouse.up(); await sleep(280 + Math.random() * 120)
  }
  await sleep(300)
  const c = await p.evaluate('window.__ndA.count()')
  if (c > ok) { ok = c }
  if (shots < 3 && c > 20 * (shots + 1)) { await p.screenshot({ path: `shots/a_play${shots++}.png` }) }
}
await sleep(1800)
console.log(JSON.stringify({ mode, result: await p.evaluate('window.__ndAResult'), count: ok, tries, errs: errs.slice(0, 5), ms: Date.now() - t0 }))
await p.screenshot({ path: `shots/a_result_${mode}.png` })
await b.close()
