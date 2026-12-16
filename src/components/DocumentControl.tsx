import type { DocumentCheck, Period } from '../types/accounting';
import { parseMoney } from '../services/excelParser';
import { useState } from 'react';
export function MoneyInput({label,value,onChange}:{label:string;value:number|null;onChange:(n:number|null)=>void}){
 const [error,setError]=useState(false);
 return <label>{label}<input inputMode="decimal" defaultValue={value===null?'':String(value/100)} onChange={e=>{const s=e.target.value;if(!s.trim()){setError(false);onChange(null);return;}try{const n=parseMoney(s);setError(false);onChange(n);}catch{setError(true);onChange(null);}}} aria-invalid={error}/>{error&&<small className="errors">Geçerli TL tutarı girin (ör. 1.250,50).</small>}</label>;
}
export function CheckInput({title,help,value,change}:{title:string;help:string;value:DocumentCheck;change:(d:DocumentCheck)=>void}){
 return <div className="document"><h4>{title}</h4><p className="muted">{help}</p><MoneyInput label="Doğrulanan tutar (TL)" value={value.amount} onChange={amount=>change({...value,amount,confirmed:false})}/><label>Belge / tutanak referansı<input value={value.ref} onChange={e=>change({...value,ref:e.target.value,confirmed:false})}/></label><label className="check"><input type="checkbox" checked={value.confirmed} disabled={value.amount===null||value.amount<0||!value.ref.trim()} onChange={e=>change({...value,confirmed:e.target.checked})}/> Belgeleri inceledim, tutar ve dönemi doğruladım.</label></div>;
}
export default function DocumentControl({period:p,update}:{period:Period;update:(patch:Partial<Period>)=>void}){
 const c=p.comparison;
 const set=(patch:Partial<typeof c>)=>update({comparison:{...c,...patch,confirmed:false}});
 return <section className="card">
 <div className="section-head"><h2>Belgeler ve dönem düzeltmeleri</h2><span className="pill">Kullanıcı teyidi</span></div>
 <p className="muted">Tutarları teyit eden belge referanslarını girin. Program belgenin gerçekliğini otomatik doğrulamaz. Tutar yoksa belgeyle 0 girin; eksik veri sıfır kabul edilmez.</p>
 <div className="document comp"><h3>Ciro mutabakatı</h3><p className="muted">Bu döneme ait satışların tahsilatı ve iadeleri. POS brüt veya banka satışlarına zaten dahil tutarları nakit olarak tekrar girmeyin. Önceki dönem tahsilatlarını banka kayıtlarında ayırın. KDV ve tahsil edilmemiş net satış tutarını aynı döneme göre girin.</p><div className="form-grid">
 <MoneyInput label="Bu dönem nakit satış/iade (brüt TL)" value={c.cashGross} onChange={cashGross=>set({cashGross})}/>
 <MoneyInput label="Tahsilata dahil net KDV (TL)" value={c.vat} onChange={vat=>set({vat})}/>
 <MoneyInput label="Dönem sonu tahsil edilmemiş net satış (TL)" value={c.unpaidNet} onChange={unpaidNet=>set({unpaidNet})}/>
 </div><label>Belge / mutabakat referansları<input value={c.references} onChange={e=>set({references:e.target.value})}/></label>
 <label className="check"><input type="checkbox" checked={c.confirmed} disabled={[c.cashGross,c.vat,c.unpaidNet].includes(null)||!c.references.trim()} onChange={e=>update({comparison:{...c,confirmed:e.target.checked}})}/> KDV, dönem ve tahsilat kapsamı belgelere göre uyumludur.</label></div>
 <div className="doc-grid">
 <CheckInput title="Beyanname · karşılaştırılabilir net ciro" help="Aynı dönem KDV hariç net satış; istisna, özel matrah ve dönem farkları ayrıştırılmış olmalı. Ham KDV matrahını doğrudan kullanmayın." value={p.declaredSales} change={declaredSales=>update({declaredSales})}/>
 <CheckInput title="100 Kasa · fiili tutar" help="Dönem sonu sayım tutanağı." value={p.cashCount} change={cashCount=>update({cashCount})}/>
 <CheckInput title="102 Banka · kapanış bakiyesi" help="Tüm hesapların aynı günkü ekstre kapanışı." value={p.bankBalance} change={bankBalance=>update({bankBalance})}/>
 <CheckInput title="Stok · fiili maliyet tutarı" help="150–153 ve 157 ile aynı maliyet bazında; 158 karşılık, 159 avans hariç." value={p.stockCount} change={stockCount=>update({stockCount})}/>
 <CheckInput title="Stok · açılış bakiyesi" help="Dönem stok devir hızı hesabı için." value={p.openingStock} change={openingStock=>update({openingStock})}/>
 <CheckInput title="331 · belgeli kapanış bakiyesi" help="Ortak bazlı açılış + hareket − geri ödeme mutabakatı; banka akışından farklıdır." value={p.partnerBalance} change={partnerBalance=>update({partnerBalance})}/>
 <div className="document"><h4>Muavin ve diğer kontroller</h4><label>131 yaşlandırma, çekiş/iade ve adat inceleme referansı<textarea value={p.receivableReview} onChange={e=>update({receivableReview:e.target.value})}/></label><label>120 alacak yaşlandırma referansı<textarea value={p.customerReview} onChange={e=>update({customerReview:e.target.value})}/></label><label>500 sermaye karar/ödeme referansı<textarea value={p.capitalReview} onChange={e=>update({capitalReview:e.target.value})}/></label></div>
 </div></section>;
}
