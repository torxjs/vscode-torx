import * as vscode from "vscode";

import { EmbeddedFormatter } from "./embedded-formatter.ts";
import { type FormatOptions, formatTemplate } from "./format-template.ts";
import { NAME_LEGEND, NameColorProvider } from "./name-colors.ts";

/** Indentation carries meaning in these languages, so only their code blocks are formatted. */
const INDENTED_LANGUAGES = ["yaml-torx"];

const SVG_LANGUAGE = "svg-torx";

export function activate(context: vscode.ExtensionContext): void {
   const { languages } = context.extension.packageJSON.contributes as { languages: { id: string }[] };
   const languageIds = languages.map((language) => language.id);
   const embeddedFormatter = new EmbeddedFormatter();

   const formatter = vscode.languages.registerDocumentFormattingEditProvider(languageIds, {
      async provideDocumentFormattingEdits(document, options) {
         const text = document.getText();
         const template = text.replaceAll("\r\n", "\n");
         const indent = options.insertSpaces ? " ".repeat(options.tabSize) : "\t";
         const isSvg = document.languageId === SVG_LANGUAGE;

         const formatOptions: FormatOptions = {
            indent,
            formatsMarkup: !INDENTED_LANGUAGES.includes(document.languageId),
            formatHtml: isSvg ? (html) => embeddedFormatter.formatHtml(html, document.uri, options) : undefined,
         };

         const formatted = await formatTemplate(template, formatOptions, (code) =>
            embeddedFormatter.formatTypeScript(code, document.uri, options),
         );

         if (formatted === template) return [];

         const wholeDocument = new vscode.Range(document.positionAt(0), document.positionAt(text.length));

         return [vscode.TextEdit.replace(wholeDocument, formatted)];
      },
   });

   const nameColorProvider = new NameColorProvider();

   const nameColors = vscode.languages.registerDocumentSemanticTokensProvider(
      languageIds,
      nameColorProvider,
      NAME_LEGEND,
   );

   context.subscriptions.push(embeddedFormatter, formatter, nameColorProvider, nameColors);
}
