import {useState,useEffect,useRef,useId,type ReactNode} from 'react'
import {ChevronUp,Bookmark,Ellipsis,X,Search} from 'lucide-react'
import {type Data,reportReasons} from './model'
import {api,copy} from './client'
import type {Lookup} from './board-data'
/** True when the viewer muted or blocked this user, so their content is collapsed. */
export const isHidden=(a:Pick<Actions,'has'>,user:string)=>a.has('block',user)||a.has('quiet',user)
export type Actions={act:(kind:string,target:string,body?:string,ref?:string)=>Promise<Data|undefined>|undefined;has:(kind:string,target:string)=>boolean;me:string;auth:(path:string)=>string}
const AVATAR_COLORS=['#ffc095','#cec7ff','#a8dacb','#ffda9f']
/** The one avatar for a member: same colour and initial everywhere (feed, header, messages). Decorative; pair it with the name. */
export function Avatar({user}:{user:string}){return <span className="avatar" aria-hidden="true" style={{background:AVATAR_COLORS[(user.charCodeAt(0)||0)%AVATAR_COLORS.length]}}>{user[0]?.toUpperCase()}</span>}
export function Author({user}:{user:string}){return <a className="person" href={'/profile/'+user}><Avatar user={user}/>{user}</a>}
/** Mute, block and report controls for another member. `target` is what a report points at (a post id, or the member). */
export function Moderation({a,user,target,href,muteLabel,onMute,muted}:{a:Actions,user:string,target:string,href?:string,muteLabel?:string,onMute?:()=>void,muted?:boolean}){
  const [msg,M]=useState(''),id=useId(),isMuted=muted??a.has('quiet',user)
  return <><button className="btn" onClick={onMute??(()=>a.act('quiet',user))}>{isMuted?'Unmute':'Mute'} {muteLabel??'@'+user}</button>
  <button className="btn" onClick={()=>a.act('block',user)}>{a.has('block',user)?'Unblock':'Block'} @{user}</button>
  <form className="report" onSubmit={async e=>{e.preventDefault();if(await a.act('report',target,String(new FormData(e.currentTarget).get('reason')),href))M('Report recorded')}}><label className="sr-only" htmlFor={id}>Report reason</label><select id={id} name="reason" required defaultValue=""><option value="" disabled>Report reason…</option>{reportReasons.map(v=><option key={v}>{v}</option>)}</select><button className="btn">Report</button></form>
  <span role="status" className="note">{msg}</span></>}
export function Dialog({close,title,children}:{close:()=>void,title:string,children:ReactNode}){
const ref=useRef<HTMLDialogElement>(null)
useEffect(()=>{let d=ref.current!;d.showModal();return()=>d.close()},[])
return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}><section><button className="dismiss" aria-label="Close" onClick={close}><X/></button><h2>{title}</h2>{children}</section></dialog>}
export function Reaction({a,id,kind='vote',count=0}:{a:Actions,id:string,kind?:string,count?:number}){
let [busy,B]=useState(false),selected=a.has(kind,id),active=busy?!selected:selected
return <button className={'reaction '+kind} aria-label={kind==='vote'?'Upvote':kind==='save'?'Save':'Follow'} aria-pressed={active} disabled={busy} onClick={async()=>{if(busy)return;B(true);try{await a.act(kind,id)}finally{B(false)}}}>{kind==='vote'?<><ChevronUp/>{count+Number(active)-Number(selected)}</>:kind==='save'?<Bookmark fill={active?'currentColor':'none'}/>:active?'Following':'Follow'}</button>}
export function More({a,id,user,href,edit}:{a:Actions,id:string,user:string,href:string,edit?:string}){
let [open,O]=useState(false),[msg,M]=useState('')
return <><button className="more" aria-label="More actions" onClick={()=>O(true)}><Ellipsis/></button>{open&&<Dialog title="Options" close={()=>O(false)}><div className="options">
<button onClick={async()=>M(await copy(location.origin+href)?'Link copied':location.origin+href)}>Copy link</button>
<button onClick={()=>a.act('save',id)}>{a.has('save',id)?'Remove bookmark':'Save'}</button>
{edit&&a.me===user&&<a href={edit}>Edit post</a>}
{user!==a.me&&<Moderation a={a} user={user} target={id} href={href}/>}
<span role="status">{msg}</span></div></Dialog>}</>}
export function SearchBox({initial}:{initial:string}){
let [q,Q]=useState(initial),[open,O]=useState(false),[rows,R]=useState<Lookup[]>([]),[index,I]=useState(-1),ref=useRef<HTMLInputElement>(null),uid=useId(),listId=uid+'list',optionId=(i:number)=>uid+'o'+i
const groups=[...new Set(rows.map(r=>r.group))].map(g=>({g,rows:rows.map((r,i)=>({r,i})).filter(({r})=>r.group===g)})),active=open&&rows[index]?optionId(index):undefined
useEffect(()=>{function key(e:KeyboardEvent){if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!(e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')){e.preventDefault();ref.current?.focus()}}document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[])
function recent():string[]{return JSON.parse(localStorage.recentSearches||'[]')}
useEffect(()=>{if(!open)return;let abort=new AbortController(),t=setTimeout(async()=>{try{let found=await api<Lookup[]>({suggest:q},{signal:abort.signal});if(Array.isArray(found)){I(-1);R([...(q?[]:recent().map(title=>({title,href:'/search?q='+encodeURIComponent(title),group:'Recent'}))),...found])}}catch{}},160);return()=>{clearTimeout(t);abort.abort()}},[q,open])
function remember(){if(q.trim())localStorage.recentSearches=JSON.stringify([...new Set([q,...recent()])].slice(0,4))}
return <form className="finder" action="/search" role="search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))O(false)}} onSubmit={e=>{remember();if(open&&rows[index]){e.preventDefault();location.href=rows[index].href}}}><Search/><input ref={ref} name="q" role="combobox" aria-autocomplete="list" aria-controls={listId} aria-expanded={open&&rows.length>0} aria-activedescendant={active} aria-label="Search projects, tags, or makers" autoComplete="off" placeholder="Search projects, tags, or makers" value={q} onFocus={()=>O(true)} onChange={e=>{Q(e.target.value);I(-1);O(true)}} onKeyDown={e=>{if(e.key==='Escape')O(false);if((e.key==='ArrowDown'||e.key==='ArrowUp')&&rows.length){e.preventDefault();let i=Math.max(0,Math.min(rows.length-1,index+(e.key==='ArrowDown'?1:-1)));I(i);document.getElementById(optionId(i))?.scrollIntoView({block:'nearest'})}}}/>{q&&<button type="button" aria-label="Clear search" onClick={()=>{Q('');I(-1);ref.current?.focus()}}><X/></button>}{open&&rows.length>0&&<div className="suggestions" id={listId} role="listbox" aria-label="Search suggestions">{groups.map(({g,rows:list})=><div key={g} role="group" aria-labelledby={uid+g}><b id={uid+g}>{g}</b>{list.map(({r,i})=><a key={i} id={optionId(i)} role="option" aria-selected={index===i} className={index===i?'active':''} onClick={remember} href={r.href}>{r.title}</a>)}</div>)}</div>}</form>}
