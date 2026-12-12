import { readFile, writeFile, glob } from 'node:fs/promises';
import { ESLint } from 'eslint';
import * as prettier from 'prettier';

const shouldWrite = process.argv.includes('--write');
const eslint = new ESLint({ fix: true });
const extensions = /\.(?:[cm]?[jt]sx?|json|css|html|md|ya?ml)$/u;
const exclude = ['node_modules', '.git', '.agents', 'dist', 'test-results', 'playwright-report'];
let hasChanges = false;
for await (const file of glob('**/*', {
        exclude: (path) => exclude.some((name) => path === name || path.startsWith(`${name}/`)),
})) {
        if (!extensions.test(file)) continue;
        const info = await prettier.getFileInfo(file, { ignorePath: '.prettierignore' });
        if (info.ignored || !info.inferredParser) continue;
        const original = await readFile(file, 'utf8');
        const config = await prettier.resolveConfig(file);
        let formatted = await prettier.format(original, { ...config, filepath: file });
        if (/\.[cm]?[jt]sx?$/u.test(file)) {
                const [result] = await eslint.lintText(formatted, { filePath: file });
                formatted = result?.output ?? formatted;
        }
        if (original === formatted) continue;
        hasChanges = true;
        if (shouldWrite) await writeFile(file, formatted);
        else console.error(`格式不符合规范：${file}`);
}
if (hasChanges && !shouldWrite) process.exitCode = 1;
