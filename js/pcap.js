/*
 * Arsip PCAPNG – data asli dari Express GET /api/pcaps.
 * Tidak ada data dummy dan tidak melakukan analisis QoS.
 * Jalankan lewat server Node.js (origin yang sama), bukan file://.
 */
(() => {
  'use strict';
  const elements = {
    total: document.getElementById('pcapTotal'),
    baseline: document.getElementById('pcapBaseline'),
    bandwidth: document.getElementById('pcapBandwidth'),
    latency: document.getElementById('pcapLatency'),
    loss: document.getElementById('pcapLoss'),
    table: document.getElementById('pcapTableBody'),
    status: document.getElementById('pcapStatus'),
    search: document.getElementById('pcapSearch'),
    category: document.getElementById('pcapCategory'),
    aes: document.getElementById('pcapAes'),
    refresh: document.getElementById('pcapRefresh'),
    prev: document.getElementById('pcapPrev'),
    next: document.getElementById('pcapNext'),
    showing: document.getElementById('pcapShowing')
  };
  if (!elements.table) return;

  let files = [];
  let page = 0;
  let loaded = false;
  let loading = false;
  const pageSize = 12;
  const categoryOf = (name = '') => {
    const s = String(name).toLowerCase();
    return ['baseline', 'bandwidth', 'latency', 'packetloss'].find(category => s.startsWith(category)) || 'other';
  };
  const isNoAes = (name = '') => /no\s*aes/i.test(name);
  // 'packetloss 10_.pcapng' tidak memiliki label AES, jadi tetap 'unknown'.
  const aesOf = (name = '') => isNoAes(name) ? 'noaes' : /\baes\b/i.test(name) ? 'aes' : 'unknown';
  const formatKb = byte => Number.isFinite(Number(byte)) ? (Number(byte) / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '—';
  const formatTime = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('id-ID');
  };
  const setText = (el, value) => { if (el) el.textContent = String(value); };

  function filteredFiles() {
    const query = elements.search.value.trim().toLowerCase();
    const category = elements.category.value;
    const aes = elements.aes.value;
    return files.filter(file => {
      const name = file.file_name || '';
      return (!query || name.toLowerCase().includes(query)) &&
             (category === 'all' || categoryOf(name) === category) &&
             (aes === 'all' || aesOf(name) === aes);
    });
  }

  function render() {
    const rows = filteredFiles();
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    page = Math.min(page, totalPages - 1);
    const start = page * pageSize;
    const visible = rows.slice(start, start + pageSize);
    elements.table.replaceChildren();
    if (!visible.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 5;
      cell.textContent = files.length ? 'Tidak ada file sesuai filter.' : 'Belum ada data file PCAPNG.';
      row.appendChild(cell);
      elements.table.appendChild(row);
    } else {
      visible.forEach(file => {
        const row = document.createElement('tr');
        const values = [
          file.id,
          file.file_name,
          formatKb(file.file_size_bytes),
          formatKb(file.saved_bytes),
          formatTime(file.imported_at)
        ];
        values.forEach(value => {
          const cell = document.createElement('td');
          cell.textContent = value ?? '—'; // textContent, tidak mengeksekusi HTML dari DB
          row.appendChild(cell);
        });
        elements.table.appendChild(row);
      });
      window.SiLeleAnimations?.animateRows?.([...elements.table.querySelectorAll('tr')]);
    }
    setText(elements.showing, rows.length ? `Menampilkan ${start + 1}–${start + visible.length} dari ${rows.length} file` : '0 file');
    elements.prev.disabled = page === 0;
    elements.next.disabled = page >= totalPages - 1;
  }

  function refreshCounts() {
    const counts = files.reduce((acc, file) => {
      const key = categoryOf(file.file_name);
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    setText(elements.total, files.length);
    setText(elements.baseline, counts.baseline || 0);
    setText(elements.bandwidth, counts.bandwidth || 0);
    setText(elements.latency, counts.latency || 0);
    setText(elements.loss, counts.packetloss || 0);
  }

  async function load() {
    if (loading) return;
    loading = true;
    setText(elements.status, 'Menghubungkan ke backend Node.js…');
    elements.refresh.disabled = true;
    try {
      const response = await fetch('/api/pcaps', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();
      if (!json.success || !Array.isArray(json.data)) throw new Error('Respons API tidak sesuai format');
      files = json.data;
      loaded = true;
      page = 0;
      refreshCounts();
      render();
      setText(elements.status, `Berhasil membaca ${files.length} file PCAPNG dari PostgreSQL. Angka QoS belum dihitung.`);
      window.SiLeleAnimations?.refresh?.();
    } catch (error) {
      loaded = false;
      // Do not fake 63 counts in offline mode.
      setText(elements.status, `Belum terhubung ke API PCAP (${error.message}). Buka situs melalui server Node.js yang menyediakan GET /api/pcaps.`);
      console.warn('[SiLele] API PCAP belum tersedia:', error);
    } finally {
      loading = false;
      elements.refresh.disabled = false;
    }
  }

  [elements.search, elements.category, elements.aes].forEach(el => el?.addEventListener('input', () => { page = 0; render(); }));
  elements.prev?.addEventListener('click', () => { if (page > 0) { page--; render(); } });
  elements.next?.addEventListener('click', () => { page++; render(); });
  elements.refresh?.addEventListener('click', load);
  window.SiLelePcap = { onSectionChange: () => {
    if (document.getElementById('section-pcap')?.classList.contains('active') && !loaded && !loading) load();
  }, load };
})();
