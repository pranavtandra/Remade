import {Recommendations} from "./recommendations"
import {useEffect,useState,type ReactNode} from 'react'
import dynamic from 'next/dynamic'
import {ArrowLeft,Combine,GitFork,MessageSquare,Share2,Send,Mail} from 'lucide-react'
import {Thumbnail} from './art'
import {Author,MessageLink,More,Reaction,SampleBadge,isClosed,refuse,share as shareLink,type Actions} from './social'
import {Labels,Remakes} from './board'
import {elapsed,formatCount} from './board-data'
import {Badge,BeforeAfter,Preview,Adoption} from './community'
import {type Data,type Item,allowed,software,split,lines,link,isSample,sampleNote,lineage,tally,countOf} from './model'
const Discussion=dynamic(()=>import('./discussion'),{ssr:false,loading:()=><div className="skeleton line"/>})
const Tree=dynamic(()=>import('./tree'),{ssr:false,loading:()=><div className="skeleton graph"/>})

/** Collapsible technical section; renders nothing when it has no content. */
function Section({title,open,children,id}:{title:string,open?:boolean,children:ReactNode,id?:string}){
  return <details className="section" open={open} id={id}><summary>{title}</summary><div>{children}</div></details>}
const Fact=({k,v}:{k:string,v?:string})=>v?<><dt>{k}</dt><dd>{v}</dd></>:null

/** Key facts for a project, shared by the detail sidebar and the compare page. */
export function Facts({x}:{x:Item}){
  return <dl className="facts">{software(x)?<><Fact k="Status" v={x.status}/><Fact k="License" v={x.license}/><Fact k="Stack" v={x.stack}/><Fact k="Requirements" v={x.requirements}/><Fact k="Completion" v={x.completion&&x.completion+'% · creator estimate'}/><Fact k="Difficulty" v={x.level}/></>
  :<><Fact k="Status" v={x.status}/><Fact k="Reuse" v={x.license}/><Fact k="Materials" v={x.materials}/><Fact k="From" v={x.original&&x.use?x.original+' → '+x.use:x.original}/><Fact k="Difficulty" v={x.level}/><Fact k="Time" v={x.hours&&x.hours+' h'}/><Fact k="Extra cost" v={x.cost&&'$'+x.cost}/><Fact k="Recovered" v={x.kg?x.kg+' kg · '+x.basis:'Weight not reported'}/></>}</dl>}

export function Matches({x,a}:{x:Item,a:Actions}){
  return <Recommendations project={x} actions={a}/>
}

export default function Project({b,d,a,request,mode}:{b:Item,d:Data,a:Actions,request:(p?:object)=>Promise<Data|undefined>,mode:string}){
  const {items,events,me}=d,builds=items.filter(x=>!x.topic),id=b.id,sw=software(b),url=link(b),sample=isClosed(id),off=sample?refuse(sampleNote.post):{}
  const ev=tally(events),count=(kind:string,target:string)=>countOf(d,kind,target)
  const [photo,P]=useState(0),[showTree,L]=useState(mode==='lineage')
  useEffect(() => {
    const target = location.hash ? ['#lineage', '#matches', '#adoption'].find(k => k === location.hash)?.slice(1) : mode === 'lineage' && 'lineage'
    const el = target && document.getElementById(target)
    if (!el) return
    // The tree, replies and pictures arrive after this runs, so hold the place until they have, or until the reader moves.
    const go = () => el.scrollIntoView(), grown = new ResizeObserver(go), stop = () => grown.disconnect()
    const moves = ['wheel', 'touchstart', 'pointerdown', 'keydown'], timer = setTimeout(stop, 3000)
    go()
    for (const part of document.querySelectorAll('.project .pane-inner, .project .side-rail')) grown.observe(part)
    for (const k of moves) addEventListener(k, stop, { once: true, passive: true })
    return () => { stop(); clearTimeout(timer); for (const k of moves) removeEventListener(k, stop) }
  }, [mode])
  const {sources,remakes}=lineage(b,builds)
  const inspired=b.credit?items.find(t=>t.id===b.credit):undefined
  const history=ev.by('history',id)
  const people=[...new Set([b.user,b.maintainer,...ev.by('interest',id).map(e=>e.user)])].filter(Boolean)
  const tasks=[...new Set(lines(b.tasks))],steps=lines(b.steps)
  return <div className="split project"><div className="pane" tabIndex={-1}><div className="pane-inner">
  <article className="detail">
  <a className="back" href={'/'+b.community} onClick={e=>{
    // Coming from a Remade page: go back in history so the feed restores its exact position.
    try{const from=new URL(document.referrer);if(from.origin===location.origin&&/^\/(software|hardware|explore|search|collections|profile\/[^/]+)?$/.test(from.pathname)&&window.history.length>1){e.preventDefault();window.history.back()}}catch{}}}><ArrowLeft/>Back</a>
  <div className="credit"><Badge x={b}/><Author user={b.user}/><time dateTime={new Date(b.date).toISOString()}>· {elapsed(b.date)}</time>{isSample(id)&&<SampleBadge/>}{b.user!==me&&<Reaction a={a} id={b.user} kind="follow"/>}<More a={a} id={id} user={b.user} href={url} edit={b.user===me||b.maintainer===me?url+'/edit':undefined} x={b}/></div>
  <h1>{b.title}</h1>
  <div className="meta"><span className="status">{b.status}</span>{b.license&&<span>{b.license}</span>}{b.category&&<span>{b.category}</span>}{b.cross==='Yes'&&<span>Shared in both communities</span>}</div>
  {sources.length>0&&<div className="origin"><GitFork/><div><p>{b.extra?'Combined from ':(b.relationship||'Remade from')+' '}{sources.map((s,i)=><span key={s.id}>{i>0&&' and '}<a href={link(s)}>{s.title}</a>{isSample(s.id)&&<SampleBadge/>} by <a href={'/profile/'+s.user}>@{s.user}</a></span>)}</p>{b.change&&<p className="change">{b.change}</p>}</div></div>}
  {inspired&&<p className="note">Inspired by the discussion <a href={link(inspired)}>{inspired.title}</a>{isSample(inspired.id)&&<SampleBadge/>}</p>}
  {!b.topic&&<div className="gallery-view">{b.photos.length?<img src={b.photos[photo]||b.photos[0]} alt={b.title+' photo '+(photo+1)}/>:<Preview x={b}/>}
  {b.photos.length>1&&<div className="thumbs">{b.photos.map((p,i)=><button key={i} aria-pressed={i===photo} aria-label={'Show photo '+(i+1)} onClick={()=>P(i)}><img src={p} alt=""/></button>)}</div>}{!sw&&b.photos.length>1&&<BeforeAfter photos={b.photos}/>}</div>}
  <div className="body"><p>{b.summary}</p>{b.topic&&b.photos.map((p,i)=><img key={i} src={p} alt={'Attachment '+(i+1)}/>)}</div>
  <Labels x={b}/>
  {b.topic&&b.status==='Poll'&&<div className="poll">{tasks.map(t=>{let votes=ev.by('poll',id).filter(e=>e.body===t),n=votes.length;return <button className="btn" key={t} aria-pressed={votes.some(e=>e.user===me)} onClick={()=>a.act('poll',id,t)} {...off}>{t}<small>{n}</small></button>})}</div>}
  <div className="interact actions">
  <Reaction a={a} id={id} count={count('vote',id)}/>
  <a aria-label={count('comment',id)+' comments'} href="#discussion" onClick={()=>requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('.replybox textarea')?.focus())}><MessageSquare/>{formatCount(count('comment',id))} <span>{count('comment',id)===1?'Reply':'Replies'}</span></a>
  {!b.topic&&<Remakes a={a} items={builds} x={b}/>}
  {!b.topic&&allowed(b)&&<a aria-label="Combine" href={'/combine?parents='+id}><Combine/><span>Combine</span></a>}
  <button aria-label="Share" onClick={()=>void shareLink(b.title,url)}><Share2/><span>Share</span></button>
  <MessageLink a={a} user={b.user} about={id} label="Message" sample={sample}><Send/><span>Message</span></MessageLink>
  <Reaction kind="save" a={a} id={id}/>
  </div>
  <div className="next">{b.topic?<a className="btn" href={a.auth('/create/'+b.community+'?credit='+id)}>Build from this discussion</a>:allowed(b)?<a className="primary" href={a.auth(url+'/remake')}><GitFork/>Remake this build</a>:<span className="note">The creator asked for no remakes.</span>}
  </div>
  {sw&&!b.topic&&<div id="adoption"><Adoption x={b} d={d} send={request} auth={a.auth}/></div>}
  {b.analysis&&<Section title="AI analysis · unverified">{Object.entries(b.analysis).map(([k,v])=><p key={k}><b>{k}</b> · {v}</p>)}</Section>}
  {!b.topic&&(sw?<>
    <Section title={b.repo?'GitHub repository':'Source'}>{b.repo?<><a className="btn" href={b.repo} rel="noreferrer">Open repository ↗</a><p className="note">Shared for reference. Posting on Remade does not establish repository ownership.</p></>:<p>Manually documented project · No linked GitHub repository</p>}{b.demoUrl&&<a href={b.demoUrl} rel="noreferrer">Live demo ↗</a>}</Section>
    {b.readme&&<Section title="README"><pre>{b.readme}</pre><a download="README.md" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(b.readme)}>Download README</a></Section>}
    <Section title="Technology stack"><Facts x={b}/>{(b.specs||b.hardware)&&<p>{b.specs} {b.hardware}</p>}{b.activity&&<p className="note">{b.activity}</p>}</Section>
    {b.steps&&<Section title="Installation"><pre>{b.steps}</pre></Section>}
    {(b.history||history.length>0)&&<Section title="Where I left off" open><p>{b.history}</p>{history.map(e=><p key={e.id} className="note">{new Date(e.date).toLocaleDateString()} · {e.body}</p>)}</Section>}
    {tasks.length>0&&<Section title={'Outstanding tasks · '+tasks.length} open>{b.skills&&<p className="note">{b.skills}{b.level?' · '+b.level:''}</p>}<ul className="tasks">{tasks.map(t=>{let who=ev.by('interest',id).filter(e=>e.body===t);return <li key={t}><span>{t}</span>{who.map(e=><Author key={e.id} user={e.user}/>)}<button className="btn" aria-pressed={who.some(e=>e.user===me)} onClick={()=>a.act('interest',id,t)} {...off}>{who.some(e=>e.user===me)?'Withdraw interest':"I'm interested"}</button></li>})}</ul></Section>}
    {b.reuse&&<Section title="Reuse opportunity"><p>{b.reuse}</p></Section>}
    {b.notes&&<Section title="Challenges and next steps"><p>{b.notes}</p></Section>}
    <Section title={'Contributors · '+people.length}>{people.map(u=><p key={u} className="row"><Author user={u}/><span className="note">{u===b.user?'Creator':u===b.maintainer?'Maintainer':'Interested in a task'}</span></p>)}</Section>
  </>:<>
    <Section title="Original device or material" open><dl className="facts"><Fact k="Source" v={b.source}/><Fact k="Original purpose" v={b.original}/><Fact k="New purpose" v={b.use}/><Fact k="Device" v={b.hardware}/><Fact k="Specs" v={b.specs}/><Fact k="Why it was discarded" v={b.disposal}/><Fact k="Devices repurposed" v={b.devices}/></dl></Section>
    <Section title="Materials and components"><div className="labels">{split(b.materials).map(m=><a key={m} href={'/materials/'+encodeURIComponent(m)}>{m}</a>)}</div>{b.purchased&&<p>Purchased · {b.purchased}</p>}{b.requirements&&<p>Software and firmware · {b.requirements}</p>}</Section>
    {(steps.length>0||b.tools)&&<Section title={'Instructions'+(steps.length?' · '+steps.length+' steps':'')}>{b.tools&&<p>Tools · {b.tools}</p>}<ol className="steps">{steps.map((s,i)=><li key={i}><label><input type="checkbox" disabled={sample} checked={a.has('done',id+i)} onChange={()=>a.act('done',id+i)}/> {s}</label></li>)}</ol></Section>}
    <Section title="Cost, time and difficulty"><Facts x={b}/></Section>
    {b.notes&&<Section title="Challenges"><p>{b.notes}</p></Section>}
    <Section title="Reported reuse"><p>{b.kg?b.kg+' kg recovered · '+b.basis:'Weight not reported.'} {b.status==='Completed'?'Counted in community impact.':'Counted once the build is completed.'}</p><a href="/impact">Community impact →</a></Section>
  </>)}
  {!b.topic&&<details className="section" id="lineage" open={showTree} onToggle={e=>L(e.currentTarget.open)}><summary>Project lineage · {sources.length} source{sources.length===1?'':'s'} · {remakes.length} remake{remakes.length===1?'':'s'}</summary>{showTree&&<Tree items={builds} b={b}/>}</details>}
  </article>
  <section id="discussion" className="discussion"><Discussion x={b} a={a} d={d} refresh={()=>request()}/></section>
  </div></div>
  <aside className="discovery side-rail" aria-label="About this project">
  <section className="side"><h2>Creator</h2><div className="creator"><Author user={b.user}/></div>{b.maintainer&&b.maintainer!==b.user&&<p className="muted">Maintained by <a href={'/profile/'+b.maintainer}>@{b.maintainer}</a></p>}<MessageLink a={a} user={b.user} about={id} className="btn" sample={sample}><Mail/>Message @{b.user}</MessageLink>{sample&&<p className="note">A fictional maker, so messages are off. The project is yours to remake.</p>}</section>
  {!b.topic&&<section className="side"><h2>Remake relationships</h2>
    {sources.map(s=><a key={s.id} className="mini" href={link(s)}><Thumbnail x={s}/><span><small>Original{isSample(s.id)&&<SampleBadge/>}</small>{s.title}<small>@{s.user}</small></span></a>)}
    {remakes.slice(0,4).map(s=><a key={s.id} className="mini" href={link(s)}><Thumbnail x={s}/><span><small>Remake{isSample(s.id)&&<SampleBadge/>}</small>{s.title}<small>@{s.user}</small></span></a>)}
    {!sources.length&&!remakes.length&&<p className="note">Be the first to take this project further.</p>}
    <div className="row"><a className="btn" href="#lineage" onClick={()=>L(true)}>View full lineage</a>{remakes.length>4&&<a href={url+'/lineage'}>All {remakes.length} remakes</a>}</div></section>}
  {!b.topic&&<section className="side"><h2>Project details</h2><Facts x={b}/></section>}
  {!b.topic&&<Matches x={b} a={a}/>}
  </aside></div>}
