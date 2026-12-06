import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowRight, BadgeCheck, Banknote, BarChart3, CalendarDays, ChefHat,
  Clock3, Download, Fish, Flame, MapPin, MapPinned, Minus, PackageCheck, Plus,
  Printer, QrCode, ShieldCheck, ShoppingBag, Star, Store, Truck, UserRound, Waves, X,
} from "lucide-react";
import L from "leaflet";
import { QRCodeSVG } from "qrcode.react";
import {
  GeoJSON, MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap,
  useMapEvents,
} from "react-leaflet";
import { api, clearSession, saveSession } from "./api";

const MAP_CENTER = { lat: -1.62, lng: 106.071 };
const DEFAULT_OUTLET = { lat: -1.6238, lng: 106.0525 };
const GOOGLE_MAPS_SEARCH = "https://www.google.com/maps/search/?api=1&query=Dusun+Tuing,+Desa+Mapur,+Riau+Silip,+Bangka";
const DEMO_QRIS_PAYLOAD = "00020101021126610014COM.GO-JEK.WWW01189360091431026384910215ID10263849102930303UMI51440014ID.CO.QRIS.WWW0215ID10263849102930303UMI5204549953033605802ID5925IKAN ASAP NUSA PESISIR6006BANGKA6105332536304A1B2";
const DELIVERY_AREAS = [
  { code: "dermaga", label: "Dusun Tuing (Sekitar Outlet)", fee: 3000, coordinates: { lat: -1.6250, lng: 106.0510 } },
  { code: "mapur-utara", label: "Dusun Mapur Utara", fee: 5000, coordinates: { lat: -1.6550, lng: 106.0350 } },
  { code: "pusat-mapur", label: "Pusat Desa Mapur", fee: 7000, coordinates: { lat: -1.6900, lng: 106.0180 } },
  { code: "perbatasan-mapur", label: "Perbatasan Desa Mapur (Dusun Terjauh)", fee: 10000, coordinates: { lat: -1.7450, lng: 105.9850 } },
];
const ROLE_INFO = [
  { role: "CUSTOMER", label: "Pelanggan", icon: UserRound },
  { role: "ADMIN", label: "Admin Usaha", icon: ShieldCheck },
  { role: "COURIER", label: "Kurir", icon: Truck },
];
const QUICK_REVIEW_TAGS = ["Ikan Asap Segar & Wangi", "Sambal Mantap", "Pengantaran Cepat", "Porsi Pas"];
const MENU_PHOTOS = [
  ["pari", "/assets/images/menu_ikan_pari_1796273165135.jpg"],
  ["tenggiri", "/assets/images/menu_ikan_tenggiri_1796273166402.jpg"],
  ["tongkol", "/assets/images/menu_ikan_tongkol_1796273168575.jpg"],
  ["keluarga", "/assets/images/menu_paket_keluarga_1796273167025.jpg"],
  ["kakap", "/assets/images/menu_kakap_merah_1796274397553.jpg"],
  ["kembung", "/assets/images/menu_kembung_banjar_1796274398363.jpg"],
  ["cumi", "/assets/images/menu_cumi_asap_1796274399214.jpg"],
  ["rusip", "/assets/images/menu_nasi_rusip_1796274399767.jpg"],
];
const HERO_PHOTO = "/assets/images/hero_smokehouse_tuing_1796273166861.jpg";

function money(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function orderStatusLabel(status) {
  const labels = {
    PENDING_CONFIRMATION: "Menunggu Konfirmasi Admin",
    PENDING: "Menunggu Konfirmasi",
    PREPARING: "Sedang Diproses di Dapur",
    READY: "Siap Ditugaskan ke Kurir",
    PAID: "Menunggu Penugasan Kurir",
    CONFIRMED: "Menunggu Penugasan Kurir",
    ON_DELIVERY: "Sedang Diantar Kurir",
    COMPLETED: "Selesai",
    CANCELLED: "Pesanan Ditolak / Dibatalkan",
  };
  return labels[status] || "Status pesanan diperbarui";
}

function paymentStatusLabel(status) {
  const labels = {
    UNPAID: "Menunggu Pembayaran",
    AWAITING_VERIFICATION: "Menunggu Verifikasi Pembayaran",
    VERIFIED: "Pembayaran Terverifikasi",
  };
  return labels[status] || "Status pembayaran diperbarui";
}

function StarRating({ rating, size = 14 }) {
  return (
    <span className="star-rating" aria-label={`${Number(rating) || 0} dari 5 bintang`} style={{ "--star-size": `${size}px` }}>
      {[1, 2, 3, 4, 5].map((star) => <Star key={star} size={size} fill={star <= Number(rating) ? "currentColor" : "none"} />)}
    </span>
  );
}

function isOfficialQrisPayload(payload) {
  const value = typeof payload === "string" ? payload.trim() : "";
  if (!value.startsWith("000201") || !value.includes("ID1026384910293")) return false;
  const crcMatch = value.match(/6304([A-Fa-f0-9]{4})$/);
  if (!crcMatch) return false;
  const fields = [];
  let offset = 0;
  while (offset < value.length) {
    const tag = value.slice(offset, offset + 2);
    const lengthText = value.slice(offset + 2, offset + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lengthText)) return false;
    const length = Number(lengthText);
    const fieldValue = value.slice(offset + 4, offset + 4 + length);
    if (fieldValue.length !== length) return false;
    fields.push([tag, fieldValue]);
    offset += 4 + length;
    if (tag === "63" && offset !== value.length) return false;
  }
  const merchant = fields.find(([tag]) => tag === "59")?.[1] || "";
  if (!merchant.toUpperCase().replace(/[^A-Z]/g, "").includes("IKANASAPNUSAPESISIR")) return false;
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(value.slice(0, -4))) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0") === crcMatch[1].toUpperCase();
}

function parsePoint(wkt) {
  const match = typeof wkt === "string" &&
    wkt.match(/POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)/i);
  return match ? { lng: Number(match[1]), lat: Number(match[2]) } : null;
}

function googleMapsCoordinates(value) {
  const text = String(value || "").trim();
  const raw = text.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  let match = raw;
  if (!match) {
    try {
      const url = new URL(text);
      const query = url.searchParams.get("q") || url.searchParams.get("query") || url.searchParams.get("ll");
      match = query?.match(/(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/);
      if (!match) match = url.pathname.match(/@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
    } catch {
      return null;
    }
  }
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function isGoogleMapsLink(value) {
  const text = String(value || "").trim();
  if (/^-?\d{1,2}(?:\.\d+)?\s*,\s*-?\d{1,3}(?:\.\d+)?$/.test(text)) return true;
  try {
    const url = new URL(text);
    const host = url.hostname.toLowerCase();
    const googleHost = host === "google.com" || host.endsWith(".google.com") ||
      host === "google.co.id" || host.endsWith(".google.co.id");
    return url.protocol === "https:" &&
      (host === "maps.app.goo.gl" || host === "goo.gl" || googleHost) &&
      (host === "maps.app.goo.gl" ||
        (host === "goo.gl" && url.pathname.startsWith("/maps")) ||
        host.startsWith("maps.google.") ||
        url.pathname.startsWith("/maps") ||
        Boolean(url.searchParams.get("q") || url.searchParams.get("query") || url.searchParams.get("ll")));
  } catch {
    return false;
  }
}

function googleDirectionsLink(url, location) {
  if (url && isGoogleMapsLink(url) && !googleMapsCoordinates(url)) return url;
  const destination = googleMapsCoordinates(url) || location;
  if (destination) {
    return `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}`;
  }
  return url && isGoogleMapsLink(url) ? url : GOOGLE_MAPS_SEARCH;
}

function parseGeometry(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function imageFor(itemName) {
  const name = String(itemName || "").toLowerCase();
  const match = MENU_PHOTOS.find(([key]) =>
    key === "keluarga"
      ? name.includes("keluarga")
      : key === "rusip"
        ? name.includes("rusip") || name.includes("nasi")
        : name.includes(key)
  );
  return match?.[1] || MENU_PHOTOS[0][1];
}

const outletIcon = L.divIcon({
  className: "map-marker",
  html: '<span class="map-marker-dot outlet-dot"></span>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});
const customerIcon = L.divIcon({
  className: "map-marker",
  html: '<span class="map-marker-dot customer-dot"></span>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

function MapClick({ onPick }) {
  useMapEvents({
    click(event) {
      onPick?.({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

function MapViewport({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], zoom);
  }, [center.lat, center.lng, map, zoom]);
  return null;
}

function InvalidateMapSize({ active }) {
  const map = useMap();
  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setTimeout(() => map.invalidateSize({ pan: false }), 120);
    return () => window.clearTimeout(timer);
  }, [active, map]);
  return null;
}

function CoastalMap({
  outlet,
  coverage,
  selected,
  route,
  onPick,
  invalidateOnOpen = false,
  className = "",
  center = MAP_CENTER,
  zoom = 15,
}) {
  const [layer, setLayer] = useState("street");
  const point = outlet || DEFAULT_OUTLET;
  const safeCoverage = coverage?.type === "Feature" ? coverage.geometry : coverage;
  const safeRoute = parseGeometry(route);
  return (
    <div className={`map-frame ${className}`}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        scrollWheelZoom
        className="coastal-map"
      >
        <MapViewport center={center} zoom={zoom} />
        <InvalidateMapSize active={invalidateOnOpen} />
        {layer === "street" ? (
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
        ) : (
          <TileLayer
            attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
        )}
        {onPick && <MapClick onPick={onPick} />}
        {safeCoverage?.type === "Polygon" && (
          <GeoJSON
            data={safeCoverage}
            style={{ color: "#16864b", weight: 2, fillColor: "#29b66b", fillOpacity: 0.16 }}
          />
        )}
        {Array.isArray(coverage) && coverage.length >= 3 && (
          <Polygon
            positions={coverage.map((entry) => [entry.lat, entry.lng])}
            pathOptions={{ color: "#16864b", weight: 2, fillColor: "#29b66b", fillOpacity: 0.16 }}
          />
        )}
        {point && (
          <Marker position={[point.lat, point.lng]} icon={outletIcon}>
            <Tooltip permanent direction="top" offset={[0, -9]} className="outlet-tooltip">
              Outlet Dusun Tuing
            </Tooltip>
          </Marker>
        )}
        {selected && (
          <Marker position={[selected.lat, selected.lng]} icon={customerIcon}>
            <Tooltip permanent direction="bottom" offset={[0, 9]} className="customer-tooltip">
              Titik Antar
            </Tooltip>
          </Marker>
        )}
        {safeRoute?.type && (
          <GeoJSON
            data={safeRoute}
            style={{ color: "#e99035", weight: 4, opacity: 0.9 }}
          />
        )}
      </MapContainer>
      <div className="map-layer-switch" role="group" aria-label="Pilih layer peta">
        <button
          type="button"
          className={layer === "street" ? "selected" : ""}
          onClick={() => setLayer("street")}
        >
          Peta
        </button>
        <button
          type="button"
          className={layer === "satellite" ? "selected" : ""}
          onClick={() => setLayer("satellite")}
        >
          Satelit
        </button>
      </div>
      <div className="map-coordinate">
        Dusun Tuing · {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
      </div>
    </div>
  );
}

function PaymentCountdown({ expiresAt }) {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!expiresAt) return undefined;
    const update = () => setRemaining(Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt]);
  if (!expiresAt) return null;
  if (remaining <= 0) return <span className="payment-expired">Waktu pembayaran habis</span>;
  return <span className="payment-countdown">Batas bayar {String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}</span>;
}

function Notice({ notice, clear }) {
  if (!notice) return null;
  return (
    <div className={`notice ${notice.type || "success"}`} role="status" aria-live="polite">
      <span>{notice.message}</span>
      <button type="button" className="icon-button" onClick={clear} aria-label="Tutup notifikasi">
        <X size={16} />
      </button>
    </div>
  );
}

function AuthDialog({ onClose, onSuccess }) {
  const [mode, setMode] = useState("login");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = mode === "register"
        ? { fullName, phone, password }
        : { phone, password };
      const result = await api(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      onSuccess(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="modal-card auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div className="modal-heading">
          <div>
            <span className="eyebrow">AKUN NUSA PESISIR</span>
            <h2 id="auth-title">{mode === "login" ? "Masuk ke akun" : "Daftar pelanggan"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup">
            <X />
          </button>
        </div>
        <div className="auth-tabs">
          <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Masuk</button>
          <button className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Daftar baru</button>
        </div>
        <form className="form-stack" onSubmit={submit}>
          {mode === "register" && (
            <label>Nama lengkap
              <input required maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} />
            </label>
          )}
          <label>Nomor telepon
            <input required autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="08xxxxxxxxxx" />
          </label>
          <label>Kata sandi
            <input required type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-gold full-width" disabled={busy}>
            {busy ? "Memproses..." : mode === "login" ? "Masuk" : "Buat akun"}
            <ArrowRight size={17} />
          </button>
        </form>
        <p className="form-footnote">Admin Usaha dan Kurir masuk memakai akun yang terdaftar untuk perannya.</p>
      </section>
    </div>
  );
}

function ProductCard({ item, add, quantity }) {
  const outOfStock = Number(item.stock) < 1;
  return (
    <article className="product-card">
      <div className="product-image">
        <img src={item.image_url || imageFor(item.item_name)} alt={item.item_name} loading="lazy" />
        <span className="product-tag"><Flame size={13} /> ASAP PILIHAN</span>
      </div>
      <div className="product-copy">
        <div className="product-meta">
          <span>{item.category || "IKAN ASAP"}</span>
          <span className={outOfStock ? "stock-out" : "stock-in"}>
            {outOfStock ? "Stok habis" : `Stok ${item.stock}`}
          </span>
        </div>
        <h3>{item.item_name}</h3>
        <p>{item.description}</p>
        <div className="product-bottom">
          <strong>{money(item.price)}</strong>
          <button
            type="button"
            className={quantity ? "add-button in-cart" : "add-button"}
            onClick={() => add(item)}
            disabled={outOfStock}
            aria-label={`Tambah ${item.item_name} ke keranjang`}
          >
            {quantity ? <>{quantity} <Plus size={16} /></> : <Plus size={18} />}
          </button>
        </div>
      </div>
    </article>
  );
}

function CustomerView({
  store,
  user,
  cart,
  setCart,
  cartOpen,
  setCartOpen,
  onRequireAuth,
  refresh,
  setNotice,
}) {
  const [orders, setOrders] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [ratingAverage, setRatingAverage] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviewOrder, setReviewOrder] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTags, setReviewTags] = useState([]);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [address, setAddress] = useState("");
  const [mapsLink, setMapsLink] = useState("");
  const [deliverySelection, setDeliverySelection] = useState(null);
  const [locationError, setLocationError] = useState("");
  const [quote, setQuote] = useState(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [resolvingMaps, setResolvingMaps] = useState(false);
  const mapsResolveTimer = useRef(null);
  const mapsResolveRequest = useRef(0);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("QRIS");
  const [paymentDeadline, setPaymentDeadline] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(900);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [tab, setTab] = useState("menu");
  const outlet = parsePoint(store?.outlet?.location_wkt) || DEFAULT_OUTLET;
  const coverage = parseGeometry(store?.outlet?.coverage_geojson);
  const products = store?.menu || [];
  const cartItems = useMemo(() => Object.entries(cart)
    .map(([id, quantity]) => ({
      item: products.find((entry) => entry.item_id === Number(id)),
      quantity,
    }))
    .filter((entry) => entry.item), [cart, products]);
  const count = cartItems.reduce((sum, entry) => sum + entry.quantity, 0);
  const subtotal = cartItems.reduce(
    (sum, entry) => sum + Number(entry.item.price) * entry.quantity,
    0,
  );
  const deliveryFee = quote?.covered ? Number(quote.deliveryFee) : 0;
  const total = subtotal + deliveryFee;
  const configuredQrisPayload = import.meta.env.VITE_QRIS_PAYLOAD || "";
  const qrisDemo = !isOfficialQrisPayload(configuredQrisPayload);
  const qrisPayload = qrisDemo ? DEMO_QRIS_PAYLOAD : configuredQrisPayload;
  const qrContainerRef = useRef(null);
  const transferAccounts = [
    {
      bank: "BRI",
      number: import.meta.env.VITE_TRANSFER_BRI_ACCOUNT || "3819-01-012233-53-1",
      owner: import.meta.env.VITE_TRANSFER_BRI_OWNER || "Ikan Asap Nusa Pesisir",
    },
    {
      bank: "Bank Sumsel Babel",
      number: import.meta.env.VITE_TRANSFER_BSB_ACCOUNT || "142-09-008812",
      owner: import.meta.env.VITE_TRANSFER_BSB_OWNER || "Ikan Asap Nusa Pesisir",
    },
  ];

  useEffect(() => {
    if (!paymentOpen || !paymentDeadline) return undefined;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((paymentDeadline - Date.now()) / 1000)));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [paymentDeadline, paymentOpen]);

  const loadOrders = useCallback(async () => {
    if (!user || user.role !== "CUSTOMER") {
      setOrders([]);
      return;
    }
    try {
      const data = await api("/orders");
      setOrders(data.orders);
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }, [setNotice, user]);

  const loadReviews = useCallback(async () => {
    try {
      const data = await api("/reviews");
      setReviews(data.reviews);
      setRatingAverage(Number(data.rating_average) || 0);
      setReviewCount(Number(data.review_count) || 0);
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }, [setNotice]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, refresh]);
  useEffect(() => () => window.clearTimeout(mapsResolveTimer.current), []);
  useEffect(() => {
    if (!user || user.role !== "CUSTOMER") return undefined;
    const interval = window.setInterval(loadOrders, 10000);
    return () => window.clearInterval(interval);
  }, [loadOrders, user]);
  useEffect(() => { loadReviews(); }, [loadReviews]);

  useEffect(() => {
    let active = true;
    if (!deliverySelection) {
      setQuote(null);
      setLoadingQuote(false);
      return () => { active = false; };
    }
    if (deliverySelection.resolvedQuote) {
      setQuote(deliverySelection.resolvedQuote);
      setLoadingQuote(false);
      return () => { active = false; };
    }
    setQuote(null);
    setLoadingQuote(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await api("/quote", {
          method: "POST",
          body: JSON.stringify({
            mapsUrl: deliverySelection.mapsUrl,
            areaCode: deliverySelection.areaCode,
            ...(deliverySelection.coordinates || {}),
          }),
        });
        if (active) setQuote(result);
      } catch (error) {
        if (active) setQuote({ covered: false, error: error.message });
      } finally {
        if (active) setLoadingQuote(false);
      }
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [deliverySelection]);

  function updateMapsLink(value) {
    setMapsLink(value);
    setDeliverySelection(null);
    setQuote(null);
    setLoadingQuote(false);
    setLocationError("");
    setResolvingMaps(false);
    window.clearTimeout(mapsResolveTimer.current);
    const requestId = ++mapsResolveRequest.current;
    const trimmed = value.trim();
    if (!trimmed) return;
    if (!isGoogleMapsLink(trimmed)) {
      setLocationError("Masukkan link Google Maps yang valid atau koordinat latitude,longitude.");
      return;
    }
    setResolvingMaps(true);
    mapsResolveTimer.current = window.setTimeout(async () => {
      try {
        const result = await api("/maps/resolve", {
          method: "POST",
          body: JSON.stringify({ url: trimmed }),
        });
        if (requestId !== mapsResolveRequest.current) return;
        const resolvedQuote = {
          covered: result.inCoverage,
          distanceKm: result.distanceKm,
          deliveryFee: result.shippingFee,
          error: result.inCoverage ? "" : result.message,
          source: "maps-resolve",
          routingSource: result.routingSource,
        };
        setDeliverySelection({
          mapsUrl: result.resolvedMapUrl,
          areaCode: "",
          coordinates: { lat: result.lat, lng: result.lng },
          label: "Lokasi dari Google Maps",
          resolvedQuote,
        });
        setQuote(resolvedQuote);
      } catch (error) {
        if (requestId !== mapsResolveRequest.current) return;
        setLocationError(error.message);
      } finally {
        if (requestId === mapsResolveRequest.current) setResolvingMaps(false);
      }
    }, 500);
  }

  function chooseDeliveryArea(area) {
    window.clearTimeout(mapsResolveTimer.current);
    mapsResolveRequest.current += 1;
    setResolvingMaps(false);
    const { lat, lng } = area.coordinates;
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    setAddress((current) => current.trim() ? current : area.label);
    setMapsLink(mapsUrl);
    setLocationError("");
    setDeliverySelection({ mapsUrl, areaCode: area.code, coordinates: area.coordinates, label: area.label });
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationError("Browser ini tidak mendukung akses lokasi GPS.");
      return;
    }
    window.clearTimeout(mapsResolveTimer.current);
    mapsResolveRequest.current += 1;
    setResolvingMaps(false);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const coordinates = {
          lat: Number(coords.latitude.toFixed(6)),
          lng: Number(coords.longitude.toFixed(6)),
        };
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${coordinates.lat},${coordinates.lng}`;
        setAddress((current) => current.trim() ? current : "Alamat dari lokasi GPS");
        setMapsLink(mapsUrl);
        setDeliverySelection({ mapsUrl, areaCode: "", coordinates, label: "Lokasi GPS pelanggan" });
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? "Izin lokasi ditolak. Aktifkan izin lokasi atau tempel link Google Maps."
          : "Lokasi GPS tidak berhasil didapatkan. Coba lagi atau tempel link Google Maps.";
        setLocationError(message);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }

  function add(item) {
    setCart((current) => ({
      ...current,
      [item.item_id]: Math.min((current[item.item_id] || 0) + 1, Number(item.stock)),
    }));
    setNotice({ message: `${item.item_name} ditambahkan ke keranjang.`, type: "success" });
  }

  function setQuantity(itemId, quantity) {
    setCart((current) => {
      const next = { ...current };
      if (quantity <= 0) delete next[itemId];
      else {
        const product = products.find((entry) => entry.item_id === Number(itemId));
        if (product) next[itemId] = Math.min(quantity, Number(product.stock));
      }
      return next;
    });
  }

  function openPayment() {
    if (!user) {
      setCartOpen(false);
      onRequireAuth();
      return;
    }
    if (!address.trim()) {
      setNotice({ message: "Alamat pengantaran wajib diisi.", type: "error" });
      return;
    }
    if (!cartItems.length || !quote?.covered || !deliverySelection) {
      setNotice({ message: "Pilih lokasi pengantaran atau tempel link Google Maps.", type: "error" });
      return;
    }
    setPaymentMethod("QRIS");
    setPaymentConfirmed(false);
    setPaymentDeadline(Date.now() + 15 * 60 * 1000);
    setPaymentOpen(true);
  }

  function downloadQris() {
    const svg = qrContainerRef.current?.querySelector("svg");
    if (!svg) return;
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "qris-ikan-asap-nusa-pesisir.svg";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function submitOrder() {
    setSubmitting(true);
    const actualPaymentConfirmed = paymentConfirmed && !(paymentMethod === "QRIS" && qrisDemo);
    try {
      const result = await api("/orders", {
        method: "POST",
        body: JSON.stringify({
          address: address.trim(),
          mapsUrl: deliverySelection.mapsUrl,
          deliveryNote: address.trim(),
          areaCode: deliverySelection.areaCode,
          ...(deliverySelection.coordinates || {}),
          paymentMethod,
          paymentConfirmed: actualPaymentConfirmed,
          items: cartItems.map(({ item, quantity }) => ({
            itemId: item.item_id,
            quantity,
          })),
        }),
      });
      setCart({});
      setAddress("");
      setPaymentOpen(false);
      setCartOpen(false);
      setTab("orders");
      setNotice({
        message: actualPaymentConfirmed
          ? `Pesanan #${result.order.order_id} tercatat dan menunggu verifikasi pembayaran Admin.`
          : qrisDemo && paymentMethod === "QRIS"
            ? `Pesanan demo #${result.order.order_id} dibuat; QR simulasi bukan pembayaran.`
            : `Pesanan #${result.order.order_id} berhasil dibuat.`,
        type: "success",
      });
      await loadOrders();
      refresh();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmPayment(orderId) {
    try {
      await api(`/orders/${orderId}/payment-confirmation`, { method: "PATCH" });
      setNotice({ message: `Konfirmasi pembayaran pesanan #${orderId} dikirim ke Admin.`, type: "success" });
      await loadOrders();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }

  async function cancelOrder(orderId) {
    try {
      await api(`/orders/${orderId}/cancel`, { method: "PATCH" });
      setNotice({ message: `Pesanan #${orderId} dibatalkan; stok dikembalikan.`, type: "success" });
      await loadOrders();
      refresh();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }

  async function confirmReceived(orderId) {
    try {
      await api(`/orders/${orderId}/received`, { method: "PATCH" });
      setNotice({ message: `Pesanan #${orderId} dikonfirmasi telah diterima.`, type: "success" });
      await loadOrders();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }

  function openReview(order) {
    setReviewOrder(order);
    setReviewRating(5);
    setReviewTags([]);
    setReviewComment("");
  }

  async function submitReview(event) {
    event.preventDefault();
    if (!reviewOrder) return;
    setReviewBusy(true);
    try {
      const data = await api(`/orders/${reviewOrder.order_id}/review`, {
        method: "POST",
        body: JSON.stringify({ rating: reviewRating, tags: reviewTags, comment: reviewComment }),
      });
      setOrders((current) => current.map((order) => order.order_id === reviewOrder.order_id
        ? { ...order, review: data.review }
        : order));
      setReviewOrder(null);
      setNotice({ message: "Terima kasih, ulasan Anda berhasil dikirim.", type: "success" });
      await loadReviews();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    } finally {
      setReviewBusy(false);
    }
  }

  return (
    <>
      {store?.outlet && !Boolean(Number(store.outlet.is_open)) && (
        <div className="store-closed-banner" role="status">
          <Store size={18} /><span><strong>Dapur sedang tutup sementara.</strong> Pesanan baru belum dapat dibuat.</span>
        </div>
      )}
      <section className="hero" id="top">
        <div className="hero-copy">
          <span className="hero-kicker"><span className="live-dot" /> HASIL LAUT PILIHAN · ASAP TRADISIONAL</span>
          <h1>Hangatnya asap,<br /><em>aslinya</em> pesisir.</h1>
          <p>Ikan asap pilihan dari perairan Dusun Tuing. Diolah dengan sabar, diantar dekat ke meja makan Anda.</p>
          <a className="button button-gold hero-button" href="#menu">
            Lihat menu hari ini <ArrowDown size={17} />
          </a>
          <div className="hero-meta">
            <span><BadgeCheck size={16} /> Hasil laut lokal</span>
            <span><ChefHat size={16} /> Diasap tradisional</span>
            <span><Truck size={16} /> Rasanya otentik</span>
          </div>
        </div>
        <div className="hero-image">
          <img src={HERO_PHOTO} alt="Proses pengasapan ikan tradisional di Dusun Tuing" />
          <div className="hero-image-caption">
            <span>DAPUR PENGASAPAN DUSUN TUING</span>
            <strong>Hangat langsung dari pesisir</strong>
          </div>
        </div>
      </section>

      <section className="menu-section" id="menu">
        <div className="section-heading">
          <div>
            <span className="eyebrow">DARI ASAPAN DUSUN TUING</span>
            <h2>Menu & stok tangkapan hari ini</h2>
            <p>Delapan menu pilihan, stok dan harga diperbarui langsung dari dapur.</p>
          </div>
          <div className="menu-heading-badges">
            <span className="menu-total"><span className="live-dot" /> {products.length} MENU TERSEDIA</span>
            <span className="rating-badge"><Star size={14} fill="currentColor" /> {ratingAverage.toFixed(1)} / 5.0 <small>({reviewCount} ulasan)</small></span>
          </div>
        </div>
        <div className="product-grid">
          {products.map((item) => (
            <ProductCard
              key={item.item_id}
              item={item}
              add={add}
              quantity={cart[item.item_id] || 0}
            />
          ))}
        </div>
        {!products.length && <div className="empty-state">Menu belum tersedia dari database.</div>}
      </section>

      <section className="testimonials-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">CERITA DARI PELANGGAN</span>
            <h2>Testimoni Pelanggan</h2>
            <p>Ulasan terbaru dari pelanggan yang sudah menikmati sajian kami.</p>
          </div>
          <span className="rating-badge"><Star size={15} fill="currentColor" /> {ratingAverage.toFixed(1)} / 5.0</span>
        </div>
        {!reviews.length ? <div className="empty-state">Belum ada ulasan pelanggan.</div> : (
          <div className="testimonial-grid">
            {reviews.slice(0, 6).map((review) => (
              <article className="testimonial-card" key={review.review_id}>
                <div className="testimonial-top">
                  <strong>{review.customer_name}</strong>
                  <StarRating rating={review.rating} />
                </div>
                <span className="testimonial-menu">{(review.items || []).map((item) => `${item.quantity}× ${item.item_name}`).join(" · ")}</span>
                <p>{review.comment || "Pelanggan memberikan rating tanpa komentar."}</p>
                {review.tags?.length > 0 && <div className="review-tags">{review.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
              </article>
            ))}
          </div>
        )}
      </section>

      {user?.role === "CUSTOMER" && (
        <section className="orders-section" id="pesanan">
          <div className="section-heading">
            <div>
              <span className="eyebrow">RIWAYAT DAN STATUS</span>
              <h2>Pesanan saya</h2>
              <p>Pantau verifikasi pembayaran dan perkembangan pengantaran.</p>
            </div>
            <PackageCheck size={25} />
          </div>
          {!orders.length ? (
            <div className="empty-state">Belum ada pesanan. Pilih menu untuk mulai memesan.</div>
          ) : (
            <div className="order-list">
              {orders.map((order) => {
                const stepIndex = {
                  PENDING_CONFIRMATION: 0, PENDING: 0, PREPARING: 1, READY: 1, PAID: 1,
                  CONFIRMED: 1, ON_DELIVERY: 2, COMPLETED: 3,
                }[order.order_status] ?? 0;
                const cancelled = order.order_status === "CANCELLED";
                return (
                <article className={`order-card ${cancelled ? "order-cancelled" : ""}`} key={order.order_id}>
                  <div className="order-card-top">
                    <div>
                      <span className="eyebrow">PESANAN #{order.order_id}</span>
                      <strong>{new Date(order.created_at).toLocaleString("id-ID")}</strong>
                    </div>
                    <span className={`status-pill status-${order.delivery_status || order.order_status}`}>
                      {orderStatusLabel(order.order_status)}
                    </span>
                  </div>
                  <div className="order-stepper-scroll">
                    <ol className="order-stepper" aria-label="Tahapan pesanan">
                      {[
                        ["Pesanan Dibuat", "Menunggu konfirmasi dapur"],
                        ["Diproses Dapur", "Pesanan diterima & sedang dimasak/dikemas"],
                        ["Diantar Kurir", "Kurir dalam perjalanan ke alamat Anda"],
                        ["Selesai", "Pesanan telah diterima"],
                      ].map(([title, description], index) => (
                        <li key={title} className={`${index <= stepIndex && !cancelled ? "reached" : ""} ${index === stepIndex && !cancelled ? "current" : ""}`}>
                          <span className="step-marker">{index < stepIndex && !cancelled ? "✓" : index + 1}</span>
                          <strong>{title}</strong>
                          <small>{description}</small>
                        </li>
                      ))}
                    </ol>
                  </div>
                  {cancelled && <p className="cancelled-order-note">Pesanan ini dibatalkan.</p>}
                  <div className="order-items">
                    {(order.items || []).map((item) => (
                      <span key={item.item_id}>{item.quantity}× {item.item_name}</span>
                    ))}
                  </div>
                  <div className="order-summary">
                    <span>{order.delivery_address}</span>
                    <strong>{money(order.total_amount)}</strong>
                  </div>
                  {order.delivery_maps_url && (
                    <a className="text-button delivery-maps-link" href={googleDirectionsLink(order.delivery_maps_url, parsePoint(order.location_wkt))} target="_blank" rel="noopener noreferrer">
                      Lihat lokasi di Google Maps
                    </a>
                  )}
                  <div className="order-payment-note">
                    <span><QrCode size={16} /> {order.payment_method === "COD" ? "Tunai saat diterima" : order.payment_method === "TRANSFER" ? "Transfer Bank" : "QRIS"} · {paymentStatusLabel(order.payment_status || "UNPAID")}</span>
                    {order.payment_method === "COD" && order.order_status === "ON_DELIVERY" && (
                      <strong className="cash-collect-label">Tagih tunai {money(order.total_amount)} saat tiba</strong>
                    )}
                    {order.payment_method !== "COD" && order.order_status === "PENDING_CONFIRMATION" && order.payment_status === "UNPAID" && (
                      <button type="button" className="text-button" onClick={() => confirmPayment(order.order_id)}>
                        Saya sudah membayar {order.payment_method === "QRIS" ? "lewat QRIS" : "lewat transfer"}
                      </button>
                    )}
                    {order.payment_method !== "COD" && order.payment_status === "UNPAID" && <PaymentCountdown expiresAt={order.payment_expires_at} />}
                    {order.order_status === "PENDING_CONFIRMATION" && order.payment_status === "AWAITING_VERIFICATION" && (
                      <span className="muted">Menunggu verifikasi Admin</span>
                    )}
                    {["PENDING_CONFIRMATION", "PREPARING"].includes(order.order_status) && (
                      <button type="button" className="danger-link" onClick={() => cancelOrder(order.order_id)}>
                        Batalkan Pesanan
                      </button>
                    )}
                  </div>
                  {order.delivery_status && (
                    <div className="order-tracking">
                      <span><Truck size={16} /> Tahap pengantaran: {order.delivery_status === "WAITING_ASSIGNMENT" ? "Menunggu kurir" : order.delivery_status === "PICKUP" ? "Kurir ditugaskan" : order.delivery_status === "ON_DELIVERY" ? "Dalam perjalanan" : "Telah diterima"}</span>
                      {order.courier_name && <span>Kurir: {order.courier_name}</span>}
                    </div>
                  )}
                  {order.order_status === "ON_DELIVERY" && (
                    <button type="button" className="button button-gold small-button received-button" onClick={() => confirmReceived(order.order_id)}>Pesanan Diterima</button>
                  )}
                  {order.review ? (
                    <div className="submitted-review">
                      <strong><StarRating rating={order.review.rating} /> Ulasan Anda</strong>
                      {order.review.tags?.length > 0 && <div className="review-tags">{order.review.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
                      {order.review.comment && <p>{order.review.comment}</p>}
                    </div>
                  ) : order.order_status === "COMPLETED" ? (
                    <button type="button" className="button button-outline small-button received-button" onClick={() => openReview(order)}>Beri Ulasan</button>
                  ) : null}
                </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {reviewOrder && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !reviewBusy) setReviewOrder(null);
        }}>
          <section className="modal-card review-modal" role="dialog" aria-modal="true" aria-labelledby="review-title">
            <div className="modal-heading">
              <div><span className="eyebrow">PESANAN #{reviewOrder.order_id}</span><h2 id="review-title">Beri Ulasan</h2></div>
              <button type="button" className="icon-button" onClick={() => setReviewOrder(null)} disabled={reviewBusy} aria-label="Tutup"><X /></button>
            </div>
            <form className="review-form" onSubmit={submitReview}>
              <fieldset className="review-rating-picker">
                <legend>Bagaimana pengalaman Anda?</legend>
                <div>
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button type="button" key={rating} className={rating <= reviewRating ? "selected" : ""} onClick={() => setReviewRating(rating)} aria-label={`${rating} bintang`}>
                      <Star size={30} fill="currentColor" />
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="review-tag-picker">
                <legend>Pilih yang paling sesuai</legend>
                <div>{QUICK_REVIEW_TAGS.map((tag) => (
                  <button type="button" key={tag} className={reviewTags.includes(tag) ? "selected" : ""} aria-pressed={reviewTags.includes(tag)} onClick={() => setReviewTags((current) => current.includes(tag) ? current.filter((entry) => entry !== tag) : [...current, tag])}>{tag}</button>
                ))}</div>
              </fieldset>
              <label>Komentar singkat
                <textarea maxLength={500} value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} placeholder="Ceritakan pengalaman Anda..." />
              </label>
              <button className="button button-gold full-width" type="submit" disabled={reviewBusy}>{reviewBusy ? "Mengirim ulasan..." : "Kirim Ulasan"}</button>
            </form>
          </section>
        </div>
      )}

      {cartOpen && (
        <div className="drawer-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setCartOpen(false);
        }}>
          <aside className="checkout-drawer" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
            <div className="drawer-header">
              <div>
                <span className="eyebrow">PESANANMU</span>
                <h2 id="checkout-title">Keranjang <span className="cart-number">{count}</span></h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setCartOpen(false)} aria-label="Tutup keranjang">
                <X />
              </button>
            </div>
            <div className="drawer-body">
              {!cartItems.length ? (
                <div className="empty-cart"><ShoppingBag size={30} /><p>Pilih menu ikan asap untuk mulai memesan.</p></div>
              ) : (
                <div className="cart-lines">
                  {cartItems.map(({ item, quantity }) => (
                    <div className="cart-line" key={item.item_id}>
                      <img src={imageFor(item.item_name)} alt="" />
                      <div className="cart-line-copy">
                        <strong>{item.item_name}</strong>
                        <span>{money(item.price)} / item</span>
                      </div>
                      <div className="quantity-control">
                        <button type="button" onClick={() => setQuantity(item.item_id, quantity - 1)} aria-label="Kurangi jumlah">
                          <Minus size={14} />
                        </button>
                        <span>{quantity}</span>
                        <button type="button" disabled={quantity >= Number(item.stock)} onClick={() => setQuantity(item.item_id, quantity + 1)} aria-label="Tambah jumlah">
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <label className="address-field">Alamat lengkap pengantaran
                <textarea required maxLength={255} value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Nama jalan, dusun, RT/RW, patokan rumah..." />
              </label>
              <section className="delivery-location-picker" aria-labelledby="delivery-location-title">
                <div className="map-prompt">
                  <MapPinned size={17} />
                  <span id="delivery-location-title">Lokasi Pengantaran</span>
                </div>
                <a className="button button-gold full-width" href={GOOGLE_MAPS_SEARCH} target="_blank" rel="noopener noreferrer">
                  <MapPinned size={17} /> Buka Google Maps
                </a>
                <p className="location-instructions">1. Klik Buka Google Maps → 2. Tandai lokasi rumah Anda, salin link lokasi, lalu tempel di bawah</p>
                <button type="button" className="button button-outline full-width" onClick={useCurrentLocation}>
                  <MapPin size={16} /> Gunakan Lokasi GPS Saya
                </button>
                <label className="address-field maps-link-field">Tempel Link Google Maps
                  <input
                    type="text"
                    value={mapsLink}
                    onChange={(event) => updateMapsLink(event.target.value)}
                    placeholder="https://maps.app.goo.gl/... atau -1.62, 106.05"
                    autoComplete="url"
                  />
                </label>
                {locationError && <p className="location-error" role="alert">{locationError}</p>}
                <div className="delivery-area-choices" role="group" aria-label="Pilih area pengantaran Dusun Tuing">
                  {DELIVERY_AREAS.map((area) => (
                    <button
                      type="button"
                      key={area.code}
                      className={`delivery-area-choice ${deliverySelection?.areaCode === area.code ? "active" : ""}`}
                      onClick={() => chooseDeliveryArea(area)}
                    >
                      <span>{area.label}</span>
                      <strong>{money(area.fee)}</strong>
                    </button>
                  ))}
                </div>
                {deliverySelection && (
                  <p className="selected-location-note">
                    Lokasi dipilih: <strong>{deliverySelection.label}</strong>
                    {" · "}
                    <a href={deliverySelection.mapsUrl} target="_blank" rel="noopener noreferrer">Lihat di Google Maps</a>
                  </p>
                )}
              </section>
              <div className={`coverage-status ${quote?.covered ? "covered" : quote ? "outside" : ""}`}>
                <MapPin size={16} />
                {loadingQuote || resolvingMaps
                  ? "Menghitung jarak & ongkir..."
                  : quote?.covered
                    ? `${quote.source === "maps-resolve" ? "Jarak terdeteksi: " : `${deliverySelection?.label || "Lokasi pengantaran"} · `}${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(quote.distanceKm)} km dari Dusun Tuing — Ongkir ${money(quote.deliveryFee)}`
                    : quote?.error || "Pilih area atau masukkan link Google Maps yang valid"}
              </div>
              {quote?.covered && (
                <div className="tariff-note">
                  Tarif Desa Mapur berdasarkan jarak garis lurus: 0–3 km Rp 3.000 · lebih dari 3–8 km Rp 5.000 · lebih dari 8–15 km Rp 7.000 · lebih dari 15–25 km Rp 10.000.
                </div>
              )}
            </div>
            <div className="drawer-footer">
              <div className="receipt-line"><span>Subtotal ({count} item)</span><strong>{money(subtotal)}</strong></div>
              <div className="receipt-line"><span>Ongkos kirim</span><strong>{quote?.covered ? money(deliveryFee) : "—"}</strong></div>
              <div className="receipt-total"><span>Total pembayaran</span><strong>{money(total)}</strong></div>
              <div className="drawer-actions">
                <button type="button" className="button button-outline" onClick={() => setCartOpen(false)}>Lanjut belanja</button>
                <button type="button" className="button button-gold" disabled={!cartItems.length || !deliverySelection || !quote?.covered || loadingQuote || resolvingMaps} onClick={openPayment}>
                  Lanjut pembayaran <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {paymentOpen && (
        <div className="modal-backdrop">
          <section className="modal-card payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-title">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">PEMBAYARAN NASIONAL</span>
                <h2 id="payment-title">Pilih metode pembayaran</h2>
                <p>Total tagihan <strong>{money(total)}</strong></p>
              </div>
              <button type="button" className="icon-button" onClick={() => setPaymentOpen(false)} aria-label="Tutup pembayaran">
                <X />
              </button>
            </div>
            <div className="payment-method-options" role="radiogroup" aria-label="Pilih metode pembayaran">
            {[
              { id: "QRIS", title: "QRIS", note: "Scan instan — GoPay, OVO, DANA, ShopeePay, Mobile Banking", icon: QrCode },
              { id: "COD", title: "COD / Tunai di tempat", note: "Bayar ke kurir saat ikan asap tiba", icon: Banknote },
              { id: "TRANSFER", title: "Transfer Bank", note: "BRI / Bank Sumsel Babel", icon: ArrowRight },
            ].map(({ id, title, note, icon: Icon }) => (
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === id}
                className={`payment-method-option ${paymentMethod === id ? "selected" : ""}`}
                key={id}
                onClick={() => { setPaymentMethod(id); setPaymentConfirmed(false); }}
              >
                <Icon size={20} />
                <span><strong>{title}</strong><small>{note}</small></span>
                <span className="payment-radio" />
              </button>
            ))}
            </div>

            {paymentMethod === "QRIS" && (
            <div className="payment-detail-card">
              <div className="qris-banner"><div className="qris-logo">QRIS</div><span>Quick Response Code Indonesian Standard</span><strong>GPN</strong></div>
              <div className="merchant-qris">
                <div className="qris-svg" ref={qrContainerRef}>
                  <QRCodeSVG value={qrisPayload.trim()} size={210} level="M" marginSize={3} title={qrisDemo ? "QRIS simulasi demo, bukan kode pembayaran" : "QRIS merchant Ikan Asap Nusa Pesisir"} />
                </div>
                <span className="qris-demo-label">{qrisDemo ? "QRIS Simulasi Demo" : "QRIS Merchant"}</span>
                {qrisDemo && <span className="qris-demo-notice">Kode ini hanya untuk demo dan tidak dapat digunakan untuk membayar. Pesanan demo tidak akan ditandai sebagai pembayaran terkonfirmasi.</span>}
                <strong className="merchant-name">IKAN ASAP NUSA PESISIR — Dusun Tuing</strong>
                <span>NMID: ID1026384910293</span>
                <span>Nominal yang dibayarkan: <strong>{money(total)}</strong></span>
                <PaymentCountdown expiresAt={paymentDeadline} />
                <button type="button" className="button button-outline" onClick={downloadQris}><QrCode size={16} /> Unduh QRIS</button>
              </div>
              {!qrisDemo && <p className="form-footnote">QRIS merchant statis: masukkan nominal tagihan di aplikasi pembayaran sebelum membayar.</p>}
            </div>
            )}

            {paymentMethod === "TRANSFER" && (
            <div className="payment-detail-card bank-details">
              <h3>Rekening tujuan transfer</h3>
              {transferAccounts.map(({ bank, number, owner }) => (
                <div className="bank-account" key={bank}>
                  <strong>{bank}</strong>
                  {number && owner ? <span>{number}<small>a.n. {owner}</small></span> : <span className="muted">Detail rekening belum tersedia; silakan hubungi outlet.</span>}
                </div>
              ))}
              <p>Total transfer: <strong>{money(total)}</strong></p>
            </div>
            )}

            {paymentMethod === "COD" && (
            <div className="payment-detail-card cash-details">
              <Banknote size={28} />
              <strong>Bayar tunai ke kurir saat pesanan tiba</strong>
              <span>Siapkan uang sebesar {money(total)}.</span>
            </div>
            )}

            {(paymentMethod === "QRIS" || paymentMethod === "TRANSFER") && (
            <label className="payment-confirm-check">
              <input type="checkbox" checked={paymentConfirmed} onChange={(event) => setPaymentConfirmed(event.target.checked)} />
              {paymentMethod === "QRIS" && qrisDemo
                ? "Saya memahami QR ini hanya simulasi demo, bukan bukti pembayaran."
                : "Saya sudah membayar dan meminta Admin memverifikasi pembayaran ini."}
            </label>
            )}
            <div className="payment-total">
            <span>Nomor telepon akun: {user?.phone_number}</span>
            <strong>{money(total)}</strong>
            </div>
            <button
            type="button"
            className="button button-gold full-width"
            disabled={submitting || !Boolean(Number(store?.outlet?.is_open ?? 1)) || (paymentMethod === "QRIS" && (secondsLeft <= 0 || !paymentConfirmed))}
            onClick={submitOrder}
            >
            {submitting ? "Menyimpan pesanan..." : paymentMethod === "QRIS" && qrisDemo ? "Buat Pesanan Demo QRIS" : paymentMethod === "QRIS" ? "Buat Pesanan & Konfirmasi Pembayaran" : paymentMethod === "COD" ? "Buat Pesanan COD" : paymentConfirmed ? "Buat Pesanan & Konfirmasi Transfer" : "Buat Pesanan Transfer"}
            <ArrowRight size={17} />
            </button>
            <p className="form-footnote">Pembayaran non-COD menunggu verifikasi Admin melalui API.</p>
          </section>
        </div>
      )}
    </>
  );
}

function AdminView({ store, refresh, refreshKey, setNotice, activeTab, setActiveTab }) {
  const [orders, setOrders] = useState([]);
  const [couriers, setCouriers] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reviewSummary, setReviewSummary] = useState({ rating_average: 0, review_count: 0 });
  const [newCourier, setNewCourier] = useState({ name: "", phone: "", password: "" });
  const [courierBusy, setCourierBusy] = useState(false);
  const [summary, setSummary] = useState({});
  const [menu, setMenu] = useState([]);
  const [busy, setBusy] = useState(false);
  const [newProduct, setNewProduct] = useState({
    itemName: "", category: "Ikan Asap", description: "", price: "", costPrice: "", stock: "", imageUrl: "",
  });
  const [outletForm, setOutletForm] = useState({});
  const [coveragePoints, setCoveragePoints] = useState([]);
  const [drawingCoverage, setDrawingCoverage] = useState(false);
  const [orderFilter, setOrderFilter] = useState("all");
  const [selectedCouriers, setSelectedCouriers] = useState({});
  const [reportPeriod, setReportPeriod] = useState("today");
  const [reportDate, setReportDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });
  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const outlet = parsePoint(store?.outlet?.location_wkt) || DEFAULT_OUTLET;
  const savedCoverage = useMemo(
    () => parseGeometry(store?.outlet?.coverage_geojson),
    [store?.outlet?.coverage_geojson],
  );
  const reportRange = useMemo(() => {
    const end = new Date(`${reportDate}T00:00:00`);
    const start = new Date(end);
    if (reportPeriod === "yesterday") {
      start.setDate(start.getDate() - 1);
      end.setTime(start.getTime());
    }
    if (reportPeriod === "week") start.setDate(start.getDate() - 6);
    const format = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return { from: format(start), to: format(end) };
  }, [reportDate, reportPeriod]);
  function selectReportPeriod(period) {
    const now = new Date();
    setReportDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`);
    setReportPeriod(period);
  }

  useEffect(() => {
    if (!store?.outlet) return;
    const ring = savedCoverage?.coordinates?.[0] || [];
    setOutletForm({
      outletName: store.outlet.outlet_name,
      phoneNumber: store.outlet.phone_number,
      lat: outlet.lat,
      lng: outlet.lng,
    });
    setCoveragePoints(ring.slice(0, -1).map(([lng, lat]) => ({ lng, lat })));
  }, [outlet.lat, outlet.lng, savedCoverage, store]);

  const load = useCallback(async () => {
    try {
      const [orderData, courierData, summaryData, menuData, reviewData] = await Promise.all([
        api("/admin/orders"),
        api("/admin/couriers"),
        api("/admin/summary"),
        api("/admin/menu"),
        api("/reviews"),
      ]);
      setOrders(orderData.orders);
      setCouriers(courierData.couriers);
      setSummary(summaryData);
      setMenu(menuData.menu);
      setReviews(reviewData.reviews);
      setReviewSummary({ rating_average: reviewData.rating_average, review_count: reviewData.review_count });
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }, [setNotice]);
  useEffect(() => { load(); }, [load, refreshKey]);
  useEffect(() => {
    if (activeTab !== "reports") return;
    let active = true;
    setReportLoading(true);
    api(`/admin/reports?from=${reportRange.from}&to=${reportRange.to}`)
      .then((data) => { if (active) setReport(data); })
      .catch((error) => { if (active) setNotice({ message: error.message, type: "error" }); })
      .finally(() => { if (active) setReportLoading(false); });
    return () => { active = false; };
  }, [activeTab, reportRange, refreshKey, setNotice]);

  async function createCourier(event) {
    event.preventDefault();
    setCourierBusy(true);
    try {
      await api("/admin/couriers", {
        method: "POST",
        body: JSON.stringify(newCourier),
      });
      setNewCourier({ name: "", phone: "", password: "" });
      setNotice({ message: "Akun kurir baru berhasil ditambahkan.", type: "success" });
      await load();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    } finally {
      setCourierBusy(false);
    }
  }

  async function updateOrder(order, status) {
    try {
      await api(`/admin/orders/${order.order_id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice({
        message: status === "PREPARING"
          ? order.payment_method === "COD" ? `Pesanan COD #${order.order_id} diterima dan mulai diproses di dapur.` : `Pembayaran pesanan #${order.order_id} terverifikasi dan mulai diproses di dapur.`
          : `Pesanan #${order.order_id} dibatalkan.`,
        type: "success",
      });
      if (status === "PREPARING") setOrderFilter("preparing");
      await load();
      refresh();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }

  async function saveProduct(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await api("/admin/menu", {
        method: "POST",
        body: JSON.stringify({
          ...newProduct,
          price: Number(newProduct.price),
          costPrice: Number(newProduct.costPrice || Number(newProduct.price) * 0.6),
          stock: Number(newProduct.stock),
        }),
      });
      setNewProduct({ itemName: "", category: "Ikan Asap", description: "", price: "", costPrice: "", stock: "", imageUrl: "" });
      setNotice({ message: "Menu baru berhasil ditambahkan.", type: "success" });
      await load();
      refresh();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function updateProduct(item, changes) {
    try {
      await api(`/admin/menu/${item.item_id}`, {
        method: "PATCH",
        body: JSON.stringify({
          itemName: changes.itemName ?? item.item_name,
          category: changes.category ?? item.category,
          description: changes.description ?? item.description,
          imageUrl: changes.imageUrl ?? item.image_url ?? "",
          price: Number(changes.price ?? item.price),
          costPrice: Number(changes.costPrice ?? item.cost_price),
          stock: Number(changes.stock ?? item.stock),
          isAvailable: changes.isAvailable ?? Boolean(item.is_available),
        }),
      });
      setNotice({ message: `${item.item_name} diperbarui.`, type: "success" });
      await load();
      refresh();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }

  async function setOutletOpen(isOpen) {
      try {
        await api("/admin/outlet/status", { method: "PATCH", body: JSON.stringify({ isOpen }) });
        setNotice({ message: isOpen ? "Outlet sekarang buka untuk pesanan." : "Outlet ditutup sementara; checkout pelanggan dinonaktifkan.", type: "success" });
        refresh();
      } catch (error) {
        setNotice({ message: error.message, type: "error" });
      }
    }

  async function closeStoreAndShowReport() {
      if (store?.outlet?.is_open) await setOutletOpen(false);
      setActiveTab("reports");
      setReportPeriod("today");
      selectReportPeriod("today");
    }

  async function finishCookingAndAssign(order, courierId) {
      if (!courierId) {
        setNotice({ message: "Pilih kurir terlebih dahulu.", type: "error" });
        return;
      }
      try {
        await api(`/admin/deliveries/${order.order_id}/assign`, {
          method: "PUT",
          body: JSON.stringify({ courierId: Number(courierId) }),
        });
        setNotice({ message: `Pesanan #${order.order_id} ditugaskan ke kurir dan sedang diantar.`, type: "success" });
        setOrderFilter("delivery");
        await load();
      } catch (error) {
        setNotice({ message: error.message, type: "error" });
        await load();
      }
    }

  function downloadReportCsv() {
      if (!report) return;
      const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
      const rows = [
        ["Rekap Penjualan", report.from, report.to],
        ["Total Terjual", report.summary.total_sold],
        ["Total Omzet Penjualan", report.summary.total_revenue],
        ["Total Modal (HPP)", report.summary.total_cost],
        ["Keuntungan Bersih", report.summary.net_profit],
        [],
        ["Ringkasan Kas", "Metode", "Jumlah"],
        ...(report.cash || []).map((row) => ["Kas", row.payment_method, row.amount]),
        [],
        ["Rekap Menu", "Terjual", "Harga Jual Rata-rata", "Modal Rata-rata", "Total Omzet", "Keuntungan"],
        ...(report.items || []).map((item) => [item.item_name, item.quantity, item.unit_price, item.cost_price, item.revenue, item.profit]),
        [],
        ["No. Order", "Waktu", "Nama", "No. HP", "Detail Menu", "Metode Pembayaran", "Status", "Ongkir", "Total Bayar"],
        ...(report.orders || []).map((order) => [
          order.order_id, new Date(order.created_at).toLocaleString("id-ID"), order.customer_name, order.customer_phone,
          (order.items || []).map((item) => `${item.quantity}x ${item.item_name}`).join(", "),
          order.payment_method, order.order_status, order.delivery_fee, order.total_amount,
        ]),
      ];
      const csv = `\uFEFF${rows.map((row) => row.map(quote).join(",")).join("\r\n")}`;
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `rekap-penjualan-${report.from}-${report.to}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function saveOutlet(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await api("/admin/outlet", {
        method: "PUT",
        body: JSON.stringify({
          ...outletForm,
          outletName: outletForm.outletName || store?.outlet?.outlet_name,
          phoneNumber: outletForm.phoneNumber || store?.outlet?.phone_number,
          lat: Number(outletForm.lat),
          lng: Number(outletForm.lng),
          coverage: coveragePoints,
        }),
      });
      setDrawingCoverage(false);
      setNotice({ message: "Lokasi outlet dan zona layanan tersimpan di database.", type: "success" });
      refresh();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    } finally {
      setBusy(false);
    }
  }

  function redrawCoverage() {
    setCoveragePoints([]);
    setDrawingCoverage(true);
  }

  const visibleOrders = orders.filter((order) => {
    if (orderFilter === "new") {
      return order.order_status === "PENDING_CONFIRMATION" || order.delivery_status === "WAITING_ASSIGNMENT";
    }
    if (orderFilter === "preparing") return order.order_status === "PREPARING";
    if (orderFilter === "delivery") return ["READY", "ON_DELIVERY", "PAID", "CONFIRMED"].includes(order.order_status);
    if (orderFilter === "completed") return order.order_status === "COMPLETED";
    return true;
  });
  const activeCouriers = couriers.filter((courier) => Number(courier.is_active) === 1);
  const cashTotals = Object.fromEntries((report?.cash || []).map((row) => [row.payment_method, Number(row.amount)]));

  return (
    <div className="dashboard">
      <div className="dashboard-heading">
        <div><span className="eyebrow">PENGELOLA OUTLET</span><h1>{activeTab === "operations" ? "Operasional" : activeTab === "inventory" ? "Menu & Stok" : activeTab === "couriers" ? "Kelola Kurir" : activeTab === "reviews" ? "Ulasan" : "Rekap Penjualan"}</h1><p>{store?.outlet?.outlet_name}</p></div>
        <div className="dashboard-heading-actions">
          <button type="button" className="button button-gold small-button" onClick={() => setActiveTab("couriers")}>+ Tambah Kurir Baru</button>
          <span className="role-pill"><ShieldCheck size={15} /> Admin Usaha</span>
        </div>
      </div>
      {activeTab === "operations" && (
        <>
          <div className="outlet-status-bar">
            <div><Store size={19} /><span><strong>Outlet {store?.outlet?.is_open ? "Buka" : "Tutup Sementara"}</strong><small>{store?.outlet?.is_open ? "Pelanggan dapat membuat pesanan." : "Checkout pelanggan dihentikan sampai outlet dibuka kembali."}</small></span></div>
            <div className="admin-order-actions">
              <button className="button button-outline small-button" onClick={() => setOutletOpen(!store?.outlet?.is_open)}>{store?.outlet?.is_open ? "Tutup Sementara" : "Buka Outlet"}</button>
              <button className="button button-gold small-button" onClick={closeStoreAndShowReport}>Tutup Toko & Lihat Rekap Hari Ini</button>
            </div>
          </div>
          <div className="stats-grid">
            <StatCard label="Seluruh pesanan" value={summary.order_count || 0} icon={ShoppingBag} />
            <StatCard label="Perlu diproses" value={summary.pending_count || 0} icon={Clock3} />
            <StatCard label="Menunggu kurir" value={summary.waiting_count || 0} icon={Truck} />
            <StatCard label="Omzet tidak dibatalkan" value={money(summary.revenue)} icon={Banknote} />
          </div>
          <section className="panel" id="admin-orders">
            <SectionTitle eyebrow="OPERASIONAL" title="Pesanan masuk" icon={PackageCheck} />
            <div className="admin-filter-row" aria-label="Filter status pesanan">
              {[
                ["all", "Semua"], ["new", "Pesanan Baru"], ["preparing", "Diproses Dapur"],
                ["delivery", "Diantar Kurir"], ["completed", "Selesai"],
              ].map(([value, label]) => (
                <button key={value} type="button" className={`filter-chip ${orderFilter === value ? "selected" : ""}`} onClick={() => setOrderFilter(value)}>{label}</button>
              ))}
            </div>
            {!visibleOrders.length ? <div className="empty-state">Tidak ada pesanan pada filter ini.</div> : (
              <div className="admin-orders">
                {visibleOrders.map((order) => (
                  <article className="admin-order" key={order.order_id}>
                    <div className="admin-order-main">
                      <div>
                        <span className="eyebrow">#{order.order_id} · {new Date(order.created_at).toLocaleString("id-ID")}</span>
                        <h3>{order.customer_name} · {order.customer_phone}</h3>
                        <p>{order.delivery_address}{order.delivery_note ? ` · ${order.delivery_note}` : ""}</p>
                        <span>{(order.items || []).map((item) => `${item.quantity}× ${item.item_name}`).join(" · ")}</span>
                      </div>
                      <div className="admin-order-value">
                        <span className={`status-pill status-${order.order_status}`}>{orderStatusLabel(order.order_status)}</span>
                        <strong>{money(order.total_amount)}</strong>
                        <small>{order.payment_method === "COD" ? "Tunai saat diterima" : order.payment_method === "TRANSFER" ? "Transfer Bank" : "QRIS"} · {paymentStatusLabel(order.payment_status || "UNPAID")}</small>
                        {order.payment_method === "COD" && <small className="cash-collect-label">Tagih tunai: {money(order.total_amount)}</small>}
                      </div>
                    </div>
                    <div className="admin-order-actions">
                      {order.order_status === "PENDING_CONFIRMATION" && (
                        <>
                          <button className="button button-gold small-button" disabled={order.payment_method !== "COD" && order.payment_status !== "AWAITING_VERIFICATION"} onClick={() => updateOrder(order, "PREPARING")}>Terima Pesanan</button>
                          {order.payment_method !== "COD" && order.payment_status !== "AWAITING_VERIFICATION" && <span className="muted">Menunggu pelanggan mengonfirmasi pembayaran.</span>}
                          <button type="button" className="danger-link" onClick={() => {
                            if (window.confirm(`Tolak pesanan #${order.order_id}? Stok menu akan dikembalikan.`)) updateOrder(order, "CANCELLED");
                          }}>Tolak Pesanan</button>
                        </>
                      )}
                      {order.order_status === "PREPARING" && (
                        <>
                          <label className="assign-select">Pilih Kurir
                            <select value={selectedCouriers[order.order_id] || ""} onChange={(event) => setSelectedCouriers((current) => ({ ...current, [order.order_id]: event.target.value }))}>
                            <option value="" disabled>Pilih kurir...</option>
                            {activeCouriers.map((courier) => <option value={courier.user_id} key={courier.user_id}>{courier.full_name}</option>)}
                            </select>
                          </label>
                          <button className="button button-gold small-button" onClick={() => finishCookingAndAssign(order, selectedCouriers[order.order_id])}>Siap Antar & Tugaskan Kurir</button>
                        </>
                      )}
                      {order.order_status === "PREPARING" && <button type="button" className="danger-link" onClick={() => {
                        if (window.confirm(`Batalkan pesanan #${order.order_id}? Stok menu akan dikembalikan.`)) updateOrder(order, "CANCELLED");
                      }}>Batalkan & Kembalikan Stok</button>}
                      {order.courier_name && <span className="assigned-label"><BadgeCheck size={15} /> {order.courier_name}</span>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className="panel">
            <SectionTitle eyebrow="PETA DAN ONGKIR" title="Outlet & zona layanan" icon={MapPinned} />
            <form onSubmit={saveOutlet} className="outlet-form">
              <label>Nama outlet<input required maxLength={100} value={outletForm.outletName || ""} onChange={(event) => setOutletForm({ ...outletForm, outletName: event.target.value })} /></label>
              <label>Telepon outlet<input required maxLength={15} value={outletForm.phoneNumber || ""} onChange={(event) => setOutletForm({ ...outletForm, phoneNumber: event.target.value })} /></label>
              <div className="inline-fields">
                <label>Latitude<input required type="number" step="any" value={outletForm.lat ?? ""} onChange={(event) => setOutletForm({ ...outletForm, lat: event.target.value })} /></label>
                <label>Longitude<input required type="number" step="any" value={outletForm.lng ?? ""} onChange={(event) => setOutletForm({ ...outletForm, lng: event.target.value })} /></label>
              </div>
              <p className="map-hint">Pengantaran khusus seluruh 6 dusun Desa Mapur, maksimal 25 km dari Outlet Dusun Tuing.</p>
              <p className="map-hint">{drawingCoverage ? `Klik peta untuk menambah titik batas (${coveragePoints.length}); minimal 3 titik.` : "Lokasi outlet dan poligon cakupan aktif."}</p>
              <CoastalMap outlet={outlet} coverage={drawingCoverage ? coveragePoints : savedCoverage} selected={null} onPick={drawingCoverage ? (point) => setCoveragePoints((current) => [...current, point]) : undefined} className="admin-map" center={MAP_CENTER} />
              <div className="coverage-tools"><span>{coveragePoints.length} titik poligon</span><button type="button" className="text-button" onClick={redrawCoverage}>Gambar ulang zona</button></div>
              <button className="button button-gold full-width" disabled={busy || coveragePoints.length < 3}>{busy ? "Menyimpan..." : "Simpan outlet & zona"} <ArrowRight size={16} /></button>
            </form>
          </section>
        </>
      )}
      {activeTab === "couriers" && (
        <>
          <section className="panel">
            <SectionTitle eyebrow="AKUN PENGANTARAN" title="Tambah Kurir Baru" icon={Truck} />
            <form className="admin-product-form courier-form" onSubmit={createCourier}>
              <div className="courier-form-grid">
                <label>Nama Kurir
                  <input required maxLength={100} autoComplete="name" value={newCourier.name} onChange={(event) => setNewCourier({ ...newCourier, name: event.target.value })} />
                </label>
                <label>No. Telepon / WhatsApp
                  <input required type="tel" maxLength={15} autoComplete="tel" placeholder="Contoh: 08xxxxxxxxxx" value={newCourier.phone} onChange={(event) => setNewCourier({ ...newCourier, phone: event.target.value })} />
                </label>
                <label>Kata Sandi
                  <input type="password" minLength={8} maxLength={72} autoComplete="new-password" placeholder="Kosongkan untuk memakai IkanAsap123!" value={newCourier.password} onChange={(event) => setNewCourier({ ...newCourier, password: event.target.value })} />
                  <small className="form-footnote">Password kosong menggunakan kata sandi default IkanAsap123!.</small>
                </label>
              </div>
              <button type="submit" className="button button-dark" disabled={courierBusy}><Plus size={16} /> {courierBusy ? "Menyimpan..." : "Simpan Kurir"}</button>
            </form>
          </section>
          <section className="panel">
            <SectionTitle eyebrow="AKUN TERDAFTAR" title="Daftar Kurir" icon={UserRound} />
            <p className="map-hint">Jumlah pesanan mencakup status PICKUP dan ON_DELIVERY.</p>
            {!couriers.length ? <div className="empty-state">Belum ada akun kurir terdaftar.</div> : (
              <div className="inventory-list courier-list">
                {couriers.map((courier) => (
                  <article className={`courier-row ${Number(courier.is_active) !== 1 ? "inactive" : ""}`} key={courier.user_id}>
                    <div className="courier-row-main">
                      <div><strong>{courier.full_name}</strong><span>{courier.phone_number}</span></div>
                      <span className={`courier-account-status ${Number(courier.is_active) === 1 ? "active" : ""}`}>
                        {Number(courier.is_active) === 1 ? "Aktif" : "Nonaktif"}
                      </span>
                    </div>
                    <span className="courier-delivery-count"><Truck size={15} /> {Number(courier.active_deliveries) || 0} pesanan sedang diantar</span>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {activeTab === "reviews" && (
        <>
          <div className="stats-grid review-summary-stats">
            <StatCard label="Rata-rata Rating Toko" value={`${Number(reviewSummary.rating_average || 0).toFixed(1)} / 5.0`} icon={Star} />
            <StatCard label="Total Ulasan Masuk" value={reviewSummary.review_count || 0} icon={UserRound} />
          </div>
          <section className="panel">
            <SectionTitle eyebrow="SUARA PELANGGAN" title="Ulasan Pelanggan" icon={Star} />
            {!reviews.length ? <div className="empty-state">Belum ada ulasan pelanggan.</div> : (
              <div className="admin-reviews-list">
                {reviews.map((review) => (
                  <article className="admin-review-card" key={review.review_id}>
                    <div className="admin-review-heading">
                      <div><strong>{review.customer_name}</strong><span>Pesanan #{review.order_id}</span></div>
                      <div><StarRating rating={review.rating} /><time dateTime={review.created_at}>{new Date(review.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</time></div>
                    </div>
                    <p className="admin-review-items">{(review.items || []).map((item) => `${item.quantity}× ${item.item_name}`).join(" · ")}</p>
                    {review.tags?.length > 0 && <div className="review-tags">{review.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
                    <p className="admin-review-comment">{review.comment || "Tidak ada komentar."}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {activeTab === "inventory" && (
        <section className="panel">
          <SectionTitle eyebrow="STOK, HARGA JUAL & HPP" title="Menu & Stok" icon={Fish} />
          <form className="admin-product-form inventory-create-form" onSubmit={saveProduct}>
            <h3>+ Tambah Menu Baru</h3>
            <div className="inventory-edit-grid">
              <input required maxLength={100} placeholder="Nama menu" value={newProduct.itemName} onChange={(event) => setNewProduct({ ...newProduct, itemName: event.target.value })} />
              <input maxLength={60} placeholder="Kategori" value={newProduct.category} onChange={(event) => setNewProduct({ ...newProduct, category: event.target.value })} />
              <input required type="number" min="0" placeholder="Harga jual (Rp)" value={newProduct.price} onChange={(event) => setNewProduct({ ...newProduct, price: event.target.value })} />
              <input required type="number" min="0" placeholder="Harga modal/HPP (Rp)" value={newProduct.costPrice} onChange={(event) => setNewProduct({ ...newProduct, costPrice: event.target.value })} />
              <input required type="number" min="0" placeholder="Stok awal" value={newProduct.stock} onChange={(event) => setNewProduct({ ...newProduct, stock: event.target.value })} />
              <input placeholder="URL foto menu" value={newProduct.imageUrl} onChange={(event) => setNewProduct({ ...newProduct, imageUrl: event.target.value })} />
              <textarea maxLength={500} placeholder="Deskripsi menu" value={newProduct.description} onChange={(event) => setNewProduct({ ...newProduct, description: event.target.value })} />
            </div>
            <button className="button button-dark" disabled={busy}><Plus size={16} /> Simpan Menu Baru</button>
          </form>
          <div className="inventory-list">{menu.map((item) => <InventoryRow key={item.item_id} item={item} update={updateProduct} />)}</div>
        </section>
      )}
      {activeTab === "reports" && (
        <>
          <section className="panel report-toolbar">
            <div className="admin-filter-row">
              {[["today", "Hari Ini"], ["yesterday", "Kemarin"], ["week", "7 Hari Terakhir"], ["custom", "Pilih Tanggal"]].map(([value, label]) => (
                <button key={value} className={`filter-chip ${reportPeriod === value ? "selected" : ""}`} onClick={() => selectReportPeriod(value)}>{label}</button>
              ))}
              <label className="report-date"><CalendarDays size={16} /><input type="date" value={reportDate} onChange={(event) => { setReportDate(event.target.value); setReportPeriod("custom"); }} /></label>
            </div>
            <div className="report-actions">
              <button className="button button-outline small-button" disabled={!report} onClick={downloadReportCsv}><Download size={15} /> Unduh Rekap (CSV)</button>
              <button className="button button-dark small-button" onClick={() => window.print()}><Printer size={15} /> Cetak Laporan</button>
            </div>
            <p className="map-hint">Periode laporan: {reportRange.from} — {reportRange.to}. Pesanan dibatalkan tidak dihitung.</p>
          </section>
          {reportLoading ? <div className="empty-state">Memuat rekap penjualan...</div> : report && (
            <>
              <div className="stats-grid report-stats">
                <StatCard label="Total Terjual (porsi/item)" value={report.summary.total_sold} icon={ShoppingBag} />
                <StatCard label="Total Omzet Penjualan" value={money(report.summary.total_revenue)} icon={Banknote} />
                <StatCard label="Total Modal (HPP)" value={money(report.summary.total_cost)} icon={Fish} />
                <StatCard label="Keuntungan Bersih · Omzet Menu − HPP" value={money(report.summary.net_profit)} icon={BarChart3} />
              </div>
              <section className="panel">
                <SectionTitle eyebrow="REKONSILIASI KAS" title="Ringkasan kas per metode pembayaran" icon={Banknote} />
                <div className="cash-summary-grid">{[["QRIS", "QRIS"], ["TRANSFER", "Transfer Bank"], ["COD", "Tunai COD"]].map(([key, label]) => <div key={key}><span>{label}</span><strong>{money(cashTotals[key] || 0)}</strong></div>)}</div>
              </section>
              <section className="panel">
                <SectionTitle eyebrow="KINERJA MENU" title="Rekap penjualan per menu" icon={Fish} />
                <div className="table-scroll"><table><thead><tr><th>Nama Menu</th><th>Terjual (Porsi)</th><th>Harga Jual</th><th>Modal (HPP)</th><th>Total Omzet</th><th>Keuntungan</th></tr></thead>
                  <tbody>{(report.items || []).map((item) => <tr key={`${item.item_id}-${item.item_name}`}><td>{item.item_name}</td><td>{item.quantity}</td><td>{money(item.unit_price)}</td><td>{money(item.cost_price)}</td><td>{money(item.revenue)}</td><td>{money(item.profit)}</td></tr>)}</tbody>
                </table>{!report.items?.length && <div className="empty-state">Belum ada penjualan pada periode ini.</div>}</div>
              </section>
              <section className="panel">
                <SectionTitle eyebrow="TRANSAKSI" title="Rincian pesanan per pelanggan" icon={PackageCheck} />
                <div className="table-scroll"><table><thead><tr><th>No. Order & Waktu</th><th>Nama & No. HP</th><th>Detail Menu</th><th>Metode</th><th>Status</th><th>Ongkir</th><th>Total Bayar</th></tr></thead>
                  <tbody>{(report.orders || []).map((order) => <tr key={order.order_id}><td>#{order.order_id}<small>{new Date(order.created_at).toLocaleString("id-ID")}</small></td><td>{order.customer_name}<small>{order.customer_phone}</small></td><td>{(order.items || []).map((item) => `${item.quantity}x ${item.item_name}`).join(", ")}</td><td>{order.payment_method}</td><td>{order.order_status.replaceAll("_", " ")}</td><td>{money(order.delivery_fee)}</td><td>{money(order.total_amount)}</td></tr>)}</tbody>
                </table>{!report.orders?.length && <div className="empty-state">Belum ada pesanan pada periode ini.</div>}</div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}

function CourierView({ store, refreshKey, setNotice }) {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const outlet = parsePoint(store?.outlet?.location_wkt) || DEFAULT_OUTLET;
  const coverage = parseGeometry(store?.outlet?.coverage_geojson);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api("/courier/deliveries");
      setDeliveries(data.deliveries);
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    } finally {
      setLoading(false);
    }
  }, [setNotice]);
  useEffect(() => { load(); }, [load, refreshKey]);

  async function advance(delivery) {
    try {
      await api(`/courier/deliveries/${delivery.delivery_id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: delivery.delivery_status }),
      });
      setNotice({ message: "Status pengantaran berhasil diperbarui.", type: "success" });
      await load();
    } catch (error) {
      setNotice({ message: error.message, type: "error" });
    }
  }

  return (
    <div className="dashboard">
      <div className="dashboard-heading">
        <div><span className="eyebrow">PENGANTARAN DUSUN TUING</span><h1>Tugas kurir</h1><p>Perbarui status pengambilan dan pengantaran pesanan.</p></div>
        <span className="role-pill"><Truck size={15} /> Kurir</span>
      </div>
      <section className="panel">
        <SectionTitle eyebrow="TUGAS SAYA" title={`Pengantaran aktif (${deliveries.length})`} icon={MapPinned} />
        {loading ? <div className="empty-state">Memuat daftar pengantaran...</div> : !deliveries.length ? (
          <div className="empty-state"><PackageCheck size={30} /><strong>Belum ada tugas pengantaran.</strong><span>Pesanan yang ditugaskan Admin akan muncul di sini.</span></div>
        ) : (
          <div className="delivery-grid">
            {deliveries.map((delivery) => (
              <article className="delivery-card" key={delivery.delivery_id}>
                <div className="delivery-top">
                  <div><span className="eyebrow">PESANAN #{delivery.order_id}</span><h3>{delivery.customer_name}</h3></div>
                  <span className={`status-pill status-${delivery.delivery_status}`}>{delivery.delivery_status.replaceAll("_", " ")}</span>
                </div>
                <p className="address-row"><MapPin size={16} /> {delivery.delivery_address}</p>
                {delivery.delivery_note && <p className="delivery-note">{delivery.delivery_note}</p>}
                <p className="muted">Kontak pelanggan · {delivery.customer_phone}</p>
                <p className="muted">Pembayaran · {delivery.payment_method} · {String(delivery.payment_status || "UNPAID").replaceAll("_", " ")}</p>
                {delivery.location_wkt ? (
                  <CoastalMap
                    outlet={outlet}
                    coverage={coverage}
                    selected={parsePoint(delivery.location_wkt)}
                    route={delivery.route_geojson}
                    className="delivery-map"
                    center={MAP_CENTER}
                  />
                ) : (
                  <div className="delivery-link-notice">Lokasi tujuan dibagikan melalui Google Maps; peta mini tidak tersedia untuk link tanpa koordinat.</div>
                )}
                <a className="button button-outline full-width" href={googleDirectionsLink(delivery.delivery_maps_url, parsePoint(delivery.location_wkt))} target="_blank" rel="noopener noreferrer">
                  <MapPinned size={17} /> Buka Rute di Google Maps
                </a>
                <div className="delivery-facts"><span>{Number(delivery.distance_km).toFixed(1)} km</span><strong>{money(delivery.delivery_fee)} ongkir</strong></div>
                {delivery.payment_method === "COD" && (
                  <div className="cash-collect-banner"><Banknote size={18} /><span>TAGIH TUNAI SAAT ANTAR<strong>{money(delivery.total_amount)}</strong></span></div>
                )}
                <button className="button button-dark full-width" onClick={() => advance(delivery)}>
                  {delivery.delivery_status === "PICKUP"
                    ? "Mulai antar pesanan"
                    : delivery.payment_method === "COD"
                      ? "Tandai sampai & konfirmasi uang diterima"
                      : "Tandai sudah sampai"} <ArrowRight size={16} />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({ label, value, icon: Icon }) {
  return <article className="stat-card"><span>{label}</span><strong>{value}</strong><Icon size={20} /></article>;
}

function SectionTitle({ eyebrow, title, icon: Icon }) {
  return (
    <div className="section-heading compact">
      <div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>
      <Icon size={23} />
    </div>
  );
}

function InventoryRow({ item, update }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  useEffect(() => {
    setDraft({
      itemName: item.item_name,
      category: item.category || "Ikan Asap",
      description: item.description || "",
      imageUrl: item.image_url || "",
      price: item.price,
      costPrice: item.cost_price,
      stock: item.stock,
    });
  }, [item]);
  function change(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }
  return (
    <article className={`inventory-row ${item.is_available ? "" : "unavailable"}`}>
      <div className="inventory-item-heading">
        {item.image_url && <img src={item.image_url} alt="" />}
        <div><strong>{item.item_name}</strong><span>{item.category} · Jual {money(item.price)} · HPP {money(item.cost_price)} · {item.stock} stok</span></div>
      </div>
      <div className="inventory-controls">
        <button type="button" className="stock-step" aria-label={`Kurangi stok ${item.item_name}`} disabled={Number(item.stock) <= 0} onClick={() => update(item, { stock: Number(item.stock) - 1 })}>−</button>
        <button type="button" className="stock-step" aria-label={`Tambah stok ${item.item_name}`} onClick={() => update(item, { stock: Number(item.stock) + 1 })}>+</button>
        <button type="button" className="mini-toggle" onClick={() => update(item, { stock: 0 })}>Habis (0)</button>
        <button type="button" className="mini-save" onClick={() => setEditing((value) => !value)}>{editing ? "Tutup Edit" : "Edit Menu"}</button>
        <button type="button" className="mini-toggle" onClick={() => update(item, { isAvailable: !item.is_available })}>{item.is_available ? "Arsip" : "Aktifkan"}</button>
      </div>
      {editing && (
        <form className="inventory-edit-grid" onSubmit={(event) => { event.preventDefault(); update(item, draft); setEditing(false); }}>
          <input required maxLength={100} aria-label={`Nama ${item.item_name}`} value={draft.itemName || ""} onChange={(event) => change("itemName", event.target.value)} />
          <input maxLength={60} aria-label={`Kategori ${item.item_name}`} value={draft.category || ""} onChange={(event) => change("category", event.target.value)} />
          <input required type="number" min="0" aria-label={`Harga jual ${item.item_name}`} value={draft.price ?? ""} onChange={(event) => change("price", event.target.value)} />
          <input required type="number" min="0" aria-label={`Harga modal ${item.item_name}`} value={draft.costPrice ?? ""} onChange={(event) => change("costPrice", event.target.value)} />
          <input required type="number" min="0" aria-label={`Stok ${item.item_name}`} value={draft.stock ?? ""} onChange={(event) => change("stock", event.target.value)} />
          <input aria-label={`Foto ${item.item_name}`} placeholder="URL foto menu" value={draft.imageUrl || ""} onChange={(event) => change("imageUrl", event.target.value)} />
          <textarea maxLength={500} aria-label={`Deskripsi ${item.item_name}`} value={draft.description || ""} onChange={(event) => change("description", event.target.value)} />
          <button type="submit" className="button button-dark small-button">Simpan Perubahan</button>
        </form>
      )}
    </article>
  );
}

function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ikanasap-user") || "null");
    } catch {
      return null;
    }
  });
  const [store, setStore] = useState(null);
  const [notice, setNotice] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [storeError, setStoreError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState({});
  const [adminTab, setAdminTab] = useState("operations");
  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const isCustomer = !user || user.role === "CUSTOMER";

  useEffect(() => {
    let active = true;
    setLoading(true);
    api("/store")
      .then((data) => {
        if (active) {
          setStore(data);
          setStoreError("");
        }
      })
      .catch((error) => {
        if (active) setStoreError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const token = localStorage.getItem("ikanasap-token");
    if (token) {
      api("/auth/me")
        .then((data) => {
          if (active) setUser(data.user);
        })
        .catch((error) => {
          if (!active) return;
          if (error.status === 401) {
            clearSession();
            setUser(null);
          } else {
            setNotice({ message: error.message, type: "error" });
          }
        });
    }
    return () => { active = false; };
  }, [refreshKey]);

  function onLogin(result) {
    saveSession(result.token, result.user);
    setUser(result.user);
    setAuthOpen(false);
    setNotice({ message: `Selamat datang, ${result.user.full_name}.`, type: "success" });
    refresh();
  }

  function logout() {
    clearSession();
    setUser(null);
    setCart({});
    setNotice({ message: "Anda telah keluar dari akun.", type: "success" });
  }

  const roleLabel = ROLE_INFO.find((role) => role.role === user?.role)?.label || "Pelanggan";
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Ikan Asap Nusa Pesisir">
          <span className="brand-mark"><Waves size={22} /><Fish size={17} /></span>
          <span><strong>NUSA PESISIR</strong><small>IKAN ASAP DUSUN TUING</small></span>
        </a>
        <nav className="top-nav" aria-label="Navigasi utama">
          {user?.role === "ADMIN" ? (
            <>
              <button type="button" className={`top-nav-tab ${adminTab === "operations" ? "active" : ""}`} onClick={() => setAdminTab("operations")}>Operasional</button>
              <button type="button" className={`top-nav-tab ${adminTab === "couriers" ? "active" : ""}`} onClick={() => setAdminTab("couriers")}>Kelola Kurir</button>
              <button type="button" className={`top-nav-tab ${adminTab === "reviews" ? "active" : ""}`} onClick={() => setAdminTab("reviews")}>Ulasan</button>
              <button type="button" className={`top-nav-tab ${adminTab === "inventory" ? "active" : ""}`} onClick={() => setAdminTab("inventory")}>Menu & Stok</button>
              <button type="button" className={`top-nav-tab ${adminTab === "reports" ? "active" : ""}`} onClick={() => setAdminTab("reports")}>Rekap Penjualan</button>
            </>
          ) : (
            <>
              <a href="#menu">Menu</a>
              {user?.role === "CUSTOMER" && <a href="#pesanan">Pesanan saya</a>}
            </>
          )}
        </nav>
        <div className="topbar-right">
          <span className="origin-label"><MapPin size={15} /> Dusun Tuing, Bangka</span>
          {isCustomer && (
            <button type="button" className="cart-nav-button" onClick={() => setCartOpen(true)} aria-expanded={cartOpen}>
              <ShoppingBag size={17} /><span>Keranjang</span><b>{cartCount}</b>
            </button>
          )}
          {user ? (
            <>
              <span className="role-pill">{roleLabel}</span>
              <button type="button" className="logout-button" onClick={logout}>Keluar</button>
            </>
          ) : (
            <button type="button" className="signin-link" onClick={() => setAuthOpen(true)}>Masuk / Daftar <ArrowRight size={15} /></button>
          )}
        </div>
      </header>

      <div className="role-bar" aria-label="Peran aplikasi">
        <span>Peran tersedia</span>
        <div className="role-options">
          {ROLE_INFO.map(({ role, label, icon: Icon }) => (
            <span key={role} className={`role-option ${user?.role === role ? "current" : ""}`}>
              <Icon size={14} /> {label}
            </span>
          ))}
        </div>
        <span className="role-session">{user ? `Masuk sebagai ${user.full_name}` : "Masuk sesuai akun untuk membuka dashboard"}</span>
      </div>

      <main>
        {notice && <div className="notice-wrap"><Notice notice={notice} clear={() => setNotice(null)} /></div>}
        {storeError && <div className="store-error" role="alert">API belum dapat memuat menu: {storeError}</div>}
        {loading && !store ? (
          <div className="empty-state loading-state"><span className="spinner" /> Menghubungkan ke menu database...</div>
        ) : user?.role === "ADMIN" ? (
          <AdminView store={store} refresh={refresh} refreshKey={refreshKey} setNotice={setNotice} activeTab={adminTab} setActiveTab={setAdminTab} />
        ) : user?.role === "COURIER" ? (
          <CourierView store={store} refreshKey={refreshKey} setNotice={setNotice} />
        ) : (
          <CustomerView
            store={store}
            user={user}
            cart={cart}
            setCart={setCart}
            cartOpen={cartOpen}
            setCartOpen={setCartOpen}
            onRequireAuth={() => setAuthOpen(true)}
            refresh={refresh}
            setNotice={setNotice}
          />
        )}
      </main>

      <footer className="site-footer">
        <div><span className="footer-brand">Ikan Asap Nusa Pesisir</span><span>Dusun Tuing · Desa Mapur · Riau Silip · Bangka</span></div>
        <span>{store?.outlet?.phone_number ? `Telp/WA Outlet: ${store.outlet.phone_number}` : "Hasil laut lokal, diasap tradisional"}</span>
      </footer>
      {authOpen && <AuthDialog onClose={() => setAuthOpen(false)} onSuccess={onLogin} />}
    </div>
  );
}

export default App;
