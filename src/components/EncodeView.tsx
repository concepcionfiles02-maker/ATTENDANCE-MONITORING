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
  compareNamesAlpha,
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
  const [showDateEdit, setShowDateEdit] = useState(false);

  // Clean Dropdown-only state with OTHER box
  const [gatheringChoice, setGatheringChoice] = useState(() => {
    if (!initialGathering) return 'PM';
    const upper = normalizeTextKey(initialGathering);
    return DEFAULT_GATHERING_PRESETS.includes(upper) ? upper : 'OTHER';
  });
  const [otherGathering, setOtherGathering] = useState(() => {
    if (!initialGathering) return '';
    const upper = normalizeTextKey(initialGathering);
    return DEFAULT_GATHERING_PRESETS.includes(upper) ? '' : upper;
  });

  const [viaChoice, setViaChoice] = useState('LOKAL');
  const [otherViaDetails, setOtherViaDetails] = useState('');

  // Column selection strategy if same date already exists in sheet
  const [columnChoice, setColumnChoice] = useState<string>('AUTO');

  // Masterlist quick add
  const [quickNamesInput, setQuickNamesInput] = useState('');

  // Multi-select View List state
  const [showViewListModal, setShowViewListModal] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedRowIndices, setSelectedRowIndices] = useState<number[]>([]);
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const effectiveGathering = useMemo(() => {
    if (gatheringChoice === 'OTHER') {
      return normalizeTextKey(otherGathering);
    }
    return normalizeTextKey(gatheringChoice);
  }, [gatheringChoice, otherGathering]);

  const effectiveVia = useMemo(() => {
    const details = normalizeTextKey(otherViaDetails);
    if (viaChoice === 'OTHER') {
      return details;
    }
    if (viaChoice === 'OTHER LOKAL') {
      return details ? `OTHER LOKAL - ${details}` : 'OTHER LOKAL';
    }
    return normalizeTextKey(viaChoice);
  }, [viaChoice, otherViaDetails]);

  const needsViaDetailBox = viaChoice === 'OTHER LOKAL' || viaChoice === 'OTHER';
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
      // 1) Reuse a column on this date that already has the SAME gathering
      const withSameGathering = matchingDateColumns.find((d) =>
        matrix.members.some((m) => {
          const entry = m.entries[String(d.colIndex)];
          return entry && normalizeTextKey(entry.gathering) === effectiveGathering;
        })
      );
      if (withSameGathering) {
        return { colIndex: withSameGathering.colIndex, shouldCreate: false, existingCol: withSameGathering };
      }

      // 2) Reuse an empty column on this date (no gathering encoded yet)
      const emptySameDate = matchingDateColumns.find((d) =>
        !matrix.members.some((m) => {
          const entry = m.entries[String(d.colIndex)];
          return entry && (entry.gathering.trim() || entry.via.trim());
        })
      );
      if (emptySameDate) {
        return { colIndex: emptySameDate.colIndex, shouldCreate: false, existingCol: emptySameDate };
      }

      // 3) All existing columns for this date hold a DIFFERENT gathering (e.g. WS vs TG)
      //    -> Automatically create a NEW separate column so records NEVER conflict or overwrite!
      return { colIndex: nextColIndex, shouldCreate: true, existingCol: null };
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
    const list = q
      ? matrix.members.filter((m) => m.name.toLowerCase().includes(q))
      : [...matrix.members];
    return list.sort((a, b) => compareNamesAlpha(a.name, b.name));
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

  // Live Review list for the current Gathering & Date (Gathering at top -> Name + Via list below)
  const currentReviewAttendees = useMemo(() => {
    if (!targetColumnInfo.existingCol) return [];
    const colKey = String(targetColumnInfo.existingCol.colIndex);
    const list: Array<{ name: string; gathering: string; via: string }> = [];

    for (const m of matrix.members) {
      const entry = m.entries[colKey];
      if (!entry) continue;
      const g = normalizeTextKey(entry.gathering);
      const v = normalizeTextKey(entry.via);
      if (!g && !v) continue;
      if (effectiveGathering && g && g !== effectiveGathering) continue;
      list.push({ name: m.name, gathering: g || effectiveGathering || '—', via: v || '—' });
    }

    return list.sort((a, b) => compareNamesAlpha(a.name, b.name));
  }, [matrix.members, targetColumnInfo.existingCol, effectiveGathering]);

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
      {matrix.needsInitialization && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#D9C077] bg-[#FBF4DF] px-5 py-3.5 text-xs text-[#5C4305] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-semibold text-[#0B2545]">
              Blank tab detected (&ldquo;{matrix.sheetTitle}&rdquo;):
            </span>{' '}
            Kapag nag-save ka ng pangalan sa Masterlist, automatic na ilalagay ang{' '}
            <span className="font-mono font-semibold">NAME | DATE | GATHERING | VIA</span> headers
            sa Google Sheet mo.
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
        {/* LEFT: Clean Encode Form (Date Auto + Dropdowns + View List) */}
        <div className="space-y-5 lg:col-span-7">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
            {/* Compact Auto-Date Header */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h1 className="text-lg font-bold tracking-tight text-[#0B2545]">
                  Encode Attendance
                </h1>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                  <CalendarDays className="h-3.5 w-3.5 text-[#C9971C]" />
                  <span className="font-mono font-semibold text-[#0B2545]">
                    {effectiveDateLabel}
                  </span>
                  <span className="text-slate-400">· Auto Date</span>
                  <button
                    type="button"
                    onClick={() => setShowDateEdit((prev) => !prev)}
                    className="ml-1 font-medium text-[#133A6E] hover:underline"
                  >
                    {showDateEdit ? 'Done' : 'Change'}
                  </button>
                </div>
              </div>
            </div>

            {showDateEdit && (
              <div className="mb-5 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Pick Date
                  </label>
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#133A6E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Date Header Text
                  </label>
                  <input
                    type="text"
                    value={dateLabel}
                    onChange={(e) => {
                      setDateLabel(e.target.value);
                      setColumnChoice('AUTO');
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-[#0B2545] outline-none focus:border-[#133A6E]"
                  />
                </div>
              </div>
            )}

            {matchingDateColumns.length > 1 && (
              <div className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border border-[#E6D39A] bg-[#FBF4DF]/65 px-3 py-2 text-xs text-[#6B4E04]">
                <span className="font-medium">Multiple columns for this date:</span>
                <select
                  value={columnChoice}
                  onChange={(e) => setColumnChoice(e.target.value)}
                  className="rounded border border-[#D4B55E] bg-white px-2 py-1 font-mono text-xs text-[#0B2545] outline-none"
                >
                  <option value="AUTO">Auto-match gathering column</option>
                  {matchingDateColumns.map((col, idx) => (
                    <option key={col.colIndex} value={String(col.colIndex)}>
                      Column #{idx + 1}: {col.label}
                    </option>
                  ))}
                  <option value="NEW">+ New separate column</option>
                </select>
              </div>
            )}

            {/* CLEAN DROPDOWN-ONLY GATHERING & VIA */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {/* Gathering Dropdown */}
              <div>
                <label
                  htmlFor="gathering-dropdown"
                  className="mb-1.5 block text-xs font-semibold text-[#0B2545]"
                >
                  Gathering
                </label>
                <select
                  id="gathering-dropdown"
                  value={gatheringChoice}
                  onChange={(e) => {
                    setGatheringChoice(e.target.value);
                    if (e.target.value !== 'OTHER') setOtherGathering('');
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-[#0B2545] outline-none transition-colors focus:border-[#133A6E] focus:ring-2 focus:ring-[#133A6E]/15"
                >
                  {DEFAULT_GATHERING_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                  <option value="OTHER">OTHER (Specify)</option>
                </select>

                {gatheringChoice === 'OTHER' && (
                  <div className="mt-2.5">
                    <label
                      htmlFor="other-gathering-input"
                      className="mb-1 block text-[11px] font-medium text-slate-600"
                    >
                      Ilagay kung anong pagkakatipon
                    </label>
                    <input
                      id="other-gathering-input"
                      type="text"
                      value={otherGathering}
                      onChange={(e) => setOtherGathering(e.target.value)}
                      placeholder="e.g. MASS INDOCTRINATION"
                      className="w-full rounded-lg border border-[#C9971C] bg-[#FBF4DF]/35 px-3 py-2 font-mono text-sm uppercase text-[#0B2545] outline-none focus:border-[#0B2545] focus:bg-white"
                    />
                  </div>
                )}
              </div>

              {/* Via Dropdown */}
              <div>
                <label
                  htmlFor="via-dropdown"
                  className="mb-1.5 block text-xs font-semibold text-[#0B2545]"
                >
                  Via
                </label>
                <select
                  id="via-dropdown"
                  value={viaChoice}
                  onChange={(e) => {
                    setViaChoice(e.target.value);
                    if (e.target.value !== 'OTHER' && e.target.value !== 'OTHER LOKAL') {
                      setOtherViaDetails('');
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-[#0B2545] outline-none transition-colors focus:border-[#C9971C] focus:ring-2 focus:ring-[#C9971C]/20"
                >
                  {DEFAULT_VIA_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                  <option value="OTHER">OTHER (Specify)</option>
                </select>

                {needsViaDetailBox && (
                  <div className="mt-2.5">
                    <label
                      htmlFor="other-via-input"
                      className="mb-1 block text-[11px] font-medium text-slate-600"
                    >
                      {viaChoice === 'OTHER LOKAL'
                        ? 'Saan lokal umattend? (optional)'
                        : 'Indicate kung saan umattend'}
                    </label>
                    <input
                      id="other-via-input"
                      type="text"
                      value={otherViaDetails}
                      onChange={(e) => setOtherViaDetails(e.target.value)}
                      placeholder={
                        viaChoice === 'OTHER LOKAL'
                          ? 'e.g. LOKAL NG QUEZON AVE'
                          : 'e.g. HOUSE / COORDINATOR'
                      }
                      className="w-full rounded-lg border border-[#C9971C] bg-[#FBF4DF]/35 px-3 py-2 font-mono text-sm uppercase text-[#0B2545] outline-none focus:border-[#0B2545] focus:bg-white"
                    />
                  </div>
                )}
              </div>
            </div>

            {matchingDateColumns.length > 0 && targetColumnInfo.shouldCreate && (
              <div className="mt-4 rounded-lg border border-[#D9C077] bg-[#FBF4DF] px-3.5 py-2.5 text-xs text-[#5C4305]">
                May ibang gathering na sa <span className="font-mono font-semibold">{effectiveDateLabel}</span>. Automatic gagawa ng <span className="font-semibold text-[#0B2545]">hiwalay na column</span> para sa <span className="font-mono font-semibold">{effectiveGathering || 'gathering na ito'}</span> para walang conflict at walang mabubura!
              </div>
            )}

            {matchingDateColumns.length === 1 && !targetColumnInfo.shouldCreate && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
                <span>
                  I-a-add sa existing <span className="font-mono font-semibold">{effectiveGathering}</span> column ng <span className="font-mono font-semibold">{effectiveDateLabel}</span> (naka-on ang duplicate block).
                </span>
                <button
                  type="button"
                  onClick={() => setColumnChoice(columnChoice === 'NEW' ? 'AUTO' : 'NEW')}
                  className="font-semibold text-[#133A6E] hover:underline"
                >
                  {columnChoice === 'NEW'
                    ? 'Use existing column'
                    : '+ Separate column'}
                </button>
              </div>
            )}
          </section>

          {/* Select Names from Masterlist + Prominent VIEW LIST Button */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0B2545]">
                  <Users className="h-4 w-4 text-[#C9971C]" />
                  Select Names (Masterlist)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Mag-check ng isa o maramihan—no need to type ulit.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowViewListModal(true)}
                className="inline-flex w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#133A6E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0B2545] sm:w-auto sm:py-2"
              >
                <ListChecks className="h-4 w-4 text-[#F5D67B]" />
                View List ({matrix.members.length})
              </button>
            </div>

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

            <div className="max-h-[250px] divide-y divide-slate-100 overflow-y-auto">
              {filteredMembers.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  {matrix.members.length === 0
                    ? 'Wala pang pangalan sa Masterlist. Mag-add sa kanan para lumabas agad dito at sa View List.'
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
                          {existing.gathering || '—'} · {existing.via || '—'}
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

            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="text-xs text-slate-600">
                <span className="font-mono font-semibold tabular-nums text-[#0B2545]">
                  {selectionBreakdown.toWrite.length}
                </span>{' '}
                selected →{' '}
                <span className="font-mono font-semibold text-[#0B2545]">
                  {effectiveGathering || '—'} · {effectiveVia || '—'}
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
                className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0B2545] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#133A6E] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto sm:py-2.5"
              >
                <Send className="h-4 w-4 text-[#E6BA48]" />
                Save Attendance
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT: Add Names to Masterlist + Live Gathering Review (Gathering ON TOP -> Name | Via BELOW) */}
        <aside className="space-y-5 lg:col-span-5">
          {/* Quick Review Card: Exact GATHERING : PM | DECEMBER 24, 2026 -> JAYVEE REYES | LOKAL */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b-2 border-[#C9971C] bg-[#0B2545] px-5 py-3.5 text-white">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold leading-snug tracking-wide text-white sm:text-sm">
                    <span className="text-[#F5D67B]">GATHERING :</span> {effectiveGathering || '—'}{' '}
                    <span className="text-[#F5D67B]/70">|</span> {effectiveDateLabel}
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono text-xs text-slate-200">
                  TOTAL: <strong className="text-sm text-[#F5D67B]">{currentReviewAttendees.length}</strong>
                </div>
              </div>
            </div>

            <div className="max-h-[300px] divide-y divide-slate-100 overflow-y-auto px-5 py-1.5">
              {currentReviewAttendees.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Wala pang na-encode para sa{' '}
                  <span className="font-mono font-semibold text-[#0B2545]">
                    {effectiveGathering || '—'}
                  </span>{' '}
                  sa petsang ito.
                </div>
              ) : (
                currentReviewAttendees.map((row, idx) => (
                  <div
                    key={`${row.name}-${idx}`}
                    className="flex items-center gap-2 py-2 font-mono text-xs"
                  >
                    <span className="w-5 shrink-0 tabular-nums text-slate-400">
                      {idx + 1}.
                    </span>
                    <span className="truncate font-semibold text-[#0B2545]">{row.name}</span>
                    <span className="text-slate-300">|</span>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${getViaStyleClass(
                        row.via
                      )}`}
                    >
                      {row.via}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={onGoToPreview}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#133A6E] transition-colors hover:bg-[#EBF1FA]"
              >
                Tingnan Lahat ng Nakaraang Gathering →
              </button>
            </div>
          </div>

          {/* Add Names to Masterlist */}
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
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Isang pangalan bawat linya—pag na-save, lalabas agad sa{' '}
              <span className="font-semibold text-[#0B2545]">View List</span> at walang duplicate.
            </p>

            <textarea
              rows={4}
              value={quickNamesInput}
              onChange={(e) => setQuickNamesInput(e.target.value)}
              placeholder={'JAYVEE REYES\nMARIA SANTOS'}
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
                      {quickAddAnalysis.duplicates.length} duplicate blocked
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
        </aside>
      </div>

      {/* VIEW LIST Multi-Select Modal (bottom sheet on mobile) */}
      {showViewListModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="viewlist-modal-title"
        >
          <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:max-h-[85vh] sm:rounded-xl sm:pb-0">
            <div className="flex items-center justify-between border-b-2 border-[#C9971C] bg-[#0B2545] px-5 py-3.5 text-white sm:px-6 sm:py-4">
              <div>
                <h2 id="viewlist-modal-title" className="text-base font-bold text-[#F5D67B]">
                  Masterlist View List ({matrix.members.length} names)
                </h2>
                <p className="mt-0.5 text-xs text-slate-200">
                  {effectiveGathering || '—'} · {effectiveVia || '—'} · {effectiveDateLabel}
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
                  Wala pang pangalan sa Masterlist.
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

            <div className="flex flex-col gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
              <span className="font-mono text-xs font-semibold tabular-nums text-[#0B2545]">
                {selectionBreakdown.toWrite.length} selected ready
              </span>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <button
                  type="button"
                  onClick={() => setShowViewListModal(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:px-4 sm:py-2"
                >
                  Done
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
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B2545] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#133A6E] disabled:opacity-45 sm:px-4 sm:py-2"
                >
                  <Send className="h-3.5 w-3.5 text-[#F5D67B]" />
                  Save ({selectionBreakdown.toWrite.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
