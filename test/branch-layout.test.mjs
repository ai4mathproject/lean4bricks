import test from 'node:test';
import assert from 'node:assert/strict';
import {branchLayout} from '../ui/branch-layout.js';

const g = (id,name='',target='P') => ({id,name,target,context:[]});

test('a rewrite stays in its existing branch and identical sibling targets remain distinct', () => {
  const [root,a,b,c] = ['root','a','b','c'].map(id=>g(id));
  const {rows,pending} = branchLayout([[root],[a,b],[c,b],[b],[]],4);
  assert.deepEqual(rows.map(x=>x.depth),[0,1,1,1]);
  assert.equal(rows[1],rows[2]);
  assert.notEqual(rows[2],rows[3]);
  assert.deepEqual(rows.slice(1).map(x=>x.index),[0,0,1]);
  assert.deepEqual(pending,[]);
});

test('nested splits add a level, and completing a branch returns to the correct sibling', () => {
  const r=g('r'), z=g('z','zero'), s=g('s','succ'), l=g('l','zero.left'), h=g('h','zero.right');
  const states=[[r],[z,s],[l,h,s],[h,s],[s]];
  const {rows,pending}=branchLayout(states,4);
  assert.deepEqual(rows.map(x=>x.depth),[0,1,2,2]);
  assert.equal(rows[2].parent,rows[1]);
  assert.equal(rows[3].name,'zero.right');
  assert.deepEqual(pending.map(x=>[x.depth,x.name]),[[1,'succ']]);
});

test('an operation addressing a non-first goal or multiple branches is not attached to the wrong branch', () => {
  const r=g('r'), a=g('a'), b=g('b');
  assert.equal(branchLayout([[r],[a,b],[a]],2).rows[1].index,1);
  assert.equal(branchLayout([[r],[a,b],[]],2).rows[1].depth,0);
  assert.deepEqual(branchLayout([[r],null,null],2).pending,[]);
});
