# JARVIS Strategy Lab

[Buka JARVIS Strategy Lab](https://mifdha99.github.io/jarvis-ea-generator/). Atur layering, biaya simulasi, dan lihat statistik serta riwayat transaksi. Gunakan data demo sintetis untuk mencoba antarmuka, atau impor CSV OHLC historis. Hasil dihitung berdasarkan candle, bukan replay tick atau eksekusi MT5.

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
