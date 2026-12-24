import React, { useState, useRef, useEffect } from 'react';
import { CalendarPlus, Edit3, Trash2, UserPlus } from 'lucide-react';
import {
  AttendanceMatrix,
  CellField,
  DEFAULT_GATHERING_PRESETS,
  DEFAULT_VIA_PRESETS,
  DateColumn,
  MemberRow,
  PendingEdit,
  getViaStyleClass,
} from '../types/attendance';

interface AttendanceGridProps {
  matrix: AttendanceMatrix;
  filteredMembers: MemberRow[];
  visibleDates: DateColumn[];
  pendingEdits: Record<string, PendingEdit>;
  onStageEdit: (edit: {
    rowIndex: number;
    colIndex: number;
    field: CellField;
    memberName: string;
    dateLabel: string;
    oldValue: string;
    newValue: string;
  }) => void;
  onRequestAddDate: () => void;
  onRequestAddMember: () => void;
  onRequestRenameDate: (dateCol: DateColumn) => void;
  onRequestDeleteDate: (dateCol: DateColumn) => void;
  onRequestDeleteMember: (member: MemberRow) => void;
  onRequestInitialize: () => void;
}

interface ActiveCell {
  rowIndex: number;
  colIndex: number;
  field: CellField;
  memberName: string;
  dateLabel: string;
  originalValue: string;
}

export const AttendanceGrid: React.FC<AttendanceGridProps> = ({
  matrix,
  filteredMembers,
  visibleDates,
  pendingEdits,
  onStageEdit,
  onRequestAddDate,
  onRequestAddMember,
  onRequestRenameDate,
  onRequestDeleteDate,
  onRequestDeleteMember,
  onRequestInitialize,
}) => {
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeCell && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [activeCell]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setActiveCell(null);
      }
    };
    if (activeCell) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [activeCell]);

  const getCellDisplayValue = (
    rowIndex: number,
    colIndex: number,
    originalValue: string
  ): { value: string; isPending: boolean } => {
    const key = `${rowIndex}:${colIndex}`;
    const pending = pendingEdits[key];
    if (pending) {
      return { value: pending.newValue, isPending: true };
    }
    return { value: originalValue, isPending: false };
  };

  const openEditor = (cell: ActiveCell, currentValue: string) => {
    setActiveCell(cell);
    setDraftValue(currentValue);
  };

  const commitValue = (val: string) => {
    if (!activeCell) return;
    const cleaned = val.trim().toUpperCase();
    onStageEdit({
      rowIndex: activeCell.rowIndex,
      colIndex: activeCell.colIndex,
      field: activeCell.field,
      memberName: activeCell.memberName,
      dateLabel: activeCell.dateLabel,
      oldValue: activeCell.originalValue,
      newValue: cleaned,
    });
    setActiveCell(null);
  };

  if (matrix.needsInitialization) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <h3 className="text-lg font-semibold text-[#0B2545]">
          This tab is not formatted for Attendance yet
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          I-setup ang <span className="font-mono font-semibold text-[#0B2545]">{matrix.sheetTitle}</span>{' '}
          para magkaroon ng frozen <span className="font-mono font-semibold">NAME</span> column at
          continuous <span className="font-mono font-semibold">DATE</span> columns na may{' '}
          <span className="font-mono font-semibold">GATHERING</span> at{' '}
          <span className="font-mono font-semibold">VIA</span>.
        </p>
        <button
          type="button"
          onClick={onRequestInitialize}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#0B2545] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A6E]"
        >
          <CalendarPlus className="h-4 w-4 text-[#E6BA48]" />
          Initialize Attendance Headers
        </button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="matrix-scroll max-h-[calc(100dvh-290px)] overflow-auto sm:max-h-[calc(100vh-260px)]">
        <table className="w-max min-w-full border-collapse text-left">
          <thead className="sticky top-0 z-20">
            {/* Row 1: Fixed NAME (rowSpan 2) + Continuous DATE headers (colSpan 2) */}
            <tr>
              <th
                rowSpan={2}
                className="sticky left-0 z-30 min-w-[140px] max-w-[165px] border-b-2 border-r-2 border-[#C9971C] bg-[#0B2545] px-2.5 py-2.5 text-left text-xs font-semibold tracking-wider text-[#F5D67B] sm:min-w-[240px] sm:max-w-[280px] sm:px-4 sm:py-3"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span>{matrix.nameHeader}</span>
                  <span className="hidden font-mono text-[10px] font-normal text-slate-300 sm:inline">
                    FIXED
                  </span>
                </div>
              </th>

              {visibleDates.map((dateCol) => (
                <th
                  key={dateCol.colIndex}
                  colSpan={2}
                  className="group min-w-[210px] border-b border-r border-white/20 bg-[#133A6E] px-2.5 py-2 text-center text-[11px] font-semibold tracking-wide text-white sm:min-w-[260px] sm:px-3 sm:py-2.5 sm:text-xs"
                >
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    <span className="mx-auto truncate font-mono">{dateCol.label}</span>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-90 transition-opacity sm:opacity-60 sm:group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => onRequestRenameDate(dateCol)}
                        title={`Rename ${dateCol.label}`}
                        className="rounded p-1.5 text-[#F5D67B] hover:bg-white/15 hover:text-white sm:p-1"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteDate(dateCol)}
                        title={`Delete ${dateCol.label}`}
                        className="rounded p-1.5 text-slate-200 hover:bg-rose-600 hover:text-white sm:p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </th>
              ))}

              {/* Trailing quick-add column */}
              <th
                rowSpan={2}
                className="min-w-[120px] border-b-2 border-[#C9971C] bg-slate-50 px-2.5 py-2 text-center align-middle sm:min-w-[140px] sm:px-3"
              >
                <button
                  type="button"
                  onClick={onRequestAddDate}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-dashed border-[#133A6E]/40 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B2545] transition-colors hover:border-[#0B2545] hover:bg-[#EBF1FA] sm:px-3"
                >
                  <CalendarPlus className="h-3.5 w-3.5 text-[#C9971C]" />
                  Add Date
                </button>
              </th>
            </tr>

            {/* Row 2: GATHERING | VIA sub-headers */}
            <tr>
              {visibleDates.map((dateCol) => (
                <React.Fragment key={`sub-${dateCol.colIndex}`}>
                  <th className="min-w-[105px] border-b-2 border-r border-[#C9971C]/60 bg-[#FBF4DF] px-2 py-2 text-center text-[10px] font-bold tracking-wider text-[#0B2545] sm:min-w-[130px] sm:px-3 sm:text-[11px]">
                    {dateCol.gatheringHeader}
                  </th>
                  <th className="min-w-[105px] border-b-2 border-r border-slate-300 bg-[#FBF4DF] px-2 py-2 text-center text-[10px] font-bold tracking-wider text-[#0B2545] sm:min-w-[130px] sm:px-3 sm:text-[11px]">
                    {dateCol.viaHeader}
                  </th>
                </React.Fragment>
              ))}
            </tr>
          </thead>

          <tbody>
            {filteredMembers.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleDates.length * 2 + 2}
                  className="px-6 py-14 text-center text-sm text-slate-500"
                >
                  {matrix.members.length === 0 ? (
                    <div className="flex flex-col items-center gap-3">
                      <p>Wala pang pangalan sa sheet na ito.</p>
                      <button
                        type="button"
                        onClick={onRequestAddMember}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] px-4 py-2 text-xs font-semibold text-white hover:bg-[#133A6E]"
                      >
                        <UserPlus className="h-3.5 w-3.5 text-[#E6BA48]" />
                        Add First Name
                      </button>
                    </div>
                  ) : (
                    'Walang tugmang pangalan sa search filter mo.'
                  )}
                </td>
              </tr>
            ) : (
              filteredMembers.map((member) => {
                const nameState = getCellDisplayValue(member.rowIndex, 0, member.name);
                const isEditingName =
                  activeCell?.rowIndex === member.rowIndex && activeCell?.colIndex === 0;

                return (
                  <tr
                    key={`row-${member.rowIndex}`}
                    className="group/row h-10 transition-colors hover:bg-slate-50/80"
                  >
                    {/* Fixed NAME Cell */}
                    <td
                      className={`sticky left-0 z-10 border-b border-r-2 border-slate-200 px-2.5 py-0 text-xs font-medium text-[#0B2545] sm:px-4 sm:text-sm ${
                        nameState.isPending
                          ? 'bg-[#FBF4DF]'
                          : 'bg-white group-hover/row:bg-slate-50'
                      }`}
                    >
                      <div className="relative flex h-10 items-center justify-between gap-1 sm:gap-2">
                        {isEditingName ? (
                          <input
                            ref={inputRef}
                            type="text"
                            value={draftValue}
                            onChange={(e) => setDraftValue(e.target.value)}
                            onBlur={() => commitValue(draftValue)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitValue(draftValue);
                              if (e.key === 'Escape') setActiveCell(null);
                            }}
                            className="w-full rounded border border-[#133A6E] bg-white px-2 py-1 text-sm font-medium uppercase text-[#0B2545] outline-none"
                          />
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openEditor(
                                  {
                                    rowIndex: member.rowIndex,
                                    colIndex: 0,
                                    field: 'name',
                                    memberName: member.name,
                                    dateLabel: 'NAME COLUMN',
                                    originalValue: member.name,
                                  },
                                  nameState.value
                                )
                              }
                              className="flex-1 truncate text-left text-xs font-medium text-[#0B2545] hover:text-[#133A6E] sm:text-sm"
                              title="Click to edit name"
                            >
                              {nameState.value}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDeleteMember(member)}
                              title={`Remove ${member.name}`}
                              className="hidden shrink-0 rounded p-1 text-slate-300 opacity-0 transition-opacity hover:bg-rose-50 hover:text-rose-700 group-hover/row:opacity-100 focus:opacity-100 sm:inline-flex"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>

                    {/* Date Pair Cells: GATHERING | VIA */}
                    {visibleDates.map((dateCol) => {
                      const entry = member.entries[String(dateCol.colIndex)] ?? {
                        gathering: '',
                        via: '',
                      };
                      const gatheringCol = dateCol.colIndex;
                      const viaCol = dateCol.colIndex + 1;

                      const gState = getCellDisplayValue(
                        member.rowIndex,
                        gatheringCol,
                        entry.gathering
                      );
                      const vState = getCellDisplayValue(
                        member.rowIndex,
                        viaCol,
                        entry.via
                      );

                      const isEditingG =
                        activeCell?.rowIndex === member.rowIndex &&
                        activeCell?.colIndex === gatheringCol;
                      const isEditingV =
                        activeCell?.rowIndex === member.rowIndex &&
                        activeCell?.colIndex === viaCol;

                      return (
                        <React.Fragment key={`cell-${member.rowIndex}-${dateCol.colIndex}`}>
                          {/* GATHERING CELL */}
                          <td
                            className={`relative border-b border-r border-slate-200 p-0 text-center ${
                              gState.isPending
                                ? 'bg-[#FBF4DF] ring-1 ring-inset ring-[#C9971C]'
                                : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openEditor(
                                  {
                                    rowIndex: member.rowIndex,
                                    colIndex: gatheringCol,
                                    field: 'gathering',
                                    memberName: member.name,
                                    dateLabel: dateCol.label,
                                    originalValue: entry.gathering,
                                  },
                                  gState.value
                                )
                              }
                              className={`flex h-10 w-full items-center justify-center truncate px-2 font-mono text-[11px] transition-colors hover:bg-[#EBF1FA]/70 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#133A6E] ${
                                gState.value
                                  ? 'font-semibold text-[#0B2545]'
                                  : 'text-slate-300'
                              }`}
                            >
                              {gState.value || '—'}
                            </button>

                            {isEditingG && (
                              <div
                                ref={popoverRef}
                                className="absolute left-0 top-full z-40 mt-1 w-64 rounded-lg border border-slate-200 bg-white p-2.5 text-left shadow-lg"
                              >
                                <input
                                  ref={inputRef}
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) => setDraftValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitValue(draftValue);
                                    if (e.key === 'Escape') setActiveCell(null);
                                  }}
                                  placeholder="Type gathering..."
                                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase outline-none focus:border-[#133A6E]"
                                />
                                <div className="mt-2 grid grid-cols-2 gap-1.5">
                                  {DEFAULT_GATHERING_PRESETS.map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => commitValue(preset)}
                                      className="truncate rounded border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-[10px] font-semibold text-[#0B2545] transition-colors hover:border-[#0B2545] hover:bg-[#EBF1FA]"
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>
                                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
                                  <button
                                    type="button"
                                    onClick={() => commitValue('')}
                                    className="text-[11px] font-medium text-rose-600 hover:underline"
                                  >
                                    Clear
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => commitValue(draftValue)}
                                    className="rounded bg-[#0B2545] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#133A6E]"
                                  >
                                    Apply
                                  </button>
                                </div>
                              </div>
                            )}
                          </td>

                          {/* VIA CELL */}
                          <td
                            className={`relative border-b border-r border-slate-300 p-0 text-center ${
                              vState.isPending
                                ? 'bg-[#FBF4DF] ring-1 ring-inset ring-[#C9971C]'
                                : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openEditor(
                                  {
                                    rowIndex: member.rowIndex,
                                    colIndex: viaCol,
                                    field: 'via',
                                    memberName: member.name,
                                    dateLabel: dateCol.label,
                                    originalValue: entry.via,
                                  },
                                  vState.value
                                )
                              }
                              className={`flex h-10 w-full items-center justify-center truncate px-2 font-mono text-[11px] transition-colors hover:opacity-85 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#133A6E] ${
                                vState.isPending
                                  ? 'font-semibold text-[#6B4E04]'
                                  : getViaStyleClass(vState.value)
                              }`}
                            >
                              {vState.value || '—'}
                            </button>

                            {isEditingV && (
                              <div
                                ref={popoverRef}
                                className="absolute right-0 top-full z-40 mt-1 w-60 rounded-lg border border-slate-200 bg-white p-2.5 text-left shadow-lg"
                              >
                                <input
                                  ref={inputRef}
                                  type="text"
                                  value={draftValue}
                                  onChange={(e) => setDraftValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitValue(draftValue);
                                    if (e.key === 'Escape') setActiveCell(null);
                                  }}
                                  placeholder="Type via..."
                                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase outline-none focus:border-[#133A6E]"
                                />
                                <div className="mt-2 grid grid-cols-2 gap-1.5">
                                  {DEFAULT_VIA_PRESETS.map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => commitValue(preset)}
                                      className="truncate rounded border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-[10px] font-semibold text-[#0B2545] transition-colors hover:border-[#C9971C] hover:bg-[#FBF4DF]"
                                    >
                                      {preset}
                                    </button>
                                  ))}
                                </div>
                                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
                                  <button
                                    type="button"
                                    onClick={() => commitValue('')}
                                    className="text-[11px] font-medium text-rose-600 hover:underline"
                                  >
                                    Clear
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => commitValue(draftValue)}
                                    className="rounded bg-[#0B2545] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#133A6E]"
                                  >
                                    Apply
                                  </button>
                                </div>
                              </div>
                            )}
                          </td>
                        </React.Fragment>
                      );
                    })}

                    <td className="border-b border-slate-100 bg-slate-50/40" />
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Quiet footer bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs text-slate-600">
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span>{matrix.members.length} names</span>
          <span aria-hidden="true">·</span>
          <span>{matrix.dates.length} dates</span>
          <span aria-hidden="true">·</span>
          <span>Click any cell to edit Gathering or Via</span>
        </div>
        <button
          type="button"
          onClick={onRequestAddMember}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 font-semibold text-[#0B2545] transition-colors hover:bg-[#EBF1FA]"
        >
          <UserPlus className="h-3.5 w-3.5 text-[#C9971C]" />
          Add Name Row
        </button>
      </div>
    </div>
  );
};
