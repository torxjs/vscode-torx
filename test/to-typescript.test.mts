import assert from "node:assert/strict";
import { test } from "node:test";

import typescript from "typescript";

import { toTypeScript } from "../src/to-typescript.ts";
import { TypeChecker } from "../src/type-checker.ts";

const lines = (...text: string[]) => text.join("\n");
const withoutSpace = (text: string) => text.replace(/\s+/g, "");

const VARIABLE = 7;
const PARAMETER = 6;
const READONLY = 8;

test("turns a template into complete TypeScript", () => {
   const template = lines(
      "@{ const a = 1; // x",
      "}",
      "@if (a) {",
      "<p>@a.b me@@b.c</p>",
      "} else {",
      "@/ @no",
      "@(a)",
      "}",
   );
   const expected = "export {}; const a = 1; // x \n; if (a) { a.b; } else { (a); };";

   assert.equal(withoutSpace(toTypeScript(template).code), withoutSpace(expected));
});

test("knows where each piece of code came from", () => {
   const template = "<p>@name</p>";
   const { code, toTemplateIndex } = toTypeScript(template);

   assert.equal(toTemplateIndex(code.indexOf("name"), 4), template.indexOf("name"));
   assert.equal(toTemplateIndex(0, 6), undefined);
});

test("reads code in a block that is still being typed", () => {
   assert.match(toTypeScript("@if (a) {\n@b").code, /if \(a\) \{\s*b/);
   assert.match(toTypeScript("@if (a\n@b").code, /b/);
});

test("finds what names refer to across control blocks", () => {
   const template = lines(
      "@{ const size = 1; }",
      "@function dot(r: number) {",
      "@(r)",
      "}",
      "@if (size > 2) { @size @unknown }",
   );
   const checker = new TypeChecker(typescript);

   const names = checker.findNames("/test.svg.torx", template).map(({ start, length, type, modifiers }) => {
      const isReadonly = (modifiers & READONLY) > 0;

      return { name: template.slice(start, start + length), type, isReadonly };
   });

   const named = (name: string) => names.filter((token) => token.name === name);

   checker.dispose();

   assert.equal(named("size").length, 3);
   assert.ok(named("size").every(({ type, isReadonly }) => type === VARIABLE && isReadonly));
   assert.ok(named("r").every(({ type }) => type === PARAMETER));
   assert.equal(named("r").length, 2);
   assert.deepEqual(named("unknown"), []);
});
