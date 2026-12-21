import assert from "node:assert/strict";
import { test } from "node:test";

import { formatMarkup } from "../src/format-markup.ts";

const lines = (...text: string[]) => text.join("\n");

test("does not indent after an XML declaration", () => {
   const template = lines('<?xml version="1.0"?>', "   <a>", "<b/>", "   </a>");
   const expected = lines('<?xml version="1.0"?>', "<a>", "   <b/>", "</a>");

   assert.equal(formatMarkup(template, "   "), expected);
});
