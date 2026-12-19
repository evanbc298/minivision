'use strict';
/* Ruas em volta do carro para a via 3D. Busca o traçado no OpenStreetMap (Overpass) e entrega ao Car3D em metros. */
window.MVStreets = (function () {
  var WIDTH = { motorway: 14, trunk: 12, primary: 10, secondary: 9, tertiary: 8, residential: 6.5, unclassified: 6.5, living_street: 5.5, service: 4 };
  var origin = null, fetchAt = null, busy = false, lastTry = 0, kmh = 0, prev = null;
  function meters(lat, lon) { return [(lon - origin.lon) * 111320 * Math.cos(origin.lat * Math.PI / 180), (lat - origin.lat) * 110540]; }
  function load(ways) {   // ways: [{type, pts:[[lat,lon],...]}]
    var out = ways.map(function (w) { return { w: WIDTH[String(w.type).replace('_link', '')] || 6, pts: w.pts.map(function (p) { return meters(p[0], p[1]); }) }; });
    if (window.Car3D && Car3D.setStreets) Car3D.setStreets(out);
  }
  function fetchAround(lat, lon) {
    if (busy || Date.now() - lastTry < 8000) return; busy = true; lastTry = Date.now();
    if (window._demoWays) { fetchAt = { lat: lat, lon: lon }; load(window._demoWays); busy = false; return; }
    var q = '[out:json][timeout:12];way[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)(_link)?$"](around:420,' + lat + ',' + lon + ');out geom;';
    fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var ways = (j.elements || []).filter(function (e) { return e.geometry && e.geometry.length > 1; })
          .map(function (e) { return { type: e.tags && e.tags.highway, pts: e.geometry.map(function (g) { return [g.lat, g.lon]; }) }; });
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
  }
  function dist(a, b) { var x = (b.lon - a.lon) * 111320 * Math.cos(a.lat * Math.PI / 180), y = (b.lat - a.lat) * 110540; return Math.sqrt(x * x + y * y); }
  return { onGps: onGps, speed: function () { return kmh; } };
})();
