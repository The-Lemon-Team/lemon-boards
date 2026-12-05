import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { IdentityService } from './identity.service';

/** Attaches LemonStack identity headers (profile + ПК workstation) to every API call. */
export const identityInterceptor: HttpInterceptorFn = (req, next) => {
  const identity = inject(IdentityService);
  return next(req.clone({ setHeaders: identity.headers() }));
};
