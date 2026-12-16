'use strict';

// Mapa ambiente estilo Tesla: ruas reais (OpenStreetMap), visual escuro (CARTO),
// o Mini como um ponto que anda e gira. Centrado no GPS da central.

var mvMap = null, mvMarker = null, mvHasFix = false, mvInit = false;
var HOME = [-26.9906, -48.6349];   // Balneário Camboriú (centro) como ponto inicial

function carIcon(heading){
  var h = heading || 0;
  var svg = '<svg width="34" height="34" viewBox="0 0 34 34">' +
    '<g transform="rotate(' + h + ' 17 17)">' +
    '<circle cx="17" cy="17" r="15" fill="rgba(62,139,255,.18)"/>' +
    '<path d="M17 4 L26 28 L17 22 L8 28 Z" fill="#3E8BFF" stroke="#fff" stroke-width="1.2"/>' +
    '</g></svg>';
  return L.divIcon({ className: 'carmark', html: svg, iconSize: [34, 34], iconAnchor: [17, 17] });
}

function initMap(){
  if (mvInit || typeof L === 'undefined') return;
  mvInit = true;
  mvMap = L.map('map', {
    center: HOME, zoom: 16, zoomControl: false, attributionControl: true,
    dragging: false, doubleClickZoom: false, scrollWheelZoom: false,
    boxZoom: false, keyboard: false, touchZoom: false, tap: false
  });
  mvMap.attributionControl.setPrefix('');
  var carto = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    subdomains: 'abcd', maxZoom: 19, attribution: '© OpenStreetMap · © CARTO'
  }).addTo(mvMap);
  // se o CARTO falhar na rede do carro, cai pro OpenStreetMap padrão
  var cartoFails = 0;
  carto.on('tileerror', function(){
    cartoFails++;
    if (cartoFails === 4 && !window._mapFallback){
      window._mapFallback = true;
      mvMap.removeLayer(carto);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© OpenStreetMap'
      }).addTo(mvMap);
    }
  });
  mvMarker = L.marker(HOME, { icon: carIcon(0) }).addTo(mvMap);
  window.mvMap = mvMap;
}

// ---- linha da rota (navegação nativa) ----
var navLine = null, navCasing = null, navDestMark = null;
window.navDrawRoute = function (coords) {
  if (!mvMap || !coords || !coords.length) return;
  window.navClearRoute();
  // sombra/base mais grossa + linha azul por cima (estilo Tesla)
  navCasing = L.polyline(coords, { color: '#0b3b8f', weight: 12, opacity: 0.55, lineJoin: 'round', lineCap: 'round' }).addTo(mvMap);
  navLine = L.polyline(coords, { color: '#3E8BFF', weight: 6, opacity: 0.95, lineJoin: 'round', lineCap: 'round' }).addTo(mvMap);
  var end = coords[coords.length - 1];
  navDestMark = L.circleMarker(end, { radius: 7, color: '#fff', weight: 2, fillColor: '#EF4444', fillOpacity: 1 }).addTo(mvMap);
  try { mvMap.fitBounds(navLine.getBounds(), { padding: [60, 60], maxZoom: 16 }); } catch (e) {}
};
window.navClearRoute = function () {
  [navLine, navCasing, navDestMark].forEach(function (l) { if (l && mvMap) mvMap.removeLayer(l); });
  navLine = navCasing = navDestMark = null;
};
window.navArrived = function () { /* gancho de chegada, se precisar animar */ };

// chamado quando entra no modo andando
window.mapShow = function(){
  initMap();
  // redimensiona algumas vezes: o mapa só sabe o tamanho depois que a faixa aparece
  if (mvMap){
    [60, 350, 800].forEach(function(t){ setTimeout(function(){ mvMap.invalidateSize(); }, t); });
  }
};

// carregadores por perto (OpenStreetMap / Overpass), estilo Tesla
var mvChargers = null, lastChargeAt = 0, lastChargeGps = null, chargersVisible = false;
window._chargers = [];
function chargerIcon(){
  return L.divIcon({ className: 'chgmark', iconSize: [22, 22], iconAnchor: [11, 11],
    html: '<div style="width:22px;height:22px;border-radius:50%;background:#30d158;border:2px solid #0a0f0b;display:flex;align-items:center;justify-content:center;font-size:12px;box-shadow:0 0 8px rgba(48,209,88,.7)">⚡</div>' });
}
function hav2(a1,o1,a2,o2){
  var R=6371,dLat=(a2-a1)*Math.PI/180,dLon=(o2-o1)*Math.PI/180;
  var x=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(a1*Math.PI/180)*Math.cos(a2*Math.PI/180)*Math.sin(dLon/2)*Math.sin(dLon/2);
  return R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));
}
window.loadChargers = function(lat, lon){
  if (!mvMap || lat == null) return;
  var now = Date.now();
  if (now - lastChargeAt < 60000) return;
  if (lastChargeGps && hav2(lastChargeGps.lat, lastChargeGps.lon, lat, lon) < 1) return;
  lastChargeAt = now; lastChargeGps = { lat: lat, lon: lon };
  var q = '[out:json][timeout:10];node(around:6000,' + lat + ',' + lon + ')[amenity=charging_station];out 60;';
  fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q))
    .then(function(r){ return r.json(); })
    .then(function(j){
      window._chargers = (j.elements || []).filter(function(e){ return e.lat && e.lon; })
        .map(function(e){
          var t = e.tags || {};
          var nm = t.name || t.operator || t.brand || 'Eletroposto';
          return { lat: e.lat, lon: e.lon, name: nm };
        });
      renderChargers();
    }).catch(function(){});
};
function renderChargers(){
  if (!mvMap) return;
  if (!mvChargers) mvChargers = L.layerGroup().addTo(mvMap);
  mvChargers.clearLayers();
  if (!chargersVisible) return;
  window._chargers.forEach(function(c){ L.marker([c.lat, c.lon], { icon: chargerIcon() }).addTo(mvChargers); });
}
window.setChargersVisible = function(on){ if (on === chargersVisible) return; chargersVisible = on; renderChargers(); };
window.nearestChargerKm = function(lat, lon){
  var c = window.nearestCharger(lat, lon);
  return c ? c.km : null;
};
window.nearestCharger = function(lat, lon){
  var best = null;
  (window._chargers || []).forEach(function(c){
    var d = hav2(lat, lon, c.lat, c.lon);
    if (best == null || d < best.km) best = { name: c.name, lat: c.lat, lon: c.lon, km: d };
  });
  return best;
};

// zoom automático: mais fechado parado, mais aberto em velocidade
window.mapSetSpeed = function(kmh){
  if (!mvMap) return;
  var z = kmh >= 80 ? 15 : (kmh >= 40 ? 16 : 17);
  if (mvMap.getZoom() !== z) mvMap.setZoom(z);
};

// chamado pelo app (Java) com a posição do GPS
window.updateGps = function(lat, lon, heading){
  if (lat != null && lon != null) window._gps = { lat: lat, lon: lon };
  if (heading != null) window._heading = heading;
  if (!mvMap || lat == null || lon == null) return;
  mvHasFix = true;
  window.loadChargers(lat, lon);
  var p = [lat, lon];
  // durante a navegação, o mapa segue o carro mais fechado; senão, comportamento normal
  var navOn = window.MVNav && MVNav.isActive && MVNav.isActive();
  mvMap.setView(p, navOn ? Math.max(mvMap.getZoom(), 17) : mvMap.getZoom(), { animate: true, duration: 0.5 });
  if (mvMarker){
    mvMarker.setLatLng(p);
    mvMarker.setIcon(carIcon(heading || 0));
  }
  if (navOn) { try { MVNav.onGps(lat, lon, heading); } catch (e) {} }
};
