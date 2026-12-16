import type { MizanRow } from '../types/accounting.ts';
const ancestor = (parent:string,child:string) => child!==parent && (child.startsWith(parent+'.') || (!parent.includes('.') && child.startsWith(parent) && parent.length===3));
export const balance = (row:MizanRow) => row.debitBalance-row.creditBalance;
export const movement = (row:MizanRow) => row.debit-row.credit;
// If both aggregate and detailed accounts occur, use the top-level total once.
// The most specific rows are separately available for abnormal-balance review.
export function roots(rows:MizanRow[]):MizanRow[]{const codes=new Set(rows.map(r=>r.code));return rows.filter(r=>{
 const segments=r.code.split('.');for(let n=1;n<segments.length;n++)if(codes.has(segments.slice(0,n).join('.')))return false;
 return r.code.length<=3||!codes.has(r.code.slice(0,3));
});}
export const sumGroup = (rows:MizanRow[], group:string[], metric:(r:MizanRow)=>number=balance) => roots(rows.filter(r=>group.includes(r.code.slice(0,3)))).reduce((s,r)=>s+metric(r),0);
export const netSales = (rows:MizanRow[]) => -sumGroup(rows,['600','601','602','610','611','612'],movement);
export const stockCodes=['150','151','152','153','157'];
export const stockAmount = (rows:MizanRow[]) => sumGroup(rows,stockCodes);
export function abnormal(rows:MizanRow[], codes:string[], direction:1|-1=1): MizanRow[] {
 const relevant=rows.filter(r=>codes.includes(r.code.slice(0,3)));
 return relevant.filter(r=>direction*balance(r)<0);
}
export function hierarchyWarnings(rows:MizanRow[]): string[] {
 const byCode=new Map(rows.map(r=>[r.code,r])); const direct=new Map<string,MizanRow[]>();
 for(const row of rows){const parts=row.code.split('.');const candidates=parts.slice(0,-1).map((_,i)=>parts.slice(0,i+1).join('.')).reverse();if(row.code.length>3)candidates.push(row.code.slice(0,3));const p=candidates.find(c=>byCode.has(c)&&ancestor(c,row.code));if(p)direct.set(p,[...(direct.get(p)??[]),row]);}
 return [...direct].flatMap(([code,children])=>{const p=byCode.get(code)!;return ['debit','credit','debitBalance','creditBalance'].some(k=>{const key=k as 'debit'|'credit'|'debitBalance'|'creditBalance';return children.reduce((s,r)=>s+r[key],0)!==p[key];})?[code+' üst hesap ve alt hesap toplamları farklı; üst hesap esas alındı, muavinle kontrol edin.']:[];});
}
