import { Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { environment } from "../../environments/environment";

@Injectable({ providedIn: "root" })
export class ApiService {
  constructor(private http: HttpClient) {}

  get<T>(path: string, params?: Record<string, string>) {
    const query = params ? "?" + new URLSearchParams(params).toString() : "";
    return firstValueFrom(this.http.get<T>(`${environment.apiURL}${path}${query}`));
  }
  post<T>(path: string, body: unknown = {}) {
    return firstValueFrom(this.http.post<T>(`${environment.apiURL}${path}`, body));
  }
  put<T>(path: string, body: unknown = {}) {
    return firstValueFrom(this.http.put<T>(`${environment.apiURL}${path}`, body));
  }
  delete<T>(path: string) {
    return firstValueFrom(this.http.delete<T>(`${environment.apiURL}${path}`));
  }
}
