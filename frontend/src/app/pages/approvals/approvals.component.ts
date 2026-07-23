import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface PendingTask {
  _id: string;
  title: string;
  type: string;
  agentId: { name: string; role: string };
  output?: { text?: string };
  externalAction: { action: string; parameters: any };
  createdAt: string;
}

@Component({
  selector: "app-approvals",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <h1>Approvals</h1>
    <p>Nothing external goes out until a human signs off here.</p>

    @if (!pending().length) {
      <div class="card empty">Queue is clear — nothing waiting on you right now.</div>
    }

    @for (t of pending(); track t._id) {
      <div class="card approval-card">
        <div class="row">
          <div>
            <strong>{{ t.title }}</strong>
            <span class="mono muted">{{ t.agentId?.name }} · {{ t.agentId?.role }} · action: {{ t.externalAction?.action }}</span>
          </div>
          <span class="badge state-WAITING_APPROVAL">waiting approval</span>
        </div>

        @if (editingId() === t._id) {
          <textarea [(ngModel)]="draft" rows="5"></textarea>
        } @else {
          <pre class="content">{{ t.output?.text }}</pre>
        }

        <div class="actions">
          @if (editingId() === t._id) {
            <button (click)="editingId.set(null)">Cancel edit</button>
            <button class="approve" (click)="decide(t, 'edit')">Save edit & approve</button>
          } @else {
            <button (click)="startEdit(t)">Edit</button>
            <button class="reject" (click)="decide(t, 'reject')">Reject</button>
            <button class="approve" (click)="decide(t, 'approve')">Approve & send</button>
          }
        </div>
      </div>
    }
  `,
  styles: [
    `
    .empty { color: var(--text-muted); margin-top: 16px; }
    .approval-card { margin-top: 14px; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; }
    .muted { color: var(--text-muted); display: block; margin-top: 2px; }
    .content { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 10px; white-space: pre-wrap; font-size: 13px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
    `
  ]
})
export class ApprovalsComponent implements OnInit {
  pending = signal<PendingTask[] | any[] >([]);
  editingId = signal<string | null>(null);
  draft = "";

  constructor(private api: ApiService) {}

  async ngOnInit() {
    await this.reload();
  }

  async reload() {
    this.pending.set(await this.api.get<PendingTask[]>("/approvals"));
  }

  startEdit(t: PendingTask) {
    this.editingId.set(t._id);
    this.draft = t.output?.text || "";
  }

  async decide(t: PendingTask, decision: "approve" | "edit" | "reject") {
    try {
      await this.api.post(`/approvals/${t._id}/decision`, {
        decision,
        editedContent: decision === "edit" ? this.draft : undefined,
        reviewer: "dashboard-user"
      });
      this.editingId.set(null);
      await this.reload();
    } catch (e: any) {
      alert(e.error?.error || "Could not record decision");
    }
  }
}
