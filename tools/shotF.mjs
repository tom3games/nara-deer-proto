import '../mute-auto.mjs'
import { chromium } from 'playwright'
// F の場面ごとに撮る。node tools/shotF.mjs [url] [outdir] [W] [H]
const url = process.argv[2] || 'http://localhost:5681/f/', out = process.argv[3] || 'shots', W = +(process.argv[4] || 390), H = +(process.argv[5] || 844)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: W, height: H }, locale: 'ja-JP', hasTouch: true, isMobile: true })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(url); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
await p.waitForTimeout(800); await p.screenshot({ path: `${out}/f_title_${W}.png` })
const shot = async n => { await p.waitForTimeout(200); await p.screenshot({ path: `${out}/f_${n}_${W}.png` }) }
const which = process.argv[6] || 'all'
for (const [mode, seed, steps] of [['trick', 1, [['p', 200, 'run'], ['trick', 8, 'trick'], ['throw', 30, 'throw'], ['cue', 40, 'fork'], ['p', 700, 'mid'], ['trick', 10, 'trick2'], ['p', 900, 'mid2'], ['trick', 6, 'trick3']]], ['run', 2, [['oops', 8, 'oops']]]]) {
  await p.click('#start').catch(() => p.evaluate(() => document.getElementById('retry').click()))
  await p.waitForTimeout(300)
  await p.evaluate(([m, s]) => { window.__ndF.dbg.pause(true); window.__ndF.start(s); window.__ndF.autoplay(m, s) }, [mode, seed])
  for (const [ev, after, name] of steps) {
    const ok = await p.evaluate(([ev, after]) => { const E = window.__ndF; const r = ev === 'p' ? true : E.until(ev, 9000); for (let i = 0; i < after; i++) E.dbg.step(1); return r }, [ev, after])
    // 描画の時間を進める（アニメのため）
    await p.evaluate(() => window.__ndF.dbg.step(1))
    await shot(name + (ok ? '' : '_MISSING'))
  }
  await p.evaluate(() => { const E = window.__ndF; for (let i = 0; i < 2000 && !E.S.over; i++) E.dbg.step(1); E.dbg.pause(false) })
  await p.waitForSelector('#result:not([hidden])', { timeout: 15000 }); await p.waitForTimeout(700); await shot('result_' + mode)
}
console.log(JSON.stringify({ errs: errs.slice(0, 8), result: await p.evaluate('window.__ndFResult') }))
await b.close()
