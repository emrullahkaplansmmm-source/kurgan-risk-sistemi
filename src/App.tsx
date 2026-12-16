import {useMemo,useState} from 'react';
import type { FormEvent } from 'react';
import type { DataKind, DataRows, Period, Weights, BankRow, RiskKey } from './types/accounting';
import {bankKey,posKey,newPeriod,defaultWeights,riskNames} from './types/accounting';
import {analyze,validWeights} from './services/riskEngine';
import {mergeRecords} from './services/importRecords';
import ExcelImport from './components/ExcelImport';
import DocumentControl from './components/DocumentControl';
import TransactionTable from './components/TransactionTable';
import RiskReport from './components/RiskReport';

const currentYear=new Date().getFullYear();
function App(){
 const [periods,setPeriods]=useState<Period[]>([]),[active,setActive]=useState('');
 const [name,setName]=useState(''),[start,setStart]=useState(currentYear+'-01-01'),[end,setEnd]=useState(currentYear+'-12-31');
 const [error,setError]=useState(''),[weights,setWeights]=useState<Weights>(defaultWeights),[draft,setDraft]=useState<Weights>(defaultWeights),[weightError,setWeightError]=useState('');
 const p=periods.find(x=>x.id===active);
 const a=useMemo(()=>p?analyze(p,weights):null,[p,weights]);
 const create=(e:FormEvent)=>{
  e.preventDefault();setError('');
  if(!name.trim()||!start||!end||start>end){setError('Mükellef ve geçerli tarih aralığı girin.');return;}
  const existing=periods.find(x=>x.taxpayer.toLocaleLowerCase('tr-TR')===name.trim().toLocaleLowerCase('tr-TR')&&x.start===start&&x.end===end);
  if(existing){setActive(existing.id);setError('Bu mükellef ve dönem zaten var; mevcut çalışma açıldı.');return;}
  const next=newPeriod(name.trim(),start,end);setPeriods(prev=>[...prev,next]);setActive(next.id);setName('');
 };
 const update=(patch:Partial<Period>)=>setPeriods(prev=>prev.map(x=>x.id===active?{...x,...patch}:x));
 const importRows=<K extends DataKind>(kind:K,records:DataRows[K],file:string,append:boolean)=>{
  if(!p)return 'Hata: Mükellef seçilmedi.';
  try{
   const merged=mergeRecords(kind,append?p.data[kind]:[],records);
   const source=append&&p.files[kind]?[...new Set([...p.files[kind].split(' · '),file])].join(' · '):file;
   update({data:{...p.data,[kind]:merged.rows},files:{...p.files,[kind]:source},complete:{...p.complete,[kind]:false},comparison:{...p.comparison,confirmed:false}});
   return merged.rows.length+' toplam kayıt · '+merged.skipped+' mükerrer kayıt eklenmedi. Kapsamı tekrar teyit edin.';
  }catch(e){return 'Hata: '+(e instanceof Error?e.message:String(e));}
 };
 const clear=(kind:DataKind)=>{if(p)update({data:{...p.data,[kind]:[]},files:{...p.files,[kind]:''},complete:{...p.complete,[kind]:false},comparison:{...p.comparison,confirmed:false}});};
 const editBank=(key:string,row:BankRow)=>{if(p)update({data:{...p.data,bank:p.data.bank.map(b=>bankKey(b)===key?row:b)},comparison:{...p.comparison,confirmed:false}});};
 const remove=(kind:DataKind,key:string)=>{
  if(!p)return;
  const data=kind==='bank'?{...p.data,bank:p.data.bank.filter(b=>bankKey(b)!==key)}:kind==='pos'?{...p.data,pos:p.data.pos.filter(b=>posKey(b)!==key)}:{...p.data,mizan:p.data.mizan.filter(b=>b.code!==key)};
  update({data,complete:{...p.complete,[kind]:false},comparison:{...p.comparison,confirmed:false}});
 };
 return <div className="dashboard">
 <header className="topbar no-print"><div className="brand"><div className="mark" aria-hidden="true">K</div><div><div className="eyebrow">KAPLAN YAZILIM</div><h1>Kurgan Risk Sistemi</h1></div></div><div className="local"><span className="local-dot"/> Yerel analiz · sunucuya veri gönderilmez</div></header>
 <main>
 <section className="card no-print workspace">
  <div className="section-head"><h2>Mükellef ve hesap dönemi</h2>{p&&<button className="secondary danger" onClick={()=>{if(window.confirm('Seçili çalışma ve verileri bu oturumdan silinsin mi?')){setPeriods(prev=>prev.filter(x=>x.id!==p.id));setActive('');}}}>Çalışmayı sil</button>}</div>
  {periods.length>0&&<label>Aktif çalışma<select value={active} onChange={e=>setActive(e.target.value)}><option value="">Çalışma seçin</option>{periods.map(x=><option key={x.id} value={x.id}>{x.taxpayer} · {x.start} / {x.end}</option>)}</select></label>}
  <form onSubmit={create} className="workspace-form"><label>Mükellef adı / kodu<input value={name} onChange={e=>setName(e.target.value)} placeholder="Firma veya mükellef adı" required/></label><label>Başlangıç<input type="date" value={start} onChange={e=>setStart(e.target.value)} required/></label><label>Bitiş<input type="date" value={end} onChange={e=>setEnd(e.target.value)} required/></label><button type="submit">Yeni çalışma</button></form>
  {error&&<p role="alert" className="warning">{error}</p>}
  <p className="muted">Her mükellef/dönem ayrı tutulur. Veriler yalnızca bu tarayıcı oturumunun belleğindedir; sayfa yenilenirse silinir. Çıkmadan önce raporu PDF olarak kaydedin.</p>
 </section>
 {!p||!a?<section className="card welcome no-print"><h2>Analize başlamak için mükellef oluşturun</h2><p>Önce dönem ve mükellefi seçin, mizan/banka/POS dosyalarını yükleyin ve belgeleri teyit edin. Gerçek veri gelmeden örnek bakiye veya risk puanı gösterilmez.</p></section>:<div key={p.id}>
 <div className="no-print jump-links"><a href="#imports">Veri aktarımı</a><a href="#transactions">Kayıt inceleme</a><a href="#documents">Belge kontrolü</a><a href="#report">Risk raporu</a></div>
 <div className="no-print step" id="imports"><div className="section-head"><h2>Veri kaynakları</h2><span className="muted">XLSX / CSV · yerel okuma</span></div><div className="import-grid">{(['mizan','bank','pos'] as const).map(kind=><ExcelImport key={kind} kind={kind} count={p.data[kind].length} file={p.files[kind]} complete={p.complete[kind]} onComplete={value=>update({complete:{...p.complete,[kind]:value}})} onClear={()=>clear(kind)} onImport={(rows,file,append)=>importRows(kind,rows,file,append)}/>)}</div></div>
 <div className="no-print step" id="transactions"><TransactionTable p={p} r={a.r} editBank={editBank} remove={remove}/></div>
 <div className="no-print step" id="documents"><DocumentControl period={p} update={update}/></div>
 <section className="card no-print step"><details><summary>İç risk puanı ağırlıkları</summary><p className="muted">Ağırlıklar büro içi analiz tercihidir; yasal veya resmî eşikler değildir. Toplam 100 olmalıdır. 0 verilen bileşen toplam puana dahil edilmez.</p><div className="form-grid">{(Object.keys(draft) as RiskKey[]).map(k=><label key={k}>{riskNames[k]} (%)<input type="number" min={0} max={100} step={1} value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value===''?-1:Number(e.target.value)})}/></label>)}</div><div className="actions"><button onClick={()=>{if(validWeights(draft)){setWeights({...draft});setWeightError('Ağırlıklar uygulandı.');}else setWeightError('Her değer 0–100 arasındaki tam sayı olmalı, toplam 100 olmalı.');}}>Uygula</button><button className="secondary" onClick={()=>{setDraft(defaultWeights);setWeights(defaultWeights);setWeightError('Varsayılan ağırlıklar uygulandı.');}}>Varsayılana dön</button><span>Toplam %{Object.values(draft).reduce((s,n)=>s+n,0)}</span></div>{weightError&&<p role="status">{weightError}</p>}</details></section>
 <RiskReport p={p} a={a} weights={weights}/>
 </div>}
 </main>
 <footer className="no-print">Kaplan Mali Risk Puanı · Resmî GİB/VDK puanı değildir.</footer>
 </div>;
}
export default App;
