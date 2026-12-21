import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import {EditorView} from '@codemirror/view';
import {setupWholeEditor} from '../ui/whole-editor.js';

test('local whole editor preserves composition, runs editing commands, and locates real source ranges', async () => {
  const dom = new JSDOM('<main><textarea></textarea></main>', {pretendToBeVisual:true});
  const w = dom.window;
  for (const key of ['window','document','MutationObserver','HTMLElement','Node','Text','Window','navigator']) {
    Object.defineProperty(globalThis,key,{value:w[key],configurable:true});
  }
  w.Range.prototype.getClientRects = () => [];
  w.Range.prototype.getBoundingClientRect = () => ({top:0,bottom:0,left:0,right:0,width:0,height:0});
  const textarea = w.document.querySelector('textarea');
  const input = [], composition = [], positions = [];
  textarea.addEventListener('input',() => input.push(textarea.value));
  for (const event of ['compositionstart','compositionend']) textarea.addEventListener(event,() => composition.push(event));
  const editor = setupWholeEditor(textarea,{onCursor:point=>positions.push(point)});
  const emit = (node, name) => node.dispatchEvent(new w.Event(name,{bubbles:true}));
  const data = {levelId:'first',source:'intro h',level:{blocks:[],context:['h : P']}};
  try {
    textarea.value = data.source;
    textarea.focus();
    emit(textarea, 'compositionstart');
    editor.refresh(data);
    await new Promise(r=>setTimeout(r,30));
    assert.equal(textarea.hidden,false);
    emit(textarea,'compositionend');
    for (let tries=0; !textarea.hidden && tries < 100; tries++) await new Promise(r=>setTimeout(r,10));
    assert.equal(textarea.hidden,true);
    const content = w.document.querySelector('.cm-content');
    const view = EditorView.findFromDOM(content);
    assert.ok(view);
    assert.ok(w.document.querySelector('.cm-lineNumbers'));
    assert.ok(content.querySelector('.lean-syntax-tactic'));
    editor.refresh({...data,source:'interval_cases t'});
    assert.equal(content.querySelector('.lean-syntax-tactic').textContent,'interval_cases');
    const key = (name,code,mods={}) => content.dispatchEvent(new w.KeyboardEvent('keydown',{key:name,keyCode:code,bubbles:true,cancelable:true,...mods}));
    editor.refresh({...data,source:'have h : True := by'});
    editor.focusLine(1,40);
    key('Enter',13);
    assert.equal(textarea.value,'have h : True := by\n  ');
    assert.ok(input.length > 0);
    editor.refresh({...data,source:'\\forall'});
    editor.focusLine(1,30);
    key('Tab',9);
    assert.equal(textarea.value,'∀');
    editor.refresh({...data,source:'3 \\bullet'});
    editor.focusLine(1,30);
    key('Tab',9);
    assert.equal(textarea.value,'3 •');
    editor.refresh({...data,source:'a + b \\ii'});
    editor.focusLine(1,30);
    key('Tab',9);
    assert.equal(textarea.value,'a + b ⅈ');
    editor.refresh({...data,source:'\\<>'});
    editor.focusLine(1,30);
    key('Tab',9);
    assert.equal(textarea.value,'⟨⟩');
    assert.deepEqual(editor.cursor(),{line:1,column:2});
    assert.equal(textarea.selectionEnd,1);
    editor.refresh({...data,source:'/- outer /- nested -/ -/\nrfl'});
    assert.equal(content.querySelector('.lean-syntax-comment').textContent,'/- outer /- nested -/ -/');
    editor.refresh({...data,source:'',goalStates:[{context:['fromCursor : True']}]});
    editor.focusLine(1);
    key(' ',32,{ctrlKey:true});
    for (let tries=0; !w.document.querySelector('.cm-tooltip-autocomplete') && tries < 100; tries++) await new Promise(r=>setTimeout(r,10));
    assert.match(w.document.querySelector('.cm-tooltip-autocomplete')?.textContent || '',/fromCursor/);
    key('Escape',27);
    const source='intro p\nexact 𝕏';
    editor.refresh({...data,source,diagnostics:[{sourceLine:2,sourceColumn:7,sourceEndLine:2,sourceEndColumn:9,message:'Unknown identifier'}]});
    editor.focusLine(2,99);
    assert.deepEqual(editor.cursor(),{line:2,column:9});
    assert.deepEqual(positions.at(-1),editor.cursor());
    assert.equal(content.querySelector('.lean-error-range').textContent,'𝕏');
    assert.equal(content.querySelectorAll('.lean-line-error').length,1);
    emit(content,'compositionstart');
    emit(content,'compositionend');
    assert.deepEqual(composition.slice(-2),['compositionstart','compositionend']);
    editor.refresh({...data,levelId:'second',source:'rfl'});
    assert.equal(content.querySelector('.lean-line-error'),null);
    assert.equal(textarea.value,'rfl');
    assert.deepEqual(editor.cursor(),{line:1,column:1});
    key('z',90,{ctrlKey:true});
    assert.equal(textarea.value,'rfl');
  } finally { editor.destroy(); dom.window.close(); }
  assert.equal(textarea.hidden,false);
});

test('line editor expands math abbreviations without replacing the rest of the line',async()=>{
  const {setupLineEditor}=await import('../ui/line-editor.js');
  const dom=new JSDOM('<main></main>');
  const {window}=dom;
  try {
    const host=window.document.querySelector('main');
    let value;
    const editor=setupLineEditor(host,{onEdit:source=>{value=source;}});
    for(const [shortcut,symbol] of [['\\bullet','•'],['\\smul','•'],['\\ii','ⅈ']]){
      const left='3 '+shortcut;
      editor.refresh({source:left+' x'});
      editor.focusLine(1,left.length);
      const input=host.querySelector('input');
      const tab=()=>input.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));
      assert.equal(tab(),false);
      assert.equal(value,'3 '+symbol+' x');
      assert.equal(input.selectionStart,3);
      assert.equal(tab(),true);
    }
  } finally {dom.window.close();}
});
