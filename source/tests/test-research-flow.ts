import assert from 'node:assert/strict';
import { selectedResearchSources, researchFocusIssue, AI_READING_MODES } from '../../src/common/researchScope';
import { THEMES } from '../src/core/theme/themes';
import { computeLayout } from '../src/core/layout/layoutEngine';

const counts={abstract:43,pdf:724,notes:109,highlights:0,comments:129};
const defaults={abstract:true,pdf:true,notes:false,highlights:false,comments:false};
assert.deepEqual(selectedResearchSources(undefined,counts),defaults);
assert.deepEqual(selectedResearchSources({notes:true,highlights:true},counts),
  {abstract:false,pdf:false,notes:true,highlights:false,comments:false});
for(const mode of AI_READING_MODES) {
  for(const focus of ['methods','results','discussion'] as const) {
    assert.equal(researchFocusIssue(focus,mode,true,false),mode==='full'?'':'need-full');
    assert.equal(researchFocusIssue(focus,mode,false,true),'need-full');
  }
  assert.equal(researchFocusIssue('abstract',mode,true,false),'need-abstract');
  assert.equal(researchFocusIssue('conclusion',mode,false,true),'need-conclusion');
}
assert.equal(researchFocusIssue('conclusion','key-sections',true,true,['conclusion']),'need-conclusion');
assert.equal(researchFocusIssue('conclusion','key-sections',true,false,['abstract']),'');
console.log('PASS: shared source and focus policy excludes unchecked or unavailable text');

function luminance(hex:string) {
  const channels=[1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16)/255)
    .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
}
const theme=THEMES.research;
assert.ok(1.05/(luminance(theme.rootBg)+.05)>=4.5);
const root={id:'root',text:'Topic',isExpanded:true,children:theme.branchColors.map((_,i)=>
  ({id:'branch'+i,text:'Data '+i,isExpanded:true,children:[]}))};
for(const rainbowBranches of [true,false]){
  const branches=computeLayout(root,'mindmap',theme,{rainbowBranches}).nodes.filter(n=>n.level===1);
  assert.equal(new Set(branches.map(n=>n.color)).size,rainbowBranches?theme.branchColors.length:1);
  for(const n of branches)assert.ok((luminance(n.bgColor)+.05)/(luminance(n.textColor)+.05)>=4.5);
}
console.log('PASS: colored and monochrome research branches retain readable contrast');
