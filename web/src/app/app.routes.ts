import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'boards' },
  {
    path: 'boards',
    loadComponent: () =>
      import('./pages/boards-directory/boards-directory.page').then((m) => m.BoardsDirectoryPage),
  },
  {
    path: 'boards/:slug/:mode',
    loadComponent: () =>
      import('./pages/board-workspace/board-workspace.page').then((m) => m.BoardWorkspacePage),
  },
  {
    path: 'boards/:slug',
    loadComponent: () =>
      import('./pages/board-workspace/board-workspace.page').then((m) => m.BoardWorkspacePage),
  },
  { path: '**', redirectTo: 'boards' },
];
