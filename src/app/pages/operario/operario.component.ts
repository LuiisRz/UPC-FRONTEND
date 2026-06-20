import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../auth/auth.service';
import { RouteStep, OrderSummary } from '../../models/picking.models';

const GPS_INTERVAL = 30_000;

@Component({
  selector: 'app-operario',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './operario.component.html',
  styleUrl: './operario.component.scss',
})
export class OperarioComponent implements OnInit, OnDestroy {

  badge = '';
  operatorName = '';

  // ── Tabs ─────────────────────────────────────────────────
  activeTab: 'route' | 'history' = 'route';

  // ── Ruta activa ───────────────────────────────────────────
  loading = false;
  hasRoute = false;
  orderId: number | null = null;
  routeId: number | null = null;
  priority = '';
  transportType: string | null = null;
  pickSteps: RouteStep[] = [];
  currentStepIdx = 0;
  confirming = false;
  issueText = '';
  showIssue = false;
  stepSuccess = false;
  routeError: string | null = null;

  // ── Historial ─────────────────────────────────────────────
  orders: OrderSummary[] = [];
  historyLoading = false;
  selectedOrder: any | null = null;
  detailLoading = false;

  // ── GPS ───────────────────────────────────────────────────
  gpsEnabled = false;
  gpsError: string | null = null;
  lat: number | null = null;
  lng: number | null = null;
  private gpsTimer: any = null;

  constructor(private api: ApiService, private auth: AuthService) {}

  ngOnInit(): void {
    const user = this.auth.getUser();
    this.badge = user?.badge ?? '';
    this.operatorName = user?.name ?? user?.username ?? '';
    this.loadRoute();
    this.loadHistory();
    this.requestGps();
  }

  ngOnDestroy(): void {
    if (this.gpsTimer) clearInterval(this.gpsTimer);
  }

  // ── Tabs ─────────────────────────────────────────────────
  setTab(tab: 'route' | 'history'): void {
    this.activeTab = tab;
    if (tab === 'history') this.loadHistory();
  }

  // ── Ruta activa ───────────────────────────────────────────
  loadRoute(): void {
    this.loading = true;
    this.routeError = null;
    this.api.getActiveRoute(this.badge).subscribe({
      next: (r) => {
        this.loading = false;
        this.hasRoute = r.has_route;
        if (!r.has_route) return;
        this.orderId   = r.order_id;
        this.routeId   = r.route_id;
        this.priority  = r.priority;
        this.transportType = r.transport_type;
        const allSteps: RouteStep[] = r.route?.route ?? [];
        this.pickSteps = allSteps.filter((s: RouteStep) => s.action === 'recoger');
        this.currentStepIdx = 0;
      },
      error: () => { this.loading = false; this.routeError = 'No se pudo cargar la ruta.'; },
    });
  }

  get currentStep(): RouteStep | null {
    return this.pickSteps[this.currentStepIdx] ?? null;
  }
  get progress(): number {
    return this.pickSteps.length
      ? Math.round((this.currentStepIdx / this.pickSteps.length) * 100) : 0;
  }
  get allDone(): boolean {
    return this.pickSteps.length > 0 && this.currentStepIdx >= this.pickSteps.length;
  }

  confirmStep(): void {
    if (!this.currentStep || !this.routeId || this.confirming) return;
    this.confirming = true;
    this.api.confirmStep(
      this.routeId, this.currentStep.step, this.badge,
      this.lat ?? undefined, this.lng ?? undefined,
      this.showIssue && this.issueText ? this.issueText : undefined,
    ).subscribe({
      next: () => {
        this.currentStepIdx++;
        this.confirming = false;
        this.showIssue = false;
        this.issueText = '';
        this.stepSuccess = true;
        setTimeout(() => this.stepSuccess = false, 1800);
        if (this.allDone && this.orderId) {
          this.api.updateOrderStatus(this.orderId, 'completed').subscribe({
            next: () => this.loadHistory(),
          });
        }
      },
      error: () => { this.confirming = false; },
    });
  }

  // ── Historial ─────────────────────────────────────────────
  loadHistory(): void {
    this.historyLoading = true;
    this.api.getOperatorOrders(this.badge).subscribe({
      next: (r) => { this.orders = r.orders; this.historyLoading = false; },
      error: () => { this.historyLoading = false; },
    });
  }

  openOrderDetail(orderId: number): void {
    this.detailLoading = true;
    this.selectedOrder = null;
    this.api.getOrder(orderId).subscribe({
      next: (d) => { this.selectedOrder = d; this.detailLoading = false; },
      error: () => { this.detailLoading = false; },
    });
  }

  closeDetail(): void { this.selectedOrder = null; }

  // ── GPS ──────────────────────────────────────────────────
  requestGps(): void {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.lat = pos.coords.latitude;
        this.lng = pos.coords.longitude;
        this.gpsEnabled = true;
        this.sendLocation();
        this.gpsTimer = setInterval(() => this.sendLocation(), GPS_INTERVAL);
      },
      () => { this.gpsError = 'Permiso de ubicación denegado.'; },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  private sendLocation(): void {
    if (this.lat == null || this.lng == null) return;
    this.api.updateLocation(this.badge, this.lat, this.lng).subscribe();
  }

  // ── Helpers ──────────────────────────────────────────────
  logout(): void { this.auth.logout(); }

  priorityLabel(p: string): string {
    return ({ alta: 'ALTA', media: 'MEDIA', baja: 'BAJA' })[p] ?? p;
  }
  statusLabel(s: string): string {
    return ({ pending: 'Pendiente', in_progress: 'En progreso', completed: 'Completada', cancelled: 'Cancelada' })[s] ?? s;
  }
  initials(name: string): string {
    return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  }

  pickedCount(items: any[]): number {
    return items?.filter(i => i.picked).length ?? 0;
  }
}
