
'use strict';

const express = require('express');
const router = express.Router();

// Mengambil fungsi pembaca CSV dari service
const { getAnalysis } = require('../services/analysisCsvService');

// GET http://localhost:3000/api/analysis/csv
router.get('/csv', async (req, res) => {
  try {
    // Membaca hasil analisis Python dari file CSV
    const result = await getAnalysis();

    return res.status(200).json({
      success: true,
      ...result
    });

  } catch (error) {
    console.error('[ANALISIS CSV]', error.message);

    if (error.code === 'ENOENT') {
      return res.status(404).json({
        success: false,
        message: 'File hasil analisis CSV tidak ditemukan.'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Gagal membaca hasil analisis CSV.'
    });
  }
});

// WAJIB: ekspor Express Router
module.exports = router;
