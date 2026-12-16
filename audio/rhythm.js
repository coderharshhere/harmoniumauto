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
    // Once three consistent inter-onset intervals establish a pulse, join
    // the next beat on the audio clock rather than guessing the sam.
    this.anchor = at + 60 / bpm
  }
  update(c) {
    this.pattern = taals[c.taal].split(' ')
    for (const [name, x] of Object.entries(c.tracks)) {
      const track = (this.tracks[name] ??= { out: this.ctx.createGain(), step: 0, time: 0 })
      if (!track.connected) {
        track.out.connect(this.destination)
        track.connected = true
      }
      track.out.gain.setTargetAtTime(
        x.on && c.running && c.bpm ? x.volume : 0,
        this.ctx.currentTime,
        0.01,
      )
      track.period = 60 / (c.bpm * x.speed)
      if (!x.on || !c.running || !c.bpm) track.time = 0
      else if (!track.time) {
        track.time = this.anchor > this.ctx.currentTime ? this.anchor : this.ctx.currentTime + 0.01
        track.step = 0
      }
    }
    clearInterval(this.timer)
    if (c.running && c.bpm) {
      this.tick()
      this.timer = setInterval(() => this.tick(), 25)
    }
  }
  tick() {
    const now = this.ctx.currentTime
    for (const [name, track] of Object.entries(this.tracks)) {
      if (!track.time) continue
      if (track.time < now - 0.1) track.time = now
      while (track.time < now + 0.09) {
        const index = track.step++ % this.pattern.length
        const bol = this.pattern[index]
        this.strike(track.out, track.time, name, bol, index)
        if (track.time >= now) this.beat(index, bol, track.time)
        track.time += track.period
      }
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
