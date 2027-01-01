# Lean4Bricks · Lean 积木工作室

[Play the standalone Natural Number Game](https://ai4mathproject.github.io/bricks_nng/) · [Independent NNG course sources](https://github.com/ai4mathproject/bricks_nng)

Lean4Bricks is a static proof-game engine. It runs Lean 4 WebAssembly on the learner’s device and offers three synchronized editors. This repository includes the two reference curricula and regression suites. A separate course can own its lessons and translations and build against a pinned engine revision.

在浏览器里用积木、逐行代码或整块代码完成 Lean 证明。自然数游戏收录上游 9 个世界的 79 关，另有「证明工坊」5 关。逻辑基础收录《A Lean Intro to Logic》的 10 个世界、88 关，合取、蕴含、否定、析取、双条件各有证明项和策略练习。网站提供静态文件，判题由玩家设备上的 Lean WebAssembly Worker 完成。两门课程都使用 Lean 自带的基础库，无需 Mathlib。

## 本地启动

建议使用 Node.js 24 或更高版本，以及近期的 Chrome 或 Edge。当前 Wasm 构建有 104,709 个导出，需要支持该规模的 WebAssembly 引擎（Chromium 133+），并使用 512 MiB 初始共享内存。首次启动会下载并校验约 47.7 MiB 的编译器与库。资源保存在本机，以后启动会直接复用。

```sh
npm start
```

在浏览器打开 [本地游戏](http://127.0.0.1:4175/)。可以通过 `PORT` 环境变量指定其他端口。

## 玩法

- 从顶部的「课程地图」查看世界、进度和草稿。手机上可点「关卡」切换课程、查看原题或编写提示，再展开「积木箱」选块。
- 地图上的箭头从前置世界指向后续世界。选中世界可查看关卡顺序；关卡的「参考解引用」链接到原课程引入相应定理的地方。也可以使用 `?level=tutorial-1&map=1` 分享地图。
- 从工具箱拖入或点选积木，选择预设参数或自填一行 Lean 表达式。每次改变拼法，Lean 会自动核验并更新证明状态。证明完整时自动通关。
- 在 `apply`、`exact`、`rw` 和 `have` 中打开依据选择器，可按名称、公式或 Lean 名搜索。悬停或按上下键预览，点击条目或按回车选用。触屏先点条目再点「选用」。按 Esc 取消。课程作者可在 `priorTheorems` 条目中提供 `group`、`label`、`description`、`given` 和 `conclusion`，保留 `name` 与 `signature` 对应实际 Lean 声明。
- 工具箱的「显示方式」可选择只看策略、策略和 Lean，或只看代码。规则选择框保持定理两端的顺序，正向显示 `h : A → B`，反向显示 `<- h : A <- B`。点右侧 ▸ 可比较完整目标。若 h : A = B，正向 rw [h] 把 A 换成 B，反向 rw [← h] 把 B 换成 A。
- 简单、标准、困难分别为每一关保存。简单和困难都保留假设、定理、参数和「作用于」选择框。切换难度后可以继续编辑已放好的积木。
- 简单模式下，在 `exact`、`apply` 和普通 `rw` 的浮窗中点「查看匹配」，Lean 会按当前步骤及作用位置检查列表，给可用项加上标记。化简有多个作用位置时，可以在积木下方查看哪些位置能化简。匹配只检查能否执行这一步，保留全部选项，由你决定是否使用。
- 标准模式保留原有推断与改写预览。困难模式由你自己选规则和方向，允许查阅定理、填写参数，不推荐候选。设置里的「只显示适用规则」在困难模式暂时停用，切回原难度会恢复之前的设置。
- 教程第 2 关输入 `rw [h]` 或放入对应积木即通关。教程第 5 关展示参数的推断：匹配 `b + 0` 时，`?a := b`，改写为 `b`。普通改写可选具体的定理实例。要只替换其中一处，请用独立的「改写指定位置」策略。
- 关卡介绍完整展开。左侧面板设有策略、定义和定理三个页签，各按名称列出本关条目。悬停或键盘聚焦可查看陈述和含义，触屏点按可展开。首次出现的策略有用法说明，证明区和工具箱的积木也提供悬浮说明。加法世界第 1、4 关另有数学归纳法讲解，对照零、后继两个子目标和归纳假设。
- 选择「逐行代码」可按行编写、回看每一步的目标；「整块代码」可直接编辑或粘贴整个 `:= by` 后的证明。代码暂停输入后自动核验。遇到尚未写完的多行结构，可继续补全该段。切回积木时，可识别的步骤恢复为积木，其他 Lean 表达式保留为可编辑的代码块。
- 整块编辑器提供行号、Lean 语法高亮、自动缩进和括号匹配。输入 `\forall` 后按 Tab 可得到 `∀`；Ctrl+Space 可查看常用策略、本关参数及当前已知的局部名字。移动光标查看该处的目标，点击错误位置跳到对应源码。
- 出错时，证明状态会显示诊断说明。有明确位置的错误可以定位到对应的积木或代码行，展开「Lean 原文」可查看编译器的详细信息。
- 验证完整拼法后可点「保存策略」命名保存。遇到具备所需基础积木和参数的关卡时，可以再次使用这组步骤。
- 在「编写提示」中选择学生主动求助、Lean 指出步骤有误或当前分支和目标匹配，指定提示显示在积木箱、工作区或证明状态，并选择普通文字、高亮或代码示例。课程修改、证明草稿和进度保存在当前浏览器。
- 幂世界最后一关保留原作的费马大定理彩蛋。输入 `xyzzy` 会显示「已完成剧情彩蛋」。该关中专门注明的假设仅能完成这段剧情；它不会获得正式数学证明的标记，也不会进入后续关卡。

## 语言与课程资料

顶部「语言」菜单同时切换界面和课程材料；手机上先展开「关卡」。可用 `?lang=en` 或 `?lang=zh` 直接打开指定版本。证明、积木和通关进度共用，教师自编提示按语言分别保存。

自然数游戏接入上游的英语、中文、德语、法语、意大利语、韩语、巴西葡萄牙语、俄语和乌克兰语课程包。「原作讲义」可查看各关原文、译文及提示，标明缺译时采用的英文和待校对的译文。逻辑基础提供本版中文和上游英文。界面还提供西班牙语；该课程没有对应译本时，正文使用英语。新增工作室控件优先使用已有本地化词条，缺项回退英文。

## 策略积木

两门课程共开放 28 个常规指令族。关卡只展示本课选用的积木。

| 用途 | 指令 |
| --- | --- |
| 引入、构造与使用证据 | `intro`、`exact`、`apply`、`refine`、`have`、`constructor`、`assumption` |
| 分支、归纳与推理 | `cases`、`rcases`、`by_cases`、`induction`、`left`、`right`、`use`、`obtain`、`exfalso`、`contradiction`、`contrapose` |
| 等式与改写 | `rfl`、`rw`、`nth_rewrite`、`symm` |
| 化简、判定与重复 | `simp`、`simp_add`、`tauto`、`trivial`、`decide`、`repeat` |

积木使用 `id`、`code` 和可选参数 `args`。内置策略的显示名由 `ui/tactic-labels.js` 统一提供，自定义策略可指定 `label`。编辑模型按模板生成 Lean 源码，统一交给 Wasm 检查。课程作者配置工具箱、标签和参数，改写匹配等交互另有专门实现。代码模式可以直接写 `calc` 推导和 `grind`；这两者没有默认积木。`trivial` 在自然数游戏的算法第 6 关出现。

## 运行和发布

从仓库根目录执行以下命令，上传生成的 `dist/` 目录内容。构建会获取并校验 Lean 运行时，再复制页面、课程、编辑器、编译器及许可证。部署后由静态站点提供文件，判题在玩家的浏览器中完成。站点支持部署在域名的子路径下。

```sh
npm run build:static
```

可用 `npm run preview:static` 在本机 4176 端口单独检查发布目录。

线上使用 HTTPS，并为页面与静态资源设置以下响应头，允许当前 Wasm 构建使用共享内存。输出目录含 Cloudflare Pages 可直接使用的 `_headers`。如果托管服务不读取这个文件，需要在主机或 CDN 配置中设置响应头。应以 JavaScript MIME 类型提供 `.mjs`，并以原始压缩文件提供 `.gz` 和库包，游戏会在 Worker 内解压。[Cloudflare Pages 自定义响应头](https://developers.cloudflare.com/pages/configuration/headers/)

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

GitHub Pages 上使用随站分发的 `coi-serviceworker.js` 在游戏路径内建立隔离。直接打开游戏网址时，首次访问可能自动刷新一次。生产主机无需运行 Node、Lean 或证明服务。

进入网页后即可阅读和编辑。首次打开时，浏览器在后台读取压缩编译器（约 16.5 MiB）和基础库及清单（约 31 MiB）。证明在本机的 Web Worker 中检查。浏览器开启省流量偏好时，预热延迟到首次核验。

同一站点、同一浏览器配置下，已校验的文件按内容摘要保存。刷新后从本机缓存启动 Lean，资源内容相同的课程更新也可复用缓存。站点缓存不可写时会尝试浏览器的 HTTP 缓存。清理站点数据或浏览器回收缓存后可能需要重新下载。仅从站点缓存启动时，界面只在等待较久时显示「正在本机启动 Lean…」。

核验预设积木时会记录中间子目标，单步回看相同前缀可以直接恢复分支与局部假设。修改过的前缀和完整证明由 Lean 核验。

167 关可复用预编译的课程定义和前置定理。12 个共享包按需从本站加载，每个 Worker 最多保留一种包环境。编译器、课程前缀和文件摘要通过校验后才启用，缺包或可选资源超时会自动改走源码。修改课程前导后，用 Node.js 24+ 运行 `npm run build:packs` 可重新生成这些包。

## 验证

在仓库根目录运行以下命令。第二项使用与网站相同的 Wasm 二进制及预编译库，检查所有关卡的积木拼法、代码正反例、未完成证明和占位符。

```sh
npm test
npm run test:wasm
```

要用上游文件独立核对关卡，可将两个仓库检出至来源说明中的版本，执行 `node scripts/audit-curriculum.mjs <NNG4目录> <lean4game-logic目录>`。该命令核对活动世界、关卡顺序和题目签名；对显式补出类型的题目，再用本机 Lean 4.28 检查两种签名的定义等价性。

课程来源见 [自然数游戏](./course/CREDITS.md) 与 [逻辑基础](./course/logic/CREDITS.md)。编译器构建、镜像版本及许可见 [运行时来源](./runtime/NOTICE.md)。

整块编辑器的构建方式及测试见 [编辑器构建说明](./editor-build/README.md)，第三方许可见 [编辑器许可清单](./ui/vendor/EDITOR-LICENSES.txt)。

## Building an independent course

The Lean authoring API is in [Lean4Bricks/Authoring.lean](Lean4Bricks/Authoring.lean). A course declares its `World`s and `Level`s, prerequisite edges, block palette, hints and reference library. Each `challenge%` contains the actual Lean binders, target and reference tactics. For example:

```lean
import Lean4Bricks
open Lean4Bricks

def reflexivityLevel : Level where
  id := "reflexivity"
  title := "A number equals itself"
  challenge := challenge% (n : Nat) : n = n := by
    rfl
  blocks := #[{id := "rfl", code := "rfl"}]
  hints := #[{text := "Compare the two sides of the equation.", trigger := some "help"}]
```

### Context-aware tactics

```lean
def chain : Level where
  id := "chain"
  title := "Compose implications"
  challenge := challenge% (P Q R : Prop) (f : P → Q) (g : Q → R) : P → R := by
    intro h
    exact g (f h)
  tactics := #[.intro, .exact, .apply, .have]
```

The initial context comes from the challenge binders. Supply `context` explicitly for custom notation.
Subsequent menus use Lean’s active goal and each placed block uses the context before its own step.
In the `exact` dropdown, hover over `g` for 200 ms or tap its arrow, expand `f` the same way,
then choose the name you introduced. A click on a name selects that term directly.
Each nested argument can be changed in place. Arrow keys browse the menus, Enter selects
and Escape cancels. Advanced opens the searchable list and match checks. The advanced editor
below the brick supports custom terms and manual changes to the number of arguments.
The goal view follows Lean's subgoals after `.constructor`, `.cases` and `.induction`.
Use `.rw` for directed rewrites at the goal or a hypothesis, `.simp` for simplification,
`.use` for witnesses and `.rfl` for reflexivity. Add constants with `terms := #["And.intro"]`.
The menus permit incorrect choices. Lean checks the submitted proof.
Custom `blocks` can coexist with standard tactics if their IDs differ. Existing levels without
`tactics` keep their original palette. Unsupported source syntax stays editable as Lean code.

For a tactic with a selectable argument, use `Brick.withChoices "exact" #["hp", "hq"]`.
This creates one editable `exact {arg}` brick. Use `Brick.withChoices "apply" #["f", "g"]`
or `Brick.withChoices "intro" #["h", "hp"]` for other tactics. Set `(id := "my-rule")`
when adding multiple menus for the same tactic in one level.

In a course project, add a Lake path dependency on `node_modules/lean4bricks` and point `leanCourse` in `game.json` to the module and declaration exporting the course. For example, `{"id":"bricks_nng","title":"Natural Number Game","leanCourse":{"module":"Game.Course","declaration":"NNG.game"}}`. The site ID controls saved progress. The authoring toolchain is pinned in `lean-toolchain`.

```sh
node node_modules/lean4bricks/scripts/fetch-runtime.mjs
node node_modules/lean4bricks/scripts/build-static.mjs --game .
```

The build runs Lake, reads the course schema exported by Lean, and writes a static site to `dist/`. Node and native Lean are build tools. The player's browser checks proofs with the bundled WebAssembly runtime. The course repository contains the [79 adapted NNG levels and five original workshop exercises](https://github.com/ai4mathproject/bricks_nng/tree/main/Game/Levels). This repository uses a generated NNG snapshot for its combined demo and regression tests.


### Teaching with Lean syntax

For a compiled course, set `showTacticNames: 'lean'` to present the Lean command name on each brick, keep the declaration and local context open and expand the original Lean diagnostic on an error. Use `tacticSamples` for independent, type-checked syntax examples. Set `showProofTerm: true` to include the output of `#print brickChallenge` and `#print axioms brickChallenge` after successful checking. For definitions, the header can be `def brickChallenge … := by`.

`projectPairs: true` adds projections of local products and conjunctions to exact and apply, as well as directions of simple logical equivalences. A scoped operand can carry typed parameters in declaration order. The picker matches them against the active context and adapts the expression to new names. This is a menu suggestion only. Lean checks the actual submitted expression.

A course may supply optional `reviewIds` for links to earlier levels, `learnerSupport.hints` and `learnerSupport.error` callbacks for guidance on the current proof state, and `disabledTheorems` for exercises asking the learner to derive an existing theorem. The latter checks for named constants in Lean's printed proof. It is a pedagogical check for direct reuse. It does not establish independence from arbitrary indirect dependencies. `withoutChoice` separately checks Lean's axiom report.

### Teaching alternate proofs

A Lean-authored level can provide `solutions`. Each route supplies localized `title` and `note` fields. Omit `proof` to display the challenge proof, or capture an alternative with `some (steps% by ...)`. The exporter includes each displayed proof in the verified fixtures. The learner unlocks the comparison after completing the level. `tacticExamples` records a command applied to the starting goal, its expected targets in order, and a localized explanation. An empty target array means the command closes the goal.

## Independent JavaScript courses

A course with inline translations can set `"inlineCourse": true` in `game.json` and export
`levels` from `course/levels.js`. Use `node scripts/build-static.mjs --game PATH` after
preparing the runtime. Its `dist/` contains the course, its own storage key and the
Lean4Bricks runtime. It does not need a locale export, source links or demo course packs.

- Supply `level.courseText.zh` and `level.courseText.en`, plus a `level.worldGraph` with nodes and edges.
- Set `level.guidedPractice` to restrict proofs to the level palette and show hints on request. Set `level.teachTactics` for introductory lessons with tactic cards.
- Set `level.composable` to enable typed term inputs. A course can provide `level.createWitnessEditor` to collect its own mathematical objects with blank inputs.
- For small intervals import `intervalCases` from `runtime/interval-cases.js` and prepend it to the Lean prelude. Give a block `code: 'interval_cases {arg}'`, `argumentKind: 'interval'` and `args: []`. The menu follows the actual Nat variable and its two strict numerical bounds, in lower-then-upper order. The macro splits up to 25 cases. It leaves the predicate at each value to the player.

### Tactic names

The exporter, toolbox and proof canvas use the built-in names in `ui/tactic-labels.js`. Use `tacticLabel(code, language)` when referring to a brick in a guide. Existing course labels are accepted for compatibility. Only custom commands need to supply their own labels. A fixed operand such as `or_inl` is shown separately when the Lean preview is hidden.

### Giving an existential witness

Import `useTactic` from `runtime/use.js` and prepend it to the prelude of lessons that introduce existential witnesses. A block with `code: 'use {arg}'`, `argumentKind: 'witness'` and `args: []` accepts a course-supplied blank input through `level.createWitnessEditor`. Composable lessons can also use an expression as the witness.

The caption of `use` is always “Supply” (给出). The input label is a separate mathematical type and binder name. For example, `∃ k : Nat, 0 < k` asks for a natural number k. Positivity is a proof obligation. If Lean omits the type, the studio can query the active goal. Inline courses can also provide a `witnessType` such as `Nat` for an implicit or abstract type. Other supported types include `Int`, `Rat`, `Real`, `Complex`, `Prod`, `FieldElement` and `Polynomial`. Custom input editors use `witnessField` from `ui/witness-types.js`. An inline course can resolve the current binder via a function on the block, returning a type or `['Int','Int']` for two integer inputs.

The small core-only tactic `use w` handles one existential quantifier. It leaves the property to prove, including when a reflexive equality would be enough. For two witnesses, add two blocks or use `use a, b` where supported. Saved single-witness steps using `apply Exists.intro` upgrade when a lesson opts into the new block.
