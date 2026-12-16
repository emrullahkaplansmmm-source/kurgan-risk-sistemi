import type { Period, Weights } from '../types/accounting';
import { currency } from '../types/accounting';
import type { analyze } from '../services/riskEngine';
export default function RiskReport({p,a,weights}:{p:Period;a:ReturnType<typeof analyze>;weights:Weights}){
 const r=a.r;
 const metrics=[
 ['Mizan net satış',currency(a.ciro)],['Beyanname net satış (karşılaştırılabilir)',currency(a.declared)],['Beyanname − mizan',currency(a.declaredGap)],['Banka para girişleri',p.files.bank?currency(r.bankIncoming):'—'],
 ['Banka para çıkışları',p.files.bank?currency(r.bankOutgoing):'—'],['Dönem POS brüt',p.files.pos?currency(r.posGross):'—'],
 ['Dönem POS komisyon',p.files.pos?currency(r.posFee):'—'],['Banka ile eşleşen net POS',p.files.bank&&p.files.pos?currency(r.matchedNet):'—'],
 ['Belgeli doğrudan banka satış/iade',p.files.bank?currency(r.bankSales):'—'],['Belgeli ortak para girişi',p.files.bank?currency(r.verifiedPartnerIn):'—'],
 ['İncelenecek banka hareketi (mutlak)',p.files.bank?currency(r.pendingAbs):'—'],['Nakit dahil brüt satış tahsilatı',currency(a.gross)],
 ['KDV / vadeli düzeltme sonrası',currency(a.adjusted)],['Ciro farkı (düzeltilmiş − mizan)',currency(a.gap)]
 ];
 return <div id="report">
 <section className="card report-header">
  <div className="section-head"><div><div className="eyebrow">KAPLAN · MALİ ÖN DENETİM</div><h2>{p.taxpayer}</h2><p className="muted">{p.start} – {p.end}</p></div><button className="no-print" onClick={()=>window.print()}>Raporu yazdır / PDF</button></div>
  <div className="score-section"><div><div className="eyebrow">Kaplan Mali Risk Puanı</div><strong className={'score '+(a.score===null?'':a.score>=60?'bad':a.score>=30?'warning':'success')}>{a.score===null?'—':a.score}<small>/100</small></strong><p>{a.level}</p></div><div className="coverage"><span>Analiz yeterliliği <b>%{a.coverage}</b></span><progress max="100" value={a.coverage}/><p className="muted">{a.score===null?'Eksik veri nedeniyle bütünleşik puan hesaplanmadı.':'Ağırlıklı ortalama, yalnızca teyit edilen veri kapsamına dayanır.'}</p></div></div>
  <p className="disclaimer">Kaplan Mali Risk Puanı, mali müşavir ön denetimi amacıyla geliştirilmiş bağımsız bir değerlendirmedir. GİB veya VDK tarafından hesaplanan resmî risk puanı değildir. Risk işaretleri inceleme önerisidir; vergi ziyaı veya matrah farkı tespiti değildir.</p>
 </section>
 <section className="card"><div className="section-head"><h2>Ciro ve tahsilat mutabakatı</h2><span className={'pill '+(a.fullCiro?'good':'')}>{a.fullCiro?'Karşılaştırılabilir':'Geçici / eksik veri'}</span></div><div className="metrics">{metrics.map(([label,value])=><div className="metric" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><p className="muted">POS net banka tahsilatına tekrar eklenmez. Belgeli satış dışı banka girişleri: {p.files.bank?currency(r.excludedIncoming):'—'}. Bekleyen POS paketi: {r.unmatchedPos}; bekleyen banka hareketi: {r.pendingCount}.</p></section>
 <section className="card"><h2>Gerekçeli risk raporu</h2><div className="finding-grid">{a.f.map(f=><article className="finding" key={f.key}><div className="section-head"><h3>{f.title}</h3><span className={'pill '+(f.score===null?'':f.score>=60?'bad':f.score>=30?'warning':'good')}>{f.score===null?'Veri eksik':f.score+'/100'} · ağırlık %{weights[f.key]}</span></div><strong className="amount">{currency(f.amount)}</strong><h4>Hesaplama</h4><p>{f.calculation}</p><h4>Gerekçe</h4><p>{f.reason}</p><h4>Önerilen kontrol</h4><p>{f.action}</p>{f.score!==null&&<progress max="100" value={f.score}/>}</article>)}</div></section>
 {!!a.warnings.length&&<section className="card"><h2>Mizan hiyerarşisi uyarıları</h2><ul>{a.warnings.map(w=><li key={w}>{w}</li>)}</ul></section>}
 <section className="card"><h2>Kaynak ve kontrol izleri</h2><p className="muted">Kaynaklar kullanıcı tarafından seçilip teyit edilir. Belge referansının doğruluğu kullanıcı sorumluluğundadır.</p><ul>{(['mizan','bank','pos'] as const).map(k=><li key={k}>{k==='mizan'?'Mizan':k==='bank'?'Banka':'POS'}: {p.files[k]||'yok'} · {p.data[k].length} kayıt · {p.complete[k]?'kapsam teyitli':'kapsam teyitsiz'}</li>)}<li>Beyanname net satış mutabakatı: {p.declaredSales.ref||'yok'}</li><li>Ciro kontrol belgeleri: {p.comparison.references||'yok'}</li><li>100 fiili sayım: {p.cashCount.ref||'yok'}</li><li>102 ekstre: {p.bankBalance.ref||'yok'}</li><li>Stok sayım/açılış: {p.stockCount.ref||'yok'} / {p.openingStock.ref||'yok'}</li><li>331 kapanış mutabakatı: {p.partnerBalance.ref||'yok'}</li></ul></section>
 </div>;
}
