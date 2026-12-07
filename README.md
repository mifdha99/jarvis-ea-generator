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
