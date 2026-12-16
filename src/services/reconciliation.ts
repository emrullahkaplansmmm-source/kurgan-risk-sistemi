import type { BankRow, Period, PosRow } from '../types/accounting.ts';
import { bankKey, inPeriod, posKey } from '../types/accounting.ts';
import { sumGroup } from './mizan.ts';
const norm=(v:string)=>v.trim().toLocaleUpperCase('tr-TR');
const key=(...v:(string|number)[])=>JSON.stringify(v.map(x=>typeof x==='string'?norm(x):x));
const group=<T>(items:T[],fn:(item:T)=>string)=>{const m=new Map<string,T[]>();for(const item of items){const k=fn(item);const a=m.get(k);if(a)a.push(item);else m.set(k,[item]);}return m;};
const bankMatch=(b:BankRow)=>key(b.account,b.matchRef||b.ref,b.date,b.amount);
const posMatch=(p:PosRow)=>key(p.account,p.ref,p.settlement,p.net);
const bankAmountKey=(b:BankRow)=>key(b.account,b.date,b.amount);
const posAmountKey=(p:PosRow)=>key(p.account,p.settlement,p.net);
const validDoc=(b:BankRow)=>b.confirmed&&!!b.evidence.trim();
const partnerDoc=(b:BankRow)=>validDoc(b)&&!!b.partner.trim()&&!!b.ledgerRef.trim()&&!!b.agreement.trim()&&!!b.source.trim();
export type RowStatus = { state: 'matched'|'sale'|'excluded'|'pending'|'outside'; reason:string };
export function reconcile(period:Period) {
 const bank=period.data.bank,pos=period.data.pos;
 const banksByMatch=group(bank,bankMatch), posByMatch=group(pos,posMatch), posByAmount=group(pos,posAmountKey);
 const posByRef=group(pos,p=>key(p.account,p.ref));
 const bankStatus=new Map<string,RowStatus>(), posStatus=new Map<string,RowStatus>();
 const matched=new Set<string>();
 let posGross=0,posFee=0,posNet=0,bankIncoming=0,bankOutgoing=0,matchedNet=0,bankSales=0,verifiedPartnerIn=0,verifiedPartnerOut=0,excludedIncoming=0,pendingAbs=0,pendingCount=0,unmatchedPos=0;
 const bankKeys=group(bank,bankKey),posKeys=group(pos,posKey);
 const transferGroup=group(bank.filter(b=>b.kind==='transfer'&&validDoc(b)),b=>key(b.matchRef||b.ref,b.date,Math.abs(b.amount)));
 const partnerReceipts=group(bank.filter(b=>b.kind==='partner'&&partnerDoc(b)),b=>norm(b.evidence));
 const partnerLedgers=group(bank.filter(b=>b.kind==='partner'&&partnerDoc(b)),b=>norm(b.ledgerRef));
 const partnerCandidates=bank.filter(b=>inPeriod(b.date,period)&&b.kind==='partner'&&partnerDoc(b)&&partnerReceipts.get(norm(b.evidence))?.length===1&&partnerLedgers.get(norm(b.ledgerRef))?.length===1&&bankKeys.get(bankKey(b))?.length===1);
 const partnerCandidateIn=partnerCandidates.reduce((s,b)=>s+Math.max(0,b.amount),0);
 const partnerCandidateOut=partnerCandidates.reduce((s,b)=>s+Math.max(0,-b.amount),0);
 const partnerCredit=sumGroup(period.data.mizan,['331'],r=>r.credit);
 const partnerDebit=sumGroup(period.data.mizan,['331'],r=>r.debit);
 const partnerBookReady=period.complete.mizan&&period.data.mizan.length>0;
 const partnerMovementMismatch=partnerBookReady&&(partnerCandidateIn>partnerCredit||partnerCandidateOut>partnerDebit);

 for(const p of pos){
  const pk=posKey(p);
  const relevant=inPeriod(p.date,period)||inPeriod(p.settlement,period);
  if(!relevant){posStatus.set(pk,{state:'outside',reason:'Dönem dışında'});continue;}
  if(posKeys.get(pk)!.length!==1){unmatchedPos++;posStatus.set(pk,{state:'pending',reason:'Çelişkili POS kimliği'});continue;}
  if(inPeriod(p.date,period)){posGross+=p.gross;posFee+=p.fee;posNet+=p.net;}
  const candidates=banksByMatch.get(posMatch(p))??[];
  if(p.net===0){posStatus.set(pk,{state:'matched',reason:'Net ödeme sıfır; banka hareketi beklenmez'});continue;}
  if(candidates.length===1&&posByMatch.get(posMatch(p))?.length===1&&bankKeys.get(bankKey(candidates[0]))?.length===1&&['unknown','pos'].includes(candidates[0].kind)){
   const b=candidates[0],bk=bankKey(b);matched.add(bk);
   if(inPeriod(b.date,period))matchedNet+=b.amount;
   bankStatus.set(bk,{state:'matched',reason:'POS ile eşleşti: '+p.ref+'; tekrar satışa eklenmedi'});
   posStatus.set(pk,{state:'matched',reason:'Banka ile eşleşti: '+b.ref});
  } else if(p.settlement>period.end&&!candidates.length){
   posStatus.set(pk,{state:'outside',reason:'Beklenen banka ödemesi dönem sonrasına ait'});
  } else {
   unmatchedPos++;posStatus.set(pk,{state:'pending',reason:'Tekil hesap, referans, ödeme tarihi ve net tutar eşleşmesi yok veya sınıflandırma çelişkili'});
  }
 }
 for(const b of bank){
  const bk=bankKey(b);
  if(!inPeriod(b.date,period)){if(!bankStatus.has(bk))bankStatus.set(bk,{state:'outside',reason:'Dönem dışında'});continue;}
  if(b.amount>0)bankIncoming+=b.amount;else bankOutgoing-=b.amount;
  if(matched.has(bk))continue;
  const pending=(reason:string)=>{bankStatus.set(bk,{state:'pending',reason});pendingAbs+=Math.abs(b.amount);pendingCount++;};
  const exclude=(reason:string)=>{bankStatus.set(bk,{state:'excluded',reason});if(b.amount>0)excludedIncoming+=b.amount;};
  if(bankKeys.get(bk)!.length!==1){pending('Çelişkili banka kimliği');continue;}
  if(b.kind==='pos'||posByAmount.has(bankAmountKey(b))||posByRef.has(key(b.account,b.matchRef||b.ref))){
   pending('Muhtemel POS hareketi; eşleşmeyi düzeltin. Çift sayımı önlemek için satışa eklenmedi.');continue;
  }
  if(b.kind==='unknown'||!validDoc(b)){pending('Sınıflandırma / belge incelemesi eksik');continue;}
  if(b.kind==='sale'){bankSales+=b.amount;bankStatus.set(bk,{state:'sale',reason:'Belgeyle sınıflandırılmış dönem satış tahsilatı/iadesi'});continue;}
  if(b.kind==='transfer'){
   const peers=transferGroup.get(key(b.matchRef||b.ref,b.date,Math.abs(b.amount)))??[];
   if(peers.length!==2||!peers.some(x=>x.amount===-b.amount&&norm(x.account)!==norm(b.account)&&bankKeys.get(bankKey(x))?.length===1)){
    pending('Virman karşı hesabı, referansı, tarihi, tutarı ve belgesi doğrulanmadı');continue;
   }
   exclude('Karşı hesapla eşleşen belgeli virman');continue;
  }
  if(b.kind==='partner'){
   if(!partnerDoc(b)||partnerReceipts.get(norm(b.evidence))?.length!==1||partnerLedgers.get(norm(b.ledgerRef))?.length!==1){
    pending('Ortak adı, tekil banka dekontu ve 331 fiş satırı, sözleşme/karar veya kaynak belgesi eksik / tekrar kullanılmış');continue;
   }
   if(!partnerBookReady||partnerMovementMismatch){pending(!partnerBookReady?'Teyitli mizan olmadan 331 hareket kontrolü yapılamaz':'Belgeli aday ortak hareketleri 331 dönem borç/alacak hareketini aşıyor; muavin mutabakatı gerekli');continue;}
   if(b.amount>0)verifiedPartnerIn+=b.amount;else verifiedPartnerOut-=b.amount;
   exclude('Kullanıcı tarafından 331 kaydı ve finansman belgeleriyle doğrulanmış hareket');continue;
  }
  exclude(b.kind==='prior'?'Belgeli önceki dönem tahsilatı/iadesi':'Belgeli satış dışı hareket');
 }
 return {bankIncoming,bankOutgoing,posGross,posFee,posNet,matchedNet,bankSales,verifiedPartnerIn,verifiedPartnerOut,excludedIncoming,pendingAbs,pendingCount,unmatchedPos,
  grossReceipts:posGross+bankSales,bankStatus,posStatus,partnerCandidateIn,partnerCandidateOut,partnerBookReady,partnerMovementMismatch,partnerCredit,partnerDebit};
}
