import '../mute-auto.mjs'
import { chromium } from 'playwright'
// F の人物の見た目を近くから撮る。node tools/lookF.mjs out
const out = process.argv[2] || 'shots/f'
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message))
await p.goto('http://localhost:5681/f/'); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
await p.evaluate(() => { for (const s of document.querySelectorAll('.screen')) s.hidden = true })
const views = { deer_side: 'y=>[y.x+2.6,1.5,-y.s+0.2, y.x,1.2,-y.s]', deer_front: 'y=>[y.x+0.6,1.6,-y.s-2.6, y.x,1.3,-y.s]', deer_back: 'y=>[y.x+0.3,1.7,-y.s+2.8, y.x,1.2,-y.s]', thief_front: '(y,t)=>[t.x+0.4,1.6,-t.s-2.4, t.x,1.3,-t.s]', thief_back: '(y,t)=>[t.x-0.6,1.7,-t.s+2.6, t.x,1.2,-t.s]' }
for (const [n, f] of Object.entries(views)) { await p.evaluate(f => { window.__ndF.cam = eval(f) }, f); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/look_${n}.png` }) }
console.log(errs)
await b.close()
