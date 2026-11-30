# 逻辑基础

本课程改编自 Trequetrum 的《A Lean Intro to Logic》。以提交 `40ceec5f3ca5dce6cec2800b8f5e4927631ca2da` 中 `Game.lean` 的有效导入为清单，共 10 个世界、88 关。[上游清单](https://github.com/Trequetrum/lean4game-logic/blob/40ceec5f3ca5dce6cec2800b8f5e4927631ca2da/Game.lean) · [各关源码](https://github.com/Trequetrum/lean4game-logic/tree/40ceec5f3ca5dce6cec2800b8f5e4927631ca2da/Game/Levels)

| 主题 | 证明项入门 | 策略练习 |
| --- | ---: | ---: |
| 合取 | 8 | 8 |
| 蕴含 | 9 | 9 |
| 否定 | 12 | 12 |
| 析取 | 8 | 8 |
| 双条件 | 7 | 7 |

原作采用 MIT 许可。[完整许可与版权声明](./LICENSE-LogicGame)

本版保留题目的前提、结论与顺序，编写中文说明、分步建构和积木工具箱。入门世界可逐步拼装带孔的证明项，也可在代码模式直接构造完整证明。策略世界演练引入、拆解和应用规则。析取入门第 2 关保留上游自动隐式绑定的命题 K，并在舞台上显示其类型。运行时使用 Lean 自带的逻辑类型和证明构造子。代码模式接收同一目标的其他有效证明。

入门关卡用 `refine` 将一个带孔的函数或构造式逐步搭出来，便于在每块之后观察还需的证据；原作使用的 `exact` 与 `have` 仍可输入。引入合取、析取和双条件的关卡还提供直接应用构造子的积木。策略关卡的工具箱依据上游 `OnlyTactic` 清单和参考解法生成。自由代码模式允许不同的有效证明，不以文字白名单限制解法。
