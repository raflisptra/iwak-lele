'use strict';
/**
 * API read-only: data analisis gabungan CSV (189 baris, 63 PCAPNG).
 * Tidak mengubah CSV, file PCAPNG, maupun PostgreSQL.
 * Daftarkan di backend/src/app.js:
 *   const analysisCombinedRoutes = require('./routes/analysisCombinedRoutes');
 *   app.use('/api/analysis/combined', analysisCombinedRoutes);
 */
const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');
const router = express.Router();
const ROOT = path.resolve(__dirname, '../../..'); // backend/src/routes -> project root
const FILE = path.join(ROOT, 'hasil_qos_gabungan', 'Gabungan_Analisis_QoS_SmartPond_189_Baris.csv');

function parseCsv(source) {
  const text = String(source).replace(/^\uFEFF/, '');
  const result = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += char;
    } else if (char === '"' && cell.length === 0) quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x !== '')) result.push(row);
      row = [];
    } else cell += char;
  }
  if (quoted) throw new Error('Tanda petik CSV tidak tertutup');
  if (cell !== '' || row.length) { row.push(cell); result.push(row); }
  if (!result.length) return [];
  const headers = result.shift();
  if (new Set(headers).size !== headers.length) throw new Error('Header CSV duplikat');
  return result.map((values, i) => {
    if (values.length !== headers.length) throw new Error(`Kolom CSV baris ${i + 2}: ${values.length}, seharusnya ${headers.length}`);
    return Object.fromEntries(headers.map((header, j) => [header, values[j]]));
  });
}

const numberFields = [
  'No', 'Setting', 'Frame_TCP_CSV', 'Laju_Frame_CSV_kbps_2arah',
  'Laju_TCP_CSV_kbps_2arah', 'Pesan_JSON_Terbaca', 'Celah_Seq_Teramati',
  'Uplink_Paket_Excel', 'Throughput_Uplink_Excel_kbps',
  'Payload_TCP_Uplink_Excel_kbps', 'NonRetrans_Uplink_Excel_kbps',
  'Wire_Overhead_Excel_pct', 'Retrans_TCP_Segmen_Excel',
  'TCP_ACK_RTT_Excel_ms', 'Sampel_RTT', 'HTTP_Response_Excel_ms',
  'Sampel_HTTP', 'Delay_1Arah_ms', 'Jitter_TIPHON_ms',
  'PacketLoss_Aktual_pct', 'Goodput_Aplikasi_kbps', 'Overhead_Aplikasi_pct'
];
function toNumberOrNull(text) {
  if (text === undefined || text === null || String(text).trim() === '') return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

router.get('/', async (_req, res) => {
  try {
    const raw = await fs.readFile(FILE, 'utf8');
    const rows = parseCsv(raw).map(r => {
      const entry = { ...r };
      for (const key of numberFields) entry[key] = toNumberOrNull(r[key]);
      return entry;
    });
    const total_file = new Set(rows.map(r => r.File_PCAP_CSV)).size;
    res.json({
      success: true,
      source: 'Gabungan CSV Wireshark dan audit; hanya baca file lokal, tidak mengubah PostgreSQL',
      total: rows.length,
      total_file,
      matched: rows.filter(r => r.Status_Pencocokan.startsWith('COCOK')).length,
      rtt_tersedia: rows.filter(r => r.TCP_ACK_RTT_Excel_ms !== null).length,
      http_response_tersedia: rows.filter(r => r.HTTP_Response_Excel_ms !== null).length,
      belum_diukur: ['Delay satu arah', 'Jitter TIPHON', 'Packet loss aktual', 'Goodput aplikasi', 'Overhead aplikasi'],
      data: rows
    });
  } catch (error) {
    console.error('[CSV gabungan]', error);
    const missing = error.code === 'ENOENT';
    res.status(missing ? 404 : 500).json({
      success: false,
      message: missing ? 'File CSV gabungan belum ditemukan di hasil_qos_gabungan.' : 'Gagal membaca CSV gabungan. Lihat terminal Node.js.'
    });
  }
});
module.exports = router;
module.exports.parseCsv = parseCsv; // memudahkan pengujian lokal
