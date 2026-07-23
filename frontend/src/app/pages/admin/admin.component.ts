import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface AdminUser {
  _id: string;
  email: string;
  role: string;
  active: boolean;
  dbName: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

@Component({
  selector: "app-admin",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <h1>Admin</h1>
    <p>Invite-only access. Only emails you add here can log in — everyone gets their own isolated agents/tasks/knowledge base/leads.</p>

    <div class="card" style="margin-top:16px; max-width:440px">
      <label>Invite an email</label>
      <input [(ngModel)]="newEmail" placeholder="teammate@company.com" (ngModelChange)="onEmailChange()" (keyup.enter)="invite()" />

      <label>Database name (assigned now, not chosen by them later)</label>
      <input [(ngModel)]="newDbName" placeholder="awf_user_teammate" (ngModelChange)="dbNameEdited = true" />
      <p class="hint">Auto-suggested from their email — edit if you want, must be unique.</p>

      <button class="primary" style="margin-top:10px; width:100%" (click)="invite()">Invite</button>
      @if (error()) { <p class="error">{{ error() }}</p> }
    </div>

    <table style="margin-top:20px">
      <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Database</th><th>Last login</th><th></th></tr></thead>
      <tbody>
        @for (u of users(); track u._id) {
          <tr>
            <td>{{ u.email }}</td>
            <td><span class="badge">{{ u.role }}</span></td>
            <td><span class="badge" [class.state-COMPLETED]="u.active" [class.state-FAILED]="!u.active">{{ u.active ? "active" : "deactivated" }}</span></td>
            <td class="mono">{{ u.dbName || "(pending)" }}</td>
            <td class="mono">{{ u.lastLoginAt ? (u.lastLoginAt | date: "short") : "never" }}</td>
            <td>
              @if (u.role !== 'admin') {
                <button (click)="toggle(u)">{{ u.active ? "Deactivate" : "Reactivate" }}</button>
              }
            </td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: [
    `
    .error { color: var(--danger); font-size: 13px; margin-top: 8px; }
    .hint { font-size: 11.5px; margin: 4px 0 0; }
    `
  ]
})
export class AdminComponent implements OnInit {
  users = signal<AdminUser[]>([]);
  newEmail = "";
  newDbName = "";
  dbNameEdited = false;
  error = signal<string | null>(null);

  constructor(private api: ApiService) {}

  async ngOnInit() {
    await this.reload();
  }

  async reload() {
    this.users.set(await this.api.get<AdminUser[]>("/admin/users"));
  }

  // Keeps the suggested db name in sync with the email unless the admin has
  // manually edited it themselves.
  onEmailChange() {
    if (this.dbNameEdited) return;
    const slug = this.newEmail.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
    this.newDbName = slug ? `awf_user_${slug}` : "";
  }

  async invite() {
    if (!this.newEmail) return;
    this.error.set(null);
    try {
      await this.api.post("/admin/users", { email: this.newEmail, dbName: this.newDbName });
      this.newEmail = "";
      this.newDbName = "";
      this.dbNameEdited = false;
      await this.reload();
    } catch (e: any) {
      this.error.set(e.error?.error || "Could not invite that email.");
    }
  }

  async toggle(u: AdminUser) {
    await this.api.put(`/admin/users/${u._id}`, { active: !u.active });
    await this.reload();
  }
}