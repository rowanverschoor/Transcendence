import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from './core/auth.service';
import { FriendsPanel } from './features/friends/friends-panel/friends-panel';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FriendsPanel],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: { '(document:click)': 'closeFriendsOnOutsideClick($event)' },
})
export class App {
  protected auth = inject(AuthService);
  protected friendsOpen = signal(false);
  private dock = viewChild<ElementRef<HTMLElement>>('dock');

  // composedPath() is fixed when the click happens, so a click on an element
  // that gets removed from the panel right away still counts as inside.
  protected closeFriendsOnOutsideClick(event: MouseEvent): void {
    const dock = this.dock()?.nativeElement;
    if (this.friendsOpen() && dock && !event.composedPath().includes(dock))
      this.friendsOpen.set(false);
  }
}
