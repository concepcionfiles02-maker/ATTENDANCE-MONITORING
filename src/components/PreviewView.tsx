import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, Plus, Search } from 'lucide-react';
import {
  AttendanceMatrix,
  DEFAULT_GATHERING_PRESETS,
  compareDateColumnsChrono,
  compareNamesAlpha,
  getViaStyleClass,
  normalizeTextKey,
} from '../types/attendance';

interface PreviewViewProps {
  matrix: AttendanceMatrix;
  onJumpToEncode: (dateLabel: string, gathering?: string) => void;
}

interface SessionGroup {
  key: string;
  colIndex: number;
  dateLabel: string;
  gatheringLabel: string;
  attendees: Array<{ name: string; gathering: string; via: string }>;
  viaCounts: Record<string, number>;
}

function buildCopyText(session: SessionGroup): string {
  const header = `GATHERING : ${session.gatheringLabel} | ${session.dateLabel}`;
  const lines = session.attendees.map((a) => `${a.name} | ${a.via}`);
  const footer = `TOTAL : ${session.attendees.length}`;
  return [header, '', ...lines, '', footer].join('\n');
}

export const PreviewView: React.FC<PreviewViewProps> = ({ matrix, onJumpToEncode }) => {
  const [gatheringFilter, setGatheringFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const sessions = useMemo<SessionGroup[]>(() => {
    const groups: SessionGroup[] = [];

    // Newest dates first (even if a past date was encoded later)
    const orderedDates = [...matrix.dates].sort(compareDateColumnsChrono).reverse();
    for (const d of orderedDates) {
      const colKey = String(d.colIndex);
      const byGathering = new Map<string, Array<{ name: string; gathering: string; via: string }>>();

      for (const m of matrix.members) {
        const entry = m.entries[colKey];
        if (!entry) continue;
        const g = normalizeTextKey(entry.gathering);
        const v = normalizeTextKey(entry.via);
        if (!g && !v) continue;

        const gKey = g || 'UNSPECIFIED';
        const list = byGathering.get(gKey) ?? [];
        list.push({ name: m.name, gathering: g || '—', via: v || '—' });
        byGathering.set(gKey, list);
      }

      if (byGathering.size === 0) {
        groups.push({
          key: `${d.colIndex}:EMPTY`,
          colIndex: d.colIndex,
          dateLabel: d.label,
          gatheringLabel: 'NO ENTRIES YET',
          attendees: [],
          viaCounts: {},
        });
      } else {
        byGathering.forEach((attendees, gLabel) => {
          attendees.sort((a, b) => compareNamesAlpha(a.name, b.name));
          const viaCounts: Record<string, number> = {};
          for (const a of attendees) {
            if (a.via && a.via !== '—') {
              viaCounts[a.via] = (viaCounts[a.via] ?? 0) + 1;
            }
          }
          groups.push({
            key: `${d.colIndex}:${gLabel}`,
            colIndex: d.colIndex,
            dateLabel: d.label,
            gatheringLabel: gLabel,
            attendees,
            viaCounts,
          });
        });
      }
    }

    return groups;
  }, [matrix]);

  const allGatheringOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_GATHERING_PRESETS);
    for (const s of sessions) {
      if (s.gatheringLabel && s.gatheringLabel !== 'NO ENTRIES YET') {
        set.add(s.gatheringLabel);
      }
    }
    return Array.from(set);
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (gatheringFilter !== 'ALL' && s.gatheringLabel !== gatheringFilter) return false;
      if (!q) return true;
      return (
        s.dateLabel.toLowerCase().includes(q) ||
        s.gatheringLabel.toLowerCase().includes(q) ||
        s.attendees.some((a) => a.name.toLowerCase().includes(q))
      );
    });
  }, [sessions, gatheringFilter, searchQuery]);

  const totalEncodedEntries = useMemo(
    () => sessions.reduce((acc, s) => acc + s.attendees.length, 0),
    [sessions]
  );

  const toggleExpanded = (key: string, defaultOpen: boolean) => {
    setExpandedKeys((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultOpen),
    }));
  };

  const handleCopySession = async (session: SessionGroup) => {
    try {
      await navigator.clipboard.writeText(buildCopyText(session));
      setCopiedKey(session.key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === session.key ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API fallback omitted silently
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0B2545]">
            Preview
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Attendance summary grouped by gathering and date, listed as{' '}
            <span className="font-mono font-semibold text-[#0B2545]">NAME | VIA</span>.
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs text-slate-600 tabular-nums">
          <span>{sessions.length} session(s)</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-[#0B2545]">{totalEncodedEntries} total encoded</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search gathering, date, or name..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#133A6E] focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="preview-gathering-filter" className="text-xs font-medium text-slate-500">
            Gathering:
          </label>
          <select
            id="preview-gathering-filter"
            value={gatheringFilter}
            onChange={(e) => setGatheringFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-[#0B2545] outline-none focus:border-[#133A6E]"
          >
            <option value="ALL">All Gatherings</option>
            {allGatheringOptions.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Exact Requested Preview Format */}
      {filteredSessions.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">
          Walang nakitang nakaraang pagkakatipon. Mag-encode muna sa tab na Encode.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSessions.map((session, sessionIdx) => {
            const defaultOpen = sessionIdx === 0;
            const isExpanded = expandedKeys[session.key] ?? defaultOpen;
            const isCopied = copiedKey === session.key;

            return (
              <div
                key={session.key}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {/* Exact Top Line: GATHERING : PM | DECEMBER 24, 2026 */}
                <div className="flex flex-col gap-3 border-b-2 border-[#C9971C] bg-[#0B2545] px-4 py-3.5 text-white sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(session.key, defaultOpen)}
                    className="flex flex-1 items-center gap-2 text-left sm:gap-2.5"
                  >
                    <span className="shrink-0 text-[#F5D67B]">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </span>
                    <span className="font-mono text-xs font-bold leading-snug tracking-wide text-white sm:text-base">
                      <span className="text-[#F5D67B]">GATHERING :</span> {session.gatheringLabel}{' '}
                      <span className="text-[#F5D67B]/70">|</span> {session.dateLabel}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2 sm:justify-end sm:gap-2.5">
                    <span className="w-full font-mono text-xs text-slate-200 sm:w-auto">
                      TOTAL: <strong className="text-[#F5D67B]">{session.attendees.length}</strong>
                    </span>

                    {session.attendees.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCopySession(session)}
                        className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:flex-initial sm:py-1.5"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#F5D67B]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#F5D67B]" />
                            Copy List
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onJumpToEncode(
                          session.dateLabel,
                          session.gatheringLabel !== 'NO ENTRIES YET'
                            ? session.gatheringLabel
                            : undefined
                        )
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[#C9971C] px-3 py-2 text-xs font-semibold text-[#0B2545] transition-colors hover:bg-[#DFAB2A] sm:flex-initial sm:py-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Encode More
                    </button>
                  </div>
                </div>

                {/* VIA SUMMARY COUNTS */}
                {Object.keys(session.viaCounts).length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs sm:px-5">
                    {Object.entries(session.viaCounts).map(([v, count]) => (
                      <span
                        key={v}
                        className={`rounded px-2 py-0.5 font-mono text-[11px] ${getViaStyleClass(
                          v
                        )}`}
                      >
                        {v}: {count}
                      </span>
                    ))}
                  </div>
                )}

                {/* EXACT LIST BELOW: JAYVEE REYES | LOKAL */}
                {isExpanded && (
                  <div className="divide-y divide-slate-100 px-4 py-2 sm:px-5">
                    {session.attendees.length === 0 ? (
                      <p className="py-5 text-center text-xs text-slate-500">
                        Wala pang na-encode sa petsang ito.
                      </p>
                    ) : (
                      session.attendees.map((a, idx) => (
                        <div
                          key={`${a.name}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs sm:text-sm">
                            <span className="w-5 shrink-0 tabular-nums text-slate-400 sm:w-6">
                              {idx + 1}.
                            </span>
                            <span className="break-words font-semibold text-[#0B2545]">{a.name}</span>
                            <span className="text-slate-300">|</span>
                            <span className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold sm:text-xs ${getViaStyleClass(a.via)}`}>
                              {a.via}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
