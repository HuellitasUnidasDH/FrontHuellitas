import {
  buildFeedPosts,
  filterFeedPosts,
  getPostTypeMetadata,
  normalizePhotosList,
} from './feed-mapper.util';
import { Pet } from '../../core/models/pet.model';
import { LostPetReport } from '../../core/models/lost-pet.model';

describe('feed-mapper.util', () => {
  it('deduplicates primary and secondary photos in order', () => {
    expect(
      normalizePhotosList('https://a.com/1.jpg', [
        'https://a.com/1.jpg',
        '  ',
        'https://a.com/2.jpg',
      ]),
    ).toEqual(['https://a.com/1.jpg', 'https://a.com/2.jpg']);
  });

  it('maps lost pet categories to accurate titles and badges', () => {
    const injured = getPostTypeMetadata({
      id: '1',
      type: 'ANIMAL_HERIDO',
      petName: 'Manchas',
    } as LostPetReport);
    expect(injured.typeBadge).toBe('Animal Herido');
    expect(injured.title).toContain('Manchas');

    const campana = getPostTypeMetadata({
      id: '2',
      type: 'CAMPANA_COMUNITARIA',
      petName: 'Esterilización',
    } as LostPetReport);
    expect(campana.typeBadge).toBe('Campaña');
  });

  it('builds sorted feed posts and preserves UI comment state from previous posts', () => {
    const pets: Pet[] = [
      {
        id: 'p1',
        name: 'Luna',
        species: 'Perro',
        status: 'DISPONIBLE',
        photoUrl: 'https://cdn.example.com/luna.jpg',
        photos: ['https://cdn.example.com/luna.jpg'],
        isSterilized: true,
        goodWithKids: true,
        createdAt: '2026-12-20T12:00:00Z',
        temperamentTags: ['Bueno con niños'],
      } as Pet,
    ];
    const reports: LostPetReport[] = [
      {
        id: 'r1',
        type: 'SE_BUSCA',
        petName: 'Toby',
        species: 'Gato',
        lastSeenLocation: 'Centro',
        distinctiveFeatures: 'Collar azul',
        photos: ['https://cdn.example.com/toby.jpg'],
        isInjured: false,
        createdAt: '2026-12-21T12:00:00Z',
      } as LostPetReport,
    ];

    const built = buildFeedPosts(pets, reports, [
      { id: 'pet-p1', showComments: true, newCommentText: 'Hola' } as any,
    ]);
    expect(built.map((p) => p.id)).toEqual(['lost-r1', 'pet-p1']);
    expect(built[1].showComments).toBe(true);
    expect(built[1].newCommentText).toBe('Hola');

    const kidsOnly = filterFeedPosts(built, {
      singlePostModeId: null,
      filter: 'EN_ADOPCION',
      searchQuery: 'luna',
      coloniaId: '',
      species: 'perro',
      goodWithKids: true,
      goodWithPets: false,
    });
    expect(kidsOnly.length).toBe(1);
    expect(kidsOnly[0].id).toBe('pet-p1');
  });
});
