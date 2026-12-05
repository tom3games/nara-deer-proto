// iOS シミュレーターの Safari で、タップがタックルになるかを10回＋状態別に確かめる（safaridriver の touch actions）
const U = process.argv[2], BASE = process.argv[3] || 'http://localhost:5681/'
const api = async (m, p, b) => { const r = await fetch('http://localhost:4723' + p, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); return j.value }
const s = await api('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': U } } })
const sid = s && s.sessionId; if (!sid) { console.log('no session', JSON.stringify(s)); process.exit(1) }
const S = p => '/session/' + sid + p, exec = js => api('POST', S('/execute/sync'), { script: js, args: [] }), sleep = ms => new Promise(r => setTimeout(r, ms))
// 本物に近い指: W3C actions の touch（WebKit が touch と pointer のイベントを出す）
const touch = (x, y, ms, dx = 0, dy = 0) => api('POST', S('/actions'), { actions: [{ type: 'pointer', id: 'f1', parameters: { pointerType: 'touch' }, actions: [{ type: 'pointerMove', duration: 0, x, y }, { type: 'pointerDown', button: 0 }, ...(dx || dy ? [{ type: 'pause', duration: Math.max(10, ms / 2) }, { type: 'pointerMove', duration: 20, x: x + dx, y: y + dy }] : []), { type: 'pause', duration: ms }, { type: 'pointerUp', button: 0 }] }] })
await api('POST', S('/url'), { url: BASE + 'f/?v=' + Date.now() })
for (let i = 0; i < 60; i++) { if (await exec('return !!window.__ndFReady')) break; await sleep(500) }
await exec(`document.getElementById('mute').click(); document.getElementById('start').click()`); await sleep(1500)
// 泥棒は遠くへ（飛びかかりにならないように）・障害は消す（つまずきで結果が混ざらないように）
await exec(`window.__ndF.S.course.items.length = 0; window.__ndF.S.th.s += 60; window.__ndF.TUNE.rivN = 0`)
const count = () => exec('return window.__ndF.S.events.filter(e => e[0] === "tackle" || e[0] === "tstop").length')
const out = { normal: [], states: {}, wobble: null, jitter: [] }
let c0 = await count(); const c00 = c0
// A) 本物の指に近い touch 操作で10回。シミュレーターの自動操作は「離した」が次の指の押し始めまで届かない（イベントの順を記録して確かめた）ので、
//    11回目の押しで10回目の離しを届けてから数える
for (let i = 0; i < 10; i++) { await touch(200, 560, 70); await sleep(1100) }
await touch(200, 560, 70); await sleep(600)
out.touch10 = (await count()) - c00
// B) 指の pointer を本物と同じ順で送って10回（離しがすぐ届く）
const ptap1 = (dx = 0, dy = 0) => exec(`const p=document.getElementById('pad'); const ev=(n,x,y)=>p.dispatchEvent(new PointerEvent(n,{pointerId:Math.floor(Math.random()*1e6),pointerType:'touch',bubbles:true,cancelable:true,clientX:x,clientY:y})); window.__pid=Math.floor(Math.random()*1e6); const pe=(n,x,y)=>p.dispatchEvent(new PointerEvent(n,{pointerId:window.__pid,pointerType:'touch',bubbles:true,cancelable:true,clientX:x,clientY:y})); pe('pointerdown',200,560); setTimeout(()=>pe('pointermove',200+${dx},560+${dy}),40); setTimeout(()=>pe('pointerup',200+${dx},560+${dy}),80)`)
c0 = await count(); for (let i = 0; i < 10; i++) { await ptap1(); await sleep(1000) } out.pointer10 = (await count()) - c0
c0 = await count()
out.lastTap = await exec('return JSON.stringify(window.__lastTap)')
// 跳ぶ・すべる・よろけ中にタップ（指の pointer を同じ順で送る）→ 終わった瞬間に出るか
const ptap = `const p=document.getElementById('pad'); const ev=n=>p.dispatchEvent(new PointerEvent(n,{pointerId:5,pointerType:'touch',bubbles:true,cancelable:true,clientX:200,clientY:560})); ev('pointerdown'); setTimeout(()=>ev('pointerup'),70)`
for (const [name, js] of [['jump', `window.__ndF.act('up')`], ['slide', `window.__ndF.act('down')`], ['wobble', `const y=window.__ndF.S.you; y.st='wobble'; y.stT=0.4`]]) {
  await sleep(1200); c0 = await count(); await exec(js); await sleep(60); await exec(ptap); await sleep(1500); out.states[name] = (await count()) - c0
}
// 離す直前に指が数px動いた場合
for (const [dx, dy] of [[4, 3], [8, -6], [12, 9], [16, 5]]) { await sleep(1000); c0 = await count(); await ptap1(dx, dy); await sleep(400); out.jitter.push([dx, dy, (await count()) - c0, await exec('return JSON.stringify(window.__lastTap)')]) }
await sleep(2500); out.total = await count(); out.ev = await exec('return JSON.stringify(window.__ndF.S.events.filter(e=>e[0]!=="steal").slice(-30))')
console.log(JSON.stringify(out, null, 1))
await api('DELETE', S(''))
