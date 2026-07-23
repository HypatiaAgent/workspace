import { Component, OnInit, signal, computed } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface Task {
  _id: string;
  title: string;
  type: string;
  status: string;
  agentId: { _id: string; name: string; role: string } | string;
  leadId?: string | null;
  input: any;
  output?: { text?: string };
  promptContext?: { systemPrompt: string; userPrompt: string };
  externalAction: { action: string; parameters: any; result: any };
  cost: number;
  tokensUsed: number;
  history: { status: string; note: string; actor: string; at: string; relatedTaskId?: string | null }[];
  createdAt: string;
}
interface Lead {
  _id: string;
  company: string;
}
interface ChannelEntry {
  key: string;
  label: string;
  tasks: Task[];
}

@Component({
  selector: "app-comms",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <h1>Channels</h1>
    <p>Every pipeline run as a conversation — one channel per lead, plus unlinked one-off tasks.</p>

    <div class="layout">
      <aside class="channel-list">
        @for (c of channels(); track c.key) {
          <button class="channel-btn" [class.active]="selectedKey() === c.key" (click)="selectedKey.set(c.key)">
            <div class="ch-name">{{ c.label }}</div>
            <div class="mono ch-count">{{ c.tasks.length }} message{{ c.tasks.length === 1 ? '' : 's' }}</div>
          </button>
        }
        @if (!channels().length) {
          <p class="empty">No activity yet.</p>
        }
      </aside>

      <section class="transcript">
        @if (selectedChannel(); as ch) {
          <div class="agent-filter">
            <button [class.active]="agentFilter() === null" (click)="agentFilter.set(null)">All agents</button>
            @for (a of channelAgents(); track a) {
              <button [class.active]="agentFilter() === a" (click)="agentFilter.set(a)">{{ a }}</button>
            }
          </div>

          <div class="bubbles">
            @for (t of filteredTasks(); track t._id) {
              <div class="bubble">
                <div class="bubble-head" (click)="toggle(t._id)">
                  <strong>{{ agentName(t) }}</strong>
                  <span class="mono time">{{ t.createdAt | date: "MMM d, h:mm a" }}</span>
                  <span class="badge state-{{ t.status }}">{{ t.status }}</span>
                </div>
                <p class="bubble-title mono">{{ t.title }} ({{ t.type }})</p>
                <div class="bubble-body">
                  {{ t.output?.text || "(no output yet)" }}
                  @if (t.output?.text) {
                    <button class="copy-btn" (click)="copyOutput(t)">{{ copiedId === t._id ? "Copied!" : "Copy" }}</button>
                  }
                </div>

                @if (expanded() === t._id) {
                  <div class="detail">
                    <h4>System prompt / context given to the agent</h4>
                    <pre>{{ t.promptContext?.systemPrompt || "(not captured for this task)" }}</pre>
                    @if (t.externalAction?.action) {
                      <h4>External action</h4>
                      <pre>action: {{ t.externalAction.action }}
parameters: {{ jsonify(t.externalAction.parameters) }}
result: {{ jsonify(t.externalAction.result) }}</pre>
                    }
                    <h4>Timeline</h4>
                    @for (h of t.history; track h.at) {
                      <div class="hist-row mono">
                        {{ h.at | date: "short" }} — <span class="badge state-{{ h.status }}">{{ h.status }}</span> {{ h.note }} <span class="muted">({{ h.actor }})</span>
                        @if (h.relatedTaskId) {
                          <button class="hist-view-btn" (click)="jumpToTask(h.relatedTaskId)">View →</button>
                        }
                      </div>
                    }
                    <div class="mono cost">{{ t.tokensUsed }} tokens · \${{ t.cost | number: "1.4-4" }}</div>
                  </div>
                }
              </div>
            }
          </div>
        } @else {
          <p class="empty">Select a channel to see its conversation.</p>
        }
      </section>
    </div>
  `,
  styles: [
    `
    .layout { display: flex; gap: 16px; margin-top: 16px; align-items: flex-start; }
    .channel-list { width: 220px; flex-shrink: 0; display: flex; flex-direction: column; gap: 6px; }
    .channel-btn { text-align: left; display: flex; flex-direction: column; gap: 2px; }
    .channel-btn.active { border-color: var(--accent-2); background: var(--surface-2); }
    .ch-name { font-size: 13px; }
    .ch-count { color: var(--text-muted); }
    .transcript { flex: 1; min-width: 0; }
    .agent-filter { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
    .agent-filter button { font-size: 11.5px; padding: 5px 10px; }
    .agent-filter button.active { background: var(--accent-2); border-color: var(--accent-2); color: #0b0e14; font-weight: 600; }
    .bubbles { display: flex; flex-direction: column; gap: 12px; }
    .bubble { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; }
    .bubble-head { display: flex; align-items: center; gap: 10px; cursor: pointer; }
    .bubble-head .time { color: var(--text-muted); flex: 1; }
    .bubble-title { color: var(--text-muted); margin: 4px 0 6px; }
    .bubble-body { position: relative; background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 10px; white-space: pre-wrap; font-size: 13px; }
    .copy-btn { position: absolute; top: 6px; right: 6px; font-size: 10px; padding: 3px 7px; }
    .detail { margin-top: 12px; border-top: 1px solid var(--border); padding-top: 10px; display: flex; flex-direction: column; gap: 10px; }
    .detail h4 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); margin: 0 0 4px; font-weight: 500; }
    .detail pre { background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 10px; white-space: pre-wrap; font-size: 12px; max-height: 220px; overflow-y: auto; margin: 0; }
    .hist-row { padding: 3px 0; font-size: 11.5px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .hist-view-btn { font-size: 10px; padding: 3px 8px; flex-shrink: 0; }
    .muted { color: var(--text-muted); }
    .cost { text-align: right; }
    .empty { color: var(--text-muted); }
    `
  ]
})
export class CommsComponent implements OnInit {
  tasks = signal<Task[]>([]);
  leads = signal<Lead[]>([]);
  selectedKey = signal<string | null>(null);
  agentFilter = signal<string | null>(null);
  expanded = signal<string | null>(null);
  copiedId: string | null = null;

  channels = computed<ChannelEntry[]>(() => {
    const leadMap = new Map(this.leads().map((l) => [l._id, l.company]));
    const groups = new Map<string, Task[]>();
    for (const t of this.tasks()) {
      const key = t.leadId || "unlinked";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(t);
    }
    const entries: ChannelEntry[] = [];
    for (const [key, tasks] of groups) {
      tasks.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      entries.push({ key, label: key === "unlinked" ? "Unlinked tasks" : leadMap.get(key) || "Unknown lead", tasks });
    }
    return entries.sort((a, b) => {
      const aLast = a.tasks[a.tasks.length - 1]?.createdAt || "";
      const bLast = b.tasks[b.tasks.length - 1]?.createdAt || "";
      return bLast.localeCompare(aLast);
    });
  });

  selectedChannel = computed(() => this.channels().find((c) => c.key === this.selectedKey()) || this.channels()[0] || null);

  channelAgents = computed(() => {
    const ch = this.selectedChannel();
    if (!ch) return [];
    return [...new Set(ch.tasks.map((t) => this.agentName(t)))];
  });

  filteredTasks:any = computed(() => {
    const ch = this.selectedChannel();
    if (!ch) return [];
    const filter = this.agentFilter();
    return filter ? ch.tasks.filter((t) => this.agentName(t) === filter) : ch.tasks;
  });

  constructor(private api: ApiService) {}

  async ngOnInit() {
    this.leads.set(await this.api.get<Lead[]>("/leads"));
    this.tasks.set(await this.api.get<Task[]>("/tasks"));
    const first = this.channels()[0];
    if (first) this.selectedKey.set(first.key);
  }

  toggle(id: string) {
    this.expanded.set(this.expanded() === id ? null : id);
  }

  async jumpToTask(id: string) {
    const t = await this.api.get<Task>(`/tasks/${id}`);
    if (!this.tasks().some((x) => x._id === t._id)) {
      this.tasks.set([...this.tasks(), t]);
    }
    this.selectedKey.set(t.leadId || "unlinked");
    this.expanded.set(t._id);
  }

  agentName(t: Task) {
    return typeof t.agentId === "string" ? t.agentId : t.agentId?.name || "—";
  }

  async copyOutput(t: Task) {
    if (!t.output?.text) return;
    await navigator.clipboard.writeText(t.output.text);
    this.copiedId = t._id;
    setTimeout(() => (this.copiedId = null), 1500);
  }

  jsonify(v: any) {
    if (v === null || v === undefined) return "—";
    return typeof v === "string" ? v : JSON.stringify(v, null, 2);
  }
}