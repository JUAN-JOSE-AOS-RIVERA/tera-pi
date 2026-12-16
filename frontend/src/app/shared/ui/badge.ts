import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';

export type BadgeVariant = 'numeric' | 'dot' | 'status';

/**
 * Canonical Epictenes Sanctuary Badge component (Stitch: components/badge.html).
 * Supports `numeric`, `dot`, and `status` variants.
 */
@Component({
  selector: 'app-sanctuary-badge',
  standalone: true,
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #content><ng-content /></ng-template>
    @switch (variant()) {
      @case ('numeric') {
        <span
          role="status"
          data-component-type="badge"
          data-component-variant="numeric"
          class="inline-flex items-center justify-center min-w-[20px] h-5 px-gutter-xs rounded-full bg-primary text-on-primary text-label-sm tabular-nums"
        >
          <ng-container [ngTemplateOutlet]="content" />
        </span>
      }
      @case ('dot') {
        <span
          role="status"
          data-component-type="badge"
          data-component-variant="dot"
          [attr.aria-label]="ariaLabel() || 'Active voice session'"
          class="inline-block w-2.5 h-2.5 rounded-full bg-secondary"
        ></span>
      }
      @default {
        <span
          role="status"
          data-component-type="badge"
          data-component-variant="status"
          class="inline-flex items-center gap-gutter-sm rounded-full bg-secondary-container text-on-secondary-container px-gutter-md py-gutter-xs text-label-md"
        >
          <span class="w-2 h-2 rounded-full bg-secondary" aria-hidden="true"></span>
          <ng-container [ngTemplateOutlet]="content" />
        </span>
      }
    }
  `,
})
export class SanctuaryBadge {
  readonly variant = input<BadgeVariant>('status');
  readonly ariaLabel = input<string>('');
}
