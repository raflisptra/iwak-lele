const {
  saveSensorReading,
  getSensorReadings,
  listSensorReadings
} = require('../services/sensorService');

async function createHttpReading(req, res) {
  try {
    // req.body berasal dari JSON pada request HTTP, yang diproses oleh express.json().
    const saved = await saveSensorReading(req.body, 'HTTP');
    return res.status(201).json({ success: true, reading: saved });
  } catch (error) {
    console.error('Gagal menyimpan pembacaan HTTP:', error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 400 ? error.message : 'Data gagal disimpan ke database.'
    });
  }
}

async function listReadings(req, res) {
  try {
    const query = req.query || {};
    const usesPagination = ['page', 'pageSize', 'protocol', 'search'].some(key =>
      Object.prototype.hasOwnProperty.call(query, key)
    );
    if (usesPagination) {
      const result = await listSensorReadings({
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 25,
        protocol: query.protocol ?? '',
        search: query.search ?? ''
      });
      return res.json({ success: true, data: result.data, pagination: result.pagination });
    }
    // Kompatibilitas: URL /api/sensor-readings dan ?limit=100 tetap berfungsi.
    const rows = await getSensorReadings(query.limit);
    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Gagal membaca data sensor:', error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 400 ? error.message : 'Data sensor gagal dibaca dari database.'
    });
  }
}

module.exports = { createHttpReading, listReadings };
