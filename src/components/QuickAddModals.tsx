import React, { useState, useEffect } from 'react';
import { CalendarPlus, Edit3, LayoutGrid, UserPlus, X } from 'lucide-react';
import { formatDateHeader } from '../lib/sheetsApi';

interface AddDateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (dateLabel: string) => void;
}

export const AddDateModal: React.FC<AddDateModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [dateIso, setDateIso] = useState(todayIso);
  const [label, setLabel] = useState(formatDateHeader(todayIso));

  useEffect(() => {
    if (isOpen) {
      const now = new Date().toISOString().slice(0, 10);
      setDateIso(now);
      setLabel(formatDateHeader(now));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onSubmit(label.trim().toUpperCase());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <CalendarPlus className="h-5 w-5 text-[#0B2545]" />
            <h2 className="text-base font-semibold text-slate-900">Add Date Column</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-xs leading-relaxed text-slate-600">
            Idadagdag ito sa pinakanan ng iyong Google Sheet na may merged Date header at{' '}
            <span className="font-mono font-semibold text-slate-800">GATHERING</span> /{' '}
            <span className="font-mono font-semibold text-slate-800">VIA</span> sa ilalim.
          </p>
          <div>
            <label htmlFor="add-date-iso" className="block text-xs font-semibold text-slate-700">
              Pick Date
            </label>
            <input
              id="add-date-iso"
              type="date"
              value={dateIso}
              onChange={(e) => {
                setDateIso(e.target.value);
                if (e.target.value) setLabel(formatDateHeader(e.target.value));
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15"
            />
          </div>
          <div>
            <label htmlFor="add-date-label" className="block text-xs font-semibold text-slate-700">
              Column Header Text
            </label>
            <input
              id="add-date-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              required
              placeholder="DECEMBER 24, 2026"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#0B2545] px-4 py-2 text-sm font-semibold text-white hover:bg-[#133A6E]"
          >
            Continue
          </button>
        </div>
      </form>
    </div>
  );
};

interface AddMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (names: string[]) => void;
}

export const AddMembersModal: React.FC<AddMembersModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [rawNames, setRawNames] = useState('');

  useEffect(() => {
    if (isOpen) setRawNames('');
  }, [isOpen]);

  if (!isOpen) return null;

  const parsedNames = rawNames
    .split('\n')
    .map((n) => n.trim().toUpperCase())
    .filter(Boolean);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedNames.length === 0) return;
    onSubmit(parsedNames);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-5 w-5 text-[#0B2545]" />
            <h2 className="text-base font-semibold text-slate-900">Add Name(s)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-6 py-5">
          <p className="text-xs leading-relaxed text-slate-600">
            Maglagay ng isa o higit pang pangalan (isang pangalan bawat linya). Idadagdag ito sa
            fixed <span className="font-mono font-semibold text-slate-800">NAME</span> column.
          </p>
          <textarea
            rows={6}
            value={rawNames}
            onChange={(e) => setRawNames(e.target.value)}
            required
            placeholder={'JAYVEE REYES\nMARIA SANTOS\n...'}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15"
          />
          <p className="font-mono text-xs text-slate-500">
            {parsedNames.length} name(s) ready to add
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={parsedNames.length === 0}
            className="rounded-lg bg-[#0B2545] px-4 py-2 text-sm font-semibold text-white hover:bg-[#133A6E] disabled:opacity-50"
          >
            Continue
          </button>
        </div>
      </form>
    </div>
  );
};

interface RenameDateModalProps {
  isOpen: boolean;
  currentLabel: string;
  onClose: () => void;
  onSubmit: (newLabel: string) => void;
}

export const RenameDateModal: React.FC<RenameDateModalProps> = ({
  isOpen,
  currentLabel,
  onClose,
  onSubmit,
}) => {
  const [label, setLabel] = useState(currentLabel);

  useEffect(() => {
    if (isOpen) setLabel(currentLabel);
  }, [isOpen, currentLabel]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onSubmit(label.trim().toUpperCase());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Edit3 className="h-5 w-5 text-[#0B2545]" />
            <h2 className="text-base font-semibold text-slate-900">Rename Date Header</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5">
          <label htmlFor="rename-date-label" className="block text-xs font-semibold text-slate-700">
            New Header Text
          </label>
          <input
            id="rename-date-label"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            required
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 outline-none focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#0B2545] px-4 py-2 text-sm font-semibold text-white hover:bg-[#133A6E]"
          >
            Continue
          </button>
        </div>
      </form>
    </div>
  );
};

interface InitializeTabModalProps {
  isOpen: boolean;
  sheetTitle: string;
  onClose: () => void;
  onSubmit: (dateLabel: string, initialNames: string[]) => void;
}

export const InitializeTabModal: React.FC<InitializeTabModalProps> = ({
  isOpen,
  sheetTitle,
  onClose,
  onSubmit,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [dateIso, setDateIso] = useState(todayIso);
  const [label, setLabel] = useState(formatDateHeader(todayIso));
  const [namesRaw, setNamesRaw] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const names = namesRaw
      .split('\n')
      .map((n) => n.trim().toUpperCase())
      .filter(Boolean);
    onSubmit(label.trim().toUpperCase(), names);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="h-5 w-5 text-[#0B2545]" />
            <h2 className="text-base font-semibold text-slate-900">Setup Tab: {sheetTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-xs leading-relaxed text-slate-600">
            Ilalagay ang frozen <span className="font-mono font-semibold">NAME</span> header at
            unang merged Date column (<span className="font-mono font-semibold">GATHERING</span> |{' '}
            <span className="font-mono font-semibold">VIA</span>).
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">First Date</label>
              <input
                type="date"
                value={dateIso}
                onChange={(e) => {
                  setDateIso(e.target.value);
                  if (e.target.value) setLabel(formatDateHeader(e.target.value));
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#133A6E]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Header Text</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase outline-none focus:border-[#133A6E]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Starting Names (Optional, one per line)
            </label>
            <textarea
              rows={4}
              value={namesRaw}
              onChange={(e) => setNamesRaw(e.target.value)}
              placeholder={'JAYVEE REYES\n...'}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-[#133A6E]"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#0B2545] px-4 py-2 text-sm font-semibold text-white hover:bg-[#133A6E]"
          >
            Continue
          </button>
        </div>
      </form>
    </div>
  );
};
