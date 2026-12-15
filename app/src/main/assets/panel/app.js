'use strict';

// ---- Relógio e saudação ----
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

// ---- Botão do diagnóstico ----
document.getElementById('btnDiag').addEventListener('click', function(){
  if (window.MiniVision && window.MiniVision.openDiagnostic) window.MiniVision.openDiagnostic();
});

// Mapa de marcha (calibrar na viagem). Sabemos que, parado e carregando, é P.
var GEARS = ['P','R','N','D'];
var GEAR_MAP = { 1:'P', 2:'R', 3:'N', 4:'D' };

var ARC = 427;           // 2*pi*68, igual ao CSS
var blinkOn = false;
setInterval(function(){ blinkOn = !blinkOn; applyBlink(); }, 450);
var last = {};

function applyBlink(){
  var t = last.turnLight || 0;
  document.getElementById('turnL').classList.toggle('blink', blinkOn && (t === 1 || t === 3));
  document.getElementById('turnR').classList.toggle('blink', blinkOn && (t === 2 || t === 3));
}

// ---- Recebe os dados do carro (chamado pelo app a cada ~0,7s) ----
window.updateCar = function(d){
  if (!d || d.ok === false) return;
  last = d;

  // velocidade
  if (d.speed != null) document.getElementById('speed').textContent = d.speed;

  // marcha
  var g = null;
  if (d.reverse) g = 'R';
  else if (d.plugged && (d.speed || 0) === 0) g = 'P';   // carregando = estacionado
  else if (d.gearRaw != null && GEAR_MAP[d.gearRaw]) g = GEAR_MAP[d.gearRaw];
  var gd = document.getElementById('gears').children;
  for (var i = 0; i < gd.length; i++) gd[i].classList.toggle('on', gd[i].getAttribute('data-g') === g);

  // bateria
  if (d.soc != null){
    document.getElementById('soc').textContent = d.soc;
    var off = ARC * (1 - d.soc / 100);
    var arc = document.getElementById('battarc');
    arc.style.strokeDashoffset = off;
    arc.style.stroke = d.soc <= 15 ? '#FF453A' : (d.soc <= 30 ? '#FF9F0A' : '#35C759');
  }
  if (d.rangeKm != null) document.getElementById('range').textContent = d.rangeKm + ' km';

  // temperatura externa
  document.getElementById('outtemp').textContent = (d.outTemp != null ? d.outTemp : '--') + '°';

  // carga
  var card = document.getElementById('chargecard');
  if (d.plugged){
    card.classList.add('on');
    var parts = [];
    if (d.chargePower) parts.push(d.chargePower + ' kW');
    if (d.chargeRestMin != null){
      var hh = Math.floor(d.chargeRestMin / 60), mm = d.chargeRestMin % 60;
      parts.push('faltam ' + (hh > 0 ? hh + 'h ' : '') + mm + ' min');
    }
    document.getElementById('ctitle').textContent = 'Carregando';
    document.getElementById('cdetail').textContent = parts.length ? parts.join(' · ') : 'tomada conectada';
  } else {
    card.classList.remove('on');
  }

  // portas (trava): 1 = trancada, 0 = destrancada/aberta
  setDoor('dFL', d.lockFL);
  setDoor('dFR', d.lockFR);
  setDoor('dRL', d.lockRL);
  setDoor('dRR', d.lockRR);
  var open = countOpen(d);
  var chipDoors = document.getElementById('chipDoors');
  chipDoors.textContent = open > 0 ? open + (open > 1 ? ' portas abertas' : ' porta aberta') : 'Portas ok';
  chipDoors.className = 'chip' + (open > 0 ? ' warn' : ' good');

  // faróis / luz de dia
  var beamOn = d.dayLight === 1 || d.dayLight === 2;
  document.getElementById('beamL').classList.toggle('on', beamOn);
  document.getElementById('beamR').classList.toggle('on', beamOn);
  var chipLights = document.getElementById('chipLights');
  chipLights.textContent = beamOn ? 'Luzes acesas' : 'Luzes apagadas';
  chipLights.className = 'chip' + (beamOn ? ' good' : '');

  // cinto: 0 = ok, outros = aviso
  var chipBelt = document.getElementById('chipBelt');
  var beltOk = d.beltDriver == null || d.beltDriver === 0;
  chipBelt.textContent = beltOk ? 'Cinto ok' : 'Cinto solto';
  chipBelt.className = 'chip' + (beltOk ? ' good' : ' warn');

  // ré: aviso embaixo do carro
  document.getElementById('carhint').textContent =
    d.reverse ? 'Marcha à ré' : (open > 0 ? 'Feche as portas' : '');

  applyBlink();
};

function setDoor(id, lock){
  // lock==0 -> destrancada/aberta -> brilha; 1 -> fechada; null -> ignora
  var el = document.getElementById(id);
  if (!el) return;
  el.classList.toggle('open', lock === 0);
}
function countOpen(d){
  var n = 0;
  ['lockFL','lockFR','lockRL','lockRR'].forEach(function(k){ if (d[k] === 0) n++; });
  return n;
}
