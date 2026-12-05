import '../mute-auto.mjs'
import { chromium } from 'playwright'
// 場面ごとに撮る: 追う・渡る・取る・ひっくり返る・取られる・結果
const url = process.argv[2] || 'http://localhost:5674/e/', out = process.argv[3] || 'shots', W = +(process.argv[4] || 390), H = +(process.argv[5] || 844)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: W, height: H }, locale: 'ja-JP', hasTouch: true, isMobile: true })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(url); await p.waitForFunction('window.__ndEReady', null, { timeout: 30000 })
await p.waitForTimeout(600); await p.screenshot({ path: `${out}/e_title_${W}.png` })
const shot = async n => { await p.waitForTimeout(250); await p.screenshot({ path: `${out}/e_${n}_${W}.png` }) }
for (const [mode, seed, steps] of [['human', 3, [['p', 100, 'chase'], ['curb', 40, 'cross'], ['end', 12, 'got']]], ['hold', 5, [['flip', 25, 'flip']]], ['idle', 2, [['bump', 2, 'bump'], ['end', 10, 'taken']]]]) {
  await p.click('#start').catch(() => p.evaluate(() => document.getElementById('retry').click()))
  await p.waitForTimeout(300)
  await p.evaluate(([m, s]) => { window.__ndE.dbg.pause(true); window.__ndE.autoplay(m, s); window.__ndE.S.trace = true }, [mode, seed])
  for (const [ev, after, name] of steps) {
    const ok = await p.evaluate(([ev, after]) => { const E = window.__ndE; const r = ev === 'p' ? true : E.until(ev, 9000, ev === 'flip' ? 'you' : undefined); E.dbg.step(after); return r }, [ev, after])
    await shot(name + (ok ? '' : '_MISSING'))
  }
  if (mode !== 'idle') { await p.evaluate(() => { const E = window.__ndE; E.endNow(); E.dbg.step(3); E.dbg.pause(false) }); await p.waitForSelector('#result:not([hidden])'); await p.waitForTimeout(500) }
}
await p.evaluate(() => { const E = window.__ndE; E.endNow(); E.dbg.step(3); E.dbg.pause(false) })
await p.waitForSelector('#result:not([hidden])'); await p.waitForTimeout(800); await shot('result')
console.log(JSON.stringify({ errs: errs.slice(0, 5), result: await p.evaluate('window.__ndEResult') }))
await b.close()
