import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {installTheoremPicker} from '../ui/theorem-picker.js';

function fixture(t) {
  const {window}=new JSDOM(`<main><div data-palette>
    <select data-theorem="apply"><option>one</option><option>two</option><option data-manual="true">Custom</option></select>
    <select class="apply-location"><option>⊢</option><option>h</option></select>
    <select class="rewrite-rule-select"><option>rw [one]</option><option>rw [← one]</option></select>
    <select class="have-source"><option value="">Choose</option><option>two</option></select>
    <select class="application-results" hidden><option>apply one</option></select>
    </div><div data-steps><select data-theorem="exact"><option>one _ _</option><option>h</option></select></div></main>`);
  t.after(()=>window.close());
  const root=window.document.querySelector('main');
  const level={courseLocale:'zh',priorTheorems:[
    {name:'one',label:'第一条',group:'整数',signature:'one : x = y'},
    {name:'two',label:'第二条',group:'等式',description:'对称性',given:'x = y',conclusion:'y = x',signature:'two : x = y → y = x'},
  ]};
  const picker=installTheoremPicker(root,{getLevel:()=>level,getTheorems:()=>level.priorTheorems,
    getContext:s=>[s.closest('[data-steps]')?'h : x = 7':'h : x = 5'],hideTooltip:()=>{}});
  picker.refresh();
  const $=s=>root.querySelector(s);
  const open=s=>$(s).nextElementSibling.click();
  const hover=el=>el.dispatchEvent(new window.MouseEvent('pointerenter'));
  const key=(el,key)=>el.dispatchEvent(new window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  return {$,open,root,hover,key,window};
}
test('browsing a card preserves the active choice, focus and editor until explicit selection',t=>{
  const {$,open,hover,key}=fixture(t);
  const field=$('[data-theorem=apply]');
  let edits=0;
  field.addEventListener('change',()=>edits++);
  open('[data-theorem=apply]');
  assert.equal($('.theorem-option').textContent,'第一条');
  hover($('[data-value=two]'));
  assert.match($('.theorem-preview').textContent,/第二条.*对称性.*已知x = y.*推出y = x.*Lean.*two : x = y → y = x/u);
  assert.equal(field.value,'one');
  key($('.theorem-search'),'Escape');
  assert.equal($('dialog'),null);
  assert.equal(field.ownerDocument.activeElement,field.nextElementSibling);
  assert.equal(edits,0);
  open('[data-theorem=apply]');
  $('[data-value=two]').click();
  assert.equal(field.value,'two');
  assert.equal(edits,1);
  assert.equal(field.nextElementSibling.textContent,'第二条');
  open('[data-theorem=apply]');
  $('[data-value=Custom]').click();
  assert.equal(field.selectedOptions[0].dataset.manual,'true');
  assert.equal(edits,2);
});
test('search, keyboard and reverse rw preserve Lean commands and leave destinations alone',t=>{
  const {$,open,window,key}=fixture(t);
  assert.ok(!$('.apply-location').classList.contains('theorem-native'));
  open('.rewrite-rule-select');
  key($('.theorem-search'),'ArrowDown');
  assert.match($('.theorem-preview').textContent,/反向改写/);
  $('.theorem-use').click();
  assert.equal($('.rewrite-rule-select').value,'rw [← one]');
  open('[data-theorem=exact]');
  assert.equal($('.theorem-option').textContent,'第一条');
  assert.equal($('.theorem-option').dataset.value,'one _ _');
  const search=$('.theorem-search');
  search.value='x = 5';
  search.dispatchEvent(new window.Event('input'));
  assert.equal($('.theorem-option'),null);
  assert.ok($('.theorem-use').disabled);
  search.value='x = 7';
  search.dispatchEvent(new window.Event('input'));
  assert.match($('.theorem-preview').textContent,/h : x = 7/);
  key(search,'Enter');
  assert.equal($('[data-theorem=exact]').value,'h');
});
test('touch previews before use, and a stale option cannot commit after a Lean refresh',async t=>{
  const {$,open,window}=fixture(t);
  const field=$('.have-source');
  open('.have-source');
  const item=$('[data-value=two]');
  const touch=new window.Event('pointerdown');
  Object.defineProperty(touch,'pointerType',{value:'touch'});
  item.dispatchEvent(touch);
  item.click();
  assert.equal(field.value,'');
  assert.match($('.theorem-preview').textContent,/第二条/);
  $('.theorem-use').click();
  assert.equal(field.value,'two');
  const results=$('.application-results');
  assert.ok(results.nextElementSibling.hidden);
  results.hidden=false;
  await Promise.resolve();
  open('.application-results');
  const stale=$('.theorem-option');
  results.replaceChildren(new window.Option('apply two','apply two'));
  let changes=0;
  results.addEventListener('change',()=>changes++);
  stale.click();
  assert.equal(changes,0);
  assert.equal($('.theorem-option').dataset.value,'apply two');
  results.remove();
  await Promise.resolve();
  assert.equal($('dialog'),null);
});
