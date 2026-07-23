import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface Account {
  _id?: string;
  name: string;
  apiKey?: string;
  dailyLimit: number;
  usageToday: number;
  totalRequests: number;
  totalCostUsd: number;
  active: boolean;
}

const BLANK: Account = { name: "", apiKey: "", dailyLimit: 200, usageToday: 0, totalRequests: 0, totalCostUsd: 0, active: true };

@Component({
  selector: "app-models",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="header-row">
      <div>
        <h1>Models</h1>
        <p>OpenRouter accounts, quota, and usage. Add multiple keys to spread load and avoid rate limits.</p>
      </div>
      <button class="primary" (click)="openNew()">+ Add account</button>
    </div>

    <table style="margin-top:16px">
      <thead><tr><th>Account</th><th>Key</th><th>Usage today</th><th>Lifetime cost</th><th>Status</th></tr></thead>
      <tbody>
        @for (a of accounts(); track a._id) {
          <tr (click)="edit(a)" style="cursor:pointer">
            <td>{{ a.name }}</td>
            <td class="mono">{{ a.apiKey }}</td>
            <td class="mono">{{ a.usageToday }} / {{ a.dailyLimit }}</td>
            <td class="mono">\${{ a.totalCostUsd | number: "1.2-2" }}</td>
            <td><span class="badge" [class.state-COMPLETED]="a.active" [class.state-FAILED]="!a.active">{{ a.active ? "active" : "disabled" }}</span></td>
          </tr>
        }
        @if (!accounts().length) {
          <tr><td colspan="5">No OpenRouter accounts yet. Add one to let agents start working.</td></tr>
        }
      </tbody>
    </table>

    <h3 style="margin-top:26px">Preset models</h3>
    <p>These show up as quick picks on each agent's Model field. Any OpenRouter model id also works.</p>
    <div class="grid">
      @for (p of presets(); track p.modelId) {
        <div class="card preset"><strong>{{ p.label }}</strong><div class="mono">{{ p.modelId }}</div></div>
      }
    </div>

    @if (editing(); as a) {
      <div class="overlay" (click)="close()">
        <div class="card modal" (click)="$event.stopPropagation()">
          <h2>{{ a._id ? "Edit account" : "New OpenRouter account" }}</h2>
          <label>Name</label>
          <input [(ngModel)]="a.name" placeholder="OpenRouter Account A" />
          <label>API key</label>
          <input [(ngModel)]="a.apiKey" placeholder="sk-or-v1-..." type="text" />
          <label>Daily request limit</label>
          <input type="number" [(ngModel)]="a.dailyLimit" />
          <label class="check">
            <input type="checkbox" [(ngModel)]="a.active" style="width:auto" /> Active
          </label>
          <div class="actions">
            @if (a._id) { <button class="reject" (click)="remove(a)">Delete</button> }
            <button (click)="close()">Cancel</button>
            <button class="primary" (click)="save(a)">Save</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
    .header-row { display: flex; justify-content: space-between; align-items: flex-start; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; margin-top: 10px; }
    .preset .mono { margin-top: 6px; }
    .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 10; }
    .modal { width: 420px; }
    .check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text); margin-top: 12px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
    `
  ]
})
export class ModelsComponent implements OnInit {
  accounts = signal<Account[]>([]);
  presets = signal<{ label: string; modelId: string }[]>([]);
  editing = signal<Account | null>(null);

  constructor(private api: ApiService) {}

  async ngOnInit() {
    await this.reload();
    this.presets.set(await this.api.get("/models/presets"));
  }
  async reload() {
    this.accounts.set(await this.api.get<Account[]>("/models/accounts"));
  }
  openNew() {
    this.editing.set({ ...BLANK });
  }
  edit(a: Account) {
    this.editing.set({ ...a });
  }
  close() {
    this.editing.set(null);
  }
  async save(a: Account) {
    if (a._id) await this.api.put(`/models/accounts/${a._id}`, a);
    else await this.api.post("/models/accounts", a);
    this.close();
    await this.reload();
  }
  async remove(a: Account) {
    if (!a._id || !confirm(`Delete "${a.name}"?`)) return;
    await this.api.delete(`/models/accounts/${a._id}`);
    this.close();
    await this.reload();
  }
}
