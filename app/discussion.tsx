import {useEffect,useState,useRef} from 'react'
import Markdown from 'react-markdown'
import highlight from 'rehype-highlight'
import {type Data,type Item,type EventRow,link,tally} from './model'
import {elapsed} from './board-data'
import {type Actions,Author,MessageLink,Reaction,More,isClosed,isHidden} from './social'
import {api,copy} from './client'
export function Rich({text}:{text:string}){
return <div className="markdown"><Markdown rehypePlugins={[highlight]} components={{img:({alt})=><span>{alt}</span>,pre:({children})=><div className="code"><button type="button" onClick={async e=>{let el=e.currentTarget;el.innerText=await copy(el.nextElementSibling?.textContent||'')?'Copied':'Select code to copy'}}>Copy code</button><pre>{children}</pre></div>}}>{text.split(/(```[\s\S]*?```|`[^`]*`)/).map((s,i)=>i%2?s:s.replace(/(^|\s)(\/build\/[\w-]+)/g,'$1[View build]($2)').replace(/(^|\s)@([\w.-]+)/g,'$1[@$2](/profile/$2)')).join('')}</Markdown></div>}
// Reply drafts are best effort. Bad or inaccessible storage must not take down a project.
function draftFor(key:string){
  try {
    const draft=JSON.parse(localStorage.getItem(key)||'{}')
    return {body:typeof draft?.body==='string'?draft.body:'',parent:typeof draft?.parent==='string'?draft.parent:''}
  } catch {return {body:'',parent:''}}
}
export default function Discussion({a,d,x,refresh}:{a:Actions,d:Data,x:Item,refresh:()=>void}){
const sample=isClosed(x.id)
const entries=d.events.filter(e=>e.kind==='comment'&&e.target===x.id),key='reply:'+(a.account??a.me)+':'+x.id,[initial]=useState(()=>draftFor(key)),[body,T]=useState<string>(initial.body||''),[parent,R]=useState<string>(initial.parent||''),[open,O]=useState(!!body),[preview,P]=useState(false),[busy,B]=useState(false),[sort,S]=useState('Best'),[closed,C]=useState<string[]>([]),[fresh,F]=useState(false),[shown,H]=useState<string[]>([]),[editing,W]=useState(''),[draft,V]=useState(''),input=useRef<HTMLTextAreaElement>(null)
const solution=d.events.find(e=>e.target===x.id&&e.kind==='accepted')?.body,reply=entries.find(e=>e.id===parent),thread=new URLSearchParams(location.search).get('thread'),base=link(x)+'?comments=1',ev=tally(d.events),votes=(id:string)=>d.counts?.['vote:'+id]??ev.count('vote',id)
// Deep links may point below the three levels shown on the main discussion.
const byId=new Map(entries.map(e=>[e.id,e]))
const target=byId.get(location.hash.slice(1))
const deep=target && byId.get(byId.get(target.ref)?.ref||'')?.ref
const root=(thread&&byId.has(thread)?thread:deep?target.ref:'')
useEffect(()=>{
  try {
    if(body||parent)localStorage.setItem(key,JSON.stringify({body,parent}))
    else localStorage.removeItem(key)
  } catch { /* Keep the composer working in memory when storage is full. */ }
},[body,parent,key])
useEffect(()=>{if(new URLSearchParams(location.search).has('reply')){O(true);requestAnimationFrame(()=>{input.current?.scrollIntoView({block:'center'});input.current?.focus()})}else if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView()},[])
useEffect(()=>{const t=setInterval(async()=>{if(!document.hidden)try{let r=await api<{count:number}>({replyCount:x.id});F(r.count>entries.length)}catch{}},30000);return()=>clearInterval(t)},[x.id,entries.length])
function format(start:string,end=''){let el=input.current;if(!el||busy)return;let i=el.selectionStart,j=el.selectionEnd;if(body.length+start.length+end.length>el.maxLength)return;T(body.slice(0,i)+start+body.slice(i,j)+end+body.slice(j));requestAnimationFrame(()=>{el.focus();el.setSelectionRange(i+start.length,j+start.length)})}
function rank(e:EventRow){let v=votes(e.id);return sort==='Newest'?e.date:sort==='Oldest'?-e.date:sort==='Top'?v:Number(solution===e.id)*1e6+v*2+entries.filter(c=>c.ref===e.id).length}
function branch(ref:string,depth=0):React.ReactNode{
return entries.filter(e=>e.ref===ref).sort((a,b)=>rank(b)-rank(a)).map(e=>{
let n=entries.filter(c=>c.ref===e.id).length,collapsed=closed.includes(e.id)
if(!shown.includes(e.id)&&isHidden(a,e.user))return <button key={e.id} onClick={()=>H([...shown,e.id])}>Hidden reply · Show</button>
return <section className="reply" key={e.id} id={e.id}><div className="credit"><Author user={e.user}/>{e.user===x.user&&<b>Creator</b>}<a href={base+'#'+e.id}>{elapsed(e.date)}</a><More a={a} user={e.user} id={e.id} href={base+'#'+e.id}/></div>
{solution===e.id&&<b className="solution">✓ Accepted solution</b>}
{editing===e.id?<form onSubmit={async ev=>{ev.preventDefault();if(draft.trim()&&await a.request?.({action:'editComment',target:e.id,body:draft}))W('')}}><textarea aria-label="Edit reply" maxLength={4000} value={draft} onChange={ev=>V(ev.target.value)}/><div className="row"><button className="primary" disabled={!draft.trim()}>Save</button><button type="button" onClick={()=>W('')}>Cancel</button></div></form>:e.deleted?<p className="note">Comment deleted</p>:<Rich text={e.body}/>}{e.edited&&!e.deleted&&<span className="edited">edited</span>}
<div className="row">{!e.deleted&&<Reaction id={e.id} a={a} count={votes(e.id)}/>}{a.request&&e.user===a.me&&!e.deleted&&editing!==e.id&&<><button onClick={()=>{W(e.id);V(e.body)}}>Edit</button><button onClick={async()=>{if(confirm('Delete this reply? Its text is removed; replies to it stay.'))await a.request?.({action:'deleteComment',target:e.id})}}>Delete</button></>}{!sample&&<button disabled={busy} onClick={()=>{R(e.id);O(true);P(false);requestAnimationFrame(()=>input.current?.focus())}}>Reply</button>}{!sample&&<MessageLink a={a} user={e.user}>Message</MessageLink>}{a.me===x.user&&!e.deleted&&<button onClick={()=>a.act('accepted',x.id,e.id)}>{solution===e.id?'Unmark solution':'Accept answer'}</button>}
{n>0&&(depth>=2?<a href={base+'&thread='+e.id+'#discussion'}>Continue this thread →</a>:<button aria-expanded={!collapsed} onClick={()=>C(collapsed?closed.filter(k=>k!==e.id):[...closed,e.id])}>{collapsed?'Show '+n+(n===1?' reply':' replies'):'Collapse'}</button>)}</div>
{!collapsed&&depth<2&&branch(e.id,depth+1)}</section>})}
return <><h2>Discussion · {entries.length}</h2>
{solution&&<a className="solution" href={base+'#'+solution}>✓ Accepted solution · {entries.find(e=>e.id===solution)?.body.slice(0,85)}</a>}
{sample?<p className="note sample-note">A sample discussion, so replies are closed. {x.topic?<a href={a.auth('/workshop/create?community='+x.community)}>Start your own discussion</a>:<a href={a.auth(link(x)+'/remake')}>Remake this build</a>} to join in.</p>:<form className="replybox" onSubmit={async e=>{e.preventDefault();if(busy||!body.trim())return;B(true);try{if(await a.act('comment',x.id,body,reply?.id||'')){T('');R('');P(false);O(false);F(false)}}finally{B(false)}}}>
{reply&&<p>Replying to @{reply.user} · {reply.body.slice(0,70)} <button type="button" disabled={busy} onClick={()=>R('')}>Cancel reply</button></p>}
{open&&<div className="row">{[['Bold','**','**'],['Italic','*','*'],['Code','`','`'],['Block','\n```js\n','\n```'],['Mention','@','']].map(([name,before,after])=><button type="button" key={name} onClick={()=>format(before,after)}>{name}</button>)}</div>}
<textarea readOnly={busy} aria-label="Reply" name="body" ref={input} onFocus={()=>O(true)} rows={open?4:1} maxLength={4000} value={body} onChange={e=>T(e.target.value)} placeholder="Share an idea or ask a question..."/>
{preview&&<Rich text={body}/>}
{open&&<div className="row"><button type="button" disabled={busy} onClick={()=>{O(false);P(false);R('');T('')}}>Cancel</button><button type="button" onClick={()=>P(!preview)}>Preview</button><button className="primary" disabled={busy||!body.trim()}>Post reply</button></div>}</form>}
{fresh&&<button className="btn" onClick={()=>{refresh();F(false)}}>Show new replies</button>}
<div className="tabs" aria-label="Reply sorting">{['Best','Newest','Oldest','Top'].map(k=><button key={k} className={sort===k?'selected':''} aria-pressed={sort===k} onClick={()=>S(k)}>{k}</button>)}</div>
{root&&<blockquote><a href={base+'#discussion'}>← Full discussion</a><p>{entries.find(e=>e.id===root)?.body}</p></blockquote>}
{branch(root)}</>}
