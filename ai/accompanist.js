import { Tracker } from '../dsp/smoother.js'
import { Phrases, answer } from './phrases.js'
import { predict, recall } from './model.js'
export class Accompanist {
  constructor(io) {
    this.io = io
    this.tracker = new Tracker()
    this.memory = new Phrases()
  }
  stop() {
    this.io.cancel()
    this.release()
    this.memory = new Phrases()
    this.tracker.reset()
    this.next = null
  }
  release() {
    if (this.live != null) this.io.off()
    this.live = null
  }
  frame(frame, c, model) {
    const { io, memory: m } = this
    const robot = c.mode === 'robot'
    if (robot) {
      // Keep the detected octave and let the user's pause set the response time.
      c = { ...c, group: false, minNotes: 1 }
      model = null
    }
    const sample = this.tracker.track(frame, c)
    if (sample) io.cancel()
    const gap = frame.time - m.last
    const bridge = !frame.echo && frame.rms >= c.gate && gap < 0.16 && c.correct
    const result = m.step(sample, frame.time, {
      ...c,
      bridge,
      breath: (model?.stats.breath || 0) * 1.45,
    })
    if (result.onset) {
      const beat = m.beat
      io.onset(sample, beat)
      const seq = m.notes.map((x) => x.n).concat(sample.n)
      this.next = model && predict(model, seq)
    }
    if (sample && !robot && !c.override && c.mode !== 'learn') {
      const beat = m.beat
      const onBeat =
        beat &&
        Math.abs(
          ((frame.time - beat.at) * beat.bpm) / 60 -
            Math.round(((frame.time - beat.at) * beat.bpm) / 60),
        ) < 0.12
      const accent = c.level >= 2 && onBeat ? 1.06 : 1
      const level = [0.88, 0.75, 0.59, 0.64, 0.68][c.level] * accent
      this.pressure = sample.v * level
      if (this.live !== sample.n) {
        this.live = sample.n
        io.play(sample.n, this.pressure)
      } else io.expression(this.pressure)
      if (c.mode === 'sangat') io.bend?.(sample.pitch - sample.n)
    } else if (c.override || (!bridge && gap > [0.06, 0.1, 0.145, 0.115, 0.125][c.level]))
      this.release()
    else if (this.live != null && gap > 0.045) {
      // Let the air fall gently while waiting for the next vowel.
      io.expression(this.pressure * Math.max(0.45, 1 - 4.5 * (gap - 0.045)))
    }
    if (result.line) {
      const line = result.line
      const match = model && recall(model, line)
      const allow =
        robot ||
        c.mode === 'ramayan' ||
        c.mode === 'bhajan' ||
        ([3, 4].includes(c.level) && !['learn', 'manual', 'sangat'].includes(c.mode))
      const respond = allow && result.respond && !c.override && !match?.reject
      const playback = !respond
        ? null
        : robot
          ? line.notes
          : answer(line, c, match?.answer ? match : null)
      io.line(line, match, playback)
      if (playback) io.reply(playback, c.repeats)
      this.next = null
    }
    return sample
  }
}
