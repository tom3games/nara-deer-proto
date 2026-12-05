import '../mute-auto.mjs'
import { chromium } from 'playwright'
// パルクールの連続コマ: 木箱の段→屋根→十字路地を斜めに跳ぶ→向かいの屋根→通りへ飛び降りて前転
const out = process.argv[2] || 'shots/f9'
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] })
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ja-JP', hasTouch: true, isMobile: true })).newPage()
await p.goto('http://localhost:5681/f/'); await p.waitForFunction('window.__ndFReady', null, { timeout: 40000 })
await p.click('#start'); await p.waitForTimeout(300)
await p.evaluate(() => {
  const E = window.__ndF, S = E.S; E.dbg.pause(true); S.th.x = -21.5; S.th.z = -21.5
  E.place(22.6, 0, 13.5, -Math.PI / 2)
  // 目的地を順に: 屋根の真ん中 → 十字の角 → 向かいの屋根 → 通り
  const wp = [[14, 13.5], [2.2, 2.2], [-2.6, -2.6], [-14, -14], [-24, -14]]
  let k = 0; window.__wp = wp
  S.bot = () => { const y = S.you; while (k < wp.length && Math.hypot(wp[k][0] - y.x, wp[k][1] - y.z) < 1.0) k++; if (k >= wp.length) { S.botIn.x = 0; S.botIn.z = 0; return } const [tx, tz] = wp[k], l = Math.hypot(tx - y.x, tz - y.z); S.botIn.x = (tx - y.x) / l; S.botIn.z = (tz - y.z) / l; if (y.y > 1.5 && y.ground && k === 1 && l < 1.9 && !window.__j1) { E.jump(); window.__j1 = 1 } if (y.y > 2.5 && y.ground && k === 0 && false) E.jump() }
})
const log = []
for (let i = 0; i < 24; i++) { const w = await p.evaluate(() => { const E = window.__ndF; E.run(9); return E.world() }); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/k${String(i).padStart(2, '0')}.png` }); log.push([i, w.x.toFixed(1), w.y.toFixed(1), w.z.toFixed(1), w.st].join(' ')) }
console.log(log.join('\n'))
await b.close()
