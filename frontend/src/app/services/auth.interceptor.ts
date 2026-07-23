import { HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, throwError } from "rxjs";

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const token = sessionStorage.getItem("awf_token");

  const authedReq = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authedReq).pipe(
    catchError((err) => {
      if (err.status === 401) {
        sessionStorage.removeItem("awf_token");
        router.navigate(["/login"]);
      }
      if (err.status === 409 && err.error?.error === "SETUP_REQUIRED") {
        router.navigate(["/setup"]);
      }
      return throwError(() => err);
    })
  );
};
