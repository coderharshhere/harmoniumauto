"""Serve the current working tree and feed shaped tones plus delayed speaker bleed."""

import shutil, threading, http.server
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
threading.Thread(target=server.serve_forever, daemon=True).start()
script = """
const make=AudioContext.prototype.createWaveShaper
AudioContext.prototype.createWaveShaper=function(){
 const limiter=make.call(this)
 window.output=limiter
 return limiter
}
navigator.mediaDevices.getUserMedia=async()=>{
 const ctx=output.context
 const dest=ctx.createMediaStreamDestination()
 const delay=ctx.createDelay(), echo=ctx.createGain()
 delay.delayTime.value=.083
 output.connect(delay).connect(echo).connect(dest)
 echo.gain.value=0
 window.perform=(level,bleed,notes)=>{
   echo.gain.value=bleed
   const start=ctx.currentTime+.1
   const log=window.log=[]
   new MutationObserver(()=>log.push([+(ctx.currentTime-start).toFixed(3),document.querySelector('#status').textContent])).observe(document.querySelector('#status'),{childList:true})
   notes.forEach((n,i)=>{
     const t=start+i*.32
     const o=ctx.createOscillator(), a=ctx.createGain()
     o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(5),Float32Array.of(0,1,.5,.26,.15)))
     const f=440*2**((n-69)/12)
     o.frequency.value=f
     for(let j=0;j<32;j++)o.detune.setValueAtTime(27*Math.sin(.31*j+i),t+j*.01)
     a.gain.setValueAtTime(0,t)
     a.gain.linearRampToValueAtTime(level,t+.023)
     a.gain.linearRampToValueAtTime(level*.7,t+.26)
     a.gain.linearRampToValueAtTime(0,t+.32)
     o.connect(a).connect(dest)
     o.start(t);o.stop(t+.32)
   })
 }
 return dest.stream
}
"""
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    results = []
    for mode, level, bleed in [
        ("ramayan", 0.012, 0),
        ("ramayan", 0.18, 0.48),
        ("bhajan", 0.18, 0.48),
    ]:
        page = browser.new_page()
        page.on("pageerror", lambda e: print("Error", e))
        page.add_init_script(script)
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.select_option("#mode", mode)
        page.click("#mic")
        page.wait_for_function(
            "document.getElementById('status').textContent==='Listening'", timeout=5000
        )
        page.evaluate(f"perform({level},{bleed},[60,64,67,62])")
        page.wait_for_timeout(3900)
        result = page.evaluate(
            """()=>({log:window.log,lines:[...document.querySelectorAll('#history .line')].map(el=>el.firstChild.textContent),key:document.querySelector('.key.ai')?.id})"""
        )
        print(mode, level, bleed, result, flush=True)
        results.append(result)
        page.close()
    for result in results:
        assert result["lines"] == ["Sa  Ga  Pa  Re"]
        assert len(result["log"]) == 2 and result["log"][0][1] == "Playing phrase"
        assert 0.3 < result["log"][0][0] - 1.28 < 0.8 and not result.get("key")

    # Exercise the help dialog and play an actual example through the synth.
    page = browser.new_page(viewport={"width": 390, "height": 844})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    for mode in ["live", "pro", "ramayan", "bhajan", "classical", "manual", "learn"]:
        page.select_option("#mode", mode)
        assert page.locator("#cue").inner_text()
        page.click("#how")
        assert page.locator("#topics details").count() == 8
        page.keyboard.press("Escape")
    page.select_option("#mode", "manual")
    assert not page.locator("#group").is_visible()
    page.select_option("#mode", "bhajan")
    page.check("#group")
    assert page.locator("#group").is_checked()
    assert not page.locator("#autoSa").is_checked()
    page.click("#lang")
    assert "स्वर" in page.locator("#cue").inner_text()
    assert "समूह गायन" in page.locator("#groupControl").inner_text()
    page.click("#how")
    page.click("#topics details[open] button")
    assert page.locator("#flow").is_visible()
    page.click("#lang")
    page.click("#example")
    page.wait_for_selector(".key.ai")
    page.wait_for_function(
        "document.getElementById('status').textContent==='Mic off'", timeout=8000
    )
    assert page.locator(".key.ai").count() == 0
    assert not errors, errors

    # Check the rendered envelope without relying on a physical sound card.
    result = page.evaluate("""async()=>{
      const {HarmoniumSynth}=await import('./audio/synth.js')
      const ctx=new OfflineAudioContext(1,48000,48000)
      const s=new HarmoniumSynth(ctx)
      s.reverbGain.gain.value=0
      s.setCoupler(true)
      s.noteOn(220,'live',.7)
      const initial=s.activeNotes.get('live').voices[0]
      const suspend=ctx.suspend(.20)
      const render=ctx.startRendering()
      await suspend
      if(!s.join('live',246.94,.72)||s.activeNotes.get('live').voices[0]!==initial)throw Error('Reed restarted')
      const end=ctx.suspend(.65)
      await ctx.resume()
      await end
      const upper=s.activeNotes.get('live_c').voices[0].frequency.value
      s.noteOff('live',.2)
      await ctx.resume()
      const samples=(await render).getChannelData(0)
      function rms(t,d=.02){
         const a=samples.subarray(t*48000,(t+d)*48000)
         return Math.sqrt(a.reduce((sum,x)=>sum+x*x,0)/a.length)
      }
      return {upper,start:rms(0,.005),held:rms(.14),transition:rms(.2),before:rms(.6),release:rms(.68),tail:rms(.77),end:rms(.92)}
    }""")
    print("Envelope", result)
    assert abs(result["upper"] - 493.88) < 1
    assert (
        0 < result["start"] < result["held"]
        and result["transition"] > result["held"] * 0.3
    )
    assert result["before"] > result["release"] > result["tail"] > result["end"]
