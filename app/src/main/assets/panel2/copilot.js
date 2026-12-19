'use strict';
/* Copiloto de segurança do MINI VISION. Só avisa: não existe caminho daqui para um comando do carro.
   Junta chuva (limpador + previsão), tipo de via, velocidade, limite, curva à frente, faróis, bateria e tempo ao volante.
   Três níveis: 1 = som leve + texto; 2 = som de atenção + texto; 3 = alerta + texto + voz. */
window.MVCopilot = (function () {
  var on = true, voice = 'serio', wx = null, wxAt = 0, wxPos = null, last = {}, driveSince = 0, show = null, say = null, sound = null;
  try { on = localStorage.getItem('mvCopilot') !== '0'; voice = localStorage.getItem('mvVoice') || 'serio'; } catch (e) {}
  var busyUntil = 0, busyLevel = 0;
  var MIN = 60000, FAST = { motorway: 1, trunk: 1, primary: 1 };

  function fire(id, level, text, gapMin) {
    var now = Date.now(); if (last[id] && now - last[id] < gapMin * MIN) return false;
    if (now < busyUntil && level <= busyLevel) return false;   // um aviso por vez: o seguinte espera, só um mais grave passa na frente
    last[id] = now; busyUntil = now + 8000; busyLevel = level;
    if (sound) sound(level >= 3 ? 'alert' : level === 2 ? 'warn' : 'info');
    if (show) show(text, level);
    if (say && voice !== 'nunca' && (level >= 3 || voice === 'todos')) say(text);
    return true;
  }
  // previsão da região (Open-Meteo): intensidade da chuva agora e na próxima hora, rajadas de vento, visibilidade
  function weather(lat, lon) {
    if (window._demoWx) { wx = window._demoWx; return; }
    var now = Date.now(); if (lat == null || now - wxAt < 15 * MIN) return; wxAt = now; wxPos = [lat, lon];
    var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(3) + '&longitude=' + lon.toFixed(3) +
      '&current=precipitation,wind_gusts_10m,is_day&hourly=precipitation,visibility&forecast_hours=2&timezone=auto';
    fetch(u).then(function (r) { return r.json(); }).then(function (j) {
      var c = j.current || {}, h = j.hourly || {};
      wx = { mm: num(c.precipitation), gust: num(c.wind_gusts_10m), day: c.is_day == null ? null : c.is_day === 1,
        next: Math.max.apply(null, (h.precipitation || [0]).map(num)), vis: Math.min.apply(null, (h.visibility || [99999]).map(function (v) { return v == null ? 99999 : v; })) };
    }).catch(function () { wxAt = now - 13 * MIN; });   // falhou: tenta de novo em 2 minutos
  }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  function night() { if (wx && wx.day != null) return !wx.day; var h = new Date().getHours(); return h < 6 || h >= 18; }

  // chamado a cada leitura do carro. c = { drive, speed, limit, road, rain, wiper, lights, soc, charging, curve, chargerKm }
  function tick(c) {
    if (!on) return;
    if (!c.drive) { driveSince = 0; return; }
    if (!driveSince) driveSince = Date.now();
    var fast = !!FAST[c.road] || (c.limit || 0) >= 70, heavy = (wx && wx.mm >= 7.5) || c.wiper >= 2, sp = c.speed || 0;

    if (c.rain && fast && sp >= 70) fire('rainFast', 3, (heavy ? 'Chuva forte' : 'Chuva') + ' em via rápida. Reduza e aumente a distância.', 10);
    else if (c.rain && heavy && sp >= 40) fire('rainHeavy', 2, 'Chuva forte. Reduza a velocidade.', 10);
    else if (c.rain) fire('rain', 1, 'Pista molhada: aumente a distância.', 15);
    if (!c.rain && wx && wx.next >= 2.5) fire('rainNext', 1, 'Chuva prevista na região na próxima hora.', 45);

    if (c.curve >= 55 && c.rain && sp >= 50) fire('curveWet', 2, 'Curva à frente com pista molhada.', 1);
    else if (c.curve >= 70 && sp >= 70) fire('curve', 2, 'Curva fechada à frente.', 1);

    if (c.limit && sp > c.limit + 3) fire('limit', sp > c.limit + 20 ? 3 : 2, 'Acima do limite de ' + c.limit + ' km/h.', 2);
    if ((night() || c.rain) && c.lights === false && sp > 10) fire('lights', 2, 'Acenda os faróis.', 5);
    if (wx && wx.vis < 1000) fire('fog', 1, 'Neblina na região: faróis baixos e mais distância.', 30);
    if (wx && wx.gust >= 60 && fast) fire('wind', 1, 'Vento forte na região. Segure firme o volante.', 30);

    if (c.soc != null && !c.charging) [25, 15, 10].forEach(function (lv) {
      if (c.soc <= lv && (last['socLv'] == null || last['socLv'] > lv)) { last['socLv'] = lv;
        var near = c.chargerKm != null ? ' Eletroposto mais próximo a ' + (c.chargerKm < 10 ? c.chargerKm.toFixed(1).replace('.', ',') : Math.round(c.chargerKm)) + ' km.' : '';
        fire('soc' + lv, lv <= 10 ? 3 : 2, 'Bateria em ' + c.soc + '%.' + near, 0); } });
    if (c.soc != null && c.soc > 27) last['socLv'] = null;

    if (Date.now() - driveSince > 120 * MIN) { if (fire('rest', 1, 'Duas horas ao volante. Que tal uma pausa?', 60)) driveSince = Date.now() - 60 * MIN; }
  }
  return { tick: tick, weather: weather, fire: fire,
    hook: function (h) { show = h.show; say = h.say; sound = h.sound; },
    wx: function () { return wx; }, isOn: function () { return on; }, voice: function () { return voice; },
    set: function (v) { on = !!v; try { localStorage.setItem('mvCopilot', on ? '1' : '0'); } catch (e) {} },
    setVoice: function (v) { voice = v; try { localStorage.setItem('mvVoice', v); } catch (e) {} } };
})();
