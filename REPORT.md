# Harmonium engineering and verification report

## 2.2 connected singing

The development branch `fix/connected-singing` starts at `de15905`. The earlier tracker could accept a new key after only a couple of observations, including a high overtone. It also released the reed while there was still sound between vowels. Raising gain alone made the speaker test less reliable.

### Tracking and sound

- Keep a running candidate and accumulate support in seconds. Conflicting or unvoiced frames reduce its support. With stabilization on, a clean solo onset can qualify after 5 ms of support. Ambiguous jumps greater than an octave can require 145 ms. A recently detected echo requires at least 24 ms of fresh support for a new attack. The browser latency display excludes these waits.
- With a continuing signal, keep the reed through brief gaps up to 160 ms and reduce air pressure as the next vowel approaches. End the hold sooner for silence, manual takeover or speaker echo. Save connected timing in the phrase, including when the singer changes swara after a consonant.
- Group singing maps the input into the selected twelve semitones before counting evidence. Alternating octaves can now sustain the same swara. It needs 16 ms of support on entry and up to 65 ms on changes. It deliberately sacrifices octave information. Fast ornaments may be missed and a change across the octave boundary can still jump. Leave it off for solo singing.
- Adjust the quieter end of the mic expression curve, the reed gain and the pressure-dependent tone. The Studio main reed uses harmonic amplitudes and low partial phases estimated from the existing D3 sample. Closely spaced steps up to three semitones can use one source. Larger jumps crossfade. Both live and manual notes have softer attacks and the manual noise burst is gone. The example now has a continuous pressure curve and varied note lengths.

### Verification

- `npm test` passed 12 tests, including new cases for alternating registers, unpitched consonants, conflicting harmonics, onset confirmation after silence and expression. `node tests/performances.js` matched 32 of 32 synthetic lines and all 16 expected replies.
- `npm run bench` measured 916 correct semitones across 918 synthetic pitched cases and no detections in 300 noise cases. Of the 916 correct onsets observed within the short fixtures, median time was 20.3 ms and p95 was 31.9 ms. These are streaming simulation times.
- `python tests/browser.py` passed. In one ten-note Live singing run the median difference between mic and output WAV onsets was 23.5 ms, range 18.9–31.2 ms. A development run reached 70 ms. These use headless Chromium and a virtual microphone. Phone hardware, room acoustics and Bluetooth delays remain unmeasured.
- `python tests/devotional.py` passed quiet Ramayan, delayed speaker return for Ramayan and Bhajan, the Hindi control check, example playback and the offline coupler and fade render.

### Mixed-input check

A separate local check fed the same 38 seconds of mixed audio into Chromium through a virtual mic with default Live singing controls. Counts use changes in the live note and include returns from silence. Duration here measures note commands, before applying release tails. The RMS level is from the instrument-only recorder track with unchanged volume.

| Version | Starts | Under 80 ms | Changes of 10 or more semitones | Active seconds | RMS dBFS |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2.1 | 176 | 117 | 111 | 17.27 | −35.8 |
| 2.2 solo | 46 | 2 | 13 | 16.18 | −27.6 |
| 2.2 Group singing | 52 | 4 | 3 | 17.71 | −27.0 |

These are individual runs. Browser scheduling changes the exact counts. The mixture has no isolated lead or reference score, so the check measures fragmentation and signal level only. A more stable line can still miss a note or follow the wrong instrument. No source media, recorded output or extracted pitch trace is in the repository.

## 2.1 follow-up on live voice and devotional modes

The follow-up branch `fix/expressive-live-follow` starts at the merged 2.0 release `8b72bab`. The changes below were checked in headless Chromium on Linux. Run `python3 tests/devotional.py` alongside the earlier test commands. The original 2.0 report follows for comparison.

### Reproducing the failures

The browser fixture uses four harmonically rich, amplitude-shaped notes with 27-cent pitch variation. The two speaker cases return 48% of the rendered mix to the microphone with an 83 ms delay. These are artificial stress cases with known ground truth. The app does not inject any test audio into a real microphone.

| Case | Merged 2.0 behavior | Fix under test |
| --- | --- | --- |
| Quiet Ramayan line | No complete line or reply | Captured Sa Ga Pa Re and played the whole line |
| Ramayan with delayed speaker bleed | Logged an extra Re and interrupted its reply after 139 ms | Captured the four notes once and completed the reply |
| Bhajan with delayed speaker bleed | Stuck on C4 with no reply | Played the latter half and returned to listening |

The new gate admits quieter notes, relaxes slightly while holding them and rejects strongly correlated delayed copies of the speaker mix in the AudioWorklet. This additional check operates in speaker mode. Headphones mode bypasses it and browser echo cancellation. Reflections, a quiet voice at the same pitch as a loud instrument, or Bluetooth delays outside the approximately 260 ms search window may defeat the guard. Use wired headphones in difficult rooms.

### Sound and timing

Removed the fixed 4 Hz modulation and automatic key-click sound. Adjacent steps can now change pitch on an already vibrating reed. Larger leaps crossfade and recorded phrases retain up to 24 volume points per note. Low and high notes retain their sung register in audio even where the keyboard highlight wraps to a visible octave. A new softness control adjusts rise, transition and release. The automatic Bhajan drone is quieter, can be switched off, and releases at the phrase boundary.

In a ten-note Live mode run on the final runtime, the input and instrument WAV tracks showed a median onset difference of 21.6 ms (12.15–29.25 ms). The first Ramayan note measured 20.68 ms. A separate development run had a 66.28 ms outlier. Real device and acoustic latency remain unmeasured. The 450 ms default pause is a deliberate wait before the answer, separate from the live note path.

The new browser test also exercises the bilingual guide, a complete Bhajan example and an offline audio render. It checks that a two-semitone transition keeps the same oscillator and the coupler follows at twice the frequency, then checks that output amplitude decays to silence. This does not establish subjective authenticity. Singer and musician listening tests remain important.

## 2.0 review scope

The development branch is `feature/intelligent-harmonium`, based on `286bce1` on main. The final runtime tested was `a51122c`. Later changes add the alternatives benchmark and documentation. The result is a working browser implementation for musical review. Live performance, device latency and acoustic realism still require field validation.

The original project used plain JavaScript, Web Audio, a single HTML page, CSS and 26 WAV assets. It had no package dependencies or automated test suite. I inspected the tracked files and audio formats, examined the spectrum of harmonium.wav, preserved the three-octave mapping, raag note sets, existing audio assets and static hosting model, and split the performance logic into ES modules. There are no new runtime packages, third-party scripts, web fonts or model downloads.

### Changes and fixes

| Files | Changes |
| --- | --- |
| ai/pitch.js, audio/listener.js, audio/input.js, dsp/smoother.js | Replaced screen-refresh pitch polling and full 1024-lag scans with a streaming decimated YIN detector, short-period early exit, interpolation, high-pass filtering, RMS and periodicity gates, pitch hysteresis and an octave guard. Uses AudioWorklet with analyser fallback, adjustable hop, browser AEC request and input recovery. |
| ai/phrases.js, ai/accompanist.js | Audio-clock note durations, pulse and tonic estimates, breath history, register folding, velocity expression, sustain/release and interruption of replies. A manual press has priority. Scale hints do not quantize singing to a raag. |
| ai/model.js, ai/learner.js, studio/profile.js, tools/train.js | Worker-owned IndexedDB profiles, relative-interval model and rhythm matching, teacher pairs, corrections and fill feedback, controlled evaluation, rollback and an offline training command. |
| audio/synth.js, audio/rhythm.js | Modeled reed profiles with independent registers, pressure-sensitive envelope and brightness, soft limiting after the wet/dry mix, synthesized percussion with audio-clock scheduling and optional sampled tanpura. Fixed the original loop blending in audio from after the loop end, corrected the sample reference from 293.66 to about 147.15 Hz, fixed Sa–Ni falling through to Pa and prevented stale tanpura loads from starting after stop. |
| app.js, studio/music.js, studio/ui.js, studio/practice.js, index.html, style.css, studio/grain.svg | Seven modes, five levels, mobile keyboard panning, grouped advanced panels, waveform or spectrum, tuner, real confidence values, latency diagnostics, profile dashboard, practice scoring, MIDI channels and pedal, session controls and English/Hindi labels. One drawing loop replaces accumulated animation callbacks. |
| audio/capture.js, studio/record.js | Synchronized instrument and optional microphone tracks, real 16-bit PCM WAV encoding, audio playback and note-timed MIDI. Removed mislabeled MediaRecorder containers. |
| sw.js, Start_Harmonium.bat, push_to_github.bat, package.json, README.md | Relative-path shell cache, local startup, current-branch push helper, dependency-free commands, operating instructions and privacy notes. |
| tests/engine.test.js, tests/tones.js, tests/performances.js, tests/bench.js, tests/alternatives.js, tests/browser.py | Repeatable signal, phrase, model, browser and export tests. |

## Reproduce the measurements

Use Node 20+ for the JavaScript tests. A full Git clone containing the original revision enables the comparison against its pitch implementation. Python Playwright is only used for the browser suite.

```sh
npm test
npm run bench
node tests/alternatives.js
node tests/performances.js
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/browser.py
```

The browser test prefers system Chromium when installed, starts an ephemeral local HTTP server and supplies a generated MediaStream. Measurements here used Node 24.22.3 and headless Chromium 156 on Debian Linux. Timing varies with processor scheduling, the browser and audio hardware.

### Pitch and computation

The fixture set contains 918 labeled 50 ms harmonic tones across MIDI 36–86, 44.1/48/96 kHz, ordinary and weak fundamentals, three noise levels and deterministic offsets up to 24 cents. The additional 300 frames contain broadband noise without a note. A hit means the rounded MIDI value is correct. The tighter pitch column requires absolute error under ten cents. The octave count includes errors within 50 cents of one octave.

| Detector | Note hits | Under 10 cents | Octave errors | Noise false triggers | Median / p95 processing per fixture |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original YIN | 824/918 (89.76%) | 727 | 16 | 0/300 | 1.902 / 4.075 ms |
| Normalized autocorrelation variant | 916/918 | 900 | 2 | 0/300 | 0.037 / 0.330 ms |
| Selected streaming YIN | 916/918 (99.78%) | 897 (97.71%) | 2 | 0/300 | 0.027 / 0.168 ms |

The original always takes the last 2048 samples. The new detectors feed the generated samples through the ring buffer and use a variable trailing window. The test includes all rates and silence gates. In this run the selected detector had the same note count as autocorrelation with lower median processing cost. Its full benchmark loop consumed 222 ms of process CPU with 70.9 MB resident at the end. That includes onset trials and the preallocated corpus. These are Node process measurements, not browser CPU utilization or a memory ceiling.

The alternative nearest-neighbor classifier trained on 102 generated autocorrelation signatures hit 828/918, triggered on 0/300 noise frames and took 0.024 ms median per classification. It required 25 ms of input and provided no continuous cents estimate. On 125 synthetic transitions a causal Bayesian filter reached the correct note in 10.7 ms median versus 21.3 ms for hysteresis, using 27.6 versus 2.6 ms of postprocessing for 3,750 frames. Injecting one confident single-frame low-octave error per note produced 101 immediate false octave outputs with that filter and zero with hysteresis. This tradeoff favored the guarded tracker. There was no licensed, labeled singer corpus to justify deploying a neural pitch or sequence model.

These figures are controlled detector tests. Voiced speech, room reflections and instrument leakage are much harder than unpitched broadband noise.

### Time to sound

- Feeding 128-sample blocks into the detector and tracker produced 917 qualifying onsets within the available 50 ms clips. Median first-correct time was 20.32 ms and p95 was 31.93 ms. This is signal time at the configured hop, excluding device and UI overhead.
- In Chromium the browser suite injected ten isolated notes per run in Live mode, with room level at zero. Onsets were the first samples exceeding 145 in absolute 16-bit PCM amplitude after at least 70 ms of quiet. Both recorded channels came from one capture worklet. Three development runs, including the final runtime, gave **24.86 ms median, 17.87–48.07 ms range and 27/30 below 30 ms**. On the final build alone the median was 28.39 ms. The first note of the final Ramayan example measured 23.42 ms. A previous Ramayan trial with compressor look-ahead measured 34.99 ms. Scheduling varies too much to attribute the whole difference to that change.
- Browser-reported buffer estimates totaled about 52 ms in this environment. The live indicator adds available reported buffers, the current analysis window and the audio-clock delivery queue. Unknown buffers can be missing. The indicator does not measure analog input or audible output. **Physical microphone-to-speaker latency was not measured and the sub-30 ms hardware goal remains unverified.**

### Music, persistence and stability

- Nine Node tests passed. They cover all mapped pitches, common sample rates, octave transitions, breath and phrase timing, note and raag cues, mode-specific silence, teacher matching across pitch and speed, rejection and regression checks, a 30-minute simulated clock sequence with bounded histories, PCM and MIDI structures.
- Eight original generated contours at two sample rates and two noise levels produced 32/32 expected pitch sequences, 32/32 correct reply or silence decisions and 16/16 exact full-line note repeats. No answer fired during a 180 ms breath. These include fast, slow, high, low and octave-changing inputs using Ramayan, Bhajan, Classical, Live and Professional policies. Tests use generated tones and mode settings, not recorded devotional or classical performances. The run used 3.12 seconds CPU and ended at 43.7 MB resident.
- Chromium passed the simulated microphone, keyboard chords, stop, practice, rhythm, tanpura, teacher, independent profiles, import/export, delete, learning-disabled and rollback checks. Both PCM tracks decoded with 133,248 samples at 44.1 kHz in the final Ramayan trial. The reply remained audible after worker promotion. There were no page exceptions, and offline reload restored 37 playable keys. The suite checked page width at 320, 390, 600, 768, 820 and 1024 pixels. A continuous physical-device soak and glitch count remain outstanding.
- **Controlled learning result.** A fresh profile heard C4 E4 G4 D4. Recognition of its generated transposed rendition changed from 0/1 to 1/1 at version 1. The baseline already echoed the line, so the default reply decision was correct before and after. After reload and opt-in, the browser recognized D4 F♯4 A4 E4, answered the pause and stopped on a new sung note. A separate deterministic teacher test learned a different four-note answer to a six-note call, recognized the call four semitones higher at a faster tempo, transposed the response and honored a later rejection. This demonstrates memory of familiar patterns. It cannot establish accuracy on new songs.

## Learning gate and offline training

The active model uses one to three preceding intervals, backoff, smoothed winner counts and reliability bins scored before each training update. Sparse confidence estimates remain uncertain. Suggestions require 0.75 and cannot start a note. A high-confidence ending can shorten a pause slightly. Teacher and accepted fills use relative pitch, normalized onset positions and duration ratios. Unverified generated answers are never targets. A high-confidence manual override may be interpreted as a correction while learning is on.

Training runs in a separate worker after lines. The archive holds up to 128 examples per singer and preserves verified examples ahead of duplicates. A distinct browser page session counts once per singer on opt-in. The worker evaluates pitch-shifted waveforms with scaled note timing, including transformed corrected examples. Its probes hold out renditions of known contours, not independent human performances. The reply metric checks expected echo, response contour or rejection, separate from the pause segmentation suite.

Promotion requires every generated pitch correct, zero octave errors, no decline in match count, correct replies or correct predictions, no increase in wrong predictions, retained curated answers, under 5 ms average per line and under 250 ms total model evaluation. At least one match, reply or prediction metric must improve. Browser timings measure elapsed evaluation, excluding probe construction, training and storage. There is no precise browser thread CPU counter. Failed candidates leave the current model active. Import evaluates against a blank model after explicit replacement confirmation. One previous version is retained for rollback.

For an independent offline check, export separate training and validation profiles with permission to use the melodies. Include fresh performances of the intended calls in the validation profile. Keep these files outside the public repository.

```sh
node tools/train.js /path/train.json /path/holdout.json /path/candidate.json --augment
```

The optional flag adds generated pitch- and time-shifted versions of verified unpaired calls. The command reports process CPU, resident memory and evaluation results and writes a new importable candidate only if its holdout gate passes. It was exercised with separate generated JSON calls. The tool trains the lightweight model and does not train neural networks or fetch music.

## Deployment and remaining checks

The branch was served locally and tested with a service worker. The existing [GitHub Pages site](https://coderharshhere.github.io/harmoniumauto/) returned HTTP 200 with the previous scripts during review. No merge or production deployment was performed. Verify the Pages build, microphone permission and offline installation after publishing.

The original repository credits web-harmonium.app and rajaramaniyer for existing recordings. Its tracked files did not establish redistribution rights. No new recordings were sourced. Studio, Warm and Bright use an original synthesis model. Original sample, recorded tanpura and the recorded impulse retain the existing asset provenance risk. Confirm permission before distributing them. Synthetic reeds, percussion and phrase heuristics have not been rated by professional musicians.

### Practical acceptance checklist

- [ ] Record a consenting singer and the physical line output on a common clock. Compare reference onsets at low and high pitches with wired headphones, built-in speakers, USB interfaces and Bluetooth. Log p50, p95, false starts, misses and audio underruns.
- [ ] Have performers mark Sa, ornaments, breaths, phrase boundaries and expected fills for Alap, Sargam, Bhajan, Kirtan, Doha, Chaupai and Sundarkand. Test unfamiliar lines, changing tempo, repeated notes, line endings and early re-entry. Inspect speech, fan noise and loudspeaker bleed separately.
- [ ] Check permission denial, cable removal, device switching and recovery, MIDI hot-plug and sustain pedal, real multi-touch, Hindi rendering, screen reader navigation, browser suspension and low-CPU operation on Chrome, Edge, Firefox and Safari across desktop and mobile.
- [ ] Run an hour of continuous playing with recording cycles, simultaneous voices and background model updates. Measure CPU, memory, dropped audio blocks, thermal throttling and feedback. Import MIDI into a DAW and compare both WAV tracks against the reference.
- [ ] Validate automatic tonic and pulse guesses against musicians. Taal choice remains manual. The current system cannot reliably classify speech versus singing, infer text or all raag grammar, align arbitrary paired audio files, or guarantee natural accompaniment. Teacher input uses live microphone features, manual keys or MIDI. Further work should use consented labeled performances, explicit asset licenses, more robust alignment and blind listening tests.
