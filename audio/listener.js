import { Pitch } from '../ai/pitch.js'
class Listener extends AudioWorkletProcessor {
  constructor() {
    super()
    this.pitch = new Pitch(sampleRate)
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
      if (currentTime >= this.next) {
        this.port.postMessage({
          ...this.pitch.read(),
          time: currentTime + channel.length / sampleRate,
        })
        this.next = currentTime + this.hop
      }
    }
    return true // silence only, never monitor raw microphone
  }
}
registerProcessor('listener', Listener)
