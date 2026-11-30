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
    roomId: string;
    date: string;
    hours: number;
    guests: number;
    eventType: string;
    amount: number;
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
}
