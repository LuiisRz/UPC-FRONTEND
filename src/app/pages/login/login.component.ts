import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../auth/auth.service';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  username = '';
  password = '';
  error = '';
  loading = false;

  constructor(
    private auth: AuthService,
    private api: ApiService,
    private router: Router,
  ) {}

  onSubmit(): void {
    this.error = '';
    this.loading = true;

    // 1. Intentar login como admin
    if (this.auth.loginAdmin(this.username, this.password)) {
      this.router.navigate(['/dashboard']);
      return;
    }

    // 2. Intentar login como operario (badge = username, sin contraseña requerida)
    this.api.getOperatorByBadge(this.username).subscribe({
      next: (op) => {
        this.loading = false;
        if (op) {
          this.auth.loginOperator(op.badge, op.name);
          this.router.navigate(['/operario']);
        } else {
          this.error = 'Credenciales incorrectas.';
        }
      },
      error: () => {
        this.loading = false;
        this.error = 'Credenciales incorrectas.';
      },
    });
  }
}
