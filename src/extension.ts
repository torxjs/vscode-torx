import * as vscode from "vscode";

import { formatTemplate } from "./format-template.ts";
import { TypeScriptFormatter } from "./typescript-formatter.ts";

/** Indentation carries meaning in these languages, so only their code blocks are formatted. */
const INDENTED_LANGUAGES = ["yaml-torx"];

export function activate(context: vscode.ExtensionContext): void {
   const { languages } = context.extension.packageJSON.contributes as { languages: { id: string }[] };
   const languageIds = languages.map((language) => language.id);
   const typeScriptFormatter = new TypeScriptFormatter();

   const formatter = vscode.languages.registerDocumentFormattingEditProvider(languageIds, {
      async provideDocumentFormattingEdits(document, options) {
         const text = document.getText();
         const template = text.replaceAll("\r\n", "\n");
         const indent = options.insertSpaces ? " ".repeat(options.tabSize) : "\t";
         const formatsMarkup = !INDENTED_LANGUAGES.includes(document.languageId);

         const formatted = await formatTemplate(template, { indent, formatsMarkup }, (code) =>
            typeScriptFormatter.format(code, document.uri, options),
         );

         if (formatted === template) return [];

         const wholeDocument = new vscode.Range(document.positionAt(0), document.positionAt(text.length));

         return [vscode.TextEdit.replace(wholeDocument, formatted)];
      },
   });

   context.subscriptions.push(typeScriptFormatter, formatter);
}
