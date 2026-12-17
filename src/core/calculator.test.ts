import { expect, test } from "nsh/test";
import { evaluateExpression } from "./calculator";

test("calculator evaluates arithmetic with precedence", () => {
  expect(evaluateExpression("2 + 3 * 4")).toBe("14");
  expect(evaluateExpression("(2 + 3) * 4")).toBe("20");
  expect(evaluateExpression("2 ^ 3 ^ 2")).toBe("512");
  expect(evaluateExpression("-6 / 2")).toBe("-3");
});

test("calculator rejects non-math or invalid input", () => {
  expect(evaluateExpression("hello")).toBe(null);
  expect(evaluateExpression("1 / 0")).toBe(null);
  expect(evaluateExpression("2 +")).toBe(null);
  expect(evaluateExpression("42")).toBe(null);
});
