'use strict';
// Analisis rekaman PCAPNG pada level frame (tanpa data dummy).
// Ini BUKAN pengganti pengukuran end-to-end delay, jitter TIPHON, dan packet loss sebenarnya.
const CLIENTS = {
  MQTT: { ip: process.env.CAPTURE_MQTT_IP || '192.168.10.251', port: Number(process.env.CAPTURE_MQTT_PORT || 1883) },
  HTTP: { ip: process.env.CAPTURE_HTTP_IP || '192.168.10.250', port: Number(process.env.CAPTURE_HTTP_PORT || 3000) },
  WebSocket: { ip: process.env.CAPTURE_WS_IP || '192.168.10.249', port: Number(process.env.CAPTURE_WS_PORT || 3000) }
};
const SERVER_IP = process.env.CAPTURE_SERVER_IP || '192.168.30.254';
const PROTOCOLS = Object.keys(CLIENTS);
function ip4(buf, pos) { return [buf[pos], buf[pos+1], buf[pos+2], buf[pos+3]].join('.'); }
function scenarioInfo(fileName) {
  const s = String(fileName).toLowerCase();
  const aes = /\bno\s*aes\b/.test(s) ? false : /\baes\b/.test(s) ? true : null;
  const match = s.match(/^(latency|packetloss|bandwidth)\s+(\d+)/);
  if (s.startsWith('baseline')) return { category:'baseline', setting: 'Normal (tanpa impairment)', level: null, unit: null, aes };
  if (!match) return { category:'lainnya', setting:'Tidak diketahui', level:null, unit:null, aes };
  const category = match[1] === 'packetloss' ? 'packet_loss' : match[1];
  const level = Number(match[2]);
  const unit = category === 'latency' ? 'ms' : category === 'packet_loss' ? '%' : 'Kbps';
  const setting = category === 'latency' ? `Latency +${level} ms` : category === 'packet_loss' ? `Packet loss ${level}%` : `Bandwidth limit ${level} Kbps`;
  return { category, setting, level, unit, aes };
}
function analyzePcapng(data, fileName) {
  if (!Buffer.isBuffer(data)) throw new Error('Isi PCAPNG bukan Buffer');
  if (data.length < 12 || data.readUInt32LE(0) !== 0x0a0d0d0a) throw new Error('Berkas bukan PCAPNG dengan section header');
  const settings = scenarioInfo(fileName);
  const results = Object.fromEntries(PROTOCOLS.map(proto => [proto, {
    protocol: proto, ...settings, captured_packets:0, captured_bytes:0,
    client_ip: CLIENTS[proto].ip, server_ip: SERVER_IP, payloadTimes: []
  }]));
  let pos=0, le=true, interfaces=[], first=Infinity, last=-Infinity, totalFrames=0;
  while (pos + 12 <= data.length) {
    if (data.readUInt32LE(pos) === 0x0a0d0d0a) {
      if (pos+12>data.length) break;
      const bom = data.subarray(pos+8,pos+12).toString('hex');
      if (bom !== '4d3c2b1a' && bom !== '1a2b3c4d') throw new Error('Byte-order PCAPNG tidak dikenali');
      le = bom === '4d3c2b1a'; interfaces = [];
    }
    const get16 = p => le ? data.readUInt16LE(p) : data.readUInt16BE(p);
    const get32 = p => le ? data.readUInt32LE(p) : data.readUInt32BE(p);
    const type=get32(pos), size=get32(pos+4);
    if (size < 12 || size%4 !== 0 || pos+size>data.length || get32(pos+size-4)!==size) throw new Error('Block PCAPNG tidak valid pada offset '+pos);
    if (type === 1 && size >= 20) {
      const link=get16(pos+8); let scale=1e-6; let optionPos=pos+16;
      while (optionPos+4 <= pos+size-4) {
        const code=get16(optionPos), length=get16(optionPos+2); optionPos+=4;
        if (!code) break;
        if (optionPos+length>pos+size-4) break;
        if (code===9 && length) {
          const v=data[optionPos]; scale = (v & 128) ? Math.pow(2,-(v&127)) : Math.pow(10,-v);
        }
        optionPos += Math.ceil(length/4)*4;
      }
      interfaces.push({link,scale});
    } else if (type === 6 && size >= 32) {
      const iid=get32(pos+8), hi=get32(pos+12), lo=get32(pos+16), caplen=get32(pos+20), wirelen=get32(pos+24);
      const iface=interfaces[iid], start=pos+28;
      if (!iface || caplen>size-32) {pos+=size;continue;}
      const t=(hi*4294967296+lo)*iface.scale;
      if (Number.isFinite(t)) { first=Math.min(first,t);last=Math.max(last,t); }
      totalFrames++;
      let offset=-1, eth=-1;
      if (iface.link===1 && caplen>=14) {
        offset=14; eth=data.readUInt16BE(start+12);
        if ((eth===0x8100 || eth===0x88a8) && caplen>=18) {eth=data.readUInt16BE(start+16); offset=18;}
      } else if (iface.link===101 && caplen>=20) {offset=0;eth=(data[start]>>4)===4?0x0800:-1;}
      else if (iface.link===113 && caplen>=36) {offset=16;eth=data.readUInt16BE(start+14);}
      if (eth===0x0800 && offset>=0 && caplen>=offset+20) {
        const ip=start+offset, ihl=(data[ip]&15)*4;
        if ((data[ip]>>4)===4 && ihl>=20 && data[ip+9]===6 && caplen>=offset+ihl+20 && (data.readUInt16BE(ip+6)&0x1fff)===0) {
          const tcp=ip+ihl, sip=ip4(data,ip+12), dip=ip4(data,ip+16), sport=data.readUInt16BE(tcp), dport=data.readUInt16BE(tcp+2);
          for (const proto of PROTOCOLS) {
            const { ip:client, port }=CLIENTS[proto];
            if (((sip===client && dip===SERVER_IP && dport===port) || (dip===client && sip===SERVER_IP && sport===port))) {
              const row=results[proto]; row.captured_packets++;row.captured_bytes+=wirelen;
              const tcpHdr=((data[tcp+12]>>4)&15)*4;
              const ipTotal=data.readUInt16BE(ip+2);
              const tcpPayload=ipTotal-ihl-tcpHdr;
              if (sip===client && Number.isFinite(t) && tcpHdr>=20 && tcpPayload>0) row.payloadTimes.push(t);
              break;
            }
          }
        }
      }
    }
    pos+=size;
  }
  const duration=last>first?last-first:null;
  return PROTOCOLS.map(proto=>{
    const row=results[proto];
    // Mean absolute difference between consecutive inter-arrival times of client TCP payload frames.
    // Includes retransmissions; NOT standardized IPDV/TIPHON jitter.
    const pts=row.payloadTimes; let deltaSum=0, pairs=0;
    for(let i=2;i<pts.length;i++) { deltaSum+=Math.abs((pts[i]-pts[i-1])-(pts[i-1]-pts[i-2]));pairs++; }
    return {
      protocol:proto, category:row.category, setting:row.setting, level:row.level, unit:row.unit, aes:row.aes,
      captured_packets:row.captured_packets, captured_bytes:row.captured_bytes,
      duration_s:duration===null?null:Number(duration.toFixed(3)),
      traffic_kbps:duration>0?Number((row.captured_bytes*8/1000/duration).toFixed(5)):null,
      iat_variation_ms:pairs?Number((deltaSum/pairs*1000).toFixed(3)):null,
      client_ip:row.client_ip, server_ip:row.server_ip, total_capture_frames:totalFrames
    };
  });
}
module.exports={analyzePcapng,scenarioInfo};
