import {Recommendations} from "./recommendations"
import {useState,useEffect,useRef,useId,type ReactNode} from 'react'
import {MessageSquare,RefreshCw,GitFork,SlidersHorizontal,LayoutGrid,List,ArrowRight,Compass} from 'lucide-react'
import {Thumbnail} from './art'
import {Author,Avatar,More,Reaction,Dialog,SampleBadge,isClosed,isHidden,type Actions} from './social'
import {allowed,isSample,lineage,link,tagsFor,TREND_RANGES,type Item,type IndexItem,type Data,type BoardMeta} from './model'
import {ago,formatCount,TOOLBAR_SORTS,SORTS,VIEW_OPTIONS,PERIODS,FILTER_FIELDS,HIDDEN_PARAMS} from './board-data'

export function Labels({x}:{x:Item}){return <div className="labels">{tagsFor(x).slice(0,3).map(t=><a key={t} href={'/search?tag='+encodeURIComponent(t)}>{t}</a>)}</div>}
/** Concise empty state: text and an optional next step, no illustration. */
export function Empty({children}:{children:ReactNode}){return <div className="blank">{children}</div>}

/** Remake button: opens the lineage panel. `action` shows the word "Remake" (feed rows), otherwise the count. */
export function Remakes({x,items,a,action}:{x:Item,items:IndexItem[],a:Actions,action?:boolean}){
const [open,O]=useState(false),{sources,remakes,related}=lineage(x,items),n=remakes.length
const rows:[string,IndexItem][]=[...sources.map(y=>['Source',y] as [string,IndexItem]),['Current',x],...remakes.map(y=>['Remake',y] as [string,IndexItem]),...related.map(y=>['Related',y] as [string,IndexItem])]
return <><button className="remake" onClick={()=>O(true)} aria-label={action?'Remake · '+n+' remake'+(n===1?'':'s'):n+' remakes'}>{action?<><RefreshCw aria-hidden="true"/><span>Remake</span></>:<><GitFork aria-hidden="true"/>{n} <span>Remake{n===1?'':'s'}</span></>}</button>
{open&&<Dialog close={()=>O(false)} title="Project lineage">{rows.map(([role,y])=><p key={y.id} className="lineage-row"><span className="muted">{role}</span><a href={link(y)}><b>{y.title}</b> by @{y.user}{isSample(y.id)&&<SampleBadge/>}</a></p>)}{!n&&<p className="muted">Be the first to take this project further.</p>}<div className="row">{allowed(x)&&<a className="primary" href={a.auth(link(x)+'/remake')}>Remake this build</a>}<a className="btn" href={link(x)+'/lineage'}>View full lineage</a></div></Dialog>}</>}

/**
 * One project in a feed, as a card: upvote column, cover image, then byline, title, description and actions.
 * The whole card opens the project page (the title link stretches over it); every link and button sits
 * above that link and never navigates by accident.
 */
export function Post({x,a,items,votes,replies,extra}:{x:Item,a:Actions,items:IndexItem[],votes:number,replies:number,extra?:ReactNode}){
const [reveal,R]=useState(false),path=link(x)+(x.draft?'/edit':'')
if(!reveal&&isHidden(a,x.user))return <div className="hidden-post">Post hidden · You muted or blocked this creator. <button onClick={()=>R(true)}>Show post</button></div>
return <article className="post">
<div className="vote-col">{!x.draft&&<Reaction a={a} id={x.id} count={votes}/>}</div>
<a className="thumb" href={path} tabIndex={-1} aria-hidden="true"><Thumbnail x={x}/></a>
<div className="post-main">
<div className="post-head"><Avatar user={x.user} size={24}/><p className="meta"><a className="post-author" href={'/profile/'+x.user}>{x.user}</a><span aria-hidden="true">·</span><time dateTime={new Date(x.date).toISOString()}>{ago(x.date)}</time><span aria-hidden="true">·</span><a className="post-community" href={'/'+x.community}>m/{x.community}</a>{x.draft&&<span className="draft-badge">Draft</span>}{isSample(x.id)&&<SampleBadge/>}</p><More a={a} user={x.user} id={x.id} href={path} edit={x.draft?path:path+'/edit'} x={x}/></div>
<h2 className="post-title"><a href={path}>{x.title}</a></h2>
{x.summary&&<p className="excerpt">{x.summary}</p>}
{extra&&<div className="post-extra">{extra}</div>}
{!x.draft&&<div className="post-actions"><a href={path+'?comments=1#discussion'} aria-label={replies+' comment'+(replies===1?'':'s')}><MessageSquare aria-hidden="true"/><span>{formatCount(replies)}</span></a><div className="actions-end"><Reaction kind="save" a={a} id={x.id} label/>{!x.topic&&<Remakes a={a} x={x} items={items} action/>}</div></div>}
</div></article>}

/** Feed presentation: compact list rows or an image grid. Stored per browser. */
type View='list'|'grid'
function storedView():View{try{const v=localStorage.feedView||(localStorage.density==='gallery'?'grid':'');return v==='grid'?'grid':'list'}catch{return 'list'}}

/** The element that scrolls the feed: the feed pane on desktop, the window on small screens. */
const scroller=(el:HTMLElement|null)=>el&&getComputedStyle(el).overflowY!=='visible'?el:null

/** How far the feed is scrolled past the top of its posts. "For you" loads late above them, so raw scroll positions drift. */
const scrolledPast=(feed:HTMLElement|null)=>{const top=(el?:Element|null)=>el?.getBoundingClientRect().top??0;return top(scroller(feed))-top(feed?.querySelector('.posts'))}

/** Remembers the feed position per URL and restores it after Back, or after a sign-in prompt sent the visitor away. */
function useFeedPosition(feed:React.RefObject<HTMLDivElement|null>){
  useEffect(()=>{
    const here=()=>location.pathname+location.search,key=()=>'feed:'+here(),el=scroller(feed.current)
    const nav=(performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined)?.type
    let returning=nav==='back_forward',saved:string|undefined
    try {
      returning ||= sessionStorage.restoreFeed===here()
      if (returning) sessionStorage.removeItem('restoreFeed')
      saved=sessionStorage[key()]
    } catch { /* Browsing still works with storage disabled. */ }
    const position=()=>scroller(feed.current)?.scrollTop??scrollY
    const restore=()=>(el||window).scrollBy(0,Number(saved)-scrolledPast(feed.current))
    let late:MutationObserver|undefined
    if(returning){if(saved&&feed.current){
      // Not every browser holds the posts still when "For you" appears. If nothing has moved by then, restore again.
      // The browser's own restore would count as a move, so it's off until the visitor leaves.
      history.scrollRestoration='manual'
      restore();const at=position()
      late=new MutationObserver(()=>{if(feed.current?.querySelector('.recommended')){late?.disconnect();if(position()===at)restore()}})
      late.observe(feed.current,{childList:true})
    }}
    else{const match=location.hash.match(/^#more-(\d+)$/);if(match){const post=feed.current?.querySelectorAll<HTMLElement>('.posts > *')[Number(match[1])];post?.scrollIntoView({block:'start'});post?.querySelector<HTMLElement>('.post-title a')?.focus({preventScroll:true})}}
    // At the top there is nothing to restore, and "For you" should stay in view.
    const store=()=>{history.scrollRestoration='auto';try{if(position()>0)sessionStorage[key()]=String(scrolledPast(feed.current));else sessionStorage.removeItem(key())}catch{}}
    window.addEventListener('pagehide',store);return()=>{late?.disconnect();window.removeEventListener('pagehide',store)}},[feed])}

export default function Board({d,a,reload}:{d:Data,a:Actions,reload:()=>Promise<unknown>}){
const [view,V]=useState<View>(storedView),[filters,F]=useState(false),[discover,X]=useState(false),[loading,L]=useState(false)
const feed=useRef<HTMLDivElement>(null),more=useRef<HTMLButtonElement>(null),busy=useRef(false),tried=useRef(0)
const board=d.board!,index=board.index,p=new URLSearchParams(location.search),page=location.pathname.slice(1),c=['software','hardware'].includes(page)?page:'',sort=Object.hasOwn(SORTS,p.get('sort')||'')?p.get('sort'):'Hot',q=p.get('q')||p.get('tag')
const chips=[...new Map(p)].filter(([k,v])=>v&&!HIDDEN_PARAMS.includes(k)),hasMore=board.total>d.items.length&&d.items.length<500
function href(key:string,val:string){let query=new URLSearchParams(p);query.delete('limit');if(val)query.set(key,val);else query.delete(key);if(key==='sort')query.delete('days');const s=query.toString();return location.pathname+(s?'?'+s:'')}
function choose(v:View){V(v);try{localStorage.feedView=v}catch{}}
useFeedPosition(feed)
// Load the next page in place: the URL keeps the new limit, so Back and reload return to the same depth.
async function loadMore(auto=false){if(busy.current||!hasMore||(auto&&tried.current>=d.items.length))return;tried.current=d.items.length;busy.current=true;L(true);const previous=location.href,u=new URL(previous);u.searchParams.set('limit',String(d.items.length+12));u.hash='';history.replaceState(history.state,'',u);try{if(!await reload())history.replaceState(history.state,'',previous)}finally{busy.current=false;L(false)}}
useEffect(()=>{const el=more.current;if(!el||!('IntersectionObserver' in window))return;const o=new IntersectionObserver(e=>{if(e[0]?.isIntersecting)void loadMore(true)},{rootMargin:'600px 0px'});o.observe(el);return()=>o.disconnect()})
const softwareLinks:[string,string][]=[['Open for adoption','Open for Adoption'],['Contributors needed','Looking for Contributors'],['Repositories','Repositories']]
return <div className="split board">
<section className="feed-column" aria-label="Projects">
<div className="toolbar">
<nav className="sorts" aria-label="Sort projects">{TOOLBAR_SORTS.map(k=><a key={k} href={href('sort',k==='Hot'?'':k)} aria-current={sort===k?'page':undefined}>{k}</a>)}</nav>
{sort==='Top'&&<label className="range"><span className="sr-only">Time range</span><select value={p.get('days')||''} onChange={e=>{location.href=href('days',e.target.value)}}>{PERIODS.map(([t,days])=><option key={t} value={days}>{t}</option>)}</select></label>}
<div className="view-controls">
<button className="icon discover-toggle" aria-label="Trending topics and questions" onClick={()=>X(true)}><Compass/></button>
<button className="icon" aria-label="Feed filters" onClick={()=>F(true)}><SlidersHorizontal/></button>
<button className="icon" aria-label="List view" aria-pressed={view==='list'} onClick={()=>choose('list')}><List/></button>
<button className="icon" aria-label="Grid view" aria-pressed={view==='grid'} onClick={()=>choose('grid')}><LayoutGrid/></button>
</div></div>
<div className="feed" ref={feed} tabIndex={0} aria-label="Project feed" aria-busy={loading}>
{!c&&!q&&page!=='explore'&&page!=='search'&&<h1 className="sr-only">Projects</h1>}
{c&&<div className="feed-head"><div><h1>m/{c}</h1><p className="muted">{c==='software'?'Abandoned code, revived and maintained.':'Discarded hardware, rebuilt for a new job.'}</p>
<p className="quick">{c==='software'?softwareLinks.map(([label,show])=><a key={show} href={href('show',show)}>{label}</a>):<><a href="/discover">What can I make?</a><a href={a.auth('/inventory')}>My materials</a><a href="/materials">All materials</a></>}</p></div>
<div className="row"><button className={a.has('join',c)?'btn':'primary'} onClick={()=>a.act('join',c)}>{a.has('join',c)?'Joined':'Join'}</button><button className="btn" onClick={()=>a.act('mute',c)}>{a.has('mute',c)?'Unmute':'Mute'}</button></div></div>}
{(q||page==='explore'||page==='search')&&<div className="feed-head"><div><h1>{q?'Results for “'+q+'”':'Explore projects'}</h1>{board.makers.length>0&&<div className="makers">{board.makers.map(u=><Author key={u} user={u}/>)}</div>}</div></div>}
{chips.length>0&&<div className="chips">{chips.map(([k,v])=><a key={k} href={href(k,'')} aria-label={'Remove filter '+k+' '+v}>{k}: {v} ×</a>)}<a href={location.pathname}>Reset</a></div>}
{!page&&!q&&d.me&&<Recommendations actions={a}/>}
<div className={'posts '+view}>{d.items.map(x=><Post x={x} key={x.id} a={a} items={index} {...board.metrics[x.id]}/>)}</div>
{!d.items.length&&<Empty><p>No projects match this view.</p><p><a href={location.pathname}>Clear filters</a> · <a href={a.auth('/workshop/create'+(c?'?community='+c:''))}>Ask the community</a></p></Empty>}
{hasMore&&<button ref={more} className="load" onClick={()=>void loadMore()} disabled={loading}>{loading?'Loading…':'Load more'}</button>}
{loading&&<div className={'posts '+view} aria-hidden="true">{[0,1,2].map(i=><div key={i} className="post skeleton-post"><span className="thumb"/><span><i/><i/><i/></span></div>)}</div>}
</div></section>
<aside className="discovery" aria-label="Discover"><Discovery board={board} a={a}/></aside>
{filters&&<Dialog title="Feed filters" close={()=>F(false)}><form onSubmit={e=>{e.preventDefault();const params=new URLSearchParams();for(let [k,v] of new FormData(e.currentTarget))if(v)params.set(k,String(v));if(params.get('sort')!=='Top')params.delete('days');location.search=params.toString()||'?'}}>{['tag','q','days'].map(k=><input type="hidden" key={k} name={k} value={p.get(k)||''}/>)}{[['sort',...Object.keys(SORTS)],['show','',...VIEW_OPTIONS],...(!c?[['community','','software','hardware']]:[])].map(([k,...options])=><label key={k}>{k}<select name={k} defaultValue={p.get(k)||options[0]}>{options.map(t=><option key={t} value={t}>{t||'All'}</option>)}</select></label>)}<div className="fields">{FILTER_FIELDS.map(k=><label key={k}>{k}<input name={k} defaultValue={p.get(k)||''}/></label>)}</div><div className="row"><button className="primary">Apply filters</button><a className="btn" href={location.pathname}>Reset</a></div></form></Dialog>}
{discover&&<Dialog title="Discover" close={()=>X(false)}><div className="discovery in-dialog"><Discovery board={board} a={a}/></div></Dialog>}
</div>}

/** Right sidebar on feed pages: Trending topics and Needs help. */
export function Discovery({board,a}:{board:BoardMeta,a:Actions}){return <><TrendingTopics trending={board.trending}/><NeedsHelp board={board} a={a}/></>}

function TrendingTopics({trending}:{trending:BoardMeta['trending']}){
  const [range,S]=useState(()=>{try{const r=localStorage.trendRange;return TREND_RANGES.some(([,d])=>d===r)?r:'7'}catch{return '7'}})
  const heading=useId()
  const list=trending?.[range]||[]
  return <section className="trending" aria-labelledby={heading}><h2 id={heading}>Trending topics</h2>
  <label className="range"><span className="sr-only">Trending period</span><select value={range} onChange={e=>{S(e.target.value);try{localStorage.trendRange=e.target.value}catch{}}}>{TREND_RANGES.map(([t,d])=><option key={t} value={d}>{t}</option>)}</select></label>
  {list.length?<ol className="topics">{list.map(([t,n],i)=><li key={t}><a href={'/search?tag='+encodeURIComponent(t)}><span className="rank">{i+1}</span><span className="topic">{t}</span><span className="uses">{n.toLocaleString()} {n===1?'post':'posts'}</span></a></li>)}</ol>:<p className="muted empty-side">No new projects in this period.</p>}
  <a className="see-all" href="/topics">Browse all topics<ArrowRight aria-hidden="true"/></a></section>}

function NeedsHelp({board,a}:{board:BoardMeta,a:Actions}){
  const heading=useId()
  const list=board.questions||[]
  return <section className="needs-help" aria-labelledby={heading}><h2 id={heading}>Needs help</h2>
  {list.length?<ul className="questions">{list.map(x=><li key={x.id}><Avatar user={x.user} size={36}/><div><p className="meta"><a href={'/profile/'+x.user}>{x.user}</a><span aria-hidden="true">·</span><time dateTime={new Date(x.date).toISOString()}>{ago(x.date)}</time>{isSample(x.id)&&<SampleBadge/>}</p>
  <a className="question" href={link(x)}>{x.title}</a>
  <p className="q-actions"><a href={link(x)+'?comments=1#discussion'}><MessageSquare aria-hidden="true"/>{formatCount(x.replies)} {x.replies===1?'reply':'replies'}</a>{!isClosed(x.id)&&<a className="q-reply" href={a.auth(link(x)+'?reply=1#discussion')} aria-label={'Reply to '+x.title}>Reply</a>}</p></div></li>)}</ul>
  :<p className="muted empty-side">No open questions right now.</p>}
  <a className="see-all" href="/?sort=Needs+help&show=Discussions">See all questions<ArrowRight aria-hidden="true"/></a></section>}
