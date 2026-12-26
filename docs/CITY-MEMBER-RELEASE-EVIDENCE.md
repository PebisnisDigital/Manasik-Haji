# Candidate c0fdc2153e291b599667bc6ff298a3a66ee21feb

Full build + 613 automated tests pass. Local Chromium synthetic browser tests passed 5 denied cases, 3 real WebGL viewports, 3 practical scenarios. Browser fixture does not authenticate a real member. Business iframe route mapping verified with synthetic frame HTML, endpoint authorization via separate server fixtures. No production writes or real member actions. Preview environment lacks registration DB configuration (503), so actual authenticated end-to-end remains unverified; production release gate requires that separate verification. Screenshots visually checked desktop and 390.

```
2026-12-26T04:58:58.511Z anon Akses member belum aktif
2026-12-26T04:58:58.768Z pending Akses member belum aktif
2026-12-26T04:58:58.906Z suspended Akses member belum aktif
2026-12-26T04:58:59.071Z malformed Akses belum dapat diperiksa
2026-12-26T04:58:59.210Z unavailable Akses belum dapat diperiksa
2026-12-26T04:59:00.107Z inactive Manasik locked
2026-12-26T04:59:00.556Z library previews [
  'Trik Jualan Efektif di WhatsAppMateri belum tersediaSampul ini adalah pratinjau, bukan materi yang dapat diunduh atau dinyatakan selesai.',
  'Rahasia Passive Income dari Produk DigitalMateri belum tersediaSampul ini adalah pratinjau, bukan materi yang dapat diunduh atau dinyatakan selesai.'
]
2026-12-26T04:59:02.340Z inactive all practical paths OK, no mutations 36
2026-12-26T04:59:03.192Z active Manasik available
2026-12-26T04:59:03.656Z library previews [
  'Trik Jualan Efektif di WhatsAppMateri belum tersediaSampul ini adalah pratinjau, bukan materi yang dapat diunduh atau dinyatakan selesai.',
  'Rahasia Passive Income dari Produk DigitalMateri belum tersediaSampul ini adalah pratinjau, bukan materi yang dapat diunduh atau dinyatakan selesai.'
]
2026-12-26T04:59:05.419Z active all practical paths OK, no mutations 37
2026-12-26T04:59:06.224Z mismatch Manasik locked
2026-12-26T04:59:06.636Z library previews [
  'Trik Jualan Efektif di WhatsAppMateri belum tersediaSampul ini adalah pratinjau, bukan materi yang dapat diunduh atau dinyatakan selesai.',
  'Rahasia Passive Income dari Produk DigitalMateri belum tersediaSampul ini adalah pratinjau, bukan materi yang dapat diunduh atau dinyatakan selesai.'
]
2026-12-26T04:59:08.352Z mismatch all practical paths OK, no mutations 36
2026-12-26T04:59:08.356Z ALL SMOKE PASS
2026-12-26T04:58:37.567Z desktop WEBGL {"width":1366,"scroll":1366,"menu":{"x":1254,"y":8,"width":104,"height":58.640625,"top":8,"right":1358,"bottom":66.640625,"left":1254},"canvas":{"x":0,"y":0,"width":1366,"height":768,"top":0,"right":1366,"bottom":768,"left":0},"footer":false} {
2026-12-26T04:58:41.872Z desktop network safe 25
2026-12-26T04:58:43.041Z 390 WEBGL {"width":390,"scroll":390,"menu":{"x":296,"y":6,"width":88,"height":49.5,"top":6,"right":384,"bottom":55.5,"left":296},"canvas":{"x":0,"y":0,"width":390,"height":844,"top":0,"right":390,"bottom":844,"left":0},"footer":false} {
2026-12-26T04:58:49.693Z 390 movement 11.50 9.64
2026-12-26T04:58:49.694Z 390 network safe 35
2026-12-26T04:58:52.138Z 320 WEBGL {"width":320,"scroll":320,"menu":{"x":226,"y":6,"width":88,"height":49.5,"top":6,"right":314,"bottom":55.5,"left":226},"canvas":{"x":0,"y":0,"width":320,"height":568,"top":0,"right":320,"bottom":568,"left":0},"footer":false} {
2026-12-26T04:58:54.488Z 320 network safe 25
2026-12-26T04:58:54.492Z ALL SMOKE PASS
 Test Files  54 passed (54)
      Tests  466 passed (466)
ℹ tests 56
ℹ pass 56
ℹ fail 0
ℹ tests 75
ℹ pass 75
ℹ fail 0
PWA QA: manifest, 4 icon sizes, worker syntax, 2 public game routes online/offline and private-route/cache isolation passed. 142 build assets eligible for lazy cache.
Release integrity: 27 entry pages, 595 files, 199252280 bytes; local targets, subdirectory paths and development-file isolation passed.

 Test Files  4 passed (4)
      Tests  16 passed (16)
   Start at  11:56:42
   Duration  361ms (transform 70%, import 17%, tests 9%, worker 4%)


```

## Actual touch and continuous office route

Additional WebGL browser synthetic test using CDP touch, physical auto-route to office, real activation staff panel, continuous exit, zero unknown/external/mutation requests or page errors.

```
actual touch movement 11.50 11.19
actual office crossing {
  engine: 'three.js r185',
  playerX: '-6.80',
  playerZ: '2.76',
  currentRoom: 'office',
  cameraDistance: '2.15',
  sceneMode: 'continuous',
  graphicsQuality: 'auto',
  pixelRatio: '1',
  cameraSensitivity: '1',
  cameraZoom: '1',
  volume: '75',
  timePhase: 'siang',
  localTime: '12:00',
  towerTime: '12:00',
  towerHour: '0.0000',
  towerMinute: '0.0000'
}
office WA panel actual Bu Salma · Status WhatsApp
actual office exit {
  engine: 'three.js r185',
  playerX: '-6.65',
  playerZ: '2.79',
  currentRoom: 'exterior',
  cameraDistance: '1.96',
  sceneMode: 'continuous',
  graphicsQuality: 'auto',
  pixelRatio: '1',
  cameraSensitivity: '1',
  cameraZoom: '1',
  volume: '75',
  timePhase: 'siang',
  localTime: '12:00',
  towerTime: '12:00',
  towerHour: '0.0000',
  towerMinute: '0.0000'
}
PHYSICAL QA PASS

```
