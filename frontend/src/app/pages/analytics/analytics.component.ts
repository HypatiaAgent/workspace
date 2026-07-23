import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { ApiService } from "../../services/api.service";
import { AuthService } from "../../services/auth.service";

interface AgentPerf {
  _id: string;
  name: string;
  role: string;
  active: boolean;
  metrics: {
    tasksCompleted: number;
    tasksFailed: number;
    tasksApproved: number;
    tasksRejected: number;
    totalCostUsd: number;
    totalTokens: number;
  };
}

interface EmployeeUsage {
  email: string;
  role: string;
  active: boolean;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  totalCostUsd: number;
  totalTokens: number;
  activeAgents: number;
  totalLeads: number;
}

@Component({
  selector: "app-analytics",
  standalone: true,
  imports: [CommonModule],
  template: `
    <h1>Analytics</h1>
    <p>Agent performance, approval rates, and cost — use this to decide who gets more work and who needs a prompt fix.</p>

    <table style="margin-top:16px">
      <thead>
        <tr><th>Agent</th><th>Role</th><th>Completed</th><th>Failed</th><th>Approval rate</th><th>Tokens</th><th>Cost</th></tr>
      </thead>
      <tbody>
        @for (a of agents(); track a._id) {
          <tr>
            <td>{{ a.name }} @if(!a.active){ <span class="mono muted">(inactive)</span> }</td>
            <td>{{ a.role }}</td>
            <td class="mono">{{ a.metrics.tasksCompleted }}</td>
            <td class="mono">{{ a.metrics.tasksFailed }}</td>
            <td class="mono">{{ approvalRate(a) }}</td>
            <td class="mono">{{ a.metrics.totalTokens | number }}</td>
            <td class="mono">\${{ a.metrics.totalCostUsd | number: "1.2-2" }}</td>
          </tr>
        }
        @if (!agents().length) {
          <tr><td colspan="7">No agent activity yet.</td></tr>
        }
      </tbody>
    </table>

    @if (auth.isAdmin()) {
      <h1 style="margin-top:32px">Employee usage</h1>
      <p>Totals per invited employee, not per agent — how much each person's account is actually using.</p>

      <table style="margin-top:16px">
        <thead>
          <tr><th>Employee</th><th>Status</th><th>Agents</th><th>Leads</th><th>Tasks (done / failed)</th><th>Tokens</th><th>Cost</th></tr>
        </thead>
        <tbody>
          @for (u of employeeUsage(); track u.email) {
            <tr>
              <td>{{ u.email }} <span class="mono muted">({{ u.role }})</span></td>
              <td><span class="badge" [class.state-COMPLETED]="u.active" [class.state-FAILED]="!u.active">{{ u.active ? "active" : "deactivated" }}</span></td>
              <td class="mono">{{ u.activeAgents }}</td>
              <td class="mono">{{ u.totalLeads }}</td>
              <td class="mono">{{ u.completedTasks }} / {{ u.failedTasks }}</td>
              <td class="mono">{{ u.totalTokens | number }}</td>
              <td class="mono">\${{ u.totalCostUsd | number: "1.2-2" }}</td>
            </tr>
          }
          @if (!employeeUsage().length) {
            <tr><td colspan="7">No employees invited yet.</td></tr>
          }
        </tbody>
      </table>
    }
  `,
  styles: [`.muted { color: var(--text-muted); }`]
})
export class AnalyticsComponent implements OnInit {
  agents = signal<AgentPerf[]>([]);
  employeeUsage = signal<EmployeeUsage[]>([]);

  constructor(private api: ApiService, public auth: AuthService) {}

  async ngOnInit() {
    this.agents.set(await this.api.get<AgentPerf[]>("/analytics/agent-performance"));
    if (this.auth.isAdmin()) {
      this.employeeUsage.set(await this.api.get<EmployeeUsage[]>("/admin/usage"));
    }
  }

  approvalRate(a: AgentPerf) {
    const total = a.metrics.tasksApproved + a.metrics.tasksRejected;
    if (!total) return "—";
    return `${Math.round((a.metrics.tasksApproved / total) * 100)}%`;
  }
}