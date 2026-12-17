import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

export type ButtonVariant = 'primary' | 'secondary' | 'icon' | 'caution';

/**
 * Canonical Epictenes Sanctuary Button component (Stitch: components/button.html).
 * Renders a native `<a routerLink>` when `routerLink` is provided (avoiding nested `<button>` inside `<a>`),
 * or a native `<button>` otherwise. Uses warm ochre for `caution` — strictly no red.
 */
@Component({
  selector: 'app-sanctuary-button',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink],
  styles: `
    a[data-component-variant],
    a[data-component-variant]:link,
    a[data-component-variant]:visited,
    a[data-component-variant]:hover {
      text-decoration: none;
    }
    a[data-component-variant='primary'],
    a[data-component-variant='primary']:link,
    a[data-component-variant='primary']:visited {
      color: var(--sanctuary-on-primary);
    }
    a[data-component-variant='primary']:hover:not([aria-disabled='true']) {
      color: var(--sanctuary-on-primary-container);
    }
    a[data-component-variant='secondary'],
    a[data-component-variant='secondary']:link,
    a[data-component-variant='secondary']:visited,
    a[data-component-variant='secondary']:hover:not([aria-disabled='true']) {
      color: var(--sanctuary-on-surface);
    }
    a[data-component-variant='caution'],
    a[data-component-variant='caution']:link,
    a[data-component-variant='caution']:visited,
    a[data-component-variant='caution']:hover:not([aria-disabled='true']) {
      color: var(--sanctuary-on-error-container);
    }
    a[data-component-variant='icon'],
    a[data-component-variant='icon']:link,
    a[data-component-variant='icon']:visited,
    a[data-component-variant='icon']:hover:not([aria-disabled='true']),
    a[aria-disabled='true'],
    a[aria-disabled='true']:link,
    a[aria-disabled='true']:visited,
    a[aria-disabled='true']:hover {
      color: var(--sanctuary-on-surface-variant);
    }
    a > span {
      color: inherit;
    }
  `,
  template: `
    <ng-template #content><ng-content /></ng-template>
    @if (routerLink()) {
      <a
        [routerLink]="disabled() ? null : routerLink()"
        [attr.aria-label]="ariaLabel() || null"
        [attr.aria-disabled]="disabled() ? 'true' : null"
        [attr.tabindex]="disabled() ? -1 : null"
        [attr.data-component-variant]="variant()"
        [class]="buttonClasses()"
      >
        @if (icon()) {
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">{{ icon() }}</span>
        }
        @if (variant() !== 'icon') {
          <span><ng-container [ngTemplateOutlet]="content" /></span>
        }
      </a>
    } @else {
      <button
        [type]="type()"
        [disabled]="disabled()"
        [attr.aria-label]="ariaLabel() || null"
        [attr.data-component-variant]="variant()"
        [class]="buttonClasses()"
        (click)="pressed.emit($event)"
      >
        @if (icon()) {
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">{{ icon() }}</span>
        }
        @if (variant() !== 'icon') {
          <span><ng-container [ngTemplateOutlet]="content" /></span>
        }
      </button>
    }
  `,
})
export class SanctuaryButton {
  readonly variant = input<ButtonVariant>('primary');
  readonly icon = input<string>('');
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly routerLink = input<string | readonly string[] | null>(null);
  readonly disabled = input<boolean>(false);
  readonly fullWidth = input<boolean>(false);
  readonly ariaLabel = input<string>('');
  readonly pressed = output<MouseEvent>();

  protected readonly buttonClasses = computed(() => {
    const base =
      'inline-flex items-center justify-center no-underline rounded-full transition-colors duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98]';
    const width = this.fullWidth() ? 'w-full' : '';

    if (this.disabled()) {
      const padding =
        this.variant() === 'icon'
          ? 'w-11 h-11'
          : 'px-gutter-xl py-gutter-md gap-gutter-sm text-label-lg';
      return `${base} ${padding} ${width} bg-surface-container-highest text-on-surface-variant visited:text-on-surface-variant cursor-not-allowed active:scale-100`;
    }

    switch (this.variant()) {
      case 'icon':
        return `${base} w-11 h-11 bg-surface-container-low text-on-surface-variant visited:text-on-surface-variant hover:bg-surface-container-high focus-visible:outline-primary cursor-pointer`;
      case 'secondary':
        return `${base} ${width} gap-gutter-sm px-gutter-xl py-gutter-md text-label-lg bg-surface-container text-on-surface visited:text-on-surface hover:text-on-surface border border-outline-variant hover:bg-surface-container-high focus-visible:outline-secondary cursor-pointer`;
      case 'caution':
        return `${base} ${width} gap-gutter-sm px-gutter-xl py-gutter-md text-label-lg bg-error-container text-on-error-container visited:text-on-error-container hover:text-on-error-container border border-error/40 hover:opacity-90 focus-visible:outline-error cursor-pointer`;
      case 'primary':
      default:
        return `${base} ${width} gap-gutter-sm px-gutter-xl py-gutter-md text-label-lg bg-primary text-on-primary visited:text-on-primary shadow-sm hover:bg-primary-container hover:text-on-primary-container focus-visible:outline-primary cursor-pointer`;
    }
  });
}
