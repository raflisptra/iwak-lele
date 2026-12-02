
const express = require('express');
const router = express.Router();

// Menggunakan koneksi PostgreSQL yang sudah ada.
// Mendukung db.js yang mengekspor pool secara langsung
// atau dalam bentuk { pool }.
const database = require('../config/db');
const db = database.pool || database;

// GET /api/pcaps/summary
router.get('/summary', async (req, res) => {
  try {
    // Mengambil jumlah file PCAPNG yang sudah disimpan.
    // Tidak mengambil isi biner file ke dalam respons.
    const result = await db.query(`
      SELECT
        COUNT(*)::int AS total_files,

        COUNT(*) FILTER (
          WHERE file_name ILIKE 'baseline%'
        )::int AS baseline,

        COUNT(*) FILTER (
          WHERE file_name ILIKE 'bandwidth%'
        )::int AS bandwidth,

        COUNT(*) FILTER (
          WHERE file_name ILIKE 'latency%'
        )::int AS latency,

        COUNT(*) FILTER (
          WHERE file_name ILIKE 'packetloss%'
        )::int AS packet_loss

      FROM public.pcap_captures
    `);

    res.json({
      success: true,
      database: 'iwak-lele',
      summary: result.rows[0]
    });

  } catch (error) {
    console.error('Gagal membaca PCAP:', error.message);

    res.status(500).json({
      success: false,
      message: 'Gagal membaca data PCAP dari PostgreSQL'
    });
  }
});


/*
 * GET /api/pcaps
 * Menampilkan daftar file PCAPNG dari PostgreSQL.
 * Tidak mengambil file_content karena berisi data biner.
 */

router.get('/', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        file_name,
        file_size_bytes,
        OCTET_LENGTH(file_content) AS saved_bytes,
        imported_at
      FROM public.pcap_captures
      ORDER BY id ASC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      data: result.rows
    });

  } catch (error) {
    console.error('ERROR PCAP:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data PCAPNG dari PostgreSQL'
    });
  }
});

module.exports = router;
