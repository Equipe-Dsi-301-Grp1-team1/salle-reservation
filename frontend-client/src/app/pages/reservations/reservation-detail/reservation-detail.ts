import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BookingService, ClientBooking } from '../../../services/booking';

@Component({
    selector: 'app-reservation-detail',
    standalone: true,
    imports: [CommonModule, RouterLink],
    templateUrl: './reservation-detail.html',
    styleUrl: './reservation-detail.css'
})
export class ReservationDetailComponent implements OnInit {
    private route = inject(ActivatedRoute);
    private bookingService = inject(BookingService);

    booking: ClientBooking | null = null;
    erreur = '';
    message = '';
    paiementSucces = false;

    ngOnInit(): void {
        this.paiementSucces = this.route.snapshot.queryParamMap.get('paiement') === 'succes';
        this.charger();
    }

    // Recharge la réservation depuis le backend.
    charger(): void {
        const id = this.route.snapshot.paramMap.get('id') || '';
        this.bookingService.getOne(id).subscribe({
            next: (booking) => {
                this.booking = booking;
            },
            error: (error) => {
                this.erreur = error.error?.message || 'Réservation introuvable.';
            }
        });
    }

    // Demande confirmation avant d'annuler.
    annuler(): void {
        if (!this.booking) {
            return;
        }
        if (!window.confirm('Annuler cette réservation ?')) {
            return;
        }

        this.erreur = '';
        this.message = '';
        this.bookingService.cancelBooking(this.booking.id).subscribe({
            next: (response) => {
                this.message = response.message;
                this.charger();
            },
            error: (error) => {
                this.erreur = error.error?.message || 'Annulation impossible.';
            }
        });
    }
}
