import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  Product, ProductPage, PickingItem, OperatorState, OptimizeRouteResponse,
  HealthResponse, RegisterOperatorRequest, OrderSummary, OrderDetail,
  OrderItemInput, OrderCreateResponse, Client, Priority, TransportMeta,
} from '../models/picking.models';

const API = 'http://localhost:8001';

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}

  // ── Salud ──────────────────────────────────────────────────
  health(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${API}/health`);
  }

  // ── Clientes ───────────────────────────────────────────────
  getClients(): Observable<{ clients: Client[] }> {
    return this.http.get<{ clients: Client[] }>(`${API}/clients`);
  }

  // ── Productos ──────────────────────────────────────────────
  getProducts(search = '', page = 1, pageSize = 12, clientId?: number): Observable<ProductPage> {
    let params = new HttpParams()
      .set('search', search).set('page', page).set('page_size', pageSize);
    if (clientId) params = params.set('client_id', clientId);
    return this.http.get<ProductPage>(`${API}/products`, { params });
  }

  resolveTransport(totalItems: number, priority: Priority): Observable<TransportMeta> {
    const params = new HttpParams().set('total_items', totalItems).set('priority', priority);
    return this.http.get<TransportMeta>(`${API}/transport/resolve`, { params });
  }

  // ── Órdenes ────────────────────────────────────────────────
  getOrders(limit = 20): Observable<{ orders: OrderSummary[]; total: number }> {
    return this.http.get<{ orders: OrderSummary[]; total: number }>(`${API}/orders?limit=${limit}`);
  }

  getOrder(id: number): Observable<OrderDetail> {
    return this.http.get<OrderDetail>(`${API}/orders/${id}`);
  }

  createOrder(operatorBadge: string | null, operatorName: string | null,
              items: OrderItemInput[], priority: Priority = 'media'): Observable<OrderCreateResponse> {
    return this.http.post<OrderCreateResponse>(`${API}/orders`, {
      operator_badge: operatorBadge,
      operator_name: operatorName,
      priority,
      items,
    });
  }

  generateRouteForOrder(orderId: number, operatorId: string): Observable<OptimizeRouteResponse> {
    return this.http.post<OptimizeRouteResponse>(`${API}/orders/${orderId}/generate-route`, {
      operator_id: operatorId,
    });
  }

  updateOrderStatus(orderId: number, status: string): Observable<any> {
    return this.http.patch(`${API}/orders/${orderId}/status?status=${status}`, {});
  }

  checkOrderCongestion(orderId: number): Observable<any> {
    return this.http.get(`${API}/orders/${orderId}/congestion-check`);
  }

  assignOperator(orderId: number, operatorBadge: string, operatorName: string): Observable<any> {
    return this.http.patch(`${API}/orders/${orderId}/assign`, {
      operator_badge: operatorBadge,
      operator_name: operatorName,
    });
  }

  // ── Operarios BD ──────────────────────────────────────────
  // ── HU009: Datos históricos ────────────────────────────────
  uploadHistorical(file: File): Observable<any> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post(`${API}/historical/upload`, form);
  }

  getDatasets(): Observable<{ datasets: any[] }> {
    return this.http.get<{ datasets: any[] }>(`${API}/historical/datasets`);
  }

  // ── HU010: Validación del modelo ───────────────────────────
  getModelValidation(): Observable<any> {
    return this.http.get(`${API}/model/validation`);
  }

  trainModel(timesteps = 100000, nEnvs = 4): Observable<any> {
    return this.http.post(`${API}/train`, { timesteps, n_envs: nEnvs });
  }

  // ── HU006: Reporte de congestión ───────────────────────────
  getCongestionReport(): Observable<any> {
    return this.http.get(`${API}/congestion/report`);
  }

  getOperatorPerformance(): Observable<{ operators: any[] }> {
    return this.http.get<{ operators: any[] }>(`${API}/reports/operator-performance`);
  }

  getDailyReport(days = 7): Observable<{ days: any[]; congestion_by_aisle: any[] }> {
    return this.http.get<{ days: any[]; congestion_by_aisle: any[] }>(`${API}/reports/daily?days=${days}`);
  }

  getOperatorLocations(): Observable<{ operators: any[] }> {
    return this.http.get<{ operators: any[] }>(`${API}/operators/locations`);
  }

  getOperatorByBadge(badge: string): Observable<any> {
    return this.http.get(`${API}/operators/${badge}`);
  }

  getOperatorOrders(badge: string): Observable<{ orders: any[] }> {
    return this.http.get<{ orders: any[] }>(`${API}/operators/${badge}/orders`);
  }

  getOperators(availableOnly = false): Observable<{ operators: any[] }> {
    const params = new HttpParams().set('available_only', availableOnly);
    return this.http.get<{ operators: any[] }>(`${API}/operators`, { params });
  }

  createOperator(badge: string, name: string): Observable<any> {
    return this.http.post(`${API}/operators`, { badge, name });
  }

  deleteOperator(badge: string): Observable<any> {
    return this.http.delete(`${API}/operators/${badge}`);
  }

  updateLocation(badge: string, lat: number, lng: number, aisle?: string): Observable<any> {
    return this.http.patch(`${API}/operators/${badge}/location`, { lat, lng, aisle });
  }

  getActiveRoute(badge: string): Observable<any> {
    return this.http.get(`${API}/operators/${badge}/active-route`);
  }

  confirmStep(routeId: number, step: number, badge: string,
              lat?: number, lng?: number, issue?: string): Observable<any> {
    return this.http.post(`${API}/routes/${routeId}/steps/${step}/confirm`, {
      operator_badge: badge, lat, lng, issue,
    });
  }

  // ── Ruta directa (sin BD) ──────────────────────────────────
  optimizeRoute(operator: { operator_id: string; current_x: number; current_y: number },
                items: PickingItem[]): Observable<OptimizeRouteResponse> {
    return this.http.post<OptimizeRouteResponse>(`${API}/optimize-route`, { operator, items });
  }

  // ── Operadores ─────────────────────────────────────────────
  registerOperator(req: RegisterOperatorRequest): Observable<any> {
    return this.http.post(`${API}/operator/register`, req);
  }

  removeOperator(operatorId: string): Observable<any> {
    return this.http.delete(`${API}/operator/${operatorId}`);
  }

  // ── Warehouse ──────────────────────────────────────────────
  getWarehouseLayout(): Observable<any> {
    return this.http.get(`${API}/warehouse/layout`);
  }

  startTraining(timesteps = 500_000, n_envs = 4): Observable<any> {
    return this.http.post(`${API}/train`, { timesteps, n_envs });
  }
}

