import React, { useMemo } from 'react';
import {
  AttendanceMatrix,
  compareDateColumnsChrono,
  normalizeTextKey,
} from '../types/attendance';

interface SummaryViewProps {
  matrix: AttendanceMatrix;
}

export const SummaryView: React.FC<SummaryViewProps> = ({ matrix }) => {
  const stats = useMemo(() => {
    let totalLokal = 0;
    let totalApalit = 0;
    let totalZoom = 0;
    let totalFiles = 0;
    let totalViewing = 0;
    let totalOtherLokal = 0;

    const orderedDates = [...matrix.dates].sort(compareDateColumnsChrono);
    const perDate = orderedDates.map((d) => {
      let lokal = 0;
      let apalit = 0;
      let zoom = 0;
      let files = 0;
      let viewing = 0;
      let otherLokal = 0;
      let totalLogged = 0;
      const gatherings: Record<string, number> = {};

      for (const m of matrix.members) {
        const entry = m.entries[String(d.colIndex)];
        if (!entry) continue;
        const g = normalizeTextKey(entry.gathering);
        const v = normalizeTextKey(entry.via);
        if (!g && !v) continue;
        totalLogged++;
        if (g) gatherings[g] = (gatherings[g] ?? 0) + 1;

        if (v === 'LOKAL' || v === 'LOCAL') {
          lokal++;
          totalLokal++;
        } else if (v.includes('APALIT')) {
          apalit++;
          totalApalit++;
        } else if (v.includes('ZOOM')) {
          zoom++;
          totalZoom++;
        } else if (v.includes('FILES')) {
          files++;
          totalFiles++;
        } else if (v.includes('VIEWING')) {
          viewing++;
          totalViewing++;
        } else if (v) {
          otherLokal++;
          totalOtherLokal++;
        }
      }

      const gatheringSummary = Object.entries(gatherings)
        .map(([k, count]) => `${k}: ${count}`)
        .join(' · ');

      return {
        label: d.label,
        gatheringSummary: gatheringSummary || '—',
        lokal,
        apalit,
        zoom,
        files,
        viewing,
        otherLokal,
        totalLogged,
      };
    });

    return {
      totalLokal,
      totalApalit,
      totalZoom,
      totalFiles,
      totalViewing,
      totalOtherLokal,
      perDate,
    };
  }, [matrix]);

  if (matrix.dates.length === 0 && matrix.members.length === 0) {
    return null;
  }

  return (
    <div className="space-y-5">
      {/* Compact Via Totals Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
        <div className="px-4 py-3.5">
          <p className="font-mono text-[11px] font-medium text-slate-500">LOKAL</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0B2545]">
            {stats.totalLokal}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="font-mono text-[11px] font-medium text-slate-500">APALIT</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#8A6407]">
            {stats.totalApalit}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="font-mono text-[11px] font-medium text-slate-500">ZOOM</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-sky-800">
            {stats.totalZoom}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="font-mono text-[11px] font-medium text-slate-500">FILES</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-indigo-800">
            {stats.totalFiles}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="font-mono text-[11px] font-medium text-slate-500">VIEWING</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-teal-800">
            {stats.totalViewing}
          </p>
        </div>
        <div className="px-4 py-3.5">
          <p className="font-mono text-[11px] font-medium text-slate-500">OTHER / CUSTOM</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-700">
            {stats.totalOtherLokal}
          </p>
        </div>
      </div>

      {/* Per-Date Totals Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <h2 className="text-sm font-semibold text-[#0B2545]">
            Total Attendees per Date & Gathering
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] font-semibold text-slate-600">
                <th className="px-5 py-2.5">DATE</th>
                <th className="px-4 py-2.5">GATHERINGS</th>
                <th className="px-3 py-2.5 text-right">LOKAL</th>
                <th className="px-3 py-2.5 text-right">APALIT</th>
                <th className="px-3 py-2.5 text-right">ZOOM</th>
                <th className="px-3 py-2.5 text-right">FILES</th>
                <th className="px-3 py-2.5 text-right">VIEWING</th>
                <th className="px-3 py-2.5 text-right">OTHER</th>
                <th className="px-5 py-2.5 text-right text-[#0B2545]">TOTAL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats.perDate.map((row, rowIdx) => (
                <tr key={`${row.label}-${rowIdx}`} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-5 py-2.5 font-mono font-semibold text-[#0B2545]">
                    {row.label}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{row.gatheringSummary}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#0B2545]">
                    {row.lokal}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#8A6407]">
                    {row.apalit}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-sky-800">
                    {row.zoom}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-indigo-800">
                    {row.files}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-teal-800">
                    {row.viewing}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {row.otherLokal}
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono font-bold tabular-nums text-[#0B2545]">
                    {row.totalLogged} / {matrix.members.length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
