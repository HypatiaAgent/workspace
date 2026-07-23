import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface Lead {
  _id?: string;
  company: string;
  category: string;
  vertical: string;
  contact: { name: string; email: string; phone: string };
  status: string;
  assignedAgentId?: { _id: string; name: string } | string | null;
  referrer: { name: string; type: string; phone: string; commissionAmount: number; commissionPaid: boolean };
  onboarding: { plan: string; feeAmount: number; feePaid: boolean };
  revenue: number;
  notes: string;
}

const STAGES = [
  "SUSPECT", "PROSPECT", "RESEARCHING", "EXPLAINING", "STORE_CREATED",
  "KYC_SUBMITTED", "KYC_APPROVED", "PAYMENT_PENDING", "PAYMENT_APPROVED",
  "GIG_CREATED", "DEAL_ACTIVE", "LOST"
];
const CATEGORIES = ["freelancer_onsite", "freelancer_remote", "booking", "brand_partner", "sourcing_manufacturer", "distributor_retailer"];
const REFERRER_TYPES = ["college_student", "hardware_store", "retailer", "other", "none"];

const BLANK: Lead = {
  company: "",
  category: "freelancer_onsite",
  vertical: "",
  contact: { name: "", email: "", phone: "" },
  status: "SUSPECT",
  referrer: { name: "", type: "none", phone: "", commissionAmount: 0, commissionPaid: false },
  onboarding: { plan: "promo_14usd", feeAmount: 14, feePaid: false },
  revenue: 0,
  notes: ""
};

@Component({
  selector: "app-leads",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="header-row">
      <div>
        <h1>Leads</h1>
        <p>Suspect → prospect → onboarded merchant, with referral commission tracking.</p>
      </div>
      <button class="primary" (click)="openNew()">+ New lead</button>
    </div>

    <div class="filters">
      <select [(ngModel)]="statusFilter" (ngModelChange)="reload()">
        <option value="">All stages</option>
        @for (s of stages; track s) { <option [value]="s">{{ s }}</option> }
      </select>
      <select [(ngModel)]="categoryFilter" (ngModelChange)="reload()">
        <option value="">All categories</option>
        @for (c of categories; track c) { <option [value]="c">{{ c.replace('_',' ') }}</option> }
      </select>
    </div>

    <table style="margin-top:12px">
      <thead>
        <tr><th>Merchant</th><th>Category</th><th>Stage</th><th>Referrer</th><th>Fee</th><th></th></tr>
      </thead>
      <tbody>
        @for (l of leads(); track l._id) {
          <tr (click)="edit(l)" style="cursor:pointer">
            <td>{{ l.company }} <span class="mono muted">{{ l.contact?.phone }}</span></td>
            <td class="mono">{{ l.vertical || l.category }}</td>
            <td><span class="badge">{{ l.status }}</span></td>
            <td class="mono">{{ l.referrer?.type !== 'none' ? l.referrer?.name + ' (' + l.referrer?.type + ')' : '—' }}</td>
            <td class="mono">{{ l.onboarding?.feePaid ? '✓ paid' : 'unpaid' }}</td>
            <td><button class="reject" (click)="remove(l, $event)">Delete</button></td>
          </tr>
        }
        @if (!leads().length) {
          <tr><td colspan="6">No leads yet — add a suspect to start the funnel.</td></tr>
        }
      </tbody>
    </table>

    @if (editing(); as l) {
      <div class="overlay" (click)="close()">
        <div class="card modal" (click)="$event.stopPropagation()">
          <h2>{{ l._id ? "Edit lead" : "New lead" }}</h2>

          <label>Merchant / business name</label>
          <input [(ngModel)]="l.company" placeholder="Sharma Plumbing Works" />

          <label>Category</label>
          <select [(ngModel)]="l.category">
            @for (c of categories; track c) { <option [value]="c">{{ c.replace('_',' ') }}</option> }
          </select>

          <label>Vertical</label>
          <input [(ngModel)]="l.vertical" placeholder="plumber / web_developer / flights / etc." />

          <label>Stage</label>
          <select [(ngModel)]="l.status">
            @for (s of stages; track s) { <option [value]="s">{{ s }}</option> }
          </select>

          <label>Contact name</label>
          <input [(ngModel)]="l.contact.name" />
          <label>Contact phone</label>
          <input [(ngModel)]="l.contact.phone" />
          <label>Contact email</label>
          <input [(ngModel)]="l.contact.email" />

          <h3 class="section">Referrer / commission</h3>
          <label>Referrer type</label>
          <select [(ngModel)]="l.referrer.type">
            @for (t of referrerTypes; track t) { <option [value]="t">{{ t.replace('_',' ') }}</option> }
          </select>
          <label>Referrer name</label>
          <input [(ngModel)]="l.referrer.name" placeholder="e.g. Rohit (college rep) / Sharma Hardware" />
          <label>Commission amount (INR)</label>
          <input type="number" [(ngModel)]="l.referrer.commissionAmount" />
          <label class="check"><input type="checkbox" [(ngModel)]="l.referrer.commissionPaid" style="width:auto" /> Commission paid</label>

          <h3 class="section">Onboarding fee</h3>
          <label>Plan</label>
          <select [(ngModel)]="l.onboarding.plan">
            <option value="promo_14usd">Promo — $14 one-time (current sign-ups)</option>
            <option value="standard_21usd">Standard — $21 one-time</option>
            <option value="yearly_99inr">₹99/year (post-promo merchants)</option>
          </select>
          <label>Fee amount</label>
          <input type="number" [(ngModel)]="l.onboarding.feeAmount" />
          <label class="check"><input type="checkbox" [(ngModel)]="l.onboarding.feePaid" style="width:auto" /> Fee paid & approved</label>

          <label>Notes</label>
          <textarea [(ngModel)]="l.notes" rows="3"></textarea>

          <div class="actions">
            @if (l._id) { <button class="reject" (click)="remove(l)">Delete</button> }
            <button (click)="close()">Cancel</button>
            <button class="primary" (click)="save(l)">Save</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
    .header-row { display: flex; justify-content: space-between; align-items: flex-start; }
    .filters { display: flex; gap: 10px; max-width: 480px; margin-top: 14px; }
    .muted { color: var(--text-muted); }
    .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 10; }
    .modal { width: 480px; max-height: 88vh; overflow-y: auto; }
    .section { margin-top: 18px; border-top: 1px solid var(--border); padding-top: 12px; font-size: 13px; }
    .check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text); margin-top: 12px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
    `
  ]
})
export class LeadsComponent implements OnInit {
  leads = signal<Lead[] | any[]>([]);
  editing = signal<Lead | null>(null);
  statusFilter = "";
  categoryFilter = "";
  stages = STAGES;
  categories = CATEGORIES;
  referrerTypes = REFERRER_TYPES;

  constructor(private api: ApiService) {}

  async ngOnInit() {
    await this.reload();
  }

  async reload() {
    const params: Record<string, string> = {};
    if (this.statusFilter) params.status = this.statusFilter;
    if (this.categoryFilter) params.category = this.categoryFilter;
    this.leads.set(await this.api.get<Lead[]>("/leads", Object.keys(params).length ? params : undefined));
  }

  openNew() {
    this.editing.set(JSON.parse(JSON.stringify(BLANK)));
  }
  edit(l: Lead) {
    this.editing.set(JSON.parse(JSON.stringify(l)));
  }
  close() {
    this.editing.set(null);
  }

  async save(l: Lead) {
    if (l._id) await this.api.put(`/leads/${l._id}`, l);
    else await this.api.post("/leads", l);
    this.close();
    await this.reload();
  }

  async remove(l: Lead, event?: Event) {
    event?.stopPropagation();
    if (!l._id || !confirm(`Delete lead "${l.company}"?`)) return;
    await this.api.delete(`/leads/${l._id}`);
    this.close();
    await this.reload();
  }
}
