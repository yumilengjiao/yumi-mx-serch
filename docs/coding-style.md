# Coding style

Use UTF-8, LF line endings, and **8 spaces** per indentation level in handwritten code, stylesheets, and configuration. Do not indent with tabs. End files with a single newline and remove trailing spaces except for intentional Markdown line breaks. Keep generated files, including lockfiles and build artifacts, in the generator's format.

## Function and method parameters

When a function, method, constructor, or arrow function declares **more than two parameters**, or a call passes **more than two arguments**, use a vertical list: break after the opening parenthesis, put one item on each line, and put the closing parenthesis on its own aligned line. Lists of up to two items may stay on one line or wrap if needed. Keep trailing commas in multiline lists where the syntax allows them.

```ts
function buildResult(
        title: string,
        url: string,
        source: string,
): SearchResult {
        return { title, url, source };
}

const result = buildResult(
        'Example',
        'https://example.com',
        'history',
);
```

## Language and tooling

Use modern ECMAScript 2026 syntax. Prefer `const`; use `let` only for reassignment, and do not use `var`. Use strict TypeScript and do not bypass type checking with `any`. Keep each code file at or below 600 lines and split files by responsibility.

`.editorconfig` sets basic editor behavior, the formatter handles layout, and ESLint checks syntax and vertical parameter lists. EditorConfig cannot express rules based on the number of parameters.

## Commits

Commit each completed feature or module separately after the relevant checks pass. Use a type prefix such as `feat:`, `fix:`, `chore:`, `docs:`, or `test:`. Describe the change without emoji or unrelated remarks. Commit changes to project conventions separately.
