'use strict';
/* Ruas em volta do carro para a via 3D. Busca o traçado no OpenStreetMap (Overpass) e entrega ao Car3D em metros. */
window.MVStreets = (function () {
  var WIDTH = { motorway: 14, trunk: 12, primary: 10, secondary: 9, tertiary: 8, residential: 6.5, unclassified: 6.5, living_street: 5.5, service: 4 };
  var junctions = [], aerial = true, W = [], ends = {};
  var mvP = null, moveH = null, epIx = 0;
  var snap = null, marks = [], pendingMarks = [], nextMark = null, curveKmh = null;
  var origin = null, fetchAt = null, busy = false, lastTry = 0, kmh = 0, prev = null;
  function meters(lat, lon) { return [(lon - origin.lon) * 111320 * Math.cos(origin.lat * Math.PI / 180), (lat - origin.lat) * 110540]; }
  function load(ways) {   // ways: [{type, pts:[[lat,lon],...]}]
    var out = ways.map(function (w) { var ty = String(w.type || '').replace('_link', ''), ow = !!w.oneway || ty === 'motorway', ln = w.lanes > 0 ? Math.min(6, w.lanes) : (ow ? (ty === 'motorway' || ty === 'trunk' ? 2 : 1) : 2);
      return { name: w.name || '', max: w.max || null, type: ty, lanes: ln, oneway: ow, w: w.lanes > 0 ? Math.max(3.6, ln * 3.3) : (WIDTH[ty] || 6), pts: w.pts.map(function (p) { return meters(p[0], p[1]); }) }; });
    if (window.Car3D && Car3D.setStreets) Car3D.setStreets(out);
    W = out; ends = {};
    W.forEach(function (w, wi) { [0, w.pts.length - 1].forEach(function (ix) { var kk = ek(w.pts[ix]); (ends[kk] = ends[kk] || []).push({ wi: wi, ix: ix }); }); });
    marks = (pendingMarks || []).map(function (mk) {
      var p = meters(mk.lat, mk.lon), best = null;
      W.forEach(function (w) { for (var i = 0; i < w.pts.length - 1; i++) { var a = w.pts[i], b = w.pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; if (l2 < 0.25) continue;
        var tt = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)), qx = a[0] + dx * tt, qy = a[1] + dy * tt, d = Math.pow(p[0] - qx, 2) + Math.pow(p[1] - qy, 2);
        if (!best || d < best.d) { var l = Math.sqrt(l2); best = { d: d, e: qx, n: qy, dx: dx / l, dy: dy / l, w: w.w }; } } });
      if (mk.k === 'school') return { k: 'school', e: p[0], n: p[1] };
      return best && best.d < 15 * 15 ? { k: mk.k, e: best.e, n: best.n, dx: best.dx, dy: best.dy, w: best.w, max: mk.max } : null;
    }).filter(Boolean);
    if (window.Car3D && Car3D.setFeatures) Car3D.setFeatures(marks.filter(function (f) { return f.k !== 'school' && f.k !== 'radar'; }));
    // cruzamentos: pontos que aparecem em duas ou mais ruas; rotatórias contam inteiras
    var seen = {}; junctions = [];
    ways.forEach(function (w, wi) { w.pts.forEach(function (p) {
      var key = p[0].toFixed(6) + ',' + p[1].toFixed(6), m = meters(p[0], p[1]);
      if (w.round) { junctions.push({ e: m[0], n: m[1], r: 60 }); return; }
      if (seen[key] == null) seen[key] = wi; else if (seen[key] !== wi && seen[key] !== -1) { seen[key] = -1; junctions.push({ e: m[0], n: m[1], r: 32 }); }
    }); });
  }
  // prédios ao redor: contornos do mapa aberto, só os mais próximos, para não pesar
  var showBuild = true; try { showBuild = localStorage.getItem('mvBuild') !== '0'; } catch (e) {}
  function loadBuildings(list, lat, lon) {   // list: [{pts:[[lat,lon],...], h}]
    if (!(window.Car3D && Car3D.setBuildings)) return;
    if (!showBuild) { Car3D.setBuildings([]); return; }
    var c = meters(lat, lon), out = list.map(function (b) {
      var pts = b.pts.map(function (p) { return meters(p[0], p[1]); }), sx = 0, sy = 0;
      pts.forEach(function (q) { sx += q[0]; sy += q[1]; });
      var cx = sx / pts.length - c[0], cy = sy / pts.length - c[1];
      return { pts: pts, h: b.h, d: cx * cx + cy * cy };
    }).filter(function (b) { return b.d < 150 * 150; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 160);
    Car3D.setBuildings(out);
  }
  function plantTrees(areas, extra) {
    if (!(window.Car3D && Car3D.setTrees)) return;
    var out = (extra || []).slice(0, 120);
    function inside(p, x, y) { var c = false; for (var i = 0, j = p.length - 1; i < p.length; j = i++) { if (((p[i][1] > y) !== (p[j][1] > y)) && (x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])) c = !c; } return c; }
    areas.forEach(function (a) { if (a.k !== 'green' || out.length > 240) return;
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; a.pts.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
      var step = Math.max(9, Math.sqrt((x1 - x0) * (y1 - y0) / 40));   // no máximo umas 40 por área
      for (var x = Math.ceil(x0 / step) * step; x < x1; x += step) for (var y = Math.ceil(y0 / step) * step; y < y1; y += step) {
        var hsh = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1, jx = (hsh - 0.5) * step * 0.6, jy = ((hsh * 7.31) % 1 - 0.5) * step * 0.6;
        if (out.length < 240 && inside(a.pts, x + jx, y + jy)) out.push({ e: x + jx, n: y + jy, h: 4.2 + hsh * 3.4 }); } });
    Car3D.setTrees(out);
  }
  function fetchBuildings(lat, lon) {
    if (!showBuild) return;
    if (window._demoBuildings) { loadBuildings(window._demoBuildings, lat, lon); if (window._demoAreas && window.Car3D && Car3D.setAreas) { var da = window._demoAreas.map(function (a) { return { k: a.k, w: a.w, pts: a.pts.map(function (p) { return meters(p[0], p[1]); }) }; }); Car3D.setAreas(da); plantTrees(da, []); } return; }
    var ar = '(around:380,' + lat + ',' + lon + ');';
    var q = '[out:json][timeout:14];(way[building](around:230,' + lat + ',' + lon + ');way[leisure~"^(park|garden|pitch|playground|golf_course)$"]' + ar + 'way[landuse~"^(grass|forest|meadow|recreation_ground|village_green|cemetery|orchard)$"]' + ar +
      'way[natural~"^(water|wood|scrub|grassland|beach|sand|bay)$"]' + ar + 'way[waterway~"^(river|stream|canal|riverbank)$"]' + ar + 'node[natural=tree](around:200,' + lat + ',' + lon + '););out geom;';
    fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var areas = [];
        (j.elements || []).forEach(function (e) { var tg = e.tags || {}; if (tg.building || !e.geometry || e.geometry.length < 2) return;
          var pts = e.geometry.map(function (g) { return meters(g.lat, g.lon); }), ww = tg.waterway;
          if (ww && ww !== 'riverbank') { areas.push({ k: 'river', pts: pts, w: ww === 'river' ? 16 : ww === 'canal' ? 9 : 4 }); return; }
          var k = (ww === 'riverbank' || /^(water|bay)$/.test(tg.natural || '')) ? 'water' : /^(beach|sand)$/.test(tg.natural || '') ? 'sand' : 'green';
          if (pts.length > 3) areas.push({ k: k, pts: pts }); });
        if (window.Car3D && Car3D.setAreas) Car3D.setAreas(areas);
        plantTrees(areas, (j.elements || []).filter(function (e) { return e.type === 'node' && e.tags && e.tags.natural === 'tree'; }).map(function (e) { var m2 = meters(e.lat, e.lon); return { e: m2[0], n: m2[1], h: 5.5 }; }));
        var list = (j.elements || []).filter(function (e) { return e.tags && e.tags.building && e.geometry && e.geometry.length > 3; }).map(function (e) {
          var tg = e.tags || {}, h = parseFloat(tg.height) || (parseFloat(tg['building:levels']) * 3) || 0;
          if (!h) { var k = 0, s2 = String(e.id); for (var i = 0; i < s2.length; i++) k = (k * 31 + s2.charCodeAt(i)) % 97; h = 5 + (k % 9); }   // sem altura no mapa: de 5 a 13 m, sempre a mesma para o mesmo prédio
          return { pts: e.geometry.map(function (g) { return [g.lat, g.lon]; }), h: h };
        });
        loadBuildings(list, lat, lon);
      }).catch(function () {});
  }
  function fetchAround(lat, lon) {
    if (busy || Date.now() - lastTry < 5000) return; busy = true; lastTry = Date.now();
    var carAt = { lat: lat, lon: lon };
    // o centro da busca vai uns 220 m à frente do carro: sobra rua carregada no sentido em que ele anda
    if (lastH != null && kmh > 12) { lat += Math.cos(lastH) * 220 / 110540; lon += Math.sin(lastH) * 220 / (111320 * Math.cos(lat * Math.PI / 180)); }
    if (window._demoWays) { fetchAt = carAt; pendingMarks = window._demoMarks || []; load(window._demoWays); fetchBuildings(lat, lon); busy = false; return; }
    var q = '[out:json][timeout:12];way[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)(_link)?$"](around:620,' + lat + ',' + lon + ');' +
      'node[highway~"^(traffic_signals|crossing|speed_camera|stop)$"](around:620,' + lat + ',' + lon + ');node[traffic_calming~"^(bump|hump|table|yes)$"](around:620,' + lat + ',' + lon + ');' +
      'nwr[amenity~"^(school|kindergarten)$"](around:320,' + lat + ',' + lon + '););out geom;';
    q = q.replace('[timeout:12];way', '[timeout:12];(way');
    var EP = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
    fetch(EP[epIx % EP.length], { method: 'POST', body: 'data=' + encodeURIComponent(q) })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (j) {
        var marks = [];
        (j.elements || []).forEach(function (e) { var tg = e.tags || {}, k = tg.highway === 'stop' ? 'stop' : tg.highway === 'speed_camera' ? 'radar' : tg.highway === 'traffic_signals' ? 'signal' : tg.highway === 'crossing' ? 'cross' : tg.traffic_calming ? 'bump' : tg.amenity ? 'school' : null; if (!k) return;
          var la = e.lat, lo = e.lon; if (la == null && e.bounds) { la = (e.bounds.minlat + e.bounds.maxlat) / 2; lo = (e.bounds.minlon + e.bounds.maxlon) / 2; }
          if (la != null) marks.push({ k: k, lat: la, lon: lo, max: parseInt(tg.maxspeed, 10) || null }); });
        pendingMarks = marks;
        var ways = (j.elements || []).filter(function (e) { return e.tags && e.tags.highway && e.geometry && e.geometry.length > 1; })
          .map(function (e) { return { type: e.tags && e.tags.highway, name: e.tags && e.tags.name, max: e.tags && parseInt(e.tags.maxspeed, 10) || null, lanes: e.tags && parseInt(e.tags.lanes, 10) || 0, oneway: !!(e.tags && (e.tags.oneway === 'yes' || e.tags.junction === 'roundabout')), round: !!(e.tags && (e.tags.junction === 'roundabout' || e.tags.junction === 'circular')), pts: e.geometry.map(function (g) { return [g.lat, g.lon]; }) }; });
        if (ways.length) { fetchAt = carAt; load(ways); setTimeout(function () { fetchBuildings(lat, lon); }, 1200); }
      }).catch(function () { epIx++; }).then(function () { busy = false; });   // falhou: na próxima tenta o servidor reserva
  }
  function onGps(lat, lon, headingDeg) {
    if (lat == null || lon == null) return;
    if (!origin) origin = { lat: lat, lon: lon };
    // rumo: se o GPS não informar (ou o carro estiver devagar), usa o deslocamento dos últimos metros
    if (!mvP) mvP = { lat: lat, lon: lon };
    else { var mvD = dist(mvP, { lat: lat, lon: lon }); if (mvD > 6) { var bx = (lon - mvP.lon) * Math.cos(lat * Math.PI / 180), by = lat - mvP.lat; moveH = (Math.atan2(bx, by) * 180 / Math.PI + 360) % 360; mvP = { lat: lat, lon: lon }; } }
    if (headingDeg == null && moveH != null) headingDeg = moveH; if (headingDeg != null) window._heading = headingDeg;
    var now = Date.now();
    if (prev) { var d = dist(prev, { lat: lat, lon: lon }), dt = (now - prev.t) / 1000; if (dt > 0.4) { kmh = kmh * 0.5 + (d / dt * 3.6) * 0.5; prev = { lat: lat, lon: lon, t: now }; } }
    else prev = { lat: lat, lon: lon, t: now };
    if (!fetchAt || dist(fetchAt, { lat: lat, lon: lon }) > 220) fetchAround(lat, lon);
    var m = meters(lat, lon);
    if (headingDeg != null) lastH = headingDeg * Math.PI / 180;
    var street = lastH == null ? null : ahead(m, lastH);   // também atualiza a rua atual (nome, limite, tipo)
    if (snap && street) street = street.map(function (q) { return [q[0] + snap.ox, q[1] + snap.oy]; });
    if (window.Car3D && Car3D.setPose) Car3D.setPose(snap ? snap.e : m[0], snap ? snap.n : m[1], headingDeg == null ? null : headingDeg * Math.PI / 180);
    var rc = window.MVNav && MVNav.isActive && MVNav.isActive() && MVNav.coords ? MVNav.coords() : null, routed = rc ? alongRoute(rc, lat, lon) : null;
    if (window.Car3D && Car3D.setPathAhead) Car3D.setPathAhead(routed || street);
    // o próximo sinal do mapa no caminho: à frente, na mesma rua (escola vale num raio maior, em qualquer lado)
    nextMark = null; var sch = null, rad = null;
    if (lastH != null) { var hx2 = Math.sin(lastH), hy2 = Math.cos(lastH), cm = snap ? [snap.e, snap.n] : m;
      marks.forEach(function (f) { var dx = f.e - cm[0], dy = f.n - cm[1], al = dx * hx2 + dy * hy2, la = Math.abs(dx * hy2 - dy * hx2);
        if (f.k === 'school') { var ds = Math.sqrt(dx * dx + dy * dy); if (ds < 160 && al > -20 && (!sch || ds < sch.d)) sch = { k: 'school', d: ds }; return; }
        if (f.k === 'radar') { if (al > 4 && al < 320 && la < 6 + al * 0.05 && (!rad || al < rad.d)) rad = { k: 'radar', d: al, max: f.max }; return; }
        if (al > 4 && al < 130 && la < 5 + al * 0.07 && (!nextMark || al < nextMark.d)) nextMark = { k: f.k, d: al }; }); }
    if (rad) nextMark = rad;   // radar tem prioridade na plaquinha
    if (sch && (!nextMark || nextMark.d > 60)) nextMark = sch;
    // quanto mais perto de um cruzamento, mais a câmera sobe (0 = atrás do carro, 1 = de cima)
    var best = 0;
    if (aerial) junctions.forEach(function (j) { var dx = j.e - m[0], dy = j.n - m[1], d = Math.sqrt(dx * dx + dy * dy);
      var k = d >= j.r ? 0 : Math.min(1, (j.r - d) / (j.r * 0.45)); if (k > best) best = k; });
    if (window.Car3D && Car3D.setOverhead) Car3D.setOverhead(best);
  }
  function ek(p) { return Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2); }
  // a rua à frente: acha o trecho em que o carro está e segue por ele uns 50 m, continuando na rua que dá sequência
  function ahead(m, h) {
    var hx = Math.sin(h), hy = Math.cos(h), best = null;
    W.forEach(function (w, wi) { for (var i = 0; i < w.pts.length - 1; i++) {
      var a = w.pts[i], b = w.pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; if (l2 < 0.25) continue;
      var t = Math.max(0, Math.min(1, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / l2)), qx = a[0] + dx * t, qy = a[1] + dy * t;
      var d = Math.sqrt(Math.pow(m[0] - qx, 2) + Math.pow(m[1] - qy, 2)), al = (dx * hx + dy * hy) / Math.sqrt(l2);
      if (d < 14 && Math.abs(al) > 0.55 && (!best || d < best.d)) best = { d: d, wi: wi, i: i, q: [qx, qy], fwd: al > 0 };
    } });
    current = best ? W[best.wi] : null;
    // encaixe na faixa: o GPS erra alguns metros, então o carro é posto no meio da sua mão (à direita, em via de mão dupla)
    snap = null;
    if (best) { var sw = W[best.wi], sa = sw.pts[best.i], sb = sw.pts[best.i + 1], sl = Math.sqrt(Math.pow(sb[0] - sa[0], 2) + Math.pow(sb[1] - sa[1], 2)) || 1,
        tx = (sb[0] - sa[0]) / sl * (best.fwd ? 1 : -1), ty = (sb[1] - sa[1]) / sl * (best.fwd ? 1 : -1), off = sw.oneway ? 0 : (sw.w || 6) / 4;
      snap = { e: best.q[0] + ty * off, n: best.q[1] - tx * off, ox: ty * off, oy: -tx * off }; }
    if (!best) return null;
    var pts = [best.q], left = 42, cur = best.q, w = W[best.wi], step = best.fwd ? 1 : -1, i = best.fwd ? best.i + 1 : best.i, dir = [hx, hy], guard = 0;
    while (left > 0 && guard++ < 80) {
      if (i < 0 || i >= w.pts.length) {
        var cand = null, score = 0.6;
        (ends[ek(cur)] || []).forEach(function (e) { var ww = W[e.wi]; if (ww === w) return;
          var st = e.ix === 0 ? 1 : -1, n = ww.pts[e.ix + st], p0 = ww.pts[e.ix], l = Math.sqrt(Math.pow(n[0] - p0[0], 2) + Math.pow(n[1] - p0[1], 2)) || 1;
          var sc = ((n[0] - p0[0]) * dir[0] + (n[1] - p0[1]) * dir[1]) / l; if (sc > score) { score = sc; cand = { w: ww, i: e.ix + st, step: st }; } });
        if (!cand) break; w = cand.w; i = cand.i; step = cand.step; continue;
      }
      var nx = w.pts[i], dd = Math.sqrt(Math.pow(nx[0] - cur[0], 2) + Math.pow(nx[1] - cur[1], 2));
      if (dd < 0.05) { i += step; continue; }
      dir = [(nx[0] - cur[0]) / dd, (nx[1] - cur[1]) / dd];
      if (dd >= left) { pts.push([cur[0] + dir[0] * left, cur[1] + dir[1] * left]); left = 0; } else { pts.push(nx); left -= dd; cur = nx; i += step; }
    }
    if (left > 0) { var ex = Math.min(left, 8); pts.push([cur[0] + dir[0] * ex, cur[1] + dir[1] * ex]); }
    return finish(pts);
  }
  function finish(pts) {
    // reamostra a cada ~3 m e arredonda as quinas
    var out = [pts[0]], k;
    for (k = 1; k < pts.length; k++) { var A = out[out.length - 1], B = pts[k], L = Math.sqrt(Math.pow(B[0] - A[0], 2) + Math.pow(B[1] - A[1], 2)), n2 = Math.max(1, Math.round(L / 3));
      for (var s2 = 1; s2 <= n2; s2++) out.push([A[0] + (B[0] - A[0]) * s2 / n2, A[1] + (B[1] - A[1]) * s2 / n2]); }
    for (var pass = 0; pass < 2; pass++) { var sm = [out[0]]; for (k = 1; k < out.length - 1; k++) sm.push([(out[k - 1][0] + 2 * out[k][0] + out[k + 1][0]) / 4, (out[k - 1][1] + 2 * out[k][1] + out[k + 1][1]) / 4]); sm.push(out[out.length - 1]); out = sm; }
    curve = 0;
    if (out.length > 3) { var a0 = Math.atan2(out[1][0] - out[0][0], out[1][1] - out[0][1]);
      for (k = 2; k < out.length; k++) { var a1 = Math.atan2(out[k][0] - out[k - 1][0], out[k][1] - out[k - 1][1]), dd2 = Math.abs(a1 - a0); if (dd2 > Math.PI) dd2 = 2 * Math.PI - dd2; if (dd2 > curve) curve = dd2; } }
    curve = curve * 180 / Math.PI;
    curveKmh = null;
    if (out.length > 9) { var minR = 1e9;
      for (k = 4; k < out.length - 4; k++) { var h0 = Math.atan2(out[k][0] - out[k - 4][0], out[k][1] - out[k - 4][1]), h1 = Math.atan2(out[k + 4][0] - out[k][0], out[k + 4][1] - out[k][1]), dh = Math.abs(h1 - h0); if (dh > Math.PI) dh = 2 * Math.PI - dh;
        if (dh > 0.08) { var R = 12 / dh; if (R < minR) minR = R; } }   // 12 m de arco entre as duas medidas
      if (minR < 400) curveKmh = Math.max(15, Math.floor(Math.sqrt(2.2 * minR) * 3.6 / 5) * 5); }
    return out;
  }
  // com rota ativa, a luz segue a rota (dobra na esquina certa) em vez da rua em frente
  function alongRoute(rc, lat, lon) {
    var m = meters(lat, lon), best = null, i;
    for (i = 0; i < rc.length - 1; i++) { var a = meters(rc[i][0], rc[i][1]), b = meters(rc[i + 1][0], rc[i + 1][1]), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; if (l2 < 0.01) continue;
      var t = Math.max(0, Math.min(1, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / l2)), q = [a[0] + dx * t, a[1] + dy * t], d = Math.pow(m[0] - q[0], 2) + Math.pow(m[1] - q[1], 2);
      if (!best || d < best.d) best = { d: d, i: i, q: q }; }
    if (!best || best.d > 60 * 60) return null;
    var pts = [best.q], left = 42, cur = best.q;
    for (i = best.i + 1; i < rc.length && left > 0; i++) { var nx = meters(rc[i][0], rc[i][1]), dd = Math.sqrt(Math.pow(nx[0] - cur[0], 2) + Math.pow(nx[1] - cur[1], 2)); if (dd < 0.05) continue;
      if (dd >= left) { pts.push([cur[0] + (nx[0] - cur[0]) * left / dd, cur[1] + (nx[1] - cur[1]) * left / dd]); left = 0; } else { pts.push(nx); left -= dd; cur = nx; } }
    return pts.length > 1 ? finish(pts) : null;
  }
  var lastH = null, current = null, curve = 0;
  function dist(a, b) { var x = (b.lon - a.lon) * 111320 * Math.cos(a.lat * Math.PI / 180), y = (b.lat - a.lat) * 110540; return Math.sqrt(x * x + y * y); }
  return { setBuildings: function (v) { showBuild = !!v; try { localStorage.setItem('mvBuild', v ? '1' : '0'); } catch (e) {} if (!v && window.Car3D && Car3D.setBuildings) Car3D.setBuildings([]); else if (fetchAt) fetchBuildings(fetchAt.lat, fetchAt.lon); }, buildings: function () { return showBuild; }, reset: function () { fetchAt = null; lastTry = 0; }, info: function () { return current ? { name: current.name, max: current.max, type: current.type, curve: curve, curveKmh: curveKmh, lanes: current.lanes, next: nextMark } : null; }, setAerial: function (on) { aerial = !!on; if (!on && window.Car3D && Car3D.setOverhead) Car3D.setOverhead(0); }, onGps: onGps, speed: function () { return kmh; } };
})();
