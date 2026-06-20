import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';

export interface OperatorStat {
  badge: string;
  name: string;
  status: string;
  orders_total: number;
  orders_completed: number;
  orders_in_progress: number;
  avg_distance: number;
  avg_items: number;
  total_items_picked: number;
  total_distance: number;
  first_order_at: string | null;
  last_order_at: string | null;
  efficiency: number; // calculado
}

@Component({
  selector: 'app-rendimiento',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './rendimiento.component.html',
  styleUrl: './rendimiento.component.scss',
})
export class RendimientoComponent implements OnInit {
  operators: OperatorStat[] = [];
  loading = true;
  error: string | null = null;
  selectedOp: OperatorStat | null = null;
  sortBy: 'completed' | 'items' | 'distance' | 'efficiency' = 'completed';

  constructor(private api: ApiService) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.api.getOperatorPerformance().subscribe({
      next: (r) => {
        this.operators = r.operators.map(op => ({
          ...op,
          avg_distance: Math.round(op.avg_distance * 10) / 10,
          avg_items:    Math.round(op.avg_items * 10) / 10,
          total_distance: Math.round(op.total_distance * 10) / 10,
          efficiency: op.orders_total > 0
            ? Math.round((op.orders_completed / op.orders_total) * 100)
            : 0,
        }));
        this.loading = false;
      },
      error: () => { this.error = 'No se pudo cargar el rendimiento.'; this.loading = false; },
    });
  }

  get sorted(): OperatorStat[] {
    return [...this.operators].sort((a, b) => {
      if (this.sortBy === 'completed')  return b.orders_completed - a.orders_completed;
      if (this.sortBy === 'items')      return b.total_items_picked - a.total_items_picked;
      if (this.sortBy === 'distance')   return b.total_distance - a.total_distance;
      if (this.sortBy === 'efficiency') return b.efficiency - a.efficiency;
      return 0;
    });
  }

  // Totales globales
  get totalCompleted(): number { return this.operators.reduce((s, o) => s + o.orders_completed, 0); }
  get totalItems(): number     { return this.operators.reduce((s, o) => s + o.total_items_picked, 0); }
  get totalDistance(): number  { return Math.round(this.operators.reduce((s, o) => s + o.total_distance, 0)); }
  get avgEfficiency(): number  {
    if (!this.operators.length) return 0;
    return Math.round(this.operators.reduce((s, o) => s + o.efficiency, 0) / this.operators.length);
  }

  efficiencyColor(pct: number): string {
    if (pct >= 80) return '#4ade80';
    if (pct >= 50) return '#fbbf24';
    return '#f87171';
  }

  statusLabel(s: string): string {
    return ({ available: 'Disponible', picking: 'En picking', off: 'Inactivo' })[s] ?? s;
  }

  initials(name: string): string {
    return name.split(' ').map(w => w[0] ?? '').join('').slice(0, 2).toUpperCase();
  }

  timeSince(ts: string | null): string {
    if (!ts) return '—';
    const d = new Date(ts);
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' })
      + ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  }
}
