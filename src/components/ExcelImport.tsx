import { useState } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import type { DataKind, DataRows } from '../types/accounting';
import { currency } from '../types/accounting';
import { autoMap, bestHeader, csvRows, fields, parseCells } from '../services/excelParser';
import type { Cell } from '../services/excelParser';
type Sheet = { sheet: string; data: Cell[][] };
const titles={mizan:'Mizan',bank:'Banka',pos:'POS'};
type Props<K extends DataKind>={kind:K; count:number; file:string; complete:boolean; onComplete:(value:boolean)=>void; onImport:(rows:DataRows[K],file:string,append:boolean)=>string; onClear:()=>void};
export default function ExcelImport<K extends DataKind>({kind,count,file,complete,onComplete,onImport,onClear}:Props<K>){
 const [sheets,setSheets]=useState<Sheet[]>([]),[selected,setSelected]=useState(0),[header,setHeader]=useState(0);
 const [map,setMap]=useState<Record<string,number>>({}),[name,setName]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[append,setAppend]=useState(false);
 const [raw,setRaw]=useState<Record<string,string>>({});
 const chooseSheet=(all:Sheet[],idx:number)=>{ const data=all[idx].data; const h=bestHeader(kind,data);setSelected(idx);setHeader(h);setMap(autoMap(kind,data[h]??[])); };
 const read=async (f:File)=>{setBusy(true);setStatus('');setSheets([]);setName(f.name);
  try{
   if(f.size>20*1024*1024)throw Error('Dosya 20 MB sınırını aşıyor.');
   const all=f.name.toLowerCase().endsWith('.csv')?[{sheet:'CSV',data:csvRows(await f.text())}]:f.name.toLowerCase().endsWith('.xlsx')?await readXlsxFile(f):null;
   if(!all?.length)throw Error('Yalnızca .xlsx ve UTF-8 .csv desteklenir. Eski .xls dosyalarını Excel ile .xlsx olarak kaydedin.');
   setSheets(all);chooseSheet(all,0);setStatus('Sütunları kontrol edin ve aktarımı onaylayın.');
  } catch(e){setStatus('Hata: '+(e instanceof Error?e.message:String(e)));}finally{setBusy(false);}
 };
 const data=sheets[selected]?.data??[];
 const parsed=sheets.length?parseCells(kind,data,header,map):null;
 const template=()=>{const csv='\uFEFF'+fields[kind].map(f=>f.label).join(';')+'\n'; const url=URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'})); const a=document.createElement('a');a.href=url;a.download=titles[kind]+'-sablon.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const manual=()=>{const fs=fields[kind]; const cells=[fs.map(f=>f.label),fs.map(f=>raw[f.key]??'')];const p=parseCells(kind,cells,0,autoMap(kind,cells[0]));if(p.errors.length||!p.rows.length){setStatus(p.errors.join(' | ')||'Boş işlem');return;}
  const message=onImport(p.rows,'Manuel giriş',true);setStatus(message);if(!message.startsWith('Hata'))setRaw({});
 };
 return <section className="card import-card">
  <div className="section-head"><h3>{titles[kind]} aktarımı</h3><span className={complete?'pill good':'pill'}>{file?count+' kayıt':'Dosya yok'}</span></div>
  <p className="muted">{kind==='mizan'?'Dönem hareketleri (açılış/kapanış fişleri hariç 6xx) ve dönem sonu ayrı borç/alacak bakiyeleri.':kind==='bank'?'Giriş pozitif, çıkış negatif. Her hesap ve hareket için tekil referans gerekir. İsteğe bağlı sınıf/belge sütunları yalnızca taslaktır, ayrıca inceleyin.':'Her POS tahsilat paketi için satış tarihi, banka ödeme tarihi, hesap, tekil referans ve brüt/komisyon/net.'}</p>
  <div className="actions"><label className="file-btn">{busy?'Okunuyor…':'Excel / CSV seç'}<input aria-label={titles[kind]+' dosyası'} type="file" accept=".xlsx,.csv" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void read(f);e.target.value='';}}/></label><button onClick={template} className="secondary">Şablon</button>{file&&<button className="secondary danger" onClick={()=>{if(window.confirm(titles[kind]+' kayıtları silinsin mi?'))onClear();}}>Temizle</button>}</div>
  {file&&<p className="muted source">Kaynak: {file}</p>}
  {sheets.length>0&&<div className="staging">
   <label>Çalışma sayfası<select value={selected} onChange={e=>chooseSheet(sheets,Number(e.target.value))}>{sheets.map((s,i)=><option key={i} value={i}>{s.sheet}</option>)}</select></label>
   <label>Başlık satırı<input type="number" min="1" max={Math.max(1,data.length)} value={header+1} onChange={e=>{const i=Math.max(0,Math.min(data.length-1,Number(e.target.value)-1));setHeader(i);setMap(autoMap(kind,data[i]??[]));}}/></label>
   <div className="form-grid">{fields[kind].map(f=><label key={f.key}>{f.label}{f.required?' *':''}<select value={map[f.key]??-1} onChange={e=>setMap({...map,[f.key]:Number(e.target.value)})}><option value={-1}>Seçilmedi</option>{(data[header]??[]).map((v,i)=><option key={i} value={i}>{i+1} · {String(v??'(boş başlık)')}</option>)}</select></label>)}</div>
   {parsed?.errors.length?<ul className="errors">{parsed.errors.map((e,i)=><li key={i}>{e}</li>)}</ul>:<p className="success">{parsed?.rows.length??0} geçerli kayıt · {parsed?.duplicates??0} aynı kayıt atlandı.</p>}
   {!!parsed?.rows.length&&<div className="table-scroll preview"><table><thead><tr>{fields[kind].map(f=><th key={f.key}>{f.label}</th>)}</tr></thead><tbody>{parsed.rows.slice(0,3).map((row,i)=><tr key={i}>{fields[kind].map(f=>{const v=(row as unknown as Record<string,unknown>)[f.key];return <td key={f.key}>{typeof v==='number'?currency(v):String(v??'')}</td>;})}</tr>)}</tbody></table></div>}
   <label className="check"><input type="checkbox" checked={append} onChange={e=>setAppend(e.target.checked)}/> Mevcut kayıtlarla birleştir (aynı kimlikler tekrar eklenmez)</label>
   {!append&&file&&<p className="warning">Değiştirme işlemi eski kayıtları ve ilgili banka belge sınıflandırmalarını kaldırır.</p>}
   <div className="actions"><button disabled={!parsed||!!parsed.errors.length} onClick={()=>{if(!parsed)return;const message=onImport(parsed.rows,name,append);setStatus(message);if(!message.startsWith('Hata'))setSheets([]);}}>Aktarımı onayla</button><button className="secondary" onClick={()=>setSheets([])}>İptal</button></div>
  </div>}
  <details><summary>Manuel {titles[kind].toLocaleLowerCase('tr-TR')} kaydı ekle</summary><div className="form-grid">{fields[kind].map(f=><label key={f.key}>{f.label}{f.required?' *':''}<input value={raw[f.key]??''} placeholder={['date','settlement'].includes(f.key)?'YYYY-AA-GG':undefined} onChange={e=>setRaw({...raw,[f.key]:e.target.value})}/></label>)}</div><button onClick={manual}>Kaydı ekle</button></details>
  {status&&<p role="status" className={status.startsWith('Hata')||status.startsWith('Satır')?'errors':'muted'}>{status}</p>}
  <label className="check"><input type="checkbox" disabled={!file} checked={complete} onChange={e=>onComplete(e.target.checked)}/> Bu kaynak seçili dönemin tamamını kapsıyor (varsa sıfır işlem dahil).</label>
 </section>;
}
