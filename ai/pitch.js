// Streaming CMNDF (YIN). Work backwards so a short period never needs
// the whole low-register window. One detector and scratch space per stream.
export class Pitch {
  constructor(rate) {
    this.factor = Math.max(1, Math.round(rate / 16000))
    this.rate = rate / this.factor
    this.max = Math.ceil(this.rate / 63)
    this.min = Math.floor(this.rate / 1220)
    this.x = new Float32Array(4 * this.max)
    this.d = new Float32Array(this.max + 2)
    this.count = this.cursor = this.sum = this.phase = 0
    this.gate = 0.006
  }
  feed(samples) {
    for (let i = 0; i < samples.length; i++) {
      this.sum += samples[i]
      if (++this.phase === this.factor) {
        this.x[this.cursor] = this.x[this.cursor + 2 * this.max] = this.sum / this.factor
        this.cursor = (this.cursor + 1) % (2 * this.max)
        this.sum = this.phase = 0
        this.count++
      }
    }
  }
  read(method = 'yin') {
    const { x, d, max, min, rate } = this
    const end = this.cursor + 2 * max
    const size = Math.round(rate * 0.009)
    let power = 0,
      mean = 0
    for (let i = end - size; i < end; i++) {
      mean += x[i]
      power += x[i] * x[i]
    }
    const rms = Math.sqrt(Math.max(0, power / size - (mean / size) ** 2))
    const empty = { hz: 0, confidence: 0, rms, window: (1000 * size) / rate }
    if (rms < this.gate || this.count < size + min + 1) return empty
    let running = 0,
      best = 0
    d[0] = 1
    const limit = Math.min(this.count - size, max)
    for (let tau = 1; tau <= limit; tau++) {
      let delta = 0,
        energy = 0
      for (let i = end - size; i < end; i++) {
        const a = x[i],
          b = x[i - tau]
        delta += (a - b) * (a - b)
        if (method === 'ac') energy += a * a + b * b
      }
      running += delta
      d[tau] = method === 'ac' ? delta / (energy || 1) : (delta * tau) / (running || 1)
      const k = tau - 1
      if (k < min || d[k] > d[tau] || d[k] >= d[k - 1]) continue
      if (!best || d[k] < d[best] * (d[best] < 0.235 ? 0.63 : 1)) best = k
      if (d[best] < 0.145) break
      // Check for a weak fundamental before committing to its overtone.
      if (best && tau > best * 2 + 2 && d[best] < 0.17) break
    }
    if (!best || d[best] > 0.25) return empty
    const a = d[best - 1],
      b = d[best],
      c = d[best + 1]
    const offset = (0.5 * (a - c)) / (a + c - 2 * b || 1)
    const hz = rate / (best + offset)
    if (hz < 64 || hz > 1205) return empty
    return { hz, confidence: 1 - b, rms, window: (1000 * (size + best + 1)) / rate }
  }
}
