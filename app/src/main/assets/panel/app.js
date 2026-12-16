'use strict';

function pad(n){ return n < 10 ? '0' + n : '' + n; }
function tick(){
  var d = new Date();
  document.getElementById('time').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
  var h = d.getHours(), g = 'Boa noite';
  if (h >= 5 && h < 12) g = 'Bom dia';
  else if (h >= 12 && h < 18) g = 'Boa tarde';
  document.getElementById('greet').textContent = g + ', Evan';
}
tick(); setInterval(tick, 10000);

// mapa sempre visível (layout Tesla): inicializa já ao abrir, não só ao andar
setTimeout(function(){ if (window.mapShow) window.mapShow(); }, 1500);

// tocar no logo busca atualização
(function(){
  var brand = document.querySelector('.brand');
  if (brand) brand.addEventListener('click', function(){
    if (window.MiniVision && MiniVision.checkUpdate){ MiniVision.checkUpdate(); window.alertBanner && window.alertBanner('Procurando atualização…', 'info'); }
  });
})();

// ---- modo descanso (tela calma quando fica parado, estilo Tesla) ----
var lastActivity = Date.now();
var resting = false;
var REST_DELAY = 60000; // 1 min parado sem toque
function noteActivity(){ lastActivity = Date.now(); if (resting) exitRest(); }
document.addEventListener('touchstart', noteActivity, { passive: true });
document.addEventListener('click', noteActivity, true);
function restAllowed(){
  try { return !window.MiniVision || window.MiniVision.getBool('restMode', true); } catch(e){ return true; }
}
function anyOverlayOpen(){
  return document.getElementById('launcher').classList.contains('on')
      || document.getElementById('voice').classList.contains('on')
      || document.getElementById('energy').classList.contains('on')
      || document.getElementById('plan').classList.contains('on')
      || document.getElementById('status').classList.contains('on')
      || document.getElementById('autos').classList.contains('on');
}
function updateRestInfo(){
  var d = new Date();
  document.getElementById('restTime').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
  var dias = ['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
  var meses = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  document.getElementById('restDate').textContent = dias[d.getDay()] + ', ' + d.getDate() + ' de ' + meses[d.getMonth()];
  var w = (document.getElementById('weather').textContent || '').trim();
  document.getElementById('restWeather').textContent = w || '—';
  document.getElementById('restBatt').textContent = (typeof last !== 'undefined' && last && last.soc != null) ? ('🔋 ' + last.soc + '%') : '—';
}
function enterRest(){
  if (resting) return;
  resting = true;
  updateRestInfo();
  document.getElementById('restmode').classList.add('on');
  if (window.Car3D && Car3D.setPaused) Car3D.setPaused(true);
  clearInterval(window._restTick);
  window._restTick = setInterval(updateRestInfo, 20000);
}
function exitRest(){
  if (!resting) return;
  resting = false;
  document.getElementById('restmode').classList.remove('on');
  clearInterval(window._restTick);
  refresh3dPaused();
}
setInterval(function(){
  if (resting){
    if (typeof last !== 'undefined' && last && ((last.speed || 0) > 0 || document.body.getAttribute('data-mode') === 'drive')) exitRest();
    return;
  }
  if (!restAllowed() || anyOverlayOpen()){ lastActivity = Date.now(); return; }
  var parkedStill = typeof last !== 'undefined' && last && (last.speed || 0) === 0 && !last.plugged
      && document.body.getAttribute('data-mode') === 'park';
  if (parkedStill && (Date.now() - lastActivity) > REST_DELAY) enterRest();
}, 5000);

document.getElementById('btnDiag').addEventListener('click', function(){
  if (window.MiniVision && window.MiniVision.openDiagnostic) window.MiniVision.openDiagnostic();
});
document.getElementById('btnSettings').addEventListener('click', function(){
  if (window.MiniVision && window.MiniVision.openSettings) window.MiniVision.openSettings();
});

// viagem
document.getElementById('btnTrip').addEventListener('click', function(){
  tripRender(); document.getElementById('tripcard').classList.add('on');
});
document.getElementById('tClose').addEventListener('click', function(){
  document.getElementById('tripcard').classList.remove('on');
});
document.getElementById('tReset').addEventListener('click', tripReset);

// comando de voz
document.getElementById('btnVoice').addEventListener('click', function(){
  document.getElementById('voicetxt').textContent = 'Ouvindo…';
  document.getElementById('voice').classList.add('on');
  refresh3dPaused();
  if (MV().startVoice) MV().startVoice();
});
function voiceDone(){ document.getElementById('voice').classList.remove('on'); refresh3dPaused(); }
function vspeak(t){ if (MV().speak) MV().speak(t); }

window.onVoiceResult = function(text){
  voiceDone();
  var t = (text || '').toLowerCase().trim();
  if (t === '__perm__'){ window.alertBanner('Permita o microfone e tente de novo', 'warn'); return; }
  if (t === '__unavailable__'){ window.alertBanner('Comando de voz indisponível nesta central', 'warn'); return; }
  if (t === '__none__' || t === ''){ window.alertBanner('Não entendi', 'warn'); return; }
  var has = function(){ for (var i=0;i<arguments.length;i++){ if (t.indexOf(arguments[i])>=0) return true; } return false; };

  if (has('próxima','proxima','pular','avança','avanca')){ if (MV().mediaNext) MV().mediaNext(); return; }
  if (has('anterior','volta a música','voltar música')){ if (MV().mediaPrev) MV().mediaPrev(); return; }
  if (has('pausar','pausa','parar música','para a música')){ if (MV().mediaToggle) MV().mediaToggle(); return; }
  if (has('mapa','maps','navegar')){ if (MV().openApp) MV().openApp('com.google.android.apps.maps'); vspeak('Abrindo o mapa'); return; }
  if (has('música','musica','spotify','tocar')){ if (MV().openApp) MV().openApp('com.spotify.music'); vspeak('Abrindo o Spotify'); return; }
  if (has('whatsapp','zap')){ if (MV().openApp) MV().openApp('com.whatsapp'); return; }
  if (has('youtube')){
    if (document.body.getAttribute('data-mode') === 'drive'){ vspeak('YouTube só com o carro parado'); return; }
    if (MV().openApp) MV().openApp('com.google.android.youtube'); return;
  }
  if (has('ligar','telefone','liga para','chamar')){ if (MV().dial) MV().dial(); return; }
  if (has('diagnóstico','diagnostico')){ if (MV().openDiagnostic) MV().openDiagnostic(); return; }
  if (has('bateria','carga')){
    var soc = last.soc != null ? last.soc : null;
    vspeak(soc != null ? ('Bateria em ' + soc + ' por cento' + (last.rangeKm?(', ' + last.rangeKm + ' quilômetros de autonomia'):'')) : 'Sem leitura da bateria');
    window.alertBanner((soc!=null?('Bateria ' + soc + '%'):'Bateria —'), 'info'); return;
  }
  if (has('autonomia','quantos km','quilômetros')){
    vspeak(last.rangeKm != null ? ('Autonomia de ' + last.rangeKm + ' quilômetros') : 'Sem leitura de autonomia'); return;
  }
  if (has('pneu')){
    var ok = !(last.tyre && last.tyre !== 0);
    vspeak(ok ? 'Pneus ok' : 'Atenção nos pneus'); return;
  }
  window.alertBanner('Não entendi: ' + t, 'warn');
};

// pausa o 3D enquanto um overlay cobre a tela -> processador livre pro toque
function refresh3dPaused(){
  var over = document.getElementById('launcher').classList.contains('on')
          || document.getElementById('voice').classList.contains('on')
          || document.getElementById('energy').classList.contains('on')
          || document.getElementById('plan').classList.contains('on')
          || document.getElementById('status').classList.contains('on')
          || document.getElementById('autos').classList.contains('on')
          || document.body.getAttribute('data-mode') === 'drive';   // 3D some ao andar
  if (window.Car3D && Car3D.setPaused) Car3D.setPaused(over);
}

// lançador de apps
document.getElementById('btnApps').addEventListener('click', function(){
  document.getElementById('launcher').classList.add('on');
  refresh3dPaused();
});
document.getElementById('lclose').addEventListener('click', function(){
  document.getElementById('launcher').classList.remove('on');
  refresh3dPaused();
});
Array.prototype.forEach.call(document.querySelectorAll('.lapp'), function(btn){
  btn.addEventListener('click', function(){
    // vídeo/entretenimento só com o carro parado (igual à Tesla)
    if (btn.getAttribute('data-park-only') && document.body.getAttribute('data-mode') === 'drive'){
      window.alertBanner && window.alertBanner('Vídeo só com o carro parado', 'warn');
      vspeak('Isso só com o carro parado'); return;
    }
    document.getElementById('launcher').classList.remove('on');
    refresh3dPaused();
    if (!window.MiniVision) return;
    if (btn.getAttribute('data-dial')){ if (MV().dial) MV().dial(); return; }
    var pkg = btn.getAttribute('data-pkg');
    if (pkg && MV().openApp){
      var okApp = MV().openApp(pkg);
      if (okApp === false) window.alertBanner && window.alertBanner('App não instalado', 'warn');
    }
  });
});
// marca visualmente os apps travados conforme o modo
function applyParkGating(mode){
  Array.prototype.forEach.call(document.querySelectorAll('.lapp[data-park-only]'), function(btn){
    btn.classList.toggle('locked', mode === 'drive');
  });
}

// ---- Música (Spotify e outros) ----
function MV(){ return window.MiniVision || {}; }
document.getElementById('mPrev').addEventListener('click', function(){ if (MV().mediaPrev) MV().mediaPrev(); });
document.getElementById('mNext').addEventListener('click', function(){ if (MV().mediaNext) MV().mediaNext(); });
document.getElementById('mPlay').addEventListener('click', function(){ if (MV().mediaToggle) MV().mediaToggle(); });
document.getElementById('mArt').addEventListener('click', function(){ if (MV().openSpotify) MV().openSpotify(); });
document.getElementById('mTitle').addEventListener('click', function(){ if (MV().openSpotify) MV().openSpotify(); });
document.getElementById('mediaEnable').addEventListener('click', function(){ if (MV().openNotifAccess) MV().openNotifAccess(); });

window.updateMedia = function(m){
  var card = document.getElementById('media');
  var enable = document.getElementById('mediaEnable');
  if (m && m.have){
    enable.className = 'mediaEnable';
    document.getElementById('mTitle').textContent = m.title || 'Tocando';
    document.getElementById('mArtist').textContent = m.artist || '';
    if (m.art){ document.getElementById('mArt').src = m.art; }
    document.getElementById('mPlay').textContent = m.playing ? '⏸' : '▶';
    card.className = 'media show';
  } else {
    card.className = 'media';
    // sem permissão de notificação ainda: oferece ativar
    enable.className = 'mediaEnable' + (m && m.perm === false ? ' show' : '');
  }
};

// Banner de aviso chamado pelo copiloto (Java)
var bannerTimer = null;
window.alertBanner = function(text, level){
  var b = document.getElementById('banner');
  document.getElementById('bannerText').textContent = text;
  b.className = 'banner show ' + (level || 'warn');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(function(){ b.className = 'banner ' + (level || 'warn'); }, 5000);
  if (window.Snd){
    if (level === 'bad') window.Snd.bad();
    else if (level === 'info') window.Snd.info();
    else window.Snd.warn();
  }
};

// inicia o carro 3D (qualidade: 0 fiel, 1 leve, 2 simples/2D)
var carQuality = 0;
try { carQuality = window.MiniVision ? window.MiniVision.getInt('carModel', 0) : 0; } catch(e){ carQuality = 0; }
var has3d = false;
try { has3d = window.Car3D && window.Car3D.init(document.getElementById('car3d'), carQuality); } catch(e){ has3d = false; }
if (has3d){ document.body.classList.add('car3d-on'); }
window.addEventListener('resize', function(){ if (has3d) window.Car3D.resize(); });

// som: lê a preferência e libera o áudio no primeiro toque
var sfxOn = true;
try { sfxOn = !window.MiniVision || window.MiniVision.getBool('sfx', true); } catch(e){ sfxOn = true; }
if (window.Snd) window.Snd.setEnabled(sfxOn);
// carregadores: 0 = quando bateria baixa (padrão), 1 = sempre, 2 = nunca
var chargerMode = 0, chargerLowSoc = 25, armedCharger = false, chgLastLevel = 0;
try { if (window.MiniVision){ chargerMode = window.MiniVision.getInt('chargerMode', 0); chargerLowSoc = window.MiniVision.getInt('chargerLowSoc', 25); } } catch(e){}
document.addEventListener('click', function(){ if (window.Snd) window.Snd.resume(); }, { once:true });
document.addEventListener('touchstart', function(){ if (window.Snd) window.Snd.resume(); }, { once:true });

// ---- Clima (Open-Meteo, grátis, sem chave) ----
function wmoEmoji(c){
  if (c === 0) return '☀️';
  if (c <= 3) return '⛅';
  if (c === 45 || c === 48) return '🌫️';
  if (c >= 51 && c <= 67) return '🌧️';
  if (c >= 71 && c <= 77) return '❄️';
  if (c >= 80 && c <= 82) return '🌦️';
  if (c >= 95) return '⛈️';
  return '';
}
function wmoText(c){
  if (c === 0) return 'Céu limpo';
  if (c === 1) return 'Predominante sol';
  if (c === 2) return 'Parcialmente nublado';
  if (c === 3) return 'Nublado';
  if (c === 45 || c === 48) return 'Neblina';
  if (c >= 51 && c <= 57) return 'Garoa';
  if (c >= 61 && c <= 67) return 'Chuva';
  if (c >= 71 && c <= 77) return 'Neve';
  if (c >= 80 && c <= 82) return 'Pancadas de chuva';
  if (c >= 95) return 'Tempestade';
  return 'Tempo estável';
}
function loadWeather(){
  var g = window._gps || { lat: -26.9906, lon: -48.6349 };   // Balneário Camboriú
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + g.lat + '&longitude=' + g.lon +
    '&current=temperature_2m,weather_code&hourly=precipitation_probability&daily=sunrise,sunset&forecast_hours=3&timezone=auto';
  fetch(url).then(function(r){ return r.json(); }).then(function(j){
    var el = document.getElementById('weather');
    var hhmm = function(iso){ var t = (iso || '').split('T')[1] || ''; return t.slice(0,5); };
    if (j.daily && j.daily.sunrise && j.daily.sunset){
      sunriseH = hourOf(j.daily.sunrise[0]); sunsetH = hourOf(j.daily.sunset[0]);
      applyDaylight();
    }
    if (!j.current) return;
    var emoji = wmoEmoji(j.current.weather_code);
    var rain = 0;
    if (j.hourly && j.hourly.precipitation_probability){
      rain = Math.max.apply(null, j.hourly.precipitation_probability.slice(0, 3).map(function(x){ return x || 0; }));
    }
    el.textContent = emoji + (rain >= 50 ? ' chuva ' + rain + '%' : '');
    weatherRain = rain >= 60 || [51,53,55,61,63,65,80,81,82,95,96,99].indexOf(j.current.weather_code) >= 0;
    // guarda o clima pra tela de boas-vindas
    window._wx = {
      emoji: emoji, cond: wmoText(j.current.weather_code),
      temp: (j.current.temperature_2m != null ? Math.round(j.current.temperature_2m) : null),
      rain: rain,
      sunrise: j.daily && j.daily.sunrise ? hhmm(j.daily.sunrise[0]) : null,
      sunset: j.daily && j.daily.sunset ? hhmm(j.daily.sunset[0]) : null
    };
    if (window._welWx) window._welWx();
  }).catch(function(){});
}
setTimeout(loadWeather, 600);
setInterval(loadWeather, 900000);   // a cada 15 min
var weatherRain = false;

// nascer/pôr do sol reais -> dia/noite da cena
var sunriseH = null, sunsetH = null;
function hourOf(iso){ var t = (iso || '').split('T')[1] || ''; var p = t.split(':'); return p.length >= 2 ? (parseInt(p[0],10) + parseInt(p[1],10)/60) : null; }
function applyDaylight(){
  if (!has3d || sunriseH == null || sunsetH == null) return;
  var d = new Date(); var h = d.getHours() + d.getMinutes()/60;
  var n;
  if (h >= sunriseH + 0.5 && h <= sunsetH - 0.5) n = 0;            // dia pleno
  else if (h <= sunriseH - 0.5 || h >= sunsetH + 0.5) n = 1;       // noite plena
  else if (h < sunriseH + 0.5) n = Math.max(0, Math.min(1, (sunriseH + 0.5 - h)));  // amanhecer
  else n = Math.max(0, Math.min(1, (h - (sunsetH - 0.5))));        // entardecer
  if (window.Car3D && window.Car3D.setNight) window.Car3D.setNight(n);
}
setInterval(applyDaylight, 60000);

// ---- Chuva na tela ----
var rainBuilt = false;
function buildRain(){
  if (rainBuilt) return; rainBuilt = true;
  var r = document.getElementById('rain');
  for (var i = 0; i < 46; i++){
    var d = document.createElement('div'); d.className = 'drop';
    d.style.left = (Math.random() * 100) + '%';
    d.style.animationDuration = (0.5 + Math.random() * 0.5) + 's';
    d.style.animationDelay = (-Math.random() * 2) + 's';
    d.style.opacity = (0.3 + Math.random() * 0.5);
    r.appendChild(d);
  }
}
function setRain(on){
  var r = document.getElementById('rain');
  if (on) buildRain();
  r.className = 'rain' + (on ? ' on' : '');
}

// ---- Partículas de energia ao carregar ----
var sparksBuilt = false;
function buildSparks(){
  if (sparksBuilt) return; sparksBuilt = true;
  var s = document.getElementById('sparks');
  for (var i = 0; i < 9; i++){
    var d = document.createElement('div'); d.className = 'spark';
    d.style.left = (30 + Math.random() * 40) + '%';
    d.style.animationDuration = (1.4 + Math.random() * 1.2) + 's';
    d.style.animationDelay = (-Math.random() * 2) + 's';
    s.appendChild(d);
  }
}
function setSparks(on){
  var s = document.getElementById('sparks');
  if (on) buildSparks();
  s.className = 'sparks' + (on ? ' on' : '');
}

// ---- Computador de viagem (GPS + bateria) ----
var trip = { km: 0, secs: 0, startSoc: null, lat: null, lon: null };
var battKwh = 38;
try { battKwh = window.MiniVision ? (window.MiniVision.getInt('battKwh', 38) || 38) : 38; } catch(e){ battKwh = 38; }
function hav(a1, o1, a2, o2){
  var R = 6371, dLat = (a2-a1)*Math.PI/180, dLon = (o2-o1)*Math.PI/180;
  var x = Math.sin(dLat/2)*Math.sin(dLat/2) + Math.cos(a1*Math.PI/180)*Math.cos(a2*Math.PI/180)*Math.sin(dLon/2)*Math.sin(dLon/2);
  return R*2*Math.atan2(Math.sqrt(x), Math.sqrt(1-x));
}
function tripUpdate(d){
  var sp = d.speed || 0;
  if (sp > 3){
    if (trip.startSoc == null && d.soc != null) trip.startSoc = d.soc;
    trip.secs += 0.7;
    var g = window._gps;
    if (g){
      if (trip.lat != null) trip.km += hav(trip.lat, trip.lon, g.lat, g.lon);
      trip.lat = g.lat; trip.lon = g.lon;
    }
  }
}
function tripReset(){
  trip = { km: 0, secs: 0, startSoc: (last.soc != null ? last.soc : null), lat: null, lon: null };
  energy = { segs: [], baseSoc: null, baseKm: 0 };
  tripRender();
}
function fmtTime(s){
  s = Math.round(s); var h = Math.floor(s/3600), m = Math.floor((s%3600)/60);
  return h > 0 ? (h + 'h ' + m + 'min') : (m + ' min');
}
function tripRender(){
  document.getElementById('tKm').textContent = trip.km.toFixed(1) + ' km';
  document.getElementById('tTime').textContent = fmtTime(trip.secs);
  var avg = trip.secs > 30 ? (trip.km / (trip.secs/3600)) : 0;
  document.getElementById('tAvg').textContent = Math.round(avg) + ' km/h';
  var cons = '--';
  if (trip.startSoc != null && last.soc != null && trip.km > 0.5){
    var usedK = (trip.startSoc - last.soc)/100 * battKwh;
    if (usedK > 0.05) cons = (usedK / trip.km * 100).toFixed(1) + ' kWh/100km';
  }
  document.getElementById('tCons').textContent = cons;
}

// ---- Energia: consumo real por trecho + autonomia estimada ----
var energy = { segs: [], baseSoc: null, baseKm: 0 };
function energyUpdate(d){
  if (d.soc == null || (d.speed || 0) <= 3) return;
  if (energy.baseSoc == null){ energy.baseSoc = d.soc; energy.baseKm = trip.km; return; }
  if (d.soc > energy.baseSoc){ energy.baseSoc = d.soc; energy.baseKm = trip.km; return; } // regen/carga: rebase
  if (d.soc < energy.baseSoc){
    var segKm = trip.km - energy.baseKm;
    if (segKm >= 0.05){
      var whPerKm = ((energy.baseSoc - d.soc) * battKwh * 10) / segKm; // 1% = battKwh*10 Wh
      if (whPerKm > 0 && whPerKm < 1000){
        energy.segs.push(Math.round(whPerKm));
        if (energy.segs.length > 60) energy.segs.shift();
      }
      energy.baseSoc = d.soc; energy.baseKm = trip.km;
    }
  }
}
function energyAvgWhKm(){
  if (trip.startSoc != null && last.soc != null && trip.km > 0.3){
    var usedK = (trip.startSoc - last.soc) / 100 * battKwh;
    if (usedK > 0.03) return usedK * 1000 / trip.km;
  }
  return null;
}
function energyRender(){
  var avg = energyAvgWhKm();
  document.getElementById('eAvg').textContent = avg != null ? Math.round(avg) + ' Wh/km' : '--';
  document.getElementById('eKm').textContent = trip.km.toFixed(1) + ' km';
  var usedK = (trip.startSoc != null && last.soc != null) ? (trip.startSoc - last.soc) / 100 * battKwh : null;
  document.getElementById('eUsed').textContent = (usedK != null && usedK > 0) ? usedK.toFixed(1) + ' kWh' : '--';
  var proj = '--';
  if (avg != null && last.soc != null){
    proj = Math.round((last.soc / 100 * battKwh) * 1000 / avg) + ' km';
  }
  document.getElementById('eProj').textContent = proj;
  drawEnergyGraph(avg);
  document.getElementById('eFoot').textContent = energy.segs.length < 2
    ? 'Rode alguns quilômetros para o gráfico aparecer.'
    : ((last.rangeKm != null && avg != null) ? ('Carro estima ' + last.rangeKm + ' km · pelo seu consumo: ' + proj) : 'Consumo recente por trecho.');
}
function drawEnergyGraph(avg){
  var c = document.getElementById('eGraph'); if (!c) return;
  var ctx = c.getContext('2d'), W = c.width, H = c.height;
  ctx.clearRect(0, 0, W, H);
  var segs = energy.segs;
  if (segs.length < 2) return;
  var max = Math.max.apply(null, segs), min = 0;
  max = Math.max(max, avg || 0) * 1.1 || 1;
  var pad = 24, gw = W - pad * 2, gh = H - pad * 2;
  function x(i){ return pad + gw * (i / (segs.length - 1)); }
  function y(v){ return pad + gh * (1 - (v - min) / (max - min || 1)); }
  if (avg != null){
    ctx.strokeStyle = '#3E8BFF'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pad, y(avg)); ctx.lineTo(W - pad, y(avg)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#3E8BFF'; ctx.font = '16px Inter,sans-serif';
    ctx.fillText('média ' + Math.round(avg) + ' Wh/km', pad + 6, Math.max(y(avg) - 8, 18));
  }
  ctx.beginPath(); ctx.moveTo(x(0), y(segs[0]));
  for (var i = 1; i < segs.length; i++) ctx.lineTo(x(i), y(segs[i]));
  ctx.strokeStyle = '#30D158'; ctx.lineWidth = 3; ctx.stroke();
  ctx.lineTo(x(segs.length - 1), H - pad); ctx.lineTo(x(0), H - pad); ctx.closePath();
  ctx.fillStyle = 'rgba(48,209,88,.12)'; ctx.fill();
}
document.getElementById('btnEnergy').addEventListener('click', function(){
  energyRender();
  document.getElementById('energy').classList.add('on');
  refresh3dPaused();
});
document.getElementById('eClose').addEventListener('click', function(){
  document.getElementById('energy').classList.remove('on');
  refresh3dPaused();
});

// ---- Planejador de destino: bateria estimada na chegada (estilo Tesla) ----
function planGeocode(q){
  var url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=pt-BR&q=' + encodeURIComponent(q);
  return fetch(url, { headers: { 'Accept-Language': 'pt-BR' } }).then(function(r){ return r.json(); });
}
function planRoadKm(from, to){
  var url = 'https://router.project-osrm.org/route/v1/driving/' + from.lon + ',' + from.lat + ';' + to.lon + ',' + to.lat + '?overview=false';
  return fetch(url).then(function(r){ return r.json(); }).then(function(j){
    if (j && j.routes && j.routes[0]) return j.routes[0].distance / 1000;
    throw 0;
  }).catch(function(){ return hav(from.lat, from.lon, to.lat, to.lon) * 1.3; });
}
function planRun(){
  var q = (document.getElementById('planQ').value || '').trim();
  if (!q) return;
  var g = window._gps;
  if (!g){ document.getElementById('pFoot').textContent = 'Ainda sem sinal de GPS — aguarde pegar a posição.'; return; }
  document.getElementById('pFoot').textContent = 'Procurando "' + q + '"...';
  planGeocode(q).then(function(res){
    if (!res || !res.length){ document.getElementById('pFoot').textContent = 'Não achei esse destino. Tente cidade + estado.'; return; }
    var dest = { lat: parseFloat(res[0].lat), lon: parseFloat(res[0].lon), name: res[0].display_name };
    dest.label = dest.name.split(',').slice(0, 2).join(',');
    document.getElementById('pName').textContent = dest.label;
    planRoadKm(g, dest).then(function(km){
      // guarda o destino p/ o banner ao vivo, com fator rota/reta p/ estimar sem rede a cada tick
      var straight = hav(g.lat, g.lon, dest.lat, dest.lon);
      dest.factor = (straight > 0.2 && km > 0) ? Math.max(1, km / straight) : 1.3;
      window._dest = dest;
      updateDestBanner();
      var whPerKm = energyAvgWhKm() || 150; // usa seu consumo real; senão estima estrada
      var usedPct = (km * whPerKm / 1000) / battKwh * 100;
      var arrive = (last.soc != null) ? Math.round(last.soc - usedPct) : null;
      document.getElementById('pDist').textContent = Math.round(km) + ' km';
      document.getElementById('pUse').textContent = Math.round(usedPct) + '% · ' + (km * whPerKm / 1000).toFixed(1) + ' kWh';
      var el = document.getElementById('pArr');
      if (arrive != null){
        el.textContent = arrive + '%';
        el.className = arrive >= 20 ? 'ok' : (arrive >= 10 ? 'warn' : 'bad');
        var foot;
        if (arrive < 10) foot = '⚠️ Não chega com folga — carregue antes ou no caminho. Veja os eletropostos no mapa.';
        else if (arrive < 20) foot = 'Chega justo. Vale planejar uma parada pra carregar.';
        else foot = 'Dá pra chegar tranquilo com a carga atual.';
        document.getElementById('pFoot').textContent = foot;
        document.getElementById('planActions').classList.add('on'); // mostra os botões de ação
      } else {
        el.textContent = '--'; el.className = '';
        document.getElementById('pFoot').textContent = 'Sem leitura de bateria no momento.';
      }
    });
  }).catch(function(){ document.getElementById('pFoot').textContent = 'Falha ao buscar o destino. Verifique a internet do carro.'; });
}
// ---- Painel de Status do veículo (só leitura) ----
function statusRender(){
  var d = last || {};
  function dot(cls){ return '<span class="stdot ' + cls + '"></span>'; }
  function doorRow(label, v){
    var open = v === 0;
    return '<div class="strow"><span>' + dot(open ? 'bad' : 'ok') + label + '</span><span class="stval">' + (v == null ? '--' : (open ? 'aberta' : 'fechada')) + '</span></div>';
  }
  function tyreRow(label, kpa){
    var low = kpa != null && kpa < 200;
    var txt = kpa == null ? '--' : (kpa > 50 ? Math.round(kpa) + ' kPa' : kpa.toFixed(1) + ' bar');
    return '<div class="strow"><span>' + dot(kpa == null ? '' : (low ? 'warn' : 'ok')) + label + '</span><span class="stval">' + txt + '</span></div>';
  }
  var lightsOn = d.dayLight === 1 || d.dayLight === 2;
  var beltOk = d.beltDriver == null || d.beltDriver === 0;
  var html = '';
  html += '<div class="stcard"><h4>Portas</h4>' +
    doorRow('Diant. esq.', d.lockFL) + doorRow('Diant. dir.', d.lockFR) +
    doorRow('Tras. esq.', d.lockRL) + doorRow('Tras. dir.', d.lockRR) + '</div>';
  html += '<div class="stcard"><h4>Luzes & sinais</h4>' +
    '<div class="strow"><span>' + dot(lightsOn ? 'on' : '') + 'Faróis</span><span class="stval">' + (lightsOn ? 'acesos' : 'apagados') + '</span></div>' +
    '<div class="strow"><span>' + dot(turnDir(d.turnLight) ? 'on' : '') + 'Seta</span><span class="stval">' + (turnDir(d.turnLight) < 0 ? 'esquerda' : turnDir(d.turnLight) > 0 ? 'direita' : '--') + '</span></div>' +
    '<div class="strow"><span>' + dot(d.reverse ? 'on' : '') + 'Ré</span><span class="stval">' + (d.reverse ? 'engatada' : '--') + '</span></div>' +
    '<div class="strow"><span>' + dot(d.wiper ? 'on' : '') + 'Limpador</span><span class="stval">' + (d.wiper ? 'ligado' : '--') + '</span></div></div>';
  html += '<div class="stcard"><h4>Segurança</h4>' +
    '<div class="strow"><span>' + dot(beltOk ? 'ok' : 'bad') + 'Cinto motorista</span><span class="stval">' + (d.beltDriver == null ? '--' : (beltOk ? 'afivelado' : 'solto')) + '</span></div></div>';
  html += '<div class="stcard"><h4>Pneus</h4>' +
    tyreRow('Diant. esq.', d.pFL) + tyreRow('Diant. dir.', d.pFR) +
    tyreRow('Tras. esq.', d.pRL) + tyreRow('Tras. dir.', d.pRR) + '</div>';
  html += '<div class="stcard"><h4>Bateria & carga</h4>' +
    '<div class="strow"><span>' + dot(d.soc != null ? 'ok' : '') + 'Bateria</span><span class="stval">' + (d.soc != null ? d.soc + '%' : '--') + '</span></div>' +
    '<div class="strow"><span>Autonomia</span><span class="stval">' + (d.rangeKm != null ? d.rangeKm + ' km' : '--') + '</span></div>' +
    '<div class="strow"><span>' + dot(d.plugged ? 'on' : '') + 'Tomada</span><span class="stval">' + (d.plugged ? 'conectada' : 'desconectada') + '</span></div></div>';
  html += '<div class="stcard"><h4>Climatização</h4>' +
    '<div class="strow"><span>' + dot(d.acOn ? 'on' : '') + 'Ar-condicionado</span><span class="stval">' + (d.acOn == null ? '--' : (d.acOn ? 'ligado' : 'desligado')) + '</span></div>' +
    '<div class="strow"><span>Temp. ajustada</span><span class="stval">' + (d.acSet != null ? d.acSet + '°' : '--') + '</span></div>' +
    '<div class="strow"><span>Ventilação</span><span class="stval">' + (d.fan != null ? ('nível ' + d.fan) : '--') + '</span></div></div>';
  html += '<div class="stcard"><h4>Ambiente</h4>' +
    '<div class="strow"><span>Temp. externa</span><span class="stval">' + (d.outTemp != null ? d.outTemp + '°' : '--') + '</span></div>' +
    '<div class="strow"><span>Marcha</span><span class="stval">' + (last ? gearLetter(d) : '--') + '</span></div></div>';
  document.getElementById('statusGrid').innerHTML = html;
}
function openStatus(){
  statusRender();
  document.getElementById('status').classList.add('on');
  refresh3dPaused();
}
['chipBelt','chipDoors','chipLights','tbTyre'].forEach(function(id){
  var el = document.getElementById(id);
  if (el) el.addEventListener('click', openStatus);
});
document.getElementById('stClose').addEventListener('click', function(){
  document.getElementById('status').classList.remove('on');
  refresh3dPaused();
});

// ---- Automações (esqueleto): motor orientado a dados ----
// ready=true: funciona hoje (só leitura/cenas). ready=false: aguarda liberar comandos de ar.
var AUTOS = [
  { id: 'autoTripReset', name: 'Zerar viagem ao sair', ready: true, def: false,
    desc: 'Ao começar a rodar, zera a viagem pra média e consumo saírem limpos.',
    run: function(d, ctx){
      if (ctx.justStartedDriving && trip.km < 0.2){ tripReset(); }
    } },
  { id: 'autoAcEntry', name: 'Ar ao entrar', ready: false, def: false,
    desc: 'Ao ligar o carro, ligar o ar numa temperatura sua (precisa dos comandos de ar).' },
  { id: 'autoAcByTemp', name: 'Ar automático pela temperatura', ready: false, def: false,
    desc: 'Liga/ajusta o ar conforme a temperatura externa (precisa dos comandos de ar).' },
  { id: 'autoSceneTravel', name: 'Cena Viagem', ready: false, def: false,
    desc: 'Ao definir um destino longo: ventilação + mapa + energia prontos (parte precisa dos comandos de ar).' }
];
function autoEnabled(a){
  if (!a.ready) return false;
  try { if (window.MiniVision && MV().getBool) return MV().getBool('auto_' + a.id, a.def); } catch(e){}
  return a.def;
}
function autoRender(){
  var html = '';
  AUTOS.forEach(function(a){
    var on = autoEnabled(a);
    var tag = a.ready ? '<span class="autotag ready">Ativa</span>' : '<span class="autotag soon">Em breve</span>';
    html += '<div class="autorow">' +
      '<div class="autoinfo"><div class="autoname">' + a.name + ' ' + tag + '</div>' +
      '<div class="autodesc">' + a.desc + '</div></div>' +
      '<div class="autosw ' + (on ? 'on ' : '') + (a.ready ? '' : 'locked') + '" data-auto="' + a.id + '"></div></div>';
  });
  var box = document.getElementById('autoList');
  box.innerHTML = html;
  Array.prototype.forEach.call(box.querySelectorAll('.autosw'), function(sw){
    sw.addEventListener('click', function(){
      var id = sw.getAttribute('data-auto');
      var a = AUTOS.filter(function(x){ return x.id === id; })[0];
      if (!a || !a.ready) return; // travadas não ligam até liberar comandos
      var v = !sw.classList.contains('on');
      sw.classList.toggle('on', v);
      try { if (window.MiniVision && MV().setBool) MV().setBool('auto_' + id, v); } catch(e){}
    });
  });
}
// motor avaliado a cada leitura do carro
var _autoWasDriving = false;
function runAutomations(d){
  var driving = document.body.getAttribute('data-mode') === 'drive';
  var ctx = { justStartedDriving: driving && !_autoWasDriving };
  _autoWasDriving = driving;
  AUTOS.forEach(function(a){
    if (a.run && autoEnabled(a)){
      try { a.run(d, ctx); } catch(e){}
    }
  });
}
document.getElementById('btnAutos').addEventListener('click', function(){
  autoRender();
  document.getElementById('autos').classList.add('on');
  refresh3dPaused();
});
document.getElementById('auClose').addEventListener('click', function(){
  document.getElementById('autos').classList.remove('on');
  refresh3dPaused();
});

// ---- Tela cheia de carregamento (estilo Tesla) ----
function chargingRender(d){
  if (d.soc != null){
    document.getElementById('chgPct').textContent = d.soc;
    document.getElementById('chgFill').style.width = Math.max(0, Math.min(100, d.soc)) + '%';
  }
  var main = [];
  main.push(d.chargePower ? ('⚡ ' + d.chargePower + ' kW') : '⚡ carregando');
  if (d.chargeRestMin != null){
    var hh = Math.floor(d.chargeRestMin / 60), mm = d.chargeRestMin % 60;
    main.push('faltam ' + (hh > 0 ? hh + 'h ' : '') + mm + ' min');
  }
  document.getElementById('chgMain').textContent = main.join('  ·  ');
  var sub = [];
  if (window._plugStartSoc != null && d.soc != null && d.soc - window._plugStartSoc > 0)
    sub.push('+' + (d.soc - window._plugStartSoc) + '% desde que conectou');
  if (window._plugStartRange != null && d.rangeKm != null && d.rangeKm - window._plugStartRange > 0)
    sub.push('+' + (d.rangeKm - window._plugStartRange) + ' km');
  if (d.rangeKm != null) sub.push('autonomia ' + d.rangeKm + ' km');
  document.getElementById('chgSub').textContent = sub.join('  ·  ');
}
function showCharging(d){
  if (document.getElementById('charging').classList.contains('on')){ chargingRender(d); return; }
  chargingRender(d);
  document.getElementById('charging').classList.add('on');
  if (window.Car3D && Car3D.setPaused) Car3D.setPaused(true);
}
function hideCharging(){
  document.getElementById('charging').classList.remove('on');
  refresh3dPaused();
}
document.getElementById('chgClose').addEventListener('click', function(){
  window._chargeDismissed = true;
  hideCharging();
});

function updateDestBanner(){
  var b = document.getElementById('destBanner');
  var dest = window._dest, g = window._gps;
  if (!dest || !g){ b.classList.remove('on'); return; }
  var km = hav(g.lat, g.lon, dest.lat, dest.lon) * (dest.factor || 1.3);
  if (km < 0.4){ // chegou
    document.getElementById('dbName').textContent = 'Chegou';
    document.getElementById('dbDist').textContent = dest.label || '';
    document.getElementById('dbArr').textContent = '';
    b.classList.add('on');
    return;
  }
  document.getElementById('dbName').textContent = dest.label || 'Destino';
  document.getElementById('dbDist').textContent = Math.round(km) + ' km';
  var arrEl = document.getElementById('dbArr');
  var whPerKm = energyAvgWhKm() || 150;
  if (last && last.soc != null){
    var arrive = Math.round(last.soc - (km * whPerKm / 1000) / battKwh * 100);
    arrEl.textContent = 'chega ' + arrive + '%';
    arrEl.className = 'dbArr ' + (arrive >= 20 ? '' : (arrive >= 10 ? 'warn' : 'bad'));
  } else arrEl.textContent = '';
  b.classList.add('on');
}
document.getElementById('dbClose').addEventListener('click', function(){
  window._dest = null;
  document.getElementById('destBanner').classList.remove('on');
});
document.getElementById('pNav').addEventListener('click', function(){
  var d = window._dest;
  if (d && MV().navigateTo){ MV().navigateTo(d.lat, d.lon, d.label || d.name || 'Destino'); }
});
var pStartBtn = document.getElementById('pStart');
if (pStartBtn) pStartBtn.addEventListener('click', function(){
  var d = window._dest;
  if (!d){ document.getElementById('pFoot').textContent = 'Busque um destino primeiro.'; return; }
  document.getElementById('plan').classList.remove('on');
  document.getElementById('destBanner').classList.remove('on'); // o card de navegação assume
  refresh3dPaused();
  if (window.MVNav) MVNav.start(d);
});
document.getElementById('pTrack').addEventListener('click', function(){
  // mantém o destino ativo (banner ao vivo) e fecha a tela
  document.getElementById('plan').classList.remove('on');
  updateDestBanner();
  refresh3dPaused();
  vspeak('Destino marcado. Vou te mostrar quanto chega durante o caminho.');
});
function openPlan(prefill){
  if (!window._dest) document.getElementById('planActions').classList.remove('on');
  if (prefill != null) document.getElementById('planQ').value = prefill;
  document.getElementById('plan').classList.add('on');
  refresh3dPaused();
}
document.getElementById('btnPlan').addEventListener('click', function(){ openPlan(); });
// barra de busca do mapa + atalhos
var mapSearchEl = document.getElementById('mapSearch');
if (mapSearchEl) mapSearchEl.addEventListener('click', function(){ openPlan(); });
Array.prototype.forEach.call(document.querySelectorAll('.mchip'), function(ch){
  ch.addEventListener('click', function(){
    var d = ch.getAttribute('data-dest');
    openPlan(d === 'casa' ? '' : (d === 'trabalho' ? 'trabalho' : 'shopping'));
  });
});
// botões da barra: mapa (Google Maps) e telefone
var btnNav = document.getElementById('btnNav');
if (btnNav) btnNav.addEventListener('click', function(){ if (MV().openApp) MV().openApp('com.google.android.apps.maps'); });
var btnPhone = document.getElementById('btnPhone');
if (btnPhone) btnPhone.addEventListener('click', function(){ if (MV().dial) MV().dial(); });
document.getElementById('pClose').addEventListener('click', function(){
  document.getElementById('plan').classList.remove('on');
  refresh3dPaused();
});
document.getElementById('planGo').addEventListener('click', planRun);
document.getElementById('planQ').addEventListener('keydown', function(e){ if (e.key === 'Enter') planRun(); });

// ---- Placa de limite de velocidade (OpenStreetMap / Overpass) ----
var roadLimit = null, lastLimitAt = 0, lastLimitGps = null, armedOverLimit = false;
var signOn = true;
try { signOn = !window.MiniVision || window.MiniVision.getBool('signLimit', true); } catch(e){ signOn = true; }
function fetchLimit(){
  if (!signOn) return;
  var g = window._gps; if (!g) return;
  var now = Date.now();
  if (now - lastLimitAt < 25000) return;
  if (lastLimitGps && hav(lastLimitGps.lat, lastLimitGps.lon, g.lat, g.lon) < 0.15) return;
  lastLimitAt = now; lastLimitGps = { lat: g.lat, lon: g.lon };
  var q = '[out:json][timeout:8];way(around:30,' + g.lat + ',' + g.lon + ')[highway][maxspeed];out tags 1;';
  fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q))
    .then(function(r){ return r.json(); })
    .then(function(j){
      if (j.elements && j.elements[0] && j.elements[0].tags){
        var ms = j.elements[0].tags.maxspeed || '';
        var n = parseInt(ms, 10);
        if (ms.indexOf('mph') >= 0 && n) n = Math.round(n * 1.60934);
        roadLimit = (n && n > 0 && n <= 130) ? n : null;
      } else { roadLimit = null; }
      showSign();
    }).catch(function(){});
}
function showSign(){
  var el = document.getElementById('speedsign');
  if (roadLimit){ document.getElementById('signNum').textContent = roadLimit; el.classList.add('on'); }
  else el.classList.remove('on');
}

// ===== Copiloto de segurança (só AVISA — nunca comanda o carro, não substitui sua atenção) =====
var copOn = true;
try { copOn = !window.MiniVision || window.MiniVision.getBool('copilot', true); } catch(e){ copOn = true; }
var cop = { belt:false, lights:false, driveStart:0, lastBreak:0, lastMove:0 };
function isNightNow(){ var h = new Date().getHours(); return h >= 19 || h < 6; }

// Sugere o eletroposto mais próximo ao ficar sem carga (25/15/10%), com voz e botão "me leve até lá"
function chargerSuggest(d, level){
  var g = window._gps;
  var c = (g && window.nearestCharger) ? window.nearestCharger(g.lat, g.lon) : null;
  var title, voice, lvl;
  if (level === 10){ title = 'Bateria crítica — ' + d.soc + '%'; lvl = 'bad'; voice = 'Bateria crítica, ' + d.soc + ' por cento. Procure recarga agora'; }
  else if (level === 15){ title = 'Bateria baixa — ' + d.soc + '%'; lvl = 'bad'; voice = 'Bateria em ' + d.soc + ' por cento. Carregue logo'; }
  else { title = 'Ficando sem carga — ' + d.soc + '%'; lvl = 'warn'; voice = 'Você está ficando sem carga, ' + d.soc + ' por cento'; }
  var sub;
  if (c){
    sub = '⚡ ' + c.name + ' · ' + c.km.toFixed(1) + ' km';
    voice += '. O eletroposto ' + c.name + ' fica a ' + c.km.toFixed(1) + ' quilômetros. Quer que eu te leve?';
    window._suggestedCharger = c;
  } else {
    sub = 'Veja os eletropostos no mapa';
    voice += '. Veja os eletropostos no mapa';
    window._suggestedCharger = null;
  }
  showChgSuggest(title, sub, lvl, !!c);
  if (window.Snd){ if (level === 25) window.Snd.warn(); else window.Snd.bad(); }
  vspeak(voice);
}
function showChgSuggest(title, sub, lvl, hasBtn){
  var el = document.getElementById('chgSuggest'); if (!el) return;
  document.getElementById('csTitle').textContent = title;
  document.getElementById('csSub').textContent = sub;
  document.getElementById('csGo').style.display = hasBtn ? 'inline-flex' : 'none';
  el.className = 'chgsuggest on ' + (lvl === 'bad' ? 'crit' : '');
}
function hideChgSuggest(){ var el = document.getElementById('chgSuggest'); if (el) el.classList.remove('on'); }
(function(){
  var go = document.getElementById('csGo'), x = document.getElementById('csClose');
  if (go) go.addEventListener('click', function(){
    var c = window._suggestedCharger;
    hideChgSuggest();
    if (c && window.MVNav){ MVNav.start({ lat: c.lat, lon: c.lon, label: c.name }); }
    else if (c && MV().navigateTo){ MV().navigateTo(c.lat, c.lon, c.name); }
  });
  if (x) x.addEventListener('click', hideChgSuggest);
})();
function runCopilot(d){
  if (!copOn) return;
  var driving = document.body.getAttribute('data-mode') === 'drive';
  var sp = d.speed || 0;
  var now = Date.now();

  // 1) Cinto solto ao andar
  if (driving && sp > 8 && d.beltDriver === 1){
    if (!cop.belt){ cop.belt = true;
      window.alertBanner('Cinto solto', 'bad');
      if (window.Snd) window.Snd.warn();
      vspeak('Atenção: cinto de segurança solto.'); }
  } else if (d.beltDriver === 0){ cop.belt = false; }

  // 2) Faróis à noite ou na chuva
  var lightsOn = d.dayLight === 1 || d.dayLight === 2;
  if (driving && sp > 5 && !lightsOn && (isNightNow() || weatherRain)){
    if (!cop.lights){ cop.lights = true;
      window.alertBanner('Acenda os faróis', 'warn');
      vspeak(weatherRain ? 'Está chovendo. Melhor acender os faróis.' : 'Está escuro. Acenda os faróis.'); }
  } else if (lightsOn){ cop.lights = false; }

  // 3) Lembrete de pausa (anti-fadiga): avisa a cada 2h dirigindo; zera após 10 min parado
  if (driving && sp > 3){
    if (!cop.driveStart) { cop.driveStart = now; cop.lastBreak = now; }
    cop.lastMove = now;
    if (now - cop.lastBreak >= 7200000){ // 2 horas
      cop.lastBreak = now;
      window.alertBanner('Hora de uma pausa', 'info');
      if (window.Snd) window.Snd.info();
      vspeak('Você está dirigindo há duas horas. Que tal uma pausa para descansar?');
    }
  } else if (cop.driveStart && now - cop.lastMove > 600000){ // 10 min parado = descansou
    cop.driveStart = 0;
  }
}

var GEAR_MAP = { 1:'P', 2:'R', 3:'N', 4:'D' };
var ARC = 477.5;
var last = {};
var driveSince = 0;

function animNum(id, to){
  var el = document.getElementById(id); if (!el) return;
  var from = parseInt(el.textContent, 10); if (isNaN(from)) from = 0;
  if (from === to){ el.textContent = to; return; }
  var steps = 8, i = 0, step = (to - from) / steps;
  clearInterval(el._t);
  el._t = setInterval(function(){
    i++; var v = Math.round(from + step * i);
    if (i >= steps){ v = to; clearInterval(el._t); }
    el.textContent = v;
  }, 26);
}

// seta: no Dolphin Mini, getTurnLightState=1 é REPOUSO (desligada).
// 2=esquerda, 3=direita (a confirmar no carro). Qualquer outro valor = nenhuma.
function turnDir(t){ return (t === 2) ? -1 : (t === 3) ? 1 : 0; }
var blinkOn = false;
setInterval(function(){ blinkOn = !blinkOn; applyBlink(); }, 430);
function applyBlink(){
  var dir = turnDir(last.turnLight);
  var l = blinkOn && dir < 0, r = blinkOn && dir > 0;
  document.getElementById('turnL').classList.toggle('blink', l);
  document.getElementById('turnR').classList.toggle('blink', r);
  document.getElementById('arrowL').classList.toggle('on', l);
  document.getElementById('arrowR').classList.toggle('on', r);
  if (window.Snd && blinkOn && (l || r)) window.Snd.tick();   // tique da seta
}

function gearLetter(d){
  if (d.reverse) return 'R';
  if (d.gearRaw === 3) return 'P';        // confirmado no Dolphin Mini: getCurrentGear=3 = P
  if (d.gearRaw != null) return 'D';      // qualquer outra marcha dirigível
  return (d.speed || 0) > 0 ? 'D' : 'P';
}

// decide o modo: andando quando em D/R ou com velocidade; com histerese ao parar
function decideMode(d){
  var g = gearLetter(d);
  var moving = (d.speed || 0) > 0 || g === 'D' || g === 'R';
  var now = Date.now();
  if (moving){ driveSince = now; return 'drive'; }
  if (d.plugged) return 'park';
  // só volta pra parado após 4s sem movimento
  if (now - driveSince < 4000 && driveSince > 0) return 'drive';
  return 'park';
}

window.updateCar = function(d){
  if (!d || d.ok === false) return;
  last = d;
  if (window._welBatt) window._welBatt(d);

  var mode = decideMode(d);
  var prev = document.body.getAttribute('data-mode');
  document.body.setAttribute('data-mode', mode);
  if (mode !== prev){
    if (mode === 'drive' && window.mapShow) window.mapShow();
    if (has3d){ window.Car3D.setMode(mode); setTimeout(function(){ window.Car3D.resize(); }, 520); }
    refresh3dPaused();   // no modo andando o 3D some: pausa pra aliviar o processador
    applyParkGating(mode);
    // ao estacionar depois de rodar, mostra o resumo da viagem (igual à Tesla)
    if (mode === 'park' && prev === 'drive' && trip && trip.km > 0.3){
      tripRender(); document.getElementById('tripcard').classList.add('on');
      clearTimeout(window._tripAutoHide);
      window._tripAutoHide = setTimeout(function(){
        document.getElementById('tripcard').classList.remove('on');
      }, 12000);
    }
  }
  if (has3d) window.Car3D.setState(d);

  var g = gearLetter(d);

  // velocidade (os dois displays)
  if (d.speed != null){ animNum('speedP', d.speed); animNum('speedD', d.speed); }

  // estrada mais rápida conforme a velocidade
  var sp = d.speed || 0;
  var dur = sp <= 0 ? 2.4 : Math.max(0.22, 9 / (sp + 3));
  document.documentElement.style.setProperty('--road-dur', dur.toFixed(2) + 's');

  // direção: carro inclina/desliza na faixa pelo volante; sem volante, usa a seta
  var steer = 0;
  if (d.steer != null){ steer = Math.max(-1, Math.min(1, d.steer / 200)); }
  else if (turnDir(d.turnLight) < 0) steer = -0.4;
  else if (turnDir(d.turnLight) > 0) steer = 0.4;
  document.documentElement.style.setProperty('--steer', steer.toFixed(2));
  if (has3d){
    window.Car3D.setSteer(steer); window.Car3D.setSpeed(sp);
    window.Car3D.setSignal(turnDir(d.turnLight));
    // via acompanha a curva real da estrada pelo rumo do GPS (suavizado)
    var hd = window._heading;
    if (hd != null && sp > 8){
      if (window._lastHd != null){
        var diff = ((hd - window._lastHd + 540) % 360) - 180;
        window._turnSm = (window._turnSm || 0) * 0.8 + diff * 0.2;
      }
      window._lastHd = hd;
    } else { window._turnSm = (window._turnSm || 0) * 0.9; }
    window.Car3D.setRoadCurve(Math.max(-1, Math.min(1, (window._turnSm || 0) / 25)));
  }
  if (window.mapSetSpeed) window.mapSetSpeed(sp);

  // chuva na tela: limpador ligado ou tempo chuvoso
  setRain((d.wiper != null && d.wiper > 0) || weatherRain);

  // viagem + energia
  tripUpdate(d);
  energyUpdate(d);
  runAutomations(d);
  runCopilot(d);
  if (document.getElementById('tripcard').classList.contains('on')) tripRender();
  if (document.getElementById('energy').classList.contains('on')) energyRender();
  if (window._dest) updateDestBanner();
  if (document.getElementById('status').classList.contains('on')) statusRender();

  // copiloto de carga: carregadores no mapa + escalada de avisos (25/15/10%) com sugestão
  var lowNeed = d.soc != null && d.soc <= chargerLowSoc && !d.plugged;
  var showCh = chargerMode === 1 || (chargerMode === 0 && lowNeed);
  if (window.setChargersVisible) window.setChargersVisible(showCh);
  if (d.plugged || d.soc == null){
    chgLastLevel = 0;
  } else {
    var soc = d.soc;
    var level = soc <= 10 ? 10 : (soc <= 15 ? 15 : (soc <= chargerLowSoc ? 25 : 0));
    if (level && (chgLastLevel === 0 || level < chgLastLevel)){
      chgLastLevel = level;
      chargerSuggest(d, level);
    }
    if (soc > chargerLowSoc + 5) chgLastLevel = 0;   // recuperou a carga
  }

  // limite da via (placa) + aviso ao passar
  if (sp > 5) fetchLimit();
  var sign = document.getElementById('speedsign');
  if (roadLimit && sp > roadLimit + 5){
    sign.classList.add('over');
    if (!armedOverLimit){
      armedOverLimit = true;
      window.alertBanner('Acima do limite (' + roadLimit + ')', 'warn');
      if (copOn){ if (window.Snd) window.Snd.warn(); vspeak('Você está acima do limite de ' + roadLimit + '.'); }
    }
  } else {
    sign.classList.remove('over');
    if (sp < roadLimit - 3) armedOverLimit = false;
  }

  // marcha
  var gd = document.getElementById('gearsP').children;
  for (var i = 0; i < gd.length; i++) gd[i].classList.toggle('on', gd[i].getAttribute('data-g') === g);
  document.getElementById('dgear').textContent = g;

  // bateria
  if (d.soc != null){
    animNum('soc', d.soc);
    document.getElementById('socD').textContent = d.soc + '%';
    var arc = document.getElementById('battarc');
    arc.style.strokeDashoffset = ARC * (1 - d.soc / 100);
    arc.style.stroke = d.soc <= 15 ? '#FF453A' : (d.soc <= 30 ? '#FF9F0A' : '#3E8BFF');
  }
  if (d.rangeKm != null){
    document.getElementById('range').textContent = d.rangeKm + ' km';
    document.getElementById('rangeD').textContent = d.rangeKm + ' km';
  }
  document.getElementById('outtemp').textContent = (d.outTemp != null ? d.outTemp : '--') + '°';

  // cards do painel (mockup)
  // Portas: status + pressão dos 4 pneus
  var openN = countOpen(d);
  document.getElementById('doorsLabel').textContent = openN > 0 ? (openN + (openN > 1 ? ' abertas' : ' aberta')) : 'Travadas';
  document.getElementById('doorIco').textContent = openN > 0 ? '🔓' : '🔒';
  document.getElementById('cardDoors').className = 'icard icard-doors' + (openN > 0 ? ' warn' : '');
  function psi(v){ return v == null ? '--' : (v > 50 ? ('' + Math.round(v)) : (v.toFixed ? v.toFixed(1) : '' + v)); }
  document.getElementById('psiFL').textContent = psi(d.pFL);
  document.getElementById('psiFR').textContent = psi(d.pFR);
  document.getElementById('psiRL').textContent = psi(d.pRL);
  document.getElementById('psiRR').textContent = psi(d.pRR);
  // Externa
  document.getElementById('wExt').textContent = (d.outTemp != null ? d.outTemp : '--') + '°';
  // Ar
  var ac = document.getElementById('wAc');
  if (d.acOn === 0) ac.textContent = 'off';
  else if (d.acSet != null) ac.textContent = d.acSet + '°';
  else if (d.acOn === 1) ac.textContent = 'on';
  else ac.textContent = '--';
  var fan = document.getElementById('wFan');
  if (fan) fan.textContent = (d.fan != null && d.fan > 0) ? ('vento ' + d.fan) : (d.fan === 0 ? 'desl.' : 'auto');
  // Pneus (resumo)
  var wTyre = document.getElementById('wTyre');
  var tyreOk = !(d.tyre && d.tyre !== 0);
  wTyre.textContent = tyreOk ? 'OK' : '!';
  var tyreCard = wTyre.parentNode && wTyre.parentNode.parentNode;
  if (tyreCard) tyreCard.className = 'icard' + (tyreOk ? '' : ' warn');
  // ícone de pneus na barra de cima (jeito Tesla): OK ou ! + destaque se baixo
  var tbT = document.getElementById('tbTyreVal');
  if (tbT){
    tbT.textContent = tyreOk ? 'OK' : '!';
    var tbEl = document.getElementById('tbTyre');
    if (tbEl) tbEl.className = 'tb-tyre' + (tyreOk ? '' : ' warn');
  }
  // Clima na barra de controle
  var acBar = document.getElementById('acBar');
  if (acBar) acBar.textContent = d.acSet != null ? (d.acSet + '°') : (d.acOn === 1 ? 'on' : (d.acOn === 0 ? 'off' : '--'));
  var fanBar = document.getElementById('fanBar');
  if (fanBar) fanBar.textContent = (d.fan != null && d.fan > 0) ? ('vento ' + d.fan) : '·';
  // avisos ao lado do carro (modo andando): cinto solto e faróis
  var lpWarn = document.getElementById('lpWarn');
  if (lpWarn){
    var w = '';
    if (d.beltDriver === 1) w += '<span style="color:#FF453A" title="cinto solto">⚠️</span>';
    if (d.dayLight === 1 || d.dayLight === 2) w += '<span style="color:#30D158" title="faróis">🔆</span>';
    if (openN > 0) w += '<span style="color:#FF9F0A" title="porta aberta">🚪</span>';
    lpWarn.innerHTML = w;
  }

  // carga — som ao conectar + captura da linha-base
  if (d.plugged && !window._wasPlugged){
    if (window.Snd) window.Snd.charge();
    window._plugStartSoc = d.soc != null ? d.soc : null;
    window._plugStartRange = d.rangeKm != null ? d.rangeKm : null;
    window._chargeDismissed = false;
  }
  if (!d.plugged){ window._plugStartSoc = null; window._chargeDismissed = false; }
  window._wasPlugged = !!d.plugged;
  var card = document.getElementById('chargecard');
  document.getElementById('batt').classList.toggle('charging', !!d.plugged);
  document.getElementById('chargeglow').classList.toggle('on', !!d.plugged);
  setSparks(!!d.plugged && mode !== 'drive');
  if (d.plugged){
    card.classList.add('on');
    var parts = [];
    if (d.chargePower) parts.push(d.chargePower + ' kW');
    if (d.chargeRestMin != null){
      var hh = Math.floor(d.chargeRestMin / 60), mm = d.chargeRestMin % 60;
      parts.push('faltam ' + (hh > 0 ? hh + 'h ' : '') + mm + ' min');
    }
    document.getElementById('cdetail').textContent = parts.length ? parts.join(' · ') : 'tomada conectada';
    document.getElementById('ctitle').textContent = d.charging ? 'Carregando' : 'Conectado';
    // tela cheia só quando REALMENTE carregando (não só conectado), estilo Tesla
    if (d.charging && mode !== 'drive' && !window._chargeDismissed) showCharging(d);
    else if (document.getElementById('charging').classList.contains('on')){
      if (d.charging) chargingRender(d); else hideCharging();
    }
  } else {
    card.classList.remove('on');
    if (document.getElementById('charging').classList.contains('on')) hideCharging();
  }

  // portas
  setDoor('dFL', d.lockFL); setDoor('dFR', d.lockFR);
  setDoor('dRL', d.lockRL); setDoor('dRR', d.lockRR);
  var open = countOpen(d);
  var chipDoors = document.getElementById('chipDoors');
  chipDoors.textContent = open > 0 ? open + (open > 1 ? ' portas abertas' : ' porta aberta') : 'Portas ok';
  chipDoors.className = 'chip' + (open > 0 ? ' warn' : ' good');

  // luzes
  var beamOn = d.dayLight === 1 || d.dayLight === 2;
  document.getElementById('beamL').classList.toggle('on', beamOn);
  document.getElementById('beamR').classList.toggle('on', beamOn);
  document.getElementById('tailL').classList.toggle('on', beamOn || d.reverse);
  document.getElementById('tailR').classList.toggle('on', beamOn || d.reverse);
  var chipLights = document.getElementById('chipLights');
  chipLights.textContent = beamOn ? 'Luzes acesas' : 'Luzes apagadas';
  chipLights.className = 'chip' + (beamOn ? ' good' : '');

  // cinto
  var chipBelt = document.getElementById('chipBelt');
  var beltOk = d.beltDriver == null || d.beltDriver === 0;
  chipBelt.textContent = beltOk ? 'Cinto ok' : 'Cinto solto';
  chipBelt.className = 'chip' + (beltOk ? ' good' : ' warn');

  document.getElementById('carhint').textContent =
    d.reverse ? 'Marcha à ré' : (open > 0 ? 'Feche as portas' : '');

  applyBlink();
};

function setDoor(id, lock){ var el = document.getElementById(id); if (el) el.classList.toggle('open', lock === 0); }
function countOpen(d){ var n = 0; ['lockFL','lockFR','lockRL','lockRR'].forEach(function(k){ if (d[k] === 0) n++; }); return n; }

// ---- Tela de boas-vindas (abre com o carro, some sozinha) ----
(function(){
  var wel = document.getElementById('welcome');
  if (!wel) return;
  var h = new Date().getHours();
  var g = (h >= 5 && h < 12) ? 'Bom dia' : (h >= 12 && h < 18) ? 'Boa tarde' : 'Boa noite';
  var hi = document.getElementById('welHi'); if (hi) hi.textContent = g + ', Evan';
  var closed = false, spoke = false;
  function closeWel(){ if (closed) return; closed = true; wel.classList.add('gone');
    setTimeout(function(){ wel.style.display = 'none'; }, 800); }
  window._welBatt = function(d){
    var b = document.getElementById('welBatt');
    if (b && d && d.soc != null) b.textContent = '🔋 ' + d.soc + '%' + (d.rangeKm != null ? (' · ' + d.rangeKm + ' km') : '');
  };
  window._welWx = function(){
    var wx = window._wx; if (!wx) return;
    var w = document.getElementById('welWx');
    if (w) w.textContent = (wx.emoji ? wx.emoji + ' ' : '') + wx.cond + (wx.temp != null ? (' · ' + wx.temp + '°') : '');
    var sun = document.getElementById('welSun');
    if (sun){
      var morning = new Date().getHours() < 12;
      if (morning && wx.sunrise) sun.textContent = '· 🌅 nascer do sol ' + wx.sunrise;
      else if (wx.sunset) sun.textContent = '· 🌇 pôr do sol ' + wx.sunset;
    }
    // advertência de tempo ruim (cuidado ao dirigir)
    var wn = document.getElementById('welWarn');
    var bad = (wx.rain >= 50) || /Chuva|Pancadas|Tempestade|Neblina|Garoa|Neve/.test(wx.cond);
    if (wn){
      if (bad){
        wn.classList.add('on');
        var msg = /Tempestade/.test(wx.cond) ? 'Tempestade na região — atenção redobrada ao dirigir'
          : /Neblina/.test(wx.cond) ? 'Neblina — reduza a velocidade e acenda os faróis'
          : /Neve/.test(wx.cond) ? 'Risco de pista escorregadia — cuidado ao dirigir'
          : 'Tempo chuvoso — cuidado ao dirigir, Evan';
        wn.textContent = '⚠️ ' + msg;
        if (!spoke && copOn){ spoke = true; vspeak(msg + '.'); }
      } else wn.classList.remove('on');
    }
  };
  var go = document.getElementById('welGo');
  if (go) go.addEventListener('click', function(e){ e.stopPropagation(); closeWel(); if (typeof openPlan === 'function') openPlan(); });
  wel.style.pointerEvents = 'auto';
  wel.addEventListener('click', closeWel);
  setTimeout(closeWel, 5500);
  if (window._wx) window._welWx();
})();

// ---- Painel de clima (VISUAL; conecta ao carro só após o teste de segurança no P) ----
(function(){
  var cb = document.getElementById('cbClimate');
  var panel = document.getElementById('climate');
  if (!cb || !panel) return;
  var clim = { temp: 21.5, ac: 1, auto: 1, recirc: 0, defr: 0, fan: 2 };
  function render(){
    document.getElementById('clTemp').textContent = clim.temp.toFixed(1);
    [['clAc','ac'],['clAuto','auto'],['clRecirc','recirc'],['clDefr','defr']].forEach(function(p){
      document.getElementById(p[0]).setAttribute('data-on', clim[p[1]] ? '1' : '0');
    });
    var bar = document.getElementById('clFanBar'); bar.innerHTML = '';
    for (var i = 1; i <= 5; i++){
      var s = document.createElement('div'); s.className = 'fseg' + (i <= clim.fan ? ' on' : '');
      (function(n){ s.addEventListener('click', function(){ clim.fan = n; render(); }); })(i);
      bar.appendChild(s);
    }
  }
  function openClim(){
    if (last){ if (last.acSet != null) clim.temp = last.acSet; if (last.acOn != null) clim.ac = last.acOn ? 1 : 0; if (last.fan != null) clim.fan = Math.max(0, Math.min(5, last.fan)); }
    render(); panel.classList.add('on');
    if (typeof refresh3dPaused === 'function') refresh3dPaused();
  }
  cb.addEventListener('click', openClim);
  document.getElementById('clClose').addEventListener('click', function(){ panel.classList.remove('on'); if (typeof refresh3dPaused === 'function') refresh3dPaused(); });
  document.getElementById('clMinus').addEventListener('click', function(){ clim.temp = Math.max(16, clim.temp - 0.5); render(); });
  document.getElementById('clPlus').addEventListener('click', function(){ clim.temp = Math.min(28, clim.temp + 0.5); render(); });
  ['clAc','clAuto','clRecirc','clDefr'].forEach(function(id){
    var k = { clAc:'ac', clAuto:'auto', clRecirc:'recirc', clDefr:'defr' }[id];
    document.getElementById(id).addEventListener('click', function(){ clim[k] = clim[k] ? 0 : 1; render(); });
  });
  render();
})();
