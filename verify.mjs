import './mute-auto.mjs'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
const ROOT = import.meta.dirname, PORT = 5672
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const base = `http://localhost:${PORT}/`
const results = []; let fail = 0
async function t(name, fn) { try { const r = await fn(); if (r === false) throw new Error('false'); results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) } catch (e) { fail++; results.push(`FAIL ${name}  ${String(e.message).split('\n')[0]}`) } }
const ex = (c, m) => { if (!c) throw new Error(m) }
const SIZES = [[360, 640], [390, 844], [430, 932]]
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const only = process.argv[2]

async function open(browser, game, w, h, touch = true) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, locale: 'ja-JP' })
  await muteContext(ctx)
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  p.on('requestfailed', r => p.errs.push('reqfail ' + r.url()))
  await p.goto(base + game + '/'); await p.waitForFunction(`window.__nd${game.toUpperCase()}Ready`, null, { timeout: 30000 })
  p.cdp = browser.browserType().name() === 'chromium' ? await ctx.newCDPSession(p) : null
  return p
}
const fit = p => p.evaluate(() => { const H = innerHeight, W = innerWidth, de = document.documentElement, bad = []
  if (de.scrollHeight > H + 1) bad.push('scrollH ' + de.scrollHeight + '>' + H); if (de.scrollWidth > W + 1) bad.push('scrollW')
  for (const el of document.querySelectorAll('button,a.link,.ema,.big,h1,.lead,.rank')) { if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue; if (el.closest('[hidden]') || getComputedStyle(el).display === 'none') continue; const r = el.getBoundingClientRect(); if (r.width && (r.bottom > H + 1 || r.top < -1 || r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + [r.left, r.top, r.right, r.bottom].map(Math.round)) }
  return bad })
// 本物の指（CDP のタッチ）で押す・離す。chromium のみ
async function touchHold(p, x, y, ms) { await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(ms); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
async function touchDrag(p, x, y, dx, dy, ms) { await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(80); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] }); await p.waitForTimeout(ms); await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }
const muteOk = p => p.evaluate(() => window.__muteOk ? window.__muteOk() : false)

const cr = await chromium.launch({ ...MUTE_LAUNCH, args: [...MUTE_LAUNCH.args, ...GL] })
let wk = null; try { wk = await webkit.launch() } catch (e) { results.push('note webkit launch failed ' + e.message.split('\n')[0]) }

// 静的な検査
await t('静的: 後読み正規表現・絵文字・合成音が無い', () => {
  const walk = d => readdirSync(d).flatMap(f => { const p = d + '/' + f; if (/node_modules|lib$|shots|tools|\.git/.test(p)) return []; return statSync(p).isDirectory() ? walk(p) : [p] })
  const files = walk(ROOT).filter(f => /\.(js|html|mjs)$/.test(f) && !/verify\.mjs|mute|probe/.test(f))
  const bad = []
  for (const f of files) { const s = readFileSync(f, 'utf8'); if (/\(\?<[=!]/.test(s)) bad.push(f + ' lookbehind'); if (/createOscillator/.test(s)) bad.push(f + ' oscillator'); if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(s)) bad.push(f + ' emoji') }
  ex(!bad.length, bad.join(', ')); return files.length
})
await t('静的: 各ページに noindex と拡大止め', () => { for (const g of ['', 'a/', 'b/', 'c/', 'e/', 'f/']) { const s = readFileSync(ROOT + '/' + g + 'index.html', 'utf8'); ex(/noindex/.test(s), g + ' noindex'); ex(/user-scalable=no/.test(s), g + ' scale') } })

const endNow = g => g === 'e' || g === 'f' || g === 'c' ? `window.__nd${g.toUpperCase()}.endNow()` : `window.__nd${g.toUpperCase()}.S.left = 0.05`
for (const g of ['a', 'b', 'c', 'e', 'f']) {
  if (only && only !== g) continue
  const NS = g.toUpperCase()
  for (const [w, h] of SIZES) {
    await t(`${g} ${w}x${h} タイトル・遊ぶ・結果が一画面`, async () => {
      const p = await open(cr, g, w, h)
      const out = {}
      out.title = await fit(p)
      await p.click('#start'); await p.waitForTimeout(1500)
      out.play = await fit(p)
      await p.screenshot({ path: `shots/v_${g}_play_${w}.png` })
      await p.evaluate(endNow(g))
      await p.waitForSelector('#result:not([hidden])', { timeout: 8000 })
      out.result = await fit(p)
      await p.screenshot({ path: `shots/v_${g}_result_${w}.png` })
      ex(!p.errs.length, p.errs.join(' | '))
      ex(!out.title.length && !out.play.length && !out.result.length, JSON.stringify(out))
      await p.context().close(); return true
    })
  }
  await t(`${g} Chromium: 本物の指で遊んで進む・無音・リトライ`, async () => {
    const p = await open(cr, g, 390, 844)
    await p.click('#start'); await p.waitForTimeout(800)
    ex(await muteOk(p), 'muteOk false after start')
    if (g === 'a') {
      // 先頭の節を、指の長押しで再現
      let got = 0
      for (let i = 0; i < 12 && !got; i++) {
        const ph = await p.evaluate('window.__ndA.phrases()')
        if (!ph.length) { await p.waitForTimeout(400); continue }
        const xy = await p.evaluate('window.__ndA.btnXY()')
        for (const k of ph[0].phrase) { await touchHold(p, xy.x, xy.y, k ? 700 : 160); await p.waitForTimeout(220) }
        await p.waitForTimeout(500); got = await p.evaluate('window.__ndA.count()')
      }
      ex(got > 0, 'herd did not come by real touch')
    } else if (g === 'b') {
      let got = 0
      for (let i = 0; i < 60 && got < 3; i++) {
        const pend = await p.evaluate('window.__ndB.pending()'), now = await p.evaluate('window.__ndB.now()')
        const q = pend[0]; if (!q) { await p.waitForTimeout(80); continue }
        if (now < q.early + 0.3) { await p.waitForTimeout(80); continue }
        const xy = await p.evaluate('window.__ndB.btnXY()')
        if (q.type === 1) await touchHold(p, xy.x, xy.y, 140)
        else if (q.type === 2) await touchHold(p, xy.x, xy.y, 650)
        else { await touchHold(p, xy.x, xy.y, 100); await p.waitForTimeout(140); await touchHold(p, xy.x, xy.y, 100) }
        await p.waitForTimeout(700); got = await p.evaluate('window.__ndB.S.wins')
      }
      ex(got >= 1, 'no bow matched by real touch')
    } else if (g === 'e') {
      // スティックを右上へ倒す → 走って右へ寄る。離すと止まる。タックルのボタンで体当たりが出る
      await p.waitForTimeout(1200)
      const w0 = await p.evaluate('window.__ndE.world()')
      await touchDrag(p, 120, 600, 35, -45, 900)
      const w1 = await p.evaluate('window.__ndE.world()')
      ex(w1.dx > w0.dx + 0.8, 'drag right did not move deer right: ' + w0.dx + ' -> ' + w1.dx)
      ex(w1.dz < w0.dz - 1.5, 'holding did not run forward: ' + w0.dz + ' -> ' + w1.dz)
      await p.waitForTimeout(500)
      const v = await p.evaluate('window.__ndE.world().v')
      ex(v < 0.3, 'release did not stop: v=' + v)
      const tb = await p.evaluate(() => { const r = document.querySelector('#tkb').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, vis: r.width > 40 && r.bottom <= innerHeight && r.right <= innerWidth } })
      ex(tb.vis, 'tackle button not on screen')
      const n0 = await p.evaluate('window.__ndE.S.events.filter(e => e[0] === "tackle").length')
      await p.touchscreen.tap(tb.x, tb.y); await p.waitForTimeout(300)
      const n1 = await p.evaluate('window.__ndE.S.events.filter(e => e[0] === "tackle").length')
      ex(n1 > n0, 'tackle button did not tackle')
    } else if (g === 'f') {
      // 左下のスティックで走る・跳ぶボタン・木箱の段で乗り越え/登り・タックルボタン・右をなぞってカメラ（本物のタッチ）
      await p.waitForTimeout(600)
      const w0 = await p.evaluate('window.__ndF.world()')
      await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 90, y: 700, id: 1 }] }); await p.waitForTimeout(60)
      await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 90, y: 630, id: 1 }] }); await p.waitForTimeout(900)
      const w1 = await p.evaluate('window.__ndF.world()')
      await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      ex(Math.hypot(w1.x - w0.x, w1.z - w0.z) > 3, 'stick did not run: ' + JSON.stringify([w0.x, w0.z, w1.x, w1.z]))
      await p.waitForTimeout(300)
      const bj = await p.evaluate(() => { const r = document.getElementById('bjump').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
      await touchHold(p, bj.x, bj.y, 60); await p.waitForTimeout(120)
      const w2 = await p.evaluate('window.__ndF.world()')
      ex(!w2.ground || w2.vy > 0.5, 'jump button did not jump: ' + JSON.stringify(w2))
      await p.waitForTimeout(900)
      // 木箱の段の前に置いて、スティックを前へ倒したまま
      await p.evaluate(() => { const S = window.__ndF.S; S.th.x = -21.5; S.th.z = -21.5; window.__ndF.place(22.8, 0, 13.5, -Math.PI / 2) })
      await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 90, y: 700, id: 2 }] }); await p.waitForTimeout(60)
      await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 90, y: 620, id: 2 }] }); await p.waitForTimeout(2200)
      await p.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      const w3 = await p.evaluate('window.__ndF.world()')
      ex(w3.tricks.vault + w3.tricks.climb >= 2 && w3.y > 1.9, 'did not vault/climb the crates: ' + JSON.stringify(w3))
      const bt = await p.evaluate(() => { const r = document.getElementById('btack').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
      await p.waitForTimeout(900); await touchHold(p, bt.x, bt.y, 60)
      const tk = await p.evaluate('window.__ndF.S.events.filter(e => e[0] === "dash" || e[0] === "catch").length')
      ex(tk >= 1, 'tackle button did nothing')
      const c0 = await p.evaluate('window.__ndF.world().camYaw')
      await touchDrag(p, 300, 420, -90, 0, 200)
      const c1 = await p.evaluate('window.__ndF.world().camYaw')
      ex(Math.abs(c1 - c0) > 0.3, 'camera drag did not turn: ' + c0 + ' -> ' + c1)
    } else {
      const x0 = await p.evaluate('window.__ndC.world().px'), z0 = await p.evaluate('window.__ndC.world().pz')
      await touchDrag(p, 200, 560, 0, -45, 900)
      const z1 = await p.evaluate('window.__ndC.world().pz')
      ex(z1 < z0 - 1.5, 'drag up did not walk up-screen: ' + z0 + ' -> ' + z1)
    }
    ex(await muteOk(p), 'muteOk false after play')
    // 何もしない通し → 結果（最低の判定）
    await p.evaluate(endNow(g))
    if (g === 'b') await p.evaluate('window.__ndB.S.left = 0.05')
    await p.waitForSelector('#result:not([hidden])', { timeout: 8000 })
    await p.click('#retry'); await p.waitForTimeout(600)
    ex(await p.evaluate('!document.querySelector("#result").hidden === false'), 'retry did not leave result')
    const S = await p.evaluate(g === 'e' || g === 'f' || g === 'c' ? `!!window.__nd${NS}.S && !window.__nd${NS}.S.over && window.__nd${NS}.S.t < 3` : `!!window.__nd${NS}.S && window.__nd${NS}.S.left > 10`)
    ex(S, 'retry did not restart the run')
    ex(!p.errs.length, p.errs.join(' | '))
    await p.context().close(); return true
  })
  await t(`${g} 何もしない通しが最低の結果`, async () => {
    const p = await open(cr, g, 390, 844); await p.click('#start')
    if (g === 'a') { await p.evaluate('window.__ndA.S.left = 0.05'); await p.waitForSelector('#result:not([hidden])', { timeout: 8000 }); ex((await p.evaluate('window.__ndAResult')) === 0, 'idle A should be 0') }
    if (g === 'b') { await p.waitForSelector('#result:not([hidden])', { timeout: 40000 }); const r = await p.evaluate('window.__ndBResult'); ex(r <= 6, 'idle B should lose herd: ' + r); }
    if (g === 'e') {
      // 何もしない・人の速さで読む・読まずに飛び出す、を種を変えて回す（ゲームの中で時間を進める）
      const r = await p.evaluate(() => { const o = {}; for (const m of ['idle', 'human', 'hold']) { let e = 0; for (let s = 1; s <= 8; s++) e += window.__ndE.sim(m, s * 37).you; o[m] = e / 8 } return o })
      // 何もしないが最低・読む型が押しっぱなし型に負けない（種40で読む 4.63・押しっぱなし 3.63）
      ex(r.idle === 0 && r.idle < r.hold && r.human > r.hold, 'idle 最低・human > hold ' + JSON.stringify(r))
      await p.context().close(); return r
    }
    if (g === 'f') {
      // 何もしない・路地だけ・近道（屋根）も使う、を種を変えて回す
      const r = await p.evaluate(() => { const o = {}; for (const m of ['idle', 'alley', 'short']) { let sc = 0, c = 0; for (let s = 1; s <= 8; s++) { const x = window.__ndF.sim(m, s * 37); sc += x.score; c += x.caught ? 1 : 0 } o[m] = { score: Math.round(sc / 8), caught: c } } return o })
      ex(r.idle.score < r.alley.score && r.idle.score < r.short.score && r.idle.caught === 0, 'idle lowest expected ' + JSON.stringify(r))
      await p.context().close(); return r
    }
    if (g === 'c') {
      // 何もしない（まっすぐ歩くだけ）が一番短く、避けながら集める bot が集めるだけの bot より長い（種12）
      const r = await p.evaluate(() => { const o = {}; for (const m of ['idle', 'greedy', 'avoid']) { let b = 0; for (let s = 1; s <= 12; s++) b += window.__ndC.sim(m, s * 101).best; o[m] = b / 12 } return o })
      ex(r.idle < r.greedy && r.avoid > r.greedy, JSON.stringify(r)); await p.context().close(); return r
    }
    await p.context().close(); return true
  })
  if (wk) await t(`${g} WebKit: 起動・開始・結果`, async () => {
    const p = await open(wk, g, 390, 844, false)
    await p.click('#start'); await p.waitForTimeout(1500)
    await p.evaluate(endNow(g))
    await p.waitForSelector('#result:not([hidden])', { timeout: 10000 })
    ex(await muteOk(p), 'muteOk false (webkit)')
    ex(!p.errs.length, p.errs.join(' | ')); await p.context().close(); return true
  })
}
console.log(results.join('\n')); console.log(fail ? `\n${fail} FAIL` : '\nALL OK')
await cr.close(); if (wk) await wk.close(); server.kill(); process.exit(fail ? 1 : 0)
