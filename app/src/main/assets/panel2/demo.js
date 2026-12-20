'use strict';
/* Modo demonstração: só entra quando NÃO existe a ponte do carro (celular, navegador). */
(function () {
  var hasCar = !!window.MiniVision;
  if (!hasCar) { var noop = function () { return false; };
    window.MiniVision = { getInt: function (k, d) { return d; }, getBool: function (k, d) { return d; },
      openApp: noop, openSpotify: noop, dial: noop, startVoice: noop, navigateTo: noop, checkUpdate: noop, openDiagnostic: noop, openSettings: noop,
      mediaToggle: noop, mediaNext: noop, mediaPrev: noop, speak: noop }; }
  var d = { ok: true, soc: 75, rangeKm: 303, speed: 0, gearRaw: 3, reverse: false, outTemp: 26, lockFL: 2, lockFR: 2, lockRL: 2, lockRR: 2,
    odo: 8412, beltDriver: 0, dayLight: 0, plugged: false, charging: false, pFL: 36, pFR: 36, pRL: 35, pRR: 35, acOn: 1, acSet: 22, fan: 2, tyre: 0, turnLight: 0, wiper: 0 };
  var mode = 'P', t = 0, fastDemo = false, slowDemo = false;
  // ruas de exemplo para a prévia (uma malha de quarteirões em volta do trajeto), usadas quando não há carro
  function demoWays() {
    var o = [-26.9895, -48.6310], w = [], dLat = 0.00105, dLon = 0.00118, i;
    function line(fix, vert, type) { var p = [], k; for (k = -6; k <= 6; k++) p.push(vert ? [o[0] + k * dLat, o[1] + fix * dLon] : [o[0] + fix * dLat, o[1] + k * dLon]); return { type: type, lanes: type === 'secondary' ? 4 : type === 'tertiary' ? 2 : 1, oneway: type === 'residential', pts: p, name: (vert ? 'Rua ' + (3100 + (fix + 6) * 100) : (type === 'secondary' ? 'Av. Brasil' : type === 'tertiary' ? 'Av. Atlântica' : 'Rua ' + (900 + (fix + 6) * 10))), max: type === 'residential' ? 40 : 60 }; }
    for (i = -5; i <= 5; i++) { w.push(line(i, false, i % 3 === 0 ? 'secondary' : 'residential')); w.push(line(i, true, i % 2 === 0 ? 'tertiary' : 'residential')); }
    return w;
  }
  // prédios de mentira para a demonstração: de um a três blocos em cada quadra, com alturas variadas
  function demoBuildings() {
    var o = [-26.9895, -48.6310], dLat = 0.00105, dLon = 0.00118, out = [], i, k, n;
    for (i = -5; i < 5; i++) for (k = -5; k < 5; k++) for (n = 0; n < 4; n++) {
      // quatro prédios por quadra, um em cada canto, recuados da rua
      var seed = Math.abs((i * 7 + k * 13 + n * 5) % 11), a = n % 2, b2 = n > 1 ? 1 : 0;
      var la0 = o[0] + (i + 0.11 + a * 0.43) * dLat, la1 = la0 + (0.30 + (seed % 3) * 0.02) * dLat, lo0 = o[1] + (k + 0.11 + b2 * 0.43) * dLon, lo1 = lo0 + (0.30 + (seed % 4) * 0.02) * dLon;
      if ((i === 0 && k === -3) || (i === 1 && k === 0) || (i === -2 && k === 1)) continue;   // quadras que são praça
      out.push({ pts: [[la0, lo0], [la0, lo1], [la1, lo1], [la1, lo0]], h: 6 + seed * 2.4 });
    }
    return out;
  }
  // áreas de exemplo: uma praça numa quadra, um rio cortando e uma faixa de areia e mar de um lado
  function demoAreas() { var o = [-26.9895, -48.6310], A2 = 0.00105, B2 = 0.00118;
    function box(i, k, m) { return [[o[0] + (i + m) * A2, o[1] + (k + m) * B2], [o[0] + (i + m) * A2, o[1] + (k + 1 - m) * B2], [o[0] + (i + 1 - m) * A2, o[1] + (k + 1 - m) * B2], [o[0] + (i + 1 - m) * A2, o[1] + (k + m) * B2]]; }
    return [{ k: 'green', pts: box(0, -3, 0.1) }, { k: 'green', pts: box(1, 0, 0.1) }, { k: 'green', pts: box(-2, 1, 0.1) },
      { k: 'sand', pts: [[o[0] - 6 * A2, o[1] + 3.12 * B2], [o[0] + 6 * A2, o[1] + 3.12 * B2], [o[0] + 6 * A2, o[1] + 3.5 * B2], [o[0] - 6 * A2, o[1] + 3.5 * B2]] },
      { k: 'water', pts: [[o[0] - 6 * A2, o[1] + 3.5 * B2], [o[0] + 6 * A2, o[1] + 3.5 * B2], [o[0] + 6 * A2, o[1] + 6 * B2], [o[0] - 6 * A2, o[1] + 6 * B2]] },
      { k: 'river', w: 10, pts: [[o[0] + 2.5 * A2, o[1] - 6 * B2], [o[0] + 2.45 * A2, o[1] - 3 * B2], [o[0] + 2.55 * A2, o[1]], [o[0] + 2.5 * A2, o[1] + 3.1 * B2]] }]; }
  // sinais de exemplo no trajeto: faixa, semáforo, lombada e escola
  function demoMarks() { var o = [-26.9895, -48.6310], A2 = 0.00105, B2 = 0.00118;
    return [{ k: 'cross', lat: o[0] - 1.12 * A2, lon: o[1] - 2 * B2 }, { k: 'signal', lat: o[0] - 0.09 * A2, lon: o[1] - 2 * B2 }, { k: 'cross', lat: o[0] + 0.13 * A2, lon: o[1] - 2 * B2 },
      { k: 'bump', lat: o[0] + 1.45 * A2, lon: o[1] - 2 * B2 }, { k: 'cross', lat: o[0] + 2 * A2, lon: o[1] - 0.9 * B2 }, { k: 'school', lat: o[0] + 2.25 * A2, lon: o[1] + 0.5 * B2 },
      { k: 'bump', lat: o[0] + 2 * A2, lon: o[1] + 1.5 * B2 }, { k: 'radar', lat: o[0] + 2 * A2, lon: o[1] + 2.4 * B2, max: 40 }, { k: 'signal', lat: o[0] + 0.1 * A2, lon: o[1] + 3 * B2 }, { k: 'cross', lat: o[0] - 2 * A2, lon: o[1] + 1.1 * B2 }, { k: 'stop', lat: o[0] + 0.9 * A2, lon: o[1] - 2 * B2 }, { k: 'signal', lat: o[0] - 2 * A2, lon: o[1] + 0.1 * B2 }]; }
  if (!hasCar) { window._demoWays = demoWays(); window._demoBuildings = demoBuildings(); window._demoAreas = demoAreas(); window._demoMarks = demoMarks(); }
  var O = [-26.9895, -48.6310], A = 0.00105, B = 0.00118;
  var LOOP = [[O[0] - 2 * A, O[1] - 2 * B], [O[0] + 2 * A, O[1] - 2 * B], [O[0] + 2 * A, O[1] + 3 * B], [O[0] - 2 * A, O[1] + 3 * B]];
  function pos(u) { var n = LOOP.length, i = Math.floor(u) % n, f = u - Math.floor(u), a = LOOP[i], b = LOOP[(i + 1) % n];
    return { lat: a[0] + (b[0] - a[0]) * f, lon: a[1] + (b[1] - a[1]) * f, h: Math.atan2((b[1] - a[1]) * 0.89, b[0] - a[0]) * 180 / Math.PI }; }
  function push() {
    d.gearRaw = mode === 'D' ? 4 : 3; d.charging = d.plugged = mode === 'C';
    if (mode === 'D') { t += slowDemo ? 0.008 : (simSpeed != null ? 0.028 * simSpeed / 48 : 0.028); d.speed = simSpeed != null ? Math.round(simSpeed) : slowDemo ? 18 + Math.round(4 * Math.sin(t * 20)) : fastDemo ? 84 + Math.round(4 * Math.sin(t * 6)) : 48 + Math.round(14 * Math.sin(t * 6)); } else d.speed = 0;
    if (mode === 'C') { d.chargePower = 6.6; d.chargeRestMin = 100; } else { d.chargePower = null; d.chargeRestMin = null; }
    if (window._applyCar) window._applyCar(d);
    if (window.MVNav && MVNav.isActive && MVNav.isActive()) return;   // com rota simulada, quem move o carro é a navegação
    var p = pos(t); if (window.updateGps) window.updateGps(p.lat, p.lon, p.h);
  }
  // ---------- Simulação da detecção: um roteiro de 36 s, para mostrar como a via vai ficar. Nada vem das câmeras. ----------
  var simSpeed = null, simT = null, simT0 = 0, simOwn = null;
  function lerp(a, b, k) { return a + (b - a) * Math.max(0, Math.min(1, k)); }
  function simFrame() {
    var s = ((Date.now() - simT0) / 1000) % 46, o = [], red = s > 17 && s < 26;
    // velocidade do Mini: cruza, encosta no carro da frente, para no sinal, sai
    simSpeed = s < 6 ? 46 : s < 11 ? lerp(46, 26, (s - 6) / 5) : s < 15 ? lerp(26, 44, (s - 11) / 4) : s < 18.5 ? lerp(44, 0, (s - 15) / 3.5) : s < 26 ? 0 : lerp(0, 44, (s - 26) / 5);
    // carro à frente: aproxima, freia, fica perto, vai embora
    if (s < 16) o.push({ id: 'c1', k: 'car', x: 0, z: s < 6 ? lerp(34, 20, s / 6) : s < 10 ? lerp(20, 6, (s - 6) / 4) : lerp(6, 46, (s - 10) / 6), brake: s > 6 && s < 10.5 });
    // caminhão na faixa da direita, ficando para trás
    o.push({ id: 't1', k: 'truck', x: 3.6, z: lerp(30, -16, s / 30) });
    // moto pelo corredor da esquerda
    if (s > 10 && s < 17) { var mz = lerp(-14, 40, (s - 10) / 7); o.push({ id: 'm1', k: 'moto', x: -1.9, z: mz, alert: mz > -7 && mz < 6 }); }
    // semáforo, carro parado à frente no sinal e pedestre atravessando
    if (s > 14 && s < 30) o.push({ id: 'l1', k: 'light', x: 4.6, z: s < 18.5 ? lerp(46, 14, (s - 14) / 4.5) : s < 26 ? 14 : lerp(14, -12, (s - 26) / 4), color: s < 16.5 ? 'yellow' : red ? 'red' : 'green' });
    if (s > 15 && s < 32) o.push({ id: 'c2', k: 'car', x: 0, z: s < 18.5 ? lerp(40, 7.5, (s - 15) / 3.5) : s < 26 ? 7.5 : lerp(7.5, 50, (s - 26) / 6), brake: s < 26.3 });
    if (s > 18.5 && s < 25) o.push({ id: 'p1', k: 'person', x: lerp(7, -7, (s - 18.5) / 6.5), z: 12, alert: true });
    // bicicleta pela direita
    if (s > 27 && s < 35) o.push({ id: 'b1', k: 'bike', x: 2.3, z: lerp(22, -10, (s - 27) / 8) });
    // ponto cego: carro emparelhado à esquerda enquanto a seta está ligada
    if (s > 35.5 && s < 45) o.push({ id: 'c3', k: 'car', x: -3.5, z: s < 42 ? lerp(-16, -3.5, (s - 35.5) / 3) : lerp(-3.5, 30, (s - 42) / 3) });
    var tw = (s > 38.5 && s < 43.5) ? 2 : 0; if (tw !== d.turnLight) { d.turnLight = tw; push(); }
    if (window.MVDetect) MVDetect.set(o, true);
  }
  function simStart() { simT0 = Date.now(); mode = 'D'; d.turnLight = 0; window._simDet = true; simT = setInterval(simFrame, 100); }
  function simStop() { clearInterval(simT); simT = null; simSpeed = null; window._simDet = false; if (window.MVDetect) MVDetect.set([], false); }

  var parkT = null, parkT0 = 0;
  function parkSim() { if (parkT) { clearInterval(parkT); parkT = null; d.radar = null; d.reverse = false; if (window.MVDetect) MVDetect.set([], false); push(); return false; }
    parkT0 = Date.now(); mode = 'P'; d.reverse = true; parkT = setInterval(function () { var s = ((Date.now() - parkT0) / 1000) % 14, L = s < 2 ? 0 : s < 5 ? 2 : s < 8 ? 3 : s < 11 ? 4 : 0, R = s < 4 ? 0 : s < 7 ? 2 : s < 11 ? 3 : 0;
      d.radar = [0, 0, L, R, 0, 0, 0, 0, Math.max(L, R) > 2 ? 3 : 0].join(','); d.speed = L === 4 ? 0 : 3; if (window._applyCar) window._applyCar(d); }, 300); return true; }
  var doorT = null, doorT0 = 0;
  function doorSim() { if (doorT) { clearInterval(doorT); doorT = null; window._simDet = false; if (window.MVDetect) MVDetect.set([], false); return false; }
    doorT0 = Date.now(); mode = 'P'; d.reverse = false; window._simDet = true; push(); doorT = setInterval(function () { var s = ((Date.now() - doorT0) / 1000) % 9;
      if (window.MVDetect) MVDetect.set(s > 1.5 && s < 7 ? [{ id: 'm9', k: 'moto', x: -1.9, z: lerp(-24, 14, (s - 1.5) / 5.5), alert: true }] : [], true); }, 100); return true; }
  // dentro do app (com o carro): só um passeio automático, ligado e desligado em Sistema
  var inApp = null, inStep = 0;
  function inTour() { var T = [function () { mode = 'P'; d.turnLight = 0; }, function () { mode = 'D'; }, function () { d.turnLight = 2; }, function () { d.turnLight = 0; mode = 'C'; }];
    T[inStep++ % T.length](); push(); }
  window.MVDemo = { auto: !hasCar, park: parkSim, door: doorSim, detect: function () {
    if (simT) { simStop(); if (simOwn) { clearInterval(simOwn); simOwn = null; window._demoOn = false; window._demoWays = null; window._demoBuildings = null; window._demoAreas = null; window._demoMarks = null; if (window.Car3D && Car3D.setAreas) Car3D.setAreas([]); if (window.Car3D && Car3D.setBuildings) Car3D.setBuildings([]); if (window.MVStreets) MVStreets.reset(); if (window._applyCar && window._realLast) window._applyCar(window._realLast()); } return false; }
    if (hasCar && !window._demoOn) { window._demoOn = true; window._demoWays = demoWays(); window._demoBuildings = demoBuildings(); window._demoAreas = demoAreas(); window._demoMarks = demoMarks(); if (window.MVStreets) MVStreets.reset(); simOwn = setInterval(push, 500); }
    simStart(); push(); return true;
  }, toggle: function () {
    if (inApp) { clearInterval(inApp[0]); clearInterval(inApp[1]); inApp = null; window._demoOn = false; window._demoWays = null; window._demoBuildings = null; window._demoAreas = null; window._demoMarks = null; if (window.Car3D && Car3D.setAreas) Car3D.setAreas([]); if (window.Car3D && Car3D.setBuildings) Car3D.setBuildings([]); if (window.MVStreets) MVStreets.reset(); return false; }
    window._demoOn = true; window._demoWays = demoWays(); window._demoBuildings = demoBuildings(); window._demoAreas = demoAreas(); window._demoMarks = demoMarks(); if (window.MVStreets) MVStreets.reset(); inTour(); inApp = [setInterval(inTour, 6000), setInterval(push, 900)]; return true;
  }, start: function () {
    document.documentElement.classList.add('framed');
    function fit() { var k = Math.min(window.innerWidth / 1280, window.innerHeight / 660, 1.6);
      if (window.innerHeight > window.innerWidth) k = window.innerWidth / 1280;
      document.documentElement.style.setProperty('--k', k); }
    fit(); window.addEventListener('resize', fit);
    var bar = document.createElement('div'); bar.className = 'demo';
    var hint = document.createElement('p'); var row = document.createElement('div'); bar.appendChild(hint); bar.appendChild(row);
    var auto = true, step = 0, tourT = null;
    function b(txt, fn, key) { var e = document.createElement('button'); e.textContent = txt;
      e.onclick = function () { if (key !== autoKey) stopTour(); fn(); paint(); push(); }; e._k = key; row.appendChild(e); return e; }
    var autoKey = function () { return auto; };
    var bs = [b('Demonstração automática', function () { auto = !auto; if (auto) tour(); else clearTimeout(tourT); }, autoKey),
      b('P', function () { mode = 'P'; }, function () { return mode === 'P'; }), b('D', function () { mode = 'D'; }, function () { return mode === 'D'; }),
      b('Carregando', function () { mode = 'C'; }, function () { return mode === 'C'; }),
      b('Seta', function () { d.turnLight = d.turnLight === 2 ? 3 : d.turnLight === 3 ? 0 : 2; }, function () { return d.turnLight !== 0; }),
      b('Trânsito lento + seta', function () { slowDemo = !slowDemo; if (slowDemo) { mode = 'D'; d.turnLight = 0; setTimeout(function () { d.turnLight = 2; push(); }, 1500); } else d.turnLight = 0; }, function () { return slowDemo; }),
      b('Chuva forte em via rápida', function () { fastDemo = !fastDemo; d.wiper = fastDemo ? 2 : 0; if (fastDemo) mode = 'D';
        window._demoWx = fastDemo ? { mm: 9, gust: 30, day: true, next: 9, vis: 9000 } : { mm: 0, gust: 10, day: true, next: 0, vis: 20000 };
        window._demoRoad = fastDemo ? { name: 'BR-101', max: 80, type: 'trunk', curve: 0 } : null; }, function () { return fastDemo; }),
      b('Manobra (sensores)', function () { parkSim(); }, function () { return !!parkT; }),
      b('Moto ao abrir a porta', function () { doorSim(); }, function () { return !!doorT; }),
      b('Chuva', function () { d.wiper = d.wiper ? 0 : 1; }, function () { return !!d.wiper; }),
      b('Faróis', function () { d.dayLight = d.dayLight ? 0 : 1; }, function () { return !!d.dayLight; }),
      b('Bateria 9%', function () { d.soc = d.soc === 9 ? 75 : 9; d.rangeKm = d.soc === 9 ? 34 : 303; }, function () { return d.soc === 9; }),
      b('Porta', function () { d.doorFL = d.doorFL ? 0 : 1; d.lockFL = d.doorFL ? 1 : 2; }, function () { return d.doorFL === 1; }),
      b('Detecção (simulação)', function () { stopTour(); window.MVDemo.detect(); }, function () { return !!simT; }),
      b('Assistente', function () { document.getElementById('dkVoice').click(); }, function () { return false; })];
    function paint() { bs.forEach(function (e) { e.classList.toggle('on', e._k()); });
      hint.textContent = auto ? 'Demonstração automática: P, andando, seta, recarga e assistente. Toque em qualquer botão para controlar você mesmo.' : 'Modo manual: use os botões para simular o carro.'; }
    function stopTour() { auto = false; clearTimeout(tourT); }
    var TOUR = [[function () { mode = 'P'; d.turnLight = 0; }, 4500], [function () { mode = 'D'; }, 6000], [function () { d.turnLight = 2; }, 3500],
      [function () { d.turnLight = 0; d.wiper = 1; }, 5000], [function () { d.wiper = 0; }, 1500], [function () { mode = 'C'; }, 5000], [function () { document.getElementById('dkVoice').click(); }, 7000]];
    function tour() { if (!auto) return; var s = TOUR[step++ % TOUR.length]; s[0](); paint(); push(); tourT = setTimeout(tour, s[1]); }
    document.body.appendChild(bar); paint(); push(); setInterval(push, 900); tour();
  } };
})();
