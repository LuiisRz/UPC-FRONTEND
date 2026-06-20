import { Routes } from '@angular/router';
import { authGuard, operatorGuard } from './auth/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'rutas',
        loadComponent: () =>
          import('./pages/rutas/rutas.component').then((m) => m.RutasComponent),
      },
      {
        path: 'asignar-ruta',
        loadComponent: () =>
          import('./pages/asignar-ruta/asignar-ruta.component').then((m) => m.AsignarRutaComponent),
      },
      {
        path: 'monitoreo',
        loadComponent: () =>
          import('./pages/monitoreo/monitoreo.component').then((m) => m.MonitoreoComponent),
      },
      {
        path: 'almacen',
        loadComponent: () =>
          import('./pages/almacen/almacen.component').then((m) => m.AlmacenComponent),
      },
      {
        path: 'rendimiento',
        loadComponent: () =>
          import('./pages/rendimiento/rendimiento.component').then((m) => m.RendimientoComponent),
      },
      {
        path: 'reporte',
        loadComponent: () =>
          import('./pages/reporte/reporte.component').then((m) => m.ReporteComponent),
      },
      {
        path: 'congestion',
        loadComponent: () =>
          import('./pages/congestion/congestion.component').then((m) => m.CongestionComponent),
      },
      {
        path: 'historico',
        loadComponent: () =>
          import('./pages/historico/historico.component').then((m) => m.HistoricoComponent),
      },
      {
        path: 'modelo',
        loadComponent: () =>
          import('./pages/modelo/modelo.component').then((m) => m.ModeloComponent),
      },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },
  {
    path: 'operario',
    canActivate: [operatorGuard],
    loadComponent: () =>
      import('./pages/operario/operario.component').then((m) => m.OperarioComponent),
  },
  { path: '**', redirectTo: 'login' },
];
