import '../mute-auto.mjs'
import { chromium } from 'playwright'
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
await p.goto('http://localhost:5681/f/'); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
const grid = JSON.parse(process.argv[2]), N = +(process.argv[3] || 20), modes = (process.argv[4] || 'trick,novice').split(',')
for (const g of grid) {
  const o = await p.evaluate(([g, N, modes]) => { Object.assign(window.__ndF.TUNE, g); const o = {}; for (const m of modes) { const rs = []; for (let s = 1; s <= N; s++) rs.push(window.__ndF.sim(m, s * 101)); const c = rs.filter(r => r.caught); o[m] = `${c.length}/${N} t=${(c.reduce((a, r) => a + r.time, 0) / Math.max(1, c.length)).toFixed(0)} min=${(rs.reduce((a, r) => a + r.minGap, 0) / N).toFixed(1)} tr=${(rs.reduce((a, r) => a + r.tricks, 0) / N).toFixed(1)} st=${(rs.reduce((a, r) => a + r.stumbles, 0) / N).toFixed(1)}` } return o }, [g, N, modes])
  console.log(JSON.stringify(g), JSON.stringify(o))
}
await b.close()
