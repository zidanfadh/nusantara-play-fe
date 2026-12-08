# Format lagu untuk permainan Lagu Daerah

Panduan ini untuk tim konten. Kirim satu lagu sebagai **teks biasa** (boleh lewat email atau dokumen) dengan bentuk di
bawah ini. Tim pengembang memasukkannya ke permainan dan menjalankan pemeriksaan otomatis. Bila ada yang salah,
pemeriksaan menyebut nomor baris dan apa yang perlu diperbaiki.

> **Aturan hak lagu.** Hanya lagu yang sudah disetujui proyek yang boleh masuk permainan. Saat ini hanya
> "Cublak-Cublak Suweng" (Jawa Tengah). Jangan mengirim lagu lain, juga tidak sebagai contoh atau melodi sementara,
> sebelum hak pakainya jelas (lihat daftar periksa di akhir).

> **Catatan (Fase 43).** Contoh di bawah hanya menunjukkan bentuk kiriman. Melodi Cublak-Cublak Suweng di permainan
> sekarang diambil dari kiriman tim konten, `docs/lagu-daerah/submissions/cublak-cublak-suweng.txt`, dan masih menunggu
> pengecekan pemusik/kurator ("Dicek oleh" masih kosong).

## 1. Bentuk kiriman

```
Judul: Cublak-Cublak Suweng
Provinsi: Jawa Tengah
Nada dasar: Do = C
Birama: 4/4
Tempo: 96
Pencipta: Tradisional / NN
Dikaitkan dengan: Sering dikaitkan dengan Sunan Giri; hal ini belum dapat dipastikan.
Asal: Lagu dolanan (lagu permainan anak) berbahasa Jawa dari Jawa Tengah. …
Makna: Secara harfiah lagu ini bercerita tentang anting yang disembunyikan dan dicari. …
Sumber melodi: Ditulis dari ingatan oleh tim pengembang (tanpa rekaman, aransemen, atau buku lagu).
Dicek oleh: (kosong)
Hak pakai: Lagu tradisional tanpa pencipta yang masih hidup; disetujui proyek (Fase 42).
Varian: "suwenge ting gelenter" juga dinyanyikan "suwenge teng gelenter"; "pak empo lera-lere" juga "pak empo lirak-lirik"
Urutan: Bait, Bait (Ulang 1), Bait (Ulang 2)

[Bait]
not:   | [3 3] [5 3] 6 5 |
lirik: Cu-blak cu-blak su-weng,
not:   | [6 6] [1. 6] [5 6] 5 |
lirik: su-we-nge ting ge-len-ter,
```

- **Judul, Provinsi, Nada dasar, Birama, Tempo, Pencipta, Asal, Makna, Sumber melodi, Hak pakai** wajib diisi.
- **Provinsi**: salah satu provinsi yang punya desa di permainan: Aceh, Sumatera Selatan, Kepulauan Riau, Jawa Tengah,
  Sulawesi Selatan.
- **Nada dasar**: "Do = C", "Do = G", "Do = Bes" dan seterusnya. Permainan memainkan lagu dalam nada dasar ini.
- **Birama**: 2/4, 3/4 atau 4/4. **Tempo**: jumlah ketukan per menit (40 sampai 200).
- **Pencipta**: untuk lagu tradisional tulis "Tradisional / NN". Nama pencipta yang masih hidup hanya boleh dengan izin
  tertulis.
- **Dikaitkan dengan** (boleh kosong): tokoh atau asal yang sering disebut tetapi belum pasti. Tulis sebagai dugaan
  ("sering dikaitkan dengan …"), jangan sebagai fakta.
- **Asal** dan **Makna**: dalam kalimat sederhana untuk anak-anak dan keluarga. Tafsiran ditulis sebagai tafsiran.
- **Sumber melodi**: dari mana not angkanya: buku lagu (judul, penerbit, tahun, halaman), pemusik (nama dan perannya),
  atau "ditulis dari ingatan".
- **Dicek oleh**: siapa yang sudah mencocokkan not angka dengan cara lagu ini biasa dinyanyikan. Kosongkan bila belum.
- **Varian** (boleh kosong): ejaan atau kata lain yang juga dinyanyikan, dipisah titik koma.
- **Urutan**: bagian yang dimainkan, berurutan, dipisah koma. Bagian yang diulang ditulis lagi; nama yang ditampilkan
  boleh ditulis dalam kurung: `Bait, Bait (Ulang 1), Reff, Bait (Penutup)`.
- Setiap bagian dimulai dengan namanya dalam kurung siku, misalnya `[Bait]` atau `[Reff]`, lalu pasangan baris `not:`
  dan `lirik:`. Satu pasangan = satu baris lirik yang tampil di layar (karaoke).

## 2. Menulis not angka

Setiap tanda dipisah spasi. **Satu angka = satu ketukan.**

| Tulis | Artinya |
|---|---|
| `1 2 3 4 5 6 7` | do re mi fa sol la si, masing-masing satu ketukan |
| `.5` | titik **sebelum** angka: satu oktaf lebih rendah (titik di bawah angka di buku lagu) |
| `1.` atau `1'` | titik **sesudah** angka: satu oktaf lebih tinggi (titik di atas angka) |
| `.` | titik sendirian: istirahat satu ketukan |
| `-` | tahan nada sebelumnya satu ketukan lagi |
| `[3 5]` | dua nada dalam satu ketukan (garis paro di bawah angka); `[3 5 6 5]` = empat nada dalam satu ketukan |
| `\|` | garis birama |

- Setiap birama di antara dua garis birama harus berisi jumlah ketukan sesuai birama (4/4 = 4 ketukan).
- Baris yang tidak diawali `|` boleh dimulai dengan birama gantung yang lebih pendek (nada awal sebelum ketukan pertama).
- Di dalam `[ ]` boleh ada `.` (istirahat setengah ketukan) dan `-` (tahan).

## 3. Menulis lirik

- Pisahkan suku kata dengan tanda hubung, kata dengan spasi: `Cu-blak cu-blak su-weng,`
- **Setiap nada yang berbunyi mendapat satu suku kata.** Istirahat (`.`) dan tahan (`-`) tidak mendapat suku kata.
- Bila satu suku kata dinyanyikan di beberapa nada, tulis `_` untuk setiap nada tambahannya: `a _ ku` (a dinyanyikan di dua
  nada).
- Tanda baca boleh ditulis (koma, titik); ikut tampil di layar.

## 4. Contoh lengkap: satu baris

```
not:   | [2 2] [3 5] [3 2] 1 | 2 - - . |
lirik: so-po nggu-yu ndhe-li-ka-ke.
```

- Birama 1: `[2 2]` = so-po (dua nada dalam satu ketukan), `[3 5]` = nggu-yu, `[3 2]` = ndhe-li, `1` = ka. Jumlah: 4
  ketukan.
- Birama 2: `2` = ke, ditahan dua ketukan (`- -`), lalu istirahat satu ketukan (`.`). Jumlah: 4 ketukan.
- Nada yang berbunyi: 8 (2 2 3 5 3 2 1 2). Suku kata: 8 (so po nggu yu ndhe li ka ke). Pas.

Contoh pesan bila salah:

- `Birama 2 berisi 3 ketukan, seharusnya 4.` → ada ketukan yang kurang di birama itu.
- `Lirik tidak pas dengan nada: ada 8 nada tetapi 7 suku kata (kurang 1 suku kata).` → periksa tanda hubung atau `_`.
- `"8" bukan nada: not angka hanya memakai angka 1 sampai 7.`

## 5. Bagaimana lagu dimainkan

Permainan membuat sendiri jalur ketukan dari not angka: di tingkat Mudah sebagian nada pada ketukan kuat, di Sedang
sebagian besar nada, di Sulit semua nada (nada panjang ditahan). Nada yang lebih tinggi muncul di jalur sebelah kanan.
Tim konten tidak perlu menulis jalur; bila ada bagian yang terasa janggal, tim pengembang bisa mengatur jalur per nada.

## 6. Daftar periksa sebelum mengirim

Lagu baru masuk permainan dengan status **"menunggu tinjauan"** dan catatan "Melodi perlu dicek oleh
pemusik/kurator" sampai semua butir ini terpenuhi.

- [ ] **Hak pakai jelas.** Lagu tradisional tanpa pencipta yang masih hidup, ATAU izin tertulis dari pencipta / pemegang
      hak (lampirkan). Lagu dari rekaman, aransemen atau buku lagu tertentu tidak disalin: tulis melodinya sendiri.
- [ ] **Proyek sudah menyetujui lagu ini** untuk permainan (nama yang menyetujui dan tanggalnya).
- [ ] **Asal** ditulis jujur: yang pasti ditulis sebagai fakta, yang belum pasti sebagai "sering dikaitkan dengan …".
- [ ] **Pencipta**: "Tradisional / NN" atau nama pencipta dengan izin.
- [ ] **Sumber melodi** disebut (buku, pemusik, atau ingatan).
- [ ] **Melodi sudah dicek** oleh pemusik atau kurator yang mengenal lagu ini: nama, peran, tanggal (isi "Dicek oleh").
- [ ] **Lirik sudah dicek** (ejaan bahasa daerah) dan varian yang umum dicatat.
- [ ] **Makna** ditulis dalam kata sederhana dan sudah dibaca kurator.
- [ ] Pemeriksaan otomatis lolos (tim pengembang menjalankannya: `pnpm test`).

Kurator mengubah status menjadi "sedang ditinjau" lalu "disetujui". Lagu yang disetujui harus mencatat siapa yang mengecek
melodinya.
