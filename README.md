# JARVIS EA Lab · Generator dan Simulator

Alat web bahasa Indonesia untuk membuat file sumber Expert Advisor (.mq5).
Tidak memakai API key, server AI, akun broker, atau koneksi ke terminal MT5.

## Simulator di browser

[Buka Simulator Strategi](https://mifdha99.github.io/jarvis-ea-generator/simulator.html). Uji order manual dan logika jika–maka dengan data contoh atau impor CSV/TSV tick Bid/Ask. Data contoh sintetis. Simulator bukan mesin Strategy Tester MT5 dan tidak mengekspor aturan simulator ke .mq5. Untuk pakai offline, simpan simulator.html, sim.css, sim-engine.js, dan sim-ui.js dalam folder yang sama.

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

Browser menyimpan draf di perangkat. Gunakan JSON untuk memindahkan aturan ke perangkat lain. **Unduh EA .mq5** mengekspor aturan siklus (tidak termasuk aturan sederhana dan order manual) serta timeframe/EMA yang telah diterapkan. File dibatasi ke MT5 Strategy Tester akun hedging; kompilasi dan pengujian native belum diverifikasi. Browser memakai Bid historis untuk candlestick, sementara MT5 memakai seri chart simbol broker; eksekusi, batas broker, likuiditas, dan spread bisa berbeda. SL/TP yang dipasang setelah fill tidak menjamin proteksi pada harga yang diminta.

Uji mesin replay: `node test-replay.cjs && node test-cycle.cjs`.
