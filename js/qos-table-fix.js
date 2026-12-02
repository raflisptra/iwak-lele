/*
 * SiLele IoT — Perbaikan tabel Analisis Kualitas Layanan.
 * Baca saja GET /api/analysis/csv, tidak mengubah file CSV atau PostgreSQL.
 * Harus dimuat SETELAH js/app.js dan js/analysis-dashboard.js.
 */
(() => {
  'use strict';
  const API_URL = '/api/analysis/csv';
  const NAMES = ['MQTT', 'HTTP', 'WebSocket'];
  const CATEGORIES = { baseline: 'Baseline / normal', latency: 'Latency', packetloss: 'Packet loss', bandwidth: 'Bandwidth limitation' };
  const FIELDS = [
    ['Protokol', 'protokol', 0],
    ['Frame TCP', 'jumlah_frame_tcp', 0],
    ['Trafik frame (kbps)', 'laju_trafik_frame_kbps', 3],
    ['Payload TCP (kbps)', 'laju_payload_tcp_kbps', 3],
    ['Pesan JSON', 'pesan_json_terekstraksi', 0],
    ['Celah seq*', 'jumlah_celah_seq_teramati', 0],
    ['Delay (ms)', 'delay_satu_arah_ms', 2],
    ['Jitter (ms)', 'jitter_tiphon_ms', 2],
    ['Loss aktual (%)', 'packet_loss_aktual_persen', 2],
    ['Response (ms)', 'response_time_aplikasi_ms', 2],
    ['Goodput (kbps)', 'goodput_aplikasi_kbps', 3],
    ['Overhead aplikasi (byte)', 'protocol_overhead_aplikasi_byte', 0]
  ];
  const number = x => x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) ? null : Number(x);
  const format = (x, digits) => number(x) === null ? 'Belum terukur' : Number(x).toLocaleString('id-ID', { maximumFractionDigits: digits });
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (cls) node.className = cls;
    return node;
  };

  function start() {
    const select = document.getElementById('scenarioSelect');
    const table = document.getElementById('qosTable');
    if (!select || !table) {
      console.error('[QoS Table Fix] #scenarioSelect atau #qosTable tidak ditemukan');
      return;
    }
    if (table.dataset.qosFixed === 'yes') return;
    table.dataset.qosFixed = 'yes';
    const status = document.getElementById('qosDataStatus');
    const meta = document.getElementById('qosEvidenceMeta');
    const chart = document.getElementById('qosObservedChart');
    let all = [];
    let processing = false;

    function labelFor(row) {
      const cat = CATEGORIES[row.skenario] || row.skenario || 'Tidak diketahui';
      const n = number(row.nilai_skenario_disetel);
      const setting = row.skenario === 'baseline' || n === null ? '' : ` ${row.skenario === 'latency' ? '+' : ''}${n} ${row.satuan_skenario || ''}`;
      const aes = row.aes_dari_nama_file || 'AES tidak diketahui';
      return `${cat}${setting} | ${aes} | ${row.file_pcap}`;
    }

    function render() {
      if (processing || !all.length) return;
      processing = true;
      try {
        const file = select.value;
        const rows = all.filter(row => row.file_pcap === file);
        const first = rows[0];
        const header = el('thead');
        const hrow = el('tr');
        FIELDS.forEach(([title]) => hrow.appendChild(el('th', title)));
        header.appendChild(hrow);
        const body = el('tbody');
        for (const protocol of NAMES) {
          const datum = rows.find(row => row.protokol === protocol);
          const tr = el('tr');
          for (const [, key, digits] of FIELDS) {
            const raw = datum?.[key];
            const text = key === 'protokol' ? protocol : (!datum ? 'Tidak ditemukan' : format(raw, digits));
            const td = el('td', text, text === 'Belum terukur' || text === 'Tidak ditemukan' ? 'qos-unavailable' : '');
            tr.appendChild(td);
          }
          body.appendChild(tr);
        }
        // Tidak pernah menjadikan pengaturan latency/loss sebagai hasil pengukuran.
        table.replaceChildren(header, body);

        if (status) status.textContent = rows.length
          ? `Hasil pengamatan: ${file} — ${rows.length} baris protokol, berdasarkan CSV ekstraksi Python.`
          : 'Rekaman yang dipilih tidak mempunyai hasil ekstraksi.';
        if (meta) {
          meta.replaceChildren();
          if (first) {
            for (const item of [CATEGORIES[first.skenario] || first.skenario, `AES: ${first.aes_dari_nama_file || 'tidak diketahui'}`, `File: ${file}`]) {
              meta.appendChild(el('span', item, 'qos-evidence-tag'));
            }
          }
        }
        if (chart) renderBars(chart, rows);
      } finally {
        processing = false;
      }
    }

    function renderBars(target, rows) {
      target.replaceChildren();
      if (!rows.length) return;
      const max = Math.max(0.000001, ...rows.flatMap(r => [number(r.laju_trafik_frame_kbps) || 0, number(r.laju_payload_tcp_kbps) || 0]));
      const group = el('div', null, 'qos-evidence-bars');
      for (const protocol of NAMES) {
        const item = rows.find(r => r.protokol === protocol);
        const card = el('section', null, 'qos-evidence-bar-card');
        card.appendChild(el('h4', protocol));
        if (item) {
          for (const [key, title, cls] of [
            ['laju_trafik_frame_kbps', 'Trafik frame', 'frame'],
            ['laju_payload_tcp_kbps', 'Payload TCP', 'payload']
          ]) {
            const v = item.status_validasi_paket === 'CSV_KOSONG' ? null : number(item[key]);
            const itemDiv = el('div', null, 'qos-evidence-metric');
            const cap = el('div', null, 'qos-evidence-bar-label');
            cap.append(el('span', title), el('strong', v === null ? 'Tidak teramati' : format(v, 3) + ' kbps'));
            const track = el('div', null, 'qos-evidence-track');
            const fill = el('div', null, `qos-evidence-fill ${cls}`);
            fill.style.width = `${v === null ? 0 : Math.min(100, v / max * 100)}%`;
            track.appendChild(fill);
            itemDiv.append(cap, track);
            card.appendChild(itemDiv);
          }
        } else {
          card.appendChild(el('p', 'Tidak ada hasil klasifikasi protokol', 'qos-unavailable'));
        }
        group.appendChild(card);
      }
      target.appendChild(group);
    }

    function populate() {
      const existing = select.value;
      const files = new Map();
      all.forEach(row => { if (!files.has(row.file_pcap)) files.set(row.file_pcap, row); });
      const ordered = [...files.values()].sort((a, b) => {
        const ord = { baseline: 0, latency: 1, packetloss: 2, bandwidth: 3 };
        return (ord[a.skenario] ?? 9) - (ord[b.skenario] ?? 9) ||
          (number(a.nilai_skenario_disetel) ?? 0) - (number(b.nilai_skenario_disetel) ?? 0) ||
          a.file_pcap.localeCompare(b.file_pcap, 'id', { numeric: true });
      });
      select.replaceChildren();
      ordered.forEach(row => {
        const opt = el('option', labelFor(row));
        opt.value = row.file_pcap;
        select.appendChild(opt);
      });
      if (files.has(existing)) select.value = existing;
      else if (files.has('baseline.pcapng')) select.value = 'baseline.pcapng';
      render();
    }

    // Pakai handler sumber data riil; nonaktifkan .onchange lama dari DATA_QOS.
    select.onchange = null;
    select.addEventListener('change', render);
    // Jika app.js lama menulis ulang tabel berisi 'Slot kosong', pulihkan dari API.
    const observer = new MutationObserver(() => {
      if (processing || !all.length) return;
      const content = table.textContent || '';
      if (content.includes('Slot kosong') || content.includes('isi BAGIAN 5')) {
        queueMicrotask(render);
      }
    });
    observer.observe(table, { childList: true, subtree: true, characterData: true });

    async function load() {
      if (status) status.textContent = 'Memuat hasil ekstraksi dari API…';
      try {
        const response = await fetch(API_URL, { cache: 'no-store', headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = await response.json();
        if (json.success !== true || !Array.isArray(json.data)) throw new Error(json.message || 'Format API tidak sesuai');
        all = json.data;
        populate();
        console.info('[QoS Table Fix] Hasil dari API:', all.length, 'baris');
      } catch (error) {
        console.error('[QoS Table Fix]', error);
        if (status) status.textContent = `Gagal memuat tabel: ${error.message}`;
        // Tetap jangan menampilkan angka contoh sebagai hasil.
      }
    }
    window.SiLeleQoSTableFix = { reload: load, render };
    load();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
