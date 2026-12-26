export const taals = {
  Dadra: 'Dha Dhin Na Na Tin Na',
  Keharwa: 'Dha Ge Na Ti Na Ka Dhin Na',
  Teentaal: 'Dha Dhin Dhin Dha Dha Dhin Dhin Dha Dha Tin Tin Ta Ta Dhin Dhin Dha',
  Rupak: 'Tin Tin Na Dhin Na Dhin Na',
  Ektaal: 'Dhin Dhin Ge Ti Tu Na Ka Ta Ge Ti Dhin Na',
  Bhajan: 'Dha Ge Na Ti Na Ge Na Na',
  Chaupai: 'Dha Na Dhin Na Dha Ti Na Tin',
}
export class Rhythm {
  constructor(ctx, destination, beat) {
    Object.assign(this, { ctx, destination, beat })
    this.tracks = {}
  }
  align(at, bpm) {
    const period = 60 / bpm
    if (!this.next) this.anchor = at + period
    else {
      // Only follow nearby beats. Subdivisions and pickups must not move the sam.
      const full = this.next + (this.slot % 2) * this.half
      const error = at - full - Math.round((at - full) / period) * period
      if (Math.abs(error) < period * 0.2)
        this.next += Math.max(-0.012, Math.min(0.012, error * 0.3))
    }
  }
  update(c) {
    this.pattern = taals[c.taal].split(' ')
    const running = c.running && c.bpm
    const now = this.ctx.currentTime
    for (const [name, x] of Object.entries(c.tracks)) {
      if (!this.tracks[name]) {
        const out = this.ctx.createGain()
        out.connect(this.destination)
        this.tracks[name] = { out }
      }
      const track = this.tracks[name]
      track.on = x.on
      track.stride = 2 / x.speed
      track.out.gain.setTargetAtTime(x.on && running ? x.volume : 0, now, 0.01)
    }
    if (!running) {
      clearInterval(this.timer)
      this.next = this.anchor = 0
      return
    }
    this.half = 30 / c.bpm
    if (!this.next) {
      this.slot = 0
      this.next = this.anchor > now ? this.anchor : now + 0.01
      this.timer = setInterval(() => this.tick(), 25)
    }
    this.tick()
  }
  tick() {
    const now = this.ctx.currentTime
    if (!this.next) return
    // Skip missed slots after a suspended tab without shifting the cycle.
    const missed = Math.max(0, Math.ceil((now - 0.025 - this.next) / this.half))
    this.slot += missed
    this.next += missed * this.half
    while (this.next < now + 0.09) {
      const t = Math.max(now, this.next)
      if (this.slot % 2 === 0) {
        const i = (this.slot / 2) % this.pattern.length
        this.beat(i, this.pattern[i], t, this.slot / 2)
      }
      for (const [name, track] of Object.entries(this.tracks)) {
        if (!track.on || this.slot % track.stride) continue
        const index = (this.slot / track.stride) % this.pattern.length
        this.strike(track.out, t, name, this.pattern[index], index)
      }
      this.slot++
      this.next += this.half
    }
  }
  strike(out, t, name, bol, index) {
    const partial = (hz, amp, decay, bend = 1) => {
      const o = this.ctx.createOscillator(),
        g = this.ctx.createGain()
      o.frequency.setValueAtTime(hz * bend, t)
      o.frequency.exponentialRampToValueAtTime(hz, t + 0.045)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(amp * (index ? 0.78 : 1), t + 0.002)
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
      o.connect(g).connect(out)
      o.start(t)
      o.stop(t + decay)
    }
    if (name === 'click') return partial(index ? 950 : 1440, 0.45, 0.06)
    if (name === 'manjira') {
      for (const h of [1820, 2760, 3871, 4870, 7300]) partial(h, 0.11, 0.25)
      return
    }
    const scale = name === 'tabla' ? 1 : 0.78
    if (['Ge', 'Dhin', 'Dha'].includes(bol)) {
      partial(88 * scale, 0.8, 0.36, 1.6)
      partial(177 * scale, 0.22, 0.18, 1.2)
    }
    if (bol !== 'Ge') {
      const open = ['Tin', 'Dhin', 'Dha'].includes(bol)
      const f = (open ? 285 : 370) * scale
      for (const [ratio, v] of [
        [1, 0.38],
        [2.02, 0.23],
        [2.97, 0.15],
        [4.21, 0.13],
        [6.3, 0.08],
      ])
        partial(f * ratio, v, (open ? 0.43 : 0.142) / Math.sqrt(ratio), 1.035)
    }
  }
}
