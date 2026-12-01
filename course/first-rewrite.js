// This lesson uses ordinary Lean rw: rewriting finishes the resulting reflexive goal.
export const firstRewriteReading = {
  zh: '要证明 `2 * y = 2 * (x + 7)`，先比较乘号右边的部分。假设 `h : y = x + 7` 给出了两者之间的等式。在「改写」积木中选 `h`，或者输入 `rw [h]`，就能把左边的 `y` 换成 `x + 7`。这一步之后等号两边完全相同，Lean 会自动完成证明。',
  en: 'The goal is `2 * y = 2 * (x + 7)`. The hypothesis `h : y = x + 7` lets you replace the `y` on the left with `x + 7`. Choose `h` in the Rewrite block, or enter `rw [h]`. Both sides now read `2 * (x + 7)`, so Lean closes the goal in this one step.',
  de: 'Das Ziel ist `2 * y = 2 * (x + 7)`. Mit der Annahme `h : y = x + 7` kannst du links `y` durch `x + 7` ersetzen. Wähle `h` im Umschreibeblock oder gib `rw [h]` ein. Danach sind beide Seiten gleich und Lean schließt das Ziel.',
  fr: 'Le but est `2 * y = 2 * (x + 7)`. L’hypothèse `h : y = x + 7` permet de remplacer `y` à gauche par `x + 7`. Choisis `h` dans le bloc de réécriture ou saisis `rw [h]`. Les deux membres sont alors identiques et Lean clôt le but.',
  it: 'L’obiettivo è `2 * y = 2 * (x + 7)`. L’ipotesi `h : y = x + 7` consente di sostituire `y` a sinistra con `x + 7`. Seleziona `h` nel blocco di riscrittura oppure inserisci `rw [h]`. I due membri coincidono e Lean chiude l’obiettivo.',
  ko: '목표는 `2 * y = 2 * (x + 7)`입니다. 가정 `h : y = x + 7`을 이용하면 왼쪽의 `y`를 `x + 7`로 바꿀 수 있습니다. 다시 쓰기 블록에서 `h`를 선택하거나 `rw [h]`를 입력하세요. 양변이 같아져 Lean이 이 한 단계로 증명을 마칩니다.',
  'pt-BR': 'O objetivo é `2 * y = 2 * (x + 7)`. A hipótese `h : y = x + 7` permite trocar o `y` à esquerda por `x + 7`. Escolha `h` no bloco de reescrita ou digite `rw [h]`. Os dois lados ficam iguais e o Lean conclui a prova.',
  ru: 'Цель — `2 * y = 2 * (x + 7)`. Гипотеза `h : y = x + 7` позволяет заменить `y` слева на `x + 7`. Выберите `h` в блоке переписывания или введите `rw [h]`. Обе стороны совпадут, и Lean завершит доказательство за один шаг.',
  uk: 'Мета — `2 * y = 2 * (x + 7)`. Гіпотеза `h : y = x + 7` дає змогу замінити `y` ліворуч на `x + 7`. Оберіть `h` у блоці переписування або введіть `rw [h]`. Обидві частини стануть однаковими, і Lean завершить доведення.',
};
