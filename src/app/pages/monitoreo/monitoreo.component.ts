import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../services/api.service';
import { HealthResponse, OrderSummary } from '../../models/picking.models';
import { interval, Subscription, forkJoin } from 'rxjs';
import { switchMap } from 'rxjs/operators';

export interface Alert {
  id: string;
  level: 'critical' | 'warning' | 'info';
  type: 'congestion' | 'priority' | 'unrouted' | 'idle' | 'system';
  message: string;
  detail: string;
  timestamp: Date;
}

export interface AisleStatus {
  name: string;
  operators: number;
  max: number;
  pct: number;
  level: 'ok' | 'warning' | 'critical';
  opNames: string[];
}

@Component({
  selector: 'app-monitoreo',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './monitoreo.component.html',
  styleUrl: './monitoreo.component.scss',
})
export class MonitoreoComponent implements OnInit, OnDestroy {
  health: HealthResponse | null = null;
  aisles: AisleStatus[] = [];
  alerts: Alert[] = [];
  recentOrders: OrderSummary[] = [];
  allOperators: any[] = [];

  lastUpdate = '';
  error: string | null = null;
  healthScore = 0;

  private sub?: Subscription;
  readonly MAX_PER_AISLE = 2;

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.fetch();
    this.sub = interval(8000).subscribe(() => this.fetch());
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  fetch(): void {
    forkJoin({
      health: this.api.health(),
      operators: this.api.getOperatorLocations(),
      orders: this.api.getOrders(20),
    }).subscribe({
      next: ({ health, operators, orders }) => {
        this.health     = health;
        this.allOperators = operators.operators;
        this.recentOrders = orders.orders;
        this.lastUpdate = new Date().toLocaleTimeString();
        this.error = null;
        this.processData();
      },
      error: () => {
        this.error = 'No se puede conectar con el servidor en localhost:8001';
      },
    });
  }

  processData(): void {
    this.buildAisles();
    this.buildAlerts();
    this.calcHealthScore();
  }

  buildAisles(): void {
    // Calcular congestión real desde los operarios de la BD
    const opsByAisle: Record<string, string[]> = {};
    this.allOperators.forEach(op => {
      // step_aisle es el pasillo del paso actual (más preciso), fallback a current_aisle
      const aisle = op.step_aisle ?? op.current_aisle;
      if (op.status === 'picking' && aisle) {
        if (!opsByAisle[aisle]) opsByAisle[aisle] = [];
        opsByAisle[aisle].push(op.name);
      }
    });

    // Siempre mostrar los 6 pasillos A-F
    const AISLES = ['A', 'B', 'C', 'D', 'E', 'F'];
    this.aisles = AISLES.map(name => {
      const names = opsByAisle[name] ?? [];
      const count = names.length;
      const pct   = Math.min((count / this.MAX_PER_AISLE) * 100, 100);
      return {
        name,
        operators: count,
        max: this.MAX_PER_AISLE,
        pct,
        opNames: names,
        level: count === 0 ? 'ok'
             : count < this.MAX_PER_AISLE ? 'ok'
             : count === this.MAX_PER_AISLE ? 'warning' : 'critical',
      };
    });
  }

  buildAlerts(): void {
    const alerts: Alert[] = [];
    const now = new Date();

    // 1. Congestión en pasillos
    this.aisles.forEach(a => {
      if (a.level === 'critical') {
        alerts.push({
          id: `cong-${a.name}`,
          level: 'critical',
          type: 'congestion',
          message: `Congestión crítica — Pasillo ${a.name}`,
          detail: `${a.operators} operarios (límite: ${a.max}). Redirigir inmediatamente.`,
          timestamp: now,
        });
      } else if (a.level === 'warning') {
        alerts.push({
          id: `warn-${a.name}`,
          level: 'warning',
          type: 'congestion',
          message: `Pasillo ${a.name} al límite`,
          detail: `${a.operators}/${a.max} operarios. Monitorear.`,
          timestamp: now,
        });
      }
    });

    // 2. Órdenes ALTA prioridad sin operario
    const unassignedHigh = this.recentOrders.filter(
      o => o.priority === 'alta' && !o.operator_badge && o.status === 'pending'
    );
    unassignedHigh.forEach(o => {
      alerts.push({
        id: `prio-${o.order_id}`,
        level: 'critical',
        type: 'priority',
        message: `Orden #${o.order_id} ALTA prioridad sin asignar`,
        detail: `${o.total_items} items pendientes sin operario asignado.`,
        timestamp: now,
      });
    });

    // 3. Órdenes pendientes sin ruta generada
    const unrouted = this.recentOrders.filter(
      o => o.status === 'pending' && !o.route_id
    );
    if (unrouted.length > 0) {
      alerts.push({
        id: 'unrouted',
        level: 'warning',
        type: 'unrouted',
        message: `${unrouted.length} orden(es) sin ruta generada`,
        detail: `IDs: ${unrouted.slice(0, 5).map(o => '#' + o.order_id).join(', ')}`,
        timestamp: now,
      });
    }

    // 4. Operarios disponibles sin orden activa (cuando hay pendientes)
    const pendingOrders = this.recentOrders.filter(o => o.status === 'pending').length;
    const availableOps  = this.allOperators.filter(o => o.status === 'available').length;
    if (availableOps > 0 && pendingOrders > 0) {
      alerts.push({
        id: 'idle-ops',
        level: 'info',
        type: 'idle',
        message: `${availableOps} operario(s) disponible(s)`,
        detail: `Hay ${pendingOrders} orden(es) pendiente(s) que pueden ser asignadas.`,
        timestamp: now,
      });
    }

    // 5. Modelo DRL
    if (!this.health?.model_loaded) {
      alerts.push({
        id: 'no-model',
        level: 'critical',
        type: 'system',
        message: 'Modelo DRL no cargado',
        detail: 'No es posible generar rutas optimizadas. Revisar servidor.',
        timestamp: now,
      });
    }

    // 6. Entrenamiento en curso
    if (this.health?.training.running) {
      alerts.push({
        id: 'training',
        level: 'info',
        type: 'system',
        message: 'Entrenamiento DRL en progreso',
        detail: this.health.training.progress ?? 'El modelo se está actualizando.',
        timestamp: now,
      });
    }

    // Ordenar: critical → warning → info
    const order = { critical: 0, warning: 1, info: 2 };
    this.alerts = alerts.sort((a, b) => order[a.level] - order[b.level]);
  }

  calcHealthScore(): void {
    let score = 100;

    // Penalizar por congestión
    this.aisles.forEach(a => {
      if (a.level === 'critical') score -= 20;
      else if (a.level === 'warning') score -= 8;
    });

    // Penalizar por órdenes alta sin asignar
    const critAlerts = this.alerts.filter(a => a.level === 'critical' && a.type !== 'system').length;
    score -= critAlerts * 10;

    // Penalizar por modelo no cargado
    if (!this.health?.model_loaded) score -= 15;

    // Bonificar por órdenes completadas hoy
    const completedToday = this.recentOrders.filter(o => o.status === 'completed').length;
    score += Math.min(completedToday * 2, 10);

    this.healthScore = Math.max(0, Math.min(100, Math.round(score)));
  }

  // ── Getters ───────────────────────────────────────────────
  get totalActive(): number  { return this.allOperators.filter(o => o.status === 'picking').length; }
  get modelOk(): boolean     { return this.health?.model_loaded ?? false; }
  get trainingRunning(): boolean { return this.health?.training.running ?? false; }
  get criticalAlerts(): number { return this.alerts.filter(a => a.level === 'critical').length; }
  get inProgressOrders(): number { return this.recentOrders.filter(o => o.status === 'in_progress').length; }
  get pendingOrders(): number    { return this.recentOrders.filter(o => o.status === 'pending').length; }
  get completedToday(): number   { return this.recentOrders.filter(o => o.status === 'completed').length; }

  get healthLabel(): string {
    if (this.healthScore >= 85) return 'Excelente';
    if (this.healthScore >= 65) return 'Bueno';
    if (this.healthScore >= 40) return 'Advertencia';
    return 'Crítico';
  }
  get healthColor(): string {
    if (this.healthScore >= 85) return '#4ade80';
    if (this.healthScore >= 65) return '#a3e635';
    if (this.healthScore >= 40) return '#fbbf24';
    return '#f87171';
  }

  statusLabel(s: string): string {
    return ({ pending:'Pendiente', in_progress:'En progreso', completed:'Completada', cancelled:'Cancelada' })[s] ?? s;
  }
  priorityLabel(p: string): string {
    return ({ alta:'ALTA', media:'MEDIA', baja:'BAJA' })[p] ?? p;
  }
  alertIcon(type: string): string {
    return ({ congestion:'🚧', priority:'⚡', unrouted:'🗺', idle:'💤', system:'⚙' })[type] ?? '⚠';
  }
  timeSince(ts: string): string {
    const diff = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
    if (diff < 1)   return 'ahora';
    if (diff < 60)  return `${diff}m`;
    return `${Math.round(diff/60)}h`;
  }
}
