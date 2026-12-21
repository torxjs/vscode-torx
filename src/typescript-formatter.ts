import * as vscode from "vscode";

const SCHEME = "torx-code";
const BUILT_IN_FORMATTER = "vscode.typescript-language-features";

/**
 * Formats TypeScript with VS Code's built-in formatter, or with the default formatter chosen for TypeScript.
 * The code is offered as a virtual TypeScript file beside the template, so project settings apply to it.
 */
export class TypeScriptFormatter implements vscode.TextDocumentContentProvider, vscode.Disposable {
   private readonly registration = vscode.workspace.registerTextDocumentContentProvider(SCHEME, this);
   private readonly contents = new Map<string, string>();
   private requestCount = 0;

   constructor() {
      // VS Code does not wait for a formatter that is still loading, so load it before the first save.
      // The extension reports its own loading errors, and code is left as it is without a formatter.
      const formatter = getChosenFormatter() ?? vscode.extensions.getExtension(BUILT_IN_FORMATTER);

      void Promise.allSettled([formatter?.activate()]);
   }

   provideTextDocumentContent(uri: vscode.Uri): string | undefined {
      return this.contents.get(uri.toString());
   }

   /**
    * Format a block statement, brackets included.
    */
   async format(block: string, template: vscode.Uri, options: vscode.FormattingOptions): Promise<string | undefined> {
      // A new path each time. The TypeScript service tells files apart by path alone, and would
      // otherwise answer with edits for the previous version of the code.
      const uri = template.with({
         scheme: SCHEME,
         path: `${template.path}.${this.requestCount++}.ts`,
      });

      this.contents.set(uri.toString(), block);

      try {
         const document = await vscode.workspace.openTextDocument(uri);
         const edits = getChosenFormatter(template)
            ? await formatWithExtension(uri, options)
            : await formatWithBuiltIn(document, options);

         return edits && applyEdits(document, edits);
      } finally {
         this.contents.delete(uri.toString());
      }
   }

   dispose(): void {
      this.registration.dispose();
   }
}

type Edits = vscode.TextEdit[] | undefined;

/** Get the extension set as the default formatter for TypeScript, unless it is built in or not installed. */
function getChosenFormatter(template?: vscode.Uri): vscode.Extension<unknown> | undefined {
   const settings = vscode.workspace.getConfiguration("editor", { uri: template, languageId: "typescript" });
   const id = settings.get<string | null>("defaultFormatter");
   const isBuiltIn = !id || id.startsWith("vscode.");

   return isBuiltIn ? undefined : vscode.extensions.getExtension(id);
}

/** VS Code cannot be asked for a formatter by name. It uses the first extension that offers one. */
async function formatWithExtension(uri: vscode.Uri, options: vscode.FormattingOptions): Promise<Edits> {
   return vscode.commands.executeCommand<Edits>("vscode.executeFormatDocumentProvider", uri, options);
}

/**
 * Asks for the formatting that follows typing a closing bracket, which covers the whole block.
 * An ordinary format request would go to an installed extension before the built-in formatter.
 */
async function formatWithBuiltIn(document: vscode.TextDocument, options: vscode.FormattingOptions): Promise<Edits> {
   const afterClosingBracket = document.positionAt(document.getText().length);

   return vscode.commands.executeCommand<Edits>(
      "vscode.executeFormatOnTypeProvider",
      document.uri,
      afterClosingBracket,
      "}",
      options,
   );
}

/** Apply edits from last to first, so earlier positions stay valid. */
function applyEdits(document: vscode.TextDocument, edits: vscode.TextEdit[]): string {
   const lastToFirst = [...edits].sort((a, b) => b.range.start.compareTo(a.range.start));

   return lastToFirst.reduce((text, edit) => {
      const start = document.offsetAt(edit.range.start);
      const end = document.offsetAt(edit.range.end);

      return text.slice(0, start) + edit.newText + text.slice(end);
   }, document.getText());
}
