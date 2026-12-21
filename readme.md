# Torx for Visual Studio Code

Torx is the TypeScript template engine for node.

Install the [npm package](https://www.npmjs.com/package/torx).

## Features

- Code formatting
- Syntax highlighting
- Snippets

## File names

Name a template after the file it creates, and the editor highlights that language too.

| File          | Highlighting            |
| ------------- | ----------------------- |
| `*.svg.torx`  | SVG and Torx            |
| `*.html.torx` | HTML and Torx           |
| `*.xml.torx`  | XML and Torx            |
| `*.json.torx` | JSON and Torx           |
| `*.sql.torx`  | SQL and Torx            |
| `*.yaml.torx` | YAML and Torx           |
| `*.yml.torx`  | YAML and Torx           |
| `*.torx`      | General markup and Torx |

To add another file type, add it to `languages.json` and run `npm run generate`.

![Screenshot](https://raw.githubusercontent.com/torxjs/vscode-torx/main/images/screenshot.png "Editor Screenshot")
