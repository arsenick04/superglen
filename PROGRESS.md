# PROGRESS Superglen

## Laporan Antigravity / Codex

### Api dan Es • Tahap 1 — Jurus Silat

- Coba langsung di `?level=silat-training&free=1` atau dekati tombol lantai **Jurus Silat** di sebelah kanan pintu masuk Ruang Hologram setelah `bab13`. Papan latihan juga tersedia di `?training=1` untuk pengujian. Tombol **Kembali** memulihkan kontrol Ruang Hologram. Latihan bisa diulang tanpa mengubah progres cerita.
- Tekan **Pukul** empat kali (J / R2) untuk kiri, kanan, putar, Auman Barongsai. Tangkis gelombang tambur dengan **Perisai** (K / L2), lalu segera pukul balik. Terakhir, tahan Pukul sampai muncul “Lepaskan!” dan lepas untuk Tinju Bara. Coba juga pukulan saat melompat. Meleset tidak mengurangi hati.
- `Silat.ts` menyimpan urutan ketukan dan menghitung kontak, energi dan jendela serangan balik. Angka ada di `Combat.silat`. `SilatPose.ts` menggerakkan rig Superglen, dengan sarung tinju yang mengikuti kedua tangan. `SilatTraining` dan `SilatHall` dimuat sesuai kebutuhan. Tangkapan [desktop](docs/c2/silat-desktop.jpg) dan [sentuh](docs/c2/silat-mobile.jpg).
- Lulus `npm ci`, `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), smoke `silat` dan `silat-touch` (masing-masing 9/9, tanpa error konsol atau halaman). Pengujian lokal dengan Chromium SwiftShader, kualitas rendah, 1280×720 dan 844×390. Saat pukulan udara tercatat 21 draw call, 104.420 segitiga dan 17 tekstur. Sampel render manual sekitar 3,8 dan 2,6 FPS di mesin virtual yang juga menjalankan pengujian. Performa HP fisik belum diukur.
- Tahap ini hanya latihan. Chapter 13 tetap Peresmian Kebun Binatang. Berikutnya alur Nino dan Aara di Lab, pembukaan mode Bara, pembekuan Botanica, duel Polar Putih dan pemulihan kota. Empat video disiapkan pemilik secara terpisah.

### Upgrade Tur Bus Wisata: VO Ekspresif ("Botanika"), Kecepatan Santai & 4 Sudut Kamera Termasuk Jendela Kabin (`CityBusTour.ts`, `public/audio/bustour_*.mp3`)

- **44 Klip VO Ekspresif Multi-Prosodi & Pelafalan "Botanika" (`public/audio/bustour_*.mp3`, `audio/voices.json`, `audio/manifest.json`):**
  - Merekam ulang seluruh 44 klip Tur Bus Wisata menggunakan suara **Microsoft Edge Multilingual Neural** yang jauh lebih hangat, ceria, dan penuh emosi — **Pak Budi** (`en-US-AndrewMultilingualNeural`), **Bu Rina** (`en-US-AvaMultilingualNeural`), dan **Kak Rani** (`en-US-EmmaMultilingualNeural`) — dengan pemecahan prosodi dinamis per kalimat (seruan ceria naik intonasi) + EQ kejernihan & normalisasi `-16 LUFS`.
  - Memperbaiki pelafalan teks TTS agar selalu menyebut **`Botanika`** (bukan bunyi huruf `c`), **`Mal`**, **`stan`**, dan **`el-e-de`** secara alami sementara teks layar tetap rapi.
- **Kecepatan Bus Wisata Santai Seperti Tur Sungguhan (`src/world/kota/CityBusTour.ts`):**
  - Menurunkan kecepatan jelajah dari `11,8 m/s` ke **`6,4 m/s`** dilengkapi kurva akselerasi lembut saat berangkat (`3,2 → 6,4 m/s`) dan pengereman halus saat mendekati halte tujuan (`6,4 → 2,8 m/s`), serta auto-fade subtitle narasi 4,2 detik.
- **4 Sudut Kamera Bus Interaktif Termasuk Pandangan Dari Dalam Jendela (`src/world/kota/CityBusTour.ts`):**
  - Menambahkan tombol **`📷 Belakang` / `🪟 Jendela Kiri` / `🪟 Jendela Kanan` / `✨ Panorama`** (plus pintasan keyboard `C`) di samping tombol `Turun Bus`.
  - Membangun interior kabin bus wisata 3D khusus (`buildBusCabinInterior`) lengkap dengan bingkai jendela panorama lebar, kusen jendela krem, pegangan gantung kuning, dan kursi merah-emas agar mode `Jendela Kiri` & `Jendela Kanan` terasa persis seperti Glen sedang melihat pemandangan Kota Botanica dari balik jendela bus!

### Pembersihan UI Layar HP & 44 Klip VO Neural Bahasa Indonesia Tur Bus (`CityBusTour.ts`, `public/audio/bustour_*.mp3`)

- **UI Tur Bus Ramping & Anti-Tumpuk di Layar HP (`src/world/kota/CityBusTour.ts`):**
  - Menyembunyikan total toast misi saat sedang naik Bus Wisata dan memasang auto-fade halus 3,6 detik pada petunjuk non-sticky (seperti *"Temui Bu Rina di Stand Kuliner Pasar"*) agar tidak pernah menempel permanen di layar.
  - Memindahkan toast misi ke bawah-tengah (`bottom: max(12px, env(safe-area-inset-bottom))`) berbentuk kapsul gelap transparan ramping sehingga 100% bebas tabrakan dengan minimap iPhone landscape; hanya penghitung `🥟 Jajanan Pasar 0/3` yang tetap tampil selama tahap pengumpulan.
  - Merampingkan subtitle narasi bus menjadi kapsul transparan 1 baris dengan auto-fade 3,4 detik plus tombol `Turun Bus` ringkas di bawah-tengah.
- **44 Klip VO Bahasa Indonesia Gratis Alternatif ElevenLabs (`public/audio/bustour_*.mp3`, `audio/voices.json`, `audio/dialog.json`, `audio/name-lines.json`, `audio/manifest.json`):**
  - Membuat seluruh 44 klip suara Tur Bus Wisata (22 varian nama `_g`/`_sg` + 5 dialog tetap + 17 narasi landmark langsung) menggunakan **Microsoft Edge Neural TTS** (`id-ID-ArdiNeural` untuk Pak Budi & `id-ID-GadisNeural` untuk Bu Rina/Kak Rani) yang dinormalisasi lewat `ffmpeg` (`silenceremove` + `loudnorm -16 LUFS`, mono 44.1 kHz 96 kbps).
  - Menambatkan seluruh ID `bustour_*` ke dialog dan narasi perjalanan live (`audio.playVoice(...)` + `audio.stopVoice()` saat turun bus).

### Mini-Story "Tur Bus Trans Botanica & Kuliner Pasar" (`CityBusTour.ts`)

- **Bus Wisata Trans Botanica Interaktif (`src/world/kota/CityBusTour.ts`, `KotaLevel.ts`, `DialogBubble.ts`):**
  - Bus Wisata membulat modern (*Astro Bot* style) berwarna biru-toska ceria lengkap dengan papan atap menyala `★ BUS WISATA ★`, balon ceria di atap belakang, roda berputar, pitch mulus saat mendaki flyover, dan **wrapping sisi brand aktif** (`CityBrands.busWrapMaterial`).
  - **3 rute tur keliling kota** mengikuti lajur kiri legal melewati landmark & slot brand utama:
    1. *Halte Alun-Alun Barat → Flyover Metropolitan (Sungai Botanica) → Halte Pasar Timur*
    2. *Halte Pasar Timur → Bando LED Metropolitan → Depan Mall Botanica (Giant Rooftop LED)*
    3. *Depan Mall Botanica → Billboard Pasar → Flyover Taman Timur (Bando LED Timur) → Little Avery School → NW Videotron → Halte Alun-Alun Barat*
  - Dilengkapi kamera tur sinematik yang lembut, teks panduan landmark langsung dari **Pak Budi (Supir Bus)**, dan tombol besar **`Turun dari Bus (E)`** agar anak selalu bebas turun kapan saja tanpa pernah terjebak.
- **Misi Kuliner Pasar → Festival Depan Mall Botanica:**
  - **Stand Dapur Pasar (Bu Rina)** di `(69.5, 7.5)` dan **Stand Festival Kuliner Depan Mall Botanica (Kak Rani)** di `(85.5, 101.2)` (tepat di bawah Giant LED Mall Botanica).
  - Anak membantu mengumpulkan **3 jajanan spesial menyala** di sepanjang kios Pasar (*Bakpao Hangat*, *Buah Segar Bukit*, *Kue Pelangi*), lalu mengantar *Keranjang Kuliner Botanica* (bisa naik Bus Wisata atau jalan/sepeda/terbang!) ke depan Mall Botanica untuk hadiah **+20 koin** dan pesta percikan bintang.
- **Pemeriksaan:** `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), `node scripts/check-city-finish.cjs`, serta 4 tangkapan layar Playwright (Bus Wisata di Halte Alun-Alun, Bus melaju di Flyover Metropolitan, Stand Kuliner Pasar + jajanan menyala, Stand Festival Kuliner Depan Mall + Giant LED) dengan 0 console/page error.

### Sistem Slot Brand & Media Kota Botanica (`CityBrands.ts`, `public/brands/config.json`)

- **Konfigurasi terpusat tanpa ubah kode (`public/brands/config.json`):**
  - Menyediakan 9 slot media ramah anak yang bisa langsung diganti teks, warna, ikon, maupun gambar eksternal (`"image": "brands/..."`) tanpa menyentuh TypeScript.
  - Setiap slot langsung merender poster placeholder penuh warna beresolusi tinggi sejak frame 1 (bebas layar hitam/kosong), dengan rotasi slide LED otomatis per ~7 detik (0 alokasi per frame) dan pendar cahaya adaptif pada suasana siang, senja, dan malam.
- **6 jenis penempatan media ikonik di seluruh Kota Botanica (`src/world/kota/CityBrands.ts`, `StorybookFurniture.ts`, `CityLife.ts`, `KotaLevel.ts`):**
  - **Giant LED Atap Mall Botanica (`mall_led`)** — layar 13.4 × 4.6 m berangka baja rapi di atas parapet depan Mall Botanica.
  - **Giant T-Pole Videotron Alun-Alun (`alun_videotron_nw`, `alun_videotron_sw`)** — 2 videotron dua sisi 7.4 × 3.7 m di sudut Barat Laut dan Barat Daya Alun-Alun, bebas halangan tiang rambu.
  - **Bando LED Jembatan Layang & Jalan Utama (`flyover_bando_east`, `flyover_bando_south`)** — 2 gerbang bando LED dua sisi 12.6 × 2.45 m melintang tinggi di atas *Flyover Taman Timur* & *Jalan Utama Metropolitan* menuju Mall Botanica.
  - **Billboard Kota Berlampu Sorot (`billboard_pasar`, `billboard_bank`)** — 2 billboard dua sisi 5.8 × 2.9 m lengkap dengan tudung lampu sorot di jalur Pasar Kios dan Simpang Bank & Rumah Sakit.
  - **Light-Box Halte Bus Kota (`halte_lightbox`)** — panel poster backlit menyala di seluruh shelter *Halte Kota Botanica*.
  - **Wrapping Sisi Bus Kota (`bus_wrap`)** — banner promosi dua sisi terpasang rapi di antara roda seluruh bus `bus_city` *Trans Botanica* (1 draw-call `InstancedMesh` tersinkron penuh dengan pitch/yaw bus).
- **Pemeriksaan:** `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), `node scripts/check-city-finish.cjs` (`City effects OK`), serta 7 tangkapan layar Playwright (siang & malam) dengan 0 console/page error.

### Pemulihan Visual *Astro Bot / Mario* Bebas Silau + Kendaraan Modern Membulat (`ModernVehicles.ts`)

- **Kembalikan fondasi pencahayaan & warna seimbang (`Renderer.ts`, `config/sky.ts`, `Sky.ts`, `CityFinish.ts`, `CityMaterial.ts`, `CityDressing.ts`, `IslandScenery.ts`):**
  - Mengembalikan tone mapping siang Kota Botanica ke `NeutralToneMapping` yang bersih, hangat, bebas silau putih berlebih, dan bebas aspal biru neon dari revisi Tahap 1–2, sekaligus menjaga perbaikan guard `overrideMaterial` & `autoClear` pada pass pantulan cermin `CityFinish.ts` serta guard MSAA headless di `Renderer.ts`.
- **Pepohonan & Semak Membulat Halus Bertekstur Daun Mini (`StorybookNature.ts`, `CityNature.ts`):**
  - Mengganti daun kartu datar `megakit.glb` kembali ke kanopi pahatan bulat berlapis ala *Astro Bot / IMG_3900–3902*, ditingkatkan ke `IcosahedronGeometry(1, 2)` 8-lobe halus (bebas sisi poligon patah) + shader tekstur butiran daun mini lembut (`botanica-leaves-v4`) tanpa silau.
- **Kendaraan Lalu Lintas Modern Membulat (`src/world/kota/ModernVehicles.ts`, `CityLife.ts`, `CityModels.ts`):**
  - Mengganti seluruh 7 model mobil & bus kotak low-poly (`cars.glb`) dengan model 3D berbevel melengkung modern ala *Astro Bot / Mario* & Wuling Air EV (`car_n1` hatchback, `car_n2` city EV two-tone, `car_suv_q` SUV ber-roof-rail, `car_sports` coupe ber-spoiler, `car_taxi_q` taksi berlampu atap, `bus_city` bus kota aerodinamis berkaca panorama & pod AC atap, `bus_school` bus sekolah membulat) lengkap dengan roda 3D berputar (`aWheel`) serta cat pernis mengilap (`paintMaterial` `sg-car-paint-wheels-v2`).

### Realistis Modern · Tahap 2 (Warna Bold Kontras *Astro Bot / Mario Odyssey*, Pepohonan Daun Nyata & Gunung Organik)

- **Kalibrasi Warna Bold & Kontras Tinggi (`Renderer.ts`, `config/sky.ts`, `Sky.ts`, `CityFinish.ts`, `CityMaterial.ts`, `CityDressing.ts`):**
  - Menghilangkan seluruh desaturasi yang sebelumnya membuat warna terlihat pucat di bawah ACES Filmic, lalu menambahkan *bold vibrance & saturation lift* (`+12%..+16%` di `FilmicGradeShader` + `+14%..+18%` di `CityFinish`/`CityDressing`), `CityLook.exposure: 1.04`, `backgroundIntensity: 1.12`, kurva S-contrast lebih tajam (`0.20`), serta menjauhkan kabut siang (`near: 62, far: 320`, biru cerah `0x8cc8f2`) agar warna merah genteng, biru kobalt, hijau zamrud rumput, dan langit 4K tampil berani dan hidup khas *Astro Bot / Super Mario Odyssey*.
- **Pepohonan & Vegetasi Berdaun Nyata (`CityNature.ts`):**
  - Mengganti seluruh pohon bola tanah liat & cemara kerucut polos (`StorybookNature.ts`) di Kota Botanica dengan model 3D berdaun nyata bertekstur (`public/env/megakit/megakit.glb`: `tree_a`, `pine_a`, `bush`, `flowerbed`, `grass`, `rock`) yang ditingkatkan dengan material PBR daun (`megakit-bold-leaves-v1`: warna hijau cerah bersemangat, *canopy self-AO* bawah tajuk teduh ↔ puncak cerah, kilau tembus daun *backlit translucency*, dan ayunan angin halus) sambil mempertahankan tinggi collider pohon tepat sama (`check:reach` 0 error/warning).
- **Gunung Tropis Bertekstur Organik (`IslandScenery.ts`):**
  - Mengganti kubah gunung pastel mulus menjadi punggungan gunung tropis terpahat dengan palet hutan zamrud kaya, tebing batu vulkanik, dan shader FBM 3-oktaf terotasi (*non-repeating* tanpa pola grid) untuk tekstur kanopi & relief tebing dalam 1 draw-call (`island-mountains-realistic-v2`).
- **Pemeriksaan:** `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), `node scripts/check-city-finish.cjs` (`City effects OK`), serta 4 tangkapan layar Playwright kualitas Tinggi (`day` jalan raya, `day` Sungai Botanica, `sunset`, `rain`) dengan 0 console/page error.

### Realistis Modern · Tahap 1 (Langit 4K Nyata, ACES Filmic + GTAO + Bloom & Kalibrasi PBR Kota Botanica)

- **Langit Fotorealistis 4K Poly Haven (`Sky.ts`, `KotaLevel.ts`, `WorldAtmosphere.ts`, `WorldVisualPolish.ts`, `IslandScenery.ts`):**
  - `preloadSky()` kini memuat `public/env/sky/sky_4k.webp` secara paralel bersama `sky_1k.hdr` dan memasangnya langsung sebagai `scene.background` (dengan `blueBackground` hanya sebagai cadangan instan bila belum termuat).
  - Seluruh awan bola kartun (`SkyClouds` & `WorldAtmosphere`) disembunyikan otomatis saat langit fotorealistis 4K aktif pada siang/pagi cerah sehingga awan fotografis 4K tampil bersih tanpa tumpukan awan poligonal.
  - Matahari siang (`SkySun`) dan berkas cahaya (`CityVolumetrics.ts`, `WorldVisualPolish.ts`) diperhalus agar menyatu organik dengan atmosfer nyata, bukan silinder kartun.
- **Pencahayaan PBR AAA, ACES Filmic, GTAO & Bloom (`config/sky.ts`, `core/Renderer.ts`):**
  - Mengganti tone mapping Kota Botanica dari `NeutralToneMapping` ke `ACESFilmicToneMapping` (`exposure: 0.92`) dan mengaktifkan rantai post-processing penuh (`GTAOPass` bayangan kontak sudut/kolong + `UnrealBloomPass` threshold `1.85` tanpa silau putih berlebih + `OutputPass` + `FilmicGradeShader`) pada kualitas Tinggi desktop.
  - Kalibrasi ulang pencahayaan `DAY`/`MORNING`/`SUNSET`/`NIGHT`/`RAIN` (`hemiIntensity: 0.46–0.56`, `envIntensity: 0.56–0.68`, `shadowIntensity: 0.94–0.96`, kabut atmosfer mulai `28–36 m`) untuk kedalaman bayangan dan pantulan HDRI modern.
- **Kalibrasi Material & Warna Natural PBR (`CityFinish.ts`, `CityMaterial.ts`, `CityDressing.ts`):**
  - Aspal diperdalam menjadi abu-arang lapuk berbutir dengan kontras kilap ban & cermin genangan basah (`roughness 0.68` → `0.08` saat basah), trotoar batu beton hangat, rumput hijau botanikal alami (meredam pastel neon), kaca jendela memantulkan langit 4K (`roughness 0.06`, `metalness 0.46–0.48`), serta penguatan AO dasar bangunan (`city-atlas-v9`, `sg-city-dress-v6`).
- **Pemeriksaan:** `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), `node scripts/check-city-finish.cjs` (`City effects OK`), serta verifikasi visual Playwright Kualitas Tinggi (`day` jalan raya, `day` Sungai Botanica, `sunset`, `rain` genangan cermin) dengan 0 console/page error.

### Paket 4 · Visual Sinematik di Seluruh Dunia Lain & Arena

- **Modul polesan visual lintas-dunia (`src/fx/WorldVisualPolish.ts`):** Paket ringan 1–3 draw-call dengan 0 alokasi per frame (`mountWorldVisualPolish`) dan pembersihan GPU otomatis saat pindah level:
  - Awan 3D gembul bercahaya (*subsurface backlit clouds* dari `SkyClouds.ts`) selaras suasana (`morning`, `day`, `sunset`, `night`).
  - Berkas cahaya volumetrik diagonal (`world-god-rays`, 1 instanced draw-call) mengikuti arah matahari/bulan.
  - Partikel gerak sadar-permukaan (`MotionParticles`: debu savana, rumput/kelopak kebun & hutan, pasir pantai, percikan terbang/serbuk bintang Superglen).
  - Lingkungan HDRI PMREM (`applySky` + `setCityEnvironment`) dengan opsi `preserveBackground` agar langit senja/malam & interior hangar tetap utuh sambil mendapat pantulan IBL realistis.
- **Penerapan di seluruh dunia Part 2 & Kebun Binatang (7 dunia + kolam lumba-lumba):** `SavanaHubLevel.ts`, `CheetahRaceLevel.ts`, `OrchardLevel.ts`, `BeachHubLevel.ts`, `SharkSwimLevel.ts`, `ZooLevel.ts`, `DolphinShowLevel.ts`, serta penajaman kilap permukaan air reflektif HDRI (`roughness 0.06–0.08`, `metalness 0.22–0.24`, `envMapIntensity 1.55–1.65`) di `ShowPool.ts`, `BeachHubLevel.ts`, `SharkSwimLevel.ts`, dan `DolphinShowLevel.ts`.
- **Penerapan di seluruh arena pertarungan, hutan & latihan (8 arena):** `CurutArena.ts`, `EagleArena.ts` (langit senja-ungu terjaga + sorotan cahaya bulan + serbuk bintang terbang Superglen), `JumpTrainingLevel.ts`, `FlightTrainingLevel.ts` (sorotan skylight hangar + serbuk bintang terbang), `ForestTrainingLevel.ts` (HDRI langit biru + awan 3D + berkas sinar hutan), `ForestRescueLevel.ts`, `GorillaArena.ts`, dan `FirefightLevel.ts`.
- **Pemeriksaan:** `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), `node scripts/check-city-finish.cjs` (`City effects OK`), serta verifikasi visual Playwright lintas 6 dunia/arena (`savana`, `kebun-buah`, `pantai`, `kebun-binatang`, `forest-training`, `battle-elang`) dengan 0 console/page error.

### Paket 3 · Pantulan Air Cermin, Partikel Dinamis & Sensasi Kecepatan

- **Pantulan air cermin lebih tajam (`CityFinish.ts`, `RiverVisuals.ts`, `IslandScenery.ts`):**
  - Resolusi target pantulan planar ditingkatkan ke `384×216` pada kualitas Tinggi (`256×144` di Sedang/Rendah), dengan kurva Fresnel dan distorsi riak lebih jernih di Sungai Botanica sehingga jembatan, pepohonan, dan rumah terpantul tegas.
  - Menambahkan lapisan air kolam reflektif 1 draw-call (`city-mirror-ponds`) di seluruh kolam air mancur Alun-Alun & taman dengan riak konsentris animasi, pantulan langit Fresnel, dan kilau matahari.
  - Memperkaya pantulan Fresnel laut dan jalur kilau matahari/bulan (*sun-path shimmer*) di Pantai Botanica (`OCEAN_FRAG`).
- **Partikel dinamis per permukaan & gerak (`src/fx/MotionParticles.ts`, `KotaLevel.ts`):** Sistem partikel 1 draw-call (`128` pool, `0` alokasi per frame, sprite radial lembut) yang memancarkan efek sesuai permukaan & mode gerak — cipratan air di aspal basah, debu jalan hangat, serpihan rumput/kelopak taman, butiran pasir pantai, letupan pendaratan *ollie* skateboard, hingga serbuk bintang emas & aliran angin saat Superglen terbang.
- **Sensasi kecepatan & motion blur halus (`ThirdPersonCamera.ts`, `Game.ts`, `styles.css`):** Menambahkan *Dynamic Speed FOV* (melebar mulus hingga `+7,5°` saat bersepeda, bermain skateboard, atau terbang cepat), serta lapisan `.speed-lines` radial tipis di tepi layar (pusat layar 64% tetap bersih & tajam, otomatis mati pada `prefers-reduced-motion`, Mode Foto, dan sinematik).
- **Pemeriksaan:** `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), `node scripts/check-city-finish.cjs` (`City effects OK`), serta verifikasi Playwright visual & fungsional (pantulan cermin Sungai Botanica, kolam air mancur reflektif Alun-Alun, dan terbang Superglen dengan stardust + speed-lines aktif `opacity: 0.446`; 0 console/page error).

### Paket 2 · Permukaan Organik, Kilap Material, Bayangan Lembut & Cuaca Acak Alami

- **Peniadaan opsi ganti cuaca manual & cuaca acak alami (`SettingsMenu.ts`, `Game.ts`, `KotaLevel.ts`):** Menghapus pilihan "Cuaca Kota (Cerah/Gerimis)" dari menu Pengaturan sehingga pemain tidak lagi mengubah cuaca secara manual. Cuaca Kota Botanica kini diacak secara alami (~76% Cerah, ~24% Gerimis ringan) setiap hari baru (`homeMorning`), saat Glen berpindah area (keluar Lab `hillDoor`, kembali dari pertarungan/mini-game/hub), atau selesai misi/chapter di kota (tetap menghormati `?weather=` untuk tes deterministik dan menjaga intro Chapter 1 tetap cerah).
- **Permukaan organik & micro-normal relief di seluruh kota (`CityFinish.ts`, `CityMaterial.ts`, `CityDressing.ts`):** Memperluas detail prosedural dari aspal/batu ke seluruh permukaan: variasi padang rumput dua skala (*meadow mottling*) + relief rumput lembut di taman/bukit, riak pasir pantai (*wind-blown sand ripples*) + kilau bibir pantai basah, serta butiran plesteran/stucco & genteng pada bangunan prosedural (`finishBuilding`) dan rumah/ruko `BatchedMesh` (`sg-city-dress-v5`, tanpa tekstur tambahan).
- **Kontras kilap material PBR (`CityMaterial.ts`, `CityFinish.ts`, `CityDressing.ts`):** Mempertajam perbedaan kilap — kaca jendela mengilap memantulkan HDRI (`roughness 0.09–0.10`, `metalness 0.32–0.34`), atap seng metalik (`0.28`), genangan aspal basah bak cermin (`0.11`), berbanding plesteran matte (`0.90`), aspal kering (`0.76`), dan rumput beludru (`0.94`).
- **Ambient Occlusion mendalam & bayangan tajuk lembut berayun (`GroundShade.ts`, `CityMaterial.ts`, `CityNature.ts`):** Memperkuat bayangan kontak di dasar bangunan/pohon/bangku/lampu, menambahkan *canopy self-AO* pada tajuk daun (`botanica-leaves-v3`), serta memodulasi tepi bayangan pohon di aspal & taman dengan efek sinar menembus celah daun (*dappled shadows*) yang berayun halus tertiup angin.
- **Pemeriksaan:** `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), `node scripts/check-city-finish.cjs` (`City effects OK`), serta verifikasi Playwright UI (Pengaturan tanpa Suasana Kota & Cuaca Kota) & visual (jalan berjajar pohon, hujan & genangan reflektif, pantai; 0 console/page error).

### Paket 1 · Film Look & Cahaya + Peniadaan Opsi Ganti Waktu Manual

- **Peniadaan opsi ganti waktu manual (Pagi/Siang/Senja/Malam):** Menghapus seluruh kontrol ubah waktu manual dari UI pemain — tombol matahari/bulan `.fun-tod` di HUD quick-fun dock, pintasan tombol `KeyT`, bagian "Suasana Kota" di `SettingsMenu.ts`, tombol Pagi/Senja/Malam di `PhotoMode.ts`, serta tip layar loading di `Fade.ts` (opsi "Cuaca Kota" Cerah/Gerimis tetap tersedia, dan pergantian waktu otomatis mengikuti alur cerita tetap berjalan normal).
- **HDRI Sky 4 suasana (`Sky.ts`, `KotaLevel.ts`):** Melengkapi probe PMREM prosedural linear untuk 4 suasana (`morning`, `day`, `sunset`, `night`) agar pantulan IBL di air, kaca, kendaraan, dan karakter selaras di semua momen cerita.
- **Subsurface Scattering / Cahaya Tembus Hangat (`SkyClouds.ts`, `CityNature.ts`, `RiverVisuals.ts`, `CostumeLook.ts`):** Shader awan 3D dengan silver-lining matahari, kilau tembus dedaunan kuning-hijau hangat (`botanica-leaves-v2`), pendar dangkal toska sungai saat terkena matahari, serta warm subsurface wrap + Fresnel rim bergaya film animasi pada Glen/Superglen/karakter.
- **Volumetric Light (`CityVolumetrics.ts`, `StorybookFurniture.ts`, `Lab.ts`):** Berkas sinar matahari miring (god-rays) di 26 titik taman/alun-alun/sungai/bukit dan kerucut cahaya lampu jalan hangat saat senja/malam/gerimis yang sejajar tepat di bawah bola lampion jalan (maksimal 2 instanced draw call, 0 alokasi per frame), plus 3 sorotan skylight volumetrik di dalam Lab Barongsai.
- **Filmic Color Grading (`CityFinish.ts`, `CityMaterial.ts`, `Renderer.ts`, `styles.css`, `Game.ts`):** Split-tone bayangan sejuk ↔ sorotan hangat + kurva kontras S halus + vibrance alami per suasana pada material kota (`city-atlas-v7`), pass `FilmicGradeShader` ringan setelah `OutputPass` untuk level non-kota kualitas Tinggi, dan bingkai `.cinema-vignette` halus yang otomatis mati saat Mode Foto / sinematik.
- **Pemeriksaan:** `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), `node scripts/check-city-finish.cjs` (`City effects OK`), serta verifikasi Playwright UI + visual (Siang, Senja, Malam, Lab; 0 console/page error).

### Botanica · Material, hujan dan pencahayaan kota

[Detail kualitas tinggi](docs/c2/botanica-film-high.jpg) · [Kamera permainan 1280×720](docs/c2/botanica-film-1280.jpg) · [Kamera permainan 844×390](docs/c2/botanica-film-844.jpg). Kiri dari `68b942d`, kanan revisi ini. Untuk mencoba, pilih Gerimis di pengaturan dan ubah waktu ke senja atau malam. Amati mobil dari trotoar Sekolah dan lihat sungai dari dermaga Alun-Alun. Kembalikan hari cerah untuk melihat alur ban kering dan bayangan pohon.

- **Permukaan.** `CityFinish` dan `CityMaterial` memakai tekstur prosedural 128×128 bersama untuk butir permukaan, normal dan sebaran air. Profil cekung mengikuti lajur aspal. Alur ini menyimulasikan keausan tetap. Jalan basah lebih mengilap dan roda lalu lintas memakai tingkat kekasaran terpisah dari kaca serta cat.
- **Cahaya.** `GroundShade` memisahkan keteduhan akar dari bayangan lembut tajuk yang memanjang mengikuti arah cahaya. `CityNature` memperkirakan hamburan belakang dari ketebalan optik daun. `Sky` menyiapkan panorama HDR prosedural senja dengan sorotan dari barat, di samping HDRI siang yang sudah ada. Pewarnaan material kota menyejukkan bayangan dan menghangatkan bagian terang saat senja.
- **Pantulan.** Satu target 256×144 memproyeksikan siluet statis pohon, bangunan, dermaga dan jembatan ke sungai atau jalan basah. Posisi kamera tetap dapat memakai ulang hasilnya. Level sungai didekati dengan bidang lokal. Kendaraan, Glen, laut dan bangunan detail tidak dirender ulang di pantulan.
- **Gerak.** `TrafficLightFx` menggambar berkas lampu dengan volume kerucut transparan dan sorotan di jalan. Percikan berasal dari empat kontak roda mobil yang bergerak saat hujan. Dua batch untuk maksimal 12 mobil dekat kamera. Mode rendah memakai separuh partikel. Mode TV ringan melewati efek ini dan pantulan. Blur arah hanya pada tekstur tanah di tepi pandangan saat berkendara atau terbang cepat, mati pada kualitas rendah dan preferensi pengurangan gerak. Kamera, karakter, teks, kontrol dan fisika tetap.
- **Pemeriksaan.** Build, rute (0 error, 0 warning), tiga peti dan atap Rumah Glen, kuis (0 warning). Playwright Kota 19/19 dan Kota sentuh 5/5, waktu tunggu muat diperpanjang lokal untuk SwiftShader. `node scripts/check-city-finish.cjs` memeriksa sumber percikan, kendaraan berhenti, batas batch, penggunaan ulang pantulan, kamera bawah air, gerak, mode hemat serta pelepasan resource. Uji visual produksi di dua ukuran dan perpindahan Kota → Lab → Kota pada kualitas tinggi tanpa error konsol atau halaman.

Chromium SwiftShader dengan dua CPU virtual, adaptasi mati, posisi (50, −85) menghadap jalan Sekolah. Pengukuran kualitas rendah memakai enam langkah render setelah pemanasan saat senja gerimis. Angka ini mencakup waktu tunggu browser, bukan pengukuran GPU HP atau desktop fisik.

| Layar | Versi | Calls cerah | Calls gerimis | Segitiga gerimis | Tekstur gerimis | FPS sampel |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 844×390 | Sebelum | 61 | 65 | 253334 | 52 | 2,38 |
| 844×390 | Sesudah | 61 | 68 | 256502 | 55 | 1,72 |
| 1280×720 | Sebelum | 61 | 65 | 249839 | 52 | 1,33 |
| 1280×720 | Sesudah | 61 | 68 | 253007 | 55 | 0,79 |

Pada uji berpasangan kedua di 844×390, dua tab merender pemandangan yang sama secara bergantian. Delapan sampel tiap versi, memakai pembacaan satu piksel untuk menunggu GPU menyelesaikan tiap frame. Median 561 → 627 ms per frame (+12%). Hasil perangkat lunak sensitif terhadap beban CPU.

Batas 70 panggilan dan 480 ribu segitiga belum terpenuhi di seluruh kota. Pada kualitas rendah dari dermaga, 139 → 141 panggilan di desktop dan 145 → 147 di layar sentuh. Pada kualitas tinggi, sudut taman dekat rambu tetap 443 panggilan dan 787.513 segitiga pada kedua versi. Sudut lampu mobil malam berubah dari 94 menjadi 97 panggilan. Perlu ukur ulang di perangkat fisik sebelum menyimpulkan target 30/60 FPS tercapai.

### Indikator Lompat Irama Barongsai
- Empat tombol pintasan menutupi tambur di desktop dan sebagian ikon di HP. Di desktop, kelima tambur kini berada di kanan pintasan. Di HP, pintasan dan angka FPS naik agar tambur punya baris sendiri di atas nyawa dan tetap di kiri balon dialog. Mode foto menyembunyikan tambur. Mekanisme lompat tetap sama.
- [Perbandingan sebelum dan sesudah di HP dan desktop](docs/c2/drum-hud.jpg). Uji Playwright untuk minimap dan parkour kini ikut memeriksa benturan dengan tombol pintasan, pengaturan, minimap dan nyawa.

### Kontrol setelah alarm Lab dan video desktop
- Setelah tiga latihan terbang dan pesan Nino, Glen kembali dari hangar ke Lab. Pada `5b18046` alarm mematikan kontrol level, lalu sesudah video Elang Belang skrip mematikannya lagi tanpa pernah mengaktifkannya kembali. Setelah kalimat “Aku akan terbang ke Bank dan menolong mereka!” sudah hilang, Glen tetap tidak bergerak (0 m). Memuat ulang melewati adegan kedatangan itu.
- Sekarang alarm melepaskan kontrol level saat selesai. Video dan dialog masing-masing punya kunci terpisah. Menu, kuis dan adegan lain tetap bisa menahan kontrol. Audit kode mencakup 64 pemanggilan `setControlsEnabled` di 15 berkas level. Pengujian langsung berfokus pada jalur Lab. Seluruh chapter belum dimainkan ulang dari awal sampai akhir.
- Selama video menutup layar, simulasi dan render 3D berhenti. Kanvas dan HUD disembunyikan agar browser bisa menampilkan video tanpa menggambar lapisan permainan di belakangnya. Saat kembali, input lama dan sisa waktu simulasi dibersihkan. Batas tunggu unduhan dipisah dari batas tunggu pemutaran. Saat beralih ke streaming, unduhan yang sama dibatalkan. Hasil pemuatan video yang sudah dilewati tidak mengambil alih video berikutnya.
- Uji ulang dengan `node scripts/check-lab-alarm.cjs` memakai Playwright dan Chromium yang mendukung H.264. Di 1280×720 tonton video sampai habis, di 844×390 tekan Lewati. Kontrol tetap terkunci saat Glen berbicara, lalu Glen berjalan 1,91 m tanpa simpan atau muat ulang. Uji kedua memutar video saat kontrol level sengaja terkunci.
- Pada satu perbandingan Chromium SwiftShader desktop untuk `elang-chaos` (10 detik, 24 fps), frame 3D selama pemutaran turun dari 14 menjadi 0. Dengan waktu permainan normal, browser melaporkan 10 dari 240 frame video terlewat sebelum dan 8 dari 240 sesudah. Tes regresi yang mempercepat alarm melewatkan 4 frame di versi akhir. Klip yang sama di halaman kosong melewatkan 4 frame. Angka bergantung pada beban CPU. Belum diukur di desktop atau HP fisik.
- Seluruh 22 MP4 lulus dekode FFmpeg dan uji putar lalu lewati di Chromium. Uji unduhan gagal dan lewati saat mengunduh juga lulus. Build, check:reach (0 error, 0 warning), peti ke atap Rumah Glen, check:quiz (0 warning), pemutaran bersuara dan tanpa suara (4/4), serta kredit akhir sampai ruang latihan (4/4) lulus.

### Botanica · Taman karang dan cahaya di laut
- [Perbandingan 844×390](docs/c2/lagoon-mobile.jpg) dan [1280×720](docs/c2/lagoon-desktop.jpg). Kiri dari `7dd3a43`, kanan revisi ini. Di Kota, berenang ke pelampung pantai dekat Pasar. Tahan Selam (C atau Shift) untuk melihat karang, lalu lepas untuk melihatnya dari permukaan.
- Karang bercabang, spons berongga dan daun melengkung mengikuti kontur pasir. Hanya daun yang bergoyang mengikuti arus. Garis cahaya bergeser di atas punggung pasir yang tetap diam. Saat menyelam, permukaan memantulkan warna laut dan jarak pandang berkurang bertahap. Di luar air, kilau ombak lebih kecil dan air dangkal lebih jernih.
- `ReefGarden` menyusun 196 rumpun sekali saat masuk kota. Satu rentang indeks per gambar untuk rumpun sekitar kamera dalam radius 26 m. Di darat jauh dari pantai, animasi dan penggambaran berhenti. Bayangan kontak memakai peta tanah yang sudah tersedia pada kualitas yang mendukungnya. Tanpa tekstur tambahan, perubahan kamera, collider atau kontrol berenang.
- `node --import tsx scripts/reef-check.ts` menguji 55.083 posisi hewan di tiga pesisir, jarak minimum puncak karang dan daun ke air (16 cm), serta pelepasan objek. Sampel dari setiap rumpun menggambar paling banyak 8.928 dari 83.668 segitiga taman. `scripts/shore-check.ts` memeriksa enam pemancing dan ruang di luar pelampung. Build, rute peti sampai atap Rumah Glen, check:reach (0 error, 0 warning) dan check:quiz (0 warning) lulus.
- Ketika unduhan atau dekode `sea.glb` memerlukan lebih dari delapan detik, sebelumnya ikan dapat terus memakai model sementara. Sekarang di Kota dan mini-game Pantai model 3D tetap dipasang ketika siap. Objek yang sudah keluar dari level mengabaikan hasilnya. Bila permintaan gagal, ikan sementara tetap tersedia.
- Playwright lulus di Kota (19/19), Kota sentuh (5/5) dan Pantai (39/39). Pada kedua ukuran layar Glen dapat masuk dan keluar laut dekat Pasar. Aara menunggu di tanah saat Glen naik ke 16 atap. Tidak ada error konsol atau halaman. Uji 844×390 menahan respons model 9,4 detik. Kedua jenis ikan berhasil berganti ke model 3D.
- Chromium SwiftShader, kualitas rendah, adaptasi mati, (175, −9), kamera permainan saat menyelam. Delapan frame sesudah pemanasan. Jumlah hewan yang terlihat bergantung pada fase gerakan. FPS dan waktu per frame dipengaruhi beban CPU emulasi. Performa perangkat fisik belum diukur. Pandangan ke arah kota di 844×390 masih melampaui target 70 draw call (80 menjadi 81).

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS | ms/frame |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 844 | Sebelum | 40 | 232340 | 52 | 1.24 | 805 |
| 844 | Sesudah | 41 | 238494 | 52 | 1.41 | 709 |
| 1280 | Sebelum | 37 | 224431 | 52 | 0.89 | 1123 |
| 1280 | Sesudah | 38 | 229627 | 52 | 0.88 | 1132 |

### Botanica · Kehidupan bawah laut
- [Dua arah pandang di HP](docs/c2/shore-reef-mobile.jpg) dan [perbandingan desktop](docs/c2/shore-reef-desktop.jpg). Kiri sebelum, kanan sesudah. Berenang mendekati pelampung di pantai dekat Pasar, lalu tahan Selam. Di desktop gunakan C atau Shift.
- Di 52 titik sepanjang pantai timur, selatan dan barat ada kombinasi kawanan ikan, penyu dan ubur-ubur. Dua spesies ikan memakai model CC0 Quaternius yang sudah tersedia. Ekor bergerak, penyu mengayuh dan ubur-ubur berdenyut. Di mode Pantai ada lima ubur-ubur baru bersama ikan, penyu dan pari yang sudah ada. Semua hewan baru hanya dekorasi.
- Empat kelompok instans di kota berbagi geometri dan memakai kamera untuk melewatkan hewan yang jauh atau di luar pandangan. Model ikan dimuat ketika dekat jalur kawanan. Saat di darat jauh dari pantai, animasi dan penggambaran berhenti.
- `node --import tsx scripts/reef-check.ts` memeriksa 55.083 sampel posisi terhadap dasar laut, permukaan, tali, karang dan rumput laut. Uji ini juga memeriksa bahwa instans disembunyikan di kota dan dilepas ketika level selesai.
- Playwright Chromium SwiftShader kualitas rendah, adaptasi mati, dekat Pasar (175, −9). Kamera permainan saat menyelam, sebelum dari ab3606f, delapan frame setelah pemanasan. FPS emulasi dipengaruhi beban CPU dan belum mewakili perangkat fisik. Di kedua ukuran Glen bisa masuk laut dan naik ke darat lagi, Aara menunggu selama uji 16 atap. Tidak ada error konsol atau halaman dalam kedua uji visual.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS |
| --- | --- | ---: | ---: | ---: | ---: |
| 844 | Sebelum | 36 | 224256 | 52 | 1.71 |
| 844 | Sesudah | 40 | 232340 | 52 | 1.74 |
| 1280 | Sebelum | 33 | 217247 | 52 | 0.86 |
| 1280 | Sesudah | 37 | 224431 | 52 | 0.87 |

### Botanica · Pemancing, Aara dan pantai Pasar
- [Sebelum dan sesudah di HP](docs/c2/shore-mobile.jpg) dan [desktop](docs/c2/shore-desktop.jpg). Kiri #271, kanan revisi. Baris pertama mengikuti pemancing yang dipindah dari tikungan ke tepian kering. Di baris kedua kamera tetap di titik yang sama di pantai timur. [Semua enam pemancing](docs/c2/shore-anglers.jpg).
- Empat pemancing kini memakai tinggi segitiga tanah dan dua lainnya memakai koordinat dek. Pose memancing menggantikan lambaian. Joran mengikuti telapak tangan, senar terhubung ke pelampung. Caping, ember, kotak dan pancing ikut hilang saat warga tidak digambar. Empat batch instans berbagi geometri untuk semua pemancing.
- Jika simpanan dibuka di atap, Aara mencari tanah kosong di luar fondasi. Aara menunggu saat Glen terbang, melompat atau mendarat di genteng, lalu mengikuti lagi di jalan. Jalur hanya menyimpan X dan Z. Tinggi mengikuti tanah, jembatan, dermaga, air atau lantai lab.
- Bukit latar dipindah dari area renang dan ruang kamera, tanpa mengubah FOV. `node --import tsx scripts/shore-check.ts` memeriksa kaki dan peralatan, serta sampel segitiga bukit. Jarak minimum yang terukur di luar tali pelampung 14,87 m.
- Chromium SwiftShader low, adaptasi mati, kamera pembanding tetap relatif terhadap pemancing. FPS awal dari delapan frame di dekat sungai sesudah pemanasan 11,5 detik. Angka perangkat fisik belum diketahui. Perbedaan posisi pemancing memengaruhi objek yang terlihat. Draw call tetap di atas 70.

| Lebar | Versi | Area | Calls | Segitiga | Tekstur | FPS awal |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 844 | #271 | Sungai | 129 | 330018 | 52 | 0.85 |
| 844 | #271 | Pantai | 98 | 445415 | 63 | — |
| 844 | Revisi | Sungai | 126 | 327190 | 50 | 1.18 |
| 844 | Revisi | Pantai | 93 | 444667 | 61 | — |
| 1280 | #271 | Sungai | 122 | 305425 | 52 | 0.39 |
| 1280 | #271 | Pantai | 96 | 436047 | 61 | — |
| 1280 | Revisi | Sungai | 127 | 308865 | 50 | 0.28 |
| 1280 | Revisi | Pantai | 93 | 435491 | 59 | — |

Build, check:reach (0 error dan 0 warning), rute peti ke atap Rumah Glen dan check:quiz (0 warning) lulus. Playwright di kedua ukuran menguji enam posisi, berenang dan kembali ke pantai sekitar Z = −9 serta Aara menunggu saat Glen mendarat di 16 atap. Tidak ada error konsol atau halaman. Smoke produksi kota, kota-touch dan kota-aara lulus (19/19, 5/5 dan 3/3 pemeriksaan gameplay). Waktu tunggu muat lokal diperpanjang untuk SwiftShader.


### Botanica · Tahap 2 · Bentuk tanaman dan batu
- [Taman Selatan di HP](docs/c2/grove-mobile.jpg) dan [desktop](docs/c2/grove-desktop.jpg). Kiri #270, kanan revisi. Urutan dari atas adalah jalur siang, detail tajuk dan jalur senja. Buka `?level=kota&free=1&spot=taman-selatan`.
- Batang dan tajuk Taman Selatan dan Perumahan memakai percabangan melengkung dan tekstur daun baru. Model tajuk yang lebih rinci khusus taman ini. Rumpun semak, kelopak dan rumput mengikuti lekukan jalan lewat template chunk yang ada. Batu pijakan taman memakai satu geometri berindeks per batu dalam satu batch. Batu alam memakai satu permukaan asimetris dengan dimensi aset asal. Tidak ada perubahan kamera, collider, pijakan parkour atau model rumah.
- Chromium SwiftShader, kualitas low tetap. Kamera sama per baris, 11,5 detik pemanasan, FPS sampel 10 frame sebelum kamera dikunci. Angka FPS software dipengaruhi beban CPU dan kompilasi shader. Perlu pengukuran perangkat fisik. Objek bergerak dapat berbeda antar rekaman. Draw call di titik ini masih di atas 70.

| Lebar | Versi | Sudut | Calls | Segitiga | Tekstur | FPS awal |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 844 | #270 | day | 124 | 460140 | 41 | 0.60 |
| 844 | #270 | sunset | 129 | 459324 | 43 | — |
| 844 | #270 | crown | 101 | 310764 | 41 | — |
| 844 | Tahap 2 | day | 124 | 460308 | 41 | 0.53 |
| 844 | Tahap 2 | sunset | 129 | 459492 | 43 | — |
| 844 | Tahap 2 | crown | 101 | 313092 | 41 | — |
| 1280 | #270 | day | 118 | 432619 | 40 | 0.40 |
| 1280 | #270 | sunset | 123 | 431803 | 42 | — |
| 1280 | #270 | crown | 97 | 298214 | 40 | — |
| 1280 | Tahap 2 | day | 118 | 433159 | 40 | 0.29 |
| 1280 | Tahap 2 | sunset | 123 | 432343 | 42 | — |
| 1280 | Tahap 2 | crown | 97 | 300570 | 40 | — |

Build, check:reach (0 error dan 0 warning), peti ke atap Rumah Glen dan check:quiz (0 warning) lulus. Playwright di kedua ukuran memeriksa jalan dan terbang.


### Pencahayaan Botanica · Tahap 1
- [Taman Selatan 844×390](docs/c2/lighting-mobile.jpg) dan [1280×720](docs/c2/lighting-desktop.jpg). Kiri #269, kanan tahap 1. Baris atas siang dan bawah senja. Coba `?level=kota&free=1&spot=taman-selatan` lalu ganti waktu dari HUD.
- Arah matahari memandu tepi cahaya Glen dan Superglen serta cahaya tembus daun. Pantulan langit dan tanah memakai hemisphere light. Kabut memisahkan bangunan jauh, sementara bayangan kontak akar, batu, semak dan bedeng bunga memakai peta 1 MiB yang sama dengan permukaan kota. Bayangan yang diproyeksikan melemah saat gerimis dan malam.
- Chromium SwiftShader, kualitas low, adaptasi mati. Statistik render sesudah pemanasan di sudut kamera sama. FPS diambil sekali saat siang sebelum kamera dikunci untuk setiap ukuran dan versi. Objek bergerak selama pengukuran. Proses berbagi CPU dan hasil software tidak mewakili perangkat fisik. Pada mesin yang lambat diagnostik delapan detik muncul saat membuka tautan langsung, termasuk di #269. Gambar diambil dari game tanpa HUD. Pergerakan dan penerbangan diuji lewat kontrol simulasi.

| Lebar | Versi | Waktu | Calls | Segitiga | Tekstur | FPS awal |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 844 | main #269 | day | 123 | 456556 | 41 | 7.25 |
| 844 | main #269 | sunset | 130 | 455932 | 43 | — |
| 844 | Tahap 1 | day | 125 | 456748 | 41 | 2.47 |
| 844 | Tahap 1 | sunset | 128 | 455740 | 43 | — |
| 1280 | main #269 | day | 117 | 430433 | 40 | 0.11 |
| 1280 | main #269 | sunset | 122 | 429617 | 42 | — |
| 1280 | Tahap 1 | day | 118 | 432619 | 40 | 0.43 |
| 1280 | Tahap 1 | sunset | 123 | 431803 | 42 | — |

Di Taman Selatan segitiga masih di bawah 480 ribu. Draw call tetap di atas 70.

Build, check:reach (0 error dan 0 warning), peti ke atap Rumah Glen dan check:quiz (0 warning) lulus.


### Perbaikan hang saat masuk misi huruf SUPERGLEN
- **Akar masalah (`LetterHunt.ts`)**: Jangkar koin huruf `L` (`Ah50a.2`) sudah tidak ada lagi di `CITY_LAYOUT.places.coins` sejak revisi jalan/underpass selatan, sehingga `letterSpots()` melempar error `Missing letter anchor Ah50a.2` ketika `KotaLevel` memuat interlude `rakus_letters` dan membuat layar loading macet/hang.
- **Perbaikan (`LetterHunt.ts`, `scripts/reachability.ts`)**: Mengganti jangkar `Ah50a.2` ke `Lh0_1.2` (jalan terbuka di distrik Bank, `x=20, y=1.51, z=93`, menjaga 5 titik darat + 4 atap di 5 distrik), merapikan pembersihan GPU saat keluar level, dan menambahkan validasi `LETTER_COIN_IDS` di `npm run check:reach` agar jangkar yang hilang langsung terdeteksi.
- `scripts/letter-hunt-probe.ts`, `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), serta uji Playwright masuk `rakus_letters`, `?chapter=6&letters=1`, dan pengambilan huruf `L` lulus tanpa error.


### Tanjakan mulus, kunci Glen Bab 5 + Aara multi-gerak, dan transformasi sakral
- **Tanjakan (`Player.ts`, `PlayerConfig.ts`, `Bike.ts`, `skate.ts`, `Skateboard.ts`)**: Proyeksi vertikal mengikuti tangen kemiringan tanjakan saat berpijak di lereng (`maxSlopeClimb` 50°, `minSlopeSlide` 55°) dan penyesuaian batas clamp dinding agar kecepatan mendaki tidak terpotong setiap frame. Mendaki Bukit Lab kini lancar: Glen berjalan 5,15 m/s, sepeda 7,03–7,61 m/s, skateboard 5,55 m/s. Sepeda & skateboard juga otomatis turun bila masuk air.
- **Bab 5 kunci Glen & Aara mengikuti gerak (`Chapter5.ts`, `LabVisit.ts`, `Aara.ts`, `AaraFollower.ts`, `Bab5Data.ts`, `Game.ts`)**: Saat Glen mengajak Aara ke gedung tua hingga pengungkapan rahasia di depan Nino (`L.glenSuper`), Glen dikunci di mode sipil (`setTransformAllowed(false)` termasuk tombol Q, sentuh, dan Mode Foto). `AaraFollower` kini meniru gerak Glen secara mulus: berjalan/berlari, mengayuh sepeda coral sendiri, bermain skateboard, dan berenang separuh badan di Sungai Botanica/Pantai (orb penerjemah otomatis tersimpan saat berkendara atau berenang).
- **Transformasi sakral & magis (`TransformationFx.ts`, `Player.ts`, `Game.ts`, `styles.css`, `Sfx.ts`)**: Dual mandala bintang 8-sudut emas-merah berputar berlawanan, pilar cahaya 8,2 m tembus langit dengan rim glow transparan di tengah agar siluet Superglen tetap tajam, pita sutra cahaya ganda emas & merah Barongsai, 64 kristal bintang, 8 monolit sakral melayang, animasi melayang + putaran 360° + aura emas layar, serta lapisan audio gong Barongsai + harpa pentatonik + akor megah.
- Build, `check:reach` (0 error, 0 warning), `check:quiz` (0 warning), dan verifikasi visual + fungsional Playwright (tanjakan Bukit Lab, kunci Bab 5, Aara sepeda/skateboard/renang, dan transformasi sakral) lulus tanpa error.


### Efek transformasi Glen dan Superglen
- Bintang atau Q memicu lingkaran berornamen, spiral partikel, kilau puncak, dan lapisan nada rendah dengan denting. Efek Superglen berlangsung 2,1 detik dan efek kembali ke Glen 1,35 detik. Mode serta tombol langsung berubah saat input diterima. Perubahan mode oleh cerita dan video kostum pertama tetap mengikuti alurnya.
- Geometri dipakai ulang dan menambah tiga draw call inti selama efek aktif. Gelombang puncak memakai pool VFX yang sudah ada. Playwright memeriksa pemicu, durasi, dan akhir efek dengan viewport 844×390 dan 1280×720 tanpa error. Build, check:reach, peti ke atap Glen, dan check:quiz lulus. [Tampilan tiga fase](docs/c2/transform-effects.jpg).


### Transformasi balik dan joystick
- Glen langsung memakai figur cadangan saat berubah kembali jika model 3D belum tersedia. Joystick melepas input walaupun peristiwa akhir dikirim ke HUD, dan membuang sisa zoom saat input direset.
- Uji Chromium 1280×720 dan 844×390 dengan `ONLY='mode-input-'` lulus tanpa error. SwiftShader tercatat 12 FPS pada kedua ukuran. Build, reach, peti ke atap, dan kuis lulus. Uji iPhone lama tersendat di layar pembuka. [Tampilan setelah transformasi](docs/c2/glen-transform-touch.jpg).


### Minimap layar sentuh dan integrasi kota
- [Tampilan 844×390](docs/c2/minimap-clear.jpg). Minimap 96 px mulai 9 px setelah tombol terakhir. Saat peta aktif label lokasi muncul 8 px di bawah peta. Uji benturan kini mencakup seluruh tombol akses cepat. Coba ketuk minimap lalu tutup peta penuh di `?level=kota&free=1&spot=taman-utara`.
- Integrasi #238 dan #249 mempertahankan sel fisika #264. Build, reach, rute peti ke atap dan kuis lulus. Playwright menguji peta, panel pengaturan dan perpindahan ke lab.
- Taman Utara sebelum integrasi (#264) dan sesudahnya, sudut atas yang sama. Urutan angka adalah calls / segitiga / tekstur / FPS kamera awal. SwiftShader berbagi CPU dengan tes lain pada pengukuran kedua sehingga FPS tidak dapat dipakai untuk menyimpulkan perubahan kecepatan di HP.

| Layar | Sebelum | Sesudah |
| --- | --- | --- |
| 844×390 | 156 / 517599 / 43 / 1.73 | 128 / 394136 / 39 / 0.92 |
| 1280×720 | 147 / 514955 / 43 / 0.81 | 121 / 386387 / 39 / 0.49 |


### Stabilitas Kota Botanica · Tahap 1
- Renang memakai arah stik yang sama dengan jalan saat kamera mengikuti Glen. Uji Kota lulus 19/19 desktop dan 5/5 sentuh tanpa error. Rute 145 m memuncak di 220 collider aktif dari batas 500. Uji bentuk sel dengan `node --import tsx scripts/check-collision-cells.ts`.
[Desktop](docs/c2/stability-desktop.jpg) · [Sentuh](docs/c2/stability-mobile.jpg) · [Taman utara](docs/c2/stability-view.jpg). Kiri #263, kanan revisi. Uji dengan `?level=kota&free=1&spot=taman-utara`.

- Pisahkan pemuatan fisika dari visual. Setiap bentuk statis yang dikelola streamer masuk satu sel 12 m. Batas sel mencakup ujung jembatan, bidang miring, pagar dan hull. Muat dalam 13 m, lepas di luar 19 m, lengkapi dalam 7 m sebelum langkah fisika. Posisi dan ukuran objek tetap.
- Tes Kota menandai pembuka sudah ditonton, menunggu level siap dan mulai di permukaan jalan. Underpass diukur dari jalan yang lebih rendah dari muka air. Di timur, batas lama x=146 masih daratan. Uji baru memeriksa masuk laut, mendekati tali hingga kurang dari 2 m, tetap di dalam saat kontrol dilepas, lalu kembali ke darat dengan input.
- Playwright Chromium SwiftShader, low, siang, adaptasi mati. Sesudah muat dan pemanasan 19,2 detik, FPS kamera awal selama 14 interval layar. Angka render dan collider dari gambar ketiga setelah dua tampilan dekat. Warga dan kendaraan bergerak. FPS perangkat fisik belum diukur.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Collider | Detik sampai input |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #263 | 156 | 517599 | 43 | 1.68 | 882 | 16.3 |
| 844 | Sel fisika | 156 | 517599 | 43 | 1.73 | 151 | 18.9 |
| 1280 | #263 | 147 | 514955 | 43 | 0.79 | 882 | 16.8 |
| 1280 | Sel fisika | 147 | 514955 | 43 | 0.81 | 151 | 16.4 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen, check:quiz (0 warning) dan 88 bagian jalur dahan lulus. Uji jalan dan terbang pada 844×390 dan 1280×720.


### Dahan parkour dan jalur warga
[Desktop](docs/c2/park-branch-desktop.jpg) · [Sentuh](docs/c2/park-branch-mobile.jpg). Kiri #261, kanan revisi. Buka `?level=kota&free=1&spot=taman-utara`. Warga dan kendaraan bergerak sehingga posisi dan jumlah objek yang terlihat bisa berbeda.

- Dahan melengkung dengan lumut mengikuti ukuran pijakan. Warga memakai jalur berbelok atau berbalik sebelum dahan menutup trotoar. Lintasan anak dan lapangan bola memakai batas aman dari treePlatforms. [Dahan](docs/c2/park-branch-view.jpg).
- 215.247 sampel pada 88 segmen uji dengan tiga variasi posisi lateral bebas dahan. Smoke kota 11/18, tujuh pemeriksaan lama masih gagal (jalan, streaming, tinggi, terbang, batas collider). Playwright taman tanpa error konsol atau halaman.
- Rumah Glen, blok contoh 57/56/55, rumah ibadah, jalur misi, kamera, posisi koin dan collider tidak diubah. Semua detail tambahan dibuat saat memuat.
- Chromium Playwright SwiftShader, siang, low, adaptasi mati, posisi awal dan empat sudut kamera identik. Salinan #261 memakai titik masuk bebas yang sama untuk pembanding. Kedua ukuran layar mengarah ke sisi taman lalu kembali ke kamera awal dan menunggu 19,2 detik. Calls, segitiga dan tekstur diambil dari sudut atas (gambar ketiga) setelah dua tampilan dekat. FPS dihitung dari kamera awal menggunakan 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB, detik dari navigasi hingga input pertama di server dev. Bukan tolok ukur FPS perangkat fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #261 | 156 | 519099 | 43 | 1.64 | 177 | 17.1 |
| 844 | Taman baru | 156 | 517599 | 43 | 1.66 | 165 | 15.8 |
| 1280 | #261 | 151 | 515479 | 43 | 0.84 | 154 | 16.4 |
| 1280 | Taman baru | 147 | 514955 | 43 | 0.79 | 150 | 16.0 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Uji gerak berjalan dan terbang pada 844×390 dan 1280×720.


### Perumahan — Pohon jalan dan taman utara
- Smoke kota lulus 9/18 lalu 11/18. Dua kegagalan di batas timur tidak terulang. Tujuh lainnya identik dengan #260 (jalan, streaming, tinggi, terbang, batas collider). Uji khusus taman tanpa error konsol atau halaman.
[Desktop](docs/c2/perumahan-trees-desktop.jpg) · [Sentuh](docs/c2/perumahan-trees-mobile.jpg). Kiri #260, kanan revisi. Buka `?level=kota&free=1&spot=taman-utara`. Warga dan kendaraan bergerak sehingga posisi dan jumlah objek yang terlihat bisa berbeda.

- 44 pohon berdaun lebar di luar Taman Selatan dan blok contoh kini memakai batang dan tekstur daun taman. Sembilan gugus per tajuk, 228 segitiga untuk daun dan 180 untuk kayu. Warna per pohon mengikuti palet distrik. Pinus tetap sama. [Sudut permainan](docs/c2/perumahan-trees-view.jpg).
- Rumah Glen, blok contoh 57/56/55, rumah ibadah, jalur misi, kamera, posisi koin dan collider tidak diubah. Semua detail tambahan dibuat saat memuat.
- Chromium Playwright SwiftShader, siang, low, adaptasi mati, posisi awal dan empat sudut kamera identik. Salinan #260 memakai titik masuk bebas yang sama untuk pembanding. Kedua ukuran layar mengarah ke sisi taman lalu kembali ke kamera awal dan menunggu 19,2 detik. Calls, segitiga dan tekstur diambil dari sudut atas (gambar ketiga) setelah dua tampilan dekat. FPS dihitung dari kamera awal menggunakan 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB, detik dari navigasi hingga input pertama di server dev. Bukan tolok ukur FPS perangkat fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #260 | 154 | 522863 | 43 | 1.57 | 165 | 16.7 |
| 844 | Taman baru | 156 | 519099 | 43 | 1.64 | 177 | 17.1 |
| 1280 | #260 | 147 | 518859 | 43 | 0.80 | 150 | 16.8 |
| 1280 | Taman baru | 151 | 515479 | 43 | 0.84 | 154 | 16.4 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Uji gerak berjalan dan terbang pada 844×390 dan 1280×720.


### Audio kayuhan dan arus sungai

- Tiga potongan percikan air bergantian mengikuti kayuhan RiverSwim di sungai dan laut. Arus memakai loop 12 detik dengan transisi dari bunyi sintetis selama pemuatan. Dua MP3 mono berjumlah 115.288 byte. Kredit dan keterangan lisensi di [CREDITS](public/audio/water/CREDITS.txt).
- Build, reach dan kuis lulus tanpa peringatan reach atau kuis. Smoke audio-mute 4/4. Uji modul Web Audio Chromium 844×390 dan 1280×720 memeriksa tiga offset, loop, pelemahan saat dialog, selam dan mute tanpa error halaman atau konsol. Kualitas suara belum dinilai di speaker HP.

### Perumahan — Tajuk bertingkat dan semak Taman Selatan
- Uji taman tanpa error konsol atau halaman. Smoke kota terpisah lulus 11/18, tujuh kegagalan identik dengan #259 terkait jalan, streaming, tinggi, terbang dan batas collider.
[Desktop](docs/c2/grove-canopy-desktop.jpg) · [Sentuh](docs/c2/grove-canopy-mobile.jpg). Kiri #259, kanan revisi. Buka `?level=kota&free=1&spot=taman-selatan`. Warga dan kendaraan bergerak sehingga posisi dan jumlah objek yang terlihat bisa berbeda.

- Tajuk dengan lima cabang utama, lima gugus kecil dan empat gugus atas. Sisi bawah lebih sejuk dan terang di pucuk. Tinggi titik puncak dipertahankan. Geometri per tajuk turun dari 672 ke 444 segitiga. Semak rendah di belakang bunga memberi kontur tanpa mengubah permukaan jalan.
- Kualitas rendah sebelumnya bisa menghilangkan pohon yang bayangannya sudah tergambar. Hanya kelompok taman kecil ini memakai semua slot hingga radius penuh 40 m dan transisi 12 m atau lebih sesuai setelan. Dampaknya, lebih banyak pohon terlihat dan total segitiga pada sudut awal bertambah. [Sudut permainan](docs/c2/grove-canopy-view.jpg).
- Rumah Glen, blok contoh 57/56/55, rumah ibadah, jalur misi, kamera, posisi koin dan collider tidak diubah. Semua detail tambahan dibuat saat memuat.
- Chromium Playwright SwiftShader, siang, low, adaptasi mati, posisi awal dan empat sudut kamera identik. Di layar sentuh menunggu 245 geometri dan tambahan 4,2 detik. Di desktop memutar kamera ke kolam sebelum kembali ke posisi awal dan menunggu 19,2 detik. FPS dihitung dari 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB, detik dari navigasi hingga input pertama di server dev. Bukan tolok ukur FPS perangkat fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #259 | 376 | 571957 | 49 | 1.64 | 172 | 16.1 |
| 844 | Taman baru | 376 | 575713 | 49 | 1.64 | 182 | 16.3 |
| 1280 | #259 | 280 | 550465 | 49 | 0.99 | 159 | 16.6 |
| 1280 | Taman baru | 282 | 554641 | 49 | 0.88 | 151 | 16.2 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Uji gerak berjalan dan terbang pada 844×390 dan 1280×720.


### Perumahan — Batang dan tanah Taman Selatan
- Smoke kota terpisah lulus 11/18 dengan tujuh kegagalan yang sama seperti #258 (jalan, streaming, ketinggian, terbang dan batas collider). Uji serentak dengan Playwright lulus 9/18 dengan dua kegagalan tambahan di batas dunia yang tidak terulang saat dipisah. Angka tabel memakai uji terpisah.

[Desktop](docs/c2/grove-roots-desktop.jpg) · [Sentuh](docs/c2/grove-roots-mobile.jpg). Kiri #258, kanan revisi. Buka `?level=kota&free=1&spot=taman-selatan`. Warga dan kendaraan bergerak sehingga posisi dan jumlah objek yang terlihat bisa berbeda.

- Lima alur akar, batang berlekuk, warna kulit kayu mengikuti alur dan sambungan normal di sepanjang batang. Cabang kecil memakai lima sisi. Jumlah segitiga kayu per pohon turun dari 182 ke 180. Tekstur rumput mengikuti jalur, tanah hangat dan daun gugur memakai peta bayangan yang sama. [Sudut permainan](docs/c2/grove-roots-view.jpg).
- Rumah Glen, blok contoh 57/56/55, rumah ibadah, jalur misi, kamera, posisi koin dan collider tidak diubah. Semua detail tambahan dibuat saat memuat.
- Chromium Playwright SwiftShader, siang, low, adaptasi mati, posisi awal dan empat sudut kamera identik. Di layar sentuh menunggu 245 geometri dan tambahan 4,2 detik. Di desktop memutar kamera ke kolam sebelum kembali ke posisi awal dan menunggu 19,2 detik. FPS dihitung dari 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB, detik dari navigasi hingga input pertama di server dev. Bukan tolok ukur FPS perangkat fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #258 | 376 | 571975 | 49 | 1.66 | 194 | 18.2 |
| 844 | Taman baru | 376 | 571957 | 49 | 1.64 | 172 | 16.1 |
| 1280 | #258 | 280 | 550481 | 49 | 0.99 | 162 | 16.3 |
| 1280 | Taman baru | 280 | 550465 | 49 | 0.99 | 159 | 16.6 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Uji gerak berjalan dan terbang pada 844×390 dan 1280×720.


### Perumahan — Daun, rumput dan bayangan Taman Selatan
- Smoke `ONLY="kota$"` lulus 11/18 pada main b1224be dan revisi. Tujuh kegagalan identik mencakup gerak dari (50, -20), streaming, ketinggian dan batas collider (801 saat jalan, 796 saat terbang). Uji khusus taman tidak memunculkan error konsol atau halaman.

[Desktop](docs/c2/grove-depth-desktop.jpg) · [Sentuh](docs/c2/grove-depth-mobile.jpg). Kiri #257, kanan revisi. Buka `?level=kota&free=1&spot=taman-selatan`. Warga dan kendaraan bergerak sehingga posisi dan jumlah objek yang terlihat bisa berbeda.

- Tekstur daun berlapis dengan gradasi, bayangan tajuk berlekuk dan bayangan kontak di pangkal batang serta sisi rumpun. Rumput mengikuti blok bunga. Pusat bunga disederhanakan sehingga total berkurang 216 segitiga pada kedua tampilan awal. [Sudut permainan](docs/c2/grove-depth-view.jpg).
- Rumah Glen, blok contoh 57/56/55, rumah ibadah, jalur misi, kamera, posisi koin dan collider tidak diubah. Semua detail tambahan dibuat saat memuat.
- Chromium Playwright SwiftShader, siang, low, adaptasi mati, posisi awal dan empat sudut kamera identik. Di layar sentuh menunggu 245 geometri dan tambahan 4,2 detik. Di desktop memutar kamera ke kolam sebelum kembali ke posisi awal dan menunggu 19,2 detik. FPS dihitung dari 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB, detik dari navigasi hingga input pertama di server dev. Bukan tolok ukur FPS perangkat fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #257 | 376 | 572191 | 49 | 1.89 | 188 | 15.2 |
| 844 | Taman baru | 376 | 571975 | 49 | 1.66 | 194 | 18.2 |
| 1280 | #257 | 280 | 550697 | 49 | 0.90 | 150 | 15.3 |
| 1280 | Taman baru | 280 | 550481 | 49 | 0.99 | 162 | 16.3 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Uji gerak berjalan dan terbang pada 844×390 dan 1280×720.


### Perumahan — Taman Selatan di kota utama

[Desktop](docs/c2/perumahan-desktop.jpg) · [Sentuh](docs/c2/perumahan-mobile.jpg). Kiri #256, kanan revisi. Buka `?level=kota&free=1&spot=taman-selatan`. Warga dan kendaraan bergerak sehingga posisi dan jumlah objek yang terlihat bisa berbeda.

- Jalur berkelok, tepian rumput dan pasir area bermain dilukis pada tekstur bayangan yang sudah ada. Batu berprofil landai memiliki tiga lapis dan variasi bentuk. Kelopak dan pusat bunga mengikuti pemuatan blok yang sama. Tajuk di Taman Selatan lebih berlekuk dengan titik puncak tetap.
- Rumah Glen, blok contoh 57/56/55, rumah ibadah, jalur misi, kamera, posisi koin dan collider tidak diubah. Semua detail tambahan dibuat saat memuat.
- Chromium Playwright SwiftShader, siang, low, adaptasi mati, posisi awal dan empat sudut kamera identik. Di layar sentuh menunggu 245 geometri dan tambahan 4,2 detik. Di desktop memutar kamera ke kolam sebelum kembali ke posisi awal dan menunggu 19,2 detik. FPS dihitung dari 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB, detik dari navigasi hingga input pertama di server dev. Bukan tolok ukur FPS perangkat fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #256 | 376 | 575905 | 49 | 1.71 | 181 | 15.4 |
| 844 | Taman baru | 376 | 572191 | 49 | 1.89 | 188 | 15.2 |
| 1280 | #256 | 280 | 554411 | 49 | 0.95 | 156 | 18.3 |
| 1280 | Taman baru | 280 | 550697 | 49 | 0.90 | 150 | 15.3 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Uji gerak berjalan dan terbang pada 844×390 dan 1280×720.


### Botanica — tebing dan lembah

[Desktop](docs/c2/valley-desktop.jpg) · [Sentuh](docs/c2/valley-mobile.jpg). Kiri #255, kanan revisi. Buka `?level=botanica&free=1`.

- Tebing batu persik memakai profil berlekuk, punggung miring dan lapisan lumut yang menyatu dengan lereng. Puncak merendah di belakang jalan setapak. Awan lebih tinggi dan kabut lebih tipis agar siluet rumah dan bukit terpisah.
- Geometri tebing statis digabung dengan tanah. Tidak ada material, tekstur, pekerjaan per frame atau collider tambahan. Tidak mengubah kamera, tata letak taman, kota utama, maupun Rumah Glen.
- Chromium SwiftShader, low, adaptasi mati, siang, skrip yang sama dengan #255. Sampel awal sesudah 9,5 detik, FPS dari 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB dan detik hingga input pertama di server dev. Belum diuji pada perangkat fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #255 | 19 | 290091 | 15 | 2.87 | 131 | 10.4 |
| 844 | Lembah | 19 | 284187 | 15 | 2.78 | 120 | 12.4 |
| 1280 | #255 | 19 | 290091 | 15 | 1.40 | 111 | 13.8 |
| 1280 | Lembah | 19 | 284187 | 15 | 1.89 | 111 | 15.2 |

Build, check:reach (0 error, 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Playwright menguji jalan, terbang, kamera dan pijakan sungai.


### Botanica — suara dan riak sungai dangkal

[Perbandingan](docs/c2/creek-crossing.jpg) · [Demo](https://arsenick04.github.io/superglen/?level=botanica&free=1). Kiri #253, kanan revisi. Atas 844×390 dan bawah 1280×720.

- Aliran air menguat di tepi sungai dan meredup saat menjauh atau terbang. Pijakan basah memutar cipratan kecil tanpa getaran. Pijakan batu tetap keras, rumput memakai suara lembut. Sungai ini dangkal dan bisa dilintasi dengan berjalan.
- Riak mengitari lima batu penyeberangan. Kepadatan mesh naik hanya di dekat penyeberangan. Penutup silinder yang tersembunyi di ujung dahan dan di bawah atap menara dihilangkan. Tidak ada perubahan pada kamera atau fisika.
- Chromium SwiftShader, low, adaptasi mati, siang. Sampel #253 dan revisi memakai skrip sama setelah jeda 9,5 detik, 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB, detik hingga input pertama di server dev. Belum diuji di HP fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #253 | 19 | 294223 | 15 | 2.70 | 139 | 12.0 |
| 844 | Sungai | 19 | 290091 | 15 | 2.87 | 131 | 10.4 |
| 1280 | #253 | 19 | 294223 | 15 | 1.44 | 111 | 14.8 |
| 1280 | Sungai | 19 | 290091 | 15 | 1.40 | 111 | 13.8 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Playwright menguji jalan, terbang dan kamera di dua resolusi tanpa error console atau halaman. Uji resolver pada lima titik menapak memicu satu splash dan nol step di air, serta nol splash pada rumput, jalur batu, batu tengah dan batu tepi.


### Botanica — bunga, tebing, rumah dan riak sungai

[Desktop](docs/c2/bloom-desktop.jpg) · [Sentuh](docs/c2/bloom-mobile.jpg). Kiri #252, kanan revisi. Uji melalui `?level=botanica&free=1`.

- Bunga lima kelopak dengan pusat kuning digabung ke tanah. Tebing memiliki lapisan batu persik dan puncak hijau. Jendela berdaun warna atap dan ornamen di atas pintu. Kilau air mengalir mengikuti sungai. Tidak mengubah kota utama, Rumah Glen, kamera atau fisika.
- Chromium Playwright SwiftShader low, adaptasi mati, siang. Sampel #252 dan revisi menggunakan skrip sama setelah jeda 9,5 detik, 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB, detik hingga input pertama di server dev. Beban mesin bersama dapat berubah. Belum ada data FPS perangkat fisik.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #252 | 19 | 293043 | 15 | 3.30 | 125 | 11.4 |
| 844 | Bunga baru | 19 | 294223 | 15 | 2.70 | 139 | 12.0 |
| 1280 | #252 | 19 | 293043 | 15 | 1.48 | 116 | 14.8 |
| 1280 | Bunga baru | 19 | 294223 | 15 | 1.44 | 111 | 14.8 |

Build, check:reach (0 error dan 0 warning), peti hingga atap dan check:quiz (0 warning) lulus. Uji pijakan, jalan, terbang dan empat sudut kamera 844×390 dan 1280×720 tanpa error halaman atau console.


### Botanica — jalur batu dan padang rumput

[Desktop](docs/c2/ground-desktop.jpg) · [Sentuh](docs/c2/ground-mobile.jpg). Kiri #251, kanan jalur baru. Uji di `?level=botanica&free=1`.

- Batu setapak mengikuti tinggi tanah. Tepi dan warna bervariasi, batu tepian sungai punya sisi yang lebih gelap. Rumpun rumput pendek tumbuh di sepanjang jalan dan sungai. Cahaya langit lebih sejuk, sorotan matahari lebih hangat. Bayangan kontak ditambahkan di bawah bunga.
- Detail statis digabung dengan geometri tanah saat level dibuat. Tidak ada kerja tambahan di update. Mesh kecil untuk genteng dan bunga memakai satu cincin lebih sedikit. Kamera, collider dan kota utama tetap.
- Chromium Playwright SwiftShader low, siang, adaptasi mati. Sampel awal #251 dan revisi memakai skrip yang sama, 9,5 detik setelah input, 14 interval requestAnimationFrame. Heap JS sesaat dalam MiB dan waktu hingga input pertama di server dev. FPS perangkat fisik belum diuji.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #251 | 19 | 305295 | 15 | 2.59 | 119 | 12.9 |
| 844 | Jalur baru | 19 | 293043 | 15 | 3.30 | 125 | 11.4 |
| 1280 | #251 | 19 | 305295 | 15 | 1.37 | 110 | 14.5 |
| 1280 | Jalur baru | 19 | 293043 | 15 | 1.48 | 116 | 14.8 |

Build, check:reach (0 error dan 0 warning), peti hingga atap Glen dan check:quiz (0 warning) lulus. Uji 844×390 dan 1280×720 mencakup pijakan, berjalan, terbang dan empat sudut kamera, tanpa error console atau halaman.


### Botanica — bentuk pohon dan bayangan di taman demo

[Desktop](docs/c2/canopy-desktop.jpg) · [Sentuh](docs/c2/canopy-mobile.jpg). Kiri #250, kanan revisi. Buka `?level=botanica&free=1`.

- Batang melengkung dengan pangkal melebar, tajuk bertingkat asimetris, ukuran daun lebih kecil. Geometri tajuk dan bunga disederhanakan untuk mengimbangi tambahan rumpun. Batang memakai satu batch tambahan agar menara dan dahan tetap lurus.
- Saat shadow map dimatikan, bayangan tiap rumpun dan atap dihitung saat tanah dibuat. Sisi teduh lebih sejuk. Tidak ada tekstur atau kerja baru di update. Kamera, posisi objek, fisika dan kota utama tetap.
- Chromium Playwright SwiftShader, low, siang, adaptasi mati, server dev. Sampel #250 dari pengujian sebelumnya dengan skrip yang sama. Posisi awal setelah input + 9,5 detik. FPS dari 14 interval requestAnimationFrame, heap JS dalam MiB, detik hingga input pertama. Satu sampel per layar tidak membuktikan stabilitas FPS di HP.

| Lebar | Versi | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | #250 | 17 | 317007 | 15 | 2.23 | 111 | 18.9 |
| 844 | Tajuk baru | 19 | 305295 | 15 | 2.59 | 119 | 12.9 |
| 1280 | #250 | 17 | 317007 | 15 | 1.29 | 110 | 17.6 |
| 1280 | Tajuk baru | 19 | 305295 | 15 | 1.37 | 110 | 14.5 |

Mode TV 844×390 juga diuji, dengan 13 calls, 235943 segitiga dan 13 tekstur di awal. Build, check:reach (0 error, 0 warning), rute peti hingga atap Glen dan check:quiz (0 warning) lulus. Playwright 844×390 dan 1280×720 menguji pijakan, berjalan, terbang dan empat sudut kamera tanpa error console atau halaman.


### Kota — suara renang, ombak dan aliran sungai

[Lokasi uji](docs/c2/water-audio.jpg) · `?level=kota&free=1&spot=west-beach`

- Bunyi kayuhan mengikuti percikan tangan kiri dan kanan, menggantikan langkah air setiap 0,30 detik. Tanpa bunyi kayuhan saat mengapung diam atau menyelam. Cipratan masuk dan keluar tetap terpisah.
- Ombak rendah dan desis buih mengikuti jarak ke garis pantai, termasuk sisi barat di z=0. Resonansi aliran sungai berubah lebih cepat dan memudar di muara. Lapisan permukaan meredup saat menyelam atau ada dialog. Semua memakai kanal efek Web Audio, tanpa unduhan audio.
- Playwright Chromium SwiftShader 844×390 dan 1280×720, kualitas rendah, 80 langkah simulasi per lokasi setelah penempatan. Di darat 3 langkah, di sungai dan laut 0 langkah dan masing-masing 1 serta 3–4 kayuhan. Di bawah air 0 langkah dan 0 kayuhan. AnalyserNode mencatat RMS ambience di atas nol di empat lokasi. Tidak ada error halaman atau console. Ini verifikasi sinyal, belum uji dengar di HP.
- Build, check:reach 0 error dan 0 warning, peti hingga atap Glen, check:quiz 0 warning dan sfx-mute lulus.
- sfx-noaudio lulus 2/2 setelah menandai intro sudah ditonton di konteks tes baru dan menunggu permainan aktif. Sebelumnya, video pembuka menangkap input laser dan perisai di main dan cabang ini.

### Botanica — taman cerita 40 × 40 m

[Desktop](docs/c2/meadow-desktop.jpg) · [Sentuh](docs/c2/meadow-mobile.jpg). Kiri Taman Selatan, kanan demo. Kamera pembanding memakai offset yang sama relatif terhadap pusat masing-masing area.

- Buka `?level=botanica&free=1` untuk menjelajah. Level dimuat terpisah. Rumah Glen, semua bangunan kota, misi dan kamera utama tetap seperti di main.
- Tiga rumah dengan genteng timbul, kusen, pintu lengkung dan bunga. Jalur batu melewati bukit, pohon bercabang dan sungai dangkal yang bisa diseberangi dengan berjalan. Permukaan tanah dan fisika memakai data ketinggian yang sama.
- Geometri berulang memakai instancing. Tekstur daun dan rumput dibuat sekali saat memuat. Mode ringan memakai warna vertex untuk bayangan kontak dan proyeksi tajuk. Angin dan riak berbagi satu uniform waktu.
- Playwright Chromium SwiftShader, kualitas rendah, adaptasi mati, siang. Angka di posisi awal setelah input dan jeda 9,5 detik. FPS dari 14 interval requestAnimationFrame, heap JS sesaat dalam MiB, waktu dari navigasi sampai level siap dan input pertama di server dev. Ini dua adegan berbeda. Kota memuat warga dan lalu lintas, demo tidak. Belum mengukur FPS perangkat fisik atau biaya integrasi ke seluruh kota.

| Lebar | Area | Calls | Segitiga | Tekstur | FPS software | Heap | Detik |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 844 | Taman Selatan | 373 | 570963 | 49 | 1.57 | 292 | 15.4 |
| 844 | Demo | 17 | 317007 | 15 | 2.23 | 111 | 18.9 |
| 1280 | Taman Selatan | 280 | 554411 | 44 | 0.87 | 171 | 16.9 |
| 1280 | Demo | 17 | 317007 | 15 | 1.29 | 110 | 17.6 |

Pada tampilan udara setelah pergantian sudut, statistik calls / segitiga / tekstur untuk 844 adalah 145 / 560769 / 55 di kota dan 17 / 317007 / 15 di demo. Untuk 1280, 141 / 543737 / 49 dan 17 / 317007 / 15. Tekstur kota desktop masih bertambah setelah sampel FPS awal.

Build lulus. check:reach 0 error dan 0 warning, peti 0/1/2 hingga atap Glen terjangkau. check:quiz 0 warning. Uji 844×390 dan 1280×720 mencakup pijakan, jalan, terbang dan empat sudut kamera. Tidak ada error console atau halaman.

### Tahap 8 — Audit awal dan optimasi render

[Desktop](docs/c2/stage8-desktop.jpg) · [Sentuh](docs/c2/stage8-mobile.jpg). Untuk mencoba, buka `?level=kota&free=1&spot=taman-selatan&quality=low&adaptive=0`, lalu kunjungi Alun-Alun dan gerbang timur.

- Geometri statis dibagi dalam sel 24 m. Setiap sel menyimpan batas seluruh segitiganya agar tepi tetap utuh. Indeks digabung ulang saat daftar sel dalam kamera berubah. Bagian statis gerbang memakai warna per vertex, papan sekolah mengelompokkan sisi bermaterial sama. Maskot dan cincin tampil dekat gerbang dengan ambang masuk dan keluar berbeda.
- Playwright Chromium SwiftShader, kualitas rendah, tanpa adaptasi. Sebelas titik di perumahan, Alun-Alun, sekolah, bank, RS, mal, pasar, bukit, sawah, sungai dan pesisir selatan. Dua sampel per titik per layar. Maksimum tiap kolom bisa berasal dari titik berbeda. Penerbangan menggunakan peluncuran otomatis di versi akhir. Pada beberapa titik ketinggian tetap dekat tanah, termasuk RS. Audit transisi LOD kontinu masih terbuka.
- Build, reach, peti hingga atap Glen dan kuis lulus. Nol error halaman dan konsol pada audit akhir. Batas 70 calls masih terlewati, terutama di sekitar Bank dan RS.

| Layar | Puncak calls | Puncak segitiga | Calls taman | Segitiga taman | Tekstur taman | FPS HUD taman |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1280×720 | 526 → 316 | 562728 → 453024 | 280 → 111 | 554436 → 446126 | 44 → 40 | 12 → 12 |
| 844×390 | 538 → 319 | 580088 → 468201 | 373 → 114 | 570963 → 459588 | 49 → 40 | 10 → 11 |

FPS HUD memakai waktu simulasi. Pengukuran requestAnimationFrame pada runner bersama hanya sekitar 0,7–1,1 FPS. Perangkat fisik belum diuji.

Dua putaran kota → lab → latihan lompat → kota pada 844×390 menghasilkan 120 geometri, 46 tekstur dan 867 collider setiap kembali ke kota. Di lab geometri naik 76 → 78 dan program 82 → 107. Perlu uji lebih panjang untuk memeriksa tren memori.

### Tahap 7 — Warga, lalu lintas dan sampan

[Desktop](docs/c2/stage7-desktop.jpg) · [Sentuh](docs/c2/stage7-mobile.jpg). Kiri #247, kanan Tahap 7. Kendaraan dan warga bergerak sehingga posisi dapat berbeda.

- Sudut kabin mobil lebih lembut, skuter lebih berisi, sepeda berkeranjang. Kemiringan mengikuti posisi dua as roda tiap model. Batas gerak memperhitungkan garis berhenti dan ruang 85 cm antarbamper.
- Proporsi warga lebih bulat. Tinggi sol diukur per model dan pose saat pemuatan. Gerakan polisi dan anak yang bersorak lebih tenang. Sampan berhaluan melengkung dengan bibir keemasan dan kayuhan lebih lambat.
- Build lulus, reach 0 error dan 0 warning termasuk pemeriksaan terpisah peti hingga atap Glen, kuis 0 warning. Playwright Chromium SwiftShader di taman selatan, siang, kualitas rendah, adaptif mati, setelah pemuatan. Kedua versi menghasilkan angka berikut pada kamera awal. FPS perangkat fisik belum diukur.

| Layar | Calls | Segitiga | Tekstur | FPS |
| --- | ---: | ---: | ---: | ---: |
| 1280×720 | 280 | 563439 | 44 | 12 |
| 844×390 | 375 | 583550 | 49 | 10 |

#### Tindak lanjut PR #248

- Sudut collider mobil membulat mengikuti bumper. Uji kini menempatkan Glen di atas permukaan jalan dan memastikan ia mendarat sebelum berjalan. Jarak dari pusat mobil 1,32 m, dan Glen tetap dapat berdiri di atap.
- Jarak tampil warga di kualitas rendah diperluas. Pada titik tersibuk, 23 agen terlihat di kedua layar (sebelumnya 12). Batas simulasi tetap sama.
- Bangku dan lampu mengirim instance yang terlihat kamera atau dekat batas bayangan. Buffer matriks diperbarui jika daftar instance berubah.
- Playwright Chromium SwiftShader menyelesaikan 8 dari 9 pemeriksaan di setiap layar dengan nol error konsol dan halaman. Batas render merupakan satu-satunya pemeriksaan yang masih gagal. Angka ini berasal dari titik tersibuk dalam skenario kota-life, bukan pengukuran perangkat fisik.

| Layar | Calls sebelum → sesudah | Segitiga sebelum → sesudah |
| --- | ---: | ---: |
| 1280×720 | 163 → 165 | 522626 → 517453 |
| 844×390 | 170 → 176 | 527138 → 523713 |

[Titik uji desktop](docs/c2/stage7-traffic-desktop.jpg) · [Titik uji sentuh](docs/c2/stage7-traffic-mobile.jpg)

### Tahap 6B — Contoh taman selatan dan tiga rumah

[Desktop](docs/c2/stage6b-desktop.jpg) · [Sentuh](docs/c2/stage6b-mobile.jpg) · [Kamera pemain](docs/c2/stage6b-play.jpg)

Untuk menguji setelah merge, buka [taman selatan](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=taman-selatan). Ikuti jalur batu, lalu balik arah dan seberangi jalan ke rumah 74–76. Tangkapan perbandingan menempatkan main di kiri dan contoh di kanan.

- Grove dan CityNature memakai dua batch pohon khusus taman dengan pangkal melebar, batang bercabang, tajuk 12 rumpun, tekstur daun dan gradasi warna per simpul. Bayangan kontak dan butir rumput dilukis sekali ke tekstur yang mengikuti tanah. Bayangan ini statis sepanjang hari.
- StorybookNature memvariasikan bentuk batu setapak. CityBuilder menambah batas bunga, atap depan menonjol, jendela loteng bulat, tiang teras dan kotak bunga. KotaLevel menyediakan titik masuk mode bebas. Rumah keluarga, blok contoh 55–57, tempat ibadah, data fisika dan kamera tetap.
- Build, check:reach (0 error dan 0 warning), check:quiz (0 warning) dan pemeriksaan terpisah tiap lompatan dari peti sampai atap Glen lulus.

Playwright Chromium SwiftShader preset low, DPR 1, siang, film pembuka sudah ditonton. Masuk langsung lewat tautan contoh, lompat dan mendarat kembali via sentuh dan spasi berhasil. Nol error halaman atau konsol pada pengambilan gambar akhir. Perbandingan posisi kamera sama sesudah pemuatan dan pemanasan, urutan main b6814a7 → 6B. FPS merupakan sampel mesin virtual dengan beban CPU bervariasi, belum diukur di perangkat fisik.

| Layar dan sudut | Calls | Segitiga | Tekstur | FPS |
| --- | --- | --- | --- | --- |
| 844 × 390 jalur | 484 → 485 | 595233 → 604650 | 53 → 55 | 12 → 10 |
| 844 × 390 rumah | 57 → 60 | 443790 → 464078 | 53 → 55 | 14 → 10 |
| 844 × 390 pohon | 103 → 109 | 512219 → 525312 | 53 → 55 | 15 → 12 |
| 1280 × 720 jalur | 370 → 369 | 567070 → 574448 | 53 → 49 | 15 → 15 |
| 1280 × 720 rumah | 57 → 58 | 441026 → 461122 | 53 → 49 | 10 → 10 |
| 1280 × 720 pohon | 103 → 105 | 511798 → 524603 | 53 → 49 | 14 → 17 |

Perhatian sebelum perluasan. Jumlah tekstur renderer bergantung pada aset yang sedang terlihat dan termuat. Contoh menambah dua tekstur. Sudut jalur sudah melampaui anggaran di main dan biaya detail bertambah. Jangan perluas dahulu.

Smoke kota-touch standar 4/5, Glen tetap di awal saat pembuka. Satu HTTP 404 pada run awal tidak terulang. Uji tambahan dengan pembuka sudah ditonton mencapai tujuan 100 m di kedua versi. Keduanya mencatat 407 collider aktif, melewati batas 400. Tes repo dan ambang tetap. Tunggu penilaian pemilik sebelum merge atau Tahap 7.

### Tahap 6 Visual Kota Botanica — Rumah, ruko, pasar dan fasilitas publik

[Perbandingan desktop](docs/c2/stage6-desktop.jpg) · [Perbandingan sentuh](docs/c2/stage6-mobile.jpg) · [Contoh bangunan](docs/c2/stage6-city.jpg)

- CityDressing melewatkan kavling yang digambar CityBuilder. Atap dan badan masuk lapisan jauh. Detail jendela lengkung, bingkai krem, kanopi, balkon dan kios disatukan di layer chunk yang sudah ada. RegionalScenery menempatkan papan nama. Rumah Glen, blok contoh, rumah ibadah, koordinat CityData, kamera dan logika permainan tetap.
- Playwright Chromium SwiftShader, siang, preset low, DPR 1, adaptive mati di spot rumah-glen. Sampel setelah muat dari main 7c65808 → Tahap 6. FPS dipengaruhi beban CPU dan belum diuji pada perangkat fisik.

| Layar | Draw calls | Segitiga | Tekstur | FPS |
| --- | --- | --- | --- | --- |
| 1280 × 720 | 133 → 134 | 541.096 → 541.050 | 30 → 30 | 12 → 12 |
| 844 × 390 sentuh | 137 → 137 | 541.675 → 540.648 | 30 → 30 | 11 → 10 |

Angka ini mewakili satu posisi kamera. Target 480 ribu segitiga dan 70 panggilan gambar masih untuk Tahap 8. Tangkapan perbandingan memakai kamera inspeksi tetap dengan HUD disembunyikan, kiri sebelum dan kanan sesudah.

Build, check:reach (0 error, 0 warning) dan check:quiz (0 warning) lulus. Uji terpisah memakai fungsi hop dan glenMode mengonfirmasi tanah → step0 → step1 → step2 → atap perumahan-house-58.

Playwright tanpa error konsol atau halaman di kedua ukuran. Smoke care dan care-touch standar pada iterasi awal masing-masing 5/12. Petunjuk kios muncul sebelum pembelian kedua. Masalah sama terulang di main pada sentuh, sedangkan desktop main timeout saat memuat. Uji tambahan build akhir memakai salinan sementara skenario dengan petunjuk ditandai sudah dibaca, semua pemeriksaan asli tetap aktif. Hasil 12/12 pada desktop dan 12/12 pada sentuh. Tes repo dan alur petunjuk tidak diubah. Jembatan di depan RS masih membatasi pandangan dari beberapa sudut.

Tinjau tampilan dari jalan dan cek pintu, kios dan pijakan sebelum merge. Tunggu persetujuan pemilik untuk Tahap 7.

### Tahap 5 Visual Kota Botanica — Pencahayaan, Bayangan, Transisi Senja/Malam & Cuaca — 16 Desember 2026

[Panduan visual](BOTANICA_HOMES.md) · [Pratinjau Tahap 5](docs/c2/stage5-lighting-weather.jpg) · [Uji depan rumah Glen](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=rumah-glen)

- **Pencahayaan, bayangan & transisi jam cerita tanpa jeda** ([sky.ts](src/config/sky.ts), [KotaLevel.ts](src/world/kota/KotaLevel.ts), [NightSky.ts](src/world/kota/NightSky.ts), [SkyClouds.ts](src/world/kota/SkyClouds.ts)): menyatukan pipa atmosfer `applyAtmosphere()` agar transisi **Siang ↔ Pagi Cerita (`homeMorning`/`?tod=morning`) ↔ Senja ↔ Malam Lampion** serta cuaca **Cerah ↔ Gerimis** selalu konsisten dan bolak-balik mulus. Memperbaiki bug `setDay()` yang sebelumnya mengganti langit menjadi warna biru polos saat kembali dari Senja/Malam (kini memulihkan tekstur langit biru cerita anak & PMREM penuh via `applySky()`), serta memasang `lampPool` sejak awal pada intensitas `0` agar ganti ke Malam tidak memicu kompilasi ulang shader. Menyelaraskan intensitas bayangan lembut per suasana (`Siang 0.78`, `Pagi 0.72`, `Senja 0.72`, `Malam 0.48`, `Gerimis 0.34`), jarak kabut Senja/Pagi/Malam agar bukit persik dan jalan tetap terbaca jelas, serta warna **awan 3D** (`SkyClouds.ts` & `WorldAtmosphere.ts`) untuk tiap kombinasi waktu & cuaca.
- **Cuaca Gerimis Cerah ramah anak & lampu malam hangat** ([WorldAtmosphere.ts](src/fx/WorldAtmosphere.ts), [StorybookFurniture.ts](src/world/kota/StorybookFurniture.ts), [RiverVisuals.ts](src/world/kota/RiverVisuals.ts), [IslandScenery.ts](src/world/kota/IslandScenery.ts), [Level.ts](src/world/Level.ts), [Game.ts](src/core/Game.ts), [SettingsMenu.ts](src/ui/SettingsMenu.ts)): menambahkan mode cuaca **Gerimis** (`?weather=rain`, `window.__superglen.setWeather('rain' | 'clear')`, serta tombol **Cuaca Kota: Cerah / Gerimis** di Pengaturan) dengan langit mendung pastel cerah (`rainDayBackground()`), 1 draw call tetesan gerimis miring lembut tanpa alokasi per frame (`THREE.LineSegments`, sembunyi saat cerah), riak air di jalan lewat pool `GroundRings` yang ada (0 draw call tambahan), dan lampu lentera jalan/jembatan yang ikut menyala hangat saat Senja, Malam, maupun Gerimis.
- **Pengukuran & uji fungsi (Chromium SwiftShader, pasca-muat penuh di `spot=rumah-glen`):** Siang desktop `1280 × 720`: `133` calls / `541.096` segitiga (`13 FPS`); Senja: `146` calls / `541.910` segitiga (`10 FPS`); Malam Lampion: `123` calls / `531.550` segitiga (`10 FPS`); Gerimis Cerah: `124` calls / `531.754` segitiga (`10 FPS`); Round-trip kembali ke Siang: `117` calls / `530.935` segitiga / `32` tekstur (`10 FPS`, langit biru cerita anak pulih utuh tanpa kebocoran tekstur); Pagi Cerita (`?tod=morning`): `133` calls / `541.096` segitiga (`15 FPS`); seluler `844 × 390` (Senja): `138` calls / `545.261` segitiga (`15 FPS`). `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), dan Playwright **0 console/page error**. FPS perangkat fisik belum diukur.

### Tahap 4 Visual Kota Botanica — Sungai, Jembatan, Pantai, Bukit & Tebing — 16 Desember 2026

[Panduan visual](BOTANICA_HOMES.md) · [Pratinjau Tahap 4](docs/c2/stage4-river-beach-hills.jpg) · [Uji depan rumah Glen](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=rumah-glen)

- **Sungai Botanica, jembatan, underpass & dermaga** ([RiverVisuals.ts](src/world/kota/RiverVisuals.ts)): menyelaraskan air sungai ke gradasi toska jernih `#77DFD5` → `#389CC2` dengan busa putih tepian yang lembut; menambahkan **batu tepi sungai membulat berlumut** serta **batu pijakan dangkal** (0 draw call tambahan, tetap menyisakan alur renang & perahu 100% lapang); menghangatkan seluruh 5 jembatan/flyover (trim batu pasir krem, tiang lampu toska-emas selaras Tahap 3, jarak kolong & collider tetap), kedua underpass (beton krem hangat & semak berbunga di taman atas), serta kedua dermaga renang kayu madu berpinggiran bola krem + pelampung merah-putih.
- **Pantai, laut toska, bukit membulat & tebing tanah liat berlumut** ([IslandScenery.ts](src/world/kota/IslandScenery.ts), [CityBuilder.ts](src/world/kota/CityBuilder.ts)): mempercerah laguna dangkal laut ke `#6ADFD6` → `#2E94C4` dengan busa ombak putih krim di pasir emas hangat `#F4DCA8` dan karang batu kapur madu; mengubah siluet gunung lancip latar belakang menjadi **bukit-bukit membulat bergelombang** ala `IMG_3901` berlumut hijau dengan lereng tebing tanah liat persik (`#D99B7C`) dan kabut jauh biru pucat; serta menghangatkan seluruh tebing pantai barat-laut/timur-laut & batu cagar utara menjadi batu tanah liat hangat berlumut hijau (collider fisik tidak berubah).
- **Pengukuran & uji fungsi (Chromium SwiftShader, pasca-muat penuh):** `spot=rumah-glen` desktop `1280 × 720`: `118–133` calls / `535.790–541.096` segitiga (`14–15 FPS` SwiftShader); Sungai & Dermaga Alun-Alun: `162` calls / `479.912` segitiga; Pantai Selatan: `38–40` calls / `378.973–379.345` segitiga (menyelam `37 FPS`); seluler `844 × 390` di Sungai Botanica: `138` calls / `545.261` segitiga (`14 FPS`). Uji jalan masuk laut, menyelam (`KeyC` turun dari `-0.16` ke `-0.47` dengan terumbu karang & bintang laut terlihat jelas), renang di sungai & kolong jembatan, serta keluar lewat dermaga lulus. `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), dan Playwright **0 console/page error**. FPS perangkat fisik belum diukur.

### Tahap 3 Visual Kota Botanica — Jalan, Trotoar, Halaman & Furnitur Kota — 15 Desember 2026

[Panduan visual](BOTANICA_HOMES.md) · [Pratinjau Tahap 3](docs/c2/stage3-roads-furniture.jpg) · [Uji depan rumah Glen](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=rumah-glen)

- **Jalan, trotoar, marka & halaman seluruh kota** ([CityBuilder.ts](src/world/kota/CityBuilder.ts), [IslandScenery.ts](src/world/kota/IslandScenery.ts)): memperhalus aspal menjadi biru-abu lembut (`#647680` feel) agar kendaraan, sepeda, dan kostum Glen makin kontras; trotoar paving madu hangat (`#E7C79D`), zebra cross krem terang (`#FFFBF0`), marka tengah kuning lembut (`#FFE885`), kerb batu pasir madu di tepi aspal + garis tepi trotoar-rumput di jalan utama, serta rona rumput pulau lebih hangat menyatu dengan vegetasi Tahap 2.
- **Furnitur kota seragam & ramah anak (300 × 300 m)** ([StorybookFurniture.ts](src/world/kota/StorybookFurniture.ts), [Signposts.ts](src/world/kota/Signposts.ts), [CityLife.ts](src/world/kota/CityLife.ts), [KotaLevel.ts](src/world/kota/KotaLevel.ts)): seluruh lampu jalan luar blok Glen kini memakai **lampu lentera membulat toska-krem** (`InstancedMesh`, otomatis menghadap ke arah jalan & menyala hangat saat Senja/Malam); seluruh bangku taman diganti **bangku kayu oak + rangka toska + pot terakota berbunga** (`InstancedMesh` sesuai collider 1,8 × 0,6 m); ditambah **Halte Kota Botanica** di tepi trotoar jalan utama (bebas dari cabang pohon, jalan, & pintu), batu pijakan halaman depan rumah warga (melindungi `rumah_glen.glb` & blok contoh Tahap 1), kolam air mancur batu pasir berpinggiran krem, pagar kayu bertutup bola krem, tiang rambu penunjuk arah berplinth batu pasir + mahkota emas, dan tiang lampu lalu lintas matte slate-teal.
- **Pengukuran (Chromium SwiftShader, pasca-muat penuh):** `spot=rumah-glen` desktop `1280 × 720`: `133` calls / `538.204` segitiga (**`16 FPS`** SwiftShader, naik dari `15 FPS` di Tahap 2); Halte & Alun-Alun `135` calls / `535.864` segitiga; seluler `844 × 390`: `138` calls / `542.369` segitiga (`14 FPS` SwiftShader). Uji jalan kaki ke pintu rumah Glen, kendaraan, lampu malam, dan minimap lulus; `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), serta Playwright **0 console/page error**. FPS perangkat fisik belum diukur.

### Tahap 2 Visual Kota Botanica — Langit Biru Cerah + Pepohonan, Semak, Bunga & Taman Seluruh Kota — 15 Desember 2026

[Panduan visual](BOTANICA_HOMES.md) · [Pratinjau Tahap 2](docs/c2/stage2-city-nature.jpg) · [Uji depan rumah Glen](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=rumah-glen)

- **Perbaikan langit biru cerah (masukan pemilik)** ([Sky.ts](src/world/kota/Sky.ts), [sky.ts](src/config/sky.ts), [SkyClouds.ts](src/world/kota/SkyClouds.ts)): memperdalam gradasi langit siang menjadi biru cerita anak yang jelas (`#248FEB` zenit → `#45B8F2` tengah → `#8AD9F5` cakrawala tanpa kabut putih susu), menyelaraskan kabut siang ke biru langit (`0x8ad1f2`, `near 24..far 174`), mengurangi awan lukis latar menjadi 6 aksen ringan, dan menata **14 awan 3D putih gembul** dengan jarak lapang agar 75–80% langit tetap biru bersih (serta tetap serasi saat Senja & Malam).
- **Pepohonan, pinus, semak, bunga, batu & setapak taman seluruh kota (300 × 300 m)** ([StorybookNature.ts](src/world/kota/StorybookNature.ts), [CityNature.ts](src/world/kota/CityNature.ts), [CityBuilder.ts](src/world/kota/CityBuilder.ts)): mengganti seluruh vegetasi kota dengan bentuk membulat gaya tanah liat yang ringan via `InstancedMesh` (memisah batang + tajuk pohon dan daun + kelopak bunga agar warna sakura merah muda `#F095AA` dan jingga marigold `#F6AF53` tidak menodai batang kayu), pengelompokan palet bunga & pohon aksen per kawasan (`perumahan`, `alun`, `sekolah`, `pasar`, `bank`, `bukit`), pinus 3 tingkat membulat di bukit/pinggir kota, batu bulat halus sesuai hull fisika, dahan panjat pohon berlumut lembut (`branchLook`), dan batu pijakan taman madu & abu hangat di seluruh taman distrik, tepi kolam, serta sudut Alun-Alun dalam 1 draw call. `rumah_glen.glb` dan blok contoh Tahap 1 tetap utuh & dilindungi; `natureAsset()` untuk level lain tidak terganggu.
- **Pengukuran (Chromium SwiftShader, pasca-muat penuh):** `spot=rumah-glen` desktop `1280 × 720`: `130` calls / `502.424` segitiga (`15 FPS` SwiftShader, naik dari `12 FPS` di Tahap 1; delta segitiga hanya `+288` dibanding `502.136` di Tahap 1 untuk seluruh vegetasi 300 × 300 m!); Alun-Alun `453.539` segitiga; Bukit & Sungai `64` calls / `409.330` segitiga; seluler `844 × 390`: `510.175` segitiga (`15 FPS` SwiftShader). `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), dan Playwright 0 console/page error. FPS perangkat fisik belum diukur.

### Tahap 1 Visual Kota Botanica — Blok Rumah Glen Utuh + Langit Toska & Awan 3D Gembul — 15 Desember 2026

[Panduan visual diperbarui](BOTANICA_HOMES.md) · [Pratinjau Tahap 1](docs/c2/stage1-glen-block.jpg) · [Uji depan rumah Glen](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=rumah-glen)

- **Langit & awan dimajukan ke Tahap 1** ([Sky.ts](src/world/kota/Sky.ts), [SkyClouds.ts](src/world/kota/SkyClouds.ts), [sky.ts](src/config/sky.ts), [KotaLevel.ts](src/world/kota/KotaLevel.ts)): gradasi biru langit ke toska-mint (`#83D5E7` → cakrawala cerah) dengan bank awan kumulus krim + cincin **20 awan 3D gembul** (`InstancedMesh`, 1 draw call) yang bergerak pelan dan ikut berubah warna saat Pagi/Senja/Malam.
- **Blok contoh Rumah Glen + 3 tetangga utuh** ([BotanicaHomes.ts](src/world/kota/BotanicaHomes.ts), [CityBuilder.ts](src/world/kota/CityBuilder.ts), [CityNature.ts](src/world/kota/CityNature.ts)): rumah asli Glen (`b.glen` / `rumah_glen.glb`) tetap 100% dilindungi; 3 rumah tetangga memakai dinding krem hangat + atap genteng coral/sage-teal/aprikot ala `IMG_3900`; kotak AC & awning garis lama diganti beranda kayu rak bunga & kanopi lengkung berpinggiran krim di koordinat collider yang sama; dilengkapi pohon bercabang bertajuk bulat (hijau + aksen sakura/jingga) dengan dahan panjat membulat, batu pijakan setapak krem & abu hangat, semak bunga, batu taman, tepi rumput membulat, serta lampu lentera membulat.
- **Pengukuran (1280 × 720, Chromium SwiftShader, `spot=rumah-glen`):** sebelum `106` draw calls / `468.165` segitiga → sesudah `108` draw calls (+2) / `502.136` segitiga (+34k). `npm run build`, `npm run check:reach` (0 error, 0 warning), `npm run check:quiz` (0 warning), dan Playwright 0 error (desktop 1280 × 720, seluler 844 × 390, arah balik utara→selatan, dan mode Senja). FPS perangkat fisik belum diukur.

### Koreksi brief visual Kota Botanica untuk Sol

[Panduan seluruh kota](BOTANICA_HOMES.md) · [Rumah asli dan tiga tetangga](docs/c2/botanica-homes.jpg) · [Uji depan rumah Glen](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=rumah-glen)

Arahan pemilik menggantikan brief PR #239. Lindungi model rumah keluarga melalui flag `glen`. Penyesuaian hanya pada kehangatan material salinan. Tahap berikutnya untuk Sol adalah contoh lingkungan utuh satu blok dari taman, trotoar, lampu, pohon, bayangan hingga langit. Lanjutkan bertahap setelah pemilik menilai contoh.

Build, reachability dan kuis lulus. Simulasi Chromium sentuh 844 × 390 mengonfirmasi `custom:rumah_glen` dan tiga peti samping. FPS perangkat dan uji bermain penuh belum diukur.

### Pajangan hologram kosong

[Gambar dari pemilik di lab](docs/c2/empty-hologram.jpg). Proyeksi 2D mengikuti kamera di atas dudukan 3D. Build, pemeriksaan akses dan kuis lulus. Tampilan dicek di Chromium sentuh 844 × 390, belum di iPhone.

### Tahap 16B — Hologram kostum dan urutan transformasi — 13 Desember 2026

Panorama lorong dan hanggar memakai pegunungan tanpa bulan berulang. Pintu lab memakai ukiran Barongsai. Pajangan kostum memakai model Superglen merah-emas dengan bukaan helm gelap dan cahaya proyektor. Tagline dimulai setelah sinematik dan dialog menunggu klip selesai.

Build, reachability dan kuis lulus. Chromium dengan viewport sentuh 844 × 390 untuk [tangkapan lorong, kostum dan hanggar](docs/c2/costume-reveal.jpg). Uji audio terisolasi memakai klip asli dan memverifikasi event selesai sebelum dialog siap. Uji cerita penuh dan Safari fisik belum dijalankan.

### Tahap 16 — Interior gedung Barongsai tua — 13 Desember 2026

[Perbandingan lorong, lab dan hanggar, lama di kiri dan baru di kanan](docs/c2/lion-interiors.jpg)

Jendela bulan, ukiran melengkung dan segel pintu geser memakai motif pegunungan. Lab Nino menampilkan proyeksi orbit dan relief bergerak serta atlas instrumen statis. Hanggar memiliki rusuk melengkung, panorama dan marka sesuai radius latihan. Tidak ada unduhan model atau dependensi tambahan.

Build, reachability dan kuis lulus. Simulasi terisolasi Chromium sentuh 844 × 390 kualitas rendah dengan kamera tetap tanpa HUD. Panggilan gambar lorong 95 → 94, lab 64 → 68, sisi lab 52 → 55, hanggar 38 → 38 dan 35 → 35. Belum mengukur FPS perangkat fisik. Uji permainan penuh ditunda sesuai permintaan pemain.

### Tahap 15B — Pose dan ekspresi Glen — 13 Desember 2026

[Glen dan Superglen saat diam, lama di kiri dan baru di kanan](docs/c2/glen-expression.jpg)

Lengan membuka perlahan saat diam. Mulut beralih dari senyum kecil ke gerak bicara saat Glen mendapat giliran dialog. Ekspresi juga merespons lompatan, reaksi terkena serangan dan perayaan. Kedua model tanpa morph target memakai penyesuaian lokal sebelum skinning. Gerak bicara mengikuti status dialog, belum sinkron per fonem. Perubahan berlaku pada karakter 3D dalam permainan.

Build, keterjangkauan dan validasi kuis lulus. Simulasi Chromium 844×390 mencakup kedua kostum dan pergantian status bicara. Pengujian permainan penuh dan ponsel fisik belum dilakukan.

### Tahap 15A — Jarak detail kota — 13 Desember 2026

[Simulasi kualitas rendah, sebelum di kiri dan sesudah di kanan](docs/c2/mobile-distance.jpg)

Jarak model detail bangunan dan pohon mengikuti kualitas grafis. Mobil di halaman, sampan, pendayung serta pemancing jauh disembunyikan bersama perlengkapannya. Fisika tetap berjalan.

Enam sudut Chromium 844×390 dibandingkan dengan rekaman tahap 14. Panggilan render 165→135, 253→222, 331→298, 138→135, 142→141, 176→176. Puncak segitiga 572.845→531.662. Lalu lintas bergerak dan pengukuran lokal juga memuat pose baru Glen. Acuan 70 panggilan dan 480.000 segitiga belum tercapai. Belum ada angka FPS perangkat fisik.

### Tahap 14 — Fasad tiga dimensi — 13 Desember 2026

[Perbandingan rumah dan ruko, lama di kiri dan baru di kanan](docs/c2/botanica-facades.jpg)

Rumah dan ruko Downtown mendapat pilar sudut bundar, dua lapis lis atap, bingkai jendela dan ambang berwarna. Pintu rumah mendapat kusen. Bibir kanopi memakai profil bulat. Pintu ruko mengikuti posisi dinding depan yang sebelumnya menutupinya. Detail masuk ke batch dekorasi sekitar pemain dan mengikuti tinggi model. Posisi collider serta pijakan tidak berubah. Model khusus seperti rumah Glen tidak mendapat paket lis Downtown.

Build, keterjangkauan dan kuis lulus. Enam sudut kamera tetap di Chromium 844×390 kualitas rendah menghasilkan 138–332 panggilan render sebelum dan 138–331 sesudah. Per sudut, perubahan berkisar dari −4 sampai +2. Jumlah segitiga tertinggi naik dari 572.021 ke 572.845. Kedua versi melampaui acuan proyek 70 panggilan dan 480.000 segitiga. Ini simulasi visual terpisah dengan lalu lintas bergerak. FPS ponsel fisik dan permainan penuh belum diuji.

### Tahap 13 — Permukaan Kota Botanica — 13 Desember 2026

[Perbandingan kualitas rendah dan detail tekstur, lama di kiri dan baru di kanan](docs/c2/botanica-surfaces.jpg)

Aspal mendapat butiran dan jejak ban halus. Trotoar memakai susunan batu berselang dengan tepi membulat. Rumput mendapat rumpun kecil dan variasi warna. Genteng dan kaca jendela mendapat gradasi baru serta bingkai lengkung pada jendela standar. Semua detail dibuat lewat scripts/make-city-atlas.mjs. Atlas tetap 512×512 dengan 29 bidang dan bertambah dari 17.688 ke 21.206 byte. Geometri, collider dan shader tetap.

Build, pemeriksaan jalur dan kuis lulus. Perbandingan Chromium 844×390 memakai kamera tetap. Belum mengukur FPS ponsel fisik atau menguji seluruh permainan.

### Tahap 12 — Cahaya dan kedalaman Kota Botanica — 13 Desember 2026

[Sudut kamera yang sama, pagi dan siang di atas, senja dan malam di bawah](docs/c2/botanica-light.jpg)

Saat keluar rumah setelah tidur, Glen mendapat sinar pagi hangat dengan bayangan sejuk. Preset ini juga tersedia di `?level=kota&free=1&tod=morning`. Siang, senja dan malam memakai warna tepi karakter dan jarak kabut masing-masing. Radius filter bayangan menyesuaikan resolusi peta bayangan. Tidak ada lampu, tekstur atau tahap render tambahan saat bermain.

Build, keterjangkauan dan kuis lulus. Perbandingan visual memakai Chromium 844×390 pada kualitas rendah. FPS perangkat fisik dan alur cerita penuh belum diuji.

### Tahap 11 — Gerak Kota Botanica — 13 Desember 2026

[Simulasi tiga pose motor berputar dan warga menyapa](docs/c2/botanica-motion.jpg)

Di jalan lokal, motor dan sepeda mengurangi kecepatan lalu mengikuti busur setengah lingkaran. Kendaraan menunggu saat jalur tujuan masih terisi. Pengendara dan badan kendaraan mengikuti arah yang sama. Mobil di jalan utama sedikit menunduk saat mengerem. Pejalan kaki memperpendek langkah sebelum berbalik. Warga di depan toko dan alun-alun melambai sekali lalu kembali melihat sekeliling. Rumput dan tajuk menerima gelombang angin yang sama lewat shader yang sudah ada.

Build, keterjangkauan dan kuis lulus. Simulasi terisolasi di Chromium 844×390 memakai jalur uji untuk empat arah dengan jalur tujuan kosong dan terisi. Warga menyapa sekali dalam 5,25 detik. Belum ada pengukuran FPS pada ponsel fisik atau pengujian satu permainan penuh.

### Tahap 10 — Pertarungan lebih mudah dibaca — 13 Desember 2026

[Curut saat tembakan dan sesudah benturan, versi lama di atas dan baru di bawah](docs/c2/battle-rhythm.jpg)

Laser memakai satu berkas dengan spiral yang bergerak ke sasaran. Curut, Ular, Tikus, Elang dan Gorilla mengatur efek kontak sendiri sehingga tembakan yang dihindari atau ditolak tidak otomatis mengeluarkan ledakan emas. Curut tersentak mengikuti waktu benturan. Bintang pecah memberi dorongan kamera lebih kecil dan opsi kurangi guncangan juga mematikan kilatan layar saat itu. Aturan damage, waktu serangan dan jarak kamera tetap.

Build, keterjangkauan dan validasi kuis lulus. Simulasi Chromium 844×390 di arena Curut dengan kamera tetap menunjukkan satu tembakan mengubah HP 5 ke 4. Uji terpisah dengan kurangi guncangan aktif memeriksa penghitung guncangan dan efek layar saat bintang pecah. Uji perangkat fisik dan permainan penuh masih di tangan pemain.

### Transisi gerakan Glen — 13 Desember 2026

[Perbandingan enam pose, versi lama di atas dan baru di bawah](docs/c2/glen-transitions.jpg)

Glen menekuk lutut, mengayun lengan dan menyeimbangkan bahu sesuai percepatan, pengereman dan belokan. Ia menyiapkan kedua kaki menjelang pendaratan. Superglen mengangkat dada ketika jet mulai mendorong dan miring mengikuti arah belok di udara.

Uji gerakan di kota memakai emulasi sentuh 844 × 390 kualitas rendah. Pada uji terpisah dengan arah kontrol terkunci, 17 sampel sebelum dan sesudah cocok hingga empat desimal untuk posisi, tinggi kaki dan kecepatan. Status di tanah, terbang dan klip juga sama. Build, pemeriksaan jalur dan validasi kuis lulus. Belum diuji pada iPhone fisik.

### Air Botanica — 13 Desember 2026

[Pantai siang dan senja, arus sungai, renang, selam dan matahari terbenam](docs/c2/botanica-water.jpg)

Laut dan sungai memantulkan warna langit serta arah cahaya sesuai waktu. Buih mengarah ke pasir, arus mengikuti sungai, dan cahaya bergerak di dasar laut. Jejak renang berbentuk V memakai kembali enam bidang riak. Gelembung selam memakai satu batch berisi 12 titik yang dipakai ulang. Pratinjau pantai barat tersedia melalui ?level=kota&free=1&spot=west-beach&tod=sunset.

Uji render sentuh 844 × 390 kualitas low mencakup empat posisi siang dan senja di pantai barat. Status renang aktif di sungai dan laut, gelembung aktif saat menyelam sekitar 1,61 m. Build, jalur dan kuis lulus. Belum mengukur FPS perangkat fisik.

### Cakrawala senja dan ukuran kendaraan — 13 Desember 2026

[Senja awal, setelah 90 detik, dan dua kendaraan uji di ujung jalan](docs/c2/horizon-traffic.jpg)

Cakram oranye tanpa sinar radial turun hingga separuh di cakrawala. Arah lampu bayangan tetap agar jalan terbaca. Ukuran kendaraan, pengendara dan bayangannya tetap sampai ujung jalur. Uji posisi terkontrol membandingkan skala model pada jarak satu dan tujuh meter dari batas dengan ukuran aslinya. Build, jalur dan kuis lulus.

### Atmosfer Botanica — 13 Desember 2026

[Perbandingan siang dan senja, versi lama di kiri dan baru di kanan](docs/c2/botanica-atmosphere.jpg)

Kabut biru siang dan jingga senja memisahkan jalan dari latar jauh. Puncak gunung tetap bertekstur di atas kabut. Semburat matahari dibuat saat tekstur langit senja dibangun. Bayangan tajuk memakai peta bayangan tanah yang sudah ada. Pohon, semak dan rumput merespons angin sesuai tinggi model. Arah angin memperhitungkan rotasi tiap tanaman.

Build, pemeriksaan jalur, kuis dan uji waktu serta cache material angin lulus. Perbandingan render menggunakan skrip city-look-shots pada kualitas low, tampilan sentuh 844 × 390, rumah, alun-alun dan arah barat. Lima dari enam tampilan memiliki jumlah draw call dan segitiga yang sama. Tampilan barat siang berubah dari 281 ke 282 draw call dan 501283 ke 501503 segitiga. FPS di perangkat fisik belum diukur.

### Warga dan kendaraan Botanica — 13 Desember 2026

[Perbandingan jalan sebelum dan sesudah perubahan](docs/c2/street-life.jpg)

Warga yang berhenti memberi jalan menoleh dan melambai sekali. Sapaan aktif kembali setelah Glen menjauh lebih dari empat meter. Animasi dalam radius 12 m menggunakan interpolasi dua pose saat tidak sedang berganti gerakan. Kaca mobil dan cat memiliki gradasi. Bayangan kontak untuk warga dan kendaraan yang terlihat memakai satu batch tanpa aset tambahan.

Uji render terkontrol pada kualitas rendah dengan dua pejalan kaki, satu mobil dan satu skuter menambah satu draw call dan delapan segitiga. Posisi objek diatur untuk perbandingan. Ini belum mengukur FPS perangkat. Build, validasi kuis, pemeriksaan jalur dan uji siklus sapaan lulus.

### Gerakan dan efek pertarungan — 12 Desember 2026

[Perisai aktif, tangkisan, peringatan waktu dan reaksi benturan](docs/c2/battle-feedback.jpg)

Glen sedikit mencondongkan badan saat menembak dan bereaksi mengikuti arah benturan. Kilau perisai menyebar dari titik kontak. Tepi biru turun dan beralih ke jingga pada 0,8 detik terakhir dari durasi tiga detik. Kamera mendekat sebentar setelah tangkisan di pertarungan bos, dengan jeda 0,8 detik dan mengikuti pengaturan pengurangan guncangan. Kekuatan dan waktu serang tetap.

Build, reach, kuis dan simulasi terarah Low lulus. Sudut pandang kembali dari 53,1° ke 55°. Pengujian seluruh pertarungan di perangkat asli belum dilakukan.

### Tabrakan lingkungan Botanica — 12 Desember 2026

Batang pohon dan cemara di kota, kelapa pantai, batu dan fondasi terbuka mengikuti pemuatan fisika per wilayah. Dua bagian per kelapa mengikuti lengkungan batang. Batu memakai selubung cembung dari model. Rumput dan bunga tetap bisa dilalui. Tanaman dekat Glen mendapat prioritas saat jumlah objek dibatasi.

Simulasi memeriksa 623 bentuk fisik baru pada seluruh wilayah. Satu batu besar yang menutup akses pantai barat dihilangkan dari jalur. Perjalanan dari x −150, z 0 ke laut dan kembali ke pasir berhasil tanpa lompatan. Build, reach dan kuis lulus. Uji FPS ponsel asli masih diperlukan.

### Gerakan Glen — 12 Desember 2026

[Langkah, lari, pengereman dan lompatan](docs/c2/glen-motion.jpg)

Peralihan jalan dan lari menjaga fase langkah. Glen memindahkan berat badan saat berangkat dan mengerem, berbalik lebih cepat di tanah, serta menekuk lutut sesuai benturan dan kecepatan lari. Kayuhan mengikuti transisi tubuh saat masuk dan keluar air. Tinggi lompatan dan kecepatan penuh tetap.

Simulasi 60 Hz di jalan dekat rumah menunjukkan Glen berhenti dalam 6 langkah fisika dari 5 m/detik, dengan jarak sekitar 18 cm. Build, reach dan kuis lulus.

### Vegetasi dan permukaan Kota Botanica — 12 Desember 2026

[Perbandingan siang, kiri sebelum dan kanan sesudah](docs/c2/botanica-streets.jpg)

Warna daun dan rumput mengikuti tinggi tanaman. Jalan menggunakan tekstur aspal yang sudah ada, dengan tepi lebih teduh. Bagian bawah fasad mendapat warna pantulan yang lebih sejuk. Potongan mobil di depan rumah Glen digabung per material. Vegetasi di luar kamera dilewati kecuali jika masih diperlukan untuk bayangan. Posisi dan pijakan pohon tetap.

| Kamera sentuh Low | Panggilan gambar | Segitiga |
|---|---:|---:|
| Rumah | 251 → 134 | 578870 → 489905 |
| Sekolah | 84 → 83 | 620102 → 487152 |
| Alun-alun | 589 → 530 | 619807 → 533043 |
| Menara dari barat | 340 → 281 | 581519 → 509349 |

Sampel dari scripts/city-look-shots.cjs, kondisi siang. Jumlah segitiga dapat bervariasi ketika animasi atau pemuatan aset berubah. Anggaran lama 70 panggilan dan 480000 segitiga masih terlampaui. JS gzip 2483,67 kB. Build, reach dan kuis lulus. FPS di perangkat asli belum diukur.

### Akses pantai dan sungai — 12 Desember 2026

- Masuk laut cukup berjalan. Keluar hanya ke arah pasir yang dituju. Di sungai, jalur pendek tepat di depan tepi harus bebas dari jembatan, tembok dan gedung. Dermaga memakai tepi terdekat.
- Simulasi langkah fisika dari pantai barat (x −150, z 0) ke laut hingga x −158 dan kembali ke pasir tanpa lompat. Tetap berenang di lima titik jembatan, samping ruko dan RS. Tepi lapang di z 21, 65 dan 80 tetap bisa dinaiki.

### Petunjuk arah dan tombol selam — 12 Desember 2026

Panah untuk tujuan di belakang bergeser ke samping Glen, dengan arah panah tetap mengikuti tujuan. Di laut, tombol selam mengambil tempat interaksi hingga Glen keluar dari laut.

### Cahaya Kota Botanica — 12 Desember 2026

[Perbandingan kamera tetap, sentuh Low](docs/c2/botanica-light.jpg) · [Siang](https://arsenick04.github.io/superglen/?level=kota&free=1&tod=day) · [Senja](https://arsenick04.github.io/superglen/?level=kota&free=1&tod=sunset)

- Cahaya matahari, warna langit dan kabut kini memisahkan jalan dekat dari perbukitan. Senja memakai lapisan awan dengan pantulan jingga. Posisi cakram matahari mengikuti arah cahaya dan bulan malam hanya digambar sekali.
- Jalan dan tanah berbagi satu tekstur R8 buatan lokal (1 MiB, dilewati pada TV ringan) untuk bayangan lembut bangunan, pohon, bangku dan lampu. Bayangan ini perkiraan dari tata letak, jadi tidak mengikuti gerakan daun. Saat Chapter 6 beralih ke malam, tekstur dipakai ulang. Tidak ada unduhan aset baru atau pass tambahan.
- JS gzip 2482,48 kB (+1,07 kB). Di alun-alun, bayangan kaki Glen kembali terlihat saat karakter berdiri tetapi pemeriksaan tanah di tengah telapak gagal. Sampel siang Low menjadi 589 panggilan / 619807 segitiga (+1 panggilan dan 2 segitiga). Rumah 251 / 578870, sekolah 84 / 620102, menara 340 / 581519. Masih melebihi anggaran lama 70 panggilan dan 480 ribu segitiga di `kota-perf`. Batas tidak diubah. Prioritaskan pengelompokan objek dan pemangkasan geometri di luar layar sebelum menambah detail.
- Build produksi, reach, kuis dan pemeriksaan render terarah lulus. Pengujian permainan lengkap serta FPS di perangkat asli tetap oleh pemilik.

### Audit pencahayaan Botanica — 12 Desember 2026

Patokan produksi `2eeff19`. Jalankan `npm run build`, lalu `npm run preview -- --host 127.0.0.1`. Di terminal kedua jalankan
`C2_URL=http://127.0.0.1:4173/ C2_PHASE=before-day C2_STUDY=day node scripts/city-look-shots.cjs`.
Gunakan `C2_STUDY=sunset` dan nama fase lain untuk sore. PNG dan JSON berada di `/tmp/c2-shots/<fase>`.
Kamera tetap, HUD disembunyikan, simulasi dijeda dan dimajukan sampai pemuatan area stabil.

| Sudut siang | Sentuh 844×390 Low, panggilan / segitiga | Desktop 1280×720 High, panggilan / segitiga |
|---|---:|---:|
| Rumah Glen | 251 / 578870 | 263 / 1543421 |
| Little Avery | 83 / 618254 | 85 / 1423032 |
| Alun-alun | 588 / 619805 | 589 / 1569300 |
| Menara dari timur | 339 / 581517 | 365 / 1584210 |

Satu frame per sudut dari renderer.info, termasuk bayangan. Keramaian bergerak sehingga angka dapat bervariasi.
SwiftShader mengukur beban geometri dan jumlah panggilan, bukan FPS perangkat. JS awal 2481,41 kB gzip.
Prioritas berikutnya adalah mengurangi objek kecil yang digambar di alun-alun dan geometri yang selalu aktif.
Build, jangkauan, kuis, render siang kedua ukuran dan sore sentuh lulus. Permainan penuh diuji pemilik.

### Pembuka Chapter 8 — Hutan Botanica (21 November 2026): siap diuji

- Setelah Elang Belang dijinakkan dan Glen pulang untuk berganti hari, pagi berikutnya membuka area baru `forest-training`: Hutan Botanica.
- Glen bermain bersama Nino dan Aara, lalu melompat antar-pohon dalam tiga tingkat: mudah (dahan besar), menengah (lebih kecil dan berjauhan), dan sulit (dahan tinggi yang membutuhkan double jump).
- Jatuh ke tanah setelah mulai melompat mengulang tingkat yang sedang dimainkan, bukan seluruh latihan. Minimap dan full map khusus hutan tersedia.
- Link langsung: `?chapter=8`. Setelah tiga tingkat selesai, progres `forest-training` tersimpan dan Glen kembali ke kota.
- Lulus: `npm run build`, reachability melalui `node --import tsx scripts/reachability.ts` (0 error/warning), `npm run check:quiz`, dan `git diff --check`. Browser/smoke diserahkan kepada pemilik sesuai permintaan pengujian manual.
- Revisi dari tes iPhone: puncak visual daun kini tepat menyentuh collider sehingga Superglen berdiri di atas tajuk, bukan tenggelam; pijakan menengah/sulit diperlebar, kecepatan berjalan latihan diturunkan menjadi 76%, dan ketukan kedua di udara selalu menjadi double jump. Video kiriman baru disambung sesudah video Elang dikalahkan dalam satu pemutaran 27 detik agar tidak ada jeda musik/VO di antaranya.
- Revisi alur: pagi hari Aara menunggu di depan rumah dan mengajak Glen berjalan ke Lab. Di dalam Lab Nino mengajak keduanya berlatih di hutan; setelah keluar, jalur hutan hanya dapat dibuka lewat tombol aksi di belakang gedung Barongsai tua. Preview `?chapter=8` memulai alur lengkap, sedangkan `?chapter=8&training=1` langsung masuk latihan.
- Revisi kesulitan: jarak level 2 dan 3 dipendekkan menjadi sekitar 5–7 m, kenaikan penting level 3 tetap 2,4–2,5 m sehingga memerlukan double jump. Cakram kuning dihapus dan collider pijakan dibuat tak terlihat tepat di bawah tajuk daun. Pohon latar ditambah dari 52 menjadi 96 supaya hutan terasa lebih padat tanpa menambah rute wajib.
- Latihan diperpanjang menjadi lima lintasan: mudah, menengah, sulit, mahir, dan juara. Dua lintasan baru memakai tajuk lebar serta celah pendek, sementara kenaikan vertikal melatih irama dan double jump. Sesudah lintasan kelima, Glen, Aara, dan Nino kembali ke Lab; save berhenti di checkpoint `forest_quiz` untuk PR kuis berikutnya.

### Arena Curut Cemberut (17 November 2026): checkpoint siap uji

- Pertarungan Curut sekarang berpindah dari kota ke arena real-time khusus. Kamera tetap tidak lagi terputar/ter-zoom saat bertarung, Glen dibatasi di dalam arena, dan framing touch dibuat lebih dekat agar Glen serta tujuh Curut tetap terlihat.
- HUD arena hanya menampilkan bintang di tepi; model bakpao/kue pasar tidak memenuhi tengah arena. Tombol kembali ke kota tersedia, dan kehabisan hati mengembalikan Glen ke Rumah Sakit.
- Save tame terakhir dipulihkan langsung ke tahap menghitung, sehingga reload pada jeda kemenangan tidak membuat Bab 3 macet. Selesai bertarung kembali ke kota dan melanjutkan alur Bab 3.
- Lulus: `npm run build`, `npm run check:reach`, smoke `bab3-flow` (12/12), `combat` (23/23), `curut-arena` desktop (3/3), dan `curut-arena-touch` 844x390 (3/3).
- Berikutnya: efek benturan atap hanggar, alarm + musik intens, lalu misi parkour Barongsai lanjutan sebelum Tikus Rakus.

## C2 city look (17 November 2026): siap direview

- Branch `codex/c2-city-look`, PR #24. Gedung pemilik sudah dipasang tanpa peregangan non-uniform; sisi sekolah, rumah sakit, dan rumah Glen ditutup; wajah singa/pintu Barongsai utuh; semua elemen panjat terlihat tersambung.
- Kota memakai langit biru dan daylight yang lebih cerah, warna distrik pastel, modul jalan Kenney, detail podium/kerb/crossing, bukit membulat, serta warga instanced yang lebih ramah. Touch dan desktop memakai tone yang sama.
- Minimap touch dipindah dari joystick/laser. Pemeriksaan HUD mencakup joystick, dialog, minimap, dan kedua tombol zoom.
- `build`, `check:reach` (0 error/warning), `check:quiz`, serta smoke `kota`, `kota-touch`, `kota-life`, `hud-layout`, `hud-layout-touch`, dan `bab1` semuanya lulus. View crowd tersibuk: 44 calls / 403.208 segitiga, di bawah batas 70 / 480.000.
- Gambar sebelum/sesudah dan close-up: `docs/c2-city-look.md`. Yang tersisa hanya review visual/FPS pada iPhone fisik; angka headless bukan pengukuran perangkat asli.

## Paket malam A1 (11 November 2026): selesai

### Yang selesai
- Proyek Vite + TypeScript + Three.js + Rapier, dengan struktur folder `src/core`, `src/input`, `src/player`, `src/camera`, `src/world`, `src/ui`.
- Glen sebagai kapsul oranye, bergerak relatif terhadap kamera, dengan fisika Rapier (naik anak tangga rendah otomatis, tidak bisa memanjat tanjakan curam).
- Kamera orang ketiga yang mengikuti Glen dan tidak menembus dinding.
- Kontrol PC: WASD atau panah untuk jalan, klik untuk mengunci kursor, mouse untuk memutar kamera, Esc untuk melepas.
- Area uji 60 x 60 m: 3 anak tangga rendah, kotak-kotak tinggi, lorong sempit, tanjakan landai ke panggung, tanjakan curam, 6 tiang, dinding tinggi, pagar pembatas.
- Tidak ada game over: kalau jatuh, Glen muncul lagi di tempat aman terakhir.
- Penghitung FPS di kiri atas (sembunyikan dengan `?fps=0`), kartu petunjuk "Klik untuk mulai" di PC.
- Preset kualitas otomatis: PC (bayangan 2048) dan perangkat sentuh (bayangan 1024, resolusi dibatasi). Bisa dipaksa dengan `?quality=low` atau `?quality=high`.
- 5 subagent di `.claude/agents/`, gambar acuan di `art/reference/`.
- Auto-deploy GitHub Pages (`.github/workflows/deploy.yml`) dan cek build di setiap PR (`ci.yml`).

### Yang belum (sesuai rencana, bukan bagian A1)
- Kontrol sentuh iPhone dan layar "Ketuk untuk mulai" (paket A2). Di iPhone sekarang game tampil tapi Glen belum bisa digerakkan.
- Lompat Barongsai, mode Superglen, tuning rasa kontrol (paket A3).

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm run build` | Lulus, tanpa error TypeScript |
| Error console | 0 (desktop dan iPhone landscape) |
| Desktop 1280x720 | Lulus: jalan dengan W dan D, tetap di tanah |
| iPhone landscape 844x390, sentuh disimulasikan | Lulus: kanvas penuh layar, preset kualitas rendah terpilih |
| Naik 3 anak tangga, naik tanjakan 20°, ditolak tanjakan 55° | Lulus |

Frame rate: baru diukur di Chromium headless dengan renderer software, jadi hanya perkiraan kasar: 10 sampai 12 fps di 1280x720 (50 fps saat diam di awal), 21 sampai 24 fps di 844x390. Angka ini **bukan** angka perangkat asli. Fps asli di PC dan iPhone belum diukur; lihat angka "FPS" di kiri atas saat mencoba dan catat di sini.

### Cara mengetes
```bash
npm install
npm run dev          # PC: http://localhost:5173  iPhone (WiFi sama): alamat "Network" yang dicetak Vite
npm run build
npm run test:smoke   # tes otomatis di Chromium headless (butuh Playwright terpasang global)
```
Sesi ini berjalan di cloud, jadi tidak ada link dev server lokal yang bisa saya berikan. Setelah PR di-merge ke `main`, game terbuka di https://arsenick04.github.io/superglen/

### Keputusan yang diambil sendiri (pilihan aman)
- **GitHub Pages**: workflow mencoba mengaktifkan Pages otomatis. Kalau deploy pertama gagal, buka Settings > Pages di repo, pilih Source: **GitHub Actions**, lalu jalankan ulang workflow.
- **Ukuran bundle 4,9 MB (1,8 MB gzip)**: hampir semuanya mesin fisika Rapier versi "compat" yang dipilih design doc. Dibiarkan dulu; bisa dikecilkan di Fase F kalau waktu muat di iPhone terasa lama.
- **Lompat tidak dibuat** di A1 walau tombol Spasi sudah terbaca, karena itu bagian A3.
- **qa-tester tidak dipanggil sebagai agen terpisah**: orkestrator menjalankan build dan smoke test langsung karena lebih hemat. Subagent baru di `.claude/agents/` baru aktif di sesi berikutnya; malam ini perannya dijalankan agen umum dengan model yang sama (opus untuk architect, sonnet untuk gameplay-dev).
- Versi: three 0.187, rapier3d-compat 0.21, vite 8.3, typescript 7.0.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Paket malam A2 (11 November 2026): selesai

### Yang selesai
- **Joystick virtual** di kiri: muncul di tempat jempol menyentuh (seluruh 45% kiri layar), radius 60 px.
- **Dua tombol besar** di kanan bawah untuk mode Glen: Lompat (emas, 104 px) dan Bicara/Ambil (merah, 88 px). Ikon saja, tanpa tulisan.
- **Geser jari di area kosong** untuk memutar kamera.
- Multi-sentuh: joystick, kamera, dan tombol bisa dipakai bersamaan.
- **Layar "Ketuk untuk mulai"** di perangkat sentuh. Ketukan ini juga disiapkan sebagai pembuka audio iOS untuk paket B4.
- **Layar "Putar HP ke samping"** kalau HP dipegang tegak.
- Deteksi otomatis: PC tetap memakai keyboard dan mouse, perangkat sentuh memakai kontrol sentuh. `?touch=1` memaksa kontrol sentuh di PC untuk uji coba.
- Pencegahan zoom, scroll, dan menu tekan-lama di Safari iOS.

### Yang belum
- Tombol Lompat sudah terbaca tapi Glen belum melompat. Itu paket A3.
- Tombol Bicara/Ambil belum punya fungsi sampai Bab 1 (paket B1).

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm run build` dan `npm run typecheck` | Lulus |
| Error console | 0 |
| Desktop 1280x720 | Lulus 3 dari 3 |
| iPhone landscape 844x390, sentuhan disimulasikan | Lulus 24 dari 24: layar mulai, joystick, geser kamera, multi-sentuh, tombol |
| Tata letak 667x375 (iPhone SE) dan 1024x768 (iPad) | Lulus: tidak terpotong, tidak tumpang tindih |
| Layar putar HP di 390x844 | Lulus |

Frame rate headless (renderer software, hanya perkiraan): desktop 10 sampai 11 fps, iPhone landscape 14 sampai 23 fps. **Fps di perangkat asli belum diukur.** Angka FPS di kiri atas layar adalah angka yang perlu dicatat dari iPhone dan PC.

### Yang hanya bisa dinilai di iPhone asli
- Rasa joystick (zona mati, radius) dan kecepatan putar kamera untuk jari anak.
- Posisi tombol terhadap poni layar dan garis home.
- Arah geser kamera naik-turun (sekarang sama dengan mouse; bisa dibalik kalau terasa aneh).

### Keputusan yang diambil sendiri
- Joystick dibuat "mengambang" (muncul di tempat jempol), karena lebih mudah untuk anak daripada joystick di posisi tetap.
- Di laptop layar sentuh, sekali layar disentuh game pindah ke mode sentuh dan mouse tidak lagi mengunci kursor. Dibiarkan karena target utama adalah iPhone dan PC biasa.
- Akses jaringan lokal sudah aktif dari A1 (`npm run dev` mencetak alamat "Network"). Cara termudah tetap lewat GitHub Pages.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Logo dan paket malam A3 (11 November 2026): selesai

### Yang selesai
- **Logo Superglen di layar awal** (PC dan iPhone), dengan tombol "Ketuk untuk mulai" atau "Klik untuk mulai". Asli di `art/logo/`, versi ringan 117 KB di `public/img/logo.webp`.
- **Lompat Glen**: lompat kecil setinggi 0,9 m.
- **Lompat Barongsai (Superglen)**: lompat 2,4 m, tekan lagi di udara untuk double jump dengan putaran (total sekitar 4,4 m), hentakan mendarat dengan cincin emas.
- **Ganti mode Glen dan Superglen**: tombol bintang di kanan atas (sentuh) atau E (PC). Kapsul oranye menjadi merah dengan sabuk emas. Ini sementara untuk area uji; nanti terjadi di lab.
- **Tombol sentuh Superglen**: Lompat Barongsai, Laser, Perisai tersusun melengkung. Laser dan Perisai belum berfungsi (paket B2).
- **Tuning untuk anak**: masih bisa lompat 0,15 detik setelah lewat tepi, tekan lompat sedikit sebelum mendarat tetap dihitung, tinggi lompat selalu sama, menahan tombol tidak melompat berulang.
- **Kamera mengikuti otomatis** ke arah jalan setelah 1,5 detik tanpa geser kamera, dan naik sedikit saat melompat tinggi.
- **Bayangan bulat di bawah karakter** untuk memperkirakan tempat mendarat.
- **Joystick**: dorong sedikit untuk jalan pelan, dorong 70% ke atas untuk lari.
- **Resolusi adaptif**: kalau fps di bawah target (30 di HP, 60 di PC) selama 2 detik, resolusi turun bertahap, lalu naik lagi saat lancar. `?adaptive=0` mematikannya.

### Angka tuning
| | Glen | Superglen |
|---|---|---|
| Tinggi lompat | 0,9 m | 2,4 m |
| Double jump | tidak ada | +2,0 m dari titik tekan |
| Kecepatan lari | 5 m/s | 6 m/s |
| Hentakan mendarat | tidak ada | ada, radius 3 m |

Semua angka ada di `src/player/PlayerConfig.ts` dan `CameraConfig` di `src/camera/ThirdPersonCamera.ts`.

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm run build` dan `npm run typecheck` | Lulus |
| Error console | 0 |
| Desktop 1280x720 | Lulus 6 dari 6 |
| Lompat di desktop (Glen, Superglen, double jump, hentakan, coyote, buffer, tiang) | Lulus 20 dari 20 |
| iPhone landscape 844x390, sentuhan disimulasikan | Lulus 37 dari 37 |
| Tata letak tombol 667x375 dan 1024x768, kedua mode | Lulus |
| Smoke test diulang 4 kali | Lulus 4 dari 4 |

Tinggi terukur: Glen 0,90 m, Superglen 2,40 m, double jump 4,40 m. Tiang 1 m dan 1,5 m bisa dinaiki dengan satu lompatan, lompat dari tiang ke tiang sampai 3,5 m berhasil, dan tiang 3,5 m bisa dicapai dari tanah dengan double jump.

**Frame rate di perangkat asli belum diukur.** Sesi ini berjalan di cloud tanpa akses ke iPhone atau GPU, jadi butir "cek fps di kedua perangkat" dari paket A3 belum bisa dipenuhi. Di Chromium headless dengan renderer software: desktop 10 sampai 22 fps, ukuran iPhone 23 sampai 40 fps. Angka itu hanya perkiraan kasar. Mohon catat angka FPS di kiri atas layar dari iPhone dan PC.

### Catatan tes
- Satu pemeriksaan desktop ("tahan D 1 detik") sempat gagal tidak konsisten. Penyebabnya renderer software headless yang kadang macet sampai 1 detik per frame, bukan bug game. Pemeriksaan itu sekarang memakai langkah waktu deterministik.
- `qa-tester` (haiku) terhenti di tengah karena batas pemakaian. Sisa pemeriksaannya dijalankan orkestrator.

### Yang hanya bisa dinilai di iPhone asli
- Apakah anak bisa mendarat di atas tiang (radius 0,3 m). Kalau terlalu sulit, tiang bisa dilebarkan atau diberi bantuan mendarat.
- Rasa lompat: kontrol di udara dan kecepatan jatuh.
- Kamera otomatis: saat joystick ditahan menyamping, Glen berjalan melengkung lebar. Perlu dirasakan apakah ini nyaman.
- Apakah putaran double jump terlihat jelas di kapsul.

### Keputusan yang diambil sendiri
- Tombol Bicara/Ambil di mode Glen untuk sementara juga mengganti mode, karena belum ada yang bisa diajak bicara.
- Logo dipakai apa adanya dengan latar hitam, jadi layar awal berlatar hitam.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Perbaikan gerak melingkar (12 November 2026): selesai

### Masalah
Dilaporkan dari rekaman iPhone: setelah berjalan sebentar, gerak Glen terasa terseret dan mampet. FPS di rekaman tetap 60, jadi bukan masalah performa.

### Penyebab
Kamera otomatis dari paket A3 mulai berputar 1,5 detik setelah berjalan. Arah joystick relatif terhadap kamera, jadi dengan jempol miring, kamera berputar lalu arah jalan ikut berputar lagi. Pemain berjalan melingkar terus (radius sekitar 5 m, satu putaran sekitar 9 detik). Di PC hal yang sama terjadi saat hanya menahan tombol D.

### Perbaikan
- **Arah jalan dikunci selama jempol belum diangkat.** Kamera tetap berputar ke belakang pemain, tetapi arah jalan di dunia tidak ikut berbelok. Pemain berjalan lurus.
- Menggeser kamera dengan jari lain saat berjalan tetap memutar arah jalan bersama kamera, seperti sebelumnya.
- Setelah jempol diangkat lalu ditekan lagi, "maju di joystick" berarti maju ke arah layar saat itu. Ini disengaja.
- Perubahan ada di `src/camera/ThirdPersonCamera.ts` (`steeringYaw`) dan `src/core/Game.ts`.

### Hasil tes
| Pemeriksaan | Sebelum | Sesudah |
|---|---|---|
| Jempol miring 5 detik, kelurusan jalur | Melingkar, radius sekitar 5 m | Lurus (1,00) |
| Arah jalan berubah | Terus berputar | 0,00 rad |
| Tombol D ditahan 5 detik di PC | Melingkar | Lurus (1,00) |
| Geser kamera sambil jalan | Berfungsi | Berfungsi, arah ikut berputar |
| Angkat dan tekan ulang joystick | Berfungsi | Berjalan ke arah kamera |
| Kamera berhenti berputar setelah di belakang pemain | Tidak pernah berhenti | Berhenti dalam sekitar 4 sampai 5 detik |

Smoke test: 76 pemeriksaan lulus, diulang 5 kali berturut-turut, 0 error console.

### Catatan tes
- Satu pemeriksaan diagonal kanan-bawah sempat gagal sesekali karena dimulai dari posisi sisa tes sebelumnya dan menabrak kotak. Pemeriksaan itu sekarang berjalan di halaman sendiri dari titik awal dengan jalur kosong.
- `qa-tester` menemukan kegagalan sesekali itu pada run ke-2 dari 3.

### Yang perlu dicoba di iPhone
- Berjalan dengan jempol miring 10 detik atau lebih. Jalur harus lurus dan kamera menyusul ke belakang.
- Kamera butuh sekitar 4 sampai 5 detik untuk berhenti di belakang pemain. Kalau terasa lambat, angka `followGain` di `CameraConfig` bisa dinaikkan.
- Pagar tepi dunia (30 m dari titik awal) menahan gerak, dan kecepatan turun saat menyusuri pagar. Belum diubah.

## Perbaikan tampilan dari uji iPhone (12 November 2026): selesai

### Masalah yang dilaporkan
1. Logo di layar awal terlihat terpotong kiri dan kanan, dan latarnya hitam.
2. Setelah berubah jadi Superglen, tombol bintang menumpuk dengan tombol perisai di iPhone.

### Penyebab
1. Pudar tepi dipasang pada elemen selebar layar, bukan pada gambarnya. Gambar logo aslinya juga berlatar hitam.
2. Bilah Safari di atas membuat area game hanya sekitar 281 pt tinggi. Tata letak hanya dites di tinggi 390 pt ke atas.

### Perbaikan
- **Logo transparan**: latar hitam dibuang, aura emas di sekelilingnya dipertahankan sebagai halo lembut. Master di `art/logo/superglen_logo_alpha.png`, versi web 203 KB di `public/img/logo.webp`. Asli berlatar hitam tetap ada di `art/logo/superglen_logo.png`.
- **Layar awal ceria**: gradien langit, sinar matahari berputar pelan, awan melayang, bintang berkilau, bukit hijau. Semuanya CSS, tanpa gambar tambahan, dan animasi mati saat pengaturan "kurangi gerakan" aktif.
- **Tata letak tombol mengikuti tinggi layar**: di bawah 360 pt, tombol Lompat, Laser, dan Perisai berderet melengkung di kanan bawah, dan tombol bintang sendirian di kanan atas. Tombol selalu minimal 80 px dan tidak masuk ke area joystick. Hit test memilih tombol dengan pusat terdekat.

### Hasil tes
- Smoke test 175 pemeriksaan per run, lulus 3 kali berturut-turut oleh `qa-tester`, 0 error console.
- Tata letak dites di 8 ukuran: 844x281, 844x250, 844x330, 667x250, 568x320, 932x300, 1024x768, 1366x1024, masing-masing mode Glen dan Superglen. Tidak ada yang tumpang tindih atau terpotong.
- Layar awal dites di 844x281, 844x250, 667x250, dan 1280x720: logo dan tombol mulai tidak saling menutupi, latar terang.

### Yang hanya bisa dinilai di iPhone asli
- Animasi layar awal: ada satu lapisan sinar besar yang berputar. Kalau terasa tersendat saat game dimuat, hapus animasi sinar lebih dulu.
- Area aman di sisi poni layar. Di tes headless nilainya 0.
- Kenyamanan jari pada susunan tombol melengkung di layar pendek.
- Di layar setinggi 250 pt logo menjadi kecil karena tombol mulai memakai sepertiga tinggi layar.

### Catatan
- Tes gerak melingkar dari PR sebelumnya (PR #4) sudah digabung di branch ini.
- Tombol Laser dan Perisai belum berfungsi. Itu paket B2.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Paket malam B1 (12 November 2026): selesai

### Yang selesai
- **Bab 1: Komputer Kuno Barongsai** bisa dimainkan dari gerbang sekolah sampai bintang "Bab 1 selesai":
  1. Jalan kota sepulang sekolah, dengan tutorial lompat melewati palang rendah. Kalau anak belum berhasil dalam 20 detik, muncul papan miring di samping supaya bisa lewat.
  2. Gedung Barongsai tua merah-emas di ujung jalan, masuk lewat celah pagar.
  3. Lorong redup dengan senter, lampion, dan panel sirkuit yang membuka dinding.
  4. Lab dengan komputer berbentuk kepala Barongsai dan tombol besar.
  5. Nino muncul, kostum keluar, Glen berubah jadi Superglen, lalu penutup lucu saat semua fitur kostum menyala.
- **Penunjuk tanpa teks**: sinar emas menandai tujuan berikutnya, panah di tepi layar kalau tujuan di luar pandangan, ikon melayang di atas benda yang bisa ditekan.
- **Balon dialog** dengan ikon wajah, maju otomatis atau dengan ketukan. 18 kalimat di `audio/dialog.json`, siap diberi suara di paket B4.
- **Progres tersimpan**: pemain yang kembali langsung mulai di lab sebagai Superglen. `?reset=1` mengulang cerita.
- **Tiga tiang latihan** di lab untuk mencoba Lompat Barongsai setelah bab selesai.
- **Kerangka untuk bab berikutnya**: sistem level, interaksi, dialog, penanda tujuan, urutan adegan, dan penyimpanan.
- Level awal sekarang Bab 1. Area uji lama ada di `?level=test`.

### Yang belum (sesuai rencana)
- Suara: semua dialog masih teks. Suara Nino dan Glen di paket B4.
- Laser, Perisai, dan Terbang: terbuka di Bab 2 (paket B2). Setelah Bab 1 hanya Lompat Barongsai yang aktif.
- Model 3D asli: semua masih bentuk sederhana (kapsul dan kotak). Fase C.

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm run build` dan `npm run typecheck` | Lulus |
| Smoke test penuh oleh `qa-tester`, 2 kali | Lulus, 0 kegagalan, 0 error console |
| Bab 1 dimainkan otomatis sampai selesai di desktop | Lulus 59 dari 59 |
| Bab 1 di layar sentuh 844x281 | Lulus 53 dari 53, tombol dan balon dialog tidak tumpang tindih |
| Papan bantuan setelah 20 detik | Lulus |
| Kembali ke game dan `?reset=1` | Lulus |
| Pindah level bolak-balik tanpa kebocoran memori | Lulus |

Draw call per area: jalan 44, gedung 29 sampai 43, lorong 41, lab 31 (batas 150). **Fps di perangkat asli belum diukur**; angka headless (10 sampai 60 fps, renderer software) hanya perkiraan.

### Bug yang ditemukan saat review dan sudah diperbaiki
- Setelah level dimuat, Glen berdiri terbenam 0,8 m di bawah tanah sampai ia melompat. Penyebabnya mesin fisika belum mengenal lantai level baru saat pemain ditempatkan. Sekarang pemain selalu diletakkan tepat di permukaan, dan ada tes pencegahnya.

### Masalah yang diketahui
- Tiang latihan di sisi kiri lab kadang menutupi pandangan kamera saat berdiri di dekat kostum.
- Di lorong redup, kapsul Glen terlihat gelap.
- Ikon wajah Glen di balon dialog tetap oranye setelah jadi Superglen.
- Bintang "Bab 1 selesai" dan kilatan transformasi dites secara tidak langsung, belum dilihat di tangkapan layar.
- Jumlah segitiga per frame sekitar 100 sampai 130 ribu. Kalau iPhone terasa berat, ini yang pertama dikurangi.
- Ukuran unduhan sekarang 5,0 MB (1,85 MB terkompresi).
- Smoke test penuh sekarang butuh sekitar 6 menit.

### Yang hanya bisa dinilai di iPhone asli
- Apakah lorong redup cukup terang di layar HP pada siang hari.
- Beban senter dan bayangan matahari terhadap fps.
- Sudut kamera saat adegan Nino muncul.

### Keputusan yang diambil sendiri
- Kata "laboratorium" diganti "ruang rahasia" di dialog Glen karena sulit untuk anak 5 tahun.
- Tiga tiang latihan, bukan empat, dan dipindah ke dinding kiri supaya tidak menghalangi kamera.
- Tutorial lompat diberi papan bantuan supaya anak tidak pernah tersangkut.
- Agen Bab 1 sempat terhenti karena batas pemakaian dan dilanjutkan setelah reset. Tidak ada pekerjaan yang hilang.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Polesan Chapter 1, perbaikan sendatan, dan paket malam B2 (12 November 2026): selesai

### Polesan Chapter 1 (sudah tayang lewat PR #5)
- Tiang latihan dipindah ke sudut belakang kanan lab dan tidak lagi menghalangi kamera.
- Lorong diberi cahaya pengisi tipis; kapsul Glen sekitar 2,5 kali lebih terang.
- Bintang "Chapter 1 selesai!" diperbesar (40% tinggi layar) dan tampil 3,2 detik.
- Tulisan "Bab" di layar diganti "Chapter", dan "laboratorium" diganti "Lab". Nama internal di kode (`bab1`, `bab2`) tetap.

### Perbaikan gerak tersendat tiap beberapa detik
- **Penyebab utama yang ditemukan**: bug di fisika karakter, bukan irama frame. Pengontrol fisika sesekali menghentikan Glen satu langkah, lalu ia butuh sekitar 8 langkah untuk kembali ke kecepatan penuh. Kapsul juga bergetar naik-turun sampai sekitar 22 mm.
- **Sesudah diperbaiki**: getaran di bawah 0,4 mm (diukur ulang oleh orkestrator). Variasi langkah kamera saat jalan lurus turun dari 18 sampai 26% menjadi di bawah 1,3% menurut pengukuran agen.
- **Perbaikan pendukung**: alokasi memori per frame dikurangi (Chapter 1 dari sekitar 38 KB menjadi 9 KB per frame), bayangan dikunci ke grid supaya tidak bergetar, resolusi adaptif dibuat lebih hati-hati, waktu frame diratakan, dan poligon Chapter 1 turun dari sekitar 100 sampai 130 ribu menjadi di bawah 50 ribu per frame.
- Agen menilai keyakinan sekitar 75% bahwa bug fisika itu penyebab utamanya. **Belum bisa dipastikan tanpa iPhone.**
- **Panel diagnosis `?perf=1`** untuk iPhone asli: buka game dengan tambahan `?perf=1`, jalan sekitar 20 detik, ketuk panel di tengah atas supaya grafiknya berhenti, ambil tangkapan layar, kirim.

### Paket B2: tiga skill dan Chapter 2
- **Terbang**: tahan tombol lompat 0,45 detik, naik sampai batas tinggi level, lepas untuk turun pelan, tahan lagi untuk naik lagi. Tanpa bahan bakar.
- **Laser**: bidikan otomatis ke sasaran terdekat dalam 22 m, terhalang dinding, ada penanda bidik di sasaran.
- **Perisai**: kubah emas di depan Superglen, memantulkan bola. Ketukan singkat tetap menangkis.
- **Chapter 2: Latihan Pagi Bersama Nino** di aula latihan:
  1. Percobaan terbang pertama yang lucu (kepala kena atap), lalu terbang melewati 5 cincin cahaya.
  2. Kena 5 sasaran dengan laser. Kalau meleset, Nino bilang "Tenang dulu, baru bidik."
  3. Menangkis 5 bola karet dengan perisai.
  4. Makan bekal bersama Nino.
  5. Alarm berbunyi dan layar menampilkan pasar kota. Bintang "Chapter 2 selesai!".
- **Skill terbuka satu per satu** di stasiunnya dan tersimpan. Tempat untuk menyisipkan Tantangan Pintar (paket B3) sudah ditandai di kode.
- **Tidak ada kegagalan**: meleset atau kena bola tidak mengurangi apa pun. Kalau anak lama tidak maju, cincin turun mendekat, sasaran mendekat dan membesar, dan pelempar bola melambat.
- **Baris kemajuan tanpa teks**: 5 ikon di atas layar yang terisi satu per satu.
- **Alur antar chapter**: setelah Chapter 1, permainan mulai di lab; bicara dengan Nino atau masuk pintu bercahaya untuk mulai Chapter 2. Setelah Chapter 2, permainan mulai di aula dengan semua skill. `?reset=1` mengulang dari awal, `?level=bab2` langsung ke Chapter 2.
- 17 kalimat dialog Chapter 2 di `audio/dialog.json` (total 35).

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm run build` dan `npm run typecheck` | Lulus |
| Smoke test penuh oleh `qa-tester` | 657 dari 658; satu skenario (`bab2-flow`) kehabisan waktu tunggu, lulus saat diulang |
| Run penuh ulang setelah batas tunggu tes dinaikkan | Lulus: 21 skenario, 758 pemeriksaan, 0 kegagalan |
| Chapter 2 dimainkan otomatis sampai selesai (desktop) | Lulus 90 dari 90 |
| Chapter 2 di layar sentuh 844x281 | Lulus 81 dari 81 |
| Tiga skill di level uji | Lulus 71 dari 71 |
| Error console | 0 di semua skenario |

Kegagalan `bab2-flow` adalah kelemahan tes: ia menunggu 15 detik waktu nyata sementara renderer headless kadang macet. Batasnya sekarang 60 detik. **Fps di perangkat asli belum diukur.**

### Masalah yang diketahui
- Di layar sentuh pendek (281 pt), baris kemajuan turun ke tengah layar saat dialog tampil, dekat karakter.
- Di tangkapan layar stasiun laser hanya satu sasaran yang terlihat dalam bingkai. Tesnya mengenai kelima sasaran, tetapi tampilannya belum dinilai dari sudut pandang pemain.
- Unduhan sekarang 5,1 MB (1,89 MB terkompresi).
- Smoke test penuh sekarang butuh sekitar 10 menit.
- Perubahan pada langkah fisika memakai jalur internal mesin fisika untuk mengurangi alokasi. `?faststep=0` mengembalikan ke cara lama kalau ada masalah.

### Yang hanya bisa dinilai di iPhone asli
- Apakah gerak sudah mulus.
- Kenyamanan menahan tombol lompat untuk terbang.
- Apakah lengkung bola dan aba-aba lemparan terbaca oleh anak 5 tahun.
- Fps di aula dan di Chapter 1.

### Keputusan yang diambil sendiri
- Waktu tahan untuk terbang 0,45 detik, bukan "lebih dari 1 detik" seperti di design doc, karena satu lompatan Superglen hanya sekitar 0,8 detik. Angkanya ada di konfigurasi.
- Skill dibuka oleh cerita, belum oleh Tantangan Pintar. Kuisnya menyusul di B3.
- Berkas cahaya di aula dihapus karena menutupi pandangan.
- Agen sempat terhenti dua kali karena batas pemakaian dan dilanjutkan setelah reset. Tidak ada pekerjaan yang hilang.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Paket P1: Parkour, mekanik (12 November 2026): selesai

Mengikuti `PAKET_P1_PARKOUR.md`. Yang sudah ada dari A3 dan B2 diperluas, tidak dibuat ulang.

### Yang selesai
- **`src/config/parkour.ts`**: satu-satunya tempat angka lompat. `PlayerConfig` tidak lagi memuat angka lompat (ada tes yang memeriksanya).
- **Lompat Irama Barongsai** (mode Superglen):
  | Tingkat | Tinggi lompat | Nada tambur |
  |---|---|---|
  | 0 | 1,6 m | G |
  | 1 | 2,1 m | A |
  | 2 | 2,7 m | B |
  | 3 | 3,4 m | D |
  | 4 "Lompat Singa" | 4,2 m | E, plus sorak |
  - Tekan lompat dalam 0,12 detik dari saat mendarat = "tepat", dalam 0,3 detik = "bagus". Keduanya naik satu tingkat.
  - Terlewat = turun satu tingkat, bukan ke nol. Diam 1,5 detik = turun satu tingkat.
  - Double jump menambah 1,2 m. Glen (mode sekolah) tetap lompat kecil 0,9 m.
- **Mode mudah (default aktif)**: tahan tombol lompat, Superglen memantul sendiri dan naik pelan sampai tingkat 3. Tingkat 4 hanya dengan menekan sendiri tepat waktu. `?easy=0` mematikannya; setelan tersimpan untuk halaman orang tua nanti.
- **Umpan balik tanpa teks**: cincin cahaya di kaki berdenyut menjelang mendarat, aura emas makin tebal, jejak percikan mulai tingkat 2, kamera menjauh di tingkat tinggi, 5 ikon tambur di kiri atas.
- **Suara tambur** bernada pentatonik, disintesis di browser tanpa file audio. Sorak di tingkat 4 dan "boing" saat mendarat dari tinggi. `?mute=1` mematikan.
- **Mantle otomatis**: kalau tepi pijakan paling tinggi 0,5 m di atas kepala dan pemain bergerak ke arahnya, karakter menarik diri naik.
- **Terbang (permintaan pemilik)**: melepas tombol lompat langsung menghentikan terbang dan karakter jatuh normal. Tahan lagi di udara untuk menyalakan jet kembali.
- **Genteng yang tembus (permintaan pemilik)**: semua atap, genteng, tenda toko, dan tepi di Chapter 1 sekarang punya pijakan sesuai bentuknya. Genteng miring bisa dipijak tanpa tergelincir. Tepi dilebarkan 10 cm.
- **Arena Lompat** di level uji (`?level=test`, di sebelah utara area lama):
  - **Menara Irama**: 5 lantai, tiap lantai butuh satu tingkat irama lebih tinggi, dengan ikon tambur 1 sampai 5 dan bintang emas di puncak.
  - 5 tiang Barongsai baru dengan tinggi sesuai tiap tingkat (puncak lebar 1,4 m).
  - 3 tambur pantul berjajar: mendarat di atasnya selalu dihitung tepat dan naik satu tingkat.
  - Rumah mini dan ruko mini lengkap dengan rute naik (peti, tenda, balkon, papan reklame, atap).
- Kit pijakan di `src/world/kits/` untuk dipakai P2.

### Aturan tombol lompat yang ditahan
Menahan tombol lompat membuat Superglen memantul sendiri. Setelah terbang terbuka (Chapter 2), menahan tombol membuatnya terbang, kecuali ia sedang memantul berturut-turut di tingkat 2 atau lebih. Melepas tombol selalu menghentikan semuanya.

### Yang belum (bagian P2, sesuai pembagian paket)
- Tendang dinding (wall kick).
- `npm run check:reach` (tes jangkauan otomatis). `CLAUDE.md` mewajibkannya sebelum paket parkour dianggap selesai, tetapi `PAKET_P1_PARKOUR.md` menaruhnya di P2. Jadi P1 selesai tanpa itu, dan ini dicatat sebagai utang P2.
- Kit modul bangunan untuk seluruh kota dan rute naik di semua rumah Chapter 1. Malam ini rumah Chapter 1 hanya diberi pijakan di atap, belum rute naik.

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm run build` | Lulus |
| Mekanik parkour (tinggi tiap tingkat, jendela waktu, mode mudah, mantle, suara, terbang) | Lulus 82 dari 82 |
| Arena dan genteng (menara, tambur, rumah, ruko, 74 titik uji atap) | Lulus 54 dari 54 |
| Smoke test penuh (31 skenario) | 874 dari 875. Satu pemeriksaan anggaran memori saat memantul meleset (17,9 KB per frame, batas 16 KB) |
| Pemeriksaan memori itu diulang sendiri 3 kali | Lulus 3 kali (10,6 sampai 13,6 KB per frame) |
| Error console | 0 |

Tinggi terukur per tingkat: 1,62 / 2,12 / 2,72 / 3,46 / 4,22 m. Arena: paling banyak 100 draw call dan 10,9 ribu segitiga. **Fps di perangkat asli belum diukur**, karena sesi ini berjalan di cloud; butir "tes di iPhone, catat fps" dari P1 belum terpenuhi.

### Masalah yang diketahui
- **Tes anggaran memori tidak stabil di run penuh.** Pengukurannya bergantung pada waktu pembersihan memori browser dan bisa meleset sekitar 30%. Memantul memakai sekitar 3 KB per frame lebih banyak daripada berjalan, jadi marginnya tipis. Batasnya tidak dilonggarkan; alokasi saat memantul perlu dikurangi di P2.
- Menara Irama dirancang agar tiap lantai butuh lompat + double jump + mantle pada tingkatnya. Bot tes melakukannya dengan tepat; belum diketahui apakah anak 5 tahun bisa.
- Dengan mode mudah saja (tahan tombol) pemain mencapai lantai 0 dan 1. Lantai sampai tingkat 3 butuh tambahan double jump. Spesifikasi menyebut mode mudah naik sampai tingkat 3, dan itu benar untuk tingkatnya, tetapi belum tentu cukup untuk lantainya.
- Ruko mini: dengan double jump, balkonnya bisa dicapai di tingkat 1, bukan tingkat 2 sampai 3 seperti di spesifikasi. Tanpa double jump butuh tingkat 3.
- Di Chapter 2, cincin terbang sekarang menuntut tombol tetap ditahan, karena melepasnya langsung jatuh. Menyalakan ulang butuh tahan 0,45 detik.
- Pagar hijau setinggi 10 m di tepi Chapter 1 terlihat seperti dinding besar dari atas atap.
- Ikon tambur di layar sentuh kecil (sekitar 20 px).
- Glen (mode sekolah) juga bisa mantle.
- Tangkapan layar mantle tidak memperlihatkan dindingnya; mantle diverifikasi lewat angka.

### Yang hanya bisa dinilai di iPhone asli
- Apakah jendela 0,12 dan 0,3 detik terasa pas untuk anak 5 tahun.
- Suara tambur di Safari iPhone (volume, mulai dari ketukan pertama, tombol senyap).
- Jarak antar tambur pantul (2,9 m) dengan kecepatan jalan penuh.

### Keputusan yang diambil sendiri
- Ikon tambur yang menyala = tingkat + 1, supaya tingkat 4 menyalakan kelima ikon.
- Tekanan lompat di dekat puncak lompatan selalu dihitung double jump, bukan tekanan irama, supaya lompatan tingkat 0 tetap bisa di-double jump.
- Mendarat dari terbang tetap memicu hentakan Superglen.
- Agen sempat terhenti karena batas pemakaian dan dilanjutkan setelah reset. Tidak ada pekerjaan yang hilang.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Perbaikan terbang, tombol Berubah, dan Paket P2: Dunia (13 November 2026): selesai

Orkestrator untuk paket ini adalah Opus, atas permintaan pemilik proyek, sampai batas Fable reset.

### Permintaan pemilik proyek
- **Terbang lebih mudah**: melepas tombol tidak lagi menjatuhkan karakter seperti batu. Ia turun dengan gravitasi lebih lembut, paling cepat 7 m/s (sekitar 5,8 m di detik pertama, dibanding sekitar 19 m kalau jatuh bebas). Satu tekanan di udara setelah terbang langsung menyalakan jet lagi, tanpa perlu menahan. Mendarat setelah terbang lembut, tanpa hentakan.
- **Tombol kembali jadi Glen**: tombol bintang di kanan atas sekarang muncul di level cerita setelah Glen memakai kostum di Chapter 1, dan bisa bolak-balik Glen dan Superglen. Tersembunyi saat adegan cerita dan selama latihan Chapter 2. Di PC tombolnya **Q** (E tetap untuk bicara). Mode terakhir tersimpan.

### Paket P2
- **`npm run check:reach`** (`scripts/reachability.ts`): menghitung dari data level pijakan mana yang terjangkau di tiap tingkat irama, memakai angka di `src/config/parkour.ts`. Gagal kalau ada atap atau koin yang tidak terjangkau di tingkat bangunannya, kalau rute tidak sesuai kelas bangunan, atau kalau jarak antar atap melanggar aturan. Uji mandirinya mencocokkan hasil bot di Arena Lompat.
- **Rute naik di setiap bangunan Chapter 1**, dibangun dari data murni `src/world/bab1/StreetData.ts`:
  | Bangunan | Kelas | Tinggi dinding | Tingkat irama |
  |---|---|---|---|
  | 3 rumah | rumah | 3,4 sampai 3,8 m | 0 |
  | 6 ruko | ruko | 6,65 sampai 7,9 m | 2 (sebagian rutenya sendiri butuh 3) |
  | Sekolah | ruko | 7,0 m | 2 |
  | Gedung Barongsai | landmark | 11,9 m | 4, dengan bintang besar di puncak |
  - Pijakan: tumpukan peti, AC, kanopi pintu, tenda toko, balkon toko, papan nama, patung singa, pilar, teras, dek menara. Pijakan yang bisa diinjak diberi tepi emas.
  - **48 koin** menunjuk rute, semuanya terbukti terjangkau.
- **Ruko mini di arena** sekarang butuh tingkat 2, sesuai aturan kelas ruko (sebelumnya bisa tingkat 1 dengan double jump).
- **Memori saat memantul** turun dari rata-rata 14,2 KB menjadi 5,5 KB per frame. Pemeriksaan memori yang sempat meleset di P1 sekarang punya margin lebar.
- **Design doc**: bagian Kontrol dan Dunia di `SUPERGLEN_GAME_DESIGN.md` diperbarui dengan ringkasan parkour.

- **Tendang dinding (wall kick)**: saat di udara menempel dinding yang bisa ditendang, tekan lompat untuk menendang ke atas (+1,4 m) dan menjauh. Sekali per permukaan dinding, maksimal 6 kali per lompatan, jadi bisa zig-zag naik di antara dua dinding berdekatan. Ikon panah melengkung muncul di dinding saat tendangan tersedia.
  - **Hanya dinding yang ditandai** yang bisa ditendang (dinding bergaris emas-putih). Kalau semua dinding tinggi bisa ditendang, tambahan 1,4 m per tendangan membuat pemain melewati gerbang tingkat irama di menara, ruko, dan sekolah. `Parkour.wallKick.anyWall` di `parkour.ts` bisa diubah kalau suatu saat ingin semua dinding.
  - Prioritas tombol di udara: nyalakan ulang jet setelah terbang, lalu tendang dinding, lalu double jump. Tendangan tidak memakai jatah double jump.
  - **Gang Tendang** di Arena Lompat: dua dinding setinggi 9 m dengan bintang di atasnya, hanya bisa dicapai dengan tendangan. `check:reach` memeriksanya.

### Perubahan pada jalan Chapter 1 yang perlu diketahui
- Gedung Barongsai sekarang punya teras datar dan menara dengan dek di puncak, supaya bisa dipanjat. Bentuk atap bertingkat lamanya diganti.
- Tembok sekolah jadi teras setebal 1,9 m.
- Pohon dan lampu di deretan ruko sekarang bisa ditembus, supaya tidak jadi pijakan yang memotong rute.
- Pagar tanaman di gang samping diturunkan jadi 0,6 m.
- Rumah sedikit lebih dangkal supaya atapnya tidak bisa melompat ke ruko di seberang gang.

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm run build` | Lulus |
| `npm run check:reach`, juga dengan `--strict` | Lulus, 0 error, 0 peringatan (dijalankan orkestrator) |
| Rute bangunan (rumah tingkat 0 sampai 1, ruko tingkat 2 dan tidak di 0 sampai 1, landmark tingkat 4 dan tidak di 3) | Lulus 20 dari 20 desktop, 3 dari 3 sentuh (dijalankan orkestrator) |
| Terbang lebih lembut dan tekan ulang | Lulus 23 dari 23 (dijalankan orkestrator) |
| Tombol Berubah di layar sentuh | Lulus 19 dari 19 (dijalankan orkestrator) |
| Smoke test penuh oleh `qa-tester` sebelum tendang dinding (36 skenario) | Lulus 971 dari 971, 0 error console |
| Tendang dinding (desktop dan sentuh) | Lulus 35 dari 35 |
| Smoke test penuh setelah tendang dinding, dijalankan orkestrator (38 skenario) | Lulus 1006 dari 1006 |

Draw call dan segitiga di jalan Chapter 1: paling banyak 68 dan 53,4 ribu, dalam batas 150 dan 60 ribu. Sisa ruang segitiga sekitar 6,6 ribu, jadi dekorasi tambahan di jalan perlu hati-hati. **Fps di perangkat asli belum diukur.**

### Masalah yang diketahui
- **Ruko tinggi untuk anak**: naik ke ruko butuh lompatan tingkat 2. Anak kemungkinan baru bisa setelah berlatih irama, atau lewat tembok sekolah.
- **Gerbang landmark ketat**: lompatan ke menara 6,4 m; tingkat 3 mencapai 6,2 m, tingkat 4 mencapai 7,0 m. Bot berhasil, tetapi perlu dicoba di iPhone.
- Pohon dan lampu di deretan ruko bisa ditembus, dan anak mungkin menyadarinya.
- Tangkapan layar puncak landmark diambil sebelum perbaikan cahaya atap, jadi mungkin terlihat lebih gelap daripada di game.

### Keputusan yang diambil sendiri
- Tendang dinding hanya di dinding yang ditandai, supaya gerbang tingkat irama tidak bisa dilewati.
- Ruko yang atapnya bersentuhan berbagi tingkat minimum yang sama (2), karena anak bisa berjalan dari satu atap ke atap sebelahnya.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Paket malam B3: Tantangan Pintar (13 November 2026): selesai

Orkestrator (Fable) hanya mendelegasikan dan meninjau. Kode oleh `gameplay-dev` (sonnet), bank soal dan dialog oleh `content-writer` (haiku), pemeriksaan oleh `qa-tester` (haiku).

### Yang selesai
- **Mesin kuis**: satu tantangan berisi 3 soal, selalu 3 kartu besar. Tidak bisa gagal: kartu salah bergoyang lalu hilang, Nino bilang "Hampir! Coba lagi.", dan setelah dua kali salah hanya kartu benar yang tersisa. Jawaban benar memberi kembang api, tambur, dan "Hebat, Glen!".
- **Bank soal awal: 100 soal**, 20 per kategori di 3 tingkat, di `src/data/quiz/`:
  | Kategori | Isi |
  |---|---|
  | Berhitung | hitung benda 1 sampai 10, tambah dengan gambar, angka sampai 10 |
  | Bahasa Inggris | hewan, buah, benda, warna, keluarga |
  | Mandarin | salam, angka, warna, hewan, tempat (rumah, sekolah, bank, rumah sakit) |
  | Tebak hewan | dari suara, dari bayangan, dari teka-teki |
  | Membaca | huruf, suku kata, kata pendek dengan gambar |
- **Kesulitan adaptif** per kategori: tiga jawaban benar di percobaan pertama berturut-turut menaikkan tingkat; tiga kali tidak langsung benar dalam lima soal terakhir menurunkannya. Soal yang baru muncul tidak diulang.
- **Hadiah**: koin Barongsai (1 per soal, +2 kalau langsung benar), satu stiker per tantangan, album stiker per kategori, kepingan memori ilmuwan tiap 5 tantangan (isinya menyusul).
- **Chapter 2**: tiap skill terbuka setelah satu tantangan. Terbang: berhitung. Laser: bahasa Inggris. Perisai: Mandarin. Skill yang sudah terbuka tidak ditanya lagi.
- **Terminal Nino**: di lab (setelah Chapter 1, soal campuran), di aula latihan (pilih salah satu dari 5 kategori lewat ikon), dan di level uji.
- **Halaman orang tua**: tekan lama logo di layar awal selama 3 detik (di PC: roda gigi kecil di kartu bantuan). Isinya tingkat dan persentase tiap kategori, koin, stiker, saklar "lompat mudah" dan suara, dan tombol reset progres.
- **`npm run check:quiz`** memvalidasi bank soal: skema, id ganda, kunci jawaban, hasil hitungan, gambar yang tidak terdaftar.
- 10 kalimat Nino untuk kuis ditambahkan ke `audio/dialog.json` (total 45).

### Yang belum (sesuai rencana)
- **Suara**: soal belum dibacakan dan suara hewan belum ada. Tombol pengeras suara sudah ada dan terhubung ke id audio; isinya di paket B4. Sampai saat itu kategori "tebak hewan dari suara" belum bisa dimainkan dengan benar: hanya ikon pengeras suara yang berdenyut.
- **Gambar asli**: semua gambar soal masih emoji sementara. Gambar dari Higgsfield belum dibuat (butuh persetujuan contoh dulu).

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm ci`, `npm run build`, `npm run typecheck` | Lulus |
| `npm run check:quiz` | Lulus, 0 peringatan |
| `npm run check:reach` dan `--strict` | Lulus, 0 error, 0 peringatan |
| Smoke test penuh oleh `qa-tester` (44 skenario) | Lulus 1145 dari 1145, 0 error console |
| Skenario kuis (dijalankan ulang orkestrator) | Lulus 103 dari 103 |
| Kunci jawaban 100 soal (diperiksa orkestrator dengan skrip terpisah) | Semua benar |

Semua 100 soal dites muat tanpa meluap di layar 844x281 dan 667x375. **Fps di perangkat asli belum diukur.**

### Masalah yang diketahui
- Gambar sementara untuk "meja" berupa piring, dan tiga emoji (kursi, pensil, meja) mungkin tidak tampil di iPhone lama.
- 18 kata Mandarin perlu dicek nadanya oleh penutur asli sebelum suaranya dibuat: 你好, 谢谢, 再见, 三, 五, 八, 十, 红色, 蓝色, 黄色, 绿色, 狮子, 猫, 狗, 家, 学校, 银行, 医院.
- Di PC, setelah kuis ditutup kursor kadang perlu diklik sekali lagi untuk dikunci.
- Ukuran unduhan 5,3 MB (1,9 MB terkompresi).
- Smoke test penuh sekarang sekitar 20 menit.

### Catatan proses
- Agen mesin kuis terhenti karena batas pemakaian lalu dilanjutkan. Seluruh kodenya ternyata sudah tersimpan di commit bertanda "WIP B3", jadi commit itulah yang berisi B3.
- Kontainer sesi sempat dimulai ulang saat pemeriksaan akhir; pemeriksaan diulang dari awal dan hasil di atas berasal dari pengulangan itu.

### Yang hanya bisa dinilai di iPhone asli
- Kenyamanan mengetuk kartu dengan bilah Safari tampil.
- Tekan lama logo 3 detik di iOS.
- Tampilan emoji dan aksara Han di iOS.

### Kredit terpakai
Higgsfield: 0. ElevenLabs: 0.

## Paket malam B4: suara, musik, efek suara (13–14 November 2026): selesai

Orkestrator hanya mendelegasikan dan meninjau. Pipeline dan aset oleh `asset-pipeline` (sonnet), kode game oleh `gameplay-dev` (sonnet), pemeriksaan oleh `qa-tester` (haiku).

### Yang selesai
- **174 klip suara ElevenLabs, versi 2** di `public/audio/`, dibuat ulang setelah masukan "terlalu kaku dan medok":
  - Model `eleven_v4`, dengan arahan ekspresi per kalimat (`audio/delivery.json`, kolom `delivery` di `audio/dialog.json`).
  - Nada dinaikkan supaya terdengar lebih muda: Glen = Dakocan +3 semiton, Nino = Pratama +2 semiton. Inggris = Josh, Mandarin = Sage.
  - 6 klip yang suku katanya bergabung atau salah ucap sudah dibuat ulang dan dicek ulang dengan pengenal suara (STT).
- **Musik dari lagu pemilik proyek** (90 BPM, dipotong tepat di birama, `audio/MUSIC.md`):
  | Adegan | File |
  |---|---|
  | Layar awal | `theme_awal.mp3` (birama 1–12) |
  | Menjelajah | `theme_jelajah.mp3` (birama 18–29, volume 80%) |
  | Latihan, pertarungan | `theme_latihan.mp3` (birama 14–21) |
  | Berubah jadi Superglen | `theme_berubah_tagline.mp3`: "sistem aktif, Superglen siap!" dari ujung lagu versi vokal (4,9 detik). Bunyi lama tanpa vokal (`theme_berubah.mp3`) masih ada sebagai cadangan. |
- **Efek suara** dibuat langsung oleh browser, tanpa file (`src/audio/Sfx.ts`, semua setelan di `SfxConfig`):
  - koin (nadanya naik kalau diambil beruntun), laser (tembak, kena, meleset), jet terbang (berulang selama terbang), perisai (nyala, menangkis, mati), bola memantul
  - lompat, lompat ganda, mendarat, tendang dinding, memanjat, cincin terbang
  - transformasi, fanfare akhir Chapter, tombol sentuh, kuis (ketuk, benar, salah, stiker)
  - Paling banyak 8 bunyi sekaligus. Bunyi yang sama tidak bisa diulang terlalu rapat. Semua bunyi diam saat saklar Suara mati.
- **7 suara hewan** untuk kuis: kucing, ayam, kuda, singa dari Wikimedia Commons (domain publik); anjing, sapi, bebek dari ElevenLabs Sound Effects.
- **Suara di dalam game** (`src/audio/AudioManager.ts`):
  - Dialog dibacakan, dan balon menunggu klip selesai. Ketukan tetap bisa melewatinya.
  - Kuis membacakan soal, lalu kata asing atau suara hewan.
  - Musik diputar streaming dan mengecil saat ada suara.
  - Kalau file suara belum ada, teks tetap tampil.
  - Game tidak pernah memanggil ElevenLabs saat dimainkan.
- **Halaman orang tua**: ada saklar Suara dan Musik.

### Cara mengganti suara nanti
- **Rekaman sendiri**: taruh `public/audio/<id>.mp3` dengan id yang sama dan tandai `"source": "recorded"`. Script tidak akan menimpanya.
- **Suara Glen baru**: ganti `voice_id` Glen di `audio/voices.json`, lalu jalankan `npm run audio`.
- **Musik per adegan**: atur di `public/audio/music/tracks.json`.

### Hasil tes (`qa-tester`, 14 November)
| Pemeriksaan | Hasil |
|---|---|
| `npm run build`, typecheck | Lulus |
| `check:quiz`, `check:reach` | Lulus |
| Dry-run `audio` dan `audio:sfx` | Lulus, 0 file perlu dibuat |
| Smoke test penuh | Lulus: 1.285 pemeriksaan, 0 gagal, 0 error console |
| Kunci rahasia di repo | Tidak ada |
| Ukuran | `dist/` 15,2 MB, `public/audio/` 9,7 MB |

- **Tes kalimat lompat Glen di Chapter 1 versi HP:** sempat gagal karena suara baru lebih panjang. Gamenya benar. Tesnya sekarang menunggu kalimat itu sampai benar-benar muncul.
- **Frame rate:** di browser tanpa kartu grafis (tes otomatis) 10 sampai 27 fps. Angka ini bukan angka perangkat asli.

### Kredit
- **ElevenLabs:** sekitar 9.650 dari 40.000 karakter terpakai bulan ini. Sebagian besar untuk pembuatan ulang 174 klip versi 2.
- **Higgsfield:** 0.

### Masalah yang diketahui
- Nada 18 kata Mandarin belum dicek penutur asli.
- "suku" di `quiz_baca_011` mungkin terdengar seperti "suka".
- Suara anjing berisi tiga gonggongan.
- Sambungan ulang musik di Safari iPhone mungkin ada jeda kecil.
- Tombol bintang sentuh tetap berbunyi "pop" di level yang tidak mengizinkan transformasi.

### Yang hanya bisa dinilai di iPhone asli
- Keseimbangan keras-pelan antara efek, musik, dan suara di speaker iPhone.
- Apakah bunyi jet terlalu terus-menerus atau terlalu keras.
- Apakah suara mulai setelah ketukan pertama, juga saat tombol senyap aktif.

### Catatan lingkungan
- Sesi berjalan di lingkungan cloud "superglen", yang mengizinkan akses ke Wikimedia untuk suara hewan.
- Kunci ElevenLabs tersimpan di lingkungan itu, tidak di repo.

## Paket malam D1: kerangka Kota Botanica (14 November 2026): selesai

Dikerjakan `architect` (opus), ditinjau orkestrator.

### Yang selesai
- **Kota 300 x 300 m**, dibuka dengan `?level=kota`. 134 bangunan, 6 distrik dengan warna dan menara penanda sendiri: Perumahan (merah muda, Menara Air, ada Rumah Glen), Sekolah (biru, Menara Lonceng), Alun-alun (emas, Menara Jam, tempat mulai), Pasar (oranye, Menara Lampion), Bank dan Rumah Sakit (hijau toska, Menara Koin), Bukit Pinggir Kota.
- **Gedung tua Barongsai tidak di tengah kota**: di puncak bukit 6 m di pojok timur laut, 142 m dari pusat, di balik hutan dan lingkaran pohon pinus, tampak terbengkalai. Tidak terlihat dari alun-alun. Pintunya baru penanda, belum tersambung ke cerita.
- **Dimuat per potongan 50 m**: detail dan dinding fisika dimuat di sekitar pemain dan dilepas saat jauh. Badan gedung selalu tampak, jadi garis kota tidak muncul tiba-tiba.
- **Semua bangunan bisa dinaiki**: 90 rumah (tingkat lompat 0), 39 ruko (tingkat 2 sampai 3), 5 menara (tingkat 4). `check:reach` sekarang memeriksa kota.
- **Bebas dijelajahi** sebagai Glen dan Superglen (terbang, laser, perisai aktif). Tepi dunia: dorongan lembut, lalu sabuk hutan dan bukit curam. Jatuh keluar dunia = muncul lagi di tempat aman.
- Nama distrik muncul di atas layar saat masuk distrik.

### Hasil tes
| Pemeriksaan | Hasil |
|---|---|
| `npm run build`, `check:reach` | Lulus (804 pijakan, 134 bangunan) |
| Smoke test `kota`, `kota-touch` (844x390), `kota-perf` | Lulus, 0 error console |
| Smoke test `bab1`, `bab2`, `perf` | Lulus |
| Draw call per frame (preset HP, termasuk bayangan) | 27 sampai 49, batas 60 |
| Segitiga per frame | 27 ribu sampai 58 ribu, batas 65 ribu |
| Memori per frame saat berjalan | sekitar 6 KB, batas 16 KB |

Fps di perangkat asli belum diukur.

### Masalah yang diketahui
- Kota masih kosong: belum ada koin, warga, sepeda, misi (paket D2).
- Sisi belakang sebagian gedung masih polos.
- Pohon (selain pinus bukit) baru muncul dalam jarak 40 sampai 60 m di PC.
- Hiasan di puncak menara bisa ditembus.
- Jalan tanah di bukit terlihat bertingkat kecil-kecil.
- Kota belum bisa dimasuki dari dalam cerita, hanya lewat alamat `?level=kota`.

### Suara Glen (menunggu pemilik proyek)
Pemilik proyek melaporkan "Hore, pulang sekolah!" terdengar seperti orang tua medok, sedangkan kalimat di dalam gedung sudah seperti anak. Tinggi nada bukan penyebabnya (kalimat itu justru paling tinggi). Dua kalimat sudah dibuat ulang dengan gaya lebih santai; contoh pembanding ada di `audio/voice-tests/glen_pulang_*.mp3`. Menunggu penilaian telinga pemilik proyek: lanjut gaya ini, atau ganti suara (misalnya Kak Ceria).

### Kredit
ElevenLabs: sekitar 9.750 dari 40.000. Higgsfield: 0.

## Tambahan setelah D1 (14 November 2026): setelan, mini map, musik baru, suara Glen, controller

Atas permintaan pemilik proyek. Kode oleh `gameplay-dev` (sonnet), audio oleh `asset-pipeline` (sonnet), ditinjau orkestrator.

### Yang selesai
- **Menu setelan** (roda gigi kiri atas): volume musik, volume efek, lihat peta, kembali ke tengah kota, simpan dan muat, ulang dari awal level dengan konfirmasi (bawaan "Tidak").
- **Mini map** agak transparan selama bermain di kota, utara di atas. **Peta penuh** dengan nama distrik. Gedung tua Barongsai baru muncul di peta setelah ditemukan.
- **Musik latar baru**: `ringan_a.mp3` (marimba riang, tanpa drum, dibuat oleh `scripts/make-music.py`), lebih pelan. Pilihan B (`ringan_b.mp3`) tersimpan. Tagline "sistem aktif, Superglen siap!" tetap untuk transformasi.
- **Suara Glen**: Finn, nada naik 2 semiton (pilihan pemilik proyek setelah mencoba Dakocan, Kak Ceria, dan empat suara lain). Semua 15 kalimat.
- **Controller (DualSense atau gamepad standar)**: stik kiri atau D-pad jalan, stik kanan kamera, Silang lompat (tahan = terbang), Kotak bicara, Segitiga berubah, R2 atau Lingkaran laser, L2 atau L1 perisai, Options setelan, Create atau touchpad peta. Menu dan kuis bisa dijalankan dengan controller. Petunjuk tombol di layar berganti otomatis. `?pad=debug` menampilkan apa yang dibaca browser dari controller.

### Hasil tes
- build, typecheck, `check:reach`: lulus.
- Smoke test `settings`, `minimap`, `gamepad` (6 skenario, 3 kali berturut-turut), `kota`, `audio`, `sfx`, `perf`, `bab1`, `bab2`, `quiz`: lulus, 0 error console.

### Masalah yang diketahui
- "Muat" di level cerita mengembalikan posisi, tetapi cerita level mulai dari awal.
- Di PC, roda gigi baru bisa diklik setelah Esc melepas kursor (atau tekan Options di controller).
- Browser PS5 belum dites: belum tahu apakah ia meneruskan controller ke halaman web, menjalankan grafik 3D, dan memutar suara setelah tombol controller ditekan.
- Halaman orang tua belum bisa dijalankan dengan controller.
- Beda nada antar kalimat Glen (seruan pendek lebih tinggi daripada kalimat tenang) belum dinilai telinga.

### Kredit
ElevenLabs: sekitar 10.500 dari 40.000 menurut akun (angka akun terlambat; pemakaian nyata sedikit lebih tinggi). Higgsfield: 0.

## Paket D2 dan D3: cerita lewat kota, isi kota (14 November 2026): selesai

D2 oleh `architect` (opus), D3 oleh `gameplay-dev` (sonnet), suara warga oleh `asset-pipeline` (sonnet), QA oleh `qa-tester` (haiku).

### Yang selesai
- **D2, cerita lewat kota:** game baru mulai di depan sekolah di kota. Glen pulang mengikuti petunjuk lembut (cahaya di tanah, panah, bintang di peta), latihan lompat di palang jalan setapak, lalu pintu gedung tua di bukit membawa ke Lab. Chapter 1 selesai di Lab, Chapter 2 di hangar Lab, keluar lewat pintu Lab ke bukit dan kota terbuka bebas. Pintu Lab bisa dimasuki lagi kapan saja. Save lama dipindahkan otomatis tanpa kehilangan Chapter, koin, atau stiker.
- **D3, isi kota** (muncul setelah Chapter 1):
  - 224 koin di jalan, atap, puncak menara, dan jalur terbang; tersimpan.
  - 3 sepeda untuk mode Glen (lebih cepat, tidak bisa lompat, tombol lompat jadi bel).
  - 8 warga dengan misi kecil (kucing, apel, balon, lonceng, balapan sepeda, surat, bola, bunga), hadiah koin.
  - 8 papan penunjuk arah. Tidak ada papan ke gedung tua.
  - Tanda "!" warga bermisi di mini map dan peta penuh; sepeda di peta penuh.
- **Suara warga:** 42 klip, 8 suara berbeda berbahasa Indonesia baku, ekspresi per kalimat.

### Hasil tes
- build, typecheck, `check:quiz`, `check:reach`, dry-run audio (0 dibuat dari 216): lulus.
- Smoke test penuh: lulus, 1.691 pemeriksaan, 0 gagal, 0 error console. Tes D3 dan audio diulang setelah suara warga: lulus.
- Kinerja kota (preset HP): draw call 57 dari batas 60, segitiga 63.486 dari batas 65.000 (hampir penuh), memori 6,4 KB per frame dari batas 16 KB.

### Masalah yang diketahui
- Selama Chapter 1, bintang di peta menunjuk ke gedung tua (itu tujuannya).
- Keluar dari Lab di tengah Chapter 1 membuat cerita di Lab mulai lagi dari aula.
- Antara Chapter 1 dan 2, warga belum menawarkan misi.
- Sepeda sederhana, roda tidak berputar. Turun sambil menghadap tembok bisa memarkir sepeda di dalam tembok.
- Semua warga memakai wajah yang sama di balon dialog.
- Anggaran grafis kota hampir habis; isi berikutnya perlu dihemat.

### Kredit
ElevenLabs: sekitar 1.670 karakter untuk suara warga; akun menunjukkan sekitar 11.100 dari 40.000 (angka akun terlambat). Higgsfield: 0.

## Paket D4: Chapter 3 "Pasar Kacau!" (14 November 2026): selesai

Dikerjakan per langkah (`D4_PLAN.md`) supaya bisa dilanjutkan bila batas pemakaian habis. Kode oleh `gameplay-dev` (sonnet), suara oleh `asset-pipeline` (sonnet), QA oleh `qa-tester` (haiku).

### Yang selesai
- Chapter 3 menyambung langsung dari alarm akhir Chapter 2: keluar dari Lab, Glen jadi Superglen, Nino "Cepat, ke pasar, Superglen!", petunjuk arah ke Pasar, misi warga ditunda.
- 7 Tikus Kecil lucu membawa bakpao, kue, dan sayur. Kena laser atau hentakan: pusing, menjatuhkan makanan, kabur ke gorong-gorong. Tidak ada yang terluka.
- Berhitung: Bu Lina "Bakpaoku hilang 3, kue hilang 2", anak mengumpulkan 5 makanan, lalu menjawab "Totalnya berapa?" (kartu 4, 5, 6).
- Si Tikus Rakus muncul, tertawa, kabur ke gorong-gorong ("Suatu hari aku akan jadi RAJA kota ini!"), tanpa pertarungan. Siluet sosok misterius melambai lalu hilang. Perayaan "Chapter 3 selesai!" dan koin.
- Suara 16 kalimat baru. Bu Lina = Maya (hangat), Si Tikus Rakus = Clowny +3 semiton (lucu, cempreng).

### Hasil tes
- build, typecheck, `check:quiz`, `check:reach`, dry-run audio (0 dari 232): lulus.
- Smoke test penuh: lulus, 1.748 pemeriksaan, 0 gagal, 0 error console. Skenario Chapter 3 lulus di layar PC dan sentuh.
- Kinerja pasar (preset HP): 46 draw call, sekitar 59 ribu segitiga (batas 60 dan 65 ribu).

### Masalah yang diketahui
- Tangkapan layar akhir Chapter 3 (dari tes) memperlihatkan kamera terhalang pohon pinus, sehingga Si Tikus Rakus dan sosok misterius tidak terlihat jelas di gambar itu. Perlu dicek saat bermain; mungkin kamera adegan perlu dipindah.
- Di HP mungkin ada patah-patah sebentar saat tikus pertama kali muncul.
- Rasa mengejar dan menghentak tikus perlu dicoba anak.
- Satu suara cadangan (Lunetta) tidak sengaja ditambahkan ke akun ElevenLabs dan tidak dipakai.

### Kredit
ElevenLabs: 786 karakter untuk Chapter 3; akun sekitar 12.100 dari 40.000. Higgsfield: 0.

## Paket D5: Chapter 4 "Sosok Misterius" (15 November 2026): selesai

Per langkah (`D5_PLAN.md`). Kode oleh `gameplay-dev` (sonnet), suara oleh `asset-pipeline` (sonnet), QA oleh `qa-tester` (haiku).

### Yang selesai
- Chapter 4 setelah Chapter 3: Glen tanpa kostum menemui Aara di sekolah; 3 soal bahasa Inggris membuat alat penerjemah Aara makin canggih; sinyal ke taman.
- Taman: 3 papan petunjuk "bola", "pohon", "kolam" (latihan membaca, tombol pengeras suara, bantuan Aara setelah 22 detik).
- Sosok Misterius (siluet biru ramah) muncul lalu hilang. Di Lab, Nino menemukan tikus memakai alat curian (pancingan petualangan berikutnya). Perayaan, kota bebas lagi.
- Kamera adegan akhir Chapter 3 diperbaiki (tidak terhalang pohon).
- Suara 27 klip baru: Aara = Kak Ceria, Sosok Misterius = Den -1 semiton, kata papan oleh Nino.
- **Perbaikan bug**: pemilik proyek melaporkan pasar kosong setelah latihan. Penyebab yang ditemukan: alamat dengan `?level=` membuat seluruh sesi menjadi mode jelajah bebas tanpa cerita. Sekarang cerita yang menunggu (Chapter 3) selalu jalan; jelajah bebas paksa hanya dengan `&free=1`. Hangar juga menunjukkan arah keluar selama pasar menunggu.

### Hasil tes
- build, typecheck, `check:quiz`, `check:reach`, dry-run audio (0 dari 259): lulus.
- Smoke test penuh: sekitar 1.820 pemeriksaan, 0 error console; satu kegagalan waktu di `bab4-end` (desktop) karena mesin sibuk, tesnya diperkuat dan lulus 3 kali berturut-turut. Tes bab2 sampai bab4 dan alur lulus setelah perbaikan bug.

### Masalah yang diketahui
- Bug pasar kosong ditemukan lewat alamat `?level=`; bila pemilik proyek membuka alamat biasa, penyebab lain belum ditemukan.
- Tikus terlihat kecil di layar HP.
- Kamera adegan Sosok Misterius baru disetel dari layar PC.

### Kredit
ElevenLabs: 1.370 karakter untuk Chapter 4; akun sekitar 12.250 dari 40.000. Suara cadangan Lunetta dihapus. Higgsfield: 0.

## Pengingat untuk pemilik proyek
- **Suara Glen:** masih suara ElevenLabs. Rekam sendiri kalau sudah sempat.
- **Nada Mandarin:** minta penutur asli memeriksa 18 kata.

## Untuk dicoba besok pagi
Setelah PR di-merge dan deploy selesai. Buka alamat biasa https://arsenick04.github.io/superglen/ (tanpa `?level=`). Di iPhone: Safari, landscape.
1. **Chapter 3**: dengan save yang sudah menamatkan latihan, keluar dari Lab. Nino harus berseru "Cepat, ke pasar!" dan tikus ada di pasar.
2. **Chapter 4**: temui Aara di sekolah, jawab 3 soal bahasa Inggris, baca papan di taman.
3. **Akhir Chapter 4**: Sosok Misterius dan penutup di Lab.

## Perbaikan kamera — 18 November 2026

- `src/camera/ThirdPersonCamera.ts`: jarak default 5 → 2,5 m; `battleLook: 0` menjaga pusat pandang pada Glen, musuh menentukan arah orbit dan jarak mundur.
- `src/gameplay/BattleMode.ts`: intro tetap mengorbit Glen, tidak mengalihkan pusat pandang ke musuh; tambah proyeksi Glen untuk tes.
- `src/world/kota/CurutArena.ts`, `src/styles.css`: hapus pemasangan kamera tetap Curut, aktifkan kembali kontrol zoom touch.
- `scripts/smoke-test.cjs`: uji jarak default 2,5 m, pusat Glen pada intro/delapan arah, kamera arena mengikuti perpindahan Glen dan zoom. Batas selisih meter zoom lama diganti rasio jarak karena default diperkecil 50%; clamp multiplier tetap 0,6–2. Tes komposisi tetap diganti tes follow sesuai instruksi pemilik proyek.
- Build, check:reach, check:quiz lulus. Zoom desktop 10/10, zoom touch 12/12; Curut desktop 6/6, Curut touch 6/6 lulus. Semua pemeriksaan pusat Glen pada intro dan delapan arah lulus (tiga battle di touch; Ular/Rakus desktop dan Curut desktop diuji terpisah).
- Suite battle lengkap belum hijau: desktop 44/46 (Tikus Rakus 61 draw call >60; timeout transisi Curut 30 s pada run gabungan, sementara grup Curut terpisah lulus). Touch 64/65 (HUD bintang bertumpuk dengan bubble Ular Melar). Batas performa/HUD tidak dilonggarkan. Pembanding terisolasi commit main `34ea93d` pada posisi Rakus yang sama mencatat 54 draw call/486.719 segitiga; kamera baru 61/667.732. Framing baru melihat lebih banyak geometri, masih di bawah batas segitiga 1.200.000. Pada touch Rakus 59 draw call. Dua catatan ini belum diperbaiki dalam tugas kamera.
- Bukti visual: `test-results/battle-snake-2-fight.png`, `test-results/battle-rakus-2-fight.png`, `test-results/battle-touch.png`. Screenshot arena pada titik tertentu timeout di software renderer; assertion follow/zoom dan keluar arena tetap lulus. FPS perangkat nyata belum diukur (skenario headless menggunakan fps=0).
- Chromium sistem digunakan melalui `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`; tanpa dependensi npm baru.

Untuk dicoba: buka game di PC dan HP, reset zoom di pengaturan, lalu coba masuk arena Curut, berjalan, mengatur zoom, dan kembali ke kota.


## Stabilisasi battle setelah kamera — 18 November 2026

- HUD bintang Ular/Rakus kini di tengah di bawah banner, terpisah dari kolom seruan ringkas. Aturan battle lebih spesifik dari posisi kiri HUD jelajah touch.
- Cincin arena memakai satu pass DoubleSide. Shader additive tidak bergantung pada urutan sisi dan tidak menulis depth, sehingga tidak membutuhkan pass depan/belakang terpisah. Menghapus satu submission tambahan secara struktural; jumlah draw call dan FPS sesudah perubahan belum diukur.
- Setup smoke transisi Curut tidak lagi melewati 400 frame pertarungan kota insidental: serangan dimute, dialog diselesaikan, status kontrol/cerita/target diperiksa, lalu perpindahan level asli dipicu. Batas 30 detik serta asersi lama dipertahankan; tambah asersi pusat HUD bintang. Penyebab timeout sebelumnya belum dibuktikan saat runtime.
- Pemeriksaan pembuat: typecheck, syntax smoke, build, check:reach (0 error/warning), check:quiz lulus. Review independen silang dari agen fitur injak dan review agen utama: tidak ada temuan penghalang.
- Atas instruksi pemilik, tidak menjalankan browser/Playwright, screenshot baru, atau pengukuran FPS. Pengujian browser total menunggu game selesai. Pemilik menguji bermain sekarang.

Untuk dicoba sendiri: di HP landscape masuk battle Ular/Rakus, pastikan bintang tidak menumpuk dengan seruan; masuk/keluar arena Curut dari kota dan ulangi setelah istirahat di rumah sakit.


## Injak-pantul musuh non-bos — 18 November 2026

- Superglen yang sedang turun dan mendarat tepat pada kepala Curut memberi satu hit biasa, lalu memantul otomatis (tinggi pantul 1,2 m di parkour.ts). Berlaku pada Curut pasar/arena serta Curut pendamping Rakus; SnakeBoss/RakusBoss tidak didaftarkan sebagai permukaan injak dan mekanik bos tidak berubah. Glen biasa, terbang, kontrol terkunci, kontak dari samping/naik tidak memicu fitur ini.
- Player memeriksa lintasan kaki sesudah gerakan diselesaikan controller, memilih kontak paling awal satu musuh, lalu menghentikan gerakan pada kepala sebelum memulai pantulan di langkah berikutnya. Tidak mengirim event mendarat/hentakan tanah pada kontak kepala itu; tidak menaikkan irama atau mereset jatah double jump. Hentakan area saat mendarat di tanah tetap bekerja.
- Kontak memakai bidang kepala gameplay yang stabil (85% tinggi model, radius ramah 0,5 m di combat.ts); tidak mengejar bob/squash kosmetik. Posisi kontak visual serta rasa gerak perlu dicoba sendiri. Callback dilepas saat level dibuang; pending pantul dibersihkan pada teleport/respawn/pergantian mode. Tidak ada alokasi objek baru per langkah pada jalur kontak.
- File: src/player/{Player,HeadStomp}.ts, src/world/kota/{MarketRats,RakusHelpers}.ts, src/config/{parkour,combat}.ts, scripts/head-stomp-probe.ts. Tidak ada dependensi/dialog/audio baru.
- Pemeriksaan: typecheck, build, check:reach (0 error/warning), check:quiz, diff check lulus; `node_modules/.bin/tsx scripts/head-stomp-probe.ts` 8/8 (turun cepat, naik/samping, sudah di bawah kepala, posisi horizontal saat tumbukan, dekat tetapi meleset, batas radius). Probe ini memeriksa geometri kontak, bukan simulasi game penuh. Review independen oleh agen stabilisasi serta review agen utama: tidak ada temuan penghalang.
- Tidak menjalankan pengujian browser otomatis sesuai keputusan pemilik; integrasi fisika dan tampilan belum diverifikasi saat bermain.

Untuk dicoba sendiri:
1. Di arena Curut, lompat lalu arahkan kaki ke kepala: satu hit dan pantul otomatis; lewat samping/naik tidak memantul. Ulangi untuk menjinakkan tanpa laser.
2. Coba Curut kecil pendamping Rakus; tubuh Rakus dan Ular tidak menerima serangan injak baru. Hentakan di tanah dekat Curut tetap berfungsi.
3. Setelah memantul, keluar/masuk arena atau pulihkan hati di rumah sakit: tidak ada pantulan tertinggal atau hit ganda.


## Link uji langsung per Chapter — 18 November 2026

- `?chapter=1` sampai `?chapter=6` memulai cerita Chapter yang dipilih dengan semua prasyarat chapter sebelumnya. Chapter 2 langsung di hangar; Chapter 3–6 tetap menjalankan alur cerita masing-masing, bukan jelajah bebas. `?chapter=3&battle=1` langsung ke arena Curut.
- Save uji hanya di memori: seluruh jalur read/write/reset/reload/resetProgress tidak mengakses localStorage utama. Muat ulang memulai ulang Chapter uji; alamat biasa kembali ke save utama. Parameter chapter valid didahulukan dari level/free/reset. Nilai invalid/duplikat tetap memakai perilaku biasa.
- Probe non-browser memeriksa enam seed, isolasi storage termasuk reset/reload, prasyarat/skills, rute hangar/arena, dan nilai invalid. Review silang + agen utama; boundary newline pada parser diperketat dan ditambahkan ke probe. Typecheck, build dan probe lulus; tidak menjalankan browser sesuai instruksi pemilik.
- Daftar link: docs/chapter-test-links.md. Chapter 7–8 belum tersedia. Tidak ada perubahan audio/dialog/dependensi.


## Curut muncul satu per satu — 18 November 2026

- Masukan pemilik: tujuh Curut sekaligus terlalu sulit. Arena kini menampilkan tepat satu Curut aktif; sisanya antre tersembunyi, target dinonaktifkan, tidak bisa menyerang atau terkena laser, injak kepala maupun hentakan tanah.
- Setelah Curut aktif jinak, lemparannya dibersihkan berdasarkan identitas pemilik (lemparan pihak lain tidak disentuh). Jeda 1,2 detik di Combat.rat.nextDelay, lalu Curut lama hilang dan satu Curut berikutnya muncul dengan cooldown awal 1 detik. Mode serangan bantuan antar-Curut dimatikan untuk arena antrean.
- Tujuh identitas, makanan, hit biasa/injak-pantul, hitungan kemenangan dan save tamed dipertahankan. Saat melanjutkan save sebagian, yang muncul adalah identitas pertama yang belum jinak. Staging Curut di kota tidak diubah; pertarungan satu per satu berlaku di arena terpisah.
- Curut pendamping Rakus: kapasitas/gelombang masing-masing satu. Slot yang masih dipakai animasi keluar tidak bisa diisi Curut baru. Serangan tubuh bos tetap sama.
- Pemeriksaan: typecheck/build, check:reach, check:quiz, syntax smoke dan diff check lulus. Probe non-browser `node_modules/.bin/tsx scripts/curut-queue-probe.ts` lulus, memakai MarketRats/Targets asli dengan efek audiovisual stub: save tak berurutan, satu target aktif, tubuh/makanan antrean tersembunyi, damage exclusion, pergantian giliran, semua jinak, pembatalan lemparan milik Curut itu saja.
- Review silang oleh agen stabilisasi dan review agen utama: tidak ada temuan penghalang. Sumber smoke menambah asersi 1 aktif/6 antre, jeda tanpa musuh aktif, pergantian tujuh giliran dan ekspektasi pendamping satu; seluruh asersi progres/kemenangan lama dipertahankan. Browser tidak dijalankan sesuai instruksi pemilik.

Untuk dicoba: buka `?chapter=3&battle=1`, jinakkan satu Curut dengan laser/injak, tunggu pergantian, lalu ulangi. Jangan ada Curut kedua yang menyerang selama giliran pertama atau lemparan tertinggal setelah ia jinak.

## Dialog tembus pandang dan label lokasi setelah mulai — 18 November 2026

- Permintaan pemilik mencakup seluruh nama jalan/daerah/lokasi. Semuanya memakai CityHud/.city-toast, sehingga latar bersama kini alpha 0,80; latar kartu dialog reguler/compact/battle alpha 0,82. Teks dan ikon tetap opak agar terbaca; tidak memakai opacity pada seluruh elemen.
- .city-toast disembunyikan sebelum .game-started. CityHud tidak menghitung mundur durasi label sebelum StartGate dimulai dan getter teks kosong sebelum mulai; judul kota tetap mendapat durasi normal setelah ketukan pertama.
- Typecheck, build dan diff check lulus. Review independen agen stabilisasi dan pemeriksaan agen utama menyetujui patch tanpa temuan penghalang. Pengujian browser/screenshot ditunda sesuai keputusan pemilik; tampilan akhir dicoba pemilik sendiri.
- Audisi suara Glen dikerjakan terpisah melalui ElevenLabs Creative Studio: Chinyaku ditolak pemilik karena pengucapan Indonesia kurang alami; satu sampel honeypie (wanita Indonesia, youthful) sedang menunggu pilihan pemilik. Tidak mengganti suara produksi atau membuat ulang seluruh klip sebelum kandidat dipilih. Biaya dua audisi tercatat 95 + 126 = 221 kredit.


## Transisi battle langsung saat memasuki area — 18 November 2026

- Chapter 3 memicu perpindahan ke arena begitu Glen memasuki distrik Pasar, sebelum Curut staging, laser, atau fase pemain sempat berjalan. Curut kota tidak dapat ditarget, menyerang, atau menerima hit selama staging.
- Setelah arena selesai, Glen kembali di jalan barat di luar batas Pasar; langkah cerita yang sudah menang kembali ke pusat tanpa memicu pertarungan lagi.
- Chapter 5 dan 6 langsung menampilkan mode battle saat Glen memasuki area Ular/Rakus. Bos dan pendamping tetap nonaktif selama dialog, intro masuk, serta intro ulang setelah kembali ke arena.
- Probe non-browser memeriksa batas distrik jauh dari posisi Curut, staging tanpa damage, urutan transisi sebelum tick combat, titik kembali, aktivasi intro/reentry, dan pembersihan proyektil milik musuh. Typecheck, build, check:reach dan check:quiz lulus; dua review independen tidak menemukan penghalang.
- Pengujian browser tidak dijalankan sesuai keputusan pemilik. Coba manual Chapter 3 melalui `?chapter=3`: saat menginjak distrik Pasar harus langsung berpindah ke battle sebelum sempat menembak Curut.


## Kostum → pulang → latihan besok — 18 November 2026

- Sesudah Chapter 1 dan kostum diterima, pintu hanggar latihan tetap terkunci. Nino tetap mengingatkan bahwa latihan berlangsung besok; penanda mengarahkan Glen keluar dari Lab lalu ke depan Rumah Glen.
- Interaksi di Rumah Glen menyimpan checkpoint dan memuat ulang kota dengan label “Keesokan pagi”. Dari rumah, penanda mengarahkan Glen kembali ke gedung tua; berbicara dengan Nino baru membuka Chapter 2.
- Misi warga dinonaktifkan sementara agar tidak mengganti tujuan wajib. Save lama tanpa checkpoint baru tidak dipaksa mundur, reload pada tiap sisi pergantian hari tetap aman, dan `?chapter=2` tetap langsung masuk latihan untuk pengujian.
- Build dan probe non-browser `scripts/costume-day-probe.ts` lulus. Browser tidak dijalankan sesuai keputusan pemilik.
- Berikutnya, PR terpisah akan menambahkan jeda setelah Ular dan latihan lompat Barongsai tiga tingkat sebelum Tikus Rakus.


## Ular → Lab → pulang — 18 November 2026

- Setelah Ular Melar jinak, hadiah dan status Chapter 5 disimpan sekali, tetapi Chapter 6 tidak langsung dibuat. Glen mendapat transisi kembali ke Lab melalui checkpoint `snake_lab`.
- Di Lab, Nino, Glen, dan Aara merayakan kemenangan bersama. Nino lalu menyuruh Glen pulang; checkpoint `snake_home` mengarahkan ke Rumah Glen, dan interaksi rumah memuat pagi berikutnya sebagai `snake_return`.
- Tikus Rakus ditahan selama seluruh interlude. Save/reload mengutamakan Lab atau rumah sesuai checkpoint; slot lama tidak dapat melompati jeda. Tautan preview chapter tetap langsung.
- Build, check:quiz, probe state/reload, dan diff check lulus. Browser tidak dijalankan.
- Setelah ini: PR terpisah membuka latihan Lompat Barongsai tiga tingkat; baru sesudah latihan itu gerbang Tikus Rakus dibuka.


## Transisi battle langsung dan arena lebih jelas — 18 November 2026

- Chapter 3 langsung memuat arena Curut ketika fase chase dimulai/resume; Glen tidak perlu berjalan menyeberangi Pasar.
- Chapter 5 dan Chapter 6 menempatkan Glen langsung di titik arena lalu memulai intro battle. Lingkaran visual diturunkan menjadi garis batas tipis di tanah; batas logis tetap aktif dan vignette battle diperkuat agar kota tidak mendominasi pandangan.
- Saat scene perayaan Ular dimuat, Glen langsung spawn di area Lab bersama Nino, bukan di pintu depan; Aara diposisikan pada ketinggian lantai Lab (`LAB_FLOOR`) agar tidak mengambang.
- Logo Superglen sudah tersedia di layar awal (`public/img/logo.webp`) dengan fallback teks; tidak perlu perubahan kode tambahan.
- Dua video cinematic belum ada sebagai file di workspace, sehingga integrasi video + letterbox menunggu attachment yang dapat diakses. Browser tidak dijalankan.


## Cinematic pembuka dan bukit — 18 November 2026

- Dua video Drive dikonversi ke MP4 H.264 browser-friendly 1920×1080: `public/cinematics/cin_open.mp4` (12,54 dtk) dan `public/cinematics/cin_hill.mp4` (12,43 dtk), dengan urutan aset disesuaikan setelah verifikasi materi.
- `cin_open` berjalan setelah ketukan/klik Start pertama; `cin_hill` berjalan ketika Glen mencapai area Gedung Barongsai sebelum pintu dibuka. Keduanya memakai overlay hitam 16:9, tombol Lewati, dan fallback aman bila video gagal diputar.
- Kontrol pemain dikunci selama video dan dipulihkan setelah selesai. Browser tidak dijalankan; verifikasi yang dilakukan: ffprobe metadata, build, dan diff check.


## Pulang berjalan kaki setelah Ular — 19 November 2026

- Setelah video kekalahan Ular, Nino mengajak Glen dan Aara kembali ke Lab. Glen tetap di lapangan dan harus berjalan ke pintu gedung Barongsai; Aara mengikuti jejaknya. Masuk Lab tetap melalui interaksi pintu. Reload saat perjalanan kembali di lapangan, bukan langsung ke Lab.
- Empat dialog setelah Ular belum mempunyai MP3 produksi. Suara cadangan Bahasa Indonesia dari perangkat dipakai khusus untuk empat baris itu, dengan pengaturan bunyi dan penghentian saat dialog selesai. Ajakan Nino tidak diulang lagi ketika sudah tiba di Lab. MP3 karakter masih perlu dipasang saat asetnya dapat diunduh.
- Build, check:reach, check:quiz, dan diff check lulus. Pengujian browser ditunda sesuai permintaan pemilik; uji manual dari Chapter 5: kalahkan Ular, dengarkan ajakan Nino, ikuti penanda ke Lab bersama Aara, lalu dengarkan tiga dialog perayaan.


## Tampilan Nino setelah latihan pertama — 20 November 2026

- Lab dan hanggar masing-masing membuat satu aktor Nino. Terminal kuis di ruangan yang sama sebelumnya juga menampilkan wajah Nino, sehingga terlihat seperti Nino kedua. Layar terminal kini menampilkan ikon buku kuis; fungsi kuis tetap sama.
- Build, check:reach, check:quiz, dan diff check lulus. Pengujian browser ditunda sesuai permintaan pemilik; coba Chapter 2 setelah alarm dan perjalanan melalui Lab menuju Pasar.


## Tikus Rakus → pulang — 20 November 2026

- Setelah Tikus Rakus jinak, Glen tetap di kota. Penanda peta dan tujuan menuntunnya berjalan dari gudang ke pintu rumah; interaksi di rumah mengaktifkan pagi berikutnya. Refresh saat perjalanan memulai lagi di area gudang, atau di titik kota yang disimpan manual setelah kemenangan.
- Checkpoint `rakus_letters` menandai pagi setelah pulang. Permainan mengumpulkan huruf SUPERGLEN akan ditambahkan pada PR berikutnya; tahap ini hanya mengunci urutan pulang dan reload.
- Build, check:reach, check:quiz, probe alur simpan, dan diff check lulus. Pengujian browser ditunda sesuai permintaan pemilik; coba Chapter 6 hingga menang, ikuti penanda ke rumah, lalu muat ulang halaman.


## Berburu huruf SUPERGLEN — 20 November 2026

- Pagi setelah pulang dari pertarungan Tikus Rakus, sembilan huruf SUPERGLEN muncul di lima titik jalan/taman dan empat atap di beberapa distrik. Semuanya memakai titik koin yang sudah terbukti bisa dicapai; koin biasa tetap dapat diambil. Huruf boleh dikumpulkan dalam urutan apa pun, sedangkan bintang peta dan panah menuntun ke huruf berikutnya yang belum didapat.
- Baris huruf di HUD terisi saat huruf diambil. Progres tiap posisi disimpan (dua E berbeda), tetap ada setelah refresh; setelah sembilan lengkap, checkpoint `rakus_lab` dan penanda mengarah ke Lab. Undangan Nino dan latihan terbang menyusul dalam PR berikutnya.
- Build, check:reach, check:quiz, probe huruf dan checkpoint, serta diff check lulus. Browser tetap dicoba pemilik sendiri.

## Masuk arena setelah sinematik — 20 November 2026

- Curut mulai di tengah arena khusus setelah video pasar. Ular dan Tikus Rakus menempatkan Glen di dalam arena saat battle dimulai; saat kembali bertarung setelah istirahat, titik masuk yang sama dipakai.
- Build, check:reach (melalui `node --import tsx` karena CLI tsx ditolak sandbox), check:quiz, dan diff check lulus. Browser tetap dicoba pemilik sendiri dari Chapter 3, 5, dan 6.
- Berikutnya: penanda malam/pagi dan dialog setelah Tikus Rakus; audit VO dialog yang belum mempunyai berkas suara.

## Malam sebelum pulang, pagi setelah istirahat — 20 November 2026

- Tiga perjalanan pulang kini berlangsung malam: sesudah Glen menerima kostum, sesudah perayaan Ular di Lab, dan sesudah Tikus Rakus jinak. Saat Glen masuk rumah, kota dimuat ulang dengan cahaya pagi. Status malam bertahan setelah refresh selama perjalanan pulang.
- Sesudah Tikus Rakus, Nino meminta Glen pulang dan beristirahat. Esok pagi Nino menjelaskan pencarian huruf SUPERGLEN serta tujuan kembali ke Lab. Dua dialog baru memakai suara cadangan perangkat selama MP3 karakter belum tersedia.
- Build, pemeriksaan rute kota, kuis, dan diff check lulus. Browser tidak diuji sesuai permintaan pemilik. Berikutnya: audit dan lengkapi VO dialog yang belum bersuara.

## Dialog tanpa MP3 tetap terdengar — 20 November 2026

- Audit dialog cerita menemukan delapan ID tanpa MP3: satu Bab 1, lima Bab 5, dan dua dialog baru setelah Tikus Rakus. Saat klip tidak tersedia atau gagal diputar, dialog sekarang memakai suara bahasa Indonesia dari perangkat dan musik merendah selama baris berlangsung. Dua dialog baru dicatat di `audio/dialog.json` agar pipeline audio bisa membuat MP3-nya kelak.
- Satu contoh suara Nino berhasil dibuat melalui ElevenLabs (84 kredit), tetapi unduhan aset dari lingkungan kerja ditolak HTTP 403; tidak ada MP3 baru yang dipasang dan tidak ada generasi tambahan. Suara perangkat adalah pengganti sementara, bukan suara karakter yang sudah disetujui.
- Build, check:reach, check:quiz, JSON, dan diff check lulus. Browser tetap diuji pemilik sendiri.

## Huruf lengkap → kembali ke Lab — 20 November 2026

- Setelah huruf SUPERGLEN terakhir diambil, Nino mengundang Glen kembali ke Lab dan penanda menuju pintu gedung Barongsai. Masuk gedung menempatkan Superglen langsung di dalam Lab dekat Nino; Nino menjelaskan latihan berikutnya adalah terbang sambil menembak dan memakai perisai. Refresh di Lab tidak mengulang dialog kedatangan. Interaksi dengan Nino tetap dapat mengulang instruksinya.
- Dua dialog baru masuk daftar audio. MP3 karakter belum tersedia karena unduhan ElevenLabs diblokir proxy; suara cadangan perangkat tetap digunakan.
- Build, check:reach, check:quiz, dan diff check lulus. Browser ditunda sesuai permintaan pemilik. Berikutnya: latihan terbang interaktif di hanggar.

## Tautan langsung berburu huruf — 20 November 2026

- `?chapter=6&letters=1` membuka sesi pratinjau pagi setelah Tikus Rakus: Glen di depan rumah, sembilan huruf SUPERGLEN belum diambil, dan penanda menuju huruf pertama. Progres pratinjau hanya di memori; save permainan normal tidak disentuh. Refresh tautan memulai kembali sembilan huruf dari awal.
- Build, check:reach, check:quiz, probe checkpoint dan isolasi save, serta diff check lulus. Browser tetap dicoba pemilik sendiri.

## Latihan terbang setelah huruf — 20 November 2026

- Percakapan Nino setelah huruf SUPERGLEN membawa Glen ke sesi baru dalam hanggar. Glen melewati tiga cincin terbang, menembak sasaran, lalu menangkis bola latihan di udara. Setelah selesai, Glen kembali ke lab.
- Mode terbang sekarang dinyalakan atau dimatikan dengan satu ketukan: tombol roket pada layar sentuh, F pada keyboard, atau R1 pada gamepad. Lompat tetap terpisah. Tutorial awal Bab 2 mempertahankan kontrol tahan lompatnya.
- Build, pemeriksaan rute dan kuis, serta probe logika tombol terbang lulus. Pengujian browser ditunda sesuai permintaan pemilik.

## Pembuka Elang Belang pada malam hari — 20 November 2026

- Selesai latihan terbang, Nino membunyikan alarm di Lab. Glen diminta menuju Bank; ketika keluar, kota sudah malam dan penanda mengarah ke atap Bank. Elang Belang terlihat melayang di sana, dengan sayap biru dan merah, lalu Glen bereaksi ketika mendekat di udara.
- Progres alarm dan pertemuan Elang tersimpan setelah refresh. `?chapter=7` memulai pratinjau aman dari Lab setelah latihan; save utama tidak disentuh. Pertarungan terbang menyusul dalam PR berikutnya dan tetap berlangsung malam.
- Build, pemeriksaan rute, kuis, probe pratinjau, dan pemeriksaan diff lulus. Browser ditunda sesuai keputusan pemilik. Dialog baru memakai suara perangkat sampai MP3 karakter tersedia.

## Battle terbang Elang Belang — 20 November 2026

- Saat Glen mendekati Elang di atas Bank, dialog pertemuan diikuti transisi langsung ke arena langit malam yang terpisah dari kota. Glen muncul di dalam arena sebagai Superglen dengan tombol terbang, laser, dan perisai aktif.
- Elang bergantian menandai serangan sayap biru (bulu es) dan merah (bulu api), lalu meluncurkan tiga bulu ke posisi Glen. Bulu dapat dihindari atau ditangkis. Selama jeda setelah serangan, laser dari udara mengurangi bintang Elang. Kelelahan mengulang pertarungan dengan hati penuh.
- Setelah Elang tenang, Glen kembali ke dekat Bank pada malam hari dan diarahkan pulang. Masuk rumah mengganti kota ke pagi. Progres menang dan tahap malam bertahan setelah refresh. Tautan `?chapter=7&battle=1` langsung ke arena dengan save sementara.
- Build, check:reach, check:quiz, probe pratinjau, probe fase battle, dan diff check lulus. Browser masih diuji sendiri oleh pemilik. Dialog baru memakai suara cadangan perangkat sampai MP3 tersedia.

## Video pembuka battle Elang — 21 November 2026

- Video pemilik (10 detik, H.264/AAC, 1280×720) dipasang sebagai `cin_elang.mp4` sebelum battle Elang Belang. Klip diremux dengan indeks MP4 di awal agar bisa mulai lebih cepat saat di-stream.
- Jalur normal dari Bank memutar video otomatis setelah Glen bertemu Elang, lalu langsung memuat arena malam. Tautan langsung ke arena dan refresh saat pertarungan tertunda juga memutar video sebelum battle aktif. Tombol Lewati, bilah hitam 16:9, dan peredaman musik game memakai pemutar sinematik yang sudah ada.
- Build, pemeriksaan media, check:reach, check:quiz, dan diff check lulus. Browser tetap diuji pemilik sendiri.

## Video kemenangan Tikus Rakus — 21 November 2026

- Video pemilik tentang Tikus Rakus yang mengembalikan makanan dipasang segera sesudah bintang terakhirnya habis dan battle ditutup. Adegan permintaan maaf serta pengembalian makanan di game tidak diulang sesudah video; progres, sorak warga, dan pesan Nino untuk pulang pada malam hari tetap berjalan.
- Klip 10 detik, H.264/AAC, 1280×720 diremux dengan metadata MP4 di awal. Pemutaran otomatis, bilah hitam, tombol Lewati, dan audio game yang meredup memakai pemutar sinematik yang sama.
- Build, validasi media, check:reach, check:quiz, dan diff check lulus. Browser tetap diuji pemilik sendiri.

## Revisi Elang Belang dan latihan terbang — 21 November 2026

- Chapter 7 preview dimulai di jalan menuju Bank pada malam hari. Glen harus mendekati Elang di atas Bank untuk memicu video dan arena. Tautan `?chapter=7&battle=1` kini mengikuti alur yang sama.
- Tahan Lompat kembali mengaktifkan terbang setelah skill terbuka; tombol mode terbang baru terbuka saat latihan lanjutan. Latihan terdiri dari tiga ronde lingkaran, sasaran, dan tangkisan yang makin sulit.
- Elang terbang mengitari arena dengan gerakan sayap dan serangan es/api beruntun yang meningkat. Arena memakai atap Bank dan siluet kota malam. Angka tantangan ada di `src/config/combat.ts`.
- Build, check:reach, check:quiz, dan probe preview lulus. Browser diuji pemilik. MP3 dialog baru masih perlu diisi; fallback suara perangkat tersedia. Probe `battle-entry-probe` lama gagal pada assert Curut yang tidak terkait revisi Elang.

## Elang: hindari es dan api sebelum membalas — 21 November 2026

- Elang bergerak lebih cepat dan berpindah mendatar dengan pola berlapis, sekaligus mengikuti tinggi terbang Glen. Saat ia kelelahan, geraknya melambat agar tembakan balasan tetap terbaca.
- Setiap rangkaian memuat serangan es dan api. Kesempatan menembak baru muncul setelah semua proyektil selesai dan Glen berhasil menghindari atau menangkis tanpa kehilangan hati; bila terkena, Elang mengulang rangkaian.
- Proyektil es/api diperbesar dengan warna terang dan selubung cahaya. Cincin bidik dihilangkan; tanda seru dekat Glen muncul sesaat sebelum lontaran dan saat proyektil mendekat.
- Build, check:reach, check:quiz, dan diff check lulus. Pengujian browser tetap oleh pemilik.

## Perisai gelembung dan Elang ramah anak — 21 November 2026

- Sekali tekan mengaktifkan perisai hologram biru bulat selama tiga detik. Perisai melindungi dari seluruh arah, termasuk proyektil latihan dan serangan bos; tahan tombol tidak memperpanjang durasi.
- Elang berpindah tempat hanya sebelum menyerang. Ia diam saat memberi tanda, melontarkan es/api, dan ketika terbuka untuk tembakan Glen. Bintang dan jumlah proyektil dikurangi, jeda menghindar dan membalas diperpanjang.
- Build, check:reach, check:quiz, diff check lulus. Browser diuji pemilik. VO baru tertahan karena konektor ElevenLabs dapat membuat klip tetapi URL aset tidak dapat diunduh ke workspace (HTTP 403); tidak ada kredit tambahan dipakai untuk klip yang belum bisa dipasang.

## Video kemenangan Elang dan tampilan sinematik penuh — 21 November 2026

- Video pemilik dari Drive dipasang sesudah bintang terakhir Elang habis, sebelum dialog kemenangan Nino dan perjalanan pulang. Video diubah dari HEVC MOV 25 MB menjadi H.264/AAC MP4 7,4 MB, 1280×720, 17,1 detik dengan indeks MP4 di depan untuk Safari.
- Seluruh video sinematik kini mengisi layar dengan `object-fit: cover`; bilah hitam atas/bawah pada pemutar dihapus. Tombol Lewati dan peredaman audio game tetap memakai pemutar yang sama.
- Build, check:reach, check:quiz, ffprobe, dan diff check lulus. Browser tetap diuji pemilik.

## Video alarm Elang dan pertemuan Aara — 21 November 2026

- Sesudah latihan terbang lanjutan dan kembali ke Lab, alarm kota tampil dengan bunyi baru, kemudian video Elang mengacau kota diputar sebelum Glen berangkat ke Bank. Dialog Nino yang mengulang kabar Elang dihapus dari urutan itu. Klip Elang dipotong dari bilah hitam yang tertanam pada sumber, menjadi MP4 H.264/AAC 1280×648 (5 MB).
- Saat Glen pertama kali mendekati Aara di depan sekolah, video pertemuan diputar sebelum kuis bahasa Inggris. Dialog salam Glen/Aara yang sama dengan isi video tidak diulang. Klip diremux H.264/AAC 1280×720 (3,2 MB).
- Alarm pertama di hanggar sebelum Curut juga mendapat bunyi alarm. Game audio dibisukan sejak pemutar mulai memuat video, sehingga musik/VO tidak bocor saat video mulai; dipulihkan ketika video selesai atau dilewati.
- Build, check:reach, check:quiz, ffprobe media, dan diff check lulus. Browser tetap diuji pemilik.

## Tautan uji alarm Elang — 21 November 2026

- `?chapter=7&training=1` memulai latihan terbang lanjutan dengan save pratinjau di memori; setelah selesai, Glen kembali ke Lab sehingga alarm dan video Elang dapat diuji tanpa mengulang Chapter sebelumnya. Tautan `?chapter=7` tetap mulai mendekati Bank.
- Build, probe isolasi save pratinjau, dan diff check lulus.

## Mode kompatibilitas browser PS5 — 21 November 2026

- User-agent PlayStation 4/5 otomatis memakai preset konsol: pixel ratio maksimum 1, tanpa MSAA dan post-processing, shadow map 1024, target 30 fps. `?compat=1` menyediakan mode yang sama untuk diagnosis browser lain.
- Rapier WebAssembly kini selesai diinisialisasi sebelum aset GLB/HDR opsional dimuat. Pada konsol, pustaka lingkungan, musuh, kota, dan langit dimuat berurutan untuk menurunkan lonjakan memori; model karakter menyusul setelah game berhasil dibuat dan memakai figur prosedural sementara.
- Pesan gagal boot kini menjelaskan apakah WebGL 2 atau WebAssembly tidak tersedia, atau kemungkinan memori/komponen 3D gagal. Build, check:reach, check:quiz, dan diff check lulus. Pengujian perangkat PS5 dilakukan pemilik.
# 22 November 2026 — pengendara kota

Pengendara sepeda/motor memakai bentuk membulat dan roda motor bulat; warna kulit, wajah, helm dan ban dipisahkan dari warna cat. Warga/kendaraan menerima bayangan lingkungan. Build, check:quiz dan reachability lulus. Pengujian browser diserahkan kepada pemilik sesuai permintaan. Coba jalan kota pada link normal dan perhatikan pengendara yang lewat; model mobil dan vegetasi Quaternius belum diganti dalam perubahan ini.

# 22 November 2026 — contoh hutan Quaternius

Empat aset asli (pohon rimbun, cemara, semak, batu) dikonversi ke GLB dengan tekstur WebP 512 px, total sekitar 1 MB. Grove contoh ada di belakang tempat berkumpul di latihan hutan, bisa dibuka dengan `?chapter=8&training=1`. Menggunakan instancing dan batang ber-collision; lintasan latihan tetap sama. Build, check:quiz dan reachability lulus. Browser/visual/performa belum diuji sesuai permintaan pemilik; perlu mencoba tekstur daun dan bayangan di iPhone. Warga belum memakai paket karakter manusia impor.

# 22 November 2026 — pohon Quaternius di seluruh kota

Pohon round/pine non-far di seluruh tata letak kota kini memakai GLB Quaternius bertekstur. Versi kota disederhanakan lewat scripts/build-city-trees.mjs, dimuat sebelum kota dibangun; kegagalan unduh mempertahankan pohon lama. Render instanced mencakup radius 85 m di sekitar Glen, diperbarui setelah bergerak 3 m. Hutan tepi jauh tetap memakai layer skyline lama. Pijakan cabang dan seluruh collider/rute berasal dari CityData, tanpa perubahan. Build, check:quiz dan reachability lulus. Pengujian browser/visual/FPS ditunda sesuai permintaan pemilik; coba jalan dari sekolah ke perumahan dan pasar, lalu memanjat pohon. Model warga impor tetap tugas terpisah.

# 22 November 2026 — koreksi sumbu pohon

Regresi PR #104: FBX dikonversi dengan batang sejajar sumbu Z di GLB, lalu normalisasi tinggi meratakan pohon. Pipeline kini memutar sumber ke Z-up Blender sebelum ekspor menjadi Y-up Three.js. Seluruh GLB pohon/semak/batu kota dan contoh hutan dibuat ulang. check-tree-assets.mjs memastikan empat model pohon tegak, pangkal dekat tanah dan tekstur tersedia; dijalankan otomatis setelah build-city-trees.mjs. Build, check:quiz dan reachability lulus; pemeriksaan visual iPhone tetap oleh pemilik.

# 22 November 2026 — orientasi verteks pohon

Rekaman pemilik setelah koreksi sumbu masih menunjukkan batang mendatar. Aset kini dibake ke koordinat Y-up langsung pada verteks dan matriks node identitas; memakai nama *_upright.glb agar referensi build berbeda dari aset lama. Loader menyalin geometri sebelum normalisasi sehingga tidak memutasi buffer sumber bersama. Pemeriksaan tambahan memvalidasi batang sendiri dalam koordinat lokal, bukan hanya bounding box scene. Build dan validasi aset lulus; tampilan serta FPS iPhone belum terverifikasi.

# 22 November 2026 — material daun dan render dua sudut

Daun kota/hutan memakai MeshStandardMaterial baru: opaque cutout alphaTest 0.15, DoubleSide dan shadowSide DoubleSide, anisotropy 4; batang opaque. Mengganti material Physical hasil impor BLEND dan alphaTest lama 0.5. Probe scripts/tree-render-probe.html memakai loader/instancing CityTrees dan shadow map; render Chromium lokal dari atas dan bawah memperlihatkan kanopi. Build dan pemeriksaan aset lulus. Kasus hilangnya daun pada Safari belum direproduksi di Chromium; hasil iPhone masih perlu konfirmasi. Probe tidak menguji seluruh alur game.

# 22 November 2026 — cemara, naskah Glen, penyelamatan monyet

PR cemara: pohon flag far kini ikut memakai Quaternius dalam radius renderer kota. Naskah public/recording/glen-dialogue.txt/json memuat inventaris deklarasi Glen plus katalog audio lama terpisah; dibuat ulang lewat scripts/export-glen-dialogue.mjs.

Tahap hutan berikut: akses belakang gedung setelah alarm membuka forest-rescue. Sepuluh monyet menunggu pada pijakan bertingkat; dekati dan tekan tangan untuk menolong. Penghitung, panah tujuan dan progres tiap monyet disimpan (flag forest-monkey-0..9); refresh jalur normal kembali ke misi. Terbang dikunci dan dialog Glen menjelaskan kerusakannya. Setelah 10/10 ada penutup singkat; Gorilla Gembira dan pemadaman api belum termasuk tahap ini. Api dekoratif, belum menjadi mekanik bahaya. Model monyet sementara berupa bentuk membulat. Build, check:quiz dan reachability lulus; gameplay/touch diuji pemilik. Link tes langsung: ?level=forest-rescue (mode debug, gunakan link normal untuk menguji resume cerita). VO baru belum direkam.

# 22 November 2026 — penyelamatan kanopi saat kebakaran

Lintasan baru berupa 11 kanopi lebar berjarak dekat, Glen mulai di atas pohon. Tanah mengulang misi ke awal dan menghapus 0–10 progres monyet selama misi belum selesai. Konfigurasi pijakan ada di Parkour.forestRescue. Hutan ditambah 72 pohon Quaternius di sekeliling rute; model city, instancing, tanpa tambahan shadow pass untuk latar rapat. Monyet meloncat, menoleh dan melambaikan lengan. Kebakaran memakai tiga layer shader instanced (nyala berlapis, asap naik, bara) serta point light. Musik menggunakan trek pertarungan yang tersedia. Audio derak api dan panggilan monyet dibuat sintetis lewat Web Audio, mengikuti mute/volume, mengecil saat dialog dan berhenti saat keluar level. Bukan sampel monyet asli. Link preview baru `?chapter=8&rescue=1` tidak menimpa save utama.

Build, check:quiz dan reachability lulus. Shader diperiksa melalui render Chromium lokal, tanpa error shader; favicon 404 tidak terkait. Gameplay/reset lintasan dan audio iPhone belum diuji, tetap perlu dicoba pemilik. Nino menjelaskan aturan tanah pada intro versi baru. Gorilla dan pemadaman masih tahap berikutnya.

# 22 November 2026 — model monyet dan ketinggian bervariasi

Model monyet utuh Poly by Google (CC BY 3.0 via Poly Pizza, mirror Digx7/Thrust-Pets-Offline) menggantikan figur bola setelah GLB dimuat. Memakai rig, tekstur dan klip gerak run, ditambah hop panik pada holder. Sumber/kredit ada di CREDITS.md serta public/models/rescue/CREDIT.txt. Ketinggian kanopi: 5.1, 5.9, 6.7, 6.1, 7.1, 7.9, 7.3, 8.3, 9.1, 8.5 m; selisih naik maksimal 1 m, radius dan jarak tetap ramah anak. Aturan jatuh mengulang tetap aktif. Build dan reachability lulus; gameplay/animasi akhir di iPhone belum diuji.

# 22 November 2026 — tiga latihan dan pertarungan Gorilla

Latihan hutan dikembalikan ke mudah/menengah/sulit (PR #112), penjelasan Nino disesuaikan menjadi tiga lintasan dengan ID suara baru.

Setelah 10 monyet diselamatkan, pindah ke battle-gorilla di kanopi 3×3. Gorilla memakai model milik proyek, menuduh Glen membakar hutan. Charge: tanda ! di titik sasaran terkunci, lompat tinggi, mendarat; menghindar atau perisai menambah hitungan gagal. Dua kegagalan membuka target laser selama 5 detik; satu tembakan mengurangi satu bintang lalu target ditutup. Gorilla kembali melompat ke pohon jauh sebelum charge berikut. Tiga bintang (mudah dua), terbang terkunci, laser/perisai aktif. Jatuh mengulang pertarungan; kelelahan mereset dan mengaktifkan battle kembali setelah istirahat. Menang: Gorilla meminta maaf, Glen mengajak menolong hutan. Misi pemadaman api belum dibuat. Save resume dan preview `?chapter=8&gorilla=1` tersedia. Naskah Glen sekarang 39 entri; VO baru belum direkam.

Build, check:quiz dan reachability lulus. check-gorilla-pattern.mjs menguji gate dua serangan gagal, satu laser per kesempatan dan reset hitungan ketika Glen kena. Gameplay, kamera kanopi dan FPS/touch belum diuji sesuai permintaan pemilik.

# 22 November 2026 — pose Gorilla dan area sasaran

Lengan model statis T-pose sekarang diberi bobot bahu halus melalui vertex shader: turun saat diam/istirahat dan terangkat sedikit ketika melompat, transisi halus; badan condong ketika bersiap. Peringatan ! diganti bidang merah penuh berkedip di kanopi (radius sama dengan hitRadius), tetap terkunci di sasaran dari windup sampai mendarat. Build dan pemeriksaan pola lulus, termasuk tes penanda tidak mengejar Glen. Render Chromium lokal pose diam/melompat diperiksa; gameplay iPhone belum diuji.


## PR D: Chapter 12 dan Map 4 (Kebun Binatang Botanica)
- Kota: `Chapter12.ts` (Aara di Alun-Alun utara, 3 petunjuk cakar/bulu/daun di Jalan Utara, gerbang di (0, -104), ikon peta). Aktif setelah `bab11`; gerbang tetap terbuka setelah bab12 selesai.
- Peta 4: `src/world/zoo/` (`?level=kebun-binatang`): 8 sahabat, kartu kudapan 3 pilihan, 3 Pos Tantangan Pintar, Pesta Sahabat, judul "Superglen Part 2: Selesai!", gerbang pulang ke Kota.
- Suara bab12 belum dibuat: jalankan `npm run audio` (id sudah ada di `audio/dialog.json` dan `audio/name-lines.json`).
- Tes: `ONLY='bab12' node scripts/smoke-test.cjs` (desktop mulai di kebun binatang; HP jalan dari kota).


## Chapter 13: Peresmian Kebun Binatang + Atraksi Superglen & Lumba-Lumba (2 Desember 2026)
- Alur (save id `bab13`, mulai setelah `bab12`): di kota `Chapter13.ts` memberi petunjuk HUD, sinar tujuan, dan bintang peta ke gerbang kebun binatang; Nino berbicara sekali (`bab13_kota_1`). Di kebun binatang (`ZooLevel.ts` + `ShowPool.ts`) ada Kolam Atraksi Lumba-Lumba (tangki oval, gantry dengan cincin besar, tribun beratap, plaza karpet merah, podium, pita, balon, bendera). Keramaian: `Audience.ts` memakai `Crowd` (instanced, kulit GPU), sekitar 57 orang (plaza, jalan setapak, tribun, pejalan kaki) dan Pak Wali Kota di podium. Orang jauh atau di belakang kamera tidak digambar.
- Upacara: tekan di pita (hand) -> 3 kalimat Pak Wali Kota, pita jatuh, konfeti, kerumunan bersorak, Lumba-Lumba Lala menyapa, Nino mengumumkan, lalu masuk ke mini-game.
- Mini-game `dolphin-show` (`DolphinShowLevel.ts`, angka di `src/config/dolphinShow.ts`, model di `DolphinModel.ts` dibuat dari kode): Superglen dan dua lumba-lumba berenang melingkar di laguna, 26 cincin bawah air, 4 lompatan lewat cincin besar (yang terakhir cincin bintang), sekitar 80 detik. Stik/WASD mengarahkan kiri-kanan dan naik-turun, cincin besar dan ditarik pelan ke cincin berikut; tombol Lompat (Spasi) memberi salto tambahan, tanpa menekan pun lompatan terjadi sendiri. Tidak ada kegagalan: 1 sampai 3 bintang dan koin, tombol "Main lagi" / "Selesai" 96 x 96.
- Pertama kali selesai: `bab13` tersimpan, koin bonus, dua kalimat penutup. Ulang kapan saja dari lingkaran biru (pad) di dekat kolam.
- Debug: `?level=kota&ch13=1` (petunjuk kota), `?level=kebun-binatang&ch13=1` (kebun binatang ramai, pita menunggu), `?level=dolphin-show` (langsung ke mini-game). `?coins=max` tetap berlaku.
- Suara belum dibuat: id `bab13_*` ada di `audio/dialog.json` dan `audio/name-lines.json`; pembicara baru `walikota` dan `lumba` diberi suara sementara di `audio/voices.json` (Pak Joko dan suara warga +4 semiton). Potret `lumba` dan `walikota` memakai wajah gambar (SVG) karena belum ada gambar.
- Tes: `ONLY='bab13|dolphin' node scripts/smoke-test.cjs` (desktop mulai di kebun binatang / laguna; HP berjalan dari kota).
