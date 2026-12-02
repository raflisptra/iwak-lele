/* Hasil analisis trafik teramati dari PostgreSQL. Bukan hasil QoS lengkap. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const table=$('trafficTableBody');
 if(!table) return;
 const category=$('trafficCategory'), aes=$('trafficAes'), protocol=$('trafficProtocol'), refresh=$('trafficRefresh'), status=$('trafficStatus');
 let records=[], chart=null, loaded=false, busy=false;
 const asNum=v=>(v===null||v===undefined?null:Number(v));
 const fmt=(n,d=2)=>n===null||n===undefined||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('id-ID',{maximumFractionDigits:d});
 function filtered(){
   return records.filter(row=>(category.value==='all'||row.scenario_category===category.value) &&
    (aes.value==='all'|| (aes.value==='unknown'?row.aes_enabled==null:String(row.aes_enabled)===aes.value)) &&
    (protocol.value==='all'||row.protocol===protocol.value));
 }
 function cell(tr, value){const td=document.createElement('td');td.textContent=String(value??'—');tr.appendChild(td);}
 async function render(){
   const selected=filtered(); table.replaceChildren();
   if(!selected.length){let tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=7;td.textContent=loaded?'Tidak ada hasil analisis untuk filter ini.':'Hasil analisis belum dimuat.';tr.appendChild(td);table.appendChild(tr);}
   else for(const row of selected){
      const tr=document.createElement('tr');
      [row.file_name,row.scenario_setting,row.aes_enabled===null?'Belum diketahui':row.aes_enabled?'AES':'Tanpa AES',row.protocol,fmt(row.captured_packets,0),fmt(row.capture_duration_s),fmt(row.traffic_kbps,4)].forEach(x=>cell(tr,x));
      table.appendChild(tr);
   }
   status.textContent= loaded ? `Menampilkan ${selected.length} pengukuran dari ${records.length} kombinasi file/protokol. Ini analisis trafik pada titik capture, bukan seluruh parameter QoS TIPHON.` : 'Belum ada pengukuran yang dimuat.';
   if(chart){chart.destroy();chart=null;}
   if(!window.ApexCharts || !selected.length) return;
   // Satu kolom per file, tiga seri protokol; maksimum 35 kategori agar label terbaca.
   const groups=new Map();
   for(const row of selected){
     const k=String(row.capture_id);
     if(!groups.has(k)) groups.set(k,{label:row.scenario_setting+(row.aes_enabled===true?' · AES':row.aes_enabled===false?' · no AES':''), values:{}});
     groups.get(k).values[row.protocol]=asNum(row.traffic_kbps);
   }
   const entries=[...groups.values()].slice(0,35);
   const series=['MQTT','HTTP','WebSocket'].map(p=>({name:p,data:entries.map(x=>x.values[p]??null)}));
   chart=new ApexCharts($('chartObservedTraffic'),{
     chart:{type:'bar',height:335,animations:{enabled:true},toolbar:{show:true}},
     series,
     xaxis:{categories:entries.map(x=>x.label),labels:{rotate:-45,trim:true}},
     yaxis:{title:{text:'Laju trafik yang tertangkap (kbps)'}},
     plotOptions:{bar:{columnWidth:'65%',borderRadius:3}},
     noData:{text:'Belum ada hasil pengukuran'},
     dataLabels:{enabled:false},legend:{position:'top'},tooltip:{shared:true}
   });
   await chart.render();
   window.SiLeleAnimations?.refresh?.();
 }
 async function load(){
   if(busy)return;busy=true;refresh.disabled=true;status.textContent='Membaca hasil analisis PCAPNG dari PostgreSQL…';
   try{
    const response=await fetch('/api/traffic',{cache:'no-store'});
    if(!response.ok)throw new Error(`HTTP ${response.status} — API analisis belum tersedia`);
    const result=await response.json();
    if(!result.success||!Array.isArray(result.data))throw new Error('Format API tidak dikenal');
    records=result.data;loaded=true;await render();
   }catch(e){loaded=false;table.replaceChildren();const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=7;td.textContent='Analisis belum tersedia. Hubungkan route /api/traffic dan jalankan node scripts/analyze-pcaps.js pada backend.';tr.appendChild(td);table.appendChild(tr);status.textContent=`Belum tersedia: ${e.message}`;console.warn(e);}
   finally{busy=false;refresh.disabled=false;}
 }
 [category,aes,protocol].forEach(x=>x.addEventListener('change',()=>render().catch(console.error)));
 refresh.addEventListener('click',load);
 // Navigasi lama tetap dipakai; analisis dimuat saat menu QoS dibuka.
 document.querySelectorAll('.nav-btn[data-target="section-qos"]').forEach(b=>b.addEventListener('click',()=>setTimeout(()=>{if(!loaded)load();else render().catch(console.error);},430)));
 window.SiLeleTraffic={load};
})();
