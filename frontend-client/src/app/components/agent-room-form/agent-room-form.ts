import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AgentRoomService } from '../../services/agent-room';

const MAX_PHOTOS = 5;
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

@Component({
  selector: 'app-agent-room-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './agent-room-form.html'
})
export class AgentRoomFormComponent implements OnInit {
  roomForm!: FormGroup;
  isEditMode = false;
  roomId: string | null = null;
  availableEquipments: string[] = [];
  selectedEquipments: string[] = [];
  successMessage = '';
  errorMessage = '';

  // US-12 : photos
  photos: string[] = [];
  selectedFiles: File[] = [];
  photoError = '';
  photoSuccess = '';
  uploading = false;
  readonly maxPhotos = MAX_PHOTOS;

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
          this.photos = [...(room.photos || [])];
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

  photoUrl(path: string): string {
    return this.roomService.photoUrl(path);
  }

  onPhotosSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    this.photoError = '';
    this.photoSuccess = '';
    this.selectedFiles = [];

    if (files.length > MAX_PHOTOS - this.photos.length) {
      this.photoError = `Vous pouvez encore ajouter ${MAX_PHOTOS - this.photos.length} photo(s) au maximum.`;
      input.value = '';
      return;
    }
    for (const file of files) {
      if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
        this.photoError = `« ${file.name} » n'est pas au format JPEG, PNG ou WebP.`;
        input.value = '';
        return;
      }
      if (file.size > MAX_PHOTO_SIZE) {
        this.photoError = `« ${file.name} » dépasse 5 Mo.`;
        input.value = '';
        return;
      }
    }
    this.selectedFiles = files;
  }

  onUploadPhotos(input: HTMLInputElement): void {
    if (!this.roomId || this.selectedFiles.length === 0) return;

    this.uploading = true;
    this.photoError = '';
    this.photoSuccess = '';

    this.roomService.uploadPhotos(this.roomId, this.selectedFiles).subscribe({
      next: (res) => {
        this.photos = res.photos;
        this.photoSuccess = res.message;
        this.selectedFiles = [];
        input.value = '';
        this.uploading = false;
      },
      error: (err) => {
        this.photoError = err.error?.message || "Erreur lors de l'envoi des photos.";
        this.uploading = false;
      }
    });
  }

  onDeletePhoto(photo: string): void {
    if (!this.roomId || !confirm('Supprimer cette photo ?')) return;

    this.photoError = '';
    this.photoSuccess = '';
    this.roomService.deletePhoto(this.roomId, photo).subscribe({
      next: (res) => {
        this.photos = res.photos;
        this.photoSuccess = res.message;
      },
      error: (err) => {
        this.photoError = err.error?.message || 'Erreur lors de la suppression de la photo.';
      }
    });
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
          this.successMessage = res.message;
          setTimeout(() => this.router.navigate(['/agent/rooms']), 1000);
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Erreur lors de la création.';
        }
      });
    }
  }
}