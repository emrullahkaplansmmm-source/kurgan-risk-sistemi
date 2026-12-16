import {useState} from 'react';
import type { BankRow, Period, PosRow, MizanRow } from '../types/accounting';
import { bankKey, posKey, currency, kinds } from '../types/accounting';
import type { reconcile } from '../services/reconciliation';
import {balance} from '../services/mizan';
export default function TransactionTable({p,r,editBank,remove}:{p:Period;r:ReturnType<typeof reconcile>;editBank:(key:string,row:BankRow)=>void;remove:(kind:'bank'|'pos'|'mizan',key:string)=>void}){
 const [tab,setTab]=useState<'bank'|'pos'|'mizan'>('bank'),[filter,setFilter]=useState(''),[page,setPage]=useState(0),[editing,setEditing]=useState<string|null>(null);
 const rows=tab==='bank'?p.data.bank:tab==='pos'?p.data.pos:p.data.mizan;
 const filtered=rows.filter(row=>JSON.stringify(row).toLocaleLowerCase('tr-TR').includes(filter.toLocaleLowerCase('tr-TR')));
 const pageCount=Math.max(1,Math.ceil(filtered.length/25)),current=Math.min(page,pageCount-1);
 const removeRow=(key:string)=>{if(window.confirm('Bu kayıt silinsin mi?'))remove(tab,key);};
 return <section className="card">
 <div className="section-head"><h2>Aktarılan kayıtlar</h2><span className="muted">{filtered.length} kayıt</span></div>
 <div className="actions tabbar">{(['bank','pos','mizan'] as const).map(t=><button key={t} className={tab===t?'':'secondary'} onClick={()=>{setTab(t);setPage(0);setEditing(null);}}>{t==='bank'?'Banka':t==='pos'?'POS':'Mizan'}</button>)}</div>
 <label className="search">Kayıt ara<input value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}} placeholder="Hesap, tarih, referans veya açıklama"/></label>
 <div className="table-scroll"><table><thead>{tab==='bank'?<tr><th>Tarih / hesap</th><th>Referans / açıklama</th><th>Tutar</th><th>Tür ve durum</th><th>İşlem</th></tr>:tab==='pos'?<tr><th>Satış / ödeme</th><th>Hesap / referans</th><th>Brüt / komisyon / net</th><th>Durum</th><th>İşlem</th></tr>:<tr><th>Hesap</th><th>Ad</th><th>Borç / Alacak</th><th>Net bakiye (B−A)</th><th>İşlem</th></tr>}</thead>
 <tbody>{filtered.slice(current*25,current*25+25).map(row=>{
  if(tab==='bank'){const b=row as BankRow,k=bankKey(b),s=r.bankStatus.get(k);return <BankTableRow key={k} b={b} status={s?.reason??'—'} state={s?.state??''} editing={editing===k} toggle={()=>setEditing(editing===k?null:k)} onEdit={v=>editBank(k,v)} remove={()=>removeRow(k)}/>;}
  if(tab==='pos'){const pos=row as PosRow,k=posKey(pos),s=r.posStatus.get(k);return <tr key={k}><td>{pos.date}<small>{pos.settlement}</small></td><td>{pos.account}<small>{pos.ref}</small></td><td>{currency(pos.gross)}<small>{currency(pos.fee)} / {currency(pos.net)}</small></td><td className={s?.state==='pending'?'warning':''}>{s?.reason}</td><td><button className="secondary danger" onClick={()=>removeRow(k)}>Sil</button></td></tr>;}
  const m=row as MizanRow;return <tr key={m.code}><td>{m.code}</td><td>{m.name}</td><td>{currency(m.debit)}<small>{currency(m.credit)}</small></td><td>{currency(balance(m))}</td><td><button className="secondary danger" onClick={()=>removeRow(m.code)}>Sil</button></td></tr>;
 })}</tbody></table>{!filtered.length&&<p className="empty">Kayıt bulunamadı.</p>}</div>
 <div className="actions"><button className="secondary" disabled={current===0} onClick={()=>setPage(current-1)}>Önceki</button><span>{current+1} / {pageCount}</span><button className="secondary" disabled={current+1>=pageCount} onClick={()=>setPage(current+1)}>Sonraki</button></div>
 </section>;
}
function BankTableRow({b,status,state,editing,toggle,onEdit,remove}:{b:BankRow;status:string;state:string;editing:boolean;toggle:()=>void;onEdit:(b:BankRow)=>void;remove:()=>void}){
 const patch=(v:Partial<BankRow>)=>onEdit({...b,...v,confirmed:false});
 const eligible=b.kind!=='unknown'&&!!b.evidence.trim()&&(b.kind!=='partner'||[b.partner,b.ledgerRef,b.agreement,b.source].every(v=>v.trim()));
 return <><tr><td>{b.date}<small>{b.account}</small></td><td>{b.ref}<small>{b.description}</small></td><td>{currency(b.amount)}</td><td>{kinds[b.kind]}<small className={state==='pending'?'warning':''}>{status}</small></td><td><button className="secondary" onClick={toggle}>{editing?'Kapat':'İncele'}</button> <button className="secondary danger" onClick={remove}>Sil</button></td></tr>
 {editing&&<tr><td colSpan={5} className="edit-cell"><div className="form-grid"><label>İşlem sınıfı<select value={b.kind} onChange={e=>patch({kind:e.target.value as BankRow['kind']})}>{Object.entries(kinds).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label><label>POS / virman eşleşme referansı<input value={b.matchRef} onChange={e=>patch({matchRef:e.target.value})}/></label><label>İşleme özel belge/dekont no<input value={b.evidence} onChange={e=>patch({evidence:e.target.value})}/></label>
 {b.kind==='partner'&&<><label>Ortak adı / gönderen-alıcı<input value={b.partner} onChange={e=>patch({partner:e.target.value})}/></label><label>331 fiş satırı (tekil)<input value={b.ledgerRef} onChange={e=>patch({ledgerRef:e.target.value})}/></label><label>Sözleşme / karar referansı<input value={b.agreement} onChange={e=>patch({agreement:e.target.value})}/></label><label>Finansman kaynağı belgesi<input value={b.source} onChange={e=>patch({source:e.target.value})}/></label></>}
 </div><label className="check"><input type="checkbox" checked={b.confirmed} disabled={!eligible} onChange={e=>onEdit({...b,confirmed:e.target.checked})}/> Belgeyi, ilgili tutar / tarihi ve işlem niteliğini kontrol ettim.</label></td></tr>}</>;
}
