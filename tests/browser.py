from playwright.sync_api import sync_playwright
import wave, shutil, array, threading, http.server

# From the repository root. Only localhost is exposed.
server = http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), http.server.SimpleHTTPRequestHandler
)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
    )
    page = b.new_page(viewport={"width": 1280, "height": 940})
    errors = []
    page.on("pageerror", lambda x: errors.append(str(x)))
    page.on("console", lambda x: print(x.text))
    page.add_init_script("""let context
 navigator.mediaDevices.getUserMedia=async()=>{
  context=new AudioContext()
  const dest=context.createMediaStreamDestination()
  window.sing=(notes,period=.32,delay=.1)=>{
    let time=context.currentTime+delay
    for(const n of notes){
     if(n===0){time+=period;continue}
     const osc=context.createOscillator()
     const g=context.createGain()
     osc.frequency.value=440*2**((n-69)/12)
     g.gain.setValueAtTime(0,time)
     g.gain.linearRampToValueAtTime(.25,time+.01)
     g.gain.setValueAtTime(.25,time+period-.025)
     g.gain.linearRampToValueAtTime(0,time+period-.01)
     osc.connect(g).connect(dest);osc.start(time);osc.stop(time+period)
     time+=period
    }
  }
  return dest.stream
 }""")
    page.set_default_timeout(8000)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.on("dialog", lambda d: d.accept())
    click = lambda id: page.locator("#" + id).click()
    tab = lambda id: page.locator("[data-panel=" + id + "]").click()
    wait = page.wait_for_timeout
    text = lambda id: page.locator("#" + id).inner_text()
    sing = lambda notes: page.evaluate("sing(" + str(notes) + ")")
    try:
        page.select_option("#mode", "ramayan")
        tab("learning")
        click("learn")
        click("mic")
        page.wait_for_function(
            "document.getElementById('status').innerText==='Listening'"
        )
        tab("recording")
        click("voice")
        click("record")
        sing([60, 64, 67, 62])
        page.wait_for_function(
            "document.getElementById('status').textContent==='Playing phrase'"
        )
        print("first reply", text("history"), text("diag"))
        assert "Sa  Ga  Pa  Re" in text("history")
        wait(500)
        print(text("dashboard"))
        click("record")
        page.locator("#takes a").first.wait_for()
        starts = []
        for link in page.locator("#takes a").all():
            with page.expect_download() as d:
                link.click()
            with wave.open(str(d.value.path())) as w:
                s = array.array("h", w.readframes(w.getnframes()))
                print("record", w.getparams(), max(s))
                assert max(s) > 100
                starts.append(
                    next(i for i, x in enumerate(s) if abs(x) > 145) / w.getframerate()
                )
                if len(starts) == 1:
                    # Verify the reply is actually audible after the pause and worker promotion.
                    assert max(s[-int(0.25 * w.getframerate()) :]) > 150
        print("in-graph onset difference, ms", round(1000 * (starts[0] - starts[1]), 2))
        assert 0 < starts[0] - starts[1] < 0.16
        page.reload()
        page.select_option("#mode", "ramayan")
        tab("learning")
        click("learn")
        click("mic")
        wait(350)
        sing([62, 66, 69, 64])
        page.wait_for_function(
            "document.getElementById('status').textContent==='Playing phrase'"
        )
        print("second", text("history"), text("dashboard"))
        assert "Recognized" in text("history")
        assert text("status") == "Playing phrase"
        sing([66])
        wait(220)
        assert text("status") == "Listening"
        click("mic")
        tab("learning")
        click("rollback")
        wait(350)
        print("rollback", text("dashboard"))
        assert "v0" in text("dashboard") or "v1" in text("dashboard")
        click("teach")
        for note in ["a", "d", "f", "g"]:
            page.keyboard.press(note, delay=130)
        click("teach")
        for note in ["g", "d", "a"]:
            page.keyboard.press(note, delay=160)
        click("teach")
        wait(400)
        print(text("dashboard"))
        assert "1 verified" in text("dashboard")
        with page.expect_download() as download:
            click("export")
        path = download.value.path()
        click("learn")
        snapshot = text("dashboard")
        click("mic")
        wait(300)
        sing([60, 62, 65, 69])
        wait(2350)
        click("mic")
        assert snapshot == text("dashboard"), "A disabled profile changed"
        page.fill("#singer", "Second")
        click("learn")
        wait(300)
        assert "0 active phrases" in text("dashboard")
        page.locator("#profileFile").set_input_files(
            dict(
                name="singer.json",
                mimeType="application/json",
                buffer=path.read_bytes(),
            )
        )
        wait(400)
        assert "1 verified" in text("dashboard")
        click("delete")
        wait(300)
        assert "0 active phrases" in text("dashboard")
        tab("rhythm")
        click("run")
        click("tan")
        wait(700)
        assert text("beat")
        page.keyboard.press("Escape")
        for id in ["bass", "Sa", "coupler", "sustain"]:
            click(id)
        page.keyboard.down("a")
        page.keyboard.down("g")
        assert page.locator(".key.on").count() == 2
        page.keyboard.up("a")
        page.keyboard.up("g")
        page.keyboard.press("Escape")
        assert not page.locator(".key.on").count()
        tab("practice")
        click("begin")
        for n in "asdfghjk":
            page.keyboard.press(n)
        print(text("score"))
        assert "Score" in text("score")
        # A common sample clock for input and instrument. No ADC or DAC.
        page.reload()
        click("mic")
        page.wait_for_function(
            "document.getElementById('status').innerText==='Listening'"
        )
        tab("sound")
        page.fill("#room", "0")
        tab("recording")
        click("voice")
        click("record")
        page.evaluate("sing([48,0,55,0,60,0,67,0,72,0,52,0,57,0,64,0,69,0,76,0],.23)")
        wait(4950)
        click("record")
        page.locator("#takes a").first.wait_for()
        onsets = []
        for link in page.locator("#takes a").all():
            with page.expect_download() as d:
                link.click()
            with wave.open(str(d.value.path())) as w:
                rate = w.getframerate()
                signal = array.array("h", w.readframes(w.getnframes()))
                found = []
                last = -rate
                for i, value in enumerate(signal):
                    if abs(value) > 145:
                        if i - last > rate * 0.07:
                            found.append(i)
                        last = i
                assert len(found) == 10, found
                onsets.append(found)
        delays = [round((a - b) * 1000 / rate, 2) for a, b in zip(*onsets)]
        print("Live in-graph onset differences (ms)", delays)
        assert min(delays) > 0 and max(delays) < 160
        click("mic")
        for size in [320, 390, 600, 768, 820, 1024]:
            page.set_viewport_size({"width": size, "height": 850})
            for id in [
                "learning",
                "recording",
                "practice",
                "prefs",
                "sound",
                "rhythm",
                "phrases",
            ]:
                tab(id)
                assert page.evaluate("document.body.scrollWidth<=innerWidth"), (
                    id,
                    size,
                )
        page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        page.context.set_offline(True)
        page.reload()
        assert page.locator(".key").count() == 37
        page.keyboard.down("a")
        assert page.locator("#key60.on").count() == 1
        page.keyboard.up("a")
    finally:
        print("errors", errors)
        print("status", text("status"), text("notice"))
        assert not errors
