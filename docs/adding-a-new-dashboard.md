# Adding a New Dashboard

All accounts have the same access, so a new dashboard only needs to be registered and routed.

1. **Register it.** Add the id to the `DashboardId` union in `src/app/models/dashboard.models.ts` and an entry to `DASHBOARDS` in `src/app/models/dashboards.config.ts` (id, title, description, route, icon).
2. **Build the component** under `src/app/components/<name>/` as a standalone component. Reuse `SidebarComponent`, `HeaderComponent` and the shared components in `components/shared/`.
3. **Add the route** in `src/app/app.routes.ts`:

```typescript
{
  path: 'new-dashboard',
  loadComponent: () =>
    import('./components/new-dashboard/new-dashboard.component').then((m) => m.NewDashboardComponent),
  canActivate: [authGuard, accountStatusGuard],
  title: 'Victoria MEAP - New Dashboard'
}
```

4. **Add it to route transitions.** Give it a depth in `DEPTH` in `src/app/motion/route-transition.service.ts`.
5. **Verify.** `ng build`, then sign in and open `/new-dashboard`; a pending account should land on `/pending-access` instead.
