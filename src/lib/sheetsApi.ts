import {
  AttendanceMatrix,
  DateColumn,
  MemberRow,
  PendingEdit,
  SpreadsheetMeta,
  compareDateColumnsChrono,
  compareNamesAlpha,
} from '../types/attendance';

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

/** Convert 0-based column index to A1 notation column letters (0 -> A, 25 -> Z, 26 -> AA). */
export function colIndexToLetter(index: number): string {
  let result = '';
  let n = index;
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

/** Escape a sheet tab name for use in A1 notation ranges. */
export function escapeSheetTitle(title: string): string {
  const escaped = title.replace(/'/g, "''");
  return `'${escaped}'`;
}

/** Extract Spreadsheet ID from a full Google Sheets URL or a raw ID string. */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

/** Format a JavaScript Date into the uppercase style requested, e.g. "DECEMBER 24, 2026". */
export function formatDateHeader(dateInput: Date | string): string {
  let d: Date;
  if (typeof dateInput === 'string') {
    const parts = dateInput.split('-');
    if (parts.length === 3) {
      d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    } else {
      d = new Date(dateInput);
    }
  } else {
    d = dateInput;
  }
  if (Number.isNaN(d.getTime())) return String(dateInput).trim().toUpperCase();
  const formatted = d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return formatted.toUpperCase();
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Google Sheets request failed (${res.status}).`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Fallback to HTTP status message
    }
    throw new SheetsApiError(message, res.status);
  }

  return res.json() as Promise<T>;
}

interface RawSpreadsheetMetaResponse {
  spreadsheetId: string;
  properties: { title: string };
  spreadsheetUrl: string;
  sheets: Array<{
    properties: {
      sheetId: number;
      title: string;
      gridProperties: {
        rowCount: number;
        columnCount: number;
      };
    };
  }>;
}

export async function fetchSpreadsheetMeta(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  const fields = 'spreadsheetId,properties.title,spreadsheetUrl,sheets.properties(sheetId,title,gridProperties)';
  const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent(fields)}`;
  const data = await sheetsFetch<RawSpreadsheetMetaResponse>(url, accessToken);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties.title,
    spreadsheetUrl: data.spreadsheetUrl,
    tabs: (data.sheets ?? []).map((s) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      rowCount: s.properties.gridProperties.rowCount,
      columnCount: s.properties.gridProperties.columnCount,
    })),
  };
}

interface RawValuesResponse {
  values?: string[][];
}

export async function readAttendanceSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<AttendanceMatrix> {
  const meta = await fetchSpreadsheetMeta(accessToken, spreadsheetId);
  const tab = meta.tabs.find((t) => t.title === sheetTitle) ?? meta.tabs[0];
  if (!tab) {
    throw new SheetsApiError('Walang nakitang sheet tab sa Google Sheet na ito.', 404);
  }

  const range = `${escapeSheetTitle(tab.title)}`;
  const valuesUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
    range
  )}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

  const valuesResp = await sheetsFetch<RawValuesResponse>(valuesUrl, accessToken);
  const rows = valuesResp.values ?? [];

  if (rows.length === 0 || (rows.length === 1 && rows[0].every((c) => !String(c).trim()))) {
    return {
      spreadsheetId: meta.spreadsheetId,
      spreadsheetTitle: meta.title,
      spreadsheetUrl: meta.spreadsheetUrl,
      sheetId: tab.sheetId,
      sheetTitle: tab.title,
      nameHeader: 'NAME',
      dates: [],
      members: [],
      totalRows: tab.rowCount,
      totalCols: tab.columnCount,
      needsInitialization: true,
    };
  }

  const row0 = rows[0] ?? [];
  const row1 = rows[1] ?? [];
  const nameHeader = String(row0[0] ?? 'NAME').trim() || 'NAME';

  // Detect maximum populated column across the top two rows or data rows
  let maxCols = Math.max(row0.length, row1.length);
  for (let r = 2; r < rows.length; r++) {
    if (rows[r].length > maxCols) maxCols = rows[r].length;
  }

  // Build DateColumn pairs starting from column index 1 (B)
  // Step by 2 because each date has GATHERING (col) and VIA (col + 1)
  const dates: DateColumn[] = [];
  for (let col = 1; col < maxCols; col += 2) {
    const rawDate = String(row0[col] ?? '').trim();
    const rawGathering = String(row1[col] ?? '').trim();
    const rawVia = String(row1[col + 1] ?? '').trim();

    // Only treat as a date column if header has content OR any member row has data in these cols
    let hasData = Boolean(rawDate || rawGathering || rawVia);
    if (!hasData) {
      for (let r = 2; r < rows.length; r++) {
        if (String(rows[r][col] ?? '').trim() || String(rows[r][col + 1] ?? '').trim()) {
          hasData = true;
          break;
        }
      }
    }

    if (hasData) {
      dates.push({
        colIndex: col,
        label: rawDate || `DATE ${dates.length + 1}`,
        gatheringHeader: rawGathering || 'GATHERING',
        viaHeader: rawVia || 'VIA',
      });
    }
  }

  const members: MemberRow[] = [];
  for (let r = 2; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const name = String(row[0] ?? '').trim();
    const entries: MemberRow['entries'] = {};
    let rowHasAnyEntry = false;
    for (const d of dates) {
      const gathering = String(row[d.colIndex] ?? '').trim();
      const via = String(row[d.colIndex + 1] ?? '').trim();
      if (gathering || via) rowHasAnyEntry = true;
      entries[String(d.colIndex)] = { gathering, via };
    }
    if (name || rowHasAnyEntry) {
      members.push({
        rowIndex: r,
        name: name || '(Unnamed)',
        entries,
      });
    }
  }

  const looksLikeAttendance =
    nameHeader.toUpperCase() === 'NAME' ||
    row1.some((cell) => {
      const u = String(cell ?? '').toUpperCase();
      return u.includes('GATHERING') || u.includes('VIA');
    }) ||
    dates.length > 0;

  return {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetTitle: meta.title,
    spreadsheetUrl: meta.spreadsheetUrl,
    sheetId: tab.sheetId,
    sheetTitle: tab.title,
    nameHeader,
    dates,
    members,
    totalRows: tab.rowCount,
    totalCols: tab.columnCount,
    needsInitialization: !looksLikeAttendance,
  };
}

function buildHeaderStyleRequests(
  sheetId: number,
  dateCount: number,
  startDateCol = 1
): object[] {
  const requests: object[] = [];
  const totalCols = startDateCol + dateCount * 2;

  // Merge A1:A2 for fixed NAME header
  if (startDateCol === 1) {
    requests.push({
      mergeCells: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 2,
          startColumnIndex: 0,
          endColumnIndex: 1,
        },
        mergeType: 'MERGE_ALL',
      },
    });
    // Style A1:A2
    requests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 2,
          startColumnIndex: 0,
          endColumnIndex: 1,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.043, green: 0.145, blue: 0.271 }, // MCGI Deep Navy #0B2545
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            textFormat: {
              foregroundColor: { red: 0.96, green: 0.87, blue: 0.56 }, // Warm Gold text on Navy
              bold: true,
              fontSize: 10,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,textFormat)',
      },
    });
    // Column A width (NAME)
    requests.push({
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: 1,
        },
        properties: { pixelSize: 220 },
        fields: 'pixelSize',
      },
    });
    // Freeze first 2 rows and column A
    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: {
            frozenRowCount: 2,
            frozenColumnCount: 1,
          },
        },
        fields: 'gridProperties.frozenRowCount,gridProperties.frozenColumnCount',
      },
    });
  }

  for (let i = 0; i < dateCount; i++) {
    const colStart = startDateCol + i * 2;
    const colEnd = colStart + 2;

    // Merge date header row 1 across GATHERING + VIA
    requests.push({
      mergeCells: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: colStart,
          endColumnIndex: colEnd,
        },
        mergeType: 'MERGE_ALL',
      },
    });

    // Style Row 1 Date Header (MCGI Royal Blue #133A6E)
    requests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: colStart,
          endColumnIndex: colEnd,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.075, green: 0.227, blue: 0.431 }, // #133A6E
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
              fontSize: 10,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,textFormat)',
      },
    });

    // Style Row 2 Sub-headers (GATHERING | VIA) with subtle gold-tinted cream header
    requests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 1,
          endRowIndex: 2,
          startColumnIndex: colStart,
          endColumnIndex: colEnd,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.984, green: 0.957, blue: 0.875 }, // #FBF4DF
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            textFormat: {
              foregroundColor: { red: 0.043, green: 0.145, blue: 0.271 }, // #0B2545
              bold: true,
              fontSize: 9,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,textFormat)',
      },
    });

    // Column widths for GATHERING and VIA
    requests.push({
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: colStart,
          endIndex: colEnd,
        },
        properties: { pixelSize: 112 },
        fields: 'pixelSize',
      },
    });
  }

  // Add subtle borders around header cells
  if (totalCols > startDateCol) {
    requests.push({
      updateBorders: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 2,
          startColumnIndex: startDateCol === 1 ? 0 : startDateCol,
          endColumnIndex: totalCols,
        },
        top: { style: 'SOLID', color: { red: 0.788, green: 0.592, blue: 0.11 } }, // #C9971C
        bottom: { style: 'SOLID_MEDIUM', color: { red: 0.788, green: 0.592, blue: 0.11 } }, // #C9971C
        left: { style: 'SOLID', color: { red: 0.796, green: 0.835, blue: 0.882 } },
        right: { style: 'SOLID', color: { red: 0.796, green: 0.835, blue: 0.882 } },
        innerHorizontal: { style: 'SOLID', color: { red: 0.796, green: 0.835, blue: 0.882 } },
        innerVertical: { style: 'SOLID', color: { red: 0.796, green: 0.835, blue: 0.882 } },
      },
    });
  }

  return requests;
}

export interface CreateAttendanceSheetOptions {
  title: string;
  tabTitle: string;
  initialDateLabel?: string;
  initialNames?: string[];
}

export async function createAttendanceSpreadsheet(
  accessToken: string,
  options: CreateAttendanceSheetOptions
): Promise<{ spreadsheetId: string; sheetTitle: string; spreadsheetUrl: string }> {
  const cleanTitle = options.title.trim() || 'Attendance Monitoring';
  const cleanTab = options.tabTitle.trim() || 'Attendance';
  const dateLabel = (options.initialDateLabel ?? '').trim().toUpperCase();
  const names = (options.initialNames ?? [])
    .map((n) => n.trim().toUpperCase())
    .filter(Boolean)
    .sort(compareNamesAlpha);

  const createResp = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(SHEETS_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: cleanTitle },
      sheets: [
        {
          properties: {
            title: cleanTab,
            gridProperties: {
              rowCount: Math.max(100, names.length + 30),
              columnCount: 52,
            },
          },
        },
      ],
    }),
  });

  const sheetId = createResp.sheets[0].properties.sheetId;
  const row0 = dateLabel ? ['NAME', dateLabel, ''] : ['NAME'];
  const row1 = dateLabel ? ['', 'GATHERING', 'VIA'] : [''];
  const dataRows = names.map((n) => (dateLabel ? [n, '', ''] : [n]));

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(createResp.spreadsheetId)}/values/${encodeURIComponent(
      `${escapeSheetTitle(cleanTab)}!A1`
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [row0, row1, ...dataRows] }),
    }
  );

  const styleRequests = buildHeaderStyleRequests(sheetId, dateLabel ? 1 : 0, 1);
  if (styleRequests.length > 0) {
    await sheetsFetch(
      `${SHEETS_BASE}/${encodeURIComponent(createResp.spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests: styleRequests }),
      }
    );
  }

  return {
    spreadsheetId: createResp.spreadsheetId,
    sheetTitle: cleanTab,
    spreadsheetUrl: createResp.spreadsheetUrl,
  };
}

export async function initializeSheetHeaders(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  sheetTitle: string,
  initialDateLabel: string,
  initialNames: string[]
): Promise<void> {
  const dateLabel = initialDateLabel.trim().toUpperCase();
  const names = initialNames
    .map((n) => n.trim().toUpperCase())
    .filter(Boolean)
    .sort(compareNamesAlpha);
  const row0 = dateLabel ? ['NAME', dateLabel, ''] : ['NAME'];
  const row1 = dateLabel ? ['', 'GATHERING', 'VIA'] : [''];
  const dataRows = names.map((n) => (dateLabel ? [n, '', ''] : [n]));

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      `${escapeSheetTitle(sheetTitle)}!A1`
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [row0, row1, ...dataRows] }),
    }
  );

  const styleRequests = buildHeaderStyleRequests(sheetId, dateLabel ? 1 : 0, 1);
  await sheetsFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ requests: styleRequests }),
  });
}

export async function applyBatchCellUpdates(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  edits: PendingEdit[]
): Promise<void> {
  if (edits.length === 0) return;
  const escaped = escapeSheetTitle(sheetTitle);
  const data = edits.map((edit) => {
    const colLetter = colIndexToLetter(edit.colIndex);
    const rowNumber = edit.rowIndex + 1;
    return {
      range: `${escaped}!${colLetter}${rowNumber}`,
      values: [[edit.newValue]],
    };
  });

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data,
      }),
    }
  );
}

export async function appendDateColumn(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  sheetTitle: string,
  nextColIndex: number,
  currentColCount: number,
  dateLabel: string
): Promise<void> {
  const cleanLabel = dateLabel.trim().toUpperCase();
  const neededCols = nextColIndex + 2;

  // Ensure spreadsheet grid has enough columns before writing
  if (neededCols > currentColCount) {
    await sheetsFetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              appendDimension: {
                sheetId,
                dimension: 'COLUMNS',
                length: Math.max(10, neededCols - currentColCount),
              },
            },
          ],
        }),
      }
    );
  }

  const colA = colIndexToLetter(nextColIndex);
  const colB = colIndexToLetter(nextColIndex + 1);
  const range = `${escapeSheetTitle(sheetTitle)}!${colA}1:${colB}2`;

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      range
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [cleanLabel, ''],
          ['GATHERING', 'VIA'],
        ],
      }),
    }
  );

  const styleRequests = buildHeaderStyleRequests(sheetId, 1, nextColIndex);
  await sheetsFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ requests: styleRequests }),
  });
}

export async function renameDateHeader(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  colIndex: number,
  newLabel: string
): Promise<void> {
  const colLetter = colIndexToLetter(colIndex);
  const range = `${escapeSheetTitle(sheetTitle)}!${colLetter}1`;
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      range
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [[newLabel.trim().toUpperCase()]] }),
    }
  );
}

export async function deleteDateColumn(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  colIndex: number
): Promise<void> {
  await sheetsFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'COLUMNS',
              startIndex: colIndex,
              endIndex: colIndex + 2,
            },
          },
        },
      ],
    }),
  });
}

export async function sortSheetMembersAlpha(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  endRowIndex: number,
  endColumnIndex: number
): Promise<void> {
  // Need at least 2 member rows (row indices 2 and 3) to sort
  if (endRowIndex <= 3) return;
  await sheetsFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          sortRange: {
            range: {
              sheetId,
              startRowIndex: 2,
              endRowIndex,
              startColumnIndex: 0,
              endColumnIndex: Math.max(1, endColumnIndex),
            },
            sortSpecs: [
              {
                dimensionIndex: 0,
                sortOrder: 'ASCENDING',
              },
            ],
          },
        },
      ],
    }),
  });
}

export async function appendMemberRows(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  sheetTitle: string,
  startRowIndex: number,
  currentRowCount: number,
  names: string[],
  currentColCount = 52
): Promise<void> {
  const cleanNames = names.map((n) => n.trim().toUpperCase()).filter(Boolean);
  if (cleanNames.length === 0) return;

  const neededRows = startRowIndex + cleanNames.length;
  if (neededRows > currentRowCount) {
    await sheetsFetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              appendDimension: {
                sheetId,
                dimension: 'ROWS',
                length: Math.max(20, neededRows - currentRowCount),
              },
            },
          ],
        }),
      }
    );
  }

  const startRowNum = startRowIndex + 1;
  const endRowNum = startRowIndex + cleanNames.length;
  const range = `${escapeSheetTitle(sheetTitle)}!A${startRowNum}:A${endRowNum}`;

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      range
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: cleanNames.map((n) => [n]),
      }),
    }
  );

  // Auto-sort member rows (row 3 onward, all columns) alphabetically in Google Sheets
  await sortSheetMembersAlpha(accessToken, spreadsheetId, sheetId, neededRows, currentColCount);
}

export async function deleteMemberRow(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowIndex: number
): Promise<void> {
  await sheetsFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowIndex,
              endIndex: rowIndex + 1,
            },
          },
        },
      ],
    }),
  });
}

function csvEscapeCell(value: string): string {
  const s = value ?? '';
  // Neutralize formula injection if opened in spreadsheet tools
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportMatrixToCsv(matrix: AttendanceMatrix): void {
  const orderedDates = [...matrix.dates].sort(compareDateColumnsChrono);
  const header1 = [matrix.nameHeader];
  const header2 = [''];
  for (const d of orderedDates) {
    header1.push(d.label, '');
    header2.push(d.gatheringHeader, d.viaHeader);
  }

  const lines: string[] = [
    header1.map(csvEscapeCell).join(','),
    header2.map(csvEscapeCell).join(','),
  ];

  const sortedMembers = [...matrix.members].sort((a, b) => compareNamesAlpha(a.name, b.name));
  for (const m of sortedMembers) {
    const row = [m.name];
    for (const d of orderedDates) {
      const entry = m.entries[String(d.colIndex)] ?? { gathering: '', via: '' };
      row.push(entry.gathering, entry.via);
    }
    lines.push(row.map(csvEscapeCell).join(','));
  }

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = matrix.spreadsheetTitle.replace(/[^a-zA-Z0-9-_]+/g, '_').toLowerCase();
  link.href = url;
  link.download = `${safeName || 'attendance'}_${matrix.sheetTitle.replace(/[^a-zA-Z0-9-_]+/g, '_').toLowerCase()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface BatchEncodeParams {
  accessToken: string;
  spreadsheetId: string;
  sheetId: number;
  sheetTitle: string;
  currentColCount: number;
  targetColIndex: number;
  shouldCreateDateColumn: boolean;
  dateLabel: string;
  gathering: string;
  via: string;
  rowIndices: number[];
}

export async function encodeBatchAttendance(params: BatchEncodeParams): Promise<void> {
  const {
    accessToken,
    spreadsheetId,
    sheetId,
    sheetTitle,
    currentColCount,
    targetColIndex,
    shouldCreateDateColumn,
    dateLabel,
    gathering,
    via,
    rowIndices,
  } = params;

  if (shouldCreateDateColumn) {
    await appendDateColumn(
      accessToken,
      spreadsheetId,
      sheetId,
      sheetTitle,
      targetColIndex,
      currentColCount,
      dateLabel
    );
  }

  if (rowIndices.length === 0) return;

  const escaped = escapeSheetTitle(sheetTitle);
  const colG = colIndexToLetter(targetColIndex);
  const colV = colIndexToLetter(targetColIndex + 1);
  const cleanG = gathering.trim().toUpperCase();
  const cleanV = via.trim().toUpperCase();

  const data = rowIndices.map((rowIndex) => {
    const rowNum = rowIndex + 1;
    return {
      range: `${escaped}!${colG}${rowNum}:${colV}${rowNum}`,
      values: [[cleanG, cleanV]],
    };
  });

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data,
      }),
    }
  );
}

