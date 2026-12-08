import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideLemonHeroesAssets } from '@lemon/universe-ui';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { identityInterceptor } from './app/core/identity.interceptor';

const heroesWebUrl =
  typeof window !== 'undefined' && window.location?.hostname
    ? `http://${window.location.hostname}:4250`
    : 'http://127.0.0.1:4250';

bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(withInterceptors([identityInterceptor])),
    provideRouter(routes, withComponentInputBinding()),
    provideLemonHeroesAssets(heroesWebUrl),
  ],
}).catch((err) => console.error(err));
