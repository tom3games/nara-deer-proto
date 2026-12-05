import '../mute-auto.mjs'
import { chromium } from 'playwright'
// F の bot を種を変えて回す。node tools/botF.mjs [種の数] [mode,mode] [trace の種]
const N = +(process.argv[2] || 40), modes = (process.argv[3] || 'trick,novice,noread,run,idle').split(','), tr = process.argv[4]
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message))
await p.goto(process.env.URL || 'http://localhost:5681/f/'); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
const out = await p.evaluate(([N, modes, tr]) => {
  const o = {}
  for (const m of modes) {
    const rs = []; for (let s = 1; s <= N; s++) rs.push(window.__ndF.sim(m, s * 101))
    const avg = k => +(rs.reduce((a, r) => a + (r[k] || 0), 0) / N).toFixed(1)
    o[m] = { caught: rs.filter(r => r.caught).length + '/' + N, minGap: avg('minGap'), tricks: avg('tricks'), stumbles: avg('stumbles'), perfect: avg('perfect'), score: avg('score'), catchT: +(rs.filter(r => r.caught).reduce((a, r) => a + r.time, 0) / Math.max(1, rs.filter(r => r.caught).length)).toFixed(1), forks: rs.map(r => r.forks).join(' '), ranks: rs.map(r => r.rank).join('') }
  }
  if (tr) { const [m, s] = tr.split(':'); const r = window.__ndF.sim(m, +s, true); o.trace = { ...r, ev: r.ev.slice(0, +(window.__trN || 40)).map(e => e.join(' ')) } }
  return o
}, [N, modes, tr])
console.log(JSON.stringify(out, null, 1)); if (errs.length) console.log('ERR', errs.slice(0, 5))
await b.close()
