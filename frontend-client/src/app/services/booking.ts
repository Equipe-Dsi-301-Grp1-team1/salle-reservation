import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface RoomInfo {
    id: string;
    name: string;
    description: string;
    address: string;
    capacity: number;
    pricePerHour: number;
    equipments: string[];
    photos: string[];
}

export interface BookingRequest {
    roomId: string;
    date: string;
    hours: number;
    guests: number;
    eventType: string;
}

export interface Booking {
    _id: string;
    reference: string;
    clientId: string;
    roomId: string | { _id: string; name: string; address?: string };
    date: string;
    hours: number;
    guests: number;
    eventType: string;
    amount: number;
    status: string;
    rejectionReason?: string;
    expiresAt?: string;
}

export interface ClientBooking {
    id: string;
    reference: string;
    room: {
        id: string;
        name: string;
        address: string;
        pricePerHour: number;
        photo: string;
    };
    date: string;
    dateLabel: string;
    hours: number;
    guests: number;
    eventType: string;
    amount: number;
    status: string;
    statusLabel: string;
    statusClass: string;
    rejectionReason: string;
    expiresAt: string | null;
    hoursLeft: number;
    daysLeft: number;
    canCancel: boolean;
}

export interface RoomReview {
    id: string;
    clientName: string;
    rating: number;
    comment: string;
    createdAt: string;
}

export interface RoomReviews {
    room: string;
    average: number;
    count: number;
    reviews: RoomReview[];
}

export interface PaymentItem {
    id: string;
    reference: string;
    room: string;
    date: string;
    dateLabel: string;
    amount: number;
    paidAt: string;
    status: string;
}

@Injectable({
    providedIn: 'root'
})
export class BookingService {
    private http = inject(HttpClient);
    private apiUrl = 'http://localhost:3000/api';

    private headers(): HttpHeaders {
        const token = localStorage.getItem('token');
        let headers = new HttpHeaders();
        if (token) {
            headers = headers.set('Authorization', 'Bearer ' + token);
        }
        return headers;
    }

    // Infos de la salle pour le formulaire.
    getRoomInfo(roomId: string): Observable<RoomInfo> {
        return this.http.get<RoomInfo>(`${this.apiUrl}/bookings/room/${roomId}`);
    }

    // Envoi de la demande au backend.
    createBooking(data: BookingRequest): Observable<{ message: string; booking: Booking }> {
        return this.http.post<{ message: string; booking: Booking }>(
            `${this.apiUrl}/bookings`,
            data,
            { headers: this.headers() }
        );
    }

    // Mes réservations, avec filtre de statut.
    listMine(status?: string): Observable<Booking[]> {
        let url = `${this.apiUrl}/bookings/me`;
        if (status) {
            url += '?status=' + status;
        }
        return this.http.get<Booking[]>(url, { headers: this.headers() });
    }

    // Détail d'une réservation.
    getOne(id: string): Observable<ClientBooking> {
        return this.http.get<ClientBooking>(`${this.apiUrl}/bookings/${id}`, {
            headers: this.headers()
        });
    }

    // Annulation d'une réservation.
    cancelBooking(id: string): Observable<{ message: string; booking: ClientBooking }> {
        return this.http.patch<{ message: string; booking: ClientBooking }>(
            `${this.apiUrl}/bookings/${id}/cancel`,
            {},
            { headers: this.headers() }
        );
    }

    // Démarre le paiement.
    pay(id: string): Observable<{ message: string; mode: string; url: string | null; amount: number }> {
        return this.http.post<{ message: string; mode: string; url: string | null; amount: number }>(
            `${this.apiUrl}/bookings/${id}/pay`,
            {},
            { headers: this.headers() }
        );
    }

    // Paiement simulé quand Stripe n'est pas configuré.
    confirmDemoPayment(id: string): Observable<{ message: string; booking: ClientBooking }> {
        return this.http.post<{ message: string; booking: ClientBooking }>(
            `${this.apiUrl}/bookings/${id}/pay/demo`,
            {},
            { headers: this.headers() }
        );
    }

    // Dépôt d'un avis.
    createReview(id: string, data: { rating: number; comment: string }): Observable<{ message: string }> {
        return this.http.post<{ message: string }>(
            `${this.apiUrl}/bookings/${id}/review`,
            data,
            { headers: this.headers() }
        );
    }

    // Avis d'une salle.
    getRoomReviews(roomId: string): Observable<RoomReviews> {
        return this.http.get<RoomReviews>(`${this.apiUrl}/rooms/${roomId}/reviews`);
    }

    // Téléchargement du reçu PDF.
    downloadReceipt(id: string): Observable<Blob> {
        return this.http.get(`${this.apiUrl}/bookings/${id}/receipt`, {
            headers: this.headers(),
            responseType: 'blob'
        });
    }

    // Historique des paiements.
    listPayments(): Observable<PaymentItem[]> {
        return this.http.get<PaymentItem[]>(`${this.apiUrl}/payments/me`, {
            headers: this.headers()
        });
    }
}
