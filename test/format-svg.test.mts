import assert from "node:assert/strict";
import { test } from "node:test";

import { formatSvg } from "../src/format-svg.ts";

const lines = (...text: string[]) => text.join("\n");

/** Stands in for the HTML formatter: one space between attributes, and no indentation. */
const tidy = async (html: string) => html.replace(/[ \t]+/g, " ").replace(/^ /gm, "");

test("formats attributes and puts the Torx back exactly as written", async () => {
   const template = lines("@if (a  > 1) {", '<g   id="@(b  ||  "c")"   x="@d[0].e"/>', "} else {", "<g/>", "}");
   const expected = lines("@if (a  > 1) {", '<g id="@(b  ||  "c")" x="@d[0].e"/>', "} else {", "<g/>", "}");

   assert.equal(await formatSvg(template, tidy), expected);
});

test("shows the formatter valid tags in place of control blocks", async () => {
   let received = "";

   await formatSvg(lines("@for (const x of [1]) {", '<g id="@x"/>', "}"), async (html) => (received = html));

   assert.match(received, /^<torxblock0>\n<g id="[^"@]+"\/>\n<\/torxblock0>$/);
});

test("keeps Torx inside tags and text as it is", async () => {
   const template = '<g @if (a) { id="on"   x="1" }>\n<text>@for (const n of  list) {<tspan>@n</tspan>}</text>\n</g>';

   assert.equal(await formatSvg(template, tidy), template);
});

test("keeps comments on their own lines, and gives up when one would swallow code", async () => {
   const template = lines("@/ about   <g>", "@* a", "   b *@", "<g/>");
   const joinLines = async (html: string) => html.replaceAll("\n", " ");

   assert.equal(await formatSvg(template, tidy), template);
   assert.equal(await formatSvg(template, joinLines), undefined);
});

test("gives up when more than whitespace would change", async () => {
   assert.equal(await formatSvg("<g>@a</g>", async (html) => html.toUpperCase()), undefined);
   assert.equal(await formatSvg("<g>@a</g>", async () => undefined), undefined);
});

test("gives up on unclosed blocks and on text that keeps its whitespace", async () => {
   assert.equal(await formatSvg("@if (a) {\n<g/>", tidy), undefined);
   assert.equal(await formatSvg('<svg xml:space="preserve"/>', tidy), undefined);
});
