import { Component, computed, input } from '@angular/core';
import { OrbStyle } from '../../core/services/theme.service';

/**
 * Central tactile breathing voice orb (DESIGN.md: 4000ms ease-in-out concentric rings).
 * Supports all 3 Stitch Aspect styles: `concentric`, `still-halo`, and `sage-core`.
 */
@Component({
  selector: 'app-voice-orb',
  standalone: true,
  template: `
    <div
      class="relative flex items-center justify-center select-none"
      [class]="containerSize()"
      role="img"
      [attr.aria-label]="active() ? 'Voice session active' : 'Voice sanctuary ready'"
    >
      @if (orbStyle() === 'concentric') {
        <div
          class="absolute inset-0 rounded-full bg-surface-container-low transition-colors duration-200"
          [class.animate-orb-ring]="active()"
        ></div>
        <div
          class="absolute inset-4 rounded-full bg-surface-variant/65 transition-colors duration-200"
          [class.animate-orb-ring]="active()"
        ></div>
      } @else if (orbStyle() === 'still-halo') {
        <div
          class="absolute inset-2 rounded-full border-2 border-secondary/50 bg-surface-container-low/70 transition-colors duration-200"
        ></div>
      }

      <div
        class="relative rounded-full flex items-center justify-center shadow-sm transition-colors duration-200"
        [class]="coreClasses()"
      >
        <span class="material-symbols-outlined" [class]="iconSize()" aria-hidden="true">
          graphic_eq
        </span>
      </div>
    </div>
  `,
})
export class VoiceOrb {
  readonly orbStyle = input<OrbStyle>('concentric');
  readonly active = input<boolean>(false);
  readonly size = input<'sm' | 'lg'>('lg');

  protected readonly containerSize = computed(() =>
    this.size() === 'sm' ? 'w-20 h-20' : 'w-44 h-44 sm:w-52 sm:h-52',
  );

  protected readonly iconSize = computed(() =>
    this.size() === 'sm' ? 'text-[22px]' : 'text-[36px]',
  );

  protected readonly coreClasses = computed(() => {
    const dim = this.size() === 'sm' ? 'w-11 h-11' : 'w-24 h-24 sm:w-28 sm:h-28';
    const tone = this.active()
      ? 'bg-primary text-on-primary animate-orb-core'
      : 'bg-primary-container text-on-primary-container';
    return `${dim} ${tone}`;
  });
}
