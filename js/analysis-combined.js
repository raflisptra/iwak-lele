/*
 * SiLele / gabungan hasil ekstraksi CSV pengguna + Excel rekan
 * GET /api/analysis/combined — source data nyata, tidak menyentuh app.js lama.
 */
(() => {
  'use strict';
  const API = '/api/analysis/combined';
  const PAGE_SIZE = 12;
  const METRICS = [
    { key: 'Throughput_Uplink_Excel_kbps', label: 'Throughput uplink', unit: 'kbps', digits: 3 },
    { key: 'TCP_ACK_RTT_Excel_ms', label: 'TCP ACK RTT', unit: 'ms', digits: 3 },
    { key: 'Retrans_TCP_Segmen_Excel', label: 'Retransmission TCP', unit: 'segmen', digits: 0 },
    { key: 'HTTP_Response_Excel_ms', label: 'Response time HTTP', unit: 'ms', digits: 2 },
    { key: 'Laju_Frame_CSV_kbps_2arah', label: 'Trafik frame dua arah', unit: 'kbps', digits: 3 }
  ];
  const PROTOCOLS = ['MQTT','HTTP','WebSocket'];
  const n = value => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) ? null : Number(value);
  const fmt = (value, digits=3) => n(value) === null ? '—' : n(value).toLocaleString('id-ID', {maximumFractionDigits:digits});
  const el = id => document.getElementById(id);
  const safeText = (v, fallback='—') => v === null || v === undefined || v === '' ? fallback : String(v);

  function boot() {
    const section = el('section-qos');
    if (!section) return console.warn('[CSV Gabungan] #section-qos belum tersedia');
    if (el('gabPanel')) return;
    const panel = document.createElement('div');
    panel.id = 'gabPanel';
    panel.className = 'gab-panel panel';
    panel.innerHTML = `
      <div class="gab-head">
        <div><span class="gab-kicker">DATA JARINGAN / GABUNGAN</span>
          <h3>Analisis gabungan Wireshark</h3>
          <p class="gab-sub">CSV hasil ekstraksi + audit rekan · memilih satu rekaman akan menampilkan tiga protokol.</p>
        </div>
        <button type="button" id="gabReload" class="gab-btn">Muat ulang</button>
      </div>
      <p id="gabStatus" class="gab-status" role="status">Menghubungkan ke hasil_qos_gabungan…</p>
      <div class="gab-kpis">
        <div><span>Rekaman PCAP</span><strong id="gabFiles">—</strong></div>
        <div><span>Hasil file–protokol</span><strong id="gabRows">—</strong></div>
        <div><span>Pasangan cocok</span><strong id="gabMatches">—</strong></div>
        <div><span>RTT TCP tersedia</span><strong id="gabRTT">—</strong></div>
      </div>
      <div class="gab-controls">
        <label>Kondisi jaringan<select id="gabCategory"><option value="">Semua kondisi</option><option value="baseline">Baseline</option><option value="latency">Latency</option><option value="packetloss">Packet loss</option><option value="bandwidth">Bandwidth limitation</option></select></label>
        <label>Enkripsi<select id="gabAes"><option value="">Semua</option><option value="AES_ON">AES ON</option><option value="AES_OFF">AES OFF</option></select></label>
        <label>Protokol tabel<select id="gabProtocol"><option value="">Semua protokol</option><option value="MQTT">MQTT</option><option value="HTTP">HTTP</option><option value="WebSocket">WebSocket</option></select></label>
        <label>Rekaman untuk grafik<select id="gabScenario"><option value="">Memuat rekaman…</option></select></label>
      </div>
      <div class="gab-chart-head"><h4>Perbandingan per rekaman</h4><label>Metrik grafik<select id="gabMetric"></select></label></div>
      <p id="gabChartDescription" class="gab-caption"></p>
      <div id="gabChart" class="gab-chart" aria-live="polite"></div>
      <h4 class="gab-table-title">Data gabungan seluruh skenario</h4>
      <div class="gab-table-scroll"><table class="gab-table"><thead><tr>
        <th>Rekaman</th><th>Kondisi</th><th>AES</th><th>Protokol</th>
        <th>Frame 2 arah (kbps)</th><th>Throughput uplink (kbps)</th>
        <th>RTT TCP (ms)</th><th>Retrans (segmen)</th><th>Respons HTTP (ms)</th>
        <th>Pesan JSON</th><th>Celah seq*</th><th>Catatan validasi</th>
      </tr></thead><tbody id="gabBody"><tr><td colspan="12">Menunggu API…</td></tr></tbody></table></div>
      <div class="gab-pager"><span id="gabShowing">—</span><div><button type="button" class="gab-btn ghost" id="gabPrev">Sebelumnya</button><button type="button" class="gab-btn ghost" id="gabNext">Berikutnya</button></div></div>
      <p class="gab-footnote">*Celah seq adalah nomor pesan tidak teramati, bukan packet loss aktual. RTT TCP bukan delay satu arah. Throughput uplink dan trafik frame dua arah memiliki cakupan berbeda. Nilai kosong ditampilkan sebagai “—”.</p>
    `;
    // Menempatkan sebelum heading 'Analisis kualitas layanan', setelah panel CSV lama.
    const intro = section.querySelector('.section-intro');
    section.insertBefore(panel, intro || section.firstChild);

    const state = { rows: [], filtered: [], page:0 };
    for (const metric of METRICS) {
      const option = document.createElement('option');
      option.value = metric.key; option.textContent = `${metric.label} (${metric.unit})`;
      el('gabMetric').appendChild(option);
    }
    const make = (tag, text, className) => {
      const elem = document.createElement(tag);
      elem.textContent = safeText(text);
      if (className) elem.className = className;
      return elem;
    };
    const metricDef = () => METRICS.find(m => m.key === el('gabMetric').value) || METRICS[0];
    const filename = row => row.File_PCAP_CSV;
    const filteredByTop = () => state.rows.filter(row =>
      (!el('gabCategory').value || row.Kondisi === el('gabCategory').value) &&
      (!el('gabAes').value || row.AES_Terkonsolidasi === el('gabAes').value));
    const filteredByAll = () => filteredByTop().filter(row => !el('gabProtocol').value || row.Protokol === el('gabProtocol').value);
    const label = row => `${row.Kondisi} ${row.Setting ?? ''} ${row.Satuan || ''} · ${row.AES_Terkonsolidasi} · ${filename(row)}`;
    function updateFiles() {
      const current = el('gabScenario').value;
      const files = new Map();
      for (const row of filteredByTop()) if (!files.has(filename(row))) files.set(filename(row), row);
      const sorted = [...files.values()].sort((a,b)=> {
        const ord={baseline:0,latency:1,packetloss:2,bandwidth:3};
        return (ord[a.Kondisi]??9)-(ord[b.Kondisi]??9) || (n(a.Setting)??0)-(n(b.Setting)??0) || filename(a).localeCompare(filename(b),'id',{numeric:true});
      });
      el('gabScenario').replaceChildren();
      sorted.forEach(row => {
        const option = document.createElement('option'); option.value = filename(row); option.textContent = label(row); el('gabScenario').appendChild(option);
      });
      if (files.has(current)) el('gabScenario').value=current;
      else if (!sorted.length) el('gabScenario').appendChild(make('option','Tidak ada rekaman'));
    }
    function drawChart() {
      const metric = metricDef(), selected = el('gabScenario').value;
      const entries = state.rows.filter(row => filename(row)===selected);
      el('gabChartDescription').textContent = `${metric.label}, satuan ${metric.unit}; berdasarkan isi rekaman yang dipilih. ${metric.key==='TCP_ACK_RTT_Excel_ms'?'RTT TCP bukan delay satu arah.':''}`;
      const target = el('gabChart'); target.replaceChildren();
      if (!selected || !entries.length) { target.appendChild(make('p','Tidak ada data untuk rekaman terpilih.')); return; }
      const max = Math.max(0.000001, ...entries.map(r=>n(r[metric.key])||0));
      for (const protocol of PROTOCOLS) {
        const datum = entries.find(r => r.Protokol===protocol);
        const value = datum && !String(datum.Status_Excel||'').startsWith('EXCLUDE') ? n(datum[metric.key]) : null;
        const card = make('div','', 'gab-chart-card'); card.textContent='';
        card.appendChild(make('strong',protocol));
        card.appendChild(make('span',value===null?'Tidak tersedia':`${fmt(value,metric.digits)} ${metric.unit}`,'gab-chart-value'));
        const track = make('div','', 'gab-track'); track.textContent='';
        const fill = make('div','', 'gab-fill'); fill.textContent='';
        fill.style.width = value === null ? '0%' : `${Math.min(100,Math.max(0,(value/max)*100))}%`;
        track.appendChild(fill); card.appendChild(track);
        if (datum && String(datum.Status_Excel||'').startsWith('EXCLUDE')) card.appendChild(make('small','Dikecualikan dari grafik karena validasi.','gab-warning'));
        target.appendChild(card);
      }
    }
    function drawTable() {
      state.filtered=filteredByAll();
      const count=state.filtered.length;
      const maxPage=Math.max(0,Math.ceil(count/PAGE_SIZE)-1);
      state.page=Math.min(maxPage,Math.max(0,state.page));
      const list=state.filtered.slice(state.page*PAGE_SIZE,(state.page+1)*PAGE_SIZE);
      const body=el('gabBody'); body.replaceChildren();
      if (!list.length) {
        const tr=document.createElement('tr'), td=make('td','Tidak ada hasil untuk filter ini.');td.colSpan=12;tr.appendChild(td);body.appendChild(tr);
      }
      for (const r of list) {
        const tr=document.createElement('tr');
        const anomaly=String(r.Status_Excel||'').startsWith('EXCLUDE') || r.Status_Pencocokan!=='COCOK (skenario+AES+protokol)';
        if(anomaly)tr.classList.add('gab-row-attention');
        const v=[filename(r),`${r.Kondisi} ${r.Setting??''} ${r.Satuan||''}`,r.AES_Terkonsolidasi,r.Protokol,
          fmt(r.Laju_Frame_CSV_kbps_2arah),fmt(r.Throughput_Uplink_Excel_kbps),fmt(r.TCP_ACK_RTT_Excel_ms),fmt(r.Retrans_TCP_Segmen_Excel,0),
          fmt(r.HTTP_Response_Excel_ms),fmt(r.Pesan_JSON_Terbaca,0),fmt(r.Celah_Seq_Teramati,0),
          safeText(r.Status_Excel || r.Status_Pencocokan)];
        v.forEach((x,i) => tr.appendChild(make('td', x, i===11 && anomaly?'gab-warning':'')));
        body.appendChild(tr);
      }
      el('gabShowing').textContent=count?`${state.page*PAGE_SIZE+1}–${state.page*PAGE_SIZE+list.length} dari ${count} hasil`:'0 hasil';
      el('gabPrev').disabled=state.page===0;el('gabNext').disabled=state.page>=maxPage;
    }
    function render() { updateFiles();drawChart();state.page=0;drawTable(); }
    for (const id of ['gabCategory','gabAes']) el(id).addEventListener('change',render);
    el('gabProtocol').addEventListener('change',()=>{state.page=0;drawTable();});
    el('gabScenario').addEventListener('change',drawChart);
    el('gabMetric').addEventListener('change',drawChart);
    el('gabPrev').addEventListener('click',()=>{state.page--;drawTable();});
    el('gabNext').addEventListener('click',()=>{state.page++;drawTable();});
    async function reload() {
      el('gabReload').disabled=true;
      el('gabStatus').textContent='Memuat CSV gabungan dari server…';
      try {
        if (location.protocol==='file:') throw Error('Buka website melalui http://localhost:3000/');
        const response=await fetch(API,{cache:'no-store'});
        const json=await response.json();
        if (!response.ok || !json.success || !Array.isArray(json.data)) throw Error(json.message||`API HTTP ${response.status}`);
        state.rows=json.data;
        el('gabFiles').textContent=fmt(json.total_file,0);el('gabRows').textContent=fmt(json.total,0);
        el('gabMatches').textContent=fmt(json.matched,0);el('gabRTT').textContent=fmt(json.rtt_tersedia,0);
        el('gabStatus').textContent=`Terhubung: ${json.total} hasil dari ${json.total_file} rekaman. ${json.matched} memiliki pasangan Excel; RTT tersedia pada ${json.rtt_tersedia} baris.`;
        render();
      } catch (err) {
        el('gabStatus').textContent=`Gagal memuat CSV gabungan: ${err.message}`;
        console.error('[SiLele CSV gabungan]',err);
      } finally {el('gabReload').disabled=false;}
    }
    el('gabReload').addEventListener('click',reload);
    window.SiLeleCombinedAnalysis={reload};
    reload();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();
