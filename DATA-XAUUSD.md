# XAUUSD: 60 menit tick Bid/Ask historis

Sumber: [Carlos Silva, XAU/USD Tick Data (May 2021–May 2026)](https://huggingface.co/datasets/CarlosSilva1/xauusd-ticks), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Data mencakup 4 Mei 2026 pukul 14:00–15:00 UTC (21:00–22:00 WIB). Diambil dari `year=2026/month=05/XAUUSD-2026-05-part0000.parquet`. Hanya waktu, Bid, dan Ask yang disalin dan dikodekan sebagai milidetik sejak awal jam dan harga dalam seperseribu dolar. Tidak disaring, tidak diisi dengan interpolasi, dan waktu tick ganda dipertahankan.

Penyedia menggambarkan data sebagai rekonstruksi dari feed broker. Ini bukan data dari akun MT5 pengguna dan bukan harga live. File `xauusd-60m.js` dibaca dari repositori ini; versi HTML offline menyimpan datanya langsung di dalam file. Keduanya tidak menghubungi penyedia data saat replay.
