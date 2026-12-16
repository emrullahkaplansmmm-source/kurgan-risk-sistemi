import type { DocumentCheck, Period, RiskKey, Weights } from '../types/accounting.ts';
import { currency, defaultWeights, riskNames } from '../types/accounting.ts';
import { abnormal, hierarchyWarnings, netSales, stockAmount, stockCodes, sumGroup, movement } from './mizan.ts';
import { reconcile } from './reconciliation.ts';
export type Finding={key:RiskKey; title:string; score:number|null; amount:number|null; calculation:string; reason:string; action:string};
const bounded=(n:number)=>Math.max(0,Math.min(100,Math.round(n)));
const ratioScore=(amount:number,base:number,scale:number)=>amount<=0?0:base<=0?100:bounded(amount/base*scale);
const check=(d:DocumentCheck)=>d.confirmed&&d.amount!==null&&d.amount>=0&&!!d.ref.trim();
export const validWeights=(w:Weights)=>Object.keys(defaultWeights).every(k=>Number.isInteger(w[k as RiskKey])&&w[k as RiskKey]>=0&&w[k as RiskKey]<=100)&&Object.values(w).reduce((s,n)=>s+n,0)===100;
export function analyze(p:Period, weights:Weights=defaultWeights) {
 const hasMizan=p.data.mizan.length>0, mizanReady=hasMizan&&p.complete.mizan;
 const bankReady=!!p.files.bank&&p.complete.bank,posReady=!!p.files.pos&&p.complete.pos;
 const rows=p.data.mizan, r=reconcile(p), warnings=hierarchyWarnings(rows);
 const ciro=hasMizan?netSales(rows):null;
 const group=(codes:string[],credit=false)=>hasMizan?sumGroup(rows,codes)*(credit?-1:1):null;
 const kasa=group(['100']),stok=hasMizan?stockAmount(rows):null,alacak=group(['131']),borc=group(['331'],true);
 const bankBook=group(['102']), customers=group(['120']), capital=group(['500'],true);
 const cogs=hasMizan?sumGroup(rows,['620','621','622','623'],movement):null;
 const base=Math.max(0,ciro??0);
 const c=p.comparison;
 const compReady=c.confirmed&&!!c.references.trim()&&c.cashGross!==null&&c.vat!==null&&c.unpaidNet!==null;
 const gross=compReady?r.grossReceipts+c.cashGross!:null;
 // Signed amounts support credit notes/refunds. VAT and unpaid net are separately evidenced.
 const adjusted=compReady?gross!-c.vat!+c.unpaidNet!:null;
 const gap=adjusted!==null&&ciro!==null?adjusted-ciro:null;
 const declared=check(p.declaredSales)?p.declaredSales.amount:null;
 const declaredGap=declared!==null&&ciro!==null?declared-ciro:null;
 const fullCiro=declaredGap!==null&&mizanReady&&bankReady&&posReady&&compReady&&r.pendingCount===0&&r.unmatchedPos===0&&ciro!==null&&ciro>=0;
 const f:Finding[]=[];
 const add=(key:RiskKey,score:number|null,amount:number|null,calculation:string,reason:string,action:string)=>f.push({key,title:riskNames[key],score,amount,calculation,reason,action});
 add('turnover',fullCiro?Math.max(ratioScore(Math.abs(gap!),base,500),ratioScore(Math.abs(declaredGap!),base,500)):null,gap,
  'POS dönem brüt + belgeli doğrudan banka satışları + nakit brüt − ilgili KDV + tahsil edilmemiş dönem net satışları − mizan net satışları (600–602 eksi 610–612). Beyan/mizan farkı ayrıca: '+currency(declaredGap)+'. İki farkın en yüksek iç risk puanı kullanılır.',
  fullCiro?((gap===0?'Düzeltilmiş tahsilat ve mizan eşit.':gap!>0?'Düzeltilmiş satış tutarı mizandan yüksek; farkın kaynağı incelenmeli.':'Düzeltilmiş satış tutarı mizandan düşük; vadeli satış/iadeler ve dönem farkları incelenmeli.')+(declaredGap!==0?' Karşılaştırılabilir beyanname net satışı ile mizan farklı.':' Beyan/mizan uyumlu.')):'Karşılaştırma geçici: '+[declaredGap===null?'karşılaştırılabilir beyanname tutarı':null,!mizanReady?'mizan teyidi':null,!bankReady?'banka kapsamı':null,!posReady?'POS kapsamı':null,!compReady?'KDV/nakit/vadeli satış belge teyidi':null,r.pendingCount?'belirsiz banka hareketleri':null,r.unmatchedPos?'eşleşmeyen POS':null,ciro!==null&&ciro<0?'negatif net satış / kapanış fişleri':null].filter(Boolean).join(', ')+' kontrolü gerekiyor.',
  'Fatura, beyanname, müşteri mutabakatı, POS dönem raporu, iade ve tahsilat belgeleriyle kontrol edin. Tahsilat farkı tek başına kayıt dışı hasılat değildir.');
 const cashNeg=hasMizan&&abnormal(rows,['100']).length>0, cashDiff=check(p.cashCount)&&kasa!==null?Math.abs(kasa-p.cashCount.amount!):null;
 const cashHigh=ratioScore(Math.max(0,kasa??0),base,400);
 add('cash',mizanReady&&(cashNeg||cashDiff!==null)?Math.max(cashNeg?100:0,cashHigh,cashDiff===null?0:ratioScore(cashDiff,Math.max(Math.abs(kasa??0),p.cashCount.amount??0),100)):null,kasa,
  '100 kapanış borç − alacak bakiyesi; fiili sayım farkı '+currency(cashDiff)+'; net satışa oran '+(base&&kasa!==null?(100*kasa/base).toFixed(2)+'%':'hesaplanmadı')+'.',
  [cashNeg?'Negatif kasa hesabı var.':null,cashDiff!==null&&cashDiff>0?'Fiili kasa ve defter farklı.':null,cashHigh>=60?'Ciroya göre yüksek kasa (iç eşik).':null,!check(p.cashCount)?'Tarihli fiili kasa sayımı yok.':null,!mizanReady?'Mizan teyit edilmedi.':null].filter(Boolean).join(' ')||'Mevcut kontrol kapsamında fark yok.',
  'Dönem sonu sayım tutanağı, günlük kasa ve banka/ortak muavinlerini karşılaştırın.');
 const negativeStock=hasMizan&&abnormal(rows,stockCodes).length>0,stockDiff=check(p.stockCount)&&stok!==null?Math.abs(stok-p.stockCount.amount!):null;
 const avg=check(p.openingStock)&&stok!==null?(p.openingStock.amount!+stok)/2:null;
 const turnover=avg!==null&&avg>0&&cogs!==null&&cogs>=0?cogs/avg:null;
 add('stock',mizanReady&&(negativeStock||stockDiff!==null)?Math.max(negativeStock?100:0,stockDiff===null?0:ratioScore(stockDiff,Math.max(Math.abs(stok??0),p.stockCount.amount??0),100),turnover!==null&&turnover<1?50:0):null,stok,
  '150–153 ve 157 maliyet bakiyesi; 158 karşılık '+currency(group(['158'],true))+' ve 159 avans '+currency(group(['159']))+' ayrı. Sayım farkı '+currency(stockDiff)+'. Dönem stok devir hızı (620–623 / ortalama stok): '+(turnover===null?'hesaplanmadı':turnover.toFixed(2)) + '.',
  [negativeStock?'Negatif stok bakiyesi var.':null,stockDiff!==null&&stockDiff>0?'Maliyet bedelli fiili sayım ve defter farklı.':null,turnover!==null&&turnover<1?'Düşük dönem devir hızı; süre ve sektörle yorumlayın (iç eşik).':null,!check(p.stockCount)?'Fiili sayım yok.':null,!check(p.openingStock)?'Devir hızı için açılış stoku yok.':null,!mizanReady?'Mizan teyit edilmedi.':null].filter(Boolean).join(' ')||'Mevcut kontrol kapsamında fark yok.',
  'Stok sayımı, maliyet değerlemesi, alış/satış kayıtları ve 621/ilgili maliyet hesaplarını kontrol edin.');
 const receivableNegative=hasMizan&&abnormal(rows,['131']).length>0,receivableScore=ratioScore(Math.max(0,alacak??0),base,500);
 add('receivable',mizanReady&&alacak!==null&&(alacak===0||!!p.receivableReview.trim()||receivableNegative||receivableScore>=60)?Math.max(receivableNegative?100:0,receivableScore):null,alacak,
  '131 borç − alacak bakiyesi; pozitif tutar / dönem net satışları '+(base&&alacak!==null?(100*Math.max(0,alacak)/base).toFixed(2)+'%':'hesaplanmadı')+' × 5 (en çok 100).',
  [receivableNegative?'131 ters bakiye içeriyor.':null,receivableScore>=60?'Ortak alacağı satışlara kıyasla yüksek (iç eşik).':null,alacak!==0&&!p.receivableReview.trim()?'Muavin, yaşlandırma ve adat/işin niteliği incelemesi eksik.':null,!mizanReady?'Mizan teyit edilmedi.':null].filter(Boolean).join(' ')||'Belirtilen kapsamda inceleme tamamlandı.',
  'Ortak bazında muavin, çekiş ve iade tarihleriyle yaşlandırma; işletme türü ve işlem niteliğine göre faiz/adat ve vergisel değerlendirmeyi uzman yapmalı: '+(p.receivableReview||'not yok')+'.');
 const partnerNegative=hasMizan&&abnormal(rows,['331'],-1).length>0;
 const documented=check(p.partnerBalance)?p.partnerBalance.amount:null;
 const unverified=borc!==null&&documented!==null?Math.max(0,borc-documented):null;
 const excess=borc!==null&&documented!==null?Math.max(0,documented-Math.max(0,borc)):null;
 const partnerScore=unverified!==null?ratioScore(unverified,Math.max(0,borc??0),100):null;
 add('partner',mizanReady&&borc!==null&&(partnerNegative||r.partnerMovementMismatch||borc===0||documented!==null)?Math.max(partnerNegative||r.partnerMovementMismatch?100:0,partnerScore??0,excess?100:0):null,borc,
  '331 alacak − borç kapanış bakiyesi. Belgeli kapanış: '+currency(documented)+'; incelenecek bakiye: '+currency(unverified)+'. Belgeli banka finansmanı: '+currency(r.verifiedPartnerIn)+'; geri ödeme '+currency(r.verifiedPartnerOut)+'. Aday giriş/çıkış: '+currency(r.partnerCandidateIn)+' / '+currency(r.partnerCandidateOut)+'; 331 dönem alacak/borç hareketi: '+(r.partnerBookReady?currency(r.partnerCredit)+' / '+currency(r.partnerDebit):'teyit edilmedi')+'. Akış ile kapanış bakiye ayrı ölçülür.',
  [partnerNegative?'331 ters bakiye içeriyor.':null,r.partnerMovementMismatch?'Belgeyle sınıflandırılmış banka adayları 331 dönem hareketini aşıyor.':null,unverified?'Desteklenmeyen kapanış bakiyesi inceleme gerektirir.':null,excess?'Belge tutarı muhasebe bakiyesini aşıyor, mutabakat gerekli.':null,borc!==0&&documented===null?'Kapanış bakiye mutabakatı eksik; otomatik %65 yok.':null,!mizanReady?'Mizan teyit edilmedi.':null].filter(Boolean).join(' ')||'Kapanış bakiyesi için belirtilen kapsamda fark yok.',
  'Ortak tarafı, banka dekontu, sözleşme/karar, 331 fiş satırı, finansman kaynağı ve geri ödemelerle doğrulayın; açılış/kapanış mutabakatı yapın. Belgesiz tutar otomatik hasılat değildir.');
 const bankDiff=check(p.bankBalance)&&bankBook!==null?Math.abs(bankBook-p.bankBalance.amount!):null;
 const bankCount=p.data.bank.length, relevantBankCount=p.data.bank.filter(b=>b.date>=p.start&&b.date<=p.end).length;
 const relevantPosCount=p.data.pos.filter(x=>(x.date>=p.start&&x.date<=p.end)||(x.settlement>=p.start&&x.settlement<=p.end)).length;
 const docScore=Math.max(ratioScore(r.pendingCount+r.unmatchedPos,relevantBankCount+relevantPosCount,100),bankDiff===null?0:ratioScore(bankDiff,Math.max(Math.abs(bankBook??0),p.bankBalance.amount??0),100),warnings.length?50:0);
 add('documents',mizanReady&&bankReady&&posReady&&bankDiff!==null?docScore:null,r.pendingAbs,
  'Belirsiz banka: '+r.pendingCount+'; eşleşmeyen POS: '+r.unmatchedPos+'; toplam banka satırı: '+bankCount+'; 102 ekstre kapanış farkı: '+currency(bankDiff)+'.',
  [r.pendingCount?'Belge/sınıflandırma bekleyen banka işlemleri var.':null,r.unmatchedPos?'POS mutabakatı bekleyen kayıtlar var.':null,bankDiff?'102 ile doğrulanmış banka bakiyesi farklı.':null,!check(p.bankBalance)?'102 için ekstre kapanış teyidi eksik.':null,warnings.length?'Üst/alt hesap uyumsuzluğu var.':null,(!mizanReady||!bankReady||!posReady)?'Kaynak kapsamı henüz teyit edilmedi.':null].filter(Boolean).join(' ')||'Kontrol kapsamındaki belge uyumsuzluğu bulunmadı.',
  'Eksik kayıtları tamamlayın. İlave uzman kontrolleri (puan dışı): 120 bakiye '+currency(customers)+' (yaşlandırma: '+(p.customerReview||'eksik')+'); 500 bakiye '+currency(capital)+' (sermaye belge notu: '+(p.capitalReview||'eksik')+').');
 if(!validWeights(weights))weights=defaultWeights;
 const coverage=f.reduce((s,x)=>s+(x.score===null?0:weights[x.key]),0);
 const score=coverage===100?bounded(f.reduce((s,x)=>s+(x.score??0)*weights[x.key],0)/100):null;
 return {f,score,coverage,ciro,kasa,stok,alacak,borc,bankBook,customers,capital,cogs,warnings,fullCiro,r,gross,adjusted,gap,declared,declaredGap,level:score===null?'Yetersiz veri':score>=80?'Kritik':score>=60?'Yüksek':score>=30?'Orta':'Düşük'};
}
