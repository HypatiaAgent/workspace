import { Component, OnInit, signal } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { ApiService } from "../../services/api.service";

interface Entry {
  _id?: string;
  category: string;
  title: string;
  content: string;
  tags: string[];
}

const CATEGORIES = ["company", "product", "pricing", "service", "customer", "rule", "objection_handling", "policy", "agent_instruction"];
const BLANK: Entry = { category: "product", title: "", content: "", tags: [] };

@Component({
  selector: "app-knowledge",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="header-row">
      <div>
        <h1>Knowledge Base</h1>
        <p>The shared company brain — every agent reads this before it acts.</p>
      </div>
      <button class="primary" (click)="openNew()">+ New entry</button>
    </div>

    @for (cat of categories; track cat) {
      @if (grouped()[cat]?.length) {
        <h3 class="cat-heading">{{ cat.replace('_',' ') }}</h3>
        <div class="grid">
          @for (e of grouped()[cat]; track e._id) {
            <div class="card entry" (click)="edit(e)">
              <strong>{{ e.title }}</strong>
              <p class="preview">{{ e.content }}</p>
            </div>
          }
        </div>
      }
    }
    @if (!entries().length) {
      <p>Empty brain. Add your company info, products, pricing, and rules — agents pull this into every task.</p>
    }

    @if (editing(); as e) {
      <div class="overlay" (click)="close()">
        <div class="card modal" (click)="$event.stopPropagation()">
          <h2>{{ e._id ? "Edit entry" : "New entry" }}</h2>
          <label>Category</label>
          <select [(ngModel)]="e.category">
            @for (c of categories; track c) { <option [value]="c">{{ c.replace('_',' ') }}</option> }
          </select>
          <label>Title</label>
          <input [(ngModel)]="e.title" placeholder="AI Automation Service" />
          <label>Content</label>
          <textarea [(ngModel)]="e.content" rows="8" placeholder="Setup: $999. Monthly: $299. Max discount: 20%..."></textarea>
          <label>Tags (comma-separated)</label>
          <input [ngModel]="e.tags.join(', ')" 
  (ngModelChange)="updateTags(e, $event)"/>
          <div class="actions">
            @if (e._id) { <button class="reject" (click)="remove(e)">Delete</button> }
            <button (click)="close()">Cancel</button>
            <button class="primary" (click)="save(e)">Save</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
    .header-row { display: flex; justify-content: space-between; align-items: flex-start; }
    .cat-heading { text-transform: capitalize; color: var(--text-muted); margin-top: 22px; font-size: 13px; letter-spacing: 0.03em; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; margin-top: 8px; }
    .entry { cursor: pointer; }
    .entry:hover { border-color: var(--accent-2); }
    .preview { font-size: 12.5px; margin-top: 6px; max-height: 60px; overflow: hidden; }
    .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 10; }
    .modal { width: 500px; max-height: 88vh; overflow-y: auto; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
    `
  ]
})
export class KnowledgeComponent implements OnInit {
  entries = signal<Entry[]>([]);
  editing = signal<Entry | null>(null);
  categories = CATEGORIES;

  constructor(private api: ApiService) {}

  async ngOnInit() {
    await this.reload();
  }
  async reload() {
    this.entries.set(await this.api.get<Entry[]>("/knowledge"));
  }
  grouped():any {
    return this.entries().reduce((acc: Record<string, Entry[]>, e) => {
      (acc[e.category] ||= []).push(e);
      return acc;
    }, {});
  }
  openNew() {
    this.editing.set({ ...BLANK, tags: [] });
  }
  edit(e: Entry) {
    this.editing.set({ ...e, tags: [...e.tags] });
  }
  close() {
    this.editing.set(null);
  }
  async save(e: Entry) {
    if (e._id) await this.api.put(`/knowledge/${e._id}`, e);
    else await this.api.post("/knowledge", e);
    this.close();
    await this.reload();
  }
  async remove(e: Entry) {
    if (!e._id || !confirm(`Delete "${e.title}"?`)) return;
    await this.api.delete(`/knowledge/${e._id}`);
    this.close();
    await this.reload();
  }

  updateTags(e: any, value: string) {
 
  e.tags = value
    .split(',')
    .map(tag => tag.trim())
    .filter(tag => tag.length > 0);
}
}
