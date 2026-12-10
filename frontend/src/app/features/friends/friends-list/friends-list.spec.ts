import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { FriendsList } from "./friends-list";

describe("FriendsList", () => {
  let component: FriendsList;
  let fixture: ComponentFixture<FriendsList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FriendsList],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(FriendsList);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });
});
