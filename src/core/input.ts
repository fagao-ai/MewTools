import type { InputRef } from "nsh";
import { inputFocusTick } from "./state";

let searchInput: InputRef | null = null;

export function registerSearchInput(ref: InputRef | null): void {
  searchInput = ref;
}

export function focusSearchInput(): void {
  searchInput?.focus();
}

export function blurSearchInput(): void {
  searchInput?.blur();
}

export function selectSearchInput(length: number): void {
  searchInput?.setSelection(0, Math.max(0, length));
}

export function requestSearchFocus(): void {
  inputFocusTick.update((tick) => tick + 1);
}
