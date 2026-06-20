import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../auth/auth.service';
import { ApiService } from '../../services/api.service';
import { HealthResponse } from '../../models/picking.models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  username: string;
  health: HealthResponse | null = null;
  apiError = false;

  constructor(private auth: AuthService, private api: ApiService) {
    this.username = auth.getUser()?.username ?? 'User';
  }

  ngOnInit(): void {
    this.api.health().subscribe({
      next: (h) => { this.health = h; },
      error: () => { this.apiError = true; },
    });
  }

  get modelStatus(): string {
    if (this.apiError) return 'Sin conexión';
    if (!this.health)  return 'Cargando...';
    if (this.health.training.running) return 'Entrenando';
    return this.health.model_loaded ? 'Activo' : 'Sin modelo';
  }

  get modelStatusClass(): string {
    if (this.apiError || !this.health?.model_loaded) return 'inactive';
    if (this.health?.training.running) return 'warning';
    return 'active';
  }

  get activeOperators(): number {
    return this.health?.active_operators ?? 0;
  }

  get congestionCount(): number {
    if (!this.health) return 0;
    return Object.values(this.health.aisle_congestion).filter(v => v >= 2).length;
  }

  get aisleEntries(): { name: string; count: number }[] {
    if (!this.health) return [];
    return Object.entries(this.health.aisle_congestion)
      .map(([name, count]) => ({ name, count }));
  }
}
