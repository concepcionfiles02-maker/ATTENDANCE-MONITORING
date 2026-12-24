import React, { useState } from 'react';
import { ArrowRight, FilePlus2, Link2, Loader2, X } from 'lucide-react';
import {
  extractSpreadsheetId,
  fetchSpreadsheetMeta,
  formatDateHeader,
} from '../lib/sheetsApi';
import { SpreadsheetMeta } from '../types/attendance';

interface SheetSetupPanelProps {
  accessToken: string;
  onConnect: (spreadsheetId: string, sheetTitle: string) => void;
  onCreateRequest: (params: {
    title: string;
    tabTitle: string;
    initialDateLabel: string;
    initialNames: string[];
  }) => void;
  onAuthExpired: () => void;
  onClose?: () => void;
  isBusy: boolean;
}

export const SheetSetupPanel: React.FC<SheetSetupPanelProps> = ({
  accessToken,
  onConnect,
  onCreateRequest,
  onAuthExpired,
  onClose,
  isBusy,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  // Create new state
  const [newTitle, setNewTitle] = useState('Attendance Monitoring');
  const [newTabTitle, setNewTabTitle] = useState('Attendance');
  const [initialDateIso, setInitialDateIso] = useState(todayIso);
  const [initialDateCustom, setInitialDateCustom] = useState(formatDateHeader(todayIso));
  const [initialNamesRaw, setInitialNamesRaw] = useState('');

  // Connect existing state
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [loadedMeta, setLoadedMeta] = useState<SpreadsheetMeta | null>(null);
  const [selectedTab, setSelectedTab] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const handleDatePickerChange = (iso: string) => {
    setInitialDateIso(iso);
    if (iso) {
      setInitialDateCustom(formatDateHeader(iso));
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const names = initialNamesRaw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    onCreateRequest({
      title: newTitle.trim() || 'Attendance Monitoring',
      tabTitle: newTabTitle.trim() || 'Attendance',
      initialDateLabel: initialDateCustom.trim().toUpperCase(),
      initialNames: names,
    });
  };

  const handleLookupSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLoadedMeta(null);

    const id = extractSpreadsheetId(sheetUrlInput);
    if (!id) {
      setLookupError('Ilagay ang valid na Google Sheets URL o Spreadsheet ID.');
      return;
    }

    setIsLookingUp(true);
    try {
      const meta = await fetchSpreadsheetMeta(accessToken, id);
      setLoadedMeta(meta);
      setSelectedTab(meta.tabs[0]?.title ?? '');
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        onAuthExpired();
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Hindi ma-load ang Google Sheet. Siguraduhing may access ka dito.';
      setLookupError(message);
    } finally {
      setIsLookingUp(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Connect Google Sheet
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Gumawa ng bagong formatted attendance sheet o i-connect ang existing spreadsheet mo.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span className="flex items-center gap-1.5">
              <X className="h-3.5 w-3.5" /> Back to Sheet
            </span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Create New Attendance Sheet */}
        <form
          onSubmit={handleCreateSubmit}
          className="flex flex-col rounded-xl border border-slate-200 bg-white p-6"
        >
          <div className="flex items-center gap-2.5 text-slate-900">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-[#146C43]">
              <FilePlus2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Create New Sheet</h2>
              <p className="text-xs text-slate-500">
                Auto-formatted na may frozen NAME at merged Date header.
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="sheet-title" className="block text-xs font-semibold text-slate-700">
                Spreadsheet Title
              </label>
              <input
                id="sheet-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                required
                placeholder="Attendance Monitoring"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="tab-title" className="block text-xs font-semibold text-slate-700">
                  Sheet Tab Name
                </label>
                <input
                  id="tab-title"
                  type="text"
                  value={newTabTitle}
                  onChange={(e) => setNewTabTitle(e.target.value)}
                  required
                  placeholder="Attendance"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
                />
              </div>
              <div>
                <label htmlFor="date-picker" className="block text-xs font-semibold text-slate-700">
                  First Date Picker
                </label>
                <input
                  id="date-picker"
                  type="date"
                  value={initialDateIso}
                  onChange={(e) => handleDatePickerChange(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
                />
              </div>
            </div>

            <div>
              <label htmlFor="date-label" className="block text-xs font-semibold text-slate-700">
                First Date Header Label
              </label>
              <input
                id="date-label"
                type="text"
                value={initialDateCustom}
                onChange={(e) => setInitialDateCustom(e.target.value)}
                placeholder="DECEMBER 24, 2026"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 outline-none transition-colors focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
              />
            </div>

            <div>
              <label htmlFor="initial-names" className="block text-xs font-semibold text-slate-700">
                Initial Names (Optional, one per line)
              </label>
              <textarea
                id="initial-names"
                rows={4}
                value={initialNamesRaw}
                onChange={(e) => setInitialNamesRaw(e.target.value)}
                placeholder={'JAYVEE REYES\nMARIA SANTOS\n...'}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
              />
            </div>
          </div>

          <div className="mt-6 pt-2">
            <button
              type="submit"
              disabled={isBusy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#146C43] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5132] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#146C43] disabled:opacity-60"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FilePlus2 className="h-4 w-4" />
              )}
              Create Formatted Google Sheet
            </button>
          </div>
        </form>

        {/* Connect Existing Google Sheet */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2.5 text-slate-900">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Link2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Connect Existing Sheet</h2>
              <p className="text-xs text-slate-500">
                I-paste ang link o Spreadsheet ID ng iyong Google Sheet.
              </p>
            </div>
          </div>

          <form onSubmit={handleLookupSheet} className="mt-6 space-y-4">
            <div>
              <label htmlFor="sheet-url" className="block text-xs font-semibold text-slate-700">
                Google Sheet URL or Spreadsheet ID
              </label>
              <input
                id="sheet-url"
                type="text"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                required
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
              />
            </div>

            <button
              type="submit"
              disabled={isLookingUp || isBusy}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60"
            >
              {isLookingUp ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              Load Sheet Tabs
            </button>
          </form>

          {lookupError && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-800">
              {lookupError}
            </div>
          )}

          {loadedMeta && (
            <div className="mt-6 space-y-4 border-t border-slate-200 pt-5">
              <div>
                <p className="text-xs font-medium text-slate-500">Found Spreadsheet</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">{loadedMeta.title}</p>
              </div>

              <div>
                <label htmlFor="select-tab" className="block text-xs font-semibold text-slate-700">
                  Choose Sheet Tab
                </label>
                <select
                  id="select-tab"
                  value={selectedTab}
                  onChange={(e) => setSelectedTab(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
                >
                  {loadedMeta.tabs.map((tab) => (
                    <option key={tab.sheetId} value={tab.title}>
                      {tab.title} ({tab.rowCount} rows × {tab.columnCount} cols)
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={!selectedTab || isBusy}
                onClick={() => onConnect(loadedMeta.spreadsheetId, selectedTab)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B2545] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A6E] disabled:opacity-60"
              >
                Open Attendance App
                <ArrowRight className="h-4 w-4 text-[#E6BA48]" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
