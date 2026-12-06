import React, { createContext, useContext, useEffect, useState } from 'react';
import { INITIAL_APP_STATE, MENU_IMAGES } from '../data/seed';
import {
  AppState,
  LatLng,
  MenuItem,
  Order,
  OrderItemDetail,
  PaymentMethod,
  TariffConfig,
  User,
  UserRole,
} from '../types';
import {
  calculateDeliveryFee,
  calculateRouteDistanceKm,
  isPointInPolygon,
} from '../utils/geo';

const STORAGE_KEY = 'ikan_asap_nusa_pesisir_state_v4';

interface PlaceOrderPayload {
  deliveryAddress: string;
  landmark?: string;
  deliveryLocation: LatLng;
  paymentMethod: PaymentMethod;
  customerName?: string;
  customerPhone?: string;
}

interface AppContextValue {
  state: AppState;
  currentUser: User;
  toastMessage: string | null;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  dismissToast: () => void;
  setActiveRole: (role: UserRole) => void;
  switchDemoUser: (userId: number) => void;
  loginWithPhone: (
    phone: string,
    password: string
  ) => { ok: boolean; message: string };
  registerCustomer: (
    fullName: string,
    phone: string,
    password: string
  ) => { ok: boolean; message: string };
  addToCart: (itemId: number, openDrawer?: boolean) => void;
  updateCartQty: (itemId: number, delta: number) => void;
  clearCart: () => void;
  setActiveOrderId: (orderId: number | null) => void;
  placeOrder: (
    payload: PlaceOrderPayload
  ) => { ok: boolean; message: string; order?: Order };
  confirmOrderPayment: (orderId: number) => void;
  assignCourier: (orderId: number, courierId: number) => void;
  advanceDeliveryStatus: (orderId: number) => void;
  updateMenuStock: (itemId: number, stock: number) => void;
  updateMenuItem: (
    itemId: number,
    updates: Partial<
      Pick<MenuItem, 'item_name' | 'price' | 'stock' | 'description'>
    >
  ) => void;
  addMenuItem: (item: {
    item_name: string;
    description: string;
    smoking_wood: string;
    serving_note: string;
    price: number;
    stock: number;
  }) => void;
  updateOutletLocation: (location: LatLng) => void;
  updateCoverageArea: (polygon: LatLng[]) => void;
  updateTariff: (tariff: TariffConfig) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function loadInitialState(): AppState {
  if (typeof window === 'undefined') return INITIAL_APP_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_APP_STATE;
    const parsed = JSON.parse(raw) as AppState;
    if (
      !parsed ||
      !Array.isArray(parsed.menuItems) ||
      !Array.isArray(parsed.orders) ||
      !parsed.outlet
    ) {
      return INITIAL_APP_STATE;
    }
    return parsed;
  } catch {
    return INITIAL_APP_STATE;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const showToast = (msg: string) => setToastMessage(msg);
  const dismissToast = () => setToastMessage(null);

  const currentUser =
    state.users.find((u) => u.user_id === state.currentUserId) ??
    state.users[0];

  const setActiveRole = (role: UserRole) => {
    if (role !== 'CUSTOMER') {
      setCartDrawerOpen(false);
    }
    setState((prev) => {
      const matchingUser =
        prev.users.find(
          (u) => u.user_id === prev.currentUserId && u.role === role
        ) ?? prev.users.find((u) => u.role === role);
      return {
        ...prev,
        activeRole: role,
        currentUserId: matchingUser ? matchingUser.user_id : prev.currentUserId,
      };
    });
  };

  const switchDemoUser = (userId: number) => {
    setState((prev) => {
      const target = prev.users.find((u) => u.user_id === userId);
      if (!target) return prev;
      if (target.role !== 'CUSTOMER') {
        setCartDrawerOpen(false);
      }
      return {
        ...prev,
        currentUserId: target.user_id,
        activeRole: target.role,
      };
    });
    showToast('Akun aktif berhasil diperbarui.');
  };

  const loginWithPhone = (phone: string, password: string) => {
    const cleanPhone = phone.replace(/\s+/g, '').trim();
    const found = state.users.find(
      (u) =>
        u.phone_number === cleanPhone && (u.password ?? '123456') === password
    );
    if (!found) {
      return {
        ok: false,
        message: 'Nomor telepon atau kata sandi tidak sesuai.',
      };
    }
    setState((prev) => ({
      ...prev,
      currentUserId: found.user_id,
      activeRole: found.role,
    }));
    showToast(`Selamat datang kembali, ${found.full_name}.`);
    return { ok: true, message: 'Berhasil masuk.' };
  };

  const registerCustomer = (
    fullName: string,
    phone: string,
    password: string
  ) => {
    const cleanPhone = phone.replace(/\s+/g, '').trim();
    const cleanName = fullName.trim();
    if (cleanName.length < 3) {
      return { ok: false, message: 'Nama lengkap minimal 3 karakter.' };
    }
    if (!/^08\d{8,12}$/.test(cleanPhone)) {
      return {
        ok: false,
        message:
          'Gunakan nomor telepon Indonesia valid (contoh: 081234567890).',
      };
    }
    if (password.length < 4) {
      return { ok: false, message: 'Kata sandi minimal 4 karakter.' };
    }
    const exists = state.users.some((u) => u.phone_number === cleanPhone);
    if (exists) {
      return {
        ok: false,
        message: 'Nomor telepon sudah terdaftar. Silakan masuk.',
      };
    }
    const newId =
      state.users.reduce((max, u) => Math.max(max, u.user_id), 0) + 1;
    const newUser: User = {
      user_id: newId,
      full_name: cleanName,
      phone_number: cleanPhone,
      password,
      role: 'CUSTOMER',
      created_at: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      currentUserId: newId,
      activeRole: 'CUSTOMER',
    }));
    showToast(`Akun pelanggan ${cleanName} berhasil didaftarkan.`);
    return { ok: true, message: 'Pendaftaran berhasil.' };
  };

  const addToCart = (itemId: number, openDrawer = true) => {
    let addedName = '';
    setState((prev) => {
      const menuItem = prev.menuItems.find((m) => m.item_id === itemId);
      if (!menuItem || menuItem.stock <= 0) return prev;
      addedName = menuItem.item_name;
      const existing = prev.cart.find((c) => c.item_id === itemId);
      if (existing) {
        if (existing.quantity >= menuItem.stock) {
          return prev;
        }
        return {
          ...prev,
          cart: prev.cart.map((c) =>
            c.item_id === itemId ? { ...c, quantity: c.quantity + 1 } : c
          ),
        };
      }
      return {
        ...prev,
        cart: [...prev.cart, { item_id: itemId, quantity: 1 }],
      };
    });
    if (openDrawer) {
      setCartDrawerOpen(true);
    }
    if (addedName) {
      showToast(`${addedName} ditambahkan ke keranjang.`);
    }
  };

  const updateCartQty = (itemId: number, delta: number) => {
    setState((prev) => {
      const menuItem = prev.menuItems.find((m) => m.item_id === itemId);
      if (!menuItem) return prev;
      const existing = prev.cart.find((c) => c.item_id === itemId);
      if (!existing && delta > 0 && menuItem.stock > 0) {
        return {
          ...prev,
          cart: [...prev.cart, { item_id: itemId, quantity: 1 }],
        };
      }
      if (!existing) return prev;
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        return {
          ...prev,
          cart: prev.cart.filter((c) => c.item_id !== itemId),
        };
      }
      const clampedQty = Math.min(nextQty, menuItem.stock);
      return {
        ...prev,
        cart: prev.cart.map((c) =>
          c.item_id === itemId ? { ...c, quantity: clampedQty } : c
        ),
      };
    });
  };

  const clearCart = () => {
    setState((prev) => ({ ...prev, cart: [] }));
  };

  const setActiveOrderId = (orderId: number | null) => {
    setState((prev) => ({ ...prev, activeOrderId: orderId }));
  };

  const placeOrder = (payload: PlaceOrderPayload) => {
    if (state.cart.length === 0) {
      return { ok: false, message: 'Keranjang belanja masih kosong.' };
    }
    if (!payload.deliveryAddress.trim()) {
      return { ok: false, message: 'Mohon isi alamat lengkap pengiriman.' };
    }
    const inZone = isPointInPolygon(
      payload.deliveryLocation,
      state.outlet.coverage_area
    );
    if (!inZone) {
      return {
        ok: false,
        message:
          'Titik pengiriman berada di luar zona layanan Dusun Tuing. Geser pin ke dalam area hijau.',
      };
    }

    const orderItems: OrderItemDetail[] = [];
    for (const c of state.cart) {
      const menuItem = state.menuItems.find((m) => m.item_id === c.item_id);
      if (!menuItem) continue;
      if (c.quantity > menuItem.stock) {
        return {
          ok: false,
          message: `Stok ${menuItem.item_name} tidak mencukupi (tersisa ${menuItem.stock} porsi).`,
        };
      }
      orderItems.push({
        item_id: menuItem.item_id,
        item_name: menuItem.item_name,
        quantity: c.quantity,
        unit_price: menuItem.price,
      });
    }

    if (orderItems.length === 0) {
      return { ok: false, message: 'Tidak ada item menu yang valid.' };
    }

    const subtotal = orderItems.reduce(
      (sum, item) => sum + item.quantity * item.unit_price,
      0
    );
    const distanceKm = calculateRouteDistanceKm(
      state.outlet.location,
      payload.deliveryLocation
    );
    const deliveryFee = calculateDeliveryFee(distanceKm, state.tariff);
    const totalAmount = subtotal + deliveryFee;

    const nextOrderId =
      state.orders.reduce((max, o) => Math.max(max, o.order_id), 1000) + 1;

    const customerUser =
      currentUser.role === 'CUSTOMER'
        ? currentUser
        : state.users.find((u) => u.role === 'CUSTOMER') ?? currentUser;

    const newOrder: Order = {
      order_id: nextOrderId,
      user_id: customerUser.user_id,
      customer_name: payload.customerName?.trim() || customerUser.full_name,
      customer_phone: payload.customerPhone?.trim() || customerUser.phone_number,
      outlet_id: state.outlet.outlet_id,
      items: orderItems,
      subtotal_amount: subtotal,
      delivery_fee: deliveryFee,
      total_amount: totalAmount,
      distance_km: distanceKm,
      delivery_address: payload.deliveryAddress.trim(),
      landmark: payload.landmark?.trim() || undefined,
      delivery_location: payload.deliveryLocation,
      payment_method: payload.paymentMethod,
      order_status: 'PENDING',
      created_at: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => {
        const ordered = orderItems.find((oi) => oi.item_id === m.item_id);
        return ordered
          ? { ...m, stock: Math.max(0, m.stock - ordered.quantity) }
          : m;
      }),
      orders: [newOrder, ...prev.orders],
      cart: [],
      activeOrderId: nextOrderId,
    }));

    setCartDrawerOpen(false);
    showToast(
      `Pesanan #${nextOrderId} berhasil dibuat dan menunggu konfirmasi admin.`
    );
    return { ok: true, message: 'Pesanan berhasil dibuat.', order: newOrder };
  };

  const confirmOrderPayment = (orderId: number) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.order_id === orderId ? { ...o, order_status: 'PAID' } : o
      ),
    }));
    showToast(`Pembayaran pesanan #${orderId} dikonfirmasi (PAID).`);
  };

  const assignCourier = (orderId: number, courierId: number) => {
    const courier = state.users.find(
      (u) => u.user_id === courierId && u.role === 'COURIER'
    );
    setState((prev) => {
      const maxDeliveryId = prev.orders.reduce(
        (max, o) => Math.max(max, o.delivery?.delivery_id ?? 0),
        0
      );
      return {
        ...prev,
        orders: prev.orders.map((o) => {
          if (o.order_id !== orderId) return o;
          return {
            ...o,
            order_status: 'PAID',
            delivery: {
              delivery_id: o.delivery?.delivery_id ?? maxDeliveryId + 1,
              order_id: orderId,
              courier_id: courierId,
              distance_km: o.distance_km,
              delivery_fee: o.delivery_fee,
              delivery_status: 'PICKUP',
              pickup_confirmed: false,
              updated_at: new Date().toISOString(),
            },
          };
        }),
      };
    });
    showToast(
      `Kurir ${courier?.full_name ?? ''} ditugaskan untuk pesanan #${orderId}.`
    );
  };

  const advanceDeliveryStatus = (orderId: number) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => {
        if (o.order_id !== orderId || !o.delivery) return o;
        const d = o.delivery;
        if (d.delivery_status === 'PICKUP' && !d.pickup_confirmed) {
          return {
            ...o,
            delivery: {
              ...d,
              pickup_confirmed: true,
              delivery_status: 'PICKUP',
              updated_at: new Date().toISOString(),
            },
          };
        }
        if (d.delivery_status === 'PICKUP' && d.pickup_confirmed) {
          return {
            ...o,
            delivery: {
              ...d,
              delivery_status: 'ON_DELIVERY',
              updated_at: new Date().toISOString(),
            },
          };
        }
        if (d.delivery_status === 'ON_DELIVERY') {
          return {
            ...o,
            delivery: {
              ...d,
              delivery_status: 'DELIVERED',
              updated_at: new Date().toISOString(),
            },
          };
        }
        return o;
      }),
    }));
    showToast(`Status pengantaran pesanan #${orderId} diperbarui.`);
  };

  const updateMenuStock = (itemId: number, stock: number) => {
    const safeStock = Math.max(0, Math.floor(stock));
    setState((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) =>
        m.item_id === itemId ? { ...m, stock: safeStock } : m
      ),
    }));
  };

  const updateMenuItem = (
    itemId: number,
    updates: Partial<
      Pick<MenuItem, 'item_name' | 'price' | 'stock' | 'description'>
    >
  ) => {
    setState((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) =>
        m.item_id === itemId ? { ...m, ...updates } : m
      ),
    }));
    showToast('Data menu berhasil diperbarui.');
  };

  const addMenuItem = (item: {
    item_name: string;
    description: string;
    smoking_wood: string;
    serving_note: string;
    price: number;
    stock: number;
  }) => {
    setState((prev) => {
      const nextId =
        prev.menuItems.reduce((max, m) => Math.max(max, m.item_id), 0) + 1;
      const newMenu: MenuItem = {
        item_id: nextId,
        outlet_id: prev.outlet.outlet_id,
        item_name: item.item_name.trim(),
        description: item.description.trim(),
        smoking_wood: item.smoking_wood.trim() || 'Asap Kayu Bakau',
        serving_note: item.serving_note.trim() || '1 Porsi Hangat + Sambal',
        price: Math.max(1000, item.price),
        stock: Math.max(0, item.stock),
        image_url: MENU_IMAGES.tongkol,
        created_at: new Date().toISOString(),
      };
      return {
        ...prev,
        menuItems: [...prev.menuItems, newMenu],
      };
    });
    showToast(`Menu baru "${item.item_name}" ditambahkan ke katalog.`);
  };

  const updateOutletLocation = (location: LatLng) => {
    setState((prev) => ({
      ...prev,
      outlet: {
        ...prev.outlet,
        location,
      },
    }));
    showToast('Koordinat outlet Dusun Tuing diperbarui.');
  };

  const updateCoverageArea = (polygon: LatLng[]) => {
    setState((prev) => ({
      ...prev,
      outlet: {
        ...prev.outlet,
        coverage_area: polygon,
      },
    }));
    showToast('Batas poligon zona layanan berhasil diperbarui.');
  };

  const updateTariff = (tariff: TariffConfig) => {
    setState((prev) => ({
      ...prev,
      tariff: {
        baseFare: Math.max(0, tariff.baseFare),
        perKmRate: Math.max(0, tariff.perKmRate),
      },
    }));
    showToast('Pengaturan tarif pengiriman disimpan.');
  };

  const resetDemoData = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_APP_STATE);
    setCartDrawerOpen(false);
    showToast('Data simulasi Dusun Tuing dikembalikan ke kondisi awal.');
  };

  return (
    <AppContext.Provider
      value={{
        state,
        currentUser,
        toastMessage,
        cartDrawerOpen,
        setCartDrawerOpen,
        dismissToast,
        setActiveRole,
        switchDemoUser,
        loginWithPhone,
        registerCustomer,
        addToCart,
        updateCartQty,
        clearCart,
        setActiveOrderId,
        placeOrder,
        confirmOrderPayment,
        assignCourier,
        advanceDeliveryStatus,
        updateMenuStock,
        updateMenuItem,
        addMenuItem,
        updateOutletLocation,
        updateCoverageArea,
        updateTariff,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppProvider');
  }
  return ctx;
}
