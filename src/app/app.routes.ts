import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { UserRole } from './core/models/user.model';
import { DEFAULT_ROBOTS, NOINDEX_ROBOTS, SeoMetadata } from './core/services/seo.service';

const seo = (data: Partial<SeoMetadata>): { seo: Partial<SeoMetadata> } => ({ seo: data });

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: seo({
      title: 'Huellitas Unidas DH — Adopción y Mascotas Perdidas en Dolores Hidalgo',
      description:
        'Adopción responsable de perros y gatos, reporte de mascotas perdidas y rescate animal en Dolores Hidalgo, Guanajuato. Únete a Huellitas Unidas DH.',
      canonicalPath: '/',
      robots: DEFAULT_ROBOTS,
      ogType: 'website',
    }),
    loadComponent: () =>
      import('./features/feed/community-feed.component').then((m) => m.CommunityFeedComponent),
  },
  {
    path: 'adopciones',
    data: seo({
      title: 'Adopción Responsable en Dolores Hidalgo | Huellitas Unidas DH',
      description:
        'Explora perros y gatos en adopción responsable en Dolores Hidalgo, Guanajuato. Conoce sus historias, vacunas y solicita una adopción segura.',
      canonicalPath: '/adopciones',
      robots: DEFAULT_ROBOTS,
      ogType: 'website',
    }),
    loadComponent: () =>
      import('./features/feed/community-feed.component').then((m) => m.CommunityFeedComponent),
  },
  {
    path: 'adopciones/:id',
    data: seo({
      title: 'Ficha de Adopción | Huellitas Unidas DH',
      description:
        'Conoce a esta mascota en adopción responsable en Dolores Hidalgo, Guanajuato y ayuda compartiendo o enviando tu solicitud.',
      robots: DEFAULT_ROBOTS,
      ogType: 'article',
    }),
    loadComponent: () =>
      import('./features/pets/pet-public-detail/pet-public-detail.component').then(
        (m) => m.PetPublicDetailComponent,
      ),
  },
  {
    path: 'publicacion/:id',
    data: seo({
      title: 'Publicación Comunitaria | Huellitas Unidas DH',
      description:
        'Reporte ciudadano de mascota perdida, encontrada o en resguardo en Dolores Hidalgo, Guanajuato.',
      robots: DEFAULT_ROBOTS,
      ogType: 'article',
    }),
    loadComponent: () =>
      import('./features/feed/community-feed.component').then((m) => m.CommunityFeedComponent),
  },
  {
    path: 'perdidas',
    data: seo({
      title: 'Mascotas Perdidas y Encontradas en Dolores Hidalgo | Huellitas Unidas DH',
      description:
        'Consulta y publica alertas de perros y gatos extraviados, encontrados o heridos en Dolores Hidalgo, Guanajuato.',
      canonicalPath: '/perdidas',
      robots: DEFAULT_ROBOTS,
      ogType: 'website',
    }),
    loadComponent: () =>
      import('./features/feed/community-feed.component').then((m) => m.CommunityFeedComponent),
  },
  {
    path: 'mapa',
    data: seo({
      title: 'Mapa de Reportes y Avistamientos en Dolores Hidalgo | Huellitas Unidas DH',
      description:
        'Mapa interactivo con reportes de mascotas perdidas, animales heridos y puntos de avistamiento en tiempo real en Dolores Hidalgo, Guanajuato.',
      canonicalPath: '/mapa',
      robots: DEFAULT_ROBOTS,
      ogType: 'website',
    }),
    loadComponent: () =>
      import('./features/map/community-map.component').then((m) => m.CommunityMapComponent),
  },
  {
    path: 'aliados',
    data: seo({
      title: 'Aliados Veterinarios y Tiendas en Dolores Hidalgo | Huellitas Unidas DH',
      description:
        'Directorio de clínicas veterinarias, estéticas caninas y comercios aliados que apoyan la adopción responsable en Dolores Hidalgo, Guanajuato.',
      canonicalPath: '/aliados',
      robots: DEFAULT_ROBOTS,
      ogType: 'website',
    }),
    loadComponent: () =>
      import('./features/allies/allies-directory.component').then((m) => m.AlliesDirectoryComponent),
  },
  {
    path: 'nosotros',
    data: seo({
      title: 'Nosotros | Huellitas Unidas DH',
      description:
        'Conoce la misión comunitaria de Huellitas Unidas DH y a las personas que impulsan el rescate y la adopción responsable en Dolores Hidalgo.',
      canonicalPath: '/nosotros',
      robots: DEFAULT_ROBOTS,
      ogType: 'website',
    }),
    loadComponent: () =>
      import('./features/about/about.component').then((m) => m.AboutComponent),
  },
  {
    path: 'notificaciones',
    canActivate: [authGuard],
    data: seo({
      title: 'Notificaciones | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/notifications/notifications.component').then(
        (m) => m.NotificationsComponent,
      ),
  },
  {
    path: 'mensajes',
    canActivate: [authGuard],
    data: seo({
      title: 'Mensajes | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/messages/direct-messages.component').then(
        (m) => m.DirectMessagesComponent,
      ),
  },
  {
    path: 'verificacion',
    canActivate: [authGuard],
    data: seo({
      title: 'Verificación de Adoptante | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/adoptions/adopter-verification/adopter-verification.component').then(
        (m) => m.AdopterVerificationComponent,
      ),
  },
  {
    path: 'mis-adopciones',
    canActivate: [authGuard],
    data: seo({
      title: 'Mis Adopciones | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/adoptions/my-adoptions/my-adoptions.component').then(
        (m) => m.MyAdoptionsComponent,
      ),
  },
  {
    path: 'panel-rescatista',
    canActivate: [authGuard],
    data: seo({
      title: 'Panel de Rescatista | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/adoptions/rescuer-dashboard/rescuer-dashboard.component').then(
        (m) => m.RescuerDashboardComponent,
      ),
  },
  {
    path: 'panel-rescatista/solicitud/:id',
    canActivate: [authGuard],
    data: seo({
      title: 'Evaluación de Solicitud | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/adoptions/adoption-evaluation-detail/adoption-evaluation-detail.component').then(
        (m) => m.AdoptionEvaluationDetailComponent,
      ),
  },
  {
    path: 'auth/login',
    data: seo({
      title: 'Iniciar Sesión | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'auth/register',
    data: seo({
      title: 'Crear Cuenta | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'auth/forgot-password',
    data: seo({
      title: 'Recuperar Contraseña | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password.component').then(
        (m) => m.ForgotPasswordComponent,
      ),
  },
  {
    path: 'auth/reset-password',
    data: seo({
      title: 'Restablecer Contraseña | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password.component').then(
        (m) => m.ResetPasswordComponent,
      ),
  },
  {
    path: 'perfil',
    canActivate: [authGuard],
    data: seo({
      title: 'Mi Perfil | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/profile/profile.component').then((m) => m.ProfileComponent),
  },
  {
    path: 'perfil/:id',
    data: seo({
      title: 'Perfil Comunitario | Huellitas Unidas DH',
      description: 'Perfil comunitario en Huellitas Unidas DH.',
      robots: 'noindex, follow',
      ogType: 'profile',
    }),
    loadComponent: () =>
      import('./features/profile/public-profile/public-profile.component').then(
        (m) => m.PublicProfileComponent,
      ),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    data: seo({
      title: 'Panel | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'admin',
    canActivate: [authGuard, roleGuard([UserRole.ADMIN])],
    data: seo({
      title: 'Administración | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/admin/admin.component').then((m) => m.AdminComponent),
  },
  {
    path: 'groups',
    canActivate: [authGuard],
    data: seo({
      title: 'Familias y Grupos | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    loadComponent: () =>
      import('./features/groups/groups.component').then((m) => m.GroupsComponent),
  },
  {
    path: 'pets',
    canActivate: [authGuard],
    data: seo({
      title: 'Mis Mascotas | Huellitas Unidas DH',
      robots: NOINDEX_ROBOTS,
    }),
    children: [
      {
        path: '',
        data: seo({
          title: 'Mis Mascotas | Huellitas Unidas DH',
          robots: NOINDEX_ROBOTS,
        }),
        loadComponent: () =>
          import('./features/pets/pet-list/pet-list.component').then((m) => m.PetListComponent),
      },
      {
        path: 'new',
        data: seo({
          title: 'Registrar Mascota | Huellitas Unidas DH',
          robots: NOINDEX_ROBOTS,
        }),
        loadComponent: () =>
          import('./features/pets/pet-form/pet-form.component').then((m) => m.PetFormComponent),
      },
      {
        path: 'edit/:id',
        data: seo({
          title: 'Editar Mascota | Huellitas Unidas DH',
          robots: NOINDEX_ROBOTS,
        }),
        loadComponent: () =>
          import('./features/pets/pet-form/pet-form.component').then((m) => m.PetFormComponent),
      },
      {
        path: ':id',
        data: seo({
          title: 'Expediente de Mascota | Huellitas Unidas DH',
          robots: NOINDEX_ROBOTS,
        }),
        loadComponent: () =>
          import('./features/pets/pet-detail/pet-detail.component').then(
            (m) => m.PetDetailComponent,
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
