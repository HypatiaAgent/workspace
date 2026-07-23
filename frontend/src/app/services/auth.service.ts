import { Injectable, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Router } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { environment } from "../../environments/environment";

const TOKEN_KEY = "awf_token";
const EMAIL_KEY = "awf_email";
const ROLE_KEY = "awf_role";

@Injectable({ providedIn: "root" })
export class AuthService {
  token = signal<string | null>(sessionStorage.getItem(TOKEN_KEY));
  email = signal<string | null>(sessionStorage.getItem(EMAIL_KEY));
  role = signal<string | null>(sessionStorage.getItem(ROLE_KEY));

  constructor(private http: HttpClient, private router: Router) {}

  requestOtp(email: string) {
    return firstValueFrom(this.http.post<{ ok: boolean; message: string }>(`${environment.apiURL}/auth/request-otp`, { email }));
  }

  async verifyOtp(email: string, otp: string) {
    const res = await firstValueFrom(
      this.http.post<{
        token: string;
        user: { email: string; role: string };
        needsSetup: boolean;
        suggestedDbName: string;
      }>(`${environment.apiURL}/auth/verify-otp`, { email, otp })
    );
    sessionStorage.setItem(TOKEN_KEY, res.token);
    sessionStorage.setItem(EMAIL_KEY, res.user.email);
    sessionStorage.setItem(ROLE_KEY, res.user.role);
    this.token.set(res.token);
    this.email.set(res.user.email);
    this.role.set(res.user.role);
    return res;
  }

  completeSetup(dbName: string, integrationKey?: string, credentials?: Record<string, string>) {
    return firstValueFrom(
      this.http.post<{ ok: boolean; dbName: string }>(`${environment.apiURL}/auth/complete-setup`, {
        dbName,
        integrationKey,
        credentials
      })
    );
  }

  logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    sessionStorage.removeItem(ROLE_KEY);
    this.token.set(null);
    this.email.set(null);
    this.role.set(null);
    this.router.navigate(["/login"]);
  }

  isAuthenticated() {
    return !!this.token();
  }

  isAdmin() {
    return this.role() === "admin";
  }
}
