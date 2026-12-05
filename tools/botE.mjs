import '../mute-auto.mjs'
import { chromium } from 'playwright'
// 人の速さの bot を種を変えて回す（ゲームの中で時間を進めるので速い）
const url = process.argv[2] || 'http://localhost:5674/e/', N = +(process.argv[3] || 12), modes = (process.argv[4] || 'human,hold,idle').split(',')
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message))
await p.goto(url); await p.waitForFunction('window.__ndEReady', null, { timeout: 30000 })
const out = {}
for (const m of modes) {
  const rs = []
  for (let s = 1; s <= N; s++) rs.push(await p.evaluate(([m, s]) => window.__ndE.sim(m, s * 101), [m, s]))
  const e = rs.map(r => r.you).sort((a, b) => a - b), tk = {}
  for (const r of rs) for (const k in r.taken) tk[k] = (tk[k] || 0) + r.taken[k]
  out[m] = { mean: +(e.reduce((a, b) => a + b, 0) / N).toFixed(2), dist: e.join(','), first: rs.filter(r => r.first === 'you').length + '/' + N, got3: rs.filter(r => r.you >= 3).length, taken: tk, flips: rs.reduce((a, r) => a + r.flips, 0), rivalFlips: rs.reduce((a, r) => a + r.rivalFlips, 0), bumps: rs.reduce((a, r) => a + r.bumps, 0), t: Math.round(rs.reduce((a, r) => a + r.t, 0) / N) }
}
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v))
if (errs.length) console.log('ERRS', errs.slice(0, 5))
await b.close()
