-- Berisi pengukuran TRAFIK di titik capture, BUKAN QoS end-to-end lengkap.
-- Tidak membuat data dummy; hanya mendefinisikan tabel.
CREATE TABLE IF NOT EXISTS public.pcap_traffic_metrics (
  capture_id BIGINT NOT NULL REFERENCES public.pcap_captures(id) ON DELETE CASCADE,
  protocol TEXT NOT NULL CHECK (protocol IN ('MQTT', 'HTTP', 'WebSocket')),
  scenario_category TEXT NOT NULL,
  scenario_setting TEXT NOT NULL,
  scenario_level NUMERIC,
  scenario_unit TEXT,
  aes_enabled BOOLEAN,
  captured_packets BIGINT NOT NULL,
  captured_bytes BIGINT NOT NULL,
  capture_duration_s DOUBLE PRECISION,
  traffic_kbps DOUBLE PRECISION,
  iat_variation_ms DOUBLE PRECISION,
  client_ip INET,
  server_ip INET,
  analyzed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(capture_id,protocol)
);
CREATE INDEX IF NOT EXISTS idx_pcap_traffic_scenario
ON public.pcap_traffic_metrics(scenario_category, aes_enabled, scenario_level);
