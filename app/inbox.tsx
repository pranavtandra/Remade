import {useState,useEffect,useLayoutEffect,useRef} from 'react'
import {api} from './client'
import {Author,Avatar,Moderation,isClosed,isSampleMaker,type Actions} from './social'
import {elapsed,type Lookup} from './board-data'
import {type Data,type EventRow,sampleNote,safeDecode,noticeTypes,link,conversationRef,threadKey} from './model'
import {Empty} from './board'
export function Inbox({d,id:rawId,a}:{d:Data,id:string,a:Actions}){
const typed=safeDecode(rawId),same=(u:string)=>u.toLowerCase()===typed.toLowerCase()
// The address may spell the name differently. Without a member to write to, say why and offer a way on.
const id=d.users.find(same)??typed
const problem=!id?null:same(d.me)?{title:'This is you',text:'You can’t message yourself. Pick another maker to start a conversation.'}
  :isSampleMaker(id)?{title:'@'+id+' is a sample maker',text:sampleNote.maker}
  :!d.users.some(same)?{title:'No conversation here',text:'This member doesn’t exist or has left Remade.'}:null
const params=new URLSearchParams(location.search),[query,Q]=useState(''),[ref,S]=useState(()=>d.items.find(x=>!x.topic&&!isClosed(x.id)&&x.id===params.get('ref'))?.id||''),[message,M]=useState(params.has('proposal')?'Would you like to collaborate on combining our projects?':''),[busy,B]=useState(false),[status,T]=useState(''),[options,O]=useState(false),[found,F]=useState<string[]>([])
const threads=d.events.filter(e=>e.kind==='message').sort((a,b)=>b.date-a.date),other=(e:EventRow)=>e.user===d.me?e.target:e.user,builds=d.items.filter(x=>!x.topic&&!x.draft&&!isClosed(x.id)),shared=builds.find(x=>x.id===ref)
const unread=(u:string)=>d.events.some(x=>x.kind==='notice'&&!x.read&&x.ref===conversationRef(u)&&x.target===d.me)
const names=Array.from(new Set([...(id&&!problem?[id]:[]),...threads.map(other),...(query?[...d.users,...found]:[])])).filter(u=>u&&u!==d.me&&!isSampleMaker(u)&&u.toLowerCase().includes(query.trim().toLowerCase()))
// Look beyond the makers already on this page.
useEffect(()=>{
  if(!query.trim()){F([]);return}
  const abort=new AbortController(),timer=setTimeout(async()=>{
    try{const rows=await api<Lookup[]>({suggest:query.trim()},{signal:abort.signal});if(!abort.signal.aborted&&Array.isArray(rows))F(rows.filter(r=>r.group==='Makers'&&!r.sample).map(r=>r.title))}catch{/* Existing conversations can still be searched. */}
  },200)
  return()=>{clearTimeout(timer);abort.abort()}
},[query])
const history=threads.filter(e=>other(e)===id).reverse(),theirs=builds.filter(x=>x.user===id).slice(0,1)[0]
const list=useRef<HTMLDivElement>(null),following=useRef(true)
const newest=history.at(-1)
useLayoutEffect(()=>{
  const node=list.current
  if(node&&(following.current||newest?.user===d.me))node.scrollTop=node.scrollHeight
},[newest?.id,newest?.user,d.me])
return <div className={'inbox '+(id?'reading':'')}><aside className="threads" aria-label="Conversations"><h1>Messages</h1><input type="search" aria-label="Search conversations or find a maker" placeholder="Search or find a maker" value={query} onChange={e=>Q(e.target.value)}/>
{names.map(u=>{let e=threads.find(x=>other(x)===u),fresh=unread(u)&&u!==id;return <a key={u} className={'thread'+(u===id?' active':'')} aria-current={u===id?'page':undefined} href={'/messages/'+u}><Avatar user={u}/><span><b>{u}</b>{e&&<time>{elapsed(e.date)}</time>}<small>{e?(e.user===d.me?'You: ':'')+e.body.slice(0,60):'New conversation'}</small></span>{fresh&&<i className="dot" role="img" aria-label="Unread"/>}</a>})}
{!names.length&&<p className="note">{query?'No matching maker.':'Find a maker to start a conversation.'}</p>}</aside>
{problem?<section className="chat empty-chat" aria-label="Conversation unavailable"><Empty><h2>{problem.title}</h2><p>{problem.text}</p><div className="row"><a className="btn" href="/messages">All messages</a>{isSampleMaker(id)&&<a className="btn" href={'/profile/'+id}>View their projects</a>}</div></Empty></section>
:id?<section className="chat" aria-label={'Conversation with '+id}><header><a className="backlink" href="/messages" aria-label="All messages">←</a><Author user={id}/><a className="note" href={'/profile/'+id}>View profile</a>
<span className="spacer"/><button aria-expanded={options} onClick={()=>O(!options)}>Options</button></header>
{options&&<div className="row options-row"><Moderation a={a} user={id} target={id} muteLabel="conversation" muted={a.has('silence',conversationRef(id))} onMute={()=>a.act('silence',conversationRef(id))}/></div>}
{shared?<a className="context" href={link(shared)}>Discussing: {shared.title} ↗</a>:theirs&&<p className="note">@{id} shares builds like <a href={link(theirs)}>{theirs.title}</a></p>}
<div className="history" aria-live="polite" ref={list} onScroll={e=>{
  const el=e.currentTarget
  following.current=el.scrollHeight-el.clientHeight-el.scrollTop<10
}}>{history.map(e=><div className={e.user===d.me?'bubble self':'bubble'} key={e.id}><p>{e.body}</p>{e.ref&&builds.some(x=>x.id===e.ref)&&<a href={'/build/'+e.ref}>{builds.find(x=>x.id===e.ref)?.title} ↗</a>}<small>{new Date(e.date).toLocaleString()}</small></div>)}{!history.length&&<Empty><p>Start a conversation with someone building something similar.</p></Empty>}</div>
<form className="composer" onSubmit={async e=>{e.preventDefault();if(busy||!message.trim())return;B(true);T('');try{if(await a.act('message',id,message,shared?.id||''))M(current=>current===message?'':current);else T('Message not sent. Your text is kept, try again.')}finally{B(false)}}}><textarea required maxLength={4000} aria-label="Message" value={message} onChange={e=>M(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();if(!busy)e.currentTarget.form?.requestSubmit()}}} placeholder={'Message @'+id+'…'}/>
<div className="row"><select aria-label="Share a project" value={ref} onChange={e=>S(e.target.value)}><option value="">Attach a project…</option>{builds.map(x=><option value={x.id} key={x.id}>{x.title}</option>)}</select><button disabled={busy||!message.trim()} className="primary">{busy?'Sending…':'Send'}</button></div><span role="status" className="note">{status}</span></form></section>:<section className="chat empty-chat"><Empty><p>Start a conversation with someone building something similar.</p><a className="btn" href="/explore">Find makers</a></Empty></section>}</div>}
export function Notifications({a,d,read,markRead,clearRead}:{a:Actions,d:Data,read:()=>void,markRead?:(id?:string)=>Promise<Data|undefined>,clearRead?:()=>void}){
async function openNotice(ev:React.MouseEvent<HTMLAnchorElement>,group:EventRow[]){
  if(!markRead||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return
  const unread=group.filter(e=>!e.read)
  if(!unread.length)return
  ev.preventDefault()
  const href=ev.currentTarget.href
  if(a.request&&unread.length>1)await a.request({action:'read',target:unread.map(e=>e.id)})
  else await markRead(unread[0].id)
  location.href=href
}
let groups=new Map<string,EventRow[]>()
for(let e of d.events.filter(e=>e.kind==='notice'&&e.target===d.me)){let key=e.type==='upvoted'?e.ref+e.body:e.id;groups.set(key,[...(groups.get(key)||[]),e])}
return <section className="panel narrow"><h1>Notifications</h1>{groups.size>0&&(markRead?<div className="row">{d.events.some(e=>e.kind==='notice'&&!e.read)&&<button className="btn" onClick={()=>markRead()}>Mark all as read</button>}{clearRead&&d.events.some(e=>e.kind==='notice'&&e.read)&&<button className="btn" onClick={()=>{if(confirm('Remove all read notifications? This cannot be undone.'))clearRead()}}>Clear read</button>}</div>:<button className="btn" onClick={()=>{if(confirm('Clear all notifications? They are removed, not kept as read.'))read()}}>Clear all</button>)}<details><summary>Notification preferences</summary>{Object.entries(noticeTypes).map(([k,label])=><label key={k}><input type="checkbox" checked={!a.has('preference',k)} onChange={()=>a.act('preference',k)}/> {label}</label>)}</details>
{!groups.size&&<Empty><p>You’re all caught up. Replies, mentions, messages and remakes of your builds show up here.</p></Empty>}{[...groups.values()].sort(([a],[b])=>Number(a.type==='upvoted')-Number(b.type==='upvoted')).map(([e,...rest])=><div className={'notice'+(markRead&&[e,...rest].some(n=>!n.read)?' unread':'')} key={e.id}><Avatar user={e.user}/><a href={e.ref} onClick={ev=>openNotice(ev,[e,...rest])}><b>{e.user}{rest.length?' and '+rest.length+(rest.length===1?' other':' others'):''}</b> {e.body}<small>{elapsed(e.date)}</small></a><MuteThread a={a} href={e.ref}/></div>)}</section>}

/** Mute or unmute the thread a notification belongs to. */
function MuteThread({a,href}:{a:Actions,href:string}){const key=threadKey(href),muted=a.has('silence',key);return <button aria-label={(muted?'Unmute':'Mute')+' this discussion'} onClick={()=>a.act('silence',key)}>{muted?'Unmute':'Mute'}</button>}
