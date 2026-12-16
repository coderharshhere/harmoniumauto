// ============================================================
// AI HARMONIUM MASTER — Authentic Master Acoustic Reed Engine
// Based on real acoustic multi-reed samples from web-harmonium.app & rajaramaniyer
// ============================================================

export class HarmoniumSynth {
  constructor(audioContext) {
    this.ctx = audioContext

    // Master Output Stage
    this.masterGain = this.ctx.createGain()

    // Bellows Dynamics Gain
    this.bellowsGain = this.ctx.createGain()
    this.bellowsGain.gain.value = 0.9

    // Bellows Air Tremolo LFO (Simulates the subtle air fluctuation of pumped bellows)
    this.lfo = this.ctx.createOscillator()
    this.lfoGain = this.ctx.createGain()
    this.lfo.frequency.value = 4.0 // Air flutter rate (Hz)
    this.lfoGain.gain.value = 0.02
    this.lfo.connect(this.lfoGain)
    this.lfoGain.connect(this.bellowsGain.gain)
    this.lfo.start()

    // 3-Band Acoustic Tone Filter (Harmonium timbre shaping)
    this.eqLow = this.ctx.createBiquadFilter()
    this.eqLow.type = 'lowshelf'
    this.eqLow.frequency.value = 220
    this.eqLow.gain.value = 1.0

    this.eqMid = this.ctx.createBiquadFilter()
    this.eqMid.type = 'peaking'
    this.eqMid.frequency.value = 1100
    this.eqMid.Q.value = 0.9
    this.eqMid.gain.value = 1.5

    // Signature Brass Reed Formant Peak (2.4 kHz brass reed resonance)
    this.reedFormant = this.ctx.createBiquadFilter()
    this.reedFormant.type = 'peaking'
    this.reedFormant.frequency.value = 2400
    this.reedFormant.Q.value = 1.8
    this.reedFormant.gain.value = 2.5

    // High-Cut Filter (Airflow dynamics modulated by bellows pressure)
    this.highCut = this.ctx.createBiquadFilter()
    this.highCut.type = 'lowpass'
    this.highCut.frequency.value = 12000

    // Leave headroom for chords. The output soft limiter is memoryless,
    // avoiding a dynamics compressor's look-ahead on every live note.
    this.mix = this.ctx.createGain()
    this.mix.gain.value = 0.76

    // Convolution reverb
    this.reverbGain = this.ctx.createGain()
    this.reverbGain.gain.value = 0.22
    this.convolver = this.ctx.createConvolver()

    // Dedicated Analyser for Real-Time Waveform & Spectrum Visualizer
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0.75

    // Reed EQ -> mix with rhythm and tanpura -> dry + convolved
    // room -> master volume -> limiter -> analyser and recorder.
    this.masterGain.connect(this.bellowsGain)
    this.bellowsGain.connect(this.eqLow)
    this.eqLow.connect(this.eqMid)
    this.eqMid.connect(this.reedFormant)
    this.reedFormant.connect(this.highCut)
    this.highCut.connect(this.mix)

    this.output = this.ctx.createGain()
    this.limiter = this.ctx.createWaveShaper()
    this.limiter.curve = Float32Array.from({ length: 2049 }, (_, i) =>
      Math.tanh((i / 1024 - 1) * 1.25),
    )
    this.mix.connect(this.output)
    this.mix.connect(this.convolver).connect(this.reverbGain).connect(this.output)
    this.output.connect(this.limiter).connect(this.analyser).connect(this.ctx.destination)
    this.profile = 'studio'
    this.spread = 3
    this.click = this.ctx.createBuffer(
      1,
      Math.ceil(0.015 * this.ctx.sampleRate),
      this.ctx.sampleRate,
    )
    const click = this.click.getChannelData(0)
    for (let i = 0; i < click.length; i++)
      click[i] = (Math.random() - 0.5) * Math.exp((-6 * i) / click.length)

    // State
    this.activeNotes = new Map()
    this.activeStops = {
      bass: false,
      male: true,
      female: true,
    }
    this.couplerEnabled = false
    this.transposeSemitones = 0
    this.bellowsPressure = 0.9

    // Authentic Sample Parameters (Measured D3 fundamental)
    this.SAMPLE_ROOT_FREQ = 147.15
    this.SAMPLE_ROOT_MIDI = 50
    this.SAMPLE_LOOP_START = 0.5
    this.SAMPLE_LOOP_END = 7.5
    this.sampleBuffer = null

    // Drones & Tanpura State
    this.activeDrones = new Map()
    this.tanpuraState = {
      playing: false,
      rootFreq: 261.63,
      mode: 'pa',
      volume: 0.4,
      currentSource: null,
      timerId: null,
    }
    this.tanpuraGain = this.ctx.createGain()
    this.tanpuraGain.gain.value = 0.4
    this.tanpuraGain.connect(this.mix)
    this.tanpuraBuffers = new Map()

    // Synthetic fallbacks
    this._createPeriodicWaves()
    this._createSyntheticImpulse()

    // Load authentic sampled audio
  }
  loadSamples() {
    return (this.ready ??= this._loadAcousticSamples())
  }

  // ----------------------------------------------------
  // Load Authentic Reed Sample & Convolution Reverb
  // ----------------------------------------------------
  async _loadAcousticSamples() {
    try {
      const resp = await fetch('audio/samples/harmonium.wav')
      if (!resp.ok) throw Error('Reed sample unavailable')
      {
        const arrayBuf = await resp.arrayBuffer()
        const rawBuffer = await this.ctx.decodeAudioData(arrayBuf)

        // Auto-correlate fundamental wave period for pitch-perfect loop seam
        const period = this._findPitchPeriod(rawBuffer, this.SAMPLE_ROOT_MIDI)
        const loopSpan = rawBuffer.duration - 0.8 - this.SAMPLE_LOOP_START
        const loopEnd = this.SAMPLE_LOOP_START + Math.round(loopSpan / period) * period

        this.SAMPLE_LOOP_END = loopEnd
        // Apply equal-power crossfaded loop for smoother sustain
        this.sampleBuffer = this._crossfadeLoop(rawBuffer, this.SAMPLE_LOOP_START, loopEnd, 0.4)

        console.log('✓ Authentic Harmonium reed sample loaded & looped successfully.')
      }
    } catch (err) {
      this.ready = null
      console.warn('Original sample unavailable, using modeled reeds', err)
      return false
    }

    try {
      const revResp = await fetch('audio/samples/reverb.wav')
      if (revResp.ok) {
        const revArrayBuf = await revResp.arrayBuffer()
        const impulse = await this.ctx.decodeAudioData(revArrayBuf)
        if (this.profile === 'acoustic') this.convolver.buffer = impulse
        console.log('✓ Authentic Harmonium acoustic hall convolution reverb loaded.')
      }
    } catch (err) {
      console.warn('Reverb impulse response load warning, using synthetic hall response:', err)
    }
    return true
  }

  // ----------------------------------------------------
  // Pitch Period Correlation (Matches fundamental cycle for smooth looping)
  // ----------------------------------------------------
  _findPitchPeriod(buffer, midi) {
    const data = buffer.getChannelData(0)
    const sr = buffer.sampleRate
    const targetFreq = 440 * Math.pow(2, (midi - 69) / 12)
    const periodSamples = sr / targetFreq
    const minP = Math.max(1, Math.round(periodSamples * 0.92))
    const maxP = Math.round(periodSamples * 1.08)
    const offset = Math.min(Math.round(1.5 * sr), Math.max(0, data.length - maxP - sr))
    const len = Math.min(Math.round(0.1 * sr), data.length - offset - maxP)

    if (len <= 0) return periodSamples / sr

    let bestPeriod = periodSamples
    let minDiff = Infinity
    for (let p = minP; p <= maxP; p++) {
      let diff = 0
      for (let i = 0; i < len; i++) {
        const delta = data[offset + i] - data[offset + i + p]
        diff += delta * delta
      }
      if (diff < minDiff) {
        minDiff = diff
        bestPeriod = p
      }
    }
    return bestPeriod / sr
  }

  // ----------------------------------------------------
  // Equal-Power Crossfaded Loop Window
  // ----------------------------------------------------
  _crossfadeLoop(buffer, loopStart, loopEnd, crossfadeSec = 0.4) {
    const sr = buffer.sampleRate
    const fadeSamples = Math.max(1, Math.round(crossfadeSec * sr))
    const startSample = Math.round(loopStart * sr)
    const endSample = Math.round(loopEnd * sr)

    if (
      endSample - startSample <= fadeSamples * 2 ||
      startSample < fadeSamples ||
      endSample > buffer.length
    ) {
      return buffer
    }

    const newBuffer = this.ctx.createBuffer(buffer.numberOfChannels, buffer.length, sr)
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const src = buffer.getChannelData(ch)
      const dst = newBuffer.getChannelData(ch)
      dst.set(src)

      for (let i = 0; i < fadeSamples; i++) {
        const progress = (i + 1) / (fadeSamples + 1)
        const gainOut = Math.cos(progress * Math.PI * 0.5)
        const gainIn = Math.sin(progress * Math.PI * 0.5)
        const outIdx = endSample - fadeSamples + i
        const inIdx = startSample - fadeSamples + i
        dst[outIdx] = src[outIdx] * gainOut + src[inIdx] * gainIn
      }
    }
    return newBuffer
  }

  // ----------------------------------------------------
  // Periodic Wave Fallback (Used if sample file is fetching or offline)
  // ----------------------------------------------------
  _createPeriodicWaves() {
    // Fourier coefficients of a narrow asymmetric air pulse through a reed slot.
    // A small second opening models the reverse swing of the tongue.
    this.waves = {}
    for (const [name, width, loss] of [
      ['bass', 0.32, 0.12],
      ['male', 0.22, 0.073],
      ['female', 0.17, 0.058],
    ]) {
      const real = new Float32Array(49),
        imag = new Float32Array(49)
      for (let i = 1; i < 49; i++) {
        const phase = Math.PI * i * width
        const flow = Math.sin(phase) / phase + 0.2 * Math.cos(phase * 1.3)
        const amplitude = flow * Math.exp(-loss * i) * Math.sqrt(i)
        real[i] = amplitude * Math.cos(phase)
        imag[i] = amplitude * Math.sin(phase)
      }
      this.waves[name] = this.ctx.createPeriodicWave(real, imag)
    }
  }

  _createSyntheticImpulse() {
    const rate = this.ctx.sampleRate
    const length = rate * 2.0
    const impulse = this.ctx.createBuffer(2, length, rate)
    const left = impulse.getChannelData(0)
    const right = impulse.getChannelData(1)

    for (let i = 0; i < length; i++) {
      const decay = Math.exp(-i / (rate * 0.45))
      left[i] = (Math.random() * 2 - 1) * decay
      right[i] = (Math.random() * 2 - 1) * decay
    }
    this.convolver.buffer = impulse
  }

  // ----------------------------------------------------
  // Controls
  // ----------------------------------------------------
  setVolume(value) {
    this.output.gain.setTargetAtTime(value, this.ctx.currentTime, 0.03)
  }

  setStop(reedType, isActive) {
    this.activeStops[reedType] = isActive
  }

  setCoupler(enabled) {
    this.couplerEnabled = enabled
  }

  setTranspose(semitones) {
    this.transposeSemitones = semitones
  }

  setBellowsPressure(pressure) {
    this.bellowsPressure = Math.max(0.2, Math.min(1.2, pressure))
    const now = this.ctx.currentTime
    this.bellowsGain.gain.setTargetAtTime(this.bellowsPressure, now, 0.04)
    const cutoff = 6500 + this.bellowsPressure * 7500
    this.highCut.frequency.setTargetAtTime(cutoff, now, 0.04)
  }

  // ----------------------------------------------------
  // Play Note (Authentic Real Reed Playback)
  // ----------------------------------------------------
  noteOn(baseFrequency, noteId, velocity = 1, isCouplerNote = false) {
    const id = noteId + (isCouplerNote ? '_c' : '')
    if (this.activeNotes.has(id)) return
    const now = this.ctx.currentTime,
      frequency = baseFrequency * 2 ** (this.transposeSemitones / 12)
    const noteGain = this.ctx.createGain(),
      voices = []
    const gain = isCouplerNote ? 0.14 : 0.25
    const attack = 0.007 + 0.009 * (1.2 - this.bellowsPressure)
    noteGain.gain.setValueAtTime(0, now)
    noteGain.gain.linearRampToValueAtTime(gain * velocity, now + attack)
    noteGain.connect(this.masterGain)
    for (const [type, mult, ratio, spread] of [
      ['bass', 0.5, 0.76, -1],
      ['male', 1, 1, 0],
      ['female', 2, 0.52, 1],
    ]) {
      if (!this.activeStops[type]) continue
      const hz = frequency * mult
      let src
      if (this.profile === 'acoustic' && this.sampleBuffer) {
        src = this.ctx.createBufferSource()
        src.buffer = this.sampleBuffer
        src.loop = true
        src.loopStart = this.SAMPLE_LOOP_START
        src.loopEnd = this.SAMPLE_LOOP_END
        src.playbackRate.value = hz / this.SAMPLE_ROOT_FREQ
      } else {
        src = this.ctx.createOscillator()
        src.setPeriodicWave(this.waves[type])
        src.frequency.value = hz
      }
      src.detune.setValueAtTime(spread * this.spread - 6, now)
      src.detune.setTargetAtTime(spread * this.spread, now, 0.018)
      const filter = this.ctx.createBiquadFilter()
      const color = this.profile === 'warm' ? 2400 : this.profile === 'bright' ? 6000 : 3900
      filter.frequency.value = Math.min(16000, hz * 2 + color * this.bellowsPressure * 0.45)
      filter.frequency.setTargetAtTime(
        Math.min(17000, hz * 3 + color * this.bellowsPressure),
        now,
        0.025,
      )
      const g = this.ctx.createGain()
      g.gain.value = ratio
      src.connect(filter).connect(g).connect(noteGain)
      src.start(now + (type === 'bass' ? 0.003 : 0))
      voices.push(src)
    }
    if (voices.length && !isCouplerNote) {
      const src = this.ctx.createBufferSource(),
        g = this.ctx.createGain()
      src.buffer = this.click
      g.gain.value = 0.018 * velocity
      src.connect(g).connect(this.masterGain)
      src.start()
    }
    this.activeNotes.set(id, { voices, gainNode: noteGain, gain })
    if (this.couplerEnabled && !isCouplerNote)
      this.noteOn(baseFrequency * 2, noteId, velocity, true)
  }
  express(id, velocity) {
    for (const key of [id, id + '_c']) {
      const voice = this.activeNotes.get(key)
      if (voice)
        voice.gainNode.gain.setTargetAtTime(voice.gain * velocity, this.ctx.currentTime, 0.025)
    }
  }

  // ----------------------------------------------------
  // Release Note (Natural Reed Damper Decrescendo)
  // ----------------------------------------------------
  noteOff(noteId, customRelease = null) {
    ;[noteId, noteId + '_c'].forEach((idKey) => {
      const note = this.activeNotes.get(idKey)
      if (!note) return

      const now = this.ctx.currentTime
      const releaseTime = customRelease !== null ? customRelease : 0.035

      note.gainNode.gain.cancelScheduledValues(now)
      note.gainNode.gain.setValueAtTime(note.gainNode.gain.value, now)
      note.gainNode.gain.linearRampToValueAtTime(0, now + releaseTime)

      note.voices.forEach((voice) => {
        try {
          voice.stop(now + releaseTime + 0.015)
        } catch (e) {}
      })

      setTimeout(
        () => {
          try {
            note.gainNode.disconnect()
          } catch (e) {}
        },
        (releaseTime + 0.06) * 1000,
      )

      this.activeNotes.delete(idKey)
    })
  }

  allNotesOff() {
    for (const [idKey] of this.activeNotes) {
      const cleanId = idKey.replace('_c', '')
      this.noteOff(cleanId)
    }
  }

  // ----------------------------------------------------
  // Drone / Sur Stops (Continuous Authentic Reed Drones)
  // ----------------------------------------------------
  toggleDrone(droneKey, frequency) {
    if (this.activeDrones.has(droneKey)) {
      const d = this.activeDrones.get(droneKey)
      const now = this.ctx.currentTime
      d.gain.gain.cancelScheduledValues(now)
      d.gain.gain.setValueAtTime(d.gain.gain.value, now)
      d.gain.gain.linearRampToValueAtTime(0, now + 0.25)
      d.voices.forEach((v) => {
        try {
          v.stop(now + 0.28)
        } catch (e) {}
      })
      setTimeout(() => {
        try {
          d.gain.disconnect()
        } catch (e) {}
      }, 300)
      this.activeDrones.delete(droneKey)
      return false
    } else {
      const now = this.ctx.currentTime
      const droneGain = this.ctx.createGain()
      droneGain.gain.setValueAtTime(0, now)
      droneGain.gain.linearRampToValueAtTime(0.24, now + 0.35)

      const voices = []
      if (this.profile === 'acoustic' && this.sampleBuffer) {
        // Dual Male + Female reed drone blend
        ;[1.0, 2.0].forEach((mult, idx) => {
          const src = this.ctx.createBufferSource()
          src.buffer = this.sampleBuffer
          src.loop = true
          src.loopStart = this.SAMPLE_LOOP_START
          src.loopEnd = this.SAMPLE_LOOP_END
          src.playbackRate.setValueAtTime((frequency * mult) / this.SAMPLE_ROOT_FREQ, now)
          src.detune.setValueAtTime(idx === 1 ? 2.5 : 0, now)

          const subGain = this.ctx.createGain()
          subGain.gain.value = idx === 1 ? 0.45 : 0.85

          src.connect(subGain)
          subGain.connect(droneGain)
          src.start(now)
          voices.push(src)
        })
      } else {
        ;['male', 'female'].forEach((stopType) => {
          const osc = this.ctx.createOscillator()
          osc.setPeriodicWave(this.waves[stopType])
          osc.frequency.value = stopType === 'female' ? frequency * 2.0 : frequency
          osc.connect(droneGain)
          osc.start(now)
          voices.push(osc)
        })
      }

      droneGain.connect(this.masterGain)
      this.activeDrones.set(droneKey, { voices, gain: droneGain })
      return true
    }
  }

  stopAllDrones() {
    for (const key of Array.from(this.activeDrones.keys())) {
      this.toggleDrone(key, 0)
    }
  }

  // ----------------------------------------------------
  // Authentic Acoustic Tanpura Engine
  // Uses real recorded Indian tanpura loops across 12 keys
  // ----------------------------------------------------
  _getTanpuraFileName(freq, mode) {
    const noteFreqs = [
      { name: 'c', freq: 261.63 },
      { name: 'cs', freq: 277.18 },
      { name: 'd', freq: 293.66 },
      { name: 'ds', freq: 311.13 },
      { name: 'e', freq: 329.63 },
      { name: 'f', freq: 349.23 },
      { name: 'fs', freq: 369.99 },
      { name: 'g', freq: 392.0 },
      { name: 'gs', freq: 415.3 },
      { name: 'a', freq: 440.0 },
      { name: 'as', freq: 466.16 },
      { name: 'b', freq: 493.88 },
    ]

    let closest = noteFreqs[0]
    let minDiff = Math.abs(freq - closest.freq)
    for (const nf of noteFreqs) {
      const diff = Math.abs(freq - nf.freq)
      if (diff < minDiff) {
        minDiff = diff
        closest = nf
      }
    }

    const prefix = mode === 'ma' ? 'm' : ''
    return `${prefix}${closest.name}.wav`
  }

  async startTanpura(rootFreq, mode = 'pa', volume = 0.4) {
    this.stopTanpura()
    const token = this.request
    this.tanpuraState.playing = true
    this.tanpuraState.rootFreq = rootFreq
    this.tanpuraState.mode = mode
    this.tanpuraState.volume = volume

    const now = this.ctx.currentTime
    this.tanpuraGain.gain.cancelScheduledValues(now)
    this.tanpuraGain.gain.setValueAtTime(0, now)
    this.tanpuraGain.gain.linearRampToValueAtTime(volume, now + 0.3)

    if (mode === 'ni') return this._startSyntheticTanpura(rootFreq, mode)
    const fileName = this._getTanpuraFileName(rootFreq, mode)
    const url = `audio/samples/${fileName}`

    try {
      let buffer = this.tanpuraBuffers.get(fileName)
      if (!buffer) {
        const res = await fetch(url)
        if (res.ok) {
          const ab = await res.arrayBuffer()
          buffer = await this.ctx.decodeAudioData(ab)
          this.tanpuraBuffers.set(fileName, buffer)
        }
      }

      if (token !== this.request) return
      if (buffer && this.tanpuraState.playing) {
        const src = this.ctx.createBufferSource()
        src.buffer = buffer
        src.loop = true
        src.connect(this.tanpuraGain)
        src.start(0)
        this.tanpuraState.currentSource = src
        console.log(`✓ Real Tanpura acoustic loop playing: ${fileName}`)
        return
      }
    } catch (e) {
      console.warn('Real Tanpura sample load failed, falling back to plucked strings:', e)
    }

    if (token !== this.request) return
    // Plucked acoustic algorithm fallback
    this._startSyntheticTanpura(rootFreq, mode)
  }

  stopTanpura() {
    this.request = Symbol()
    this.tanpuraState.playing = false
    this.tanpuraGain.gain.cancelScheduledValues(this.ctx.currentTime)
    this.tanpuraGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04)
    if (this.tanpuraState.currentSource) {
      const now = this.ctx.currentTime
      this.tanpuraGain.gain.cancelScheduledValues(now)
      this.tanpuraGain.gain.setValueAtTime(this.tanpuraGain.gain.value, now)
      this.tanpuraGain.gain.linearRampToValueAtTime(0, now + 0.3)
      const src = this.tanpuraState.currentSource
      src.stop(now + 0.08)
      this.tanpuraState.currentSource = null
    }
    if (this.tanpuraState.timerId) {
      clearTimeout(this.tanpuraState.timerId)
      this.tanpuraState.timerId = null
    }
  }

  setTanpuraVolume(vol) {
    this.tanpuraState.volume = vol
    this.tanpuraGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.05)
  }

  _startSyntheticTanpura(rootFreq, mode) {
    let stringIndex = 0
    const getFreqs = () => {
      const f = this.tanpuraState.rootFreq
      let firstFreq = f * 0.75
      if (mode === 'ma') firstFreq = f * 0.666
      if (mode === 'ni') firstFreq = f * 0.9375
      return [firstFreq, f, f, f * 0.5]
    }

    const pluckString = () => {
      if (!this.tanpuraState.playing) return
      const freqs = getFreqs()
      const freq = freqs[stringIndex]
      this._pluckTanpuraString(freq)

      stringIndex = (stringIndex + 1) % 4
      this.tanpuraState.timerId = setTimeout(pluckString, 1100)
    }

    pluckString()
  }

  _pluckTanpuraString(frequency) {
    const now = this.ctx.currentTime
    const strGain = this.ctx.createGain()
    strGain.gain.setValueAtTime(0, now)
    strGain.gain.linearRampToValueAtTime(0.45, now + 0.04)
    strGain.gain.exponentialRampToValueAtTime(0.001, now + 3.8)

    const jawariFilter = this.ctx.createBiquadFilter()
    jawariFilter.type = 'peaking'
    jawariFilter.frequency.value = frequency * 4
    jawariFilter.Q.value = 4.0
    jawariFilter.gain.value = 8.0

    const osc = this.ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(frequency, now)

    osc.connect(jawariFilter)
    jawariFilter.connect(strGain)
    strGain.connect(this.tanpuraGain)

    osc.start(now)
    osc.stop(now + 4.0)
  }
}
