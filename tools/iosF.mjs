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
const x0 = await exec('return window.__ndF.world().x')
await exec(`const p=document.getElementById('pad'); const ev=(n,x)=>p.dispatchEvent(new PointerEvent(n,{pointerId:8,pointerType:'touch',bubbles:true,cancelable:true,clientX:x,clientY:600})); ev('pointerdown',120); [1,2,3,4,5].forEach(k=>setTimeout(()=>ev('pointermove',120+k*22),k*60)); setTimeout(()=>ev('pointerup',230),400)`)
await sleep(800); out.drag = [x0, await exec('return window.__ndF.world().x')]
await swipe(0, -90); await sleep(150); out.up = await exec('return window.__ndF.world().st + " y=" + window.__ndF.world().y.toFixed(2)')
await sleep(900); await swipe(0, 90); await sleep(150); out.down = await exec('return window.__ndF.world().st')
await sleep(1000); await exec(`const p=document.getElementById('pad'); const ev=n=>p.dispatchEvent(new PointerEvent(n,{pointerId:7,pointerType:'touch',bubbles:true,cancelable:true,clientX:200,clientY:560})); ev('pointerdown'); setTimeout(()=>ev('pointerup'),60)`)
await sleep(200); out.tap = await exec('return window.__ndF.S.events.filter(e=>e[0]==="tackle"||e[0]==="tstop").length'); out.ev = await exec('return JSON.stringify(window.__ndF.S.events.slice(0,12))')
await shot('play')
await exec(`window.__ndF.autoplay('tackle', 3)`); for (let i = 0; i < 100; i++) { await sleep(1000); if (await exec('return window.__ndF.S.over')) break }
out.auto = await exec('return JSON.stringify(window.__ndFResult)')
await shot('auto')
await sleep(2500)
out.result = await exec(`return !document.getElementById('result').hidden`)
out.fitResult = await exec('return [document.documentElement.scrollHeight, innerHeight].join(",")')
await shot('result')
await exec(`document.getElementById('retry').click()`); await sleep(1500)
out.retry = await exec('return !window.__ndF.S.over && window.__ndF.S.t < 4')
out.errs = await exec('return (document.getElementById("boot-err")||{}).textContent || ""')
console.log(JSON.stringify(out, null, 1))
await api('DELETE', S(''))
