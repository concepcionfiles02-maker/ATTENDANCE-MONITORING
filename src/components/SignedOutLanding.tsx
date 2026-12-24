import React from 'react';
import { ArrowRight, Columns3, Lock, TableProperties } from 'lucide-react';
import appLogo from '../assets/images/gathering_attendance_logo_1798110656257.jpg';
import { PWAInstallButton } from './PWAInstallButton';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0B1C33]">
      <header className="border-b-2 border-[#C9971C] bg-[#0B2545] text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg ring-1 ring-[#F5D67B]/35 sm:h-9 sm:w-9">
              <img
                src={appLogo}
                alt="Gathering Attendance logo"
                className="h-full w-full scale-[1.12] object-cover"
              />
            </div>
            <span className="truncate whitespace-nowrap text-base font-bold tracking-tight text-[#F5D67B] sm:text-lg">
              Gathering Attendance
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <PWAInstallButton variant="header" />
            <span className="hidden whitespace-nowrap text-sm text-slate-200 sm:inline">
              Google Sheets Sync
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16 lg:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h1 className="max-w-xl text-balance text-3xl font-bold tracking-tight text-[#0B2545] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
              Attendance Monitoring Connected to Google Sheets
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600">
              Mabilis mag-encode ng pagkakatipon gamit ang Masterlist multi-select, duplicate
              protection, preview history, at auto-synced{' '}
              <span className="font-semibold text-[#0B2545]">Summary Report</span> sa iyong Google
              Sheets.
            </p>

            <div className="mt-8 flex flex-col items-start gap-3">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              <p className="text-xs text-slate-500">
                Connects with permission to your Google Sheets to read and update attendance logs.
              </p>

              {notice && (
                <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
                  {notice}
                </div>
              )}
            </div>

            <dl className="mt-12 grid grid-cols-1 gap-6 border-t border-slate-200 pt-8 sm:grid-cols-3">
              <div>
                <dt className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
                  <Lock className="h-4 w-4 text-[#C9971C]" />
                  Masterlist
                </dt>
                <dd className="mt-1 text-xs leading-relaxed text-slate-600">
                  Multi-select list at automatic duplicate blocking.
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
                  <Columns3 className="h-4 w-4 text-[#C9971C]" />
                  Date Pairs
                </dt>
                <dd className="mt-1 text-xs leading-relaxed text-slate-600">
                  Merged Date header na may Gathering at Via sa ilalim.
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
                  <TableProperties className="h-4 w-4 text-[#C9971C]" />
                  Summary
                </dt>
                <dd className="mt-1 text-xs leading-relaxed text-slate-600">
                  Full horizontal report at count per pagkakatipon.
                </dd>
              </div>
            </dl>
          </div>

          {/* Structural schema preview (no fake member records) */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                <span className="font-semibold text-[#0B2545]">Summary Report Structure</span>
                <span className="flex items-center gap-1 font-mono text-[11px] text-slate-500">
                  Scroll right <ArrowRight className="h-3 w-3" />
                </span>
              </div>
              <div className="overflow-x-auto p-5">
                <table className="w-full min-w-[500px] border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr>
                      <th
                        rowSpan={2}
                        className="w-40 border border-slate-300 border-b-2 border-b-[#C9971C] bg-[#0B2545] px-3 py-2.5 text-center font-semibold tracking-wide text-[#F5D67B]"
                      >
                        NAME
                      </th>
                      <th
                        colSpan={2}
                        className="border border-slate-300 bg-[#133A6E] px-3 py-2 text-center font-semibold tracking-wide text-white"
                      >
                        DATE 1
                      </th>
                      <th
                        colSpan={2}
                        className="border border-slate-300 bg-[#133A6E]/90 px-3 py-2 text-center font-semibold tracking-wide text-white"
                      >
                        DATE 2
                      </th>
                    </tr>
                    <tr>
                      <th className="border border-slate-300 border-b-2 border-b-[#C9971C] bg-[#FBF4DF] px-3 py-1.5 text-center font-semibold text-[#0B2545]">
                        GATHERING
                      </th>
                      <th className="border border-slate-300 border-b-2 border-b-[#C9971C] bg-[#FBF4DF] px-3 py-1.5 text-center font-semibold text-[#0B2545]">
                        VIA
                      </th>
                      <th className="border border-slate-300 border-b-2 border-b-[#C9971C] bg-[#FBF4DF] px-3 py-1.5 text-center font-semibold text-[#0B2545]">
                        GATHERING
                      </th>
                      <th className="border border-slate-300 border-b-2 border-b-[#C9971C] bg-[#FBF4DF] px-3 py-1.5 text-center font-semibold text-[#0B2545]">
                        VIA
                      </th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-500">
                    <tr>
                      <td className="border border-slate-200 bg-slate-50/70 px-3 py-2.5 font-sans text-xs font-medium text-[#0B2545]">
                        Masterlist Name 1
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-center text-slate-400">
                        PM / WS / TG
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-center text-slate-400">
                        LOKAL / ZOOM
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-center text-slate-400">
                        —
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-center text-slate-400">
                        —
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-200 bg-slate-50/70 px-3 py-2.5 font-sans text-xs font-medium text-[#0B2545]">
                        Masterlist Name 2
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-center text-slate-400">
                        SPBB / LS
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-center text-slate-400">
                        APALIT / FILES
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-center text-slate-400">
                        —
                      </td>
                      <td className="border border-slate-200 px-3 py-2.5 text-center text-slate-400">
                        —
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="mt-4 text-xs leading-relaxed text-slate-500">
                  Mag-sign in gamit ang iyong Google account para magsimula ng bagong attendance
                  sheet o kumonekta sa kasalukuyan mong spreadsheet. Walang mock data na naka-save.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
