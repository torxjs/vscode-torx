import * as vscode from "vscode";

import { TypeChecker } from "./type-checker.ts";

/** What TypeScript can say about a name, in the order of its own numbering. */
const NAME_TYPES = [
   "class",
   "enum",
   "interface",
   "namespace",
   "typeParameter",
   "type",
   "parameter",
   "variable",
   "enumMember",
   "property",
   "function",
   "method",
];

const NAME_MODIFIERS = ["declaration", "static", "async", "readonly", "defaultLibrary", "local"];

export const NAME_LEGEND = new vscode.SemanticTokensLegend(NAME_TYPES, NAME_MODIFIERS);

/**
 * Colors names by what they refer to, as VS Code does in TypeScript files.
 */
export class NameColorProvider implements vscode.DocumentSemanticTokensProvider, vscode.Disposable {
   private checker: Promise<TypeChecker> | undefined;

   private readonly closeListener = vscode.workspace.onDidCloseTextDocument(async (document) => {
      const checker = await this.checker;

      checker?.forget(document.uri.path);
   });

   async provideDocumentSemanticTokens(document: vscode.TextDocument): Promise<vscode.SemanticTokens> {
      // TypeScript is large, so it is loaded the first time it is needed.
      this.checker ??= import("typescript").then(({ default: typescript }) => new TypeChecker(typescript));

      const checker = await this.checker;
      const tokens = new vscode.SemanticTokensBuilder();
      const names = checker.findNames(document.uri.path, document.getText());

      for (const { start, length, type, modifiers } of names) {
         const { line, character } = document.positionAt(start);

         tokens.push(line, character, length, type, modifiers);
      }

      return tokens.build();
   }

   async dispose(): Promise<void> {
      this.closeListener.dispose();

      const checker = await this.checker;

      checker?.dispose();
   }
}
