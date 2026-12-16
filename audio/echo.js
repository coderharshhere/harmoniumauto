// Residual echo guard after browser AEC. Compare the microphone to delayed
// copies of the actual speaker mix, rather than muting by note or by timer.
export class EchoGuard {
  constructor(rate) {
    this.stride = Math.round(rate / 4000)
    this.size = 64
    this.span = 1100
    this.output = new Float32Array(2 * this.span)
    this.input = new Float32Array(2 * this.size)
    this.phase = this.a = this.b = this.i = this.j = 0
    this.tail = 0
  }
  feed(mic, ref) {
    for (let k = 0; k < mic.length; k++) {
      this.a += mic[k]
      this.b += ref?.[k] || 0
      if (++this.phase !== this.stride) continue
      const y = this.b / this.stride
      this.input[this.i] = this.input[this.i + this.size] = this.a / this.stride
      this.output[this.j] = this.output[this.j + this.span] = y
      this.i = (this.i + 1) % this.size
      this.j = (this.j + 1) % this.span
      if (Math.abs(y) > 0.001) this.tail = this.span
      else if (this.tail) this.tail--
      this.phase = this.a = this.b = 0
    }
  }
  matches() {
    if (!this.tail) return false
    const { input, output, size, span, i, j } = this
    let energy = 0
    for (let k = 0; k < size; k++) energy += input[i + k] ** 2
    if (energy < 1e-8) return false
    // Match waveform shape and require plausible attenuation. A singer
    // louder than the reference or a different melody can still interrupt.
    for (let offset = j + span - size; offset >= j; offset--) {
      let power = 0,
        dot = 0
      for (let k = 0; k < size; k++) {
        const x = output[offset + k]
        dot += x * input[i + k]
        power += x * x
      }
      if (energy <= power * 0.85 && dot * dot > 0.7 * power * energy) return true
    }
    return false
  }
}
