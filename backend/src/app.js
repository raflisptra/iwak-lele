const express = require('express');
const cors = require('cors');
const sensorRoutes = require('./routes/sensorRoutes');

const app = express();
// API untuk membaca CSV hasil gabungan QoS
const analysisCombinedRoutes =
  require('./routes/analysisCombinedRoutes');

app.use('/api/analysis/combined', analysisCombinedRoutes);
console.log("APP.JS YANG DIJALANKAN:", __filename);

const path = require("path");
const fs = require("fs");

// Lokasi frontend: D:\pcap-importer
const frontendPath = path.resolve(__dirname, "../..");

// Menampilkan file CSS
app.use("/css", express.static(
  path.join(frontendPath, "css")
));

// Menampilkan file JavaScript frontend
app.use("/js", express.static(
  path.join(frontendPath, "js")
));

// Route utama website SiLele IoT
app.get("/", (req, res) => {
  const indexPath = path.join(frontendPath, "index.html");

  if (!fs.existsSync(indexPath)) {
    return res.status(404).send(
      "File index.html tidak ditemukan: " + indexPath
    );
  }

  res.sendFile(indexPath);
});


// Jika FRONTEND_ORIGIN kosong, CORS dibuka untuk memudahkan pengembangan lokal.
// Saat deployment, isi FRONTEND_ORIGIN dengan alamat frontend yang benar.
const frontendOrigin = process.env.FRONTEND_ORIGIN;
app.use(cors(frontendOrigin ? { origin: frontendOrigin } : {}));

// Mengubah request HTTP berformat application/json menjadi req.body.
app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'Backend aktif.' });
});

// API pembaca CSV hasil analisis Python
const analysisCsvRoutes = require('./routes/analysisCsvRoutes');

app.use('/api/analysis', analysisCsvRoutes);

// API untuk membaca data Wireshark dari PostgreSQL
const pcapRoutes = require('./routes/pcapRoutes');

app.use('/api/analysis', analysisCsvRoutes);
app.use('/api/pcaps', pcapRoutes);
app.use('/api/pcaps', pcapRoutes);

app.use('/api/sensor-readings', sensorRoutes);

// Menangani request dengan JSON rusak, misalnya tanda kurung/komanya tidak valid.
app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, 'body')) {
    return res.status(400).json({
      success: false,
      message: 'Body request bukan JSON yang valid.'
    });
  }

  console.error('Error backend:', error.message);
  return res.status(500).json({
    success: false,
    message: 'Terjadi kesalahan pada backend.'
  });
});

const trafficRoutes = require('./routes/trafficRoutes');
app.use('/api/traffic', trafficRoutes);

module.exports = app;
