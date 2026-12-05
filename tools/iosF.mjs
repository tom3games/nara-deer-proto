// F を iOS シミュレーターの Safari で通す（safaridriver）。node tools/iosF.mjs <udid> [base]
import { writeFileSync } from 'node:fs'
const U = process.argv[2], BASE = process.argv[3] || 'http://localhost:5681/'
const api = async (m, p, b) => { const r = await fetch('http://localhost:4723' + p, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); return j.value }
const s = await api('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': U } } })
const sid = s && s.sessionId; if (!sid) { console.log('no session', JSON.stringify(s)); process.exit(1) }
const S = p => '/session/' + sid + p
const exec = (js, args = []) => api('POST', S('/execute/sync'), { script: js, args })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const shot = async name => { const b64 = await api('GET', S('/screenshot')); writeFileSync('shots/f/ios_' + name + '.png', Buffer.from(b64, 'base64')) }
const out = {}
await api('POST', S('/url'), { url: BASE + 'f/' })
for (let i = 0; i < 60; i++) { if (await exec('return !!window.__ndFReady')) break; await sleep(500) }
out.ready = await exec('return !!window.__ndFReady')
out.ua = (await exec('return navigator.userAgent')).slice(0, 90)
await exec(`document.getElementById('mute').click()`)
out.fitTitle = await exec('return [document.documentElement.scrollHeight, innerHeight, innerWidth].join(",")')
await sleep(1500); await shot('title')
await exec(`document.getElementById('start').click()`); await sleep(2500)
out.fitPlay = await exec('return [document.documentElement.scrollHeight, innerHeight].join(",")')
// 指ではらう（pointer を本物と同じ順で）
const swipe = (dx, dy) => exec(`const p=document.getElementById('pad'); const ev=(n,x,y)=>p.dispatchEvent(new PointerEvent(n,{pointerId:9,pointerType:'touch',bubbles:true,cancelable:true,clientX:x,clientY:y})); ev('pointerdown',195,560); setTimeout(()=>ev('pointermove',195+${dx},560+${dy}),40); setTimeout(()=>ev('pointerup',195+${dx},560+${dy}),90)`)
await swipe(0, -90); await sleep(150); out.up = await exec('return window.__ndF.world().st + " y=" + window.__ndF.world().y.toFixed(2)')
await sleep(900); await swipe(0, 90); await sleep(150); out.down = await exec('return window.__ndF.world().st')
await sleep(900); const l0 = await exec('return window.__ndF.world().lane'); await swipe(l0 < 1 ? 90 : -90, 0); await sleep(300); out.side = [l0, await exec('return window.__ndF.world().lane')]
await shot('play')
await exec(`window.__ndF.autoplay('trick', 3)`); await sleep(20000)
out.auto = await exec('const w=window.__ndF.world(); return JSON.stringify({t:w.t.toFixed(1), gap:w.gap.toFixed(1), tricks:w.tricks, caught:w.caught})')
await shot('auto')
await exec(`window.__ndF.endNow()`); await sleep(2500)
out.result = await exec(`return !document.getElementById('result').hidden`)
out.fitResult = await exec('return [document.documentElement.scrollHeight, innerHeight].join(",")')
await shot('result')
await exec(`document.getElementById('retry').click()`); await sleep(1500)
out.retry = await exec('return !window.__ndF.S.over && window.__ndF.S.t < 4')
out.errs = await exec('return (document.getElementById("boot-err")||{}).textContent || ""')
console.log(JSON.stringify(out, null, 1))
await api('DELETE', S(''))
