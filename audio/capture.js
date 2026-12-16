// Both tracks share one render quantum and sample clock. The output is silent.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.reset()
    this.port.onmessage = () => {
      this.flush()
      this.done = true
      this.port.postMessage(null)
    }
  }
  reset() {
    this.a = new Float32Array(4096)
    this.b = new Float32Array(4096)
    this.i = 0
  }
  flush() {
    this.port.postMessage([this.a, this.b, this.i], [this.a.buffer, this.b.buffer])
    this.reset()
  }
  process([instrument, voice]) {
    if (this.done) return false
    const size = instrument[0]?.length || voice[0]?.length
    if (size) {
      if (instrument[0]) this.a.set(instrument[0], this.i)
      if (voice[0]) this.b.set(voice[0], this.i)
      this.i += size
      if (this.i === 4096) this.flush()
    }
    return true
  }
}
registerProcessor('capture', Capture)
