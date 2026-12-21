import { endOfBrackets, endOfLine, endOfTorxComment } from "./code-blocks.ts";

/** A piece of Torx in a template, from its `@` symbol to `end`. */
export type TorxNode = InlineNode | ControlNode;

interface InlineNode {
   kind: "expression" | "code" | "comment" | "line-comment";
   start: number;
   end: number;
}

/** A control block with all of its branches: `@if (a) { ... } else { ... }`. */
interface ControlNode {
   kind: "control";
   start: number;
   end: number;
   branches: Branch[];
}

/** One header with its content: `@if (a) { ... }` or `else { ... }`. */
export interface Branch {
   /** Index of the header, such as `@if` or `else`. */
   start: number;
   /** Index just past the opening bracket. */
   contentStart: number;
   /** Index of the closing bracket. */
   contentEnd: number;
   nodes: TorxNode[];
}

interface Content {
   nodes: TorxNode[];
   end: number;
}

const CONTROL_PATTERN = /@(?:if|for|while|function|try)\b/y;
const CONTINUATION_PATTERN = /\s*(?=(?:else|catch|finally)[\s({])/y;
const NAME_PATTERN = /@[A-Za-z_$][\w$]*/y;
const MEMBER_PATTERN = /\??\.[A-Za-z_$][\w$]*/y;
const CALL_PATTERN = /(?:\?\.)?(?=[([])/y;

/**
 * Find the Torx syntax in a template, following the same rules as the Torx compiler.
 * Returns undefined when a bracket is never closed.
 */
export function parseTorx(template: string): TorxNode[] | undefined {
   return parseContent(template, 0, false)?.nodes;
}

/** Read template text up to the bracket that closes its block, or to the end when it is not in a block. */
function parseContent(text: string, start: number, isBlock: boolean): Content | undefined {
   const nodes: TorxNode[] = [];
   let depth = 0;
   let index = start;

   while (index < text.length) {
      const char = text[index];

      if (char === "@") {
         const node = parseNode(text, index);

         if (!node) return undefined;

         if (node.end > index + 1) nodes.push(node);

         index = node.end;
      } else {
         if (isBlock && char === "}" && depth === 0) return { nodes, end: index };

         if (char === "{") depth++;
         if (char === "}") depth--;

         index++;
      }
   }

   return isBlock ? undefined : { nodes, end: index };
}

/** Read the Torx that starts at an `@` symbol. A symbol with no meaning ends right after itself. */
function parseNode(text: string, start: number): TorxNode | undefined {
   const next = text[start + 1];

   switch (next) {
      case "@":
         return { kind: "expression", start, end: start + 2 };
      case "/":
         return { kind: "line-comment", start, end: endOfLine(text, start) };
      case "*":
         return { kind: "comment", start, end: endOfTorxComment(text, start) };
      case "(":
      case "{": {
         const end = endOfBrackets(text, start + 1);
         const kind = next === "{" ? "code" : "expression";

         return end === undefined ? undefined : { kind, start, end };
      }
   }

   if (endOfMatch(CONTROL_PATTERN, text, start) !== undefined) return parseControl(text, start);

   const end = endOfExpression(text, start);

   return end === undefined ? undefined : { kind: "expression", start, end };
}

function parseControl(text: string, start: number): ControlNode | undefined {
   const branches: Branch[] = [];
   let branchStart: number | undefined = start;
   let end = start;

   while (branchStart !== undefined) {
      const branch = parseBranch(text, branchStart);

      if (!branch) return undefined;

      branches.push(branch);
      end = branch.contentEnd + 1;
      branchStart = endOfMatch(CONTINUATION_PATTERN, text, end);
   }

   return { kind: "control", start, end, branches };
}

function parseBranch(text: string, start: number): Branch | undefined {
   const headerStart = text.slice(start).search(/[({]/) + start;

   if (headerStart < start) return undefined;

   const hasCondition = text[headerStart] === "(";
   const conditionEnd = hasCondition ? endOfBrackets(text, headerStart) : headerStart;

   if (conditionEnd === undefined) return undefined;

   const openingBracket = text.indexOf("{", conditionEnd);

   if (openingBracket < 0) return undefined;

   const contentStart = openingBracket + 1;
   const content = parseContent(text, contentStart, true);

   if (!content) return undefined;

   return { start, contentStart, contentEnd: content.end, nodes: content.nodes };
}

/** Read a name with its members, such as `@list[0]?.name` or `@format(price)`. */
function endOfExpression(text: string, start: number): number | undefined {
   const nameEnd = endOfMatch(NAME_PATTERN, text, start);

   if (nameEnd === undefined) return start + 1;

   let end = nameEnd;

   while (true) {
      const memberEnd = endOfMatch(MEMBER_PATTERN, text, end);
      const bracket = endOfMatch(CALL_PATTERN, text, end);

      if (memberEnd !== undefined) {
         end = memberEnd;
      } else if (bracket !== undefined) {
         const closing = endOfBrackets(text, bracket);

         if (closing === undefined) return undefined;

         end = closing;
      } else {
         return end;
      }
   }
}

/** Match a sticky pattern at `start`, and return the index just past it. */
function endOfMatch(pattern: RegExp, text: string, start: number): number | undefined {
   pattern.lastIndex = start;

   return pattern.test(text) ? pattern.lastIndex : undefined;
}
