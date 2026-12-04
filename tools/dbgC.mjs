import '../mute-auto.mjs'
import { chromium } from 'playwright'
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
await p.goto('http://localhost:5671/c/index.html'); await p.waitForFunction('window.__ndCReady'); await p.click('#start')
for (let i = 0; i < 9; i++) {
  await p.waitForTimeout(700)
  console.log(JSON.stringify(await p.evaluate(() => { const w = __ndC.world(); if (!w) return null; return { t: __ndC.dbg.tick, p: [w.px.toFixed(1), w.pz.toFixed(1)], d: w.deer.map(d => [d.x.toFixed(1), d.z.toFixed(1), d.st].join(':')).join(' ') } })))
}
await b.close()
