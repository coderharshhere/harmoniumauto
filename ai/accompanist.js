import { Tracker } from '../dsp/smoother.js'
import { Phrases, answer, pulse } from './phrases.js'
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
    const sample = this.tracker.track(frame, c)
    if (sample) io.cancel()
    const strong = sample && sample.confidence > 0.9
    const result = m.step(sample, frame.time, { ...c, breath: (model?.stats.breath || 0) * 1.45 })
    if (result.onset) {
      const beat = pulse(m.times)
      io.onset(sample, beat)
      const seq = m.notes.map((x) => x.n).concat(sample.n)
      this.next = model && predict(model, seq)
    }
    if (sample && !c.override && c.mode !== 'learn') {
      const beat = pulse(m.times)
      const onBeat =
        beat &&
        Math.abs(
          ((frame.time - beat.at) * beat.bpm) / 60 -
            Math.round(((frame.time - beat.at) * beat.bpm) / 60),
        ) < 0.12
      const accent = c.level >= 2 && onBeat ? 1.06 : 1
      const level = [0.88, 0.75, 0.59, 0.64, 0.68][c.level] * accent
      if (this.live !== sample.n) {
        this.live = sample.n
        io.play(sample.n, sample.v * level)
      } else if (strong) io.expression(sample.v * level)
    } else if (c.override || frame.time - m.last > [0.044, 0.085, 0.145, 0.115, 0.125][c.level])
      this.release()
    if (result.line) {
      const line = result.line
      const match = model && recall(model, line)
      const allow =
        c.mode === 'ramayan' ||
        c.mode === 'bhajan' ||
        ([3, 4].includes(c.level) && !['learn', 'manual'].includes(c.mode))
      const respond = allow && result.respond && !c.override && !match?.reject
      const playback = respond ? answer(line, c, match?.answer ? match : null) : null
      io.line(line, match, playback)
      if (playback) io.reply(playback, c.repeats)
      this.next = null
    }
    return sample
  }
}
