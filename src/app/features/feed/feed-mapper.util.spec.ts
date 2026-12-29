import {
  buildFeedPosts,
  filterFeedPosts,
  getPostTypeMetadata,
  isFeedPostResolved,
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

  it('separates resolved reports and adopted pets into RESUELTAS filter while keeping single post view', () => {
    const built = buildFeedPosts(
      [
        {
          id: 'p-active',
          name: 'Max',
          species: 'Perro',
          status: 'DISPONIBLE',
          ownerId: 'u-1',
          createdAt: '2026-12-22T12:00:00Z',
        } as Pet,
        {
          id: 'p-adopted',
          name: 'Kira',
          species: 'Gato',
          status: 'ADOPTADA',
          ownerId: 'u-2',
          createdAt: '2026-12-20T12:00:00Z',
        } as Pet,
      ],
      [
        {
          id: 'r-resolved',
          type: 'SE_BUSCA',
          petName: 'Boby',
          species: 'Perro',
          status: 'REENCONTRADA',
          reporterId: 'u-3',
          createdAt: '2026-12-21T12:00:00Z',
        } as LostPetReport,
      ],
    );

    expect(isFeedPostResolved(built.find((p) => p.id === 'pet-p-active')!)).toBe(false);
    expect(isFeedPostResolved(built.find((p) => p.id === 'pet-p-adopted')!)).toBe(true);
    expect(isFeedPostResolved(built.find((p) => p.id === 'lost-r-resolved')!)).toBe(true);

    const activeFeed = filterFeedPosts(built, {
      singlePostModeId: null,
      filter: 'ALL',
      searchQuery: '',
      coloniaId: '',
      species: '',
      goodWithKids: false,
      goodWithPets: false,
    });
    expect(activeFeed.map((p) => p.id)).toEqual(['pet-p-active']);

    const resolvedFeed = filterFeedPosts(built, {
      singlePostModeId: null,
      filter: 'RESUELTAS',
      searchQuery: '',
      coloniaId: '',
      species: '',
      goodWithKids: false,
      goodWithPets: false,
    });
    expect(resolvedFeed.map((p) => p.id)).toEqual(['lost-r-resolved', 'pet-p-adopted']);

    const singleResolved = filterFeedPosts(built, {
      singlePostModeId: 'lost-r-resolved',
      filter: 'ALL',
      searchQuery: '',
      coloniaId: '',
      species: '',
      goodWithKids: false,
      goodWithPets: false,
    });
    expect(singleResolved.map((p) => p.id)).toEqual(['lost-r-resolved']);
  });
});
