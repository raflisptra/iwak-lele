/*
 * SiLele IoT — Perbandingan trafik Wireshark, versi perbaikan.
 * Membaca GET /api/analysis/combined (189 baris, 79 kolom termasuk 29 Data_Baru_).
 * Tidak menggunakan data dummy, tidak mengubah database, dan tanpa library UI wajib.
 * Cocok dengan ID panel analisis dari HTML_DITAMBAH_KE_SECTION_QOS.html.
 */
(() => {
  'use strict';
  const API = '/api/analysis/combined';
  const PAGE_SIZE = 12;
  const PROTOCOLS = ['MQTT', 'HTTP', 'WebSocket'];
  const CATEGORY = { baseline: 'Baseline', latency: 'Latency', packetloss: 'Packet loss', bandwidth: 'Bandwidth limitation' };

  // Adapter: mempertahankan nama field yang sudah dipakai komponen lama.
  // Tidak menulis / mengubah CSV, PostgreSQL, atau hasil perhitungan.
  function fromCombined(raw) {
    const matched = String(raw.Status_Pencocokan || '').startsWith('COCOK');
    const excluded = String(raw.Status_Excel || '').startsWith('EXCLUDE');
    const excelUsable = matched && !excluded;
    const n = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
    const aes = raw.AES_Terkonsolidasi === 'AES_ON' ? 'AES' :
      raw.AES_Terkonsolidasi === 'AES_OFF' ? 'tanpa AES' : 'tidak diketahui';
    const uncertain = String(raw.Dasar_AES || '').toLowerCase().includes('konfirmasi') ||
      raw.AES_Asli_CSV === 'tidak diketahui';
    const takeExcel = key => excelUsable ? n(raw[key]) : null;
    const newStatus = String(raw.Data_Baru_Status || '').trim().toUpperCase();
    const newMatched = raw.Data_Baru_Kecocokan === 'COCOK' &&
      ['INCLUDE', 'QUALIFIED', 'CORRECTED'].includes(newStatus);
    const takeNew = key => newMatched ? n(raw[`Data_Baru_${key}`]) : null;
    // Semua kolom mentah disimpan untuk rincian interaktif di tabel yang sudah ada.
    const newFields = Object.fromEntries(
      Object.entries(raw).filter(([key]) => key.startsWith('Data_Baru_'))
    );
    return {
      file_pcap: raw.File_PCAP_CSV, skenario: raw.Kondisi,
      nilai_skenario_disetel: n(raw.Setting), satuan_skenario: raw.Satuan,
      aes_dari_nama_file: aes, aes_perlu_konfirmasi: uncertain,
      protokol: raw.Protokol,
      jumlah_frame_tcp: n(raw.Frame_TCP_CSV),
      laju_trafik_frame_kbps: n(raw.Laju_Frame_CSV_kbps_2arah),
      laju_payload_tcp_kbps: n(raw.Laju_TCP_CSV_kbps_2arah),
      pesan_json_terekstraksi: n(raw.Pesan_JSON_Terbaca),
      jumlah_celah_seq_teramati: n(raw.Celah_Seq_Teramati),
      status_validasi_paket: raw.Validasi_CSV,
      status_excel: raw.Status_Excel || '',
      status_pencocokan: raw.Status_Pencocokan || '',
      excel_matched: matched, excel_excluded: excluded,
      uplink_kbps: takeExcel('Throughput_Uplink_Excel_kbps'),
      rtt_ms: excelUsable && n(raw.Sampel_RTT) > 0 ? n(raw.TCP_ACK_RTT_Excel_ms) : null,
      retrans_segm: takeExcel('Retrans_TCP_Segmen_Excel'),
      http_response_ms: excelUsable && n(raw.Sampel_HTTP) > 0 ? n(raw.HTTP_Response_Excel_ms) : null,
      wire_overhead_pct: takeExcel('Wire_Overhead_Excel_pct'),
      sampel_rtt: takeExcel('Sampel_RTT'), sampel_http: takeExcel('Sampel_HTTP'),
      new_status: newStatus, new_matched: newMatched,
      new_match_info: String(raw.Data_Baru_Kecocokan || ''),
      new_fields: newFields,
      latest_file: newMatched ? String(raw.Data_Baru_File_Rekaman || '') : '',
      latest_duration_s: takeNew('Durasi_s'), latest_target: takeNew('Target_Pesan_Nominal'),
      latest_telemetry: takeNew('Telemetry_Unik'), latest_frame_uplink: takeNew('Frame_Uplink'),
      latest_uplink_kbps: takeNew('Throughput_Uplink_kbps'),
      latest_goodput_sensor_est_kbps: takeNew('Goodput_Sensor_Estimasi_kbps'),
      latest_goodput_envelope_est_kbps: takeNew('Goodput_Envelope_Estimasi_kbps'),
      latest_interval_proxy_ms: takeNew('Interval_Frame_Proxy_ms'),
      latest_interval_p95_ms: takeNew('Interval_Frame_P95_ms'),
      latest_variation_proxy_ms: takeNew('Variasi_Interval_Proxy_ms'),
      latest_variation_p95_ms: takeNew('Variasi_Interval_P95_ms'),
      latest_nominal_deficit_pct: takeNew('Defisit_Pesan_Nominal_pct'),
      latest_seq_gap_proxy_pct: takeNew('Persen_CelahSeq_Proxy'),
      latest_retrans_uplink: takeNew('Retrans_TCP_Uplink'),
      latest_overhead_sensor_est_pct: takeNew('Overhead_Wire_Sensor_Estimasi_pct'),
      latest_overhead_envelope_est_pct: takeNew('Overhead_Wire_Envelope_Estimasi_pct'),
      latest_response_proxy_ms: takeNew('Respons_Server_Proxy_ms'),
      latest_response_p95_ms: takeNew('Respons_Server_P95_ms'),
      latest_rtt_proxy_ms: takeNew('TCP_RTT_Server_Proxy_ms'),
      latest_rtt_p95_ms: takeNew('TCP_RTT_Server_P95_ms'),
      latest_notes: String(raw.Data_Baru_Bukti_NTP_dan_Catatan || '')
    };
  }

  const metricOptions = [
    { key:'laju_trafik_frame_kbps',label:'Trafik frame 2 arah',unit:'kbps',digits:3 },
    { key:'laju_payload_tcp_kbps',label:'Payload TCP 2 arah',unit:'kbps',digits:3 },
    { key:'uplink_kbps',label:'Throughput uplink',unit:'kbps',digits:3 },
    { key:'rtt_ms',label:'TCP ACK RTT',unit:'ms',digits:3 },
    { key:'retrans_segm',label:'Retransmission TCP',unit:'segmen',digits:0 },
    { key:'http_response_ms',label:'Respons HTTP',unit:'ms',digits:3 },
    { key:'wire_overhead_pct',label:'Overhead wire uplink',unit:'%',digits:2 },
    // Metrik tambahan dari Hasil Uji QoS.xlsm. Hanya sebagai estimasi / proxy, bukan TIPHON.
    { key:'latest_uplink_kbps',label:'Throughput uplink 600 dtk',unit:'kbps',digits:3,newData:true },
    { key:'latest_goodput_sensor_est_kbps',label:'Goodput sensor (estimasi)',unit:'kbps',digits:4,newData:true },
    { key:'latest_goodput_envelope_est_kbps',label:'Goodput envelope (estimasi)',unit:'kbps',digits:4,newData:true },
    { key:'latest_interval_proxy_ms',label:'Interval frame (proxy)',unit:'ms',digits:2,newData:true },
    { key:'latest_interval_p95_ms',label:'Interval frame P95',unit:'ms',digits:2,newData:true },
    { key:'latest_variation_proxy_ms',label:'Variasi interval (proxy)',unit:'ms',digits:2,newData:true },
    { key:'latest_variation_p95_ms',label:'Variasi interval P95',unit:'ms',digits:2,newData:true },
    { key:'latest_nominal_deficit_pct',label:'Defisit pesan nominal (bukan loss)',unit:'%',digits:2,newData:true },
    { key:'latest_seq_gap_proxy_pct',label:'Celah seq (proxy)',unit:'%',digits:2,newData:true },
    { key:'latest_retrans_uplink',label:'Retransmission TCP uplink',unit:'segmen',digits:0,newData:true },
    { key:'latest_response_proxy_ms',label:'Respons server (proxy)',unit:'ms',digits:2,newData:true },
    { key:'latest_response_p95_ms',label:'Respons server P95',unit:'ms',digits:2,newData:true },
    { key:'latest_rtt_proxy_ms',label:'TCP RTT server (proxy)',unit:'ms',digits:2,newData:true },
    { key:'latest_rtt_p95_ms',label:'TCP RTT server P95',unit:'ms',digits:2,newData:true },
    { key:'latest_overhead_sensor_est_pct',label:'Overhead wire/sensor (estimasi)',unit:'%',digits:2,newData:true },
    { key:'latest_overhead_envelope_est_pct',label:'Overhead wire/envelope (estimasi)',unit:'%',digits:2,newData:true }
  ];
  function start() {
    const root = document.getElementById('analisisCsvPanel');
    if (!root) {
      console.error('[SiLele Analysis] Panel #analisisCsvPanel tidak ditemukan di index.html');
      return;
    }
    // Menghindari listener ganda bila script tag tercantum dua kali.
    if (root.dataset.analysisReady === 'yes') return;
    root.dataset.analysisReady = 'yes';
    const $ = id => document.getElementById(id);
    const e = {
      status: $('analysisStatus'), files: $('analysisFileCount'), count: $('analysisRowCount'),
      messages: $('analysisMessageCount'), category: $('analysisCategory'), aes: $('analysisAes'),
      protocol: $('analysisProtocol'), scenario: $('analysisScenario'), chart: $('analysisThroughputChart'),
      tbody: $('analysisTableBody'), showing: $('analysisShowing'), prev: $('analysisPrev'),
      next: $('analysisNext'), reload: $('analysisReload')
    };
    const required = ['status', 'files', 'count', 'messages', 'category', 'aes', 'protocol', 'scenario', 'chart', 'tbody', 'showing', 'prev', 'next', 'reload'];
    const missing = required.filter(key => !e[key]);
    if (missing.length) {
      console.error('[SiLele Analysis] ID HTML yang belum ada:', missing.join(', '));
      if (e.status) e.status.textContent = 'Panel belum lengkap: ' + missing.join(', ');
      return;
    }

    let data = [];
    let current = [];
    let page = 0;
    const set = (element, value) => { element.textContent = String(value); };
    const value = n => (n === null || n === undefined || n === '' || !Number.isFinite(Number(n))) ? null : Number(n);
    const display = (n, digits = 3) => {
      const num = value(n);
      return num === null ? '—' : num.toLocaleString('id-ID', { maximumFractionDigits: digits });
    };
    const categoryText = row => {
      if (row.skenario === 'baseline') return 'Normal / baseline';
      const label = CATEGORY[row.skenario] || row.skenario || 'Tidak diketahui';
      const val = row.nilai_skenario_disetel;
      return `${label}${val == null || val === '' ? '' : ' ' + (row.skenario === 'latency' ? '+' : '') + val}${row.satuan_skenario ? ' ' + row.satuan_skenario : ''}`;
    };

    function visibleRows() {
      return data.filter(row =>
        (!e.category.value || row.skenario === e.category.value) &&
        (!e.aes.value || (e.aes.value === 'tidak diketahui' ? row.aes_perlu_konfirmasi : row.aes_dari_nama_file === e.aes.value)) &&
        (!e.protocol.value || row.protokol === e.protocol.value)
      );
    }

    function scenarioOptions(rows) {
      const previous = e.scenario.value;
      const seen = new Map();
      for (const row of rows) if (!seen.has(row.file_pcap)) seen.set(row.file_pcap, row);
      const sorted = [...seen.values()].sort((a,b) => {
        const order = { baseline:0, latency:1, packetloss:2, bandwidth:3 };
        return (order[a.skenario] ?? 9) - (order[b.skenario] ?? 9) ||
          (value(a.nilai_skenario_disetel) ?? 0) - (value(b.nilai_skenario_disetel) ?? 0) ||
          String(a.file_pcap).localeCompare(String(b.file_pcap), 'id', {numeric:true});
      });
      e.scenario.replaceChildren();
      if (!sorted.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Tidak ada skenario';
        e.scenario.appendChild(opt);
        return;
      }
      for (const row of sorted) {
        const opt = document.createElement('option');
        opt.value = row.file_pcap;
        opt.textContent = `${categoryText(row)} · ${row.aes_dari_nama_file}${row.aes_perlu_konfirmasi ? ' (verifikasi)' : ''} · ${row.file_pcap}`;
        e.scenario.appendChild(opt);
      }
      if (seen.has(previous)) e.scenario.value = previous;
    }

    function cell(tr, content) {
      const td = document.createElement('td');
      td.textContent = content === null || content === undefined ? '—' : String(content);
      tr.appendChild(td);
    }
    const mainColumns = [
      ['File skenario', r => r.file_pcap],
      ['Kondisi disetel', r => categoryText(r)],
      ['AES', r => r.aes_dari_nama_file + (r.aes_perlu_konfirmasi ? ' (verifikasi)' : '')],
      ['Protokol', r => r.protokol],
      ['Frame TCP', r => r.status_validasi_paket === 'CSV_KOSONG' ? '—' : display(r.jumlah_frame_tcp,0)],
      ['Trafik frame 2 arah (kbps)', r => r.status_validasi_paket === 'CSV_KOSONG' ? '—' : display(r.laju_trafik_frame_kbps)],
      ['Payload TCP 2 arah (kbps)', r => r.status_validasi_paket === 'CSV_KOSONG' ? '—' : display(r.laju_payload_tcp_kbps)],
      ['Throughput uplink lama (kbps)', r => display(r.uplink_kbps)],
      ['TCP ACK RTT lama (ms)', r => display(r.rtt_ms)],
      ['Retransmission TCP lama', r => display(r.retrans_segm,0)],
      ['Respons HTTP lama (ms)', r => display(r.http_response_ms)],
      ['Pesan JSON', r => r.status_validasi_paket === 'CSV_KOSONG' ? '—' : display(r.pesan_json_terekstraksi,0)],
      ['Celah seq (bukan loss)', r => r.status_validasi_paket === 'CSV_KOSONG' ? '—' : display(r.jumlah_celah_seq_teramati,0)],
      ['Goodput sensor (estimasi, kbps)', r => display(r.latest_goodput_sensor_est_kbps,4)],
      ['Interval frame (proxy, ms)', r => display(r.latest_interval_proxy_ms,2)],
      ['Variasi interval (proxy, ms)', r => display(r.latest_variation_proxy_ms,2)],
      ['Defisit pesan nominal (%, bukan loss)', r => display(r.latest_nominal_deficit_pct,2)],
      ['Status data terbaru', r => r.new_matched ? r.new_status : 'Tanpa pasangan XLSM'],
      ['Validasi', r => `${r.status_validasi_paket || '—'}; ${r.excel_matched ? (r.excel_excluded ? 'Audit Excel lama' : 'Excel lama cocok') : 'Tanpa pasangan Excel lama'}`]
    ];
    const allNewLabels = {
      Data_Baru_Status: 'Status verifikasi sumber baru',
      Data_Baru_File_Rekaman: 'Nama file rekaman sumber baru',
      Data_Baru_WindowMulai_s: 'Awal jendela analisis (s)',
      Data_Baru_Durasi_s: 'Durasi analisis (s)',
      Data_Baru_Target_Pesan_Nominal: 'Target pesan nominal',
      Data_Baru_Telemetry_Unik: 'Pesan telemetry unik',
      Data_Baru_Frame_Uplink: 'Frame uplink',
      Data_Baru_Byte_Uplink: 'Byte uplink',
      Data_Baru_Byte_Dua_Arah: 'Byte dua arah',
      Data_Baru_Throughput_Uplink_kbps: 'Throughput uplink (kbps)',
      Data_Baru_Interval_Frame_Proxy_ms: 'Interval frame proxy (ms)',
      Data_Baru_Interval_Frame_P95_ms: 'Interval frame P95 (ms)',
      Data_Baru_Variasi_Interval_Proxy_ms: 'Variasi interval proxy (ms)',
      Data_Baru_Variasi_Interval_P95_ms: 'Variasi interval P95 (ms)',
      Data_Baru_Defisit_Pesan_Nominal_pct: 'Defisit nominal (%) — bukan packet loss',
      Data_Baru_Persen_CelahSeq_Proxy: 'Persentase celah seq proxy — bukan packet loss',
      Data_Baru_Retrans_TCP_Uplink: 'Retransmission TCP uplink (segmen)',
      Data_Baru_Goodput_Sensor_Estimasi_kbps: 'Estimasi goodput sensor (kbps)',
      Data_Baru_Goodput_Envelope_Estimasi_kbps: 'Estimasi goodput envelope (kbps)',
      Data_Baru_Overhead_Wire_Sensor_Estimasi_pct: 'Estimasi overhead wire terhadap sensor (%)',
      Data_Baru_Overhead_Wire_Envelope_Estimasi_pct: 'Estimasi overhead wire terhadap envelope (%)',
      Data_Baru_Respons_Server_Proxy_ms: 'Respons server proxy (ms)',
      Data_Baru_Respons_Server_P95_ms: 'Respons server P95 (ms)',
      Data_Baru_TCP_RTT_Server_Proxy_ms: 'TCP RTT server proxy (ms)',
      Data_Baru_TCP_RTT_Server_P95_ms: 'TCP RTT server P95 (ms)',
      Data_Baru_Byte_Sensor_Berguna_Estimasi: 'Estimasi byte sensor berguna',
      Data_Baru_Byte_Envelope: 'Byte envelope',
      Data_Baru_Bukti_NTP_dan_Catatan: 'Bukti sinkronisasi / catatan',
      Data_Baru_Kecocokan: 'Status pencocokan rekaman'
    };
    function makeNewDetails(r) {
      const wrapper = element('div','qos-new-details');
      const title = element('p','qos-new-detail-intro',
        r.new_matched ? `29 kolom dari Hasil Uji QoS.xlsm · Status ${r.new_status} · Jendela analisis ${display(r.latest_duration_s,0)} detik.` :
          'Tidak ada pasangan dari Hasil Uji QoS.xlsm pada kombinasi ini; kolom baru dibiarkan kosong.');
      wrapper.append(title);
      const grid = element('dl','qos-new-details-grid');
      for (const [key,label] of Object.entries(allNewLabels)) {
        const raw = r.new_matched ? r.new_fields[key] : null;
        const item = element('div','qos-new-detail-item');
        item.append(element('dt',null,label),element('dd',null,raw === null || raw === undefined || String(raw).trim()==='' ? '—' : String(raw)));
        grid.appendChild(item);
      }
      wrapper.appendChild(grid);
      wrapper.appendChild(element('p','qos-new-detail-disclaimer',
        'Angka proxy/estimasi berasal dari workbook terbaru: bukan delay satu arah, jitter TIPHON, packet loss aktual, maupun goodput aplikasi terukur.'));
      return wrapper;
    }
    function renderTable() {
      const maxPage = Math.max(0, Math.ceil(current.length/PAGE_SIZE) - 1);
      page = Math.max(0, Math.min(maxPage, page));
      const slice = current.slice(page*PAGE_SIZE, (page+1)*PAGE_SIZE);
      const table=e.tbody.closest('table');
      const trh=element('tr');
      mainColumns.forEach(([label])=>trh.appendChild(element('th',null,label)));
      trh.appendChild(element('th',null,'Detail 29 kolom'));
      const thead=element('thead'); thead.appendChild(trh);
      if (table) {
        const oldHead=table.querySelector('thead');
        if (oldHead) oldHead.replaceWith(thead);
        else table.insertBefore(thead,e.tbody);
      }
      e.tbody.replaceChildren();
      if (!slice.length) {
        const tr=element('tr'),td=element('td',null,data.length ? 'Tidak ada hasil untuk filter ini.' : 'Belum ada data gabungan dari API.');
        td.colSpan=mainColumns.length+1;tr.appendChild(td);e.tbody.appendChild(tr);
      } else for (const r of slice) {
        const tr=element('tr');
        if (!r.excel_matched||r.excel_excluded||r.aes_perlu_konfirmasi||r.new_status==='QUALIFIED'||r.new_status==='CORRECTED'||!r.new_matched)tr.className='qos-row-attention';
        mainColumns.forEach(([,fn])=>cell(tr,fn(r)));
        const action=element('td');
        const btn=element('button','qos-detail-toggle','Lihat detail');
        btn.type='button';btn.setAttribute('aria-expanded','false');
        btn.setAttribute('aria-label',`Lihat 29 kolom terbaru untuk ${r.file_pcap} ${r.protokol}`);
        action.appendChild(btn);tr.appendChild(action);e.tbody.appendChild(tr);
        btn.addEventListener('click',()=>{
          const next=tr.nextElementSibling;
          if(next?.classList.contains('qos-new-detail-row')){
            next.remove();btn.textContent='Lihat detail';btn.setAttribute('aria-expanded','false');return;
          }
          const expand=element('tr','qos-new-detail-row');
          const td=element('td');td.colSpan=mainColumns.length+1;
          td.appendChild(makeNewDetails(r)); expand.appendChild(td);
          tr.insertAdjacentElement('afterend',expand);
          btn.textContent='Tutup detail';btn.setAttribute('aria-expanded','true');
        });
      }
      set(e.showing,current.length?`${page*PAGE_SIZE+1}–${page*PAGE_SIZE+slice.length} dari ${current.length} hasil`:'0 hasil');
      e.prev.disabled=page===0;
      e.next.disabled=page===maxPage||current.length===0;
    }

    // UI state only. Nilai perhitungan tetap berasal dari API/CSV Python.
    let rankMetric = 'laju_trafik_frame_kbps';
    const prefersReducedMotion = () => window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const numberFormat = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: 3, maximumFractionDigits: 3
    });

    function animateMetric(element, target, digits=3) {
      // Animasi hanya representasi angka; nilai sebenarnya tidak diubah.
      if (target === null) {
        element.textContent = '—';
        return;
      }
      if (prefersReducedMotion() || document.visibilityState === 'hidden') {
        element.textContent = target.toLocaleString('id-ID',{minimumFractionDigits: digits,maximumFractionDigits: digits});
        return;
      }
      const duration = 750;
      const fmt = n => n.toLocaleString('id-ID',{minimumFractionDigits: digits,maximumFractionDigits: digits});
      const startTime = performance.now();
      const tick = now => {
        if (!element.isConnected) return;
        const fraction = Math.min(1, (now - startTime) / duration);
        const easing = 1 - Math.pow(1 - fraction, 3);
        element.textContent = fmt(target * easing);
        if (fraction < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    function element(tag, className, textValue) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (textValue !== undefined) node.textContent = textValue;
      return node;
    }

    function renderChart() {
      // Kartu dari API aktual. Tidak memakai nilai contoh / data dummy.
      e.chart.replaceChildren();
      const file = e.scenario.value;
      if (!file) {
        set(e.chart, 'Pilih skenario untuk melihat perbandingan protokol.');
        return;
      }
      // Tetap tampilkan ketiga protokol meski filter tabel aktif, agar bisa berpindah kartu.
      const matches = PROTOCOLS.map(name => data.find(row =>
        row.file_pcap === file && row.protokol === name)).filter(Boolean);
      if (!matches.length) {
        set(e.chart, 'Belum ada data protokol untuk skenario ini.');
        return;
      }

      const toolbar = element('div', 'silele-chart-toolbar');
      const info = element('div', 'silele-chart-label');
      info.append(
        element('span', 'silele-chart-eyebrow', 'PERBANDINGAN DALAM SATU REKAMAN'),
        element('span', 'silele-chart-scenario', file)
      );
      const switcher = element('div', 'silele-metric-switch');
      switcher.setAttribute('role', 'group');
      switcher.setAttribute('aria-label', 'Pilih metrik perbandingan');
      // Mempertahankan tombol cepat seperti tampilan lama; tambahan tersedia di dropdown.
      for (const metric of metricOptions.slice(0,2)) {
        const btn=element('button','silele-metric-switch-btn',metric.label);
        btn.type='button';btn.setAttribute('aria-pressed',String(rankMetric===metric.key));
        if(rankMetric===metric.key)btn.classList.add('is-selected');
        btn.addEventListener('click',()=>{rankMetric=metric.key;renderChart();});
        switcher.appendChild(btn);
      }
      const metricSelect=element('select','silele-metric-select');
      metricSelect.setAttribute('aria-label','Metrik lainnya termasuk 29 kolom terbaru');
      const first=element('option',null,'Metrik lainnya (termasuk XLSM)');
      first.value='';metricSelect.appendChild(first);
      for(const metric of metricOptions.slice(2)){
        const opt=element('option',null,`${metric.label} (${metric.unit})`);
        opt.value=metric.key;metricSelect.appendChild(opt);
      }
      if(metricOptions.slice(2).some(m=>m.key===rankMetric))metricSelect.value=rankMetric;
      metricSelect.addEventListener('change',()=>{if(metricSelect.value){rankMetric=metricSelect.value;renderChart();}});
      switcher.appendChild(metricSelect);
      toolbar.append(info, switcher);
      e.chart.appendChild(toolbar);

      // Peringkat dihitung relatif pada metrik, file dan protokol yang tersedia.
      // CSV_KOSONG bukan bukti nilai packet loss ataupun laju trafik nol.
      const comparable = matches.filter(r =>
        r.status_validasi_paket !== 'CSV_KOSONG' && value(r[rankMetric]) !== null);
      const ranks = [...comparable].sort((a, b) =>
        value(b[rankMetric]) - value(a[rankMetric]));
      const uniqueLevels = [...new Set(ranks.map(r => value(r[rankMetric])))];
      const rankName = (row) => {
        if (!comparable.includes(row)) return 'Belum tersedia';
        if (uniqueLevels.length === 1) return 'Setara';
        const index = uniqueLevels.indexOf(value(row[rankMetric]));
        if (index === 0) return 'Tertinggi';
        if (index === uniqueLevels.length - 1) return 'Terendah';
        return 'Menengah';
      };
      const maxMetric = Math.max(0.000001, ...matches.flatMap(r => [
        value(r.laju_trafik_frame_kbps) || 0,
        value(r.laju_payload_tcp_kbps) || 0
      ]));

      const cards = element('div', 'silele-plot');
      for (const [index, name] of PROTOCOLS.entries()) {
        const row = matches.find(r => r.protokol === name);
        const card = element('article', 'silele-plot-group');
        card.style.setProperty('--card-order', index);
        if (!row) {
          card.append(element('strong', 'silele-protocol-title', name),
            element('p', 'silele-plot-unavailable', 'Tidak ada hasil klasifikasi protokol ini pada skenario terpilih.'));
          cards.appendChild(card);
          continue;
        }
        card.dataset.protocol = name;
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-pressed', String(e.protocol.value === name));
        card.setAttribute('aria-label', `Filter tabel untuk ${name}; klik lagi untuk menampilkan semua protokol`);
        if (e.protocol.value === name) card.classList.add('is-active');
        if (e.protocol.value && e.protocol.value !== name) card.classList.add('is-muted');

        const head = element('div', 'silele-protocol-head');
        const heading = element('div', 'silele-protocol-heading');
        heading.append(element('span', 'silele-protocol-mini-label', 'PROTOKOL'),
          element('strong', 'silele-protocol-title', name));
        const ranking = element('span', 'silele-protocol-rank', rankName(row));
        if (rankName(row) === 'Tertinggi') ranking.classList.add('is-top');
        head.append(heading, ranking);
        card.appendChild(head);

        const empty = row.status_validasi_paket === 'CSV_KOSONG';
        if (empty) card.appendChild(element('p', 'silele-plot-unavailable',
          'CSV paket kosong: tidak ada frame yang terklasifikasi; bukan bukti packet loss 100%.'));

        const hero = element('div', 'silele-protocol-hero');
        const heroLabel = element('span', 'silele-protocol-hero-label',
          (metricOptions.find(m => m.key === rankMetric)?.label || 'Metrik'));
        const heroNumberWrap = element('div', 'silele-protocol-hero-number');
        const heroNumber = element('strong', 'silele-number-animate');
        const heroTarget = empty ? null : value(row[rankMetric]);
        const selectedMetric=metricOptions.find(m=>m.key===rankMetric) || metricOptions[0];
        heroNumber.textContent = heroTarget === null ? '—' : display(heroTarget,selectedMetric.digits);
        heroNumberWrap.append(heroNumber, element('small', null, heroTarget === null ? '' : (metricOptions.find(m => m.key === rankMetric)?.unit || '')));
        hero.append(heroLabel, heroNumberWrap);
        card.appendChild(hero);

        const measures = element('div', 'silele-protocol-measures');
        for (const [label, key, color] of [
          ['Traffic frame', 'laju_trafik_frame_kbps', 'frame'],
          ['Payload TCP', 'laju_payload_tcp_kbps', 'payload-tcp']
        ]) {
          const numeric = empty ? null : value(row[key]);
          const metric = element('div', 'silele-plot-item');
          const cap = element('div', 'silele-plot-caption');
          const metricValue = element('span', 'silele-plot-value',
            numeric === null ? '—' : numberFormat.format(numeric) + ' kbps');
          cap.append(element('span', null, label), metricValue);
          const track = element('div', 'silele-plot-track');
          track.setAttribute('role', 'progressbar');
          track.setAttribute('aria-label', `${name} — ${label}, relatif terhadap nilai terbesar skenario`);
          track.setAttribute('aria-valuemin', '0');
          track.setAttribute('aria-valuemax', '100');
          const percentage = numeric === null ? 0 : Math.min(100, Math.max(0, numeric / maxMetric * 100));
          track.setAttribute('aria-valuenow', String(Math.round(percentage)));
          const fill = element('div', `silele-plot-fill ${color}`);
          fill.style.width = '0%';
          track.appendChild(fill);
          metric.append(cap, track);
          measures.appendChild(metric);
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (fill.isConnected) fill.style.width = `${percentage}%`;
          }));
        }
        card.appendChild(measures);

        const stats = element('div', 'silele-protocol-stats');
        for (const [label, n] of [
          ['Frame TCP', empty ? null : row.jumlah_frame_tcp],
          ['Pesan JSON terbaca', row.pesan_json_terekstraksi]
        ]) {
          const block = element('div', 'silele-protocol-stat');
          block.append(element('span', null, label), element('strong', null, display(n, 0)));
          stats.appendChild(block);
        }
        card.appendChild(stats);
        const ratioF = empty ? null : value(row.laju_trafik_frame_kbps);
        const ratioP = empty ? null : value(row.laju_payload_tcp_kbps);
        const ratio = ratioF !== null && ratioF > 0 && ratioP !== null
          ? Math.max(0, ratioP / ratioF * 100) : null;
        card.appendChild(element('p', 'silele-protocol-ratio',
          `Proporsi payload TCP terhadap frame: ${ratio === null ? '—' : display(ratio, 1) + '%'}`));
        if (rankMetric.startsWith('latest_') && !row.new_matched) card.appendChild(element('p', 'silele-plot-unavailable', 'Tidak ada pasangan XLSM baru: metrik terbaru tidak tersedia.'));
        if (rankMetric.startsWith('latest_') && ['QUALIFIED','CORRECTED'].includes(row.new_status)) card.appendChild(element('p', 'silele-plot-unavailable', `Status data terbaru: ${row.new_status}. Periksa catatan audit.`));
        if (!row.excel_matched) card.appendChild(element('p', 'silele-plot-unavailable', 'Tidak ada pasangan di Excel lama; metrik Excel lama tidak tersedia.'));
        else if (row.excel_excluded) card.appendChild(element('p', 'silele-plot-unavailable', 'Data Excel dikecualikan karena anomali durasi.'));
        card.appendChild(element('div', 'silele-card-cta',
          e.protocol.value === name ? 'Filter aktif · klik untuk semua protokol ↗' : 'Klik untuk filter tabel ↗'));

        const select = () => {
          e.protocol.value = e.protocol.value === name ? '' : name;
          e.protocol.dispatchEvent(new Event('change', { bubbles: true }));
        };
        card.addEventListener('click', select);
        card.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            select();
          }
        });
        cards.appendChild(card);
        animateMetric(heroNumber, heroTarget, selectedMetric.digits);
      }
      e.chart.appendChild(cards);
      const footnote = element('p', 'silele-chart-footnote',
        'Peringkat hanya membandingkan nilai trafik pada rekaman yang dipilih, bukan kualitas protokol secara keseluruhan. ' +
        'Klik kartu untuk memfilter tabel; klik lagi untuk membatalkan filter. Data terbaru dengan label proxy/estimasi bukan QoS TIPHON terukur; defisit nominal bukan packet loss aktual.');
      e.chart.appendChild(footnote);
    }

    // Lima panel metrik pendukung memakai data gabungan yang sama dengan tabel lama.
    // Tidak ada konversi RTT/proxy/defisit menjadi QoS TIPHON.
    const supportDefs = {
      rtt: {
        defaultKey:'rtt_ms', chartId:'supportRttChart', noteId:'supportRttNote',
        keys: {
          rtt_ms: {label:'TCP ACK RTT', unit:'ms', digits:3,
            note:'RTT dari sampel ACK TCP; bukan delay satu arah dan tidak dapat langsung dinilai dengan ambang TIPHON.'},
          latest_rtt_proxy_ms: {label:'TCP RTT server (proxy)', unit:'ms', digits:2,
            note:'Estimasi/proxy waktu TCP server dari XLSM; bukan pengukuran delay satu arah TIPHON.'}
        }
      },
      variation: {
        defaultKey:'latest_variation_proxy_ms', chartId:'supportVariationChart', noteId:'supportVariationNote',
        keys: {
          latest_variation_proxy_ms: {label:'Variasi interval frame (proxy)', unit:'ms', digits:2,
            note:'Variasi selang antarframe; bukan variasi delay kirim-terima atau jitter TIPHON.'},
          latest_variation_p95_ms: {label:'Variasi interval frame P95', unit:'ms', digits:2,
            note:'Persentil ke-95 dari variasi interval frame; bukan jitter satu arah.'}
        }
      },
      loss: {
        defaultKey:'latest_retrans_uplink', chartId:'supportLossChart', noteId:'supportLossNote',
        keys: {
          latest_retrans_uplink: {label:'Retransmission TCP uplink', unit:'segmen', digits:0,
            note:'Jumlah retransmission TCP uplink yang teramati dalam jendela analisis XLSM; bukan jumlah paket yang hilang.'},
          retrans_segm: {label:'Retransmission TCP (audit Excel)', unit:'segmen', digits:0,
            note:'Pengiriman ulang segmen TCP; bukan packet loss aktual maupun persentase paket hilang.'},
          latest_nominal_deficit_pct: {label:'Defisit pesan nominal', unit:'%', digits:2,
            note:'Selisih terhadap target pesan nominal; bukan packet loss aktual. Nilai dapat dipengaruhi durasi dan perilaku aplikasi.'}
        }
      },
      efficiency: {
        defaultKey:'latest_goodput_sensor_est_kbps', chartId:'supportEfficiencyChart', noteId:'supportEfficiencyNote',
        keys: {
          latest_goodput_sensor_est_kbps: {label:'Goodput sensor (estimasi)',unit:'kbps',digits:4,
            note:'Estimasi byte sensor berguna dari XLSM. Belum merupakan goodput aplikasi terukur pada sisi penerima.'},
          latest_overhead_sensor_est_pct: {label:'Overhead wire/sensor (estimasi)',unit:'%',digits:2,
            note:'Perbandingan estimasi byte sensor dengan byte jaringan, bukan overhead khusus MQTT/HTTP/WebSocket.'},
          http_response_ms: {label:'Waktu respons HTTP',unit:'ms',digits:3,
            note:'Hanya untuk pasangan transaksi HTTP dengan sampel respons teramati. MQTT/WebSocket tidak dibandingkan menggunakan metrik ini.'},
          latest_response_proxy_ms: {label:'Respons server (proxy)',unit:'ms',digits:2,
            note:'Estimasi/proxy respons server dari data XLSM, tidak otomatis setara dengan respons aplikasi pada tiga protokol.'}
        }
      }
    };

    function supportVisibleValue(row, key) {
      if (!row || row.status_validasi_paket === 'CSV_KOSONG') return null;
      if (key.startsWith('latest_') && !row.new_matched) return null;
      if (['rtt_ms','retrans_segm','http_response_ms'].includes(key) && (!row.excel_matched || row.excel_excluded)) return null;
      return value(row[key]); // 0 adalah angka terukur; jangan disamakan dengan null
    }

    function renderSupportBars(root, rows, key, metric) {
      if (!root) return;
      root.replaceChildren();
      const numbers = PROTOCOLS.map(p => {
        const row = rows.find(r => r.protokol === p);
        return { protocol:p, row, num:supportVisibleValue(row,key) };
      });
      const valid = numbers.filter(entry => entry.num !== null && entry.num >= 0);
      const max = Math.max(0,...valid.map(entry => entry.num));
      const meta = element('div','qos-support-count',`${valid.length} dari 3 protokol mempunyai nilai pada rekaman ini`);
      root.appendChild(meta);
      if (!valid.length) {
        root.appendChild(element('p','qos-support-empty','Tidak tersedia pada rekaman ini. Coba pilih skenario lain melalui dropdown Rekaman pengujian.'));
        return;
      }
      for (const {protocol,row,num} of numbers) {
        const item = element('div','qos-support-bar-row');
        const top = element('div','qos-support-bar-label');
        top.append(element('strong',null,protocol),element('span',null,num === null ? '—' : `${display(num,metric.digits)} ${metric.unit}`));
        const track = element('div','qos-support-bar-track');
        const fill = element('div','qos-support-bar-fill');
        const pct = num === null || num < 0 || max === 0 ? 0 : Math.min(100,num / max * 100);
        fill.style.width = `${pct}%`;
        track.setAttribute('role','meter');
        track.setAttribute('aria-label',`${protocol}: ${metric.label}`);
        track.setAttribute('aria-valuemin','0');
        track.setAttribute('aria-valuemax',String(max));
        track.setAttribute('aria-valuenow',String(num === null ? 0 : num));
        if (num === null) item.classList.add('qos-support-missing');
        track.appendChild(fill);item.append(top,track);
        if (row && key.startsWith('latest_') && ['QUALIFIED','CORRECTED'].includes(row.new_status))
          item.appendChild(element('small','qos-support-warning',`Status audit XLSM: ${row.new_status}; perlu diperiksa.`));
        root.appendChild(item);
      }
      const note = element('p','qos-support-smallnote',max === 0 ?
        'Semua nilai yang tersedia adalah 0; grafik tidak menampilkan batang.' :
        'Panjang batang relatif terhadap nilai terbesar di rekaman ini; bukan skor performa atau peringkat TIPHON.');
      root.appendChild(note);
    }

    function renderSupportCoverage(rows) {
      const root = document.getElementById('supportCoverage');
      if (!root) return;
      root.replaceChildren();
      const checks = [
        ['TCP ACK RTT', 'rtt_ms'],
        ['Variasi interval (proxy)', 'latest_variation_proxy_ms'],
        ['Retransmission TCP uplink', 'latest_retrans_uplink'],
        ['Goodput sensor (estimasi)', 'latest_goodput_sensor_est_kbps'],
        ['Respons HTTP', 'http_response_ms']
      ];
      for (const [label,key] of checks) {
        const available = PROTOCOLS.filter(protocol => {
          const row=rows.find(r=>r.protokol===protocol);
          return supportVisibleValue(row,key) !== null;
        }).length;
        const line=element('div','qos-support-coverage-line');
        const header=element('div','qos-support-coverage-header');
        header.append(element('span',null,label),element('strong',null,`${available}/3`));
        const track=element('div','qos-support-coverage-track');
        const fill=element('div','qos-support-coverage-fill');
        fill.style.width=`${available/3*100}%`;
        track.appendChild(fill);line.append(header,track);root.appendChild(line);
      }
      const flagged=rows.filter(r=>r.new_matched && ['QUALIFIED','CORRECTED'].includes(r.new_status)).length;
      if (flagged) root.appendChild(element('p','qos-support-warning',`${flagged} dari 3 protokol memiliki status audit XLSM QUALIFIED/CORRECTED.`));
    }

    function renderSupportPanels(rows) {
      for (const [name, config] of Object.entries(supportDefs)) {
        const select = document.querySelector(`[data-support-metric="${name}"]`);
        const key = select && config.keys[select.value] ? select.value : config.defaultKey;
        const metric = config.keys[key];
        const note = document.getElementById(config.noteId);
        if (note) note.textContent = metric.note;
        renderSupportBars(document.getElementById(config.chartId),rows,key,metric);
      }
      renderSupportCoverage(rows);
    }
    for (const name of Object.keys(supportDefs)) {
      const select=document.querySelector(`[data-support-metric="${name}"]`);
      if (select) select.addEventListener('change',()=> {
        if(qosSelect && data.length) renderSupportPanels(data.filter(r=>r.file_pcap===qosSelect.value));
      });
    }

    // Mengisi ulang panel Analisis Kualitas Layanan yang SUDAH ADA.
    // app.js hanya menulis slot DATA_QOS sekali saat inisialisasi; handler-nya dinonaktifkan.
    const qosSelect = document.getElementById('scenarioSelect');
    const qosTable = document.getElementById('qosTable');
    const qosStatus = document.getElementById('qosDataStatus');
    const qosMeta = document.getElementById('qosEvidenceMeta');
    const qosChart = document.getElementById('qosObservedChart');
    const qosMetric = document.getElementById('qosMetricSelect');
    const qosMetricDescription = document.getElementById('qosMetricDescription');
    function initQos() {
      if (!qosSelect || !qosTable || !qosChart || !qosMetric) return;
      // Hapus handler lama dari DATA_QOS tanpa menyentuh kode app.js.
      qosSelect.onchange = null;
      qosSelect.addEventListener('change', drawQos);
      qosMetric.replaceChildren();
      metricOptions.forEach(m => {
        const opt = document.createElement('option'); opt.value = m.key;
        opt.textContent = `${m.label} (${m.unit})`; qosMetric.appendChild(opt);
      });
      qosMetric.value = 'uplink_kbps';
      qosMetric.addEventListener('change', drawQos);
    }
    function updateQosOptions() {
      if (!qosSelect) return;
      const previous = qosSelect.value;
      const files = new Map();
      data.forEach(row => { if (!files.has(row.file_pcap)) files.set(row.file_pcap,row); });
      const rows = [...files.values()].sort((a,b)=> {
        const order={baseline:0,latency:1,packetloss:2,bandwidth:3};
        return (order[a.skenario]??9)-(order[b.skenario]??9) ||
          (value(a.nilai_skenario_disetel)??0)-(value(b.nilai_skenario_disetel)??0) ||
          a.file_pcap.localeCompare(b.file_pcap,'id',{numeric:true});
      });
      qosSelect.replaceChildren();
      rows.forEach(r => {
        const opt=document.createElement('option');opt.value=r.file_pcap;
        opt.textContent=`${categoryText(r)} · ${r.aes_dari_nama_file}${r.aes_perlu_konfirmasi?' (verifikasi)':''} · ${r.file_pcap}`;
        qosSelect.appendChild(opt);
      });
      if (files.has(previous)) qosSelect.value=previous;
      else if (files.has(e.scenario.value)) qosSelect.value=e.scenario.value;
      else if (files.has('baseline.pcapng')) qosSelect.value='baseline.pcapng';
    }
    function drawQos() {
      if (!qosSelect || !qosTable || !qosChart || !data.length) return;
      const file=qosSelect.value;
      const rows=data.filter(r=>r.file_pcap===file);
      const selected=rows[0];
      const columns = [
        ['Protokol','protokol',null],['Frame 2 arah (kbps)','laju_trafik_frame_kbps',3],
        ['Payload TCP 2 arah (kbps)','laju_payload_tcp_kbps',3],
        ['Throughput uplink (kbps)','uplink_kbps',3],
        ['TCP ACK RTT (ms)','rtt_ms',3],
        ['Retransmission TCP (segmen)','retrans_segm',0],
        ['Respons HTTP (ms)','http_response_ms',3],
        ['Overhead wire uplink (%)','wire_overhead_pct',2],
        ['Pesan JSON','pesan_json_terekstraksi',0],
        ['Nomor pesan tak teramati','jumlah_celah_seq_teramati',0],
        ['Throughput uplink 600 dtk (kbps)','latest_uplink_kbps',3],
        ['Goodput sensor estimasi (kbps)','latest_goodput_sensor_est_kbps',4],
        ['Interval frame proxy (ms)','latest_interval_proxy_ms',2],
        ['Variasi interval proxy (ms)','latest_variation_proxy_ms',2],
        ['Defisit nominal (%, bukan loss)','latest_nominal_deficit_pct',2],
        ['RTT server proxy (ms)','latest_rtt_proxy_ms',2],
        ['Respons server proxy (ms)','latest_response_proxy_ms',2],
        ['Overhead wire/sensor estimasi (%)','latest_overhead_sensor_est_pct',2],
        ['Status dataset terbaru','new_status',null],
        ['Audit / pasangan','status_pencocokan',null]
      ];
      const thead=document.createElement('thead'), headRow=document.createElement('tr');
      columns.forEach(([label])=>headRow.appendChild(element('th',null,label)));
      thead.appendChild(headRow);
      const tbody=document.createElement('tbody');
      PROTOCOLS.forEach(protocol => {
        const r=rows.find(row=>row.protokol===protocol);
        const tr=document.createElement('tr');
        columns.forEach(([label,key,digits]) => {
          let text='—';
          if(key==='protokol')text=protocol;
          else if (r) {
            if(key==='status_pencocokan') text=`Excel lama: ${!r.excel_matched?'tanpa pasangan':r.excel_excluded?'audit':'cocok'}; XLSM baru: ${r.new_matched?r.new_status:'tanpa pasangan'}`;
            else if(key==='new_status')text=r.new_matched?r.new_status:'Tidak ada pasangan XLSM';
            else text = r.status_validasi_paket==='CSV_KOSONG' &&
              ['laju_trafik_frame_kbps','laju_payload_tcp_kbps','pesan_json_terekstraksi','jumlah_celah_seq_teramati'].includes(key)
              ? '—' : display(r[key],digits);
          }
          const td=element('td',null,text);
          if(text==='—'||text.includes('Dikecualikan')||text.includes('Tidak ada pasangan'))td.className='qos-unavailable';
          tr.appendChild(td);
        });
        if(r && (!r.excel_matched||r.excel_excluded||r.aes_perlu_konfirmasi||!r.new_matched||['QUALIFIED','CORRECTED'].includes(r.new_status)))tr.className='qos-row-attention';
        tbody.appendChild(tr);
      });
      qosTable.replaceChildren(thead,tbody);
      if(qosStatus) qosStatus.textContent=`Hasil gabungan: ${file} · ${rows.length} protokol · ${rows.filter(r=>r.excel_matched).length} pasangan Excel. Nilai kosong tidak diperkirakan.`;
      if(qosMeta) {
        qosMeta.replaceChildren();
        if(selected) [categoryText(selected),`AES: ${selected.aes_dari_nama_file}${selected.aes_perlu_konfirmasi?' (perlu konfirmasi)':''}`,`Rekaman: ${file}`]
          .forEach(v=>qosMeta.appendChild(element('span','qos-evidence-tag',v)));
      }
      drawQosMetric(rows);
      renderSupportPanels(rows);
    }
    function drawQosMetric(rows) {
      if (!qosChart||!qosMetric)return;
      const metric=metricOptions.find(m=>m.key===qosMetric.value)||metricOptions[0];
      if(qosMetricDescription) qosMetricDescription.textContent =
        `${metric.label} (${metric.unit}) menurut data gabungan. `+
        (metric.key==='rtt_ms'?'TCP ACK RTT bukan delay satu arah. ' : '')+
        (metric.key==='retrans_segm'?'Retransmission tidak setara dengan paket hilang. ' : '')+
        (metric.key==='wire_overhead_pct'?'Overhead wire bukan overhead protokol aplikasi. ':'')+
        (metric.key.startsWith('latest_')?'Sumber: Hasil Uji QoS.xlsm, jendela 600 detik; nilai estimasi/proxy tidak sama dengan metrik QoS aktual. ':'')+
        'Nilai tidak tersedia ditampilkan sebagai —.';
      qosChart.replaceChildren();
      const max=Math.max(0.000001,...rows.map(r=>value(r[metric.key])||0));
      const group=element('div','qos-merged-bars');
      PROTOCOLS.forEach(protocol=>{
        const row=rows.find(r=>r.protokol===protocol), n=row?value(row[metric.key]):null;
        const item=element('div','qos-merged-bar');
        item.append(element('strong','qos-merged-name',protocol),
          element('span','qos-merged-value',n===null?'Tidak tersedia':`${display(n,metric.digits)} ${metric.unit}`));
        const track=element('div','qos-merged-track'),fill=element('div','qos-merged-fill');
        fill.style.width=`${n===null?0:Math.max(0,Math.min(100,n/max*100))}%`;
        track.appendChild(fill);item.appendChild(track);
        if(row && metric.key.startsWith('latest_') && !row.new_matched)
          item.appendChild(element('small','qos-merged-caution','Tidak ada pasangan XLSM terbaru'));
        else if(row && metric.key.startsWith('latest_') && ['QUALIFIED','CORRECTED'].includes(row.new_status))
          item.appendChild(element('small','qos-merged-caution',`Status: ${row.new_status}, periksa audit`));
        else if(row && !row.excel_matched && !metric.key.startsWith('latest_') && !['laju_trafik_frame_kbps','laju_payload_tcp_kbps'].includes(metric.key))
          item.appendChild(element('small','qos-merged-caution','Tidak ada pasangan Excel lama'));
        group.appendChild(item);
      });
      qosChart.appendChild(group);
    }
    initQos();

    // ===== SKENARIO UJI: memperbarui tabel rancangan yang SUDAH ADA dari API gabungan =====
    // Rancangan 62 kombinasi (A baseline OFF, B 30 impairment OFF,
    // C 30 impairment ON, D baseline ON). Rekaman tambahan ditampilkan terpisah
    // di tabel yang sama. Tidak pernah mengisi angka QoS atau menulis ke database.
    const scenarioUi = {
      table: $('scenarioTable'), search: $('scenarioSearch'), condition: $('scenarioCondition'),
      aes: $('scenarioAes'), status: $('scenarioArchiveStatus'), reset: $('scenarioReset'),
      refresh: $('scenarioRefresh'), note: $('scenarioLoadStatus'),
      planned: $('scenarioPlanned'), files: $('scenarioFiles'),
      results: $('scenarioResults'), empty: $('scenarioEmptyCsv')
    };
    const plannedScenario = (() => {
      const out = [];
      const add = (kind, setting, aes, group) => {
        out.push({number:out.length+1, kind, setting, aes, group, extra:false});
      };
      const impedance = (aes,group) => {
        for(let ms=100;ms<=1000;ms+=100)add('latency',ms,aes,group);
        for(let pct=10;pct<=100;pct+=10)add('packetloss',pct,aes,group);
        for(const kbps of [1024,512,128,64,32,16,8,4,2,1])add('bandwidth',kbps,aes,group);
      };
      add('baseline',0,'AES_OFF','A — Baseline tanpa AES');
      impedance('AES_OFF','B — Impairment tanpa AES');
      impedance('AES_ON','C — Impairment dengan AES');
      add('baseline',0,'AES_ON','D — Baseline dengan AES');
      return out;
    })();
    const scenarioKey = (kind,setting,aes) =>
      `${kind}|${Number(setting)||0}|${aes}`;
    const scenarioTitle = row => row.kind==='baseline' ? 'Normal / Baseline' :
      `${CATEGORY[row.kind]||row.kind} ${row.setting}${row.kind==='packetloss'?'%':row.kind==='latency'?' ms':' Kbps'}`;
    const scenarioParameter = row => row.kind==='baseline' ? 'Tanpa impairment' :
      row.kind==='latency' ? `Penambahan delay +${row.setting} ms` :
      row.kind==='packetloss' ? `Setelan netem loss ${row.setting}%` :
      `Pembatasan bandwidth ${row.setting} Kbps`;
    const scenarioDatasetIndex = () => {
      const found=new Map();
      for(const r of data){
        const aes=r.aes_dari_nama_file==='AES' ? 'AES_ON' :
          r.aes_dari_nama_file==='tanpa AES' ? 'AES_OFF' : 'AES_UNCERTAIN';
        const key=scenarioKey(r.skenario,r.nilai_skenario_disetel,aes);
        if(!found.has(key))found.set(key,{file:r.file_pcap,rows:[]});
        found.get(key).rows.push(r);
      }
      return found;
    };
    function renderScenarioPanel() {
      if(!scenarioUi.table) return;
      const index=scenarioDatasetIndex();
      const original=new Set(plannedScenario.map(r=>scenarioKey(r.kind,r.setting,r.aes)));
      const extras=[];
      for(const [key,entry] of index){
        if(original.has(key))continue;
        const representative=entry.rows[0];
        extras.push({number:null,kind:representative.skenario,
          setting:representative.nilai_skenario_disetel,
          aes:representative.aes_dari_nama_file==='AES'?'AES_ON':'AES_OFF',
          group:'Tambahan — di luar rancangan awal',extra:true});
      }
      extras.sort((a,b)=>a.kind.localeCompare(b.kind)||(a.setting-b.setting));
      const all=plannedScenario.concat(extras).map(plan => {
        const record=index.get(scenarioKey(plan.kind,plan.setting,plan.aes));
        const rows=record?.rows||[];
        const empties=rows.filter(r=>r.status_validasi_paket==='CSV_KOSONG');
        const warnings=[];
        if(empties.length)warnings.push(`CSV paket kosong: ${empties.map(r=>r.protokol).join(', ')}`);
        if(rows.some(r=>r.aes_perlu_konfirmasi))warnings.push('Label AES perlu dikonfirmasi');
        if(rows.some(r=>r.excel_excluded || /^(CHECK|EXCLUDE|NO UPLINK)/i.test(String(r.status_excel||'')) || ['QUALIFIED','CORRECTED'].includes(r.new_status)))warnings.push('Ada catatan audit pengukuran');
        if(rows.some(r=>!r.new_matched))warnings.push('Tidak semua hasil mempunyai pasangan XLSM terbaru');
        if(plan.extra)warnings.push('Tambahan di luar 62 rancangan');
        return {...plan,record,rows,empties,warnings,
          needsAudit:!!warnings.length,
          usable:rows.filter(r=>r.status_validasi_paket!=='CSV_KOSONG').length};
      });
      const files=new Set(data.map(r=>r.file_pcap));
      scenarioUi.planned && set(scenarioUi.planned,plannedScenario.length);
      scenarioUi.files && set(scenarioUi.files,files.size);
      scenarioUi.results && set(scenarioUi.results,data.length);
      scenarioUi.empty && set(scenarioUi.empty,data.filter(r=>r.status_validasi_paket==='CSV_KOSONG').length);
      const q=(scenarioUi.search?.value||'').trim().toLowerCase();
      const filtered=all.filter(row=>{
        const matchesText=!q||[
          scenarioTitle(row),scenarioParameter(row),row.group,row.record?.file||'',
          ...row.warnings
        ].join(' ').toLowerCase().includes(q);
        const matchesCondition=!scenarioUi.condition?.value||row.kind===scenarioUi.condition.value;
        const matchesAes=!scenarioUi.aes?.value||row.aes===scenarioUi.aes.value;
        const filter=scenarioUi.status?.value||'';
        const matchesStatus=!filter||
          (filter==='tersedia'&&!!row.record)||
          (filter==='audit'&&row.needsAudit)||
          (filter==='kosong'&&row.empties.length>0)||
          (filter==='tambahan'&&row.extra)||
          (filter==='tidak_ada'&&!row.record);
        return matchesText&&matchesCondition&&matchesAes&&matchesStatus;
      });
      scenarioUi.table.replaceChildren();
      if(!filtered.length){
        const tr=element('tr');const td=element('td',null,
          data.length?'Tidak ada skenario sesuai filter. Pilih Reset filter.':'Belum ada hasil analisis dari API.');
        td.colSpan=9;tr.appendChild(td);scenarioUi.table.appendChild(tr);
      }
      for(const row of filtered){
        const tr=element('tr','scenario-table-row');
        if(row.extra)tr.classList.add('scenario-extra-row');
        if(row.needsAudit)tr.classList.add('scenario-audit-row');
        const field=(value,label) => {
          const td=element('td',null,value);
          if(label)td.dataset.label=label;
          tr.appendChild(td);return td;
        };
        field(row.extra?'Tambahan':row.number,'No. proposal');
        field(row.group,'Kelompok');
        field(scenarioTitle(row),'Kondisi');
        field(scenarioParameter(row),'Parameter');
        field(row.aes==='AES_ON'?'ON':'OFF','AES');
        const fileCell=field('','Rekaman');
        if(row.record){
          fileCell.append(element('span','scenario-tag scenario-tag-yes','Terdata'));
          fileCell.append(element('small','scenario-file-name',row.record.file));
        }else fileCell.append(element('span','scenario-tag scenario-tag-missing','Belum ada rekaman'));
        const countCell=field('','Analisis protokol');
        countCell.append(element('strong',null,`${row.rows.length}/3 protokol tercatat`));
        countCell.append(element('small','scenario-small',`${row.usable}/3 CSV paket tidak kosong`));
        const auditCell=field('','Catatan audit');
        if(row.record){
          auditCell.append(element('span','scenario-tag '+(row.needsAudit?'scenario-tag-warning':'scenario-tag-good'),
            row.empties.length?'CSV kosong':row.needsAudit?'Perlu verifikasi':'Data tersedia'));
          const note=element('small','scenario-small',row.warnings.length?row.warnings.join('; '):'Belum menyatakan QoS TIPHON lulus');
          note.title=note.textContent;auditCell.appendChild(note);
        }else auditCell.append(element('span','scenario-tag scenario-tag-missing','Belum terdata'));
        const action=field('','Aksi');
        const btn=element('button','scenario-view-btn','Lihat hasil');
        btn.type='button';btn.disabled=!row.record;
        btn.setAttribute('aria-label',`Lihat hasil ${scenarioTitle(row)} AES ${row.aes==='AES_ON'?'ON':'OFF'}`);
        btn.addEventListener('click',()=>openScenarioResult(row.record?.file));
        action.appendChild(btn);
        scenarioUi.table.appendChild(tr);
      }
      if(scenarioUi.note)scenarioUi.note.textContent=data.length ?
        `Menampilkan ${filtered.length} dari ${all.length} skenario (${plannedScenario.length} rancangan + ${extras.length} tambahan). ${files.size} rekaman dan ${data.length} kelompok protokol terdata di CSV gabungan. Status “Data tersedia” bukan hasil QoS final.`:
        'API gabungan belum menghasilkan data; status rekaman belum dapat ditentukan.';
    }
    function openScenarioResult(file){
      if(!file||!data.some(r=>r.file_pcap===file))return;
      // Kosongkan filter dari panel lain sebelum memilih file tertentu.
      e.category.value='';e.aes.value='';e.protocol.value='';
      render();
      if([...e.scenario.options].some(o=>o.value===file)){
        e.scenario.value=file;renderChart();
      }
      if(qosSelect&&[...qosSelect.options].some(o=>o.value===file)){
        qosSelect.value=file;drawQos();
      }
      const nav=document.querySelector('.nav-btn[data-target="section-qos"]');
      if(nav)nav.click();
      const dest=document.getElementById('qosDataStatus')||document.getElementById('analisisCsvPanel');
      if(dest)dest.scrollIntoView({behavior:'smooth',block:'center'});
    }
    for(const control of [scenarioUi.search,scenarioUi.condition,scenarioUi.aes,scenarioUi.status]){
      if(control)control.addEventListener(control===scenarioUi.search?'input':'change',renderScenarioPanel);
    }
    scenarioUi.reset?.addEventListener('click',()=>{
      for(const control of [scenarioUi.search,scenarioUi.condition,scenarioUi.aes,scenarioUi.status])if(control)control.value='';
      renderScenarioPanel();
    });
    scenarioUi.refresh?.addEventListener('click',()=>reload());

    function render(resetPage = true) {
      current = visibleRows();
      if (resetPage) page = 0;
      scenarioOptions(current);
      renderTable();
      renderChart();
    }

    async function reload() {
      e.reload.disabled = true;
      set(e.status, 'Mengambil hasil ekstraksi Wireshark dari API Node.js...');
      try {
        if (location.protocol === 'file:') throw new Error('Website harus dibuka melalui http://localhost:3000/, bukan file:///');
        const response = await fetch(API, { headers:{Accept:'application/json'}, cache:'no-store' });
        if (!response.ok) throw new Error(`API membalas HTTP ${response.status}`);
        const json = await response.json();
        if (json.success !== true || !Array.isArray(json.data)) {
          throw new Error(json.message || 'Format JSON API tidak sesuai.');
        }
        data = json.data.map(fromCombined);
        set(e.files, display(json.total_file ?? new Set(data.map(r=>r.file_pcap)).size,0));
        set(e.count, display(data.length,0));
        set(e.messages, display(data.reduce((sum, row)=>sum+(value(row.pesan_json_terekstraksi)||0),0),0));
        
set(
  e.status,
  `Hasil analisis Wireshark berhasil dimuat: ${data.length} data dari ${json.total_file ?? new Set(data.map(r => r.file_pcap)).size} rekaman PCAPNG.`
);

        render();
        updateQosOptions();
        drawQos();
        renderScenarioPanel();
        console.info(`[SiLele Analysis] Data tampil: ${data.length} baris`);
      } catch(error) {
        console.error('[SiLele Analysis] Gagal:', error);
        data = [];
        set(e.files,'—'); set(e.count,'—'); set(e.messages,'—');
        set(e.status, `Gagal membaca hasil analisis: ${error.message}. Periksa /api/analysis/combined dan Console (F12).`);
        render();
        renderScenarioPanel();
      } finally {
        e.reload.disabled = false;
      }
    }

    for (const ctrl of [e.category,e.aes,e.protocol]) ctrl.addEventListener('change',()=>render());
    e.scenario.addEventListener('change', () => { renderChart(); if (qosSelect && data.some(r=>r.file_pcap===e.scenario.value)) {qosSelect.value=e.scenario.value;drawQos();} });
    e.reload.addEventListener('click', reload);
    e.prev.addEventListener('click',()=>{ page--; renderTable(); });
    e.next.addEventListener('click',()=>{ page++; renderTable(); });
    window.SiLeleAnalysis = { reload, version: '6.1-skenario-terhubung-ke-csv-gabungan' };
    console.info('[SiLele Analysis] analysis-dashboard.js aktif; memuat data...');
    reload();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once:true });
  } else {
    start();
  }
})();
