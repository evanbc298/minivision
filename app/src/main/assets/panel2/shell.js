'use strict';
/* MINI VISION 2 — casca. Só lê o carro: nenhuma função aqui envia comando ao veículo. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var MV = function () { return window.MiniVision || {}; };
  var call = function (name) { var f = MV()[name]; if (!f) return false; try { return f.apply(MV(), [].slice.call(arguments, 1)) !== false; } catch (e) { return false; } };

  // ---------- ícones (traço próprio, 24x24) ----------
  var IC = {
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    bolt: '<path d="M13 3 6 13h5l-1 8 7-10h-5z"/>',
    wrench: '<path d="M14.5 6.5a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.5-8.5"/><path d="m14.5 6.5 3-3"/>',
    radar: '<rect x="4" y="8" width="11" height="8" rx="1.5"/><path d="m15 11 5-2.5v7L15 13"/><circle cx="9.5" cy="12" r="1.6"/>',
    flow: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H14a4 4 0 0 1 4 4v5.5"/>',
    stop: '<path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z"/><path d="M8 12h8"/>',
    sig: '<rect x="8" y="2.5" width="8" height="19" rx="3"/><circle cx="12" cy="7" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="17" r="1.4"/>',
    walk: '<path d="M4 20 8 4M9.5 20l2-16M14.5 20l-2-16M20 20 16 4"/>',
    bump: '<path d="M2 18h3c2 0 3-7 7-7s5 7 7 7h3"/>',
    school: '<path d="M3 9.5 12 5l9 4.5-9 4.5z"/><path d="M7 12v4c2.5 2 7.5 2 10 0v-4M21 9.5V15"/>',
    curve: '<path d="M7 21V12a6 6 0 0 1 6-6h6M15.5 2.5 19 6l-3.5 3.5"/>',
    arrowL: '<path d="M11 5 4 12l7 7M4 12h16"/>', arrowR: '<path d="m13 5 7 7-7 7M20 12H4"/>',
    prev: '<path d="M18 6 9 12l9 6zM6 6v12"/>', next: '<path d="m6 6 9 6-9 6zM18 6v12"/>', play: '<path d="M8 5v14l11-7z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15 9-2 4.5L9 15l2-4.5z"/>',
    plus: '<path d="M12 6v12M6 12h12"/>', minus: '<path d="M6 12h12"/>', x: '<path d="m7 7 10 10M17 7 7 17"/>',
    car: '<path d="M4 16v-3l2-5a2 2 0 0 1 2-1.3h8A2 2 0 0 1 18 8l2 5v3"/><path d="M4 13h16M3.5 16h17v2.5h-3V17h-11v1.5h-3z"/><circle cx="7.5" cy="14.6" r=".6"/><circle cx="16.5" cy="14.6" r=".6"/>',
    fan: '<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4c-1-3 .2-6 2.6-6 2 0 2.6 2.8.4 4.600M13.6 12c3-1 6 .2 6 2.600 0 2-2.800 2.600-4.600.400M12 13.600c1 3-.2 6-2.600 6-2 0-2.600-2.800-.400-4.600M10.400 12c-3 1-6-.2-6-2.600 0-2 2.800-2.600 4.600-.400"/>',
    mic: '<rect x="9.500" y="4" width="5" height="10" rx="2.500"/><path d="M6.500 11.500a5.500 5.500 0 0 0 11 0M12 17v3"/>',
    user: '<circle cx="12" cy="9" r="3.500"/><path d="M5.500 19.500c1-3.500 4-4.500 6.500-4.500s5.500 1 6.500 4.500"/>',
    tyre: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3"/>',
    plug: '<path d="M9 4v5M15 4v5M7 9h10v3a5 5 0 0 1-10 0zM12 17v3"/>',
    sun: '<circle cx="12" cy="12" r="3.500"/><path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.300 6.300l1.400 1.400M16.300 16.300l1.400 1.400M6.300 17.700l1.400-1.400M16.300 7.700l1.400-1.400"/>',
    belt: '<circle cx="12" cy="6" r="2.500"/><path d="M7 20v-6a5 5 0 0 1 10 0v6M8 11l8 8"/>',
    warn: '<path d="M12 4 3 19h18zM12 10v4.500M12 17v.300"/>', info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 8v.300"/>',
    drop: '<path d="M12 4c3 4 5 6.500 5 9.500a5 5 0 0 1-10 0C7 10.500 9 8 12 4z"/>',
    pin: '<path d="M12 21c4-4.500 6-7.500 6-10.500a6 6 0 0 0-12 0C6 13.500 8 16.500 12 21z"/><circle cx="12" cy="10.500" r="2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v2.500M12 18v2.500M3.500 12H6M18 12h2.500M6 6l1.800 1.800M16.200 16.200 18 18M6 18l1.800-1.800M16.200 7.800 18 6"/>',
    map: '<path d="m4 7 5-2 6 2 5-2v12l-5 2-6-2-5 2zM9 5v12M15 7v12"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>',
    phone: '<path d="M6 4h3l1.500 4-2 1.500a11 11 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2 2A15 15 0 0 1 4 6a2 2 0 0 1 2-2z"/>',
    chat: '<path d="M5 5h14v10H10l-5 4z"/>', video: '<rect x="3.500" y="6" width="17" height="12" rx="3"/><path d="m10.500 9.500 4 2.500-4 2.500z"/>'
  };
  function ic(el, name) { el.setAttribute('data-ic', name); el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (IC[name] || '') + '</svg>'; }
  function paintIcons(root) { [].forEach.call((root || document).querySelectorAll('i[data-ic]'), function (i) { ic(i, i.getAttribute('data-ic')); }); }

  var snd = function (n, gap) { if (window.MVSound) MVSound.play(n, gap); };
  var alertT = null;
  function alertBar(text, level) {
    var b = $('alertBar'); b.lastElementChild.textContent = text; b.setAttribute('data-l', level || 1); ic(b.firstElementChild, level >= 2 ? 'warn' : 'info');
    b.classList.add('on'); clearTimeout(alertT); alertT = setTimeout(function () { b.classList.remove('on'); }, level >= 3 ? 9000 : 6000);
  }
  if (window.MVCopilot) MVCopilot.hook({ show: alertBar, say: function (t) { call('speak', t); }, sound: function (n) { snd(n); } });
  window.mvToast = function (m) { toast(m); };
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }

  // ---------- barra de baixo ----------
  // Só entram na barra os apps que existem no aparelho. Cada botão abre o app de verdade; nada de botão de enfeite.
  // um app pode ter mais de um pacote (a central da BYD usa edições próprias do Spotify e do Maps): vale o primeiro que existir
  var pick = function (pkg) { var l = [].concat(pkg || []); if (!MV().hasApp) return l[0]; for (var i = 0; i < l.length; i++) if (MV().hasApp(l[i])) return l[i]; return null; };
  var has = function (pkg) { return !!pick(pkg); };
  var MAPS = ['com.google.android.apps.maps', 'app.morphe.android.apps.maps'], SPOT = ['com.vivid.music.byd', 'com.spotify.music'];
  var APPS = [
    { n: 'Google Maps', i: 'map', c: '#1f8a4c', pkg: MAPS },
    { n: 'Waze', i: 'pin', c: '#2ba3d6', pkg: 'com.waze' },
    { n: 'Spotify', i: 'music', c: '#1db954', pkg: SPOT, run: function () { return call('openSpotify'); } },
    { n: 'Telefone', i: 'phone', c: '#2f6fed', ok: function () { return MV().canDial ? !!MV().canDial() : true; }, run: function () { return call('dial'); } },
    { n: 'WhatsApp', i: 'chat', c: '#128c4a', pkg: 'com.whatsapp' },
    { n: 'YouTube', i: 'video', c: '#c4302b', pkg: 'com.google.android.youtube' }
  ].filter(function (a) { return a.ok ? a.ok() : has(a.pkg); });
  APPS.forEach(function (a) {
    var b = document.createElement('button'); b.className = 'app'; b.style.background = a.c; b.setAttribute('aria-label', a.n);
    b.innerHTML = '<i data-ic="' + a.i + '"></i>';
    b.addEventListener('click', function () { var ok = a.run ? a.run() : call('openApp', pick(a.pkg)); if (!ok) toast('Não consegui abrir o ' + a.n); });
    $('apps').appendChild(b);
  });
  // ---------- assistente ----------
  // Só lê o carro. O que ele sabe do veículo é o resumo de carContext(); não existe caminho daqui para um comando.
  var AI = (function () {
    var box = $('ai'), timer = null, typer = null;
    function st(s, label) { box.setAttribute('data-s', s); $('aiState').textContent = label; }
    function open() { try { paintKey(); } catch (e) {} box.classList.toggle('nocap', !aiCap && aiVoice); box.classList.add('on'); $('dkVoice').classList.add('on'); clearTimeout(timer); }
    function close() { fanTalkOff(); box.classList.remove('on'); $('dkVoice').classList.remove('on'); clearInterval(typer); clearTimeout(timer); }
    function listen() {
      open(); fanTalkOn(); $('aiQ').textContent = ''; $('aiA').textContent = ''; st('listen', 'Ouvindo'); snd('listen');
      if (!call('startVoice')) { var q = SAMPLES[sample++ % SAMPLES.length]; timer = setTimeout(function () { heard(q); }, 1600); }
    }
    function heard(text) {
      if (!text) { close(); return; }
      open(); $('aiQ').textContent = text; $('aiA').textContent = ''; st('think', 'Pensando');
      // no carro, a pergunta vai para o modelo escolhido junto com o estado do veículo; sem isso, responde daqui
      lastQ = text;
      window._mvWelcomeAsk = false;
    var sent = MV().askAssistant2 ? call('askAssistant2', text, carContext(), JSON.stringify(hist), aiModel) : call('askAssistant', text, carContext());
      if (!sent) timer = setTimeout(function () { reply(localAnswer(text)); }, 700);
      else timer = setTimeout(function () { reply('Sem resposta do Claude agora.'); }, 50000);   // a resposta chega por onAssistantResult
    }
    function reply(text) {
      clearTimeout(timer);
      if (lastQ) { hist.push({ role: 'user', content: lastQ }, { role: 'assistant', content: String(text || '') }); while (hist.length > 12) hist.shift(); lastQ = ''; }
      snd('reply'); st('speak', 'Respondendo'); var words = String(text || '').split(' '), i = 0; $('aiA').textContent = '';
      clearInterval(typer); typer = setInterval(function () {
        $('aiA').textContent = words.slice(0, ++i).join(' ');
        if (i >= words.length) { clearInterval(typer); st('idle', aiName || 'Assistente'); timer = setTimeout(close, 9000); }
      }, 70);
      if (aiVoice) call('speak', text);
    }
    return { listen: listen, heard: heard, reply: reply, close: close, hold: function () { clearTimeout(timer); } };
  })();
  try { window._navVoice = localStorage.getItem('mvNavVoice') === '1'; } catch (e) {}
  var aiName = ''; try { aiName = localStorage.getItem('mvAiName') || ''; } catch (e) {}
  var hist = [], lastQ = '', aiModel = 'claude-fable-5-2';
  try { aiModel = localStorage.getItem('mvModel') || aiModel; } catch (e) {}
  // o que o assistente pode fazer: música, abrir apps e rota. Nada daqui chega ao carro.
  var APPS_BY_NAME = { spotify: function () { return call('openSpotify'); }, maps: function () { return call('openApp', pick(MAPS) || MAPS[0]); }, waze: function () { return call('openApp', 'com.waze'); },
    youtube: function () { return call('openApp', 'com.google.android.youtube'); }, whatsapp: function () { return call('openApp', 'com.whatsapp'); }, telefone: function () { return call('dial'); } };
  function runTool(t) {
    var a = t.input || {};
    if (t.name === 'controlar_musica') { var m = { tocar: 'mediaPlay', pausar: 'mediaPause', proxima: 'mediaNext', anterior: 'mediaPrev' }[a.acao]; if (m) call(m); }
    else if (t.name === 'abrir_app') { var f = APPS_BY_NAME[a.app]; if (f && !f()) toast('Não consegui abrir o ' + a.app); }
    else if (t.name === 'encerrar_rota') { if (window.MVNav && MVNav.isActive()) MVNav.stop(true); }
    else if (t.name === 'navegar_para' && a.destino) geocode(a.destino, function (res) {
      if (res && res.length) { if (window.MVNav) MVNav.start({ lat: res[0].lat, lon: res[0].lon, label: res[0].label }); } else toast(res == null ? 'Sem conexão para achar o destino.' : 'Não achei "' + a.destino + '" no mapa.'); });
  }
  window.onAssistantResult = function (r) { r = r || {}; if (window._mvWelcomeAsk) { window._mvWelcomeAsk = false; if (window.MVWelcome) MVWelcome.fromClaude(r.text || ''); return; } (r.tools || []).forEach(function (t) { try { runTool(t); } catch (e) {} }); AI.reply(r.text || ((r.tools || []).length ? 'Feito.' : 'Não consegui uma resposta agora.')); };
  // onde o carro está, em palavras (bairro e cidade), para o assistente
  var whereTxt = '', whereAt = null;
  function whereAmI() {
    var g = window._gps; if (!g) return;
    if (whereAt && Math.abs(g.lat - whereAt.lat) < 0.015 && Math.abs(g.lon - whereAt.lon) < 0.015) return; whereAt = { lat: g.lat, lon: g.lon };
    fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=pt-BR&lat=' + g.lat + '&lon=' + g.lon).then(function (r) { return r.json(); })
      .then(function (x) { var a = x.address || {}; whereTxt = [a.suburb || a.neighbourhood, a.city || a.town || a.village, a.state].filter(Boolean).join(', '); }).catch(function () { whereAt = null; });
  }
  setInterval(whereAmI, 20000); setTimeout(whereAmI, 6000);
  var welVoice = false; try { welVoice = localStorage.getItem('mvWelVoice') === '1'; } catch (e) {}
  var aiCap = false; try { aiCap = localStorage.getItem('mvAiCap') === '1'; } catch (e) {}
  var aiVoice = false; try { aiVoice = localStorage.getItem('mvAiVoice') === '1'; } catch (e) {}
  var sample = 0, SAMPLES = ['Quanto tenho de bateria?', 'Como estão os pneus?', 'O carro está trancado?', 'Está carregando?'];
  function carContext() {
    var d = last, si = window._demoRoad || (window.MVStreets ? MVStreets.info() : null), w = window.MVCopilot ? MVCopilot.wx() : null;
    return JSON.stringify({ bateria_pct: d.soc, autonomia_km: d.rangeKm, marcha: gearOf(d), velocidade_kmh: d.speed, portas_travadas: lockState(d) == null ? 'sem leitura' : locked(d),
      carregando: !!d.charging, cabo_conectado: !!d.plugged, potencia_kw: d.chargePower, minutos_para_completar: d.chargeRestMin,
      pneus: [d.pFL, d.pFR, d.pRL, d.pRR], aviso_pneus: !!(d.tyre && d.tyre !== 0), temperatura_externa_c: d.outTemp,
      ar_ligado: !!d.acOn, ar_temperatura_c: d.acSet, farois: d.dayLight === 1 || d.dayLight === 2,
      rua: si && si.name, limite_kmh: si && si.max, tipo_de_via: si && si.type, limpador_ligado: !!(d.wiper > 0),
      chuva_mm_h: w ? w.mm : null, chuva_prevista_proxima_hora_mm: w ? w.next : null, rajada_vento_kmh: w ? w.gust : null,
      hora: new Date().toTimeString().slice(0, 5), dia_da_semana: ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][new Date().getDay()],
      nome_do_assistente: aiName || null, onde: whereTxt || null, latitude: window._gps ? +window._gps.lat.toFixed(5) : null, longitude: window._gps ? +window._gps.lon.toFixed(5) : null,
      rota_ativa: !!(window.MVNav && MVNav.isActive()), rota_resumo: (window.MVNav && MVNav.isActive() && $('navEta')) ? $('navEta').textContent : null,
      musica: (document.querySelector('[data-card=media] .clabel') || {}).textContent || null, eletroposto_mais_proximo_km: (window._gps && window.nearestChargerKm) ? window.nearestChargerKm(window._gps.lat, window._gps.lon) : null });
  }
  function localAnswer(q) {
    var d = last, t = q.toLowerCase(), has = function () { return [].some.call(arguments, function (w) { return t.indexOf(w) >= 0; }); };
    if (has('bateria', 'autonomia', 'quanto')) return 'Você está com ' + fmt(d.soc) + '% de bateria, cerca de ' + fmt(d.rangeKm) + ' km de autonomia.';
    if (has('pneu')) return (d.tyre && d.tyre !== 0) ? 'O carro está avisando para verificar a pressão dos pneus.' : 'Os pneus estão em ordem: ' + [d.pFL, d.pFR, d.pRL, d.pRR].map(psi).join(', ') + '.';
    if (has('tranc', 'trava', 'porta')) return lockState(d) == null ? 'O carro não informou o estado das travas.' : locked(d) ? 'Sim, todas as portas estão travadas.' : 'Não, há porta destravada.';
    if (has('carreg', 'recarga', 'cabo')) return d.charging ? 'Sim, a ' + fmt(d.chargePower, ' kW', 1).replace('.', ',') + '. Faltam ' + rest(d.chargeRestMin) + ' para completar.' : (d.plugged ? 'O cabo está conectado, mas a recarga está parada.' : 'Não, o cabo não está conectado.');
    if (has('temperatura', 'calor', 'frio', 'clima')) return 'Lá fora está ' + fmt(d.outTemp, '°') + (d.acOn ? ' e o ar está em ' + fmt(d.acSet, '°', 1) + '.' : ' e o ar está desligado.');
    return 'Sem conexão com o modelo agora. Consigo responder sobre bateria, pneus, portas, recarga e clima.';
  }
  window.onVoiceResult = function (text) { AI.heard(text); };
  window.onAssistantReply = function (text) { AI.reply(text); };
  window.onVoiceKey = function () {   // com a voz natural conectada, ela passa a falar as respostas
    if (MV().hasVoiceKey && MV().hasVoiceKey()) { aiVoice = true; try { localStorage.setItem('mvAiVoice', '1'); } catch (e) {} toast('Voz natural conectada'); }
    paintKey(); if ($('sheet').classList.contains('on')) renderSheet(); };
  var voiceErrAt = 0;
  window.onVoiceError = function (m) { if (Date.now() - voiceErrAt > 20000) { voiceErrAt = Date.now(); toast('Voz indisponível: ' + m); } };
  // ---------- Detecção: recebe o que está em volta (das câmeras ou da simulação), desenha na via e avisa ----------
  window.MVDetect = (function () {
    var lastSay = {};
    var SND = { perto: 'near', freio: 'brake', moto: 'moto', person: 'person', bike: 'person', verde: 'green', cego: 'blind', porta: 'blind' };
    function say(id, level, text, gapS) { var n = Date.now(); if (n - (lastSay[id] || 0) < gapS * 1000) return; lastSay[id] = n; alertBar(text, level); snd(SND[id] || (level >= 3 ? 'alert' : level === 2 ? 'warn' : 'info')); }
    function set(objs, sim) {
      objs = objs || [];
      if (has3d && Car3D.setObjects) Car3D.setObjects(objs);
      $('simTag').style.display = sim && objs.length ? 'block' : 'none';
      var sp = last.speed || 0, light = null, i, o, sideL = false, sideR = false, back = null, moving = state === 'drive';
      for (i = 0; i < objs.length; i++) {
        o = objs[i];
        if (o.k === 'light') { if (o.z > 0 && o.z < 60) light = o.color; continue; }
        // ao lado e um pouco atrás: a região que o retrovisor não mostra bem
        if (Math.abs(o.x) > 1.3 && Math.abs(o.x) < 4.8 && o.z > -9 && o.z < 1.5) { if (o.x < 0) sideL = true; else sideR = true; }
        // vindo por trás, rente ao carro: perigo ao abrir a porta
        if (!moving && (o.k === 'moto' || o.k === 'bike' || o.k === 'car' || o.k === 'truck') && o.z < -1 && o.z > -22 && Math.abs(o.x) > 0.9 && Math.abs(o.x) < 3.6) { if (!back || o.z > back.z) back = o; }
        if (!moving) continue;
        var ahead = Math.abs(o.x) < 1.5 && o.z > 0;
        if ((o.k === 'car' || o.k === 'truck') && ahead) {
          if (sp > 8 && o.z < Math.max(5, sp * 0.22)) say('perto', 3, 'Muito perto do veículo à frente', 6);
          else if (o.brake && o.z < 28 && sp > 8) say('freio', 2, 'Veículo à frente freando', 6);
        }
        if (o.k === 'moto' && Math.abs(o.x) > 1.2 && Math.abs(o.x) < 3.2 && o.z > -7 && o.z < 5) say('moto', 2, o.x < 0 ? 'Moto passando pela esquerda' : 'Moto passando pela direita', 7);
        if ((o.k === 'person' || o.k === 'bike') && o.z > 0 && o.z < 16 && Math.abs(o.x) < 4.5) say(o.k, 2, o.k === 'person' ? 'Pedestre à frente' : 'Bicicleta à frente', 8);
      }
      var td = turnDir(last.turnLight), blind = moving && sp > 6 ? ((td < 0 && sideL) ? -1 : (td > 0 && sideR) ? 1 : 0) : 0;
      if (has3d && Car3D.setBlind) Car3D.setBlind(blind);
      $('turnL').classList.toggle('danger', blind < 0); $('turnR').classList.toggle('danger', blind > 0);
      if (blind) say('cego', 3, 'Veículo ao lado, à ' + (blind < 0 ? 'esquerda' : 'direita') + '. Espere para mudar de faixa.', 4);
      if (back && last.gearRaw === 3) say('porta', 3, (back.k === 'moto' ? 'Moto' : back.k === 'bike' ? 'Bicicleta' : 'Veículo') + ' vindo por trás, à ' + (back.x < 0 ? 'esquerda' : 'direita') + '. Espere para abrir a porta.', 5);
      var tl = $('tlight'); tl.className = 'tlight' + (light ? ' on ' + light : '');
      if (light === 'green' && set._was === 'red') say('verde', 1, 'Sinal abriu', 5);
      set._was = light;
    }
    // das câmeras: cada câmera manda a sua lista; a tela junta as quatro (some sozinha o que não é confirmado em 1,5 s)
    var camObjs = {}, camAt = {};
    function cam(tile, list) {
      if (window._simDet) return;
      if (tile < 0) { camObjs = {}; camAt = {}; set([], false); return; }
      camObjs[tile] = list || []; camAt[tile] = Date.now();
      // contador discreto, enquanto a detecção é experimental: quantas coisas as câmeras estão vendo agora, por lado
      var NM = ['atrás', 'esq.', 'dir.', 'frente'], parts = [], tot = 0, nn = Date.now();
      for (var tt in camObjs) if (nn - camAt[tt] < 1500 && camObjs[tt].length) { parts.push(NM[tt] + ' ' + camObjs[tt].length); tot += camObjs[tt].length; }
      $('detTag').textContent = 'Câmeras: ' + (tot ? parts.join(' · ') : 'nada à vista') + (MV().detectMs && MV().detectMs() ? ' · ' + MV().detectMs() + ' ms' : ''); $('detTag').style.display = 'block'; clearTimeout(cam._t); cam._t = setTimeout(function () { $('detTag').style.display = 'none'; }, 4000);
      var all = [], n = Date.now();
      for (var t in camObjs) if (n - camAt[t] < 1500) all = all.concat(camObjs[t]);
      set(all, false);
    }
    return { set: set, cam: cam };
  })();

  var sideErrAt = 0;
  window.onSideCamError = function (m) { if (Date.now() - sideErrAt > 15000) { sideErrAt = Date.now(); toast('Câmera lateral: ' + m); } };
  window.onPerms = function () { if ($('sheet').classList.contains('on')) renderSheet(); };
  var keyTest = null, keyTesting = false;
  window.onKeyTest = function (r) { keyTest = r || {}; keyTesting = false; if ($('sheet').classList.contains('on')) renderSheet(); };
  window.onAssistantKey = function () { paintKey(); if ($('sheet').classList.contains('on')) renderSheet(); if (MV().hasAssistantKey && MV().hasAssistantKey()) toast('Claude conectado'); };
  // ---------- Conversa em tempo real: o microfone e a voz vão direto para o serviço de voz, que ouve e fala ao mesmo tempo ----------
  // Só com a chave da OpenAI no aparelho. Se não conectar em 12 s ou der erro, cai sozinho no modo antigo (pergunta, espera, resposta).
  var rtPref = true; try { rtPref = localStorage.getItem('mvRt') !== '0'; } catch (e) {}
  var rtFailAt = 0;
  // interromper a assistente no meio da fala: ligado no celular, desligado no carro (onde o eco atrapalha), a não ser que o dono escolha
  function rtBarge() { try { var v = localStorage.getItem('mvRtBarge'); if (v != null) return v === '1'; } catch (e) {} return !last.ok; }
  function rtCan() { return rtPref && !!MV().realtimeToken && !!MV().hasVoiceKey && MV().hasVoiceKey() && !!window.RTCPeerConnection && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && Date.now() - rtFailAt > 5 * 60000; }
  var RT = (function () {
    var pc = null, dc = null, mic = null, audio = null, idleT = null, maxT = null, failT = null, on = false, starting = false;
    function ui(s, label) { $('ai').setAttribute('data-s', s); $('aiState').textContent = label; }
    // No carro, o som dos alto-falantes volta pelo microfone e ela se interrompe sozinha. Enquanto ela fala, o microfone fica
    // fechado (a não ser que "Permitir interromper" esteja ligado); reabre logo depois que ela termina.
    var micT = null;
    function micOn(v) { if (!v && rtBarge()) return; try { if (mic) mic.getAudioTracks().forEach(function (k) { k.enabled = v; }); } catch (e) {} }
    function bump() { clearTimeout(idleT); idleT = setTimeout(function () { stop(); }, 30000); }   // 30 s sem ninguém falar: encerra (a conversa aberta custa)
    function stop() {
      on = false; starting = false; clearTimeout(idleT); clearTimeout(maxT); clearTimeout(failT);
      try { if (dc) dc.close(); } catch (e) {} try { if (mic) mic.getTracks().forEach(function (k) { k.stop(); }); } catch (e) {} try { if (pc) pc.close(); } catch (e) {}
      pc = dc = mic = null; if (audio) { try { audio.srcObject = null; } catch (e) {} }
      fanTalkOff(); $('ai').classList.remove('on'); $('ai').classList.remove('rt'); $('dkVoice').classList.remove('on');
    }
    function fail(msg) { stop(); rtFailAt = Date.now(); toast('Conversa em tempo real indisponível: ' + msg); setTimeout(function () { AI.listen(); }, 300); }
    function send(o) { try { if (dc && dc.readyState === 'open') dc.send(JSON.stringify(o)); } catch (e) {} }
    function onMsg(e) {
      var m; try { m = JSON.parse(e.data); } catch (x) { return; } var ty = m.type || '';
      if (ty === 'input_audio_buffer.speech_started') { ui('listen', 'Ouvindo'); bump(); }
      else if (ty === 'input_audio_buffer.speech_stopped') { ui('think', 'Pensando'); bump(); }
      else if (ty === 'output_audio_buffer.started') { ui('speak', 'Respondendo'); bump(); micOn(false); }
      else if (ty === 'output_audio_buffer.stopped' || ty === 'output_audio_buffer.cleared') { ui('listen', 'Ouvindo'); bump(); clearTimeout(micT); micT = setTimeout(function () { micOn(true); }, 350); }
      else if (ty === 'response.done') {
        var out = (m.response && m.response.output) || [], called = false, bye = false;
        out.forEach(function (it) { if (!it || it.type !== 'function_call') return; var args = {}; try { args = JSON.parse(it.arguments || '{}'); } catch (x) {}
          var res = 'feito';
          if (it.name === 'estado_do_carro') res = carContext();
          else if (it.name === 'encerrar_conversa') { bye = true; res = 'conversa encerrada'; }
          else { try { runTool({ name: it.name, input: args }); } catch (x) { res = 'não foi possível'; } }
          send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: it.call_id, output: res } }); if (it.name !== 'encerrar_conversa') called = true; });
        if (bye) setTimeout(stop, 2600); else if (called) send({ type: 'response.create' });
        bump();
      }
      else if (ty === 'error') { var em = (m.error && m.error.message) || 'erro'; if (!/cancel/i.test(em)) toast('Assistente: ' + em.slice(0, 90)); }
    }
    function connect(key) {
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (s) {
        if (!starting) { s.getTracks().forEach(function (k) { k.stop(); }); throw new Error('cancelado'); }
        mic = s; pc = new RTCPeerConnection();
        if (!audio) { audio = document.createElement('audio'); audio.autoplay = true; audio.setAttribute('playsinline', ''); document.body.appendChild(audio); }
        pc.ontrack = function (ev) { audio.srcObject = ev.streams[0]; var p = audio.play(); if (p && p.catch) p.catch(function () {}); };
        pc.addTrack(s.getTracks()[0], s);
        dc = pc.createDataChannel('oai-events'); dc.onmessage = onMsg;
        dc.onopen = function () { clearTimeout(failT); starting = false; on = true; ui('listen', 'Ouvindo'); snd('listen'); bump(); maxT = setTimeout(stop, 6 * 60000); };
        pc.oniceconnectionstatechange = function () { if (pc && (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') && on) { stop(); toast('A conversa caiu'); } };
        return pc.createOffer();
      }).then(function (o) { return pc.setLocalDescription(o); }).then(function () {
        return fetch('https://api.openai.com/v1/realtime/calls', { method: 'POST', body: pc.localDescription.sdp, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/sdp' } });
      }).then(function (r) { if (!r.ok) throw new Error('o serviço respondeu ' + r.status); return r.text(); })
        .then(function (sdp) { return pc.setRemoteDescription({ type: 'answer', sdp: sdp }); })
        .catch(function (e) { if (e && e.message === 'cancelado') return; fail(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'microfone não liberado para o app' : e && e.name === 'NotFoundError' ? 'a central não tem microfone disponível' : (e && e.message) || 'falhou'); });
    }
    function start() {
      if (on || starting) { stop(); return; }
      starting = true; try { paintKey(); } catch (e) {} $('ai').classList.add('nocap'); $('ai').classList.add('rt'); $('ai').classList.add('on'); $('dkVoice').classList.add('on');
      $('aiQ').textContent = ''; $('aiA').textContent = ''; ui('think', 'Conectando'); fanTalkOn(); call('stopSpeak');
      failT = setTimeout(function () { fail('demorou para conectar'); }, 12000);
      window.onRealtimeToken = function (r) { if (!starting) return; if (!r || !r.value) { fail((r && r.error) || 'sem resposta'); return; } connect(r.value); };
      if (!MV().realtimeToken(carContext(), aiName || '')) fail('falta a chave da OpenAI');
    }
    return { start: start, stop: stop, active: function () { return on || starting; } };
  })();
  $('dkVoice').addEventListener('click', function () { if (RT.active()) { RT.stop(); return; } if (rtCan()) RT.start(); else AI.listen(); });
  $('aiX').addEventListener('click', function () { if (RT.active()) RT.stop(); AI.close(); });
  // sem chave do Claude: o próprio cartão oferece o atalho para colar, sem precisar achar no menu
  function paintKey() { $('ai').classList.toggle('nokey', !!MV().hasAssistantKey && !MV().hasAssistantKey()); $('ai').classList.toggle('novoice', !!MV().hasVoiceKey && !MV().hasVoiceKey()); $('aiRKeys').style.display = ($('ai').classList.contains('nokey') || $('ai').classList.contains('novoice')) && MV().receiveKeys ? 'block' : 'none'; }
  $('aiRKeys').addEventListener('click', function () { AI.hold(); if (!call('receiveKeys')) toast('Disponível no aplicativo instalado'); });
  $('aiVKey').addEventListener('click', function () { AI.hold(); if (!call('setVoiceKey')) toast('Disponível no aplicativo instalado'); });
  $('aiKey').addEventListener('click', function () { AI.hold(); if (!call('setAssistantKey')) toast('Disponível no aplicativo instalado'); });
  $('aiForm').addEventListener('submit', function (e) { e.preventDefault(); var v = $('aiIn').value.trim(); if (!v) return; $('aiIn').value = ''; $('aiIn').blur(); AI.heard(v); });
  $('aiIn').addEventListener('focus', function () { AI.hold(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    if (!call(b.getAttribute('data-act'))) toast('Disponível no carro');
  });

  // ---------- cartões embaixo do carro ----------
  var track = $('track'), cards = [].slice.call(track.children), dots = $('dots');
  cards.forEach(function () { dots.appendChild(document.createElement('b')); });
  function markDot() {
    var i = Math.round(track.scrollLeft / (track.clientWidth || 1));
    [].forEach.call(dots.children, function (d, k) { d.classList.toggle('on', k === i); });
  }
  track.addEventListener('scroll', function () { clearTimeout(markDot._t); markDot._t = setTimeout(markDot, 60); });
  function showCard(name) {
    var i = cards.findIndex(function (c) { return c.getAttribute('data-card') === name; });
    if (i >= 0) { track.scrollTo({ left: cards[i].offsetLeft - cards[0].offsetLeft, behavior: 'smooth' }); setTimeout(markDot, 400); }
  }

  // ---------- Automações: cada uma liga e desliga na aba Automações. O app só mexe no som do aparelho e no ar. ----------
  var AUTO = [['mvAuDuck', 'Baixar a música na ré', 'Volta ao normal ao sair da ré', true],
    ['mvAuFanTalk', 'Baixar a ventilação ao falar com a assistente', 'Para o microfone ouvir melhor; volta quando ela termina', true],
    ['mvAuHot', 'Calor acima de 28°: ventilação forte por 2 minutos', 'Ao ligar o carro, com o ar ligado; depois volta ao nível anterior', false],
    ['mvAuRest', 'Tela de descanso na recarga', 'Depois de 5 minutos sem toque: só %, potência e tempo, em letra grande', true],
    ['mvAu80', 'Avisar quando a bateria chegar a 80%', 'Som e voz, uma vez por recarga', true],
    ['mvAuTrip', 'Resumo ao estacionar', 'Distância, tempo e consumo por 8 segundos', true],
    ['mvAuDoor', 'Saída segura: avisar o que vem por trás ao estacionar', 'A câmera traseira olha por 40 segundos depois de pôr em P; depois desliga', true],
    ['mvAuBack', 'Voltar sozinho depois de abrir o Spotify', 'O MINI VISION retorna à frente após o tempo escolhido', true],
    ['mvAuPlug', 'Lembrar de plugar em casa com menos de 30%', 'Ao estacionar em casa sem conectar o cabo', true],
    ['mvAuTyre', 'Avisar pneu perdendo pressão aos poucos', 'Compara cada pneu com os outros ao longo da semana', true]];
  function au(k) { var def = false, i; for (i = 0; i < AUTO.length; i++) if (AUTO[i][0] === k) def = AUTO[i][3]; try { var v = localStorage.getItem(k); return v == null ? def : v === '1'; } catch (e) { return def; } }
  // passos de ventilação e de temperatura em fila: o carro aceita um passo por vez
  var stepQ = { acFan: 0, acTemp: 0 }, stepT = null;
  function steps(kind, n) { stepQ[kind] += n; if (stepT) return;
    (function go() { var k = stepQ.acFan ? 'acFan' : stepQ.acTemp ? 'acTemp' : null; if (!k) { stepT = null; return; }
      var s = stepQ[k] > 0 ? 1 : -1; stepQ[k] -= s; call(k, s);
      if (k === 'acFan' && last.fan) { last.fan = Math.max(1, Math.min(7, last.fan + s)); $('fanLv').textContent = last.fan; }
      stepT = setTimeout(go, 1100); })(); }
  var fanTalk = 0;
  function fanTalkOn() { if (fanTalk || !au('mvAuFanTalk') || !MV().acFan || !last.acOn || !(last.fan > 2)) return; fanTalk = last.fan - 2; steps('acFan', -fanTalk); }
  function fanTalkOff() { if (fanTalk) { steps('acFan', fanTalk); fanTalk = 0; } }
  // pneus: guarda a primeira leitura de cada dia e compara cada pneu com a média dos outros (calor e frio mexem nos quatro juntos)
  var tyreLog = {}; try { tyreLog = JSON.parse(localStorage.getItem('mvTyreLog') || '{}') || {}; } catch (e) {}
  var TYRE_N = ['dianteiro esquerdo', 'dianteiro direito', 'traseiro esquerdo', 'traseiro direito'];
  function tyreTrend() { var days = Object.keys(tyreLog).sort(); if (days.length < 2) return null;
    var cur = tyreLog[days[days.length - 1]], i0 = Math.max(0, days.length - 8), old = tyreLog[days[i0]], df = cur.map(function (v, i) { return v - old[i]; }), thr = cur[0] > 50 ? 14 : 2, bad = -1;
    df.forEach(function (v, i) { var o = 0; df.forEach(function (x, j) { if (j !== i) o += x / 3; }); if (v - o <= -thr && (bad < 0 || v < df[bad])) bad = i; });
    return { df: df, bad: bad, days: days.length - 1 - i0, kpa: cur[0] > 50 }; }
  function tyreTick(d) { if (d.pFL == null || d.pFR == null || d.pRL == null || d.pRR == null || window._demoOn) return;
    var n = new Date(), day = n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2); if (tyreLog[day]) return;
    tyreLog[day] = [d.pFL, d.pFR, d.pRL, d.pRR]; var ks = Object.keys(tyreLog).sort(); while (ks.length > 12) delete tyreLog[ks.shift()];
    try { localStorage.setItem('mvTyreLog', JSON.stringify(tyreLog)); } catch (e) {}
    var tr = tyreTrend(); if (tr && tr.bad >= 0 && au('mvAuTyre') && window.MVCopilot) setTimeout(function () { MVCopilot.fire('tyreSlow', 2, 'Pneu ' + TYRE_N[tr.bad] + ' perdendo pressão aos poucos. Vale calibrar.', 600); }, 9000); }
  // ---------- Onde estacionei, casa e lembrete de plugar ----------
  var parked = null, homePos = null; try { parked = JSON.parse(localStorage.getItem('mvParked') || 'null'); homePos = JSON.parse(localStorage.getItem('mvHomePos') || 'null'); } catch (e) {}
  function setHome(lat, lon) { homePos = { lat: lat, lon: lon }; try { localStorage.setItem('mvHomePos', JSON.stringify(homePos)); } catch (e) {} }
  function metersTo(p) { var g = window._gps; if (!g || !p) return null; var x = (p.lon - g.lon) * 111320 * Math.cos(g.lat * Math.PI / 180), y = (p.lat - g.lat) * 110540; return Math.sqrt(x * x + y * y); }
  var plugT = null;
  function onParked() { var g = window._gps; if (!g || window._demoOn) return;
    var inf = window.MVStreets ? MVStreets.info() : null; parked = { lat: g.lat, lon: g.lon, t: Date.now(), name: (inf && inf.name) || '' };
    try { localStorage.setItem('mvParked', JSON.stringify(parked)); } catch (e) {}
    clearTimeout(plugT); var dh = metersTo(homePos);
    if (au('mvAuPlug') && dh != null && dh < 150) plugT = setTimeout(function () { if (state === 'park' && !last.plugged && !last.charging && last.soc != null && last.soc < 30) { alertBar('Bateria em ' + Math.round(last.soc) + '%. Lembre de plugar o carro.', 2); snd('warn'); call('speak', 'Bateria em ' + Math.round(last.soc) + ' por cento. Lembre de plugar o carro.'); } }, 25000); }
  function ago(ts) { var m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'agora há pouco' : m < 60 ? 'há ' + m + ' min' : m < 1440 ? 'há ' + Math.floor(m / 60) + ' h' : 'há ' + Math.floor(m / 1440) + (m < 2880 ? ' dia' : ' dias'); }
  // ---------- Revisões: lembretes por quilometragem e por tempo. Os intervalos são ajustáveis; confira no manual. ----------
  var SVC = [['rev', 'Revisão na concessionária', 20000, 12], ['rod', 'Rodízio dos pneus', 10000, 0], ['cab', 'Filtro de cabine', 20000, 12], ['fre', 'Fluido de freio', 0, 24], ['cal', 'Calibragem dos pneus', 0, 1]];
  var svc = {}; try { svc = JSON.parse(localStorage.getItem('mvSvc') || '{}') || {}; } catch (e) {}
  function svcSave() { try { localStorage.setItem('mvSvc', JSON.stringify(svc)); } catch (e) {} }
  function svcOf(s) { var o = svc[s[0]] || {}; return { km: o.km != null ? o.km : s[2], mo: o.mo != null ? o.mo : s[3], doneKm: o.doneKm, doneT: o.doneT }; }
  function svcDue(s) { var o = svcOf(s), odo = last.odo, r = { kmLeft: null, daysLeft: null, set: o.doneT != null };
    if (!r.set) return r;
    if (o.km && odo != null && o.doneKm != null) r.kmLeft = o.doneKm + o.km - odo;
    if (o.mo) r.daysLeft = Math.round((o.doneT + o.mo * 30.44 * 86400000 - Date.now()) / 86400000);
    r.late = (r.kmLeft != null && r.kmLeft <= 0) || (r.daysLeft != null && r.daysLeft <= 0); r.soon = !r.late && ((r.kmLeft != null && r.kmLeft <= 500) || (r.daysLeft != null && r.daysLeft <= (o.mo <= 1 ? 3 : 15)));
    return r; }
  function svcTxt(r) { if (!r.set) return 'sem data registrada'; var a = [];
    if (r.kmLeft != null) a.push(r.kmLeft > 0 ? 'faltam ' + r.kmLeft.toLocaleString('pt-BR') + ' km' : 'passou ' + Math.abs(r.kmLeft).toLocaleString('pt-BR') + ' km');
    if (r.daysLeft != null) a.push(r.daysLeft > 60 ? 'faltam ' + Math.round(r.daysLeft / 30) + ' meses' : r.daysLeft > 0 ? 'faltam ' + r.daysLeft + (r.daysLeft === 1 ? ' dia' : ' dias') : r.daysLeft === 0 ? 'vence hoje' : 'venceu há ' + Math.abs(r.daysLeft) + ' dias');
    return a.join(' · ') || 'registrado'; }
  var svcSaid = false;
  function svcTick() { if (svcSaid || !window.MVCopilot || window._demoOn) return; svcSaid = true;
    setTimeout(function () { var due = SVC.map(function (s) { return [s, svcDue(s)]; }).filter(function (x) { return x[1].late || x[1].soon; })[0];
      if (due) MVCopilot.fire('svc', 1, due[0][1] + ': ' + svcTxt(due[1]) + '.', 600); }, 20000); }
  // ---------- Modo limpeza: a tela ignora toques para passar o pano. Sai segurando o dedo por 3 segundos. ----------
  var cleanT = null, cleanOn = false;
  function cleanSet(v) { cleanOn = v; $('clean').classList.toggle('on', v); $('clean').classList.remove('hold'); clearTimeout(cleanT); if (v) closeSheet(); }
  (function () { var el = $('clean');
    function down(e) { e.preventDefault(); el.classList.add('hold'); clearTimeout(cleanT); cleanT = setTimeout(function () { cleanSet(false); snd('tap'); }, 3000); }
    function up() { el.classList.remove('hold'); clearTimeout(cleanT); }
    el.addEventListener('touchstart', down, { passive: false }); el.addEventListener('touchend', up); el.addEventListener('touchcancel', up); el.addEventListener('mousedown', down); el.addEventListener('mouseup', up); el.addEventListener('mouseleave', up); })();
  // números que rolam em vez de pular
  var rollCur = {}, rollTo = {}, rollI = null;
  function roll(id, v) { if (rollCur[id] == null || Math.abs(v - rollCur[id]) <= 1) { rollCur[id] = rollTo[id] = v; $(id).textContent = v; return; }
    rollTo[id] = v; if (rollI) return;
    rollI = setInterval(function () { var busy = false; for (var k in rollTo) { var c = rollCur[k], g = rollTo[k]; if (c === g) continue; c += (g > c ? 1 : -1) * Math.max(1, Math.round(Math.abs(g - c) / 4)); rollCur[k] = c; $(k).textContent = c; if (c !== g) busy = true; }
      if (!busy) { clearInterval(rollI); rollI = null; } }, 45); }
  // resumo ao estacionar
  var sumT = null;
  function tripSummary(tp) { if (!au('mvAuTrip') || !tp || tp.km < 0.3) return;
    var min = Math.max(1, Math.round((Date.now() - tp.t0) / 60000)), drop = (tp.soc0 != null && last.soc != null) ? Math.max(0, tp.soc0 - last.soc) : 0, kwh = drop * BATT_KWH / 100;
    function it(a, b) { return '<div><b>' + a + '</b><span>' + b + '</span></div>'; }
    $('tripSum').innerHTML = '<small>Viagem concluída</small><div class="tsrow">' + it(tp.km.toFixed(1).replace('.', ',') + ' km', 'distância') + it(dur(min), 'tempo') +
      (drop >= 1 ? it('−' + Math.round(drop) + '%', 'bateria') : '') + (drop >= 2 && tp.km >= 3 ? it('≈ ' + (kwh / tp.km * 100).toFixed(1).replace('.', ',') + ' kWh/100', 'consumo') : '') +
      (drop >= 1 && chgPrice ? it('≈ ' + money(kwh * chgPrice), 'custo') : '') + '</div>';
    $('tripSum').classList.add('on'); clearTimeout(sumT); sumT = setTimeout(function () { $('tripSum').classList.remove('on'); }, 8000); }
  // tela de descanso na recarga
  var lastTouch = Date.now(), restOn = false;
  ['touchstart', 'mousedown'].forEach(function (ev) { document.addEventListener(ev, function () { lastTouch = Date.now(); if (restOn) restSet(false); }, true); });
  function restSet(v) { if (v === restOn) return; restOn = v; $('rest').classList.toggle('on', v); if (has3d && Car3D.setPaused) Car3D.setPaused(v); }
  window._restNow = function () { lastTouch = 0; };
  function restTick(d, soc) { var want = state === 'charge' && !!d.charging && au('mvAuRest') && Date.now() - lastTouch > 5 * 60000 && !$('sheet').classList.contains('on');
    if (want) { $('restPct').textContent = soc == null ? '--' : soc; $('restInfo').textContent = (chgPowerTxt(d) || '') + (d.chargeRestMin > 0 ? ' · faltam ' + rest(d.chargeRestMin) + (chgEndClock(d.chargeRestMin) ? ' · termina às ' + chgEndClock(d.chargeRestMin) : '') : ''); }
    restSet(want); }
  // arrastar o dedo no rodapé: cada 44 px é um passo. Serve para acertar sem olhar.
  function swipe(el, fn) { var x0 = null, acc = 0;
    function start(x) { x0 = x; acc = 0; } function move(x) { if (x0 == null) return; var dx = x - x0; while (Math.abs(dx - acc) >= 44) { var s = dx - acc > 0 ? 1 : -1; acc += s * 44; el._swiped = Date.now(); fn(s); } } function end() { x0 = null; }
    el.addEventListener('touchstart', function (e) { start(e.touches[0].clientX); }, { passive: true }); el.addEventListener('touchmove', function (e) { move(e.touches[0].clientX); }, { passive: true }); el.addEventListener('touchend', end);
    el.addEventListener('mousedown', function (e) { start(e.clientX); }); document.addEventListener('mousemove', function (e) { move(e.clientX); }); document.addEventListener('mouseup', end); }
  var swipeN = 0, swipeT = null;
  function swipeSay(kind, s) { swipeN += s; clearTimeout(swipeT); swipeT = setTimeout(function () { swipeN = 0; }, 1500);
    toast(kind === 'acTemp' ? 'Temperatura ' + (swipeN > 0 ? '+' : '') + swipeN + (Math.abs(swipeN) === 1 ? ' passo' : ' passos') : 'Ventilação ' + (swipeN > 0 ? '+' : '') + swipeN); }

  // ---------- folha de controles (abre sobre o mapa) ----------
  var last = {}, tab = 'controls';
  var PATHS = ['#3e6ae1', '#19b6a6', '#f2f3f5', '#f0a030', '#8a5cf6'], pathColor = PATHS[0];
  try { pathColor = localStorage.getItem('mvPath') || pathColor; } catch (e) {}
  var aerial = true; try { aerial = localStorage.getItem('mvAerial') !== '0'; } catch (e) {}
  var portSide = 'FR'; try { portSide = localStorage.getItem('mvPort') || 'FR'; } catch (e) {}
  var TABS = [['controls', 'car', 'Controles'], ['nav', 'pin', 'Navegar'], ['charge', 'bolt', 'Recarga'], ['tyres', 'tyre', 'Pneus'], ['climate', 'fan', 'Clima'], ['service', 'wrench', 'Revisões'], ['auto', 'flow', 'Automações'], ['system', 'gear', 'Sistema']];
  TABS.forEach(function (t) {
    var b = document.createElement('button'); b.innerHTML = '<i data-ic="' + t[1] + '"></i><span>' + t[2] + '</span>'; b.setAttribute('data-tab', t[0]);
    b.addEventListener('click', function () { openSheet(t[0]); }); $('smenu').appendChild(b);
  });
  var finderQ = '', finderRes = [], finderMsg = '';
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  // busca de endereço no OpenStreetMap (Nominatim), priorizando o que fica perto do carro
  function geocode(q, done) {
    var g = window._gps, u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=br&accept-language=pt-BR&q=' + encodeURIComponent(q);
    if (g) u += '&viewbox=' + (g.lon - 0.6) + ',' + (g.lat + 0.6) + ',' + (g.lon + 0.6) + ',' + (g.lat - 0.6);
    fetch(u).then(function (r) { return r.json(); }).then(function (a) {
      done((a || []).map(function (x) { var la = parseFloat(x.lat), lo = parseFloat(x.lon), km = '';
        if (g) { var dx = (lo - g.lon) * 111.32 * Math.cos(g.lat * Math.PI / 180), dy = (la - g.lat) * 110.54, d = Math.sqrt(dx * dx + dy * dy); km = (d < 10 ? d.toFixed(1).replace('.', ',') : Math.round(d)) + ' km'; }
        return { lat: la, lon: lo, label: String(x.display_name || '').split(',').slice(0, 3).join(','), km: km }; }));
    }).catch(function () { done(null); });
  }
  var recents = []; try { recents = JSON.parse(localStorage.getItem('mvRecents') || '[]'); } catch (e) {}
  function goTo(dest) { if (!window.MVNav) return; closeSheet(); if (window.MVWelcome) MVWelcome.close();
    if (dest && dest.label && dest.label !== 'Casa') { recents = [{ lat: dest.lat, lon: dest.lon, label: dest.label }].concat(recents.filter(function (r) { return r.label !== dest.label; })).slice(0, 4); try { localStorage.setItem('mvRecents', JSON.stringify(recents)); } catch (e) {} }
    MVNav.start(dest); }
  function goHome(fail) { geocode('Rua 3500, 97, Balneário Camboriú', function (res) { if (res && res.length) goTo({ lat: res[0].lat, lon: res[0].lon, label: 'Casa' }); else fail(res == null ? 'Sem conexão para localizar o endereço.' : 'Não achei o endereço de casa no mapa.'); }); }
  function runFind() {
    var el = $('finderIn'); finderQ = el ? el.value.trim() : finderQ; if (!finderQ) return;
    if (el) el.blur();   // recolhe o teclado para a lista aparecer inteira
    finderMsg = 'Buscando…'; finderRes = []; renderSheet();
    geocode(finderQ, function (res) { finderRes = res || []; finderMsg = res == null ? 'Sem conexão para buscar.' : (res.length ? '' : 'Nada encontrado. Tente com a cidade junto.'); if (tab === 'nav') renderSheet(); });
  }
  var fmt = function (v, u, n) { return v == null ? '--' : (typeof v === 'number' ? v.toFixed(n || 0) : v) + (u || ''); };
  // o carro informa em kPa; a tela mostra em psi (libras), que é como se calibra no posto
  var psi = function (v) { return v == null ? '--' : (v > 50 ? '' + Math.round(v * 0.145038) : v.toFixed(1)); };
  // trava: o carro informa 1 = destravada e 2 = travada. Qualquer porta destravada conta; sem leitura válida, o app não afirma nada.
  var lockState = function (d) { var v = ['lockFL', 'lockFR', 'lockRL', 'lockRR'].map(function (k) { return d[k]; }).filter(function (x) { return x === 1 || x === 2; });
    return !v.length ? null : v.some(function (x) { return x === 1; }) ? false : true; };
  var locked = function (d) { return lockState(d) === true; };
  var rest = function (m) { if (m == null) return '--'; var h = Math.floor(m / 60), r = m % 60; return (h ? h + ' h ' : '') + r + ' min'; };
  function tile(icon, title, sub, cls) { return '<div class="tile ' + (cls || '') + '"><i data-ic="' + icon + '"></i><b>' + title + '</b><small>' + sub + '</small></div>'; }
  // ---------- Sessão de recarga: o que entrou desde que o cabo foi ligado ----------
  var BATT_KWH = 38;   // bateria do Dolphin Mini (aproximado: a energia é estimada pela variação de %)
  var gasPrice = 6.2; try { gasPrice = parseFloat(localStorage.getItem('mvGasPrice') || '6.2') || 6.2; } catch (e) {}
  var chg = null, chgHist = [], chgPrice = 0, chgWas = false, chgDoneSaid = false;
  try { chg = JSON.parse(localStorage.getItem('mvChgNow') || 'null'); chgHist = JSON.parse(localStorage.getItem('mvChgHist') || '[]'); chgPrice = parseFloat(localStorage.getItem('mvChgPrice') || '0') || 0; } catch (e) {}
  function chgSave() { try { localStorage.setItem('mvChgNow', JSON.stringify(chg)); localStorage.setItem('mvChgHist', JSON.stringify(chgHist.slice(0, 60))); } catch (e) {} }
  function chgStats(c) {
    if (!c || c.soc0 == null || c.soc1 == null) return null;
    var gain = Math.max(0, c.soc1 - c.soc0), kwh = gain * BATT_KWH / 100, min = Math.max(0, Math.round(((c.t1 || Date.now()) - c.t0) / 60000));
    return { gain: gain, kwh: kwh, min: min, km: (c.r0 != null && c.r1 != null) ? Math.max(0, c.r1 - c.r0) : null, cost: chgPrice ? kwh * chgPrice : null, peak: c.peak || 0 };
  }
  function dur(m) { return m >= 60 ? Math.floor(m / 60) + ' h ' + ('0' + (m % 60)).slice(-2) : m + ' min'; }
  function money(v) { return 'R$ ' + v.toFixed(2).replace('.', ','); }
  function kwhTxt(v) { return v.toFixed(1).replace('.', ',') + ' kWh'; }
  function chgLine(st) { return st ? '+' + st.gain + '% · ' + (st.km != null ? '+' + st.km + ' km · ' : '') + kwhTxt(st.kwh) + (st.cost != null ? ' · ' + money(st.cost) : '') : ''; }
  function chgEndClock(restMin) { if (!(restMin > 0)) return ''; var t = new Date(Date.now() + restMin * 60000); return ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2); }
  function chgTick(d, soc) {
    var plugged = !!(d.plugged || d.charging), now = Date.now();
    if (plugged && soc != null) {
      // sessão guardada de outra recarga (mais de 20 min sem atualizar, ou bateria abaixo do início): começa outra
      if (chg && (now - (chg.t1 || chg.t0) > 20 * 60000 || soc < chg.soc0 - 1)) { chgHist.unshift(chg); chg = null; }
      if (!chg) { chg = { t0: now, soc0: soc, r0: d.rangeKm, peak: 0, type: d.chargeType }; chgDoneSaid = false; }
      chg.t1 = now; chg.soc1 = soc; chg.r1 = d.rangeKm; if (d.charging && d.chargePower > chg.peak) chg.peak = d.chargePower;
      if (chgWas && !d.charging && soc >= 99 && !chgDoneSaid) { chgDoneSaid = true; snd('charge'); toast('Recarga concluída · ' + chgLine(chgStats(chg))); }
      if (d.charging && soc >= 80 && chg.soc0 < 80 && !chg.said80 && au('mvAu80')) { chg.said80 = 1; snd('charge'); toast('Bateria em 80%'); call('speak', 'Bateria em oitenta por cento.'); }
      chgWas = !!d.charging; chgSave();
    } else if (!plugged && chg) {
      var st = chgStats(chg); if (st && (st.gain > 0 || st.min >= 5)) { chgHist.unshift(chg); toast('Recarga encerrada · ' + chgLine(st)); }
      chg = null; chgWas = false; chgSave();
    }
  }

  // quando o carro diz que carrega mas informa potência zero, estima pela bateria que falta e pelo tempo restante
  function chgPowerTxt(d) {
    if (!d.charging) return null;
    if (d.chargePower > 0.1) return fmt(d.chargePower, ' kW', 1).replace('.', ',');
    if (d.soc != null && d.chargeRestMin > 0) return '≈ ' + ((100 - d.soc) / 100 * BATT_KWH / (d.chargeRestMin / 60)).toFixed(1).replace('.', ',') + ' kW';
    return '-- kW';
  }
  var showReport = false;
  function row(a, b) { return '<div class="rowi"><span>' + a + '</span><span>' + b + '</span></div>'; }
  var VIEWS = {
    controls: function (d) {
      var lk = locked(d), lights = d.dayLight === 1 || d.dayLight === 2;
      return '<h2>Controles</h2><div class="tiles">' +
        tile(lk ? 'lock' : 'unlock', 'Portas', lockState(d) == null ? 'Sem leitura' : lk ? 'Travadas' : 'Destravadas', lockState(d) === false ? 'warn' : '') +
        tile('sun', 'Faróis', lights ? 'Ligados' : 'Desligados', lights ? 'on' : '') +
        tile('belt', 'Cinto do motorista', d.beltDriver == null ? 'Sem leitura' : d.beltDriver ? 'Solto' : 'Afivelado', d.beltDriver ? 'warn' : '') +
        tile('drop', 'Limpador', d.wiper ? 'Ligado' : 'Desligado', d.wiper ? 'on' : '') +
        tile('fan', 'Ar-condicionado', d.acOn ? fmt(d.acSet, '°', 1) : 'Desligado', d.acOn ? 'on' : '') +
        tile('plug', 'Cabo de recarga', d.plugged ? 'Conectado' : 'Desconectado', d.plugged ? 'on' : '') +
        '</div><div class="rowi"><span>Modo silencioso</span><span class="seg"><button data-quiet="1" class="' + (window.MVSound && MVSound.quiet() ? 'on' : '') + '">' + (window.MVSound && MVSound.quiet() ? 'Ligado' : 'Desligado') + '</button></span></div>' +
        '<div class="rowi"><span>Limpar a tela</span><span class="seg"><button data-clean="1">Travar toques</button></span></div>' +
        '<p class="note">No modo silencioso os avisos leves tocam baixinho; os de perigo continuam no volume normal.</p>' +
        '<p class="note">Esta tela mostra o estado do carro. O MINI VISION só envia comandos ao ar-condicionado; travas e vidros ficam com o carro.</p>';
    },
    nav: function () {
      var on = window.MVNav && MVNav.isActive();
      return '<h2>Navegar</h2><div class="finder"><input id="finderIn" type="search" placeholder="Rua, lugar ou cidade" autocomplete="off" value="' + esc(finderQ) + '"><button data-find="1">Buscar</button></div>' +
        '<div class="rows">' + (on ? '<div class="rowi rowb" role="button" data-go="stop"><span>Encerrar a rota atual</span><span>parar</span></div>' : '') +
        finderRes.map(function (r, i) { return '<div class="rowi rowb" role="button" data-res="' + i + '"><span>' + esc(r.label) + '</span><span>' + esc(r.km) + '</span></div>'; }).join('') +
        (finderMsg ? '<div class="rowi"><span>' + esc(finderMsg) + '</span><span></span></div>' : '') +
        '<div class="rowi rowb" role="button" data-go="home"><span>Casa</span><span>Rua 3500, 97</span></div>' +
        (parked ? '<div class="rowi rowb" role="button" data-go="parked"><span>Onde estacionei' + (parked.name ? ' · ' + esc(parked.name) : '') + '</span><span>' + ago(parked.t) + '</span></div>' : '') +
        '<div class="rowi rowb" role="button" data-go="maps"><span>Abrir o Google Maps</span><span>com trânsito</span></div></div>' +
        '<p class="note">A rota é traçada pelo mapa aberto, sem informação de trânsito. Para trânsito ao vivo, use o Google Maps.</p>';
    },
    charge: function (d) {
      return '<h2>Recarga</h2><div class="big">' + fmt(d.soc) + '<small>%</small></div><div class="rows" style="margin-top:1.200em">' +
        row('Autonomia', fmt(d.rangeKm, ' km')) + row('Estado', d.charging ? 'Carregando' : d.plugged ? 'Cabo conectado' : 'Desconectado') +
        row('Potência', chgPowerTxt(d) || '--') + row('Tempo restante', d.charging ? rest(d.chargeRestMin) : '--') +
        (d.charging && chgEndClock(d.chargeRestMin) ? row('Termina às', chgEndClock(d.chargeRestMin)) : '') + '</div>' +
        (function () { var st = chgStats(chg); if (!st) return '';
          return '<h3>Esta recarga</h3><div class="rows">' + row('Entrou', '+' + st.gain + '% · ' + kwhTxt(st.kwh)) + (st.km != null ? row('Autonomia ganha', '+' + st.km + ' km') : '') +
            row('Tempo ligado', dur(st.min)) + (st.peak ? row('Pico de potência', fmt(st.peak, ' kW', 1)) : '') + (st.cost != null ? row('Custo estimado', money(st.cost)) : '') + '</div>'; })() +
        '<h3>Preço da energia</h3><div class="rows"><div class="rowi"><span>R$ por kWh</span><span class="seg"><button data-price="-1">‹</button><button class="on">' + (chgPrice ? chgPrice.toFixed(2).replace('.', ',') : 'não definido') + '</button><button data-price="1">›</button></span></div></div>' +
        (function () { var n = new Date(), kwh = 0, km = 0, cnt = 0; chgHist.concat(chg ? [chg] : []).forEach(function (c) { var t = new Date(c.t0); if (t.getMonth() !== n.getMonth() || t.getFullYear() !== n.getFullYear()) return; var st = chgStats(c); if (!st || !st.kwh) return; cnt++; kwh += st.kwh; km += st.km != null && st.km > 0 ? st.km : st.kwh / 0.105; });
          var head = '<h3>Economia contra gasolina</h3><div class="rows"><div class="rowi"><span>Gasolina, R$ por litro</span><span class="seg"><button data-gas="-1">‹</button><button class="on">' + gasPrice.toFixed(2).replace('.', ',') + '</button><button data-gas="1">›</button></span></div>';
          if (!cnt) return head + '</div><p class="note">Aparece aqui depois da primeira recarga do mês registrada pelo app.</p>';
          var gas = km / 12 * gasPrice, el = chgPrice ? kwh * chgPrice : null;
          return head + row('Este mês', cnt + (cnt === 1 ? ' recarga · ' : ' recargas · ') + kwhTxt(kwh) + ' · ≈ ' + Math.round(km) + ' km') + row('Com gasolina custaria', '≈ ' + money(gas)) +
            (el != null ? row('Na tomada custou', '≈ ' + money(el)) + row('Economia', '≈ ' + money(Math.max(0, gas - el))) : row('Na tomada custou', 'defina o preço da energia acima')) + '</div>' +
            '<p class="note">Estimativa: carro a gasolina fazendo 12 km por litro, e só as recargas feitas com o app aberto.</p>'; })() +
        (chgHist.length ? '<h3>Últimas recargas</h3><div class="rows">' + chgHist.slice(0, 5).map(function (c) { var st = chgStats(c), t = new Date(c.t0);
          return row(('0' + t.getDate()).slice(-2) + '/' + ('0' + (t.getMonth() + 1)).slice(-2) + ' · ' + c.soc0 + '% → ' + c.soc1 + '%', st ? kwhTxt(st.kwh) + ' · ' + dur(st.min) + (st.cost != null ? ' · ' + money(st.cost) : '') : ''); }).join('') + '</div>' : '') +
        '<p class="note">A energia é estimada pela variação da bateria (' + BATT_KWH + ' kWh). O app só registra enquanto está aberto.</p>' +
        '<p class="note">Sinais do carro: tomada ' + (d.gunRaw == null ? '--' : d.gunRaw) + ' · estado ' + (d.chStateRaw == null ? '--' : d.chStateRaw) + ' · potência ' + (d.chargePower == null ? '--' : d.chargePower) + ' · tipo ' + (d.chargeType == null ? '--' : d.chargeType) + '</p>';
    },
    tyres: function (d) {
      var ok = !(d.tyre && d.tyre !== 0);
      return '<h2>Pneus</h2><div class="rows">' + row('Dianteiro esquerdo', psi(d.pFL)) + row('Dianteiro direito', psi(d.pFR)) +
        row('Traseiro esquerdo', psi(d.pRL)) + row('Traseiro direito', psi(d.pRR)) + row('Aviso do carro', ok ? 'Nenhum' : 'Verificar pressão') + '</div>' +
        (function () { var tr = tyreTrend(); if (!tr) return '<h3>Tendência</h3><p class="note">O app guarda a primeira leitura de cada dia. A partir de amanhã aparece aqui a variação de cada pneu.</p>';
          function dv(v) { if (tr.kpa) v = v * 0.145038; return (v > 0.05 ? '+' : v < -0.05 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ','); }
          return '<h3>Tendência · ' + tr.days + (tr.days === 1 ? ' dia' : ' dias') + '</h3><div class="rows">' + TYRE_N.map(function (n, i) { return row(n.charAt(0).toUpperCase() + n.slice(1), dv(tr.df[i]) + (i === tr.bad ? ' · perdendo pressão' : '')); }).join('') + '</div>'; })() +
        '<p class="note">Pressão em psi (libras), convertida do valor que o carro informa. Se aparecer "--", o carro não informou a pressão daquela roda.</p>';
    },
    service: function (d) {
      return '<h2>Revisões</h2><div class="rows">' + row('Hodômetro', d.odo != null ? d.odo.toLocaleString('pt-BR') + ' km' : 'o carro não informou') + '</div>' +
        '<div class="rows">' + SVC.map(function (s) { var o = svcOf(s), r = svcDue(s);
          return '<div class="rowi rule"><span><b>' + s[1] + '</b><small style="color:' + (r.late ? 'var(--red)' : r.soon ? 'var(--amber)' : '') + '">' + svcTxt(r) + '</small><small>a cada ' + [o.km ? o.km.toLocaleString('pt-BR') + ' km' : '', o.mo ? (o.mo === 1 ? '1 mês' : o.mo + ' meses') : ''].filter(Boolean).join(' ou ') + '</small></span>' +
            '<span class="seg">' + (s[2] ? '<button data-svk="' + s[0] + ',-1">− km</button><button data-svk="' + s[0] + ',1">+ km</button>' : '') + '<button data-svd="' + s[0] + '" class="on">Feito hoje</button></span></div>'; }).join('') + '</div>' +
        '<p class="note">Toque em "Feito hoje" quando fizer cada serviço: o app conta a partir daí e avisa ao ligar o carro quando estiver perto. Os intervalos são um ponto de partida; confira os do manual do seu carro e ajuste.</p>';
    },
    auto: function () {
      return '<h2>Automações</h2><p class="note">O carro reage sozinho ao contexto. Cada regra liga e desliga aqui.</p><div class="rows">' + AUTO.map(function (a) { var on = au(a[0]);
        var extra = (a[0] === 'mvAuBack' && MV().getReturnSeconds) ? '<button data-backsec="-5">‹</button><button>' + MV().getReturnSeconds() + ' s</button><button data-backsec="5">›</button>' : '';
        return '<div class="rowi rule"><span><b>' + a[1] + '</b><small>' + a[2] + '</small></span><span class="seg">' + extra + '<button data-au="' + a[0] + '" class="' + (on ? 'on' : '') + '">' + (on ? 'Ligada' : 'Desligada') + '</button></span></div>'; }).join('') + '</div>' +
        '<p class="note">As regras só mexem no volume do aparelho e na ventilação. Nenhuma toca em travas, vidros ou na condução.</p>';
    },
    climate: function (d) {
      return '<h2>Clima</h2><div class="big">' + (d.acOn ? fmt(d.acSet, '', 1) : '--') + '<small>°C</small></div><div class="rows" style="margin-top:1.200em">' +
        row('Ar-condicionado', d.acOn ? 'Ligado' : 'Desligado') + row('Ventilação', d.fan ? 'Nível ' + d.fan : '--') + row('Temperatura externa', fmt(d.outTemp, '°')) +
        '</div>' + (MV().acFan ?         '<div class="rowi"><span>Ventilação</span><span class="seg"><button data-ac="down">− Menos</button><button data-ac="up">+ Mais</button></span></div>' +
        '<p class="note">O app comanda a ventilação. Ligar o ar e a temperatura seguem pelos botões do carro; a tela acompanha.</p>'
        : '<p class="note">Somente leitura. Ajuste pelos botões físicos do carro; a tela acompanha.</p>');
    },
    system: function () {
      var CP = window.MVCopilot;
      if (showReport) { var rep = ''; try { rep = (MV().report && MV().report()) || 'Disponível no carro.'; } catch (e) { rep = 'Erro ao montar o relatório.'; }
        var m = /Chrome\/(\d+)/.exec(navigator.userAgent || '');
        return '<h2>Relatório</h2><p class="note">Tire uma foto desta tela inteira e me mande. Role se precisar.</p><pre class="rep">MINI VISION ' + esc(window.MV_VERSION || '') + ' · navegador ' + (m ? m[1] : '?') + '\nSeta (valor do carro): ' + (last.turnRaw == null ? '--' : last.turnRaw) + ' · fase do pisca: ' + (last.turnFlash == null ? '--' : last.turnFlash) + ' · o app entendeu: ' + (last.turnLight === 2 ? 'esquerda' : last.turnLight === 3 ? 'direita' : 'nenhuma') + ' · sensores: ' + (last.radar == null ? '--' : last.radar) + ' · hodômetro: ' + (last.odo == null ? '--' : last.odo) + '\nTravas (valor do carro, 1 = destravada, 2 = travada): ' + [last.lockFL, last.lockFR, last.lockRL, last.lockRR].map(function (x) { return x == null ? '--' : x; }).join(' ') + ' · cinto: ' + (last.beltRaw == null ? '--' : last.beltRaw) + '\n' + esc(rep) + '</pre><button class="btn" data-rep="0">Voltar</button>'; }
      return '<h2>Sistema</h2><div class="rows">' + row('MINI VISION', window.MV_VERSION || 'prévia') + row('Veículo', 'BYD Dolphin Mini') + row('Navegador interno', (function () { var m = /Chrome\/(\d+)/.exec(navigator.userAgent || ''); return m ? 'versão ' + m[1] : 'desconhecido'; })()) + '</div>' +
        '<div class="rowi"><span>Tomada de recarga</span><span class="seg"><button data-port="FR" class="' + (portSide === 'FR' ? 'on' : '') + '">Dianteira direita</button><button data-port="RL" class="' + (portSide === 'RL' ? 'on' : '') + '">Traseira esquerda</button></span></div>' +
        '<div class="rowi"><span>Assistente (Claude)</span><span class="seg"><button data-sys="setAssistantKey" class="' + (call('hasAssistantKey') && MV().hasAssistantKey ? 'on' : '') + '">' + (MV().hasAssistantKey && MV().hasAssistantKey() ? 'Conectado · trocar chave' : 'Configurar chave') + '</button></span></div>' +
        (function () { var has = !!(MV().hasVoiceKey && MV().hasVoiceKey()), cur = has && MV().getCloudVoice ? MV().getCloudVoice() : '';
          return '<div class="rowi"><span>Voz natural (OpenAI)</span><span class="seg"><button data-vkey="1" class="' + (has ? 'on' : '') + '">' + (has ? 'Conectada · trocar chave' : 'Colar a chave') + '</button></span></div>' +
            (has ? '<div class="rowi"><span>Timbre</span><span class="seg">' + [['marin', 'Marin'], ['coral', 'Coral'], ['shimmer', 'Shimmer'], ['sage', 'Sage']].map(function (v) { return '<button data-cvoz="' + v[0] + '" class="' + (cur === v[0] ? 'on' : '') + '">' + v[1] + '</button>'; }).join('') + '</span></div>' : ''); })() +
        (function () { var st = {}; try { st = JSON.parse((MV().permStatus && MV().permStatus()) || '{}'); } catch (e) {}
          if (st.gps === undefined) return '';
          function li(ok, name, extra) { return '<div class="rowi"><span>' + name + '</span><span style="color:' + (ok ? 'var(--green)' : 'var(--amber)') + '">' + (ok ? 'Liberado' : (extra || 'Falta liberar')) + '</span></div>'; }
          return '<h3>Liberações</h3><div class="rows">' + (MV().gpsStatus ? '<div class="rowi"><span>GPS agora</span><span style="max-width:62%;text-align:right;font-size:.86em;color:var(--tx2)">' + esc(MV().gpsStatus()) + '</span></div>' : '') + li(st.carro, 'Dados do carro') + li(st.gps, 'GPS (a via e a rota dependem dele)') + li(st.camera, 'Câmera') + li(st.mic, 'Microfone') +
            li(st.musica, 'Nome da música', 'A central bloqueia') + '</div>' +
            '<div class="rowi"><span>Pedir o que falta</span><span class="seg"><button data-sys="askPerms">Pedir agora</button><button data-sys="openAppPerms">Abrir permissões</button></span></div>'; })() +
        (MV().detectMs ? '<div class="rowi"><span>Detecção na via (experimental)</span><span class="seg"><button data-pref="detectOn" class="' + (MV().getBool('detectOn', false) ? 'on' : '') + '">' + (MV().getBool('detectOn', false) ? 'Ligada' : 'Desligada') + '</button><button>' + (MV().detectMs() ? MV().detectMs() + ' ms por ciclo' : 'só andando') + '</button></span></div>' : '') +
        (window.MVStreets && MVStreets.buildings ? '<div class="rowi"><span>Prédios na via</span><span class="seg"><button data-build="1" class="' + (MVStreets.buildings() ? 'on' : '') + '">' + (MVStreets.buildings() ? 'Ligados' : 'Desligados') + '</button></span></div>' : '') +
        '<div class="rowi"><span>Como vai ser a detecção</span><span class="seg"><button data-simdet="1" class="' + (window._simDet ? 'on' : '') + '">' + (window._simDet ? 'Parar a simulação' : 'Ver simulação') + '</button></span></div>' +
        '<div class="rowi"><span>Relatório para o Claude</span><span class="seg"><button data-rep="1" class="on">Abrir (tirar foto)</button></span></div>' +
        (MV().canOverlay ? (function () { var on = MV().getBool('autoStart', true), ov = MV().canOverlay();
          return '<div class="rowi"><span>Abrir ao ligar o carro</span><span class="seg"><button data-pref="autoStart" class="' + (on ? 'on' : '') + '">' + (on ? 'Ligado' : 'Desligado') + '</button>' + (ov ? '<button class="on">Liberado</button>' : '<button data-sys="askOverlay">Liberar "exibir sobre outros apps"</button>') + '</span></div>' + (MV().autoInfo ? '<div class="rowi"><span>Abriu sozinho pela última vez</span><span style="color:var(--tx2);font-size:.88em">' + esc(MV().autoInfo() || 'nunca') + '</span></div>' : '') + (MV().setHome ? '<div class="rowi"><span>Usar como tela inicial da central</span><span class="seg"><button data-home="1" class="' + (MV().homeOn() ? 'on' : '') + '">' + (MV().homeOn() ? (MV().isHome() ? 'Ligado · é a tela inicial' : 'Ligado · falta escolher') : 'Desligado') + '</button></span></div><p class="note">Com isso a central abre o MINI VISION sozinha ao ligar, e o botão de início volta para ele. A tela original da BYD continua instalada: para voltar, desligue aqui.</p>' : ''); })() : '') +
        (MV().sideCamTest ? '<div class="rowi"><span>Câmera lateral na seta</span><span class="seg"><button data-pref="sideCam" class="' + ((MV().getBool ? MV().getBool('sideCam', true) : true) ? 'on' : '') + '">' + ((MV().getBool ? MV().getBool('sideCam', true) : true) ? 'Ligada' : 'Desligada') + '</button><button data-sidetest="L">Ver esquerda</button><button data-sidetest="R">Ver direita</button><button data-pref="sideCamSwap" class="' + ((MV().getBool && MV().getBool('sideCamSwap', false)) ? 'on' : '') + '">Inverter lados</button></span></div>' : '') +
        (MV().sideCamTest ? '<div class="rowi"><span>Traseira junto com a lateral</span><span class="seg"><button data-pref="rearWithSide" class="' + (MV().getBool('rearWithSide', true) ? 'on' : '') + '">' + (MV().getBool('rearWithSide', true) ? 'Ligada' : 'Desligada') + '</button><button data-pref="rearMirror" class="' + (MV().getBool('rearMirror', true) ? 'on' : '') + '">' + (MV().getBool('rearMirror', true) ? 'Espelhada (como retrovisor)' : 'Sem espelhar') + '</button></span></div>' : '') +
        '<div class="rowi"><span>Câmeras do carro</span><span class="seg"><button data-sys="openCameraTest">Testar agora</button></span></div>' +
        (MV().keyInfo ? (function () { var ki = {}; try { ki = JSON.parse(MV().keyInfo() || '{}'); } catch (e) {}
          function kl(name, v, res) { return '<div class="rowi"><span>' + name + '</span><span style="max-width:64%;text-align:right;color:' + (!v ? 'var(--amber)' : res && res !== 'funcionando' ? 'var(--red)' : res ? 'var(--green)' : 'var(--tx2)') + '">' + (v ? 'guardada (termina em ' + esc(v.replace('…', '')) + ')' : 'não está neste aparelho') + (res ? ' · ' + esc(res) : '') + '</span></div>'; }
          return '<h3>Chaves neste aparelho</h3><div class="rows">' + kl('Claude (assistente)', ki.claude, keyTest && keyTest.claude) + kl('OpenAI (voz natural)', ki.openai, keyTest && keyTest.openai) + '</div>' +
            '<div class="rowi"><span>Conferir se funcionam</span><span class="seg"><button data-keytest="1" class="on">' + (keyTesting ? 'Testando…' : 'Testar agora') + '</button></span></div>'; })() : '') +
        '<div class="rowi"><span>Chaves sem digitar</span><span class="seg"><button data-rkeys="1">Receber do celular</button><button data-skeys="1">Enviar para o carro</button></span></div>' +
        '<div class="rowi"><span>Nome do assistente</span><span class="seg"><input id="aiNameIn" class="mini" type="text" maxlength="16" placeholder="Ex.: Luna" value="' + esc(aiName) + '"><button data-ainame="1">Salvar</button></span></div>' +
        (function () { var vs = []; try { vs = JSON.parse((MV().listVoices && MV().listVoices()) || '[]'); } catch (e) {}
          if (MV().hasVoiceKey && MV().hasVoiceKey()) return '';   // com a voz natural conectada, as vozes do aparelho só confundem
          return vs.length ? '<div class="rowi"><span>Voz</span><span class="seg">' + vs.slice(0, 8).map(function (v, i) { return '<button data-voz="' + esc(v.name) + '" class="' + (v.on ? 'on' : '') + '">Voz ' + (i + 1) + (v.online ? ' (online)' : '') + '</button>'; }).join('') + '</span></div>' : ''; })() +
        '<div class="rowi"><span>Modelo do assistente</span><span class="seg">' + [['claude-fable-5-2', 'Mais capaz'], ['claude-sonnet-5-5', 'Equilibrado'], ['claude-haiku-5-5', 'Mais rápido']].map(function (m) { return '<button data-model="' + m[0] + '" class="' + (aiModel === m[0] ? 'on' : '') + '">' + m[1] + '</button>'; }).join('') + '</span></div>' +
        (MV().realtimeToken ? '<div class="rowi"><span>Conversa em tempo real</span><span class="seg"><button data-rt="1" class="' + (rtPref ? 'on' : '') + '">' + (rtPref ? 'Ligada' : 'Desligada') + '</button></span></div><div class="rowi"><span>Permitir interromper a assistente</span><span class="seg"><button data-rtbarge="1" class="' + (rtBarge() ? 'on' : '') + '">' + (rtBarge() ? 'Ligado' : 'Desligado') + '</button></span></div><p class="note">Desligado, o microfone fecha enquanto ela fala: é o melhor no carro, onde o som dos alto-falantes volta pelo microfone e a faz parar no meio da frase. Ligado, você pode cortá-la a qualquer momento.</p><p class="note">Ela ouve e fala ao mesmo tempo. Nesse modo quem conversa é o modelo de voz da OpenAI; o Claude continua respondendo no modo antigo e escrevendo as boas-vindas. A conversa encerra sozinha depois de 30 segundos de silêncio.</p>' : '') +
        '<div class="rowi"><span>Legenda do assistente</span><span class="seg"><button data-aicap="1" class="' + (aiCap ? 'on' : '') + '">' + (aiCap ? 'Ligada' : 'Desligada') + '</button></span></div>' +
        '<div class="rowi"><span>Falar as boas-vindas ao ligar o carro</span><span class="seg"><button data-welvoice="1" class="' + (welVoice ? 'on' : '') + '">' + (welVoice ? 'Ligado' : 'Desligado') + '</button></span></div>' +
        '<div class="rowi"><span>Assistente fala as respostas</span><span class="seg"><button data-aivoice="1" class="' + (aiVoice ? 'on' : '') + '">' + (aiVoice ? 'Ligado' : 'Desligado') + '</button></span></div>' +
        '<div class="rowi"><span>Voz na navegação</span><span class="seg"><button data-navvoice="1" class="' + (window._navVoice ? 'on' : '') + '">' + (window._navVoice ? 'Ligada' : 'Desligada') + '</button></span></div>' +
        '<div class="rowi"><span>Copiloto de segurança</span><span class="seg"><button data-cop="toggle" class="' + (CP && CP.isOn() ? 'on' : '') + '">' + (CP && CP.isOn() ? 'Ligado' : 'Desligado') + '</button></span></div>' +
        '<div class="rowi"><span>Voz nos avisos</span><span class="seg">' + [['serio', 'Só os sérios'], ['todos', 'Todos'], ['nunca', 'Nunca']].map(function (v) { return '<button data-voice="' + v[0] + '" class="' + (CP && CP.voice() === v[0] ? 'on' : '') + '">' + v[1] + '</button>'; }).join('') + '</span></div>' +
        '<div class="rowi"><span>Sons</span><span class="seg"><button data-snd="toggle" class="' + (window.MVSound && MVSound.isOn() ? 'on' : '') + '">' + (window.MVSound && MVSound.isOn() ? 'Ligado' : 'Desligado') + '</button>' +
          '<button data-snd="drive">Partida</button><button data-snd="info">Aviso</button><button data-snd="warn">Atenção</button><button data-snd="alert">Alerta</button><button data-snd="charge">Recarga</button></span></div>' +
        '<div class="rowi"><span>Câmera de cima nos cruzamentos</span><span class="seg"><button data-aerial="1" class="' + (aerial ? 'on' : '') + '">' + (aerial ? 'Ligado' : 'Desligado') + '</button></span></div>' +
        '<div class="rowi"><span>Ver a via agora (sem engatar)</span><span class="seg"><button data-force="1" class="' + (forceDrive ? 'on' : '') + '">' + (forceDrive ? 'Ligado' : 'Desligado') + '</button></span></div>' +
        '<div class="rowi"><span>Cor do caminho na via</span><span class="sw">' + PATHS.map(function (p) { return '<button data-path="' + p + '" style="background:' + p + '" class="' + (p === pathColor ? 'on' : '') + '" aria-label="Cor ' + p + '"></button>'; }).join('') + '</span></div>' +
        (function () { var l = ''; try { l = (MV().listApps && MV().listApps()) || ''; } catch (e) {} var names = l.split('\n').filter(Boolean).map(function (x) { return x.split('|')[0]; });
          return names.length ? '<p class="note">Aplicativos na central: ' + esc(names.join(', ')) + '</p>' : ''; })() +
        '<button class="btn" data-sys="checkUpdate">Procurar atualização</button> <button class="btn" data-sys="openDiagnostic">Diagnóstico</button> <button class="btn" data-sys="openSettings">Ajustes</button> <button class="btn" data-demo="1">Modo demonstração</button> <button class="btn" data-sys="oldPanel">Tela antiga</button>';
    }
  };
  function renderSheet() {
    [].forEach.call($('smenu').children, function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    var moving = state === 'drive' && (last.speed || 0) > 3 && !window._demoOn && !window._simDet;
    [].forEach.call($('smenu').children, function (b) { var k = b.getAttribute('data-tab'); b.classList.toggle('lock', moving && (k === 'system' || k === 'auto' || k === 'service')); });
    if (moving && (tab === 'system' || tab === 'auto' || tab === 'service')) { if (renderSheet._lk !== tab) { renderSheet._lk = tab; $('sbody').innerHTML = '<h2>' + (tab === 'auto' ? 'Automações' : tab === 'service' ? 'Revisões' : 'Sistema') + '</h2><div class="lockmsg"><i data-ic="lock"></i><b>Disponível com o carro parado</b><span>Com o carro andando, os ajustes ficam travados para a sua atenção ficar na via.</span></div>'; paintIcons($('sbody')); } return; }
    renderSheet._lk = null;
    $('sbody').innerHTML = VIEWS[tab](last); paintIcons($('sbody'));
  }
  var autoSplit = false;
  function openSheet(t) { tab = t || tab; if (window.MVWelcome) MVWelcome.close(); $('tripSum').classList.remove('on');
    // na recarga em tela cheia o painel da direita está recolhido: abre-o para os controles aparecerem
    if ($('app').getAttribute('data-state') === 'charge' && !$('app').classList.contains('split')) { $('app').classList.add('split'); autoSplit = true; if (has3d) setTimeout(function () { Car3D.resize(); }, 60); }
    renderSheet(); $('sheet').classList.add('on'); $('sheet').setAttribute('aria-hidden', 'false'); $('dkCar').classList.add('on'); }
  function closeSheet() { if (autoSplit) { autoSplit = false; $('app').classList.remove('split'); if (has3d) setTimeout(function () { Car3D.resize(); }, 60); } $('sheet').classList.remove('on'); $('sheet').setAttribute('aria-hidden', 'true'); $('dkCar').classList.remove('on'); }
  $('dkCar').addEventListener('click', function () { $('sheet').classList.contains('on') ? closeSheet() : openSheet('controls'); });
  $('dkTemp').addEventListener('click', function () { if (Date.now() - ($('dkTemp')._swiped || 0) < 500) return; openSheet('climate'); });
  swipe($('dkTemp'), function (s) { if (!MV().acFan) { toast('Disponível no carro'); return; } var c = {}; try { c = JSON.parse((MV().acCaps && MV().acCaps()) || '{}'); } catch (e) {} var k = c.temp ? 'acTemp' : 'acFan'; steps(k, s); swipeSay(k, s); });
  swipe($('dkFan').querySelector('.fanlv'), function (s) { if (!MV().acFan) return; steps('acFan', s); swipeSay('acFan', s); });
  // ventilação no rodapé: manda o comando e mostra o nível novo na hora; o carro confirma em seguida
  var acBusy = 0;
  function acDo(what) {
    if (!MV().acFan) { toast('Disponível no carro'); return; }
    if (Date.now() - acBusy < 900) return; acBusy = Date.now(); snd('tap');
    var ok = what === 'up' ? call('acFan', 1) : what === 'down' ? call('acFan', -1) : call('acPower', what === 'on');
    if (!ok) { toast('Sem acesso ao carro agora'); return; }
    if ((what === 'up' || what === 'down') && last.fan) { last.fan = Math.max(1, Math.min(7, last.fan + (what === 'up' ? 1 : -1))); $('fanLv').textContent = last.fan; }
  }
  window.onAcResult = function (r) { if (r && !r.ok) toast(r.sent ? 'O ar não confirmou o comando' : (r.detail || 'O ar recusou o comando')); };
  $('fanDown').addEventListener('click', function () { acDo('down'); });
  $('fanUp').addEventListener('click', function () { acDo('up'); });
  $('acPw').addEventListener('click', function () { acDo(last.acOn ? 'off' : 'on'); });
  if (MV().acFan) $('dkFan').style.display = 'flex';
  // só ganha botão o que o teste do Diagnóstico confirmou no carro
  function acPaintCaps() { var c = {}; try { c = JSON.parse((MV().acCaps && MV().acCaps()) || '{}'); } catch (e) {}
    $('acPw').style.display = c.power ? '' : 'none'; $('acAc').style.display = c.comp ? '' : 'none'; $('tempCtl').style.display = c.temp ? 'inline-block' : 'none'; }
  acPaintCaps(); document.addEventListener('visibilitychange', function () { if (!document.hidden) acPaintCaps(); });
  $('acAc').addEventListener('click', function () { if (Date.now() - acBusy < 900) return; acBusy = Date.now(); snd('tap'); var on = !$('acAc').classList.contains('on'); if (call('acComp', on)) $('acAc').classList.toggle('on', on); });
  $('tempDown').addEventListener('click', function () { if (Date.now() - acBusy < 900) return; acBusy = Date.now(); snd('tap'); call('acTemp', -1); });
  $('tempUp').addEventListener('click', function () { if (Date.now() - acBusy < 900) return; acBusy = Date.now(); snd('tap'); call('acTemp', 1); });
  $('search').addEventListener('click', function () { openSheet('nav'); });
  $('sclose').addEventListener('click', closeSheet);
  // andando: via em tela cheia (como no Tesla) ou dividida com o mapa. A escolha fica guardada.
  var viaFull = false; try { viaFull = localStorage.getItem('mvViaFull') === '1'; } catch (e) {}
  function paintVia() { $('app').classList.toggle('viafull', viaFull); $('viaMap').lastElementChild.textContent = viaFull ? 'Mapa' : 'Tela cheia'; if (has3d) setTimeout(function () { Car3D.resize(); }, 80); if (!viaFull) setTimeout(function () { if (window.mvMap) window.mvMap.invalidateSize(); }, 140); }
  $('viaMap').addEventListener('click', function () { viaFull = !viaFull; try { localStorage.setItem('mvViaFull', viaFull ? '1' : '0'); } catch (e) {} paintVia(); });
  paintVia();
  $('chgMap').addEventListener('click', function () {
    var sp = $('app').classList.toggle('split'); this.lastElementChild.textContent = sp ? 'Tela cheia' : 'Mapa';
    setTimeout(function () { if (has3d) Car3D.resize(); if (window.mvMap) window.mvMap.invalidateSize(); markDot(); }, 60);
  });
  $('sbody').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'finderIn') runFind(); });
  $('sbody').addEventListener('click', function (e) {
    if (e.target.closest('[data-demo]')) { var on = window.MVDemo && window.MVDemo.toggle(); toast(on ? 'Modo demonstração ligado' : 'Modo demonstração desligado'); if (on) closeSheet(); return; }
    var po = e.target.closest('[data-port]'), fo = e.target.closest('[data-force]');
    if (e.target.closest('[data-ainame]')) { aiName = ($('aiNameIn').value || '').trim(); try { localStorage.setItem('mvAiName', aiName); } catch (e9) {} $('aiNameIn').blur(); toast(aiName ? 'Agora ela se chama ' + aiName : 'Nome removido'); renderSheet(); return; }
    var vz = e.target.closest('[data-voz]'); if (vz) { call('setVoice', vz.getAttribute('data-voz')); setTimeout(renderSheet, 300); return; }
    var pr = e.target.closest('[data-price]'); if (pr) { chgPrice = Math.max(0, Math.min(5, Math.round((chgPrice + 0.05 * parseInt(pr.getAttribute('data-price'), 10)) * 100) / 100)); try { localStorage.setItem('mvChgPrice', String(chgPrice)); } catch (e8) {} renderSheet(); return; }
    if (e.target.closest('[data-simdet]')) { var onS = window.MVDemo && MVDemo.detect && MVDemo.detect(); toast(onS ? 'Simulação: nada disto vem das câmeras' : 'Simulação encerrada'); if (onS) closeSheet(); else renderSheet(); return; }
    if (e.target.closest('[data-build]')) { MVStreets.setBuildings(!MVStreets.buildings()); renderSheet(); return; }
    var rp = e.target.closest('[data-rep]'); if (rp) { showReport = rp.getAttribute('data-rep') === '1'; renderSheet(); $('sbody').scrollTop = 0; return; }
    var stt = e.target.closest('[data-sidetest]'); if (stt) { closeSheet(); call('sideCamTest', stt.getAttribute('data-sidetest')); return; }
    var prf = e.target.closest('[data-pref]'); if (prf) { var pk = prf.getAttribute('data-pref'), cur = MV().getBool ? MV().getBool(pk, pk === 'sideCam' || pk === 'autoStart' || pk === 'rearWithSide' || pk === 'rearMirror') : false; call('setBool', pk, !cur); renderSheet(); return; }
    var acb = e.target.closest('[data-ac]'); if (acb) { acDo(acb.getAttribute('data-ac')); setTimeout(renderSheet, 2200); return; }
    var mo = e.target.closest('[data-model]'); if (mo) { aiModel = mo.getAttribute('data-model'); try { localStorage.setItem('mvModel', aiModel); } catch (e8) {} renderSheet(); return; }
    if (e.target.closest('[data-skeys]')) { if (!call('sendKeys')) toast('Disponível no aplicativo instalado'); return; }
    if (e.target.closest('[data-clean]')) { if (state === 'drive') { toast('Disponível com o carro parado'); return; } cleanSet(true); return; }
    var svd = e.target.closest('[data-svd]'); if (svd) { var sk = svd.getAttribute('data-svd'); svc[sk] = svc[sk] || {}; svc[sk].doneT = Date.now(); svc[sk].doneKm = last.odo != null ? last.odo : null; svcSave(); toast('Registrado'); renderSheet(); return; }
    var svk = e.target.closest('[data-svk]'); if (svk) { var pp = svk.getAttribute('data-svk').split(','), sd = SVC.filter(function (x) { return x[0] === pp[0]; })[0]; svc[pp[0]] = svc[pp[0]] || {};
      svc[pp[0]].km = Math.max(5000, Math.min(40000, svcOf(sd).km + 5000 * parseInt(pp[1], 10))); svcSave(); renderSheet(); return; }
    if (e.target.closest('[data-keytest]')) { if (!MV().testKeys) { toast('Disponível no aplicativo instalado'); return; } keyTesting = true; keyTest = null; MV().testKeys(); renderSheet(); return; }
    if (e.target.closest('[data-home]')) { var hv = !MV().homeOn(); if (!call('setHome', hv)) toast('A central não permitiu'); else toast(hv ? 'Escolha MINI VISION na tela que abrir' : 'Voltou para a tela inicial da BYD'); setTimeout(renderSheet, 300); return; }
    var bks = e.target.closest('[data-backsec]'); if (bks) { call('setReturnSeconds', MV().getReturnSeconds() + parseInt(bks.getAttribute('data-backsec'), 10)); renderSheet(); return; }
    var aub = e.target.closest('[data-au]'); if (aub) { var ak = aub.getAttribute('data-au'); try { localStorage.setItem(ak, au(ak) ? '0' : '1'); } catch (e9) {} if (ak === 'mvAuBack') call('setBool', 'backMusic', au(ak)); if (ak === 'mvAuDoor') call('setBool', 'doorWatch', au(ak)); snd('tap'); renderSheet(); return; }
    if (e.target.closest('[data-quiet]')) { if (window.MVSound) { MVSound.setQuiet(!MVSound.quiet()); toast(MVSound.quiet() ? 'Modo silencioso ligado' : 'Modo silencioso desligado'); } renderSheet(); return; }
    var gsb = e.target.closest('[data-gas]'); if (gsb) { gasPrice = Math.max(3, Math.min(12, Math.round((gasPrice + 0.1 * parseInt(gsb.getAttribute('data-gas'), 10)) * 100) / 100)); try { localStorage.setItem('mvGasPrice', String(gasPrice)); } catch (e10) {} renderSheet(); return; }
    if (e.target.closest('[data-rkeys]')) { if (!call('receiveKeys')) toast('Disponível no aplicativo instalado'); return; }
    if (e.target.closest('[data-vkey]')) { if (!call('setVoiceKey')) toast('Disponível no aplicativo instalado'); return; }
    var cv = e.target.closest('[data-cvoz]'); if (cv) { call('setCloudVoice', cv.getAttribute('data-cvoz')); setTimeout(renderSheet, 200); return; }
    if (e.target.closest('[data-rtbarge]')) { try { localStorage.setItem('mvRtBarge', rtBarge() ? '0' : '1'); } catch (e13) {} renderSheet(); return; }
    if (e.target.closest('[data-rt]')) { rtPref = !rtPref; rtFailAt = 0; try { localStorage.setItem('mvRt', rtPref ? '1' : '0'); } catch (e12) {} renderSheet(); return; }
    if (e.target.closest('[data-welvoice]')) { welVoice = !welVoice; try { localStorage.setItem('mvWelVoice', welVoice ? '1' : '0'); } catch (e14) {} renderSheet(); return; }
    if (e.target.closest('[data-aicap]')) { aiCap = !aiCap; try { localStorage.setItem('mvAiCap', aiCap ? '1' : '0'); } catch (e11) {} renderSheet(); return; }
    if (e.target.closest('[data-aivoice]')) { aiVoice = !aiVoice; try { localStorage.setItem('mvAiVoice', aiVoice ? '1' : '0'); } catch (e6) {} renderSheet(); return; }
    if (e.target.closest('[data-navvoice]')) { window._navVoice = !window._navVoice; try { localStorage.setItem('mvNavVoice', window._navVoice ? '1' : '0'); } catch (e7) {} renderSheet(); return; }
    var cp = e.target.closest('[data-cop]'), vo = e.target.closest('[data-voice]');
    if (cp && window.MVCopilot) { MVCopilot.set(!MVCopilot.isOn()); renderSheet(); return; }
    if (vo && window.MVCopilot) { MVCopilot.setVoice(vo.getAttribute('data-voice')); renderSheet(); return; }
    var sb = e.target.closest('[data-snd]');
    if (sb && window.MVSound) { var k = sb.getAttribute('data-snd'); if (k === 'toggle') { MVSound.set(!MVSound.isOn()); renderSheet(); if (MVSound.isOn()) MVSound.play('info'); } else MVSound.play(k); return; }
    if (e.target.closest('[data-aerial]')) { aerial = !aerial; try { localStorage.setItem('mvAerial', aerial ? '1' : '0'); } catch (e5) {} if (window.MVStreets) MVStreets.setAerial(aerial); renderSheet(); return; }
    if (po) { portSide = po.getAttribute('data-port'); try { localStorage.setItem('mvPort', portSide); } catch (e3) {} if (has3d) Car3D.setPort(portSide); renderSheet(); return; }
    if (fo) { forceDrive = !forceDrive; try { localStorage.setItem('mvForceDrive', forceDrive ? '1' : '0'); } catch (e4) {} applyCar(last); renderSheet(); return; }
    var pc = e.target.closest('[data-path]');
    if (pc) { pathColor = pc.getAttribute('data-path'); try { localStorage.setItem('mvPath', pathColor); } catch (e2) {} if (has3d) Car3D.setPathColor(pathColor); renderSheet(); return; }
    var s = e.target.closest('[data-sys]'), g = e.target.closest('[data-go]');
    if (s && !call(s.getAttribute('data-sys'))) toast('Disponível no carro');
    if (e.target.closest('[data-find]')) { runFind(); return; }
    var rr = e.target.closest('[data-res]'); if (rr) { goTo(finderRes[+rr.getAttribute('data-res')]); return; }
    if (g) {
      var what = g.getAttribute('data-go');
      if (what === 'stop') { MVNav.stop(true); renderSheet(); }
      else if (what === 'maps') { if (!call('openApp', pick(MAPS) || MAPS[0])) toast('Disponível no carro'); else closeSheet(); }
      else if (what === 'parked' && parked) { goTo({ lat: parked.lat, lon: parked.lon, label: 'Onde estacionei' }); }
      else if (what === 'home') {   // o endereço é localizado na hora, pelo mapa: nada de coordenada chutada
        finderMsg = 'Localizando sua casa…'; renderSheet();
        geocode('Rua 3500, 97, Balneário Camboriú', function (res) {
          if (res && res.length) { finderMsg = ''; setHome(res[0].lat, res[0].lon); goTo({ lat: res[0].lat, lon: res[0].lon, label: 'Casa' }); }
          else { finderMsg = res == null ? 'Sem conexão para localizar o endereço.' : 'Não achei o endereço de casa no mapa.'; if (tab === 'nav') renderSheet(); } });
      }
    }
  });

  // ---------- mapa ----------
  var chargersOn = false;
  function bootMap() { try { if (window.mapShow) window.mapShow(); } catch (e) {} }
  $('mcCenter').addEventListener('click', function () { if (window.mvMap && window._gps) window.mvMap.setView([window._gps.lat, window._gps.lon], 16, { animate: true }); });
  $('mcPlus').addEventListener('click', function () { if (window.mvMap) window.mvMap.zoomIn(); });
  $('mcMinus').addEventListener('click', function () { if (window.mvMap) window.mvMap.zoomOut(); });
  $('mcChargers').addEventListener('click', function () {
    chargersOn = !chargersOn; this.classList.toggle('on', chargersOn);
    if (window.setChargersVisible) window.setChargersVisible(chargersOn);
    toast(chargersOn ? 'Eletropostos no mapa' : 'Eletropostos ocultos');
  });

  // ---------- carro 3D ----------
  var has3d = false;
  function boot3d() {
    try { has3d = !!(window.Car3D && Car3D.init($('car3d'), MV().getInt ? MV().getInt('carModel', 0) : 0)); } catch (e) { has3d = false; }
    if (has3d) { Car3D.setMode('park'); Car3D.setPathColor(pathColor); Car3D.setPort(portSide); }
  }
  (function () { var cv = $('car3d'), px = null;
    cv.addEventListener('pointerdown', function (e) { if (state === 'drive' || !has3d) return; px = e.clientX; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', function (e) { if (px == null) return; if (state === 'charge') { px = e.clientX; return; } Car3D.drag((e.clientX - px) * 0.012); px = e.clientX; });
    ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function () { if (px != null) { px = null; Car3D.dragEnd(); } }); });
  })();
  window.addEventListener('resize', function () { if (has3d) Car3D.resize(); if (window.mvMap) window.mvMap.invalidateSize(); markDot(); });

  // ---------- estado do carro ----------
  var booted = false, wasOver = false, socSaid = 101, doorSaid = false;
  var socSeen = null, socRiseAt = 0;
  var state = '', trip = { km: 0, t0: 0, last: 0 };
  function gearOf(d) { if (d.reverse) return 'R'; if (d.gearRaw === 3 || d.gearRaw == null) return 'P'; return 'D'; }
  var revWas = false, hotDone = false;
  var RADAR_ANG = [-38, 38, -142, 142, -90, 90, -13, 13, 180], parkNear = false;
  // o que vem à frente, pelo mapa: semáforo, faixa de pedestre, lombada, escola e a velocidade para a curva
  var AH = { stop: ['Pare', 'stop'], radar: ['Radar', 'radar'], signal: ['Semáforo', 'sig'], cross: ['Faixa de pedestre', 'walk'], bump: ['Lombada', 'bump'], school: ['Escola', 'school'] }, ahSaid = {}, ahKey = '', radarSaid = false;
  function paintAhead(inf, sp, rain) {
    var el = $('aheadTag'), nx = inf && inf.next, cv = inf && inf.curveKmh, show = null;
    if (cv && rain) cv = Math.max(15, Math.floor(cv * 0.85 / 5) * 5);
    if (cv && cv < 70 && sp > cv + 7) show = { ic: 'curve', a: 'Curva', b: cv + ' km/h', hot: sp > cv + 18 };
    else if (nx && AH[nx.k] && (nx.k === 'school' || nx.k === 'radar' || nx.d < 110)) show = { ic: AH[nx.k][1], a: AH[nx.k][0] + (nx.k === 'radar' && nx.max ? ' ' + nx.max : ''), b: nx.k === 'school' ? 'por perto' : (Math.max(10, Math.round(nx.d / 10) * 10) + ' m'), hot: (nx.k === 'bump' && sp > 35 && nx.d < 60) || (nx.k === 'school' && sp > 35) || (nx.k === 'radar' && sp > ((nx.max || (inf && inf.max) || 999) + 2)) };
    if (show && show.ic === 'radar' && !radarSaid) { radarSaid = true; snd(show.hot ? 'warn' : 'info'); } if (!show || show.ic !== 'radar') radarSaid = false;
    var key = show ? show.ic + show.a : '';
    if (key !== ahKey) { ahKey = key; el.className = 'ahead' + (show ? ' on' : ''); if (show) { el.firstElementChild.setAttribute('data-ic', show.ic); ic(el.firstElementChild, show.ic); el.children[1].textContent = show.a; } }
    if (show) { el.children[2].textContent = show.b; el.classList.toggle('hot', !!show.hot); }
    // som só no que pede ação: lombada ou escola com velocidade alta, curva bem acima do sugerido. Um aviso por ocorrência.
    if (show && show.hot && window.MVCopilot) { var id = 'ah' + show.ic; if (!ahSaid[id]) { ahSaid[id] = 1;
      MVCopilot.fire(id, 2, show.ic === 'curve' ? 'Curva à frente: reduza para ' + cv + ' km/h.' : show.ic === 'radar' ? 'Radar à frente: você está acima do limite.' : show.ic === 'bump' ? 'Lombada à frente: reduza.' : 'Escola por perto: reduza.', 0.3); } }
    for (var k2 in ahSaid) if (!show || 'ah' + show.ic !== k2) delete ahSaid[k2];
  }
  function turnDir(t) { return t === 2 ? -1 : t === 3 ? 1 : 0; }
  var blink = false;
  setInterval(function () { blink = !blink; var dir = turnDir(last.turnLight); $('turnL').classList.toggle('on', blink && dir < 0); $('turnR').classList.toggle('on', blink && dir > 0); }, 430);

  function setState(s) { if (s !== 'park' && window.MVWelcome) MVWelcome.close();
    if (s === state) return; var wasDrive = state === 'drive', tp = trip; state = s; $('app').setAttribute('data-state', s);
    if (wasDrive && s !== 'drive') { tripSummary(tp); onParked(); } if (s === 'drive' && cleanOn) cleanSet(false); if (s !== 'charge') restSet(false);
    if (has3d) { Car3D.setMode(s === 'drive' ? 'drive' : 'park'); Car3D.setCharge(s === 'charge', !!last.charging || last.chargePower > 0.3); setTimeout(function () { Car3D.resize(); }, 60); }
    $('app').classList.remove('split'); $('chgMap').lastElementChild.textContent = 'Mapa';
    setTimeout(function () { if (window.mvMap) window.mvMap.invalidateSize(); }, 80);
    if (booted) snd(s === 'drive' ? 'drive' : s === 'charge' ? 'charge' : 'park'); booted = true;
    if (s === 'drive') { trip = { km: 0, t0: Date.now(), last: Date.now(), soc0: last.soc }; $('tripSum').classList.remove('on'); closeSheet(); }
    showCard(s === 'charge' ? 'charge' : s === 'drive' ? 'trip' : 'tyres');
  }

  window.updateCar = function (d) { realLast = d; if (!window._demoOn) applyCar(d); };
  window._applyCar = applyCar;
  window._realLast = function () { return realLast || { ok: false }; };
  var prevTurn = 0, prevBelt = false, drove = false, corrDone = false;
  var noCar = false, forceDrive = false, rainOn = false, rainSaid = 0;
  try { forceDrive = localStorage.getItem('mvForceDrive') === '1'; } catch (e) {}
  function paintNoCar() {
    var demoOn = !!window._demoOn; $('nocar').classList.toggle('on', (noCar || demoOn || forceDrive) && !window._simDet && !(window.MVDemo && MVDemo.auto));
    $('nocar').firstElementChild.textContent = demoOn ? 'Demonstração' : forceDrive ? 'Via pelo GPS' : 'Sem carro conectado';
    $('ncDemo').classList.toggle('on', demoOn); $('ncVia').classList.toggle('on', forceDrive);
  }
  $('ncDemo').addEventListener('click', function () { if (forceDrive) { forceDrive = false; saveForce(); } if (window.MVDemo) MVDemo.toggle(); if (!window._demoOn) applyCar(realLast || { ok: false }); paintNoCar(); });
  $('ncVia').addEventListener('click', function () { if (window._demoOn && window.MVDemo) MVDemo.toggle(); forceDrive = !forceDrive; saveForce(); applyCar(realLast || { ok: false }); });
  function saveForce() { try { localStorage.setItem('mvForceDrive', forceDrive ? '1' : '0'); } catch (e) {} }
  var realLast = null;
  setTimeout(function () { if (!last || last.ok == null) applyCar({ ok: false }); }, 4000);   // nenhum dado chegou: trata como sem carro
  function applyCar(d) {
    if (!d) return;
    if (d.plugged && !d.charging && d.soc != null) { if (socSeen != null && d.soc > socSeen) socRiseAt = Date.now(); if (Date.now() - socRiseAt < 20 * 60000) d.charging = true; }
    if (d.soc != null) socSeen = d.soc; if (!d.plugged) socRiseAt = 0;
    last = d; if (window.MVWelcome && MVWelcome.isOpen()) MVWelcome.paint();
    noCar = d.ok === false || (d.gearRaw == null && d.soc == null);
    paintNoCar();
    if (noCar || forceDrive) {   // celular, ou "ver a via agora": anda pela velocidade do GPS, sem inventar dados do carro
      var gk = window.MVStreets ? Math.round(MVStreets.speed()) : 0, o = {}; for (var kk in d) o[kk] = d[kk];
      o.speed = d.speed || gk; o.gearRaw = (forceDrive || gk > 6) ? 4 : 3; d = o;
    }
    var g = gearOf(d), sp = Math.max(0, Math.round(d.speed || 0));
    setState(g !== 'P' ? 'drive' : (d.charging || d.plugged) ? 'charge' : 'park');
    [].forEach.call($('gear').children, function (b) { b.classList.toggle('on', b.getAttribute('data-g') === g); });
    roll('speed', sp);
    if ((g === 'R') !== revWas) { revWas = g === 'R'; if (au('mvAuDuck')) call('duckMusic', revWas); }
    if (!hotDone && d.ok && d.outTemp != null && !window._demoOn) { hotDone = true;
      if (au('mvAuHot') && MV().acFan && d.outTemp >= 28 && d.acOn && d.fan && d.fan < 6 && !d.charging) { var upN = 6 - d.fan; steps('acFan', upN); toast('Calor lá fora: ventilação forte por 2 minutos'); setTimeout(function () { steps('acFan', -upN); }, 120000); } }
    tyreTick(d); svcTick();
    // bateria
    var soc = d.soc == null ? null : Math.round(d.soc);
    $('soc').textContent = soc == null ? '--' : soc;
    $('battFill').setAttribute('width', soc == null ? 0 : Math.max(1.5, 24 * soc / 100));
    var bt = $('soc').parentElement; bt.classList.toggle('chg', !!d.charging); bt.classList.toggle('low', !d.charging && soc != null && soc <= 25 && soc > 10); bt.classList.toggle('crit', !d.charging && soc != null && soc <= 10);
    $('range').textContent = fmt(d.rangeKm);
    // travas
    var lk = locked(d);
    var lkKnown = lockState(d) != null;
    var inf = [];
    if (d.doorFL === 1) inf.push(['warn', 'Porta do motorista aberta']); if (d.doorFR === 1) inf.push(['warn', 'Porta do passageiro aberta']);
    if (d.dayLight === 1 || d.dayLight === 2) inf.push(['on', 'Luzes ligadas']);
    if (d.acOn) inf.push(['on', 'Ar ligado' + (d.acSet != null ? ' · ' + fmt(d.acSet, '°', 1).replace('.', ',') : '') + (d.fan ? ' · ventilação ' + d.fan : '')]);
    if (d.tyre != null && d.tyre !== 0) inf.push(['warn', 'Confira os pneus']);
    if (d.outTemp != null) inf.push(['', 'Lá fora ' + fmt(d.outTemp, '°')]);
    var infH = inf.map(function (x) { return '<div class="' + x[0] + '"><b></b>' + x[1] + '</div>'; }).join('');
    if ($('infos')._h !== infH) { $('infos')._h = infH; $('infos').innerHTML = infH; }
    $('tagLock').classList.toggle('unk', !lkKnown); $('stLock').style.opacity = lkKnown ? '' : '.35';
    $('tagLock').classList.toggle('open', !lk); $('tagLock').lastElementChild.textContent = !lkKnown ? 'Travas: sem leitura' : lk ? 'Travado' : 'Destravado';
    ic($('tagLock').firstElementChild, lk ? 'lock' : 'unlock'); ic($('stLock'), lk ? 'lock' : 'unlock'); $('stLock').classList.toggle('open', !lk);
    $('outTemp').textContent = fmt(d.outTemp, '°');
    // clima (só leitura)
    $('acSet').textContent = d.acOn ? fmt(d.acSet, '', 1) : '--'; $('acState').textContent = d.acOn ? '°C' : 'desligado'; $('dkTemp').classList.toggle('on', !!d.acOn); $('fanLv').textContent = d.fan ? d.fan : '–'; $('acPw').classList.toggle('on', !!d.acOn); $('acPw').textContent = d.acOn ? 'Desligar' : 'Ligar';
    // recarga
    $('chgPower').textContent = d.charging ? chgPowerTxt(d) : (d.plugged ? 'Cabo conectado' : 'Desconectado');
    $('chgBar').style.width = (soc || 0) + '%';
    $('chgRest').textContent = d.charging ? 'Faltam ' + rest(d.chargeRestMin) : fmt(soc, '%');
    $('chgRange').textContent = fmt(d.rangeKm, ' km');
    $('tagPlug').lastElementChild.textContent = d.charging ? 'Carregando' : 'Cabo conectado';
    $('app').setAttribute('data-plug', d.charging ? 'on' : 'idle');
    $('ciState').textContent = d.charging ? 'Carregando' : 'Cabo conectado'; $('ciSoc').textContent = soc == null ? '--' : soc;
    chgTick(d, soc); restTick(d, soc);
    if (has3d && Car3D.setHalo) { var ab = $('alertBar'), lv = ab.classList.contains('on') ? parseInt(ab.getAttribute('data-l'), 10) || 0 : 0, dOpen = d.doorFL === 1 || d.doorFR === 1 || d.doorRL === 1 || d.doorRR === 1;
      if (lv >= 3) Car3D.setHalo(0xff3b30, 0.6, 2); else if (lv === 2) Car3D.setHalo(0xf0a030, 0.5, 1);
      else if (state === 'charge') Car3D.setHalo(0x34d06b, d.charging ? 0.5 : 0.22, d.charging ? 1 : 0);
      else if (state === 'park') { if (dOpen) Car3D.setHalo(0xf0a030, 0.42, 0); else Car3D.setHalo(0x3a7bff, 0.42, 0); }
      else Car3D.setHalo(null, 0, 0); }
    $('ciEnd').textContent = d.charging && chgEndClock(d.chargeRestMin) ? 'Termina às ' + chgEndClock(d.chargeRestMin) : '';
    $('ciRest').textContent = d.charging ? 'Faltam ' + rest(d.chargeRestMin) : (soc >= 99 ? 'Recarga concluída' : 'Recarga parada');
    $('ciLimit').textContent = chgLine(chgStats(chg));
    $('ciPower').textContent = chgPowerTxt(d) || '-- kW'; $('ciRange').textContent = fmt(d.rangeKm, ' km de autonomia');
    // pneus
    $('pFL').textContent = psi(d.pFL); $('pFR').textContent = psi(d.pFR); $('pRL').textContent = psi(d.pRL); $('pRR').textContent = psi(d.pRR);
    var tyOk = !(d.tyre && d.tyre !== 0); $('tyreState').textContent = tyOk ? 'OK' : 'Verificar'; $('tyreState').style.color = tyOk ? '' : 'var(--amber)';
    // viagem (contada aqui, pela velocidade)
    if (state === 'drive') {
      var now = Date.now(); trip.km += sp * (now - trip.last) / 3600000; trip.last = now;
      $('tripKm').textContent = trip.km.toFixed(1).replace('.', ',') + ' km';
      $('tripTime').textContent = Math.round((now - trip.t0) / 60000) + ' min';
    }
    // 3D
    if (has3d) {
      Car3D.setState(d); Car3D.setSpeed(sp); if (Car3D.setDoors) Car3D.setDoors(d.doorFL === 1 && sp < 8, d.doorFR === 1 && sp < 8); if (state === 'charge') Car3D.setCharge(true, !!d.charging || d.chargePower > 0.3); Car3D.setSignal(turnDir(d.turnLight));
      Car3D.setSteer(d.steer != null ? Math.max(-1, Math.min(1, d.steer / 200)) : turnDir(d.turnLight) * 0.4);
    }
    // sensores de estacionamento: o carro informa um nível por sensor; a tela só desenha (o bipe é o do próprio carro)
    if (has3d && Car3D.setPark) { var rz = [];
      if (d.radar != null && (gearOf(d) !== 'D' || sp < 15)) String(d.radar).split(',').forEach(function (v, ix) { var a = RADAR_ANG[ix], lv = { 2: 1, 3: 2, 4: 3 }[parseInt(v, 10)] || 0; if (a != null) rz.push({ a: a, lv: lv }); });
      Car3D.setPark(rz); var near = rz.some(function (z) { return z.lv === 3; }); if (near && !parkNear) alertBar('Obstáculo muito perto', 2); parkNear = near; }
    // chuva: vale o limpador do carro, que é instantâneo
    var rain = d.wiper != null && d.wiper > 0;
    if (rain !== rainOn) { rainOn = rain; $('app').setAttribute('data-rain', rain ? 'on' : 'off'); if (has3d) Car3D.setWet(rain);
 }
    // limite e nome da rua (do mapa); o número fica âmbar acima do limite
    var inf = window._demoRoad || ((state === 'drive' && window.MVStreets) ? MVStreets.info() : null), lim = inf && inf.max;
    $('limit').textContent = lim || ''; $('limit').classList.toggle('on', !!lim);
    var over = !!lim && sp > lim + 3;
    $('speedBox').classList.toggle('over', over);
    var doorOpen = state === 'drive' && sp > 20 && lkKnown && !lk;
    if (doorOpen && !doorSaid && window.MVCopilot) MVCopilot.fire('door', 2, 'Portas destravadas com o carro andando.', 15); doorSaid = doorOpen;
    // atenção a motos e ciclistas (sem câmera: é um lembrete de hábito, não uma detecção)
    var td = turnDir(d.turnLight);
    if (window.MVCopilot) {
      if (td === 0) corrDone = false;   // o lembrete não se perde se outro aviso estiver na tela: tenta até sair, uma vez por seta
      else if (!corrDone && state === 'drive' && sp < 40) corrDone = MVCopilot.fire('corredor', 1, 'Seta à ' + (td < 0 ? 'esquerda' : 'direita') + ': confira o retrovisor, moto no corredor.', 0.4);
      if (state === 'drive' && sp > 8) drove = true;
      if (state !== 'drive' && drove && d.beltDriver) { if (MVCopilot.fire('saida', 2, 'Olhe o retrovisor antes de abrir a porta.', 1)) drove = false; }
    }
    prevTurn = td; prevBelt = !!d.beltDriver;
    if (has3d && Car3D.setSignalStrong) Car3D.setSignalStrong(state === 'drive' && sp < 40);
    if (window.MVCopilot) {
      var g = window._gps; if (g) MVCopilot.weather(g.lat, g.lon);
      MVCopilot.tick({ drive: state === 'drive', speed: sp, limit: lim, road: inf && inf.type, rain: rain, wiper: d.wiper || 0,
        lights: null, soc: soc, charging: !!d.charging,
        curve: (inf && inf.curve) || 0, chargerKm: (g && window.nearestChargerKm) ? window.nearestChargerKm(g.lat, g.lon) : null });
    }
    $('street').textContent = (inf && inf.name) || '';
    paintAhead(state === 'drive' && gearOf(d) === 'D' ? inf : null, sp, rain);
    if (window.mapSetSpeed && state === 'drive') window.mapSetSpeed(sp);
    if ($('sheet').classList.contains('on') && tab !== 'nav' && tab !== 'system') renderSheet();
  }
  // música tocando (o app nativo avisa) e avisos do carro
  window.updateMedia = function (m) {
    var el = document.querySelector('[data-card=media] .sub span'), lab = document.querySelector('[data-card=media] .clabel');
    if (!m || !m.have) { lab.textContent = 'Música'; var inCar = !!(last && last.ok); el.textContent = (m && m.perm === false) ? (inCar ? 'Use os botões para tocar, pausar e pular' : 'Toque em Permitir para controlar a música daqui') : 'Nada tocando';
      var pb = document.querySelector('[data-card=media] .link'); if (pb) { var need = !!(m && m.perm === false) && !inCar; pb.textContent = need ? 'Permitir' : 'Abrir'; pb.setAttribute('data-act', need ? 'openNotifAccess' : 'openSpotify'); }
      return; }
    lab.textContent = m.title || 'Música'; el.textContent = m.artist || 'Spotify';
    var pl = document.querySelector('[data-card=media] .link'); if (pl) { pl.textContent = 'Abrir'; pl.setAttribute('data-act', 'openSpotify'); }
    ic(document.querySelector('[data-act=mediaToggle] i'), m.playing ? 'pause' : 'play');
  };
  window.alertBanner = function () {};   // o copiloto desta tela já cobre esses avisos

  var gpsHook = window.updateGps;
  // no carro: enquanto não chega posição nenhuma, avisa em vez de fingir que está em Balneário
  if (MV().gpsStatus) setInterval(function () { var none = !window._gps; $('gpsTag').classList.toggle('on', none); if (none) $('gpsTag').lastElementChild.textContent = 'Sem posição do GPS ainda · o mapa mostra Balneário Camboriú'; }, 4000);
  window.updateGps = function (lat, lon, h) { if (gpsHook) gpsHook(lat, lon, h); if (window.MVStreets) MVStreets.onGps(lat, lon, h);
    if (window._navWaiting && window.MVNav) { var wd = window._navWaiting; window._navWaiting = null; MVNav.start(wd); }
    if (noCar || forceDrive) applyCar(last); };
  // ---------- Boas-vindas: ao abrir, com o carro parado ----------
  window.MVWelcome = (function () {
    var el = $('welcome'), open = false, timer = null, spoken = false, wx = null, city = '', userName = 'Evan';
    try { userName = localStorage.getItem('mvUser') || 'Evan'; var c = JSON.parse(localStorage.getItem('mvWx') || 'null'); if (c && Date.now() - c.t < 3 * 3600000) { wx = c.wx; city = c.city || ''; } } catch (e) {}
    var WD = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'], MO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    function greet() { var h = new Date().getHours(); return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
    function sky(code, day) {   // códigos de tempo do serviço de previsão
      if (code === 0) return [day ? 'sun' : 'moon', day ? 'Céu limpo' : 'Noite limpa'];
      if (code <= 2) return [day ? 'partly' : 'moon', 'Poucas nuvens']; if (code === 3) return ['cloud', 'Nublado'];
      if (code === 45 || code === 48) return ['fog', 'Neblina']; if (code >= 51 && code <= 57) return ['rain', 'Garoa'];
      if (code >= 61 && code <= 67) return ['rain', code >= 65 ? 'Chuva forte' : 'Chuva']; if (code >= 80 && code <= 82) return ['rain', code === 82 ? 'Pancadas fortes' : 'Pancadas de chuva'];
      if (code >= 95) return ['storm', 'Trovoadas']; if (code >= 71 && code <= 77) return ['cloud', 'Frio intenso']; return ['cloud', 'Tempo instável'];
    }
    var ICON = {
      sun: '<circle cx="24" cy="24" r="8.5"/><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.6 10.6l3.5 3.5M33.9 33.9l3.5 3.5M10.6 37.4l3.5-3.5M33.9 14.1l3.5-3.5"/>',
      moon: '<path d="M33 29.5A13.5 13.5 0 0 1 18.5 11 13.5 13.5 0 1 0 37 29.5a13.6 13.6 0 0 1-4 0z"/>',
      partly: '<circle cx="17" cy="17" r="6"/><path d="M17 5v3M5 17h3M8.5 8.5l2.1 2.1M25.5 8.5l-2.1 2.1"/><path d="M16 38h18a7 7 0 0 0 .6-14 9.5 9.5 0 0 0-18.2 2.3A6 6 0 0 0 16 38z"/>',
      cloud: '<path d="M13 36h22a8 8 0 0 0 .7-16 11 11 0 0 0-21.2 2.7A7 7 0 0 0 13 36z"/>',
      rain: '<path d="M13 29h22a8 8 0 0 0 .7-16 11 11 0 0 0-21.2 2.7A7 7 0 0 0 13 29z"/><path d="M16 35l-2 5M24 35l-2 5M32 35l-2 5"/>',
      storm: '<path d="M13 28h22a8 8 0 0 0 .7-16 11 11 0 0 0-21.2 2.7A7 7 0 0 0 13 28z"/><path d="M25 30l-5 7h6l-3 6"/>',
      fog: '<path d="M13 26h22a8 8 0 0 0 .7-16 11 11 0 0 0-21.2 2.7A7 7 0 0 0 13 26z"/><path d="M10 32h28M14 38h20"/>'
    };
    function tip() {
      var h = new Date().getHours(), day = wx ? !!wx.day : (h >= 6 && h < 18);
      if (wx) {
        if (wx.code >= 95) return ['storm', 'Trovoadas na região: se puder, espere a pior parte passar antes de sair.'];
        if (wx.code >= 51) return ['rain', 'Está chovendo: farol baixo ligado e o dobro da distância do carro da frente.'];
        if (wx.code === 45 || wx.code === 48) return ['fog', 'Neblina: farol baixo, velocidade menor e nada de farol alto.'];
        if (wx.rain >= 60) return ['rain', 'Chance de chuva de ' + wx.rain + '% hoje: vale levar o guarda-chuva.'];
        if (day && wx.uv >= 8) return ['sun', 'Sol muito forte hoje (UV ' + Math.round(wx.uv) + '): protetor solar e uma água no carro.'];
        if (day && wx.temp >= 30) return ['sun', 'Dia quente, ' + Math.round(wx.temp) + '°: leve água e não deixe nada sensível ao calor no carro.'];
        if (wx.wind >= 40) return ['cloud', 'Vento forte, ' + Math.round(wx.wind) + ' km/h: segure firme o volante em pontes e trechos abertos.'];
        if (wx.temp <= 14) return ['cloud', 'Está frio, ' + Math.round(wx.temp) + '°: um casaco no banco de trás nunca atrapalha.'];
      }
      if (!day) return ['moon', 'À noite, atenção redobrada a motos e pedestres. Boa viagem.'];
      return ['sun', wx ? 'Tempo firme para dirigir. Boa viagem.' : 'Tudo pronto. Boa viagem.'];
    }
    function carLine() {
      var d = last || {}, a = [];
      if (d.soc != null) a.push('Bateria ' + d.soc + '%'); if (d.rangeKm != null) a.push(d.rangeKm + ' km de autonomia');
      if (d.tyre === 0) a.push('pneus em ordem'); else if (d.tyre != null) a.push('confira os pneus');
      return a.join(' · ');
    }
    function svg(k) { return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>'; }
    function paint() {
      if (!open) return;
      var n = new Date(), t = tip(), s = wx ? sky(wx.code, wx.day) : null, low = last && last.soc != null && last.soc < 25;
      $('wDate').textContent = WD[n.getDay()] + ', ' + n.getDate() + ' de ' + MO[n.getMonth()] + ' · ' + ('0' + n.getHours()).slice(-2) + ':' + ('0' + n.getMinutes()).slice(-2);
      $('wHello').textContent = greet() + ', ' + userName;
      $('wWx').style.display = wx ? '' : 'none';
      if (wx) {
        $('wIcon').innerHTML = svg(s[0]); $('wTemp').textContent = Math.round(wx.temp) + '°';
        $('wSky').textContent = s[1] + (city ? ' · ' + city : '');
        $('wMore').textContent = ['Máx ' + Math.round(wx.max) + '°', 'mín ' + Math.round(wx.min) + '°', 'chuva ' + wx.rain + '%'].concat(wx.day && wx.uv != null ? ['UV ' + Math.round(wx.uv)] : []).join(' · ');
      }
      $('wTipIcon').innerHTML = svg(low ? 'storm' : t[0]);
      if (!$('wTip').getAttribute('data-ai')) $('wTip').textContent = low ? 'Bateria em ' + last.soc + '%: vale recarregar antes de um trajeto longo.' : t[1];
      $('wCar').textContent = carLine();
      $('wDest').innerHTML = '<button data-w="home">Casa</button>' + recents.slice(0, 3).map(function (r, i) { return '<button data-w="r' + i + '">' + esc(String(r.label).split(',')[0]) + '</button>'; }).join('') + '<button data-w="find" class="ghost">Buscar destino</button>';
    }
    var asked = false, typing = null;
    function askClaude() {   // a saudação é escrita na hora pelo Claude, com o tempo e o carro; a frase pronta fica só de reserva
      if (asked || !open || !(MV().hasAssistantKey && MV().hasAssistantKey() && MV().askAssistant2)) return false;
      asked = true; var ctx = {}; try { ctx = JSON.parse(carContext()); } catch (e) {}
      if (wx) { var s = sky(wx.code, wx.day); ctx.clima = { agora: s[1], temperatura_c: Math.round(wx.temp), maxima_c: Math.round(wx.max), minima_c: Math.round(wx.min), chance_de_chuva_pct: wx.rain, indice_uv: wx.day ? Math.round(wx.uv) : null, vento_kmh: Math.round(wx.wind), e_dia: !!wx.day, cidade: city || null }; }
      var n = new Date(); ctx.agora = WD[n.getDay()] + ', ' + n.getDate() + ' de ' + MO[n.getMonth()] + ', ' + n.getHours() + 'h' + ('0' + n.getMinutes()).slice(-2);
      window._mvWelcomeAsk = true; $('wTip').parentNode.classList.add('think');
      var ok = call('askAssistant2', '[Boas-vindas] ' + userName + ' acabou de ligar o carro. Dê as boas-vindas em no máximo duas frases curtas, com naturalidade e do seu jeito, sem repetir a saudação de sempre. Use o clima e o estado do carro do contexto e dê uma dica útil para agora (sol, chuva, bateria, trânsito do horário). Não use ferramentas e não faça perguntas.', JSON.stringify(ctx), '[]', 'claude-haiku-5-5');
      if (!ok) { window._mvWelcomeAsk = false; $('wTip').parentNode.classList.remove('think'); return false; }
      setTimeout(function () { if (window._mvWelcomeAsk) { window._mvWelcomeAsk = false; $('wTip').parentNode.classList.remove('think'); say(); } }, 9000);
      return true;
    }
    function fromClaude(text) {
      $('wTip').parentNode.classList.remove('think');
      text = String(text || '').trim(); if (!open || !text) { say(); return; }
      var words = text.split(/\s+/), i = 0, tipEl = $('wTip'); tipEl.textContent = ''; tipEl.setAttribute('data-ai', '1'); arm(22000);
      clearInterval(typing); typing = setInterval(function () { tipEl.textContent += (i ? ' ' : '') + words[i++]; if (i >= words.length) clearInterval(typing); }, 55);
      if (aiVoice && welVoice && !spoken) { spoken = true; call('speak', text); }
    }
    function say() {
      if (window._mvWelcomeAsk) return;
      if (spoken || !open || !aiVoice || !welVoice) return; spoken = true;
      var s = wx ? sky(wx.code, wx.day) : null;
      call('speak', greet() + ', ' + userName + '. ' + (wx ? Math.round(wx.temp) + ' graus, ' + s[1].toLowerCase() + (city ? ' em ' + city : '') + '. ' : '') + $('wTip').textContent);
    }
    function fetchWx() {
      var g = window._gps, p = g ? { lat: g.lat, lon: g.lon } : null;
      if (!p) { try { p = JSON.parse(localStorage.getItem('mvLastPos') || 'null'); } catch (e) {} }
      if (!p) return false;
      try { localStorage.setItem('mvLastPos', JSON.stringify(p)); } catch (e) {}
      fetch('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat.toFixed(3) + '&longitude=' + p.lon.toFixed(3) +
        '&current=temperature_2m,weather_code,is_day,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max&timezone=auto&forecast_days=1')
        .then(function (r) { return r.json(); }).then(function (j) {
          var c = j.current, d = j.daily; if (!c || !d) return;
          wx = { temp: c.temperature_2m, code: c.weather_code, day: c.is_day, wind: c.wind_speed_10m, max: d.temperature_2m_max[0], min: d.temperature_2m_min[0], rain: d.precipitation_probability_max[0] || 0, uv: d.uv_index_max[0] };
          save(); paint(); if (!askClaude()) setTimeout(say, 400);
        }).catch(function () {});
      fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=pt-BR&lat=' + p.lat + '&lon=' + p.lon)
        .then(function (r) { return r.json(); }).then(function (x) { var a = x.address || {}; city = a.city || a.town || a.village || a.municipality || ''; save(); paint(); }).catch(function () {});
      return true;
    }
    function save() { try { localStorage.setItem('mvWx', JSON.stringify({ t: Date.now(), wx: wx, city: city })); } catch (e) {} }
    function arm(ms) { clearTimeout(timer); timer = setTimeout(close, ms); }
    function close() { if (!open) return; open = false; clearTimeout(timer); el.classList.remove('on'); el.classList.add('out'); setTimeout(function () { el.classList.remove('out'); el.style.display = 'none'; }, 700); }
    function show() {
      if (open || !el) return; open = true; spoken = false; el.style.display = 'flex'; paint();
      requestAnimationFrame(function () { el.classList.add('on'); });
      var tries = 0; (function need() { if (!open) return; if (!fetchWx() && tries++ < 10) setTimeout(need, 1500); })();
      $('wTip').removeAttribute('data-ai'); asked = false;
      setTimeout(function () { if (!askClaude()) say(); }, 3500); arm(16000);
    }
    if (el) {
      el.addEventListener('pointerdown', function () { arm(30000); });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-w]'); if (!b) return; var w = b.getAttribute('data-w');
        if (w === 'close') close();
        else if (w === 'find') { close(); openSheet('nav'); }
        else if (w === 'home') { b.textContent = 'Localizando…'; goHome(function (msg) { toast(msg); b.textContent = 'Casa'; }); }
        else { var r = recents[parseInt(w.slice(1), 10)]; if (r) goTo(r); }
      });
    }
    return { show: show, close: close, paint: paint, fromClaude: fromClaude, isOpen: function () { return open; }, setName: function (n) { userName = n || 'Evan'; try { localStorage.setItem('mvUser', userName); } catch (e) {} } };
  })();

  function tick() { var n = new Date(); $('clock').textContent = ('0' + n.getHours()).slice(-2) + ':' + ('0' + n.getMinutes()).slice(-2); }
  tick(); setInterval(tick, 15000);
  paintIcons(); markDot(); boot3d(); bootMap(); if (window.MVStreets) MVStreets.setAerial(aerial);
  setTimeout(function () { if (state !== 'drive') MVWelcome.show(); }, 900);
  if (window.MVDemo && window.MVDemo.auto) window.MVDemo.start();
})();
