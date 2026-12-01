import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  AgentRoomService,
  ALLOWED_PHOTO_TYPES,
  MAX_PHOTO_SIZE,
  MAX_PHOTOS
} from '../../services/agent-room';

interface PendingPhoto {
  file: File;
  previewUrl: string;
}

@Component({
  selector: 'app-agent-room-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './agent-room-form.html'
})
export class AgentRoomFormComponent implements OnInit, OnDestroy {
  roomForm!: FormGroup;
  isEditMode = false;
  roomId: string | null = null;
  availableEquipments: string[] = [];
  selectedEquipments: string[] = [];
  successMessage = '';
  errorMessage = '';

  // US-12 : photos
  readonly maxPhotos = MAX_PHOTOS;
  existingPhotos: string[] = [];
  pendingPhotos: PendingPhoto[] = [];
  photoError = '';

  // Libellés lisibles en français pour l'affichage (BNF-11)
  equipmentLabels: Record<string, string> = {
    wifi: 'Wi-Fi haut débit',
    videoprojecteur: 'Vidéoprojecteur',
    climatisation: 'Climatisation',
    sonorisation: 'Sonorisation',
    tableau_blanc: 'Tableau blanc',
    parking: 'Parking',
    cuisine: 'Espace cuisine'
  };

  constructor(
    private fb: FormBuilder,
    private roomService: AgentRoomService,
    private route: ActivatedRoute,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.roomForm = this.fb.group({
      name: ['', [Validators.required]],
      description: ['', [Validators.required]],
      address: ['', [Validators.required]],
      capacity: [10, [Validators.required, Validators.min(1)]],
      pricePerHour: [50, [Validators.required, Validators.min(1)]]
    });

    this.roomService.getAllowedEquipments().subscribe({
      next: (list) => (this.availableEquipments = list)
    });

    this.roomId = this.route.snapshot.paramMap.get('id');
    if (this.roomId) {
      this.isEditMode = true;
      this.roomService.getRoomById(this.roomId).subscribe({
        next: (room) => {
          this.roomForm.patchValue({
            name: room.name,
            description: room.description,
            address: room.address,
            capacity: room.capacity,
            pricePerHour: room.pricePerHour
          });
          this.selectedEquipments = [...(room.equipments || [])];
          this.existingPhotos = [...(room.photos || [])];
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Salle introuvable.';
        }
      });
    }
  }

  onEquipmentChange(equipment: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked && !this.selectedEquipments.includes(equipment)) {
      this.selectedEquipments.push(equipment);
    } else if (!checked) {
      this.selectedEquipments = this.selectedEquipments.filter((e) => e !== equipment);
    }
  }

  get totalPhotos(): number {
    return this.existingPhotos.length + this.pendingPhotos.length;
  }

  photoUrl(path: string): string {
    return this.roomService.photoUrl(path);
  }

  // Validation côté navigateur = confort ; le serveur reste l'autorité.
  onPhotosSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const errors: string[] = [];

    for (const file of Array.from(input.files || [])) {
      if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
        errors.push(`« ${file.name} » : format refusé (JPG ou PNG uniquement).`);
      } else if (file.size > MAX_PHOTO_SIZE) {
        errors.push(`« ${file.name} » : la photo dépasse 2 Mo.`);
      } else if (this.totalPhotos >= this.maxPhotos) {
        errors.push(`« ${file.name} » : limite de ${this.maxPhotos} photos atteinte.`);
      } else {
        this.pendingPhotos.push({ file, previewUrl: URL.createObjectURL(file) });
      }
    }

    this.photoError = errors.join(' ');
    input.value = ''; // permet de re-sélectionner le même fichier
  }

  removePendingPhoto(index: number): void {
    const [removed] = this.pendingPhotos.splice(index, 1);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    this.photoError = '';
  }

  private clearPendingPhotos(): void {
    this.pendingPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    this.pendingPhotos = [];
  }

  ngOnDestroy(): void {
    this.clearPendingPhotos();
  }

  onSubmit(): void {
    if (this.roomForm.invalid) {
      this.roomForm.markAllAsTouched();
      return;
    }

    this.successMessage = '';
    this.errorMessage = '';

    const payload = {
      ...this.roomForm.value,
      equipments: this.selectedEquipments
    };

    if (this.isEditMode && this.roomId) {
      this.roomService.updateRoom(this.roomId, payload).subscribe({
        next: (res) => {
          this.successMessage = res.message;
          setTimeout(() => this.router.navigate(['/agent/rooms']), 1000);
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Erreur lors de la mise à jour.';
        }
      });
    } else {
      this.roomService.createRoom(payload).subscribe({
        next: (res) => {
          // La salle existe maintenant : si l'envoi des photos échoue, un nouvel
          // enregistrement doit modifier cette salle et non en créer une seconde.
          if (res.room?._id) {
            this.roomId = res.room._id;
            this.isEditMode = true;
          }
          this.afterSave(res.room?._id ?? null, res.message);
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Erreur lors de la création.';
        }
      });
    }
  }

  private afterSave(roomId: string | null, message: string): void {
    if (!roomId || this.pendingPhotos.length === 0) {
      this.finish(message);
      return;
    }

    const files = this.pendingPhotos.map((p) => p.file);
    this.roomService.uploadPhotos(roomId, files).subscribe({
      next: (res) => {
        this.existingPhotos = res.photos;
        this.clearPendingPhotos();
        this.finish(`${message} ${res.message}`);
      },
      error: (err) => {
        this.errorMessage =
          `${message} Mais l'envoi des photos a échoué : ` +
          (err.error?.message || 'erreur inconnue.') +
          ' Corrigez puis enregistrez de nouveau.';
      }
    });
  }

  private finish(message: string): void {
    this.successMessage = message;
    setTimeout(() => this.router.navigate(['/agent/rooms']), 1000);
  }
}
