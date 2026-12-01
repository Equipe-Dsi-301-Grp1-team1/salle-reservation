import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface PhotoUploadResponse {
  message: string;
  photos: string[];
  room: Room;
}

export const MAX_PHOTOS = 5;
export const MAX_PHOTO_SIZE = 2 * 1024 * 1024; // 2 Mo
export const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png'];

export interface Room {
  _id?: string;
  name: string;
  description: string;
  address: string;
  capacity: number;
  pricePerHour: number;
  equipments: string[];
  photos?: string[];
  isPublished?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class AgentRoomService {
  private serverUrl = 'http://localhost:3000';
  private apiUrl = `${this.serverUrl}/api/agent`;

  constructor(private http: HttpClient) {}

  getAllowedEquipments(): Observable<string[]> {
    return this.http.get<string[]>(`${this.apiUrl}/equipments`);
  }

  getMyRooms(): Observable<Room[]> {
    return this.http.get<Room[]>(`${this.apiUrl}/rooms`);
  }

  getRoomById(id: string): Observable<Room> {
    return this.http.get<Room>(`${this.apiUrl}/rooms/${id}`);
  }

  createRoom(room: Room): Observable<{ message: string; room: Room }> {
    return this.http.post<{ message: string; room: Room }>(`${this.apiUrl}/rooms`, room);
  }

  updateRoom(id: string, room: Room): Observable<{ message: string; room: Room }> {
    return this.http.put<{ message: string; room: Room }>(`${this.apiUrl}/rooms/${id}`, room);
  }

  deleteRoom(id: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/rooms/${id}`);
  }

  // US-12 : envoi de photos (multipart, champ « photos »)
  uploadPhotos(id: string, files: File[]): Observable<PhotoUploadResponse> {
    const formData = new FormData();
    files.forEach((file) => formData.append('photos', file, file.name));
    return this.http.post<PhotoUploadResponse>(`${this.apiUrl}/rooms/${id}/photos`, formData);
  }

  // Les photos sont stockées sous forme de chemin relatif (/uploads/rooms/...)
  photoUrl(path: string): string {
    return path.startsWith('http') ? path : `${this.serverUrl}${path}`;
  }
}
