'use strict';
/* Carro 3D do MINI VISION — modelo próprio, baixo em polígonos, com three.js.
   Original (não copia nenhum modelo de terceiros). Reage a luzes, carga e volante. */

window.Car3D = (function(){
  var THREE = window.THREE;
  var ok = false, renderer, scene, camera, carGroup, head = [], tail = [], underglow;
  var steer = 0, steerCur = 0, idle = 0, charging = false;
  var roadMesh = null, roadTex = null, roadSpeed = 0, driveMode = false, roadGroup = null, skyline = null;
  var roadCurveExtra = 0;
  var paused = false, lastFrame = 0;
  // movimento: tudo em tempo real (não por quadro), com fluidez extra durante as transições
  var boostUntil = 0, tween = null, introDone = false, spSm = 0, pitchCur = 0, braking = false, reverseOn = false, welcomeUntil = 0;
  function boost(ms){ boostUntil = Math.max(boostUntil, performance.now() + ms); }
  function ease(t){ return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  // a câmera faz um arco em volta do carro em vez de cortar em linha reta
  function arc(from, to, k, out){
    var a0 = Math.atan2(from.x, from.z), a1 = Math.atan2(to.x, to.z), d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    var r0 = Math.sqrt(from.x * from.x + from.z * from.z), r1 = Math.sqrt(to.x * to.x + to.z * to.z);
    var a = a0 + d * k, r = r0 + (r1 - r0) * k;
    out.set(Math.sin(a) * r, from.y + (to.y - from.y) * k, Math.cos(a) * r); return out;
  }
  function startTween(ms){ if (!camPos) return; tween = { t0: performance.now(), dur: ms, p: camPos.clone(), l: camLook.clone(), yaw: baseYaw }; boost(ms + 500); }
  var hemi = null, keyLight = null, skyDay = null, skyNight = null, lightPool = null;
  var lightsOn = false;
  var userYaw = 0, dragging = false, dragAt = 0;
  var viewShift = 0, viewDim = '';
  var blindDir = 0, haloMesh = null, haloPh = 0, haloT = { op: 0, pulse: 0 }, haloCol = new THREE.Color(0x3a7bff), haloWant = new THREE.Color(0x3a7bff);
  var sigStrong = false, pathMesh = null, sigLeft = null, sigRight = null, signalDir = 0, sigBlink = 0;
  // posições da câmera: parado (3/4 de cima) e andando (atrás, olhando a via)
  var camPos = null, camLook = null, camPosTarget = null, camLookTarget = null;
  var CAM_PARK = { p: [2.7, 2.05, -4.75], l: [0, 0.62, 0] };   // parado: o Mini grande, ocupando o painel
  var CAM_CHG = { p: [2.87, 2.31, -5.0], l: [0, 0.55, 0] };        // recarga: mais aberto, para caber o carregador
  var CAM_TOP = { p: [0, 30, -9.5], l: [0, 0, 6.5] };   // vista de cima: cruzamentos e rotatórias
  var overhead = 0, overheadCur = 0;
  var CAM_DRIVE = { p: [0, 9.4, -18.0], l: [0, 0.4, 9.5] };   // mais alta e afastada: dá para ver o entorno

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

    // Proporções de hatch pequeno estilo Dolphin Mini: curto, teto alto, rodas grandes.
    var paint = new THREE.MeshStandardMaterial({ color: 0xeef1f4, metalness: 0.5, roughness: 0.4 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x14171c, metalness: 0.5, roughness: 0.4 });
    var glass = new THREE.MeshStandardMaterial({ color: 0x121821, metalness: 0.35, roughness: 0.1 });
    var dark  = new THREE.MeshStandardMaterial({ color: 0x0f1319, metalness: 0.4, roughness: 0.6 });

    var LEN = 3.6, WID = 1.74;

    // corpo
    var body = new THREE.Mesh(extrude(roundedRectShape(WID, LEN, 0.56), 0.64, 0.14), paint);
    body.position.y = 0.6; g.add(body);

    // faixa inferior escura (saias)
    var skirt = new THREE.Mesh(extrude(roundedRectShape(WID + 0.02, LEN + 0.02, 0.56), 0.22, 0.06), dark);
    skirt.position.y = 0.34; g.add(skirt);

    // cabine / vidros (grande, bem à frente, cara de city car)
    var cabin = new THREE.Mesh(extrude(roundedRectShape(1.54, 2.15, 0.52), 0.52, 0.1), glass);
    cabin.position.y = 1.04; cabin.position.z = 0.05; g.add(cabin);

    // teto escuro (dois tons)
    var roof = new THREE.Mesh(extrude(roundedRectShape(1.5, 1.35, 0.46), 0.12, 0.06), roofMat);
    roof.position.y = 1.3; roof.position.z = -0.1; g.add(roof);

    // capô curtinho na frente
    var hood = new THREE.Mesh(extrude(roundedRectShape(1.5, 0.7, 0.3), 0.06, 0.04), paint);
    hood.position.y = 1.0; hood.position.z = 1.35; g.add(hood);

    // rodas grandes (carro pequeno)
    var wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.24, 22);
    wheelGeo.rotateZ(Math.PI/2);
    var rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.26, 10);
    rimGeo.rotateZ(Math.PI/2);
    var wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0c10, metalness: 0.3, roughness: 0.7 });
    var rimMat = new THREE.MeshStandardMaterial({ color: 0x3a434f, metalness: 0.8, roughness: 0.3 });
    var wx = 0.94, wz = 1.12;
    [[-wx,wz],[wx,wz],[-wx,-wz],[wx,-wz]].forEach(function(p){
      var w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(p[0], 0.4, p[1]); g.add(w);
      var r = new THREE.Mesh(rimGeo, rimMat);
      r.position.set(p[0] + (p[0] > 0 ? 0.01 : -0.01), 0.4, p[1]); g.add(r);
    });

    // faróis (frente = +Z) e lanternas (trás = -Z)
    var headMat = new THREE.MeshStandardMaterial({ color: 0xeaf2ff, emissive: 0x000000 });
    var tailMat = new THREE.MeshStandardMaterial({ color: 0x5a1512, emissive: 0x000000 });
    var headGeo = new THREE.BoxGeometry(0.42, 0.13, 0.12);
    [-0.56, 0.56].forEach(function(x){
      var h = new THREE.Mesh(headGeo, headMat.clone()); h.position.set(x, 0.74, 1.78); g.add(h); head.push(h);
    });
    // lanterna em barra (cara traseira do Mini)
    var tbar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.1), tailMat.clone());
    tbar.position.set(0, 0.78, -1.79); g.add(tbar); tail.push(tbar);
    [-0.6, 0.6].forEach(function(x){
      var t = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.12), tailMat.clone());
      t.position.set(x, 0.78, -1.79); g.add(t); tail.push(t);
    });

    return g;
  }

  // Tenta trocar o carro estilizado pelo modelo real (.glb), quando existir.
  var MODEL_YAW = 0;   // frente do modelo = +Z (igual ao estilizado)
  var baseYaw = Math.PI, baseYawTarget = Math.PI;   // parado mostra a frente; andando a frente lidera
  function loadGlb(holder){
    if (!THREE.GLTFLoader) return;
    try {
      new THREE.GLTFLoader().load(window.MV_GLB || 'models/mini.glb', function(gltf){
        var m = gltf.scene;
        var box = new THREE.Box3().setFromObject(m);
        var size = new THREE.Vector3(); box.getSize(size);
        var maxh = Math.max(size.x, size.z) || 1;
        m.scale.setScalar(3.9 / maxh);
        box.setFromObject(m);
        var c = new THREE.Vector3(); box.getCenter(c);
        m.position.x -= c.x; m.position.z -= c.z; m.position.y -= box.min.y;
        m.rotation.y = MODEL_YAW;
        if (fallback){ holder.remove(fallback); }
        head = []; tail = []; glows = [];
        // faróis e lanternas do próprio modelo: acendem pelo material; mais um brilho suave em cada um
        var seenMat = {};
        m.traverse(function(o){
          if (!o.isMesh || !o.material || seenMat[o.material.uuid]) return; seenMat[o.material.uuid] = 1;
          var nm = o.material.name || '';
          if (/Metal_Farol/.test(nm)) head.push(o);
          else if (/Lanterna|Vidro_Vermelho/.test(nm)) tail.push(o);
        });
        [[-0.6, 0.82, 1.64, 0xfff1cf, 0.55, 'h'], [0.6, 0.82, 1.64, 0xfff1cf, 0.55, 'h'],
         [-0.62, 1.1, -1.72, 0xff2a1c, 0.42, 't'], [0.62, 1.1, -1.72, 0xff2a1c, 0.42, 't']].forEach(function(g){
          var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: g[3], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
          sp.position.set(g[0], g[1], g[2]); sp.scale.set(g[4], g[4], 1); sp.userData.k = g[5]; m.add(sp); glows.push(sp);
        });
        // peças móveis do modelo: quatro rodas e as duas portas da frente
        parts = {}; ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR', 'door_FL', 'door_FR'].forEach(function(k){
          var o = m.getObjectByName(k); if (o){ parts[k] = o; if (k.indexOf('wheel') === 0) o.rotation.order = 'YXZ'; } });
        applyLamps();
        holder.add(m);
        intro();
      }, undefined, function(){ intro(); /* sem arquivo: fica o estilizado */ });
    } catch(e){}
  }
  // abertura: o carro aparece, a câmera dá uma volta curta até a posição e os faróis dão um "olá"
  function intro(){
    if (introDone) return;
    introDone = true;
    if (canvasEl) canvasEl.classList.add('ready');
    if (!camPos || driveMode){ return; }
    var a = Math.atan2(camPosTarget.x, camPosTarget.z) + 0.95, r = Math.sqrt(camPosTarget.x * camPosTarget.x + camPosTarget.z * camPosTarget.z) * 1.55;
    camPos.set(Math.sin(a) * r, camPosTarget.y + 1.5, Math.cos(a) * r);
    startTween(2300);
    welcomeUntil = performance.now() + 1900; applyLamps();
  }
  var canvasEl = null;
  var fallback = null;

  // quality: 0 = fiel (.glb), 1 = leve (estilizado 3D), 2 = simples (sem 3D -> 2D)
  var quality = 0;
  function init(canvas, q){ canvasEl = canvas; setTimeout(function(){ intro(); }, 4000);
    quality = q || 0;
    if (quality === 2) return false;      // usuário pediu o 2D
    if (!THREE || !canvas) return false;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    } catch(e){ return false; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    resize();

    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x131517, 30, 120);
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    camPos = new THREE.Vector3(CAM_PARK.p[0], CAM_PARK.p[1], CAM_PARK.p[2]);
    camLook = new THREE.Vector3(CAM_PARK.l[0], CAM_PARK.l[1], CAM_PARK.l[2]);
    camPosTarget = camPos.clone();
    camLookTarget = camLook.clone();
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    buildRoad(); buildCharger();

    hemi = new THREE.HemisphereLight(0x9bb6ff, 0x0a0d12, 0.9);
    scene.add(hemi);
    keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
    keyLight.position.set(4, 9, 2); scene.add(keyLight);
    var rim = new THREE.DirectionalLight(0x6ea0ff, 0.5);
    rim.position.set(-5, 4, -6); scene.add(rim);

    // céus (gradiente) para dia e noite — usados como fundo no modo andando
    skyDay = skyTexture('#9fc0e8', '#dfe8f2');
    skyNight = skyTexture('#070a10', '#121824');

    // facho dos faróis no chão à frente (aparece à noite, com as luzes ligadas)
    var pc = document.createElement('canvas'); pc.width = pc.height = 128;
    var px = pc.getContext('2d');
    var pg = px.createRadialGradient(64, 64, 6, 64, 64, 62);
    pg.addColorStop(0, 'rgba(255,245,210,0.55)');
    pg.addColorStop(1, 'rgba(255,245,210,0)');
    px.fillStyle = pg; px.fillRect(0, 0, 128, 128);
    lightPool = new THREE.Mesh(new THREE.PlaneGeometry(7, 16),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    lightPool.rotation.x = -Math.PI / 2; lightPool.position.set(0, 0.02, 7); lightPool.visible = false;
    roadGroup.add(lightPool);

    // faixa que acende ao sinalizar (ponto cego / troca de faixa)
    var sigMat = function(){ return new THREE.MeshBasicMaterial({ color: 0xff9f0a, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }); };
    // câmera atrás espelha o X: a faixa da esquerda fica em +X e a da direita em -X
    sigLeft = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 60), sigMat());
    sigLeft.rotation.x = -Math.PI / 2; sigLeft.position.set(3.6, 0.03, 18); roadGroup.add(sigLeft);
    sigRight = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 60), sigMat());
    sigRight.rotation.x = -Math.PI / 2; sigRight.position.set(-3.6, 0.03, 18); roadGroup.add(sigRight);

    // sombra suave (textura radial que some nas bordas, sem retângulo)
    var sc = document.createElement('canvas'); sc.width = sc.height = 128;
    var sctx = sc.getContext('2d');
    var grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.5)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = grad; sctx.fillRect(0, 0, 128, 128);
    var shadowMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false
    });
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 7.6), shadowMat);
    shadow.rotation.x = -Math.PI/2; shadow.position.y = -0.02; scene.add(shadow);

    carGroup = new THREE.Group();
    // anel verde de carga (fica no grupo, vale pro estilizado e pro modelo real)
    var glowMat = new THREE.MeshBasicMaterial({ color: 0x30d158, transparent: true, opacity: 0, side: THREE.DoubleSide });
    underglow = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.7, 40), glowMat);
    underglow.rotation.x = -Math.PI/2; underglow.position.y = 0.03; carGroup.add(underglow);
    // carro estilizado (cai aqui enquanto não houver o modelo real)
    fallback = buildCar();
    carGroup.add(fallback);
    scene.add(carGroup);
    if (quality === 0) loadGlb(carGroup);   // só carrega o modelo fiel no modo "fiel"
    ok = true;
    applyTimeOfDay();
    setInterval(applyTimeOfDay, 60000);
    animate();
    return true;
  }

  // estrada 3D (só aparece no modo andando) — some no horizonte pela névoa
  function buildRoad(){
    var c = document.createElement('canvas'); c.width = 256; c.height = 512;
    var x = c.getContext('2d');
    x.fillStyle = '#25282c'; x.fillRect(0, 0, 256, 512);   // asfalto cinza neutro
    // bordas sólidas
    x.fillStyle = 'rgba(255,255,255,0.20)';
    x.fillRect(28, 0, 4, 512); x.fillRect(224, 0, 4, 512);
    // faixas tracejadas (duas, delimitando a faixa do meio)
    x.fillStyle = 'rgba(255,255,255,0.50)';
    for (var yy = 0; yy < 512; yy += 90){
      x.fillRect(93, yy, 6, 48); x.fillRect(157, yy, 6, 48);
    }
    roadTex = new THREE.CanvasTexture(c);
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 26);
    var mat = new THREE.MeshBasicMaterial({ map: roadTex });
    roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(13, 180), mat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, -0.04, 76);   // estende pra frente (+Z)
    roadMesh.visible = false;
    roadGroup = new THREE.Group();
    roadGroup.add(roadMesh);
    // o caminho à frente do carro: uma faixa de cor que some ao longe (a cor é escolhida pelo motorista)
    var pc2 = document.createElement('canvas'); pc2.width = 32; pc2.height = 256;
    var p2 = pc2.getContext('2d'), pg2 = p2.createLinearGradient(0, 256, 0, 0);
    pg2.addColorStop(0, 'rgba(255,255,255,0.72)'); pg2.addColorStop(0.5, 'rgba(255,255,255,0.30)'); pg2.addColorStop(1, 'rgba(255,255,255,0)');
    p2.fillStyle = pg2; p2.fillRect(0, 0, 32, 256);
    pathMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 46),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc2), color: 0x3e6ae1, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    pathMesh.rotation.x = Math.PI / 2; pathMesh.position.set(0, 0.0, 25.5); pathMesh.visible = false;
    roadGroup.add(pathMesh);
    scene.add(roadGroup);

    // silhueta de cidade no horizonte
    var kc = document.createElement('canvas'); kc.width = 1024; kc.height = 256;
    var kx = kc.getContext('2d');
    var baseY = 256, x = 0;
    while (x < 1024){
      var w = 24 + Math.random() * 60, h = 40 + Math.random() * 170;
      kx.fillStyle = 'rgba(26,32,42,0.95)';
      kx.fillRect(x, baseY - h, w, h);
      // janelas acesas
      kx.fillStyle = 'rgba(255,220,130,0.9)';
      for (var wy = baseY - h + 8; wy < baseY - 6; wy += 14){
        for (var wx = x + 5; wx < x + w - 6; wx += 12){
          if (Math.random() > 0.45) kx.fillRect(wx, wy, 4, 6);
        }
      }
      x += w + 3 + Math.random() * 10;
    }
    var kt = new THREE.CanvasTexture(kc);
    skyline = new THREE.Mesh(new THREE.PlaneGeometry(200, 50),
      new THREE.MeshBasicMaterial({ map: kt, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    skyline.position.set(0, 13, 85); skyline.visible = false;
    roadGroup.add(skyline);
  }

  function skyTexture(top, bottom){
    var c = document.createElement('canvas'); c.width = 4; c.height = 256;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    return new THREE.CanvasTexture(c);
  }

  // 0 = dia pleno, 1 = noite plena (com transição no amanhecer/entardecer)
  var nightOverride = null;
  function nightFactor(){
    if (nightOverride != null) return nightOverride;
    var h = new Date().getHours() + new Date().getMinutes() / 60;
    if (h >= 7 && h <= 17) return 0;
    if (h >= 19 || h <= 5) return 1;
    if (h > 17 && h < 19) return (h - 17) / 2;      // entardecer
    return (6 - h) / 1;                              // amanhecer (5-7h aprox)
  }

  function applyTimeOfDay(){
    if (!ok) return;
    var n = Math.max(0, Math.min(1, nightFactor()));
    if (hemi) hemi.intensity = 0.95 - n * 0.6;
    if (keyLight) keyLight.intensity = 1.1 - n * 0.75;
    if (scene.fog){
      var near = 20 - n * 4, far = 90 - n * 30;
      scene.fog.near = near; scene.fog.far = far;
      scene.fog.color.setHex(n > 0.5 ? 0x0b0d11 : 0x8fa6bf);
    }
    scene.background = null;   // o painel dá o fundo: via limpa, sem céu
    if (lightPool) lightPool.visible = driveMode && n > 0.5 && lightsOn;
    if (skyline) skyline.material.opacity = 0.6 + n * 0.35;   // janelas brilham mais à noite
  }

  function resize(){
    if (!renderer || !renderer.domElement) return;
    var c = renderer.domElement, p = c.parentElement;
    if (!p) return;
    var w = p.clientWidth || 400, h = p.clientHeight || 500;
    renderer.setSize(w, h, false);
    if (camera){ camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }

  // ---------- carregador 3D: fica ao lado da tomada do carro (dianteira direita ou traseira esquerda) ----------
  var chargeGroup = null, chargeCurve = null, chargeDots = [], chargeLamp = null, chargeShown = false, chargeActive = false, portSide = 'FR';
  function buildCharger(){
    if (!scene) return;
    if (chargeGroup) scene.remove(chargeGroup);
    chargeGroup = new THREE.Group(); chargeDots = [];
    var rear = portSide === 'RL', m = rear ? -1 : 1;
    // carro parado mostra a frente (giro de 180°): a direita do carro fica em +X do mundo, a frente em -Z
    var port = new THREE.Vector3(0.86 * m, 0.82, rear ? 1.18 : -1.02);
    var base = new THREE.Vector3(2.75 * m, 0, rear ? 2.3 : 0.5);
    var white = new THREE.MeshStandardMaterial({ color: 0xf2f3f5, emissive: 0x4a4b4e, metalness: 0.0, roughness: 0.6 });
    var post = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.55, 0.3), white); post.position.set(base.x, 0.775, base.z); chargeGroup.add(post);
    var foot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.5), new THREE.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.8 }));
    foot.position.set(base.x, 0.04, base.z); chargeGroup.add(foot);
    chargeLamp = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.62), new THREE.MeshBasicMaterial({ color: 0x2fbf71, transparent: true }));
    chargeLamp.position.set(base.x, 1.05, base.z - 0.156); chargeLamp.rotation.y = Math.PI; chargeGroup.add(chargeLamp);
    chargeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(base.x - 0.2 * m, 0.95, base.z - 0.1),
      new THREE.Vector3((base.x + port.x) / 2 + 0.25 * m, 0.22, (base.z + port.z) / 2 - 0.25),
      new THREE.Vector3(port.x + 0.22 * m, 0.7, port.z), port ]);
    chargeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(chargeCurve, 28, 0.035, 6, false), new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.7 })));
    var plug = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.6 }));
    plug.position.copy(port); plug.position.x += 0.06 * m; chargeGroup.add(plug);
    for (var i = 0; i < 4; i++){
      var dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), new THREE.MeshBasicMaterial({ color: 0x2fbf71 }));
      chargeDots.push(dot); chargeGroup.add(dot);
    }
    chargeGroup.visible = chargeShown; scene.add(chargeGroup);
  }
  // ---------- O que está em volta do carro: veículos, pessoas e semáforo (vindos da detecção ou da simulação) ----------
  // Cada item: { id, k: 'car'|'truck'|'moto'|'person'|'bike'|'light', x: metros para a direita, z: metros à frente, brake, alert, color }
  var objGroup = null, objMeshes = {}, objList = [];
  function objMat(c){ return new THREE.MeshStandardMaterial({ color: c, roughness: 0.62, metalness: 0.05, transparent: true, opacity: 0 }); }
  function box(w, h, d, mat, x, y, z){ var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x || 0, y || 0, z || 0); return m; }
  function buildObj(k){
    var g = new THREE.Group(), body = objMat(0x9aa1ab), dark = objMat(0x5d646e);
    g.userData.mats = [body, dark];
    if (k === 'car'){
      g.add(box(1.8, 0.72, 4.2, body, 0, 0.56, 0)); g.add(box(1.55, 0.55, 2.2, dark, 0, 1.2, -0.2));
      var lamp = objMat(0x551512); lamp.emissive = new THREE.Color(0xff2a1c); lamp.emissiveIntensity = 0; g.add(box(1.6, 0.16, 0.08, lamp, 0, 0.72, -2.12)); g.userData.lamp = lamp; g.userData.mats.push(lamp);
    } else if (k === 'truck'){
      g.add(box(2.4, 2.7, 5.4, body, 0, 1.75, -0.8)); g.add(box(2.3, 1.9, 1.7, dark, 0, 1.35, 2.75));
      var lamp2 = objMat(0x551512); lamp2.emissive = new THREE.Color(0xff2a1c); lamp2.emissiveIntensity = 0; g.add(box(2.2, 0.16, 0.08, lamp2, 0, 0.9, -3.52)); g.userData.lamp = lamp2; g.userData.mats.push(lamp2);
    } else if (k === 'moto' || k === 'bike'){
      g.add(box(k === 'moto' ? 0.5 : 0.22, k === 'moto' ? 0.75 : 0.6, k === 'moto' ? 1.9 : 1.6, dark, 0, 0.55, 0)); g.add(box(0.46, 0.75, 0.42, body, 0, 1.3, -0.1));
      var hd = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), body); hd.position.set(0, 1.85, -0.05); g.add(hd);
    } else if (k === 'person'){
      var bd = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.25, 12), body); bd.position.y = 0.72; g.add(bd);
      var h2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), body); h2.position.y = 1.56; g.add(h2);
    } else if (k === 'light'){
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 8), dark); pole.position.y = 2.1; g.add(pole);
      g.add(box(0.5, 1.4, 0.36, dark, 0, 4.6, 0));
      g.userData.bulbs = {};
      [['red', 0xff3b30, 5.05], ['yellow', 0xffc21a, 4.6], ['green', 0x34d06b, 4.15]].forEach(function(b){
        var bm = objMat(0x30343a); bm.emissive = new THREE.Color(b[1]); bm.emissiveIntensity = 0;
        var sp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), bm); sp.position.set(0, b[2], -0.2); g.add(sp); g.userData.bulbs[b[0]] = bm; g.userData.mats.push(bm); });
    }
    g.userData.k = k; g.userData.body = body; g.userData.op = 0; g.userData.init = false;
    return g;
  }
  function tickObjects(A){
    if (!scene) return;
    if (!objGroup){ objGroup = new THREE.Group(); scene.add(objGroup); }
    var seen = {}, i, o, g;
    for (i = 0; i < objList.length; i++){
      o = objList[i]; seen[o.id] = 1; g = objMeshes[o.id];
      if (!g || g.userData.k !== o.k){ if (g) objGroup.remove(g); g = objMeshes[o.id] = buildObj(o.k); objGroup.add(g); }
      var tx = -o.x, tz = o.z;
      if (!g.userData.init){ g.position.set(tx, 0, tz); g.userData.init = true; } else { g.position.x += (tx - g.position.x) * A(0.25); g.position.z += (tz - g.position.z) * A(0.25); }
      g.userData.want = driveMode ? 1 : 0;
      if (g.userData.lamp) g.userData.lamp.emissiveIntensity += ((o.brake ? 1.6 : 0.25) - g.userData.lamp.emissiveIntensity) * A(0.3);
      if (g.userData.bulbs) for (var c in g.userData.bulbs) g.userData.bulbs[c].emissiveIntensity = (o.color === c) ? 2.2 : 0;
      if (g.userData.body.emissive){ g.userData.body.emissive.setHex(o.alert ? 0xf0a030 : 0x000000); g.userData.body.emissiveIntensity = o.alert ? 0.55 : 0; }
    }
    for (var id in objMeshes){
      g = objMeshes[id]; if (!seen[id]) g.userData.want = 0;
      g.userData.op += (g.userData.want - g.userData.op) * A(0.18);
      for (i = 0; i < g.userData.mats.length; i++) g.userData.mats[i].opacity = g.userData.op;
      g.visible = g.userData.op > 0.02;
      if (!seen[id] && g.userData.op < 0.02){ objGroup.remove(g); delete objMeshes[id]; }
    }
  }

  function tickCharger(){
    if (!chargeGroup || !chargeGroup.visible) return;
    for (var i = 0; i < chargeDots.length; i++){
      chargeDots[i].visible = chargeActive;
      if (chargeActive) chargeDots[i].position.copy(chargeCurve.getPoint((idle * 9 + i / chargeDots.length) % 1));
    }
    chargeLamp.material.opacity = chargeActive ? 0.65 + 0.35 * Math.sin(idle * 40) : 0.25;
  }

  // ---------- ruas reais em volta do carro (traçado do OpenStreetMap), em cinza neutro ----------
  // Geometria em metros: x = -leste, z = norte. O grupo de fora gira com o rumo; o de dentro anda com a posição.
  var streetsSpin = null, streetsMove = null, streetsMesh = null, streetsLine = null, hasStreets = false;
  var pose = { e: 0, n: 0, h: 0 }, poseT = { e: 0, n: 0, h: 0 }, poseInit = false;
  function ribbon(ways, scale, y, extra){
    extra = extra || 0;
    var pos = [], idx = [], v = 0;
    ways.forEach(function(w){
      var half = (w.w || 6) * scale / 2 + extra, p = w.pts;
      for (var i = 0; i < p.length - 1; i++){
        var ax = -p[i][0], az = p[i][1], bx = -p[i + 1][0], bz = p[i + 1][1];
        var dx = bx - ax, dz = bz - az, len = Math.sqrt(dx * dx + dz * dz); if (len < 0.5) continue;
        dx /= len; dz /= len; var nx = -dz * half, nz = dx * half, ex = dx * half * (scale === 1 ? 1 : 0), ez = dz * half * (scale === 1 ? 1 : 0);
        ax -= ex; az -= ez; bx += ex; bz += ez;   // estica um pouco para fechar as esquinas
        pos.push(ax + nx, y, az + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz);
        idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); v += 4;
      }
    });
    // cantos redondos: um disco em cada ponto da rua, do tamanho da largura, fecha as quinas e as pontas
    if (scale === 1) ways.forEach(function(w){ var r = (w.w || 6) / 2 + extra, p = w.pts, N = 12;
      for (var i = 0; i < p.length; i++){ if (v > 180000) return; var cx = -p[i][0], cz = p[i][1];
        if (i > 0 && i < p.length - 1){ var a1 = Math.atan2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), a2 = Math.atan2(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), da = Math.abs(a2 - a1); if (da > Math.PI) da = 2 * Math.PI - da; if (da < 0.06) continue; }   // trecho reto: não precisa
        pos.push(cx, y, cz); var c0 = v; v++;
        for (var k = 0; k < N; k++){ var an = k / N * Math.PI * 2; pos.push(cx + Math.cos(an) * r, y, cz + Math.sin(an) * r); }
        for (k = 0; k < N; k++) idx.push(c0, c0 + 1 + k, c0 + 1 + (k + 1) % N);
        v += N; } });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
  }
  // marcação das faixas: a quantidade vem do mapa (ou do tipo de via, quando o mapa não informa).
  // Mão dupla: linha contínua no meio e tracejadas entre as faixas de cada sentido. Mão única: só tracejadas.
  function laneLines(ways){
    var pos = [], idx = [], v = 0, y = -0.03, hw = 0.07;
    function quad(ax, az, bx, bz, nx, nz){ pos.push(ax + nx * hw, y, az + nz * hw, ax - nx * hw, y, az - nz * hw, bx + nx * hw, y, bz + nz * hw, bx - nx * hw, y, bz - nz * hw); idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); v += 4; }
    ways.forEach(function(w){
      var n = w.lanes || 2; if (n < 2 || v > 60000) return;
      var p = w.pts, W = w.w || 6, carry = 0;
      for (var i = 0; i < p.length - 1; i++){
        var ax = -p[i][0], az = p[i][1], bx = -p[i + 1][0], bz = p[i + 1][1], dx = bx - ax, dz = bz - az, len = Math.sqrt(dx * dx + dz * dz); if (len < 0.5) continue;
        dx /= len; dz /= len; var nx = -dz, nz = dx;
        for (var k = 1; k < n; k++){
          var off = -W / 2 + k * (W / n), ox = nx * off, oz = nz * off, solid = !w.oneway && k * 2 === n;
          if (solid){ quad(ax + ox, az + oz, bx + ox, bz + oz, nx, nz); continue; }
          for (var d = carry; d < len; d += 7){ var e = Math.min(len, d + 3); if (d < 0) continue; quad(ax + ox + dx * d, az + oz + dz * d, ax + ox + dx * e, az + oz + dz * e, nx, nz); }
        }
        carry = ((carry - len) % 7 + 7) % 7 - 0;   // o tracejado continua de um trecho para o outro
        if (carry > 3) carry -= 7;
      }
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
  }
  function setStreets(ways){
    if (!scene) return;
    if (!streetsSpin){ streetsSpin = new THREE.Group(); streetsMove = new THREE.Group(); streetsSpin.add(streetsMove); scene.add(streetsSpin); }
    [streetsMesh, streetsLine, walkMesh].forEach(function(m){ if (m){ streetsMove.remove(m); m.geometry.dispose(); } }); walkMesh = null;
    hasStreets = !!(ways && ways.length);
    if (hasStreets){
      streetsMesh = new THREE.Mesh(ribbon(ways, 1, -0.05), new THREE.MeshBasicMaterial({ color: 0x2b2e33, side: THREE.DoubleSide }));
      streetsLine = new THREE.Mesh(laneLines(ways), new THREE.MeshBasicMaterial({ color: 0x6b717a, side: THREE.DoubleSide }));
      // calçada: uma faixa mais clara e um pouco mais larga por baixo da rua, que aparece como borda dos dois lados
      var walkWays = ways.filter(function(w){ return w.type !== 'motorway' && w.type !== 'trunk' && w.type !== 'service'; });
      if (walkWays.length){ walkMesh = new THREE.Mesh(ribbon(walkWays, 1, -0.075, 1.7), new THREE.MeshBasicMaterial({ color: 0x3f444c, side: THREE.DoubleSide })); streetsMove.add(walkMesh); }
      streetsMove.add(streetsMesh); streetsMove.add(streetsLine);
    } else { streetsMesh = streetsLine = null; }
    applyWet(); applyStreetVis();
  }
  // ---------- Sinais do mapa: faixa de pedestre, lombada e semáforo, cada um no seu lugar da rua ----------
  // list: [{ k: 'cross'|'bump'|'signal', e, n (metros), dx, dy (direção da rua), w (largura da rua) }]
  var featMeshes = [];
  function setFeatures(list){
    if (!scene || !streetsMove) return;
    featMeshes.forEach(function(m){ streetsMove.remove(m); if (m.geometry) m.geometry.dispose(); }); featMeshes = [];
    list = (list || []).slice(0, 90);
    var zp = [], zi = [], zv = 0, bp = [], bi = [], bv = 0, pp = [], pi = [], pv = 0, cp = [], cc = [];
    // triângulo colorido (lentes do semáforo, placa de pare)
    function ctri(a, b, c, rgb){ cp.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (var q = 0; q < 3; q++) cc.push(rgb[0], rgb[1], rgb[2]); }
    function cquad(a, b, c, d, rgb){ ctri(a, b, c, rgb); ctri(a, c, d, rgb); }
    function pole(px, pz, hgt){ var s = 0.08; [[1, 0], [0, 1]].forEach(function(ax){
      pp.push(px - ax[0] * s, 0, pz - ax[1] * s, px + ax[0] * s, 0, pz + ax[1] * s, px - ax[0] * s, hgt, pz - ax[1] * s, px + ax[0] * s, hgt, pz + ax[1] * s); pi.push(pv, pv + 2, pv + 1, pv + 1, pv + 2, pv + 3); pv += 4; }); }
    function quad(P, I, v, cx, cz, ux, uz, hu, vx, vz, hv, y){   // retângulo no chão: centro, eixo u (meia medida hu), eixo v (meia medida hv)
      P.push(cx - ux * hu - vx * hv, y, cz - uz * hu - vz * hv, cx + ux * hu - vx * hv, y, cz + uz * hu - vz * hv, cx - ux * hu + vx * hv, y, cz - uz * hu + vz * hv, cx + ux * hu + vx * hv, y, cz + uz * hu + vz * hv);
      I.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
    list.forEach(function(f){
      var cx = -f.e, cz = f.n, dx = -(f.dx || 0), dz = (f.dy == null ? 1 : f.dy), nx = -dz, nz = dx, W = f.w || 6;
      if (f.k === 'cross'){   // zebra: listras no sentido da rua, lado a lado na largura
        var n = Math.max(3, Math.round((W - 0.6) / 1.0));
        for (var i = 0; i < n; i++){ var off = -W / 2 + 0.55 + i * ((W - 1.1) / (n - 1)); quad(zp, zi, zv, cx + nx * off, cz + nz * off, dx, dz, 1.5, nx, nz, 0.25, -0.02); zv += 4; }
      } else if (f.k === 'bump'){   // lombada: faixa amarela atravessando a rua, em três gomos
        for (var j = -1; j <= 1; j++){ quad(bp, bi, bv, cx + dx * j * 0.5, cz + dz * j * 0.5, nx, nz, W / 2 - 0.15, dx, dz, 0.16, -0.015); bv += 4; }
      } else if (f.k === 'signal'){   // semáforo: linha de retenção no chão e um poste na beira da rua
        quad(zp, zi, zv, cx, cz, nx, nz, W / 2 - 0.2, dx, dz, 0.2, -0.02); zv += 4;
        var px = cx + nx * (W / 2 + 0.7), pz = cz + nz * (W / 2 + 0.7), hgt = 3.9, bw = 0.24, bd = 0.2, bh = 1.25;
        pole(px, pz, hgt);
        // corpo: uma caixa escura; em cada uma das duas faces que olham a rua, três lentes apagadas (vermelha, amarela, verde)
        var c4 = [[px - dx * bd - nx * bw, pz - dz * bd - nz * bw], [px + dx * bd - nx * bw, pz + dz * bd - nz * bw], [px + dx * bd + nx * bw, pz + dz * bd + nz * bw], [px - dx * bd + nx * bw, pz - dz * bd + nz * bw]], DK = [0.11, 0.12, 0.14];
        for (var e4 = 0; e4 < 4; e4++){ var A4 = c4[e4], B4 = c4[(e4 + 1) % 4]; cquad([A4[0], hgt, A4[1]], [B4[0], hgt, B4[1]], [B4[0], hgt + bh, B4[1]], [A4[0], hgt + bh, A4[1]], DK); }
        cquad([c4[0][0], hgt + bh, c4[0][1]], [c4[1][0], hgt + bh, c4[1][1]], [c4[2][0], hgt + bh, c4[2][1]], [c4[3][0], hgt + bh, c4[3][1]], DK);
        [[0.46, 0.13, 0.11, hgt + 1.0], [0.47, 0.37, 0.1, hgt + 0.62], [0.12, 0.38, 0.2, hgt + 0.24]].forEach(function(ln){ var r = 0.13, y0 = ln[3];
          [1, -1].forEach(function(sd){ var fx = px + dx * (bd + 0.012) * sd, fz = pz + dz * (bd + 0.012) * sd;
            cquad([fx - nx * r, y0 - r, fz - nz * r], [fx + nx * r, y0 - r, fz + nz * r], [fx + nx * r, y0 + r, fz + nz * r], [fx - nx * r, y0 + r, fz - nz * r], ln); }); });
      } else if (f.k === 'stop'){   // pare: linha de retenção e a placa vermelha de oito lados na beira da rua
        quad(zp, zi, zv, cx, cz, nx, nz, W / 2 - 0.2, dx, dz, 0.22, -0.02); zv += 4;
        var sx = cx + nx * (W / 2 + 0.7), sz = cz + nz * (W / 2 + 0.7), sy = 2.45, sr = 0.42, RD = [0.62, 0.13, 0.11];
        pole(sx, sz, 2.1);
        for (var o8 = 0; o8 < 8; o8++){ var a0 = (o8 + 0.5) / 8 * Math.PI * 2, a1 = (o8 + 1.5) / 8 * Math.PI * 2;
          ctri([sx, sy, sz], [sx + nx * Math.cos(a0) * sr, sy + Math.sin(a0) * sr, sz + nz * Math.cos(a0) * sr], [sx + nx * Math.cos(a1) * sr, sy + Math.sin(a1) * sr, sz + nz * Math.cos(a1) * sr], RD); }
      }
    });
    function mesh(P, I, color){ if (!P.length) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
      var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide, fog: false })); streetsMove.add(m); featMeshes.push(m); }
    mesh(zp, zi, 0x9aa0a9); mesh(bp, bi, 0xc9981a); mesh(pp, pi, 0x7b828c);
    if (cp.length){ var cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
      var cm = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: THREE.VertexColors, side: THREE.DoubleSide, fog: false })); streetsMove.add(cm); featMeshes.push(cm); }
  }
  // ---------- Sensores de estacionamento: arcos em volta do carro, pela leitura do próprio carro ----------
  // zones: [{ a: ângulo em graus a partir da frente, no sentido horário, lv: 0 livre | 1 longe | 2 médio | 3 perto }]
  var parkGroup = null, parkArcs = {}, parkZones = [], parkOn = false;
  var PARK_COL = [0, 0x39c36b, 0xf2b61f, 0xff3b30], PARK_R = [0, 1.15, 0.7, 0.3];
  function arcGeo(aDeg, gap){
    var pos = [], idx = [], n = 10, span = 26 * Math.PI / 180, a0 = aDeg * Math.PI / 180 - span / 2, th = 0.16;
    for (var i = 0; i <= n; i++){ var a = a0 + span * i / n, sx = -Math.sin(a), cz = Math.cos(a);
      var r1x = 0.95 + gap, r1z = 2.05 + gap; pos.push(sx * r1x, 0.05, cz * r1z, sx * (r1x + th), 0.05, cz * (r1z + th));
      if (i < n){ var v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  }
  function setPark(zones){ parkZones = zones || []; parkOn = parkZones.some(function(z){ return z.lv > 0; }); }
  function tickPark(A){
    if (!scene) return;
    if (!parkGroup){ parkGroup = new THREE.Group(); scene.add(parkGroup); }
    var seen = {};
    parkZones.forEach(function(z){
      var id = 'z' + z.a, m = parkArcs[id]; seen[id] = 1;
      if (!m){ m = parkArcs[id] = new THREE.Mesh(arcGeo(z.a, 1.15), new THREE.MeshBasicMaterial({ color: 0x39c36b, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.userData.lv = 0; parkGroup.add(m); }
      if (z.lv > 0 && z.lv !== m.userData.lv){ m.userData.lv = z.lv; m.geometry.dispose(); m.geometry = arcGeo(z.a, PARK_R[z.lv]); m.material.color.setHex(PARK_COL[z.lv]); }
      m.userData.want = z.lv > 0 ? (z.lv === 3 ? 0.95 : 0.8) : 0;
    });
    for (var id in parkArcs){ var m = parkArcs[id]; if (!seen[id]) m.userData.want = 0; m.material.opacity += ((m.userData.want || 0) - m.material.opacity) * A(0.3); m.visible = m.material.opacity > 0.02; }
  }
  // ---------- Prédios: blocos cinza simples em volta da via, a partir do contorno de cada construção ----------
  // list: [{ pts: [[leste, norte], ...] (metros), h: altura em metros }]. Tudo vira uma malha só, para pesar pouco.
  var buildMesh = null, walkMesh = null, areaMeshes = [];
  function setBuildings(list){
    if (!scene) return;
    if (!streetsSpin){ streetsSpin = new THREE.Group(); streetsMove = new THREE.Group(); streetsSpin.add(streetsMove); scene.add(streetsSpin); }
    if (buildMesh){ streetsMove.remove(buildMesh); buildMesh.geometry.dispose(); buildMesh = null; }
    if (!list || !list.length) return;
    var pos = [], col = [];
    // cada parede ganha um tom conforme para onde está virada (como se a luz viesse de um lado), mais escura no pé e mais clara no alto;
    // o teto é o mais claro. Tudo em cinza-azulado, no tom da via.
    function v(x, y, z, k){ pos.push(x, y, z); col.push(0.205 * k, 0.228 * k, 0.262 * k); }
    list.forEach(function(b){
      var p = b.pts.slice(), n = p.length;
      if (n > 3 && Math.abs(p[0][0] - p[n - 1][0]) < 0.01 && Math.abs(p[0][1] - p[n - 1][1]) < 0.01){ p.pop(); n--; }
      if (n < 3 || n > 40) return;
      var h = Math.max(3, Math.min(60, b.h || 8)), i, ring = [];
      for (i = 0; i < n; i++) ring.push(new THREE.Vector2(-p[i][0], p[i][1]));
      for (i = 0; i < n; i++){                              // paredes
        var a = ring[i], c = ring[(i + 1) % n], dx = c.x - a.x, dz = c.y - a.y, L = Math.sqrt(dx * dx + dz * dz) || 1;
        var lit = 0.5 + 0.5 * Math.abs((dz / L) * 0.8 + (dx / L) * 0.6), top = 0.78 + 0.5 * lit, base = top * 0.52;
        v(a.x, 0, a.y, base); v(c.x, 0, c.y, base); v(c.x, h, c.y, top);
        v(a.x, 0, a.y, base); v(c.x, h, c.y, top); v(a.x, h, a.y, top);
      }
      var faces = THREE.ShapeUtils.triangulateShape(ring, []);   // teto
      for (i = 0; i < faces.length; i++){ var f = faces[i]; v(ring[f[0]].x, h, ring[f[0]].y, 1.55); v(ring[f[1]].x, h, ring[f[1]].y, 1.55); v(ring[f[2]].x, h, ring[f[2]].y, 1.55); }
    });
    if (!pos.length) return;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    buildMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: THREE.VertexColors, side: THREE.DoubleSide, fog: false }));
    streetsMove.add(buildMesh);
  }
  // ---------- Áreas do mapa: verde (praça, parque, mata), água (rio, lago, mar) e areia. Chapadas no chão, em tons apagados. ----------
  // list: [{ k: 'green'|'water'|'sand', pts: [[leste, norte], ...] } ou { k: 'river', pts, w }]
  // árvores: tronco fino e copa de oito faces, em dois tons de verde apagado. Tudo numa malha só.
  var treeMesh = null;
  function setTrees(list){
    if (!scene || !streetsMove) return;
    if (treeMesh){ streetsMove.remove(treeMesh); treeMesh.geometry.dispose(); treeMesh = null; }
    if (!list || !list.length) return;
    var P = [], C = [];
    function tr(a, b, c, rgb){ P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (var q = 0; q < 3; q++) C.push(rgb[0], rgb[1], rgb[2]); }
    list.slice(0, 260).forEach(function(tt){
      var x = -tt.e, z = tt.n, h = tt.h || 5, r = h * 0.36, y0 = h * 0.42, ym = h * 0.68, y1 = h, TK = [0.2, 0.17, 0.14], G1 = [0.13, 0.27, 0.18], G2 = [0.19, 0.36, 0.24], s = 0.09;
      tr([x - s, 0, z], [x + s, 0, z], [x, y0 + 0.2, z], TK); tr([x, 0, z - s], [x, 0, z + s], [x, y0 + 0.2, z], TK);
      var ring = [[x + r, ym, z], [x, ym, z + r], [x - r, ym, z], [x, ym, z - r]];
      for (var k = 0; k < 4; k++){ var A = ring[k], B = ring[(k + 1) % 4]; tr(A, B, [x, y1, z], k % 2 ? G2 : [0.23, 0.42, 0.28]); tr(A, B, [x, y0, z], k % 2 ? G1 : [0.1, 0.22, 0.15]); }
    });
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    treeMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: THREE.VertexColors, side: THREE.DoubleSide, fog: false }));
    streetsMove.add(treeMesh);
  }
  function setAreas(list){
    if (!scene) return;
    if (!streetsSpin){ streetsSpin = new THREE.Group(); streetsMove = new THREE.Group(); streetsSpin.add(streetsMove); scene.add(streetsSpin); }
    areaMeshes.forEach(function(m){ streetsMove.remove(m); m.geometry.dispose(); }); areaMeshes = [];
    if (!list || !list.length) return;
    var COL = { green: 0x1d3024, water: 0x17303f, sand: 0x45412f }, buf = { green: [], water: [], sand: [] }, rivers = [];
    list.forEach(function(a){
      if (a.k === 'river'){ rivers.push({ w: a.w || 8, pts: a.pts }); return; }
      var p = a.pts.slice(), n = p.length, P = buf[a.k]; if (!P) return;
      if (n > 3 && Math.abs(p[0][0] - p[n - 1][0]) < 0.01 && Math.abs(p[0][1] - p[n - 1][1]) < 0.01){ p.pop(); n--; }
      if (n < 3 || n > 260) return;
      var ring = [], i; for (i = 0; i < n; i++) ring.push(new THREE.Vector2(-p[i][0], p[i][1]));
      var faces; try { faces = THREE.ShapeUtils.triangulateShape(ring, []); } catch (e) { return; }
      for (i = 0; i < faces.length; i++){ var f = faces[i]; P.push(ring[f[0]].x, -0.1, ring[f[0]].y, ring[f[1]].x, -0.1, ring[f[1]].y, ring[f[2]].x, -0.1, ring[f[2]].y); }
    });
    ['green', 'sand', 'water'].forEach(function(k){ if (!buf[k].length) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(buf[k], 3));
      var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: COL[k], side: THREE.DoubleSide, fog: false })); streetsMove.add(m); areaMeshes.push(m); });
    if (rivers.length){ var rm = new THREE.Mesh(ribbon(rivers, 1, -0.095), new THREE.MeshBasicMaterial({ color: COL.water, side: THREE.DoubleSide, fog: false })); streetsMove.add(rm); areaMeshes.push(rm); }
  }
  var wet = false;
  function applyWet(){ if (streetsMesh) streetsMesh.material.color.set(wet ? 0x1f2226 : 0x2b2e33); if (streetsLine) streetsLine.material.color.set(wet ? 0x6b717a : 0x565b63); }
  function applyStreetVis(){
    if (streetsSpin) streetsSpin.visible = driveMode && hasStreets;
    if (roadMesh) roadMesh.visible = driveMode && !hasStreets;   // sem dados de rua, vale a pista genérica
    if (pathMesh) pathMesh.visible = driveMode && !(hasStreets && aheadPts);   // idem para a luz reta
    if (aheadMesh) aheadMesh.visible = driveMode;
  }
  // a luz à frente do carro: segue a rua que vem (curvas e esquinas) e entorta junto com o volante
  var aheadMesh = null, aheadPts = null;
  function setPathAhead(pts){ aheadPts = (pts && pts.length > 1) ? pts : null; rebuildAhead(); }
  function rebuildAhead(){
    if (!streetsMove) return;
    if (aheadMesh){ streetsMove.remove(aheadMesh); aheadMesh.geometry.dispose(); aheadMesh = null; }
    if (aheadPts && pathMesh){
      // começa embaixo do carro como ele está na tela agora (a posição mostrada vem um pouco atrás do GPS)
      var gap = Math.sqrt(Math.pow(aheadPts[0][0] - pose.e, 2) + Math.pow(aheadPts[0][1] - pose.n, 2));
      if (gap > 0.5 && gap < 45) aheadPts = [[pose.e, pose.n]].concat(aheadPts);
      var rx = Math.cos(poseT.h), rn = -Math.sin(poseT.h), acc = 0, P = [], i;
      for (i = 0; i < aheadPts.length; i++){
        if (i) acc += Math.sqrt(Math.pow(aheadPts[i][0] - aheadPts[i - 1][0], 2) + Math.pow(aheadPts[i][1] - aheadPts[i - 1][1], 2));
        var o = steerCur * acc * acc * 0.007;   // volante virado: a ponta da luz vai para o lado da curva
        P.push([-(aheadPts[i][0] + rx * o), aheadPts[i][1] + rn * o, acc]);
      }
      var pos = [], uv = [], idx = [], half = 1.0;
      for (i = 0; i < P.length; i++){
        var a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
        var nx = -dz / l * half, nz = dx / l * half;
        pos.push(P[i][0] + nx, 0.0, P[i][1] + nz, P[i][0] - nx, 0.0, P[i][1] - nz); uv.push(0, P[i][2] / acc, 1, P[i][2] / acc);
        if (i){ var v = i * 2; idx.push(v - 2, v, v - 1, v - 1, v, v + 1); }
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      aheadMesh = new THREE.Mesh(g, pathMesh.material); aheadMesh.frustumCulled = false; streetsMove.add(aheadMesh);
    }
    applyStreetVis();
  }
  function tickStreets(){
    if (!streetsSpin || !streetsSpin.visible) return;
    var k = 0.12; pose.e += (poseT.e - pose.e) * k; pose.n += (poseT.n - pose.n) * k;
    var dh = poseT.h - pose.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; pose.h += dh * 0.08;
    streetsSpin.rotation.y = pose.h; streetsMove.position.set(pose.e, 0, -pose.n);
  }

  function animate(ts){
    if (!ok || paused) return;
    requestAnimationFrame(animate);
    ts = ts || performance.now();
    // limita o FPS pra não sobrecarregar o processador do carro (mais folga pro toque)
    var smooth = ts < boostUntil || dragging;
    var interval = smooth ? 15 : (driveMode ? 33.3 : 50); // fluido nas transições; ~30fps andando, ~20fps parado
    if (ts - lastFrame < interval) return;
    var dt = Math.min(0.1, lastFrame ? (ts - lastFrame) / 1000 : 0.033);
    lastFrame = ts;
    var f = dt * 30;                                   // 1 = um quadro a 30 fps
    function A(c){ return 1 - Math.pow(1 - c, f); }   // suavização igual em qualquer taxa de quadros
    idle += 0.004 * f;
    steerCur += (steer - steerCur) * A(0.08);
    var tk = 1;
    if (tween){ tk = Math.min(1, (ts - tween.t0) / tween.dur); baseYaw = tween.yaw + (baseYawTarget - tween.yaw) * ease(tk); }
    else baseYaw += (baseYawTarget - baseYaw) * A(0.06);
    // o carro "senta" ao acelerar e mergulha ao frear, bem de leve; luz de freio acende na desaceleração
    spSm += (roadSpeed - spSm) * A(0.06);
    var dv = roadSpeed - spSm;
    pitchCur += ((driveMode ? Math.max(-0.028, Math.min(0.028, -dv * 0.0045)) : 0) - pitchCur) * A(0.08);
    var bk = driveMode && dv < -2.2;
    if (bk !== braking){ braking = bk; setBrake(reverseOn || braking); }
    if (welcomeUntil && ts > welcomeUntil){ welcomeUntil = 0; applyLamps(); }
    if (carGroup){
      if (!dragging && Date.now() - dragAt > 3500) userYaw += (0 - userYaw) * A(0.04);   // solta e ele volta sozinho
      carGroup.rotation.y = baseYaw + (driveMode ? 0 : userYaw) + Math.sin(idle) * 0.04 + steerCur * 0.25;
      carGroup.rotation.z = -steerCur * 0.06;
      carGroup.rotation.x = pitchCur;
      // no modo andando o carro desliza um pouco na faixa com o volante
      carGroup.position.x += ((driveMode ? -steerCur * 0.5 : 0) - carGroup.position.x) * A(0.08);   // +X é a esquerda da tela
    }
    if (underglow){
      var target = 0;   // sem brilho no chão: a recarga é mostrada pelo cabo e pelo carregador
      underglow.material.opacity += (target - underglow.material.opacity) * A(0.1);
    }
    // câmera desliza entre a visão de cima (parado) e a de trás (andando)
    if (tween){
      var e = ease(tk);
      arc(tween.p, camPosTarget, e, camPos);
      camLook.copy(tween.l).lerp(camLookTarget, e);
      if (tk >= 1) tween = null;
    } else {
      camPos.lerp(camPosTarget, A(0.06));
      camLook.lerp(camLookTarget, A(0.06));
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    // estrada correndo conforme a velocidade
    if (roadMesh && roadMesh.visible && roadTex){
      // a via só corre quando o carro anda: parado, fica parada
      roadTex.offset.y -= (roadSpeed <= 0.3 ? 0 : (0.004 + 0.0016 * roadSpeed)) * f;
    }
    // via faz curva: pelo volante + pelo rumo real da estrada (GPS)
    if (roadGroup){
      var curveTarget = driveMode ? (-steerCur * 0.22 - roadCurveExtra * 0.22) : 0;
      roadGroup.rotation.y += (curveTarget - roadGroup.rotation.y) * A(0.05);
    }
    tickCharger(); tickStreets(); tickObjects(A);
    // rodas giram com a velocidade e as da frente esterçam; portas abrem e fecham suaves
    if (parts.wheel_FL){
      wheelSpin += (roadSpeed / 3.6) / 0.31 * dt;
      ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'].forEach(function(k){ var w = parts[k]; if (!w) return; w.rotation.x = wheelSpin; if (k.charAt(6) === 'F') w.rotation.y = -steerCur * 0.55; });
    }
    doorCur.L += (doorT.L - doorCur.L) * A(0.08); doorCur.R += (doorT.R - doorCur.R) * A(0.08);
    if (parts.door_FL) parts.door_FL.rotation.y = -doorCur.L * 1.08;
    if (parts.door_FR) parts.door_FR.rotation.y = doorCur.R * 1.08;
    if (driveMode && camPosTarget){   // a câmera sobe ao chegar num cruzamento e desce depois dele
      overheadCur += ((parkOn ? Math.max(overhead, 0.9) : overhead) - overheadCur) * A(parkOn ? 0.08 : 0.035);
      var k = overheadCur * overheadCur * (3 - 2 * overheadCur);
      camPosTarget.set(0, CAM_DRIVE.p[1] + (CAM_TOP.p[1] - CAM_DRIVE.p[1]) * k, CAM_DRIVE.p[2] + (CAM_TOP.p[2] - CAM_DRIVE.p[2]) * k);
      camLookTarget.set(0, CAM_DRIVE.l[1] + (CAM_TOP.l[1] - CAM_DRIVE.l[1]) * k, CAM_DRIVE.l[2] + (CAM_TOP.l[2] - CAM_DRIVE.l[2]) * k);
    }
    // faixa da seta piscando
    sigBlink += 0.12 * f;
    // em trânsito lento a faixa fica mais forte e colada no carro: é o corredor por onde vem a moto
    var sigOp = driveMode ? ((sigStrong ? 0.34 : 0.18) + (sigStrong ? 0.26 : 0.14) * Math.abs(Math.sin(sigBlink))) : 0;
    if (sigLeft){ sigLeft.position.x += ((sigStrong ? 2.4 : 3.6) - sigLeft.position.x) * A(0.2); sigRight.position.x = -sigLeft.position.x; }
    // ponto cego: com veículo ao lado e a seta ligada, a faixa daquele lado fica vermelha e mais forte
    var blOp = driveMode ? 0.5 + 0.32 * Math.abs(Math.sin(sigBlink * 1.7)) : 0;
    if (sigLeft){ var bl = blindDir < 0; if (bl !== sigLeft.userData.bl){ sigLeft.userData.bl = bl; sigLeft.material.color.setHex(bl ? 0xff3226 : 0xff9f0a); }
      sigLeft.material.opacity += ((bl ? blOp : (signalDir < 0) ? sigOp : 0) - sigLeft.material.opacity) * A(0.3); }
    if (sigRight){ var br = blindDir > 0; if (br !== sigRight.userData.bl){ sigRight.userData.bl = br; sigRight.material.color.setHex(br ? 0xff3226 : 0xff9f0a); }
      sigRight.material.opacity += ((br ? blOp : (signalDir > 0) ? sigOp : 0) - sigRight.material.opacity) * A(0.3); }
    tickPark(A);
    // na recarga em tela larga, o conjunto (carro e carregador) vai para a direita, deixando a coluna de texto livre
    var el = renderer.domElement, vw = el.width, vh = el.height, shT = (chargeShown && !driveMode && vw / vh > 1.5) ? 0.17 : 0;
    if (Math.abs(shT - viewShift) > 0.0005 || viewDim !== vw + 'x' + vh){ viewShift += (shT - viewShift) * A(0.06); if (Math.abs(shT - viewShift) < 0.0005) viewShift = shT; viewDim = vw + 'x' + vh;
      if (viewShift) camera.setViewOffset(vw, vh, -viewShift * vw, 0, vw, vh); else camera.clearViewOffset(); }
    // halo de estado no chão, sob o carro: difuso e discreto; pulsa só quando pedido (recarga, alerta)
    if (!haloMesh && scene){ haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 11), new THREE.MeshBasicMaterial({ map: haloTex(), color: 0x3a7bff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      haloMesh.rotation.x = -Math.PI / 2; haloMesh.position.y = 0.015; haloMesh.renderOrder = -1; scene.add(haloMesh); }
    if (haloMesh){ haloPh += 0.045 * f; var hw = haloT.op * (haloT.pulse ? 0.62 + 0.38 * Math.sin(haloPh * (haloT.pulse > 1 ? 2.4 : 1)) : 1);
      haloMesh.material.opacity += (hw - haloMesh.material.opacity) * A(0.08); haloCol.lerp(haloWant, A(0.1)); haloMesh.material.color.copy(haloCol); haloMesh.visible = haloMesh.material.opacity > 0.01; }
    renderer.render(scene, camera);
  }

  var parts = {}, wheelSpin = 0, doorCur = { L: 0, R: 0 }, doorT = { L: 0, R: 0 };
  var glows = [], lampsOn = false, brakeOn = false, glowT = null;
  function haloTex(){   // degradê largo e liso, para o halo não formar anéis
    var gc = document.createElement('canvas'); gc.width = gc.height = 256; var gx = gc.getContext('2d'), gg = gx.createRadialGradient(128, 128, 20, 128, 128, 126);
    gg.addColorStop(0, 'rgba(255,255,255,0.55)'); gg.addColorStop(0.45, 'rgba(255,255,255,0.22)'); gg.addColorStop(0.8, 'rgba(255,255,255,0.05)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
    gx.fillStyle = gg; gx.fillRect(0, 0, 256, 256); var tx = new THREE.CanvasTexture(gc); tx.minFilter = THREE.LinearFilter; return tx;
  }
  function glowTex(){
    if (glowT) return glowT;
    var gc = document.createElement('canvas'); gc.width = gc.height = 64; var gx = gc.getContext('2d'), gg = gx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gg.addColorStop(0, 'rgba(255,255,255,1)'); gg.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
    gx.fillStyle = gg; gx.fillRect(0, 0, 64, 64); glowT = new THREE.CanvasTexture(gc); return glowT;
  }
  function applyLamps(){
    head.forEach(function(h){ if (h.material.emissive) h.material.emissive.setHex((lampsOn || welcomeUntil) ? 0xfff0c0 : 0x000000); });
    tail.forEach(function(t){ if (t.material.emissive){ t.material.emissive.setHex((lampsOn || brakeOn || welcomeUntil) ? 0xff2a1c : 0x000000); t.material.emissiveIntensity = brakeOn ? 1 : 0.45; } });
    glows.forEach(function(g){ g.material.opacity = g.userData.k === 'h' ? ((lampsOn || welcomeUntil) ? 0.9 : 0) : (brakeOn ? 0.85 : (welcomeUntil ? 0.5 : 0)); });
  }
  function setLights(on){ lampsOn = !!on; applyLamps(); }
  function setBrake(on){ brakeOn = !!on; applyLamps(); }

  return {
    init: init,
    resize: resize,
    ready: function(){ return ok; },
    setSteer: function(x){ steer = Math.max(-1, Math.min(1, x || 0)); },
    setSpeed: function(kmh){ roadSpeed = Math.max(0, kmh || 0); },
    setSignal: function(dir){ signalDir = dir || 0; },
    setBlind: function(dir){ blindDir = dir || 0; },
    setHalo: function(hex, op, pulse){ if (hex != null) haloWant.setHex(hex); haloT.op = op || 0; haloT.pulse = pulse || 0; },
    setFeatures: setFeatures,
    setAreas: setAreas,
    setTrees: setTrees,
    setPark: setPark,
    drag: function(dx){ dragging = true; dragAt = Date.now(); userYaw += dx; },
    dragEnd: function(){ dragging = false; dragAt = Date.now(); },
    setSignalStrong: function(on){ sigStrong = !!on; },
    setDoors: function(l, r){ doorT.L = l ? 1 : 0; doorT.R = r ? 1 : 0; },
    setStreets: setStreets,
    setWet: function(on){ wet = !!on; applyWet(); },
    setPathAhead: setPathAhead,
    setBuildings: setBuildings,
    setObjects: function(list){ objList = list || []; },
    setOverhead: function(k){ overhead = Math.max(0, Math.min(1, k || 0)); },
    setPose: function(e, n, headingRad){ poseT.e = e; poseT.n = n; if (headingRad != null) poseT.h = headingRad;
      if (!poseInit){ poseInit = true; pose.e = e; pose.n = n; pose.h = poseT.h; } },
    setCharge: function(show, active){ if (!!show !== chargeShown && introDone && !driveMode) startTween(1300); chargeShown = !!show; chargeActive = !!active; if (chargeGroup) chargeGroup.visible = chargeShown;
      if (camPosTarget && !driveMode){ var cc = chargeShown ? CAM_CHG : CAM_PARK; camPosTarget.set((chargeShown && portSide === 'RL') ? -cc.p[0] : cc.p[0], cc.p[1], cc.p[2]); camLookTarget.set(cc.l[0], cc.l[1], cc.l[2]); } },
    setPort: function(side){ portSide = side === 'RL' ? 'RL' : 'FR'; buildCharger(); },
    setPathColor: function(hex){ if (pathMesh) pathMesh.material.color.set(hex); },
    setRoadCurve: function(x){ roadCurveExtra = Math.max(-1, Math.min(1, x || 0)); },
    setPaused: function(p){
      p = !!p;
      if (p === paused) return;
      paused = p;
      if (!paused && ok){ lastFrame = 0; requestAnimationFrame(animate); }
    },
    _night: function(v){ nightOverride = v; applyTimeOfDay(); },
    setNight: function(v){ nightOverride = v; applyTimeOfDay(); },
    setMode: function(mode){
      var was = driveMode;
      driveMode = mode === 'drive';
      baseYawTarget = driveMode ? 0 : Math.PI;
      if (was !== driveMode && introDone) startTween(driveMode ? 1700 : 1400);
      var cam = driveMode ? CAM_DRIVE : CAM_PARK;
      if (camPosTarget){ camPosTarget.set(cam.p[0], cam.p[1], cam.p[2]); camLookTarget.set(cam.l[0], cam.l[1], cam.l[2]); }
      applyStreetVis();
      if (skyline) skyline.visible = false;   // fundo neutro, sem cenário
      if (!driveMode && scene) scene.background = null;   // parado: fundo transparente
      applyTimeOfDay();
    },
    setState: function(d){
      if (!ok || !d) return;
      var beamOn = d.dayLight === 1 || d.dayLight === 2;
      setLights(beamOn);
      reverseOn = !!d.reverse; setBrake(reverseOn || braking);
      charging = !!d.plugged;
      lightsOn = beamOn;
      if (lightPool) lightPool.visible = driveMode && nightFactor() > 0.5 && beamOn;
    }
  };
})();
