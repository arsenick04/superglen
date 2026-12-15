# Kota Botanica • Rencana model bangunan untuk Sol

**Mulai dari sini.** Buka [deret contoh di depan rumah Glen](https://arsenick04.github.io/superglen/?level=kota&free=1&spot=rumah-glen). Cek dari trotoar, lalu berjalan ke arah utara melewati tiga tetangga. Minta pemilik memilih bentuk dan warna yang paling cocok sebelum mengerjakan PR 2. Empat rumah ini adalah prototipe. Catat revisi pemilik di bagian keputusan di bawah.

![Empat rumah, tampilan sebelumnya di kiri dan prototipe di kanan](docs/c2/botanica-homes.jpg)

## Keputusan pemilik dan acuan

- Fokus pada **bentuk arsitektur dan warna** untuk pemain anak-anak. Pertahankan kamera third-person, bidang pandang, jarak dan ketajaman permainan. Efek miniatur, tilt-shift dan blur dikecualikan.
- Gunakan tata kota, lokasi pintu, rute misi, minimap, kendaraan, NPC, waktu, skala pemain dan sistem parkour yang berlaku. Pengerjaan bertahap melalui PR kecil. Satu PR selesai, cek CI, merge dan tunggu Pages, kirim link untuk dicoba. Pemilik menangani pengujian bermain di perangkat.
- Tiga ilustrasi yang dikirim pemilik di chat menjadi acuan visual. File asli ilustrasi tidak tersedia dalam checkout. Ringkasan berikut dan gambar perbandingan di atas bisa digunakan secara mandiri.

| Ilustrasi | Detail yang diambil | Penerapan di kota |
| --- | --- | --- |
| Desa di jalan berkelok, rumah krim, atap merah dan menara pastel | Siluet jelas, genteng berlapis berujung bulat, pintu kayu dan jendela menjorok, proporsi ramah anak | Acuan utama rumah. Satu ciri besar per rumah. Simpan atap kerucut untuk menara yang bentuk fisiknya sesuai. |
| Sungai biru di antara tebing hangat dan rumput | Peralihan warna hangat ke dingin, bidang besar, tepi lunak | Batu fondasi madu, panel biru dingin, lis hangat. Sungai dan medan berada di luar lingkup. |
| Jalan setapak dan pepohonan bulat | Kelompok bentuk berukuran berbeda, kontras terang-gelap yang memisahkan objek | Aksen berkelompok di ambang jendela, sudut tumpul dan bayangan di bawah teritis. Pohon dan jalan bisa dibahas terpisah. |

Glen harus mudah ditemukan dari belakang, terutama saat memakai kostum merah. Sisakan bidang dinding terang di tinggi kepala. Batasi merah pekat pada bagian kecil seperti pintu atau lambang. Gunakan warna dan bentuk bersama agar anak bisa membedakan tujuan ketika warna berubah saat senja.

## PR 1 • Contoh yang dapat dimainkan

Semua rumah dalam contoh menghadap timur, berada pada X −63 dan memakai skala meter. Urutan dari rumah Glen menuju utara.

| ID perumahan-house | Z | Dinding | Atap | Lis | Pintu | Ciri utama |
| --- | ---: | --- | --- | --- | --- | --- |
| 58 • Glen | −11,4 | `#FFDC98` | `#E05442` | `#258F88` | `#D14B31` | Satu puncak depan dengan bintang emas, pintu tengah, peti samping |
| 57 | −19,8 | `#FFC5A4` | `#398A84` | `#39777C` | `#9E4F39` | Dua puncak dan dua jendela loteng |
| 56 | −28,2 | `#C2E3E6` | `#9D6593` | `#64558C` | `#4579A2` | Atap perisai sederhana, dua jendela bundar |
| 55 | −36,6 | `#E3EBBB` | `#D77A42` | `#528366` | `#48896B` | Satu puncak berjendela, daun pintu hijau |

Bingkai krim `#FFF2CF`, kayu `#985336`, kaca `#39738C`. Gunakan warna bersama untuk mengikat satu jalan. Jika pemilik meminta variasi tambahan, coba teras lengkung pendek, daun jendela atau panel kayu separuh tinggi. Pertahankan akses ke AC dan kanopi.

## Urutan PR dan estimasi awal

Estimasi mencakup pekerjaan aktif per tahap. Waktu review, tes perangkat, pembuatan aset eksternal dan revisi artistik dihitung terpisah. Perbarui estimasi setelah pemilik mencoba contoh. Angka ini mengasumsikan komponen modular bisa dipakai ulang.

| PR | Cakupan | Hasil yang diperiksa sebelum lanjut | Estimasi |
| --- | --- | --- | ---: |
| 1 | Empat rumah contoh | Bandingkan bintang, jenis jendela, atap dan palet dari posisi anak bermain | 45–90 menit |
| 2 | Perumahan | Uji rumah hadap utara, selatan dan barat serta ukuran berbeda. Buat variasi teras, bentuk atap, tirai dan daun jendela. Periksa barisan dari udara, fasad belakang, tabrakan dan semua rute atap. | 45–75 menit |
| 3 | Toko, restoran dan pasar | Kanopi kain, etalase dengan kedalaman, papan berbentuk ikon barang, kombinasi persik dan hijau. Periksa pintu misi, gang, jalur kios serta arena pasar. | 60–120 menit |
| 4 | Sekolah, bank, rumah sakit | Sekolah berkanopi biru dengan jam bundar, bank berkolom tebal, rumah sakit dengan pintu besar dan simbol kesehatan. Cek pertemuan Aara, atap bank, misi malam dan keterbacaan ikon. | 60–120 menit |
| 5 | Gedung Barongsai, tempat ibadah dan landmark | Pertahankan identitas dan simbol tiap tempat. Gunakan profil atap dan material yang sesuai. Verifikasi pintu lab dan akses belakang ke hutan. Minta pilihan pemilik sebelum mengganti aset khusus. | 60–120 menit |
| 6 | Penyelarasan dan performa | Bandingkan siang, senja, malam dan hujan. Audit penggunaan memori, jendela yang berkedip, sambungan bangunan, batas jarak detail dan FPS saat terbang. | 45–90 menit |

## Catatan implementasi

1. Baca `AGENTS.md`, `CLAUDE.md`, `D6_PLAN.md`, serta `PAKET_P1_PARKOUR.md`. Mulai dari main terbaru. Cek perubahan Antigravity sebelum menyentuh file bersama.
2. [CityData.ts](src/world/kota/CityData.ts) menyediakan ukuran, arah hadap, level tanah, bentuk atap dan daftar pijakan. Rumah Glen dipilih generator lewat properti `glen`. ID numerik contoh bisa berubah bila generator berganti. Validasi ulang keempat ID dan posisi saat memperbarui data.
3. [BotanicaHomes.ts](src/world/kota/BotanicaHomes.ts) mengatur palet, geometri dan tekstur genteng. Empat model digabung dalam satu mesh dengan satu atlas 512 × 512 yang dibuat saat memuat kota. Puncak depan, pot dan lis merupakan detail visual. Periksa khusus lintasan Glen melewati puncak kecil di atas pintu dan sisi teritis. Cocokkan bentuk besar dengan fisika bila perlu.
4. [CityDressing.ts](src/world/kota/CityDressing.ts) melewati model lama untuk daftar contoh. [CityBuilder.ts](src/world/kota/CityBuilder.ts) tetap menggambar fondasi dan pijakan. [KotaLevel.ts](src/world/kota/KotaLevel.ts) menyediakan lokasi uji `spot=rumah-glen` di mode bebas.
5. **Sebelum memperluas** ubah fungsi yang khusus hadap timur menjadi koordinat lokal. Hitung lebar dan kedalaman sesuai `face`, proyeksikan posisi kanopi terhadap sumbu fasad, lalu putar sekali memakai `FACE_VEC`. Tangani rumah tanpa kanopi, lereng dan petak sempit. Pilih varian stabil berdasarkan ID atau koordinat. Sediakan versi murah untuk jarak jauh, termasuk warna atap dominan. Sebar detail dekat melalui `ChunkStreamer` atau batch per blok. Hindari memuat geometri lengkap seluruh kota setiap saat.
6. Pertahankan nilai naik-turun dari `src/config/parkour.ts`. Jaga agar bagian yang bisa diinjak sejajar dengan permukaan yang dilihat pemain. Verifikasi rute secara manual jika siluet berubah. Pemeriksaan reachability membaca data fisika, sehingga geometri hias yang menembus pemain perlu diamati langsung.

## Pemeriksaan dan serah terima

- Jalankan `npm run build`, `npm run check:reach` dan `npm run check:quiz`. Jika sandbox memblokir IPC tsx, jalankan `node --import tsx scripts/reachability.ts`. Simpan hasil dan tangkapan layar di PR. Ikuti arahan pemilik untuk waktu smoke test penuh.
- Kamera uji awal 844 × 390, kualitas rendah, siang. Perbandingan untuk tiap rumah menggunakan kamera 8 m di depan fasad, 3 m ke samping, tinggi 2,8 m dari dasar. Untuk cek aktual buka link di atas, dekati pintu dan putar kamera, lompati peti, naik ke atap, lalu periksa dari udara.
- Ukur panggilan gambar, segitiga dan FPS di sudut yang sama sebelum/sesudah serta ketika melintasi batas blok. Target proyek 30 FPS HP dan 60 FPS desktop. Pisahkan angka perangkat fisik dari emulasi.
- Periksa pergantian level kota → lab → kota untuk kebocoran material atau tekstur. Pastikan karakter tidak terjebak, tujuan misi terbaca dan pergantian hari tetap berfungsi.
- Perbarui `PROGRESS.md` dan bagian keputusan berikut tiap selesai satu tahap.

## Keputusan yang menunggu pemilik

- Apakah tinggi rumah dan ukuran jendela sesuai saat dilihat dari kamera Glen?
- Pilih satu atau dua rumah favorit sebagai dasar variasi lingkungan. Catat ciri yang ingin diganti.
- Prioritas berikutnya adalah PR 2 setelah contoh disetujui. Kamera dan susunan jalan mengikuti keputusan awal.
