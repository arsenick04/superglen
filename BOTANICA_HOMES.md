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

## Pekerjaan berikutnya • satu area lengkap dahulu (revisi disetujui pemilik)

**PR berikut (Tahap 1) adalah contoh lingkungan utuh di blok rumah Glen sekaligus pembaruan langit & awan sejak awal.** Mulai dari halaman rumah Glen (`b.glen` tetap dilindungi), trotoar sepanjang tiga tetangga (`perumahan-house-57/56/55`), taman kecil, dan pandangan ke arah langit.

Revisi tambahan yang disetujui pemilik untuk Tahap 1 dan seterusnya:
- **Langit & awan gembul dimajukan ke Tahap 1** — gradasi biru langit ke toska lembut (`#83D5E7` → mint cakrawala) plus awan kumulus 3D putih-krim gembul (`InstancedMesh`, 1 draw call) agar suasana cerita anak langsung menyatu sejak blok contoh pertama.
- **Elemen parkour di blok contoh diselaraskan** — tidak ada kotak AC putih atau awning garis kaku yang menabrak jendela lengkung/bundar; diganti beranda kayu/rak bunga & kanopi melengkung lembut di koordinat collider yang sama (tetap 100% lulus `check:reach`), serta dahan pohon panjat berbentuk organik membulat.
- **Palet rumah tetangga lebih tenang ala `IMG_3900`** — dinding krem/putih susu & pastel lembut yang harmonis, sementara atap genteng coral/terakota, sage-teal, dan aprikot menjadi aksen cerah.
- **Anggaran performa & LOD untuk perluasan 90 rumah** — saat nanti diperluas di Tahap 6, jaga di bawah `KOTA_TRI_MAX = 480k` dan `KOTA_CALL_MAX = 70` memakai instancing / LOD ringan jarak jauh (hindari puluhan sphere per jendela untuk semua kavling).

Batasi percobaan lingkungan darat ke blok ini terlebih dahulu. Kirim gambar sebelum & sesudah (`1280×720` dan `844×390`), perbandingan draw calls/segitiga, serta link uji lalu tunggu penilaian pemilik sebelum perluasan.

| Urutan berikut | PR kecil | Kriteria selesai |
| --- | --- | --- |
| 1 | Blok contoh lengkap di depan Rumah Glen + Langit & Awan 3D gembul | Rumah Glen langsung dikenali & dilindungi; 3 tetangga tanpa AC/awning menabrak jendela; pohon bercabang bertajuk bulat (hijau + aksen sakura/jingga), semak, bunga, batu pijakan setapak, lampu membulat, dan langit toska + awan gembul menyatu dari kedua arah jalan & saat melompat. |
| 2 | Pepohonan, semak, bunga dan taman seluruh kota | Sebarkan variasi yang disetujui per kawasan. Daun tampak dari atas dan bawah, pijakan dahan serta tajuk sesuai, batang dan batu solid. |
| 3 | Jalan, trotoar, halaman dan furnitur kota | Sambungan mulus, ukuran benda konsisten. Uji kendaraan, akses rumah, jalan kaki dan minimap. |
| 4 | Sungai, jembatan, pantai, bukit dan tebing | Air toska berbusa putih + batu pijakan dangkal; tebing tanah liat hangat berlumut hijau. Cek jalan masuk laut, menyelam, batas bawah jembatan dan lokasi keluar sungai. |
| 5 | Pencahayaan, bayangan, transisi senja/malam dan cuaca | Cek siang, jingga senja, lampu malam, hujan dan transisi jam cerita (termasuk warna awan 3D saat senja/malam). |
| 6 | Rumah umum, toko, pasar dan fasilitas publik | Variasikan fasad dan taman memakai LOD/instancing agar hemat segitiga. Bedakan sekolah, bank dan rumah sakit berdasarkan siluet. Lindungi aset khusus dan simbol tempat ibadah. |
| 7 | Kendaraan, sepeda, warga dan animasi sekitar | Jaga skala, keterbacaan dan kontak tanah. Uji jalur lalu lintas, tabrakan dan kerumunan. |
| 8 | Penyelarasan seluruh kota dan optimasi | Bandingkan lintas distrik dengan berjalan dan terbang. Periksa perubahan tingkat detail, objek hilang, memori, kebocoran saat pindah level dan FPS fisik. |

Perkiraan lama untuk mengganti fasad saja sudah kedaluwarsa. Estimasi ulang sesudah blok contoh berdasarkan hasil perangkat dan banyaknya aset yang perlu diganti. Jalankan pengukuran sejak tahap pertama.

## Panduan teknis dan data contoh

Baca AGENTS.md, CLAUDE.md, D6_PLAN.md dan PAKET_P1_PARKOUR.md dari main terbaru. Cek pekerjaan terbaru di main sebelum memulai. Pertahankan susunan jalan, arah hadap, pintu, jalur misi, minimap, lokasi objek interaksi dan mekanik permainan.

- [CityData.ts](src/world/kota/CityData.ts) mengatur posisi, arah, ukuran, pijakan dan collision. [CityBuilder.ts](src/world/kota/CityBuilder.ts) menggambar struktur, fondasi, jalan dan detail. [CityDressing.ts](src/world/kota/CityDressing.ts) memilih model. Pastikan hanya satu model menempati tiap kavling.
- [BotanicaHomes.ts](src/world/kota/BotanicaHomes.ts) berisi contoh blok rumah Glen & tiga tetangga timur pada X −63 (`perumahan-house-57` Z −19,8, `56` Z −28,2, `55` Z −36,6) beserta taman setapak, pohon bercabang bulat, lampu membulat, dan pijakan beranda/kanopi terintegrasi. Satukan detail per blok, pakai ulang atlas genteng 512 × 512. Hitung sumbu lokal dan proyeksi kanopi dari FACE_VEC sebelum memperluas ke orientasi lain.
- [Sky.ts](src/world/kota/Sky.ts) dan [SkyClouds.ts](src/world/kota/SkyClouds.ts) mengatur langit biru-toska & awan kumulus 3D (1 draw call `InstancedMesh`, sinkron dengan Pagi/Senja/Malam). [CityNature.ts](src/world/kota/CityNature.ts), [TreeMaterial.ts](src/world/kota/TreeMaterial.ts), [CityTerrain.ts](src/world/kota/CityTerrain.ts), [CityRiver.ts](src/world/kota/CityRiver.ts) dan [IslandScenery.ts](src/world/kota/IslandScenery.ts) menjadi titik awal alam dan air.
- Gunakan [ChunkStreamer.ts](src/world/kota/ChunkStreamer.ts) untuk detail dekat, model ringan untuk jarak jauh dan material bersama untuk bentuk berulang. Hindari objek per helai daun atau genteng. Gunakan tekstur dan warna vertex untuk detail halus. Jaga variasi deterministik. Periksa sambungan antarblok saat terbang.
- Setiap PR menyertakan tangkapan 844 × 390 dan desktop dari posisi sebanding. Bandingkan draw calls, segitiga, waktu frame dan FPS sesudah semua aset dimuat. Target proyek 30 FPS HP dan 60 FPS desktop. Bedakan pengukuran perangkat fisik dari emulasi.
- Jalankan npm run build, npm run check:reach dan npm run check:quiz. Jika IPC tsx diblokir, jalankan node --import tsx scripts/reachability.ts. Pemeriksaan rute membaca fisika. Cek juga pijakan visual dan rute peti → atap rumah Glen. Pemilik menguji permainan penuh sesuai kesepakatan.
- Satu tahap per PR. Perbarui PROGRESS.md, catat keterbatasan, cek CI, merge dan tunggu Pages. Kirim link ke area yang dikerjakan dan minta masukan sebelum memperluas.
