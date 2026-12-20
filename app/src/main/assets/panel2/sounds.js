'use strict';
/* Sons do MINI VISION — criados aqui, sintetizados na hora (Web Audio). Nenhum arquivo de áudio, nada copiado.
   Timbre: sino macio (seno + harmônico uma oitava acima), ataque curto, cauda longa e um eco discreto. */
window.MVSound = (function () {
  var ctx = null, out = null, on = true, last = {};
  var quiet = false, LOUD = { alert: 1, near: 1, blind: 1, brake: 1, moto: 1, person: 1, warn: 1 };
  try { quiet = localStorage.getItem('mvQuiet') === '1'; } catch (e) {}
  try { on = localStorage.getItem('mvSound') !== '0'; } catch (e) {}
  function boot() {
    if (ctx) return ctx;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
      var dl = ctx.createDelay(0.5), fb = ctx.createGain(), lp = ctx.createBiquadFilter();   // eco curto e abafado
      dl.delayTime.value = 0.13; fb.gain.value = 0.22; lp.type = 'lowpass'; lp.frequency.value = 2200;
      out.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function bell(f, at, dur, vol, type) {
    var t = ctx.currentTime + at, g = ctx.createGain(), a = ctx.createOscillator(), b = ctx.createOscillator(), gb = ctx.createGain();
    a.type = type || 'sine'; a.frequency.value = f; b.type = 'sine'; b.frequency.value = f * 2.005; gb.gain.value = 0.18;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    a.connect(g); b.connect(gb); gb.connect(g); g.connect(out);
    a.start(t); b.start(t); a.stop(t + dur + 0.05); b.stop(t + dur + 0.05);   // toda nota termina: nada fica tocando
  }
  function glide(f0, f1, at, dur, vol) {
    var t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  var S = {
    drive:  function () { bell(392.0, 0, 0.55, 0.30); bell(587.33, 0.10, 0.75, 0.30); },                 // sobe: pronto para andar
    park:   function () { bell(587.33, 0, 0.5, 0.26); bell(392.0, 0.11, 0.8, 0.26); },                   // desce: estacionado
    charge: function () { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { bell(f, i * 0.085, 0.7, 0.24); }); },
    info:   function () { bell(659.25, 0, 0.45, 0.24); bell(880.0, 0.09, 0.6, 0.22); },                  // aviso leve
    warn:   function () { bell(880.0, 0, 0.22, 0.34, 'triangle'); bell(880.0, 0.19, 0.34, 0.34, 'triangle'); },   // atenção: dois toques
    alert:  function () { [0, 0.42].forEach(function (d) { bell(987.77, d, 0.2, 0.40, 'triangle'); bell(739.99, d + 0.15, 0.3, 0.40, 'triangle'); }); },
    // avisos da detecção: cada situação tem o seu som, para reconhecer sem olhar a tela
    moto:   function () { glide(520, 980, 0, 0.22, 0.30); bell(1174.66, 0.20, 0.30, 0.30, 'triangle'); },          // sobe rápido: algo passando ao lado
    blind:  function () { [0, 0.2].forEach(function (d) { bell(1318.5, d, 0.12, 0.44, 'triangle'); bell(932.33, d + 0.07, 0.16, 0.40, 'triangle'); }); },   // dois toques dissonantes e curtos: não mude de faixa
    near:   function () { [0, 0.16, 0.32].forEach(function (d) { bell(1046.5, d, 0.13, 0.42, 'triangle'); }); },    // três toques secos: muito perto
    brake:  function () { bell(783.99, 0, 0.2, 0.32, 'triangle'); bell(587.33, 0.14, 0.4, 0.32, 'triangle'); },     // desce: quem vai à frente freou
    person: function () { bell(698.46, 0, 0.32, 0.30); bell(698.46, 0.22, 0.5, 0.30); },                            // dois toques macios: gente por perto
    green:  function () { bell(659.25, 0, 0.3, 0.22); bell(987.77, 0.10, 0.6, 0.22); },                             // sobe leve: sinal abriu
    listen: function () { glide(720, 1180, 0, 0.16, 0.22); },
    reply:  function () { bell(783.99, 0, 0.4, 0.18); },
    tap:    function () { bell(1318.5, 0, 0.08, 0.10); }
  };
  function play(name, gapMs) {
    if (!on || !S[name] || !boot()) return;
    var now = Date.now(); if (gapMs && last[name] && now - last[name] < gapMs) return; last[name] = now;
    // modo silencioso: os avisos leves tocam baixinho; os graves seguem no volume normal
    try { if (ctx.state === 'suspended') ctx.resume(); out.gain.value = (quiet && !LOUD[name]) ? 0.1 : 0.5; S[name](); } catch (e) {}
  }
  document.addEventListener('pointerdown', function () { if (on && boot() && ctx.state === 'suspended') ctx.resume(); }, { passive: true });
  return { play: play, isOn: function () { return on; }, quiet: function () { return quiet; }, setQuiet: function (v) { quiet = !!v; try { localStorage.setItem('mvQuiet', v ? '1' : '0'); } catch (e) {} },
    set: function (v) { on = !!v; try { localStorage.setItem('mvSound', on ? '1' : '0'); } catch (e) {} } };
})();
