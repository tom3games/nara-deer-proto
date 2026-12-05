import '../mute-auto.mjs'
import { chromium } from 'playwright'
// 人の速さの bot を種を変えて回す（ゲームの中で時間を進めるので速い）
const url = process.argv[2] || 'http://localhost:5674/e/', N = +(process.argv[3] || 12), modes = (process.argv[4] || 'human,rush,idle').split(',')
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message))
await p.goto(url); await p.waitForFunction('window.__ndEReady', null, { timeout: 30000 })
const out = {}
for (const m of modes) {
  const rs = []
  for (let s = 1; s <= N; s++) rs.push(await p.evaluate(([m, s]) => window.__ndE.sim(m, s * 101), [m, s]))
  const e = rs.map(r => r.eaten).sort((a, b) => a - b)
  const why = {}; for (const r of rs) for (const w of r.why) why[w] = (why[w] || 0) + 1
  out[m] = { eaten: e, mean: +(e.reduce((a, b) => a + b, 0) / N).toFixed(2), got1: rs.filter(r => r.eaten >= 1).length, got3: rs.filter(r => r.eaten >= 3).length, dist: Math.round(rs.reduce((a, r) => a + r.dist, 0) / N), why, honks: rs.reduce((a, r) => a + r.honks, 0), flips: rs.reduce((a, r) => a + r.flips, 0), t: Math.round(rs.reduce((a, r) => a + r.t, 0) / N) }
}
console.log(JSON.stringify(out, null, 1)); if (errs.length) console.log('ERRS', errs.slice(0, 5))
await b.close()
