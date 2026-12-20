'use strict';
/* Navegação nativa do MINI VISION — rota desenhada na nossa tela, curva a curva,
   com voz. Usa OSRM (grátis) pra rota e os serviços do OpenStreetMap. A navegação
   de verdade com trânsito ao vivo continua a um toque no Google ("Abrir no Google").
   Só leitura do carro: nada aqui manda comando pro veículo. */

var MVNav = (function () {
  var active = false;
  var route = null;        // { coords:[[lat,lon]...], steps:[...], distance, duration }
  var curStep = 1;         // índice da próxima manobra (0 = partida)
  var dest = null;         // { lat, lon, label }
  var offCount = 0;        // ticks fora da rota (p/ recálculo)
  var sim = null;          // timer da simulação
  var startedAt = 0;

  // -------- utilidades de distância/direção --------
  function hav(a1, o1, a2, o2) {
    var R = 6371000, dLat = (a2 - a1) * Math.PI / 180, dLon = (o2 - o1) * Math.PI / 180;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a1 * Math.PI / 180) * Math.cos(a2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)); // metros
  }
  function bearing(a1, o1, a2, o2) {
    var y = Math.sin((o2 - o1) * Math.PI / 180) * Math.cos(a2 * Math.PI / 180);
    var x = Math.cos(a1 * Math.PI / 180) * Math.sin(a2 * Math.PI / 180) -
      Math.sin(a1 * Math.PI / 180) * Math.cos(a2 * Math.PI / 180) * Math.cos((o2 - o1) * Math.PI / 180);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  function fmtDist(m) {
    if (m == null) return '--';
    if (m < 20) return 'agora';
    if (m < 1000) return (Math.round(m / 10) * 10) + ' m';
    return (m / 1000).toFixed(1).replace('.', ',') + ' km';
  }
  function fmtClock(ms) {
    var d = new Date(ms);
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  // -------- tradução das manobras p/ português --------
  function instr(step, withRoad) {
    var m = step.maneuver || {}, t = m.type || 'turn', mod = m.modifier || '';
    var road = step.name && step.name.trim() ? step.name.trim() : '';
    var base;
    if (t === 'depart') base = 'Siga em frente';
    else if (t === 'arrive') return 'Você chegou' + (dest && dest.label ? ' em ' + dest.label : '');
    else if (t === 'roundabout' || t === 'rotary') {
      var ex = m.exit ? (' e pegue a ' + m.exit + 'ª saída') : '';
      base = 'Entre na rotatória' + ex;
    }
    else if (t === 'merge') base = 'Entre na via' + sideSuffix(mod);
    else if (t === 'on ramp' || t === 'off ramp') base = 'Pegue o acesso' + sideSuffix(mod);
    else if (t === 'fork') base = 'Mantenha-se' + (mod.indexOf('left') >= 0 ? ' à esquerda' : ' à direita');
    else if (t === 'end of road') base = 'No fim da via, vire' + (mod.indexOf('left') >= 0 ? ' à esquerda' : ' à direita');
    else if (t === 'continue' || t === 'new name' || mod === 'straight') base = 'Siga em frente';
    else base = turnText(mod);
    if (withRoad && road && t !== 'depart') base += ' na ' + road;
    return base;
  }
  function turnText(mod) {
    switch (mod) {
      case 'left': return 'Vire à esquerda';
      case 'right': return 'Vire à direita';
      case 'slight left': return 'Mantenha-se à esquerda';
      case 'slight right': return 'Mantenha-se à direita';
      case 'sharp left': return 'Curva fechada à esquerda';
      case 'sharp right': return 'Curva fechada à direita';
      case 'uturn': return 'Faça o retorno';
      default: return 'Siga em frente';
    }
  }
  function sideSuffix(mod) {
    if (!mod) return '';
    if (mod.indexOf('left') >= 0) return ' à esquerda';
    if (mod.indexOf('right') >= 0) return ' à direita';
    return '';
  }
  function arrow(step) {
    var m = step.maneuver || {}, t = m.type || 'turn', mod = m.modifier || '';
    if (t === 'arrive') return '●';
    if (t === 'roundabout' || t === 'rotary') return '⟳';
    if (t === 'depart' || t === 'continue' || t === 'new name' || mod === 'straight') return '↑';
    switch (mod) {
      case 'left': return '↰';
      case 'right': return '↱';
      case 'slight left': return '↖';
      case 'slight right': return '↗';
      case 'sharp left': return '⬐';
      case 'sharp right': return '⬏';
      case 'uturn': return '↶';
      default: return '↑';
    }
  }

  // -------- card de navegação (UI) --------
  function ensureCard() {
    if (document.getElementById('navCard')) return;
    var host = document.querySelector('.mappanel') || document.body;
    var c = document.createElement('div');
    c.className = 'navcard';
    c.id = 'navCard';
    c.innerHTML =
      '<div class="nav-head" id="navHead">Rota do MINI VISION</div>' +
      '<div class="nav-main">' +
        '<div class="nav-arrow" id="navArrow">↑</div>' +
        '<div class="nav-txt"><div class="nav-dist" id="navDist">--</div>' +
        '<div class="nav-road" id="navRoad">Calculando rota…</div></div>' +
      '</div>' +
      '<div class="nav-foot">' +
        '<span id="navEta">--</span>' +
        '<span class="nav-btns">' +
          '<button id="navGoogle" class="nav-gbtn">Abrir no Maps</button>' +
          '<button id="navStop" class="nav-sbtn">Encerrar</button>' +
        '</span>' +
      '</div>';
    host.appendChild(c);
    document.getElementById('navStop').addEventListener('click', function () { stop(true); });
    document.getElementById('navGoogle').addEventListener('click', function () {
      try { if (dest && window.MiniVision && MiniVision.navigateTo) MiniVision.navigateTo(dest.lat, dest.lon, dest.label || 'Destino'); } catch (e) {}
    });
  }
  function showCard(on) {
    ensureCard();
    document.getElementById('navCard').classList.toggle('on', !!on);
    document.body.classList.toggle('navigating', !!on); // esconde a busca do mapa
  }

  // -------- fala --------
  // cada instrução toca um som curto; a voz só fala se o dono ligou em Sistema
  function say(txt) { try { if (window.MVSound) MVSound.play('info', 3000); if (window._navVoice && window.MiniVision && MiniVision.speak) MiniVision.speak(txt); } catch (e) {} }

  // -------- busca da rota (OSRM) --------
  function fetchRoute(from, to) {
    var q = from.lon + ',' + from.lat + ';' + to.lon + ',' + to.lat + '?overview=full&geometries=geojson&steps=true&annotations=false';
    var hosts = ['https://router.project-osrm.org/route/v1/driving/', 'https://routing.openstreetmap.de/routed-car/route/v1/driving/'];
    function get(i) { return fetch(hosts[i] + q).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { if (!j || !j.routes || !j.routes[0]) throw 0; return j; })
      .catch(function (e) { if (i + 1 < hosts.length) return get(i + 1); throw e; }); }
    return get(0).then(function (j) {
      if (!j || !j.routes || !j.routes[0]) throw 0;
      var r0 = j.routes[0], leg = r0.legs[0];
      return {
        coords: r0.geometry.coordinates.map(function (c) { return [c[1], c[0]]; }), // [lat,lon]
        steps: leg.steps.map(function (s) {
          return {
            name: s.name || '',
            distance: s.distance, duration: s.duration,
            maneuver: {
              type: s.maneuver.type, modifier: s.maneuver.modifier, exit: s.maneuver.exit,
              lat: s.maneuver.location[1], lon: s.maneuver.location[0]
            },
            _v: {}
          };
        }),
        distance: r0.distance, duration: r0.duration
      };
    });
  }

  // -------- começar / parar --------
  function start(d, opts) {
    opts = opts || {};
    dest = { lat: d.lat, lon: d.lon, label: d.label || d.name || 'Destino' };
    showCard(true);
    document.getElementById('navRoad').textContent = 'Calculando rota…';
    document.getElementById('navDist').textContent = '--';
    var from = opts.from || window._gps;
    window._navWaiting = null;
    if (!from && !opts.route) {
      // sem sinal agora (garagem, por exemplo): parte da última posição conhecida e avisa
      var lp = ''; try { lp = (window.MiniVision && window.MiniVision.lastPos && window.MiniVision.lastPos()) || ''; } catch (e) {}
      var q = lp.split(',');
      if (q.length >= 2 && isFinite(parseFloat(q[0])) && isFinite(parseFloat(q[1]))) { from = { lat: parseFloat(q[0]), lon: parseFloat(q[1]) }; window._navFromLast = true; }
    }
    if (!from && !opts.route) {
      document.getElementById('navRoad').textContent = 'Sem sinal de GPS. A rota aparece assim que o carro pegar sinal.';
      window._navWaiting = dest;   // quando a posição chegar, a rota é traçada sozinha
      return;
    }
    var ready = opts.route ? Promise.resolve(opts.route) : fetchRoute(from, dest);
    ready.then(function (r) {
      var hd = document.getElementById('navHead'); if (hd) hd.textContent = 'Rota do MINI VISION · ' + dest.label;
      if (!opts.route && r.distance != null && r.distance < 80) {   // já está no endereço: não abre uma rota de zero metros
        showCard(false); try { if (window.mvToast) mvToast('Você já está neste endereço.'); } catch (e) {}
        return;
      }
      route = r; curStep = 1; offCount = 0; active = true; startedAt = Date.now();
      try { if (window.navDrawRoute) navDrawRoute(route.coords); } catch (e) {}
      var first = route.steps[Math.min(curStep, route.steps.length - 1)];
      say('Rota iniciada. ' + instr(first, true) + '. Chegada em ' + Math.round(route.duration / 60) + ' minutos.');
      if (opts.simulate) startSim();
      if (from) onGps(from.lat, from.lon, window._heading);
    }).catch(function () {
      document.getElementById('navRoad').textContent = 'Não consegui traçar a rota agora. Tente de novo ou abra no Maps.';
      say('Não consegui traçar a rota. Verifique a internet do carro.');
    });
  }

  function stop(byUser) {
    active = false; route = null; dest = null;
    if (sim) { clearInterval(sim); sim = null; }
    try { if (window.navClearRoute) navClearRoute(); } catch (e) {}
    showCard(false);
    if (byUser) say('Navegação encerrada.');
  }

  // -------- avanço a cada posição do GPS --------
  function distToRoute(lat, lon) {
    if (!route || !route.coords.length) return 0;
    var best = Infinity;
    for (var i = 0; i < route.coords.length; i++) {
      var d = hav(lat, lon, route.coords[i][0], route.coords[i][1]);
      if (d < best) best = d;
    }
    return best;
  }
  function remainingMeters(lat, lon) {
    if (!route) return 0;
    var steps = route.steps, idx = Math.min(curStep, steps.length - 1);
    var tgt = steps[idx].maneuver;
    var m = hav(lat, lon, tgt.lat, tgt.lon);
    for (var i = idx + 1; i < steps.length; i++) m += steps[i].distance;
    return m;
  }

  function onGps(lat, lon, heading) {
    if (!active || !route) return;
    var steps = route.steps;
    var idx = Math.min(curStep, steps.length - 1);
    var tgt = steps[idx].maneuver;
    var dMan = hav(lat, lon, tgt.lat, tgt.lon); // metros até a próxima manobra

    // chegou na manobra -> avança
    if (dMan < 22 && curStep < steps.length - 1) {
      curStep++;
      idx = curStep; tgt = steps[idx].maneuver; dMan = hav(lat, lon, tgt.lat, tgt.lon);
    }

    var step = steps[idx];
    // chegada
    if (step.maneuver.type === 'arrive' && dMan < 30) {
      updateCardUI(step, 0, lat, lon);
      say('Você chegou' + (dest && dest.label ? ' em ' + dest.label : '') + '.');
      try { if (window.navArrived) navArrived(); } catch (e) {}
      setTimeout(function () { stop(false); }, 2500);
      return;
    }

    // voz: avisa a ~400m e a ~90m (uma vez cada)
    if (step.maneuver.type !== 'depart') {
      if (dMan <= 420 && dMan > 300 && !step._v.far) { step._v.far = 1; say('Em ' + fmtDist(dMan) + ', ' + instr(step, true) + '.'); }
      if (dMan <= 95 && !step._v.near) { step._v.near = 1; say(instr(step, false) + '.'); }
    }

    updateCardUI(step, dMan, lat, lon);

    // fora da rota -> recalcula
    var off = distToRoute(lat, lon);
    if (off > 55) { offCount++; } else { offCount = 0; }
    if (offCount >= 3 && dest) {
      offCount = 0;
      say('Recalculando a rota.');
      fetchRoute({ lat: lat, lon: lon }, dest).then(function (r) {
        route = r; curStep = 1;
        try { if (window.navDrawRoute) navDrawRoute(route.coords); } catch (e) {}
      }).catch(function () {});
    }
  }

  function updateCardUI(step, dMan, lat, lon) {
    ensureCard();
    document.getElementById('navArrow').textContent = arrow(step);
    document.getElementById('navDist').textContent = fmtDist(dMan);
    document.getElementById('navRoad').textContent = instr(step, true);
    // ETA: distância restante / velocidade média da rota
    var remM = remainingMeters(lat, lon);
    var vmed = route.distance > 0 ? (route.distance / route.duration) : 11; // m/s
    var remSec = vmed > 0 ? remM / vmed : 0;
    var eta = Date.now() + remSec * 1000;
    document.getElementById('navEta').textContent =
      'Chegada ' + fmtClock(eta) + ' · ' + fmtDist(remM) + ' · ' + Math.round(remSec / 60) + ' min';
  }

  // -------- simulador (preview, sem GPS) --------
  function startSim() {
    if (sim) clearInterval(sim);
    if (!route || !route.coords.length) return;
    var pts = route.coords, i = 0, frac = 0;
    var stepMeters = 45; // ~ avança 45m por tick (≈ simula velocidade)
    sim = setInterval(function () {
      if (!active || i >= pts.length - 1) { clearInterval(sim); sim = null; return; }
      var a = pts[i], b = pts[i + 1];
      var segLen = hav(a[0], a[1], b[0], b[1]) || 1;
      frac += stepMeters / segLen;
      while (frac >= 1 && i < pts.length - 1) { frac -= 1; i++; a = pts[i]; b = pts[Math.min(i + 1, pts.length - 1)]; segLen = hav(a[0], a[1], b[0], b[1]) || 1; }
      var lat = a[0] + (b[0] - a[0]) * frac, lon = a[1] + (b[1] - a[1]) * frac;
      var hd = bearing(a[0], a[1], b[0], b[1]);
      window._gps = { lat: lat, lon: lon }; window._heading = hd;
      try { if (window.updateGps) updateGps(lat, lon, hd); } catch (e) {}
    }, 600);
  }

  return {
    start: start, stop: stop, onGps: onGps,
    isActive: function () { return active; },
    coords: function () { return active && route ? route.coords : null; },
    // rota de demonstração p/ o preview (sem internet): traça um caminho curto com manobras
    demoRoute: function () {
      // pequeno trajeto em Balneário Camboriú (lat,lon) só pra ver a navegação funcionando
      var pts = [
        [-26.9906, -48.6349], [-26.9890, -48.6350], [-26.9875, -48.6351],
        [-26.9874, -48.6330], [-26.9873, -48.6305], [-26.9860, -48.6304],
        [-26.9845, -48.6303], [-26.9844, -48.6280], [-26.9843, -48.6258]
      ];
      return {
        coords: pts,
        distance: 2600, duration: 360,
        steps: [
          { name: 'Rua 3500', distance: 350, duration: 50, maneuver: { type: 'depart', modifier: '', lat: pts[0][0], lon: pts[0][1] }, _v: {} },
          { name: 'Avenida Brasil', distance: 600, duration: 80, maneuver: { type: 'turn', modifier: 'right', lat: pts[2][0], lon: pts[2][1] }, _v: {} },
          { name: 'Terceira Avenida', distance: 700, duration: 95, maneuver: { type: 'turn', modifier: 'left', lat: pts[4][0], lon: pts[4][1] }, _v: {} },
          { name: 'Avenida do Estado', distance: 650, duration: 90, maneuver: { type: 'turn', modifier: 'right', lat: pts[6][0], lon: pts[6][1] }, _v: {} },
          { name: '', distance: 0, duration: 0, maneuver: { type: 'arrive', modifier: '', lat: pts[8][0], lon: pts[8][1] }, _v: {} }
        ]
      };
    }
  };
})();
window.MVNav = MVNav;
