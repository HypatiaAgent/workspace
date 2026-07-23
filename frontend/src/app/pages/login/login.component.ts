import { Component, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { AuthService } from "../../services/auth.service";

@Component({
  selector: "app-login",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="wrap">
      <div class="card panel">
        <!-- <div class="brand-mark">AW</div> -->
        <h1>Workforce AI <small style="font-size: 12px; color: var(--text-muted);">v1.0.0</small></h1>
        <p>Sign in One-time code sent to mail.</p>

        @if (!otpSent()) {
          <label>Email</label>
          <input type="email" [(ngModel)]="email" placeholder="you@company.com" (keyup.enter)="sendOtp()" />
          <button class="primary" style="margin-top:14px; width:100%" [disabled]="loading()" (click)="sendOtp()">
            {{ loading() ? "Sending…" : "Send code" }}
          </button>
        } @else {
          <label>6-digit code</label>
          <input type="text" [(ngModel)]="otp" maxlength="6" placeholder="123456" (keyup.enter)="verify()" />
          <button class="primary" style="margin-top:14px; width:100%" [disabled]="loading()" (click)="verify()">
            {{ loading() ? "Verifying…" : "Verify & sign in" }}
          </button>
          <button style="margin-top:8px; width:100%" (click)="otpSent.set(false)">Use a different email</button>
        }

        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
        @if (devHint()) {
          <p class="mono hint">{{ devHint() }}</p>
        }
      </div>
    </div>
  `,
  styles: [
    `
    .wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; }
    .panel { width: 380px; text-align: left; }
    .brand-mark {  font-weight: 700; font-size: 15px; display: inline-block;
      background: linear-gradient(135deg, #f5c34d, #8b7bff);
      -webkit-background-clip: text; background-clip: text; color: transparent;
      border: 1px solid var(--border-strong); border-radius: var(--radius-sm);
      padding: 8px 10px; margin-bottom: 16px;
      box-shadow: 0 0 24px -6px rgba(139, 123, 255, 0.5);
    }
    h1 { font-size: 19px; }
    .error { color: var(--danger); font-size: 13px; margin-top: 10px; }
    .hint { margin-top: 12px; padding: 10px; background: var(--surface-2); border-radius: var(--radius-sm); border: 1px solid var(--border); }
    `
  ]
})
export class LoginComponent {
  email = "";
  otp = "";
  otpSent = signal(false);
  loading = signal(false);
  error = signal<string | null>(null);
  devHint = signal<string | null>(null);

  constructor(private auth: AuthService, private router: Router) {}

  async sendOtp() {
    if (!this.email) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await this.auth.requestOtp(this.email);
      this.otpSent.set(true);
      this.devHint.set(res.message?.includes("dev mode") ? "Dev mode: check the backend logs for your code." : null);
    } catch (e: any) {
      this.error.set(e.error?.error || "Could not send code.");
    } finally {
      this.loading.set(false);
    }
  }

  async verify() {
    if (!this.otp) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const res = await this.auth.verifyOtp(this.email, this.otp);
      this.router.navigate([res.needsSetup ? "/setup" : "/dashboard"]);
    } catch (e: any) {
      this.error.set(e.error?.error || "Verification failed.");
    } finally {
      this.loading.set(false);
    }
  }
}
