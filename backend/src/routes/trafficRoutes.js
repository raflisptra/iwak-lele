'use strict';
const express=require('express');
const db=require('../config/db');
const router=express.Router();
// Metrik hasil ekstraksi PCAPNG dari database, bukan data dummy.
router.get('/', async (_req,res)=>{
  try {
    const query=await db.query(`SELECT m.capture_id, p.file_name, m.protocol,
      m.scenario_category, m.scenario_setting, m.scenario_level, m.scenario_unit,
      m.aes_enabled, m.captured_packets, m.captured_bytes, m.capture_duration_s,
      m.traffic_kbps, m.iat_variation_ms, m.client_ip::text AS client_ip,
      m.server_ip::text AS server_ip, m.analyzed_at
      FROM public.pcap_traffic_metrics m
      JOIN public.pcap_captures p ON p.id=m.capture_id
      ORDER BY m.capture_id, CASE m.protocol WHEN 'MQTT' THEN 1 WHEN 'HTTP' THEN 2 ELSE 3 END`);
    res.json({success:true,total:query.rows.length,method:'Frame-layer capture analysis; throughput bukan goodput dan variasi interval bukan jitter TIPHON.',data:query.rows});
  } catch(e){
    console.error('[TRAFFIC API]',e.message);
    res.status(503).json({success:false,message:'Metrik belum tersedia. Jalankan node scripts/analyze-pcaps.js di folder backend.'});
  }
});
module.exports=router;
