import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  FlaskConical,
  Link2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

export interface DemoModeDrawerProps {
  context: 'product' | 'certificate';
  onLoadProductScenario?: (scenario: {
    kind: 'genuine' | 'fake';
    serialNumber: string;
    modelType: 'airpods' | 'sneaker' | 'smartwatch';
    file: File;
  }) => void;
  onLoadCertificateScenario?: (scenario: {
    kind: 'genuine' | 'tampered';
    file: File;
  }) => void;
}

function canvasToFile(
  canvas: HTMLCanvasElement,
  filename: string,
  mime = 'image/png',
  quality = 0.92,
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Unable to synthesize demo image blob.'));
          return;
        }
        resolve(new File([blob], filename, { type: mime }));
      },
      mime,
      quality,
    );
  });
}

async function generateProductDemoFile(kind: 'genuine' | 'fake'): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  if (kind === 'genuine') {
    const grad = ctx.createLinearGradient(0, 0, 960, 720);
    grad.addColorStop(0, '#eef7f1');
    grad.addColorStop(1, '#dcebe3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 720);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(260, 175, 440, 340, 92);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(262, 295);
    ctx.lineTo(698, 295);
    ctx.stroke();

    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(480, 355, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.roundRect(428, 507, 104, 16, 8);
    ctx.fill();

    ctx.fillStyle = '#2563EB';
    ctx.font = 'bold 26px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('DEMO UNIT • SERIAL: AP-IND-2026-9901', 480, 610);
    ctx.fillStyle = '#475569';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Apple AirPods Pro (2nd Gen) — Reference Capture', 480, 646);

    return canvasToFile(canvas, 'demo-genuine-airpods-AP-IND-2026-9901.png', 'image/png');
  }

  ctx.fillStyle = '#fef2f2';
  ctx.fillRect(0, 0, 960, 720);

  ctx.fillStyle = '#d1d5db';
  ctx.beginPath();
  ctx.roundRect(210, 140, 560, 420, 40);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(212, 275);
  ctx.lineTo(768, 302);
  ctx.stroke();

  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.arc(510, 370, 22, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#d97706';
    ctx.fillRect(250 + i * 24, 430 + (i % 3) * 14, 14, 14);
  }

  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 26px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SUSPECT CLONE • SERIAL: FAKE-CLONE-0000', 480, 620);
  ctx.fillStyle = '#475569';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Simulated Counterfeit Sample — Misaligned Seam & Serial', 480, 656);

  return canvasToFile(canvas, 'demo-fake-clone-FAKE-CLONE-0000.jpg', 'image/jpeg', 0.65);
}

async function generateCertificateDemoFile(kind: 'genuine' | 'tampered'): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 840;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 1280, 840);
  ctx.strokeStyle = '#2563EB';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 1208, 768);

  ctx.fillStyle = '#2563EB';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.fillText('TRUSTMARK AI', 84, 120);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 24px ui-monospace, Menlo, monospace';
  ctx.fillText(kind === 'genuine' ? 'TM-CERT-2026-1001' : 'TM-CERT-FAKE-8899', 880, 118);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = 'bold 18px ui-monospace, Menlo, monospace';
  ctx.fillText('CRYPTOGRAPHICALLY VERIFIED CERTIFICATE', 84, 240);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 62px system-ui, sans-serif';
  ctx.fillText(kind === 'genuine' ? 'Arjun Karthik' : 'ALTERED NAME HERE', 84, 340);

  ctx.fillStyle = '#334155';
  ctx.font = '30px system-ui, sans-serif';
  ctx.fillText('Certified Digital Forensics & Anti-Counterfeit Specialist', 84, 415);

  ctx.fillStyle = '#64748B';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('Issued by Trustmark Verification Academy • 2026-08-15', 84, 475);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = 'bold 18px ui-monospace, Menlo, monospace';
  ctx.fillText(
    kind === 'genuine'
      ? 'DIGEST: DEMO-REGISTRY-MATCH (TM-CERT-2026-1001)'
      : 'DIGEST: 0000deadbeef0000invalidhash000000000000000000000000000000000000',
    84,
    620,
  );

  ctx.fillStyle = '#475569';
  ctx.font = '18px ui-monospace, Menlo, monospace';
  ctx.fillText('Email: holder.demo@example.com  |  Phone: +91 98765 43210', 84, 755);

  if (kind === 'tampered') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(76, 280, 740, 82);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 54px serif';
    ctx.fillText('TAMPERED HOLDER EDIT', 92, 338);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4;
    ctx.strokeRect(76, 280, 740, 82);

    ctx.fillStyle = '#fef08a';
    ctx.fillRect(76, 588, 720, 48);
    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 20px ui-monospace, Menlo, monospace';
    ctx.fillText('MODIFIED IN EXTERNAL EDITOR (TEST SAMPLE)', 92, 620);

    return canvasToFile(canvas, 'demo-tampered-certificate.jpg', 'image/jpeg', 0.58);
  }

  return canvasToFile(canvas, 'demo-genuine-certificate-TM-CERT-2026-1001.png', 'image/png');
}

export function DemoModeDrawer({
  context,
  onLoadProductScenario,
  onLoadCertificateScenario,
}: DemoModeDrawerProps) {
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  if (!settings.showDemoDrawer) {
    return null;
  }

  const runProductScenario = async (kind: 'genuine' | 'fake') => {
    setBusyAction(kind);
    try {
      if (context === 'product' && onLoadProductScenario) {
        const file = await generateProductDemoFile(kind);
        onLoadProductScenario({
          kind,
          serialNumber: kind === 'genuine' ? 'AP-IND-2026-9901' : 'FAKE-CLONE-0000',
          modelType: 'airpods',
          file,
        });
        setOpen(false);
      } else {
        navigate(`/verify/product?demo=${kind}`);
        setOpen(false);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const runCertScenario = async (kind: 'genuine' | 'tampered') => {
    setBusyAction(`cert-${kind}`);
    try {
      if (context === 'certificate' && onLoadCertificateScenario) {
        const file = await generateCertificateDemoFile(kind);
        onLoadCertificateScenario({ kind, file });
        setOpen(false);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const runScamLinkScenario = () => {
    setOpen(false);
    navigate('/?demo=scam');
  };

  return (
    <div className="fixed bottom-24 right-4 z-40 flex flex-col items-end gap-2 md:bottom-5 md:right-5">
      {open && (
        <aside
          aria-label="Demo Mode Quick-Load"
          className="w-[304px] rounded-3xl border border-slate-200/80 bg-white/95 p-4 shadow-xl shadow-slate-900/15 backdrop-blur-xl dark:border-slate-800 dark:bg-[#131A22]/95 dark:shadow-black/50"
        >
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="cobalt-icon-circle h-8 w-8 rounded-xl">
                <FlaskConical className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-[#1E293B] dark:text-[#F8FAFC]">
                  Demo Mode Quick-Load
                </h3>
                <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  1-click live presentation scenarios
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close demo drawer"
              className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100 hover:text-[#1E293B] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runProductScenario('genuine')}
              className="flex w-full items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-left transition hover:bg-emerald-100/80 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Genuine Serial
                </div>
                <div className="truncate font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                  AP-IND-2026-9901 + clean photo
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runProductScenario('fake')}
              className="flex w-full items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-left transition hover:bg-rose-100/80 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:hover:bg-rose-500/25"
            >
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#EF4444]" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  Fake Serial
                </div>
                <div className="truncate font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                  FAKE-CLONE-0000 + defect sample
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={runScamLinkScenario}
              className="flex w-full items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-left transition hover:bg-amber-100/70 dark:border-amber-500/30 dark:bg-amber-500/15 dark:hover:bg-amber-500/25"
            >
              <Link2 className="h-4 w-4 shrink-0 text-[#F59E0B]" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Pre-Purchase Scam URL
                </div>
                <div className="truncate font-mono text-[10px] text-[#475569] dark:text-[#94A3B8]">
                  apple-mega-sale.xyz (₹2,499)
                </div>
              </div>
            </button>

            {context === 'certificate' && onLoadCertificateScenario && (
              <>
                <div className="my-1 border-t border-slate-100 pt-2 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-slate-800 dark:text-[#94A3B8]">
                  Certificate Samples
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void runCertScenario('genuine')}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#D9F99D] bg-[#ECFCCB] px-3 py-2 text-left transition hover:bg-[#D9F99D]/70 disabled:opacity-50 dark:border-[#A3E635]/30 dark:bg-[#A3E635]/15 dark:hover:bg-[#ECFCCB]0/25"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#65A30D] dark:text-[#A3E635]" />
                  <span className="text-xs font-semibold text-[#3F6212] dark:text-[#BEF264]">
                    Load Genuine Certificate PNG
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void runCertScenario('tampered')}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-left transition hover:bg-rose-100/70 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:hover:bg-rose-500/25"
                >
                  <FileWarning className="h-4 w-4 shrink-0 text-[#EF4444]" />
                  <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                    Load Tampered Certificate JPG
                  </span>
                </button>
              </>
            )}
          </div>

          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-[#64748B] dark:text-[#94A3B8]">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span>Generates real in-browser files for instant testing.</span>
          </div>
        </aside>
      )}

      {/* Floating Pill Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 rounded-full border border-[#D9F99D] bg-white/95 px-4 py-2.5 text-xs font-bold text-[#1E293B] shadow-lg shadow-slate-900/10 backdrop-blur-md transition hover:border-[#84CC16] hover:bg-[#ECFCCB] hover:text-[#111827] dark:border-slate-800 dark:bg-[#131A22]/95 dark:text-[#F8FAFC] dark:hover:border-[#A3E635] dark:hover:text-[#BEF264]"
      >
        <FlaskConical className="h-4 w-4 text-[#65A30D] dark:text-[#BEF264]" />
        <span>Demo Mode</span>
      </button>
    </div>
  );
}

export default DemoModeDrawer;
