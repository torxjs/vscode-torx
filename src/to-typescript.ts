import { type TorxNode, parseTorx } from "./torx-syntax.ts";

/** TypeScript copied from a template, which remembers where each part came from. */
export interface TypeScriptCopy {
   code: string;
   /** Get the template index of a piece of code, or undefined if it is not in the template. */
   toTemplateIndex(start: number, length: number): number | undefined;
}

/** Text that is the same in the template and the code. */
interface SharedText {
   codeStart: number;
   templateStart: number;
   length: number;
}

/** Makes the code a module, so its names do not clash with globals such as `name`. */
const MODULE_MARKER = "export {};\n";

/** A line break first, in case the code before it ends with a line comment. */
const STATEMENT_END = "\n;\n";

/**
 * Turn a template into complete TypeScript by leaving out the text between its code.
 * For example, `@if (a) { <p>@b</p> }` becomes `if (a) { b; }`.
 */
export function toTypeScript(template: string): TypeScriptCopy {
   const shared: SharedText[] = [];
   let code = MODULE_MARKER;

   const copy = (start: number, end: number) => {
      shared.push({ codeStart: code.length, templateStart: start, length: end - start });
      code += template.slice(start, end);
   };

   const addNodes = (nodes: TorxNode[]) => {
      for (const node of nodes) {
         const isEscape = template.startsWith("@@", node.start);

         if (node.kind === "comment" || node.kind === "line-comment" || isEscape) continue;

         if (node.kind === "control") {
            for (const { start, contentStart, nodes: content } of node.branches) {
               const headerStart = template[start] === "@" ? start + 1 : start;

               copy(headerStart, contentStart);
               code += "\n";
               addNodes(content);
               code += "}\n";
            }
         } else if (node.kind === "code") {
            copy(node.start + 2, node.end - 1);
         } else {
            copy(node.start + 1, node.end);
         }

         code += STATEMENT_END;
      }
   };

   addNodes(parseTorx(template, { allowsUnclosed: true }) ?? []);

   return {
      code,
      toTemplateIndex(start, length) {
         const text = shared.find(({ codeStart, length: size }) => {
            const isInside = start >= codeStart && start + length <= codeStart + size;

            return isInside;
         });

         return text && text.templateStart + start - text.codeStart;
      },
   };
}
