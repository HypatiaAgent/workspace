import { Component, signal } from "@angular/core";
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from "@angular/router";
import { CommonModule } from "@angular/common";
import { AuthService } from "./services/auth.service";

@Component({
  selector: "app-root",
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CommonModule],
  template: `
    @if (showShell()) {
      <div class="shell">
        <aside class="sidebar">
          <div class="brand">
            <span class="brand-mark">A0</span>
            <div>
              <div class="brand-name">Hightusk</div>
              <div class="brand-sub mono">AI Workforce</div>
            </div>
          </div>
          <nav>
            <a routerLink="/dashboard" routerLinkActive="active">Dashboard</a>
            <a routerLink="/agents" routerLinkActive="active">Agents</a>
            <a routerLink="/tasks" routerLinkActive="active">Tasks</a>
            <a routerLink="/leads" routerLinkActive="active">Leads</a>
            <a routerLink="/channels" routerLinkActive="active">Channels</a>
            <a routerLink="/integrations" routerLinkActive="active">Integrations</a>
            <a routerLink="/approvals" routerLinkActive="active">Approvals</a>
            <a routerLink="/knowledge" routerLinkActive="active">Knowledge Base</a>
            @if (auth.isAdmin()) {
              <a routerLink="/models" routerLinkActive="active">Models</a>
              <a routerLink="/admin" routerLinkActive="active">Admin</a>
            }
            <a routerLink="/analytics" routerLinkActive="active">Analytics</a>
          </nav>
          <div class="footing"> 
          <button class="logout" (click)="auth.logout()">Sign out</button>
          <div class="mono account-email">{{ auth.email() }}</div>
          </div>
        </aside>
        <main class="content"><router-outlet /></main>
      </div>
    } @else {
      <router-outlet />
    }
  `,
  styles: [
    `
    .shell { display: flex; min-height: 100vh; }
    .sidebar {
      width: 232px; flex-shrink: 0;
      background: linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.015));
      backdrop-filter: blur(20px);
      border-right: 1px solid var(--border); display: flex; flex-direction: column;
      padding: 22px 14px; gap: 20px;
    }
    .footing{ display: flex; flex-direction: column; gap: 4px; margin-top: auto; 
      position:sticky; bottom: 0; padding-bottom: 12px;  
    }
    .brand { display: flex; align-items: center; gap: 11px; padding: 4px 6px 8px; 
      position: sticky; top: 12px; background: #000000; border-radius: var(--radius);
      z-index: 1000;
    }
    .brand-mark {
      font-weight: 700; font-size: 15px;
      background: linear-gradient(135deg, #f5c34d, #8b7bff);
      -webkit-background-clip: text; background-clip: text; color: transparent;
      border: 1px solid var(--border-strong); border-radius: var(--radius-sm);
      padding: 7px 9px; position: relative;
      box-shadow: 0 0 20px -6px rgba(139, 123, 255, 0.5);
    }
    .brand-name { font-weight: 600; font-size: 14.5px; letter-spacing: -0.01em; }
    .brand-sub { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; margin-top: 1px; }
    nav { display: flex; flex-direction: column; gap: 3px; flex: 1; }
    nav a {
      color: var(--text-muted); padding: 10px 12px; border-radius: var(--radius-pill); font-size: 13.5px;
      font-weight: 500; border: 1px solid transparent; transition: all 0.15s ease;
    }
    nav a:hover { color: var(--text); background: var(--surface-2); }
    nav a.active {
      color: #1a1200; font-weight: 600;
      background: linear-gradient(135deg, #f5c34d, #f5993d);
      box-shadow: 0 4px 16px -4px rgba(245, 185, 61, 0.5);
    }
    .logout { font-size: 12px; }
    .account-email { text-align: center; opacity: 0.6; }
    .content { flex: 1; padding: 32px 36px; max-width: 1400px; }
    `
  ]
})
export class AppComponent {
  showShell = signal(true);

  constructor(public auth: AuthService, router: Router) {
    this.updateShell(router.url);
    router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) this.updateShell(e.urlAfterRedirects);
    });
  }

  private updateShell(url: string) {
    this.showShell.set(!url.startsWith("/login") && !url.startsWith("/setup"));
  }
}
