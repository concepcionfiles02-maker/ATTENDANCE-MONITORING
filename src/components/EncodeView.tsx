import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckSquare,
  ListChecks,
  Search,
  Send,
  Square,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatDateHeader } from '../lib/sheetsApi';
import {
  AttendanceMatrix,
  DEFAULT_GATHERING_PRESETS,
  DEFAULT_VIA_PRESETS,
  MemberRow,
  getViaStyleClass,
  normalizeTextKey,
} from '../types/attendance';

export interface EncodeSubmissionPayload {
  dateLabel: string;
  targetColIndex: number;
  shouldCreateDateColumn: boolean;
  gathering: string;
  via: string;
  membersToEncode: MemberRow[];
  skippedDuplicateNames: string[];
  overwriteMode: boolean;
}

interface EncodeViewProps {
  matrix: AttendanceMatrix;
  initialDateLabel?: string;
  initialGathering?: string;
  onRequestEncode: (payload: EncodeSubmissionPayload) => void;
  onRequestAddMasterlistNames: (uniqueNames: string[], skippedDuplicates: string[]) => void;
  onGoToPreview: () => void;
  onRequestInitialize: () => void;
}

export const EncodeView: React.FC<EncodeViewProps> = ({
  matrix,
  initialDateLabel,
  initialGathering,
  onRequestEncode,
  onRequestAddMasterlistNames,
  onGoToPreview,
  onRequestInitialize,
}) => {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [dateIso, setDateIso] = useState(todayIso);
  const [dateLabel, setDateLabel] = useState(
    initialDateLabel || formatDateHeader(todayIso)
  );
  const [gathering, setGathering] = useState(initialGathering || 'PM');
  const [customGathering, setCustomGathering] = useState('');
  const [via, setVia] = useState('LOKAL');
  const [customVia, setCustomVia] = useState('');

  // Column selection strategy if same date already exists in sheet
  const [columnChoice, setColumnChoice] = useState<string>('AUTO');

  // Masterlist quick add
  const [quickNamesInput, setQuickNamesInput] = useState('');

  // Multi-select View List state
  const [showViewListModal, setShowViewListModal] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedRowIndices, setSelectedRowIndices] = useState<number[]>([]);
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const effectiveGathering = normalizeTextKey(
    customGathering.trim() ? customGathering : gathering
  );
  const effectiveVia = normalizeTextKey(customVia.trim() ? customVia : via);
  const effectiveDateLabel = normalizeTextKey(dateLabel);

  const matchingDateColumns = useMemo(() => {
    if (!effectiveDateLabel) return [];
    return matrix.dates.filter(
      (d) => normalizeTextKey(d.label) === effectiveDateLabel
    );
  }, [matrix.dates, effectiveDateLabel]);

  const targetColumnInfo = useMemo(() => {
    const nextColIndex =
      matrix.dates.length > 0
        ? Math.max(...matrix.dates.map((d) => d.colIndex)) + 2
        : 1;

    if (columnChoice === 'NEW') {
      return { colIndex: nextColIndex, shouldCreate: true, existingCol: null };
    }

    if (columnChoice !== 'AUTO') {
      const found = matrix.dates.find((d) => String(d.colIndex) === columnChoice);
      if (found) {
        return { colIndex: found.colIndex, shouldCreate: false, existingCol: found };
      }
    }

    if (matchingDateColumns.length > 0) {
      const withSameGathering = matchingDateColumns.find((d) =>
        matrix.members.some((m) => {
          const entry = m.entries[String(d.colIndex)];
          return entry && normalizeTextKey(entry.gathering) === effectiveGathering;
        })
      );
      const chosen = withSameGathering ?? matchingDateColumns[matchingDateColumns.length - 1];
      return { colIndex: chosen.colIndex, shouldCreate: false, existingCol: chosen };
    }

    return { colIndex: nextColIndex, shouldCreate: true, existingCol: null };
  }, [columnChoice, effectiveGathering, matchingDateColumns, matrix.dates, matrix.members]);

  const masterlistSet = useMemo(() => {
    const set = new Set<string>();
    for (const m of matrix.members) {
      set.add(normalizeTextKey(m.name));
    }
    return set;
  }, [matrix.members]);

  const quickAddAnalysis = useMemo(() => {
    const rawLines = quickNamesInput
      .split('\n')
      .map((line) => normalizeTextKey(line))
      .filter(Boolean);

    const seenBatch = new Set<string>();
    const uniqueNew: string[] = [];
    const duplicates: string[] = [];

    for (const name of rawLines) {
      if (masterlistSet.has(name) || seenBatch.has(name)) {
        duplicates.push(name);
      } else {
        seenBatch.add(name);
        uniqueNew.push(name);
      }
    }

    return { uniqueNew, duplicates };
  }, [quickNamesInput, masterlistSet]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return matrix.members;
    return matrix.members.filter((m) => m.name.toLowerCase().includes(q));
  }, [matrix.members, memberSearch]);

  const getExistingEntryForTarget = (member: MemberRow) => {
    if (!targetColumnInfo.existingCol) return null;
    const entry = member.entries[String(targetColumnInfo.existingCol.colIndex)];
    if (!entry) return null;
    if (!entry.gathering.trim() && !entry.via.trim()) return null;
    return entry;
  };

  const toggleMember = (rowIndex: number) => {
    setSelectedRowIndices((prev) =>
      prev.includes(rowIndex) ? prev.filter((id) => id !== rowIndex) : [...prev, rowIndex]
    );
  };

  const selectAllFiltered = () => {
    const toSelect = filteredMembers
      .filter((m) => (!skipDuplicates ? true : !getExistingEntryForTarget(m)))
      .map((m) => m.rowIndex);
    setSelectedRowIndices((prev) => Array.from(new Set([...prev, ...toSelect])));
  };

  const clearSelection = () => setSelectedRowIndices([]);

  const selectedMembers = useMemo(() => {
    const idSet = new Set(selectedRowIndices);
    return matrix.members.filter((m) => idSet.has(m.rowIndex));
  }, [matrix.members, selectedRowIndices]);

  const selectionBreakdown = useMemo(() => {
    const toWrite: MemberRow[] = [];
    const duplicateNames: string[] = [];

    for (const m of selectedMembers) {
      const existing = getExistingEntryForTarget(m);
      if (existing && skipDuplicates) {
        duplicateNames.push(m.name);
      } else {
        toWrite.push(m);
      }
    }

    return { toWrite, duplicateNames };
  }, [selectedMembers, skipDuplicates, targetColumnInfo.existingCol]);

  const currentSessionSummary = useMemo(() => {
    if (!targetColumnInfo.existingCol) {
      return {
        total: 0,
        byVia: {} as Record<string, number>,
        byGathering: {} as Record<string, number>,
      };
    }
    const colKey = String(targetColumnInfo.existingCol.colIndex);
    const byVia: Record<string, number> = {};
    const byGathering: Record<string, number> = {};
    let total = 0;

    for (const m of matrix.members) {
      const entry = m.entries[colKey];
      if (!entry) continue;
      const g = normalizeTextKey(entry.gathering);
      const v = normalizeTextKey(entry.via);
      if (!g && !v) continue;
      total++;
      if (g) byGathering[g] = (byGathering[g] ?? 0) + 1;
      if (v) byVia[v] = (byVia[v] ?? 0) + 1;
    }

    return { total, byVia, byGathering };
  }, [matrix.members, targetColumnInfo.existingCol]);

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickAddAnalysis.uniqueNew.length === 0) return;
    onRequestAddMasterlistNames(quickAddAnalysis.uniqueNew, quickAddAnalysis.duplicates);
    setQuickNamesInput('');
  };

  const handleEncodeSubmit = () => {
    if (!effectiveDateLabel || !effectiveGathering || !effectiveVia) return;
    if (selectionBreakdown.toWrite.length === 0) return;

    onRequestEncode({
      dateLabel: effectiveDateLabel,
      targetColIndex: targetColumnInfo.colIndex,
      shouldCreateDateColumn: targetColumnInfo.shouldCreate,
      gathering: effectiveGathering,
      via: effectiveVia,
      membersToEncode: selectionBreakdown.toWrite,
      skippedDuplicateNames: selectionBreakdown.duplicateNames,
      overwriteMode: !skipDuplicates,
    });
    setSelectedRowIndices([]);
  };

  return (
    <div className="space-y-5">
      {/* Helpful non-blocking banner if tab is currently blank */}
      {matrix.needsInitialization && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#D9C077] bg-[#FBF4DF] px-5 py-3.5 text-xs text-[#5C4305] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-semibold text-[#0B2545]">
              Blank tab detected (&ldquo;{matrix.sheetTitle}&rdquo;):
            </span>{' '}
            Kapag nag-save ka ng pangalan sa Masterlist, automatic naming ise-setup ang{' '}
            <span className="font-mono font-semibold">NAME | DATE | GATHERING | VIA</span> headers
            sa Google Sheet mo. Pwede mo ring i-initialize agad ngayon.
          </div>
          <button
            type="button"
            onClick={onRequestInitialize}
            className="shrink-0 whitespace-nowrap rounded-lg bg-[#0B2545] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#133A6E]"
          >
            Initialize Headers
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT: Main Encode Form (Date Auto, Gathering Select/Buttons, Via Select/Buttons, View List Multi-Select) */}
        <div className="space-y-5 lg:col-span-8">
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div>
                <h1 className="text-lg font-bold tracking-tight text-[#0B2545]">
                  Encode Attendance
                </h1>
                <p className="text-xs text-slate-500">
                  Pumili ng Petsa, Gathering, at Via, tapos i-click ang{' '}
                  <span className="font-semibold text-[#0B2545]">View List</span> para mag-select
                  ng maraming pangalan nang hindi na nagta-type.
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#8A6407]">
                {effectiveDateLabel}
              </span>
            </div>

            <div className="space-y-6">
              {/* 01. Date Auto */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#0B2545]">
                  <CalendarDays className="h-3.5 w-3.5 text-[#C9971C]" />
                  01. Date (Auto)
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="date"
                    value={dateIso}
                    onChange={(e) => {
                      const iso = e.target.value;
                      setDateIso(iso);
                      if (iso) {
                        setDateLabel(formatDateHeader(iso));
                        setColumnChoice('AUTO');
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#133A6E] focus:ring-2 focus:ring-[#133A6E]/15"
                  />
                  <input
                    type="text"
                    value={dateLabel}
                    onChange={(e) => {
                      setDateLabel(e.target.value);
                      setColumnChoice('AUTO');
                    }}
                    placeholder="DECEMBER 24, 2026"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-[#0B2545] outline-none focus:border-[#133A6E] focus:ring-2 focus:ring-[#133A6E]/15"
                  />
                </div>

                {matchingDateColumns.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-[#E6D39A] bg-[#FBF4DF]/65 px-3 py-2 text-xs text-[#6B4E04]">
                    <span className="font-medium">May column na para sa petsang ito:</span>
                    <select
                      value={columnChoice}
                      onChange={(e) => setColumnChoice(e.target.value)}
                      className="rounded border border-[#D4B55E] bg-white px-2 py-1 font-mono text-xs text-[#0B2545] outline-none"
                    >
                      <option value="AUTO">
                        Use existing column ({matchingDateColumns[matchingDateColumns.length - 1].label})
                      </option>
                      {matchingDateColumns.map((col, idx) => (
                        <option key={col.colIndex} value={String(col.colIndex)}>
                          Existing Col #{idx + 1}: {col.label}
                        </option>
                      ))}
                      <option value="NEW">+ Add new separate column for same date</option>
                    </select>
                  </div>
                )}
              </div>

              {/* 02. Gathering (BOTH Select Dropdown + Button Grid) */}
              <div>
                <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="gathering-select"
                    className="block text-xs font-semibold text-[#0B2545]"
                  >
                    02. Gathering (Select or Click Button)
                  </label>
                  <select
                    id="gathering-select"
                    value={customGathering.trim() ? '__CUSTOM__' : gathering}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== '__CUSTOM__') {
                        setGathering(val);
                        setCustomGathering('');
                      }
                    }}
                    className="w-full rounded-lg border border-[#133A6E]/40 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-[#0B2545] outline-none focus:border-[#133A6E] sm:w-56"
                  >
                    {DEFAULT_GATHERING_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                    {customGathering.trim() && (
                      <option value="__CUSTOM__">Custom: {effectiveGathering}</option>
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {DEFAULT_GATHERING_PRESETS.map((preset) => {
                    const active = !customGathering.trim() && gathering === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setGathering(preset);
                          setCustomGathering('');
                        }}
                        className={`whitespace-nowrap rounded-lg border px-3 py-2.5 font-mono text-xs font-semibold transition-all ${
                          active
                            ? 'border-[#0B2545] bg-[#0B2545] text-[#F5D67B] shadow-sm'
                            : 'border-slate-200 bg-slate-50/70 text-[#0B2545] hover:border-[#133A6E] hover:bg-[#EBF1FA]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={customGathering}
                  onChange={(e) => setCustomGathering(e.target.value)}
                  placeholder="Optional: type custom gathering..."
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs uppercase text-slate-900 outline-none focus:border-[#133A6E] focus:bg-white"
                />
              </div>

              {/* 03. Via (BOTH Select Dropdown + Button Grid) */}
              <div>
                <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor="via-select"
                    className="block text-xs font-semibold text-[#0B2545]"
                  >
                    03. Via (Select or Click Button)
                  </label>
                  <select
                    id="via-select"
                    value={customVia.trim() ? '__CUSTOM__' : via}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== '__CUSTOM__') {
                        setVia(val);
                        setCustomVia('');
                      }
                    }}
                    className="w-full rounded-lg border border-[#C9971C]/60 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-[#0B2545] outline-none focus:border-[#C9971C] sm:w-56"
                  >
                    {DEFAULT_VIA_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                    {customVia.trim() && (
                      <option value="__CUSTOM__">Custom: {effectiveVia}</option>
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {DEFAULT_VIA_PRESETS.map((preset) => {
                    const active = !customVia.trim() && via === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setVia(preset);
                          setCustomVia('');
                        }}
                        className={`whitespace-nowrap rounded-lg border px-3 py-2.5 font-mono text-xs font-semibold transition-all ${
                          active
                            ? 'border-[#C9971C] bg-[#C9971C] text-[#0B2545] shadow-sm'
                            : 'border-slate-200 bg-slate-50/70 text-[#0B2545] hover:border-[#C9971C] hover:bg-[#FBF4DF]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={customVia}
                  onChange={(e) => setCustomVia(e.target.value)}
                  placeholder="Optional: type custom via..."
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-xs uppercase text-slate-900 outline-none focus:border-[#133A6E] focus:bg-white"
                />
              </div>
            </div>
          </section>

          {/* 04. Names Selection Section with Prominent VIEW LIST Button + Selected Summary */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0B2545]">
                  <Users className="h-4 w-4 text-[#C9971C]" />
                  04. Select Names from Masterlist
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  I-click ang <span className="font-semibold text-[#0B2545]">View List</span> para
                  mag-select nang maramihan mula sa Masterlist—no need to type ulit!
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowViewListModal(true)}
                className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#133A6E] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0B2545]"
              >
                <ListChecks className="h-4 w-4 text-[#F5D67B]" />
                View List ({matrix.members.length})
              </button>
            </div>

            {/* Inline Quick Search + Multi-Select Controls */}
            <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search masterlist name..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#133A6E]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#0B2545]"
                  />
                  No Duplicates
                </label>
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-[#133A6E]" />
                  Select All
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Square className="h-3.5 w-3.5 text-slate-400" />
                  Clear
                </button>
              </div>
            </div>

            {/* Inline checklist so users can check directly OR use View List modal */}
            <div className="max-h-[260px] divide-y divide-slate-100 overflow-y-auto">
              {filteredMembers.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  {matrix.members.length === 0
                    ? 'Wala pang pangalan sa Masterlist. Mag-add sa "Add Names to Masterlist" box sa kanan—pag na-save, lalabas na agad dito at sa View List!'
                    : 'Walang tugmang pangalan.'}
                </div>
              ) : (
                filteredMembers.map((member) => {
                  const isSelected = selectedRowIndices.includes(member.rowIndex);
                  const existing = getExistingEntryForTarget(member);

                  return (
                    <label
                      key={member.rowIndex}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-5 py-2.5 transition-colors ${
                        isSelected ? 'bg-[#EBF1FA]/75' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleMember(member.rowIndex)}
                          className="h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0B2545]"
                        />
                        <span className="truncate text-sm font-medium text-slate-900">
                          {member.name}
                        </span>
                      </div>

                      {existing ? (
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 font-mono text-[11px] ${getViaStyleClass(
                            existing.via
                          )}`}
                        >
                          Encoded: {existing.gathering || '—'} · {existing.via || '—'}
                        </span>
                      ) : (
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          Ready
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            {/* Submit Bar */}
            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-slate-600">
                <span className="font-mono font-semibold tabular-nums text-[#0B2545]">
                  {selectionBreakdown.toWrite.length}
                </span>{' '}
                name(s) ready to save as{' '}
                <span className="font-mono font-semibold text-[#0B2545]">
                  {effectiveGathering} · {effectiveVia}
                </span>
                {selectionBreakdown.duplicateNames.length > 0 && (
                  <span className="ml-2 text-[#8A6407]">
                    ({selectionBreakdown.duplicateNames.length} duplicate skipped)
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={
                  selectionBreakdown.toWrite.length === 0 ||
                  !effectiveDateLabel ||
                  !effectiveGathering ||
                  !effectiveVia
                }
                onClick={handleEncodeSubmit}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0B2545] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A6E] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-4 w-4 text-[#E6BA48]" />
                Save Attendance to Sheet
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT: Add Names to Masterlist + Live Session Preview */}
        <aside className="space-y-5 lg:col-span-4">
          <form
            onSubmit={handleQuickAddSubmit}
            className="rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#133A6E]" />
                <h2 className="text-sm font-bold text-[#0B2545]">
                  Add Names to Masterlist
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowViewListModal(true)}
                className="text-xs font-semibold text-[#133A6E] hover:underline"
              >
                View List
              </button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Isang pangalan bawat linya. Pag na-save mo dito, automatic na papasok sa Masterlist at
              makikita agad sa <span className="font-semibold text-[#0B2545]">View List</span>{' '}
              button—no need to type na!
            </p>

            <textarea
              rows={5}
              value={quickNamesInput}
              onChange={(e) => setQuickNamesInput(e.target.value)}
              placeholder={'JAYVEE REYES\nMARIA SANTOS\nJUAN DELA CRUZ'}
              className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase text-slate-900 outline-none focus:border-[#133A6E] focus:ring-2 focus:ring-[#133A6E]/15"
            />

            {quickNamesInput.trim() && (
              <div className="mt-2.5 space-y-1 text-xs">
                {quickAddAnalysis.uniqueNew.length > 0 && (
                  <p className="flex items-center gap-1.5 font-medium text-[#133A6E]">
                    <Check className="h-3.5 w-3.5" />
                    {quickAddAnalysis.uniqueNew.length} new name(s) ready to save
                  </p>
                )}
                {quickAddAnalysis.duplicates.length > 0 && (
                  <p className="flex items-start gap-1.5 font-medium text-[#8A6407]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      {quickAddAnalysis.duplicates.length} duplicate blocked:{' '}
                      {quickAddAnalysis.duplicates.slice(0, 3).join(', ')}
                      {quickAddAnalysis.duplicates.length > 3 ? '...' : ''}
                    </span>
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={quickAddAnalysis.uniqueNew.length === 0}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#133A6E] bg-[#EBF1FA] px-4 py-2.5 text-xs font-semibold text-[#0B2545] transition-colors hover:bg-[#DCE7F7] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Save Name(s) to Masterlist
            </button>
          </form>

          {/* Live Session Preview Card */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b-2 border-[#C9971C] bg-[#0B2545] px-5 py-3.5 text-white">
              <p className="text-[11px] font-medium text-[#F5D67B]">Current Session Preview</p>
              <p className="mt-0.5 font-mono text-sm font-semibold">
                {effectiveDateLabel || '—'}
              </p>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-baseline justify-between border-b border-slate-100 pb-3">
                <span className="text-xs text-slate-600">Total Dumalo (Logged)</span>
                <span className="font-mono text-2xl font-bold tabular-nums text-[#0B2545]">
                  {currentSessionSummary.total}
                  <span className="ml-1 text-xs font-normal text-slate-400">
                    / {matrix.members.length}
                  </span>
                </span>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-slate-700">Breakdown by Via</p>
                {Object.keys(currentSessionSummary.byVia).length === 0 ? (
                  <p className="text-xs text-slate-400">Wala pang na-encode sa petsang ito.</p>
                ) : (
                  <dl className="space-y-1.5 text-xs">
                    {Object.entries(currentSessionSummary.byVia).map(([label, count]) => (
                      <div key={label} className="flex items-center justify-between">
                        <dt className={`rounded px-2 py-0.5 font-mono ${getViaStyleClass(label)}`}>
                          {label}
                        </dt>
                        <dd className="font-mono font-semibold tabular-nums text-[#0B2545]">
                          {count}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              {Object.keys(currentSessionSummary.byGathering).length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <p className="mb-2 text-xs font-semibold text-slate-700">Gatherings Logged</p>
                  <dl className="space-y-1 text-xs">
                    {Object.entries(currentSessionSummary.byGathering).map(([g, count]) => (
                      <div key={g} className="flex items-center justify-between font-mono">
                        <dt className="text-slate-700">{g}</dt>
                        <dd className="font-semibold tabular-nums text-[#0B2545]">{count}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              <button
                type="button"
                onClick={onGoToPreview}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#133A6E] transition-colors hover:bg-[#EBF1FA]"
              >
                View All Past Gatherings & Counts →
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Prominent VIEW LIST Multi-Select Modal */}
      {showViewListModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="viewlist-modal-title"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-[#C9971C] bg-[#0B2545] px-6 py-4 text-white">
              <div>
                <h2 id="viewlist-modal-title" className="text-base font-bold text-[#F5D67B]">
                  Masterlist View List ({matrix.members.length} names)
                </h2>
                <p className="mt-0.5 text-xs text-slate-200">
                  Mag-check ng isa o maraming pangalan para i-encode bilang{' '}
                  <span className="font-mono font-semibold text-white">
                    {effectiveGathering} · {effectiveVia}
                  </span>{' '}
                  sa {effectiveDateLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowViewListModal(false)}
                className="rounded-lg p-1.5 text-slate-200 hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search name..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm outline-none focus:border-[#133A6E]"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2545] hover:bg-[#EBF1FA]"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-[#133A6E]" />
                  Select All
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Square className="h-3.5 w-3.5 text-slate-400" />
                  Clear
                </button>
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
              {filteredMembers.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  Wala pang pangalan sa Masterlist. Mag-add muna sa &ldquo;Add Names to
                  Masterlist&rdquo;.
                </div>
              ) : (
                filteredMembers.map((member) => {
                  const isSelected = selectedRowIndices.includes(member.rowIndex);
                  const existing = getExistingEntryForTarget(member);

                  return (
                    <label
                      key={`modal-${member.rowIndex}`}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-6 py-3 transition-colors ${
                        isSelected ? 'bg-[#EBF1FA]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleMember(member.rowIndex)}
                          className="h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0B2545]"
                        />
                        <span className="truncate text-sm font-medium text-[#0B2545]">
                          {member.name}
                        </span>
                      </div>

                      {existing ? (
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 font-mono text-[11px] ${getViaStyleClass(
                            existing.via
                          )}`}
                        >
                          {existing.gathering} · {existing.via}
                        </span>
                      ) : (
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          Not encoded
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <span className="font-mono text-xs font-semibold tabular-nums text-[#0B2545]">
                {selectionBreakdown.toWrite.length} selected ready
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowViewListModal(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Done Selecting
                </button>
                <button
                  type="button"
                  disabled={
                    selectionBreakdown.toWrite.length === 0 ||
                    !effectiveDateLabel ||
                    !effectiveGathering ||
                    !effectiveVia
                  }
                  onClick={() => {
                    setShowViewListModal(false);
                    handleEncodeSubmit();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] px-4 py-2 text-xs font-semibold text-white hover:bg-[#133A6E] disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5 text-[#F5D67B]" />
                  Save Attendance ({selectionBreakdown.toWrite.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
