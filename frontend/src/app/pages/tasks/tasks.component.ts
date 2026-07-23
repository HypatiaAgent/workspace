import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface Task {
  _id: string;
  title: string;
  type: string;
  status: string;
  agentId: { _id: string; name: string; role: string; pipelineNextAgentId?: string | null } | string;
  leadId?: string | null;
  output?: { text?: string };
  scheduledFor?: string | null;
  cost: number;
  tokensUsed: number;
  history: { status: string; note: string; actor: string; at: string; relatedTaskId?: string | null }[];
  createdAt: string;
}

const PIPELINE = ["CREATED", "ASSIGNED", "PROCESSING", "WAITING_APPROVAL", "APPROVED", "EXECUTING", "COMPLETED"];
const KANBAN_COLUMNS = ["CREATED", "ASSIGNED", "PROCESSING", "WAITING_APPROVAL", "APPROVED", "EXECUTING", "WAITING_RESPONSE", "COMPLETED", "FAILED", "REJECTED"];

@Component({
  selector: "app-tasks",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="header-row">
      <div>
        <h1>Tasks</h1>
        <p>Everything moving through the pipeline: created → assigned → processing → approval → execution.</p>
      </div>
      <div class="header-actions">
        <button (click)="clearFinished()">Clear</button>
        <button class="primary" (click)="openNewTask()">+ New task</button>
      </div>
    </div>

    <div class="filters">
      <select [(ngModel)]="statusFilter" (ngModelChange)="reload()">
        <option value="">All statuses</option>
        @for (s of allStatuses; track s) {
          <option [value]="s">{{ s }}</option>
        }
      </select>
      <span class="divide"></span>
      <div class="view-toggle">
        <button [class.active]="view() === 'table'" (click)="view.set('table')">Table</button>
        <button [class.active]="view() === 'kanban'" (click)="view.set('kanban')">Kanban</button>
      </div>
    </div>

    @if (view() === 'table') {
      <div class="card" style="margin-top:12px">
        <table>
          <thead>
            <tr><th>Task</th><th>Agent</th><th>Status</th><th>Cost</th><th>Created</th><th></th></tr>
          </thead>
          <tbody>
            @for (t of tasks(); track t._id) {
              <tr (click)="selectTask(t)" style="cursor:pointer">
                <td>{{ t.title }} <span class="mono">({{ t.type }})</span></td>
                <td>{{ agentName(t) }}</td>
                <td><span class="badge state-{{ t.status }}">{{ t.status }}</span></td>
                <td class="mono">\${{ t.cost | number: "1.4-4" }}</td>
                <td class="mono">{{ t.createdAt | date: "short" }}</td>
                <td><button class="reject" (click)="remove(t, $event)">Delete</button></td>
              </tr>
            }
            @if (!tasks().length) {
              <tr><td colspan="6">No tasks match this filter.</td></tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="kanban">
        @for (col of kanbanColumns; track col) {
          <div class="kcol">
            <div class="kcol-head">
              <span class="badge state-{{ col }}">{{ col }}</span>
              <span class="mono count">{{ byStatus(col).length }}</span>
            </div>
            <div class="kcol-body">
              @for (t of byStatus(col); track t._id) {
                <div class="kcard" (click)="selectTask(t)">
                  <div class="kcard-title">{{ t.title }}</div>
                  <div class="mono kcard-meta">{{ agentName(t) }} · {{ t.type }}</div>
                  <button class="kcard-delete" (click)="remove(t, $event)">✕</button>
                </div>
              }
              @if (!byStatus(col).length) {
                <div class="kcol-empty mono">—</div>
              }
            </div>
          </div>
        }
      </div>
    }

    @if (selected(); as t) {
      <div class="overlay" (click)="selected.set(null)">
        <div class="card modal" (click)="$event.stopPropagation()">
          <h2>{{ t.title }}</h2>
          @if (t.scheduledFor) {
            <p class="mono scheduled">Scheduled to publish: {{ t.scheduledFor | date: "medium" }}</p>
          }
          <div class="pipeline">
            @for (s of pipeline; track s) {
              <div class="step" [class.done]="stepDone(t, s)" [class.current]="t.status === s">
                <div class="dot"></div><span class="mono">{{ s }}</span>
              </div>
            }
          </div>
          <div class="output-header">
            <label>Output</label>
            @if (t.output?.text) {
              <div class="output-actions">
                <button (click)="copyOutput(t)">{{ copiedId === t._id ? "Copied!" : "Copy" }}</button>
                <button (click)="assignFrom(t)">Assign to another agent →</button>
              </div>
            }
          </div>
          <pre class="output">{{ t.output?.text || "(no output yet)" }}</pre>

          @if (chain().length > 1) {
            <label>Pipeline steps for this lead</label>
            <div class="chain-list">
              @for (c of chain(); track c._id) {
                <button class="chain-item" [class.active]="c._id === t._id" (click)="selectTask(c)">
                  <span>{{ agentName(c) }}</span>
                  <span class="badge state-{{ c.status }}">{{ c.status }}</span>
                </button>
              }
            </div>
          }

          @if (t.status === 'WAITING_RESPONSE') {
            <div class="resolve-box">
              <label>This task sent something external and is waiting on a reply. Log what happened to close it out (or leave it — it auto-completes after 24h either way).</label>
              <textarea [(ngModel)]="resolveNote" rows="2" placeholder="e.g. Lead replied and confirmed interest"></textarea>
              <div class="actions">
                <button class="reject" (click)="resolve(t, 'failed')">Mark failed</button>
                <button class="approve" (click)="resolve(t, 'completed')">Mark completed</button>
              </div>
            </div>
          }

          <label>History</label>
          @for (h of t.history; track h.at) {
            <div class="hist-row mono">
              {{ h.at | date: "short" }} — <span class="badge state-{{ h.status }}">{{ h.status }}</span> {{ h.note }} ({{ h.actor }})
              @if (h.relatedTaskId) {
                <button class="hist-view-btn" (click)="viewRelatedTask(h.relatedTaskId)">View →</button>
              }
            </div>
          }
          <div class="actions">
            @if (t.status === 'FAILED' || t.status === 'COMPLETED' || t.status === 'REJECTED') {
              <button (click)="retry(t)" [disabled]="retrying()">{{ retrying() ? "Retrying…" : "Retry this step" }}</button>
            }
            <button class="reject" (click)="remove(t)">Delete</button>
            <button (click)="selected.set(null)">Close</button>
          </div>
        </div>
      </div>
    }

    @if (showNew()) {
      <div class="overlay" (click)="showNew.set(false)">
        <div class="card modal" (click)="$event.stopPropagation()">
          <h2>New task</h2>
          <label>Title</label>
          <input [(ngModel)]="newTask.title" placeholder="Outreach to Acme Corp" />
          <label>Type</label>
          <input [(ngModel)]="newTask.type" placeholder="outreach" />
          <label>Agent</label>
          @if (restrictAgentId(); as fixedId) {
            <select [(ngModel)]="newTask.agentId" disabled>
              <option [value]="fixedId">{{ restrictAgentName() }}</option>
            </select>
            <p class="hint">This step's flow is fixed to one next agent (set on the Agents tab) — locked here to keep the pipeline consistent. Change it on the Agents tab if you want a different next step.</p>
          } @else {
            <select [(ngModel)]="newTask.agentId">
              <option value="">Select an agent</option>
              @for (a of agents(); track a._id) {
                <option [value]="a._id">{{ a.name }} ({{ a.role }})</option>
              }
            </select>
          }
          <label>Lead (optional — links this task to a lead and enables pipeline auto-chaining)</label>
          <select [(ngModel)]="newTask.leadId">
            <option value="">— none —</option>
            @for (l of leads(); track l._id) {
              <option [value]="l._id">{{ l.company }} ({{ l.status }})</option>
            }
          </select>
          <label>Input (what the agent should act on)</label>
          <textarea [(ngModel)]="newTask.inputText" rows="4" placeholder="Draft a follow-up email to Acme Corp about the automation package."></textarea>

          <div class="actions">
            <button (click)="showNew.set(false)">Cancel</button>
            <button class="primary" [disabled]="creating()" (click)="create()">{{ creating() ? "Running agent…" : "Create & run" }}</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
    .header-row { display: flex; justify-content: space-between; align-items: flex-start; }
    .header-actions { display: flex; gap: 8px; }
    .filters { width: 100%;
      display: flex;  align-items: center; justify-content: flex-end;
      margin: 14px 0 12px 0; 
      select {  border-radius: var(--radius-sm); border: 1px solid var(--border); 
        background: var(--surface); max-width: 200px;
      }
      .divide { width: 1px; height: 20px; background: var(--border); margin: 0 12px; }
    }
    .view-toggle { display: flex; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
    .view-toggle button { border: none; border-radius: 0; background: var(--surface); }
    .view-toggle button.active { background: var(--accent-2); color: #0b0e14; font-weight: 600; }
    .kanban { display: flex; gap: 12px; overflow-x: auto; padding-bottom: 8px; }
    .kcol { min-width: 220px; flex: 0 0 220px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 10px; }
    .kcol-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .count { color: var(--text-muted); }
    .kcol-body { display: flex; flex-direction: column; gap: 8px; min-height: 40px; }
    .kcol-empty { color: var(--text-muted); text-align: center; padding: 10px 0; }
    .kcard { position: relative; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 8px 24px 8px 8px; cursor: pointer; font-size: 12.5px; }
    .kcard:hover { border-color: var(--accent-2); }
    .kcard-title { font-weight: 500; }
    .kcard-meta { margin-top: 4px; color: var(--text-muted); }
    .kcard-delete { position: absolute; top: 6px; right: 6px; padding: 2px 5px; font-size: 10px; line-height: 1; border: none; background: transparent; color: var(--text-muted); }
    .kcard-delete:hover { color: var(--danger); border-color: transparent; }
    .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 10; }
    .modal { width: 560px; max-height: 88vh; overflow-y: auto; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
    .scheduled { color: var(--accent); margin: 4px 0 0; }
    .pipeline { display: flex; gap: 4px; margin: 14px 0; flex-wrap: wrap; }
    .step { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: var(--radius-sm); opacity: 0.4; }
    .step.done { opacity: 1; }
    .step.current { opacity: 1; background: var(--surface-2); }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--text-muted); }
    .step.done .dot { background: var(--success); }
    .step.current .dot { background: var(--accent); }
    .output { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 10px; white-space: pre-wrap; font-size: 12.5px; max-height: 200px; overflow-y: auto; }
    .output-header { display: flex; justify-content: space-between; align-items: center; }
    .output-actions { display: flex; gap: 6px; }
    .output-actions button { font-size: 11px; padding: 4px 8px; }
    .resolve-box { margin: 14px 0; padding: 10px; border: 1px solid var(--accent); border-radius: var(--radius-sm); background: var(--surface-2); }
    .resolve-box .actions { margin-top: 8px; }
    .hist-row { padding: 4px 0; border-bottom: 1px solid var(--border); font-size: 11.5px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .hist-view-btn { font-size: 10px; padding: 3px 8px; flex-shrink: 0; }
    .chain-list { display: flex; flex-direction: column; gap: 4px; }
    .chain-item { display: flex; justify-content: space-between; align-items: center; text-align: left; width: 100%; }
    .chain-item.active { border-color: var(--accent-2); background: var(--surface-2); }
    .hint { font-size: 11.5px; margin: 4px 0 10px; }
    `
  ]
})
export class TasksComponent implements OnInit {
  tasks = signal<Task[]>([]);
  agents = signal<any[]>([]);
  leads = signal<any[]>([]);
  selected = signal<Task | null>(null);
  chain = signal<Task[]>([]);
  retrying = signal(false);
  showNew = signal(false);
  creating = signal(false);
  resolveNote = "";
  copiedId: string | null = null;
  statusFilter = "";
  view = signal<"table" | "kanban">("table");
  pipeline = PIPELINE;
  kanbanColumns = KANBAN_COLUMNS;
  allStatuses = ["CREATED", "ASSIGNED", "PROCESSING", "WAITING_APPROVAL", "APPROVED", "REJECTED", "EXECUTING", "COMPLETED", "FAILED", "WAITING_RESPONSE"];

  // When set, the New Task modal's agent picker is locked to this one agent
  // instead of showing the full list — used when "Assign to another agent"
  // is triggered from a task whose own agent already has a fixed
  // pipelineNextAgentId configured, so the flow can't be redirected ad hoc.
  restrictAgentId = signal<string | null>(null);
  restrictAgentName = signal<string>("");

  newTask = { title: "", type: "", agentId: "", leadId: "", inputText: "" };

  constructor(private api: ApiService) {}

  async ngOnInit() {
    await this.reload();
    this.agents.set(await this.api.get("/agents"));
    this.leads.set(await this.api.get("/leads"));
  }

  async reload() {
    this.tasks.set(await this.api.get<Task[]>("/tasks", this.statusFilter ? { status: this.statusFilter } : undefined));
  }

  agentName(t: Task) {
    return typeof t.agentId === "string" ? t.agentId : t.agentId?.name || "—";
  }

  stepDone(t: Task, step: string) {
    const order = ["CREATED", "ASSIGNED", "PROCESSING", "WAITING_APPROVAL", "APPROVED", "EXECUTING", "COMPLETED"];
    return order.indexOf(step) < order.indexOf(t.status);
  }

  byStatus(status: string) {
    return this.tasks().filter((t) => t.status === status);
  }

  async copyOutput(t: Task) {
    if (!t.output?.text) return;
    await navigator.clipboard.writeText(t.output.text);
    this.copiedId = t._id;
    setTimeout(() => (this.copiedId = null), 1500);
  }

  openNewTask() {
    this.restrictAgentId.set(null);
    this.restrictAgentName.set("");
    this.newTask = { title: "", type: "", agentId: "", leadId: "", inputText: "" };
    this.showNew.set(true);
  }

  assignFrom(t: Task) {
    const sourceAgent = typeof t.agentId === "string" ? null : t.agentId;
    const fixedNextId = sourceAgent?.pipelineNextAgentId || null;
    const fixedNextAgent = fixedNextId ? this.agents().find((a) => a._id === fixedNextId) : null;

    if (fixedNextId && fixedNextAgent) {
      this.restrictAgentId.set(fixedNextId);
      this.restrictAgentName.set(`${fixedNextAgent.name} (${fixedNextAgent.role})`);
    } else {
      this.restrictAgentId.set(null);
      this.restrictAgentName.set("");
    }

    this.newTask = {
      title: `Follow-up on: ${t.title}`,
      type: "",
      agentId: fixedNextId || "",
      leadId: t.leadId || "",
      inputText: t.output?.text || ""
    };
    this.selected.set(null);
    this.showNew.set(true);
  }

  async selectTask(t: Task) {
    this.selected.set(t);
    this.chain.set(t.leadId ? await this.api.get<Task[]>(`/tasks/${t._id}/chain`) : [t]);
  }

  async viewRelatedTask(id: string) {
    const t = await this.api.get<Task>(`/tasks/${id}`);
    await this.selectTask(t);
  }

  async retry(t: Task) {
    this.retrying.set(true);
    try {
      const fresh = await this.api.post<Task>(`/tasks/${t._id}/retry`);
      await this.reload();
      await this.selectTask(fresh);
    } catch (e: any) {
      alert(e.error?.error || "Retry failed");
    } finally {
      this.retrying.set(false);
    }
  }

  async remove(t: Task, event?: Event) {
    event?.stopPropagation();
    if (!confirm(`Delete task "${t.title}"? This can't be undone.`)) return;
    await this.api.delete(`/tasks/${t._id}`);
    this.selected.set(null);
    await this.reload();
  }

  async clearFinished() {
    const statuses = "COMPLETED,FAILED,REJECTED";
    if (!confirm("Delete all completed, failed, and rejected tasks? This can't be undone.")) return;
    const res: any = await this.api.delete(`/tasks?statuses=${statuses}`);
    await this.reload();
    alert(`Deleted ${res?.deleted ?? 0} task(s).`);
  }

  async resolve(t: Task, outcome: "completed" | "failed") {
    try {
      await this.api.post(`/tasks/${t._id}/resolve`, { outcome, note: this.resolveNote });
      this.resolveNote = "";
      this.selected.set(null);
      await this.reload();
    } catch (e: any) {
      alert(e.error?.error || "Could not resolve task");
    }
  }

  async create() {
    if (!this.newTask.title || !this.newTask.agentId) return;
    this.creating.set(true);
    try {
      await this.api.post("/tasks", {
        title: this.newTask.title,
        type: this.newTask.type || "general",
        agentId: this.newTask.agentId,
        leadId: this.newTask.leadId || null,
        input: { text: this.newTask.inputText }
      });
      this.showNew.set(false);
      this.newTask = { title: "", type: "", agentId: "", leadId: "", inputText: "" };
      await this.reload();
    } catch (e: any) {
      alert(e.error?.error || "Failed to create task");
    } finally {
      this.creating.set(false);
    }
  }
}