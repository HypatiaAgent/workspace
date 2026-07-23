import { Routes } from "@angular/router";
import { authGuard } from "./services/auth.guard";
import { adminGuard } from "./services/admin.guard";

export const routes: Routes = [
  { path: "login", loadComponent: () => import("./pages/login/login.component").then((m) => m.LoginComponent) },
  {
    path: "setup",
    canActivate: [authGuard],
    loadComponent: () => import("./pages/setup/setup.component").then((m) => m.SetupComponent)
  },
  {
    path: "",
    canActivate: [authGuard],
    children: [
      { path: "", redirectTo: "dashboard", pathMatch: "full" },
      {
        path: "dashboard",
        loadComponent: () => import("./pages/dashboard/dashboard.component").then((m) => m.DashboardComponent)
      },
      {
        path: "agents",
        loadComponent: () => import("./pages/agents/agents.component").then((m) => m.AgentsComponent)
      },
      { path: "tasks", loadComponent: () => import("./pages/tasks/tasks.component").then((m) => m.TasksComponent) },
      {
        path: "leads",
        loadComponent: () => import("./pages/leads/leads.component").then((m) => m.LeadsComponent)
      },
      {
        path: "channels",
        loadComponent: () => import("./pages/comms/comms.component").then((m) => m.CommsComponent)
      },
      {
        path: "integrations",
        loadComponent: () => import("./pages/integrations/integrations.component").then((m) => m.IntegrationsComponent)
      },
      {
        path: "approvals",
        loadComponent: () => import("./pages/approvals/approvals.component").then((m) => m.ApprovalsComponent)
      },
      {
        path: "knowledge",
        loadComponent: () => import("./pages/knowledge/knowledge.component").then((m) => m.KnowledgeComponent)
      },
      {
        path: "models",
        canActivate: [adminGuard],
        loadComponent: () => import("./pages/models/models.component").then((m) => m.ModelsComponent)
      },
      {
        path: "admin",
        canActivate: [adminGuard],
        loadComponent: () => import("./pages/admin/admin.component").then((m) => m.AdminComponent)
      },
      {
        path: "analytics",
        loadComponent: () => import("./pages/analytics/analytics.component").then((m) => m.AnalyticsComponent)
      }
    ]
  },
  { path: "**", redirectTo: "" }
];
