import {
  SocialNotification,
  SocialNotificationType,
} from '../models/social-notification.model';
import {
  getNotificationPresentation,
  resolveEffectiveNotificationType,
} from './notification-presentation.util';

function makeNotif(
  overrides: Partial<SocialNotification>,
): SocialNotification {
  return {
    id: 'n-1',
    recipientId: 'u-1',
    type: SocialNotificationType.COMMENT_ON_POST,
    title: 'Título de prueba',
    message: 'Mensaje de prueba',
    targetUrl: '/',
    isRead: false,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('notification-presentation.util', () => {
  it('classifies MODERATION_ALERT as severe official alert with no album CTA or actor prefix', () => {
    const pres = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.MODERATION_ALERT,
        title: 'Contenido retirado por incumplir normas',
        targetUrl: '/notificaciones',
      }),
    );

    expect(pres.effectiveType).toBe(SocialNotificationType.MODERATION_ALERT);
    expect(pres.filterGroup).toBe('MODERATION');
    expect(pres.isModeration).toBe(true);
    expect(pres.isSevereAlert).toBe(true);
    expect(pres.showActorPrefix).toBe(false);
    expect(pres.categoryLabel).toBe('Aviso de Moderación');
    expect(pres.ctaLabel).toBeNull();
    expect(pres.resolvedTargetUrl).toBeNull();
    expect(pres.staticStatusLabel).toContain('Aviso oficial');
  });

  it('classifies legacy GROUP_ACTIVITY moderation row and fixes nested quotes', () => {
    const legacy = makeNotif({
      type: SocialNotificationType.GROUP_ACTIVITY,
      title: 'retiró «comentario en «Perrin»» por moderación',
      targetUrl: '/notificaciones',
    });

    expect(resolveEffectiveNotificationType(legacy)).toBe(
      SocialNotificationType.MODERATION_ALERT,
    );

    const pres = getNotificationPresentation(legacy);
    expect(pres.isSevereAlert).toBe(true);
    expect(pres.categoryLabel).toBe('Aviso de Moderación');
    expect(pres.displayTitle).toBe('retiró tu comentario en "Perrin" por moderación');
    expect(pres.ctaLabel).toBeNull();
  });

  it('classifies legacy reporter resolution row as MODERATION_UPDATE', () => {
    const legacy = makeNotif({
      type: SocialNotificationType.GROUP_ACTIVITY,
      title: 'revisó y cerró tu reporte sobre «Firulais»',
      targetUrl: '/notificaciones',
    });
    const pres = getNotificationPresentation(legacy);
    expect(pres.effectiveType).toBe(SocialNotificationType.MODERATION_UPDATE);
    expect(pres.isModeration).toBe(true);
    expect(pres.isSevereAlert).toBe(false);
    expect(pres.categoryLabel).toBe('Resolución de Reporte');
    expect(pres.ctaLabel).toBeNull();
  });

  it('maps social, sighting, adoption, verification, followup, and family types coherently', () => {
    const commentPost = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.COMMENT_ON_POST,
        entityId: 'rep-10',
      }),
    );
    expect(commentPost.resolvedTargetUrl).toBe('/publicacion/lost-rep-10');
    expect(commentPost.ctaLabel).toBe('Ver comentario en el muro');

    const commentPet = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.COMMENT_ON_PET,
        entityId: 'pet-22',
      }),
    );
    expect(commentPet.resolvedTargetUrl).toBe('/adopciones/pet-22');
    expect(commentPet.ctaLabel).toBe('Ver ficha de adopción');

    const sighting = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.SIGHTING_REPORTED,
        entityId: 'rep-33',
      }),
    );
    expect(sighting.categoryLabel).toBe('Avistamiento / Ayuda');
    expect(sighting.resolvedTargetUrl).toBe('/publicacion/lost-rep-33');

    const adoptReq = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.ADOPTION_REQUEST_RECEIVED,
        targetUrl: '/panel-rescatista/solicitud/abc',
      }),
    );
    expect(adoptReq.ctaLabel).toBe('Revisar solicitud');

    const verifyStatus = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.ADOPTION_REQUEST_STATUS,
        targetUrl: '/verificacion',
      }),
    );
    expect(verifyStatus.categoryLabel).toBe('Verificación de Adoptante');
    expect(verifyStatus.ctaLabel).toBe('Ver mi verificación');

    const rescuerStatus = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.ADOPTION_REQUEST_STATUS,
        targetUrl: '/panel-rescatista/solicitud/abc',
      }),
    );
    expect(rescuerStatus.categoryLabel).toBe('Actualización de Adopción');
    expect(rescuerStatus.ctaLabel).toBe('Revisar en Panel de Rescatista');

    const adoptStatus = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.ADOPTION_REQUEST_STATUS,
        targetUrl: '/mis-adopciones',
      }),
    );
    expect(adoptStatus.ctaLabel).toBe('Ver estado de mi solicitud');

    const followupRescuer = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.FOLLOWUP_PROOF_SUBMITTED,
        targetUrl: '/panel-rescatista?tab=followups',
      }),
    );
    expect(followupRescuer.ctaLabel).toBe('Revisar seguimiento');

    const followupAdopter = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.FOLLOWUP_PROOF_SUBMITTED,
        targetUrl: '/mis-adopciones?tab=followups',
      }),
    );
    expect(followupAdopter.ctaLabel).toBe('Ver mi seguimiento');

    const groupJoin = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.GROUP_ACTIVITY,
        title: 'se unió a tu familia «Pérez»',
        targetUrl: '/groups',
      }),
    );
    expect(groupJoin.filterGroup).toBe('GROUPS');
    expect(groupJoin.ctaLabel).toBe('Ver mi familia');

    const groupAlbum = getNotificationPresentation(
      makeNotif({
        type: SocialNotificationType.GROUP_ACTIVITY,
        title: 'subió un nuevo recuerdo de «Luna» al álbum familiar',
        targetUrl: '/pets/pet-1',
      }),
    );
    expect(groupAlbum.filterGroup).toBe('GROUPS');
    expect(groupAlbum.ctaLabel).toBe('Abrir álbum familiar');
  });
});
