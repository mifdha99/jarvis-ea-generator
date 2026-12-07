# JARVIS EA Lab · Generator dan Simulator

Alat web bahasa Indonesia untuk membuat file sumber Expert Advisor (.mq5).
Tidak memakai API key, server AI, akun broker, atau koneksi ke terminal MT5.

## Simulator di browser

[Buka Simulator Strategi](https://mifdha99.github.io/jarvis-ea-generator/simulator.html). Rancang siklus Jika–Maka, uji dengan replay Bid/Ask, lalu unduh .mq5 untuk MT5 Strategy Tester. Data contoh sintetis. Untuk pakai offline, ekstrak arsip sumber dan buka simulator.html tanpa memindahkan file pendampingnya.

## Pakai generator
Buka **JARVIS-EA-Generator.html** di browser. Pilih preset, atur nilai, klik **Buat kode EA**, lalu **Unduh .mq5**.
Alternatif untuk pengembangan: buka `dist/index.html` dengan berkas sefoldernya.

- Sinyal candle tertutup: Fractal, persilangan EMA, atau breakout rentang.
- Pilihan buy/sell, filter EMA dengan timeframe yang dapat dipilih, lot tetap atau persentase risiko, SL/TP poin atau ATR, trailing, dan filter spread.
- Sesi harian mengikuti jam server broker. Mode sekali jalan dihitung dari tick pertama di Strategy Tester, tanpa mengulang. Pada akhir sesi, EA mencoba menutup posisi pada tick berikutnya.
- Batas rugi dan target menggunakan perubahan ekuitas sejak sesi dimulai, termasuk posisi terbuka. Harga yang bergerak cepat, komisi, dan slippage dapat membuat hasil penutupan berbeda dari batas yang ditetapkan.
- Satu posisi per simbol. Tidak ada pending stop, recovery layer, atau martingale.

- Simpan dan muat setelan lewat file JSON.
- Journal menampilkan spread, jarak SL dari quote penutupan, dan minimum broker saat jarak stop tidak valid.

## Pengujian
Generator diperiksa dengan tiga preset dan perubahan konfigurasi. File EA belum dikompilasi di MetaEditor dan belum dibacktest.
Kode hasil ekspor hanya berjalan di MT5 Strategy Tester. Compile dari MetaEditor, lalu uji dengan **Every tick based on real ticks**.

### Rancang siklus EA dari aturan Jika–Maka

Di simulator, buka **Rancang siklus EA**. Muat contoh atau pilih kondisi dan tindakan per baris, kemudian pilih **Terapkan siklus & ulangi replay**. Putar replay dan periksa urutan tindakan di Journal. Aturan diproses dari atas ke bawah dan bisa berhasil sekali per siklus. Aturan tren diperiksa setiap candle tertutup setelah EMA siap; kondisi layer diperiksa per tick. Atur kapan posisi atau order layer berikutnya muncul, pasang TP/SL dari entry, aktifkan trailing saat harga mundur dari puncak atau melawan entry, dan pilih kondisi akhir. Akhiri siklus hanya menutup posisi dan membatalkan order milik siklus tersebut. Gunakan tombol **Ulangi setelah siklus selesai** untuk mencari sinyal lagi pada candle berikutnya.

Browser menyimpan draf di perangkat. Gunakan JSON untuk memindahkan aturan ke perangkat lain. **Unduh EA .mq5** mengekspor aturan siklus serta timeframe/EMA yang telah diterapkan. File dibatasi ke MT5 Strategy Tester akun hedging; kompilasi dan pengujian native belum diverifikasi. Browser memakai Bid historis untuk candlestick, sementara MT5 memakai seri chart simbol broker; eksekusi, batas broker, likuiditas, dan spread bisa berbeda. SL/TP yang dipasang setelah fill tidak menjamin proteksi pada harga yang diminta.

Uji mesin replay: `node test-replay.cjs && node test-cycle.cjs`.

### Simulasikan langsung dari chart

Buka **Layar penuh**, pilih **Buy** atau **Sell**, lalu atur lot dan jenis entry. Gunakan **TP** serta **SL / Trailing** untuk atur poin. Geser label entry, TP, SL, atau pemicu melawan di tepi chart. Menggeser rencana entry pasar akan mengubahnya menjadi order pending yang sesuai; Bid/Ask dan entry yang sudah terisi tidak dipindah. Setelah entry terisi, geser TP/SL atau pending saat replay dijeda; perubahan ke order aktif berlaku untuk replay itu saja.

**Jika harga melawan** dapat memasang layer 2, mulai trailing, menutup siklus, atau menjeda replay dan meminta tindakan. Atur SL cukup jauh jika aksi harus terjadi dulu. **Play dari titik ini** mulai dari kutipan saat ini. Saat posisi utama berakhir, siklus chart membersihkan sisa order dan berhenti. **Stop** menutup posisi dan membatalkan order virtual; **Jeda** tidak. Gunakan **Salin ke Rancang Siklus** untuk melanjutkan sebagai aturan EA. Aksi “Jeda dan pilih tindakan” perlu diganti aksi otomatis sebelum disalin.

XAUUSD historis 60 menit sudah disertakan. Lihat [atribusi data](DATA-XAUUSD.md). [Unduh versi satu file](JARVIS-Simulator-Offline.html) lalu buka file setelah terunduh untuk menjalankan semua fitur dan tick tanpa internet. Pengaturan simulasi awal untuk XAUUSD: point 0,01 dan ukuran kontrak 100 per lot, dapat diubah sesuai simbol broker. Uji chart dan data: `node test-chart-plan.cjs`.

### Tulis strategi di chart

Pilih **Tulis strategi**, ketik langkah dalam bahasa Indonesia, pilih **Baca strategi**, lalu baca ringkasannya dan **Terapkan ke chart**. Kalimat yang tidak dimengerti ditandai dan tidak diterapkan. Siapkan, geser, dan putar chart seperti biasa. **Tulis strategi** tidak mengirim isi strategi ke API, dan kolomnya juga tersedia pada file HTML offline.

Contoh:

```text
Jika tren naik, Buy 0,01 lot.
Jika Buy aktif, TP 300 poin dan SL 350 poin.
Jika harga mundur 100 poin dari puncak profit, trailing SL 50 poin.
Jika harga turun 200 poin dari entry dan trailing belum aktif, Buy Stop 400 poin 0,02 lot.
```

Kolom teks menggunakan pola kalimat, bukan AI umum. Ia mendukung satu entry awal dan beberapa cabang, dengan maksimal satu aksi penambahan layer. Untuk aturan lebih bebas, beberapa entry, atau siklus berulang, gunakan **Rancang Siklus**. “Tren” memakai EMA dari pengaturan chart saat ini, dengan candle tertutup. Letakkan trailing sebelum cabang yang mensyaratkan trailing belum aktif jika trailing harus menang saat kedua syarat terjadi pada tick yang sama. Uji parser: `node test-strategy-text.cjs`.

### Alur Visual

Tambah blok **BUY / SELL / BUY STOP / SELL STOP / BUY LIMIT / SELL LIMIT** atau **TP / SL / TRAILING SL / AKHIRI SIKLUS**. Tarik dari **Keluar** ke **Masuk**, atau ketuk kedua port secara berurutan di HP. Mulai terhubung ke order awal; blok lanjutan membaca posisi dari blok order yang benar-benar disambungkan. TP, SL, dan trailing mengatur order sumber kabel; untuk hasil TP/SL, sambungkan blok berikutnya dari port order lalu pilih kondisi “Posisi ditutup oleh TP/SL”. Blok lepas dan loop ditolak. Ubah prioritas kondisi dari sumber yang sama dengan **Dahulukan**.

**Terapkan ke chart → Putar → Ekspor .mq5 dari replay.** BUY STOP berada di atas Ask, SELL STOP di bawah Bid. Trailing hanya memperketat SL. Setiap aturan berjalan maksimal sekali per siklus. Semua berjalan lokal di browser, tanpa API atau menulis kode.

File ekspor memakai aturan yang benar-benar diterapkan ke replay, bukan draf editor berikutnya. Pengaturan replay, data historis, dan modul antarmuka tidak ikut ke file EA. File hasil ekspor dibatasi ke MT5 Strategy Tester akun hedging. Uji: `node test-flow.cjs` dan `node test-wire.cjs`.
