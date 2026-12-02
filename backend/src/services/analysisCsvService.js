'use strict';
/* Membaca CSV hasil Python saja. Tidak membuka koneksi PostgreSQL dan tidak menulis ke database. */
const fs = require('node:fs/promises');
const path = require('node:path');

// Dari backend/src/services naik ke D:/pcap-importer, bukan backend/.
const projectRoot = process.env.ANALYSIS_ROOT
  ? path.resolve(process.env.ANALYSIS_ROOT)
  : path.resolve(__dirname, '../../..');

// Parser CSV standar: mendukung BOM, koma di dalam petikan, petikan ganda, CRLF,
// dan newline di dalam nilai berpetikan. Tidak perlu package npm tambahan.
function parseCsv(source) {
  const text = String(source).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell.length === 0) {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell); cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i+1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (quoted) throw new Error('CSV memiliki tanda petik yang tidak ditutup.');
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows[0];
  if (headers.some(x => !x)) throw new Error('Ada judul kolom CSV kosong.');
  return rows.slice(1).map((r, index) => {
    if (r.length !== headers.length) {
      throw new Error(`Jumlah kolom CSV tidak sesuai pada baris data ${index + 2}: ${r.length}, seharusnya ${headers.length}`);
    }
    return Object.fromEntries(headers.map((name, j) => [name, r[j]]));
  });
}
function numberOrNull(value) {
  if (value == null || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function readOnlyPath(folder, filename) {
  return path.join(projectRoot, folder, filename);
}
async function loadCsv(folder, filename, optional = false) {
  const target = readOnlyPath(folder, filename);
  try { return { rows: parseCsv(await fs.readFile(target, 'utf8')), path: target }; }
  catch (error) {
    if (optional && error.code === 'ENOENT') return { rows: [], path: target, missing: true };
    error.message = `${error.message} [${target}]`;
    throw error;
  }
}
const keyFor = r => `${r.file_pcap}\u0000${r.protokol}`;
const numericFields = [
  'nilai_skenario_disetel','jumlah_frame_tcp','total_byte_frame','total_byte_payload_tcp',
  'durasi_pcap_detik','laju_trafik_frame_kbps','laju_payload_tcp_kbps',
  'persentase_byte_payload_tcp_terhadap_frame','pesan_json_terekstraksi',
  'delay_satu_arah_ms','jitter_tiphon_ms','packet_loss_aktual_persen',
  'response_time_aplikasi_ms','goodput_aplikasi_kbps','protocol_overhead_aplikasi_byte'
];
async function getAnalysis() {
  const [traffic, audit] = await Promise.all([
    loadCsv('hasil_qos_awal', 'hasil_analisis_trafik.csv'),
    loadCsv('hasil_audit_pesan', 'audit_file_protokol.csv', true)
  ]);
  const auditMap = new Map(audit.rows.map(r => [keyFor(r), r]));
  const rows = traffic.rows.map(r => {
    const match = auditMap.get(keyFor(r)) || {};
    const obj = {
      file_pcap: r.file_pcap,
      skenario: r.skenario,
      satuan_skenario: r.satuan_skenario,
      aes_dari_nama_file: r.aes_dari_nama_file,
      protokol: r.protokol,
      catatan: r.catatan || '',
      status_validasi_paket: match.status_validasi_paket || 'AUDIT_BELUM_TERSEDIA',
      jumlah_celah_seq_teramati: numberOrNull(match.jumlah_celah_seq_teramati),
      seq_unik_dalam_file: numberOrNull(match.seq_unik_dalam_file),
      status_pesan: match.status_pesan || 'AUDIT_BELUM_TERSEDIA'
    };
    for (const field of numericFields) obj[field] = numberOrNull(r[field]);
    return obj;
  });
  return {
    source: 'CSV hasil ekstraksi Python; bukan nilai QoS TIPHON lengkap dan bukan data PostgreSQL',
    total: rows.length,
    total_file: new Set(rows.map(r => r.file_pcap)).size,
    audit_tersedia: !audit.missing,
    kategori: Object.fromEntries(['baseline','latency','packetloss','bandwidth'].map(k =>
      [k, new Set(rows.filter(r => r.skenario === k).map(r => r.file_pcap)).size]
    )),
    metrik_belum_tersedia: ['delay_satu_arah_ms', 'jitter_tiphon_ms', 'packet_loss_aktual_persen', 'response_time_aplikasi_ms', 'goodput_aplikasi_kbps', 'protocol_overhead_aplikasi_byte'],
    data: rows
  };
}
module.exports = { getAnalysis, parseCsv };
