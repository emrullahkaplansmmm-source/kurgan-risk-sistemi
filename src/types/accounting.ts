export type Money = number; // integer kuruş
export type Kind = 'unknown' | 'sale' | 'pos' | 'transfer' | 'partner' | 'prior' | 'other';
export const kinds: Record<Kind, string> = {
  unknown: 'Belirsiz', sale: 'Bu dönem satış / iade', pos: 'POS ödemesi / iadesi',
  transfer: 'Virman', partner: 'Ortak finansmanı', prior: 'Önceki dönem tahsilatı', other: 'Satış dışı'
};
export type MizanRow = { code: string; name: string; debit: Money; credit: Money; debitBalance: Money; creditBalance: Money };
export type BankRow = { date: string; account: string; ref: string; matchRef: string; description: string; amount: Money; kind: Kind;
  evidence: string; confirmed: boolean; partner: string; ledgerRef: string; agreement: string; source: string };
export type PosRow = { date: string; settlement: string; account: string; ref: string; gross: Money; fee: Money; net: Money };
export type DataKind = 'mizan' | 'bank' | 'pos';
export type DataRows = { mizan: MizanRow[]; bank: BankRow[]; pos: PosRow[] };
export type DocumentCheck = { amount: Money | null; ref: string; confirmed: boolean };
export type Comparison = {
  cashGross: Money | null; vat: Money | null; unpaidNet: Money | null;
  references: string; confirmed: boolean;
};
export type Period = { id: string; taxpayer: string; start: string; end: string;
  data: DataRows; files: Record<DataKind, string>; complete: Record<DataKind, boolean>;
  comparison: Comparison; declaredSales: DocumentCheck; cashCount: DocumentCheck; stockCount: DocumentCheck;
  openingStock: DocumentCheck; partnerBalance: DocumentCheck; receivableReview: string;
  bankBalance: DocumentCheck; customerReview: string; capitalReview: string
};
export type RiskKey = 'turnover' | 'cash' | 'stock' | 'receivable' | 'partner' | 'documents';
export type Weights = Record<RiskKey, number>;
export const defaultWeights: Weights = { turnover: 30, cash: 15, stock: 15, receivable: 15, partner: 15, documents: 10 };
export const riskNames: Record<RiskKey, string> = { turnover: 'Ciro ve tahsilat', cash: '100 · Kasa', stock: '150–159 · Stok', receivable: '131 · Ortaklardan alacaklar', partner: '331 · Ortaklara borçlar', documents: 'Belge ve kayıt uyumu' };
export const blankCheck = (): DocumentCheck => ({ amount: null, ref: '', confirmed: false });
export function newPeriod(taxpayer: string, start: string, end: string): Period {
  return { id: crypto.randomUUID(), taxpayer, start, end, data: { mizan: [], bank: [], pos: [] }, files: { mizan: '', bank: '', pos: '' },
    complete: { mizan: false, bank: false, pos: false }, comparison: { cashGross: null, vat: null, unpaidNet: null, references: '', confirmed: false },
    declaredSales: blankCheck(), cashCount: blankCheck(), stockCount: blankCheck(), openingStock: blankCheck(), partnerBalance: blankCheck(), receivableReview: '',
    bankBalance: blankCheck(), customerReview: '', capitalReview: '' };
}
export const bankKey = (row: BankRow) => JSON.stringify([row.account.trim().toLocaleUpperCase('tr-TR'), row.ref.trim().toLocaleUpperCase('tr-TR')]);
export const posKey = (row: PosRow) => JSON.stringify([row.account.trim().toLocaleUpperCase('tr-TR'), row.ref.trim().toLocaleUpperCase('tr-TR')]);
export const inPeriod = (date: string, period: Pick<Period, 'start' | 'end'>) => date >= period.start && date <= period.end;
export const currency = (value: Money | null) => value === null ? '—' : (value / 100).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });
