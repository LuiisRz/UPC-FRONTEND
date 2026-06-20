// ── Cliente ──────────────────────────────────────────────────
export interface Client {
  id: number;
  code: string;
  name: string;
  contact?: string;
}

// ── Transporte ───────────────────────────────────────────────
export type TransportType = 'Caminando' | 'Carrito' | 'Transpaleta' | 'Montacargas';
export interface TransportMeta {
  transport_type: TransportType;
  icon: string;
  speed_ms: number;
  color: string;
}

// ── Prioridad ────────────────────────────────────────────────
export type Priority = 'alta' | 'media' | 'baja';

// ── Operador ────────────────────────────────────────────────
export interface OperatorState {
  operator_id: string;
  current_x: number;
  current_y: number;
}

export interface Operator {
  id: number;
  badge: string;
  name: string;
  status: 'available' | 'picking' | 'off';
  current_aisle: string | null;
  last_lat: number | null;
  last_lng: number | null;
  last_seen: string | null;
}

export interface ActiveRouteResponse {
  has_route: boolean;
  order_id?: number;
  status?: string;
  priority?: string;
  transport_type?: string | null;
  total_items?: number;
  route_id?: number;
  route?: OptimizeRouteResponse;
}

// ── Catálogo ────────────────────────────────────────────────
export interface Product {
  id: number;
  code: string;
  name: string;
  description?: string;
  aisle: string;
  shelf: number;
  unit: string;
  stock: number;
  client_id: number;
  client_name: string;
  client_code: string;
}

export interface ProductPage {
  products: Product[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

// ── Items de una orden ───────────────────────────────────────
export interface PickingItem {
  product_id: string;
  product_name: string;
  aisle: string;
  shelf: number;
  quantity: number;
}

export interface OrderItemInput {
  product_id: number;
  quantity: number;
}

// ── Órdenes ─────────────────────────────────────────────────
export type OrderStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export interface OrderCreateResponse {
  order_id: number;
  transport_type: TransportType;
  transport_meta: Omit<TransportMeta, 'transport_type'>;
  message: string;
}

export interface OrderSummary {
  order_id: number;
  status: OrderStatus;
  priority: Priority;
  transport_type: TransportType | null;
  operator_badge: string | null;
  operator_name: string | null;
  total_items: number;
  created_at: string;
  completed_at: string | null;
  route_id: number | null;
  total_distance: number | null;
  total_steps: number | null;
  congestion_alerts: number | null;
  route_generated_at: string | null;
}

export interface OrderDetail {
  id: number;
  status: OrderStatus;
  operator_badge: string | null;
  operator_name: string | null;
  total_items: number;
  created_at: string;
  items: OrderItemDetail[];
}

export interface OrderItemDetail {
  id: number;
  quantity: number;
  picked: boolean;
  product_id: number;
  code: string;
  name: string;
  aisle: string;
  shelf: number;
  unit: string;
  client_name: string;
  client_code?: string;
}

// ── Rutas DRL ────────────────────────────────────────────────
export interface RouteStep {
  step: number;
  action: 'recoger' | 'despacho';
  product_id: string | null;
  product_name: string | null;
  location: string;
  aisle: string | null;
  shelf: number | null;
  coords: { x: number; y: number };
  distance_from_prev: number;
  quantity: number | null;
  congestion_in_aisle: number;
  congestion_alert: boolean;
}

export interface CongestionWarning {
  step: number;
  aisle: string;
  operators_in_aisle: number;
  suggestion: string;
}

export interface OptimizeRouteResponse {
  success: boolean;
  operator_id: string;
  timestamp: string;
  order_id?: number;
  route_id?: number;
  total_items: number;
  total_distance: number;
  route: RouteStep[];
  congestion_warnings: CongestionWarning[];
  summary: {
    items_to_collect: number;
    steps_in_route: number;
    total_distance_units: number;
    congestion_alerts: number;
  };
}

// ── Salud ────────────────────────────────────────────────────
export interface HealthResponse {
  status: string;
  model_loaded: boolean;
  active_operators: number;
  aisle_congestion: Record<string, number>;
  training: { running: boolean; progress: string | null; error: string | null };
  timestamp: string;
}

export interface RegisterOperatorRequest {
  operator_id: string;
  aisle: string | null;
}
