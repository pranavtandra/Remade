import {useState,useEffect,useLayoutEffect,useRef,useId,type ReactNode,type CSSProperties} from 'react'
import {createPortal} from 'react-dom'
import {ArrowUp,Bookmark,Ellipsis,X,Search,Share2,Link2,GitFork,Combine,Waypoints,HandHelping,Flag,Pencil,Trash2} from 'lucide-react'
import {type Data,type Item,type IndexItem,type PublicProfile,reportReasons,allowed,link,isSample,sampleNote,messageHref} from './model'
import {api,copy} from './client'
import {trustedAvatar} from '../lib/supabase/env'
import {formatCount,type Lookup} from './board-data'
/** True when the viewer muted or blocked this user, so their content is collapsed. */
export const isHidden=(a:Pick<Actions,'has'>,user:string)=>a.has('block',user)||a.has('quiet',user)
export type Actions={act:(kind:string,target:string,body?:string,ref?:string)=>Promise<Data|undefined>|undefined;has:(kind:string,target:string)=>boolean;me:string;account?:string;auth:(path:string)=>string;
/** Supabase mode only: send another /api action (comment edits and deletes). */
request?:(payload:object)=>Promise<Data|undefined>}

/* ---------- Toast: one short confirmation at a time ("Link copied") ---------- */
const TOAST='remade:toast'
export function toast(message:string){window.dispatchEvent(new CustomEvent(TOAST,{detail:message}))}
export function Toaster(){
  const [msg,M]=useState('')
  useEffect(()=>{let t:ReturnType<typeof setTimeout>;const show=(e:Event)=>{M((e as CustomEvent<string>).detail);clearTimeout(t);const text=(e as CustomEvent<string>).detail;t=setTimeout(()=>M(''),Math.max(2400,text.length*60))};window.addEventListener(TOAST,show);return()=>{window.removeEventListener(TOAST,show);clearTimeout(t)}},[])
  return <div className="toast" role="status" aria-live="polite" data-open={!!msg||undefined}>{msg}</div>}

/* ---------- Avatars ---------- */
// Neutral greys only: user photos carry the colour in this design.
const AVATAR_TONES=['#3a3a3a','#4a4a4a','#2f2f2f','#575757']
/** Public profile pictures for the current page, keyed by username (Supabase mode). */
let profileRegistry:Record<string,PublicProfile>={}
let demoStore=false
export function setProfiles(p?:Record<string,PublicProfile>,demo=false){profileRegistry=p||{};demoStore=demo}
/** The one avatar for a member, the same everywhere. Decorative; pair it with the name. */
export function Avatar({user,size}:{user:string,size?:number}){const src=profileRegistry[user]?.avatar,style=size?{width:size,height:size,fontSize:Math.round(size*.42)}:undefined;if(src&&trustedAvatar(src))return <img className="avatar" src={src} alt="" aria-hidden="true" width={size||34} height={size||34} loading="lazy" style={style}/>;return <span className="avatar" aria-hidden="true" style={{background:AVATAR_TONES[(user.charCodeAt(0)||0)%AVATAR_TONES.length],...style}}>{user[0]?.toUpperCase()}</span>}
export function Author({user}:{user:string}){return <a className="person" href={'/profile/'+user}><Avatar user={user}/>{user}</a>}

/* ---------- Samples: fictional posts and makers built into the site ---------- */
/** Whether this maker is fictional. Known from the server's member lookup, so a real account is never marked. */
export const isSampleMaker=(user:string)=>!!profileRegistry[user]?.sample
/** Whether a sample post only accepts saves and remakes. The local demo stores the same posts as real records, so there they stay open. */
export const isClosed=(id:string)=>!demoStore&&isSample(id)
/** Why an action aimed at a sample is off, or '' when it may go ahead. The server decides again (lib/server/mock.ts). */
export const sampleRefusal=(kind:string,target:string)=>isClosed(target)&&kind!=='save'?sampleNote.post
  :['follow','message','quiet','block'].includes(kind)&&isSampleMaker(target)?sampleNote.maker:''
export function SampleBadge(){return <span className="sample-badge" title="Fictional example that comes with Remade">Sample</span>}
/** Props for a control that a sample keeps visible but cannot offer: it says why instead of acting. */
export const refuse=(why:string)=>({'aria-disabled':true,title:why,onClick:()=>toast(why)}) as const
/**
 * The one way to open a conversation. Renders nothing for the viewer themself, and an explanation instead of
 * a link when the maker is a sample. `about` is a post to discuss; `sample` marks makers of a known sample post.
 */
export function MessageLink({a,user,about='',proposal,className,label,sample,children}:{a:Pick<Actions,'me'|'auth'>,user:string,about?:string,proposal?:boolean,className?:string,label?:string,sample?:boolean,children:ReactNode}){
  if(user===a.me)return null
  if(sample||isSampleMaker(user))return <button type="button" className={className} aria-label={label} {...refuse(sampleNote.maker)}>{children}</button>
  return <a className={className} aria-label={label} href={a.auth(messageHref(user,isClosed(about)?'':about,proposal))}>{children}</a>}

/* ---------- Dropdown menu ---------- */
/**
 * A small dropdown anchored to its button. It renders in a portal with fixed coordinates, so it is never
 * clipped by the scrolling feed. Escape, an outside click, Tab away or scrolling close it; arrow keys move
 * between items, and focus returns to the button.
 */
export function Menu({label,button,className,children,placement='below',align='end'}:{label:string,button:ReactNode,className?:string,children:(close:()=>void)=>ReactNode,placement?:'below'|'above',align?:'start'|'end'}){
  const [open,O]=useState(false),[pos,P]=useState<CSSProperties>({visibility:'hidden'}),btn=useRef<HTMLButtonElement>(null),pop=useRef<HTMLDivElement>(null),id=useId()
  const items=()=>[...(pop.current?.querySelectorAll<HTMLElement>('[role^=menuitem]:not([disabled])')||[])]
  function close(focus=true){O(false);if(focus)btn.current?.focus()}
  useLayoutEffect(()=>{if(!open)return;const r=btn.current!.getBoundingClientRect(),w=pop.current!.offsetWidth,h=pop.current!.offsetHeight
    let left=align==='end'?r.right-w:r.left;left=Math.max(8,Math.min(left,innerWidth-w-8))
    let top=placement==='above'?r.top-6-h:r.bottom+6;if(top+h>innerHeight-8)top=r.top-6-h;if(top<8)top=Math.min(r.bottom+6,innerHeight-h-8)
    P({left,top})},[open,align,placement])
  // Focus the first item once the menu is positioned and visible (a hidden element cannot take focus).
  useEffect(()=>{if(open&&pos.visibility!=='hidden')items()[0]?.focus()},[open,pos])
  useEffect(()=>{if(!open)return
    const outside=(e:Event)=>{const t=e.target as Node;if(!pop.current?.contains(t)&&!btn.current?.contains(t))close(false)}
    const anchor=btn.current!.getBoundingClientRect()
    const scroll=(e:Event)=>{
      if(e.target instanceof Node && pop.current?.contains(e.target))return
      // A queued scroll event from revealing the trigger can arrive after opening.
      const current=btn.current?.getBoundingClientRect()
      if(e.type==='resize'||current?.top!==anchor.top||current?.left!==anchor.left)close(false)
    }
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();close()}}
    document.addEventListener('pointerdown',outside);document.addEventListener('scroll',scroll,true);window.addEventListener('resize',scroll);document.addEventListener('keydown',escape)
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('scroll',scroll,true);window.removeEventListener('resize',scroll);document.removeEventListener('keydown',escape)}},[open])
  function key(e:React.KeyboardEvent){
    if(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Home'||e.key==='End'){e.preventDefault();const list=items(),i=list.indexOf(document.activeElement as HTMLElement),n=list.length
      list[e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowDown'?1:-1)+n)%n]?.focus()}}
  return <><button ref={btn} type="button" className={className} aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>{P({visibility:'hidden'});O(!open)}}>{button}</button>
  {open&&createPortal(<div ref={pop} id={id} role="menu" aria-label={label} className="dropdown" style={pos} onKeyDown={key} onBlur={e=>{const to=e.relatedTarget;if(to&&!e.currentTarget.contains(to)&&!btn.current?.contains(to))close(false)}}>{children(()=>close())}</div>,document.body)}</>}

/** Mute, block and report controls for another member. `target` is what a report points at (a post id, or the member). */
export function Moderation({a,user,target,href,muteLabel,onMute,muted}:{a:Actions,user:string,target:string,href?:string,muteLabel?:string,onMute?:()=>void,muted?:boolean}){
  const [msg,M]=useState(''),[sending,S]=useState(false),id=useId(),isMuted=muted??a.has('quiet',user)
  return <><button className="btn" onClick={onMute??(()=>a.act('quiet',user))}>{isMuted?'Unmute':'Mute'} {muteLabel??'@'+user}</button>
  <button className="btn" onClick={()=>a.act('block',user)}>{a.has('block',user)?'Unblock':'Block'} @{user}</button>
  <form className="report" onSubmit={async e=>{e.preventDefault();if(sending||msg)return;S(true);try{if(await a.act('report',target,String(new FormData(e.currentTarget).get('reason')),href))M('Report recorded')}finally{S(false)}}}><label className="sr-only" htmlFor={id}>Report reason</label><select id={id} name="reason" disabled={sending||!!msg} required defaultValue=""><option value="" disabled>Report reason…</option>{reportReasons.map(v=><option key={v}>{v}</option>)}</select><button className="btn" disabled={sending||!!msg}>Report</button></form>
  <span role="status" className="note">{msg}</span></>}
export function Dialog({close,title,children}:{close:()=>void,title:string,children:ReactNode}){
const ref=useRef<HTMLDialogElement>(null)
useLayoutEffect(()=>{
  const d=ref.current!, trigger=document.activeElement
  d.showModal()
  return ()=>{d.close();if(trigger instanceof HTMLElement)trigger.focus({preventScroll:true})}
},[])
return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}><section><button className="dismiss" aria-label="Close" onClick={close}><X/></button><h2>{title}</h2>{children}</section></dialog>}

/** Upvote, Save or Follow toggle. `label` adds the visible word next to the save icon (feed rows). */
export function Reaction({a,id,kind='vote',count=0,label}:{a:Actions,id:string,kind?:string,count?:number,label?:boolean}){
let [busy,B]=useState(false),selected=a.has(kind,id),active=busy?!selected:selected,n=count+Number(active)-Number(selected)
const off=sampleRefusal(kind,id)
return <button className={'reaction '+kind} aria-label={kind==='vote'?'Upvote':kind==='save'?'Save':'Follow'} aria-pressed={active} disabled={busy} onClick={async()=>{if(busy)return;B(true);try{await a.act(kind,id)}finally{B(false)}}} {...(off?refuse(off):{})}>{kind==='vote'?<><ArrowUp aria-hidden="true"/><span title={n>=1000?n.toLocaleString('en'):undefined}>{formatCount(n)}</span></>:kind==='save'?<><Bookmark aria-hidden="true" fill={active?'currentColor':'none'}/>{label&&<span>{active?'Saved':'Save'}</span>}</>:active?'Following':'Follow'}</button>}

/** Share a URL: the native share sheet on touch devices, otherwise copy it. */
export async function share(title:string,href:string){const full=location.origin+href;if(navigator.share&&matchMedia('(pointer:coarse)').matches){try{await navigator.share({title,url:full})}catch{}}else toast(await copy(full)?'Link copied':full)}

/**
 * Overflow menu for a post or comment. With `x` (a project or discussion) it adds the project actions that
 * apply to it and to the viewer: lineage, matches, combine, adoption, edit and delete.
 */
export function More({a,id,user,href,edit,x}:{a:Actions,id:string,user:string,href:string,edit?:string,x?:Item|IndexItem}){
  const [report,R]=useState(false),privateDraft=x&&'draft' in x&&x.draft,project=x&&!x.topic&&!privateDraft,maintainer=x&&'maintainer' in x&&x.maintainer===a.me
  const item=(key:string,icon:ReactNode,text:string,onClick:()=>void)=><button key={key} role="menuitem" type="button" onClick={onClick}>{icon}{text}</button>
  const go=(key:string,icon:ReactNode,text:string,to:string)=><a key={key} role="menuitem" href={to}>{icon}{text}</a>
  return <><Menu label="More actions" className="more" button={<Ellipsis aria-hidden="true"/>}>{close=><>
    {x&&!privateDraft&&item('share',<Share2/>,'Share',()=>{close();void share(x.title,href)})}
    {!privateDraft&&item('copy',<Link2/>,'Copy link',async()=>{close();toast(await copy(location.origin+href)?'Link copied':location.origin+href)})}
    {project&&go('lineage',<Waypoints/>,'View lineage',link(x)+'/lineage')}
    {project&&go('matches',<GitFork/>,'Find matching projects',link(x)+'#matches')}
    {project&&allowed(x)&&go('combine',<Combine/>,'Combine with another project','/combine?parents='+x.id)}
    {project&&x.community==='software'&&x.status==='Open for Adoption'&&!isClosed(x.id)&&user!==a.me&&go('adopt',<HandHelping/>,'Request adoption',a.auth(link(x)+'#adoption'))}
    {edit&&a.me&&(a.me===user||maintainer)&&go('edit',<Pencil/>,'Edit',edit)}
    {x&&a.request&&a.me===user&&item('delete',<Trash2/>,'Delete',async()=>{close();if(confirm('Delete “'+x.title+'”? This cannot be undone.')&&await a.request?.({action:'delete',target:x.id}))location.href='/profile/'+a.me})}
    {user!==a.me&&!isClosed(id)&&item('report',<Flag/>,'Report or mute…',()=>{close();R(true)})}
  </>}</Menu>
  {report&&<Dialog title="Report or mute" close={()=>R(false)}><div className="options"><Moderation a={a} user={user} target={id} href={href}/></div></Dialog>}</>}

/* ---------- Global search ---------- */
export function SearchBox({initial,me}:{initial:string,me:string}){
const storageKey='recentSearches:'+me
let [q,Q]=useState(initial),[open,O]=useState(false),[rows,R]=useState<Lookup[]>([]),[index,I]=useState(-1),ref=useRef<HTMLInputElement>(null),uid=useId(),listId=uid+'list',optionId=(i:number)=>uid+'o'+i
const groups=[...new Set(rows.map(r=>r.group))].map(g=>({g,rows:rows.map((r,i)=>({r,i})).filter(({r})=>r.group===g)})),active=open&&rows[index]?optionId(index):undefined
// "/" or Ctrl/Cmd+K focuses search from anywhere outside a text field.
useEffect(()=>{function key(e:KeyboardEvent){const typing=!!(e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]');if((e.key==='k'||e.key==='K')&&(e.metaKey||e.ctrlKey)){e.preventDefault();ref.current?.focus();ref.current?.select()}else if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!typing){e.preventDefault();ref.current?.focus()}}document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[])
function recent():string[]{
  try {
    const entries=JSON.parse(localStorage.getItem(storageKey)||'[]')
    return Array.isArray(entries)?entries.filter(v=>typeof v==='string').slice(0,4):[]
  } catch {return []}
}
useEffect(()=>{if(!open)return;let abort=new AbortController(),t=setTimeout(async()=>{try{let found=await api<Lookup[]>({suggest:q},{signal:abort.signal});if(!abort.signal.aborted&&Array.isArray(found)){I(-1);R([...(q?[]:recent().map(title=>({title,href:'/search?q='+encodeURIComponent(title),group:'Recent'}))),...found])}}catch{}},160);return()=>{clearTimeout(t);abort.abort()}},[q,open,storageKey])
function remember(){
  try {if(q.trim())localStorage.setItem(storageKey,JSON.stringify([...new Set([q,...recent()])].slice(0,4)))}
  catch { /* Searching still works without browser storage. */ }
}
return <form className="finder" action="/search" role="search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))O(false)}} onSubmit={e=>{remember();if(open&&rows[index]){e.preventDefault();location.href=rows[index].href}}}><Search aria-hidden="true"/><input ref={ref} name="q" role="combobox" aria-autocomplete="list" aria-controls={open&&rows.length?listId:undefined} aria-expanded={open&&rows.length>0} aria-activedescendant={active} aria-label="Search Remade" aria-keyshortcuts="Control+K Meta+K /" autoComplete="off" placeholder="Search remade (projects, code, hardware, people)..." value={q} onFocus={()=>O(true)} onChange={e=>{Q(e.target.value);R([]);I(-1);O(true)}} onKeyDown={e=>{if(e.key==='Escape'){O(false);I(-1)}if((e.key==='ArrowDown'||e.key==='ArrowUp')&&rows.length){e.preventDefault();O(true);let i=Math.max(0,Math.min(rows.length-1,index+(e.key==='ArrowDown'?1:-1)));I(i);document.getElementById(optionId(i))?.scrollIntoView({block:'nearest'})}}}/>{q&&<button type="button" className="clear" aria-label="Clear search" onClick={()=>{Q('');R([]);I(-1);O(true);ref.current?.focus()}}><X/></button>}{open&&rows.length>0&&<div className="suggestions" id={listId} role="listbox" aria-label="Search suggestions">{groups.map(({g,rows:list})=><div key={g} role="group" aria-labelledby={uid+g}><b id={uid+g}>{g}</b>{list.map(({r,i})=><a key={i} id={optionId(i)} role="option" aria-selected={index===i} className={index===i?'active':''} onClick={remember} href={r.href}>{r.title}{r.sample&&<SampleBadge/>}</a>)}</div>)}</div>}</form>}
