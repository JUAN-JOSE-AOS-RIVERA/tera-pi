import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/services/theme.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  // Eagerly initializes ThemeService so stored Evening/Sunlit & text scale tokens apply on boot.
  protected readonly theme = inject(ThemeService);
}
