import { Component, OnInit, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../auth/auth.service';
import {
  Product, Client, Priority, TransportMeta, TransportType,
  OrderSummary, OrderDetail, OptimizeRouteResponse,
  OrderItemInput, RouteStep,
} from '../../models/picking.models';
import { debounceTime, distinctUntilChanged, Subject, switchMap } from 'rxjs';


@Component({
  selector: 'app-rutas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './rutas.component.html',
  styleUrl: './rutas.component.scss',
})
export class RutasComponent implements OnInit {
  // ── Historial ─────────────────────────────────────────────
  orders: OrderSummary[] = [];
  ordersLoading = false;

  // ── Panel nueva ruta ──────────────────────────────────────
  panelOpen = false;
  step: 'products' | 'route' = 'products';

  // Filtros y búsqueda
  searchQuery = '';
  clients: Client[] = [];
  selectedClientId: number | undefined;
  private search$ = new Subject<string>();

  // Paginación
  products: Product[] = [];
  currentPage = 1;
  pageSize = 12;
  totalPages = 1;
  totalProducts = 0;
  searching = false;

  // Carrito
  cart: { product: Product; quantity: number }[] = [];

  // Prioridad y transporte
  priority: Priority = 'media';
  transport: TransportMeta | null = null;

  // Generación
  generating = false;
  routeResult: OptimizeRouteResponse | null = null;
  genError: string | null = null;
  savedOrderId: number | null = null;
  savedTransport: TransportMeta | null = null;

  // ── Eliminar orden ────────────────────────────────────────
  confirmDeleteId: number | null = null;

  // ── Detalle de orden existente ────────────────────────────
  selectedOrder: OrderSummary | null = null;
  orderDetail: OrderDetail | null = null;
  detailLoading = false;
  detailRoute: OptimizeRouteResponse | null = null;

  operatorId: string;

  readonly priorities: { value: Priority; label: string; color: string }[] = [
    { value: 'alta',  label: 'ALTA',  color: '#f87171' },
    { value: 'media', label: 'MEDIA', color: '#fbbf24' },
    { value: 'baja',  label: 'BAJA',  color: '#6b7280' },
  ];

  constructor(private api: ApiService, private auth: AuthService) {
    const user = this.auth.getUser()?.username ?? 'op';
    this.operatorId = `${user}-${Date.now()}`;
  }

  ngOnInit(): void {
    this.loadOrders();
    this.api.getClients().subscribe(r => this.clients = r.clients);
    this.loadProducts();

    this.search$.pipe(
      debounceTime(350),
      distinctUntilChanged(),
    ).subscribe(() => { this.currentPage = 1; this.loadProducts(); });
  }

  // ── Productos ─────────────────────────────────────────────
  loadProducts(): void {
    this.searching = true;
    this.api.getProducts(this.searchQuery, this.currentPage, this.pageSize, this.selectedClientId)
      .subscribe({
        next: (res) => {
          this.products = res.products;
          this.totalPages = res.total_pages;
          this.totalProducts = res.total;
          this.searching = false;
        },
        error: () => { this.searching = false; },
      });
  }

  onSearch(): void { this.search$.next(this.searchQuery); }
  onClientFilter(): void { this.currentPage = 1; this.loadProducts(); }

  prevPage(): void { if (this.currentPage > 1) { this.currentPage--; this.loadProducts(); } }
  nextPage(): void { if (this.currentPage < this.totalPages) { this.currentPage++; this.loadProducts(); } }
  goToPage(p: number): void { this.currentPage = p; this.loadProducts(); }

  get pageNumbers(): number[] {
    const total = this.totalPages;
    const cur   = this.currentPage;
    if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
    if (cur <= 3) return [1, 2, 3, 4, 5];
    if (cur >= total - 2) return [total-4, total-3, total-2, total-1, total];
    return [cur-2, cur-1, cur, cur+1, cur+2];
  }

  // ── Carrito ───────────────────────────────────────────────
  addToCart(p: Product): void {
    const idx = this.cart.findIndex(c => c.product.id === p.id);
    if (idx !== -1) this.cart.splice(idx, 1);
    else this.cart.push({ product: p, quantity: 1 });
    this.updateTransport();
  }

  removeFromCart(i: number): void { this.cart.splice(i, 1); this.updateTransport(); }
  inCart(id: number): boolean { return this.cart.some(c => c.product.id === id); }

  onPriorityChange(): void { this.updateTransport(); }

  get totalUnits(): number {
    return this.cart.reduce((sum, c) => sum + c.quantity, 0);
  }

  updateTransport(): void {
    if (this.cart.length === 0) { this.transport = null; return; }
    this.api.resolveTransport(this.totalUnits, this.priority).subscribe({
      next: (t) => this.transport = t,
    });
  }

  // ── Órdenes ───────────────────────────────────────────────
  loadOrders(): void {
    this.ordersLoading = true;
    this.api.getOrders(30).subscribe({
      next: (r) => { this.orders = r.orders; this.ordersLoading = false; },
      error: ()  => { this.ordersLoading = false; },
    });
  }

  openOrder(o: OrderSummary): void {
    this.selectedOrder = o; this.detailLoading = true;
    this.orderDetail = null; this.detailRoute = null;
    this.api.getOrder(o.order_id).subscribe({
      next: (d) => { this.orderDetail = d; this.detailLoading = false; },
      error: ()  => { this.detailLoading = false; },
    });
  }
  closeDetail(): void { this.selectedOrder = null; this.orderDetail = null; this.detailRoute = null; }

  deleteOrder(id: number): void {
    this.api.updateOrderStatus(id, 'cancelled').subscribe({
      next: () => {
        this.confirmDeleteId = null;
        if (this.selectedOrder?.order_id === id) this.closeDetail();
        this.loadOrders();
      },
      error: () => { this.confirmDeleteId = null; },
    });
  }

  generateForExisting(): void {
    if (!this.selectedOrder) return;
    this.generating = true; this.detailRoute = null;
    this.api.generateRouteForOrder(this.selectedOrder.order_id, this.operatorId).subscribe({
      next: (r) => { this.detailRoute = r; this.generating = false; this.loadOrders(); },
      error: (e) => { this.genError = e.error?.detail ?? 'Error.'; this.generating = false; },
    });
  }

  // ── Panel nueva ruta ──────────────────────────────────────
  openPanel(): void { this.panelOpen = true; this.step = 'products'; }

  closePanel(): void {
    this.panelOpen = false; this.cart = []; this.routeResult = null;
    this.genError = null; this.savedOrderId = null; this.savedTransport = null;
    this.step = 'products'; this.priority = 'media'; this.transport = null;
  }

  generateRoute(): void {
    if (this.cart.length === 0) return;
    this.generating = true; this.genError = null;

    const items: OrderItemInput[] = this.cart.map(c => ({ product_id: c.product.id, quantity: c.quantity }));

    this.api.createOrder(null, this.auth.getUser()?.username ?? null, items, this.priority)
      .subscribe({
        next: (res) => {
          this.savedOrderId = res.order_id;
          this.savedTransport = { transport_type: res.transport_type, ...res.transport_meta };

          this.api.generateRouteForOrder(res.order_id, this.operatorId).subscribe({
            next: (route) => {
              this.routeResult = route; this.step = 'route';
              this.generating = false; this.loadOrders();
            },
            error: (e) => { this.genError = e.error?.detail ?? 'Error al generar ruta.'; this.generating = false; },
          });
        },
        error: (e) => { this.genError = e.error?.detail ?? 'Error al crear la orden.'; this.generating = false; },
      });
  }

  // ── Helpers ───────────────────────────────────────────────
  pickSteps(r: OptimizeRouteResponse): RouteStep[] { return r.route.filter(s => s.action === 'recoger'); }
  dispatchStep(r: OptimizeRouteResponse): RouteStep | undefined { return r.route.find(s => s.action === 'despacho'); }

  statusLabel(s: string): string {
    return ({ pending:'Pendiente', in_progress:'En progreso', completed:'Completada', cancelled:'Cancelada' })[s] ?? s;
  }
  priorityLabel(p: string): string {
    return ({ alta: 'ALTA', media: 'MEDIA', baja: 'BAJA' })[p] ?? p;
  }

  @HostListener('document:keydown.escape') onEscape(): void { if (this.panelOpen) this.closePanel(); }
}
