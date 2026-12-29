import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BRAND_CONFIG } from '../../core/constants/brand.constants';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <!-- Hero del Proyecto -->
      <section class="liquid-glass rounded-3xl p-6 sm:p-10 shadow-lg border border-slate-200/80 dark:border-slate-800 relative overflow-hidden">
        <div class="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div class="space-y-3 max-w-2xl">
            <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              Sobre {{ brand.name }}
            </span>
            <h1 class="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Una mano amiga para los animales de {{ brand.city }}
            </h1>
            <p class="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong>{{ brand.name }}</strong> nació con una idea sencilla: reunir en un solo lugar a vecinos, rescatistas, refugios y veterinarios de la Cuna de la Independencia Nacional para que encontrar un hogar responsable, buscar una mascota perdida o pedir ayuda cuando un animalito está en peligro sea mucho más fácil y seguro.
            </p>
          </div>

          <button
            type="button"
            (click)="goBack()"
            class="self-start md:self-center px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-bold text-xs shadow-sm transition-colors whitespace-nowrap cursor-pointer"
          >
            {{ navHistory.getBackLabel('← Volver al Muro Principal') }}
          </button>
        </div>

        <!-- 3 Pilares del Proyecto -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-7 pt-6 border-t border-slate-200/70 dark:border-slate-800/70">
          <div class="p-4 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div class="w-9 h-9 rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
              </svg>
            </div>
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Adopciones con cuidado</h3>
            <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Acompañamos cada adopción paso a paso —con plática previa, visita, acuerdo responsable y seguimiento— para que cada mascota llegue a una familia que de verdad la quiera.
            </p>
          </div>

          <div class="p-4 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div class="w-9 h-9 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                <path d="M12 9v4" />
                <path d="M12 17h.01" />
              </svg>
            </div>
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Apoyo entre vecinos</h3>
            <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Cuando una mascota se pierde o aparece herida en alguna colonia de Dolores Hidalgo, todos podemos sumar ojos, ubicación en el mapa y carteles listos para compartir.
            </p>
          </div>

          <div class="p-4 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <div class="w-9 h-9 rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-300 flex items-center justify-center">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <h3 class="text-sm font-bold text-slate-900 dark:text-white">Cuidado y confianza</h3>
            <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Un espacio para llevar la cartilla y el historial de tus mascotas, conocer clínicas aliadas y mantener una comunidad respetuosa y libre de estafas.
            </p>
          </div>
        </div>
      </section>

      <!-- Equipo -->
      <section class="liquid-glass rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-200/80 dark:border-slate-800/80 space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span class="text-[11px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
              Hecho con cariño y trabajo constante
            </span>
            <h2 class="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Quiénes hacen posible Huellitas
            </h2>
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Un proyecto local hecho entre amigos, desde Dolores Hidalgo, Guanajuato
          </p>
        </div>

        <!-- Foto del Equipo (Opcional si existe /devs/equipo.jpg) -->
        @if (!hideTeamPhoto()) {
          <div class="rounded-2xl overflow-hidden border border-emerald-500/30 bg-slate-100 dark:bg-slate-900/70 shadow-md">
            <img
              src="/devs/equipo.jpg"
              alt="Samael y Diego - Creadores y colaboradores de Huellitas"
              (error)="hideTeamPhoto.set(true)"
              class="w-full max-h-80 object-cover"
            />
          </div>
        }

        <div class="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
          <!-- Card Principal: Samael -->
          <article class="md:col-span-7 p-6 rounded-3xl bg-gradient-to-br from-emerald-500/12 via-teal-500/8 to-transparent border-2 border-emerald-500/40 shadow-lg flex flex-col justify-between gap-4">
            <div class="flex flex-col sm:flex-row items-center sm:items-start gap-5">
              <div class="w-28 h-28 rounded-3xl overflow-hidden bg-gradient-to-tr from-emerald-400 via-teal-500 to-cyan-500 p-1 shadow-lg shadow-emerald-500/20 flex-shrink-0">
                @if (!hideSamaelPhoto()) {
                  <img
                    src="/devs/samael.jpg"
                    alt="Samael - Creador e impulsor de Huellitas"
                    (error)="hideSamaelPhoto.set(true)"
                    class="w-full h-full object-cover rounded-[20px]"
                  />
                } @else {
                  <div class="w-full h-full rounded-[20px] bg-white dark:bg-slate-900 flex flex-col items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <span class="text-3xl font-black">S</span>
                    <span class="text-[9px] font-bold uppercase tracking-wider mt-0.5">Huellitas</span>
                  </div>
                }
              </div>

              <div class="text-center sm:text-left space-y-2 flex-1">
                <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500 text-slate-950 shadow-sm">
                    <svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 2.5l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.39l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.5z" />
                    </svg>
                    <span>Creador e impulsor del proyecto</span>
                  </span>
                </div>
                <h3 class="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  Samael
                </h3>
                <p class="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  Idea original, diseño y desarrollo principal
                </p>
                <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Huellitas nació de las ganas de aportar algo útil y real para los animales y vecinos de Dolores Hidalgo. Samael lleva el rumbo del proyecto y se encarga del diseño, las funciones de adopción y reportes, el cuidado de la seguridad y las mejoras constantes para que la plataforma sea clara, confiable y fácil de usar para todos.
                </p>
              </div>
            </div>

            <div class="flex flex-wrap gap-1.5 pt-3 border-t border-emerald-500/20 text-[10px] font-bold">
              <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">Idea y Visión</span>
              <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">Diseño y Experiencia</span>
              <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">Seguridad Comunitaria</span>
            </div>
          </article>

          <!-- Card Colaborador: Diego -->
          <article class="md:col-span-5 p-6 rounded-3xl bg-white/75 dark:bg-slate-900/65 border border-slate-200 dark:border-slate-800 shadow-md flex flex-col justify-between gap-4">
            <div class="flex flex-col items-center text-center space-y-3">
              <div class="w-24 h-24 rounded-3xl overflow-hidden bg-gradient-to-tr from-sky-500 to-indigo-500 p-1 shadow-md flex-shrink-0">
                @if (!hideDiegoPhoto()) {
                  <img
                    src="/devs/diego.jpg"
                    alt="Diego - Colaborador y creador inicial de mensajería"
                    (error)="hideDiegoPhoto.set(true)"
                    class="w-full h-full object-cover rounded-[20px]"
                  />
                } @else {
                  <div class="w-full h-full rounded-[20px] bg-white dark:bg-slate-900 flex flex-col items-center justify-center text-sky-600 dark:text-sky-400">
                    <span class="text-2xl font-black">D</span>
                    <span class="text-[9px] font-bold uppercase tracking-wider mt-0.5">Amigo</span>
                  </div>
                }
              </div>

              <div class="space-y-1.5">
                <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                  Colaborador clave
                </span>
                <h3 class="text-lg font-black text-slate-900 dark:text-white">
                  Diego
                </h3>
                <p class="text-xs font-bold text-slate-600 dark:text-slate-400">
                  Creador inicial de mensajería y apoyo al proyecto
                </p>
                <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Un amigo y parte importante de esta historia. Diego construyó la primera versión de la mensajería directa para que adoptantes, rescatistas y vecinos pudieran platicar sin salir de Huellitas, además de aportar ideas, pruebas y apoyo para sacar adelante la plataforma.
                </p>
              </div>
            </div>

            <div class="flex flex-wrap justify-center gap-1.5 pt-3 border-t border-slate-200/70 dark:border-slate-800 text-[10px] font-bold">
              <span class="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">Mensajería Inicial</span>
              <span class="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">Colaboración</span>
              <span class="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">Aporte Comunitario</span>
            </div>
          </article>
        </div>

        <p class="text-center text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/60 dark:border-slate-800/70 leading-relaxed">
          Más allá de quienes la programamos, <strong>{{ brand.name }}</strong> la hacen real los rescatistas, refugios, veterinarias y vecinos de Dolores Hidalgo que cada día comparten una publicación, cuidan un animalito o abren las puertas de su casa.
        </p>
      </section>
    </div>
  `,
})
export class AboutComponent {
  brand = BRAND_CONFIG;
  navHistory = inject(NavigationHistoryService);
  hideTeamPhoto = signal(false);
  hideSamaelPhoto = signal(false);
  hideDiegoPhoto = signal(false);

  goBack(): void {
    this.navHistory.goBack(['/']);
  }
}
