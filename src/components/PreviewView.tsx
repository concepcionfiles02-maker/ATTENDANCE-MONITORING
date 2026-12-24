import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronRight, Plus, Search } from 'lucide-react';
import {
  AttendanceMatrix,
  DEFAULT_GATHERING_PRESETS,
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

export const PreviewView: React.FC<PreviewViewProps> = ({ matrix, onJumpToEncode }) => {
  const [gatheringFilter, setGatheringFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const sessions = useMemo<SessionGroup[]>(() => {
    const groups: SessionGroup[] = [];

    // Newest dates first
    const orderedDates = [...matrix.dates].reverse();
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0B2545]">
            Preview & Past Gatherings
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Balikan ang mga nakaraang input at makita ang total count ng dumalo bawat pagkakatipon.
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
            placeholder="Search date, gathering, or name..."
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
            {DEFAULT_GATHERING_PRESETS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Session List */}
      {filteredSessions.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">
          Walang nakitang nakaraang pagkakatipon. Mag-encode muna sa tab na Encode.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredSessions.map((session) => {
            const isExpanded = expandedKey === session.key;
            return (
              <div
                key={session.key}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => setExpandedKey(isExpanded ? null : session.key)}
                    className="flex flex-1 items-start gap-3 text-left"
                  >
                    <span className="mt-0.5 text-slate-400">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-[#0B2545]" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <CalendarDays className="h-3.5 w-3.5 text-[#C9971C]" />
                        <span className="font-mono text-sm font-bold text-[#0B2545]">
                          {session.dateLabel}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#133A6E]">
                          {session.gatheringLabel}
                        </span>
                      </div>

                      {Object.keys(session.viaCounts).length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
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
                    </div>
                  </button>

                  <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">Total Dumalo</p>
                      <p className="font-mono text-xl font-bold tabular-nums text-[#0B2545]">
                        {session.attendees.length}
                      </p>
                    </div>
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
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#133A6E]/30 bg-[#EBF1FA] px-3 py-2 text-xs font-semibold text-[#0B2545] transition-colors hover:bg-[#DCE7F7]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Encode More
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3">
                    {session.attendees.length === 0 ? (
                      <p className="py-2 text-xs text-slate-500">
                        Wala pang na-encode sa petsang ito.
                      </p>
                    ) : (
                      <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead className="sticky top-0 bg-slate-100 text-slate-600">
                            <tr>
                              <th className="px-4 py-2 font-semibold">#</th>
                              <th className="px-4 py-2 font-semibold">Name</th>
                              <th className="px-4 py-2 font-semibold">Gathering</th>
                              <th className="px-4 py-2 font-semibold">Via</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {session.attendees.map((a, idx) => (
                              <tr key={`${a.name}-${idx}`}>
                                <td className="px-4 py-2 font-mono tabular-nums text-slate-400">
                                  {idx + 1}
                                </td>
                                <td className="px-4 py-2 font-medium text-slate-900">
                                  {a.name}
                                </td>
                                <td className="px-4 py-2 font-mono text-slate-700">
                                  {a.gathering}
                                </td>
                                <td className="px-4 py-2">
                                  <span
                                    className={`inline-block rounded px-2 py-0.5 font-mono text-[11px] ${getViaStyleClass(
                                      a.via
                                    )}`}
                                  >
                                    {a.via}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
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
