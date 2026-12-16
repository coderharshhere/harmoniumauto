# Harsh Harmonium

A browser harmonium for singing, devotional call and response, manual playing and practice. Audio, pitch tracking and optional learning run on the device. The browser needs a secure context for microphone access. No account, API key, build step or package download is required to play.

## Start

1. Check out the review branch and run the static server from the repository root.

   ```sh
   git clone -b fix/connected-singing https://github.com/coderharshhere/harmoniumauto.git
   cd harmoniumauto
   python3 -m http.server 3000 --bind 127.0.0.1
   ```

2. Open **http://localhost:3000/** in a current browser. Windows users with Python on PATH can double-click **Start_Harmonium.bat**. Use HTTPS for remote devices. Opening index.html as a local file will fail.
3. Put on wired headphones. Choose a playing mode, set **Scale (Sa)** and click **Enable mic**. Allow access and sing a sustained vowel. In solo use the actual detected octave appears in the monitor. The keyboard shows the nearest playable octave for out-of-range notes, while the audio retains the sung octave.
4. Try **Ramayan / Manas** with **Sa Ga Pa Re**. Pause for about half a second. The instrument should repeat your line. Sing again to interrupt it. Press **Esc** to silence the instrument and close the microphone.

Choose **How to play** to read instructions in the current language and jump directly to a control panel. With the mic off, **Hear example** plays a short melody. In Ramayan and Bhajan it also demonstrates the pause and your selected reply. Once listening, watch the mic bar and the count of notes needed to trigger an answer. A countdown starts during your pause.

**Several people singing together?** Turn on **Group singing** beside the cue. Choose **Scale (Sa)** as the bottom of the octave. Try C3 for a lower sound or C4 for a higher sound. The green key, saved notes and replies stay between that Sa and Ni before output transposition. The Hz meter continues to show the detected frequency. Selecting automatic Sa turns group mode off. Switching the grouping or its Sa clears the current unfinished line. Leave grouping off for solo octave changes. The detector still follows one melody and can pick up an instrument in a mixed recording.

**Check the sound** with the mic off. Start at a comfortable volume and use **Hear example**. If it is quiet, check the device output and the Volume slider, then keep the Male reed enabled. Mic sensitivity affects detection. Raise Note softness under Accompaniment for smoother transitions. The footer reads **HARSH HARMONIUM 2.2**. If an older offline copy appears, close the other tabs for this site and reopen it online.

The main screen has volume, scale, transpose, bellows pressure, keyboard labels, stops and live meters. Scroll down for the detailed panels. Switch between English and Hindi with the header button. Some diagnostics, instrument names and training actions remain in English.

## Playing modes

| Mode | What to expect |
| --- | --- |
| Live singing | Fast single-note following. The green keys indicate accompaniment. Gold indicates manual playing or a lesson target. |
| Professional | More conservative note changes, quieter dynamics, longer sustains and accents when the pulse is clear. |
| Ramayan / Manas | A full-line answer after a break. Use it for a Doha, Chaupai or Sundarkand line. It follows melodic timing and silence, without recognizing lyrics or verse boundaries. |
| Bhajan / Kirtan | Quiet Sa during the line and a half-line answer by default. Turn off **Soft Sa in Bhajan** in Accompaniment for melody only. |
| Classical | Select one of nine raag pitch sets. Dimmed keys remain playable. The guide checks rising and falling motion, several short pakad patterns and compatible learned suggestions. |
| Manual | Play keys without requesting a microphone. The same keys can override automatic accompaniment in other modes. |
| Learning | Listen to a lesson, then start practice. Use keys or sing with the mic enabled. The target advances on the correct pitch class. |

Mode changes set initial accompaniment levels and repeat sections. **Accompaniment** adjusts Exact, Natural, Professional, Creative and Ramayan specialist behavior. Creative can resolve an ending to a nearby Sa or Pa already present in the line. Creative and Ramayan specialist enable responses in the other automatic playing modes. Set full line, latter half by elapsed time, or last three notes. Select 1–4 repeats, a minimum phrase length and a pause threshold. The default pause is 450 ms. Tempo and learned breath length can extend the wait by up to 120 ms. A confidently predicted ending can slightly shorten the wait. The pause governs replies only. Following begins while you sing. Teacher answers take precedence over the selected section.

### Sound and rhythm

- The Studio, Warm and Bright profiles shape an asymmetric reed airflow spectrum with register-dependent filters, slight detuning, pressure-dependent brightness and gradual attacks and releases. **Note softness** controls swelling, small pitch transitions and fades. Higher values smooth the sound. Nearby sung notes share a reed, larger intervals crossfade and response notes carry the volume changes of the sung line. **Original sample** lazily loads the repository's existing reed and room recordings. Modeled reeds play during loading. Reed stops, tuning, octave, transpose and the octave coupler apply to new attacks. Enable at least one reed. Sa, Pa and Ma drone stops latch independently.
- The scale selector sets the tonic for Sargam and drones. Transpose shifts instrument output by semitones. A4 changes detection and instrument tuning. Reed spread adjusts outer registers in cents. Save or recall one local sound and response preset.
- In **Rhythm**, choose Dadra, Keharwa, Teentaal, Rupak, Ektaal, Bhajan or Chaupai. Turn on Rhythm and the desired tracks. Tabla, dholak, manjira and metronome have independent level, mute and half/normal/double rate. These are synthesized approximations. **Follow tempo** waits for at least three consistent onset intervals and pauses if the pulse disappears. Select the taal yourself. Tanpura runs independently with Pa, Ma or a synthesized Ni pairing.
- The keyboard supports simultaneous pointers and slides. On narrow screens use the slider under the keys to pan. **MIDI** explicitly requests access and listens on all channels to C3–C6 and sustain pedal CC64 in browsers with Web MIDI.

### Shortcuts

| Range | White keys, left to right | Black keys |
| --- | --- | --- |
| C3–B3 | Z X C V B N M | 1 (or Q) 2 3 4 5 |
| C4–B4 | A S D F G H J | W E T Y U |
| C5–C6 | K L ; ' 7 9 - = | O P 6 8 0 |

High-register aliases are comma for 7, period for 9, slash for minus, backslash for equals and square brackets for 6 and 8. Backtick toggles the coupler. Space toggles the microphone outside form controls. Esc stops playing, rhythms, recording and listening. Click outside text and select fields to resume keyboard shortcuts.

### Microphone and pitch

In Settings choose the input device after permission. **Calibrate mic & Sa** measures 1.5 seconds of quiet and then asks for a steady Sa. Stop playback first. **Auto-detect & lock Sa** estimates a tonic from voiced note duration and interval support. Check the choice, especially for short lines. A manual selection locks Sa. Sensitivity changes the level gate and clears the calibrated noise floor. Confidence comes from periodicity and is not an accuracy percentage. The tuner shows cents. Stabilization widens note hysteresis without changing microphone audio.

Speaker operation requests browser echo cancellation and optional noise suppression. With speakers, an AudioWorklet compares mic input with recent output and rejects strongly correlated quieter copies. Headphones mode disables both echo checks. Use this only with headphones. Noise reduction defaults to off because some speech filters suppress sustained singing. Check AEC in Settings because the device can ignore constraints. Low CPU mode reduces analysis and drawing frequency. The default uses a roughly 5 ms analysis hop. The latency display estimates analysis window plus audio-clock message age and available browser buffer reports. It excludes stability waits, missing hardware delays and reed attack. See [measurements and limitations](REPORT.md).

### Sessions and recordings

- Phrases shows the most recent 32 lines, up to 96 notes each. Pause to complete a line. Replay or export each as a format 0 MIDI file with its relative timing. Save/load JSON transfers the recent notation, Sa, mode and sound settings. It contains no microphone audio.
- In Recorder click Record, play and stop. The instrument WAV includes the mix, percussion and room. To separately capture the input, enable the microphone and explicitly select **Include separate mic track** before recording. The two mono PCM WAVs share a sample clock. Use headphones to reduce leakage. Download before closing or replacing a take. Recording uses RAM and stops after ten minutes.
- Practice offers Sargam, Alankar, Bhupali and Yaman at adjustable speed. The first onset establishes timing. The score awards half credit for correct pitch class, a quarter for timing within 22% of the target interval and a quarter for tuning within 25 cents. Wrong attempts increase the denominator. The last ten scores and saved preset use localStorage independently of singer training.

## Opt-in learning and teacher demonstrations

Open **Self-learning**, type or select a singer, then enable **Learn locally**. Learning starts paused after each reload or singer change. Use the same browser, origin and singer name to reuse a model. Local learning does not require recording permission beyond listening. Names and extracted features reside in IndexedDB. People sharing the same browser profile can access them.

1. Sing a distinct line at least twice. Use high-confidence notes and leave a clear break. Learning retains note timing, mean cents, velocity, confidence, ornament cues, range, Sa, tempo, breathing, mode and preferences. A worker updates a variable-order interval model. Next-note estimates are suggestions. Predicted notes never independently start a live melody.
2. Turn learning back on in a later session. Try the same phrase in the same mode at a different speed or key. A matched line shows **Recognized**. An ordinary answer echoes the current rendition. A learned teacher answer is transposed and time-scaled to match it.
3. To teach a response, select the intended playing mode first. Choose **Start example**, sing a complete line and pause until its notes appear, or use the keys or MIDI. Select **Next**, play a monophonic response on the keys or MIDI, release the last key and save the pair. A rejected fill suppresses future answers for that pattern. Unrated generated fills are excluded from training.
4. Use **Correct** in Phrases to edit MIDI pitches, or accept/reject a fill while learning. A manual key pressed over a confident sung note within an octave is treated as a correction. Pause learning if improvising over the singer.
5. The dashboard compares the active and candidate models on generated renditions of stored melodies. A successful promotion keeps the previous model for one rollback. **Export** transfers training examples, excluding raw audio, session counts and preferences. **Import** replaces the training set after confirmation and evaluation. **Reset** clears the selected profile, **Delete** removes it. These controls do not delete separately saved files or local practice scores.

## Troubleshooting and deployment

- If the mic is silent, check site permission, device selection and system privacy settings. If the input meter barely moves, bring the mic closer and raise sensitivity. If it moves but no key turns green, try a steady vowel, lower minimum confidence gradually and check the reed stops. Reconnect the device or select the default. After an ended track the app retries the default input up to three times. For a noisy room, decrease sensitivity, raise minimum confidence and recalibrate. For clipped notes disable noise suppression while wearing headphones.
- If the instrument plays itself, use wired headphones or lower speaker volume and keep AEC enabled. A stable speaking voice, instrument or drone can still trigger the detector. If a reply starts during a breath, increase the pause threshold. If replies never start, shorten it or reduce the minimum note count.
- For silence from keys, enable Male, raise volume and check the audio device. For a stuck note use Esc. MIDI and AudioWorklet recording require browser support. Microphone analysis has an AnalyserNode fallback. IndexedDB and workers are required for profile storage.
- Serve the repository root on GitHub Pages over HTTPS with relative URLs. No bundler or secrets are required. The service worker caches the shell and modeled instrument after a successful online installation. Sample files are cached on use. Increment the cache version in sw.js when releasing shell changes. If an older shell persists, close other tabs and reload or unregister its service worker. Clearing site storage removes saved profiles.
- No runtime dependencies were added. See [REPORT.md](REPORT.md) for test commands, the optional local trainer, asset provenance, limitations and hardware checks.
