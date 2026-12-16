import { Pitch } from '../ai/pitch.js'
import { EchoGuard } from './echo.js'
class Listener extends AudioWorkletProcessor {
  constructor() {
    super()
    this.pitch = new Pitch(sampleRate)
    this.guard = new EchoGuard(sampleRate)
    this.next = 0
    this.hop = 0.005
    this.port.onmessage = ({ data }) => {
      this.pitch.gate = data.gate
      this.hop = data.eco ? 0.012 : 0.005
    }
  }
  process(inputs) {
    const channel = inputs[0][0]
    if (channel) {
      this.pitch.feed(channel)
      this.guard.feed(channel, inputs[1]?.[0])
      if (currentTime >= this.next) {
        const frame = this.pitch.read()
        const echo = !!frame.hz && this.guard.matches()
        this.port.postMessage({
          ...frame,
          echo,
          time: currentTime + channel.length / sampleRate,
        })
        this.next = currentTime + this.hop
      }
    }
    return true // silence only, never monitor raw microphone
  }
}
registerProcessor('listener', Listener)
