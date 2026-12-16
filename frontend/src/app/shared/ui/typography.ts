import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';

export type TypographyVariant =
  | 'display'
  | 'headline'
  | 'title'
  | 'body-lg'
  | 'body'
  | 'label-lg'
  | 'label'
  | 'label-sm'
  | 'mono';

/**
 * Canonical Epictenes Sanctuary Typography component (Stitch: components/typography.html).
 */
@Component({
  selector: 'app-sanctuary-text',
  standalone: true,
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #content><ng-content /></ng-template>
    @switch (variant()) {
      @case ('display') {
        <h1 class="text-display-lg-mobile sm:text-display-lg text-on-surface text-balance">
          <ng-container [ngTemplateOutlet]="content" />
        </h1>
      }
      @case ('headline') {
        <h2 class="text-headline-md text-on-surface text-balance">
          <ng-container [ngTemplateOutlet]="content" />
        </h2>
      }
      @case ('title') {
        <h3 class="text-title-md text-on-surface">
          <ng-container [ngTemplateOutlet]="content" />
        </h3>
      }
      @case ('body-lg') {
        <p class="text-body-lg text-on-surface text-pretty max-w-prose">
          <ng-container [ngTemplateOutlet]="content" />
        </p>
      }
      @case ('body') {
        <p class="text-body-md text-on-surface-variant text-pretty max-w-prose">
          <ng-container [ngTemplateOutlet]="content" />
        </p>
      }
      @case ('label-lg') {
        <span class="text-label-lg text-on-surface">
          <ng-container [ngTemplateOutlet]="content" />
        </span>
      }
      @case ('label') {
        <span class="text-label-md text-on-surface-variant">
          <ng-container [ngTemplateOutlet]="content" />
        </span>
      }
      @case ('label-sm') {
        <span class="text-label-sm text-on-surface-variant">
          <ng-container [ngTemplateOutlet]="content" />
        </span>
      }
      @case ('mono') {
        <span class="text-mono-md text-on-surface-variant tabular-nums">
          <ng-container [ngTemplateOutlet]="content" />
        </span>
      }
    }
  `,
})
export class SanctuaryText {
  readonly variant = input<TypographyVariant>('body');
}
