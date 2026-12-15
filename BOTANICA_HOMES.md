# Kota Botanica • Panduan visual seluruh kota untuk Sol

**Arahan pemilik ini menggantikan brief arsitektur PR #239.** Buat Kota Botanica terasa seperti dunia cerita anak yang bisa dijelajahi. Tujuan utamanya adalah satu suasana yang menyatu dari permukaan jalan di dekat kaki Glen sampai siluet bukit dan awan. Gunakan bentuk membulat, warna cerah yang lembut, tekstur halus, cahaya hangat dan bayangan yang memperjelas jarak. Kamera tetap third-person dengan ketajaman permainan. Hindari tilt-shift, efek miniatur, blur dan perubahan FOV.

## Rumah Glen dilindungi

Rumah ini dibuat dari rumah asli keluarga pemilik. Pakai model [rumah_glen.glb](public/env/buildings/rumah_glen.glb) melalui entri [manifest](public/env/buildings/manifest.json) dan jalur `custom:rumah_glen`. Kenali dengan `b.glen` meskipun nomor kavling berubah. Kecualikan dari semua penggantian otomatis, termasuk variasi acak dan model jarak jauh generik.

Pertahankan siluet dua lantai, bentuk dan warna atap, fasad, proporsi, pintu, jendela, halaman, posisi serta detail khas keluarga. Penyesuaian saat ini sebatas kehangatan material pada salinan di game. Selaraskan lewat tanaman, bingkai jalan dan pencahayaan lingkungan. Minta persetujuan pemilik sebelum mengubah bentuk rumah atau aset sumbernya. Pertahankan akses pintu, rute peti samping, pemicu pulang dan adegan Aara.

[Buka area uji di depan rumah Glen](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=rumah-glen). Berjalan ke utara melewati tiga tetangga. Foto berikut menunjukkan kondisi awal untuk pekerjaan berikutnya. Rumah tetangga masih berupa contoh arsitektur yang perlu dinilai dalam konteks seluruh lingkungan.

![Rumah asli Glen di baris pertama dan tiga rumah contoh tetangga di bawahnya](docs/c2/botanica-homes.jpg)

## Tiga referensi dari pemilik

Ilustrasi asli ada di pesan koreksi pemilik di chat. Deskripsi ini merangkum arahan untuk setiap gambar agar Sol dapat menerapkannya tanpa membuka percakapan.

| Acuan | Apa yang dilihat pemain | Cara menerapkan di Botanica |
| --- | --- | --- |
| Desa pastel dengan atap merah, menara dan jalan berkelok | Rumah kecil terasa ramah, pepohonan seperti rumpun bunga, ritme bangunan tinggi dan rendah, awan menggumpal | Buat jendela dan pintu berbingkai tebal pada rumah umum. Gunakan teritis membulat, genteng bersusun dan menara pada landmark yang cocok. Bentuk lengkung bisa muncul di batas taman, pola paving dan susunan bunga sepanjang jalan. |
| Sungai biru di antara tebing persik | Air toska dangkal, batu pijakan halus, lereng hijau melengkung memeluk batu, bunga kecil, awan putih lembut | Buat gradasi air dari tepi ke tengah, batu tumpul berkelompok, pantulan ringan dan rumpun rumput menyatu dengan tepian. Gunakan bentuk bukit besar dan lapisan warna lebih pucat di kejauhan. |
| Setapak batu di taman rindang | Batang bercabang organik, tajuk besar tersusun dari kelompok daun kecil, aksen pohon merah muda dan jingga, bayang sejuk | Variasikan tinggi, kemiringan batang dan ukuran tajuk. Pakai tekstur daun pada volume membulat. Kelompokkan bunga di tepi jalur, sisakan rumput terbuka. Beri batu setapak sisi membulat, variasi ukuran dan bayangan kontak. |

## Bahasa bentuk dan warna

- **Alam** — hijau daun `#82B958`, pucuk `#B9D978`, bayangan `#467F60`, aksen bunga `#EB92A5` dan `#F6AF53`. Kelompokkan warna bunga per taman agar pemain mudah mengenali tempat.
- **Tanah dan jalan** — rumput dengan beberapa rona, paving madu `#E7C79D`, batu abu hangat `#B7AEA2`, aspal biru abu `#647680`. Buat peralihan halus pada batas rumput dan trotoar, jaga kontras zebra cross dan marka.
- **Langit dan air** — biru langit `#83D5E7`, awan krim `#FFF7E4`, air dangkal `#77DFD5` dan bagian dalam `#389CC2`. Gunakan warna lebih tenang di kejauhan agar Glen terlihat jelas. Pertahankan matahari senja jingga rendah di cakrawala.
- **Arsitektur** — bingkai krim `#FFF2CF`, kayu `#985336`, kaca `#39738C`. Fasade bersih di tinggi mata Glen, bahan matte dan tepi melunak. Bedakan tujuan lewat bentuk atap, ikon, warna pintu dan lansekap. Biarkan kostum merah Glen menonjol.
- **Kehidupan kota** — bangku, pagar, lampu, rambu, halte, sepeda, kendaraan dan warga memakai proporsi ramah anak. Lengkungkan bodi kendaraan, jaga roda menapak dan ukuran antarmodel konsisten. Pertahankan identitas karakter utama. Gerak daun, bunga, awan dan air tenang agar petunjuk misi mudah dibaca.

Palet adalah titik awal untuk pengujian siang, senja, malam dan hujan. Periksa warna akhir di layar HP, termasuk kontras pemain, kendaraan, objek interaksi dan permukaan yang bisa diinjak.

## Pekerjaan berikutnya • satu area lengkap dahulu

**PR berikut untuk Sol adalah contoh lingkungan utuh di blok rumah Glen.** Mulai dari halaman rumah, trotoar sepanjang tiga tetangga, taman kecil dan pandangan ke arah langit. Bangun satu komposisi dengan pohon bercabang bertajuk bulat, semak, kelompok bunga, rumput bervariasi, tepi batu, jalur hangat, lampu jalan membulat dan bayangan kontak. Cek bahwa semua unsur tampak menyatu dari kamera pemain. Batasi percobaan ke blok ini. Kirim gambar sebelum dan sesudah serta link uji lalu tunggu penilaian pemilik sebelum perluasan.

| Urutan berikut | PR kecil | Kriteria selesai |
| --- | --- | --- |
| 1 | Blok contoh lengkap di atas | Rumah Glen langsung dikenali, pintu dan jalur jelas. Tampilan dari kedua arah jalan dan saat melompat sama baiknya. |
| 2 | Pepohonan, semak, bunga dan taman | Sebarkan variasi yang disetujui per kawasan. Daun tampak dari atas dan bawah, pijakan dahan serta tajuk sesuai, batang dan batu solid. |
| 3 | Jalan, trotoar, halaman dan furnitur kota | Sambungan mulus, ukuran benda konsisten. Uji kendaraan, akses rumah, jalan kaki dan minimap. |
| 4 | Sungai, jembatan, pantai, bukit dan tebing | Tepi air dan batu dapat dibaca. Cek jalan masuk laut, menyelam, batas bawah jembatan dan lokasi keluar sungai. Pisah pesisir bila perlu. |
| 5 | Langit, awan, cahaya, bayangan dan cuaca | Cek siang, jingga senja, lampu malam, hujan dan transisi jam cerita. Pastikan latar jauh terbaca tanpa efek kamera. |
| 6 | Rumah umum, toko, pasar dan fasilitas publik | Variasikan fasad dan taman secara bersamaan. Bedakan sekolah, bank dan rumah sakit berdasarkan siluet. Pisahkan per distrik. Lindungi aset khusus dan simbol tempat ibadah. |
| 7 | Kendaraan, sepeda, warga dan animasi sekitar | Jaga skala, keterbacaan dan kontak tanah. Uji jalur lalu lintas, tabrakan dan kerumunan. |
| 8 | Penyelarasan seluruh kota dan optimasi | Bandingkan lintas distrik dengan berjalan dan terbang. Periksa perubahan tingkat detail, objek hilang, memori, kebocoran saat pindah level dan FPS fisik. |

Perkiraan lama untuk mengganti fasad saja sudah kedaluwarsa. Estimasi ulang sesudah blok contoh berdasarkan hasil perangkat dan banyaknya aset yang perlu diganti. Jalankan pengukuran sejak tahap pertama.

## Panduan teknis dan data contoh

Baca AGENTS.md, CLAUDE.md, D6_PLAN.md dan PAKET_P1_PARKOUR.md dari main terbaru. Cek pekerjaan Antigravity yang masuk sebelum memulai. Pertahankan susunan jalan, arah hadap, pintu, jalur misi, minimap, lokasi objek interaksi dan mekanik permainan.

- [CityData.ts](src/world/kota/CityData.ts) mengatur posisi, arah, ukuran, pijakan dan collision. [CityBuilder.ts](src/world/kota/CityBuilder.ts) menggambar struktur, fondasi, jalan dan detail. [CityDressing.ts](src/world/kota/CityDressing.ts) memilih model. Pastikan hanya satu model menempati tiap kavling.
- [BotanicaHomes.ts](src/world/kota/BotanicaHomes.ts) berisi contoh tiga tetangga timur pada X −63. Nomor 57 di Z −19,8 berwarna persik dengan atap teal berpuncak dua. Nomor 56 di Z −28,2 biru muda beratap ungu dengan jendela bundar. Nomor 55 di Z −36,6 hijau pucat dengan atap jingga. Satukan detail per blok, pakai ulang atlas genteng 512 × 512. Hitung sumbu lokal dan proyeksi kanopi dari FACE_VEC sebelum memperluas ke orientasi lain.
- [CityNature.ts](src/world/kota/CityNature.ts), [TreeMaterial.ts](src/world/kota/TreeMaterial.ts), [CityTerrain.ts](src/world/kota/CityTerrain.ts), [CityRiver.ts](src/world/kota/CityRiver.ts) dan [IslandScenery.ts](src/world/kota/IslandScenery.ts) menjadi titik awal alam dan air. Tinjau [Sky.ts](src/world/kota/Sky.ts), [NightSky.ts](src/world/kota/NightSky.ts), [StreetShadows.ts](src/world/kota/StreetShadows.ts) untuk suasana dan [CityLife.ts](src/world/kota/CityLife.ts) untuk pergerakan warga.
- Gunakan [ChunkStreamer.ts](src/world/kota/ChunkStreamer.ts) untuk detail dekat, model ringan untuk jarak jauh dan material bersama untuk bentuk berulang. Hindari objek per helai daun atau genteng. Gunakan tekstur dan warna vertex untuk detail halus. Jaga variasi deterministik. Periksa sambungan antarblok saat terbang.
- Setiap PR menyertakan tangkapan 844 × 390 dan desktop dari posisi sebanding. Bandingkan draw calls, segitiga, waktu frame dan FPS sesudah semua aset dimuat. Target proyek 30 FPS HP dan 60 FPS desktop. Bedakan pengukuran perangkat fisik dari emulasi.
- Jalankan npm run build, npm run check:reach dan npm run check:quiz. Jika IPC tsx diblokir, jalankan node --import tsx scripts/reachability.ts. Pemeriksaan rute membaca fisika. Cek juga pijakan visual dan rute peti → atap rumah Glen. Pemilik menguji permainan penuh sesuai kesepakatan.
- Satu tahap per PR. Perbarui PROGRESS.md, catat keterbatasan, cek CI, merge dan tunggu Pages. Kirim link ke area yang dikerjakan dan minta masukan sebelum memperluas.
