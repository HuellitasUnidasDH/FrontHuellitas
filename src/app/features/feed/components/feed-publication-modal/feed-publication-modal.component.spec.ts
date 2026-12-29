import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { FeedPublicationModalComponent } from './feed-publication-modal.component';
import { ColoniaService } from '../../../../core/services/colonia.service';
import { environment } from '../../../../../environments/environment';

describe('FeedPublicationModalComponent', () => {
  let fixture: ComponentFixture<FeedPublicationModalComponent>;
  let component: FeedPublicationModalComponent;
  let httpMock: HttpTestingController;
  let searchStreetsSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    searchStreetsSpy = vi.fn().mockReturnValue(of(['Calle Hidalgo']));

    await TestBed.configureTestingModule({
      imports: [FeedPublicationModalComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ColoniaService,
          useValue: {
            searchStreets: searchStreetsSpy,
            reverseGeocode: vi.fn().mockReturnValue(of(null)),
          },
        },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FeedPublicationModalComponent);
    component = fixture.componentInstance;

    // Flush startup privacy-policy fetch emitted by AuthService constructor
    httpMock
      .match(`${environment.apiUrl}/users/privacy-policy`)
      .forEach((r) => r.flush({ data: null }));
  });

  afterEach(() => {
    httpMock
      .match(`${environment.apiUrl}/users/privacy-policy`)
      .forEach((r) => r.flush({ data: null }));
  });

  it('should initialize only once without an infinite effect loop when opened', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    TestBed.tick();

    expect(searchStreetsSpy).toHaveBeenCalledTimes(1);
    expect(component.streetSuggestions()).toEqual(['Calle Hidalgo']);
  });

  it('should not re-run initialization or clear photos when reportLostPhotosList changes while open', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
    TestBed.tick();
    expect(searchStreetsSpy).toHaveBeenCalledTimes(1);

    component.reportLostForm.photoUrl = 'https://cdn.example.com/mascota.jpg';
    component.addPhotoUrlToList();
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    TestBed.tick();

    expect(searchStreetsSpy).toHaveBeenCalledTimes(1);
    expect(component.reportLostPhotosList().length).toBe(1);
    expect(component.reportLostPhotosList()[0].existingUrl).toBe(
      'https://cdn.example.com/mascota.jpg',
    );
  });
});
