import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';

const packageJson = JSON.parse(await readFile('package.json', 'utf8'));
const source = JSON.parse(await readFile('src/manifest.json', 'utf8'));
assert.equal(
        packageJson.private,
        undefined,
        'npm 包不能标记为 private'
);
assert.equal(
        packageJson.version,
        source.version,
        'package.json 与源清单版本必须一致'
);

for (const browser of ['chromium', 'firefox']) {
        const root = resolve('dist', browser);
        const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
        assert.equal(
                manifest.version,
                packageJson.version,
                `${browser} 构建版本不一致`
        );
        assert.equal(manifest.manifest_version, 3);
        const gecko = manifest.browser_specific_settings?.gecko;
        if (browser === 'firefox') {
                assert.deepEqual(
                        gecko?.data_collection_permissions,
                        { required: ['searchTerms'] },
                        'Firefox 必须声明网络搜索会传递搜索词',
                );
                assert.ok(
                        Number.parseInt(gecko.strict_min_version, 10) >= 140,
                        'Firefox 内置数据同意提示需要桌面版 140 或更高版本',
                );
        } else {
                assert.equal(
                        gecko,
                        undefined,
                        'Chromium 不应包含 Firefox 专用配置'
                );
        }
        for (const icons of [manifest.icons, manifest.action?.default_icon]) {
                assert.ok(icons && Object.keys(icons).length > 0, '缺少扩展图标声明');
                for (const [size, path] of Object.entries(icons)) {
                        const png = await readFile(resolve(root, path));
                        assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
                        assert.equal(png.readUInt32BE(16), Number(size));
                        assert.equal(png.readUInt32BE(20), Number(size));
                }
        }
        const entries = [
                manifest.action?.default_popup,
                manifest.options_ui?.page,
                'src/content.js',
                ...(browser === 'firefox'
                        ? (manifest.background?.scripts ?? [])
                        : [manifest.background?.service_worker]),
        ];
        assert.ok(entries.length >= 4, `${browser} 缺少后台入口`);
        for (const entry of entries) {
                assert.equal(
                        typeof entry,
                        'string',
                        `${browser} 缺少必要入口`
                );
                const filename = resolve(root, entry);
                const local = relative(root, filename);
                assert.ok(!local.startsWith('..') && !isAbsolute(local), '构建入口必须在包内');
                const info = await stat(filename);
                assert.ok(info.isFile() && info.size > 0, `构建入口为空：${filename}`);
        }
        for (const entry of ['index.html', 'options.html']) {
                const html = await readFile(resolve(root, entry), 'utf8');
                for (const match of html.matchAll(
                        /(?:src|href)="(\.?\/(?:assets|favicon)\/[^"?#]+)"/gu,
                )) {
                        const asset = match[1].replace(/^\//u, '');
                        assert.ok(
                                (await stat(resolve(root, asset))).size > 0,
                                `缺少资源：${asset}`,
                        );
                }
        }
}
console.log(`发布产物检查通过：${packageJson.name}@${packageJson.version}，Chromium / Firefox`);
