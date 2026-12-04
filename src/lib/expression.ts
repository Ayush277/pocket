/** A small calculator grammar. Input is parsed, never evaluated as code. */
const functions: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp,
  ln: Math.log, log: Math.log10, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
};
const trig = new Set(["sin", "cos", "tan"]);
const inverse = new Set(["asin", "acos", "atan"]);

export function evaluate(input: string, degrees = true) {
  const tokens = input.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "pi").replace(/√/g, "sqrt").match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|\S/gi) ?? [];
  let at = 0;
  let depth = 0;
  const peek = () => tokens[at]?.toLowerCase();
  const take = () => tokens[at++]?.toLowerCase();
  const fail = (): never => {
    throw new Error(at >= tokens.length ? "The expression is incomplete." : `Unexpected "${tokens[at]}".`);
  };
  function sum(): number {
    if (++depth > 100) throw new Error("Too many brackets.");
    let v = product();
    while (peek() === "+" || peek() === "-") v = take() === "+" ? v + product() : v - product();
    depth--;
    return v;
  }
  function product(): number {
    let v = unary();
    for (;;) {
      const t = peek();
      if (t === "*") take(), (v *= unary());
      else if (t === "/") take(), (v /= unary());
      else if (t === "mod") take(), (v %= unary());
      else if (t && /^(\(|[a-z])/.test(t)) v *= unary();
      else return v;
    }
  }
  function unary(): number {
    if (peek() === "-") return take(), -unary();
    if (peek() === "+") return take(), unary();
    return power();
  }
  function power(): number {
    const base = postfix();
    return peek() === "^" ? (take(), base ** unary()) : base;
  }
  function postfix(): number {
    let v = primary();
    for (;;) {
      if (peek() === "!") {
        take();
        if (!Number.isInteger(v) || v < 0 || v > 170) throw new Error("Factorial needs a whole number from 0 to 170.");
        let f = 1;
        for (let i = 2; i <= v; i++) f *= i;
        v = f;
      } else if (peek() === "%") take(), (v /= 100);
      else return v;
    }
  }
  function primary(): number {
    const t = peek();
    if (t === undefined) return fail();
    if (/^[\d.]/.test(t)) {
      const n = Number(take());
      return Number.isNaN(n) ? fail() : n;
    }
    if (t === "(") {
      take();
      const v = sum();
      if (peek() === ")") take();
      else if (peek() !== undefined) fail();
      return v;
    }
    if (t === "pi") return take(), Math.PI;
    if (t === "e") return take(), Math.E;
    if (functions[t]) {
      take();
      const v = unary();
      const out = functions[t](degrees && trig.has(t) ? (v * Math.PI) / 180 : v);
      return degrees && inverse.has(t) ? (out * 180) / Math.PI : out;
    }
    return fail();
  }
  const result = sum();
  if (at < tokens.length) fail();
  if (!Number.isFinite(result)) throw new Error("The result is not a finite number.");
  return Number(result.toPrecision(14));
}
