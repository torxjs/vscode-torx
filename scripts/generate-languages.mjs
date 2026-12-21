/**
 * Builds one grammar per entry in languages.json and registers each in package.json.
 * To support another file type, add it to languages.json and run `npm run generate`.
 */
import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);

const TORX_LANGUAGES = {
   "meta.embedded.block.torx": "typescript",
   "meta.embedded.expression.torx": "typescript",
};

const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
const writeJson = (path, value) => writeFile(new URL(path, root), JSON.stringify(value, null, 3) + "\n");

const grammarPath = (language) => `./syntaxes/${language.id}-torx.tmLanguage.json`;
const scopeName = (language) => `${language.scope}.torx`;

function createGrammar(language) {
   // Torx rules win over the host language, except inside TypeScript and Torx comments.
   const selector = [
      `L:${scopeName(language)}`,
      "meta.embedded.block.torx",
      "meta.embedded.expression.torx",
      "comment.block.torx",
   ].join(" - ");

   return {
      name: `${language.name} (Torx)`,
      scopeName: scopeName(language),
      injections: {
         [selector]: { patterns: [{ include: "source.torx" }] },
      },
      patterns: [...(language.patterns ?? []), { include: language.grammar }],
   };
}

function createContributions(languages) {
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
            extensions: [`.${language.id}.torx`],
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
   };
}

const languages = await readJson("languages.json");
const manifest = await readJson("package.json");
const { activationEvents, ...contributions } = createContributions(languages);

manifest.activationEvents = activationEvents;
Object.assign(manifest.contributes, contributions);

await writeJson("package.json", manifest);

for (const language of languages) {
   await writeJson(grammarPath(language), createGrammar(language));
}
