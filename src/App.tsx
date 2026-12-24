import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import appLogo from './assets/images/gathering_attendance_logo_1798110656257.jpg';
import {
  CalendarPlus,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  TableProperties,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  clearCachedToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/auth';
import {
  appendDateColumn,
  appendMemberRows,
  applyBatchCellUpdates,
  createAttendanceSpreadsheet,
  deleteDateColumn,
  deleteMemberRow,
  encodeBatchAttendance,
  exportMatrixToCsv,
  initializeSheetHeaders,
  readAttendanceSheet,
  renameDateHeader,
} from './lib/sheetsApi';
import {
  ActiveConnection,
  AttendanceMatrix,
  CellField,
  DateColumn,
  MemberRow,
  PendingEdit,
  compareDateColumnsChrono,
  compareNamesAlpha,
  normalizeTextKey,
} from './types/attendance';
import { SignedOutLanding } from './components/SignedOutLanding';
import { SheetSetupPanel } from './components/SheetSetupPanel';
import { EncodeSubmissionPayload, EncodeView } from './components/EncodeView';
import { PreviewView } from './components/PreviewView';
import { MasterlistView } from './components/MasterlistView';
import { AttendanceGrid } from './components/AttendanceGrid';
import { SummaryView } from './components/SummaryView';
import { ConfirmModal } from './components/ConfirmModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  AddDateModal,
  AddMembersModal,
  InitializeTabModal,
  RenameDateModal,
} from './components/QuickAddModals';

const CONNECTION_STORAGE_PREFIX = 'gathering_attendance_active_sheet_v2_';

type ViewMode = 'encode' | 'preview' | 'summary' | 'masterlist' | 'setup';

interface ConfirmState {
  title: string;
  description: string;
  items?: string[];
  confirmLabel: string;
  tone: 'primary' | 'danger';
  action: () => Promise<void>;
}

interface NoticeBanner {
  type: 'success' | 'error';
  message: string;
}

function getUserConnectionKey(uid: string): string {
  return `${CONNECTION_STORAGE_PREFIX}${uid}`;
}

function loadSavedConnection(uid: string): ActiveConnection | null {
  try {
    const raw = localStorage.getItem(getUserConnectionKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveConnection>;
    if (parsed.spreadsheetId && parsed.sheetTitle) {
      return {
        spreadsheetId: parsed.spreadsheetId,
        sheetTitle: parsed.sheetTitle,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveConnection(uid: string, conn: ActiveConnection) {
  try {
    localStorage.setItem(getUserConnectionKey(uid), JSON.stringify(conn));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  // Auth state
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Sheet & UI state (scoped per signed-in Google user)
  const [connection, setConnection] = useState<ActiveConnection | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('setup');
  const [matrix, setMatrix] = useState<AttendanceMatrix | null>(null);
  const [isLoadingSheet, setIsLoadingSheet] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [notice, setNotice] = useState<NoticeBanner | null>(null);

  // Jump-to-encode prefill from Preview
  const [encodePrefillDate, setEncodePrefillDate] = useState<string | undefined>(undefined);
  const [encodePrefillGathering, setEncodePrefillGathering] = useState<string | undefined>(
    undefined
  );

  // Filters & staged edits (Summary Report matrix)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('ALL');
  const [pendingEdits, setPendingEdits] = useState<Record<string, PendingEdit>>({});

  // Modals
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [showAddDateModal, setShowAddDateModal] = useState(false);
  const [showAddMembersModal, setShowAddMembersModal] = useState(false);
  const [showInitModal, setShowInitModal] = useState(false);
  const [renameTarget, setRenameTarget] = useState<DateColumn | null>(null);

  const handleAuthExpired = useCallback(() => {
    clearCachedToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice('Nag-expire ang Google session mo. Mag-sign in ulit para magpatuloy.');
  }, []);

  const loadMatrix = useCallback(
    async (
      accessToken: string,
      spreadsheetId: string,
      sheetTitle: string,
      nextView?: ViewMode,
      ownerUid?: string
    ) => {
      setIsLoadingSheet(true);
      setNotice(null);
      try {
        const data = await readAttendanceSheet(accessToken, spreadsheetId, sheetTitle);
        setMatrix(data);
        setPendingEdits({});
        setSelectedDateFilter('ALL');
        const nextConn = { spreadsheetId: data.spreadsheetId, sheetTitle: data.sheetTitle };
        setConnection(nextConn);
        const uidToSave = ownerUid ?? user?.uid;
        if (uidToSave) {
          saveConnection(uidToSave, nextConn);
        }
        if (nextView) {
          setViewMode(nextView);
        }
      } catch (err: unknown) {
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          handleAuthExpired();
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Hindi ma-read ang Google Sheet. Suriin ang URL o access permissions.';
        setNotice({ type: 'error', message });
        setViewMode('setup');
      } finally {
        setIsLoadingSheet(false);
      }
    },
    [handleAuthExpired, user]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        const saved = loadSavedConnection(signedInUser.uid);
        setConnection(saved);
        setViewMode(saved ? 'encode' : 'setup');
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setConnection(null);
        setMatrix(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Automatically load this Google user's saved sheet right after signing in
  useEffect(() => {
    if (token && !needsAuth && connection && !matrix && !isLoadingSheet) {
      loadMatrix(token, connection.spreadsheetId, connection.sheetTitle, 'encode');
    }
  }, [token, needsAuth, connection, matrix, isLoadingSheet, loadMatrix]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        const userSavedConn = loadSavedConnection(result.user.uid);
        setToken(result.accessToken);
        setUser(result.user);
        setConnection(userSavedConn);
        setMatrix(null);
        setPendingEdits({});
        setNeedsAuth(false);
        if (userSavedConn) {
          await loadMatrix(
            result.accessToken,
            userSavedConn.spreadsheetId,
            userSavedConn.sheetTitle,
            'encode',
            result.user.uid
          );
        } else {
          setViewMode('setup');
        }
      }
    } catch (err: unknown) {
      console.error('Login failed:', err);
      const code = (err as { code?: string })?.code ?? '';
      const msg = err instanceof Error ? err.message : '';
      if (code === 'auth/unauthorized-domain') {
        setAuthNotice(
          `Hindi pa naka-allow ang domain na ito (${window.location.hostname}) sa Firebase Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice('Na-block ng browser ang pop-up window. I-allow ang pop-ups sa site na ito at subukan ulit.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('Sinara ang Google Sign-In window bago matapos. Subukan ulit.');
      } else if (code) {
        setAuthNotice(`Google Sign-In error (${code}): ${msg}`);
      } else {
        setAuthNotice(msg || 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setMatrix(null);
    setConnection(null);
    setPendingEdits({});
    setNotice(null);
    setToken(null);
    setUser(null);
    setViewMode('setup');
    setNeedsAuth(true);
  };

  const stageEdit = useCallback(
    (edit: {
      rowIndex: number;
      colIndex: number;
      field: CellField;
      memberName: string;
      dateLabel: string;
      oldValue: string;
      newValue: string;
    }) => {
      const key = `${edit.rowIndex}:${edit.colIndex}`;
      setPendingEdits((prev) => {
        const next = { ...prev };
        if (edit.newValue === edit.oldValue.trim().toUpperCase()) {
          delete next[key];
        } else {
          next[key] = { ...edit, key };
        }
        return next;
      });
    },
    []
  );

  const pendingList = useMemo(() => Object.values(pendingEdits), [pendingEdits]);

  const filteredMembers = useMemo(() => {
    if (!matrix) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? matrix.members.filter((m) => m.name.toLowerCase().includes(q))
      : [...matrix.members];
    return list.sort((a, b) => compareNamesAlpha(a.name, b.name));
  }, [matrix, searchQuery]);

  const chronologicalDates = useMemo(() => {
    if (!matrix) return [];
    return [...matrix.dates].sort(compareDateColumnsChrono);
  }, [matrix]);

  const visibleDates = useMemo(() => {
    if (selectedDateFilter === 'ALL') return chronologicalDates;
    return chronologicalDates.filter((d) => String(d.colIndex) === selectedDateFilter);
  }, [chronologicalDates, selectedDateFilter]);

  const runConfirmAction = async () => {
    if (!confirmState) return;
    setIsMutating(true);
    setNotice(null);
    try {
      await confirmState.action();
      setConfirmState(null);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        setConfirmState(null);
        handleAuthExpired();
        return;
      }
      const message =
        err instanceof Error ? err.message : 'May error sa pag-update ng Google Sheet.';
      setNotice({ type: 'error', message });
      setConfirmState(null);
    } finally {
      setIsMutating(false);
    }
  };

  // Deduplicate names against current Masterlist before confirming
  const requestAddMasterlistNames = (candidateNames: string[], preSkipped: string[] = []) => {
    if (!token || !matrix) return;
    const existingSet = new Set(matrix.members.map((m) => normalizeTextKey(m.name)));
    const seen = new Set<string>();
    const uniqueNew: string[] = [];
    const duplicates: string[] = [...preSkipped];

    for (const raw of candidateNames) {
      const clean = normalizeTextKey(raw);
      if (!clean) continue;
      if (existingSet.has(clean) || seen.has(clean)) {
        duplicates.push(clean);
      } else {
        seen.add(clean);
        uniqueNew.push(clean);
      }
    }

    if (uniqueNew.length === 0) {
      setNotice({
        type: 'error',
        message: `Lahat ng pangalan ay nasa Masterlist na (${duplicates.length} duplicate blocked).`,
      });
      return;
    }

    const lastRow =
      matrix.members.length > 0
        ? Math.max(...matrix.members.map((m) => m.rowIndex))
        : 1;
    const startRowIndex = lastRow + 1;

    setConfirmState({
      title: `Add ${uniqueNew.length} Name(s) to Masterlist?`,
      description: `Idadagdag sa fixed NAME column ng "${matrix.sheetTitle}".${
        matrix.needsInitialization
          ? ' Automatic ding ilalagay ang NAME | DATE | GATHERING | VIA headers sa sheet.'
          : ''
      }${
        duplicates.length > 0 ? ` (${duplicates.length} duplicate name skipped automatically.)` : ''
      }`,
      items: uniqueNew,
      confirmLabel: 'Save to Masterlist',
      tone: 'primary',
      action: async () => {
        if (matrix.needsInitialization) {
          const todayLabel = new Date()
            .toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
            .toUpperCase();
          await initializeSheetHeaders(
            token,
            matrix.spreadsheetId,
            matrix.sheetId,
            matrix.sheetTitle,
            todayLabel,
            uniqueNew
          );
        } else {
          await appendMemberRows(
            token,
            matrix.spreadsheetId,
            matrix.sheetId,
            matrix.sheetTitle,
            startRowIndex,
            matrix.totalRows,
            uniqueNew
          );
        }
        await loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle);
        setNotice({
          type: 'success',
          message: `Saved ${uniqueNew.length} name(s) to Masterlist — makikita na sa View List!${
            duplicates.length > 0 ? ` (${duplicates.length} duplicate skipped.)` : ''
          }`,
        });
      },
    });
  };

  // Multi-select batch encode handler with confirmation modal
  const requestEncodeAttendance = (payload: EncodeSubmissionPayload) => {
    if (!token || !matrix) return;
    const items = [
      `Date: ${payload.dateLabel}${
        payload.shouldCreateDateColumn ? ' (creates new merged Date column)' : ' (existing column)'
      }`,
      `Gathering: ${payload.gathering} | Via: ${payload.via}`,
      ...payload.membersToEncode.map((m) => `${m.name} → ${payload.gathering} | ${payload.via}`),
    ];

    setConfirmState({
      title: `Save Attendance for ${payload.membersToEncode.length} Member(s)?`,
      description: `I-a-update ang "${matrix.spreadsheetTitle}" (${matrix.sheetTitle}).${
        payload.skippedDuplicateNames.length > 0
          ? ` ${payload.skippedDuplicateNames.length} duplicate entry skipped.`
          : ''
      }`,
      items,
      confirmLabel: 'Confirm & Save Attendance',
      tone: 'primary',
      action: async () => {
        await encodeBatchAttendance({
          accessToken: token,
          spreadsheetId: matrix.spreadsheetId,
          sheetId: matrix.sheetId,
          sheetTitle: matrix.sheetTitle,
          currentColCount: matrix.totalCols,
          targetColIndex: payload.targetColIndex,
          shouldCreateDateColumn: payload.shouldCreateDateColumn,
          dateLabel: payload.dateLabel,
          gathering: payload.gathering,
          via: payload.via,
          rowIndices: payload.membersToEncode.map((m) => m.rowIndex),
        });
        await loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle);
        setNotice({
          type: 'success',
          message: `Encoded ${payload.membersToEncode.length} attendee(s) for ${payload.dateLabel} (${payload.gathering} · ${payload.via}).`,
        });
      },
    });
  };

  const requestCreateSheet = (params: {
    title: string;
    tabTitle: string;
    initialDateLabel: string;
    initialNames: string[];
  }) => {
    if (!token) return;
    // Deduplicate initial names
    const seen = new Set<string>();
    const cleanNames = params.initialNames
      .map((n) => normalizeTextKey(n))
      .filter((n) => {
        if (!n || seen.has(n)) return false;
        seen.add(n);
        return true;
      });

    setConfirmState({
      title: 'Create New Attendance Google Sheet?',
      description: matrix
        ? `May active sheet ka na ("${matrix.spreadsheetTitle}"). Gagawa ito ng bago at hiwalay na Google Sheet na "${params.title}" (tab: "${params.tabTitle}") at iyon na ang magiging default mong sheet.`
        : `Gagawa ng bagong Google Sheet na "${params.title}" (tab: "${params.tabTitle}") na may frozen NAME column at merged Date header.`,
      items: [
        `Spreadsheet: ${params.title}`,
        `Tab: ${params.tabTitle}`,
        params.initialDateLabel
          ? `First Date Column: ${params.initialDateLabel} (GATHERING | VIA)`
          : 'First Date Column: None yet',
        `Initial Unique Names: ${cleanNames.length} row(s)`,
      ],
      confirmLabel: 'Create Sheet',
      tone: 'primary',
      action: async () => {
        const created = await createAttendanceSpreadsheet(token, {
          ...params,
          initialNames: cleanNames,
        });
        await loadMatrix(token, created.spreadsheetId, created.sheetTitle, 'encode');
        setNotice({
          type: 'success',
          message: `Created "${params.title}" and opened Encode view.`,
        });
      },
    });
  };

  const requestSavePendingEdits = () => {
    if (!token || !matrix || pendingList.length === 0) return;
    setConfirmState({
      title: `Save ${pendingList.length} Change(s) to Google Sheets?`,
      description: `I-a-update ang mga sumusunod na cell sa "${matrix.spreadsheetTitle}" (${matrix.sheetTitle}):`,
      items: pendingList.map(
        (e) =>
          `${e.memberName} · ${e.dateLabel} · ${e.field.toUpperCase()}: "${e.oldValue || 'empty'}" → "${e.newValue || 'empty'}"`
      ),
      confirmLabel: 'Save Changes',
      tone: 'primary',
      action: async () => {
        await applyBatchCellUpdates(token, matrix.spreadsheetId, matrix.sheetTitle, pendingList);
        await loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle);
        setNotice({
          type: 'success',
          message: `Saved ${pendingList.length} update(s) to Google Sheets.`,
        });
      },
    });
  };

  const requestAddDate = (dateLabel: string) => {
    if (!token || !matrix) return;
    const nextColIndex =
      matrix.dates.length > 0
        ? Math.max(...matrix.dates.map((d) => d.colIndex)) + 2
        : 1;

    setConfirmState({
      title: 'Add New Date Column?',
      description: `Idadagdag sa kanan ng "${matrix.sheetTitle}" ang bagong merged Date column na may GATHERING at VIA headers.`,
      items: [`Header: ${dateLabel}`, 'Sub-columns: GATHERING | VIA'],
      confirmLabel: 'Add Date Column',
      tone: 'primary',
      action: async () => {
        await appendDateColumn(
          token,
          matrix.spreadsheetId,
          matrix.sheetId,
          matrix.sheetTitle,
          nextColIndex,
          matrix.totalCols,
          dateLabel
        );
        await loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle);
        setNotice({ type: 'success', message: `Added date column "${dateLabel}".` });
      },
    });
  };

  const requestRenameDate = (dateCol: DateColumn, newLabel: string) => {
    if (!token || !matrix) return;
    setConfirmState({
      title: 'Rename Date Header?',
      description: `Babaguhin ang Date header sa "${matrix.sheetTitle}":`,
      items: [`"${dateCol.label}" → "${newLabel}"`],
      confirmLabel: 'Rename Header',
      tone: 'primary',
      action: async () => {
        await renameDateHeader(
          token,
          matrix.spreadsheetId,
          matrix.sheetTitle,
          dateCol.colIndex,
          newLabel
        );
        await loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle);
        setNotice({ type: 'success', message: `Renamed header to "${newLabel}".` });
      },
    });
  };

  const requestDeleteDate = (dateCol: DateColumn) => {
    if (!token || !matrix) return;
    setConfirmState({
      title: `Delete Date Column "${dateCol.label}"?`,
      description: `Permanenteng buburahin ang 2 columns (GATHERING at VIA) para sa "${dateCol.label}" sa iyong Google Sheet. Hindi na ito maibabalik.`,
      items: [`${dateCol.label} — GATHERING & VIA columns`],
      confirmLabel: 'Delete Date Column',
      tone: 'danger',
      action: async () => {
        await deleteDateColumn(token, matrix.spreadsheetId, matrix.sheetId, dateCol.colIndex);
        await loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle);
        setNotice({ type: 'success', message: `Deleted date column "${dateCol.label}".` });
      },
    });
  };

  const requestDeleteMember = (member: MemberRow) => {
    if (!token || !matrix) return;
    setConfirmState({
      title: `Remove "${member.name}" from Masterlist?`,
      description: `Permanenteng buburahin ang row ni "${member.name}" at lahat ng naka-record niyang attendance sa "${matrix.sheetTitle}".`,
      items: [`Row ${member.rowIndex + 1}: ${member.name}`],
      confirmLabel: 'Remove Row',
      tone: 'danger',
      action: async () => {
        await deleteMemberRow(token, matrix.spreadsheetId, matrix.sheetId, member.rowIndex);
        await loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle);
        setNotice({ type: 'success', message: `Removed "${member.name}".` });
      },
    });
  };

  const requestInitializeTab = (dateLabel: string, initialNames: string[]) => {
    if (!token || !matrix) return;
    const seen = new Set<string>();
    const cleanNames = initialNames
      .map((n) => normalizeTextKey(n))
      .filter((n) => {
        if (!n || seen.has(n)) return false;
        seen.add(n);
        return true;
      });

    setConfirmState({
      title: `Format "${matrix.sheetTitle}" as Attendance Matrix?`,
      description: `Isusulat ang frozen NAME header (A1:A2) at unang Date column sa Row 1–2 ng tab na "${matrix.sheetTitle}".`,
      items: [
        'A1:A2 merged → NAME',
        `B1:C1 merged → ${dateLabel}`,
        'B2 → GATHERING | C2 → VIA',
        `Starting Unique Names: ${cleanNames.length} row(s)`,
      ],
      confirmLabel: 'Initialize Headers',
      tone: 'primary',
      action: async () => {
        await initializeSheetHeaders(
          token,
          matrix.spreadsheetId,
          matrix.sheetId,
          matrix.sheetTitle,
          dateLabel,
          cleanNames
        );
        await loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle, 'encode');
        setNotice({ type: 'success', message: `Formatted "${matrix.sheetTitle}" successfully.` });
      },
    });
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB]">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-[#0B2545]" />
          Checking session...
        </div>
      </div>
    );
  }

  if (needsAuth || !token) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const navItems: Array<{
    key: ViewMode;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    requiresMatrix?: boolean;
  }> = [
    { key: 'encode', label: 'Encode', shortLabel: 'Encode', icon: ClipboardCheck, requiresMatrix: true },
    { key: 'preview', label: 'Preview', shortLabel: 'Preview', icon: Eye, requiresMatrix: true },
    { key: 'summary', label: 'Summary Report', shortLabel: 'Summary', icon: TableProperties, requiresMatrix: true },
    { key: 'masterlist', label: 'Masterlist', shortLabel: 'List', icon: Users, requiresMatrix: true },
    { key: 'setup', label: 'Sheets', shortLabel: 'Sheets', icon: FileSpreadsheet },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0B1C33]">
      {/* MCGI Royal Navy & Gold Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b-2 border-[#C9971C] bg-[#0B2545] text-white">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6">
          <div className="flex min-w-0 shrink-0 items-center gap-2.5">
            <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg ring-1 ring-[#F5D67B]/35">
              <img
                src={appLogo}
                alt="Gathering Attendance logo"
                className="h-full w-full scale-[1.12] object-cover"
              />
            </div>
            <span className="truncate whitespace-nowrap text-[15px] font-bold tracking-tight text-[#F5D67B] sm:text-base">
              Gathering Attendance
            </span>
          </div>

          {/* Desktop horizontal nav */}
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-200 md:flex">
            {navItems.map((item) => {
              const active = viewMode === item.key;
              const disabled = Boolean(item.requiresMatrix && !matrix);
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => setViewMode(item.key)}
                  className={`shrink-0 whitespace-nowrap border-b-2 py-1 text-sm transition-colors disabled:opacity-40 ${
                    active
                      ? 'border-[#F5D67B] font-semibold text-white'
                      : 'border-transparent hover:text-[#F5D67B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 sm:px-3"
              title={user?.email ?? 'Sign out'}
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area (extra bottom space on mobile for bottom nav bar) */}
      <main className="mx-auto max-w-[1600px] px-3.5 pb-24 pt-4 sm:px-6 sm:py-5 md:pb-8">
        {notice && (
          <div
            className={`mb-4 flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-sm ${
              notice.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-[#D9C077] bg-[#FBF4DF] text-[#5C4305]'
            }`}
          >
            <span>{notice.message}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="rounded p-1 hover:bg-black/5"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {viewMode === 'setup' ? (
          <SheetSetupPanel
            accessToken={token}
            activeSheet={
              matrix
                ? {
                    spreadsheetTitle: matrix.spreadsheetTitle,
                    sheetTitle: matrix.sheetTitle,
                    spreadsheetUrl: matrix.spreadsheetUrl,
                    memberCount: matrix.members.length,
                    dateCount: matrix.dates.length,
                  }
                : null
            }
            onConnect={(spreadsheetId, sheetTitle) =>
              loadMatrix(token, spreadsheetId, sheetTitle, 'encode')
            }
            onCreateRequest={requestCreateSheet}
            onAuthExpired={handleAuthExpired}
            onClose={matrix ? () => setViewMode('encode') : undefined}
            isBusy={isMutating || isLoadingSheet}
          />
        ) : isLoadingSheet ? (
          <div className="space-y-4">
            <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-200/80" />
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="h-16 animate-pulse border-b border-slate-200 bg-slate-100" />
              {[0, 1, 2, 3, 4, 5].map((r) => (
                <div
                  key={r}
                  className="h-10 animate-pulse border-b border-slate-100 bg-white"
                />
              ))}
            </div>
          </div>
        ) : matrix ? (
          <div className="space-y-5">
            {/* Compact connected sheet context strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-[#0B2545]">{matrix.spreadsheetTitle}</span>
                <span aria-hidden="true">·</span>
                <span>Tab: {matrix.sheetTitle}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{matrix.members.length} names</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{matrix.dates.length} dates</span>
                <span aria-hidden="true">·</span>
                <a
                  href={matrix.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#133A6E] hover:underline"
                >
                  Open Google Sheet
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="flex w-full items-center gap-2 sm:w-auto">
                <button
                  type="button"
                  onClick={() => loadMatrix(token, matrix.spreadsheetId, matrix.sheetTitle)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:flex-initial sm:py-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => exportMatrixToCsv(matrix)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:flex-initial sm:py-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
            </div>

            {viewMode === 'encode' && (
              <EncodeView
                key={`${encodePrefillDate ?? 'auto'}-${encodePrefillGathering ?? 'default'}`}
                matrix={matrix}
                initialDateLabel={encodePrefillDate}
                initialGathering={encodePrefillGathering}
                onRequestEncode={requestEncodeAttendance}
                onRequestAddMasterlistNames={requestAddMasterlistNames}
                onGoToPreview={() => setViewMode('preview')}
                onRequestInitialize={() => setShowInitModal(true)}
              />
            )}

            {viewMode === 'preview' && (
              <PreviewView
                matrix={matrix}
                onJumpToEncode={(dateLabel, gathering) => {
                  setEncodePrefillDate(dateLabel);
                  setEncodePrefillGathering(gathering);
                  setViewMode('encode');
                }}
              />
            )}

            {viewMode === 'masterlist' && (
              <MasterlistView
                matrix={matrix}
                onRequestAddNames={requestAddMasterlistNames}
                onRequestDeleteMember={requestDeleteMember}
              />
            )}

            {viewMode === 'summary' && (
              <div className="space-y-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <h1 className="text-xl font-bold tracking-tight text-[#0B2545]">
                      Summary Report
                    </h1>
                    <p className="mt-1 text-xs text-slate-500">
                      Fixed NAME column sa kaliwa at tuloy-tuloy na DATE columns pakanan (GATHERING | VIA).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {pendingList.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPendingEdits({})}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Discard ({pendingList.length})
                        </button>
                        <button
                          type="button"
                          onClick={requestSavePendingEdits}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#C9971C] px-3.5 py-2 text-xs font-semibold text-[#0B2545] transition-colors hover:bg-[#B58616]"
                        >
                          <Save className="h-3.5 w-3.5" />
                          Save Edits ({pendingList.length})
                        </button>
                      </>
                    )}

                    {!matrix.needsInitialization && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowAddMembersModal(true)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B2545] transition-colors hover:bg-[#EBF1FA]"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-[#133A6E]" />
                          Add Name
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAddDateModal(true)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0B2545] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#133A6E]"
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-[#F5D67B]" />
                          Add Date
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {!matrix.needsInitialization && (
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full max-w-xs">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search member name..."
                        className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#133A6E]"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <label htmlFor="date-filter" className="text-xs font-medium text-slate-500">
                        View Date:
                      </label>
                      <select
                        id="date-filter"
                        value={selectedDateFilter}
                        onChange={(e) => setSelectedDateFilter(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-[#0B2545] outline-none focus:border-[#133A6E]"
                      >
                        <option value="ALL">All Dates ({chronologicalDates.length})</option>
                        {chronologicalDates.map((d) => (
                          <option key={d.colIndex} value={String(d.colIndex)}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <AttendanceGrid
                  matrix={matrix}
                  filteredMembers={filteredMembers}
                  visibleDates={visibleDates}
                  pendingEdits={pendingEdits}
                  onStageEdit={stageEdit}
                  onRequestAddDate={() => setShowAddDateModal(true)}
                  onRequestAddMember={() => setShowAddMembersModal(true)}
                  onRequestRenameDate={(col) => setRenameTarget(col)}
                  onRequestDeleteDate={requestDeleteDate}
                  onRequestDeleteMember={requestDeleteMember}
                  onRequestInitialize={() => setShowInitModal(true)}
                />

                {!matrix.needsInitialization && <SummaryView matrix={matrix} />}
              </div>
            )}
          </div>
        ) : (
          <SheetSetupPanel
            accessToken={token}
            onConnect={(spreadsheetId, sheetTitle) =>
              loadMatrix(token, spreadsheetId, sheetTitle, 'encode')
            }
            onCreateRequest={requestCreateSheet}
            onAuthExpired={handleAuthExpired}
            isBusy={isMutating || isLoadingSheet}
          />
        )}
      </main>

      {/* Dialogs */}
      <AddDateModal
        isOpen={showAddDateModal}
        onClose={() => setShowAddDateModal(false)}
        onSubmit={requestAddDate}
      />

      <AddMembersModal
        isOpen={showAddMembersModal}
        onClose={() => setShowAddMembersModal(false)}
        onSubmit={(names) => requestAddMasterlistNames(names)}
      />

      <RenameDateModal
        isOpen={Boolean(renameTarget)}
        currentLabel={renameTarget?.label ?? ''}
        onClose={() => setRenameTarget(null)}
        onSubmit={(newLabel) => {
          if (renameTarget) requestRenameDate(renameTarget, newLabel);
        }}
      />

      <InitializeTabModal
        isOpen={showInitModal}
        sheetTitle={matrix?.sheetTitle ?? ''}
        onClose={() => setShowInitModal(false)}
        onSubmit={requestInitializeTab}
      />

      <ConfirmModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        items={confirmState?.items}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        isBusy={isMutating}
        onConfirm={runConfirmAction}
        onCancel={() => {
          if (!isMutating) setConfirmState(null);
        }}
      />
      <OfflineIndicator />

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t-2 border-[#C9971C] bg-[#0B2545] pb-[env(safe-area-inset-bottom)] text-slate-300 shadow-[0_-4px_16px_rgba(11,37,69,0.18)] md:hidden"
      >
        <div className="grid grid-cols-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = viewMode === item.key;
            const disabled = Boolean(item.requiresMatrix && !matrix);
            return (
              <button
                key={`mobile-${item.key}`}
                type="button"
                disabled={disabled}
                onClick={() => setViewMode(item.key)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-medium transition-colors disabled:opacity-35 ${
                  active ? 'bg-white/10 font-semibold text-[#F5D67B]' : 'text-slate-300 active:bg-white/10'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
