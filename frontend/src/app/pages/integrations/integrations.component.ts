import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface Field {
  name: string;
  label: string;
  secret: boolean;
  placeholder?: string;
}
interface IntegrationRow {
  key: string;
  label: string;
  usedFor: string;
  implemented: boolean;
  fields: Field[];
  enabled: boolean;
  configured: boolean;
  credentials: Record<string, string>;
}

@Component({
  selector: "app-integrations",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <h1>Integrations</h1>
    <p>Real API credentials for sending email, scoped to your own account — no one else on this deployment can see or use these.</p>

    <div class="grid">
      @for (row of rows(); track row.key) {
        <div class="card int-card">
          <div class="head">
            <div>
              <strong>{{ row.label }}</strong>
              <div class="mono muted">{{ row.usedFor }}</div>
            </div>
            <div class="badges">
              @if (row.configured && row.enabled) {
                <span class="badge state-COMPLETED">connected</span>
              } @else {
                <span class="badge state-FAILED">not configured</span>
              }
              @if (!row.implemented) {
                <span class="badge state-WAITING_APPROVAL">not implemented yet</span>
              }
            </div>
          </div>

          @if (!row.implemented) {
            <p class="notice">You can save credentials here, but this platform doesn't have a real API call wired up yet — tasks using it will fail with a clear "not implemented" message rather than silently succeeding.</p>
          }

          @for (f of row.fields; track f.name) {
            <label>{{ f.label }}</label>
            <input type="text" [(ngModel)]="row.credentials[f.name]" [placeholder]="f.placeholder || ''" />
          }

          <label class="check">
            <input type="checkbox" [(ngModel)]="row.enabled" style="width:auto" />
            Enabled
          </label>

          <div class="actions">
            @if (row.configured) {
              <button (click)="test(row)">Test connection</button>
              <button class="reject" (click)="disconnect(row)">Disconnect</button>
            }
            <button class="primary" (click)="save(row)">Save</button>
          </div>
          @if (testResult[row.key]) {
            <p class="notice" [class.ok]="testResult[row.key]!.ok">{{ testResult[row.key]!.message }}</p>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; margin-top: 16px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 10px; }
    .muted { color: var(--text-muted); }
    .badges { display: flex; flex-direction: column; gap: 4px; align-items: flex-end; }
    .notice { font-size: 12px; background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 8px; margin-bottom: 10px; }
    .notice.ok { border-color: var(--success); color: var(--success); }
    .check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text); margin-top: 12px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
    `
  ]
})
export class IntegrationsComponent implements OnInit {
  rows = signal<IntegrationRow[]>([]);
  testResult: Record<string, { ok: boolean; message: string } | undefined> = {};

  constructor(private api: ApiService) {}

  async ngOnInit() {
    await this.reload();
  }

  async reload() {
    this.rows.set(await this.api.get<IntegrationRow[]>("/integrations"));
  }

  async test(row: IntegrationRow) {
    this.testResult[row.key] = { ok: false, message: "Testing…" };
    try {
      const result = await this.api.get<{ ok: boolean; message: string }>(`/integrations/${row.key}/test`);
      this.testResult[row.key] = result;
    } catch (e: any) {
      this.testResult[row.key] = { ok: false, message: e.error?.error || "Test failed unexpectedly." };
    }
  }

  async save(row: IntegrationRow) {
    await this.api.put(`/integrations/${row.key}`, { credentials: row.credentials, enabled: row.enabled });
    await this.reload();
  }

  async disconnect(row: IntegrationRow) {
    if (!confirm(`Remove stored credentials for ${row.label}? Tasks using it will fail until reconnected.`)) return;
    await this.api.delete(`/integrations/${row.key}`);
    await this.reload();
  }
}
