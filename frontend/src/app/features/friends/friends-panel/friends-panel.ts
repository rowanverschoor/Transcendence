import { Component } from "@angular/core";
import { FriendsList } from "../friends-list/friends-list";

@Component({
  imports: [FriendsList],
  selector: "app-friends-panel",
  styleUrl: "./friends-panel.scss",
  templateUrl: "./friends-panel.html",
})
export class FriendsPanel {}
