import { Injectable } from '@angular/core';
import { Router } from '@angular/router';

export type UserRole = 'admin' | 'operator';

export interface SessionUser {
  username: string;
  role: UserRole;
  badge?: string;
  name?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly KEY = 'pick_user';

  constructor(private router: Router) {}

  loginAdmin(username: string, password: string): boolean {
    if (username === 'admin' && password === 'admin123') {
      const user: SessionUser = { username, role: 'admin' };
      sessionStorage.setItem(this.KEY, JSON.stringify(user));
      return true;
    }
    return false;
  }

  loginOperator(badge: string, name: string): void {
    const user: SessionUser = { username: badge, role: 'operator', badge, name };
    sessionStorage.setItem(this.KEY, JSON.stringify(user));
  }

  // Legacy — kept for compatibility
  login(username: string, password: string): boolean {
    return this.loginAdmin(username, password);
  }

  logout(): void {
    sessionStorage.removeItem(this.KEY);
    this.router.navigate(['/login']);
  }

  isLoggedIn(): boolean {
    return !!sessionStorage.getItem(this.KEY);
  }

  isAdmin(): boolean {
    return this.getUser()?.role === 'admin';
  }

  isOperator(): boolean {
    return this.getUser()?.role === 'operator';
  }

  getUser(): SessionUser | null {
    const raw = sessionStorage.getItem(this.KEY);
    return raw ? JSON.parse(raw) : null;
  }
}
