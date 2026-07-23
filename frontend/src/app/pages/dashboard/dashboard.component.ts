import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { ApiService } from "../../services/api.service";

interface Summary {
  tasksByStatus: Record<string, number>;
  leadsByStatus: Record<string, number>;
  totalRevenue: number;
  totalCost: number;
  activeAgents: number;
  accountUsage: { name: string; usageToday: number; dailyLimit: number; totalCostUsd: number }[];
}

@Component({
  selector: "app-dashboard",
  standalone: true,
  imports: [CommonModule],
  template: `
    <h1>Dashboard</h1>
    <p>Live snapshot of the workforce — revenue, task flow, and spend.</p>

    @if (summary(); as s) {
      <div class="grid stats">
        <div class="card stat">
          <div class="mono label">Revenue</div>
          <div class="value">\${{ s.totalRevenue | number: "1.0-0" }}</div>
        </div>
        <div class="card stat">
          <div class="mono label">Model spend</div>
          <div class="value">\${{ s.totalCost | number: "1.2-2" }}</div>
        </div>
        <div class="card stat">
          <div class="mono label">Active agents</div>
          <div class="value">{{ s.activeAgents }}</div>
        </div>
        <div class="card stat">
          <div class="mono label">Awaiting approval</div>
          <div class="value accent">{{ s.tasksByStatus["WAITING_APPROVAL"] || 0 }}</div>
        </div>
      </div>

      <div class="grid cols2">
        <div class="card">
          <h3>Tasks by status</h3>
          @for (row of statusRows(s.tasksByStatus); track row.key) {
            <div class="bar-row">
              <span class="badge state-{{ row.key }}">{{ row.key }}</span>
              <span class="mono">{{ row.value }}</span>
            </div>
          }
          @if (!statusRows(s.tasksByStatus).length) {
            <p>No tasks yet — create your first agent, then a task.</p>
          }
        </div>

        <div class="card">
          <h3>Leads by stage</h3>
          @for (row of statusRows(s.leadsByStatus); track row.key) {
            <div class="bar-row">
              <span class="mono">{{ row.key }}</span>
              <span class="mono">{{ row.value }}</span>
            </div>
          }
          @if (!statusRows(s.leadsByStatus).length) {
            <p>No leads yet.</p>
          }
        </div>
      </div>

      <div class="card" style="margin-top:16px">
        <h3>OpenRouter account usage today</h3>
        @for (acc of s.accountUsage; track acc.name) {
          <div class="bar-row">
            <span>{{ acc.name }}</span>
            <span class="mono">{{ acc.usageToday }} / {{ acc.dailyLimit }} req · \${{ acc.totalCostUsd | number: "1.2-2" }} lifetime</span>
          </div>
        }
        @if (!s.accountUsage.length) {
          <p>No OpenRouter accounts configured yet — add one on the Models page.</p>
        }
      </div>
    }
  `,
  styles: [
    `
    .grid { display: grid; gap: 14px; margin-top: 16px; }
    .stats { grid-template-columns: repeat(4, 1fr); }
    .cols2 { grid-template-columns: 1fr 1fr; }
    .stat .label { margin-bottom: 6px; }
    .stat .value { font-size: 26px; font-weight: 600; }
    .stat .value.accent { color: var(--accent); }
    .bar-row { display: flex; justify-content: space-between; align-items: center; padding: 7px 0; border-bottom: 1px solid var(--border); font-size: 13px; }
    .bar-row:last-child { border-bottom: none; }
    `
  ]
})
export class DashboardComponent implements OnInit {
  summary = signal<Summary | null>(null);

  constructor(private api: ApiService) {}

  async ngOnInit() {
    this.summary.set(await this.api.get<Summary>("/analytics/summary"));
  }

  statusRows(obj: Record<string, number>) {
    return Object.entries(obj || {}).map(([key, value]) => ({ key, value }));
  }
}
