import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface Agent {
  _id?: string;
  name: string;
  role: string;
  description: string;
  provider: string;
  modelId: string;
  temperature: number;
  accountId?: string | null;
  systemPrompt: string;
  permissions: string[];
  taskTypes: string[];
  requiresApprovalForExternalActions: boolean;
  active: boolean;
  roleConfig?: any;
  pipelineNextAgentId?: string | null;
  pipelineLeadStatus?: string | null;
  metrics?: { tasksCompleted: number; tasksFailed: number; totalCostUsd: number };
}

interface FlowNode {
  id: string;
  name: string;
  role: string;
  active: boolean;
  x: number;
  y: number;
}
interface FlowEdge {
  id: string;
  d: string;
}

const LEAD_STAGES = [
  "SUSPECT", "PROSPECT", "RESEARCHING", "EXPLAINING", "STORE_CREATED",
  "KYC_SUBMITTED", "KYC_APPROVED", "PAYMENT_PENDING", "PAYMENT_APPROVED",
  "GIG_CREATED", "DEAL_ACTIVE", "LOST"
];

const BLANK: Agent = {
  name: "",
  role: "worker",
  description: "",
  provider: "openrouter",
  modelId: "",
  temperature: 0.7,
  accountId: null,
  systemPrompt: "",
  permissions: [],
  taskTypes: [],
  requiresApprovalForExternalActions: true,
  active: true,
  roleConfig: {},
  pipelineNextAgentId: null,
  pipelineLeadStatus: null
};

const NODE_W = 172;
const NODE_H = 58;
const COL_GAP = 96;
const ROW_GAP = 18;
const PAD = 24;

@Component({
  selector: "app-agents",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="header-row">
      <div>
        <h1>Agents</h1>
        <p>Your AI employees — role, model, prompt, and permissions, all editable here.</p>
      </div>
      <div class="header-actions">
        <div class="view-toggle">
          <button [class.active]="view() === 'list'" (click)="view.set('list')">List</button>
          <button [class.active]="view() === 'flow'" (click)="view.set('flow')">Flow</button>
        </div>
        <button class="primary" (click)="openNew()">+ New agent</button>
      </div>
    </div>

    @if (view() === 'list') {
      <div class="grid">
        @for (a of agents(); track a._id) {
          <div class="card agent-card" (click)="edit(a)">
            <div class="row">
              <strong>{{ a.name }}</strong>
              <span class="badge">{{ a.role }}</span>
            </div>
            <p class="mono">{{ a.modelId }} · temp {{ a.temperature }}</p>
            <p class="desc">{{ a.description || "No description." }}</p>
            <div class="metrics mono">
              done {{ a.metrics?.tasksCompleted || 0 }} · failed {{ a.metrics?.tasksFailed || 0 }} ·
              \${{ (a.metrics?.totalCostUsd || 0) | number: "1.2-2" }}
            </div>
            <div class="card-actions">
              <button (click)="duplicate(a, $event)">Duplicate</button>
            </div>
          </div>
        }
        @if (!agents().length) {
          <p>No agents yet. Create your Planner, a Worker, and a QA agent to get started.</p>
        }
      </div>
    } @else {
      <p class="hint" style="margin-bottom:10px">Who feeds into who, based on each agent's "Pipeline chaining" setting. Click a node to edit that agent.</p>
      <div class="flow-wrap card">
        @if (flowNodes().length) {
          <svg [attr.viewBox]="'0 0 ' + flowSize().width + ' ' + flowSize().height" [attr.width]="flowSize().width" [attr.height]="flowSize().height" class="flow-svg">
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--accent-2)"></path>
              </marker>
            </defs>
            @for (e of flowEdges(); track e.id) {
              <path [attr.d]="e.d" class="flow-edge" marker-end="url(#arrow)"></path>
            }
            @for (n of flowNodes(); track n.id) {
              <g class="flow-node" [attr.transform]="'translate(' + n.x + ',' + n.y + ')'" (click)="editById(n.id)">
                <rect [attr.width]="nodeW" [attr.height]="nodeH" rx="12" class="flow-rect" [class.inactive]="!n.active"></rect>
                <text x="12" y="23" class="flow-name">{{ n.name }}</text>
                <text x="12" y="41" class="flow-role mono">{{ n.role }}</text>
              </g>
            }
          </svg>
        } @else {
          <p>No agents yet.</p>
        }
      </div>
    }

    @if (editing(); as a) {
      <div class="overlay" (click)="close()">
        <div class="card modal" (click)="$event.stopPropagation()">
          <h2>{{ a._id ? "Edit agent" : "New agent" }}</h2>

          <label>Name</label>
          <input [(ngModel)]="a.name" placeholder="Sales Agent 1" />

          <label>Role</label>
          <select [(ngModel)]="a.role">
            <option value="planner">Planner</option>
            <option value="worker">Worker</option>
            <option value="qa">QA</option>
            <option value="marketing">Marketing</option>
            <option value="sales">Sales</option>
            <option value="custom">Custom</option>
          </select>

          <label>Description</label>
          <textarea [(ngModel)]="a.description" rows="2"></textarea>

          <label>Model (OpenRouter model id)</label>
          <select [(ngModel)]="a.modelId">
            <option value="">— choose a preset or type custom below —</option>
            @for (p of presets(); track p.modelId) {
              <option [value]="p.modelId">{{ p.label }} ({{ p.modelId }})</option>
            }
          </select>
          <input [(ngModel)]="a.modelId" placeholder="or paste any OpenRouter model id" style="margin-top:6px" />

          <label>OpenRouter account</label>
          <select [(ngModel)]="a.accountId">
            <option [ngValue]="null">Auto (least-used account with quota)</option>
            @for (acc of accounts(); track acc._id) {
              <option [ngValue]="acc._id">{{ acc.name }}</option>
            }
          </select>

          <label>Temperature ({{ a.temperature }})</label>
          <input type="range" min="0" max="2" step="0.1" [(ngModel)]="a.temperature" />

          <label>System prompt</label>
          <textarea [(ngModel)]="a.systemPrompt" rows="4" placeholder="You are a helpful sales rep. Always..."></textarea>

          <label>Permissions (comma-separated)</label>
          <input [ngModel]="a.permissions.join(', ')" (ngModelChange)="a.permissions = splitCsv($event)" placeholder="send_message, access_crm" />

          <label>Task types (comma-separated)</label>
          <input [ngModel]="a.taskTypes.join(', ')" (ngModelChange)="a.taskTypes = splitCsv($event)" placeholder="outreach, follow_up" />

          <label class="check">
            <input type="checkbox" [(ngModel)]="a.requiresApprovalForExternalActions" style="width:auto" />
            Require human approval before external actions
          </label>
          <label class="check">
            <input type="checkbox" [(ngModel)]="a.active" style="width:auto" />
            Active
          </label>

          <h3 class="section">Lead discovery (optional)</h3>
          <p class="hint">For "find suspects" type agents. When enabled, this agent's own output creates real Lead records automatically — you never retype what it found. Its system prompt needs to end responses with a JSON block:</p>
          <pre class="example-block">{{ leadJsonExample }}</pre>
          <label class="check">
            <input type="checkbox" [(ngModel)]="a.roleConfig.canCreateLeads" style="width:auto" />
            This agent's output creates real leads (not just a description for a human to retype)
          </label>

          <h3 class="section">Pipeline chaining (optional)</h3>
          <p class="hint">When this agent's task completes and is linked to a Lead, automatically update the lead's stage and/or kick off the next agent — no manual re-triggering needed. Approval gates on the next agent (if any) still apply. If this agent creates leads (above), the next agent here runs once per newly created lead instead.</p>
          <label>On success, set lead stage to</label>
          <select [(ngModel)]="a.pipelineLeadStatus">
            <option [ngValue]="null">— leave unchanged —</option>
            @for (s of leadStages; track s) { <option [value]="s">{{ s }}</option> }
          </select>
          <label>On success, auto-run next agent</label>
          <select [(ngModel)]="a.pipelineNextAgentId">
            <option [ngValue]="null">— none, stop the chain here —</option>
            @for (other of agents(); track other._id) {
              @if (other._id !== a._id) { <option [ngValue]="other._id">{{ other.name }}</option> }
            }
          </select>

          <h3 class="section">Role-specific settings</h3>


          @if (a.role === 'planner') {
            <label>Planning focus (optional — what this planner should prioritize)</label>
            <textarea [(ngModel)]="a.roleConfig.planningFocus" rows="2" placeholder="e.g. Focus on freelancer onboarding this month, deprioritize booking category."></textarea>
            <label class="check">
              <input type="checkbox" [(ngModel)]="a.roleConfig.canAssignTasks" style="width:auto" />
              Can actually create and assign tasks to other agents (not just describe a plan)
            </label>
            @if (a.roleConfig.canAssignTasks) {
              <p class="hint">Requires the system prompt to end responses with a JSON assignments block — see the instructions I gave you for the exact format. Each assigned task still respects its own agent's approval settings.</p>
            }
          }

          @if (a.role === 'sales') {
            <label>Category (matches Lead categories in the CRM)</label>
            <select [(ngModel)]="a.roleConfig.category">
              <option value="">— none —</option>
              <option value="freelancer_onsite">Freelancer (on-site)</option>
              <option value="freelancer_remote">Freelancer (remote)</option>
              <option value="booking">Booking</option>
              <option value="brand_partner">Brand partner / white-label</option>
              <option value="sourcing_manufacturer">Sourcing (manufacturer)</option>
              <option value="distributor_retailer">Distributor / retailer</option>
            </select>
            <label>Vertical (specific niche within the category)</label>
            <input [(ngModel)]="a.roleConfig.vertical" placeholder="e.g. plumber, web_developer, flights" />
          }

          @if (a.role === 'qa') {
            <label>Review checklist (what this QA agent checks for)</label>
            <textarea [(ngModel)]="a.roleConfig.reviewChecklist" rows="3" placeholder="e.g. No pricing outside the knowledge base; correct tone for the platform; no unapproved claims"></textarea>
          }

          @if (a.role === 'marketing') {
            <label>Content focus (optional — what this agent drafts)</label>
            <textarea [(ngModel)]="a.roleConfig.contentFocus" rows="3" placeholder="e.g. Draft newsletter copy and partner announcement blurbs."></textarea>
            <p class="hint">This agent drafts text only — there's no automated posting channel. Use the "Assign to another agent →" / Copy buttons on its completed tasks to hand the draft off manually.</p>
          }

          @if (a.role === 'worker') {
            <p class="hint">Workers use just the system prompt and task types above — no extra settings for this role yet.</p>
          }

          @if (a.role === 'custom') {
            <label>Notes (free-form — describe what makes this agent's job different)</label>
            <textarea [(ngModel)]="a.roleConfig.notes" rows="3"></textarea>
          }

          <div class="actions">
            @if (a._id) {
              <button (click)="duplicate(a)">Duplicate</button>
              <button class="reject" (click)="remove(a)">Delete</button>
            }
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
    .header-actions { display: flex; gap: 10px; align-items: center; }
    .view-toggle { display: flex; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
    .view-toggle button { border: none; border-radius: 0; background: var(--surface); }
    .view-toggle button.active { background: var(--accent-2); color: #0b0e14; font-weight: 600; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; margin-top: 16px; }
    .agent-card { cursor: pointer; }
    .agent-card:hover { border-color: var(--accent-2); }
    .row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;       
      strong { font-size: 16px; 
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 90%; display: inline-block; }
      .badge { font-size: 9px; }
    }
    .desc { font-size: 13px; margin: 8px 0; 
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;}
    .metrics { margin-top: 8px; }
    .card-actions { margin-top: 10px; display: flex; justify-content: flex-end; }
    .card-actions button { font-size: 12px; padding: 5px 10px; }
    .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 10; }
    .modal { width: 480px; max-height: 88vh; overflow-y: auto; }
    .check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text); margin-top: 12px; }
    .section { margin-top: 18px; border-top: 1px solid var(--border); padding-top: 12px; font-size: 13px; }
    .hint { font-size: 12.5px; }
    .example-block { background: rgba(0,0,0,0.25); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 10px; font-family: var(--font-mono); font-size: 11px; white-space: pre-wrap; margin: 6px 0 10px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
    .flow-wrap { overflow-x: auto; padding: 8px; }
    .flow-svg { display: block; }
    .flow-edge { fill: none; stroke: var(--accent-2); stroke-width: 2; opacity: 0.55; }
    .flow-node { cursor: pointer; }
    .flow-rect { fill: var(--surface-2); stroke: var(--border-strong); stroke-width: 1; transition: stroke 0.15s ease; }
    .flow-node:hover .flow-rect { stroke: var(--accent); }
    .flow-rect.inactive { opacity: 0.4; }
    .flow-name { fill: var(--text); font-family: var(--font-ui); font-size: 12px; font-weight: 600; }
    .flow-role { fill: var(--text-muted); font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.03em; }
    `
  ]
})
export class AgentsComponent implements OnInit {
  agents = signal<Agent[]>([]);
  accounts = signal<any[]>([]);
  presets = signal<{ label: string; modelId: string }[]>([]);
  editing = signal<Agent | null>(null);
  view = signal<"list" | "flow">("list");
  leadStages = LEAD_STAGES;
  leadJsonExample = `{
  "leads": [
    { "company": "Sharma Plumbing Works", "category": "freelancer_onsite", "vertical": "plumber", "contact": { "phone": "+91..." } }
  ]
}`;

  nodeW = NODE_W;
  nodeH = NODE_H;
  flowNodes = signal<FlowNode[]>([]);
  flowEdges = signal<FlowEdge[]>([]);
  flowSize = signal<{ width: number; height: number }>({ width: 400, height: 300 });

  constructor(private api: ApiService) {}

  async ngOnInit() {
    await this.reload();
    this.presets.set(await this.api.get("/agents/presets"));
    this.accounts.set(await this.api.get("/models/accounts"));
  }

  async reload() {
    this.agents.set(await this.api.get<Agent[]>("/agents"));
    this.computeFlowLayout();
  }

  /**
   * Layers agents into columns by following pipelineNextAgentId edges
   * (BFS from agents no one points to), then draws a curved edge between
   * each agent and its configured next step — a lightweight Sankey-style
   * view without pulling in a charting library.
   */
  computeFlowLayout() {
    const allAgents = this.agents();
    const byId = new Map(allAgents.map((a) => [a._id as string, a]));

    const hasIncoming = new Set<string>();
    for (const a of allAgents) {
      if (a.pipelineNextAgentId && byId.has(a.pipelineNextAgentId)) hasIncoming.add(a.pipelineNextAgentId);
    }

    const layerOf = new Map<string, number>();
    const layers: string[][] = [];
    const queue: { id: string; layer: number }[] = [];

    for (const a of allAgents) {
      if (!hasIncoming.has(a._id as string)) queue.push({ id: a._id as string, layer: 0 });
    }

    let qi = 0;
    while (qi < queue.length) {
      const { id, layer } = queue[qi++];
      if (layerOf.has(id)) continue;
      layerOf.set(id, layer);
      (layers[layer] ||= []).push(id);
      const agent = byId.get(id);
      const nextId = agent?.pipelineNextAgentId || null;
      if (nextId && byId.has(nextId) && !layerOf.has(nextId)) {
        queue.push({ id: nextId, layer: layer + 1 });
      }
    }
    // Anything not reached (isolated cycles, or missed edge cases) still gets shown.
    for (const a of allAgents) {
      if (!layerOf.has(a._id as string)) {
        layerOf.set(a._id as string, 0);
        (layers[0] ||= []).push(a._id as string);
      }
    }

    const positions = new Map<string, { x: number; y: number }>();
    layers.forEach((ids, colIdx) => {
      ids.forEach((id, rowIdx) => {
        positions.set(id, {
          x: PAD + colIdx * (NODE_W + COL_GAP),
          y: PAD + rowIdx * (NODE_H + ROW_GAP)
        });
      });
    });

    const nodes: FlowNode[] = allAgents.map((a) => {
      const pos = positions.get(a._id as string) || { x: PAD, y: PAD };
      return { id: a._id as string, name: a.name, role: a.role, active: a.active, x: pos.x, y: pos.y };
    });

    const edges: FlowEdge[] = [];
    for (const a of allAgents) {
      if (a.pipelineNextAgentId && positions.has(a._id as string) && positions.has(a.pipelineNextAgentId)) {
        const from = positions.get(a._id as string)!;
        const to = positions.get(a.pipelineNextAgentId)!;
        const x1 = from.x + NODE_W, y1 = from.y + NODE_H / 2;
        const x2 = to.x, y2 = to.y + NODE_H / 2;
        const mx = (x1 + x2) / 2;
        edges.push({ id: `${a._id}-${a.pipelineNextAgentId}`, d: `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}` });
      }
    }

    const maxCols = Math.max(1, layers.length);
    const maxRows = Math.max(1, ...layers.map((l) => l.length));
    this.flowNodes.set(nodes);
    this.flowEdges.set(edges);
    this.flowSize.set({
      width: Math.max(400, PAD * 2 + maxCols * NODE_W + (maxCols - 1) * COL_GAP),
      height: Math.max(200, PAD * 2 + maxRows * NODE_H + (maxRows - 1) * ROW_GAP)
    });
  }

  editById(id: string) {
    const a = this.agents().find((x) => x._id === id);
    if (a) this.edit(a);
  }

  openNew() {
    this.editing.set({ ...BLANK, permissions: [], taskTypes: [], roleConfig: {} });
  }
  edit(a: Agent) {
    this.editing.set({ ...a, permissions: [...a.permissions], taskTypes: [...a.taskTypes], roleConfig: { ...(a.roleConfig || {}) } });
  }
  duplicate(a: Agent, event?: Event) {
    event?.stopPropagation();
    const { _id, metrics, ...rest } = a;
    this.editing.set({
      ...rest,
      name: `${a.name} (copy)`,
      permissions: [...a.permissions],
      taskTypes: [...a.taskTypes],
      roleConfig: { ...(a.roleConfig || {}) }
    });
  }
  close() {
    this.editing.set(null);
  }
  splitCsv(v: string) {
    return v.split(",").map((s) => s.trim()).filter(Boolean);
  }

  async save(a: Agent) {
    if (a._id) await this.api.put(`/agents/${a._id}`, a);
    else await this.api.post("/agents", a);
    this.close();
    await this.reload();
  }

  async remove(a: Agent) {
    if (!a._id) return;
    if (!confirm(`Delete ${a.name}?`)) return;
    await this.api.delete(`/agents/${a._id}`);
    this.close();
    await this.reload();
  }
}