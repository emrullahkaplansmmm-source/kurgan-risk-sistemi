import type { BankRow, DataKind, DataRows } from '../types/accounting.ts';
import { bankKey, posKey } from '../types/accounting.ts';
export function mergeRecords<K extends DataKind>(kind:K,current:DataRows[K],incoming:DataRows[K]):{rows:DataRows[K]; skipped:number} {
 type Row=DataRows[K][number];
 const identity=(r:Row)=>kind==='mizan'?(r as DataRows['mizan'][number]).code:kind==='bank'?bankKey(r as BankRow):posKey(r as DataRows['pos'][number]);
 const original=(r:Row)=>kind==='bank'?JSON.stringify(((b:BankRow)=>[b.date,b.account,b.ref,b.description,b.amount])(r as BankRow)):JSON.stringify(r);
 const records=new Map<string,Row>();let skipped=0;
 for(const row of [...current,...incoming] as Row[]){
  const id=identity(row),prev=records.get(id);
  if(prev){if(original(prev)!==original(row))throw Error('Çelişkili kayıt kimliği: '+id+'. Sütunları veya mevcut kaydı düzeltin.');skipped++;continue;}
  records.set(id,row);
 }
 const rows=[...records.values()] as DataRows[K];
 if(rows.length>50000)throw Error('Bir kaynakta toplam 50.000 kayıt sınırı aşıldı.');
 // Bound the total absolute amount so cents remain exact in all sums, including cross-source totals.
 const absolute=(rows as Row[]).reduce((sum,r)=>sum+(kind==='mizan'?
  ((m:DataRows['mizan'][number])=>m.debit+m.credit+m.debitBalance+m.creditBalance)(r as DataRows['mizan'][number]):
  kind==='bank'?Math.abs((r as BankRow).amount):
  ((p:DataRows['pos'][number])=>Math.abs(p.gross)+Math.abs(p.fee)+Math.abs(p.net))(r as DataRows['pos'][number])),0);
 if(absolute>1e14)throw Error('Kaynağın toplam mutlak tutarı hesaplama güvenlik sınırını aşıyor.');
 return {rows,skipped};
}
