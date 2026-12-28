import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
  effect,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { DirectMessageService } from '../../core/services/direct-message.service';
import { AuthService } from '../../core/services/auth.service';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { NotificationService } from '../../core/services/notification.service';
import { ScrollLockService } from '../../core/services/scroll-lock.service';
import {
  DirectConversation,
  DirectMessage,
  DirectParticipant,
  StartConversationPayload,
} from '../../core/models/direct-message.model';
import { BRAND_CONFIG } from '../../core/constants/brand.constants';
import {
  buildWhatsAppUrl,
  formatActorRoleLabel,
  formatMessageDateDivider,
  formatRelativeTimeShort,
  getMessageDayKey,
  sanitizeInternalPath,
} from '../../core/utils/app-helpers.util';
import { CameraController } from '../../core/utils/camera-controller.util';

type InboxFilter = 'ALL' | 'UNREAD' | 'ADOPTIONS' | 'ALERTS';

@Component({
  selector: 'app-direct-messages',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './direct-messages.component.html',
})
export class DirectMessagesComponent implements OnInit, OnDestroy {
  readonly dmService = inject(DirectMessageService);
  readonly authService = inject(AuthService);
  private readonly imageUpload = inject(ImageUploadService);
  private readonly toast = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly scrollLock = inject(ScrollLockService);
  readonly brand = BRAND_CONFIG;

  @ViewChild('messagesScrollContainer')
  private messagesScrollContainer?: ElementRef<HTMLDivElement>;

  readonly searchQuery = signal<string>('');
  readonly activeFilter = signal<InboxFilter>('ALL');
  readonly mobileView = signal<'LIST' | 'CHAT'>('LIST');
  readonly messageText = signal<string>('');
  readonly attachmentPreviewUrl = signal<string | null>(null);
  readonly isUploadingPhoto = signal<boolean>(false);
  readonly isSending = signal<boolean>(false);
  readonly showQuickReplies = signal<boolean>(false);

  readonly showDirectoryModal = signal<boolean>(false);
  readonly directorySearch = signal<string>('');
  readonly directoryUsers = signal<DirectParticipant[]>([]);
  readonly previewImageModalUrl = signal<string | null>(null);

  readonly isChatCameraModalOpen = signal<boolean>(false);
  readonly chatCamera = new CameraController();
  readonly isChatCameraActive = this.chatCamera.isActive;
  readonly chatCameraError = this.chatCamera.error;

  /** Contexto pendiente de adjuntar al próximo mensaje que envíe el usuario */
  readonly pendingMessageContext = signal<StartConversationPayload | null>(null);

  private activeChatPollingHandle: any = null;
  private lastTrackedConvId: string | null = null;
  private lastTrackedMessageCount = 0;
  private lastTrackedMessageId: string | null = null;

  constructor() {
    effect(() => {
      const anyModalOpen =
        this.showDirectoryModal() ||
        !!this.previewImageModalUrl() ||
        this.isChatCameraModalOpen();
      if (anyModalOpen) {
        this.scrollLock.lock('dm-modal');
      } else {
        this.scrollLock.unlock('dm-modal');
      }
    });

    effect(() => {
      const convId = this.activeConversation()?.id || null;
      const messages = this.dmService.activeMessages();
      const count = messages.length;
      const latestId = count > 0 ? messages[count - 1].id : null;

      const convChanged = convId !== this.lastTrackedConvId;
      const messageAddedOrUpdated =
        count > this.lastTrackedMessageCount ||
        (latestId !== null && latestId !== this.lastTrackedMessageId);

      this.lastTrackedConvId = convId;
      this.lastTrackedMessageCount = count;
      this.lastTrackedMessageId = latestId;

      if (convId && (convChanged || messageAddedOrUpdated)) {
        this.scrollToBottom();
      }
    });
  }

  readonly filterTabs: { key: InboxFilter; label: string }[] = [
    { key: 'ALL', label: 'Todos' },
    { key: 'UNREAD', label: 'No leídos' },
    { key: 'ADOPTIONS', label: 'Adopciones' },
    { key: 'ALERTS', label: 'Alertas' },
  ];

  readonly currentUserId = computed(
    () => this.authService.currentUser()?.id || '',
  );

  readonly activeConversation = computed(() =>
    this.dmService.activeConversation(),
  );

  readonly filteredConversations = computed(() => {
    const list = this.dmService.conversations();
    const filter = this.activeFilter();
    const q = this.searchQuery().trim().toLowerCase();

    return list.filter((conv) => {
      if (filter === 'UNREAD' && conv.unreadCount === 0) return false;
      if (
        filter === 'ADOPTIONS' &&
        conv.contextType !== 'PET' &&
        conv.contextType !== 'ADOPTION_REQUEST' &&
        conv.contextType !== 'FOLLOWUP'
      ) {
        return false;
      }
      if (filter === 'ALERTS' && conv.contextType !== 'LOST_REPORT') {
        return false;
      }

      if (!q) return true;
      return (
        conv.otherParticipant.fullName.toLowerCase().includes(q) ||
        (conv.contextTitle && conv.contextTitle.toLowerCase().includes(q)) ||
        (conv.lastMessageText && conv.lastMessageText.toLowerCase().includes(q))
      );
    });
  });

  readonly smartIcebreakers = computed(() => {
    const conv = this.activeConversation();
    const ctxType = conv?.contextType;
    const title = conv?.contextTitle || 'tu publicación';

    if (ctxType === 'PET' || ctxType === 'ADOPTION_REQUEST') {
      return [
        `Hola, me interesa ${title}. ¿Sigue disponible?`,
        'Contamos con espacio seguro y patio bardeado.',
        '¿Podemos agendar una visita para conocerlo(a)?',
        'Estoy de acuerdo con el protocolo de adopción responsable.',
      ];
    }
    if (ctxType === 'LOST_REPORT') {
      return [
        `Hola, tengo información sobre ${title}.`,
        'Le tomé una fotografía para confirmar si se trata de la mascota.',
        'Puedo apoyar con resguardo temporal o traslado.',
        'Vivo cerca de la zona y estaré pendiente.',
      ];
    }
    return [
      'Hola, te escribo desde Huellitas Dolores Hidalgo.',
      '¿Me podrías compartir más información, por favor?',
      '¿En qué horario podemos platicar?',
      'También podemos coordinar por llamada o WhatsApp.',
    ];
  });

  ngOnInit(): void {
    this.scrollLock.lock('dm-page', 'viewport');
    const draft = this.dmService.pendingContextDraft();

    this.dmService.loadConversations().subscribe({
      next: () => {
        if (draft && draft.recipientId) {
          this.dmService.pendingContextDraft.set(null);
          this.pendingMessageContext.set(draft);
          if (draft.prefilledDraft) {
            this.messageText.set(draft.prefilledDraft);
          }

          this.dmService.startOrGetConversation(draft).subscribe({
            next: (res) => {
              if (res?.data) {
                this.selectConversation(res.data);
              }
            },
            error: () => {
              this.toast.error('No se pudo abrir la conversación con este perfil.');
            },
          });
        } else {
          const convIdParam = this.route.snapshot.queryParamMap.get('convId');
          const list = this.dmService.conversations();
          if (convIdParam) {
            const target = list.find((c) => c.id === convIdParam);
            if (target) {
              this.selectConversation(target, true);
              return;
            }
          }
          this.mobileView.set('LIST');
          this.dmService.activeConversation.set(null);
        }
      },
    });

    this.activeChatPollingHandle = setInterval(() => {
      const currentConv = this.activeConversation();
      if (
        currentConv &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        this.dmService.loadMessages(currentConv.id, true).subscribe();
      }
    }, 5000);
  }

  ngOnDestroy(): void {
    this.stopChatCameraStream();
    this.scrollLock.unlock('dm-modal');
    this.scrollLock.unlock('dm-page', 'viewport');
    if (this.activeChatPollingHandle) {
      clearInterval(this.activeChatPollingHandle);
      this.activeChatPollingHandle = null;
    }
    this.dmService.activeConversation.set(null);
  }

  selectConversation(conv: DirectConversation, switchMobile = true): void {
    const previousId = this.dmService.activeConversation()?.id;
    if (previousId !== conv.id) {
      this.dmService.activeMessages.set([]);
      this.showQuickReplies.set(false);
    }
    this.dmService.activeConversation.set(conv);
    if (switchMobile) {
      this.mobileView.set('CHAT');
    }
    this.dmService.loadMessages(conv.id).subscribe({
      next: () => this.scrollToBottom(),
    });
  }

  backToInboxOnMobile(): void {
    this.mobileView.set('LIST');
    this.dmService.activeConversation.set(null);
    this.showQuickReplies.set(false);
  }

  canSendMessage(): boolean {
    if (this.isSending() || this.isUploadingPhoto()) return false;
    return (
      this.messageText().trim().length > 0 || !!this.attachmentPreviewUrl()
    );
  }

  onEnterPress(event: Event): void {
    const ke = event as KeyboardEvent;
    if (!ke.shiftKey) {
      event.preventDefault();
      this.sendCurrentMessage();
    }
  }

  useIcebreaker(text: string): void {
    this.showQuickReplies.set(false);
    this.messageText.set(text);
    this.sendCurrentMessage();
  }

  sendCurrentMessage(): void {
    const conv = this.activeConversation();
    if (!conv || !this.canSendMessage()) return;

    const text = this.messageText().trim();
    const attachment = this.attachmentPreviewUrl();
    const ctx = this.pendingMessageContext();

    this.messageText.set('');
    this.attachmentPreviewUrl.set(null);
    this.pendingMessageContext.set(null);
    this.isSending.set(true);

    this.dmService
      .sendMessage(conv.id, {
        content: text || undefined,
        attachmentUrl: attachment || undefined,
        contextType: ctx?.contextType,
        contextId: ctx?.contextId,
        contextTitle: ctx?.contextTitle,
        contextSubtitle: ctx?.contextSubtitle,
        contextImageUrl: ctx?.contextImageUrl,
        contextTargetUrl: ctx?.contextTargetUrl,
      })
      .subscribe({
        next: () => {
          this.isSending.set(false);
          this.scrollToBottom();
        },
        error: () => {
          this.isSending.set(false);
          this.toast.error('No se pudo enviar el mensaje. Intenta de nuevo.');
        },
      });

    this.scrollToBottom();
  }

  onChatPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.uploadChatAttachmentFile(file, () => {
      input.value = '';
    });
  }

  private uploadChatAttachmentFile(file: File, onDone?: () => void): void {
    this.isUploadingPhoto.set(true);
    this.imageUpload.uploadImage(file, 'messages').subscribe({
      next: (url) => {
        this.attachmentPreviewUrl.set(url);
        this.isUploadingPhoto.set(false);
        onDone?.();
      },
      error: () => {
        this.isUploadingPhoto.set(false);
        this.toast.error('No se pudo subir la imagen adjunta.');
        onDone?.();
      },
    });
  }

  openChatCameraModal(): void {
    this.isChatCameraModalOpen.set(true);
    void this.startChatCameraStream();
  }

  closeChatCameraModal(): void {
    this.stopChatCameraStream();
    this.isChatCameraModalOpen.set(false);
  }

  async startChatCameraStream(): Promise<void> {
    return this.chatCamera.start('chatLiveCameraVideo');
  }

  stopChatCameraStream(): void {
    this.chatCamera.stop();
  }

  toggleChatCameraFacingMode(): void {
    this.chatCamera.toggleFacingMode('chatLiveCameraVideo');
  }

  async captureChatPhotoFromStream(): Promise<void> {
    const file = await this.chatCamera.captureToFile(
      'chatLiveCameraVideo',
      'chat-camara',
    );
    if (!file) {
      this.toast.warning('La cámara aún se está iniciando, intenta en un segundo.');
      return;
    }
    this.closeChatCameraModal();
    this.uploadChatAttachmentFile(file);
  }

  onMessageImageLoad(): void {
    this.scrollToBottom();
  }

  deleteOwnMessage(msg: DirectMessage): void {
    this.dmService.deleteMessage(msg.id).subscribe({
      next: () => this.toast.info('Mensaje eliminado'),
    });
  }

  openDirectoryModal(): void {
    this.showDirectoryModal.set(true);
    this.searchDirectory('');
  }

  searchDirectory(query: string): void {
    this.dmService.getDirectoryUsers(query).subscribe({
      next: (res) => {
        this.directoryUsers.set(res?.data || []);
      },
    });
  }

  startChatWithDirectoryUser(person: DirectParticipant): void {
    this.showDirectoryModal.set(false);
    this.dmService
      .startOrGetConversation({
        recipientId: person.id,
        contextType: 'PROFILE',
        contextTitle: `Contacto directo con ${person.fullName}`,
        contextWhatsappPhone: person.phone || undefined,
      })
      .subscribe({
        next: (res) => {
          if (res?.data) {
            this.selectConversation(res.data, true);
          }
        },
      });
  }

  hasNavigableContext(ctx?: {
    contextType?: string | null;
    contextId?: string | null;
    contextTargetUrl?: string | null;
  } | null): boolean {
    return !!this.resolveContextPublicationUrl(ctx);
  }

  resolveContextPublicationUrl(ctx?: {
    contextType?: string | null;
    contextId?: string | null;
    contextTargetUrl?: string | null;
  } | null): string | null {
    if (!ctx) return null;

    if (ctx.contextType === 'LOST_REPORT' && ctx.contextId) {
      const cleanId = ctx.contextId.startsWith('lost-')
        ? ctx.contextId
        : `lost-${ctx.contextId}`;
      return `/publicacion/${cleanId}`;
    }

    if (
      (ctx.contextType === 'PET' || ctx.contextType === 'ADOPTION_REQUEST') &&
      ctx.contextId
    ) {
      const cleanPetId = ctx.contextId.replace(/^pet-/, '');
      return `/adopciones/${cleanPetId}`;
    }

    if (ctx.contextTargetUrl && ctx.contextTargetUrl.trim() && ctx.contextTargetUrl.trim() !== '/') {
      const raw = ctx.contextTargetUrl.trim();
      try {
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
          const parsed = new URL(raw);
          if (typeof window !== 'undefined' && parsed.origin !== window.location.origin) {
            return null;
          }
          return sanitizeInternalPath(`${parsed.pathname}${parsed.search}${parsed.hash}`, '') || null;
        }
      } catch {
        return null;
      }
      return sanitizeInternalPath(raw, '') || null;
    }

    const activeConv = this.activeConversation();
    if (activeConv && ctx !== activeConv) {
      if (activeConv.contextType === 'LOST_REPORT' && activeConv.contextId) {
        const cleanId = activeConv.contextId.startsWith('lost-')
          ? activeConv.contextId
          : `lost-${activeConv.contextId}`;
        return `/publicacion/${cleanId}`;
      }
      if (
        (activeConv.contextType === 'PET' ||
          activeConv.contextType === 'ADOPTION_REQUEST') &&
        activeConv.contextId
      ) {
        const cleanPetId = activeConv.contextId.replace(/^pet-/, '');
        return `/adopciones/${cleanPetId}`;
      }
    }

    return null;
  }

  openContextPublication(
    ctx?: {
      contextType?: string | null;
      contextId?: string | null;
      contextTargetUrl?: string | null;
    } | null,
    event?: Event,
  ): void {
    if (event) {
      event.stopPropagation();
    }
    const targetUrl = this.resolveContextPublicationUrl(ctx);
    if (!targetUrl) return;
    this.router.navigateByUrl(targetUrl);
  }

  getActiveConversationWhatsAppPhone(): string | null {
    const conv = this.activeConversation();
    if (!conv) return null;
    return conv.contextWhatsappPhone || conv.otherParticipant.phone || null;
  }

  getActiveConversationWhatsAppUrl(): string {
    const conv = this.activeConversation();
    const rawPhone = this.getActiveConversationWhatsAppPhone() || '';
    const topic = conv?.contextTitle
      ? ` sobre «${conv.contextTitle}»`
      : '';
    const msg = `Hola ${conv?.otherParticipant.fullName || ''}, te escribo desde Huellitas Unidas Dolores Hidalgo${topic}`;
    return buildWhatsAppUrl(rawPhone, msg);
  }

  getRoleLabel(role?: string): string {
    return formatActorRoleLabel(role, 'Comunidad DH');
  }

  shouldShowDateDivider(index: number): boolean {
    const messages = this.dmService.activeMessages();
    const current = messages[index];
    if (!current?.createdAt) return false;
    const currentDay = getMessageDayKey(current.createdAt);
    if (!currentDay) return false;
    if (index === 0) return true;
    const previousDay = getMessageDayKey(messages[index - 1]?.createdAt);
    return currentDay !== previousDay;
  }

  getMessageDateLabel(dateStr?: string): string {
    return formatMessageDateDivider(dateStr);
  }

  getTimeAgo(dateStr?: string): string {
    return formatRelativeTimeShort(dateStr, 'compact');
  }

  private scrollToBottom(): void {
    if (typeof window === 'undefined') return;
    const applyScroll = () => {
      const el = this.messagesScrollContainer?.nativeElement;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    };
    requestAnimationFrame(() => applyScroll());
    setTimeout(() => applyScroll(), 50);
    setTimeout(() => applyScroll(), 160);
  }
}
