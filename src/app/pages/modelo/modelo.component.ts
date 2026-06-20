import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../services/api.service';
import { interval, Subscription } from 'rxjs';

@Component({
  selector: 'app-modelo',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './modelo.component.html',
  styleUrl: './modelo.component.scss',
})
export class ModeloComponent implements OnInit, OnDestroy {
  data: any = null;
  loading = true;
  error: string | null = null;
  training = false;
  private sub?: Subscription;

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.load();
    this.sub = interval(10_000).subscribe(() => this.load(true));
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  load(silent = false): void {
    if (!silent) this.loading = true;
    this.api.getModelValidation().subscribe({
      next: (r) => {
        this.data = r;
        this.training = r.training_status?.running ?? false;
        this.loading = false;
      },
      error: () => { this.error = 'No se pudo cargar la validación.'; this.loading = false; },
    });
  }

  startTraining(): void {
    this.training = true;
    this.api.trainModel(500000, 4).subscribe({
      next: () => this.load(true),
      error: () => { this.training = false; },
    });
  }

  get m() {
    return this.data?.metrics ?? {};
  }

  // success_rate y route_optimality son 0-1 → %
  pct(v: number): number { return Math.round((v ?? 0) * 100); }

  pctColor(v: number): string {
    const p = (v ?? 0) * 100;
    if (p >= 85) return '#4ade80';
    if (p >= 60) return '#fbbf24';
    return '#f87171';
  }
  pctLabel(v: number): string {
    const p = (v ?? 0) * 100;
    if (p >= 85) return 'Excelente';
    if (p >= 60) return 'Aceptable';
    return 'Mejorable';
  }
  ringOffset(v: number): number {
    const C = 251.3;
    return C - C * (v ?? 0);
  }

  // Reward: normalizar para mostrar barra (rango aprox -50 a +100)
  rewardPct(): number {
    const r = this.m.mean_reward ?? 0;
    return Math.max(0, Math.min(100, ((r + 50) / 150) * 100));
  }
  rewardColor(): string {
    const r = this.m.mean_reward ?? 0;
    if (r >= 50) return '#4ade80';
    if (r >= 0)  return '#fbbf24';
    return '#f87171';
  }

  formatDate(ts: string | null): string {
    if (!ts) return '—';
    return new Date(ts).toLocaleString('es-ES', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
  }
}
