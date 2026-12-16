import test from 'node:test';
import assert from 'node:assert/strict';
import readXlsxFile from 'read-excel-file/node';
import { newPeriod, bankKey, posKey, defaultWeights } from '../src/types/accounting.ts';
import { parseMoney, parseDate, parseAccountCode, autoMap, bestHeader, parseCells, csvRows } from '../src/services/excelParser.ts';
import { mergeRecords } from '../src/services/importRecords.ts';
import { reconcile } from '../src/services/reconciliation.ts';
import { analyze, validWeights } from '../src/services/riskEngine.ts';
import { netSales, sumGroup, hierarchyWarnings } from '../src/services/mizan.ts';

const tl=x=>x*100;
const period=()=>newPeriod('Test mükellefi','2026-01-01','2026-12-31');
const bank=(patch={})=>({date:'2026-03-10',account:'A',ref:'B-1',matchRef:'',description:'',amount:tl(100),kind:'unknown',evidence:'',confirmed:false,partner:'',ledgerRef:'',agreement:'',source:'',...patch});
const pos=(patch={})=>({date:'2026-03-09',settlement:'2026-03-10',account:'A',ref:'P-1',gross:tl(800000),fee:tl(20000),net:tl(780000),...patch});
const m=(code,debit=0,credit=0,db=0,cb=0)=>({code,name:code,debit:tl(debit),credit:tl(credit),debitBalance:tl(db),creditBalance:tl(cb)});
const doc=(amount,ref='DOC-1')=>({amount:tl(amount),ref,confirmed:true});
const financing=(patch={})=>bank({ref:'B-F',amount:tl(200000),kind:'partner',confirmed:true,evidence:'DEK-1',partner:'Test ortak',ledgerRef:'331-1',agreement:'S-1',source:'K-1',...patch});
function ready(){
 const p=period();p.data.mizan=[m('600',0,1220000,0,1220000),m('100',10000,0,10000,0),m('102',10000,0,10000,0),m('153',50000,0,50000,0),m('621',500000),m('331',0,200000,0,200000)];
 p.files={mizan:'m.xlsx',bank:'b.xlsx',pos:'p.xlsx'};p.complete={mizan:true,bank:true,pos:true};
 p.cashCount=doc(10000);p.bankBalance=doc(10000);p.stockCount=doc(50000);p.openingStock=doc(40000);
 p.partnerBalance=doc(200000);p.declaredSales=doc(1220000);p.comparison={cashGross:0,vat:0,unpaidNet:0,references:'M-1',confirmed:true};return p;
}
test('TR decimal, typed Excel amounts, negative and invalid money',()=>{
 assert.equal(parseMoney('1.234.567,89 TL'),123456789);assert.equal(parseMoney(1234.56),123456);assert.equal(parseMoney('(1.234,50)'),-123450);assert.equal(parseMoney('12.34'),1234);assert.equal(parseMoney('',true),0);
 for(const v of ['foo','1,234','1.2.3',NaN,Infinity,true,''])assert.throws(()=>parseMoney(v));
});
test('dates and account codes validated',()=>{assert.equal(parseDate('29.02.2024'),'2024-02-29');assert.equal(parseDate(new Date('2026-03-10')),'2026-03-10');assert.throws(()=>parseDate('31.02.2026'));assert.equal(parseAccountCode('131/01'),'131.01');assert.throws(()=>parseAccountCode('131-A'));});
test('real synthetic XLSX multi-sheet and date imports',async()=>{
 const sheets=await readXlsxFile(new URL('./fixtures/sentetik-veriler.xlsx',import.meta.url).pathname);
 assert.deepEqual(sheets.map(s=>s.sheet),['Mizan','Banka','POS']);
 for(const [i,kind] of ['mizan','bank','pos'].entries()){
  const rows=sheets[i].data,h=bestHeader(kind,rows),p=parseCells(kind,rows,h,autoMap(kind,rows[h]));assert.deepEqual(p.errors,[]);
  assert.equal(p.rows.length,[4,2,1][i]);if(kind==='mizan')assert.equal(netSales(p.rows),tl(1000000));if(kind==='bank')assert.equal(p.rows[0].date,'2026-03-10');if(kind==='pos')assert.equal(p.rows[0].net,tl(780000));
 }
});
test('CSV quoted separators and missing required columns',()=>{const rows=csvRows('Tarih;Banka Hesabı;İşlem Referansı;Açıklama;Tutar\r\n10.03.2026;A;B1;"a; b";1.250,50');const p=parseCells('bank',rows,0,autoMap('bank',rows[0]));assert.deepEqual(p.errors,[]);assert.equal(p.rows[0].amount,125050);assert.equal(p.rows[0].description,'a; b');assert.ok(parseCells('bank',[['Tarih'],['2026-03-10']],0,{date:0}).errors.length);});
test('invalid input fails entire import and POS gross checks',()=>{const rows=csvRows('Tarih;Ödeme Tarihi;Banka Hesabı;İşlem Referansı;Brüt;Komisyon;Net\n2026-03-09;2026-03-10;A;R;100;10;80');const p=parseCells('pos',rows,0,autoMap('pos',rows[0]));assert.equal(p.rows.length,0);assert.match(p.errors[0],/Brüt = Net/);});
test('reloading identical bank file deduplicates; edited evidence preserved; conflicting IDs rejected',()=>{const x=bank();const old={...x,kind:'sale',confirmed:true,evidence:'FAT-01'};const merged=mergeRecords('bank',[old],[x]);assert.equal(merged.rows.length,1);assert.equal(merged.skipped,1);assert.equal(merged.rows[0].evidence,'FAT-01');assert.throws(()=>mergeRecords('bank',[old],[{...x,amount:101}]));});
test('repeated identical row within a CSV recognized; conflicting row blocks import',()=>{const h=['Tarih','Banka Hesabı','İşlem Referansı','Tutar'],r=['2026-03-10','A','B1','100'];let p=parseCells('bank',[h,r,r],0,autoMap('bank',h));assert.equal(p.duplicates,1);assert.equal(p.rows.length,1);p=parseCells('bank',[h,r,[...r.slice(0,3),'900']],0,autoMap('bank',h));assert.equal(p.rows.length,0);assert.ok(p.errors.length);});
test('parent-account totals only once; reductions and inconsistencies',()=>{const rows=[m('600',0,1000),m('600.01',0,1000),m('610',100),m('100',100,0,100),m('100.01',99,0,99)];assert.equal(netSales(rows),tl(900));assert.equal(sumGroup(rows,['100']),tl(100));assert.equal(hierarchyWarnings(rows).length,1);});
test('approved numerical case: bank 1.5m POS 800k commission 20k net 780k, partner 200k and transfer 100k',()=>{
 const p=ready();p.data.pos=[pos()];p.data.bank=[
 bank({ref:'B-P',matchRef:'P-1',amount:tl(780000)}),financing(),
 bank({ref:'V-1',matchRef:'V',account:'A',amount:tl(100000),kind:'transfer',confirmed:true,evidence:'V-A'}),
 bank({ref:'V-2',matchRef:'V',account:'B',amount:-tl(100000),kind:'transfer',confirmed:true,evidence:'V-B'}),
 bank({ref:'SALES',amount:tl(420000),kind:'sale',confirmed:true,evidence:'FAT'})];
 const r=reconcile(p);assert.equal(r.bankIncoming,tl(1500000));assert.equal(r.matchedNet,tl(780000));assert.equal(r.verifiedPartnerIn,tl(200000));assert.equal(r.grossReceipts,tl(1220000));assert.equal(r.pendingCount,0);
 const a=analyze(p);assert.equal(a.gap,0);assert.equal(a.fullCiro,true);assert.equal(a.coverage,100);assert.ok(a.score!==null);
});
test('POS amount/ref mismatch blocked from direct sale, no double counting',()=>{const p=ready();p.data.pos=[pos()];p.data.bank=[bank({matchRef:'P-1',amount:tl(779999),kind:'sale',confirmed:true,evidence:'FAT'})];const r=reconcile(p);assert.equal(r.grossReceipts,tl(800000));assert.equal(r.pendingCount,1);assert.equal(r.unmatchedPos,1);assert.equal(analyze(p).score,null);});
test('same amount with no usable ref stays for review',()=>{const p=ready();p.data.pos=[pos()];p.data.bank=[bank({ref:'unrelated',amount:tl(780000),kind:'sale',confirmed:true,evidence:'FAT'})];assert.equal(reconcile(p).pendingCount,1);});
test('previous-period POS bank settlement excluded; following-period settlement not double counted',()=>{const p=ready();const previous=pos({date:'2025-12-30',settlement:'2026-01-02'}),next=pos({ref:'P-2',date:'2026-12-30',settlement:'2027-01-02',gross:tl(200),fee:tl(10),net:tl(190)});p.data.pos=[previous,next];p.data.bank=[bank({date:'2026-01-02',matchRef:'P-1',amount:tl(780000)})];const r=reconcile(p);assert.equal(r.grossReceipts,tl(200));assert.equal(r.matchedNet,tl(780000));assert.equal(r.unmatchedPos,0);});
test('refunds use signed gross/net and fee reconciliation',()=>{const p=ready();p.data.pos=[pos({gross:-tl(100),fee:tl(5),net:-tl(105)})];p.data.bank=[bank({matchRef:'P-1',amount:-tl(105)})];const r=reconcile(p);assert.equal(r.grossReceipts,-tl(100));assert.equal(r.bankStatus.get(bankKey(p.data.bank[0])).state,'matched');});
test('ambiguous multiple candidate bank settlements are held',()=>{const p=ready();p.data.pos=[pos()];p.data.bank=[bank({matchRef:'P-1',amount:tl(780000)}),bank({ref:'B-2',matchRef:'P-1',amount:tl(780000)})];const r=reconcile(p);assert.equal(r.matchedNet,0);assert.equal(r.pendingCount,2);assert.equal(r.posStatus.get(posKey(p.data.pos[0])).state,'pending');});
test('incomplete or reused financing docs never neutralize a receipt',()=>{const p=ready();p.data.bank=[financing({source:''})];assert.equal(reconcile(p).verifiedPartnerIn,0);assert.equal(reconcile(p).pendingCount,1);p.data.bank=[financing(),financing({ref:'B-2',amount:tl(100)})];assert.equal(reconcile(p).verifiedPartnerIn,0);assert.equal(reconcile(p).pendingCount,2);});
test('verified 331 financing cannot exceed actual period credit movements; 65% removed',()=>{const p=ready();p.data.bank=[financing({amount:tl(250000)})];const r=reconcile(p);assert.equal(r.verifiedPartnerIn,0);assert.equal(r.partnerMovementMismatch,true);assert.equal(analyze(p).f.find(x=>x.key==='partner').score,100);p.data.bank=[financing()];assert.equal(reconcile(p).verifiedPartnerIn,tl(200000));p.partnerBalance=doc(120000);assert.equal(analyze(p).f.find(x=>x.key==='partner').score,40);});
test('unpaired internal transfer cannot be automatically excluded',()=>{const p=ready();p.data.bank=[bank({amount:tl(100),kind:'transfer',confirmed:true,evidence:'REF'})];assert.equal(reconcile(p).pendingCount,1);});
test('missing sources and missing proofs mean no score, no invented zeros',()=>{const p=period();const a=analyze(p);assert.equal(a.score,null);assert.equal(a.ciro,null);assert.equal(a.coverage,0);assert.ok(a.f.every(f=>f.score===null));});
test('negative kasa, negative stock and 131 reverse balance remain flagged',()=>{const p=ready();p.data.mizan.push(m('100.01',0,100,0,100),m('153.01',0,20,0,20),m('131',0,100,0,100));const a=analyze(p);for(const k of ['cash','stock','receivable'])assert.equal(a.f.find(f=>f.key===k).score,100);});
test('VAT and unpaid net adjustments, zero net turnover handled without division error',()=>{const p=ready();p.data.mizan=[m('600',0,0)];p.declaredSales=doc(0);p.data.bank=[bank({amount:tl(120),kind:'sale',confirmed:true,evidence:'FAT'})];p.comparison={cashGross:tl(60),vat:tl(30),unpaidNet:tl(50),references:'VAT-1',confirmed:true};let a=analyze(p);assert.equal(a.adjusted,tl(200));assert.equal(a.gap,tl(200));assert.equal(a.f[0].score,100);assert.ok(Number.isFinite(a.f[0].score));});
test('separate taxpayers and periods have isolated data',()=>{const p=period(),q=newPeriod('Test mükellefi','2025-01-01','2025-12-31');p.data.bank.push(bank());assert.equal(q.data.bank.length,0);assert.notEqual(p.id,q.id);});
test('weights are validated and invalid totals rejected',()=>{assert.equal(validWeights(defaultWeights),true);assert.equal(validWeights({...defaultWeights,turnover:900}),false);assert.equal(validWeights({...defaultWeights,turnover:29}),false);});
test('optional classification and evidence imported as unconfirmed draft only',()=>{
 const csv=csvRows('Tarih;Banka Hesabı;İşlem Referansı;Tutar;İşlem Sınıfı;Belge Referansı\n2026-03-10;A;B1;100;sale;F1');
 const parsed=parseCells('bank',csv,0,autoMap('bank',csv[0]));assert.equal(parsed.rows[0].kind,'sale');assert.equal(parsed.rows[0].evidence,'F1');assert.equal(parsed.rows[0].confirmed,false);
 const p=ready();p.data.bank=parsed.rows;assert.equal(reconcile(p).bankSales,0);assert.equal(reconcile(p).pendingCount,1);
});
test('CSV preamble and empty period template can be imported',()=>{
 const rows=csvRows('Mükellef test\nTarih;Banka Hesabı;İşlem Referansı;Tutar\n');
 const h=bestHeader('bank',rows);assert.equal(h,1);const p=parseCells('bank',rows,h,autoMap('bank',rows[h]));assert.deepEqual(p.errors,[]);assert.equal(p.rows.length,0);
});

test('declared net sales comparison requires evidence and flags difference',()=>{
 const p=ready();p.data.mizan=[m('600',0,1000)];p.data.bank=[bank({kind:'sale',confirmed:true,evidence:'FAT',amount:tl(1000)})];
 p.declaredSales=doc(800);const a=analyze(p);assert.equal(a.gap,0);assert.equal(a.declaredGap,-tl(200));assert.equal(a.f[0].score,100);
 p.declaredSales.confirmed=false;assert.equal(analyze(p).fullCiro,false);
});
