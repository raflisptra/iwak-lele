# SiLele IoT — Monitoring Kualitas Air dan Analisis Protokol Komunikasi

**Project Based Learning (PBL) | Analisis Performa Protokol Komunikasi pada Sistem Monitoring Kolam Lele Berbasis IoT**

SiLele IoT adalah proyek monitoring kualitas air kolam lele berbasis **ESP32** yang juga digunakan sebagai lingkungan pengujian komunikasi **MQTT, HTTP, dan WebSocket**. Sistem menggabungkan data pembacaan sensor, rekaman trafik Wireshark (PCAP/PCAPNG), hasil analisis Python, database PostgreSQL, dan dashboard web.

> **Status proyek:** pengolahan data PCAPNG, penyimpanan data historis, dan tampilan analisis sudah diuji secara lokal. Pemantauan sensor *real-time* serta sebagian parameter QoS final masih memerlukan pengukuran dan validasi lanjutan.

## Ruang lingkup

- **Perangkat:** ESP32-WROOM-32 dengan sensor suhu **DS18B20**, sensor **pH**, dan sensor **ketinggian air**.
- **Komunikasi:** MQTT, HTTP, dan WebSocket menggunakan payload telemetri JSON; skenario pengujian mencakup **AES aktif/nonaktif**.
- **Kondisi jaringan:** baseline, tambahan latency, packet loss yang dikonfigurasi, dan bandwidth limitation melalui Linux Gateway (`tc/netem`).
- **Analisis:** ekstraksi trafik dengan Python, audit identitas pesan (`node_id`, `boot_id`, `seq`), perbandingan protokol, serta visualisasi metrik terukur dan indikator pendukung.
- **Penyimpanan:** PostgreSQL untuk arsip PCAPNG, data analisis, dan riwayat pembacaan sensor.

## Fitur dashboard

| Menu | Fungsi |
| --- | --- |
| **Dashboard** | Antarmuka pemantauan parameter air; bagian sensor real-time bergantung pada integrasi ESP32. |
| **Perbandingan QoS** | Grafik/tabel perbandingan MQTT, HTTP, dan WebSocket dari hasil ekstraksi serta data gabungan. |
| **Skenario Uji** | Daftar pengujian baseline, latency, packet loss, bandwidth, dan AES beserta status rekaman. |
| **Log Data** | Riwayat sensor dari PostgreSQL, dengan filter protokol, pencarian, dan pagination. |
| **Arsip PCAPNG** | Daftar dan ringkasan file hasil penangkapan trafik yang disimpan. |

## Arsitektur ringkas

```text
ESP32 + sensor suhu/pH/water level
          │
          ├── MQTT ───────┐
          ├── HTTP ───────┼──> Backend Node.js ──> PostgreSQL ──> Dashboard SiLele
          └── WebSocket ──┘
                    │
             Jaringan uji / Linux Gateway
                    │
             Wireshark (PCAPNG)
                    │
             Ekstraksi & audit Python
                    │
             CSV hasil analisis ────────────────> API analisis ──> Dashboard
```

Alur analisis PCAPNG dan alur telemetri sensor berbeda: tersimpannya arsip Wireshark **tidak otomatis** berarti nilai sensor sudah tersedia di tabel pembacaan.

## Struktur direktori

Struktur utama proyek saat pengembangan:

```text
pcap-importer/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── routes/
│   │   ├── services/
│   │   └── server.js
│   ├── scripts/                # Utilitas backend dan impor historis
│   ├── .env.example
│   └── package.json
├── captures/                   # Berkas PCAP/PCAPNG lokal
├── css/                        # Styling website
├── database/                   # SQL struktur/pendukung database
├── hasil_audit_pesan/          # Audit seq, boot_id dan konsistensi pesan
├── hasil_ekstraksi/            # CSV ekstraksi dan metadata paket
├── hasil_qos_awal/             # Ringkasan analisis trafik tahap awal
├── hasil_qos_gabungan/         # Hasil gabungan CSV/Excel
├── js/                         # Interaksi dashboard dan visualisasi
├── .env.example
├── audit_pesan.py
├── extract_pcap.py
├── hitung_qos.py
├── import-pcap.js
├── export-pcap.js
├── index.html
├── package.json
└── README.md
```

> Beberapa direktori data dapat tidak disertakan dalam repositori publik untuk menjaga ukuran repositori dan kerahasiaan isi rekaman. Struktur dan nama file lokal bisa berkembang selama implementasi.

## Teknologi

- **Perangkat IoT:** ESP32, sensor DS18B20, pH, dan water level.
- **Backend/API:** Node.js, Express, komunikasi MQTT/WebSocket.
- **Database:** PostgreSQL; administrasi lokal menggunakan pgAdmin 4.
- **Analisis:** Python 3, Wireshark/PCAPNG, CSV/Excel.
- **Frontend:** HTML, CSS, JavaScript, ApexCharts; animasi memakai GSAP/ScrollTrigger, Motion, dan Lenis pada bagian yang terintegrasi.
- **Jaringan pengujian:** Linux Gateway dan `tc/netem`.

## Menjalankan di Windows

### 1. Persiapan

Pastikan **Node.js + npm**, **PostgreSQL**, dan **Python 3** terpasang. Siapkan database PostgreSQL lokal, lalu jalankan berkas SQL yang relevan dari direktori `database/` sesuai skema backend yang sedang digunakan. Dalam lingkungan pengujian proyek ini, nama database yang digunakan adalah `iwak-lele`.

Salin template konfigurasi yang tersedia menjadi `.env` pada direktori yang membutuhkannya (root dan/atau `backend`), kemudian isi koneksi PostgreSQL serta pengaturan protokol sesuai server lokal. **Jangan commit file `.env` atau kredensial.**

### 2. Jalankan backend

Dari PowerShell/terminal VS Code:

```powershell
cd D:\pcap-importer\backend
npm.cmd install
npm.cmd start
```

Periksa API:

- `http://localhost:3000/api/health` — status backend.
- `http://localhost:3000/api/sensor-readings` — riwayat pembacaan sensor.
- `http://localhost:3000/api/analysis/combined` — data analisis gabungan.
- `http://localhost:3000/api/pcaps/summary` — ringkasan arsip PCAPNG.

Akses dashboard melalui `http://localhost:3000/`, **jika backend telah dikonfigurasi untuk menyajikan frontend**.

### 3. Impor arsip PCAPNG (opsional)

Perintah berikut adalah alur import/export dari paket pengarsipan PCAPNG. Jalankan bila skrip dan konfigurasi root telah disiapkan:

```powershell
cd D:\pcap-importer
npm.cmd install
npm.cmd run import
```

Contoh pemeriksaan metadata file tersimpan melalui pgAdmin:

```sql
SELECT id, file_name, file_size_bytes,
       OCTET_LENGTH(file_content) AS saved_bytes
FROM public.pcap_captures
ORDER BY id;
```

Untuk ekspor satu berkas berdasarkan ID, gunakan perintah paket importer jika tersedia: `npm.cmd run export -- 1`.

### 4. Ekstraksi dan analisis awal (opsional)

Contoh perintah dari direktori root:

```powershell
python .\extract_pcap.py --input .\captures --output .\hasil_ekstraksi

python .\hitung_qos.py --summary .\hasil_ekstraksi\ringkasan_protokol.csv --paket .\hasil_ekstraksi\paket --output .\hasil_qos_awal

python .\audit_pesan.py --sensor .\hasil_ekstraksi\data_sensor_terekstraksi.csv --trafik .\hasil_qos_awal\hasil_analisis_trafik.csv --validasi .\hasil_qos_awal\validasi_file_paket.csv --output .\hasil_audit_pesan
```

Skrip ini membaca rekaman/catatan analisis dan menghasilkan CSV; tidak menggantikan proses validasi QoS aktual. Pada Windows, gunakan perintah `python` yang tersedia pada PATH.

## Data dan status pengujian lokal

Ringkasan dari lingkungan pengujian **per awal Desember 2026** (bukan angka dinamis yang otomatis diperbarui GitHub):

| Jenis data | Jumlah yang pernah diverifikasi |
| --- | ---: |
| Rekaman PCAPNG dalam arsip analisis | 63 file |
| Baris perbandingan file × protokol | 189 baris |
| Pembacaan sensor historis yang berhasil diimpor | 10.682 baris |
| Pembacaan historis MQTT | 3.412 |
| Pembacaan historis HTTP | 3.415 |
| Pembacaan historis WebSocket | 3.855 |

Pembacaan historis berasal dari data tanpa AES yang dapat diproses dalam CSV ekstraksi. Data dengan payload AES yang belum berhasil didekripsi tidak diperlakukan sebagai pembacaan sensor lengkap.

### Batasan interpretasi metrik

- **Laju trafik frame** dan **laju payload TCP** adalah metrik berbasis rekaman trafik; keduanya **bukan otomatis goodput aplikasi**.
- **TCP ACK RTT** tidak sama dengan **delay satu arah**.
- **Variasi interval frame** tidak otomatis memenuhi definisi **jitter TIPHON**.
- **Retransmission** atau **celah nomor `seq`** tidak boleh langsung disebut **packet loss aktual**.
- Estimasi goodput/overhead dan metrik *proxy* diberi label terpisah dari pengukuran QoS final.
- Pada rekaman historis yang dianalisis, nilai `water_level_pct` sangat sering `0%`. Status kalibrasi sensor belum terverifikasi; angka itu **tidak boleh diasumsikan** menggambarkan tinggi air sebenarnya. Nilai persen juga tidak dapat dikonversi ke cm tanpa acuan kalibrasi.

## Keamanan repositori GitHub

Berkas PCAPNG dapat memuat alamat IP, payload, atau informasi sensitif lainnya. **Periksa isi sebelum menjadikan repositori publik.**

Disarankan mengecualikan setidaknya berkas berikut melalui `.gitignore`:

```gitignore
.env
**/.env
node_modules/
**/node_modules/
exports/
captures/
```

Audit juga isi `hasil_ekstraksi/`, `hasil_audit_pesan/`, `hasil_qos_awal/`, dan `hasil_qos_gabungan/` sebelum mengunggahnya; publikasikan hanya dataset yang telah ditinjau atau dianonimkan. Jangan memasukkan password PostgreSQL, MQTT, token autentikasi, atau kunci AES ke repositori.

> `.gitignore` tidak otomatis menghapus berkas yang **sudah terlanjur dilacak Git**. Periksa hasil `git status` dan daftar berkas yang akan di-*commit* sebelum `git push`.

## Tahapan pengembangan selanjutnya

- Verifikasi koneksi dan pengiriman sensor ESP32 secara *real-time*.
- Pemeriksaan kualitas pembacaan dan kalibrasi water level.
- Pengukuran/validasi delay satu arah, jitter, packet loss aktual, response time, goodput, dan overhead sesuai definisi metode penelitian.
- Pengujian ulang dashboard dan API pada server bersama/tim.

---

**Catatan:** README ini mendokumentasikan struktur dan hasil yang telah dibahas dalam pengembangan SiLele. Berkas konfigurasi, skema SQL, serta perintah yang tersedia pada *checkout* tertentu tetap menjadi acuan utama bila ada revisi kode berikutnya.
