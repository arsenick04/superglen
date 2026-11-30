# Laporan audit suara (otomatis: `npm run audio:audit`)

Diaudit: 1604 kalimat beride, 7 kalimat tanpa id.
- ok: 1559
- missing-clip: 34
- stale-text: 0
- missing-in-dialog-json: 11
- menunggu varian nama (tidak dibuat sekarang): 8
- perlu dibuat sekarang: 26 kalimat, sekitar 2975 karakter

## Perlu dibuat (urut prioritas)

### Prioritas 1 (26 kalimat, 2975 karakter)

| id | speaker | text | status | chars | src |
|---|---|---|---|---|---|
| bab10_clue_3 | nino | Buah ketiga! Itu dia Gerbang Kebun Buah Bukit di depan, {nama}! Ayo masuk! | missing-clip | 84 | audio/dialog.json |
| bab10_intro_1 | aara | {nama}! Pesta Buah Kota Botanica sebentar lagi dimulai, tapi buah-buah terbaik ada di puncak pohon tinggi di Kebun Buah Bukit! | missing-clip | 146 | audio/dialog.json |
| bab10_intro_2 | nino | Sensor Lab mendeteksi seekor Jerapah Serakah sedang memanen di sana! Ikuti 3 buah jatuh di Jalan Barat menuju Gerbang Kebun Buah Bukit, {nama}! | missing-clip | 157 | audio/dialog.json |
| bab10_meet_1 | aara | Lihat di pucuk pohon, {nama}! Buah Bintang untuk Pesta Kota Botanica ada di atas sana—dan Jerapah Serakah sedang memanen semuanya! | missing-clip | 139 | audio/dialog.json |
| bab10_meet_3 | nino | Pakai drum Lompat Irama dan kekuatan Terbang Superglen, {nama}! Incar Pesanan Buah dan Buah Bintang Emas (+3)! | missing-clip | 131 | audio/dialog.json |
| bab11_kota_1 | aara | Halo {nama}! Nelayan mengirim kabar—ada Hiu Biru yang sangat lincah sedang bermain ombak di Pantai Botanica di selatan kota! | missing-clip | 135 | audio/dialog.json |
| bab11_kota_3 | nino | Ayo ikuti 3 kerang berkilau di Jalan Selatan menuju Gerbang Pantai Botanica, {nama}! | missing-clip | 98 | audio/dialog.json |
| bab11_meet_1 | aara | Lihat di ujung dermaga itu, {nama}! Itu Hiu Biru—dia memakai rompi kulit keren sekali! | missing-clip | 95 | audio/dialog.json |
| bab11_meet_3 | nino | Geser jalur, lompati papan ombak, menyelam di bawah tali pelampung, ambil Gelembung Turbo, dan pilih angka Bahasa Inggris yang benar di Gerbang Pintar, {nama}! | missing-clip | 169 | audio/dialog.json |
| bab11_outro_2 | nino | Hebat, {nama}! Sekarang ayo kembali ke Kota Botanica lewat gerbang biru di depanmu! Kamu juga bisa latihan renang lagi di Ruang Latihan kapan saja! | missing-clip | 166 | audio/dialog.json |
| bab12_kota_1 | aara | Halo {nama}! Aku punya kabar gembira! Semua sahabat hewan kita sekarang tinggal di taman baru, Kebun Binatang Botanica! | missing-clip | 130 | audio/dialog.json |
| bab12_kota_3 | nino | Ayo, {nama}! Ikuti jejak cakar, bulu, dan daun di Jalan Utara sampai Gerbang Kebun Binatang Botanica! | missing-clip | 112 | audio/dialog.json |
| bab12_outro_1 | nino | Perjalanan Part 2 selesai, {nama}! Kamu boleh bermain di taman sesukamu. Kalau mau pulang, lewat gerbang biru di dekat pintu masuk! | missing-clip | 139 | audio/dialog.json |
| bab12_outro_2 | aara | Sampai jumpa di petualangan berikutnya, {nama}! Semua sahabat akan selalu menunggumu di sini! | missing-clip | 104 | audio/dialog.json |
| bab12_party_1 | aara | Semua sahabat sudah kita sapa dan kenyang! Waktunya Pesta Sahabat, {nama}! | missing-clip | 84 | audio/dialog.json |
| bab12_party_2 | nino | Hore! Kota Botanica dan semua sahabat hewan sekarang hidup rukun. Terima kasih, {nama}, kamu pahlawan yang baik hati! | missing-clip | 125 | audio/dialog.json |
| bab12_pos_hewan | aara | Ini Pos Tantangan Hewan! Ayo coba jawab, {nama}! | missing-clip | 59 | audio/dialog.json |
| bab12_pos_mandarin | aara | Ini Pos Tantangan Mandarin! Ayo belajar bersama, {nama}! | missing-clip | 67 | audio/dialog.json |
| bab12_pos_membaca | aara | Ini Pos Tantangan Membaca! Siap membaca, {nama}? | missing-clip | 59 | audio/dialog.json |
| bab12_zoo_1 | aara | Selamat datang di Kebun Binatang Botanica, {nama}! Lihat, semua sahabat kita ada di sini! | missing-clip | 99 | audio/dialog.json |
| bab9_clue_3 | nino | Jejak ketiga! Lihat ke depan, {nama}—jejaknya masuk ke Gerbang Padang Savana! | missing-clip | 87 | audio/dialog.json |
| bab9_intro_1 | aara | {nama}! Tadi ada bayangan kuning secepat kilat melesat lewat Alun-Alun! Topi warga sampai beterbangan! | missing-clip | 121 | audio/dialog.json |
| bab9_intro_2 | nino | Sensor Lab mendeteksi jejak energi lari menuju timur kota, {nama}! Ikuti 3 jejak cakar emasnya ke arah Padang Savana! | missing-clip | 131 | audio/dialog.json |
| bab9_intro_3 | aara | Aku tunggu di Padang Savana bersama alat penerjemahku ya, {nama}! Hati-hati! | missing-clip | 83 | audio/dialog.json |
| bab9_meet_3 | nino | Ayo {nama}! Tunjukkan kecepatan Superglen—dan pilih jalur jawaban yang benar di Gerbang Pintar supaya dapat Turbo! | missing-clip | 124 | audio/dialog.json |
| bab9_outro_2 | nino | Keren, {nama}! Sekarang ayo kembali ke Kota Botanica lewat gerbang biru di depanmu untuk petualangan berikutnya! | missing-clip | 131 | audio/dialog.json |

### Prioritas 2 (0 kalimat, 0 karakter)

(kosong)

### Prioritas 3 (0 kalimat, 0 karakter)

(kosong)

### Prioritas 4 (0 kalimat, 0 karakter)

(kosong)

## missing-in-dialog-json (id dipakai di kode, belum ada di audio/dialog.json)

| id | speaker | text | status | chars | src |
|---|---|---|---|---|---|
| demo_halo | nino | Halo! | missing-in-dialog-json | 5 | src/world/DemoLevel.ts:58 |
| ff_gorilla_thanks | gorila | Terima kasih, {nama}! Hutanku selamat berkat kamu, Nino, dan Aara. | missing-in-dialog-json | 66 | src/world/arena/FirefightLevel.ts:26 |
| forest_gorilla_sorry | gorila | Maaf, {nama}. Aku salah paham. Ternyata kamu datang untuk menolong kami. | missing-in-dialog-json | 72 | src/world/arena/GorillaArena.ts:195 |
| forest_aara_quiz_ready | aara | Sambil istirahat, ayo bermain tebak-tebakan lagi, {nama}! | missing-in-dialog-json | 57 | src/world/bab1/Bab1Level.ts:217 |
| forest_aara_quiz_complete | aara | Hebat! Lima pertanyaan berhasil kamu jawab, {nama}! | missing-in-dialog-json | 51 | src/world/bab1/Bab1Level.ts:221 |
| forest_aara_sunset | aara | Matahari mulai terbenam. Ayo kita keluar dan pulang, {nama}! | missing-in-dialog-json | 60 | src/world/bab1/Bab1Level.ts:223 |
| forest_nino_fire | nino | {nama}, lihat layar! Ada kebakaran besar di Hutan Botanica! | missing-in-dialog-json | 59 | src/world/bab1/Bab1Level.ts:246 |
| lab_aara_kuis_halo | aara | Halo, {nama}! Ayo main Tantangan Pintar bersamaku! | missing-in-dialog-json | 50 | src/world/bab1/LabAaraHost.ts:8 |
| lab_nino_latihan_1 | nino | Selamat datang di Ruang Latihan, {nama}! Semua lawanmu tersimpan di sini sebagai hologram. | missing-in-dialog-json | 90 | src/world/ending/TrainingRoomLevel.ts:22 |
| forest_aara_home | aara | Pagi, {nama}! Nino mengajak kita ke Lab. Katanya ada tempat latihan baru! | missing-in-dialog-json | 73 | src/world/kota/KotaLevel.ts:641 |
| forest_nino_urgent | nino | {nama}, segera datang ke Lab! Ada keadaan genting di Hutan Botanica! | missing-in-dialog-json | 68 | src/world/kota/KotaLevel.ts:673 |

## Menunggu varian nama (sapaan Glen/Superglen oleh tokoh lain)

| id | speaker | text | status | chars | src |
|---|---|---|---|---|---|
| bab5_nino_panggil_lab | nino | Kembali ke Lab, Glen! Kita rayakan kemenangan kalian bersama Aara. | missing-clip (waiting name) | 76 | audio/dialog.json |
| elang_nino_alarm | nino | Alarm berbunyi! Elang Belang terbang di atas Bank dan mengganggu warga. Hari mulai malam. Superglen, temui dia di sana! | missing-clip (waiting name) | 128 | audio/dialog.json |
| elang_nino_menang | nino | Elang Belang sudah tenang! Warga aman. Malam ini pulang dan istirahat dulu, Glen. | missing-clip (waiting name) | 92 | audio/dialog.json |
| elang_nino_terbang | nino | Aktifkan mode terbang dulu, Glen! Dekati Elang dari udara lalu tembak saat sayapnya turun. | missing-clip (waiting name) | 100 | audio/dialog.json |
| rakus_morning_letters | nino | Selamat pagi, Glen! Cari huruf SUPERGLEN yang tersebar di kota. Setelah lengkap, datang ke Lab, ya! | missing-clip (waiting name) | 110 | audio/dialog.json |
| rakus_nino_lab_arrival | nino | Selamat datang kembali, Superglen! Latihan berikutnya adalah terbang sambil menembak dan memakai perisai. | missing-clip (waiting name) | 116 | audio/dialog.json |
| rakus_nino_lab_invite | nino | Hebat, semua huruf SUPERGLEN sudah terkumpul! Sekarang datang ke Lab, Glen. Kita latihan lagi! | missing-clip (waiting name) | 104 | audio/dialog.json |
| rakus_nino_pulang | nino | Hari sudah malam, Glen. Pulang dan istirahat dulu, ya. Besok ada tantangan baru! | missing-clip (waiting name) | 87 | audio/dialog.json |

## Tanpa id (belum bisa disuarakan; kode perlu memberi id)

| file:line | speaker | text | catatan |
|---|---|---|---|
| src/world/DemoLevel.ts:80 | nino | Wah, kamu sampai! | no-id |
| src/world/DemoLevel.ts:81 | glen | Ayo kita main lagi! | no-id |
| src/world/arena/JumpTrainingLevel.ts:92 | nino | Mulai dari lintasan mudah: pijakannya besar. Setelah itu menengah dan sulit! | no-id |
| src/world/arena/JumpTrainingLevel.ts:123 | nino | Lintasan ${course.name} selesai! Berikutnya ${next.name}. | dynamic-template |
| src/world/arena/JumpTrainingLevel.ts:135 | nino | Hebat! Pijakan kecil dan double jump pun berhasil. Latihan selesai! | no-id |
| src/world/kota/CityLife.ts:1061 | (shout) | Awas! | shout-bubble |
| src/world/kota/CityLife.ts:1120 | (shout) | Hore! | shout-bubble |

## Pembicara tanpa suara di audio/voices.json

(semua ada)

## ok (1559)

Tidak dirinci; jalankan audit untuk daftar penuh dengan --json=file.

## Catatan proses (2026-11-22, diisi manual)
- Dibuat: 85 klip (30 prioritas 1: Bab 1/5, Elang, latihan terbang, hutan dan Gorilla; 55 prioritas 2: soal 061..065 semua kategori, versi Nino dan Aara, kata Mandarin). Semua lolos cek Scribe (Indonesia) kecuali dua kata Mandarin satu aksara.
- Ditunda (menunggu varian nama `<id>_g` / `<id>_sg`): 15 kalimat sapaan yang belum punya klip: bab5_nino_panggil_lab, elang_nino_alarm, elang_nino_menang, elang_nino_terbang, rakus_morning_letters, rakus_nino_lab_arrival, rakus_nino_lab_invite, rakus_nino_pulang (ada di dialog.json), dan forest_aara_home, forest_aara_quiz_complete, forest_aara_quiz_ready, forest_aara_sunset, forest_gorilla_sorry, forest_nino_fire, forest_nino_urgent (belum ada di dialog.json; teks ada di kode). Sapaan yang sudah punya klip (kota_*_halo, kota_*_terima, nino_pujian_*, dst.) tidak disentuh.
- Ragu, perlu didengar manusia: quiz_mandarin_061_kata (树, Scribe: "shoe"), quiz_mandarin_064_kata (跳, Scribe: "tell"; satu suku kata, nada belum dicek penutur asli). Semua klip baru: ekspresi (tidak datar) hanya bisa dinilai telinga; terutama suara Gorilla (`forest_gorilla_accuse`, Bagas -2 semiton).
- `demo_halo` dan teks DemoLevel hanya untuk level uji, sengaja tidak disuarakan.
- Tidak dibuat: suara Elang Belang dan hewan hutan (tidak ada kalimat bicara mereka di kode; monyet tidak berbicara).
