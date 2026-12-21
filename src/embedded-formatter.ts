import * as vscode from "vscode";

const SCHEME = "torx-code";
const TYPESCRIPT_EXTENSION = "vscode.typescript-language-features";
const HTML_EXTENSION = "vscode.html-language-features";

/** Asks an installed formatter for its changes to a virtual file. */
type RequestEdits = (document: vscode.TextDocument) => Promise<Edits>;
type Edits = vscode.TextEdit[] | undefined;

/**
 * Formats the languages inside a template with the formatters installed in VS Code.
 * The code is offered as a virtual file beside the template, so project settings apply to it.
 */
export class EmbeddedFormatter implements vscode.TextDocumentContentProvider, vscode.Disposable {
   private readonly registration = vscode.workspace.registerTextDocumentContentProvider(SCHEME, this);
   private readonly contents = new Map<string, string>();
   private requestCount = 0;

   constructor() {
      // VS Code does not wait for a formatter that is still loading, so load them before the first save.
      // Each extension reports its own loading errors, and code is left as it is without a formatter.
      const formatters = [
         getChosenFormatter() ?? vscode.extensions.getExtension(TYPESCRIPT_EXTENSION),
         vscode.extensions.getExtension(HTML_EXTENSION),
      ];

      void Promise.allSettled(formatters.map((formatter) => formatter?.activate()));
   }

   provideTextDocumentContent(uri: vscode.Uri): string | undefined {
      return this.contents.get(uri.toString());
   }

   /**
    * Format a block statement, brackets included, with VS Code's built-in formatter,
    * or with the default formatter chosen for TypeScript.
    */
   async formatTypeScript(
      block: string,
      template: vscode.Uri,
      options: vscode.FormattingOptions,
   ): Promise<string | undefined> {
      const hasChosenFormatter = getChosenFormatter(template) !== undefined;

      return this.format(block, template, "ts", (document) =>
         hasChosenFormatter ? formatWithExtension(document, options) : formatWithBuiltIn(document, options),
      );
   }

   /**
    * Format HTML with VS Code's built-in formatter, which follows the `html.format` settings.
    */
   async formatHtml(
      html: string,
      template: vscode.Uri,
      options: vscode.FormattingOptions,
   ): Promise<string | undefined> {
      return this.format(html, template, "html", async (document) => {
         const edits = await formatWholeRange(document, options);

         // No answer means there is nothing to change, unless the formatter is off or still loading.
         return edits ?? (isHtmlFormatterReady(template) ? [] : undefined);
      });
   }

   dispose(): void {
      this.registration.dispose();
   }

   private async format(
      code: string,
      template: vscode.Uri,
      fileExtension: string,
      requestEdits: RequestEdits,
   ): Promise<string | undefined> {
      // A new path each time. The TypeScript service tells files apart by path alone, and would
      // otherwise answer with edits for the previous version of the code.
      const uri = template.with({
         scheme: SCHEME,
         path: `${template.path}.${this.requestCount++}.${fileExtension}`,
      });

      this.contents.set(uri.toString(), code);

      try {
         const document = await vscode.workspace.openTextDocument(uri);
         const edits = await requestEdits(document);

         return edits && applyEdits(document, edits);
      } finally {
         this.contents.delete(uri.toString());
      }
   }
}

/** Get the extension set as the default formatter for TypeScript, unless it is built in or not installed. */
function getChosenFormatter(template?: vscode.Uri): vscode.Extension<unknown> | undefined {
   const settings = vscode.workspace.getConfiguration("editor", { uri: template, languageId: "typescript" });
   const id = settings.get<string | null>("defaultFormatter");
   const isBuiltIn = !id || id.startsWith("vscode.");

   return isBuiltIn ? undefined : vscode.extensions.getExtension(id);
}

function isHtmlFormatterReady(template: vscode.Uri): boolean {
   const isActive = vscode.extensions.getExtension(HTML_EXTENSION)?.isActive ?? false;
   const isEnabled = vscode.workspace.getConfiguration("html.format", template).get<boolean>("enable", true);

   return isActive && isEnabled;
}

/** VS Code cannot be asked for a formatter by name. It uses the first extension that offers one. */
async function formatWithExtension(document: vscode.TextDocument, options: vscode.FormattingOptions): Promise<Edits> {
   return vscode.commands.executeCommand<Edits>("vscode.executeFormatDocumentProvider", document.uri, options);
}

/** The built-in HTML formatter answers requests for a range, even when that covers the whole file. */
async function formatWholeRange(document: vscode.TextDocument, options: vscode.FormattingOptions): Promise<Edits> {
   const end = document.positionAt(document.getText().length);
   const wholeDocument = new vscode.Range(document.positionAt(0), end);

   return vscode.commands.executeCommand<Edits>(
      "vscode.executeFormatRangeProvider",
      document.uri,
      wholeDocument,
      options,
   );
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
