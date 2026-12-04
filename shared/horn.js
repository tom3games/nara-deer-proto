// ホルンの録音（Commons CC0）を押している間だけ鳴らす。途中をループして長押しに耐える
import { loadBuf } from './common.js'
export class Horn {
  constructor() { this.buf = null; this.buf2 = null; this.voices = new Set() }
  async load(base = '../') { const S = window.Snd; this.bufs = await Promise.all([1, 2, 3].map(i => loadBuf(base + 'snd/horn' + i + '.mp3'))); this.buf = this.bufs[0] }
  // rate: 音の高さ（1=録音のまま）。dest: 'muf' で遠くの音
  start(rate = 1, vol = 0.9, far = false, which = 0) {
    const S = window.Snd, c = S.ctx; const buf = (this.bufs && this.bufs[which]) || this.buf
    if (!c || !buf) return { stop() {} }
    const src = c.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate
    src.loop = true; src.loopStart = 0.35; src.loopEnd = Math.max(0.6, buf.duration - 0.25)
    const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(vol, c.currentTime + 0.05)
    src.connect(g); g.connect(far ? S.muf : S.sfxBus); src.start()
    const v = { stop: () => { try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime); g.gain.linearRampToValueAtTime(0, c.currentTime + 0.14); src.stop(c.currentTime + 0.16) } catch (e) {} this.voices.delete(v) } }
    this.voices.add(v); return v
  }
}
