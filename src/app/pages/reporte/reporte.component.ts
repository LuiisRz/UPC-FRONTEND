import { Component, OnInit } from '@angular/core';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';

interface DayData {
  day: string;
  total_orders: number;
  completed: number;
  in_progress: number;
  pending: number;
  cancelled: number;
  priority_alta: number;
  priority_media: number;
  priority_baja: number;
  avg_items: number;
  avg_distance: number;
  total_items_picked: number;
  unique_operators: number;
  completion_rate: number; // calculado
}

interface AisleCong {
  aisle: string;
  alert_count: number;
  avg_congestion: number;
  max_congestion: number;
}

@Component({
  selector: 'app-reporte',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reporte.component.html',
  styleUrl: './reporte.component.scss',
  providers: [DatePipe, DecimalPipe],
})
export class ReporteComponent implements OnInit {
  days: DayData[] = [];
  congestion: AisleCong[] = [];
  loading = true;
  error: string | null = null;
  rangeDays = 7;

  constructor(private api: ApiService, private datePipe: DatePipe) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.api.getDailyReport(this.rangeDays).subscribe({
      next: (r) => {
        this.days = r.days.map(d => ({
          ...d,
          avg_items:    Math.round(d.avg_items * 10) / 10,
          avg_distance: Math.round(d.avg_distance * 10) / 10,
          completion_rate: d.total_orders > 0
            ? Math.round((d.completed / d.total_orders) * 100) : 0,
        }));
        this.congestion = r.congestion_by_aisle;
        this.loading = false;
      },
      error: () => { this.error = 'No se pudo cargar el reporte.'; this.loading = false; },
    });
  }

  // Totales del periodo
  get periodTotal():    number { return this.days.reduce((s, d) => s + d.total_orders, 0); }
  get periodCompleted():number { return this.days.reduce((s, d) => s + d.completed, 0); }
  get periodItems():    number { return this.days.reduce((s, d) => s + d.total_items_picked, 0); }
  get periodCompRate(): number {
    return this.periodTotal > 0 ? Math.round((this.periodCompleted / this.periodTotal) * 100) : 0;
  }
  get worstAisle(): AisleCong | null {
    return this.congestion.length ? this.congestion[0] : null;
  }

  // Comparativo: hoy vs ayer
  get today():     DayData | null { return this.days[0] ?? null; }
  get yesterday(): DayData | null { return this.days[1] ?? null; }

  diff(metric: string): number {
    if (!this.today || !this.yesterday) return 0;
    return ((this.today as any)[metric] as number) - ((this.yesterday as any)[metric] as number);
  }

  diffPct(metric: string): number {
    if (!this.yesterday || !((this.yesterday as any)[metric] as number)) return 0;
    return Math.round(((this.today as any)[metric] / (this.yesterday as any)[metric] - 1) * 100);
  }

  formatDay(d: string): string {
    return this.datePipe.transform(d, 'EEE dd/MM', undefined, 'es-ES') ?? d;
  }

  // Exportar CSV
  exportCsv(): void {
    const headers = ['Fecha','Total','Completadas','En progreso','Pendientes','Canceladas',
                     'Alta','Media','Baja','Prom. Items','Prom. Distancia','Items Totales','Operarios'];
    const rows = this.days.map(d => [
      d.day, d.total_orders, d.completed, d.in_progress, d.pending, d.cancelled,
      d.priority_alta, d.priority_media, d.priority_baja,
      d.avg_items, d.avg_distance, d.total_items_picked, d.unique_operators,
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `reporte-productividad-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  congestionLevel(avg: number): string {
    if (avg >= 2) return 'critical';
    if (avg >= 1) return 'warning';
    return 'ok';
  }
}
