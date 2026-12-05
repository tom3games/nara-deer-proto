import '../mute-auto.mjs'
import { chromium } from 'playwright'
// 壁走り（蔵の白壁）と、物干し竿のぶら下がりの連続コマ
const out = process.argv[2] || 'shots/f11'
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ja-JP', hasTouch: true, isMobile: true })).newPage()
await p.goto('http://localhost:5681/f/'); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
await p.click('#start'); await p.waitForTimeout(300)
const seqs = { wall: { start: [14.9, 4.2, 9.0, Math.PI], to: [14.9, -12], jumpAt: 'edge' }, bar: { start: [-6.5, 3.8, -13, Math.PI / 2], to: [8, -13], jumpAt: 'edge' } }
for (const [name, q] of Object.entries(seqs)) {
  await p.evaluate(q => {
    const E = window.__ndF, S = E.S; E.dbg.pause(true); S.th.x = -21.5; S.th.z = 21.5; S.th.y = 0
    E.place(...q.start); let jumped = false
    S.bot = () => { const y = S.you, [tx, tz] = q.to, l = Math.hypot(tx - y.x, tz - y.z) || 1; S.botIn.x = (tx - y.x) / l; S.botIn.z = (tz - y.z) / l
      if (!jumped && y.ground && y.y > 2 && (q.to[0] === 14.9 ? y.z < 5.2 : y.x > -3)) { const r = E.B.find(b => b.k === 'house' && y.x >= b.x0 && y.x <= b.x1 && y.z >= b.z0 && y.z <= b.z1 && Math.abs(b.y1 - y.y) < 0.1); if (r) { const ex = Math.min(y.x - r.x0, r.x1 - y.x, y.z - r.z0, r.z1 - y.z); if (ex < 0.7) { E.jump(); jumped = true } } } }
  }, q)
  const log = []
  for (let i = 0; i < 14; i++) { const w = await p.evaluate(() => { const E = window.__ndF; E.run(6); return E.world() }); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}${String(i).padStart(2, '0')}.png` }); log.push([i, w.x.toFixed(1), w.y.toFixed(1), w.z.toFixed(1), w.st].join(' ')) }
  console.log(name, '\n' + log.join('\n'))
}
await b.close()
