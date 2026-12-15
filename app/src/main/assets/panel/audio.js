'use strict';
/* Sons do MINI VISION — sintetizados na hora (Web Audio), originais, nada copiado.
   Clima limpo estilo Tesla: toques suaves, não estridentes. */

window.Snd = (function(){
  var ctx = null, master = null, enabled = true;

  function ensure(){
    if (ctx) return ctx;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.6;
      master.connect(ctx.destination);
    } catch(e){ ctx = null; }
    return ctx;
  }

  // alguns navegadores só liberam o som após um toque
  function resume(){ if (ctx && ctx.state === 'suspended') ctx.resume(); }

  // uma nota simples
  function note(freq, start, dur, type, peak){
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    var t = ctx.currentTime + start;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak || 0.25, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function play(seq){
    if (!enabled || !ensure()) return;
    resume();
    seq();
  }

  return {
    setEnabled: function(v){ enabled = v; },
    resume: function(){ ensure(); resume(); },

    tick: function(){ play(function(){ note(1500, 0, 0.04, 'square', 0.08); }); },
    lock: function(){ play(function(){ note(880, 0, 0.09, 'sine', 0.2); note(1320, 0.08, 0.12, 'sine', 0.18); }); },
    charge: function(){ play(function(){ note(523, 0, 0.16, 'sine', 0.26); note(784, 0.14, 0.26, 'sine', 0.24); }); },
    info: function(){ play(function(){ note(660, 0, 0.14, 'sine', 0.22); note(988, 0.12, 0.2, 'sine', 0.2); }); },
    warn: function(){ play(function(){ note(620, 0, 0.14, 'triangle', 0.26); note(620, 0.18, 0.14, 'triangle', 0.26); }); },
    bad: function(){ play(function(){
      note(880, 0, 0.12, 'square', 0.22); note(500, 0.14, 0.12, 'square', 0.22); note(880, 0.28, 0.14, 'square', 0.22);
    }); },
    // bipe de aproximação: rate 0 (longe) .. 1 (perto)
    proximity: function(level){ play(function(){
      note(760, 0, level >= 0.98 ? 0.4 : 0.06, 'square', 0.14);
    }); }
  };
})();
