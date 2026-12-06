import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Coins,
  Compass,
  MapPin,
  PackageCheck,
  Plus,
  Save,
  SlidersHorizontal,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppContext';
import { Order } from '../types';
import {
  calculateDeliveryFee,
  DUSUN_TUING_COVERAGE_POLYGON,
  formatDistanceKm,
  formatIDR,
  formatTimeWIB,
} from '../utils/geo';
import { CoastalMap } from './CoastalMap';

export const AdminView: React.FC = () => {
  const {
    state,
    confirmOrderPayment,
    assignCourier,
    updateMenuStock,
    updateMenuItem,
    addMenuItem,
    updateOutletLocation,
    updateCoverageArea,
    updateTariff,
  } = useAppState();

  const [orderFilter, setOrderFilter] = useState<
    'ALL' | 'PENDING' | 'ACTIVE' | 'DELIVERED'
  >('ALL');
  const [selectedCouriers, setSelectedCouriers] = useState<
    Record<number, number>
  >({});
  const [previewOrder, setPreviewOrder] = useState<Order | null>(null);

  // New Menu Form state
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [newMenuName, setNewMenuName] = useState('');
  const [newMenuWood, setNewMenuWood] = useState('Asap Kayu Bakau 2,5 Jam');
  const [newMenuServing, setNewMenuServing] = useState('1 Porsi + Sambal Terasi');
  const [newMenuDesc, setNewMenuDesc] = useState('');
  const [newMenuPrice, setNewMenuPrice] = useState(38000);
  const [newMenuStock, setNewMenuStock] = useState(12);

  // Price editing state per item
  const [editingPrices, setEditingPrices] = useState<Record<number, number>>({});

  // Geospatial & Tariff settings state
  const [outletLat, setOutletLat] = useState(state.outlet.location.lat);
  const [outletLng, setOutletLng] = useState(state.outlet.location.lng);
  const [baseFareInput, setBaseFareInput] = useState(state.tariff.baseFare);
  const [perKmInput, setPerKmInput] = useState(state.tariff.perKmRate);
  const [coverageRadiusScale, setCoverageRadiusScale] = useState(1.0);

  // Keep local form inputs synced if Reset Data is clicked
  useEffect(() => {
    setOutletLat(state.outlet.location.lat);
    setOutletLng(state.outlet.location.lng);
  }, [state.outlet.location.lat, state.outlet.location.lng]);

  useEffect(() => {
    setBaseFareInput(state.tariff.baseFare);
    setPerKmInput(state.tariff.perKmRate);
  }, [state.tariff.baseFare, state.tariff.perKmRate]);

  const couriers = useMemo(
    () => state.users.filter((u) => u.role === 'COURIER'),
    [state.users]
  );

  // KPIs
  const kpis = useMemo(() => {
    const paidOrders = state.orders.filter((o) => o.order_status === 'PAID');
    const revenue = paidOrders.reduce((sum, o) => sum + o.total_amount, 0);
    const needsAction = state.orders.filter(
      (o) =>
        o.order_status === 'PENDING' ||
        (o.order_status === 'PAID' && !o.delivery)
    ).length;
    const portionsSold = state.orders
      .filter((o) => o.order_status !== 'CANCELLED')
      .reduce(
        (sum, o) =>
          sum + o.items.reduce((itemSum, it) => itemSum + it.quantity, 0),
        0
      );
    return {
      revenue,
      needsAction,
      portionsSold,
      activeCouriers: couriers.length,
    };
  }, [state.orders, couriers]);

  const filteredOrders = useMemo(() => {
    return state.orders.filter((o) => {
      if (orderFilter === 'PENDING') return o.order_status === 'PENDING';
      if (orderFilter === 'ACTIVE')
        return (
          o.order_status === 'PAID' &&
          o.delivery?.delivery_status !== 'DELIVERED'
        );
      if (orderFilter === 'DELIVERED')
        return o.delivery?.delivery_status === 'DELIVERED';
      return true;
    });
  }, [state.orders, orderFilter]);

  const handleAddMenuSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMenuName.trim()) return;
    addMenuItem({
      item_name: newMenuName,
      description:
        newMenuDesc.trim() ||
        'Ikan laut segar tangkapan nelayan Dusun Tuing yang diasap hangat di atas bara kayu bakau.',
      smoking_wood: newMenuWood,
      serving_note: newMenuServing,
      price: newMenuPrice,
      stock: newMenuStock,
    });
    setNewMenuName('');
    setNewMenuDesc('');
    setShowAddMenu(false);
  };

  const handleApplyCoverageScale = (scale: number) => {
    setCoverageRadiusScale(scale);
    if (Math.abs(scale - 1.0) < 0.05) {
      updateCoverageArea(DUSUN_TUING_COVERAGE_POLYGON);
      return;
    }
    const centroid = { lat: -1.6244, lng: 106.0681 };
    const scaled = DUSUN_TUING_COVERAGE_POLYGON.map((pt) => {
      const nextLat = centroid.lat + (pt.lat - centroid.lat) * scale;
      // Keep eastern boundary strictly west of 106.0773 so polygon stays on mainland
      const rawLng = centroid.lng + (pt.lng - centroid.lng) * scale;
      const nextLng = Math.min(106.0773, rawLng);
      return {
        lat: Number(nextLat.toFixed(5)),
        lng: Number(nextLng.toFixed(5)),
      };
    });
    updateCoverageArea(scaled);
  };

  const handleSaveOutletCoords = (e: React.FormEvent) => {
    e.preventDefault();
    updateOutletLocation({ lat: outletLat, lng: outletLng });
  };

  const handleSaveTariff = (e: React.FormEvent) => {
    e.preventDefault();
    updateTariff({
      baseFare: baseFareInput,
      perKmRate: perKmInput,
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
            Dasbor Operasional Admin Usaha
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {state.outlet.outlet_name} · Kelola pesanan masuk, penugasan kurir,
            stok tangkapan pagi, dan zona tarif.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500">
          Outlet ID #{state.outlet.outlet_id} · {state.outlet.phone_number}
        </span>
      </div>

      {/* 1. Business Performance KPI Cards */}
      <section
        id="admin-kpi"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pendapatan Hari Ini</span>
            <Coins className="h-4 w-4 text-[#D97706]" />
          </div>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-[#0B1F3A] tabular-nums">
            {formatIDR(kpis.revenue)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Dari pesanan terkonfirmasi PAID
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Perlu Diproses</span>
            <ClipboardList className="h-4 w-4 text-[#D97706]" />
          </div>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-[#D97706] tabular-nums">
            {kpis.needsAction}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Menunggu konfirmasi / kurir
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Porsi Terjual</span>
            <PackageCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-[#0B1F3A] tabular-nums">
            {kpis.portionsSold} porsi
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Total tangkapan terpesan hari ini
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Kurir Aktif</span>
            <Users className="h-4 w-4 text-[#0B1F3A]" />
          </div>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-[#0B1F3A] tabular-nums">
            {kpis.activeCouriers} kurir
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Siap antar area Dusun Tuing
          </p>
        </div>
      </section>

      {/* 2. Order Management & Courier Dispatch */}
      <section
        id="admin-antrean"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A]">
              Antrean Pesanan & Penugasan Kurir
            </h2>
            <p className="text-xs text-slate-600">
              Verifikasi pembayaran masuk lalu tugaskan kurir lokal untuk
              pengambilan.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#FAF8F5] p-1 border border-slate-200">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'PENDING', label: 'Menunggu Bayar' },
                { id: 'ACTIVE', label: 'Proses & Antar' },
                { id: 'DELIVERED', label: 'Selesai' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOrderFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  orderFilter === tab.id
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-[#FAF8F5] py-8 text-center text-sm text-slate-500">
            Tidak ada pesanan pada kategori filter ini.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((order) => {
              const assignedCourier = order.delivery
                ? couriers.find(
                    (c) => c.user_id === order.delivery?.courier_id
                  )
                : undefined;
              const chosenCourierId =
                selectedCouriers[order.order_id] ?? couriers[0]?.user_id ?? 2;

              const statusLabel =
                order.order_status === 'PENDING'
                  ? 'Menunggu Pembayaran (PENDING)'
                  : !order.delivery
                  ? 'Dibayar · Menunggu Kurir (PAID)'
                  : order.delivery.delivery_status === 'DELIVERED'
                  ? 'Pesanan Selesai (DELIVERED)'
                  : order.delivery.delivery_status === 'ON_DELIVERY'
                  ? 'Sedang Diantar (ON_DELIVERY)'
                  : order.delivery.pickup_confirmed
                  ? 'Diambil Kurir (PICKUP)'
                  : 'Kurir Ditugaskan · Menunggu Ambil';

              const statusColor =
                order.order_status === 'PENDING'
                  ? 'text-[#D97706]'
                  : order.delivery?.delivery_status === 'DELIVERED'
                  ? 'text-emerald-700'
                  : 'text-[#0B1F3A]';

              return (
                <div
                  key={order.order_id}
                  className="rounded-xl border border-slate-200 bg-[#FAF8F5]/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-sm font-bold text-[#0B1F3A]">
                          #{order.order_id}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-[#1E293B]">
                          {order.customer_name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600">
                          {order.customer_phone}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500">
                          {formatTimeWIB(order.created_at)}
                        </span>
                      </div>
                      <p className={`text-xs font-bold ${statusColor}`}>
                        {statusLabel}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="block font-mono text-sm font-bold text-[#0B1F3A] tabular-nums">
                          {formatIDR(order.total_amount)}
                        </span>
                        <span className="block font-mono text-[11px] text-slate-500 tabular-nums">
                          Jarak {formatDistanceKm(order.distance_km)} · Ongkir{' '}
                          {formatIDR(order.delivery_fee)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPreviewOrder(order)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#D97706]" />
                        <span>Lihat Peta</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 border-t border-slate-200/80 pt-3 text-xs">
                    <div className="md:col-span-5 space-y-1">
                      <span className="font-semibold text-slate-500">
                        Item Pesanan ({order.payment_method}):
                      </span>
                      <ul className="space-y-0.5 text-[#1E293B]">
                        {order.items.map((it) => (
                          <li key={it.item_id} className="font-medium">
                            {it.quantity}× {it.item_name}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="md:col-span-4 space-y-1">
                      <span className="font-semibold text-slate-500">
                        Alamat Antar:
                      </span>
                      <p className="text-[#1E293B]">{order.delivery_address}</p>
                      {order.landmark && (
                        <p className="text-slate-500">
                          Patokan: {order.landmark}
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-3 flex flex-col justify-center items-stretch gap-2">
                      {order.order_status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => confirmOrderPayment(order.order_id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D97706] px-3 py-2 text-xs font-bold text-white hover:bg-[#B45309] transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Konfirmasi Pembayaran (PAID)</span>
                        </button>
                      )}

                      {order.order_status === 'PAID' && !order.delivery && (
                        <div className="flex flex-col gap-1.5">
                          <select
                            aria-label={`Pilih kurir untuk pesanan ${order.order_id}`}
                            value={chosenCourierId}
                            onChange={(e) =>
                              setSelectedCouriers((prev) => ({
                                ...prev,
                                [order.order_id]: Number(e.target.value),
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B]"
                          >
                            {couriers.map((c) => (
                              <option key={c.user_id} value={c.user_id}>
                                {c.full_name} ({c.phone_number})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              assignCourier(order.order_id, chosenCourierId)
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-bold text-white hover:bg-[#132C4E] transition-colors whitespace-nowrap"
                          >
                            <Truck className="h-3.5 w-3.5" />
                            <span>Tugaskan Kurir</span>
                          </button>
                        </div>
                      )}

                      {order.delivery && (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                          <span className="block text-[11px] text-slate-500">
                            Kurir Bertugas:
                          </span>
                          <span className="font-bold text-[#0B1F3A]">
                            {assignedCourier?.full_name ?? 'Budi Kurir'}
                          </span>
                          <span className="block font-mono text-[11px] text-emerald-700">
                            Status: {order.delivery.delivery_status}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Daily Catch Stock & Menu Management */}
      <section
        id="admin-stok"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A]">
              Manajemen Menu & Stok Tangkapan Harian
            </h2>
            <p className="text-xs text-slate-600">
              Perbarui stok porsi seluruh 8 varian ikan asap pesisir atau tambah
              menu baru setiap pagi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddMenu((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#B45309] transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{showAddMenu ? 'Tutup Form' : 'Tambah Menu Baru'}</span>
          </button>
        </div>

        {showAddMenu && (
          <form
            onSubmit={handleAddMenuSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-lg border border-slate-200 bg-[#FAF8F5] p-4"
          >
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nama Menu Ikan Asap
              </label>
              <input
                type="text"
                required
                value={newMenuName}
                onChange={(e) => setNewMenuName(e.target.value)}
                placeholder="Contoh: Ikan Asap Baronang (Porsi)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Harga (Rp)
              </label>
              <input
                type="number"
                min={1000}
                step={500}
                required
                value={newMenuPrice}
                onChange={(e) => setNewMenuPrice(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Stok Awal (Porsi)
              </label>
              <input
                type="number"
                min={0}
                required
                value={newMenuStock}
                onChange={(e) => setNewMenuStock(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
              />
            </div>
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Proses Pengasapan / Keterangan
              </label>
              <input
                type="text"
                value={newMenuWood}
                onChange={(e) => setNewMenuWood(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-5">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Deskripsi Singkat
              </label>
              <input
                type="text"
                value={newMenuDesc}
                onChange={(e) => setNewMenuDesc(e.target.value)}
                placeholder="Deskripsi cita rasa dan sambal pendamping..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-bold text-white hover:bg-[#132C4E]"
              >
                Simpan Menu
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Menu Ikan Asap</th>
                <th className="py-2.5 px-3">Harga Jual (Rp)</th>
                <th className="py-2.5 px-3">Stok Porsi</th>
                <th className="py-2.5 pl-3 text-right">Aksi Cepat Stok</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.menuItems.map((item) => {
                const draftPrice = editingPrices[item.item_id] ?? item.price;
                return (
                  <tr key={item.item_id} className="hover:bg-[#FAF8F5]/70">
                    <td className="py-3 pr-4">
                      <p className="font-bold text-[#0B1F3A]">
                        {item.item_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.smoking_wood} · {item.serving_note}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1000}
                          step={500}
                          aria-label={`Harga ${item.item_name}`}
                          value={draftPrice}
                          onChange={(e) =>
                            setEditingPrices((prev) => ({
                              ...prev,
                              [item.item_id]: Number(e.target.value),
                            }))
                          }
                          className="w-28 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs tabular-nums"
                        />
                        {draftPrice !== item.price && (
                          <button
                            type="button"
                            onClick={() =>
                              updateMenuItem(item.item_id, { price: draftPrice })
                            }
                            className="rounded-md bg-[#0B1F3A] px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Simpan
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Stok ${item.item_name}`}
                        value={item.stock}
                        onChange={(e) =>
                          updateMenuStock(item.item_id, Number(e.target.value))
                        }
                        className="w-20 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-bold text-[#0B1F3A] tabular-nums"
                      />
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateMenuStock(item.item_id, item.stock - 1)
                          }
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateMenuStock(item.item_id, item.stock + 5)
                          }
                          className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          +5 Porsi
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Geospatial Coverage Zone & Delivery Tariff Settings */}
      <section
        id="admin-zona"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
      >
        <div className="border-b border-slate-200 pb-3">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1F3A]">
            Pengaturan Zona Layanan Geospasial & Tarif Ongkos Kirim
          </h2>
          <p className="text-xs text-slate-600">
            Geser pin outlet pada peta atau sesuaikan koordinat Dusun Tuing,
            batas poligon <span className="font-mono">coverage_area</span>, dan
            skema tarif pengiriman (Tarif Dekat ≤1,5 km flat Rp3.000).
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-3">
            <CoastalMap
              outletLocation={state.outlet.location}
              coverageArea={state.outlet.coverage_area}
              onOutletLocationChange={(coords) => {
                setOutletLat(coords.lat);
                setOutletLng(coords.lng);
                updateOutletLocation(coords);
              }}
              interactiveOutletPin={true}
              showRouteLine={false}
              heightClass="h-72"
              zoom={15}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Skala Radius Poligon{' '}
                <span className="font-mono">coverage_area</span>:
              </span>
              <div className="inline-flex items-center gap-1.5">
                {[
                  { label: 'Ringkas (0,8×)', scale: 0.8 },
                  { label: 'Standar Tuing (1×)', scale: 1.0 },
                  { label: 'Diperluas (1,25×)', scale: 1.25 },
                ].map((opt) => (
                  <button
                    key={opt.scale}
                    type="button"
                    onClick={() => handleApplyCoverageScale(opt.scale)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      Math.abs(coverageRadiusScale - opt.scale) < 0.05
                        ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                        : 'border-slate-300 bg-[#FAF8F5] text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            {/* Outlet Coordinates Form */}
            <form
              onSubmit={handleSaveOutletCoords}
              className="rounded-lg border border-slate-200 bg-[#FAF8F5] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A]">
                <Compass className="h-4 w-4 text-[#D97706]" />
                <span>Koordinat Outlet Dusun Tuing</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={outletLat}
                    onChange={(e) => setOutletLat(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    value={outletLng}
                    onChange={(e) => setOutletLng(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#0B1F3A] bg-white px-3 py-2 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Terapkan Koordinat Outlet</span>
              </button>
            </form>

            {/* Tariff Settings Form */}
            <form
              onSubmit={handleSaveTariff}
              className="rounded-lg border border-slate-200 bg-[#FAF8F5] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A]">
                <SlidersHorizontal className="h-4 w-4 text-[#D97706]" />
                <span>Skema Tarif Pengiriman</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Tarif Dasar (Rp)
                  </label>
                  <input
                    type="number"
                    step={500}
                    min={0}
                    value={baseFareInput}
                    onChange={(e) => setBaseFareInput(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Tarif per Km (Rp)
                  </label>
                  <input
                    type="number"
                    step={500}
                    min={0}
                    value={perKmInput}
                    onChange={(e) => setPerKmInput(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>

              {/* Impact Evaluation Preview */}
              <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600 space-y-1">
                <p className="font-semibold text-[#0B1F3A]">
                  Simulasi Dampak Ongkir:
                </p>
                <div className="flex justify-between font-mono tabular-nums text-emerald-700 font-semibold">
                  <span>≤ 1,5 km (Tarif Dekat):</span>
                  <span>Rp3.000</span>
                </div>
                <div className="flex justify-between font-mono tabular-nums">
                  <span>Jarak 2,5 km:</span>
                  <span>
                    {formatIDR(
                      calculateDeliveryFee(2.5, {
                        baseFare: baseFareInput,
                        perKmRate: perKmInput,
                      })
                    )}
                  </span>
                </div>
                <div className="flex justify-between font-mono tabular-nums">
                  <span>Jarak 4,0 km:</span>
                  <span>
                    {formatIDR(
                      calculateDeliveryFee(4.0, {
                        baseFare: baseFareInput,
                        perKmRate: perKmInput,
                      })
                    )}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#D97706] px-3 py-2 text-xs font-bold text-white hover:bg-[#B45309]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Simpan Pengaturan Tarif</span>
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Quick Map Preview Modal for Order Verification */}
      {previewOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-map-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3
                  id="preview-map-title"
                  className="font-display text-base font-bold text-[#0B1F3A]"
                >
                  Lokasi Antar Pesanan #{previewOrder.order_id}
                </h3>
                <p className="text-xs text-slate-600">
                  {previewOrder.customer_name} ·{' '}
                  <span className="font-mono">
                    {formatDistanceKm(previewOrder.distance_km)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOrder(null)}
                aria-label="Tutup pratinjau peta"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <CoastalMap
                outletLocation={state.outlet.location}
                coverageArea={state.outlet.coverage_area}
                customerLocation={previewOrder.delivery_location}
                interactiveCustomerPin={false}
                showRouteLine={true}
                isInZone={true}
                heightClass="h-64"
                zoom={15}
              />
              <p className="text-xs text-slate-700">
                <strong className="text-[#0B1F3A]">Alamat:</strong>{' '}
                {previewOrder.delivery_address}
                {previewOrder.landmark ? ` (${previewOrder.landmark})` : ''}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
