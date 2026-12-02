-- Jalankan di pgAdmin Query Tool pada database monitoring_lele.
-- Hanya membuat tabel untuk menyimpan berkas PCAP/PCAPNG asli.
-- Tidak membuat data dummy atau mengubah tabel PBL yang sudah ada.

CREATE TABLE IF NOT EXISTS public.pcap_captures (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    file_name TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
    file_sha256 CHAR(64) NOT NULL UNIQUE,
    file_content BYTEA NOT NULL,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pcap_captures_file_name
    ON public.pcap_captures (file_name);

-- Setelah menjalankan importer, periksa daftar dan ukuran file:
-- SELECT id, file_name, file_size_bytes,
--        OCTET_LENGTH(file_content) AS saved_bytes,
--        imported_at
-- FROM public.pcap_captures
-- ORDER BY id;
