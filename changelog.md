## 1.1.0

21 December 2026

- SVG, HTML, XML, JSON, SQL and YAML highlighting for files such as `page.html.torx`, with Torx syntax on top.
- Code blocks are formatted with VS Code's TypeScript formatter, or with your default formatter for TypeScript if you have set one, such as Prettier.
- Torx is the default formatter for its own file types, even when another formatter is the default for all files.
- SVG templates are formatted with VS Code's HTML formatter, and follow your `html.format` settings.
- YAML templates are formatted only inside code blocks, because their indentation carries meaning.
- Names in Torx code are colored by what they refer to, the same as in TypeScript files.
- Highlight `@while`, `@try`, `catch`, `finally` and optional chaining.
- Highlight escaped `@@` separately from other Torx syntax.
- CSS highlighting inside `<style>` in SVG templates, and for escaped rules such as `@@media` and `@@font-face`.
- Comment shortcuts use TypeScript comments inside code blocks.
- Angle brackets are no longer colored as bracket pairs.
- Requires VS Code 1.46 or later.

## 1.0.2

16 September 2024

- Remove trailing whitespace.

## 1.0.1

8 May 2022

- Fix icon position.

## 1.0.0

8 May 2022

- Support for Torx v1.0.0.

## 0.3.0

11 Sept 2021

- Fixed code formatting.
- Increased supported Code version to 1.14.0 and later.

## 0.2.2

31 July 2021

- Respect user tab size configuration.

## 0.2.1

18 Mar 2021

- Fix default language for html files.
- Update readme.

## 0.2.0

20 Dec 2020

- Removed `@//` comment.
- Improved formatting.
- Improved syntax highlighting.

## 0.1.0

8 Dec 2020

- Added Torx formatter.
- Improved icon.

## 0.0.1

6 Mar 2018

- Initial Commit.
