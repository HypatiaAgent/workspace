import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { AuthService } from "../../services/auth.service";

@Component({
  selector: "app-setup",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="wrap">
      <div class="card panel">
        <h1>Finish setting up your account</h1>
        <p>This creates your own isolated space — your agents, tasks, knowledge base, and leads are invisible to any other user on this deployment.</p>

        <label>Database name</label>
        <input [(ngModel)]="dbName" placeholder="awf_user_you" />
        <p class="hint">Auto-suggested from your email. You can change it, but it must be unique — letters, numbers, underscores only.</p>

        <label class="check-label">
          <input type="checkbox" [(ngModel)]="setupEmail" style="width:auto" />
          Set up email sending now (you can also do this later on the Integrations tab)
        </label>

        @if (setupEmail) {
          <label>Channel</label>
          <select [(ngModel)]="channel">
            <option value="email">SMTP</option>
            <option value="microsoft365">Microsoft 365 / Azure AD</option>
          </select>

          @if (channel === 'email') {
            <label>SMTP host</label><input [(ngModel)]="creds.host" />
            <label>SMTP port</label><input [(ngModel)]="creds.port" placeholder="587" />
            <label>Username</label><input [(ngModel)]="creds.user" />
            <label>Password</label><input [(ngModel)]="creds.pass" type="password" />
            <label>From address</label><input [(ngModel)]="creds.from" />
          } @else {
            <label>Azure AD Tenant ID</label><input [(ngModel)]="creds.tenantId" />
            <label>App Registration Client ID</label><input [(ngModel)]="creds.clientId" />
            <label>Client Secret</label><input [(ngModel)]="creds.clientSecret" type="password" />
            <label>Sender mailbox</label><input [(ngModel)]="creds.senderUserPrincipalName" placeholder="sales@yourcompany.com" />
          }
        }

        @if (error()) { <p class="error">{{ error() }}</p> }

        <button class="primary" style="margin-top:16px; width:100%" [disabled]="loading()" (click)="submit()">
          {{ loading() ? "Setting up…" : "Finish setup" }}
        </button>
      </div>
    </div>
  `,
  styles: [
    `
    .wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .panel { width: 440px; text-align: left; }
    h1 { font-size: 18px; }
    .hint { font-size: 11.5px; margin: 4px 0 0; }
    .check-label { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text); margin-top: 16px; }
    .error { color: var(--danger); font-size: 13px; margin-top: 10px; }
    `
  ]
})
export class SetupComponent implements OnInit {
  dbName = "";
  setupEmail = false;
  channel: "email" | "microsoft365" = "email";
  creds: Record<string, string> = {};
  loading = signal(false);
  error = signal<string | null>(null);

  constructor(private auth: AuthService, private router: Router) {}

  ngOnInit() {
    // Backend already computed a suggested name at login time; re-derive
    // client-side too so the field isn't blank if they refresh.
    const email = this.auth.email() || "user";
    this.dbName = `awf_user_${email.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`.slice(0, 50);
  }

  async submit() {
    if (!this.dbName) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.auth.completeSetup(this.dbName, this.setupEmail ? this.channel : undefined, this.setupEmail ? this.creds : undefined);
      this.router.navigate(["/dashboard"]);
    } catch (e: any) {
      this.error.set(e.error?.error || "Setup failed.");
    } finally {
      this.loading.set(false);
    }
  }
}
