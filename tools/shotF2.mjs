import '../mute-auto.mjs'
import { chromium } from 'playwright'
// F の終わりの場面（取り返す・屋根でかじる）を実時間で撮る
const out = process.argv[2] || 'shots/f2', W = +(process.argv[3] || 390), H = +(process.argv[4] || 844)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: W, height: H }, locale: 'ja-JP', hasTouch: true, isMobile: true })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto('http://localhost:5681/f/'); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
for (const [mode, seed, ev, name] of [['trick', 1, 'catch', 'catch'], ['run', 2, 'roof', 'roof']]) {
  const ok = await p.evaluate(([m, s, ev]) => { const E = window.__ndF; E.dbg.pause(true); E.start(s); E.autoplay(m, s); const r = E.until(ev, 12000); E.dbg.pause(false); return r }, [mode, seed, ev])
  for (const ms of [300, 1500, 3000]) { await p.waitForTimeout(ms === 300 ? 300 : 1300); await p.screenshot({ path: `${out}/end_${name}_${ms}.png` }) }
  await p.waitForSelector('#result:not([hidden])', { timeout: 20000 }); await p.waitForTimeout(800); await p.screenshot({ path: `${out}/end_${name}_result.png` })
  console.log(name, ok)
}
console.log(JSON.stringify(errs.slice(0, 5)))
await b.close()
