import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { OrderSummary, Operator } from '../../models/picking.models';

const AISLES = ['A', 'B', 'C', 'D', 'E', 'F'];

@Component({
  selector: 'app-asignar-ruta',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './asignar-ruta.component.html',
  styleUrl: './asignar-ruta.component.scss',
})
export class AsignarRutaComponent implements OnInit {
  aisles = AISLES;

  // ── Rutas ────────────────────────────────────────────────
  orders: OrderSummary[] = [];
  ordersLoading = false;

  // ── Asignación ───────────────────────────────────────────
  selectedOrderId: number | null = null;
  assigningId: number | null = null;
  assignBadge = '';
  assignError: string | null = null;
  assignSuccess: string | null = null;
  congestionCheck: any = null;

  // ── Operarios (BD) ───────────────────────────────────────
  operators: Operator[] = [];
  availableOps: Operator[] = [];
  opsLoading = false;

  form = { badge: '', name: '' };
  regLoading = false;
  regSuccess: string | null = null;
  regError: string | null = null;

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.loadOrders();
    this.loadOperators();
  }

  // ── Órdenes ──────────────────────────────────────────────
  loadOrders(): void {
    this.ordersLoading = true;
    this.api.getOrders(50).subscribe({
      next: (r) => {
        this.orders = r.orders.filter(o => o.status === 'pending' || o.status === 'in_progress');
        this.ordersLoading = false;
      },
      error: () => { this.ordersLoading = false; },
    });
  }

  selectOrder(o: OrderSummary): void {
    this.selectedOrderId = this.selectedOrderId === o.order_id ? null : o.order_id;
    this.assignBadge = o.operator_badge ?? '';
    this.assignError = null;
    this.assignSuccess = null;
    this.congestionCheck = null;
    if (this.selectedOrderId) {
      this.loadAvailable();
      this.loadCongestionCheck(o.order_id);
    }
  }

  loadAvailable(): void {
    this.api.getOperators(true).subscribe({
      next: (r) => { this.availableOps = r.operators; },
    });
  }

  loadCongestionCheck(orderId: number): void {
    this.api.checkOrderCongestion(orderId).subscribe({
      next: (r) => { this.congestionCheck = r; },
    });
  }

  assignOperator(order: OrderSummary): void {
    const op = this.availableOps.find(o => o.badge === this.assignBadge);
    if (!this.assignBadge.trim() || !op) return;
    this.assigningId = order.order_id;
    this.assignError = null;

    this.api.assignOperator(order.order_id, op.badge, op.name).subscribe({
      next: () => {
        this.assignSuccess = `✓ ${op.name} asignado a Orden #${order.order_id}`;
        this.assigningId = null;
        this.selectedOrderId = null;
        this.congestionCheck = null;
        this.loadOrders();
        this.loadOperators();
      },
      error: (e) => {
        this.assignError = e.error?.detail ?? 'Error al asignar.';
        this.assigningId = null;
      },
    });
  }

  completeOrder(order: OrderSummary): void {
    this.api.updateOrderStatus(order.order_id, 'completed').subscribe({
      next: () => { this.loadOrders(); this.loadOperators(); },
    });
  }

  // ── Operarios ────────────────────────────────────────────
  loadOperators(): void {
    this.opsLoading = true;
    this.api.getOperators().subscribe({
      next: (r) => { this.operators = r.operators; this.opsLoading = false; },
      error: () => { this.opsLoading = false; },
    });
  }

  registerOperator(): void {
    if (!this.form.badge.trim() || !this.form.name.trim()) return;
    this.regLoading = true; this.regSuccess = null; this.regError = null;

    this.api.createOperator(this.form.badge.trim(), this.form.name.trim()).subscribe({
      next: () => {
        this.regSuccess = `Operario "${this.form.name}" registrado correctamente.`;
        this.form = { badge: '', name: '' };
        this.regLoading = false;
        this.loadOperators();
      },
      error: (e) => {
        this.regError = e.error?.detail ?? 'No se pudo registrar.';
        this.regLoading = false;
      },
    });
  }

  removeOperator(op: Operator): void {
    this.api.deleteOperator(op.badge).subscribe({
      next: () => this.loadOperators(),
    });
  }

  // ── Helpers ──────────────────────────────────────────────
  priorityLabel(p: string): string {
    return ({ alta: 'ALTA', media: 'MEDIA', baja: 'BAJA' })[p] ?? p;
  }
  statusLabel(s: string): string {
    return ({ pending: 'Pendiente', in_progress: 'En progreso', completed: 'Completada', cancelled: 'Cancelada' })[s] ?? s;
  }
  opStatusLabel(s: string): string {
    return ({ available: 'Disponible', picking: 'En picking', off: 'Inactivo' })[s] ?? s;
  }
  initials(name: string): string {
    return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  }
}
