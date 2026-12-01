import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AgentRoomService } from './agent-room';

describe('AgentRoomService', () => {
  let service: AgentRoomService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AgentRoomService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('envoie les photos en multipart dans le champ « photos »', () => {
    const files = [
      new File(['a'], 'a.png', { type: 'image/png' }),
      new File(['b'], 'b.jpg', { type: 'image/jpeg' }),
    ];

    service.uploadPhotos('room1', files).subscribe();

    const req = http.expectOne('http://localhost:3000/api/agent/rooms/room1/photos');
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.getAll('photos').length).toBe(2);
    req.flush({ message: 'ok', photos: [], room: {} });
  });

  it('préfixe les chemins relatifs des photos avec l’URL du serveur', () => {
    expect(service.photoUrl('/uploads/rooms/x.png')).toBe('http://localhost:3000/uploads/rooms/x.png');
    expect(service.photoUrl('https://cdn.test/x.png')).toBe('https://cdn.test/x.png');
  });
});
