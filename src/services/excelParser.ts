import type { BankRow, DataKind, DataRows, Kind, MizanRow, PosRow } from '../types/accounting.ts';
import { bankKey, posKey, kinds } from "../types/accounting.ts";
export type Cell = string | number | boolean | Date | null | undefined;
type Field = { key: string; label: string; aliases: string[]; required?: boolean };
const field = (key: string, label: string, aliases: string[] = [], required = true): Field => ({ key, label, aliases: [label, ...aliases], required });
const date = field('date', 'Tarih', ['İşlem Tarihi', 'Satış Tarihi', 'Valör Tarihi']);
const account = field('account', 'Banka Hesabı', ['Hesap', 'IBAN', 'Hesap No', 'Banka Hesap No']);
const reference = field('ref', 'İşlem Referansı', ['Referans', 'İşlem No', 'Dekont No', 'POS Referansı', 'Batch No', 'Paket No']);
export const fields: Record<DataKind, Field[]> = {
 mizan: [
  field('code','Hesap Kodu',['Hesap No','Kod']), field('name','Hesap Adı',['Açıklama','Hesap İsmi'],false),
  field('debit','Borç',['Borç Toplamı','Borç Tutarı','Dönem Borç','Borç Hareketi']),
  field('credit','Alacak',['Alacak Toplamı','Alacak Tutarı','Dönem Alacak','Alacak Hareketi']),
  field('debitBalance','Borç Bakiyesi',['Borç Bakiye','Bakiye Borç']),
  field('creditBalance','Alacak Bakiyesi',['Alacak Bakiye','Bakiye Alacak'])
 ],
 bank: [date, account, reference, field('description','Açıklama',['İşlem Açıklaması'],false),
  field('amount','Tutar',['Net Tutar','İşlem Tutarı']), field('matchRef','Eşleşme Referansı',['POS/Virman Referansı'],false),
  field('kind','İşlem Sınıfı',['Sınıf','İşlem Türü'],false),field('evidence','Belge Referansı',['Belge No'],false),
  field('partner','Ortak Adı',[],false),field('ledgerRef','331 Fiş Satırı',[],false),field('agreement','Sözleşme / Karar',[],false),field('source','Kaynak Belgesi',[],false)
 ],
 pos: [date, field('settlement','Ödeme Tarihi',['Valör','Bankaya Geçiş Tarihi','Valör Tarihi']), account, reference,
  field('gross','Brüt',['Brüt Tutar','Brüt Satış']),field('fee','Komisyon',['Komisyon Tutarı','Kesinti']),field('net','Net',['Net Tutar','Net Ödeme'])]
};
const norm = (s: string) => s.trim().toLocaleLowerCase('tr-TR').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
const str = (v: Cell) => v === null || v === undefined ? '' : String(v).trim();
export const empty = (v: Cell) => v === null || v === undefined || (typeof v === 'string' && !v.trim());
export function parseMoney(v: Cell, allowBlank = false): number {
 if (empty(v)) { if (allowBlank) return 0; throw Error('tutar boş'); }
 let n: number;
 if (typeof v === 'number') n = v;
 else if (typeof v === 'string') {
  let s = v.trim().replace(/^(?:₺|TL)\s*|\s*(?:₺|TL)$/gi,'').trim().replace(/\u00a0/g,' ');
  if (/^\(.+\)$/.test(s)) s = '-' + s.slice(1,-1);
  // Text values use Turkish thousands/decimal separators; decimal dot (1–2 digits) also accepted.
  if (/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(s)) n = Number(s.replace(/\./g,'').replace(',','.'));
  else if (/^[+-]?\d+\.\d{1,2}$/.test(s)) n = Number(s);
  else throw Error('geçersiz tutar: ' + v);
 } else throw Error('geçersiz tutar hücresi');
 const cents = Math.round(n * 100);
 if (!Number.isFinite(n) || !Number.isSafeInteger(cents) || Math.abs(cents) > 1e13 || Math.abs(n*100-cents) > 0.002) throw Error('tutar aralık dışında veya ikiden fazla ondalık');
 return cents;
}
export function parseDate(v: Cell): string {
 let s: string;
 if (v instanceof Date && !isNaN(v.valueOf())) s = v.toISOString().slice(0,10);
 else if (typeof v === 'number' && Number.isInteger(v) && v >= 61 && v <= 100000) s = new Date(Date.UTC(1899,11,30)+v*86400000).toISOString().slice(0,10);
 else {
  s = str(v);
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s);
  if (m) s = m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
 }
 if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw Error('geçersiz tarih');
 const d = new Date(s+'T00:00:00Z');
 if (!Number.isFinite(d.valueOf()) || d.toISOString().slice(0,10)!==s) throw Error('geçersiz tarih: '+s);
 return s;
}
export function parseAccountCode(v: Cell): string {
 const code = str(v).replace(/\s/g,'');
 // Account codes must be text in Excel if they have leading zeros or separators.
 if (!/^\d{3}\d*(?:[.\/-]\d+)*$/.test(code)) throw Error('geçersiz hesap kodu: '+code);
 return code.replace(/[\/-]/g,'.');
}
export function autoMap(kind: DataKind, header: Cell[]): Record<string, number> {
 return Object.fromEntries(fields[kind].map(f => {
  const candidates = header.map((h,i) => f.aliases.some(a => norm(a)===norm(str(h))) ? i : -1).filter(i=>i>=0);
  return [f.key,candidates.length===1?candidates[0]:-1];
 }));
}
export function bestHeader(kind: DataKind, rows: Cell[][]): number {
 let max=-1, best=0;
 rows.slice(0,30).forEach((row,i) => {const score=fields[kind].filter(f=>f.required&&autoMap(kind,row)[f.key]>=0).length;if(score>max){max=score;best=i;}});
 return best;
}
function parseKind(v: Cell): Kind {
 const value=norm(str(v));if(!value)return 'unknown';
 const found=(Object.entries(kinds) as [Kind,string][]).find(([k,label])=>norm(k)===value||norm(label)===value);
 if(!found)throw Error('tanınmayan işlem sınıfı; boş bırakın veya şablondaki sınıfları kullanın');
 return found[0];
}
const requiredText = (v: Cell, label: string) => { const s = str(v); if (!s) throw Error(label+' boş'); return s; };
export function parseCells<K extends DataKind>(kind: K, rows: Cell[][], header: number, map: Record<string, number>): { rows: DataRows[K]; duplicates: number; errors: string[] } {
 const errors: string[] = [], result: (MizanRow|BankRow|PosRow)[] = [], seen = new Map<string,string>();
 let duplicates = 0;
 const assigned=fields[kind].filter(f=>map[f.key]>=0).map(f=>map[f.key]);
 if (new Set(assigned).size !== assigned.length) errors.push('Aynı sütun birden fazla alana atanamaz.');
 for (const f of fields[kind]) if (f.required && !(map[f.key]>=0)) errors.push(f.label+' sütunu eşleştirilmedi.');
 if (errors.length) return {rows: [] as unknown as DataRows[K],duplicates,errors};
 if (rows.length>50001) return {rows: [] as unknown as DataRows[K],duplicates,errors:['Bir sayfada en fazla 50.000 veri satırı desteklenir.']};
 for (let i=header+1;i<rows.length;i++) {
  const r=rows[i]; if(r.every(empty)) continue;
  const get=(k:string)=>r[map[k]];
  try {
   let item: MizanRow | BankRow | PosRow, key: string;
   if (kind==='mizan') {
    if (/^(toplam|geneltoplam|mizantoplami)$/.test(norm(str(get('code'))))) continue;
    if(['debit','credit','debitBalance','creditBalance'].every(k=>empty(get(k))))throw Error('hesap tutarlarının tamamı boş');
    const m: MizanRow = {code:parseAccountCode(get('code')),name:str(get('name')),debit:parseMoney(get('debit'),true),credit:parseMoney(get('credit'),true),
     debitBalance:parseMoney(get('debitBalance'),true),creditBalance:parseMoney(get('creditBalance'),true)};
    if ([m.debit,m.credit,m.debitBalance,m.creditBalance].some(x=>x<0)) throw Error('mizan borç/alacak sütunları negatif olamaz');
    item=m; key=m.code;
   } else if (kind==='bank') {
    const b: BankRow={date:parseDate(get('date')),account:requiredText(get('account'),'Banka hesabı'),ref:requiredText(get('ref'),'İşlem referansı'),
      description:str(get('description')),amount:parseMoney(get('amount')),matchRef:str(get('matchRef')),kind:parseKind(get('kind')),
      evidence:str(get('evidence')),confirmed:false,partner:str(get('partner')),ledgerRef:str(get('ledgerRef')),agreement:str(get('agreement')),source:str(get('source'))};
    if (!b.amount) throw Error('sıfır tutarlı işlem');
    item=b; key=bankKey(b);
   } else {
    const p: PosRow={date:parseDate(get('date')),settlement:parseDate(get('settlement')),account:requiredText(get('account'),'Banka hesabı'),
      ref:requiredText(get('ref'),'İşlem referansı'),gross:parseMoney(get('gross')),fee:parseMoney(get('fee')),net:parseMoney(get('net'))};
    if (p.gross!==p.net+p.fee) throw Error('Brüt = Net + Komisyon eşitliği sağlanmıyor');
    if (!p.gross || p.settlement<p.date) throw Error('brüt tutar veya ödeme tarihi geçersiz');
    item=p;key=posKey(p);
   }
   const serialized=JSON.stringify(item);
   if (seen.has(key)) { if (seen.get(key)===serialized) {duplicates++;continue;} throw Error('aynı hesap/referans için çelişkili kayıt: '+key); }
   seen.set(key,serialized); result.push(item);
  } catch (err) { errors.push('Satır '+(i+1)+': '+(err instanceof Error?err.message:String(err))); if(errors.length>=50){errors.push('İlk 50 hata gösterildi.');break;} }
 }
 if(kind==='mizan'&&!result.length)errors.push('Mizan hesabı bulunamadı.');
 return {rows: (errors.length?[]:result) as DataRows[K],duplicates,errors};
}
// RFC 4180-style quoted fields, Turkish semicolon/tab exports and comma CSV.
export function csvRows(text: string, separator?: string): Cell[][] {
 const clean=text.replace(/^\uFEFF/,''); const sample=clean.split(/\r?\n/).slice(0,30);
 const count=(line:string,delimiter:string)=>{let q=false,n=0;for(let i=0;i<line.length;i++){if(line[i]==='"'){if(q&&line[i+1]==='"')i++;else q=!q;}else if(!q&&line[i]===delimiter)n++;}return n;};
 const sep=separator??['\t',';',','].sort((a,b)=>Math.max(...sample.map(l=>count(l,b)))-Math.max(...sample.map(l=>count(l,a))))[0];
 let quoted=false, cell='', row:string[]=[], data:string[][]=[];
 for(let i=0;i<clean.length;i++){
  const c=clean[i];
  if(c==='"'){if(quoted&&clean[i+1]==='"'){cell+='"';i++;}else if(quoted||!cell){quoted=!quoted;}else throw Error('CSV tırnak biçimi geçersiz');}
  else if(!quoted&&c===sep){row.push(cell);cell='';}
  else if(!quoted&&(c==='\r'||c==='\n')){if(c==='\r'&&clean[i+1]==='\n')i++;row.push(cell);data.push(row);row=[];cell='';}
  else cell+=c;
 }
 if(quoted)throw Error('CSV tırnak işareti kapatılmamış');
 if(cell||row.length){row.push(cell);data.push(row);}
 return data;
}
