import { expect, test } from "nsh/test";
import {
  matchesFilesCommand,
  matchesOverCommand,
  matchesRegexCommand,
} from "./command_match";

const files = [
  { path: "/tmp/a.png", name: "a.png", isDirectory: false, isFile: true },
  { path: "/tmp/b.jpg", name: "b.jpg", isDirectory: false, isFile: true },
];

test("files commands filter count, type, extension and name", () => {
  expect(matchesFilesCommand(files, {})).toBe(true);
  expect(matchesFilesCommand(files, { extensions: ["png"], maxLength: 1 })).toBe(false);
  expect(matchesFilesCommand([files[0]], { extensions: ["png"], maxLength: 1 })).toBe(true);
  expect(matchesFilesCommand(files, { extensions: ["png"], minLength: 2 })).toBe(false);
  expect(matchesFilesCommand(files, { fileType: "directory" })).toBe(false);
  expect(matchesFilesCommand(files, { match: "/^a\\./i" })).toBe(false);
  expect(matchesFilesCommand([files[0]], { match: "/^a\\./i" })).toBe(true);
  expect(matchesFilesCommand(files, { match: "png" })).toBe(false);
  expect(matchesFilesCommand([files[0]], { match: "png" })).toBe(true);
});

test("over commands respect length and exclude rules", () => {
  expect(matchesOverCommand("hello", {})).toBe(true);
  expect(matchesOverCommand("", {})).toBe(false);
  expect(matchesOverCommand("hi", { minLength: 3 })).toBe(false);
  expect(matchesOverCommand("hello world", { maxLength: 5 })).toBe(false);
  expect(matchesOverCommand("https://example.com", { exclude: "^https?://" })).toBe(false);
  expect(matchesOverCommand("plain text", { exclude: "^https?://" })).toBe(true);
});

test("regex commands support flags and length limits", () => {
  expect(matchesRegexCommand("12345", { match: "/^\\d+$/", minLength: 3 })).toBe(true);
  expect(matchesRegexCommand("12", { match: "/^\\d+$/", minLength: 3 })).toBe(false);
  expect(matchesRegexCommand("ABC", { match: "/^abc$/i" })).toBe(true);
  expect(matchesRegexCommand("abc", { match: "[" })).toBe(false);
});
