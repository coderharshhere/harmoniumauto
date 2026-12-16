import { Pitch } from '../ai/pitch.js'
export class Input {
  constructor(ctx, onFrame, ended) {
    Object.assign(this, { ctx, onFrame, ended })
  }
  configure(gate, eco) {
    this.eco = eco
    if (this.pitch) this.pitch.gate = gate * 0.68
    this.node?.port.postMessage({ gate: gate * 0.68, eco })
  }
  async start({ device, phones, noise, gate, eco, reference }) {
    const { ctx } = this
    if (!navigator.mediaDevices) throw Error('Microphone requires HTTPS or localhost')
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: device ? { exact: device } : undefined,
        channelCount: 1,
        latency: { ideal: 0.005 },
        echoCancellation: !phones,
        noiseSuppression: noise,
        autoGainControl: false,
      },
    })
    if (this.closed) return this.stop()
    const track = this.stream.getAudioTracks()[0]
    track.onended = this.ended
    this.settings = track.getSettings()
    this.source = ctx.createMediaStreamSource(this.stream)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 57
    const low = ctx.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 3000
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 2 ** Math.ceil(Math.log2(ctx.sampleRate * 0.035))
    this.source.connect(hp).connect(low).connect(this.analyser)
    try {
      await (ctx.listenerModule ??= ctx.audioWorklet.addModule('audio/listener.js'))
      if (this.closed) return
      this.node = new AudioWorkletNode(ctx, 'listener', {
        numberOfInputs: 2,
        channelCount: 1,
        channelCountMode: 'explicit',
      })
      if (reference && !phones) {
        this.reference = reference
        this.refFilter = ctx.createBiquadFilter()
        this.refFilter.type = 'highpass'
        this.refFilter.frequency.value = 57
        const refLow = ctx.createBiquadFilter()
        refLow.type = 'lowpass'
        refLow.frequency.value = 3000
        reference.connect(this.refFilter).connect(refLow).connect(this.node, 0, 1)
      }
      this.node.port.onmessage = ({ data }) => {
        if (!this.closed)
          this.onFrame({ ...data, queue: Math.max(0, 1000 * (ctx.currentTime - data.time)) })
      }
      this.node.onprocessorerror = this.ended
      this.analyser.connect(this.node).connect(ctx.destination)
    } catch (err) {
      if (this.closed) return
      console.warn('Using analyser fallback', err)
      this.pitch = new Pitch(ctx.sampleRate)
      const data = new Float32Array(this.analyser.fftSize)
      const tick = () => {
        this.analyser.getFloatTimeDomainData(data)
        this.pitch.feed(data)
        this.onFrame({ ...this.pitch.read(), time: ctx.currentTime })
        if (!this.closed) this.timer = setTimeout(tick, this.eco ? 25 : 10)
      }
      tick()
    }
    this.configure(gate, eco)
  }
  stop() {
    this.closed = true
    clearTimeout(this.timer)
    this.stream?.getTracks().forEach((t) => {
      t.onended = null
      t.stop()
    })
    if (this.reference) this.reference.disconnect(this.refFilter)
    this.source?.disconnect()
    this.analyser?.disconnect()
    this.node?.disconnect()
    this.node?.port.close()
  }
}
