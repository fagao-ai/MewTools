class ExpressionError extends Error {}

class ExpressionParser {
  private position = 0;

  constructor(private readonly source: string) {}

  parse(): number {
    const value = this.parseExpression();
    if (this.position !== this.source.length) throw new ExpressionError("unexpected input");
    return value;
  }

  private peek(): string {
    return this.source[this.position] ?? "";
  }

  private consume(character?: string): string {
    const current = this.peek();
    if (!current || (character && current !== character)) throw new ExpressionError("unexpected token");
    this.position += 1;
    return current;
  }

  private parseExpression(): number {
    let value = this.parseTerm();
    while (this.peek() === "+" || this.peek() === "-") {
      const operator = this.consume();
      const right = this.parseTerm();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  private parseTerm(): number {
    let value = this.parsePower();
    while (this.peek() === "*" || this.peek() === "/" || this.peek() === "%") {
      const operator = this.consume();
      const right = this.parsePower();
      if ((operator === "/" || operator === "%") && right === 0) throw new ExpressionError("division by zero");
      if (operator === "*") value *= right;
      else if (operator === "/") value /= right;
      else value %= right;
    }
    return value;
  }

  private parsePower(): number {
    const base = this.parseUnary();
    if (this.peek() === "^") {
      this.consume("^");
      return Math.pow(base, this.parsePower());
    }
    return base;
  }

  private parseUnary(): number {
    if (this.peek() === "+") {
      this.consume("+");
      return this.parseUnary();
    }
    if (this.peek() === "-") {
      this.consume("-");
      return -this.parseUnary();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const current = this.peek();
    if (current === "(") {
      this.consume("(");
      const value = this.parseExpression();
      this.consume(")");
      return value;
    }
    return this.parseNumber();
  }

  private parseNumber(): number {
    const start = this.position;
    let dots = 0;
    while (this.position < this.source.length) {
      const character = this.source[this.position];
      if (character === ".") {
        dots += 1;
        if (dots > 1) break;
        this.position += 1;
      } else if (character >= "0" && character <= "9") {
        this.position += 1;
      } else {
        break;
      }
    }
    if (this.position === start) throw new ExpressionError("number expected");
    const value = Number(this.source.slice(start, this.position));
    if (!Number.isFinite(value)) throw new ExpressionError("invalid number");
    return value;
  }
}

export function evaluateExpression(input: string): string | null {
  const expression = input
    .trim()
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\s+/g, "");
  if (!expression || !/[0-9]/.test(expression) || !/[+\-*/%^()]/.test(expression)) return null;
  if (!/^[0-9.+\-*/%^()]+$/.test(expression)) return null;
  try {
    const value = new ExpressionParser(expression).parse();
    if (!Number.isFinite(value)) return null;
    if (Number.isInteger(value)) return String(value);
    return String(Number(value.toPrecision(12)));
  } catch {
    return null;
  }
}
