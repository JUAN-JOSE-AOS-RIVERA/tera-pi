import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiService } from './api.service';

describe('ApiService', () => {
  let api: ApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('sends credentials on GET requests (ADR-004)', () => {
    let result: { status: string } | undefined;
    api.healthCheck().subscribe((res) => (result = res));

    const req = httpMock.expectOne(`${api.baseUrl}/health`);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    req.flush({ status: 'ok' });

    expect(result).toEqual({ status: 'ok' });
  });

  it('sends JSON Content-Type and credentials on mutating requests', () => {
    api.patch('/api/preferencias', { theme_mode: 'evening' }).subscribe();

    const req = httpMock.expectOne(`${api.baseUrl}/api/preferencias`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.get('Content-Type')).toBe('application/json');
    req.flush({});
  });
});
