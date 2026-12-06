export type UserRole = 'CUSTOMER' | 'ADMIN' | 'COURIER';

export type OrderStatus = 'PENDING' | 'PAID' | 'CANCELLED';

export type DeliveryStatus = 'PICKUP' | 'ON_DELIVERY' | 'DELIVERED';

export type PaymentMethod = 'QRIS' | 'TRANSFER_BANK' | 'COD';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface User {
  user_id: number;
  full_name: string;
  phone_number: string;
  password?: string;
  role: UserRole;
  created_at: string;
}

export interface Outlet {
  outlet_id: number;
  outlet_name: string;
  phone_number: string;
  location: LatLng;
  coverage_area: LatLng[];
  operating_hours: string;
  address: string;
}

export interface TariffConfig {
  baseFare: number;
  perKmRate: number;
}

export interface MenuItem {
  item_id: number;
  outlet_id: number;
  item_name: string;
  description: string;
  smoking_wood: string;
  serving_note: string;
  price: number;
  stock: number;
  image_url: string;
  created_at: string;
}

export interface CartItem {
  item_id: number;
  quantity: number;
}

export interface OrderItemDetail {
  item_id: number;
  item_name: string;
  quantity: number;
  unit_price: number;
}

export interface Delivery {
  delivery_id: number;
  order_id: number;
  courier_id: number;
  distance_km: number;
  delivery_fee: number;
  delivery_status: DeliveryStatus;
  pickup_confirmed: boolean;
  updated_at: string;
}

export interface Order {
  order_id: number;
  user_id: number;
  customer_name: string;
  customer_phone: string;
  outlet_id: number;
  items: OrderItemDetail[];
  subtotal_amount: number;
  delivery_fee: number;
  total_amount: number;
  distance_km: number;
  delivery_address: string;
  landmark?: string;
  delivery_location: LatLng;
  payment_method: PaymentMethod;
  order_status: OrderStatus;
  created_at: string;
  delivery?: Delivery;
}

export interface AppState {
  activeRole: UserRole;
  currentUserId: number;
  outlet: Outlet;
  tariff: TariffConfig;
  users: User[];
  menuItems: MenuItem[];
  orders: Order[];
  cart: CartItem[];
  activeOrderId: number | null;
}
