# 课程来源

本课改编自 Kevin Buzzard、Jon Eugster 创作的《Natural Number Game》Lean 4 版。原 Lean 3 版由 Kevin Buzzard 和 Mohammad Pedramfar 创作。NNG4 采用 Apache License 2.0，完整许可见本目录的 [LICENSE-NNG4](./LICENSE-NNG4)。[上游制作人员名单](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game.lean#L65-L70)

| 世界 | 关数 | 对应的上游关卡清单 |
| --- | ---: | --- |
| 教程世界 | 8 | [Tutorial World](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/Tutorial.lean) |
| 加法世界 | 5 | [Addition World](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/Addition.lean) |
| 乘法世界 | 9 | [Multiplication World](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/Multiplication.lean) |
| 幂世界 | 10 | [Power World](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/Power.lean) |
| 蕴含世界 | 11 | [Implication World](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/Implication.lean) |
| 高级加法世界 | 6 | [Advanced Addition](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/AdvAddition.lean) |
| 不等式世界 | 11 | [Less Or Equal](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/LessOrEqual.lean) |
| 乘法进阶 | 10 | [Advanced Multiplication](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/AdvMultiplication.lean) |
| 算法世界 | 9 | [Algorithm World](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Levels/Algorithm.lean) |

这九个世界对应上游 `Game.lean` 中启用的全部 79 关。幂世界最后一关沿用上游的剧情彩蛋，以本题专用假设呈现原作的魔法通关。其余关卡及后续定理环境均独立于这条假设。[上游世界清单](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game.lean) · [上游彩蛋](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Tactic/Xyzzy.lean)

本改编沿用原题和顺序，重新撰写中文引导、积木名称和分步提示。自包含的 Lean 环境用零和后继定义 MyNat，用递归实现加法和乘法，并直接证明基础算术引理。教程中的 rw 执行改写后保留目标，rfl 用受限的定义展开检查自反性。二者让每次改写和最后的收尾都成为可观察的步骤。文本编辑器也接受其他有效的 Lean 证明。[上游 MyNat](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/MyNat/Definition.lean) · [上游改写策略](https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37/Game/Tactic/Rw.lean)
