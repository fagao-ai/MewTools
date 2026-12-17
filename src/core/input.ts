import type { InputRef } from "nsh";
import { inputFocusTick } from "./state";

let searchInput: InputRef | null = null;

export function registerSearchInput(ref: InputRef | null): void {
  searchInput = ref;
}

export function focusSearchInput(): void {
  searchInput?.focus();
}

export function requestSearchFocus(): void {
  inputFocusTick.update((tick) => tick + 1);
}
