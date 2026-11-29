/* GPC EXPORT TO EXCEL — Supabase-first, read-only export. */
(function () {
  'use strict';
  const BTN_ID = 'gpcExportWorkbookBtn';
  const EXCELJS_URL = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
  let busy = false;

  const txt = v => v == null ? '' : String(v);
  const num = v => { const x=Number(v); return Number.isFinite(x)?x:0; };
  const clamp01 = v => Math.max(0,Math.min(1,Math.abs(num(v))>1?num(v)/100:num(v)));
  const cleanDate = v => {
    if (!v) return null;
    if (v instanceof Date && !isNaN(v)) return new Date(Date.UTC(v.getFullYear(),v.getMonth(),v.getDate()));
    const s=String(v).trim();
    let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if(m) return new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
    m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if(m) return new Date(Date.UTC(+m[3],+m[2]-1,+m[1]));
    const d=new Date(s); return isNaN(d)?null:new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));
  };
  const day = d => d ? Math.floor(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())/86400000) : null;
  const fromDay = n => new Date(n*86400000);
  const monthNames=['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
  const storeOrder=['BEKASI TIMUR','TAMBUN SELATAN','SAWANGAN','PASAR MINGGU','PAGEDANGAN','SINDANG JAYA 2 - BITUNG','PASAR REBO','KOJA','KELAPA DUA','PASAR KEMIS','PESANGGRAHAN','SINDANG JAYA 1 - TELAGA BESTARI','KEMBANGAN','KEBON JERUK 2','JOHAR BARU'];
  const norm = s => txt(s).trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  function storeRank(name){
    const k=norm(name);
    const aliases={CISAUK:'PAGEDANGAN',BITUNG:'SINDANGJAYA2BITUNG',SINDANGJAYA1:'SINDANGJAYA1TELAGABESTARI',JOHORBARU:'JOHARBARU',JOHARBARU:'JOHARBARU',KEBONJERUK:'KEBONJERUK2'};
    const target=aliases[k]||k;
    const idx=storeOrder.findIndex(x=>norm(x)===target);
    return idx<0?999:idx;
  }
  function supabase(){
    const app=window.GPC_SUPABASE_STATE;
    if(!app?.supabase) throw new Error('Koneksi Supabase belum siap. Muat ulang website dan tunggu sampai data tampil.');
    return app;
  }
  async function readAll(table, app){
    const {data,error}=await app.supabase.from(table)
      .select('id,store_id,data,source_file,created_at,updated_at')
      .order('created_at',{ascending:true}).order('id',{ascending:true}).range(0,9999);
    if(error) throw new Error(`Gagal membaca ${table} dari Supabase: ${error.message}`);
    return data||[];
  }
  async function fetchLiveData(){
    const app=supabase();
    const stores=Array.isArray(app.stores)&&app.stores.length?app.stores:await (async()=>{
      const {data,error}=await app.supabase.from('stores').select('id,store_name,district').order('district',{ascending:true}).order('store_name',{ascending:true});
      if(error)throw new Error('Gagal membaca Master Gerai: '+error.message);
      app.stores=data||[];return app.stores;
    })();
    const byId=new Map(stores.map(s=>[s.id,s]));
    const [progressRaw,equipmentRaw,mppRaw]=await Promise.all([
      readAll('progress_data',app),readAll('equipment_data',app),readAll('mpp_data',app)
    ]);
    const opening=progressRaw.map(row=>{
      const d=row.data||{},st=byId.get(row.store_id)||{};
      const p=clamp01(d['% PROGRESS']);
      return {id:row.id,sourceId:num(d.ID),cab:txt(d.CAB||st.district),store:txt(d['NAMA GERAI']||st.store_name),activity:txt(d['AKTIVITAS / PARAMETER']),timeline:d.TIMELINE??'',planStart:cleanDate(d['PLAN START']),planFinish:cleanDate(d['PLAN FINISH']),actualStart:cleanDate(d['ACTUAL START']),actualFinish:cleanDate(d['ACTUAL FINISH']),progress:p,status:txt(d.STATUS),note:txt(d.CATATAN),followup:txt(d['TINDAK LANJUT']),sourceFile:txt(row.source_file)};
    }).filter(r=>r.store&&r.activity).sort((a,b)=>(a.sourceId-b.sourceId)||storeRank(a.store)-storeRank(b.store)||a.store.localeCompare(b.store));
    const equipment=equipmentRaw.map(row=>{
      const d=row.data||{},st=byId.get(row.store_id)||{};
      const status=txt(d.STATUS||'Belum Mulai');
      const p=clamp01(d.PROGRES);
      return {id:row.id,cab:txt(st.district),store:txt(st.store_name),num:num(d.NO),phase:txt(d['FASE PROYEK']),activity:txt(d['AKTIVITAS / MILESTONE']),planStart:cleanDate(d['TARGET MULAI']),planFinish:cleanDate(d['TARGET SELESAI']),actualStart:cleanDate(d['ACTUAL START']),actualFinish:cleanDate(d['SELESAI']||d['ACTUAL FINISH']),duration:num(d['DURASI (HARI)']),progress:p,status,pic:txt(d['PENANGGUNG JAWAB (PIC)']),note:txt(d['KETERANGAN / OUTPUT']),sourceFile:txt(row.source_file)};
    }).filter(r=>r.store&&(r.activity||r.phase)).sort((a,b)=>storeRank(a.store)-storeRank(b.store)||a.store.localeCompare(b.store)||a.num-b.num);
    const mpp=mppRaw.map(row=>{
      const d=row.data||{},st=byId.get(row.store_id)||{};
      return {CABANG:txt(d.CABANG||st.district),GERAI:txt(d.GERAI||st.store_name),PIC:txt(d.PIC),MPP:num(d.MPP??d.KEBUTUHAN),GAP:num(d.GAP??d.KEKURANGAN),MPE:num(d.MPE),PELAMAR:num(d.PELAMAR),'INTERVIEW 1':num(d['INTERVIEW 1']),'INTERVIEW 2':num(d['INTERVIEW 2']),JOIN:num(d.JOIN),TRAINING:num(d.TRAINING),'READY TO USE':num(d['READY TO USE']),_created:row.created_at||''};
    }).sort((a,b)=>a._created.localeCompare(b._created)||a.CABANG.localeCompare(b.CABANG)||a.GERAI.localeCompare(b.GERAI)||a.PIC.localeCompare(b.PIC));
    if(opening.length!==465) throw new Error(`Validasi Pembukaan gagal: Supabase mengembalikan ${opening.length} aktivitas; yang diharapkan 465. Ekspor dihentikan agar tidak membuat workbook parsial.`);
    if(new Set(opening.map(r=>r.store)).size!==15) throw new Error('Validasi Pembukaan gagal: jumlah gerai bukan 15.');
    if(equipment.length!==495) throw new Error(`Validasi Perlengkapan gagal: Supabase mengembalikan ${equipment.length} aktivitas; yang diharapkan 495. Ekspor dihentikan.`);
    if(new Set(equipment.map(r=>r.store)).size!==15) throw new Error('Validasi Perlengkapan gagal: jumlah gerai bukan 15.');
    if(!mpp.length) throw new Error('Data MPP belum tersedia di Supabase.');
    return {opening,equipment,mpp,stores};
  }
  function styleTitle(ws,title,lastCol){
    ws.addRow([title]);ws.mergeCells(1,1,1,lastCol);ws.getRow(1).height=27;
    const c=ws.getCell(1,1);c.font={bold:true,size:14,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173F5F'}};c.alignment={vertical:'middle'};
    ws.addRow([`Sumber: Supabase • Ekspor ${new Date().toLocaleString('id-ID')}`]);ws.mergeCells(2,1,2,lastCol);ws.getCell(2,1).font={italic:true,size:9,color:{argb:'FF64748B'}};
  }
  function addTableSheet(wb,name,title,headers,rows,percentKeys=[]){
    const ws=wb.addWorksheet(name,{views:[{state:'frozen',ySplit:3}]});styleTitle(ws,title,headers.length);
    ws.addRow(headers);const hr=ws.getRow(3);hr.height=32;hr.font={bold:true,color:{argb:'FFFFFFFF'},size:10};hr.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176FA5'}};hr.alignment={vertical:'middle',horizontal:'center',wrapText:true};
    rows.forEach(r=>ws.addRow(headers.map(h=>r[h]??'')));
    ws.eachRow((row,i)=>{if(i>3){row.alignment={vertical:'center',wrapText:true};if(i%2===0)row.eachCell(c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF3F7FA'}});}});
    ws.autoFilter={from:{row:3,column:1},to:{row:Math.max(3,ws.rowCount),column:headers.length}};
    headers.forEach((h,i)=>{let max=String(h).length;rows.slice(0,500).forEach(r=>{max=Math.max(max,String(r[h]??'').length);});ws.getColumn(i+1).width=Math.min(42,Math.max(12,max+2));if(percentKeys.includes(h)){ws.getColumn(i+1).numFmt='0.00%';}if(/START|FINISH|TANGGAL|MULAI|SELESAI/.test(h))ws.getColumn(i+1).numFmt='dd mmm yyyy';});
    return ws;
  }
  function summaryRows(rows){
    const map=new Map();
    rows.forEach(r=>{
      const k=`${r.cab}|${r.store}`;
      if(!map.has(k))map.set(k,{CABANG:r.cab,GERAI:r.store,TOTAL_AKTIVITAS:0,SELESAI_SESUAI_PLAN:0,SELESAI_TIDAK_SESUAI_PLAN:0,ON_PROGRESS:0,BELUM_DIKERJAKAN:0,TOTAL_PROGRESS:0});
      const x=map.get(k);x.TOTAL_AKTIVITAS++;x.TOTAL_PROGRESS+=r.progress;
      const s=norm(r.status);
      if(s.includes('SELESAI TIDAK'))x.SELESAI_TIDAK_SESUAI_PLAN++;
      else if(s.includes('SELESAI'))x.SELESAI_SESUAI_PLAN++;
      else if(s.includes('PROGRESS'))x.ON_PROGRESS++;
      else x.BELUM_DIKERJAKAN++;
    });
    return [...map.values()].sort((a,b)=>storeRank(a.GERAI)-storeRank(b.GERAI)).map(x=>({...x,PROGRESS_RATA_RATA:x.TOTAL_AKTIVITAS?x.TOTAL_PROGRESS/x.TOTAL_AKTIVITAS:0}));
  }
  function addGanttSheet(wb,name,title,rows,kind){
    const dates=[];rows.forEach(r=>[r.planStart,r.planFinish,r.actualStart,r.actualFinish].forEach(d=>{if(d)dates.push(day(d));}));
    if(!dates.length)throw new Error(`Tanggal Gantt ${name} tidak tersedia.`);
    const min=Math.min(...dates),max=Math.max(...dates),span=max-min+1;
    if(span>15000)throw new Error(`Rentang tanggal Gantt ${name} terlalu lebar (${span} hari).`);
    const ws=wb.addWorksheet(name,{views:[{state:'frozen',xSplit:4,ySplit:5}]});
    const fixed=['CABANG','GERAI','AKTIVITAS','JENIS BAR'];const totalCols=4+span;
    styleTitle(ws,title,totalCols);
    // Month band: merge each continuous month segment.
    const monthRow=ws.addRow(fixed.concat(Array(span).fill('')));monthRow.height=22;
    for(let i=0;i<span;){const d=fromDay(min+i),month=d.getUTCMonth(),year=d.getUTCFullYear();let j=i+1;while(j<span){const x=fromDay(min+j);if(x.getUTCMonth()!==month||x.getUTCFullYear()!==year)break;j++;}const startCol=5+i,endCol=4+j;ws.mergeCells(3,startCol,3,endCol);const c=ws.getCell(3,startCol);c.value=`${monthNames[month]} ${year}`;c.font={bold:true,color:{argb:'FF173F5F'},size:10};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFDCEAF4'}};c.alignment={horizontal:'center',vertical:'middle'};i=j;}
    fixed.forEach((h,i)=>{const c=ws.getCell(3,i+1);c.value=h;c.font={bold:true,color:{argb:'FFFFFFFF'},size:9};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176FA5'}};c.alignment={horizontal:'center',vertical:'middle',wrapText:true};ws.mergeCells(3,i+1,4,i+1);});
    const dayHeader=ws.addRow(fixed.concat(Array.from({length:span},(_,i)=>fromDay(min+i).getUTCDate())));dayHeader.height=23;dayHeader.font={bold:true,color:{argb:'FF173F5F'},size:9};dayHeader.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEAF2F8'}};dayHeader.alignment={horizontal:'center',vertical:'middle'};
    // Explicit date row to make month transitions and day values unambiguous.
    const dateHeader=ws.addRow(['','','',''].concat(Array.from({length:span},(_,i)=>fromDay(min+i).toLocaleDateString('id-ID',{weekday:'short',timeZone:'UTC'}))));dateHeader.height=18;dateHeader.font={color:{argb:'FF526579'},size:8};dateHeader.alignment={horizontal:'center',vertical:'middle'};
    const planFill='FF2587C5',actualFill='FFE99A37';
    rows.forEach(r=>{
      const base=[r.cab||'',r.store||'',r.activity||r.phase||''];
      const p=ws.addRow(base.concat(['PLAN'],Array(span).fill('')));
      const a=ws.addRow(base.concat(['ACTUAL'],Array(span).fill('')));
      [p,a].forEach(row=>{row.height=19;row.alignment={vertical:'middle'};});
      p.getCell(4).font={bold:true,color:{argb:'FF176FA5'}};a.getCell(4).font={bold:true,color:{argb:'FFB66A1E'}};
      const paint=(row,s,e,color,label)=>{if(!s)return;const si=day(s)-min,ei=e?day(e)-min:si;const st=Math.max(0,si),en=Math.min(span-1,ei);if(en<st)return;for(let k=st;k<=en;k++){const c=row.getCell(5+k);c.fill={type:'pattern',pattern:'solid',fgColor:{argb:color}};c.value=k===st?label:'';c.font={bold:true,color:{argb:'FFFFFFFF'},size:8};c.alignment={horizontal:'center',vertical:'middle'};}};
      paint(p,r.planStart,r.planFinish,planFill,'PLAN');
      if(r.actualStart)paint(a,r.actualStart,r.actualFinish,actualFill,'ACTUAL');
      else if(r.actualFinish){const k=day(r.actualFinish)-min;if(k>=0&&k<span){const c=a.getCell(5+k);c.fill={type:'pattern',pattern:'solid',fgColor:{argb:actualFill}};c.value='SELESAI';c.font={bold:true,color:{argb:'FFFFFFFF'},size:8};c.alignment={horizontal:'center',vertical:'middle'};}}
    });
    ws.getColumn(1).width=18;ws.getColumn(2).width=25;ws.getColumn(3).width=50;ws.getColumn(4).width=12;
    for(let c=5;c<=totalCols;c++)ws.getColumn(c).width=4.2;
    ws.autoFilter={from:{row:4,column:1},to:{row:ws.rowCount,column:4}};
    ws.pageSetup={orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,paperSize:ws.PAPER_SIZE_A3};
    return ws;
  }
  function addMppSummary(wb,mpp){
    const map=new Map();mpp.forEach(r=>{if(!map.has(r.CABANG))map.set(r.CABANG,{CABANG:r.CABANG,GERAI_SET:new Set(),MPP:0,GAP:0,MPE:0,PELAMAR:0,INTERVIEW1:0,INTERVIEW2:0,JOIN:0,TRAINING:0,READY_TO_USE:0});const x=map.get(r.CABANG);x.GERAI_SET.add(r.GERAI);['MPP','GAP','MPE','PELAMAR','JOIN','TRAINING','READY TO USE'].forEach(k=>{const dest=k==='READY TO USE'?'READY_TO_USE':k==='INTERVIEW 1'?'INTERVIEW1':k==='INTERVIEW 2'?'INTERVIEW2':k;x[dest]+=num(r[k]);});});
    const rows=[...map.values()].map(x=>({CABANG:x.CABANG,JUMLAH_GERAI:x.GERAI_SET.size,MPP:x.MPP,GAP:x.GAP,MPE:x.MPE,PELAMAR:x.PELAMAR,INTERVIEW1:x.INTERVIEW1,INTERVIEW2:x.INTERVIEW2,JOIN:x.JOIN,TRAINING:x.TRAINING,READY_TO_USE:x.READY_TO_USE}));
    addTableSheet(wb,'Summary MPP','SUMMARY — MPP PER CABANG',['CABANG','JUMLAH_GERAI','MPP','GAP','MPE','PELAMAR','INTERVIEW1','INTERVIEW2','JOIN','TRAINING','READY_TO_USE'],rows);
  }
  async function loadExcelJS(){if(window.ExcelJS)return window.ExcelJS;await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=EXCELJS_URL;s.async=true;s.onload=resolve;s.onerror=()=>reject(new Error('Library ExcelJS gagal dimuat. Periksa koneksi internet.'));document.head.appendChild(s);});if(!window.ExcelJS)throw new Error('ExcelJS tidak tersedia.');return window.ExcelJS;}
  async function exportWorkbook(){
    if(busy)return;busy=true;const btn=document.getElementById(BTN_ID),old=btn?.textContent;
    try{
      if(btn){btn.disabled=true;btn.textContent='MEMBACA SUPABASE…';}
      const data=await fetchLiveData();
      if(btn)btn.textContent='MENYIAPKAN EXCEL…';
      const ExcelJS=await loadExcelJS(),wb=new ExcelJS.Workbook();wb.creator='Gerai Project Control Center';wb.created=new Date();wb.modified=new Date();
      const meta=wb.addWorksheet('Informasi Ekspor');meta.addRows([
        ['GERAI PROJECT CONTROL CENTER — EXPORT TO EXCEL'],['Waktu ekspor',new Date()],['Sumber data','Supabase (SELECT/read-only)'],['Progress Pembukaan',data.opening.length],['Progress Perlengkapan',data.equipment.length],['MPP',data.mpp.length],['Catatan','Export membaca data terbaru dari Supabase. Tidak menjalankan INSERT, UPDATE, DELETE, atau mengubah data database.']
      ]);meta.getRow(1).font={bold:true,size:14,color:{argb:'FFFFFFFF'}};meta.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173F5F'}};meta.getColumn(1).width=34;meta.getColumn(2).width=100;meta.getCell('B2').numFmt='dd mmm yyyy hh:mm';
      const sumO=summaryRows(data.opening),sumE=summaryRows(data.equipment);
      addTableSheet(wb,'Summary Pembukaan','SUMMARY — PROGRESS PEMBUKAAN',['CABANG','GERAI','TOTAL_AKTIVITAS','SELESAI_SESUAI_PLAN','SELESAI_TIDAK_SESUAI_PLAN','ON_PROGRESS','BELUM_DIKERJAKAN','PROGRESS_RATA_RATA'],sumO,['PROGRESS_RATA_RATA']);
      const dashOpen=addTableSheet(wb,'Dashboard Pembukaan','DASHBOARD — PEMBUKAAN',['INDIKATOR','NILAI'],[
        {INDIKATOR:'Total Gerai',NILAI:new Set(data.opening.map(r=>r.store)).size},{INDIKATOR:'Total Aktivitas',NILAI:data.opening.length},{INDIKATOR:'Selesai',NILAI:data.opening.filter(r=>norm(r.status).includes('SELESAI')).length},{INDIKATOR:'On Progress',NILAI:data.opening.filter(r=>norm(r.status).includes('PROGRESS')).length},{INDIKATOR:'Belum Dikerjakan',NILAI:data.opening.filter(r=>norm(r.status).includes('BELUM')).length},{INDIKATOR:'Rata-rata Progress',NILAI:data.opening.reduce((s,r)=>s+r.progress,0)/data.opening.length}
      ]);dashOpen.getCell(9,2).numFmt='0.00%';
      addTableSheet(wb,'Summary Perlengkapan','SUMMARY — PROGRESS PERLENGKAPAN',['CABANG','GERAI','TOTAL_AKTIVITAS','SELESAI_SESUAI_PLAN','SELESAI_TIDAK_SESUAI_PLAN','ON_PROGRESS','BELUM_DIKERJAKAN','PROGRESS_RATA_RATA'],sumE,['PROGRESS_RATA_RATA']);
      const dashEq=addTableSheet(wb,'Dashboard Perlengkapan','DASHBOARD — PERLENGKAPAN',['INDIKATOR','NILAI'],[
        {INDIKATOR:'Total Gerai',NILAI:new Set(data.equipment.map(r=>r.store)).size},{INDIKATOR:'Total Aktivitas',NILAI:data.equipment.length},{INDIKATOR:'Selesai',NILAI:data.equipment.filter(r=>norm(r.status).includes('SELESAI')).length},{INDIKATOR:'On Progress',NILAI:data.equipment.filter(r=>norm(r.status).includes('PROGRESS')).length},{INDIKATOR:'Belum Mulai',NILAI:data.equipment.filter(r=>norm(r.status).includes('BELUM')).length},{INDIKATOR:'Rata-rata Progress',NILAI:data.equipment.reduce((s,r)=>s+r.progress,0)/data.equipment.length}
      ]);dashEq.getCell(9,2).numFmt='0.00%';
      addMppSummary(wb,data.mpp);
      const openHeaders=['ID SUMBER','CABANG','GERAI','AKTIVITAS','TIMELINE','PLAN START','PLAN FINISH','ACTUAL START','ACTUAL FINISH','PROGRESS','STATUS','CATATAN','TINDAK LANJUT'];
      const openRows=data.opening.map(r=>({'ID SUMBER':r.sourceId,CABANG:r.cab,GERAI:r.store,AKTIVITAS:r.activity,TIMELINE:r.timeline,'PLAN START':r.planStart,'PLAN FINISH':r.planFinish,'ACTUAL START':r.actualStart,'ACTUAL FINISH':r.actualFinish,PROGRESS:r.progress,STATUS:r.status,CATATAN:r.note,'TINDAK LANJUT':r.followup}));
      addTableSheet(wb,'Progress Pembukaan','PROGRESS PEMBUKAAN — DETAIL AKTIVITAS',openHeaders,openRows,['PROGRESS']);
      addTableSheet(wb,'Monitoring Pembukaan','MONITORING — DETAIL PEMBUKAAN',openHeaders,openRows,['PROGRESS']);
      addGanttSheet(wb,'Gantt Pembukaan','GANTT CHART PEMBUKAAN — PLAN & ACTUAL',data.opening,'opening');
      const eqHeaders=['NO','CABANG','GERAI','FASE PROYEK','AKTIVITAS / MILESTONE','TARGET MULAI','TARGET SELESAI','ACTUAL START','ACTUAL FINISH','DURASI (HARI)','PROGRESS','STATUS','PIC','KETERANGAN'];
      const eqRows=data.equipment.map(r=>({NO:r.num,CABANG:r.cab,GERAI:r.store,'FASE PROYEK':r.phase,'AKTIVITAS / MILESTONE':r.activity,'TARGET MULAI':r.planStart,'TARGET SELESAI':r.planFinish,'ACTUAL START':r.actualStart,'ACTUAL FINISH':r.actualFinish,'DURASI (HARI)':r.duration,PROGRESS:r.progress,STATUS:r.status,PIC:r.pic,KETERANGAN:r.note}));
      addTableSheet(wb,'Progress Perlengkapan','PROGRESS PERLENGKAPAN — DETAIL AKTIVITAS',eqHeaders,eqRows,['PROGRESS']);
      addTableSheet(wb,'Monitoring Perlengkapan','MONITORING — DETAIL PERLENGKAPAN',eqHeaders,eqRows,['PROGRESS']);
      addGanttSheet(wb,'Gantt Perlengkapan','GANTT CHART PERLENGKAPAN — PLAN & ACTUAL',data.equipment,'equipment');
      const mppHeaders=['CABANG','GERAI','PIC','MPP','GAP','MPE','PELAMAR','INTERVIEW 1','INTERVIEW 2','JOIN','TRAINING','READY TO USE'];
      addTableSheet(wb,'Monitoring MPP','MONITORING — DETAIL MPP',mppHeaders,data.mpp);
      const val=wb.addWorksheet('Validasi Data');val.addRows([['VALIDASI SUMBER DATA'],['Modul','Jumlah baris','Status'],['Progress Pembukaan',data.opening.length,'VALID • 15 GERAI'],['Progress Perlengkapan',data.equipment.length,'VALID • 15 GERAI'],['MPP',data.mpp.length,'TERBACA'],['Gantt Pembukaan',data.opening.length*2,'2 baris per aktivitas'],['Gantt Perlengkapan',data.equipment.length*2,'2 baris per aktivitas'],['Sumber','Supabase SELECT','READ ONLY']]);val.getRow(1).font={bold:true,size:14,color:{argb:'FFFFFFFF'}};val.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173F5F'}};val.getRow(2).font={bold:true,color:{argb:'FFFFFFFF'}};val.getRow(2).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF176FA5'}};val.columns=[{width:30},{width:18},{width:34}];
      if(btn)btn.textContent='MEMBUAT FILE…';
      const buffer=await wb.xlsx.writeBuffer();const blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`GERAI_PROJECT_CONTROL_CENTER_${new Date().toISOString().slice(0,10)}.xlsx`;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
    }catch(e){console.error('GPC Export:',e);alert('EXPORT TO EXCEL GAGAL\n\n'+(e?.message||String(e)));}
    finally{busy=false;if(btn){btn.disabled=false;btn.textContent=old||'EXPORT TO EXCEL';}}
  }
  window.GPC_EXPORT_TO_EXCEL=exportWorkbook;
  function bind(){const btn=document.getElementById(BTN_ID);if(btn&&!btn.dataset.bound){btn.dataset.bound='1';btn.addEventListener('click',exportWorkbook);}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})();
