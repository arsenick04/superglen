# Instruksi Lanjutan Superglen Part 2 untuk Claude Code

Dokumen ini merangkum status terkini repositori `arsenick04/superglen` di branch `main` (setelah merge PR #156–#161) serta instruksi langkah demi langkah agar Claude Code dapat langsung melanjutkan pekerjaan tanpa kehilangan konteks.

---

## 1. Status Pekerjaan yang Sudah Selesai di `main`

1. **Penutup Part 1 & Jembatan ke Part 2 (`src/world/ending/EndingLevel.ts`, `Credits.ts`)**
   - Judul teks diganti dengan Logo resmi Superglen dan keterangan **`Part 1 Selesai — Petualangan Berlanjut!`**.
   - Setelah Chapter 8 (`bab8`) tamat, kembali ke Kota Botanica otomatis membuka alur cerita **Part 2** secara berurutan (`bab9` → `bab10` → `bab11`).

2. **Tiga Karakter Resmi Part 2 (3D Antropomorfik Sesuai Character Sheet + Animasi Luwes)**
   - **Cheetah Lincah** (`src/world/minigames/CheetahModel.ts`): cheetah antropomorfik biped berwetsuit arang dengan garis *piping* oranye, kacamata di dahi, lengan bawah tutul, sarung tangan taktis tanpa jari, sabuk kantong, sepatu bot bertali, dan ekor tutul bercincin 8 segmen. Animasi lari cepat biped & *idle* luwes tanpa alokasi per frame.
   - **Jerapah Serakah** (`src/world/minigames/GiraffeModel.ts`): jerapah bangsawan berjas ungu 3 potong, kemeja putih, dasi garis ungu, saputangan saku, rantai emas, cincin emas di jari, topi tinggi ungu, leher panjang 4 segmen berfase dengan jambul cokelat, mata setengah terpejam ekspresif, kuku belah, dan ekor berjambul 5 segmen.
   - **Hiu Biru** (`src/world/minigames/SharkModel.ts`): hiu biru kekar ramah dengan dada/perut putih *countershaded*, rompi kulit hitam terbuka berstud perak, sirip punggung besar menembus belakang rompi, gelang kulit berstud tumpul, celana kargo, sepatu bot tempur, dan ekor hiu 7 segmen bersirip bulan sabit. Transisi mulus antara berdiri tegak (*idle*) dan berenang *freestyle crawl* + kibasan ekor di permukaan laut.

3. **Tiga Chapter & Tiga Map Baru yang Sudah Aktif**
   - **Chapter 9 ("Jejak Kilat" — Cheetah Lincah)**:
     - Kota: `src/world/kota/Chapter9.ts` (Aara di `(8, 18)` → 3 jejak cakar emas di Jalan Timur → Gerbang `PADANG SAVANA` di `(104, 0)`).
     - Map 1: `src/world/minigames/SavanaHubLevel.ts` (`?level=savana`) & Mini-Game 1 `src/world/minigames/CheetahRaceLevel.ts` (`?level=cheetah-race`, lintasan 680 m, kecepatan ramah anak `9.4 m/s`, kamera *zoom* dekat, 5 Gerbang Pintar Berhitung + Fokus Pintar *slow-down*, item Drum Lompat Barongsai & Sayap Terbang).
     - Sinematik: `public/cinematics/cin_cheetah-before.mp4` & `public/cinematics/cin_cheetah-after.mp4` sudah terpasang di `src/ui/CinematicPlayer.ts` & `SavanaHubLevel.ts`.
   - **Chapter 10 ("Panen Langit" — Jerapah Serakah)**:
     - Kota: `src/world/kota/Chapter10.ts` (aktif setelah `bab9` selesai; Aara di `(-14, -8)` → 3 buah jatuh di Jalan Barat → Gerbang `KEBUN BUAH BUKIT` di `(-104, 0)`).
     - Map 2: `src/world/minigames/OrchardLevel.ts` (`?level=kebun-buah`, lomba petik buah 75 detik lawan Jerapah Serakah memakai Drum Lompat Irama & Terbang, Pesanan Buah, dan Buah Bintang Emas `+3`).
   - **Chapter 11 ("Gelombang Hiu Biru" — Hiu Biru)**:
     - Kota: `src/world/kota/Chapter11.ts` (aktif setelah `bab10` selesai; Aara di `(12, 22)` → 3 kerang berkilau di Jalan Selatan → Gerbang `PANTAI BOTANICA` di `(0, 104)`).
     - Map 3: `src/world/minigames/BeachHubLevel.ts` (`?level=pantai`) & Mini-Game 3 `src/world/minigames/SharkSwimLevel.ts` (`?level=shark-swim`, balap renang laut 640 m, 5 Gerbang Pintar Bahasa Inggris `ONE`..`TEN` + Fokus Pintar, Lompat Ombak `⬆`, Selam Tali `⬇`, Gelembung Turbo, Cincin Lumba-Lumba).
   - **Replay & Ruang Latihan**: Ketiga mini-game memiliki gerbang ulangan di Alun-Alun (`CheetahPortal.ts`, `GiraffePortal.ts`, `SharkPortal.ts`) dan stasiun di `src/world/ending/TrainingRoomLevel.ts` yang hanya terbuka setelah masing-masing chapter tamat.
   - **Panduan Kembali ke Kota**: Seusai penyelesaian cerita pertama, tombol `Main Lagi` disembunyikan agar anak tidak bingung mengulang balapan; di `SavanaHubLevel` dan `BeachHubLevel`, kamera & pemain langsung diarahkan ke Gerbang `KOTA BOTANICA` dengan sinar objektif emas + pita panduan layar.

4. **Voiceover (VO) ElevenLabs Bab 9–11 Lengkap**
   - 47 klip MP3 baru (`public/audio/bab9_*.mp3`, `bab10_*.mp3`, `bab11_*.mp3`, termasuk varian `_g` *Glen* dan `_sg` *Superglen*) sudah dibuat memakai suara resmi Aara (`Kak Ceria`, `d15jrIAARvF899pDoC6T`) dan Nino (`Pratama`, `q8qwd1jY2jS3AWOBeq25`, `+2` semiton, `-16 LUFS`) dan tercatat di `audio/dialog.json`, `audio/name-lines.json`, serta `audio/manifest.json`.

---

## 2. Tugas Berikutnya untuk Claude Code (PR D & Penyempurnaan Lanjutan)

Salin blok prompt di bawah ini kepada Claude Code untuk melanjutkan pengerjaan:

```text
Baca CLAUDE.md, AGENTS.md, dan PART2_HANDOFF_CLAUDE.md terlebih dahulu.
Lanjutkan pengembangan Superglen Part 2 dari branch `main` terbaru dengan mengerjakan PR D:

1. Chapter 12 & Map 4: Kebun Binatang / Taman Sahabat Botanica (`?level=kebun-binatang`)
   - Aktif di Kota Botanica setelah `bab11` selesai (`ctx.save.isChapterDone('bab11')`).
   - Buat `src/world/kota/Chapter12.ts`: Aara & Nino mengajak Glen/Superglen mengikuti petunjuk di Kota menuju Gerbang KEBUN BINATANG BOTANICA (misalnya di ujung Jalan Utara kota, pastikan tidak menabrak bangunan/collider dan `npm run check:reach` tetap lulus 0 error/0 warning).
   - Buat Map 4 HD (`src/world/minigames/ZooLevel.ts` atau `src/world/zoo/ZooLevel.ts`, daftarkan di `Save.ts`, `progress.ts`, dan `levels.ts`): taman/kebun binatang terbuka yang cerah dengan kandang/habitat ramah (tanpa jeruji penjara seram — taman terbuka asri!) tempat berkumpulnya semua sahabat hewan yang sudah berteman dengan Superglen:
     * Part 1: Curut Cemberut, Ular Melar, Tikus Rakus, Elang Belang, Gorilla Gembira (gunakan model/aset yang sudah ada).
     * Part 2: Cheetah Lincah (`CheetahModel`), Jerapah Serakah (`GiraffeModel`), dan Hiu Biru (`SharkModel`, di kolam teluk jernih/dermaga taman).
   - Buat misi interaktif ramah anak 5 tahun di Kebun Binatang: menyapa / memberi kudapan sehat / merayakan Pesta Sahabat bersama hewan-hewan tersebut dengan selingan Tantangan Pintar (`ctx.quiz.run`, misalnya kategori `hewan` / `mandarin` / `membaca`), ditutup dengan perayaan meriah bersama Aara & Nino bahwa Kota Botanica dan semua sahabat hewan hidup rukun ("Superglen Part 2: Selesai!"), plus gerbang kembali ke Kota Botanica agar pemain tetap bebas menjelajah dan memecahkan rekor mini-game kapan saja.

2. Sinematik Tambahan (bila pemilik memberikan file video baru untuk Jerapah Serakah, Hiu Biru, atau Penutup Part 2)
   - Konversi ke `public/cinematics/cin_<id>.mp4` dengan format H.264 MP4 720p/1080p browser-friendly (`-c:v libx264 -profile:v high -pix_fmt yuv420p -preset slow -crf 23 -r 24 -c:a aac -b:a 96k -movflags +faststart`), tambahkan ID-nya ke `CinematicId` dan `cinematicsForLevel` di `src/ui/CinematicPlayer.ts`, lalu panggil `await ctx.game.playCinematic('<id>')` seperti pola `cheetah-before` dan `cheetah-after` di `SavanaHubLevel.ts`.

3. Voiceover (VO) Bab 12 (bila `.env` memiliki `ELEVENLABS_API_KEY` dan disetujui pemilik)
   - Daftarkan semua dialog `bab12_*` (Aara & Nino) ke `audio/dialog.json`, dan semua kalimat yang memakai `{nama}` ke `audio/name-lines.json` (untuk menghasilkan `<id>_g` dan `<id>_sg`).
   - Jalankan `npm run audio -- --dry-run` untuk cek kuota, lalu `npm run audio` agar seluruh VO memakai suara Aara & Nino yang konsisten (-16 LUFS, mono 96 kbps). Jangan pernah meng-commit file `.env` atau kunci API.

4. Aturan Teknis Wajib (JANGAN DILANGGAR)
   - iOS Safari Touch Trap: `src/input/TouchSource.ts` memanggil `e.preventDefault()` pada `touchstart`, sehingga event `click` pada tombol HTML bisa gagal di iPhone/iPad. Semua tombol UI/modal baru WAJIB memakai event `pointerdown` (ditambah `keydown` Enter/Space), mengisolasi propagasi event pada container modal (`pointerdown`, `pointerup`, `mousedown`, `touchstart` -> `e.stopPropagation()`), dan memakai `display: none` / `display: flex` dengan `z-index >= 20`.
   - Tanpa alokasi memori (`new Vector3`, array baru, dll.) per frame di dalam `update()` / `fixedUpdate()`.
   - Sebelum membuka PR, jalankan dan pastikan lulus:
     * `npm run build`
     * `npm run check:reach`
     * `npm run check:quiz`
     * Smoke test Playwright terkait (`scripts/smoke-test.cjs`).
```
