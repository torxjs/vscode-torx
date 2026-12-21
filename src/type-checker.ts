import type ts from "typescript";

import { toTypeScript } from "./to-typescript.ts";

/** A name in a template, and what it refers to. */
export interface NameToken {
   start: number;
   length: number;
   /** Index in the types of NAME_LEGEND. */
   type: number;
   /** One bit for each modifier of NAME_LEGEND. */
   modifiers: number;
}

interface VirtualFile {
   code: string;
   version: number;
}

type TypeScript = typeof ts;

/**
 * Asks TypeScript what the names in templates refer to.
 */
export class TypeChecker {
   private readonly files = new Map<string, VirtualFile>();
   private readonly typescript: TypeScript;
   private readonly service: ts.LanguageService;

   constructor(typescript: TypeScript) {
      this.typescript = typescript;
      this.service = typescript.createLanguageService(this.createHost());
   }

   findNames(templatePath: string, template: string): NameToken[] {
      const path = toCodePath(templatePath);
      const previous = this.files.get(path);
      const { code, toTemplateIndex } = toTypeScript(template);

      if (previous?.code !== code) this.files.set(path, { code, version: (previous?.version ?? 0) + 1 });

      const { spans } = this.service.getEncodedSemanticClassifications(
         path,
         { start: 0, length: code.length },
         this.typescript.SemanticClassificationFormat.TwentyTwenty,
      );

      const names: NameToken[] = [];

      // TypeScript answers with three numbers for each name: start, length and meaning.
      for (let index = 0; index < spans.length; index += 3) {
         const [codeStart, length, meaning] = spans.slice(index, index + 3);
         const start = toTemplateIndex(codeStart, length);

         if (start !== undefined) names.push({ start, length, type: (meaning >> 8) - 1, modifiers: meaning & 255 });
      }

      return names;
   }

   forget(templatePath: string): void {
      this.files.delete(toCodePath(templatePath));
   }

   dispose(): void {
      this.service.dispose();
   }

   private createHost(): ts.LanguageServiceHost {
      const { ModuleKind, ModuleResolutionKind, ScriptSnapshot, ScriptTarget, getDefaultLibFilePath, sys } =
         this.typescript;

      const options: ts.CompilerOptions = {
         target: ScriptTarget.ESNext,
         module: ModuleKind.ESNext,
         moduleResolution: ModuleResolutionKind.Bundler,
         noEmit: true,
         types: [],
      };

      return {
         getCompilationSettings: () => options,
         getScriptFileNames: () => [...this.files.keys()],
         getScriptVersion: (path) => String(this.files.get(path)?.version ?? 0),
         getScriptSnapshot: (path) => {
            const text = this.files.get(path)?.code ?? sys.readFile(path);

            return text === undefined ? undefined : ScriptSnapshot.fromString(text);
         },
         getCurrentDirectory: () => sys.getCurrentDirectory(),
         getDefaultLibFileName: getDefaultLibFilePath,
         fileExists: (path) => this.files.has(path) || sys.fileExists(path),
         readFile: (path) => this.files.get(path)?.code ?? sys.readFile(path),
      };
   }
}

/** TypeScript only reads files with an extension it knows, and always separates folders with `/`. */
function toCodePath(templatePath: string): string {
   return `${templatePath.replaceAll("\\", "/")}.ts`;
}
