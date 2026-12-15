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
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    subdomains: 'abcd', maxZoom: 19,
    attribution: '© OpenStreetMap · © CARTO'
  }).addTo(mvMap);
  mvMarker = L.marker(HOME, { icon: carIcon(0) }).addTo(mvMap);
}

// chamado quando entra no modo andando
window.mapShow = function(){
  initMap();
  if (mvMap) setTimeout(function(){ mvMap.invalidateSize(); }, 60);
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
  if (!mvMap || lat == null || lon == null) return;
  mvHasFix = true;
  var p = [lat, lon];
  mvMap.setView(p, mvMap.getZoom(), { animate: true, duration: 0.6 });
  if (mvMarker){
    mvMarker.setLatLng(p);
    mvMarker.setIcon(carIcon(heading || 0));
  }
};
