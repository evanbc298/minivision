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
tick();
setInterval(tick, 10000);

document.getElementById('btnDiag').addEventListener('click', function(){
  if (window.MiniVision && window.MiniVision.openDiagnostic) window.MiniVision.openDiagnostic();
});

var GEAR_MAP = { 1:'P', 2:'R', 3:'N', 4:'D' };  // calibrar na viagem; P confirmado no carregamento
var ARC = 477.5;                                 // 2*pi*76
var last = {};

// animação de número (suave)
function animNum(id, to){
  var el = document.getElementById(id);
  var from = parseInt(el.textContent, 10); if (isNaN(from)) from = 0;
  if (from === to){ el.textContent = to; return; }
  var steps = 10, i = 0, step = (to - from) / steps;
  clearInterval(el._t);
  el._t = setInterval(function(){
    i++; var v = Math.round(from + step * i);
    if (i >= steps){ v = to; clearInterval(el._t); }
    el.textContent = v;
  }, 28);
}

var blinkOn = false;
setInterval(function(){ blinkOn = !blinkOn; applyBlink(); }, 450);
function applyBlink(){
  var t = last.turnLight || 0;
  document.getElementById('turnL').classList.toggle('blink', blinkOn && (t === 1 || t === 3));
  document.getElementById('turnR').classList.toggle('blink', blinkOn && (t === 2 || t === 3));
}

window.updateCar = function(d){
  if (!d || d.ok === false) return;
  last = d;

  if (d.speed != null) animNum('speed', d.speed);

  // marcha
  var g = null;
  if (d.reverse) g = 'R';
  else if (d.plugged && (d.speed || 0) === 0) g = 'P';
  else if (d.gearRaw != null && GEAR_MAP[d.gearRaw]) g = GEAR_MAP[d.gearRaw];
  var gd = document.getElementById('gears').children;
  for (var i = 0; i < gd.length; i++) gd[i].classList.toggle('on', gd[i].getAttribute('data-g') === g);

  // bateria
  if (d.soc != null){
    animNum('soc', d.soc);
    var arc = document.getElementById('battarc');
    arc.style.strokeDashoffset = ARC * (1 - d.soc / 100);
    arc.style.stroke = d.soc <= 15 ? '#FF453A' : (d.soc <= 30 ? '#FF9F0A' : '#30D158');
  }
  if (d.rangeKm != null) document.getElementById('range').textContent = d.rangeKm + ' km';
  document.getElementById('outtemp').textContent = (d.outTemp != null ? d.outTemp : '--') + '°';

  // carga
  var card = document.getElementById('chargecard');
  document.getElementById('batt').classList.toggle('charging', !!d.plugged);
  document.getElementById('chargeglow').classList.toggle('on', !!d.plugged);
  if (d.plugged){
    card.classList.add('on');
    var parts = [];
    if (d.chargePower) parts.push(d.chargePower + ' kW');
    if (d.chargeRestMin != null){
      var hh = Math.floor(d.chargeRestMin / 60), mm = d.chargeRestMin % 60;
      parts.push('faltam ' + (hh > 0 ? hh + 'h ' : '') + mm + ' min');
    }
    document.getElementById('cdetail').textContent = parts.length ? parts.join(' · ') : 'tomada conectada';
  } else {
    card.classList.remove('on');
  }

  // portas
  setDoor('dFL', d.lockFL); setDoor('dFR', d.lockFR);
  setDoor('dRL', d.lockRL); setDoor('dRR', d.lockRR);
  var open = countOpen(d);
  var chipDoors = document.getElementById('chipDoors');
  chipDoors.textContent = open > 0 ? open + (open > 1 ? ' portas abertas' : ' porta aberta') : 'Portas ok';
  chipDoors.className = 'chip' + (open > 0 ? ' warn' : ' good');

  // faróis / lanternas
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

function setDoor(id, lock){
  var el = document.getElementById(id); if (!el) return;
  el.classList.toggle('open', lock === 0);
}
function countOpen(d){
  var n = 0;
  ['lockFL','lockFR','lockRL','lockRR'].forEach(function(k){ if (d[k] === 0) n++; });
  return n;
}
