import {
  SocialNotification,
  SocialNotificationType,
} from '../models/social-notification.model';
import { sanitizeInternalPath } from './app-helpers.util';

export type NotificationFilterGroup =
  | 'COMMENTS'
  | 'SIGHTINGS'
  | 'ADOPTIONS'
  | 'GROUPS'
  | 'MODERATION';

export interface NotificationPresentation {
  effectiveType: SocialNotificationType;
  filterGroup: NotificationFilterGroup;
  isModeration: boolean;
  isSevereAlert: boolean;
  showActorPrefix: boolean;
  categoryLabel: string;
  categoryTextClass: string;
  badgeClass: string;
  cardUnreadClass: string;
  cardReadClass: string;
  messageBoxClass: string;
  displayTitle: string;
  ctaLabel: string | null;
  staticStatusLabel: string | null;
  resolvedTargetUrl: string | null;
}

const LEGACY_MODERATION_PATTERN =
  /moderaci[oó]n|advertencia|suspendi[oó] tu cuenta|tu reporte/i;
const LEGACY_REPORTER_PATTERN =
  /tu reporte|revis[oó] y cerr[oó]|aplic[oó] una medida/i;

function normalizeLegacyTitle(raw: string): string {
  return (raw || '')
    .replace(/«\s*comentario en\s*«([^»]+)»\s*»/gi, 'tu comentario en "$1"')
    .replace(/««/g, '"')
    .replace(/»»/g, '"')
    .replace(/«/g, '"')
    .replace(/»/g, '"')
    .trim();
}

export function resolveEffectiveNotificationType(
  item: Pick<SocialNotification, 'type' | 'title' | 'targetUrl'>,
): SocialNotificationType {
  if (item.type === SocialNotificationType.GROUP_ACTIVITY) {
    const title = item.title || '';
    if (
      item.targetUrl === '/notificaciones' ||
      LEGACY_MODERATION_PATTERN.test(title)
    ) {
      return LEGACY_REPORTER_PATTERN.test(title)
        ? SocialNotificationType.MODERATION_UPDATE
        : SocialNotificationType.MODERATION_ALERT;
    }
  }
  return item.type;
}

export function getNotificationPresentation(
  item: SocialNotification,
): NotificationPresentation {
  const effectiveType = resolveEffectiveNotificationType(item);
  const rawTargetUrl = item.targetUrl || '/';
  const rawTitle = item.title || '';

  switch (effectiveType) {
    case SocialNotificationType.MODERATION_ALERT:
      return {
        effectiveType,
        filterGroup: 'MODERATION',
        isModeration: true,
        isSevereAlert: true,
        showActorPrefix: false,
        categoryLabel: 'Aviso de Moderación',
        categoryTextClass: 'text-rose-600 dark:text-rose-400',
        badgeClass: 'bg-rose-600 text-white',
        cardUnreadClass:
          'border-rose-500/50 bg-rose-500/[0.08] dark:bg-rose-500/[0.12] hover:border-rose-500/70',
        cardReadClass:
          'border-amber-500/35 bg-amber-500/[0.04] dark:bg-amber-500/[0.07] hover:border-amber-500/55',
        messageBoxClass:
          'bg-rose-500/10 dark:bg-rose-950/50 border-l-2 border-rose-500 text-rose-950 dark:text-rose-100',
        displayTitle: normalizeLegacyTitle(rawTitle),
        ctaLabel: null,
        staticStatusLabel: 'Aviso oficial de Huellitas · Registrado en tu historial',
        resolvedTargetUrl: null,
      };

    case SocialNotificationType.MODERATION_UPDATE:
      return {
        effectiveType,
        filterGroup: 'MODERATION',
        isModeration: true,
        isSevereAlert: false,
        showActorPrefix: false,
        categoryLabel: 'Resolución de Reporte',
        categoryTextClass: 'text-sky-600 dark:text-sky-400',
        badgeClass: 'bg-sky-600 text-white',
        cardUnreadClass:
          'border-sky-500/40 bg-sky-500/[0.06] hover:border-sky-500/60',
        cardReadClass:
          'border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700',
        messageBoxClass:
          'bg-sky-500/10 dark:bg-slate-900/70 border-l-2 border-sky-500/70 text-slate-700 dark:text-slate-200',
        displayTitle: normalizeLegacyTitle(rawTitle),
        ctaLabel: null,
        staticStatusLabel: 'Caso atendido por el equipo de moderación',
        resolvedTargetUrl: null,
      };

    case SocialNotificationType.COMMENT_ON_POST:
      return {
        effectiveType,
        filterGroup: 'COMMENTS',
        isModeration: false,
        isSevereAlert: false,
        showActorPrefix: true,
        categoryLabel: 'Comentario en Muro',
        categoryTextClass: 'text-sky-600 dark:text-sky-400',
        badgeClass: 'bg-sky-600 text-white',
        cardUnreadClass:
          'border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.07] hover:border-emerald-500/60',
        cardReadClass:
          'border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700',
        messageBoxClass:
          'bg-slate-100/75 dark:bg-slate-900/60 border-l-2 border-sky-500/50 text-slate-600 dark:text-slate-300',
        displayTitle: rawTitle,
        ctaLabel: 'Ver comentario en el muro',
        staticStatusLabel: null,
        resolvedTargetUrl: item.entityId
          ? `/publicacion/lost-${item.entityId}`
          : sanitizeInternalPath(rawTargetUrl, '/'),
      };

    case SocialNotificationType.COMMENT_ON_PET:
      return {
        effectiveType,
        filterGroup: 'COMMENTS',
        isModeration: false,
        isSevereAlert: false,
        showActorPrefix: true,
        categoryLabel: 'Comentario en Adopción',
        categoryTextClass: 'text-sky-600 dark:text-sky-400',
        badgeClass: 'bg-sky-600 text-white',
        cardUnreadClass:
          'border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.07] hover:border-emerald-500/60',
        cardReadClass:
          'border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700',
        messageBoxClass:
          'bg-slate-100/75 dark:bg-slate-900/60 border-l-2 border-sky-500/50 text-slate-600 dark:text-slate-300',
        displayTitle: rawTitle,
        ctaLabel: 'Ver ficha de adopción',
        staticStatusLabel: null,
        resolvedTargetUrl: item.entityId
          ? `/adopciones/${item.entityId}`
          : sanitizeInternalPath(rawTargetUrl, '/'),
      };

    case SocialNotificationType.SIGHTING_REPORTED:
      return {
        effectiveType,
        filterGroup: 'SIGHTINGS',
        isModeration: false,
        isSevereAlert: false,
        showActorPrefix: true,
        categoryLabel: 'Avistamiento / Ayuda',
        categoryTextClass: 'text-amber-600 dark:text-amber-400',
        badgeClass: 'bg-amber-500 text-white',
        cardUnreadClass:
          'border-amber-500/40 bg-amber-500/[0.05] dark:bg-amber-500/[0.08] hover:border-amber-500/60',
        cardReadClass:
          'border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700',
        messageBoxClass:
          'bg-slate-100/75 dark:bg-slate-900/60 border-l-2 border-amber-500/60 text-slate-600 dark:text-slate-300',
        displayTitle: rawTitle,
        ctaLabel: 'Ver reporte y ubicación',
        staticStatusLabel: null,
        resolvedTargetUrl: item.entityId
          ? `/publicacion/lost-${item.entityId}`
          : sanitizeInternalPath(rawTargetUrl, '/'),
      };

    case SocialNotificationType.ADOPTION_REQUEST_RECEIVED: {
      const isSpecificRequest = rawTargetUrl.startsWith(
        '/panel-rescatista/solicitud',
      );
      const isVerification = /verificaci[oó]n/i.test(rawTitle);
      return {
        effectiveType,
        filterGroup: 'ADOPTIONS',
        isModeration: false,
        isSevereAlert: false,
        showActorPrefix: true,
        categoryLabel: isVerification
          ? 'Verificación de Adoptante'
          : 'Solicitud de Adopción',
        categoryTextClass: 'text-emerald-600 dark:text-emerald-400',
        badgeClass: 'bg-emerald-600 text-white',
        cardUnreadClass:
          'border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.07] hover:border-emerald-500/60',
        cardReadClass:
          'border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700',
        messageBoxClass:
          'bg-slate-100/75 dark:bg-slate-900/60 border-l-2 border-emerald-500/50 text-slate-600 dark:text-slate-300',
        displayTitle: rawTitle,
        ctaLabel: isSpecificRequest
          ? 'Revisar solicitud'
          : isVerification
            ? 'Revisar en Panel de Rescatista'
            : 'Abrir Panel de Rescatista',
        staticStatusLabel: null,
        resolvedTargetUrl: sanitizeInternalPath(rawTargetUrl, '/panel-rescatista'),
      };
    }

    case SocialNotificationType.ADOPTION_REQUEST_STATUS: {
      const isVerification = rawTargetUrl.startsWith('/verificacion');
      const isRescuerPanel = rawTargetUrl.startsWith('/panel-rescatista');
      return {
        effectiveType,
        filterGroup: 'ADOPTIONS',
        isModeration: false,
        isSevereAlert: false,
        showActorPrefix: true,
        categoryLabel: isVerification
          ? 'Verificación de Adoptante'
          : isRescuerPanel
            ? 'Actualización de Adopción'
            : 'Resolución de Adopción',
        categoryTextClass: 'text-emerald-600 dark:text-emerald-400',
        badgeClass: 'bg-emerald-600 text-white',
        cardUnreadClass:
          'border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.07] hover:border-emerald-500/60',
        cardReadClass:
          'border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700',
        messageBoxClass:
          'bg-slate-100/75 dark:bg-slate-900/60 border-l-2 border-emerald-500/50 text-slate-600 dark:text-slate-300',
        displayTitle: rawTitle,
        ctaLabel: isVerification
          ? 'Ver mi verificación'
          : isRescuerPanel
            ? 'Revisar en Panel de Rescatista'
            : 'Ver estado de mi solicitud',
        staticStatusLabel: null,
        resolvedTargetUrl: sanitizeInternalPath(rawTargetUrl, '/mis-adopciones'),
      };
    }

    case SocialNotificationType.FOLLOWUP_PROOF_SUBMITTED: {
      const isRescuerView = rawTargetUrl.startsWith('/panel-rescatista');
      return {
        effectiveType,
        filterGroup: 'ADOPTIONS',
        isModeration: false,
        isSevereAlert: false,
        showActorPrefix: true,
        categoryLabel: 'Seguimiento Post-Adopción',
        categoryTextClass: 'text-teal-600 dark:text-teal-400',
        badgeClass: 'bg-teal-600 text-white',
        cardUnreadClass:
          'border-teal-500/35 bg-teal-500/[0.04] dark:bg-teal-500/[0.07] hover:border-teal-500/60',
        cardReadClass:
          'border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700',
        messageBoxClass:
          'bg-slate-100/75 dark:bg-slate-900/60 border-l-2 border-teal-500/50 text-slate-600 dark:text-slate-300',
        displayTitle: rawTitle,
        ctaLabel: isRescuerView ? 'Revisar seguimiento' : 'Ver mi seguimiento',
        staticStatusLabel: null,
        resolvedTargetUrl: sanitizeInternalPath(rawTargetUrl, '/mis-adopciones'),
      };
    }

    case SocialNotificationType.GROUP_ACTIVITY:
    default: {
      const isGroupHome = rawTargetUrl.startsWith('/groups');
      return {
        effectiveType: SocialNotificationType.GROUP_ACTIVITY,
        filterGroup: 'GROUPS',
        isModeration: false,
        isSevereAlert: false,
        showActorPrefix: true,
        categoryLabel: 'Familia y Álbum',
        categoryTextClass: 'text-teal-600 dark:text-teal-400',
        badgeClass: 'bg-teal-600 text-white',
        cardUnreadClass:
          'border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.07] hover:border-emerald-500/60',
        cardReadClass:
          'border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700',
        messageBoxClass:
          'bg-slate-100/75 dark:bg-slate-900/60 border-l-2 border-teal-500/50 text-slate-600 dark:text-slate-300',
        displayTitle: rawTitle,
        ctaLabel: isGroupHome ? 'Ver mi familia' : 'Abrir álbum familiar',
        staticStatusLabel: null,
        resolvedTargetUrl: sanitizeInternalPath(rawTargetUrl, '/groups'),
      };
    }
  }
}
