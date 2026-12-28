import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, from, switchMap, catchError, of, map, forkJoin, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { compressAndResizeImage, validateRasterImageFile } from '../utils/image-compressor.util';

@Injectable({
  providedIn: 'root',
})
export class ImageUploadService {
  private http = inject(HttpClient);
  private readonly UPLOAD_URL = `${environment.apiUrl}/storage/upload`;

  /**
   * Sube una imagen raster optimizada (JPG, PNG, WEBP o GIF <= 15 MB) al backend (Supabase Storage).
   * Rechaza SVG u otros tipos no raster antes de intentar subir o usar el respaldo Base64.
   */
  uploadImage(file: File, folder = 'general'): Observable<string> {
    const validationError = validateRasterImageFile(file);
    if (validationError) {
      return throwError(() => new Error(validationError));
    }

    return from(compressAndResizeImage(file, 1200, 1200, 0.82)).pipe(
      switchMap((compressed) => {
        const formData = new FormData();
        formData.append('file', compressed.file);

        return this.http
          .post<ApiResponse<{ publicUrl: string; storagePath: string }>>(
            `${this.UPLOAD_URL}?folder=${encodeURIComponent(folder)}`,
            formData,
          )
          .pipe(
            map((res) => res.data.publicUrl),
            catchError((err) => {
              console.warn(
                'Supabase Storage no respondió o no está configurado, usando imagen optimizada en local:',
                err,
              );
              return from(this.fileToDataUrl(compressed.file));
            }),
            finalize(() => {
              if (compressed.objectUrl?.startsWith('blob:') && typeof URL !== 'undefined') {
                try {
                  URL.revokeObjectURL(compressed.objectUrl);
                } catch {
                  // ignore
                }
              }
            }),
          );
      }),
    );
  }

  /**
   * Sube múltiples imágenes simultáneamente preservando su orden.
   */
  uploadMultipleImages(files: File[], folder = 'general'): Observable<string[]> {
    if (!files || files.length === 0) {
      return of([]);
    }
    return forkJoin(files.map((file) => this.uploadImage(file, folder)));
  }

  /**
   * Convierte un archivo File/Blob en una cadena Base64 Data URL
   */
  fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(file);
    });
  }
}
