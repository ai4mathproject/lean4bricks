import { activeLocale, localizeChrome, msg } from './ui.js';

const english = {
  '编写本关提示':'Edit hints for this level', '编写提示':'Edit hints', '关闭提示编辑器':'Close hint editor',
  '提示顺序':'Hint order', '选择要编辑的提示':'Choose a hint to edit', '＋ 新建':'+ New hint',
  '关卡提示':'Level hints', '还没有提示。点击「新建」编写第一条。':'Choose “New hint” to write the first hint.',
  '出现时机':'Show when', '出现位置':'Location', '提示形式':'Format',
  '匹配当前子目标':'Match the current goal', '分支名':'Branch name', '例如 succ':'For example, succ',
  '目标中包含的文字':'Text in the goal', '例如 0 +':'For example, 0 +',
  '至少填一项。两项都填时，必须同时满足。每个目标只显示第一条匹配的提示。':'Fill in either condition or both. When both are set, both must match. The first matching hint is shown.',
  '填入当前分支和目标':'Use the current branch and goal', '有待证目标时，可从当前分支复制匹配条件。':'You can copy these conditions from a live goal in the proof panel.',
  '提示内容':'Hint text', '写给学生的下一条线索…':'Write a clue for the student…', '提示预览':'Hint preview',
  '↑ 上移':'↑ Move up', '↓ 下移':'↓ Move down', '删除这条提示':'Remove hint', '恢复默认提示':'Restore course defaults',
  '修改保存在本机':'Changes are saved locally', '取消':'Cancel', '仅用于本次试玩':'Use for this session', '保存并试玩':'Save and try',
  '学生点击「获取提示」':'The student requests help', 'Lean 报告步骤有误':'Lean rejects a step', '当前目标满足条件':'The current goal matches',
  '证明状态':'Proof state', '工作区':'Workspace', '工具箱':'Toolbox', '文字':'Text', '高亮并提示':'Highlight and hint', '代码示例':'Code example',
  '预览 · {anchor}':'Preview · {anchor}', '新提示':'New hint', '还没有提示':'No hints yet',
  '请为第 {n} 条提示填写分支名或目标中的文字。':'Enter a branch name or goal text for hint {n}.',
  '请补全第 {n} 条提示，或移除空提示。':'Fill in hint {n} or remove the empty hint.',
  '浏览器无法保存修改。你仍可在本次试玩中使用这些提示。':'This browser could not save the changes. You can use them for this session.',
  '已填入当前目标。缩短匹配文字，可让提示也适用于类似目标。':'Current goal captured. Shorten its text to match similar goals.',
  '已恢复课程默认提示，保存后生效。':'Course defaults restored. Save to apply them.',
  '对应的证明步骤':'Matching proof steps', '证明开始时':'At the beginning of the proof',
  '提示语言：{language}':'Hint language: {language}',
};

export const authorText = (zh, values) => msg(zh, english[zh], values);

export function localizeAuthorTemplate(root) {
  if (activeLocale() === 'zh') return;
  // Localize only trusted chrome; the student's and author's texts are inserted later.
  localizeChrome(root);
  const walker = root.ownerDocument.createTreeWalker(root, 4);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const key = n.nodeValue.trim();
    if (Object.hasOwn(english, key)) n.nodeValue = n.nodeValue.replace(key, () => authorText(key));
  }
  for (const el of [root,...root.querySelectorAll('[aria-label],[placeholder]')]) {
    for (const attr of ['aria-label','placeholder']) {
      const key = el.getAttribute(attr);
      if (Object.hasOwn(english,key)) el.setAttribute(attr, authorText(key));
    }
  }
}
