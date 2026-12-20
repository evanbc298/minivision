# Créditos e licenças de terceiros

O MINI VISION usa, de forma independente, conhecimento e código de projetos abertos.
Nenhum código de aplicativo comercial fechado foi copiado.

## byd-dolphin-hacking
- Fonte: https://github.com/wheregoes/byd-dolphin-hacking
- Licença: MIT
- Uso: documentação aberta da API BYDAUTO (DiCarServer) e o padrão
  "BydPermissionContext" para conceder, do lado do app, as permissões BYDAUTO_*
  que o próprio motorista liberou. Reescrito do zero neste projeto.

## OverDrive
- Fonte: https://github.com/yash-srivastava/Overdrive-release
- Licença: MIT
- Uso previsto (etapa de câmeras): caminho aberto de acesso às câmeras por ADB sem fio.

## Leaflet
- Fonte: https://leafletjs.com (npm: leaflet 1.9.4)
- Licença: BSD-2-Clause
- Uso: mapa interativo no modo andando.

## Mapas: OpenStreetMap + CARTO
- Blocos de mapa escuro (CARTO dark_all) sobre dados do OpenStreetMap.
- Atribuição exibida no mapa, como exigido.

## three.js
- Fonte: https://threejs.org (npm: three 0.149.0)
- Licença: MIT
- Uso: carro 3D próprio no painel (modelo construído do zero, não copiado).

## Modelo 3D do Dolphin Mini (quando adicionado)
- "2024 BYD Dolphin Mini" por tonielpro520 (Sketchfab)
- Licença: CC Attribution (CC-BY) — exige crédito ao autor.
- Fonte: https://sketchfab.com/3d-models/2024-byd-dolphin-mini-c4a97baaadda487faa7ed90ecd1b057d
- Alteração: remontado a partir do arquivo de origem (OBJ) com rodas e portas dianteiras como peças separadas.
- Alteração: malha reduzida de 250 mil para 130 mil triângulos (25 MB -> 3,2 MB) para rodar na central; aparência mantida.


## Detecção

Modelo EfficientDet-Lite0 (Google), licença Apache 2.0, executado com a biblioteca TensorFlow Lite Task Library (Apache 2.0). O arquivo do modelo é baixado na hora de montar o app.

- **ZXing core** (Apache 2.0) — desenho do QR code usado no envio de chaves do celular para o carro. https://github.com/zxing/zxing
