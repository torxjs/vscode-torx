import { type CodeBlock, findCodeBlocks } from "./code-blocks.ts";
import { formatMarkup } from "./format-markup.ts";
import { type FormatHtml, formatSvg } from "./format-svg.ts";

/** Formats TypeScript. Resolves to undefined when the code cannot be formatted. */
export type FormatCode = (code: string) => Promise<string | undefined>;

export interface FormatOptions {
   /** One level of indentation. */
   indent: string;
   /** Turn off when indentation outside code blocks carries meaning, as in YAML. */
   formatsMarkup: boolean;
   /** Formats the tags of an SVG template. Leave out for other languages. */
   formatHtml?: FormatHtml;
}

/**
 * Format a template: code blocks as TypeScript, SVG with an HTML formatter, and anything else by its brackets and tags.
 */
export async function formatTemplate(
   template: string,
   options: FormatOptions,
   formatCode: FormatCode,
): Promise<string> {
   const blocks = findCodeBlocks(template).filter((block) => isMultiline(template, block));
   const outline = replaceBlocks(template, blocks, (index) => placeholder(index));
   const markup = await formatOutline(outline, options);

   const code = await Promise.all(
      blocks.map(async (block, index) => {
         const original = template.slice(block.start, block.end);
         const depth = indentDepth(markup, placeholder(index), options.indent);

         if (depth === undefined) return original;

         return (await formatBlock(original, depth, formatCode)) ?? original;
      }),
   );

   return blocks.reduce((result, _, index) => result.replace(placeholder(index), () => code[index]), markup);
}

async function formatOutline(outline: string, options: FormatOptions): Promise<string> {
   if (!options.formatsMarkup) return outline;

   const svg = options.formatHtml && (await formatSvg(outline, options.formatHtml));

   return svg ?? formatMarkup(outline, options.indent);
}

function isMultiline(template: string, block: CodeBlock): boolean {
   return template.slice(block.start, block.end).includes("\n");
}

/** Stands in for a code block while the text around it is formatted. */
function placeholder(index: number): string {
   return `{torx-code-block-${index}}`;
}

function replaceBlocks(template: string, blocks: CodeBlock[], replacement: (index: number) => string): string {
   let result = "";
   let position = 0;

   blocks.forEach((block, index) => {
      result += template.slice(position, block.start) + replacement(index);
      position = block.end;
   });

   return result + template.slice(position);
}

/** Count the indentation levels before a code block, or return undefined if it does not start its line. */
function indentDepth(markup: string, blockPlaceholder: string, indent: string): number | undefined {
   const blockStart = markup.indexOf(blockPlaceholder);
   const lineStart = markup.lastIndexOf("\n", blockStart) + 1;
   const [, whitespace, before] = markup.slice(lineStart, blockStart).match(/^(\s*)(.*)$/) ?? [];

   if (before !== "@") return undefined;

   return Math.floor(whitespace.length / indent.length);
}

/**
 * Format a code block, brackets included, as a TypeScript block statement.
 * Nesting it as deep as it sits in the template lets the formatter indent it and measure its line width.
 */
async function formatBlock(block: string, depth: number, formatCode: FormatCode): Promise<string | undefined> {
   const nested = "{\n".repeat(depth) + block + "\n}".repeat(depth);
   const formatted = await formatCode(nested);

   if (formatted === undefined) return undefined;

   const lines = formatted.trim().split("\n");
   const wrapper = lines.slice(0, depth);
   const isWrapperIntact = wrapper.every((line) => line.trim() === "{");

   if (!isWrapperIntact) return undefined;

   return lines
      .slice(depth, lines.length - depth)
      .join("\n")
      .trimStart();
}
