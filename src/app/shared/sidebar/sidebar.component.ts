import { Component } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../auth/auth.service';

interface NavItem { label: string; route: string; icon: string; }

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {

  items: NavItem[] = [
    { label: 'Dashboard',     route: '/dashboard',    icon: 'dashboard' },
    { label: 'Ruta',          route: '/rutas',        icon: 'home'      },
    { label: 'Asignar Ruta',  route: '/asignar-ruta', icon: 'store'     },
    { label: 'Monitoreo',     route: '/monitoreo',    icon: 'download'  },
    { label: 'Plano Almacén', route: '/almacen',      icon: 'map'       },
    { label: 'Rendimiento',   route: '/rendimiento',  icon: 'chart'     },
    { label: 'Reportes',      route: '/reporte',      icon: 'report'    },
    { label: 'Congestión',    route: '/congestion',   icon: 'cong'      },
    { label: 'Datos Históricos', route: '/historico', icon: 'upload'    },
    { label: 'Modelo ML',     route: '/modelo',       icon: 'brain'     },
  ];

  constructor(public auth: AuthService, private router: Router) {}

  isActive(route: string): boolean {
    return this.router.url.startsWith(route);
  }

  logout(): void { this.auth.logout(); }

  getInitials(): string {
    const u = this.auth.getUser()?.username ?? '';
    return u.slice(0, 2).toUpperCase();
  }
}
