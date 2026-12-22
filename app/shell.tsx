import {useEffect,useState,type ReactNode} from 'react'
import {House,CodeXml,Cpu,Bookmark,Package,Mail,Bell,Plus,ChevronDown,Menu as MenuIcon,Ellipsis,User,FolderGit2,FileText,Users,Settings,Compass,MessagesSquare,Boxes,Leaf,LogOut,LogIn,Check,X} from 'lucide-react'
import {Avatar,Menu,SearchBox,Toaster} from './social'
import {currentTheme,setTheme,type ThemeChoice} from './theme'

/** Primary destinations, in the order of the reference design. `auth` marks pages that need an account. */
const NAV=[
  {href:'/',label:'Home',icon:House,match:['','explore','search']},
  {href:'/software',label:'m/software',icon:CodeXml,match:['software']},
  {href:'/hardware',label:'m/hardware',icon:Cpu,match:['hardware']},
  {href:'/collections',label:'Saved',icon:Bookmark,match:['collections'],auth:true},
  {href:'/inventory',label:'Inventory',icon:Package,match:['inventory'],auth:true},
  {href:'/messages',label:'Inbox',icon:Mail,match:['messages'],auth:true,badge:'messages'},
  {href:'/notifications',label:'Notifications',icon:Bell,match:['notifications'],auth:true,badge:'notices'},
] as const

/** Secondary destinations that do not fit the primary navigation; reachable from the account menu. */
const MORE=[['/explore','Explore projects',Compass],['/workshop','Workshop discussions',MessagesSquare],['/materials','Materials',Boxes],['/discover','What can I make?',Package],['/impact','Community impact',Leaf]] as const

export type ShellProps={me:string,account?:string,page:string,q:string,newPost:string,auth:(path:string)=>string,counts:{messages:number,notices:number},demo:boolean,signOut:()=>void,error?:ReactNode,full:boolean,children:ReactNode}

/**
 * The application frame: a fixed left navigation, a persistent search header and a content region.
 * On desktop the page itself never scrolls; `full` pages (feeds, project pages, inbox) manage their own
 * scrolling panes, other pages scroll inside the content region. Below 768px the navigation becomes a drawer
 * and the page scrolls normally.
 */
export default function Shell({me,account,page,q,newPost,auth,counts,demo,signOut,error,full,children}:ShellProps){
  const [drawer,D]=useState(false)
  // Drawer (mobile): focus moves into it, Escape closes it, and focus returns to the menu button.
  useEffect(() => {
    if (!drawer) return;
    const sidebar = document.getElementById("sidebar")!;
    const wide = matchMedia("(min-width: 768px)");
    const close = () => D(false);
    sidebar.querySelector<HTMLElement>(".drawer-close")?.focus();
    const key = (e: KeyboardEvent) => {
      if (document.querySelector(".dropdown")) return;
      if (e.key === "Escape") close();
      if (e.key !== "Tab") return;
      const links = [...sidebar.querySelectorAll<HTMLElement>("a,button")];
      const first = links[0], last = links[links.length - 1];
      if (document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    wide.addEventListener("change", close);
    document.addEventListener("keydown", key);
    return () => {
      wide.removeEventListener("change", close);
      document.removeEventListener("keydown", key);
      document.querySelector<HTMLElement>(".drawer-open")?.focus();
    };
  }, [drawer]);
  return <div className="app" data-drawer={drawer||undefined}>
    <a className="skip" inert={drawer} href="#main">Skip to content</a>
    <aside className="sidebar" id="sidebar" aria-label="Main navigation">
      <div className="sidebar-head"><a className="wordmark" href="/">remade</a><button className="drawer-close" aria-label="Close navigation" onClick={()=>D(false)}><X/></button></div>
      <nav aria-label="Primary"><ul>{NAV.map(n=>{const Icon=n.icon,current=(n.match as readonly string[]).includes(page),badge='badge' in n?counts[n.badge]:0
        return <li key={n.href}><a href={'auth' in n?auth(n.href):n.href} aria-current={current?'page':undefined} title={n.label}><Icon aria-hidden="true"/><span className="label">{n.label}</span>{badge>0&&<span className="count" aria-label={badge+' unread'}>{badge>99?'99+':badge}</span>}</a></li>})}</ul></nav>
      <a className="newpost" href={auth(newPost)} title="New post"><Plus aria-hidden="true"/><span className="label">New post</span></a>
      <div className="account">{me?<AccountMenu me={me} demo={demo} signOut={signOut}/>:<SignedOut demo={demo}/>}</div>
    </aside>
    <div className="scrim" aria-hidden="true" onClick={()=>D(false)}/>
    <div className="workspace" inert={drawer}>
      <header className="topbar">
        <button className="drawer-open" aria-label="Open navigation" aria-controls="sidebar" aria-expanded={drawer} onClick={()=>D(true)}><MenuIcon/></button>
        <a className="wordmark compact" href="/">remade</a>
        <SearchBox initial={q} me={account ?? me}/>
        <a className="newpost-icon" href={auth(newPost)} aria-label="New post"><Plus/></a>
      </header>
      {error}
      <main id="main" className={full?'content full':'content'} tabIndex={full ? -1 : 0}>{children}</main>
    </div>
    <Toaster/>
  </div>}

function ThemeItems(){
  const [theme,T]=useState<ThemeChoice>(currentTheme)
  return <div role="group" aria-label="Theme" className="menu-group"><span className="menu-heading">Theme</span>{([['dark','Dark'],['light','Light'],['system','Match system']] as const).map(([v,label])=><button key={v} role="menuitemradio" aria-checked={theme===v} type="button" onClick={()=>{setTheme(v);T(v)}}>{theme===v?<Check/>:<span className="icon-space"/>}{label}</button>)}</div>}

function MoreLinks(){return <div role="group" aria-label="More" className="menu-group"><span className="menu-heading">More</span>{MORE.map(([href,label,Icon])=><a key={href} role="menuitem" href={href}><Icon/>{label}</a>)}</div>}

/** Account menu anchored to the bottom of the sidebar. */
function AccountMenu({me,demo,signOut}:{me:string,demo:boolean,signOut:()=>void}){
  const profile='/profile/'+encodeURIComponent(me)
  return <Menu label={'Account menu for '+me} className="account-button" placement="above" align="start" button={<><Avatar user={me} size={36}/><span className="label name">{me}</span><ChevronDown className="label chevron" aria-hidden="true"/></>}>{()=><>
    <a role="menuitem" href={profile}><User/>View profile</a>
    <a role="menuitem" href={profile+'?tab=Overview'}><FolderGit2/>My projects</a>
    <a role="menuitem" href={profile+'?tab=Drafts'}><FileText/>Drafts</a>
    <a role="menuitem" href="/?show=Following"><Users/>Following</a>
    <a role="menuitem" href="/settings"><Settings/>Account settings</a>
    <hr/><ThemeItems/><hr/><MoreLinks/><hr/>
    <button role="menuitem" type="button" onClick={signOut}><LogOut/>Sign out</button>
    {demo&&<p className="menu-note">Demo with fictional data</p>}
  </>}</Menu>}

/** Signed-out visitors get sign-in and registration instead of the account menu. */
function SignedOut({demo}:{demo:boolean}){
  const here=typeof location==='undefined'?'/':location.pathname+location.search,next=here.startsWith('/login')||here.startsWith('/signup')?'':'?next='+encodeURIComponent(here)
  return <div className="signed-out"><a className="primary" href={'/login'+next} title="Sign in"><LogIn aria-hidden="true"/><span className="label">Sign in</span></a><a className="btn label" href={'/signup'+next}>Create account</a>
  <Menu label="More options" className="more" placement="above" align="start" button={<Ellipsis aria-hidden="true"/>}>{()=><><ThemeItems/><hr/><MoreLinks/>{demo&&<p className="menu-note">Demo with fictional data</p>}</>}</Menu></div>}
