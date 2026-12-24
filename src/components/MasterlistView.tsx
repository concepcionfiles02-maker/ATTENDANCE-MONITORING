import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, Search, Trash2, UserPlus } from 'lucide-react';
import {
  AttendanceMatrix,
  MemberRow,
  compareNamesAlpha,
  normalizeTextKey,
} from '../types/attendance';

interface MasterlistViewProps {
  matrix: AttendanceMatrix;
  onRequestAddNames: (uniqueNames: string[], skippedDuplicates: string[]) => void;
  onRequestDeleteMember: (member: MemberRow) => void;
}

export const MasterlistView: React.FC<MasterlistViewProps> = ({
  matrix,
  onRequestAddNames,
  onRequestDeleteMember,
}) => {
  const [rawNames, setRawNames] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const masterlistSet = useMemo(() => {
    const s = new Set<string>();
    for (const m of matrix.members) {
      s.add(normalizeTextKey(m.name));
    }
    return s;
  }, [matrix.members]);

  const parsedBatch = useMemo(() => {
    const lines = rawNames
      .split('\n')
      .map((line) => normalizeTextKey(line))
      .filter(Boolean);

    const seen = new Set<string>();
    const uniqueNew: string[] = [];
    const duplicates: string[] = [];

    for (const name of lines) {
      if (masterlistSet.has(name) || seen.has(name)) {
        duplicates.push(name);
      } else {
        seen.add(name);
        uniqueNew.push(name);
      }
    }

    return { uniqueNew, duplicates };
  }, [rawNames, masterlistSet]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? matrix.members.filter((m) => m.name.toLowerCase().includes(q))
      : [...matrix.members];
    return list.sort((a, b) => compareNamesAlpha(a.name, b.name));
  }, [matrix.members, searchQuery]);

  const countMemberAttendance = (member: MemberRow) => {
    let count = 0;
    for (const d of matrix.dates) {
      const e = member.entries[String(d.colIndex)];
      if (e && (e.gathering.trim() || e.via.trim())) count++;
    }
    return count;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedBatch.uniqueNew.length === 0) return;
    onRequestAddNames(parsedBatch.uniqueNew, parsedBatch.duplicates);
    setRawNames('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Add Names Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-4 lg:self-start"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-[#133A6E]" />
          <h1 className="text-base font-bold text-[#0B2545]">Add to Masterlist</h1>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          Ilagay ang pangalan (isang pangalan bawat linya). Diretso itong mase-save sa fixed{' '}
          <span className="font-mono font-semibold text-slate-700">NAME</span> column ng Google
          Sheet nang walang duplicate.
        </p>

        <textarea
          rows={8}
          value={rawNames}
          onChange={(e) => setRawNames(e.target.value)}
          placeholder={'JAYVEE REYES\nMARIA SANTOS\nJUAN DELA CRUZ'}
          className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm uppercase text-slate-900 outline-none focus:border-[#133A6E] focus:ring-2 focus:ring-[#133A6E]/15"
        />

        {rawNames.trim() && (
          <div className="mt-3 space-y-1.5 text-xs">
            {parsedBatch.uniqueNew.length > 0 && (
              <p className="flex items-center gap-1.5 font-medium text-[#133A6E]">
                <Check className="h-3.5 w-3.5" />
                {parsedBatch.uniqueNew.length} unique name(s) ready
              </p>
            )}
            {parsedBatch.duplicates.length > 0 && (
              <p className="flex items-start gap-1.5 font-medium text-[#8A6407]">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Duplicate blocked ({parsedBatch.duplicates.length}):{' '}
                  {parsedBatch.duplicates.slice(0, 4).join(', ')}
                  {parsedBatch.duplicates.length > 4 ? '...' : ''}
                </span>
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={parsedBatch.uniqueNew.length === 0}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B2545] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A6E] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <UserPlus className="h-4 w-4 text-[#E6BA48]" />
          Save Names to Sheet
        </button>
      </form>

      {/* Masterlist View Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0B2545]">Masterlist of Names</h2>
            <p className="font-mono text-xs tabular-nums text-slate-500">
              {matrix.members.length} registered name(s) · Auto A–Z
            </p>
          </div>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search masterlist..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-[#133A6E] focus:bg-white"
            />
          </div>
        </div>

        <div className="max-h-[60dvh] overflow-y-auto sm:max-h-[540px]">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="w-10 px-3 py-2.5 sm:w-14 sm:px-5">#</th>
                <th className="px-2 py-2.5 sm:px-4">Name</th>
                <th className="px-2 py-2.5 text-right sm:px-4">
                  <span className="sm:hidden">Logs</span>
                  <span className="hidden sm:inline">Sessions Logged</span>
                </th>
                <th className="w-12 px-3 py-2.5 text-right sm:w-20 sm:px-5">
                  <span className="sr-only sm:not-sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-sm text-slate-500">
                    {matrix.members.length === 0
                      ? 'Wala pang pangalan sa Masterlist.'
                      : 'Walang tugmang pangalan.'}
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m, idx) => (
                  <tr key={m.rowIndex} className="hover:bg-slate-50/80">
                    <td className="px-3 py-2.5 font-mono text-xs tabular-nums text-slate-400 sm:px-5">
                      {idx + 1}
                    </td>
                    <td className="px-2 py-2.5 text-sm font-medium text-[#0B2545] sm:px-4">
                      {m.name}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-xs tabular-nums text-slate-600 sm:px-4">
                      {countMemberAttendance(m)} / {matrix.dates.length}
                    </td>
                    <td className="px-3 py-2 text-right sm:px-5">
                      <button
                        type="button"
                        onClick={() => onRequestDeleteMember(m)}
                        title={`Remove ${m.name}`}
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
