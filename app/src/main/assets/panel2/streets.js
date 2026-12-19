'use strict';
/* Ruas em volta do carro para a via 3D. Busca o traçado no OpenStreetMap (Overpass) e entrega ao Car3D em metros. */
window.MVStreets = (function () {
  var WIDTH = { motorway: 14, trunk: 12, primary: 10, secondary: 9, tertiary: 8, residential: 6.5, unclassified: 6.5, living_street: 5.5, service: 4 };
  var junctions = [], aerial = true;
  var origin = null, fetchAt = null, busy = false, lastTry = 0, kmh = 0, prev = null;
  function meters(lat, lon) { return [(lon - origin.lon) * 111320 * Math.cos(origin.lat * Math.PI / 180), (lat - origin.lat) * 110540]; }
  function load(ways) {   // ways: [{type, pts:[[lat,lon],...]}]
    var out = ways.map(function (w) { return { w: WIDTH[String(w.type).replace('_link', '')] || 6, pts: w.pts.map(function (p) { return meters(p[0], p[1]); }) }; });
    if (window.Car3D && Car3D.setStreets) Car3D.setStreets(out);
    // cruzamentos: pontos que aparecem em duas ou mais ruas; rotatórias contam inteiras
    var seen = {}; junctions = [];
    ways.forEach(function (w, wi) { w.pts.forEach(function (p) {
      var key = p[0].toFixed(6) + ',' + p[1].toFixed(6), m = meters(p[0], p[1]);
      if (w.round) { junctions.push({ e: m[0], n: m[1], r: 60 }); return; }
      if (seen[key] == null) seen[key] = wi; else if (seen[key] !== wi && seen[key] !== -1) { seen[key] = -1; junctions.push({ e: m[0], n: m[1], r: 32 }); }
    }); });
  }
  function fetchAround(lat, lon) {
    if (busy || Date.now() - lastTry < 8000) return; busy = true; lastTry = Date.now();
    if (window._demoWays) { fetchAt = { lat: lat, lon: lon }; load(window._demoWays); busy = false; return; }
    var q = '[out:json][timeout:12];way[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)(_link)?$"](around:420,' + lat + ',' + lon + ');out geom;';
    fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var ways = (j.elements || []).filter(function (e) { return e.geometry && e.geometry.length > 1; })
          .map(function (e) { return { type: e.tags && e.tags.highway, round: !!(e.tags && (e.tags.junction === 'roundabout' || e.tags.junction === 'circular')), pts: e.geometry.map(function (g) { return [g.lat, g.lon]; }) }; });
        if (ways.length) { fetchAt = { lat: lat, lon: lon }; load(ways); }
      }).catch(function () {}).then(function () { busy = false; });
  }
  function onGps(lat, lon, headingDeg) {
    if (lat == null || lon == null) return;
    if (!origin) origin = { lat: lat, lon: lon };
    var now = Date.now();
    if (prev) { var d = dist(prev, { lat: lat, lon: lon }), dt = (now - prev.t) / 1000; if (dt > 0.4) { kmh = kmh * 0.5 + (d / dt * 3.6) * 0.5; prev = { lat: lat, lon: lon, t: now }; } }
    else prev = { lat: lat, lon: lon, t: now };
    if (!fetchAt || dist(fetchAt, { lat: lat, lon: lon }) > 200) fetchAround(lat, lon);
    var m = meters(lat, lon);
    if (window.Car3D && Car3D.setPose) Car3D.setPose(m[0], m[1], headingDeg == null ? null : headingDeg * Math.PI / 180);
    // quanto mais perto de um cruzamento, mais a câmera sobe (0 = atrás do carro, 1 = de cima)
    var best = 0;
    if (aerial) junctions.forEach(function (j) { var dx = j.e - m[0], dy = j.n - m[1], d = Math.sqrt(dx * dx + dy * dy);
      var k = d >= j.r ? 0 : Math.min(1, (j.r - d) / (j.r * 0.45)); if (k > best) best = k; });
    if (window.Car3D && Car3D.setOverhead) Car3D.setOverhead(best);
  }
  function dist(a, b) { var x = (b.lon - a.lon) * 111320 * Math.cos(a.lat * Math.PI / 180), y = (b.lat - a.lat) * 110540; return Math.sqrt(x * x + y * y); }
  return { setAerial: function (on) { aerial = !!on; if (!on && window.Car3D && Car3D.setOverhead) Car3D.setOverhead(0); }, onGps: onGps, speed: function () { return kmh; } };
})();
