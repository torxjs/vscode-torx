import { type Branch, type TorxNode, parseTorx } from "./torx-syntax.ts";

/** Formats HTML. Resolves to undefined when it cannot be formatted. */
export type FormatHtml = (html: string) => Promise<string | undefined>;

/** Characters reserved for private use, so they mark stand-ins without clashing with real text. */
const MARK_START = "\uE000";
const MARK_END = "\uE001";
const BLOCK_TAG = "torxblock";

/** Whitespace is part of the image in these files, so moving it could change how they look. */
const KEEPS_WHITESPACE = /xml:space\s*=\s*["']preserve/;

const COMPLETE_MARKUP =
   /<!--[^]*?-->|<(style|script)\b[^]*?<\/\1\s*>|<(?!style\b|script\b)[a-z/!?](?:"[^"]*"|'[^']*'|[^"'>])*>/gi;

/**
 * Format the SVG in a template with an HTML formatter, which cannot read Torx.
 * Each piece of Torx is swapped for a tag, comment or word that takes its place while formatting.
 * Returns undefined when that cannot be done without changing more than whitespace.
 */
export async function formatSvg(template: string, formatHtml: FormatHtml): Promise<string | undefined> {
   const hasReservedText = [MARK_START, MARK_END, BLOCK_TAG].some((text) => template.includes(text));

   if (hasReservedText || KEEPS_WHITESPACE.test(template)) return undefined;

   const nodes = parseTorx(template);

   if (!nodes) return undefined;

   const standIns = new StandIns(template, nodes);
   const formatted = await formatHtml(standIns.html);

   if (formatted === undefined) return undefined;

   const [leadingSpace] = template.match(/^\s*/) ?? [""];
   const [trailingSpace] = template.match(/\s*$/) ?? [""];
   const restored = standIns.restore(formatted.trim());

   if (restored === undefined) return undefined;

   const result = leadingSpace + restored + trailingSpace;
   const isSameContent = withoutWhitespace(result) === withoutWhitespace(template);

   return isSameContent ? result : undefined;
}

class StandIns {
   /** The template with its Torx swapped out. */
   html = "";

   private readonly template: string;
   private readonly pieces: { text: string; endsLine: boolean }[] = [];
   private readonly headers: { text: string; continuesLine: boolean }[] = [];

   /** Everything in `html` before this index is known to be complete tags and text. */
   private completeUntil = 0;

   constructor(template: string, nodes: TorxNode[]) {
      this.template = template;
      this.addContent(nodes, 0, template.length);
   }

   /** Swap the Torx back in. Returns undefined if a line comment would swallow the text after it. */
   restore(formatted: string): string | undefined {
      const blockPattern = new RegExp(`(</${BLOCK_TAG}\\d+>)?(\\s*)<(/?)${BLOCK_TAG}(\\d+)>`, "g");
      const piecePattern = new RegExp(`(<!--)?${MARK_START}(\\d+)${MARK_END}(?:-->)?(?=([^\\n]*))`, "g");

      let isSafe = true;

      const withBlocks = formatted.replace(blockPattern, (_, previous, space, slash, index) => {
         const { text, continuesLine } = this.headers[Number(index)];
         const before = previous ? "}" : "";

         if (slash) return `${before}${space}}`;

         return `${before}${continuesLine ? " " : space}${text}`;
      });

      const restored = withBlocks.replace(piecePattern, (_, _comment, index, restOfLine) => {
         const { text, endsLine } = this.pieces[Number(index)];

         if (endsLine && restOfLine.trim() !== "") isSafe = false;

         return text;
      });

      return isSafe ? restored : undefined;
   }

   private addContent(nodes: TorxNode[], start: number, end: number): void {
      let position = start;

      for (const node of nodes) {
         this.html += this.template.slice(position, node.start);
         this.addNode(node);

         position = node.end;
      }

      this.html += this.template.slice(position, end);
   }

   private addNode(node: TorxNode): void {
      const { template } = this;
      const isAlone = isOnOwnLines(template, node.start, node.end) && this.isBetweenTags();

      if (node.kind === "control" && isAlone && node.branches.every((branch) => isMultiline(template, branch))) {
         this.addBranches(node.branches);

         return;
      }

      const text = template.slice(node.start, node.end);
      const mark = this.addPiece(text, node.kind === "line-comment");
      const staysOnOwnLine = isAlone && node.kind !== "expression";

      this.html += staysOnOwnLine ? `<!--${mark}-->` : mark;
   }

   private addBranches(branches: Branch[]): void {
      branches.forEach((branch, position) => {
         const previousEnd = branches[position - 1]?.contentEnd ?? branch.start;
         const isFirst = position === 0;
         const continuesLine = !isFirst && !this.template.slice(previousEnd, branch.start).includes("\n");

         const index = this.headers.push({
            text: this.template.slice(branch.start, branch.contentStart),
            continuesLine,
         }) - 1;

         this.html += `${isFirst ? "" : "\n"}<${BLOCK_TAG}${index}>`;
         this.addContent(branch.nodes, branch.contentStart, branch.contentEnd);
         this.html += `</${BLOCK_TAG}${index}>`;
      });
   }

   /** Make a word as long as the text it stands in for, so the formatter wraps lines where it should. */
   private addPiece(text: string, endsLine: boolean): string {
      const index = this.pieces.push({ text, endsLine }) - 1;
      const digits = Math.max(1, text.length - MARK_START.length - MARK_END.length);

      return MARK_START + String(index).padStart(digits, "0") + MARK_END;
   }

   /** Check that the next piece is not inside a tag, comment, style or script. */
   private isBetweenTags(): boolean {
      const remaining = this.html.slice(this.completeUntil).replace(COMPLETE_MARKUP, "");
      const isBetweenTags = !/<[a-z/!?]/i.test(remaining);

      if (isBetweenTags) this.completeUntil = this.html.length;

      return isBetweenTags;
   }
}

function isOnOwnLines(text: string, start: number, end: number): boolean {
   const lineStart = text.lastIndexOf("\n", start - 1) + 1;
   const [restOfLine] = text.slice(end).split("\n", 1);

   return text.slice(lineStart, start).trim() === "" && restOfLine.trim() === "";
}

/** Check that a branch's content sits on lines of its own, apart from its brackets. */
function isMultiline(text: string, { contentStart, contentEnd }: Branch): boolean {
   const content = text.slice(contentStart, contentEnd);

   return /^[ \t]*\n/.test(content) && /\n[ \t]*$/.test(content);
}

function withoutWhitespace(text: string): string {
   return text.replace(/\s+/g, "");
}
