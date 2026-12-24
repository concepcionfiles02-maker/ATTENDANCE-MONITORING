import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FilePlus2,
  Link2,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import {
  extractSpreadsheetId,
  fetchSpreadsheetMeta,
  formatDateHeader,
} from '../lib/sheetsApi';
import { SpreadsheetMeta } from '../types/attendance';

export interface ActiveSheetSummary {
  spreadsheetTitle: string;
  sheetTitle: string;
  spreadsheetUrl: string;
  memberCount: number;
  dateCount: number;
}

interface SheetSetupPanelProps {
  accessToken: string;
  activeSheet?: ActiveSheetSummary | null;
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

const INPUT_CLASS =
  'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1C33] outline-none transition-colors focus:border-[#133A6E] focus:ring-2 focus:ring-[#133A6E]/15';

export const SheetSetupPanel: React.FC<SheetSetupPanelProps> = ({
  accessToken,
  activeSheet,
  onConnect,
  onCreateRequest,
  onAuthExpired,
  onClose,
  isBusy,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  // When a primary sheet is already connected, keep Create New Sheet collapsed to avoid accidental duplicates
  const [showCreateForm, setShowCreateForm] = useState(!activeSheet);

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

  const createFormContent = (
    <form onSubmit={handleCreateSubmit} className="space-y-4">
      {activeSheet && (
        <div className="rounded-lg border border-[#D9C077] bg-[#FBF4DF] px-3.5 py-2.5 text-xs leading-relaxed text-[#5C4305]">
          Paalala: May active sheet ka na ({activeSheet.spreadsheetTitle}). Gagawa ito ng hiwalay at
          bagong Google Sheet file sa Drive mo — gamitin lang ito kung kailangan talaga ng bago.
        </div>
      )}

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
          className={INPUT_CLASS}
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
            className={INPUT_CLASS}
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
            className={INPUT_CLASS}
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
          className={`${INPUT_CLASS} font-mono uppercase`}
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
          className={INPUT_CLASS}
        />
      </div>

      <div className="pt-2">
        <button
          type="submit"
          disabled={isBusy}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B2545] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B2545] disabled:opacity-60"
        >
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#F5D67B]" />
          ) : (
            <FilePlus2 className="h-4 w-4 text-[#F5D67B]" />
          )}
          Create Formatted Google Sheet
        </button>
      </div>
    </form>
  );

  const connectExistingCard = (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex items-center gap-2.5 text-[#0B2545]">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EBF1FA] text-[#133A6E]">
          <Link2 className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold">
            {activeSheet ? 'Switch / Connect Existing Sheet' : 'Connect Existing Sheet'}
          </h2>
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
            className={INPUT_CLASS}
          />
        </div>

        <button
          type="submit"
          disabled={isLookingUp || isBusy}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#133A6E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B2545] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#133A6E] disabled:opacity-60"
        >
          {isLookingUp ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#F5D67B]" />
          ) : (
            <Link2 className="h-4 w-4 text-[#F5D67B]" />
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
            <p className="mt-0.5 text-sm font-semibold text-[#0B2545]">{loadedMeta.title}</p>
          </div>

          <div>
            <label htmlFor="select-tab" className="block text-xs font-semibold text-slate-700">
              Choose Sheet Tab
            </label>
            <select
              id="select-tab"
              value={selectedTab}
              onChange={(e) => setSelectedTab(e.target.value)}
              className={INPUT_CLASS}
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
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C9971C] px-4 py-2.5 text-sm font-semibold text-[#0B2545] transition-colors hover:bg-[#B58616] disabled:opacity-60"
          >
            {activeSheet ? 'Switch to This Sheet' : 'Open Attendance App'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );

  // Returning user with a locked primary Google Sheet
  if (activeSheet) {
    return (
      <div className="mx-auto max-w-3xl px-2 py-4 sm:px-4 sm:py-6">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0B2545]">Google Sheet</h1>
            <p className="mt-1 text-sm text-slate-600">
              Naka-set na ang primary Google Sheet mo para hindi ka makagawa ng maraming duplicate file.
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0B2545] transition-colors hover:bg-slate-50"
            >
              <span className="flex items-center gap-1.5">
                <X className="h-3.5 w-3.5" /> Back to Encode
              </span>
            </button>
          )}
        </div>

        <div className="space-y-5">
          {/* Active Primary Sheet Card */}
          <div className="rounded-xl border border-[#D9C077] bg-white p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0B2545] text-[#F5D67B]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#8A650A]">
                    <Lock className="h-3 w-3" />
                    Your Primary Google Sheet (Auto-Loaded)
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[#0B2545]">
                    {activeSheet.spreadsheetTitle}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Tab: <span className="font-semibold text-[#0B2545]">{activeSheet.sheetTitle}</span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="font-mono tabular-nums">{activeSheet.memberCount} names</span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="font-mono tabular-nums">{activeSheet.dateCount} dates</span>
                  </p>
                </div>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-600">
              Automatic na itong bumubukas tuwing magsa-sign in ka sa account mo dito. Hindi na kailangan
              gumawa ng bagong Google Sheet kada open para manatiling iisa at organized ang records.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B2545] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#133A6E]"
                >
                  Back to Encode
                  <ArrowRight className="h-3.5 w-3.5 text-[#F5D67B]" />
                </button>
              )}
              <a
                href={activeSheet.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-[#F6F8FB] px-4 py-2 text-xs font-semibold text-[#133A6E] transition-colors hover:bg-[#EBF1FA]"
              >
                Open Google Sheet
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Switch / Connect Existing Sheet */}
          {connectExistingCard}

          {/* Collapsible Create New Sheet (hidden by default so users don't accidentally create duplicates) */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              aria-expanded={showCreateForm}
              className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition-colors hover:bg-slate-50/80"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FBF4DF] text-[#8A650A]">
                  <FilePlus2 className="h-4 w-4" />
                </div>
                <div>
                  <span className="block text-sm font-semibold text-[#0B2545]">
                    + Create a separate new sheet
                  </span>
                  <span className="block text-xs text-slate-500">
                    Optional — buksan lang kung kailangan talaga ng panibagong Google Sheet file.
                  </span>
                </div>
              </div>
              {showCreateForm ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
              )}
            </button>

            {showCreateForm && (
              <div className="border-t border-slate-200 px-6 pb-6 pt-5">{createFormContent}</div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // First-time user setup (no primary sheet connected yet)
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0B2545]">
            Connect Google Sheet
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            First-time setup lang ito. Kapag na-create o na-connect mo na ang Google Sheet mo, automatic
            na iyon ang bubukas sa susunod mong pag-log in.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0B2545] transition-colors hover:bg-slate-50"
          >
            <span className="flex items-center gap-1.5">
              <X className="h-3.5 w-3.5" /> Back to Sheet
            </span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Create New Attendance Sheet */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-6 flex items-center gap-2.5 text-[#0B2545]">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FBF4DF] text-[#8A650A]">
              <FilePlus2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Create New Sheet</h2>
              <p className="text-xs text-slate-500">
                Auto-formatted na may frozen NAME at merged Date header.
              </p>
            </div>
          </div>
          {createFormContent}
        </div>

        {/* Connect Existing Google Sheet */}
        {connectExistingCard}
      </div>
    </div>
  );
};
