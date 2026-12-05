import '../mute-auto.mjs'
import { chromium } from 'playwright'
// F（3D）の場面を撮る。node tools/shot3d.mjs outdir mode seed steps...
const out = process.argv[2] || 'shots/f8', mode = process.argv[3] || 'short', seed = +(process.argv[4] || 3), steps = (process.argv[5] || '60,300,600,900').split(',').map(Number)
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ja-JP', hasTouch: true, isMobile: true })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto('http://localhost:5681/f/'); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
await p.waitForTimeout(800); await p.screenshot({ path: `${out}/title.png` })
await p.click('#start'); await p.waitForTimeout(300)
await p.evaluate(([m, s]) => { const E = window.__ndF; E.dbg.pause(true); E.start(s); E.autoplay(m, s) }, [mode, seed])
let done = 0
for (const st of steps) { const w = await p.evaluate(n => { const E = window.__ndF; E.run(n); return E.world() }, st - done); done = st; await p.evaluate(() => window.__ndF.run(1)); await p.waitForTimeout(150); await p.screenshot({ path: `${out}/s${st}.png` }); console.log(st, JSON.stringify(w)) }
// 上から見た地図
await p.evaluate(() => { window.__ndF.cam = (y, th) => [y.x * 0.0 + 0.01, 95, 0.01 + 0, 0, 0, 0] ; window.__ndF.run(1) }); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/top.png` })
console.log(JSON.stringify(errs.slice(0, 5)))
await b.close()
