// Published worlds in each pinned Game.lean, and the imports in their world files.
const nng = 'https://github.com/leanprover-community/NNG4/blob/6dfc8b9a46b1e6d7bf928b0e1c8fe86d9f377e37';
const logic = 'https://github.com/Trequetrum/lean4game-logic/blob/40ceec5f3ca5dce6cec2800b8f5e4927631ca2da';
const nngWorlds = [
  ['tutorial', 'Tutorial', 'L01rfl L02rw L03two_eq_ss0 L04rw_backwards L05add_zero L06add_zero2 L07add_succ L08twoaddtwo'],
  ['addition', 'Addition', 'L01zero_add L02succ_add L03add_comm L04add_assoc L05add_right_comm'],
  ['multiplication', 'Multiplication', 'L01mul_one L02zero_mul L03succ_mul L04mul_comm L05one_mul L06two_mul L07mul_add L08add_mul L09mul_assoc'],
  ['power', 'Power', 'L01zero_pow_zero L02zero_pow_succ L03pow_one L04one_pow L05pow_two L06pow_add L07mul_pow L08pow_pow L09add_sq L10FLT'],
  ['implication', 'Implication', 'L01exact L02exact2 L03apply L04succ_inj L05succ_inj2 L06intro L07intro2 L08ne L09zero_ne_succ L10one_ne_zero L11two_add_two_ne_five'],
  ['advaddition', 'AdvAddition', 'L01add_right_cancel L02add_left_cancel L03add_left_eq_self L04add_right_eq_self L05add_right_eq_zero L06add_left_eq_zero'],
  ['less-or-equal', 'LessOrEqual', 'L01le_refl L02zero_le L03le_succ_self L04le_trans L05le_zero L06le_antisymm L07or_symm L08le_total L09le_of_succ_le_succ L10le_one L11le_two'],
  ['advanced-multiplication', 'AdvMultiplication', 'L01mul_le_mul_right L02mul_left_ne_zero L03eq_succ_of_ne_zero L04one_le_of_ne_zero L05le_mul_right L06mul_right_eq_one L07mul_ne_zero L08mul_eq_zero L09mul_left_cancel L10mul_right_eq_self'],
  ['algorithm', 'Algorithm', 'L01add_left_comm L02add_algo1 L03add_algo2 L04add_algo3 L05pred L06is_zero L07succ_ne_succ L08decide L09decide2'],
];
const logicTopics = [['and', 'And', 8], ['imp', 'Imp', 9], ['not', 'Not', 12], ['or', 'Or', 8], ['iff', 'Iff', 7]];

export const sourceByLevel = new Map();
for (const [prefix, world, files] of nngWorlds) {
  files.split(' ').forEach((file, index) => {
    sourceByLevel.set(prefix + '-' + (index + 1), nng + '/Game/Levels/' + world + '/' + file + '.lean');
  });
}
for (const [prefix, name, count] of logicTopics) {
  for (const track of ['Intro', 'Tactic']) {
    for (let i = 1; i <= count; i++) {
      const path = '/Game/Levels/' + name + track + '/L' + String(i).padStart(2, '0') + '.lean';
      sourceByLevel.set('logic-' + prefix + '-' + track.toLowerCase() + '-' + i, logic + path);
    }
  }
}
