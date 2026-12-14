import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ApiRequestOptions {
  params?: HttpParams | Record<string, string | number | boolean>;
  headers?: HttpHeaders | Record<string, string>;
}

/**
 * Base HTTP service for the Epictenes FastAPI backend.
 *
 * Sends HttpOnly session cookies (`withCredentials: true`) and JSON headers
 * as required by ADR-004 (Rule 1 & Rule 2).
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  readonly baseUrl = environment.apiUrl.replace(/\/+$/, '');

  get<T>(path: string, options?: ApiRequestOptions): Observable<T> {
    return this.http.get<T>(this.url(path), {
      ...options,
      withCredentials: true,
    });
  }

  post<T>(path: string, body: unknown = {}, options?: ApiRequestOptions): Observable<T> {
    return this.http.post<T>(this.url(path), body, {
      ...options,
      headers: this.jsonHeaders(options?.headers),
      withCredentials: true,
    });
  }

  put<T>(path: string, body: unknown = {}, options?: ApiRequestOptions): Observable<T> {
    return this.http.put<T>(this.url(path), body, {
      ...options,
      headers: this.jsonHeaders(options?.headers),
      withCredentials: true,
    });
  }

  patch<T>(path: string, body: unknown = {}, options?: ApiRequestOptions): Observable<T> {
    return this.http.patch<T>(this.url(path), body, {
      ...options,
      headers: this.jsonHeaders(options?.headers),
      withCredentials: true,
    });
  }

  delete<T>(path: string, options?: ApiRequestOptions): Observable<T> {
    return this.http.delete<T>(this.url(path), {
      ...options,
      headers: this.jsonHeaders(options?.headers),
      withCredentials: true,
    });
  }

  healthCheck(): Observable<{ status: string }> {
    return this.get<{ status: string }>('/health');
  }

  private url(path: string): string {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${this.baseUrl}${normalized}`;
  }

  private jsonHeaders(existing?: HttpHeaders | Record<string, string>): HttpHeaders {
    const headers = existing instanceof HttpHeaders ? existing : new HttpHeaders(existing ?? {});
    return headers.has('Content-Type') ? headers : headers.set('Content-Type', 'application/json');
  }
}
