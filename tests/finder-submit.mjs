import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the real component's submit handler without a browser or provider request.
function renderFinder({groupMode=false,device=false,pending=false}={}) {
  const diners=[{id:'you',name:'You',wants:'Japanese',avoids:'',restrictions:'',notes:''}];
  const states=[groupMode,diners,'Japanese',true,device?'device':'Morningside Heights',device?{lat:40.81,lon:-73.96}:undefined,false,''];
  let index=0,inTransition=false;
  const submissions=[],updates=[];
  const jsx=(type,props)=>({type,props});
  const loaded={exports:{}};
  const deps={
    react:{useState:()=>{const i=index++;return [states[i],value=>updates.push([i,value])]},useActionState:()=>[{},data=>{assert.equal(inTransition,true);submissions.push(Object.fromEntries(data))},pending],startTransition:fn=>{inTransition=true;try{fn()}finally{inTransition=false}}},
    'react/jsx-runtime':{jsx,jsxs:jsx,Fragment:'fragment'},
    'next/link':{},'./order-suggestions':{},'./actions':{findRestaurants:()=>{}},
    '@/lib/restaurant-search':{SEARCH_AREAS:[{name:'Lower East Side'},{name:'Morningside Heights'}]},
  };
  const code=ts.transpileModule(fs.readFileSync('app/eat/finder.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(code,{module:loaded,exports:loaded.exports,require:name=>{assert.ok(name in deps,name);return deps[name]},FormData:class{constructor(source){const data=new FormData();for(const [key,value] of source.entries())data.append(key,value);return data;}},JSON});
  const tree=loaded.exports.default({});
  const form=tree.props.children[0];
  return {form,submissions,updates,diners};
}
for(const mode of ['solo','group','device'])test(`${mode} search prevents reset and submits the same area/radius on the next click`,()=>{
  const h=renderFinder({groupMode:mode==='group',device:mode==='device'});
  assert.equal(h.form.type,'form');assert.equal(h.form.props.action,undefined);
  const values=new FormData();values.set('area',mode==='device'?'device':'Morningside Heights');values.set('radius','1000');values.set('avoids','Pizza');
  if(mode==='device'){values.set('lat','40.81');values.set('lon','-73.96');}
  let prevented=0;
  for(let i=0;i<2;i++)h.form.props.onSubmit({preventDefault(){prevented++},currentTarget:values});
  assert.equal(prevented,2);assert.deepEqual(h.submissions[0],h.submissions[1]);assert.equal(h.submissions[1].area,values.get('area'));assert.equal(h.submissions[1].radius,'1000');assert.equal(h.submissions[1].avoids,'Pizza');
  if(mode==='group')assert.deepEqual(JSON.parse(h.submissions[0].diners),h.diners);
  if(mode==='device')assert.equal(h.submissions[1].lat,'40.81');
  assert.ok(h.updates.some(([index,value])=>index===3&&value===false));
  h.form.props.onChange();assert.deepEqual(h.updates.at(-1),[3,true]);
});
test('pending state still marks the form busy',()=>{assert.equal(renderFinder({pending:true}).form.props['aria-busy'],true);});
