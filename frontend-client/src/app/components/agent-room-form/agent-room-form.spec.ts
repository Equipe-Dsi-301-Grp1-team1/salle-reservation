import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AgentRoomFormComponent } from './agent-room-form';
import { AgentRoomService } from '../../services/agent-room';

describe('AgentRoomFormComponent', () => {
  let component: AgentRoomFormComponent;
  let fixture: ComponentFixture<AgentRoomFormComponent>;
  let service: {
    getAllowedEquipments: () => unknown;
    getRoomById: () => unknown;
    createRoom: ReturnType<typeof vi.fn>;
    updateRoom: ReturnType<typeof vi.fn>;
    uploadPhotos: ReturnType<typeof vi.fn>;
    photoUrl: (p: string) => string;
  };

  beforeEach(async () => {
    service = {
      getAllowedEquipments: () => of([]),
      getRoomById: () => of(null),
      createRoom: vi.fn(() => of({ message: 'Salle créée avec succès.', room: { _id: 'r1' } })),
      updateRoom: vi.fn(() => of({ message: '', room: {} })),
      uploadPhotos: vi.fn(() => of({ message: 'Photo ajoutée avec succès.', photos: ['/uploads/rooms/a.png'], room: {} })),
      photoUrl: (p: string) => p,
    };

    await TestBed.configureTestingModule({
      imports: [AgentRoomFormComponent],
      providers: [
        provideRouter([]),
        {
          provide: AgentRoomService,
          useValue: {
            getAllowedEquipments: () => of([]),
            getRoomById: () => of(null),
            createRoom: () => of({ message: '', room: {} }),
            updateRoom: () => of({ message: '', room: {} }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AgentRoomFormComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  const fileOf = (name: string, type: string, size = 10) => {
    const file = new File(['x'], name, { type });
    Object.defineProperty(file, 'size', { value: size });
    return file;
  };

  const select = (files: File[]) => {
    const input = { files, value: 'x' } as unknown as HTMLInputElement;
    component.onPhotosSelected({ target: input } as unknown as Event);
  };

  beforeEach(() => {
    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: () => 'blob:preview',
      revokeObjectURL: () => undefined,
    }));
    fixture.detectChanges();
  });

  it('accepte des photos JPG et PNG valides', () => {
    select([fileOf('a.png', 'image/png'), fileOf('b.jpg', 'image/jpeg')]);
    expect(component.pendingPhotos.length).toBe(2);
    expect(component.photoError).toBe('');
  });

  it('refuse un format non autorisé et une photo de plus de 2 Mo', () => {
    select([fileOf('a.gif', 'image/gif'), fileOf('big.png', 'image/png', 2 * 1024 * 1024 + 1)]);
    expect(component.pendingPhotos.length).toBe(0);
    expect(component.photoError).toContain('format refusé');
    expect(component.photoError).toContain('dépasse 2 Mo');
  });

  it('limite le total à 5 photos', () => {
    select(Array.from({ length: 7 }, (_, i) => fileOf(`p${i}.png`, 'image/png')));
    expect(component.pendingPhotos.length).toBe(5);
    expect(component.photoError).toContain('limite de 5 photos');
  });

  it('envoie les photos après la création de la salle', () => {
    component.roomForm.patchValue({ name: 'N', description: 'D', address: 'A', capacity: 10, pricePerHour: 50 });
    select([fileOf('a.png', 'image/png')]);

    component.onSubmit();

    expect(service.createRoom).toHaveBeenCalledTimes(1);
    expect(service.uploadPhotos).toHaveBeenCalledWith('r1', expect.any(Array));
    expect(component.pendingPhotos.length).toBe(0);
    expect(component.existingPhotos).toEqual(['/uploads/rooms/a.png']);
  });

  it('ne recrée pas la salle quand l’envoi des photos échoue puis est relancé', () => {
    service.uploadPhotos.mockReturnValueOnce(throwError(() => ({ error: { message: 'Une photo dépasse la taille maximale de 2 Mo.' } })));
    component.roomForm.patchValue({ name: 'N', description: 'D', address: 'A', capacity: 10, pricePerHour: 50 });
    select([fileOf('a.png', 'image/png')]);

    component.onSubmit();
    expect(component.errorMessage).toContain('2 Mo');
    expect(component.pendingPhotos.length).toBe(1);

    component.onSubmit();
    expect(service.createRoom).toHaveBeenCalledTimes(1);
    expect(service.updateRoom).toHaveBeenCalledTimes(1);
    expect(service.uploadPhotos).toHaveBeenCalledTimes(2);
  });
});
