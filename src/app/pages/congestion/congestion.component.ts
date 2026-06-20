import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-congestion',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './congestion.component.html',
  styleUrl: './congestion.component.scss',
})
export class CongestionComponent implements OnInit {
  byAisle: any[] = [];
  byHour: any[] = [];
  incidents: any[] = [];
  loading = true;
  error: string | null = null;

  constructor(private api: ApiService) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.api.getCongestionReport().subscribe({
      next: (r) => {
        this.byAisle   = r.by_aisle;
        this.byHour    = r.by_hour;
        this.incidents = r.incidents;
        this.loading = false;
      },
      error: () => { this.error = 'No se pudo cargar el reporte de congestión.'; this.loading = false; },
    });
  }

  get maxAlerts(): number {
    return Math.max(1, ...this.byAisle.map(a => a.alert_count));
  }
  get maxHourAlerts(): number {
    return Math.max(1, ...this.byHour.map(h => h.alerts));
  }

  aislePct(count: number): number { return (count / this.maxAlerts) * 100; }
  hourPct(alerts: number): number { return (alerts / this.maxHourAlerts) * 100; }

  congLevel(avg: number): string {
    if (avg >= 2) return 'critical';
    if (avg >= 1) return 'warning';
    return 'ok';
  }

  formatDate(ts: string): string {
    return new Date(ts).toLocaleString('es-ES', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
  }
  hourLabel(h: number): string {
    return `${String(h).padStart(2,'0')}:00`;
  }
}
