/**
 * Builds one grammar per entry in languages.json and registers each in package.json.
 * To support another file type, add it to languages.json and run `npm run generate`.
 */
import { readFile, writeFile } from "node:fs/promises";

/** One entry in languages.json: a file type that Torx is layered on top of. */
interface HostLanguage {
   id: string;
   name: string;
   /** Scope the Torx version is named after, so color themes treat it like the original. */
   scope: string;
   /** Scope of the VS Code grammar that highlights everything except Torx. */
   grammar: string;
   /** File extensions, when they differ from the id. */
   extensions?: string[];
   embeddedLanguages?: Record<string, string>;
   /** Extra grammar rules, tried before the VS Code grammar. */
   patterns?: object[];
}

interface Manifest {
   activationEvents: string[];
   contributes: object;
}

const root = new URL("../", import.meta.url);

const EXTENSION_ID = "slulego.torx";

const TORX_LANGUAGES = {
   "meta.embedded.block.torx": "typescript",
   "meta.embedded.expression.torx": "typescript",
};

/** Colors for names that TypeScript recognizes, the same as VS Code sets for its own TypeScript files. */
const NAME_SCOPES = {
   property: ["variable.other.property.ts"],
   "property.readonly": ["variable.other.constant.property.ts"],
   variable: ["variable.other.readwrite.ts"],
   "variable.readonly": ["variable.other.constant.object.ts"],
   function: ["entity.name.function.ts"],
   namespace: ["entity.name.type.module.ts"],
   "variable.defaultLibrary": ["support.variable.ts"],
   "function.defaultLibrary": ["support.function.ts"],
};

async function readJson<T>(path: string): Promise<T> {
   const text = await readFile(new URL(path, root), "utf8");

   return JSON.parse(text) as T;
}

async function writeJson(path: string, value: object): Promise<void> {
   const text = JSON.stringify(value, null, 3) + "\n";

   await writeFile(new URL(path, root), text);
}

const grammarPath = (language: HostLanguage) => `./syntaxes/${language.id}-torx.tmLanguage.json`;
const scopeName = (language: HostLanguage) => `${language.scope}.torx`;
const hostExtensions = (language: HostLanguage) => language.extensions ?? [`.${language.id}`];

function createGrammar(language: HostLanguage) {
   // Torx rules win over the host language, except inside TypeScript and Torx comments.
   const createSelector = (scope: string) =>
      [`L:${scope}`, "meta.embedded.block.torx", "meta.embedded.expression.torx", "comment.block.torx"].join(" - ");

   const hasCss = "source.css" in (language.embeddedLanguages ?? {});

   // The first match wins, so this one comes before the general rules.
   const cssInjections = hasCss
      ? { [createSelector(`${scopeName(language)} source.css`)]: { patterns: [{ include: "source.torx#escape-at-rule" }] } }
      : {};

   return {
      name: `${language.name} (Torx)`,
      scopeName: scopeName(language),
      injections: {
         ...cssInjections,
         [createSelector(scopeName(language))]: { patterns: [{ include: "source.torx" }] },
      },
      patterns: [...(language.patterns ?? []), { include: language.grammar }],
   };
}

function createContributions(languages: HostLanguage[]) {
   const languageIds = ["torx", ...languages.map((language) => `${language.id}-torx`)];

   return {
      activationEvents: languageIds.map((id) => `onLanguage:${id}`),

      languages: [
         {
            id: "torx",
            extensions: [".torx"],
            aliases: ["Torx", "torx"],
            configuration: "./language-configuration.json",
         },
         ...languages.map((language) => ({
            id: `${language.id}-torx`,
            extensions: hostExtensions(language).map((extension) => `${extension}.torx`),
            aliases: [`${language.name} (Torx)`],
            configuration: "./language-configuration.json",
         })),
      ],

      grammars: [
         {
            scopeName: "source.torx",
            path: "./syntaxes/torx-syntax.tmLanguage.json",
         },
         {
            language: "torx",
            scopeName: "text.torx",
            path: "./syntaxes/torx.tmLanguage.json",
            embeddedLanguages: TORX_LANGUAGES,
         },
         ...languages.map((language) => ({
            language: `${language.id}-torx`,
            scopeName: scopeName(language),
            path: grammarPath(language),
            embeddedLanguages: { ...language.embeddedLanguages, ...TORX_LANGUAGES },
         })),
      ],

      snippets: languageIds.map((id) => ({ language: id, path: "./snippets/torx.snippets.json" })),

      semanticTokenScopes: languageIds.map((id) => ({ language: id, scopes: NAME_SCOPES })),

      // Without this, a default formatter set for all files is used here too, and it cannot read Torx.
      configurationDefaults: Object.fromEntries(
         languageIds.map((id) => [`[${id}]`, { "editor.defaultFormatter": EXTENSION_ID }]),
      ),
   };
}

const languages = await readJson<HostLanguage[]>("languages.json");
const manifest = await readJson<Manifest>("package.json");
const { activationEvents, ...contributions } = createContributions(languages);

manifest.activationEvents = activationEvents;
Object.assign(manifest.contributes, contributions);

await writeJson("package.json", manifest);

for (const language of languages) {
   await writeJson(grammarPath(language), createGrammar(language));
}
