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

    // Pressure follows the phrase. No periodic tremolo on held reeds.
    this.flow = 0.72

    // 3-Band Acoustic Tone Filter (Harmonium timbre shaping)
    this.eqLow = this.ctx.createBiquadFilter()
    this.eqLow.type = 'lowshelf'
    this.eqLow.frequency.value = 220
    this.eqLow.gain.value = 1.0

    this.eqMid = this.ctx.createBiquadFilter()
    this.eqMid.type = 'peaking'
    this.eqMid.frequency.value = 1100
    this.eqMid.Q.value = 0.9
    this.eqMid.gain.value = 0.6

    // Signature Brass Reed Formant Peak (2.4 kHz brass reed resonance)
    this.reedFormant = this.ctx.createBiquadFilter()
    this.reedFormant.type = 'peaking'
    this.reedFormant.frequency.value = 2400
    this.reedFormant.Q.value = 1.8
    this.reedFormant.gain.value = 0.8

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
    this.spread = 1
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

    // Modeled reed profiles
    this._createPeriodicWaves()
    this._createSyntheticImpulse()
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
    // Approximate the steady D3 sample spectrum, with less energy in
    // the sixth harmonic to leave room for the separately voiced upper reed.
    const partials = {
      bass: [1, 0.51, 0.34, 0.31, 0.17, 0.28, 0.11, 0.09, 0.04, 0.08, 0.03, 0.04],
      male: [
        1, 0.54, 0.29, 0.52, 0.22, 0.7, 0.095, 0.16, 0.045, 0.23, 0.04, 0.09, 0.024, 0.14, 0.015,
        0.08, 0.02, 0.016, 0.02, 0.065,
      ],
      female: [1, 0.46, 0.59, 0.18, 0.29, 0.13, 0.16, 0.1, 0.03, 0.1, 0.045, 0.04],
    }
    this.waves = {}
    const phases = [0, -0.42, -1.58, 1.59, 2.44, -1.92, -0.32, 1.99]
    for (const [name, amps] of Object.entries(partials)) {
      const real = new Float32Array(amps.length + 1),
        imag = new Float32Array(amps.length + 1)
      amps.forEach((amp, i) => {
        const phase = name === 'male' && i < phases.length ? phases[i] : 0.37 * i * i
        real[i + 1] = amp * Math.cos(phase)
        imag[i + 1] = -amp * Math.sin(phase)
      })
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
  noteOn(baseFrequency, noteId, velocity = 1, isCouplerNote = false, connected = false) {
    const id = noteId + (isCouplerNote ? '_c' : '')
    if (this.activeNotes.has(id)) return
    const now = this.ctx.currentTime,
      frequency = baseFrequency * 2 ** (this.transposeSemitones / 12)
    const noteGain = this.ctx.createGain(),
      voices = []
    const automatic = noteId === 'live' || noteId.startsWith('play-')
    // The microphone already controls expression. Give its quieter
    // velocities enough headroom above the accompaniment and room return.
    const gain = (automatic ? 0.395 : 0.35) * (isCouplerNote ? 0.46 : 1)
    const attack = noteId === 'live'
      ? 0.009 + this.flow * (connected ? 0.009 : 0.018)
      : 0.013 + this.flow * (connected ? 0.033 : 0.068) + 0.008 * (1.1 - this.bellowsPressure)
    const target = gain * velocity
    // Audible within a render quantum, then swell toward bellows pressure.
    noteGain.gain.setValueAtTime(0, now)
    noteGain.gain.linearRampToValueAtTime(target * (connected ? 0.25 : 0.14), now + 0.005)
    noteGain.gain.linearRampToValueAtTime(target, now + attack)
    noteGain.gain.setTargetAtTime(target * (1 - 0.065 * this.flow), now + attack, 0.11)
    noteGain.connect(this.masterGain)
    for (const [type, mult, ratio, spread] of [
      ['bass', 0.5, 0.76, -1],
      ['male', 1, 1, 0],
      ['female', 2, 0.32, 1],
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
      src.reedCents = spread * this.spread
      src.detune.setValueAtTime(spread * this.spread - 6, now)
      src.detune.setTargetAtTime(spread * this.spread, now, 0.018)
      const filter = this.ctx.createBiquadFilter()
      const color = this.profile === 'warm' ? 2400 : this.profile === 'bright' ? 6000 : 3900
      filter.frequency.value = Math.min(16000, hz * 2 + color * this.bellowsPressure * 0.45)
      src.airFilter = filter
      src.color = color
      src.register = mult
      filter.frequency.setTargetAtTime(
        Math.min(17000, hz * 3 + color * this.bellowsPressure * (0.52 + velocity * 0.55)),
        now,
        0.025,
      )
      const g = this.ctx.createGain()
      g.gain.value = ratio
      src.connect(filter).connect(g).connect(noteGain)
      src.start(now + (type === 'bass' ? 0.003 : 0))
      src.reedRatio =
        (src.frequency || src.playbackRate).value / (baseFrequency / (isCouplerNote ? 2 : 1))
      voices.push(src)
    }
    this.activeNotes.set(id, {
      voices,
      gainNode: noteGain,
      gain,
      velocity,
      attackEnd: now + attack,
      baseFrequency,
      profile: this.profile,
      transpose: this.transposeSemitones,
      stops: JSON.stringify(this.activeStops),
    })
    if (this.couplerEnabled && !isCouplerNote)
      this.noteOn(baseFrequency * 2, noteId, velocity, true, connected)
  }
  // Join small, connected steps without releasing the reed or replaying a
  // mechanical transient. Larger leaps crossfade separate keys.
  join(id, frequency, velocity) {
    const voice = this.activeNotes.get(id)
    if (
      !voice ||
      voice.profile !== this.profile ||
      voice.transpose !== this.transposeSemitones ||
      voice.stops !== JSON.stringify(this.activeStops) ||
      this.couplerEnabled !== this.activeNotes.has(id + '_c')
    )
      return false
    const ratio = frequency / voice.baseFrequency
    if (Math.abs(12 * Math.log2(ratio)) > 3.01) return false
    const t = this.ctx.currentTime
    for (const key of [id, id + '_c']) {
      const v = this.activeNotes.get(key)
      if (!v) continue
      for (const src of v.voices) {
        const param = src.frequency || src.playbackRate
        const target = src.reedRatio * frequency
        param.setTargetAtTime(target, t, 0.003 + this.flow * 0.017)
      }
      v.baseFrequency *= ratio
      if (v.gainNode.gain.cancelAndHoldAtTime && t > v.attackEnd)
        v.gainNode.gain.cancelAndHoldAtTime(t)
      v.velocity = -1
    }
    this.express(id, velocity)
    return true
  }
  bendLive(offset) {
    // Retain a little vocal inflection, without chasing unstable half-steps.
    const cents = Math.max(-24, Math.min(24, offset * 65))
    for (const id of ['live', 'live_c']) {
      const v = this.activeNotes.get(id)
      if (!v || Math.abs(cents - v.bend) < 1) continue
      v.bend = cents
      for (const src of v.voices)
        src.detune.setTargetAtTime(src.reedCents + cents, this.ctx.currentTime, 0.022)
    }
  }
  express(id, velocity, offset = 0) {
    for (const key of [id, id + '_c']) {
      const voice = this.activeNotes.get(key)
      if (!voice || Math.abs(velocity - voice.velocity) < 0.012) continue
      const rising = velocity > voice.velocity
      voice.velocity = velocity
      const t = Math.max(this.ctx.currentTime + offset, voice.attackEnd)
      // Open the reed's high frequencies as pressure builds. Keep the
      // low harmonics audible during a decrescendo.
      for (const src of voice.voices) {
        const hz = voice.baseFrequency * 2 ** (voice.transpose / 12) * src.register
        src.airFilter.frequency.setTargetAtTime(
          Math.min(17000, hz * 3 + src.color * this.bellowsPressure * (0.52 + velocity * 0.55)),
          t,
          0.06,
        )
      }
      voice.gainNode.gain.setTargetAtTime(
        voice.gain * velocity,
        t,
        0.018 + this.flow * (rising ? 0.053 : 0.125),
      )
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

      const amp = note.gainNode.gain
      const value = amp.value
      if (amp.cancelAndHoldAtTime) amp.cancelAndHoldAtTime(now)
      else {
        amp.cancelScheduledValues(now)
        amp.setValueAtTime(value, now)
      }
      amp.setTargetAtTime(0, now, releaseTime / 4.5)
      amp.setValueAtTime(0, now + releaseTime)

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
      droneGain.gain.linearRampToValueAtTime(droneKey === 'bhajan' ? 0.023 : 0.115, now + 0.32)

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
          const balance = this.ctx.createGain()
          balance.gain.value = stopType === 'female' ? 0.22 : 1
          osc.connect(balance).connect(droneGain)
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

  async startTanpura(rootFreq, mode = 'pa', volume = 0.4, synced = false) {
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

    if (synced) return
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

  tanBeat(index, time) {
    const { playing, rootFreq, mode } = this.tanpuraState
    if (!playing) return
    const first = mode === 'ma' ? 2 / 3 : mode === 'ni' ? 0.9375 : 0.75
    this._pluckTanpuraString(rootFreq * [first, 1, 1, 0.5][index % 4], time)
  }

  _pluckTanpuraString(frequency, now = this.ctx.currentTime) {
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
