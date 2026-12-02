'use strict';

const db = require('../config/db');
const ALLOWED_PROTOCOLS = new Set(['HTTP', 'MQTT', 'WebSocket']);

function inputError(message) {
  const e = new Error(message);
  e.statusCode = 400;
  return e;
}

function parseSensorPayload(rawPayload) {
  let payload;
  try {
    payload = Buffer.isBuffer(rawPayload)
      ? JSON.parse(rawPayload.toString('utf8'))
      : (typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload);
  } catch (_) {
    throw inputError('Payload bukan JSON yang valid.');
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw inputError('Payload harus berupa objek JSON.');
  }

  const deviceId = payload.device_id ?? payload.node_id;
  const temperature = payload.temperature_c;
  const phValue = payload.ph_value ?? payload.ph;
  const waterCm = payload.water_level_cm ?? null;
  const waterPct = payload.water_level_pct ?? null;

  if (typeof deviceId !== 'string' || !deviceId.trim()) {
    throw inputError('device_id atau node_id harus terisi.');
  }
  if (typeof temperature !== 'number' || !Number.isFinite(temperature)) {
    throw inputError('temperature_c harus berupa angka.');
  }
  if (typeof phValue !== 'number' || !Number.isFinite(phValue) || phValue < 0 || phValue > 14) {
    throw inputError('ph_value atau ph harus berupa angka 0 sampai 14.');
  }
  if (waterCm === null && waterPct === null) {
    throw inputError('Isi water_level_cm atau water_level_pct.');
  }
  if (waterCm !== null && (typeof waterCm !== 'number' || !Number.isFinite(waterCm) || waterCm < 0)) {
    throw inputError('water_level_cm harus angka nonnegatif.');
  }
  if (waterPct !== null && (typeof waterPct !== 'number' || !Number.isFinite(waterPct) || waterPct < 0 || waterPct > 100)) {
    throw inputError('water_level_pct harus angka dari 0 sampai 100.');
  }

  const inputTimestamp = payload.timestamp ?? payload.sensor_timestamp ?? null;
  let sensorTimestamp = null;
  if (inputTimestamp !== null && inputTimestamp !== '') {
    sensorTimestamp = new Date(inputTimestamp);
    if (Number.isNaN(sensorTimestamp.getTime())) {
      throw inputError('Timestamp sensor tidak valid.');
    }
  }

  let scenarioId = null;
  if (payload.scenario_id !== undefined && payload.scenario_id !== null && payload.scenario_id !== '') {
    scenarioId = Number(payload.scenario_id);
    if (!Number.isSafeInteger(scenarioId) || scenarioId < 1) {
      throw inputError('scenario_id harus berupa bilangan bulat positif.');
    }
  }

  return {
    deviceId: deviceId.trim(), temperature, phValue, waterCm, waterPct,
    sensorTimestamp, scenarioId, rawPayload: payload
  };
}

async function saveSensorReading(rawPayload, protocol) {
  if (!ALLOWED_PROTOCOLS.has(protocol)) {
    throw inputError('Protokol penerimaan tidak didukung.');
  }
  const d = parseSensorPayload(rawPayload);
  const sql = `
    INSERT INTO public.sensor_readings (
      device_id, temperature_c, ph_value, water_level_cm, water_level_pct,
      sensor_timestamp, protocol, scenario_id, raw_payload
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
    RETURNING id, received_at`;
  const result = await db.query(sql, [
    d.deviceId, d.temperature, d.phValue, d.waterCm, d.waterPct,
    d.sensorTimestamp, protocol, d.scenarioId, JSON.stringify(d.rawPayload)
  ]);
  return result.rows[0];
}

async function getSensorReadings(limit = 100) {
  const n = Number.parseInt(limit, 10);
  const safeLimit = Number.isFinite(n) ? Math.min(Math.max(n, 1), 500) : 100;
  const result = await db.query(`
    SELECT id, device_id, temperature_c, ph_value,
           water_level_cm, water_level_pct, sensor_timestamp, received_at,
           protocol, scenario_id, source_file, boot_id, message_seq, data_origin
    FROM public.sensor_readings
    ORDER BY COALESCE(sensor_timestamp, received_at) DESC, id DESC
    LIMIT $1`, [safeLimit]);
  return result.rows;
}

/**
 * Penelusuran riwayat sensor menggunakan filter sebelum LIMIT/OFFSET.
 * Tidak mengubah data, query baca saja; fungsi getSensorReadings lama tetap tersedia.
 */
async function listSensorReadings(options = {}) {
  const protocol = String(options.protocol ?? '').trim();
  const search = String(options.search ?? '').trim();
  const page = Number(options.page ?? 1);
  const pageSize = Number(options.pageSize ?? 25);

  if (protocol && !ALLOWED_PROTOCOLS.has(protocol)) {
    throw inputError('Filter protokol harus MQTT, HTTP, atau WebSocket.');
  }
  if (search.length > 120) {
    throw inputError('Kata pencarian maksimal 120 karakter.');
  }
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    throw inputError('Nomor halaman tidak valid.');
  }
  if (![25, 50].includes(pageSize)) {
    throw inputError('Ukuran halaman harus 25 atau 50.');
  }

  const conditions = [];
  const filterValues = [];
  if (protocol) {
    filterValues.push(protocol);
    conditions.push(`protocol = $${filterValues.length}`);
  }
  if (search) {
    filterValues.push(search);
    const n = filterValues.length;
    // STRPOS memastikan teks pencarian diperlakukan secara harfiah,
    // bukan wildcard LIKE atau fragmen SQL.
    conditions.push(`(
      STRPOS(LOWER(COALESCE(device_id, '')), LOWER($${n})) > 0
      OR STRPOS(LOWER(COALESCE(source_file, '')), LOWER($${n})) > 0
    )`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const totalResult = await db.query(
    `SELECT COUNT(*)::BIGINT AS total FROM public.sensor_readings ${where}`,
    filterValues
  );
  const total = Number(totalResult.rows[0]?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;
  const pageValues = [...filterValues, pageSize, offset];
  const limitParam = filterValues.length + 1;
  const offsetParam = filterValues.length + 2;
  const result = await db.query(`
    SELECT id, device_id, temperature_c, ph_value,
           water_level_cm, water_level_pct, sensor_timestamp, received_at,
           protocol, scenario_id, source_file, boot_id, message_seq, data_origin
    FROM public.sensor_readings
    ${where}
    ORDER BY COALESCE(sensor_timestamp, received_at) DESC, id DESC
    LIMIT $${limitParam} OFFSET $${offsetParam}
  `, pageValues);

  return {
    data: result.rows,
    pagination: {
      page, pageSize, total, totalPages,
      hasPrevious: page > 1,
      hasNext: page < totalPages
    }
  };
}

module.exports = { parseSensorPayload, saveSensorReading, getSensorReadings, listSensorReadings };
