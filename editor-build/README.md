# 整块 Lean 编辑器

页面在进入整块代码模式后加载本站的 CodeMirror 6 模块。用于核验的正文始终同步至原有文本框。编辑器增强包不可用时，文本框仍可编辑。

本目录包含 Lean 词法高亮、课程词汇补全、官方 Unicode 缩写表的接入代码及构建锁文件。在本目录运行以下命令可重新生成静态模块及第三方许可清单。

~~~sh
npm ci
npm run build
npm test
~~~

生成物为相邻 `ui/vendor/` 目录的 `lean-editor.mjs` 和 `EDITOR-LICENSES.txt`。站点分发这些静态文件，游玩时直接从本站加载编辑器。
