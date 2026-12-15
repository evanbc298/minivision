'use strict';
/* Carro 3D do MINI VISION — modelo próprio, baixo em polígonos, com three.js.
   Original (não copia nenhum modelo de terceiros). Reage a luzes, carga e volante. */

window.Car3D = (function(){
  var THREE = window.THREE;
  var ok = false, renderer, scene, camera, carGroup, head = [], tail = [], underglow;
  var steer = 0, steerCur = 0, idle = 0, charging = false;

  function roundedRectShape(w, l, r){
    var s = new THREE.Shape();
    var x = w/2, z = l/2;
    s.moveTo(-x + r, -z);
    s.lineTo(x - r, -z);
    s.absarc(x - r, -z + r, r, -Math.PI/2, 0, false);
    s.lineTo(x, z - r);
    s.absarc(x - r, z - r, r, 0, Math.PI/2, false);
    s.lineTo(-x + r, z);
    s.absarc(-x + r, z - r, r, Math.PI/2, Math.PI, false);
    s.lineTo(-x, -z + r);
    s.absarc(-x + r, -z + r, r, Math.PI, Math.PI*1.5, false);
    return s;
  }

  function extrude(shape, depth, bevel){
    var g = new THREE.ExtrudeGeometry(shape, {
      depth: depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: 3, curveSegments: 12
    });
    g.rotateX(-Math.PI/2);          // extrude vira altura (Y)
    g.center();
    return g;
  }

  function buildCar(){
    var g = new THREE.Group();

    var paint = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, metalness: 0.55, roughness: 0.38 });
    var glass = new THREE.MeshStandardMaterial({ color: 0x0e1218, metalness: 0.4, roughness: 0.12 });
    var trim  = new THREE.MeshStandardMaterial({ color: 0x1a1f26, metalness: 0.5, roughness: 0.5 });

    // corpo
    var body = new THREE.Mesh(extrude(roundedRectShape(1.85, 4.1, 0.55), 0.62, 0.12), paint);
    body.position.y = 0.55; g.add(body);

    // cabine / vidros
    var cabin = new THREE.Mesh(extrude(roundedRectShape(1.5, 2.0, 0.5), 0.46, 0.1), glass);
    cabin.position.y = 1.0; cabin.position.z = -0.15; g.add(cabin);

    // teto fino
    var roof = new THREE.Mesh(extrude(roundedRectShape(1.42, 1.3, 0.45), 0.08, 0.06), paint);
    roof.position.y = 1.24; roof.position.z = -0.2; g.add(roof);

    // rodas
    var wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.22, 20);
    wheelGeo.rotateZ(Math.PI/2);
    var wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0c10, metalness: 0.3, roughness: 0.7 });
    var wx = 1.0, wz = 1.28;
    [[-wx,wz],[wx,wz],[-wx,-wz],[wx,-wz]].forEach(function(p){
      var w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(p[0], 0.36, p[1]); g.add(w);
    });

    // faróis (frente = +Z) e lanternas (trás = -Z)
    var headMat = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0x000000 });
    var tailMat = new THREE.MeshStandardMaterial({ color: 0x5a1512, emissive: 0x000000 });
    var lampGeo = new THREE.BoxGeometry(0.5, 0.14, 0.1);
    [-0.55, 0.55].forEach(function(x){
      var h = new THREE.Mesh(lampGeo, headMat.clone()); h.position.set(x, 0.62, 2.02); g.add(h); head.push(h);
      var t = new THREE.Mesh(lampGeo, tailMat.clone()); t.position.set(x, 0.62, -2.02); g.add(t); tail.push(t);
    });
    // barra traseira
    var bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.06), tailMat.clone());
    bar.position.set(0, 0.62, -2.04); g.add(bar); tail.push(bar);

    // brilho embaixo (carga) — anel suave no chão
    var glowMat = new THREE.MeshBasicMaterial({ color: 0x30d158, transparent: true, opacity: 0, side: THREE.DoubleSide });
    underglow = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.7, 40), glowMat);
    underglow.rotation.x = -Math.PI/2; underglow.position.y = 0.03; g.add(underglow);

    return g;
  }

  function init(canvas){
    if (!THREE || !canvas) return false;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    } catch(e){ return false; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    resize();

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(2.8, 6.0, -7.0);
    camera.lookAt(0, 0.5, 0);

    scene.add(new THREE.HemisphereLight(0x9bb6ff, 0x0a0d12, 0.9));
    var key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(4, 9, 2); scene.add(key);
    var rim = new THREE.DirectionalLight(0x6ea0ff, 0.5);
    rim.position.set(-5, 4, -6); scene.add(rim);

    // sombra falsa
    var shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 });
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(2.9, 32), shadowMat);
    shadow.rotation.x = -Math.PI/2; shadow.position.y = -0.01; shadow.scale.set(1, 1.5, 1); scene.add(shadow);

    carGroup = buildCar();
    scene.add(carGroup);
    ok = true;
    animate();
    return true;
  }

  function resize(){
    if (!renderer || !renderer.domElement) return;
    var c = renderer.domElement, p = c.parentElement;
    if (!p) return;
    var w = p.clientWidth || 400, h = p.clientHeight || 500;
    renderer.setSize(w, h, false);
    if (camera){ camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }

  function animate(){
    if (!ok) return;
    requestAnimationFrame(animate);
    idle += 0.004;
    steerCur += (steer - steerCur) * 0.08;
    if (carGroup){
      carGroup.rotation.y = Math.sin(idle) * 0.04 + steerCur * 0.25;
      carGroup.rotation.z = -steerCur * 0.06;
    }
    if (underglow){
      var target = charging ? (0.16 + 0.08 * Math.sin(idle * 6)) : 0;
      underglow.material.opacity += (target - underglow.material.opacity) * 0.1;
    }
    renderer.render(scene, camera);
  }

  function setLights(on){
    head.forEach(function(h){ h.material.emissive.setHex(on ? 0xfff0c0 : 0x000000); });
  }
  function setBrake(on){
    tail.forEach(function(t){ t.material.emissive.setHex(on ? 0xff3020 : 0x000000); });
  }

  return {
    init: init,
    resize: resize,
    ready: function(){ return ok; },
    setSteer: function(x){ steer = Math.max(-1, Math.min(1, x || 0)); },
    setState: function(d){
      if (!ok || !d) return;
      var beamOn = d.dayLight === 1 || d.dayLight === 2;
      setLights(beamOn);
      setBrake(beamOn || d.reverse);
      charging = !!d.plugged;
    }
  };
})();
