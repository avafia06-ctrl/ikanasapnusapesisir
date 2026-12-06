import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  MapPin,
  Navigation,
  Phone,
  Truck,
  Wallet,
} from 'lucide-react';
import { useAppState } from '../context/AppContext';
import { Order } from '../types';
import { formatDistanceKm, formatIDR, formatTimeWIB } from '../utils/geo';
import { CoastalMap } from './CoastalMap';

export const CourierView: React.FC = () => {
  const { state, currentUser, switchDemoUser, advanceDeliveryStatus } =
    useAppState();
  const [copiedOrderId, setCopiedOrderId] = useState<number | null>(null);

  const couriers = useMemo(
    () => state.users.filter((u) => u.role === 'COURIER'),
    [state.users]
  );

  const activeCourier =
    currentUser.role === 'COURIER' ? currentUser : couriers[0];

  const myDeliveries = useMemo(() => {
    if (!activeCourier) return [];
    return state.orders.filter(
      (o) => o.delivery && o.delivery.courier_id === activeCourier.user_id
    );
  }, [state.orders, activeCourier]);

  const activeTasks = useMemo(
    () =>
      myDeliveries.filter((o) => o.delivery?.delivery_status !== 'DELIVERED'),
    [myDeliveries]
  );

  const completedTasks = useMemo(
    () =>
      myDeliveries.filter((o) => o.delivery?.delivery_status === 'DELIVERED'),
    [myDeliveries]
  );

  const totalEarnings = useMemo(
    () =>
      myDeliveries.reduce(
        (sum, o) => sum + (o.delivery?.delivery_fee ?? o.delivery_fee),
        0
      ),
    [myDeliveries]
  );

  const handleCopyPhone = (orderId: number, phone: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(phone).catch(() => {});
    }
    setCopiedOrderId(orderId);
    window.setTimeout(() => setCopiedOrderId(null), 1800);
  };

  const getNextActionMeta = (order: Order) => {
    const d = order.delivery;
    if (!d) return null;
    if (d.delivery_status === 'PICKUP' && !d.pickup_confirmed) {
      return {
        label: 'Ambil Paket di Outlet (PICKUP)',
        stageNote: 'Tahap 1 dari 3 · Konfirmasi pengambilan paket di dapur',
        buttonClass: 'bg-[#0B1F3A] hover:bg-[#132C4E] text-white',
      };
    }
    if (d.delivery_status === 'PICKUP' && d.pickup_confirmed) {
      return {
        label: 'Mulai Antar ke Pelanggan (ON_DELIVERY)',
        stageNote: 'Tahap 2 dari 3 · Paket siap dibawa menuju titik pelanggan',
        buttonClass: 'bg-[#D97706] hover:bg-[#B45309] text-white',
      };
    }
    if (d.delivery_status === 'ON_DELIVERY') {
      return {
        label: 'Konfirmasi Pesanan Diterima (DELIVERED)',
        stageNote: 'Tahap 3 dari 3 · Selesaikan pengantaran di lokasi tujuan',
        buttonClass: 'bg-emerald-700 hover:bg-emerald-800 text-white',
      };
    }
    return null;
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6 space-y-5">
      {/* 1. Delivery Tasks & Earnings Summary Header */}
      <section
        id="kurir-ringkasan"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              Tugas Pengantaran Kurir
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Wilayah Dusun Tuing, Kec. Riau Silip · Kelola pengantaran lapangan
              secara berurutan.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="courier-select"
              className="text-xs font-semibold text-slate-600"
            >
              Kurir:
            </label>
            <select
              id="courier-select"
              value={activeCourier?.user_id ?? ''}
              onChange={(e) => switchDemoUser(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#0B1F3A]"
            >
              {couriers.map((c) => (
                <option key={c.user_id} value={c.user_id}>
                  {c.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 bg-[#FAF8F5] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Pengantaran Aktif</span>
              <Truck className="h-4 w-4 text-[#D97706]" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#0B1F3A] tabular-nums">
              {activeTasks.length} tugas
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-[#FAF8F5] p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Selesai Diantar</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {completedTasks.length} paket
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-[#0B1F3A] p-3.5 text-white">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Akumulasi Ongkir</span>
              <Wallet className="h-4 w-4 text-[#F59E0B]" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#F59E0B] tabular-nums">
              {formatIDR(totalEarnings)}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Mobile-First Active Delivery Task Cards */}
      <section id="kurir-tugas" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#0B1F3A]">
            Daftar Pengantaran Aktif ({activeTasks.length})
          </h2>
        </div>

        {activeTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
            <Navigation className="mx-auto mb-2 h-8 w-8 text-slate-400" />
            <p className="text-sm font-bold text-[#0B1F3A]">
              Belum ada tugas pengantaran aktif untuk {activeCourier?.full_name}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Buka tab <strong>Admin Usaha</strong> untuk mengonfirmasi pesanan
              PENDING dan menugaskan kurir ini.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {activeTasks.map((order) => {
              const action = getNextActionMeta(order);
              const copied = copiedOrderId === order.order_id;
              return (
                <article
                  key={order.order_id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  {/* Card Top Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#FAF8F5] px-4 py-3">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-sm font-bold text-[#0B1F3A]">
                        Pesanan #{order.order_id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#D97706]">
                        {order.delivery?.delivery_status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-500">
                        {formatTimeWIB(order.created_at)}
                      </span>
                    </div>
                    <div className="font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">
                      {formatDistanceKm(order.distance_km)} · Ongkir{' '}
                      <span className="text-emerald-700">
                        {formatIDR(order.delivery_fee)}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-4">
                    {/* Customer & One-Tap Call / Copy */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-base font-bold text-[#0B1F3A]">
                          {order.customer_name}
                        </p>
                        <p className="font-mono text-xs text-slate-600">
                          {order.customer_phone} ·{' '}
                          {order.payment_method === 'COD'
                            ? `Tagih COD ${formatIDR(order.total_amount)}`
                            : 'Sudah Lunas'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyPhone(order.order_id, order.customer_phone)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap"
                        >
                          {copied ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                              <span>Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Salin Nomor</span>
                            </>
                          )}
                        </button>
                        <a
                          href={`tel:${order.customer_phone}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#132C4E] whitespace-nowrap"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>Hubungi</span>
                        </a>
                      </div>
                    </div>

                    {/* Address & Item List */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-[#FAF8F5]/70 p-3 text-xs">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 font-bold text-[#0B1F3A]">
                          <MapPin className="h-3.5 w-3.5 text-[#D97706]" />
                          Alamat Tujuan
                        </span>
                        <p className="text-[#1E293B] leading-relaxed">
                          {order.delivery_address}
                        </p>
                        {order.landmark && (
                          <p className="text-slate-500">
                            Patokan: {order.landmark}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <span className="font-bold text-[#0B1F3A]">
                          Muatan Paket Ikan Asap:
                        </span>
                        <ul className="space-y-0.5 text-[#1E293B]">
                          {order.items.map((it) => (
                            <li key={it.item_id}>
                              • {it.quantity}× {it.item_name}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Embedded Mini Route Map */}
                    <CoastalMap
                      outletLocation={state.outlet.location}
                      coverageArea={state.outlet.coverage_area}
                      customerLocation={order.delivery_location}
                      interactiveCustomerPin={false}
                      showRouteLine={true}
                      isInZone={true}
                      heightClass="h-48"
                      zoom={15}
                    />

                    {/* Step-by-Step Primary Action Button */}
                    {action && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-center text-[11px] font-medium text-slate-500">
                          {action.stageNote}
                        </p>
                        <button
                          type="button"
                          onClick={() => advanceDeliveryStatus(order.order_id)}
                          className={`w-full rounded-lg px-4 py-3 text-sm font-bold transition-colors ${action.buttonClass}`}
                        >
                          {action.label}
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Completed Deliveries History */}
      <section
        id="kurir-riwayat"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
      >
        <h2 className="font-display text-base font-bold text-[#0B1F3A]">
          Riwayat Pengantaran Selesai ({completedTasks.length})
        </h2>
        {completedTasks.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada pengantaran yang diselesaikan oleh {activeCourier?.full_name}.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {completedTasks.map((ord) => (
              <div
                key={ord.order_id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-[#0B1F3A]">
                    #{ord.order_id}
                  </span>{' '}
                  <span className="text-slate-400">·</span>{' '}
                  <span className="font-semibold text-[#1E293B]">
                    {ord.customer_name}
                  </span>{' '}
                  <span className="text-slate-400">·</span>{' '}
                  <span className="text-slate-600">{ord.delivery_address}</span>
                </div>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-slate-500">
                    {formatDistanceKm(ord.distance_km)}
                  </span>
                  <span className="font-bold text-emerald-700">
                    +{formatIDR(ord.delivery_fee)} (DELIVERED)
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
