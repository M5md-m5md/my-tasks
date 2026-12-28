// Checks who sees and changes what, repeat, waits for and keys, on an in-memory copy. Run: node tools/test-team.mjs
process.env.APP_PASSWORD='pw';process.env.MCP_KEY='masterkey';
const f=await import('../api/app.js');
const B='http://localhost:3000';let fails=0;
const ok=(n,c,x)=>{if(!c)fails++;console.log(c?'ok  ':'FAIL',n,c?'':JSON.stringify(x)?.slice(0,400))};
async function x(ck,path,method='GET',body){const r=await f[method](new Request(`${B}/api/app?p=${encodeURIComponent(path)}`,{method,headers:{cookie:ck?`mt=${ck}`:''},body:body?JSON.stringify(body):undefined}));return{s:r.status,d:await r.json().catch(()=>null),c:(r.headers.get('set-cookie')||'').match(/mt=([^;]*)/)?.[1]}}
async function t0(key,name,args={}){const r=await f.POST(new Request(`${B}/api/app?mcp=${key}`,{method:'POST',body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));if(r.status!==200)return{http:r.status};const d=await r.json();return d.result.isError?{err:d.result.content[0].text}:d.result.structuredContent}
// Like a Claude that reads the list and then says why its task is new. Checks of the reading itself use t0.
async function t(key,name,args={}){let r=await t0(key,name,args);if(name!=='add_tasks'||!r.look_first)return r;
  const left=r.look_first.map(w=>w.title),near=Object.values(r.open_tasks)[0][0].id,b=await t0(key,name,{...args,look_key:r.look_key,tasks:args.tasks.filter(k=>left.includes(k.title)).map(k=>({closest:near,new_because:'Only for this test, not real work',...k}))});
  return{...b,added:[...r.added,...b.added||[]],...(r.not_added||b.not_added?{not_added:[...r.not_added||[],...b.not_added||[]]}:{})}}
const me=(await x('','login','POST',{password:'pw'})).c;
ok('wrong pw',(await x('','login','POST',{password:'zz'})).s===401);
ok('no cookie',(await x('','all')).s===401);
const sal=(await x(me,'team','POST',{name:'Salem'})).d, ab=(await x(me,'team','POST',{name:'Abey'})).d;
const S=(await x('','login','POST',{password:sal.key})).c, A=(await x('','login','POST',{password:sal.site.replace(sal.key,ab.key)})).c;
ok('cookies',S?.startsWith('Salem.')&&A?.startsWith('Abey.'),[S,A]);
{ const P='Limits test', k={}, c={}; for(const n of ['Lina','Omid']) { k[n]=(await x(me,'team','POST',{name:n,projects:[P],share:P})).d.key; c[n]=(await x('','login','POST',{password:k[n]})).c; }
  let i=0; const mk=async(ck,owner)=>(await x(ck,'tasks','POST',{title:['Paint wall','Order lamps','Call plumber','Fix gate','Buy ladder'][i++],project:P,owner,force:true})).d.id, up=(id,b)=>x(c.Lina,`tasks/${id}`,'PATCH',b);
  let id=await mk(me,'Nobody yet'); await up(id,{owner:'Omid'}); ok('passing on his task gives no right to remove it',(await up(id,{archived:true})).s===400&&(await up(id,{status:'doing'})).s===200);
  await up(id,{owner:'Nobody yet'}); await up(id,{owner:'Lina'}); ok('or to hide it on a private list',(await up(id,{project:''})).s===400);
  id=await mk(me,'Lina'); await up(id,{owner:'Muhammad'}); ok('back with him: they may edit it, not remove or move it',(await up(id,{title:'Order 3 lamps'})).s===200&&(await up(id,{project:'Majlis'})).s===400&&(await up(id,{archived:true})).s===400);
  ok('undo of giving still works',(await up(id,{owner:''})).d.owner==='');
  id=await mk(me,'Nobody yet'); await up(id,{owner:'Muhammad'}); ok('undo to unassigned works',(await up(id,{owner:'Nobody yet'})).d.owner==='Nobody yet');
  id=await mk(c.Lina,'Muhammad'); ok('a task they made and gave stays theirs to change and remove',(await up(id,{title:'Paint 2 walls'})).s===200&&(await up(id,{archived:true})).s===200); }
{ const mm=(await x(me,'team','POST',{name:'Muhammad Molla',projects:['Team test'],share:'Team test',isNew:true})).d, C=(await x('','login','POST',{password:mm.key})).c, P='team/Muhammad%20Molla', tk=(await x(me,'tasks','POST',{title:'Stays here',project:'Team test',owner:'Muhammad Molla'})).d;
  ok('a name with a space signs in',(await x(C,'all')).d.me==='Muhammad Molla');
  await x(me,P,'PATCH',{gone:true}); let z=(await x(me,'all')).d;
  ok('removed: link, cookie, list, project',(await x('','login','POST',{password:mm.key})).s===401&&(await x(C,'all')).s===401&&!z.team.some(q=>q.name==='Muhammad Molla')&&!z.projects.find(q=>q.name==='Team test').members.length,z.team);
  ok('their task stays',z.tasks.find(q=>q.id===tk.id).owner==='Muhammad Molla');
  await x(me,P,'PATCH',{gone:false}); ok('undo brings all back',(await x(C,'all')).d.projects.some(q=>q.name==='Team test'));
  await x(me,P,'PATCH',{gone:true}); const again=(await x(me,'team','POST',{name:'muhammad molla',projects:['Team test'],share:'Team test',isNew:true}));
  ok('add again: 1 person, same spelling, new link only',again.d.name==='Muhammad Molla'&&(await x(me,'all')).d.team.filter(q=>/molla/i.test(q.name)).length===1&&(await x('','login','POST',{password:again.d.key})).s===200&&(await x('','login','POST',{password:mm.key})).s===401,again.d);
  ok('a colleague cannot remove',(await x((await x('','login','POST',{password:again.d.key})).c,'team/Salem','PATCH',{gone:true})).s===403); await x(me,P,'PATCH',{gone:true}); }
for(const [n,v] of [['message',`Hi Salem\n1. Open your board:\n${sal.site}If the phone app asks\nURL: ${sal.url}\n3. Then`],['link with a dot',sal.site+'.'],['encoded link',encodeURIComponent(sal.site)],['capitals',sal.key.toUpperCase()]]) ok('sign in with '+n,(await x('','login','POST',{password:v})).c===S);
ok('cut key refused',(await x('','login','POST',{password:sal.key.slice(0,40)})).s===401);
ok('forged cookie',(await x('Salem.'+'0'.repeat(64),'all')).s===401);
let a=(await x(S,'all')).d; ok('nothing shared yet',a.me==='Salem'&&a.tasks.length===0&&a.projects.length===0&&!a.team.length&&!a.questions.length,a);
const m1=(await x(me,'tasks','POST',{title:'Secret budget',project:'Management',notes:'priv'})).d;
const m2=(await x(me,'tasks','POST',{title:'Login screen',project:'Majlis',owner:'salem',notes:'private details',source_text:'my words',about:'x',due:'2026-12-31'})).d;
ok('owner spelled as team',m2.owner==='Salem',m2);
await t('masterkey','update_task',{id:m2.id,ask:'Chase Salem',now:'Started'});
await x(me,`tasks/${m2.id}/msg`,'POST',{text:'secret note'});
ok('salem cannot see unshared',(await x(S,`tasks/${m2.id}`,'PATCH',{status:'done'})).s===400);
// no new private lists; one from before stays with its owner
ok('no project, no task',(await x(S,'tasks','POST',{title:'My private thing'})).d.error.includes('No project is shared'));
const s1={id:9001}; { const {lock,unlock}=await import('../api/_backup.js'), d=await unlock((await x(me,'backup')).d,'pw'), old=JSON.parse(d.tasks[m1.id]);
  d.projects["salem's own list"]=JSON.stringify({name:"Salem's own list",lead:'Salem',roadmap:[],files:[],views:['pipeline']});
  d.tasks[9001]=JSON.stringify({...old,id:9001,title:'My private thing',notes:'',project:"Salem's own list",owner:'Salem',giver:'Salem',maker:'Salem',by:'Salem',history:[]}); d.seq=9001; await x(me,'restore','POST',{file:await lock(d,'pw'),go:true}); }
{ const z=(await x(S,'all')).d; ok('an old own list stays',z.tasks.length===1&&z.tasks[0].owner===''&&z.projects.some(p=>p.name==="Salem's own list"),z); ok('but takes no new tasks',(await x(S,'tasks','POST',{title:'Another one',project:"Salem's own list"})).s===400);
  const n=await t('masterkey','list_projects',{private_lists:true}); ok('his side gets only a number',JSON.stringify(n)==='{"open_tasks_on_private_lists":{"Salem":1}}',n); }
a=(await x(me,'all')).d; ok('his board hides private lists',!a.tasks.some(z=>z.id===s1.id)&&!a.projects.some(p=>/own list/.test(p.name)));
ok('his claude too',(await t('masterkey','list_tasks',{search:'private thing'})).count===0&&!!(await t('masterkey','get_task',{id:s1.id})).err&&!JSON.stringify(await t('masterkey','recent_changes')).includes('private thing'));
ok('he cannot write there',(await x(me,'tasks','POST',{title:'q',project:"Salem's own list"})).s===400&&!!(await t('masterkey','set_roadmap',{project:"salem's own list",stages:[]})).err);
await x(me,'projects/Majlis/share','POST',{name:'Salem',on:true});
a=(await x(S,'all')).d; let v=a.tasks.find(z=>z.id===m2.id);
ok('salem sees Majlis',!!v&&v.owner===''&&v.giver==='Muhammad',v); ok('private parts hidden',!v.notes&&!v.source_text&&!v.msgs.length&&!v.ask&&!v.waiting&&!JSON.stringify(a).match(/secret|private details|my words|Chase|Management/i),v);
ok('his tasks shown with name',a.tasks.some(z=>z.owner==='Muhammad'));
const his=a.tasks.find(z=>z.owner==='Muhammad'); ok('salem edits and reassigns his, but not the Details',(await x(S,`tasks/${his.id}`,'PATCH',{next:'Salem checks it'})).s===200&&(await x(S,`tasks/${his.id}`,'PATCH',{notes:'x'})).s===400&&(await x(S,`tasks/${his.id}`,'PATCH',{archived:true})).s===400);
ok('salem sets his priority',(await x(S,`tasks/${his.id}`,'PATCH',{priority:'high'})).s===200); await x(S,`tasks/${his.id}`,'PATCH',{priority:'medium'});
ok('salem cannot archive given',(await x(S,`tasks/${m2.id}`,'PATCH',{archived:true})).s===400);
ok('salem cannot move given',(await x(S,`tasks/${m2.id}`,'PATCH',{project:"Salem's own list"})).s===400);
ok('salem edit status',(await x(S,`tasks/${m2.id}`,'PATCH',{status:'doing'})).d.status==='doing');
for(const [p,b] of [['projects/NEP/share',{name:'Salem',on:true}],['team',{name:'Eve'}],['projects/Majlis/msg',{text:'x'}],['questions',{question:'x'}]]) ok('403 '+p,(await x(S,p,'POST',b)).s===403);
ok('403 connector',(await x(S,'connector')).s===403);
ok('no new projects',(await x(S,'tasks','POST',{title:'z',project:'Management'})).s===400);
// priority, and today's own order
const pr=(await x(me,'tasks','POST',{title:'Prio',project:'Priority test',due:new Date(Date.now()+4*36e5).toISOString().slice(0,10)})).d; ok('priority starts medium',pr.priority==='medium'&&!('star' in pr),pr);
ok('priority high, low, back',(await x(me,`tasks/${pr.id}`,'PATCH',{priority:'High'})).d.priority==='high'&&(await t('masterkey','update_task',{id:pr.id,priority:'low'})).priority==='low'&&(await x(me,`tasks/${pr.id}`,'PATCH',{priority:'medium'})).d.priority==='medium');
ok('wrong priority refused',(await x(me,`tasks/${pr.id}`,'PATCH',{priority:'asap'})).s===400); ok('old Top 3 = high',(await t('masterkey','update_task',{id:pr.id,star:true})).priority==='high');
ok('no change shows no private parts',!('notes' in (await x(S,`tasks/${m2.id}`,'PATCH',{status:'doing'})).d)||!(await x(S,`tasks/${m2.id}`,'PATCH',{status:'doing'})).d.notes);
const oo={day:pr.due,ids:[his.id,pr.id,pr.id]}; ok('order saved once each',JSON.stringify((await x(me,'order','POST',oo)).d.ids)===JSON.stringify([his.id,pr.id])&&(await x(me,'all')).d.order.ids.length===2);
ok('order is personal',!(await x(S,'all')).d.order.ids.length&&(await x('','order','POST',oo)).s===401); ok('his claude sees the place',(await t('masterkey','list_tasks',{search:'Prio'})).tasks.find(z=>z.id===pr.id).place_today===2);
await x(me,'order','POST',{day:'2020-01-01',ids:[pr.id]}); { const od=(await x(me,'all')).d.order; ok('an old day is not kept, and today stays',!od.days['2020-01-01']&&od.ids.length===2); }
{ const next=new Date(Date.parse(pr.due+'T12:00Z')+864e5).toISOString().slice(0,10); await x(me,'order','POST',{day:next,ids:[pr.id,his.id]}); const od=(await x(me,'all')).d.order; ok('tomorrow has its own order, next to today',od.days[next][0]===pr.id&&od.days[pr.due][0]===his.id);
  await x(me,`tasks/${pr.id}`,'PATCH',{due:next}); const z=(await t('masterkey','list_tasks',{search:'Prio'})).tasks.find(z=>z.id===pr.id); ok('his claude sees the place on a later day',z.place_that_day===1&&!('place_today' in z)); } await x(me,`tasks/${pr.id}`,'PATCH',{archived:true});
// chat separate
await x(S,`tasks/${m2.id}/msg`,'POST',{text:'salem note'});
ok('salem chat private',!JSON.stringify((await x(me,'all')).d).includes('salem note')&&!JSON.stringify(await t('masterkey','inbox',{project:'Majlis'})).includes('salem note'));
ok('salem inbox',(await t(sal.key,'inbox')).count===1); await t(sal.key,'reply_on_task',{id:m2.id,text:'ok'});
v=(await x(S,'all')).d.tasks.find(z=>z.id===m2.id); ok('reply shown',v.news&&!v.waiting&&v.msgs.length===2,v);
await x(S,`tasks/${m2.id}/msg`,'POST',{text:'again'}); ok('unsend',(await x(S,`tasks/${m2.id}/unsend`,'POST')).d.unsent==='again');
ok('his inbox still',(await t('masterkey','inbox',{project:'Majlis'})).count===1);
// salem's own task, shared
const s2=(await t(sal.key,'add_tasks',{tasks:[{title:'Fix photos',project:'majlis',due:'2026-12-30',ask:'my ask',steps:['a','b']}]})).added[0];
v=(await x(me,'all')).d.tasks.find(z=>z.id===s2.id); ok('he sees Salem task',v.owner==='Salem'&&v.giver==='Salem'&&v.steps.length===2&&!v.ask,v);
ok('he can edit as lead',(await x(me,`tasks/${s2.id}`,'PATCH',{due:'2026-12-29'})).d.due==='2026-12-29');
// unassigned
const u=(await x(me,'tasks','POST',{title:'Help page',project:'Majlis',owner:'nobody'})).d;
v=(await x(S,`tasks/${u.id}`,'PATCH',{owner:''})).d; ok('take',v.owner===''&&v.giver==='Muhammad',v);
v=(await x(S,`tasks/${u.id}`,'PATCH',{owner:'Nobody yet'})).d; ok('untake',v.owner==='Nobody yet'&&v.giver==='Muhammad',v);
ok('salem gives to outsider refused',(await x(S,`tasks/${u.id}`,'PATCH',{owner:'Abey'})).s===400);
v=(await x(S,`tasks/${u.id}`,'PATCH',{owner:'Muhammad'})).d; ok('give to him',v.owner==='Muhammad'&&v.giver==='Salem',v);
v=(await x(me,'all')).d.tasks.find(z=>z.id===u.id); ok('lands on My Work',v.owner===''&&v.giver==='Salem');
v=(await x(S,`tasks/${u.id}`,'PATCH',{owner:'Nobody yet'})).d; ok('undo give',v.owner==='Nobody yet'&&v.giver==='Muhammad',v);
v=(await x(me,`tasks/${s2.id}`,'PATCH',{owner:''})).d; v=(await x(me,`tasks/${s2.id}`,'PATCH',{owner:'Salem'})).d; ok('his undo keeps giver',v.giver==='Salem',v);
// waits, repeat
ok('waits',(await x(me,`tasks/${m2.id}`,'PATCH',{after:s2.id})).d.after===s2.id); ok('no loop',(await x(me,`tasks/${s2.id}`,'PATCH',{after:m2.id})).s===400); ok('other project refused',(await x(me,`tasks/${m2.id}`,'PATCH',{after:m1.id})).s===400);
ok('salem after hidden task refused',(await x(S,`tasks/${s2.id}`,'PATCH',{after:m1.id})).d.error.includes('same project'));
const r=(await t('masterkey','add_tasks',{tasks:[{title:'Pay rent',project:'Management',due:'2027-01-31',repeat:'monthly',steps:[{t:'x',done:true}]}]})).added[0];
await x(me,`tasks/${r.id}`,'PATCH',{status:'done'}); let c=(await x(me,'all')).d.tasks.filter(z=>z.title==='Pay rent'); ok('next copy',c.length===2&&c.find(z=>z.status==='todo').due==='2027-02-28'&&!c.find(z=>z.status==='todo').steps[0].done,c);
const c2=c.find(z=>z.status==='todo'); await x(me,`tasks/${c2.id}`,'PATCH',{status:'done'}); ok('keeps the 31st',(await x(me,'all')).d.tasks.some(z=>z.title==='Pay rent'&&z.due==='2027-03-31'));
await x(me,`tasks/${c2.id}`,'PATCH',{status:'todo'}); ok('undo removes copy',(await x(me,'all')).d.tasks.filter(z=>z.title==='Pay rent').length===2);
// link to the finished work
ok('link set',(await t('masterkey','update_task',{id:m2.id,link:'https://claude.ai/artifact/x'})).link==='https://claude.ai/artifact/x');
ok('his link hidden from salem',(await t(sal.key,'get_task',{id:m2.id})).link===''); ok('bad link refused',!!(await t('masterkey','update_task',{id:m2.id,link:'javascript:alert(1)'})).err);
ok('salem adds link',(await t(sal.key,'update_task',{id:m2.id,link:'https://example.com/work'})).link==='https://example.com/work'); ok('he sees it',(await t('masterkey','get_task',{id:m2.id})).link==='https://example.com/work');
await t('masterkey','reply_on_task',{id:m2.id,text:'Ready',link:'https://claude.ai/artifact/y'}); ok('link from a reply',(await t('masterkey','get_task',{id:m2.id})).link==='https://claude.ai/artifact/y');
// one deadline per task: a date at the end of "your part" moves into the due date
const od=(await t('masterkey','add_tasks',{tasks:[{title:'One date',project:'Management',ask:'Pick a name. By Thu 31 Dec 2026.'}]})).added[0]; ok('ask date becomes due',od.due==='2026-12-31',od);
const og=async()=>{const z=await t('masterkey','get_task',{id:od.id});return [z.due,z.ask].join('|')}; ok('and leaves the words',await og()==='2026-12-31|Pick a name.',await og());
await t('masterkey','update_task',{id:od.id,ask:'Sign the form by 5 January 2027'}); ok('newer date wins',await og()==='2027-01-05|Sign the form.',await og());
ok('2 dates refused',!!(await t('masterkey','update_task',{id:od.id,ask:'Sign. By 6 Jan 2027.',due:'2027-01-09'})).err&&await og()==='2027-01-05|Sign the form.');
await t('masterkey','update_task',{id:od.id,ask:'Update the card. It was due Mon 21 Dec.'}); ok('other dates stay',await og()==='2027-01-05|Update the card. It was due Mon 21 Dec.',await og());
await t('masterkey','update_task',{id:od.id,owner:'Abey',ask:'Approve the names. By 31 Dec 2026.'}); ok("his step on someone's task stays",await og()==='2027-01-05|Approve the names. By 31 Dec 2026.',await og());
await t('masterkey','reply_on_task',{id:od.id,text:'Ready',status:'check',ask:'Check the names. By 30 Dec 2026.'}); ok('approval date becomes due',await og()==='2026-12-30|Check the names.',await og());
await t('masterkey','update_task',{id:od.id,archived:true});
// several people on one task, and giving a finished task away
const mt=async a=>(await t('masterkey','add_tasks',{tasks:[{project:'Majlis',...a}]})).added[0], g=id=>t('masterkey','get_task',{id});
const w=await mt({title:'Shared work',owner:'salem and Pheba, Salem'}); ok('names tidied',w.owner==='Salem, Pheba',w);
v=(await x(S,'all')).d.tasks.find(z=>z.id===w.id); ok('salem sees both names',v.owner==='Salem, Pheba',v); ok('salem can edit a shared task',(await x(S,`tasks/${w.id}`,'PATCH',{status:'doing'})).s===200);
ok('found by each name',(await t('masterkey','list_tasks',{owner:'Pheba'})).tasks.some(z=>z.id===w.id)&&(await t('masterkey','list_tasks',{owner:'Salem'})).tasks.some(z=>z.id===w.id)&&(await t(sal.key,'list_tasks',{owner:'me'})).tasks.some(z=>z.id===w.id));
v=await t('masterkey','update_task',{id:w.id,owner:'me, Salem'}); ok('with him',v.owner==='Muhammad, Salem',v); ok('his list has it',(await t('masterkey','list_tasks',{owner:'me'})).tasks.some(z=>z.id===w.id));
ok('salem names an outsider: refused',(await x(S,`tasks/${w.id}`,'PATCH',{owner:'Salem, Fatima'})).s===400);
ok('longer names stay whole',(await t('masterkey','update_task',{id:w.id,owner:'Muhammad Molla, Pheba, Abdullah Al Mansoori, Rajeswari'})).owner==='Muhammad Molla, Pheba, Abdullah Al Mansoori, Rajeswari'); ok('Muhammad Molla is not him',!(await t('masterkey','list_tasks',{owner:'me'})).tasks.some(z=>z.id===w.id));
const fr=await mt({title:'Rates',owner:'Fatima',status:'check',now:'Rates are ready.',ask:'Check the rates.',next:'Fatima sends them.',notes:'Start'});
v=(await x(me,`tasks/${fr.id}`,'PATCH',{owner:'Muhammad Molla'})).d; ok('given away: starts again',v.status==='todo'&&v.ask===''&&v.now==='With Muhammad Molla. Not started yet.'&&/comes back for approval/.test(v.next)&&/^Start\n.*Check the rates\. It was: Rates are ready\. Next was: Fatima sends them\.$/.test(v.notes),v);
v=(await x(me,`tasks/${fr.id}`,'PATCH',{owner:'Fatima',status:'check',now:'Rates are ready.',ask:'Check the rates.',next:'Fatima sends them.',notes:'Start'})).d; ok('undo puts all back',v.owner==='Fatima'&&v.status==='check'&&v.ask==='Check the rates.'&&v.notes==='Start'&&v.next==='Fatima sends them.',v);
v=await t('masterkey','update_task',{id:fr.id,owner:'Salem',status:'check',ask:'Check it.'}); ok('owner and check together stay',v.status==='check'&&v.ask==='Check it.',v);
v=await t('masterkey','update_task',{id:fr.id,status:'doing'}); v=await t('masterkey','update_task',{id:fr.id,status:'check'}); ok('a normal finish still asks him',v.status==='check'&&v.owner==='Salem');
v=await t('masterkey','update_task',{id:fr.id,owner:''}); ok('taking it himself keeps it',v.status==='check'&&v.owner==='',v);
v=await t('masterkey','update_task',{id:fr.id,owner:'nobody'}); ok('unassigned leaves approvals',v.status==='todo'&&v.now==='Nobody has this task yet.',v);
const o1=await mt({title:'Call the venue',now:'Venue has 2 dates.',ask:'Call them.'}); v=await t('masterkey','update_task',{id:o1.id,owner:'Salem'}); ok('his own task: his part goes',v.ask===''&&v.now==='Venue has 2 dates.'&&/Your part was: Call them\./.test(v.notes),v);
ok('salem never sees his part',!JSON.stringify(await t(sal.key,'get_task',{id:o1.id})).includes('Call them'));
for(const z of [w,fr,o1]) await t('masterkey','update_task',{id:z.id,archived:true});
// telling people on Slack: only his tap on the site approves a message, and it goes out once
const tl=await mt({title:'Tell test',owner:'Pheba'}), post=(b,ck=me)=>x(ck,`tasks/${tl.id}/tell`,'POST',b), box=async()=>((await t('masterkey','inbox',{project:'Majlis'})).slack_to_send||[]);
ok('nothing to send before his tap',(await box()).length===0); ok('salem cannot approve one',(await post({to:'Pheba',text:'hi'},S)).s===403); ok('no tool can approve one',!(await t('masterkey','update_task',{id:tl.id,tell:{to:['Pheba'],text:'x',ids:[],state:'ready'}})).tell);
ok('empty refused',(await post({to:'Pheba',text:' '})).s===400); ok('only people on the task',(await post({to:'Abey',text:'hi'})).s===400);
v=(await post({to:'Pheba',text:'Hello\nPheba'})).d; ok('approved',v.tell?.state==='ready',v); ok('hidden from salem',!(await t(sal.key,'get_task',{id:tl.id})).slack_message);
let q1=await box(); ok('handed over word for word',q1.length===1&&q1[0].text==='Hello\nPheba'&&q1[0].send_to[0]==='Pheba',q1); ok('only once',(await box()).length===0); ok('no cancel while sending',(await post({cancel:true})).s===400);
v=await t('masterkey','told_on_slack',{id:tl.id}); ok('sent',v.slack_message==='sent',v); ok('no cancel after',(await post({cancel:true})).s===400);
await post({to:'Pheba',text:'2'}); ok('cancel',!(await post({cancel:true})).d.tell&&(await box()).length===0);
await post({to:'Pheba',text:'3'}); ok('asked again after a cancel',(await box())[0]?.text==='3'); ok('problem shown',(await t('masterkey','reply_on_task',{id:tl.id,text:'Not sent on Slack: 2 people have this name.'})).slack_message==='failed'&&(await t('masterkey','get_task',{id:tl.id})).slack_message.problem==='2 people have this name.');
await post({to:'Pheba',text:'4'}); await x(me,`tasks/${tl.id}`,'PATCH',{owner:'Abey'}); ok('dropped when the task moves on',(await box()).length===0&&!(await t('masterkey','get_task',{id:tl.id})).slack_message);
await t('masterkey','update_task',{id:tl.id,archived:true});
// the lock on each project's notes
const M='masterkey', inb=o=>t(M,'inbox',o), L=(id,b)=>x(me,`locks/${id}`,'POST',b), pend=async()=>(await x(me,'all')).d.locks.list;
const nm=await mt({title:'Majlis note'}), nx=(await t(M,'add_tasks',{tasks:[{project:'Management',title:'Other note'}]})).added[0];
for(const [z,w] of [[nm,'MAJ-SECRET'],[nx,'MAN-SECRET']]) await x(me,`tasks/${z.id}/msg`,'POST',{text:w});
ok('no open-all door',!!(await inb({})).err&&!!(await inb({others:true})).err&&!!(await inb({others:true,project:'Majlis'})).err); ok('before the switch a named project still reads',JSON.stringify(await inb({project:'Majlis'})).includes('MAJ-SECRET')&&!!(await inb({project:'Majlis'})).no_lock_yet);
const cj=await inb({ask_code:true,project:'majlis',from:'Majlis chat'}), cg=await inb({ask_code:true,project:'Management',from:'Management chat'}); ok('codes asked',!!cj.code&&!!cg.code&&cj.code!==cg.code&&cj.works===false,cj);
ok('unknown project refused',!!(await inb({ask_code:true,project:'Nope',from:'x'})).err); ok('no name refused',!!(await inb({ask_code:true,project:'Majlis'})).err);
ok('code does not work before Allow',/not tapped Allow/.test((await inb({project:'Majlis',code:cj.code})).err)); let lk=await pend(); ok('site never shows the code',lk.length===2&&!JSON.stringify(lk).includes(cj.code)&&!lk[0].hash,lk);
const lj=lk.find(z=>z.from==='Majlis chat').id, lg=lk.find(z=>z.from==='Management chat').id;
ok('only he can allow',(await x(S,`locks/${lj}`,'POST',{})).s===403&&(await x('',`locks/${lj}`,'POST',{})).s===401); await L(lj,{}); await L(lg,{});
let ij=await inb({project:'Majlis',code:cj.code}); ok('right code opens',JSON.stringify(ij).includes('MAJ-SECRET')&&!JSON.stringify(ij).includes('MAN-SECRET')&&!ij.no_lock_yet,ij); ok('code alone opens its own',JSON.stringify(await inb({code:cg.code})).includes('MAN-SECRET')&&!JSON.stringify(await inb({code:cg.code})).includes('MAJ-SECRET'));
for(const [n,o] of Object.entries({'no code':{project:'Majlis'},'wrong project':{project:'Management',code:cj.code},'2 projects, 1 code':{project:'Majlis, Management',code:cj.code},'made-up code':{project:'Majlis',code:'note-xyz'},'others with a code':{others:true,code:cj.code}})) { const e=await inb(o); ok('refused: '+n,/^Refused/.test(e.err)&&!/SECRET/.test(e.err),e); }
const leak=async(n,a={})=>JSON.stringify(await t(M,n,a)); ok('no side door to read',!(await Promise.all([leak('get_task',{id:nx.id}),leak('get_task',{id:nx.id,code:cj.code}),leak('list_tasks',{search:'note'}),leak('update_task',{id:nx.id,about:'z'}),leak('list_projects'),leak('recent_changes')])).join('').includes('MAN-SECRET')); ok('own code reads it',(await leak('get_task',{id:nx.id,code:cg.code})).includes('MAN-SECRET'));
ok('cannot answer for another',/^Refused/.test((await t(M,'reply_on_task',{id:nx.id,text:'hi',code:cj.code})).err)&&/^Refused/.test((await t(M,'reply_on_task',{id:nx.id,text:'hi'})).err)); ok('cannot carry it off',/^Refused/.test((await t(M,'update_task',{id:nx.id,project:'Majlis',code:cj.code})).err)&&/^Refused/.test((await t(M,'update_task',{id:nx.id,archived:true})).err)&&/^Refused/.test((await t(M,'update_tasks',{updates:[{id:nx.id,project:'Majlis'}],code:cj.code})).updated[0].error));
ok('still waiting after all that',(await inb({code:cg.code})).tasks.some(z=>z.id===nx.id)); ok('others can still add news',(await t(M,'update_task',{id:nx.id,add_note:'News'})).waiting===true);
ok('owner answers',(await t(M,'reply_on_task',{id:nx.id,text:'Done',code:cg.code})).messages===2); ok('open board stays open',(await t(M,'reply_on_task',{id:nx.id,text:'Update'})).messages===3);
await x(me,'projects/Management/msg','POST',{text:'PROJ-SECRET'}); ok('project update hidden and guarded',!(await leak('list_projects')).includes('PROJ-SECRET')&&!(await leak('set_roadmap',{project:'Management',stages:[]})).includes('PROJ-SECRET')&&/^Refused/.test((await t(M,'reply_on_project',{project:'Management',text:'x',code:cj.code})).err)&&!!(await t(M,'reply_on_project',{project:'Management',text:'ok',code:cg.code})).messages);
await x(me,`tasks/${nx.id}`,'PATCH',{owner:'Pheba'}); await x(me,`tasks/${nx.id}/tell`,'POST',{to:'Pheba',text:'SLACK-SECRET'}); ok('slack message locked too',!JSON.stringify([await inb({code:cj.code}),await t(M,'get_task',{id:nx.id}),await t(M,'list_tasks')]).includes('SLACK-SECRET')&&/^Refused/.test((await t(M,'told_on_slack',{id:nx.id,code:cj.code})).err)&&/^Refused/.test((await t(M,'reply_on_task',{id:nx.id,text:'Sent on Slack'})).err)&&(await inb({code:cg.code})).slack_to_send?.[0].text==='SLACK-SECRET'&&(await t(M,'told_on_slack',{id:nx.id,code:cg.code})).slack_message==='sent');
await L(lj,{off:true}); ok('taken back: shut, not open',/^Refused/.test((await inb({project:'Majlis',code:cj.code})).err)&&/^Refused/.test((await inb({project:'Majlis'})).err)); await L(lj,{}); ok('allowed again',!(await inb({project:'Majlis',code:cj.code})).err);
const c0=await inb({ask_code:true,project:'Majlis, Management',from:'New chat'}); const c3=await inb({ask_code:true,project:'Majlis',from:'New chat'}); ok('a new request replaces the old one',(await pend()).filter(z=>z.from==='New chat').length===1&&/^Refused/.test((await inb({project:'Majlis',code:c0.code})).err)); await L((await pend()).find(z=>z.from==='New chat').id,{}); ok('1 reader per project',!!(await inb({project:'Majlis',code:cj.code})).err&&!(await inb({project:'Majlis',code:c3.code})).err);
const nd=await t(M,'add_tasks',{tasks:[{project:'Third',title:'t'}]}); ok('third open before lock-all',!(await inb({project:'Third'})).err); await x(me,'locks','POST',{all:true}); ok('lock the rest',/^Refused/.test((await inb({project:'Third'})).err)&&!(await inb({code:cg.code})).err); await inb({ask_code:true,project:'Third',from:'No chat'}); const ln=(await pend()).find(z=>z.from==='No chat').id; await L(ln,{no:true}); ok('No removes it',!(await pend()).some(z=>z.id===ln));
{ // connected or not: yes needs an allowed code and a fresh check with it
const conn=async n=>(await x(me,'all')).d.locks.conn[n.toLowerCase()], raw=globalThis.Date.now;
await x(me,'locks','POST',{all:false}); await t(M,'add_tasks',{tasks:[{project:'Conn',title:'conn t'}]});
ok('new project: not set up',(await conn('Conn')).state==='none'); await inb({project:'Conn'}); let c=await conn('Conn'); ok('reads with no code: not connected',c.state==='nocode'&&!c.on,c);
const cc=await inb({ask_code:true,project:'Conn',from:'Conn chat'}); ok('waits for Allow',(await conn('Conn')).state==='ask');
await new Promise(r=>setTimeout(r,5)); await L((await pend()).find(z=>z.from==='Conn chat').id,{}); ok('allowed, no check yet',(await conn('Conn')).state==='fresh');
await inb({project:'Conn'}); c=await conn('Conn'); ok('refused check is named',c.state==='refused'&&!!c.refused,c);
await new Promise(r=>setTimeout(r,5)); await inb({project:'Conn',code:cc.code}); c=await conn('Conn'); ok('check with the code: connected',c.on&&!c.why&&c.from==='Conn chat',c);
const lp=(await t(M,'list_projects')).items.find(p=>p.name==='Conn'); ok('claude sees it too',lp.connected===true&&!!lp.last_check,lp);
Date.now=()=>raw()+4*3600e3; c=await conn('Conn'); Date.now=raw; ok('no check for 4 hours: not connected',c.state==='stale'&&!c.on,c);
await L((await pend()).find(z=>z.from==='Conn chat').id,{off:true}); ok('code taken back',(await conn('Conn')).state==='off'); }
ok('colleagues see no locks',(await x(S,'all')).d.locks===null); await x(me,'locks','POST',{all:false});
for(const z of [nm,nx,nd.added[0]]) await x(me,`tasks/${z.id}`,'PATCH',{archived:true});
// Claude reads what is there before it adds
{ const M='masterkey', P='Reading', mk=async(tasks,o={},k=M)=>t0(k,'add_tasks',{tasks,...o}), T=o=>({project:P,...o}), n=async()=>(await t0(M,'list_tasks',{project:P})).count;
let r=await mk([T({title:'Plan the move out of Slack',about:'Leave Slack by March',steps:['Get invoices']}),T({title:'Hire a photographer'})]); ok('empty project: straight in',r.added.length===2&&!r.look_first,r);
const [slack,photo]=r.added.map(z=>z.id); await x(me,'tasks','POST',{title:'Agree the lawyer contract terms',project:'Reading two'});
r=await mk([T({title:'Support rota and quiet switch date',owner:'Abey',due:'2027-02-15'}),T({title:'Print name cards'})]);
ok('first call saves nothing and shows the list',!r.added.length&&r.look_first.length===2&&r.open_tasks[P].length===2&&r.open_tasks[P].some(z=>z.steps?.[0]==='Get invoices')&&r.look_key&&await n()===2,r);
const key=r.look_key; let q=await mk([T({title:'Print name cards'})],{look_key:key}); ok('a key alone is not enough, and the list is not sent twice',!q.added.length&&/new_because/.test(q.look_first[0].why)&&!q.open_tasks,q);
q=await mk([T({title:'Print name cards',closest:999999,new_because:'Cards for the new office team'})],{look_key:key}); ok('closest must be in the list',!q.added.length,q);
q=await mk([T({title:'Print name cards',closest:photo,new_because:'Cards for the new office team'})]); ok('no key, no task',!q.added.length&&!!q.open_tasks,q);
q=await mk([T({title:'Print name cards',closest:photo,new_because:'Cards for the new office team'})],{look_key:'made-up'}); ok('a made-up key does not work',!q.added.length,q);
q=await mk([{title:'Support rota and quiet switch date',owner:'Abey',due:'2027-02-15',step_of:slack},T({title:'Print name cards',closest:photo,new_because:'Cards for the new office team'})],{look_key:key});
const g=await t0(M,'get_task',{id:slack}); ok('1 step, 1 new task',q.added.length===1&&q.added_as_steps[0].id===slack&&g.steps.length===2&&g.steps[1].t==='Support rota and quiet switch date'&&/Abey, due 2027-02-15/.test(g.notes)&&await n()===3,[q,g.steps,g.notes]);
q=await mk([{title:'Support rota and quiet switch date',step_of:slack}]); ok('same step not twice',(await t0(M,'get_task',{id:slack})).steps.length===2,q);
await x(me,'tasks','POST',{title:'Book a drone pilot',project:P}); q=await mk([T({title:'Film the roof',closest:photo,new_because:'A video, not photos of people'})],{look_key:key}); ok('added by someone else since: read that one too',!q.added.length&&q.open_tasks[P].length===1&&q.open_tasks[P][0].title==='Book a drone pilot',q);
q=await mk([T({title:'Film the roof',closest:photo,new_because:'A video, not photos of people'})],{look_key:key}); ok('then it goes in',q.added.length===1,q);
q=await mk([{project:'Reading three',title:'Check lawyer contract terms again'}]); ok('close task in another project is shown',!q.added.length&&(q.not_added||Object.keys(q.open_tasks||{})[0]==='Reading two'),q);
await t0(M,'update_task',{id:photo,status:'done'}); q=await mk([{title:'Pick lenses',step_of:photo}]).catch(e=>e); ok('no step in a done task',/reopen/.test(q.err||''),q);
await x(me,'team','POST',{name:'Rima',projects:[P],share:P}); const rk=(await x(me,'team','POST',{name:'Rima',projects:[P],share:P})).d.key;
q=await mk([T({title:'Order chairs'})],{},rk); ok('a colleague\'s Claude reads first too, only its own projects',!q.added?.length&&!!q.open_tasks?.[P]&&Object.keys(q.open_tasks).length===1,q);
const hk=(await mk([T({title:'Order chairs'})])).look_key; ok('a key is personal',!(await mk([T({title:'Order chairs',closest:slack,new_because:'Chairs for the office'})],{look_key:hk},rk)).added.length);
q=await mk([{title:'Rima part',owner:'Rima',due:'2027-01-05',step_of:slack}],{},rk); ok('a colleague adds a step',q.added_as_steps?.length===1,q);
ok('on the website nothing changes',(await x(me,'tasks','POST',{title:'Buy printer paper',project:P})).s===200); }
// no task twice
{ const M='masterkey', add=async(o,k=M)=>t(k,'add_tasks',{tasks:[o]}), dt={project:'Twins'};
const w1=(await add({...dt,title:'Send the budget report to Ebrahim',now:'Old now',notes:'Old notes',due:'2026-01-05'})).added[0]; ok('first one goes in',!!w1);
let r=await add({project:'Other place',title:'Share budget report with Ebrahim',different:'x'}); ok('open repeat refused in another project',!r.added.length&&r.not_added[0].same_as.id===w1.id&&/update_task/.test(r.not_added[0].what_to_do),r);
await x(me,`tasks/${w1.id}`,'PATCH',{status:'done'}); r=await add({...dt,title:'Send budget report to Ebrahim'}); ok('done repeat: reopen that one',!r.added.length&&r.not_added[0].same_as.status==='done'&&/reopen/.test(r.not_added[0].what_to_do),r);
const ro=await t(M,'update_task',{id:w1.id,status:'todo',due:'2026-12-30'}); ok('reopened with its history',ro.status==='todo'&&ro.history.length>2&&ro.notes==='Old notes',ro);
await x(me,`tasks/${w1.id}`,'PATCH',{archived:true}); r=await add({...dt,title:'Send the budget report to Ebrahim'}); ok('removed repeat found',r.not_added?.[0].same_as.status==='removed',r); await x(me,`tasks/${w1.id}`,'PATCH',{archived:false});
ok('other month and phase go in',(await t(M,'add_tasks',{tasks:[{...dt,title:'Send the January invoice'},{...dt,title:'Send the February invoice'},{...dt,title:'Audit Phase 2: receipts'},{...dt,title:'Audit Phase 3: receipts'}]})).added.length===4);
r=await t(M,'add_tasks',{tasks:[{...dt,title:'Paint the office door'},{...dt,title:'Paint office doors'},{...dt,title:'Order lunch boxes'}]}); ok('repeat inside 1 list, the rest goes on',r.added.length===2&&r.not_added.length===1,r);
const both=await Promise.all([add({...dt,title:'Renew trade licence card'}),add({...dt,title:'Renew the trade licence card'})]); ok('2 chats in the same second',both.reduce((n,z)=>n+z.added.length,0)===1,both);
r=await x(me,'tasks','POST',{...dt,title:'Send the budget report to Ebrahim'}); ok('site gets the match',r.s===409&&r.d.same.id===w1.id); ok('claude cannot force',!(await add({...dt,title:'Send the budget report to Ebrahim',force:true})).added.length);
const again=(k,closest)=>t0(M,'add_tasks',{look_key:k,tasks:[{...dt,title:'Send the budget report to Ebrahim',due:'2026-12-31',now:'New now',notes:'New notes',priority:'high',steps:[{t:'One'}],closest,new_because:'This is the report for the new company'}]});
r=await add({...dt,title:'Send the budget report to Ebrahim'}); const lk=r.look_key; ok('a repeat needs its own id as closest',!!lk&&!!(await again(lk,w1.id+1)).not_added); await again(lk,w1.id);
const w2=(await again(lk,w1.id)).added[0], see=async id=>(await x(me,'all')).d.tasks.find(z=>z.id===id);
ok('different: added, nobody is told it may be a repeat',!!w2&&!('twin' in await see(w2.id)));
ok('old chats cannot flag a repeat',(await t(M,'suggest_merge',{id:w1.id,same_as:w2.id,why:'Both send the same report'})).suggested===false&&(await t(M,'update_task',{id:w2.id,same_as:w1.id,why:'Both send the same report'})).suggested===false&&!('twin' in await see(w2.id)));
ok('no merge tool, nothing to compare at night',!/suggest_merge|new_tasks/.test(JSON.stringify(await t(M,'nightly'))));
r=await add({title:'Secret budget'},sal.key); ok('a project is needed',!!r.err&&r.err.includes('Majlis')&&!r.err.includes('own list'),r); r=await add({title:'Secret budget',project:'Majlis'},sal.key); ok('colleague is not told about hidden tasks',r.added?.length===1&&!r.not_added,r); await x(S,`tasks/${r.added[0].id}`,'PATCH',{archived:true}); r=await add({title:'My private thing',project:'Majlis'},sal.key); ok('colleague own repeat refused',r.not_added?.length===1,r); r=await add({title:'Login screen',project:'Majlis'},sal.key); ok('colleague shared repeat, no private parts',r.not_added?.[0].same_as.id===m2.id&&!JSON.stringify(r).includes('private'),r);
for(const who of [me,S]) ok('nobody sees twin or inner parts',!/"(twin|before|dupOf|notDup)"/.test(JSON.stringify((await x(who,'all')).d)));
for(const z of (await x(me,'all')).d.tasks.filter(z=>z.project==='Twins')) await x(me,`tasks/${z.id}`,'PATCH',{archived:true}); }
// questions still work
ok('question',(await t(sal.key,'add_question',{question:'How many people join the pilot group in January?'})).number===1); ok('questions list',(await t(sal.key,'list_questions')).count===1);
ok('abey cannot see tasks',(await t(ab.key,'list_tasks')).count===0); ok('abey get refused',!!(await t(ab.key,'get_task',{id:m2.id})).err);
v=(await t(sal.key,'list_tasks')); ok('can_remove flags',v.tasks.find(z=>z.id===his.id).can_remove===false&&v.tasks.find(z=>z.maker==='Salem'||z.id===s2.id).can_remove===true);
ok('team note refused',!!(await t(sal.key,'update_task',{id:m2.id,add_note:'q'})).err);
await x(me,'projects/Majlis/share','POST',{name:'Salem',on:false}); ok('unshare',(await x(S,'all')).d.tasks.length===1);
await x(me,'team/Salem','PATCH',{off:true}); ok('off signs out',(await x(S,'all')).s===401&&(await t(sal.key,'list_tasks')).http===404);
await x(me,'team/Salem','PATCH',{off:false}); await x(me,'team','POST',{name:'salem'}); ok('new key signs out old',(await x(S,'all')).s===401);
ok('isNew refuses',(await x(me,'team','POST',{name:'Abey',isNew:true})).s===400);
// bring a finished task back to its place, and undo that
{ const b=(await x(me,'tasks','POST',{title:'Paint the fence',project:'Majlis',due:'2027-01-05'})).d, P=z=>x(me,`tasks/${b.id}`,'PATCH',z).then(r=>r.d);
  await P({status:'check'}); const dn=await P({status:'done'}); ok('done remembers its place',dn.wasStatus==='check'&&!!dn.doneAt,dn);
  const bk=await P({status:dn.wasStatus,doneAt:''}); ok('back in its place',bk.status==='check'&&bk.due==='2027-01-05'&&!bk.doneAt&&!bk.wasStatus,bk);
  await new Promise(r=>setTimeout(r,5)); const un=await P({status:'done',doneAt:dn.doneAt}); ok('undo keeps the finish time',un.doneAt===dn.doneAt,un);
  await P({status:'todo'}); const no=await P({status:'done',doneAt:'2020-01-01T00:00:00Z'}); ok('no made-up finish time',no.doneAt>dn.doneAt,no); await P({archived:true});
}
// a suggested date is only a suggestion, and several tasks move in one go
{ const a=(await x(me,'tasks','POST',{title:'Repair the gate latch',project:'Majlis',suggest_due:'2027-01-06',suggest_why:'Your week is free then'})).d; ok('suggested, not due',a.due===''&&a.plan&&a.plan.due==='2027-01-06',a);
  const u=(await x(me,`tasks/${a.id}`,'PATCH',{suggest_due:'2027-01-07'})).d; ok('suggestion changes',u.plan.due==='2027-01-07'&&u.due==='',u);
  const b=(await x(me,'tasks','POST',{title:'Oil the bicycle chain',project:'Majlis',due:'2027-01-05'})).d;
  const m=(await x(me,'move','POST',{items:[{id:a.id,due:'2027-01-08'},{id:b.id,due:'2027-01-08'}]})).d; ok('moved together',m.length===2&&m.every(t=>t.due==='2027-01-08'),m);
  const c=await t('masterkey','add_tasks',{tasks:[{title:'Sharpen the kitchen knives',project:'Majlis'}]}); ok('Claude is told to suggest a date',c.no_date?.ids[0]===c.added[0].id&&/suggest_due/.test(c.no_date.what_to_do),c);
  const g=await t('masterkey','recent_changes',{nightly:true}); ok('nightly lists it',g.no_date.some(z=>z.id===c.added[0].id),g.no_date); await t('masterkey','update_task',{id:c.added[0].id,suggest_due:'2027-01-06'}); const h=await t('masterkey','recent_changes',{nightly:true}); ok('and not once it has one',!h.no_date.some(z=>z.id===c.added[0].id)); a.id&&await x(me,`tasks/${c.added[0].id}`,'PATCH',{archived:true});
  for(const z of [a,b]) await x(me,`tasks/${z.id}`,'PATCH',{archived:true}); }
// backup: locked, one-time link, restore, undo
{ const {unlock}=await import('../api/_backup.js');
  const pal=(await x(me,'team','POST',{name:'Copy tester'})).d, S=(await x('','login','POST',{password:pal.key})).c;
  const raw=async p=>{const r=await f.GET(new Request(`${B}/api/app?p=${encodeURIComponent(p)}`));return{s:r.status,d:await r.json()}};
  const n=await t('masterkey','recent_changes',{nightly:true}); const tk=n.backup.link.split('/x/')[1];
  ok('nightly gives the link, and nothing private',!!tk&&n.backup.tasks_visible>0&&!JSON.stringify(n).includes('My private thing'),n);
  const c=await raw(tk); ok('locked copy',c.s===200&&c.d.app==='my-tasks'&&c.d.tasks>0&&!JSON.stringify(c.d).includes('Login screen'),c); ok('link works once',(await raw(tk)).s===404); ok('made-up link',(await raw('backup/abc')).s===404);
  ok('wrong password stays shut',await unlock(c.d,'nope').then(()=>false,()=>true));
  ok('no copy without signing in',(await x('','backup')).s===401&&(await x('','restore','POST',{file:c.d})).s===401); ok('colleague cannot copy or restore',(await x(S,'backup')).s===403&&(await x(S,'restore','POST',{file:c.d,go:true})).s===403);
  ok('team key has no nightly',!!(await t(pal.key,'nightly')).err);
  const all=async()=>JSON.stringify((await x(me,'all')).d.tasks), before=await all();
  await x(me,`tasks/${m2.id}`,'PATCH',{title:'Broken by mistake'}); const nw=(await x(me,'tasks','POST',{title:'Made after the copy',project:'Majlis'})).d; const after=await all();
  const look=(await x(me,'restore','POST',{file:c.d})).d; ok('looking changes nothing',look.tasks===c.d.tasks&&!look.ok&&await all()===after,look);
  ok('restore',(await x(me,'restore','POST',{file:c.d,go:true})).d.ok&&await all()===before); ok('still signed in, colleague too',(await x(S,'all')).s===200);
  const again=(await x(me,'tasks','POST',{title:'Number check after restore',project:'Majlis'})).d; ok('a number is never used twice',again.id>nw.id,again); await x(me,`tasks/${again.id}`,'PATCH',{archived:true});
  ok('undo restore',(await x(me,'restore','POST',{undo:true})).d.ok&&await all()===after); ok('undo once',(await x(me,'restore','POST',{undo:true})).s===400);
  ok('old password asks',(await x(me,'restore','POST',{file:{...c.d,salt:c.d.iv}})).s===400);
  await t('masterkey','recent_changes',{nightly:true,saved:'copy.json'}); const st=(await x(me,'all')).d.backup; ok('site knows the last copy',st&&st.file==='copy.json'&&(await x(S,'all')).d.backup===undefined,st);
  
}
// no old news: a big change names the other tasks it touches, until each one is answered
{ const add=async(title,o={})=>{let d,k,near;for(let i=0;i<4;i++){d=await t0('masterkey','add_tasks',{look_key:k,tasks:[{title,project:'Majlis',closest:near,new_because:'Only for this test, not real work',...o}]});if(d.added.length)return d.added[0].id;k=d.look_key;near=d.not_added?.[0].same_as.id||near||Object.values(d.open_tasks)[0][0].id}throw new Error(JSON.stringify(d))}, up=(id,o)=>t('masterkey','update_task',{id,...o}), rel=d=>(d.related?.tasks||[]).map(z=>z.id);
  const g=await add('Finish the garden blueprint',{steps:[{t:'Send the gardeners the blueprint files'},{t:'Collect replies'}]}), w=await add('Answer the gardener questionnaire',{after:g,now:'Waiting.'}), n=await add('Planting timetable from Omar',{owner:'Omar',now:'Waiting for the garden blueprint.'}), z=await add('Renew the parking permit'), o=await add('Finish the garden blueprint in Oman',{project:'Other place'});
  ok('small change names nothing',!(await up(g,{priority:'high'})).related&&!(await up(g,{add_note:'Small note'})).related);
  let d=await up(g,{steps:[{t:'Send the gardeners the blueprint files',done:true},{t:'Collect replies'}],now:'The blueprint is with the gardeners.'}); ok('big change names what it touches',rel(d).includes(w)&&rel(d).includes(n)&&!rel(d).includes(z)&&!rel(d).includes(o)&&!rel(d).includes(g),rel(d));
  ok('it says why',/Step done: Send the gardeners/.test(d.related.tasks.find(q=>q.id===n).look_again_because));
  ok('fixing it is the answer, with no new round',!(await up(n,{now:'Omar has the blueprint. No timetable yet.'})).related);
  const list=async()=>(await t('masterkey','look_again',{project:'Majlis'})).tasks, on=async id=>!!(await list()).find(q=>q.id===id)?.look_again_because;
  ok('fixed one is off, the other stays on',!(await on(n))&&await on(w)); ok('marked ones first',!!(await list())[0].look_again_because);
  await up(w,{add_note:'A note is no answer'}); ok('a note is no answer',await on(w));
  ok('still right needs a reason',!!(await t('masterkey','look_again',{still_right:[{id:w,why:'ok'}]})).err&&await on(w));
  await t('masterkey','update_task',{id:w,still_right:'The questions still wait for the replies.'}); ok('still right clears it',!(await on(w)));
  await up(g,{now:'The gardeners have the blueprint and started reading.'}); ok('marked again by new news',await on(w)); await t('masterkey','recent_changes',{look_again:true,project:'Majlis',still_right:JSON.stringify([{id:w,why:'The questions still wait for the replies.'}])}); ok('an older chat can answer too',!(await on(w)));
  await x(me,`tasks/${g}`,'PATCH',{status:'done'}); ok('his own tap marks too',await on(w)); ok('done task leaves the list',!(await list()).some(q=>q.id===g));
  await up(w,{status:'hold'}); ok('one that moved is answered',!(await on(w)));
  ok('other projects not yet',!(await up(o,{status:'check'})).related&&!!(await t('masterkey','look_again',{project:'Other place'})).err); const om=(await x(me,'team','POST',{name:'Omar'})).d, O=(await x('','login','POST',{password:om.key})).c; await x(me,'projects/Majlis/share','POST',{name:'Omar',on:true}); await up(w,{status:'todo'}); await x(me,`tasks/${g}`,'PATCH',{status:'doing'});
  const seen=await x(O,'all'), his2=await t(om.key,'update_task',{id:n,status:'doing',now:'Omar started on the blueprint.'}); ok('colleagues get none of it',await on(w)&&seen.s===200&&seen.d.tasks.some(q=>q.id===n)&&!/look_again|related/.test(JSON.stringify(seen.d)+JSON.stringify(his2))&&his2.status==='doing'&&!!(await t(om.key,'look_again',{project:'Majlis'})).err,his2);
}
// the sales pipeline: a view per project, shared with everyone in it
{ const pal=(await x(me,'team','POST',{name:'Lead tester'})).d, out=(await x(me,'team','POST',{name:'Outsider'})).d, S=(await x('','login','POST',{password:pal.key})).c, O=(await x('','login','POST',{password:out.key})).c, P='Sales test';
  await x(me,'tasks','POST',{title:'Open the sales test',project:P}); await x(me,`projects/${P}/share`,'POST',{name:'Lead tester',on:true});
  const add=(c,b)=>x(c,'leads','POST',{project:P,...b}), set=(c,id,b)=>x(c,`leads/${id}`,'PATCH',b), seen=async c=>(await x(c,'all')).d;
  ok('no view, no leads',(await add(me,{name:'Blue Cafe'})).s===400&&!!(await t('masterkey','add_leads',{project:P,leads:[{name:'Blue Cafe'}]})).err);
  ok('outsider cannot add the view',(await x(O,`projects/${P}/view`,'POST',{view:'pipeline',on:true})).s===400&&(await x('',`projects/${P}/view`,'POST',{view:'pipeline',on:true})).s===401); ok('made-up view or project',(await x(me,`projects/${P}/view`,'POST',{view:'zzz',on:true})).s===400&&(await x(me,'projects/Nowhere/view','POST',{view:'pipeline',on:true})).s===400);
  ok('a colleague adds the view',(await x(S,`projects/${P}/view`,'POST',{view:'pipeline',on:true})).d.views[0]==='pipeline'&&(await seen(me)).projects.find(p=>p.name===P).views.includes('pipeline')); ok('only the lead removes it',(await x(S,`projects/${P}/view`,'POST',{view:'pipeline',on:false})).s===400);
  const l=(await add(me,{name:'Blue Cafe',phone:'+971 50 000 0000',value:'AED 1,500'})).d; ok('lead starts in To contact',l.stage==='contact'&&l.value===1500&&/^\d{4}-/.test(l.received)&&!('owner' in l),l); ok('same name refused',(await add(S,{name:' blue  cafe'})).s===400); ok('no name refused',(await add(me,{name:' '})).s===400);
  ok('colleague sees it, outsider not',(await seen(S)).leads.length===1&&(await seen(O)).leads.length===0&&(await set(O,l.id,{stage:'active'})).s===400&&(await add(O,{name:'x'})).s===400&&!!(await t(out.key,'update_lead',{id:l.id,stage:'active'})).err&&(await t(out.key,'list_leads')).count===0);
  const u=(await set(S,l.id,{stage:'Agreement sent',agreement:'https://example.com/a',follow:'2027-01-05'})).d; ok('colleague changes it, history says who',u.stage==='agreement'&&u.agreement==='https://example.com/a'&&u.history.at(-1).by==='Lead tester',u);
  ok('wrong values refused',(await set(me,l.id,{stage:'maybe'})).s===400&&(await set(me,l.id,{link:'javascript:1'})).s===400&&(await set(me,l.id,{follow:'soon'})).s===400&&(await set(S,l.id,{value:'a lot'})).s===400&&(await set(S,l.id,{agreement:'http://x.y'})).s===400&&(await set(me,l.id,{name:''})).s===400); ok('cannot move project or id',(d=>d.project===P&&d.id===l.id)((await set(me,l.id,{project:'Majlis',id:99,kind:'Cafe'})).d));
  const r=await t(pal.key,'add_leads',{project:P,leads:[{name:'Green Grill',follow:'2026-01-01'},{name:'Blue Cafe'},{name:'Bad',stage:'zz'}]}); ok('claude adds many, says what it left out',r.added.length===1&&r.not_added.length===2,r);
  ok('claude finds who to follow up',(await t('masterkey','list_leads',{project:P,follow_up_by:'2026-12-31'})).leads[0].name==='Green Grill'); const n=await t('masterkey','update_lead',{id:l.id,add_note:'They want a demo'}); ok('claude adds a note',/They want a demo/.test(n.notes)&&n.stage_name==='Agreement sent',n);
  // a chat that connected before the lead tools existed
  const how=async k=>JSON.stringify(await t(k,'list_projects')); ok('list_projects says how',/leads: true/.test(await how('masterkey'))&&/leads: true/.test(await how(pal.key))&&!/leads: true/.test(await how(out.key)));
  const o1=await t(pal.key,'add_tasks',{tasks:[],project:P,leads:[{name:'Old Chat Deli'},{name:'Green Grill'}]}); ok('old chat adds',o1.added.length===1&&o1.not_added.length===1,o1);
  const os=await t(pal.key,'add_tasks',{tasks:[],project:P,add_view:'false',leads:JSON.stringify([{name:'Text Deli'}])}); ok('old chat sends the list as text',os.added.length===1,os); await t('masterkey','update_task',{id:0,lead:String(os.added[0].id),archived:'true'}); await t('masterkey','update_task',{id:0,lead:String(os.added[0].id),archived:'false'}); ok('false as text puts it back',(await t('masterkey','list_leads',{search:'text deli'})).count===1); await t('masterkey','update_task',{id:0,lead:os.added[0].id,archived:true});
  const o2=await t('masterkey','list_projects',{leads:true,project:P,search:'old chat'}); ok('old chat reads',o2.count===1&&o2.leads[0].name==='Old Chat Deli',o2);
  const o3=await t(pal.key,'update_task',{id:0,lead:o1.added[0].id,stage:'active'}); ok('old chat changes',o3.stage==='active',o3); ok('same rights: outsider refused',!!(await t(out.key,'update_task',{id:0,lead:o3.id,stage:'contact'})).err&&!!(await t(out.key,'add_tasks',{tasks:[],project:P,leads:[{name:'x'}]})).err&&(await t(out.key,'list_projects',{leads:true})).count===0);
  ok('tasks and leads together: nothing lost',!!(await t('masterkey','add_tasks',{project:P,tasks:[{title:'Mixed call'}],leads:[{name:'Mixed'}]})).err&&(await t('masterkey','list_tasks',{search:'Mixed call'})).count===0); await t('masterkey','update_lead',{id:o3.id,archived:true});
  await set(me,l.id,{archived:true}); ok('removed, and put back',(await seen(me)).leads.length===1&&(await set(me,l.id,{archived:false})).d.archived===false&&(await seen(me)).leads.length===2);
  const keep=JSON.stringify((await seen(me)).leads), c=(await x(me,'backup')).d; await set(me,l.id,{name:'Broken'}); await x(me,'restore','POST',{file:c,go:true}); ok('the backup has the leads',JSON.stringify((await seen(me)).leads)===keep);
  await x(me,`projects/${P}/view`,'POST',{view:'pipeline',on:false}); ok('tab removed, leads hidden',(await seen(me)).leads.length===0); await x(me,`projects/${P}/view`,'POST',{view:'pipeline',on:true}); ok('tab back, leads back',JSON.stringify((await seen(me)).leads)===keep);
  await x(me,`projects/${P}/share`,'POST',{name:'Lead tester',on:false}); ok('no longer shared, no leads',(await seen(S)).leads.length===0);
  ok('no leads on an old private list',(await x((await x('','login','POST',{password:(await x(me,'team','POST',{name:'salem'})).d.key})).c,'leads','POST',{project:"Salem's own list",name:'Hidden client'})).s===400);
}
// a view with steps for each active client, such as Onboarding: its own steps per project
{ const P='Steps test', k={}, c={}; for (const n of ['Nora','Outside Two']) { k[n]=(await x(me,'team','POST',{name:n,projects:[P],...(n==='Nora'?{share:P}:{})})).d.key; c[n]=(await x('','login','POST',{password:k[n]})).c; }
  await x(me,'tasks','POST',{title:'Open the steps test',project:P}); const list=[{t:'Portal account',part:'Set up',who:'nora',when:'They can sign in.',how:'Make the account.'},{t:'Menu upload',who:'Nora, Sam'},{t:'Go live',part:'Launch'}], board=async w=>(await x(w,'all')).d, one=async(w,id)=>(await board(w)).leads.find(l=>l.id===id), set=(w,id,b)=>x(w,`leads/${id}`,'PATCH',{view:'onboarding',...b});
  ok('steps need a pipeline',!!(await t('masterkey','set_steps',{project:P,view:'Onboarding',steps:list})).err); await x(me,`projects/${P}/view`,'POST',{view:'pipeline',on:true});
  ok('a colleague cannot set the list',!!(await t(k.Nora,'set_steps',{project:P,view:'Onboarding',steps:list})).err); ok('bad lists refused',!!(await t('masterkey','set_steps',{project:P,view:'Pipeline',steps:list})).err&&!!(await t('masterkey','set_steps',{project:P,view:'Onboarding',steps:[]})).err&&!!(await t('masterkey','set_steps',{project:P,view:'Onboarding',steps:[{t:'A'},{t:'a'}]})).err);
  const made=await t('masterkey','add_tasks',{tasks:'[]',project:P,view:'Onboarding',view_steps:JSON.stringify(list)}), p=(await board(c.Nora)).projects.find(q=>q.name===P); ok('made by an old chat, a colleague sees it',made.steps.length===3&&p.views.join()==='pipeline,onboarding'&&p.custom[0].steps[1].part==='Set up'&&p.custom[0].steps[0].who==='Nora',[made,p]);
  const l=(await x(me,'leads','POST',{project:P,name:'Fig Cafe'})).d; ok('not active, no steps',(await set(me,l.id,{step:'portal-account',done:true})).s===400); await x(me,`leads/${l.id}`,'PATCH',{stage:'active'});
  const d=(await set(c.Nora,l.id,{step:'portal-account',done:true})).d; ok('ticked, with who and when',d.runs.onboarding.steps['portal-account'].by==='Nora'&&/^\d{4}-/.test(d.runs.onboarding.steps['portal-account'].at)&&/Portal account done/.test(d.history.at(-1).text),d);
  ok('outsider refused',(await set(c['Outside Two'],l.id,{step:'go-live',done:true})).s===400&&!!(await t(k['Outside Two'],'list_steps',{project:P})).err&&!!(await t(k['Outside Two'],'update_task',{id:0,lead:l.id,step:'Go live',done:true})).err); ok('wrong step, day or view refused',(await set(me,l.id,{step:'nope',done:true})).s===400&&(await set(me,l.id,{step:'go-live',due:'soon'})).s===400&&(await x(me,`leads/${l.id}`,'PATCH',{view:'constructor',step:'go-live',done:true})).s===400&&(await set(me,l.id,{done:true})).s===400&&(await x(me,`projects/${P}/view`,'POST',{view:'constructor',on:true})).s===400);
  const [r1,r2]=await Promise.all([set(me,l.id,{step:'menu-upload',done:true}),set(c.Nora,l.id,{step:'go-live',due:'2027-01-05'})]), both=(await one(me,l.id)).runs.onboarding.steps; ok('2 people at once, nothing lost',r1.s===200&&r2.s===200&&both['menu-upload'].done&&both['go-live'].due==='2027-01-05'&&both['portal-account'].done,both);
  const a=await t(k.Nora,'update_step',{id:l.id,step:'go live',who:'me',done:true}); ok('claude ticks by name',a.next_step==='All steps are done'&&a.steps[2].who==='Nora',a); await t(k.Nora,'update_task',{id:0,lead:String(l.id),step:'Go live',done:'false'}); ok('old chat, text false',!(await one(me,l.id)).runs.onboarding.steps['go-live'].done);
  await t(k.Nora,'update_task',{id:0,lead:l.id,hold:'true'}); const o=await t(k.Nora,'list_projects',{steps:true,project:P}); ok('old chat holds and reads',o.clients[0].on_hold&&o.clients[0].done==='2 of 3'&&o.steps[0].done_when==='They can sign in.',o); await set(me,l.id,{hold:false}); ok('off hold',!(await one(me,l.id)).runs.onboarding.hold);
  for (const w of ['masterkey',k.Nora]) { const z=(await t(w,'list_projects')).items.find(q=>q.name===P); ok('list_projects explains the tab, without the whole list',/Onboarding/.test(z.client_steps)&&!z.custom&&!JSON.stringify(z).includes('Make the account'),z); } ok('list_leads stays short',!('runs' in (await t(k.Nora,'list_leads',{project:P})).leads[0]));
  await t('masterkey','set_steps',{project:P,view:'onboarding',steps:[{t:'Contract'},{id:'menu-upload',t:'Menu on WhatsApp'},{t:'Portal account'}]}); const w=await t(k.Nora,'list_steps',{project:P}); ok('a changed list keeps the ticks',w.view==='Onboarding'&&w.clients[0].next_step==='Contract'&&w.clients[0].done==='2 of 3',w);
  const keep=JSON.stringify((await one(me,l.id)).runs), file=(await x(me,'backup')).d; await set(me,l.id,{step:'contract',done:true}); await x(me,'restore','POST',{file,go:true}); ok('the backup has the steps',JSON.stringify((await one(me,l.id)).runs)===keep&&(await board(me)).projects.find(q=>q.name===P).custom[0].steps.length===3);
  ok('only the lead removes the tab',(await x(c.Nora,`projects/${P}/view`,'POST',{view:'onboarding',on:false})).s===400); await x(me,`projects/${P}/view`,'POST',{view:'onboarding',on:false}); ok('tab off, nothing lost',!(await t('masterkey','list_projects')).items.find(q=>q.name===P).client_steps&&JSON.stringify((await one(me,l.id)).runs)===keep); ok('a colleague puts it back',(await x(c.Nora,`projects/${P}/view`,'POST',{view:'onboarding',on:true})).d.views.includes('onboarding'));
}
// the Trash: nothing is lost, the project is told, everyone can bring it back
{ const P='Trash test', k={}, c={me}; for (const n of ['Rana','Tariq','Outside One']) { k[n]=(await x(me,'team','POST',{name:n,projects:[P],...(n==='Outside One'?{}:{share:P})})).d.key; c[n]=(await x('','login','POST',{password:k[n]})).c; }
  const bin=async w=>(await x(c[w],'all')).d.trash.filter(z=>z.project===P), mk=async(w,b)=>{ const r=(await x(c[w],'tasks','POST',{project:P,force:true,...b})).d; return r.id; }, rm=(w,id,archived=true)=>x(c[w],`tasks/${id}`,'PATCH',{archived});
  let id=await mk('Rana',{title:'Order the chairs',owner:'Tariq'}); await rm('Rana',id); ok('undo of a new task tells nobody',(await bin('me'))[0].id===id&&!(await bin('me'))[0].note&&!(await bin('Tariq'))[0].note);
  const real=Date.now; Date.now=()=>real()+5*60e3; await rm('Rana',id,false); await rm('Rana',id); let a=await bin('Tariq'), b=await bin('me'), r=await bin('Rana');
  ok('removed: who had it and the project are told',a[0].note&&b[0].note&&a[0].by==='Rana'&&a[0].owner===''&&b[0].owner==='Tariq',[a,b]); ok('not the one who removed it',r.length===1&&!r[0].note); ok('outsider sees nothing',!(await bin('Outside One')).length&&(await t(k['Outside One'],'list_trash')).count===0);
  ok('it is off the board',!(await x(me,'all')).d.tasks.some(z=>z.id===id)); await x(c.Tariq,'trash/seen','POST',{items:[{kind:'task',id}]}); ok('OK puts it away for 1 person',!(await bin('Tariq'))[0].note&&(await bin('me'))[0].note); await x(c.Tariq,'trash/seen','POST',{items:[{kind:'task',id}],back:true}); ok('and undo',(await bin('Tariq'))[0].note);
  ok('outsider cannot restore',(await rm('Outside One',id,false)).s===400); ok('someone else in the project restores',(await rm('Tariq',id,false)).s===200&&!(await bin('me')).length&&(await x(me,'all')).d.tasks.some(z=>z.id===id));
  const h=await mk('me',{title:'Muhammad his plan',owner:'Rana'}); ok('his task: colleague cannot remove',(await rm('Rana',h)).s===400&&!!(await t(k.Rana,'update_task',{id:h,archived:true})).err); await t('masterkey','update_task',{id:h,archived:true}); a=await bin('me'); ok('his Claude removes: he is told too',a[0].by==='Claude'&&a[0].note&&(await bin('Rana'))[0].note,a);
  ok('claude lists the trash',(await t('masterkey','list_trash',{project:P})).trash[0].id===h&&(await t(k.Rana,'list_trash')).count>=1); ok('claude restores',!(await t(k.Rana,'update_task',{id:h,archived:false})).err&&!(await bin('me')).length);
  ok('no mark leaks',!('gone' in (await rm('me',h)).d)&&!('gone' in (await t('masterkey','get_task',{id:h}))));
  await x(me,`projects/${P}/view`,'POST',{view:'pipeline',on:true}); const l=(await x(me,'leads','POST',{project:P,name:'Palm Cafe'})).d; await x(c.Tariq,`leads/${l.id}`,'PATCH',{archived:true}); a=(await bin('me')).find(z=>z.kind==='lead'); ok('a removed lead is there, with a notice',a&&a.note&&a.by==='Tariq'&&a.title==='Palm Cafe',a);
  const l2=(await x(me,'leads','POST',{project:P,name:'Palm Cafe'})).d; ok('no 2 leads with 1 name',(await x(me,`leads/${l.id}`,'PATCH',{archived:false})).s===400); await x(me,`leads/${l2.id}`,'PATCH',{name:'Palm Bakery'}); ok('lead restored',(await x(c.Rana,`leads/${l.id}`,'PATCH',{archived:false})).s===200&&!(await bin('me')).some(z=>z.kind==='lead'));
  const rp=await mk('me',{title:'Weekly count',repeat:'week',due:'2027-01-04'}); await x(me,`tasks/${rp}`,'PATCH',{status:'done'}); await x(me,`tasks/${rp}`,'PATCH',{status:'todo'}); ok('a repeat copy that is taken back is not in the trash',!(await bin('me')).some(z=>z.title==='Weekly count'));
  for (const w of [me,c.Rana]) ok('no way to delete for good',(await f.PATCH(new Request(`${B}/api/app?p=trash`,{method:'PATCH',headers:{cookie:`mt=${w}`},body:'{}'}))).status>=400);
  { const g=await mk('me',{title:'Hang the sign',owner:'Rana'}); let z=(await x(c.Tariq,`tasks/${g}`,'PATCH',{owner:'Tariq'})).d; ok('anyone reassigns, and he still follows up',z.owner===''&&z.giver==='Muhammad'&&(await rm('Tariq',g)).s===400,z);
    z=(await t(k.Tariq,'update_task',{id:g,owner:'rana',due:'2027-02-01'})); ok('also from their Claude',z.owner==='Rana'&&z.due==='2027-02-01',z); const own=await mk('Rana',{title:'Buy the paint'}); await x(c.Tariq,`tasks/${own}`,'PATCH',{owner:'Muhammad'}); ok('the maker can always remove it, others not',(await rm('Tariq',own)).s===400&&(await rm('Rana',own)).s===200); }
  // tasks with no date, and given ones, are in both places
  const nd=await mk('me',{title:'Pick the paint',owner:'Rana'}); a=(await x(c.Rana,'all')).d.tasks.find(z=>z.id===nd); ok('a given task with no date is theirs and in the project',a.owner===''&&a.project===P&&a.due==='',a);
  // comments
  const say=(w,b)=>x(c[w],'comments','POST',b), see=async w=>(await x(c[w],'all')).d.comments.filter(z=>z.on==='task'?z.of===nd:z.of===l.id);
  let m=(await say('Rana',{on:'task',of:nd,text:'Is it blue? @tariq please look, @Outside One too'})).d; ok('only people in the project are tagged',JSON.stringify(m.tags)==='["Tariq"]',m); ok('the tagged one is told',(await see('Tariq'))[0].note&&!(await see('me'))[0].note&&!(await see('Rana'))[0].note);
  ok('outsider cannot read or write',!(await see('Outside One')).length&&(await say('Outside One',{on:'task',of:nd,text:'hi'})).s===400&&!!(await t(k['Outside One'],'list_comments',{task_id:nd})).err); ok('empty refused',(await say('me',{on:'task',of:nd,text:' '})).s===400&&(await say('me',{on:'team',of:1,text:'x'})).s===400);
  await x(c.Tariq,'comments/seen','POST',{ids:[m.id]}); ok('seen',!(await see('Tariq'))[0].note); await x(c.Tariq,'comments/seen','POST',{ids:[m.id],back:true}); ok('seen, undone',(await see('Tariq'))[0].note);
  ok('only the writer removes it',(await x(me,`comments/${m.id}`,'PATCH',{off:true})).s===400&&(await x(c.Rana,`comments/${m.id}`,'PATCH',{off:true})).s===200&&!(await see('Tariq')).length); await x(c.Rana,`comments/${m.id}`,'PATCH',{off:false}); ok('and brings it back',(await see('Tariq')).length===1);
  let q=await t('masterkey','add_comment',{lead_id:l.id,text:'Call them Monday',tag:['rana']}); ok('claude comments on a lead and tags',q.tagged?.[0]==='Rana'&&(await see('Rana')).some(z=>z.on==='lead'&&z.note&&z.via==='Claude'&&z.by==='Muhammad'),q); ok('claude cannot tag an outsider',!!(await t('masterkey','add_comment',{lead_id:l.id,text:'x',tag:['Outside One']})).err);
  ok('claude finds where they are tagged',(await t(k.Rana,'list_comments',{tagged_me:true})).comments.some(z=>z.lead_id===l.id&&z.new_for_you));
  await x(me,`tasks/${nd}/msg`,'POST',{text:'only for my Claude'}); ok('nor for a colleague\'s Claude',!/only for my Claude/.test(JSON.stringify([await t(k.Rana,'get_task',{id:nd}),await t(k.Rana,'list_tasks',{}),await t(k.Rana,'list_comments',{task_id:nd}),await t(k.Rana,'inbox',{}),await t(k.Rana,'recent_changes',{})]))); await x(c.Rana,`tasks/${nd}/msg`,'POST',{text:'only for Rana'}); ok('and hers stays with her',!JSON.stringify((await x(me,'all')).d).includes('only for Rana')&&!JSON.stringify((await x(c.Tariq,'all')).d).includes('only for Rana')); ok('his chat with Claude is not a comment',!JSON.stringify((await x(c.Rana,'all')).d).includes('only for my Claude')&&(await see('me')).filter(z=>z.on==='task').length===1);
  await rm('me',nd); ok('a removed task takes its comments along, and gives them back',!(await see('Tariq')).some(z=>z.on==='task')&&(await say('me',{on:'task',of:nd,text:'x'})).s===400&&(await rm('me',nd,false)).s===200&&(await see('Tariq')).some(z=>z.on==='task')); Date.now=real;
  { const D='Two Muhammads', mm=(await x(me,'team','POST',{name:'Muhammad Molla',projects:[D],share:D,isNew:true})).d, i=(await x(me,'tasks','POST',{title:'Which one',project:D})).d.id; ok('the longer name does not tag Muhammad too',JSON.stringify((await x(me,'comments','POST',{on:'task',of:i,text:'@Muhammad Molla, ok?'})).d.tags)==='["Muhammad Molla"]'&&!!mm); }
}
// Rename and archive: everything saved under the old name, and every chat that still says it, follows the project
{ const A='Blue Shop', B='Green Shop', all=async w=>(await x(w,'all')).d, ren=(n,to,w=me)=>x(w,`projects/${encodeURIComponent(n)}/rename`,'POST',{to}), box=(n,on,w=me)=>x(w,`projects/${encodeURIComponent(n)}/archive`,'POST',{on});
  const u=(await x(me,'team','POST',{name:'Rami',projects:[A],share:A,isNew:true})).d, R=(await x('','login','POST',{password:u.key})).c, mk=async title=>(await x(me,'tasks','POST',{title,project:A,force:true})).d.id;
  const t1=await mk('Paint the door'), t2=await mk('Order the shelves'); await x(me,`projects/${A}/view`,'POST',{view:'pipeline',on:true}); const l=(await x(me,'leads','POST',{project:A,name:'First Buyer'})).d.id;
  { const real=Date.now; Date.now=()=>real()+200e3; await x(me,`tasks/${t2}`,'PATCH',{archived:true}); Date.now=real; } await x(me,'comments','POST',{on:'task',of:t1,text:'@Rami look'}); await x(R,'prefs','POST',{fold:{[`p:${A}:late`]:1}});
  const q=(await t('masterkey','add_question',{project:A,question:'Which paint brand lasts longest outside?'})); const co=await t('masterkey','inbox',{ask_code:true,project:A,from:'Shop chat'}); const id=(await all(me)).locks.list.find(z=>z.from==='Shop chat').id; await x(me,`locks/${id}`,'POST',{}); await x(me,`tasks/${t1}/msg`,'POST',{text:'Use a dark blue'});
  ok('a colleague cannot rename or archive',(await ren(A,B,R)).s===403&&(await box(A,true,R)).s===403); await x(me,'tasks','POST',{title:'Something else',project:'Red Shop'}); ok('a taken or empty name is refused',(await ren(A,'red shop')).s===400&&(await ren(A,'  ')).s===400&&(await ren('Nothing Here',B)).s===400);
  const r=await ren(A,B); ok('renamed',r.s===200&&r.d.name===B,r); const m=await all(me), c1=await all(R);
  ok('tasks, businesses, Trash, comments and questions follow',m.tasks.find(z=>z.id===t1).project===B&&m.leads.find(z=>z.id===l).project===B&&m.trash.find(z=>z.id===t2).project===B&&m.comments.some(z=>z.of===t1)&&m.questions.some(z=>z.project===B)&&!m.projects.some(z=>z.name===A)&&!m.tasks.some(z=>z.project===A));
  ok('the colleague still sees it, with their closed headings',c1.projects.some(z=>z.name===B)&&c1.tasks.some(z=>z.id===t1)&&c1.prefs.fold[`p:${B}:late`]===1&&m.team.find(z=>z.name==='Rami').projects[0]===B);
  ok('a chat with the old name still works',(await t('masterkey','list_tasks',{project:A})).tasks.some(z=>z.id===t1)&&(await t(u.key,'list_tasks',{project:A})).count>0&&(await t('masterkey','list_leads',{project:A})).count!==0&&!(await t('masterkey','set_roadmap',{project:A,stages:[{name:'Open',state:'now'}]})).err&&(await all(me)).projects.filter(z=>z.name===B&&z.roadmap.length===1).length===1);
  await t('masterkey','add_tasks',{tasks:[{title:'Rent a coffee machine',project:A}]}); ok('a new task under the old name lands in the project',(await all(me)).tasks.find(z=>z.title==='Rent a coffee machine').project===B);
  ok('its code still opens its notes, and stays needed',(await t('masterkey','inbox',{project:A,code:co.code})).tasks.some(z=>z.id===t1)&&(await t('masterkey','inbox',{project:B,code:co.code})).tasks.some(z=>z.id===t1)&&!!(await t('masterkey','inbox',{project:B})).err&&!!(await t('masterkey','inbox',{project:A})).err);
  ok('the old name cannot go to another project',(await ren('Red Shop',A)).s===400); ok('an old page still saves',(await x(me,`projects/${A}/msg`,'POST',{text:'Hello'})).d.name===B);
  ok('and back again',(await ren(B,A)).d.name===A&&(await all(me)).tasks.find(z=>z.id===t1).project===A&&(await t('masterkey','list_tasks',{project:B})).tasks.some(z=>z.id===t1)); ok('only the capitals',(await ren(A,'BLUE shop')).d.name==='BLUE shop'&&(await all(me)).tasks.find(z=>z.id===t1).project==='BLUE shop'&&(await all(me)).projects.filter(z=>/^blue shop$/i.test(z.name)).length===1); await ren('BLUE shop',A);
  ok('archived',(await box(A,true)).s===200); const h=await all(me), h2=await all(R), gone=d=>!JSON.stringify({...d,away:0,team:0,locks:0,prefs:0}).includes(A)&&!d.tasks.some(z=>z.id===t1)&&!d.leads.some(z=>z.id===l)&&!d.trash.some(z=>z.id===t2)&&!d.comments.some(z=>z.of===t1);
  ok('hidden for everyone',gone(h)&&gone(h2)&&h.away.some(z=>z.name===A&&z.open===2)&&h2.away===undefined,h.away); ok('and for every chat',!(await t('masterkey','list_tasks',{})).tasks.some(z=>z.id===t1)&&!!(await t('masterkey','get_task',{id:t1})).err&&!!(await t('masterkey','update_task',{id:t1,now:'x'})).err&&(await t('masterkey','inbox',{project:A,code:co.code})).count===0&&!JSON.stringify(await t(u.key,'list_projects',{})).includes(A));
  const no=await t('masterkey','add_tasks',{tasks:[{title:'Polish seventeen lamps',project:A}]}); ok('nothing new goes in',JSON.stringify(no).includes('archived')&&!!(await t('masterkey','add_question',{project:A,question:'Is the shop open on Friday?'})).err&&(await x(me,`projects/${A}/msg`,'POST',{text:'x'})).s===400,no);
  await box(A,false); const n=await all(me); ok('back exactly as it was',n.tasks.some(z=>z.id===t1&&z.project===A)&&n.leads.some(z=>z.id===l)&&n.trash.some(z=>z.id===t2)&&n.questions.some(z=>z.project===A)&&!n.away.length&&(await all(R)).tasks.some(z=>z.id===t1)&&(await t('masterkey','inbox',{project:A,code:co.code})).tasks.some(z=>z.id===t1)); }
{ const u=(await x(me,'team','POST',{name:'Viewer One'})).d, V=(await x('','login','POST',{password:u.key})).c;
  await x(V,'prefs','POST',{plv:'board',lay:'week'}); const a=(await x(V,'all')).d.prefs, b=(await x(me,'all')).d.prefs; ok('a default view is saved for 1 person only',a.plv==='board'&&a.lay==='week'&&!b.plv,{a,b});
  await x(V,'prefs','POST',{fold:{'w:week':1,'p:A:done':0}}); ok('closed headings are kept, next to the default view',(await x(V,'prefs','POST',{plv:'board'})).d.fold['w:week']===1); ok('bad headings are refused',(await x(V,'prefs','POST',{fold:'x'})).s===400); ok('opening all of them clears the list',!Object.keys((await x(V,'prefs','POST',{fold:{}})).d.fold).length);
  ok('an unknown view is refused',(await x(V,'prefs','POST',{plv:'pie'})).s===400); ok('a default can be taken back',!('plv' in (await x(V,'prefs','POST',{plv:''})).d)); ok('no sign-in, no prefs',(await x('','prefs','POST',{plv:'board'})).s===401); }
{ const join=async(n,P)=>{const u=(await x(me,'team','POST',{name:n,projects:[P],share:P,isNew:true})).d; return (await x('','login','POST',{password:u.key})).c;}; const A=await join('Pic One','Pic house'), C=await join('Pic Two','Pic house'), Z=await join('Pic Three','Pic garden');
  for (const P of ['Pic house','Pic garden']) await x(me,'tasks','POST',{title:`Pictures in ${P}`,project:P});
  const jpg='data:image/jpeg;base64,'+Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(300,7)]).toString('base64'), pics=async w=>(await x(w,'all')).d.pics, get=(w,v)=>f.GET(new Request(`${B}/api/app?p=pic/${v}`,{headers:{cookie:w?`mt=${w}`:''}}));
  const v=(await x(A,'picture','POST',{data:jpg,name:'Pic Two'})).d.v, p=await pics(A); ok('a picture is saved for yourself only',!!v&&p['Pic One']===v&&!p['Pic Two'],p);
  ok('people in the project and Muhammad see it, others do not',(await pics(C))['Pic One']===v&&(await pics(me))['Pic One']===v&&!(await pics(Z))['Pic One']);
  const r=await get(C,v); ok('the photo opens',r.status===200&&r.headers.get('content-type')==='image/jpeg'&&(await r.arrayBuffer()).byteLength===303); ok('not for others, and not without sign-in',(await get(Z,v)).status===404&&(await get('',v)).status===401);
  ok('only small photos',(await x(A,'picture','POST',{data:'data:image/svg+xml;base64,PHN2Zz4='})).s===400&&(await x(A,'picture','POST',{data:'data:image/jpeg;base64,'+Buffer.alloc(500).toString('base64')})).s===400&&(await x(A,'picture','POST',{data:'data:image/jpeg;base64,/9j/'+'A'.repeat(200000)})).s===400&&(await pics(A))['Pic One']===v);
  const v2=(await x(A,'picture','POST',{data:jpg})).d.v; ok('a new one replaces the old one',v2!==v&&(await get(A,v)).status===404&&(await get(A,v2)).status===200); await x(A,'picture','POST',{data:''}); ok('removed',!(await pics(A))['Pic One']&&(await get(A,v2)).status===404); }
console.log(fails ? `${fails} failed` : 'All passed'); process.exit(fails ? 1 : 0);
