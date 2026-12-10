import { Component, inject, resource } from "@angular/core";
import { RouterLink } from "@angular/router";
import { AuthService } from "../../../core/auth.service";
import { FriendsService } from "../../../core/friends.service";

@Component({
  imports: [RouterLink],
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
}