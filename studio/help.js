import { $, tr, val, num, el, panel, pressed } from './ui.js'

const guides = [
  [
    'prefs',
    'Connect your voice',
    'माइक और गायन',
    'For several voices, turn on Group singing and set Sa. The green keys and replies stay between Sa and Ni. The Hz meter still shows the source pitch. Leave it off for solo singing. Use wired headphones. Select a mode, enable the mic and allow access. The input bar should move when you sing. For a weak signal, raise Mic sensitivity. To calibrate, stay quiet for 1.5 seconds and then sing a steady Sa. Choose your mic in Settings.',
    'कई लोग साथ गा रहे हों तो समूह गायन चालू करें और सा चुनें। हरी कुंजियाँ और जवाब इसी सा से नि के बीच रहेंगे। हर्ट्ज़ में मूल आवाज़ का सुर दिखेगा। अकेले गाते समय इसे बंद रखें। तार वाले हेडफ़ोन लगाएँ। शैली चुनें, माइक चालू करें और अनुमति दें। गाने पर माइक का स्तर बढ़ना चाहिए। धीमी आवाज़ के लिए संवेदनशीलता बढ़ाएँ। माइक जाँच के समय डेढ़ सेकंड शांत रहें और फिर एक सुर में सा गाएँ।',
    'With speakers, leave Headphones off so echo protection stays on. Try Noise reduction in a noisy room. Turn it off if soft vowels disappear. A higher minimum confidence blocks uncertain notes. Stabilize pitch reduces key switching. Low CPU mode checks less often. Spectrum shows harmonics instead of the waveform.',
    'स्पीकर के साथ हेडफ़ोन विकल्प बंद रखें ताकि गूँज से बचाव चालू रहे। शोर कम करने का विकल्प धीमे स्वर काटे तो बंद करें। न्यूनतम विश्वास बढ़ाने पर संदिग्ध स्वर छूटते हैं। स्वर स्थिर करने से कुंजियाँ कम बदलती हैं। कम सीपीयू में जाँच कम बार होती है। स्पेक्ट्रम में हार्मोनिक्स दिखाई देते हैं।',
  ],
  [
    'sound',
    'Ramayan and Bhajan replies',
    'रामायण और भजन की संगत',
    'Sing Sa Re Ga Pa, then stop for half a second. Ramayan repeats the whole line. Bhajan plays the latter half and adds a quiet Sa while you sing. Turn off Soft Sa in Bhajan to remove the drone. Start singing again to interrupt the reply.',
    'सा रे ग प गाएँ और आधा सेकंड रुकें। रामायण में पूरी पंक्ति दोहराई जाती है। भजन में गायन के साथ हल्का सा बजता है और बाद में आधी पंक्ति दोहराई जाती है। हल्का सा बंद भी कर सकते हैं। फिर गाने पर जवाब रुक जाएगा।',
    'Choose the section, repetitions and minimum notes in Accompaniment. Increase Pause if replies start during breaths. Lower it for a quicker answer. Exact follows closely. Natural and Professional sustain notes. Creative can add a familiar ending. Ramayan specialist enables replies in other singing modes.',
    'संगत में पंक्ति का हिस्सा, दोहराव और न्यूनतम स्वर चुनें। साँस लेने पर जवाब शुरू हो तो विराम बढ़ाएँ। जल्दी जवाब के लिए इसे घटाएँ। सटीक धुन हर स्वर के साथ चलती है। स्वाभाविक और पेशेवर शैली स्वर थामती हैं। रचनात्मक शैली परिचित अंत जोड़ सकती है।',
  ],
  [
    'sound',
    'Tone, scale and bellows',
    'ध्वनि, स्केल और धौंकनी',
    'Set Scale to your Sa, or enable Auto-detect in Settings. Transpose moves the instrument by semitones. Octave shifts it by 12. A4 changes the tuning reference. Choose Warm for a gentler reed or Original sample for the included recording. Save and recall a custom preset here.',
    'अपने सा का स्केल चुनें या सेटिंग में सा स्वतः चुनें। स्केल बदलने से ध्वनि आधे सुर में और सप्तक से बारह अर्धस्वर में बदलती है। A4 से ट्यूनिंग बदलती है। नरम ध्वनि के लिए गहरा या रिकॉर्डिंग के लिए मूल रिकॉर्डिंग चुनें। सेटिंग सहेजकर फिर लगा सकते हैं।',
    'Ivory stops are on. Male is the main reed. Bass and Female add lower and higher octaves. Keep at least one on. Reduce Reed spread for less beating. Raise Note softness for gradual swells and fades. Bellows controls air pressure, Room adds reverb. Sa, Pa and Ma are continuous drones.',
    'हल्के रंग के बटन चालू हैं। मध्य मुख्य रीड है। मंद्र और तार नीचे और ऊपर के स्वर जोड़ते हैं। कम से कम एक रीड चालू रखें। कंपन घटाने के लिए रीड अंतर घटाएँ। धीमे उतार-चढ़ाव के लिए स्वर की नरमी बढ़ाएँ। धौंकनी से हवा और गूँज से कमरे का असर बदलता है। सा, प और म लगातार बजते हैं।',
  ],
  [
    'rhythm',
    'Tabla, rhythm and tanpura',
    'तबला, ताल और तानपुरा',
    'Choose a taal and BPM, switch on a track and start Rhythm. Follow tempo waits for several evenly spaced notes. Turn it off for a fixed beat. Each track has a volume and rate. Tanpura works separately. Pick Sa with Pa, Ma or Ni and switch it on.',
    'ताल और गति चुनें। वाद्य और ताल दोनों चालू करें। गायन के साथ चलने के लिए कुछ स्वर समान अंतर पर गाएँ। स्थिर गति के लिए यह विकल्प बंद करें। हर वाद्य की आवाज़ और गति अलग है। तानपुरे में सा के साथ प, म या नि चुनें।',
  ],
  [
    'practice',
    'Keys, raag and practice',
    'कुंजियाँ, राग और रियाज़',
    'Manual needs no mic. Tap or slide across keys or play A S D F G H J K. Use the lower slider on phones to see more keys. Coupler adds an octave. Sustain holds notes until switched off. MIDI connects a keyboard. Press Esc to stop all sound.',
    'मैनुअल में माइक की ज़रूरत नहीं। कुंजियाँ छुएँ या A S D F G H J K दबाएँ। फ़ोन पर नीचे की पट्टी से और कुंजियाँ दिखेंगी। कपलर ऊपरी सप्तक जोड़ता है। स्वर बनाए रखें को बंद करने तक सुर बजता है। MIDI से कीबोर्ड जोड़ें। Esc से सब रोकें।',
    'Classical highlights a raag in Accompaniment. In Practice choose a lesson and speed. Listen first, then start practice. Sing with the microphone or play the highlighted key. Feedback uses pitch class, tuning in cents and timing.',
    'शास्त्रीय में संगत से राग चुनें। रियाज़ में पाठ और गति चुनें। पहले सुनें फिर अभ्यास शुरू करें। माइक में गाएँ या दिखाई गई कुंजी बजाएँ। अंक स्वर, सुर की सटीकता और लय पर मिलते हैं।',
  ],
  [
    'phrases',
    'Replay and save music',
    'धुन सुनें और सहेजें',
    'After a pause, Phrases shows Sargam. Replay plays the notes. MIDI downloads one line. Save session keeps recent notes and settings in a JSON file. Load opens it. To keep actual sound, use Recorder.',
    'विराम के बाद स्वर लिपि में सरगम देखें। सुनें से धुन बजेगी। MIDI से एक पंक्ति मिलेगी। सत्र सहेजें से स्वर और सेटिंग JSON फ़ाइल में मिलेंगे। इसे फिर खोल सकते हैं। असली आवाज़ के लिए रिकॉर्डिंग चुनें।',
  ],
  [
    'recording',
    'Record audio',
    'आवाज़ रिकॉर्ड करें',
    'Start the mic first to include your voice. Tick the separate mic track, press Record and then Stop. Download each WAV before making another take. Without the checkbox only the instrument mix is recorded.',
    'आवाज़ के लिए पहले माइक चालू करें। अलग माइक ट्रैक चुनें, रिकॉर्ड करें और फिर रोकें। अगली रिकॉर्डिंग से पहले दोनों WAV डाउनलोड करें। अलग ट्रैक न चुनने पर केवल वाद्य रिकॉर्ड होंगे।',
  ],
  [
    'learning',
    'Teach a personal reply',
    'अपना जवाब सिखाएँ',
    'Choose your singing mode, enter your name and enable local learning. Start an example. Sing a line and wait for notes to appear, or play the keys. Select Next, play the desired reply on keys and save the pair. Correct or rate replies under Phrases.',
    'गायन की शैली और अपना नाम चुनें। सीखना चालू करें और उदाहरण शुरू करें। गाकर स्वर दिखने तक रुकें या कुंजियाँ बजाएँ। अगला चुनें और सही जवाब कुंजियों पर बजाकर सहेजें। स्वर लिपि में जवाब सुधारें।',
    'Learning is optional. It saves features locally, without raw microphone audio. Use the same singer after reloading and enable it again. Roll back restores the previous model. Export backs up examples. Import replaces examples. Reset clears a profile. Delete removes it.',
    'सीखना वैकल्पिक है। स्वर इस डिवाइस पर रहते हैं, माइक की रिकॉर्डिंग नहीं। दोबारा खोलने पर वही नाम चुनकर सीखना चालू करें। पिछला मॉडल वापस ला सकते हैं। निर्यात से उदाहरण सहेजें। आयात से उदाहरण बदलते हैं। रीसेट डेटा साफ़ करता है और हटाएँ प्रोफ़ाइल मिटाता है।',
  ],
]
export function openGuide() {
  const dialog = $('help'),
    list = $('topics')
  list.replaceChildren()
  for (const [id, en, hi, first, hFirst, second, hSecond] of guides) {
    const item = el('details', null, list)
    el('summary', tr(en, hi), item)
    el('p', tr(first, hFirst), item)
    if (second) el('p', tr(second, hSecond), item)
    const button = el('button', tr('Open controls', 'विकल्प खोलें'), item)
    button.onclick = () => {
      dialog.close()
      panel(id, true)
    }
  }
  list.children[['ramayan', 'bhajan'].includes(val('mode')) ? 1 : 0].open = true
  dialog.showModal()
  dialog.scrollTop = 0
}
const tips = {
  live: [
    'Enable the mic and sing a sustained Sa. The green keys follow your voice.',
    'माइक चालू करके सा गाएँ। हरी कुंजियाँ आपकी आवाज़ के साथ चलेंगी।',
  ],
  pro: [
    'Sing normally. The harmonium plays more softly and holds notes through short breaks.',
    'सहज होकर गाएँ। हारमोनियम धीमे बजेगा और छोटे विराम में स्वर थामेगा।',
  ],
  classical: [
    'Pick a raag in Accompaniment. Sing or play the highlighted notes.',
    'संगत में राग चुनें। दिखाए गए स्वर गाएँ या बजाएँ।',
  ],
  learn: [
    'In Practice, hear a lesson first. Start practice and sing or play the outlined key.',
    'रियाज़ में पहले पाठ सुनें। अभ्यास शुरू करें और दिखाई गई कुंजी गाएँ या बजाएँ।',
  ],
  manual: [
    'Tap the keys or press A S D F G H J K. No microphone needed.',
    'कुंजियाँ छुएँ या A S D F G H J K दबाएँ। माइक की ज़रूरत नहीं।',
  ],
}
export function cue({
  teaching,
  practicing,
  frame,
  player,
  playing,
  input,
  calibration,
  gate,
  override,
  reason,
}) {
  const mode = val('mode'),
    m = player.memory
  const replies =
    ['ramayan', 'bhajan'].includes(mode) ||
    (!['manual', 'learn'].includes(mode) && $('level').selectedIndex >= 3)
  const count = m.notes.length + Number(!!m.current),
    min = num('minimum')
  const part = $('part').selectedOptions[0].textContent
  const pause = m.pause || num('pause') / 1000
  let text
  if (playing)
    text = playing.reply
      ? tr('Playing the reply. Sing again to take over.', 'जवाब बज रहा है। फिर गाने से यह रुक जाएगा।')
      : tr('Playing music. Press a key to take over.', 'धुन बज रही है। कोई कुंजी बजाकर रोकें।')
  else if (calibration)
    text = tr('Calibrating. Follow the microphone prompts.', 'माइक जाँच के निर्देशों का पालन करें।')
  else if (!['manual', 'learn'].includes(mode) && !['male', 'female', 'bass'].some(pressed))
    text = tr(
      'All reeds are off. Tap Male to hear the harmonium.',
      'सभी रीड बंद हैं। सुनने के लिए मध्य चालू करें।',
    )
  else if (teaching)
    text =
      teaching === 1
        ? tr('Teacher mode · Sing or play the call, then pause.', 'शिक्षक · धुन गाएँ या बजाएँ, फिर रुकें।')
        : tr(
            'Teacher mode · Play your answer on keys or MIDI.',
            'शिक्षक · कुंजियों या MIDI पर जवाब बजाएँ।',
          )
  else if (practicing)
    text = tr(
      'Sing the highlighted note or play it on the keyboard.',
      'दिखाया गया स्वर गाएँ या कुंजी बजाएँ।',
    )
  else if (override && input)
    text = tr(
      'Manual override. Release held keys and sustain to resume.',
      'संगत के लिए कुंजियाँ छोड़ें और स्वर बनाए रखें बंद करें।',
    )
  else if (mode === 'sangat')
    text = !input
      ? tr('Enable mic to play along live. Use headphones.', 'लाइव संगत के लिए माइक चालू करें और हेडफ़ोन पहनें।')
      : tr('Live sangat · Sing four steady notes to set the beat.', 'लाइव संगत · ताल के लिए चार स्वर बराबर अंतर पर गाएँ।')
  else if (mode === 'robot') {
    const remaining = frame && count ? pause - (frame.time - m.last) : pause
    text = !input
      ? tr('Enable mic, sing solo, then pause. Robot repeats your line.', 'माइक चालू करें, अकेले गाएँ और रुकें। रोबोट वही धुन बजाएगा।')
      : count && remaining < pause - 0.1
        ? tr('Robot plays in ', 'रोबोट बजाएगा ') + Math.max(0, remaining).toFixed(1) + ' s'
        : tr('Listening · Notes ', 'सुन रहा है · स्वर ') + count + tr(' · Pause ', ' · विराम ') + pause.toFixed(2) + ' s'
  }
  else if (frame && count && replies) {
    const gap = frame.time - m.last
    text =
      gap > 0.11 && count >= min
        ? tr('Reply in ', 'जवाब ') + Math.max(0, pause - gap).toFixed(1) + tr(' s', ' सेकंड में')
        : count < min
          ? tr('Following · ', 'संगत · ') +
            count +
            '/' +
            min +
            tr(' notes for a reply', ' स्वर जवाब के लिए')
          : tr('Following · Pause for ', 'संगत · विराम दें ') +
            pause.toFixed(2) +
            tr(' s for a reply', ' सेकंड')
    text += ' · ' + part
  } else if (reason) text = reason
  else if (replies)
    text =
      tr(
        'Sing at least ' +
          min +
          ' notes, then pause for ' +
          (num('pause') / 1000).toFixed(2) +
          ' s.',
        'कम से कम ' + min + ' स्वर गाएँ और ' + (num('pause') / 1000).toFixed(2) + ' सेकंड रुकें।',
      ) +
      ' · ' +
      part
  else if (input && mode === 'live')
    text = tr(
      'Listening. Sing a steady note and watch the green keys.',
      'सुन रहा है। एक स्वर गाएँ और हरी कुंजियाँ देखें।',
    )
  else text = tr(...tips[mode])
  if (
    frame &&
    frame.rms > 0 &&
    frame.rms < gate &&
    !count &&
    !teaching &&
    !practicing &&
    !override &&
    !playing &&
    !reason &&
    !calibration &&
    frame.rms > gate * 0.32
  )
    text = tr(
      'Low input. Move closer or raise Mic sensitivity in Settings.',
      'आवाज़ धीमी है। पास आएँ या सेटिंग में संवेदनशीलता बढ़ाएँ।',
    )
  if ($('cue').textContent !== text) $('cue').textContent = text
  $('inputLevel').hidden = !input
  if (frame) $('strength').style.width = Math.min(100, 100 * Math.sqrt(frame.rms / 0.15)) + '%'
}
