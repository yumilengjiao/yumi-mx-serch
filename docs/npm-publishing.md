# npm 发布

npm 包 `yumi-mx-search` 用于分发预构建的浏览器扩展。运行 `npm install yumi-mx-search` 后，按 README 的安装步骤加载 `node_modules/yumi-mx-search/dist/` 下对应浏览器的构建产物。

## 包内容

`package.json` 的 `files` 白名单只包含 `dist/chromium/`、`dist/firefox/`、`docs/` 和第三方许可声明；npm 自动附带 README、LICENSE 与包元数据。源码、测试、开发工具和本地资源不在发布范围内。

项目采用 [Apache License 2.0](../LICENSE)。构建中包含的 React、React DOM 和 Scheduler 许可见 [第三方许可声明](../THIRD_PARTY_NOTICES.md)。

## 本地准备

使用仓库声明的 pnpm 版本，先安装开发依赖。保持 `package.json` 和 `src/manifest.json` 的版本一致；再次发布时必须递增版本，npm 不允许覆盖已有版本。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test:e2e
pnpm pack --pack-destination /tmp/yumi-mx-search-release
```

`prepack` 自动重新构建 Chromium / Firefox，并检查两个构建的版本、入口文件和 HTML 静态资源，避免打包缺失或过期的产物。构建需要开发依赖；从 npm 安装成品后不需要重新构建。

检查生成的归档内容：

```sh
tar -tzf /tmp/yumi-mx-search-release/yumi-mx-search-0.1.0.tgz
```

包内应有两个浏览器的完整产物，且不含源码、测试、本地资源、环境变量文件或浏览器配置目录。还可将归档解压到临时目录，按 README 的浏览器加载方式验证 `package/dist/chromium/` 和 `package/dist/firefox/`。

## 上传

完成本地检查和提交后，在项目根目录执行：

```sh
npm login --registry=https://registry.npmjs.org/
pnpm publish --access public
```

`prepublishOnly` 会运行静态检查、单元测试、Chromium 构建和端到端测试；随后 `prepack` 生成双浏览器产物。按 registry 提示完成账号验证。不要使用忽略生命周期脚本的选项绕过发布检查。

上述命令发布 npm 包，不提交浏览器商店，也不签名 Firefox 扩展。包名是否可用、账号权限和验证要求以发布时 registry 返回为准。npm 发布命令应由发布者明确执行；准备和本地打包不会上传任何内容。
