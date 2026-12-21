/** Position of a code block's brackets in a template. */
export interface CodeBlock {
   /** Index of the opening bracket. */
   start: number;
   /** Index just past the closing bracket. */
   end: number;
}

const QUOTES = ["'", '"'];
const OPEN_BRACKETS = ["(", "[", "{"];
const CLOSE_BRACKETS = [")", "]", "}"];

/**
 * Find every `@{ ... }` in a template, ignoring escaped `@@` and Torx comments.
 */
export function findCodeBlocks(template: string): CodeBlock[] {
   const blocks: CodeBlock[] = [];
   let index = template.indexOf("@");

   while (index >= 0) {
      const next = template[index + 1];
      let end = index + 1;

      if (next === "@") {
         end = index + 2;
      } else if (next === "/") {
         end = endOfLine(template, index);
      } else if (next === "*") {
         end = endOfTorxComment(template, index);
      } else if (next === "(" || next === "{") {
         const start = index + 1;
         const closing = endOfBrackets(template, start);

         if (closing !== undefined) {
            end = closing;

            if (next === "{") blocks.push({ start, end });
         }
      }

      index = template.indexOf("@", end);
   }

   return blocks;
}

/**
 * Get the index just past the bracket that closes the one at `start`, reading the text as TypeScript.
 */
export function endOfBrackets(text: string, start: number): number | undefined {
   let depth = 0;
   let index = start;

   while (index < text.length) {
      const char = text[index];
      const isLineComment = text.startsWith("//", index);
      const isBlockComment = text.startsWith("/*", index);

      if (isLineComment) {
         index = endOfLine(text, index);
      } else if (isBlockComment) {
         const close = text.indexOf("*/", index + 2);

         if (close < 0) return undefined;

         index = close + 2;
      } else if (QUOTES.includes(char)) {
         index = endOfString(text, index);
      } else if (char === "`") {
         const end = endOfTemplateLiteral(text, index);

         if (end === undefined) return undefined;

         index = end;
      } else {
         if (OPEN_BRACKETS.includes(char)) depth++;
         if (CLOSE_BRACKETS.includes(char)) depth--;

         index++;

         if (depth === 0) return index;
      }
   }

   return undefined;
}

function endOfString(text: string, start: number): number {
   const quote = text[start];
   let index = start + 1;

   while (index < text.length && text[index] !== quote && text[index] !== "\n") {
      index += text[index] === "\\" ? 2 : 1;
   }

   return index + 1;
}

function endOfTemplateLiteral(text: string, start: number): number | undefined {
   let index = start + 1;

   while (index < text.length) {
      if (text[index] === "`") return index + 1;

      if (text[index] === "\\") {
         index += 2;
      } else if (text.startsWith("${", index)) {
         const end = endOfBrackets(text, index + 1);

         if (end === undefined) return undefined;

         index = end;
      } else {
         index++;
      }
   }

   return undefined;
}

export function endOfLine(text: string, start: number): number {
   const newline = text.indexOf("\n", start);

   return newline < 0 ? text.length : newline;
}

/** Torx comments nest, so `@* a @* b *@ c *@` is a single comment. */
export function endOfTorxComment(text: string, start: number): number {
   let depth = 1;
   let index = start + 2;

   while (index < text.length && depth > 0) {
      if (text.startsWith("@*", index)) {
         depth++;
         index += 2;
      } else if (text.startsWith("*@", index)) {
         depth--;
         index += 2;
      } else {
         index++;
      }
   }

   return index;
}
