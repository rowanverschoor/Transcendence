import { Component, inject, resource, signal } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { RouterLink } from "@angular/router";
import { ApiError } from "../../../core/api-error";
import { AuthService } from "../../../core/auth.service";
import { FriendsService } from "../../../core/friends.service";

@Component({
  imports: [NgTemplateOutlet, RouterLink],
  selector: "app-friends-list",
  styleUrl: "./friends-list.scss",
  templateUrl: "./friends-list.html",
})
export class FriendsList {
  protected auth = inject(AuthService);
  private friends = inject(FriendsService);

  // Keyed on the user id: logout or a user switch aborts the load and drops the data.
  protected lists = resource({
    params: () => this.auth.currentUser()?.id,
    loader: ({ abortSignal }) => this.friends.list(abortSignal),
  });

  protected busy = signal<string | null>(null); // id of the row being updated
  protected actionError = signal<string | null>(null);

  protected async act(p: { id: string; displayName: string }, action: "accept" | "decline" | "cancel" | "unfriend") {
    this.busy.set(p.id);
    this.actionError.set(null);
    try {
      await this.friends[action](p.displayName, new AbortController().signal);
    } catch (e) {
      // 409 = stale list; the reload below fixes it.
      if (!(e instanceof ApiError && e.status === 409))
        this.actionError.set("Something went wrong, try again.");
    } finally {
      this.busy.set(null);
      this.lists.reload();
    }
  }
}
