/* The sounds, made with WebAudio (no files).
   deny: "you cannot", copied from Flat Lab's src/audio.js (itself from Gloam's): two short low triangle notes, the second a
   fourth lower, through a low-pass. The others (2026-11-22, the user said yes to soft sounds): possess (a soft rising pair),
   pushOut (a quick drop), gate (a glassy pair, up when it opens, down when it closes), win (a gentle four-note chime).
   setOn(false) silences them all (Settings).

   KEEPING THE SOUND ALIVE ON THE IPHONE: ported from Gloam's src/audio.js (branch cazador-en-el-juego, builds 70-82 and
   160), where the user met the same problem: after leaving the browser the sound sometimes stopped for good.
   What Gloam measured on the iPhone: Safari leaves the context 'interrupted' / 'suspended', resume() does not always bring
   it back, it can even read 'running' and be silent, or run with its clock frozen at 0. So:
     - leaving the page (hidden, pagehide) marks the context stale and fades the master out (no click);
     - the first gesture after coming back builds a NEW context whatever the old one says (a context made inside a gesture
       starts running), at most once a second, and closes the old one 200 ms later;
     - every gesture anywhere calls start(true), in the capture phase (the page's own handlers may not be the ones iOS
       accepts as a gesture);
     - a context whose clock has not moved 400 ms after it was built is dead: the next gesture rebuilds it;
     - a short silent <audio> clip is played on those gestures: playing media is what wakes iOS's audio session;
       navigator.audioSession.type = 'playback' (iOS 16.4+) while the sound is on, 'ambient' when it is off, so a silenced
       game does not take the audio session from other apps (Gloam build 160). */
export function createAudio() {
  let actx = null, master = null, stale = false, on = true, wake = null;
  let builds = 0, lastBuild = -1e9, log = '';
  const note = (m) => { log = (log + ' ' + m).slice(-40); };
  try { on = localStorage.getItem('ghost.sound') !== 'off'; } catch (_) {}
  try { if (navigator.audioSession && !on) navigator.audioSession.type = 'ambient'; } catch (_) {}

  function build() {
    if (!on) return;
    stale = false;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      master = actx.createGain(); master.gain.value = 0; master.connect(actx.destination);
      master.gain.setValueAtTime(0, actx.currentTime); master.gain.linearRampToValueAtTime(0.9, actx.currentTime + 0.25);
    } catch (e) { actx = null; }
  }
  /* silence the master in a few ms before the page goes away or a context is dropped, instead of cutting it mid-wave (a click) */
  function quiet() { if (actx && master) { try { master.gain.cancelScheduledValues(actx.currentTime); master.gain.setTargetAtTime(0, actx.currentTime, 0.02); } catch (e) {} } }
  function unquiet() { if (on && actx && master) { try { master.gain.cancelScheduledValues(actx.currentTime); master.gain.setTargetAtTime(0.9, actx.currentTime, 0.08); } catch (e) {} } }
  const frozen = () => !!actx && performance.now() - lastBuild > 400 && actx.currentTime < 0.05;
  function wakeSession() {
    if (!on) return;
    try {
      if (!wake) {
        const n = 2205, v = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
        w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
        wake = new Audio(URL.createObjectURL(new Blob([v], { type: 'audio/wav' }))); wake.setAttribute('playsinline', '');
      }
      wake.currentTime = 0; const r = wake.play(); if (r && r.catch) r.catch(() => {}); note('w');
    } catch (e) {}
  }
  /* called by every gesture (fromTap) and when the page comes back (not a gesture: it can only try resume()) */
  function start(fromTap = true) {
    if (!on) return;
    if (fromTap && actx && !stale && frozen()) { stale = true; note('z'); }
    if (fromTap && actx && (stale || frozen())) wakeSession();
    if (!actx) { build(); builds++; lastBuild = performance.now(); note('b'); return; }
    if (fromTap && stale && performance.now() - lastBuild >= 1000) {
      stale = false; const old = actx; quiet(); actx = null; build(); builds++; lastBuild = performance.now(); note('S');
      setTimeout(() => { try { old.close(); } catch (e) {} }, 200); return;
    }
    if (actx.state === 'running') return;
    if (!fromTap || performance.now() - lastBuild < 1000) { try { const r = actx.resume(); if (r && r.catch) r.catch(() => {}); } catch (e) {} note('r'); return; }
    const old = actx; quiet();
    actx = null; build(); setTimeout(() => { try { old.close(); } catch (e) {} }, 200); builds++; lastBuild = performance.now(); note('B');
  }
  /* while paused only the pause card's buttons wake the sound (Gloam build 82: other taps and coming back leave it alone) */
  const held = () => typeof document !== 'undefined' && document.body.classList.contains('paused');
  if (typeof document !== 'undefined') {
    const back = () => { if (document.hidden) { stale = true; quiet(); } else if (actx && !held()) start(false); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', () => { stale = true; back(); });
    window.addEventListener('pagehide', () => { stale = true; quiet(); });
    window.addEventListener('focus', back);
    for (const ev of ['touchend', 'pointerup', 'click']) {
      document.addEventListener(ev, (e) => { if (held() && !(e.target.closest && e.target.closest('#pause button'))) return; start(true); }, true);
    }
  }
  function setOn(v) {
    on = !!v;
    try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'ambient'; } catch (_) {}
    if (!on) {
      quiet();
      if (actx && actx.state === 'running') { try { actx.suspend(); } catch (_) {} }
      if (wake) { try { wake.pause(); wake.currentTime = 0; } catch (_) {} }
    } else if (!actx) start(true);
    else { if (actx.state === 'suspended') { try { actx.resume(); } catch (_) {} } unquiet(); }
  }
  /* what the sound is doing (shown in Settings until build 6; now only in __game.sound for the tools, and to put back if the sound fails again): state, clock, builds and the last events
     (b built, S rebuilt after leaving, B rebuilt not running, r resume, z frozen clock, w session woken) */
  /* the pause (ported from Gloam's audio.js, build 76): leaving pauses the game and silences the sound; the play button
     wakes the session, unlocks the context with a silent buffer, brings the master back, and checks the clock 0.6 s later */
  function pause() { stale = true; quiet(); note('P'); }
  function unlock() {
    if (!on) return;
    wakeSession();
    if (!actx) return;
    try { const b = actx.createBuffer(1, 1, 22050), n = actx.createBufferSource(); n.buffer = b; n.connect(actx.destination); n.start(0); const r = actx.resume(); if (r && r.catch) r.catch(() => {}); } catch (e) {}
    note('k');
  }
  function check() { if (on && actx && frozen()) { stale = true; start(true); } }
  const info = () => (!on ? 'off' : actx ? `${actx.state} t${actx.currentTime.toFixed(1)} #${builds}${log}` : 'not started');

  const ready = () => on && actx && actx.state === 'running';
  function deny() {
    if (!ready()) return; const t = actx.currentTime;
    [[196, 0], [147, 0.085]].forEach(([f, dt]) => {
      const o = actx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t + dt); o.frequency.exponentialRampToValueAtTime(f * 0.9, t + dt + 0.07);
      const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t + dt); g.gain.exponentialRampToValueAtTime(0.16, t + dt + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.075);
      o.connect(lp); lp.connect(g); g.connect(master); o.start(t + dt); o.stop(t + dt + 0.09);
    });
  }
  /* one soft note: frequency f (to f2 if given), at dt seconds from now, lasting len, peak gain vol */
  function tone(f, dt, len, vol, type = 'sine', f2 = null, lpf = 2400) {
    const t = actx.currentTime + dt;
    const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len * 0.8);
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lpf;
    const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(lp); lp.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.02);
  }
  function possess() { if (!ready()) return; tone(392, 0, 0.16, 0.07, 'sine', 523); tone(587, 0.09, 0.22, 0.06, 'sine'); }
  function pushOut() { if (!ready()) return; tone(660, 0, 0.18, 0.08, 'triangle', 330, 1400); }
  function gate(open) {
    if (!ready()) return;
    const [a, b] = open ? [880, 1319] : [1319, 880];
    tone(a, 0, 0.35, 0.045, 'sine'); tone(b, 0.08, 0.45, 0.045, 'sine');
  }
  function win() {
    if (!ready()) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.6, 0.06, 'sine'));
  }
  return { start, pause, unlock, unquiet, check, deny, possess, pushOut, gate, win, setOn, info };
}
