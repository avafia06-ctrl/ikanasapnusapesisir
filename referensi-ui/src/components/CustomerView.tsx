import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Banknote,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  Minus,
  Navigation,
  Package,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppContext';
import { HERO_SMOKEHOUSE_IMAGE } from '../data/seed';
import { LatLng, Order, PaymentMethod } from '../types';
import {
  calculateDeliveryFee,
  calculateRouteDistanceKm,
  DUSUN_TUING_DEFAULT_CUSTOMER,
  DUSUN_TUING_LANDMARKS,
  formatDistanceKm,
  formatIDR,
  formatTimeWIB,
  isLocalFlatRate,
  isPointInPolygon,
} from '../utils/geo';
import { CoastalMap } from './CoastalMap';
import { QrisPaymentCard } from './QrisPaymentCard';

export const CustomerView: React.FC = () => {
  const {
    state,
    currentUser,
    cartDrawerOpen,
    setCartDrawerOpen,
    addToCart,
    updateCartQty,
    clearCart,
    placeOrder,
    setActiveOrderId,
  } = useAppState();

  const [deliveryAddress, setDeliveryAddress] = useState(
    'Jl. Dusun Tuing Dalam RT 02, Desa Mapur, Riau Silip'
  );
  const [landmark, setLandmark] = useState(
    'Dekat Warung Kopi & Balai Warga Tuing'
  );
  const [customerLocation, setCustomerLocation] = useState<LatLng>(
    DUSUN_TUING_DEFAULT_CUSTOMER
  );

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');
  const [qrisPreviewOrder, setQrisPreviewOrder] = useState<Order | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedMenuIds, setFailedMenuIds] = useState<Record<number, boolean>>(
    {}
  );

  // Geospatial validation & fee calculation
  const isInZone = useMemo(
    () => isPointInPolygon(customerLocation, state.outlet.coverage_area),
    [customerLocation, state.outlet.coverage_area]
  );

  const routeDistanceKm = useMemo(
    () => calculateRouteDistanceKm(state.outlet.location, customerLocation),
    [state.outlet.location, customerLocation]
  );

  const isLocalFlat = useMemo(
    () => isLocalFlatRate(routeDistanceKm),
    [routeDistanceKm]
  );

  const deliveryFee = useMemo(
    () => calculateDeliveryFee(routeDistanceKm, state.tariff),
    [routeDistanceKm, state.tariff]
  );

  const cartDetails = useMemo(() => {
    return state.cart
      .map((c) => {
        const item = state.menuItems.find((m) => m.item_id === c.item_id);
        return item ? { ...c, item } : null;
      })
      .filter(
        (
          x
        ): x is {
          item_id: number;
          quantity: number;
          item: NonNullable<typeof x>['item'];
        } => x !== null
      );
  }, [state.cart, state.menuItems]);

  const subtotal = useMemo(
    () =>
      cartDetails.reduce(
        (sum, entry) => sum + entry.quantity * entry.item.price,
        0
      ),
    [cartDetails]
  );

  const totalCount = useMemo(
    () => cartDetails.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartDetails]
  );

  const totalPayment = cartDetails.length > 0 ? subtotal + deliveryFee : 0;

  const upcomingOrderId = useMemo(() => {
    const maxId = state.orders.reduce(
      (max, o) => Math.max(max, o.order_id),
      1000
    );
    return `#${maxId + 1}`;
  }, [state.orders]);

  // Active order for 5-stage tracking timeline
  const customerOrders = state.orders;

  const trackedOrder: Order | undefined = useMemo(() => {
    return (
      customerOrders.find((o) => o.order_id === state.activeOrderId) ??
      customerOrders[0]
    );
  }, [customerOrders, state.activeOrderId]);

  const handleSelectLandmark = (id: string) => {
    const found = DUSUN_TUING_LANDMARKS.find((l) => l.id === id);
    if (!found) return;
    setCustomerLocation(found.coords);
    setDeliveryAddress(found.address);
    setLandmark(found.landmark);
    setCheckoutError(null);
  };

  const handleOpenPaymentStep = () => {
    setCheckoutError(null);
    if (cartDetails.length === 0) {
      setCheckoutError('Pilih minimal 1 menu ikan asap terlebih dahulu.');
      return;
    }
    if (!deliveryAddress.trim()) {
      setCheckoutError('Mohon lengkapi alamat pengiriman.');
      return;
    }
    if (!isInZone) {
      setCheckoutError(
        'Titik antar berada di luar zona layanan Dusun Tuing. Geser pin ke dalam area poligon hijau.'
      );
      return;
    }
    setPaymentMethod('QRIS');
    setPaymentModalOpen(true);
  };

  const handleConfirmOrder = () => {
    const res = placeOrder({
      deliveryAddress,
      landmark,
      deliveryLocation: customerLocation,
      paymentMethod,
      customerName:
        currentUser.role === 'CUSTOMER'
          ? currentUser.full_name
          : 'Ahmad Pelanggan',
      customerPhone:
        currentUser.role === 'CUSTOMER'
          ? currentUser.phone_number
          : '081234567890',
    });
    if (!res.ok) {
      setCheckoutError(res.message);
      setPaymentModalOpen(false);
      return;
    }
    setPaymentModalOpen(false);
    const trackerEl = document.getElementById('lacak-pesanan');
    if (trackerEl) {
      trackerEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Compute 5-stage progress index (0 to 4)
  const getOrderStageIndex = (order: Order): number => {
    if (order.order_status === 'PENDING') return 0;
    if (!order.delivery) return 1;
    if (order.delivery.delivery_status === 'DELIVERED') return 4;
    if (order.delivery.delivery_status === 'ON_DELIVERY') return 3;
    if (order.delivery.pickup_confirmed) return 2;
    return 1;
  };

  const trackingStages = [
    {
      key: 'PENDING',
      title: 'Menunggu Konfirmasi',
      code: 'PENDING',
      desc: 'Pesanan masuk, menunggu verifikasi pembayaran oleh Admin.',
    },
    {
      key: 'PAID',
      title: 'Dibayar & Disiapkan',
      code: 'PAID',
      desc: 'Dapur Dusun Tuing mengemas ikan asap hangat untuk Anda.',
    },
    {
      key: 'PICKUP',
      title: 'Diambil Kurir',
      code: 'PICKUP',
      desc: 'Kurir telah mengambil paket ikan asap di outlet.',
    },
    {
      key: 'ON_DELIVERY',
      title: 'Sedang Diantar',
      code: 'ON_DELIVERY',
      desc: 'Kurir dalam perjalanan menuju titik pin lokasi Anda.',
    },
    {
      key: 'DELIVERED',
      title: 'Pesanan Selesai',
      code: 'DELIVERED',
      desc: 'Pesanan telah diterima dengan selamat di alamat tujuan.',
    },
  ];

  return (
    <div id="top" className="mx-auto max-w-7xl px-4 py-5 sm:px-6 space-y-6">
      {/* 1. Compact Hero Banner */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center p-5 sm:p-7 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#D97706]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Buka Setiap Hari {state.outlet.operating_hours}
              </span>
              <span aria-hidden="true">·</span>
              <span>Dusun Tuing, Kec. Riau Silip, Kab. Bangka</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold leading-tight tracking-tight text-[#0B1F3A] text-balance">
              Hangatnya Asap, Aslinya Pesisir Dusun Tuing
            </h1>

            <p className="max-w-xl text-sm sm:text-base leading-relaxed text-slate-600">
              Ikan tangkapan nelayan pagi hari yang diasap langsung di atas bara
              kayu bakau tradisional. Pesan hangat langsung dari dapur pesisir
              dengan validasi jarak dan pengantaran kurir lokal.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#menu-katalog"
                className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] transition-colors whitespace-nowrap"
              >
                <span>Pilih Ikan Asap</span>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4 text-[#D97706]" />
                <span>
                  Buka Keranjang ({totalCount}) · {formatIDR(subtotal)}
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-[#0B1F3A]">
            {!heroImgFailed ? (
              <img
                src={HERO_SMOKEHOUSE_IMAGE}
                alt="Proses pengasapan ikan tradisional di pesisir Dusun Tuing Bangka"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B1F3A] to-[#1E293B] p-6 text-center text-white">
                <Flame className="mb-2 h-10 w-10 text-[#F59E0B]" />
                <p className="font-display text-base font-bold">
                  Dapur Pengasapan Dusun Tuing
                </p>
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/85 via-[#0B1F3A]/20 to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
              <span className="font-semibold">{state.outlet.outlet_name}</span>
              <span className="font-mono tabular-nums text-amber-300">
                Ongkir Dekat Rp3.000 · {formatIDR(state.tariff.baseFare)} +{' '}
                {formatIDR(state.tariff.perKmRate)}/km
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Full-Width 4-Column Menu & Catch Stock Catalog (8 Authentic Coastal Dishes) */}
      <section id="menu-katalog" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1F3A]">
              Menu & Stok Tangkapan Hari Ini
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Stok diperbarui setiap pagi sesuai hasil tangkapan nelayan Dusun
              Tuing.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {state.menuItems.length} Menu Pesisir
            </span>
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132C4E] transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[#F59E0B]" />
              <span>Checkout ({totalCount})</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {state.menuItems.map((item) => {
            const inCart =
              state.cart.find((c) => c.item_id === item.item_id)?.quantity ?? 0;
            const isOut = item.stock <= 0;
            const isLow = item.stock > 0 && item.stock <= 5;
            const imgBroken = failedMenuIds[item.item_id];

            return (
              <article
                key={item.item_id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  {!imgBroken ? (
                    <img
                      src={item.image_url}
                      alt={item.item_name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedMenuIds((prev) => ({
                          ...prev,
                          [item.item_id]: true,
                        }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B1F3A] to-[#1E293B] p-4 text-center text-white">
                      <Flame className="mb-1.5 h-8 w-8 text-[#F59E0B]" />
                      <span className="text-xs font-semibold">
                        {item.item_name}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-500 truncate">
                        {item.smoking_wood}
                      </span>
                      <span
                        className={`font-semibold tabular-nums whitespace-nowrap ${
                          isOut
                            ? 'text-red-600'
                            : isLow
                            ? 'text-[#D97706]'
                            : 'text-emerald-700'
                        }`}
                      >
                        {isOut ? 'Stok Habis' : `Stok ${item.stock}`}
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] leading-snug">
                      {item.item_name}
                    </h3>

                    <p className="text-xs leading-relaxed text-slate-600 line-clamp-3">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="min-w-0">
                      <span className="block truncate text-[11px] text-slate-500">
                        {item.serving_note}
                      </span>
                      <span className="font-mono text-base font-bold text-[#0B1F3A] tabular-nums">
                        {formatIDR(item.price)}
                      </span>
                    </div>

                    {inCart === 0 ? (
                      <button
                        type="button"
                        disabled={isOut}
                        onClick={() => addToCart(item.item_id, true)}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isOut
                            ? 'cursor-not-allowed bg-slate-200 text-slate-500'
                            : 'bg-[#D97706] text-white hover:bg-[#B45309]'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Tambah</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#FAF8F5] p-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Kurangi ${item.item_name}`}
                          onClick={() => updateCartQty(item.item_id, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-[#0B1F3A] hover:bg-slate-100 border border-slate-200"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">
                          {inCart}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tambah ${item.item_name}`}
                          disabled={inCart >= item.stock}
                          onClick={() => updateCartQty(item.item_id, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md bg-[#D97706] text-white hover:bg-[#B45309] disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Visual 5-Stage Order Tracking Timeline */}
      <section
        id="lacak-pesanan"
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0B1F3A]">
              Lacak Status Pesanan Pelanggan
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Pantau perkembangan pesanan secara langsung mulai dari konfirmasi
              admin hingga pengantaran kurir.
            </p>
          </div>

          {customerOrders.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {customerOrders.slice(0, 5).map((ord) => {
                const active = trackedOrder?.order_id === ord.order_id;
                return (
                  <button
                    key={ord.order_id}
                    type="button"
                    onClick={() => setActiveOrderId(ord.order_id)}
                    className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                        : 'border-slate-200 bg-[#FAF8F5] text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    #{ord.order_id} · {ord.customer_name.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!trackedOrder ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Belum ada pesanan aktif. Buat pesanan pertama Anda melalui menu di
            atas.
          </div>
        ) : (
          <div className="space-y-5">
            {/* Order Header Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#FAF8F5] border border-slate-200 px-4 py-3 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <span className="font-mono font-bold text-[#0B1F3A]">
                  Pesanan #{trackedOrder.order_id}
                </span>
                <span aria-hidden="true">·</span>
                <span>{trackedOrder.customer_name}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-500">
                  {formatTimeWIB(trackedOrder.created_at)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#D97706]">
                  {trackedOrder.payment_method === 'TRANSFER_BANK'
                    ? 'Transfer Bank'
                    : trackedOrder.payment_method}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {trackedOrder.order_status === 'PENDING' &&
                  trackedOrder.payment_method === 'QRIS' && (
                    <button
                      type="button"
                      onClick={() => setQrisPreviewOrder(trackedOrder)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D97706] bg-white px-2.5 py-1 text-xs font-bold text-[#D97706] hover:bg-amber-50 whitespace-nowrap"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>Lihat Kode QRIS</span>
                    </button>
                  )}
                <div className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                  Total {formatIDR(trackedOrder.total_amount)} (
                  {formatDistanceKm(trackedOrder.distance_km)})
                </div>
              </div>
            </div>

            {/* 5-Stage Progress Stepper */}
            {(() => {
              const currentIdx = getOrderStageIndex(trackedOrder);
              const courier = trackedOrder.delivery
                ? state.users.find(
                    (u) => u.user_id === trackedOrder.delivery?.courier_id
                  )
                : undefined;

              return (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                    {trackingStages.map((stage, idx) => {
                      const isCompleted = idx < currentIdx;
                      const isCurrent = idx === currentIdx;
                      return (
                        <div
                          key={stage.key}
                          className={`rounded-lg border p-3 transition-colors ${
                            isCurrent
                              ? 'border-[#D97706] bg-amber-50/70'
                              : isCompleted
                              ? 'border-emerald-200 bg-emerald-50/60'
                              : 'border-slate-200 bg-white opacity-65'
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-bold ${
                                isCurrent
                                  ? 'bg-[#D97706] text-white'
                                  : isCompleted
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {isCompleted ? '✓' : idx + 1}
                            </span>
                            <span className="font-mono text-[10px] font-semibold text-slate-500">
                              {stage.code}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-[#0B1F3A]">
                            {stage.title}
                          </p>
                          <p className="mt-1 text-[11px] leading-snug text-slate-600">
                            {stage.desc}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Receipt & Route Preview */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1">
                    <div className="md:col-span-7 rounded-lg border border-slate-200 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]">
                          <Package className="h-4 w-4 text-[#D97706]" />
                          Rincian Item & Alamat Antar
                        </span>
                        {courier && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <Truck className="h-3.5 w-3.5" />
                            Kurir: {courier.full_name} ({courier.phone_number})
                          </span>
                        )}
                      </div>
                      <ul className="divide-y divide-slate-100 text-xs">
                        {trackedOrder.items.map((it) => (
                          <li
                            key={it.item_id}
                            className="flex justify-between py-1.5 text-slate-700"
                          >
                            <span>
                              {it.quantity}× {it.item_name}
                            </span>
                            <span className="font-mono font-semibold tabular-nums">
                              {formatIDR(it.unit_price * it.quantity)}
                            </span>
                          </li>
                        ))}
                        <li className="flex justify-between py-1.5 text-slate-500">
                          <span>
                            Ongkos Kirim (
                            {formatDistanceKm(trackedOrder.distance_km)})
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatIDR(trackedOrder.delivery_fee)}
                          </span>
                        </li>
                      </ul>
                      <div className="border-t border-slate-100 pt-2 text-xs text-slate-600">
                        <strong className="text-[#0B1F3A]">Tujuan:</strong>{' '}
                        {trackedOrder.delivery_address}
                        {trackedOrder.landmark
                          ? ` (${trackedOrder.landmark})`
                          : ''}
                      </div>
                    </div>

                    <div className="md:col-span-5">
                      <CoastalMap
                        outletLocation={state.outlet.location}
                        coverageArea={state.outlet.coverage_area}
                        customerLocation={trackedOrder.delivery_location}
                        interactiveCustomerPin={false}
                        showRouteLine={true}
                        isInZone={true}
                        heightClass="h-52"
                        zoom={15}
                      />
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </section>

      {/* Spacious Slide-Over Checkout Drawer */}
      {cartDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1F3A]/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-drawer-title"
        >
          <div
            className="fixed inset-0"
            onClick={() => setCartDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl border-l border-slate-200">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0B1F3A] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#F59E0B]" />
                <div>
                  <h2
                    id="checkout-drawer-title"
                    className="font-display text-lg font-bold"
                  >
                    Keranjang & Pengiriman Dusun Tuing
                  </h2>
                  <p className="text-xs text-slate-300">
                    {totalCount} porsi dipilih · Tarif Dekat ≤1,5 km Rp3.000
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Tutup keranjang"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Checkout Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Cart Items Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Daftar Pesanan Anda
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setCartDrawerOpen(false)}
                      className="text-xs font-semibold text-[#D97706] hover:underline"
                    >
                      + Tambah Menu Lain
                    </button>
                    {cartDetails.length > 0 && (
                      <button
                        type="button"
                        onClick={clearCart}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Kosongkan</span>
                      </button>
                    )}
                  </div>
                </div>

                {cartDetails.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-[#FAF8F5] px-4 py-6 text-center">
                    <p className="text-sm font-semibold text-slate-700">
                      Keranjang masih kosong
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Pilih menu ikan asap segar di katalog untuk mulai memesan.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 px-3">
                    {cartDetails.map(({ item, quantity }) => (
                      <li
                        key={item.item_id}
                        className="flex items-center justify-between gap-2 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#0B1F3A]">
                            {item.item_name}
                          </p>
                          <p className="font-mono text-xs text-slate-500 tabular-nums">
                            {formatIDR(item.price)} × {quantity}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#FAF8F5] px-1 py-0.5">
                            <button
                              type="button"
                              aria-label={`Kurangi ${item.item_name}`}
                              onClick={() => updateCartQty(item.item_id, -1)}
                              className="p-1 text-slate-700 hover:text-[#0B1F3A]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Tambah ${item.item_name}`}
                              disabled={quantity >= item.stock}
                              onClick={() => updateCartQty(item.item_id, 1)}
                              className="p-1 text-slate-700 hover:text-[#0B1F3A] disabled:opacity-40"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <span className="w-20 text-right font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">
                            {formatIDR(item.price * quantity)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Address & Landmark */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Alamat Lengkap Pengiriman
                  </label>
                  <input
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Nama jalan, nomor rumah, RT/RW"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm text-[#1E293B] focus:border-[#D97706] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Patokan / Penanda Lokasi
                  </label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Contoh: Sebelah Masjid / Dermaga"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm text-[#1E293B] focus:border-[#D97706] focus:outline-none"
                  />
                </div>
              </div>

              {/* Interactive Street/Satellite Leaflet Map */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]">
                    <MapPin className="h-4 w-4 text-[#D97706]" />
                    Tentukan Titik Pin Antar (Klik / Geser Pin)
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {customerLocation.lat.toFixed(4)},{' '}
                    {customerLocation.lng.toFixed(4)}
                  </span>
                </div>

                {/* Quick Landmark Presets */}
                <div className="flex flex-wrap gap-1.5">
                  {DUSUN_TUING_LANDMARKS.map((lm) => {
                    const isSelected =
                      Math.abs(customerLocation.lat - lm.coords.lat) < 0.001 &&
                      Math.abs(customerLocation.lng - lm.coords.lng) < 0.001;
                    return (
                      <button
                        key={lm.id}
                        type="button"
                        onClick={() => handleSelectLandmark(lm.id)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                            : lm.id === 'luar-zona'
                            ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                            : 'border-slate-200 bg-[#FAF8F5] text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {lm.label}
                      </button>
                    );
                  })}
                </div>

                <CoastalMap
                  outletLocation={state.outlet.location}
                  coverageArea={state.outlet.coverage_area}
                  customerLocation={customerLocation}
                  onCustomerLocationChange={(coords) => {
                    setCustomerLocation(coords);
                    setCheckoutError(null);
                  }}
                  interactiveCustomerPin={true}
                  showRouteLine={true}
                  isInZone={isInZone}
                  heightClass="h-64"
                  zoom={15}
                />

                {/* Geospatial Validation & Local Flat Rate Badge */}
                {isInZone ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                      <span>
                        Dalam Zona Layanan · Jarak Rute{' '}
                        <span className="font-mono tabular-nums">
                          {formatDistanceKm(routeDistanceKm)}
                        </span>
                      </span>
                    </span>
                    {isLocalFlat && (
                      <span className="rounded-md bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white whitespace-nowrap">
                        Tarif Dekat Dusun Tuing (Rp3.000)
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    <AlertTriangle className="mt-0.5 h-4 w-4 text-red-600 shrink-0" />
                    <span>
                      Di Luar Zona Layanan Dusun Tuing (Jarak{' '}
                      {formatDistanceKm(routeDistanceKm)}). Geser pin ke dalam
                      area poligon hijau untuk melanjutkan pesanan.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Drawer Footer: Cost Breakdown & Buat Pesanan */}
            <div className="border-t border-slate-200 bg-[#FAF8F5] px-5 py-4 space-y-3">
              <div className="space-y-1 text-xs sm:text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal Menu ({totalCount} porsi)</span>
                  <span className="font-mono font-medium tabular-nums">
                    {formatIDR(subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>
                    Ongkos Kirim ({formatDistanceKm(routeDistanceKm)})
                    {isLocalFlat ? ' · Tarif Dekat' : ''}
                  </span>
                  <span className="font-mono font-medium tabular-nums">
                    {cartDetails.length > 0 ? formatIDR(deliveryFee) : 'Rp0'}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-[#0B1F3A]">
                  <span>Total Pembayaran</span>
                  <span className="font-mono text-[#D97706] tabular-nums">
                    {formatIDR(totalPayment)}
                  </span>
                </div>
              </div>

              {checkoutError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {checkoutError}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(false)}
                  className="w-1/3 rounded-lg border border-slate-300 bg-white px-3 py-3 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50 whitespace-nowrap"
                >
                  Lanjut Belanja
                </button>
                <button
                  type="button"
                  disabled={cartDetails.length === 0 || !isInZone}
                  onClick={handleOpenPaymentStep}
                  className="w-2/3 rounded-lg bg-[#D97706] px-4 py-3 text-sm font-bold text-white hover:bg-[#B45309] transition-colors disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap"
                >
                  Buat Pesanan
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Payment Selection Modal (Authentic QRIS / Transfer Bank / COD) */}
      {paymentModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3
                  id="payment-modal-title"
                  className="font-display text-lg font-bold text-[#0B1F3A]"
                >
                  Pembayaran Pesanan {upcomingOrderId}
                </h3>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  Total Tagihan: {formatIDR(totalPayment)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                aria-label="Tutup pilihan pembayaran"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Segmented Payment Tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-[#FAF8F5] p-1">
                {(
                  [
                    { id: 'QRIS' as PaymentMethod, label: 'QRIS' },
                    { id: 'TRANSFER_BANK' as PaymentMethod, label: 'Transfer Bank' },
                    { id: 'COD' as PaymentMethod, label: 'COD Tunai' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPaymentMethod(tab.id)}
                    className={`rounded-md py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                      paymentMethod === tab.id
                        ? 'bg-[#0B1F3A] text-white'
                        : 'text-slate-600 hover:text-[#0B1F3A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {paymentMethod === 'QRIS' && (
                <QrisPaymentCard
                  orderIdLabel={upcomingOrderId}
                  totalAmount={totalPayment}
                  onConfirmPaid={handleConfirmOrder}
                  confirmButtonLabel="Konfirmasi Sudah Bayar"
                />
              )}

              {paymentMethod === 'TRANSFER_BANK' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-[#FAF8F5] p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                      <Banknote className="h-5 w-5 text-[#D97706]" />
                      <span>Transfer Bank Daerah / Nasional</span>
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-700">
                      <p>
                        <strong>Bank Sumsel Babel:</strong>{' '}
                        <span className="font-mono font-bold text-[#0B1F3A]">
                          142-09-008812
                        </span>
                      </p>
                      <p>
                        <strong>Bank BRI Unit Riau Silip:</strong>{' '}
                        <span className="font-mono font-bold text-[#0B1F3A]">
                          3819-01-012233-53-1
                        </span>
                      </p>
                      <p>
                        Atas Nama: <strong>Ikan Asap Nusa Pesisir</strong>
                      </p>
                    </div>
                    <div className="border-t border-slate-200 pt-2 flex justify-between text-xs font-bold text-[#0B1F3A]">
                      <span>Jumlah Transfer</span>
                      <span className="font-mono text-[#D97706] tabular-nums">
                        {formatIDR(totalPayment)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleConfirmOrder}
                    className="w-full rounded-lg bg-[#D97706] px-4 py-3 text-sm font-bold text-white hover:bg-[#B45309]"
                  >
                    Konfirmasi Sudah Transfer & Kirim Pesanan
                  </button>
                </div>
              )}

              {paymentMethod === 'COD' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]">
                      <Navigation className="h-5 w-5 text-emerald-700" />
                      <span>Bayar di Tempat (COD)</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      Siapkan uang tunai sejumlah{' '}
                      <strong className="font-mono text-[#0B1F3A]">
                        {formatIDR(totalPayment)}
                      </strong>{' '}
                      untuk dibayarkan langsung kepada kurir Nusa Pesisir saat
                      paket tiba di lokasi Anda.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleConfirmOrder}
                    className="w-full rounded-lg bg-[#D97706] px-4 py-3 text-sm font-bold text-white hover:bg-[#B45309]"
                  >
                    Konfirmasi Pesanan COD
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reopen QRIS Slip Modal for Pending QRIS Orders */}
      {qrisPreviewOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                Kode QRIS Pesanan #{qrisPreviewOrder.order_id}
              </h3>
              <button
                type="button"
                onClick={() => setQrisPreviewOrder(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <QrisPaymentCard
              orderIdLabel={`#${qrisPreviewOrder.order_id}`}
              totalAmount={qrisPreviewOrder.total_amount}
              onConfirmPaid={() => setQrisPreviewOrder(null)}
              confirmButtonLabel="Tutup Jendela QRIS"
            />
          </div>
        </div>
      )}
    </div>
  );
};
