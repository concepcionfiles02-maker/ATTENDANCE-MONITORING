export interface SheetTabMeta {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  tabs: SheetTabMeta[];
}

export interface DateColumn {
  /** 0-based column index of the GATHERING column (VIA is colIndex + 1) */
  colIndex: number;
  label: string;
  gatheringHeader: string;
  viaHeader: string;
}

export interface MemberRow {
  /** 0-based sheet row index (Row 1 = 0, Row 2 = 1, first member usually = 2) */
  rowIndex: number;
  name: string;
  /** Map from `${colIndex}` -> { gathering, via } */
  entries: Record<string, AttendanceEntry>;
}

export interface AttendanceEntry {
  gathering: string;
  via: string;
}

export interface AttendanceMatrix {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  sheetId: number;
  sheetTitle: string;
  nameHeader: string;
  dates: DateColumn[];
  members: MemberRow[];
  totalRows: number;
  totalCols: number;
  /** True if the tab is completely blank or lacks the expected NAME | DATE header layout */
  needsInitialization: boolean;
}

export type CellField = 'gathering' | 'via' | 'name';

export interface PendingEdit {
  key: string;
  rowIndex: number;
  colIndex: number;
  field: CellField;
  memberName: string;
  dateLabel: string;
  oldValue: string;
  newValue: string;
}

export interface ActiveConnection {
  spreadsheetId: string;
  sheetTitle: string;
}

export const DEFAULT_GATHERING_PRESETS = [
  'PM',
  'WS',
  'COMBINE PM/WS',
  'TG',
  'SPBB DAY 1',
  'SPBB DAY 2',
  'SPBB DAY 3',
  'SPECIAL SPBB',
  "LORD'S SUPPER",
];

export const DEFAULT_VIA_PRESETS = [
  'LOKAL',
  'APALIT',
  'ZOOM',
  'FILES',
  'VIEWING',
  'OTHER LOKAL',
];

export function normalizeTextKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function compareNamesAlpha(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
}

const MONTH_INDEX_MAP: Record<string, number> = {
  JAN: 0,
  JANUARY: 0,
  FEB: 1,
  FEBRUARY: 1,
  MAR: 2,
  MARCH: 2,
  APR: 3,
  APRIL: 3,
  MAY: 4,
  JUN: 5,
  JUNE: 5,
  JUL: 6,
  JULY: 6,
  AUG: 7,
  AUGUST: 7,
  SEP: 8,
  SEPT: 8,
  SEPTEMBER: 8,
  OCT: 9,
  OCTOBER: 9,
  NOV: 10,
  NOVEMBER: 10,
  DEC: 11,
  DECEMBER: 11,
};

/** Parse date header labels like "DECEMBER 24, 2026", "DEC 24 2026", "2026-12-24", or "12/24/2026". */
export function parseDateLabelTimestamp(label: string): number | null {
  const clean = label.trim().toUpperCase().replace(/,(\S)/g, ', $1').replace(/\s+/g, ' ');
  if (!clean) return null;

  // ISO: YYYY-MM-DD
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const ts = Date.UTC(year, month, day);
    return Number.isNaN(ts) ? null : ts;
  }

  // Month name: "DECEMBER 24, 2026" or "DEC 24 2026"
  const textMatch = clean.match(/^([A-Z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))$/);
  if (textMatch) {
    const monthIdx = MONTH_INDEX_MAP[textMatch[1]];
    if (monthIdx !== undefined) {
      const day = Number(textMatch[2]);
      const year = Number(textMatch[3]);
      return Date.UTC(year, monthIdx, day);
    }
  }

  // Slash format: MM/DD/YYYY
  const slashMatch = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slashMatch) {
    const month = Number(slashMatch[1]) - 1;
    const day = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += 2000;
    return Date.UTC(year, month, day);
  }

  const parsed = Date.parse(clean);
  return Number.isNaN(parsed) ? null : parsed;
}

/** Sort date columns oldest -> newest (left -> right); tie-break by colIndex for same-date gatherings (e.g. WS then TG). */
export function compareDateColumnsChrono(a: DateColumn, b: DateColumn): number {
  const ta = parseDateLabelTimestamp(a.label);
  const tb = parseDateLabelTimestamp(b.label);
  if (ta !== null && tb !== null && ta !== tb) {
    return ta - tb;
  }
  if (ta !== null && tb === null) return -1;
  if (ta === null && tb !== null) return 1;
  return a.colIndex - b.colIndex;
}

export function getViaStyleClass(value: string): string {
  const upper = value.trim().toUpperCase();
  if (!upper) return 'text-slate-400';
  if (upper === 'LOKAL' || upper.includes('LOCAL')) {
    return 'bg-[#EBF1FA] font-semibold text-[#0B2545]';
  }
  if (upper.includes('APALIT')) {
    return 'bg-[#FBF4DF] font-semibold text-[#7A5804]';
  }
  if (upper.includes('ZOOM')) {
    return 'bg-sky-50 font-semibold text-sky-800';
  }
  if (upper.includes('FILES')) {
    return 'bg-indigo-50 font-semibold text-indigo-800';
  }
  if (upper.includes('VIEWING')) {
    return 'bg-teal-50 font-semibold text-teal-800';
  }
  if (upper.includes('OTHER')) {
    return 'bg-slate-100 font-semibold text-slate-800';
  }
  if (upper.includes('ABSENT')) {
    return 'bg-rose-50 font-semibold text-rose-800';
  }
  return 'font-medium text-[#0B2545]';
}
