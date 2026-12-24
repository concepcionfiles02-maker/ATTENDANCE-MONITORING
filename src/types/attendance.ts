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
