import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, ShieldCheck } from 'lucide-react';
import { formatIDR } from '../utils/geo';

interface QrisPaymentCardProps {
  orderIdLabel: string;
  totalAmount: number;
  onConfirmPaid: () => void;
  confirmButtonLabel?: string;
}

/**
 * Generates a deterministic 25x25 QR-style matrix with realistic finder patterns,
 * timing lines, and alignment square for crisp SVG & Canvas rendering.
 */
function buildQrisMatrix(seedText: string): number[][] {
  const size = 25;
  const grid: number[][] = Array.from({ length: size }, () =>
    Array(size).fill(0)
  );

  const placeFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCenter ? 1 : 0;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment pattern at (16, 16)
  for (let r = 16; r <= 20; r++) {
    for (let c = 16; c <= 20; c++) {
      const border = r === 16 || r === 20 || c === 16 || c === 20;
      const center = r === 18 && c === 18;
      grid[r][c] = border || center ? 1 : 0;
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    grid[6][i] = i % 2 === 0 ? 1 : 0;
    grid[i][6] = i % 2 === 0 ? 1 : 0;
  }

  // Deterministic pseudo-random payload modules
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      const inAlign = r >= 16 && r <= 20 && c >= 16 && c <= 20;
      const inCenterLogo = r >= 10 && r <= 14 && c >= 10 && c <= 14;
      if (
        inTopLeft ||
        inTopRight ||
        inBottomLeft ||
        inAlign ||
        inCenterLogo ||
        r === 6 ||
        c === 6
      ) {
        continue;
      }
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 0) % 100 < 52 ? 1 : 0;
    }
  }

  return grid;
}

export const QrisPaymentCard: React.FC<QrisPaymentCardProps> = ({
  orderIdLabel,
  totalAmount,
  onConfirmPaid,
  confirmButtonLabel = 'Konfirmasi Sudah Bayar',
}) => {
  const [secondsLeft, setSecondsLeft] = useState(14 * 60 + 59); // 14:59

  useEffect(() => {
    setSecondsLeft(14 * 60 + 59);
  }, [orderIdLabel, totalAmount]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const matrix = useMemo(
    () => buildQrisMatrix(`ID1026384910293-${orderIdLabel}-${totalAmount}`),
    [orderIdLabel, totalAmount]
  );

  const handleDownloadQris = () => {
    const canvas = document.createElement('canvas');
    const width = 560;
    const height = 700;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // White card background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Top red/navy Indonesian QRIS header stripe
    ctx.fillStyle = '#0B1F3A';
    ctx.fillRect(0, 0, width, 84);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 84, width, 6);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('QRIS', 28, 44);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText('QR Code Standar Pembayaran Nasional', 28, 66);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('GPN', width - 28, 48);
    ctx.textAlign = 'left';

    // Merchant title
    ctx.fillStyle = '#0B1F3A';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('IKAN ASAP NUSA PESISIR', width / 2, 132);

    ctx.fillStyle = '#475569';
    ctx.font = '15px sans-serif';
    ctx.fillText('Dusun Tuing, Riau Silip · Kab. Bangka', width / 2, 156);

    ctx.fillStyle = '#0B1F3A';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('NMID: ID1026384910293', width / 2, 182);

    // QR Matrix
    const qrSize = 310;
    const cell = qrSize / matrix.length;
    const startX = (width - qrSize) / 2;
    const startY = 208;

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.fillRect(startX - 16, startY - 16, qrSize + 32, qrSize + 32);
    ctx.strokeRect(startX - 16, startY - 16, qrSize + 32, qrSize + 32);

    ctx.fillStyle = '#0F172A';
    matrix.forEach((row, r) => {
      row.forEach((val, c) => {
        if (val === 1) {
          ctx.fillRect(startX + c * cell, startY + r * cell, cell, cell);
        }
      });
    });

    // Center Rp badge inside QR
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(width / 2 - 26, startY + qrSize / 2 - 26, 52, 52);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(width / 2 - 22, startY + qrSize / 2 - 22, 44, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Rp', width / 2, startY + qrSize / 2 + 6);

    // Order ID & Total
    ctx.fillStyle = '#475569';
    ctx.font = '14px sans-serif';
    ctx.fillText(`Pesanan ${orderIdLabel}`, width / 2, 566);

    ctx.fillStyle = '#0B1F3A';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(formatIDR(totalAmount), width / 2, 602);

    ctx.fillStyle = '#64748B';
    ctx.font = '13px sans-serif';
    ctx.fillText(
      'Mendukung Dana, OVO, GoPay, ShopeePay & Semua Mobile Banking',
      width / 2,
      648
    );

    const link = document.createElement('a');
    link.download = `QRIS-Nusa-Pesisir-${orderIdLabel.replace('#', '')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
      {/* Official-Style QRIS + GPN Header */}
      <div className="flex items-center justify-between bg-[#0B1F3A] px-4 py-3 text-white border-b-4 border-red-600">
        <div className="flex items-center gap-2.5">
          <div className="rounded bg-white px-2 py-0.5 text-xs font-extrabold tracking-tight text-[#0B1F3A]">
            QRIS
          </div>
          <span className="text-[11px] font-medium text-slate-200 hidden sm:inline">
            QR Code Standar Pembayaran Nasional
          </span>
        </div>
        <div className="flex items-center gap-1.5 rounded bg-red-600 px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-white">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>GPN</span>
        </div>
      </div>

      {/* Merchant Info & Countdown */}
      <div className="p-4 text-center space-y-3">
        <div>
          <h4 className="text-sm sm:text-base font-extrabold tracking-wide text-[#0B1F3A]">
            IKAN ASAP NUSA PESISIR
          </h4>
          <p className="text-xs text-slate-600">Dusun Tuing, Riau Silip</p>
          <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500">
            NMID: ID1026384910293
          </p>
        </div>

        {/* Crisp High-Contrast Centered QR Matrix */}
        <div className="mx-auto inline-block rounded-xl border-2 border-slate-200 bg-white p-3 shadow-xs">
          <div className="relative h-44 w-44 sm:h-48 sm:w-48">
            <svg
              viewBox="0 0 25 25"
              className="h-full w-full"
              shapeRendering="crispEdges"
              role="img"
              aria-label="Kode QRIS Pembayaran Ikan Asap Nusa Pesisir"
            >
              <rect width="25" height="25" fill="#FFFFFF" />
              {matrix.map((row, r) =>
                row.map((val, c) =>
                  val === 1 ? (
                    <rect
                      key={`${r}-${c}`}
                      x={c}
                      y={r}
                      width={1}
                      height={1}
                      fill="#0B1F3A"
                    />
                  ) : null
                )
              )}
            </svg>
            {/* Center Rupiah Emblem */}
            <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border-2 border-white bg-red-600 text-xs font-extrabold text-white shadow-sm">
              Rp
            </div>
          </div>
        </div>

        {/* Amount, Order ID & Live 15-minute Countdown */}
        <div className="rounded-lg border border-slate-200 bg-[#FAF8F5] px-3.5 py-2.5 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              ID Pesanan:{' '}
              <strong className="font-mono text-[#0B1F3A]">
                {orderIdLabel}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 font-mono font-bold text-[#D97706] tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {mm}:{ss}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-200/80 pt-1.5">
            <span className="text-xs font-semibold text-slate-700">
              Total Pembayaran
            </span>
            <span className="font-mono text-lg font-extrabold text-[#0B1F3A] tabular-nums">
              {formatIDR(totalAmount)}
            </span>
          </div>
        </div>

        {/* Actions: Unduh Kode QRIS & Konfirmasi Sudah Bayar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={handleDownloadQris}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#D97706]" />
            <span>Unduh Kode QRIS</span>
          </button>
          <button
            type="button"
            onClick={onConfirmPaid}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D97706] px-3 py-2.5 text-xs font-bold text-white hover:bg-[#B45309] transition-colors whitespace-nowrap"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{confirmButtonLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
