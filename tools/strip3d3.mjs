import '../mute-auto.mjs'
import { chromium } from 'playwright'
// bot（近道を使う型）が、壁蹴りの路地と物干し竿の道を実際に通る連続コマ
const out = process.argv[2] || 'shots/f12'
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ja-JP', hasTouch: true, isMobile: true })).newPage()
await p.goto('http://localhost:5681/f/'); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
await p.click('#start'); await p.waitForTimeout(300)
const seqs = { kick: { me: [-13.5, 0, 23, Math.PI], th: [-14, 5.6, 14] }, bar: { me: [-7, 3.8, -14, Math.PI / 2], th: [16, 3.8, -14] } }
for (const [name, q] of Object.entries(seqs)) {
  await p.evaluate(q => { const E = window.__ndF, S = E.S; E.dbg.pause(true); S.t = 70; E.place(...q.me); const th = S.th; th.x = q.th[0]; th.y = q.th[1]; th.z = q.th[2]; th.node = E.N.reduce((m, n) => Math.hypot(n.x - th.x, n.z - th.z) + Math.abs(n.y - th.y) < Math.hypot(E.N[m].x - th.x, E.N[m].z - th.z) + Math.abs(E.N[m].y - th.y) ? n.id : m, 0); th.e = null; th.route = []; th.v = 0; E.TUNE.thV = 0.01; E.autoplay('short', 5) }, q)
  const log = []
  for (let i = 0; i < 20; i++) { const w = await p.evaluate(() => { const E = window.__ndF; E.run(8); return E.world() }); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}${String(i).padStart(2, '0')}.png` }); log.push([i, w.x.toFixed(1), w.y.toFixed(1), w.z.toFixed(1), w.st, JSON.stringify(w.tricks)].join(' ')) }
  console.log(name + '\n' + log.join('\n'))
}
await b.close()
