import assert from "node:assert/strict";
import { test } from "node:test";

import { findCodeBlocks } from "../src/code-blocks.ts";
import { formatTemplate } from "../src/format-template.ts";

const markup = { indent: "   ", formatsMarkup: true };
const lines = (...text: string[]) => text.join("\n");
const unavailable = async () => undefined;

function codeBlocks(template: string): string[] {
   return findCodeBlocks(template).map(({ start, end }) => template.slice(start, end));
}

test("finds a code block past brackets in strings, comments and template literals", () => {
   const block = lines("{", "   // don't stop at }", "   const a = '}' + `}${{ b: '`' }.b}`;", "   /* } */", "}");

   assert.deepEqual(codeBlocks(`@${block}\n<p>}</p>`), [block]);
});

test("ignores escaped symbols, Torx comments and expressions", () => {
   assert.deepEqual(codeBlocks("a@@{b} @/ @{c}\n@* @* @{d} *@ @{e} *@ @({ f: 1 }) @{g}"), ["{g}"]);
});

test("finds a code block inside a control block", () => {
   assert.deepEqual(codeBlocks("@if (x) {\n@{ y }\n}"), ["{ y }"]);
});

test("replaces a code block with the formatted code and keeps the text around it", async () => {
   const result = await formatTemplate("@{\na\n}\nB @a\n", markup, async () => "{\n   $&a\n}\n");

   assert.equal(result, "@{\n   $&a\n}\nB @a\n");
});

test("formats a nested code block at its own depth", async () => {
   const received: string[] = [];
   const template = lines("<g>", "@{", "a", "}", "</g>");

   const result = await formatTemplate(template, markup, async (code) => {
      received.push(code);

      return lines("{", "   {", "      a;", "   }", "}", "");
   });

   assert.deepEqual(received, [lines("{", "{", "a", "}", "}")]);
   assert.equal(result, lines("<g>", "   @{", "      a;", "   }", "</g>"));
});

test("leaves code exactly as written when it cannot be formatted", async () => {
   const template = lines("@{", "  oops(", "}", "<p>)</p>");

   assert.equal(await formatTemplate("@{\n  a = \n      1\n}\n", markup, unavailable), "@{\n  a = \n      1\n}\n");
   assert.equal(await formatTemplate(template, { ...markup, formatsMarkup: false }, unavailable), template);
});

test("formats only the code when indentation around it carries meaning", async () => {
   const yaml = lines("a:", "  b: 1", "@if (x) {", "  c: 2", "}");

   const result = await formatTemplate(`@{\nx\n}\n${yaml}`, { indent: "  ", formatsMarkup: false }, async () => "{\n  x;\n}\n");

   assert.equal(result, `@{\n  x;\n}\n${yaml}`);
});
