import {type Data,type Item,type IndexItem,type BoardMeta,type Metrics,split,tagsFor,trendingTopics,openQuestions,trend,parents,coverage,link} from './model'

/* Feed configuration shared by the server ranking (boardData) and the feed UI (board.tsx). */

/** Context available to sort and view rules for one feed request. */
type FeedContext={metrics:Record<string,Metrics>,has:(kind:string,target:string)=>boolean,stock:string}

/** How much a post needs help: unanswered questions, adoption or contributor requests, open tasks. */
function needScore(x:Item,c:FeedContext){
  return Number(x.topic&&!c.metrics[x.id].replies)*3
    +Number(/help|adoption|contributor|maintainer|feedback|abandoned|question|repair|collaboration/i.test(x.status+x.license+x.category))*2
    +Number(!!x.tasks&&!x.topic)}

/** Feed sorts, in display order. The first four are toolbar tabs; the rest are only in the filter dialog. */
export const SORTS={
  'Hot':(x:Item,c:FeedContext)=>{const m=c.metrics[x.id];return trend(m.votes+m.replies*2+m.remakes*4,x.date)},
  'New':(x:Item)=>x.date,
  'Top':(x:Item,c:FeedContext)=>c.metrics[x.id].votes,
  'Needs help':needScore,
  'For You':(x:Item,c:FeedContext)=>25*Number(c.has('join',x.community))+coverage(c.stock,x).score+30*Number(c.has('follow',x.user)),
  'Most Remade':(x:Item,c:FeedContext)=>c.metrics[x.id].remakes,
} as const
export type Sort=keyof typeof SORTS
export const TOOLBAR_SORTS:Sort[]=['Hot','New','Top','Needs help']
// Own keys only: inherited names such as __proto__ or toString must never select a rule.
const isSort=(s:string|null):s is Sort=>!!s&&Object.hasOwn(SORTS,s)
const isView=(s:string|null):s is string=>!!s&&Object.hasOwn(VIEWS,s)

/** Content views (the `show` filter). Any other value matches a project status. */
export const VIEWS:Record<string,(x:Item,c:FeedContext)=>boolean>={
  'Following':(x,c)=>c.has('follow',x.user)||c.has('join',x.community),
  'Projects':x=>!x.topic,
  'Discussions':x=>x.topic,
  'Repositories':x=>!!x.repo||!!x.readme,
  'Devices':x=>!!x.devices||!!x.specs,
}
export const VIEW_OPTIONS=[...Object.keys(VIEWS),'Open for Adoption','Looking for Contributors','Revived']

/** Top-sort periods: label → days (empty means all time). */
export const PERIODS:[string,string][]=[['Today','1'],['This week','7'],['This month','30'],['This year','365'],['All time','']]

/** Free-text field filters available in the filter dialog. */
export const FILTER_FIELDS=['category','level','status','stack','materials','tools','cost','hours','hardware','requirements','license','kg','skills','activity','completion','specs'] as const satisfies readonly (keyof Item)[]

/** Query parameters that are not shown as removable filter chips. */
export const HIDDEN_PARAMS=['limit','days','sort']

const SEARCH_FIELDS=['title','summary','category','user','stack','repo','materials','specs','tools','notes','requirements','skills','status','license','hardware','use','tasks','readme'] as const satisfies readonly (keyof Item)[]

export function elapsed(date:number){let m=Math.floor((Date.now()-date)/60000);return m<1?'now':m<60?m+'m':m<1440?Math.floor(m/60)+'h':Math.floor(m/1440)+'d'}
/** Relative time for bylines: "4h ago", "just now". */
export function ago(date:number){const e=elapsed(date);return e==='now'?'just now':e+' ago'}

const compact=new Intl.NumberFormat('en',{notation:'compact'})
/** A count as it fits a narrow button: 999, 1.2K, 35K, 889K, 1.5M (at most four characters below a billion). */
export const formatCount=(n:number)=>compact.format(n)

export type Lookup={title:string,href:string,group:string,sample?:boolean}
export function lookup(d:Data,term:string){
  const q=term.toLowerCase(),matches=(v:string)=>v.toLowerCase().includes(q)
  const out:Lookup[]=[]
  for(let group of ['Projects','Makers','Tags','Discussions','Materials','Repositories']){
    let values:Lookup[]=[]
    if(group==='Makers')values=d.users.filter(matches).map(u=>({title:u,href:'/profile/'+u,group}))
    else if(group==='Tags'||group==='Materials')values=[...new Set(d.items.flatMap(x=>group==='Tags'?tagsFor(x):split(x.materials)))].filter(matches).map(t=>({title:t,href:(group==='Materials'?'/materials/':'/search?tag=')+encodeURIComponent(t),group}))
    else if(group==='Repositories')values=d.items.filter(x=>x.repo&&matches(x.repo)).map(x=>({title:x.repo,href:link(x),group}))
    else values=d.items.filter(x=>x.topic===(group==='Discussions')&&matches(x.title)).map(x=>({title:x.title,href:link(x),group}))
    out.push(...values.slice(0,q?3:2))}
  return out}

/** Server-side feed for a board URL: filtered, ranked and paginated posts plus sidebar data. */
export function boardData(d:Data,path:string):{items:Item[],events:Data['events'],board:BoardMeta}{
  const u=new URL(path,'https://remade.local'),p=u.searchParams,community=u.pathname.slice(1)
  const scope=['software','hardware'].includes(community)?community:p.get('community')
  const mine=d.events.filter(e=>e.user===d.me),has=(k:string,t:string)=>mine.some(e=>e.kind===k&&e.target===t)

  const metrics:Record<string,Metrics>={}
  for(let x of d.items)metrics[x.id]={votes:0,replies:0,remakes:0}
  for(let e of d.events){let m=metrics[e.target];if(!m)continue;if(e.kind==='vote')m.votes++;if(e.kind==='comment')m.replies++}
  for(let x of d.items)for(let k of parents(x))if(metrics[k])metrics[k].remakes++

  const ctx:FeedContext={metrics,has,stock:mine.filter(e=>e.kind==='inventory'||e.kind==='bio').map(e=>e.body).join(', ')}
  const sort:Sort=isSort(p.get('sort'))?p.get('sort') as Sort:'Hot',rank=SORTS[sort]
  const term=(p.get('q')||'').toLowerCase().trim(),tag=p.get('tag'),view=p.get('show'),days=sort==='Top'&&PERIODS.some(([,n])=>n===p.get('days'))?Number(p.get('days')):0

  const base=d.items.filter(x=>(!scope||x.community===scope||x.cross==='Yes')&&(['hardware','software'].includes(community)||!has('mute',x.community)))
  const counts=new Map<string,number>()
  for(let x of base.filter(x=>!x.topic))for(let t of tagsFor(x))counts.set(t,1+(counts.get(t)||0))
  // The /topics directory lists every topic; feed sidebars only need a few.
  const popular=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,community==='topics'?500:6)
  const published=base.filter(x=>!x.draft)
  const trending=trendingTopics(published,Date.now())
  const questions=openQuestions(published,metrics,d.events,u=>has('block',u)||has('quiet',u))

  const matchesView=(x:Item)=>!view||(isView(view)?VIEWS[view](x,ctx):view===x.status)
  const matchesFields=(x:Item)=>FILTER_FIELDS.every(k=>{const v=p.get(k);return !v||String(x[k]).toLowerCase().includes(v.toLowerCase())})
  const matchesTerm=(x:Item)=>!term||SEARCH_FIELDS.map(k=>x[k]).join(' ').toLowerCase().includes(term)
  const list=base.filter(x=>matchesTerm(x)&&(!tag||tagsFor(x).some(t=>t.toLowerCase()===tag.toLowerCase()))&&(!days||Date.now()-x.date<=days*86400000)&&matchesView(x)&&(sort!=='Needs help'||needScore(x,ctx)>0)&&matchesFields(x))
    .sort((a,b)=>rank(b,ctx)-rank(a,ctx)||b.date-a.date)
  const shown=list.slice(0,Math.min(500,Math.max(12,Math.floor(Number(p.get('limit'))||12))))

  const index:IndexItem[]=d.items.filter(x=>!x.topic).map(x=>({id:x.id,title:x.title,user:x.user,parent:x.parent,extra:x.extra,community:x.community,status:x.status,license:x.license,permission:x.permission,repo:x.repo,original:x.original,topic:false,photos:x.photos.slice(0,1).filter(ph=>!ph.startsWith('data:'))}))
  return {
    // Long-form fields are blanked: feed cards never show them, and the payload stays small.
    items:shown.map(x=>({...x,photos:x.photos.slice(0,1),vector:undefined,analysis:undefined,readme:'',history:'',steps:'',notes:'',tasks:'',reuse:''})),
    events:mine.filter(e=>!['message','inventory','application','report','comment'].includes(e.kind)).concat(d.events.filter(e=>e.kind==='notice'&&e.target===d.me&&e.user!==d.me)),
    board:{metrics:Object.fromEntries(shown.map(x=>[x.id,metrics[x.id]])),total:list.length,index,popular,makers:term?d.users.filter(x=>x.toLowerCase().includes(term)).slice(0,8):[],trending,questions}}}

