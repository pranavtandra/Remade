# Remade control inventory

Each row identifies an app-owned JSX control site. A site mapped over records, options or fields is counted once. Conditional branches have separate rows. The last column shows a source excerpt, including expressions for dynamic labels. For runtime-only React Flow controls, keyboard shortcuts, grouped options and tested scope see [QA_REPORT.md](QA_REPORT.md).

| # | Source | Component or helper | Element | Label or expression |
|---|---|---|---|---|
| 1 | [auth.tsx:58](app/auth.tsx#L58) | Password | input | `<input required type={show ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(e` |
| 2 | [auth.tsx:59](app/auth.tsx#L59) | Password | button | `{show ? "Hide password" : "Show password"}` |
| 3 | [auth.tsx:88](app/auth.tsx#L88) | OAuth | button | `Continue with Google` |
| 4 | [auth.tsx:94](app/auth.tsx#L94) | OAuth | button | `Continue with GitHub` |
| 5 | [auth.tsx:131](app/auth.tsx#L131) | SignIn | input | `<input required type="email" autoComplete="email" value={email} onChange={(e) => M(e.target.value)} />` |
| 6 | [auth.tsx:135](app/auth.tsx#L135) | SignIn | a | `Forgot password?` |
| 7 | [auth.tsx:138](app/auth.tsx#L138) | SignIn | button | `{busy ? "Signing in…" : "Sign in"}` |
| 8 | [auth.tsx:141](app/auth.tsx#L141) | SignIn | a | `Create an account` |
| 9 | [auth.tsx:188](app/auth.tsx#L188) | SignUp | a | `try again` |
| 10 | [auth.tsx:189](app/auth.tsx#L189) | SignUp | a | `Back to sign in` |
| 11 | [auth.tsx:198](app/auth.tsx#L198) | SignUp | input | `<input required autoComplete="name" maxLength={80} value={form.name} onChange={(e) => set("name")(e.targ` |
| 12 | [auth.tsx:202](app/auth.tsx#L202) | SignUp | input | `<input required autoComplete="username" maxLength={25} value={form.username} onChange={(e) => set("usern` |
| 13 | [auth.tsx:209](app/auth.tsx#L209) | SignUp | input | `<input required type="email" autoComplete="email" value={form.email} onChange={(e) => set("email")(e.tar` |
| 14 | [auth.tsx:216](app/auth.tsx#L216) | SignUp | button | `{busy ? "Creating account…" : "Create account"}` |
| 15 | [auth.tsx:219](app/auth.tsx#L219) | SignUp | a | `Sign in` |
| 16 | [auth.tsx:246](app/auth.tsx#L246) | ForgotPassword | input | `<input required type="email" autoComplete="email" value={email} onChange={(e) => M(e.target.value)} />` |
| 17 | [auth.tsx:249](app/auth.tsx#L249) | ForgotPassword | button | `{busy ? "Sending…" : "Send reset link"}` |
| 18 | [auth.tsx:252](app/auth.tsx#L252) | ForgotPassword | a | `Back to sign in` |
| 19 | [auth.tsx:262](app/auth.tsx#L262) | ResetPassword | a | `Request a new link` |
| 20 | [auth.tsx:281](app/auth.tsx#L281) | ResetPassword | button | `{busy ? "Saving…" : "Update password"}` |
| 21 | [auth.tsx:369](app/auth.tsx#L369) | ProfileForm | input | `<input required maxLength={25} value={p.username} onChange={(e) => set({ ...p, username: e.target.value ` |
| 22 | [auth.tsx:373](app/auth.tsx#L373) | ProfileForm | input | `<input maxLength={80} value={p.displayName} onChange={(e) => set({ ...p, displayName: e.target.value })}` |
| 23 | [auth.tsx:379](app/auth.tsx#L379) | ProfileForm | input | `<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading &#12` |
| 24 | [auth.tsx:398](app/auth.tsx#L398) | ProfileForm | button | `Remove` |
| 25 | [auth.tsx:402](app/auth.tsx#L402) | ProfileForm | textarea | `"What do you build, repair or maintain?"` |
| 26 | [auth.tsx:407](app/auth.tsx#L407) | ProfileForm | input | `<input type="checkbox" checked={p.communities.includes(c)} onChange={() => toggle("communities", c)} />` |
| 27 | [auth.tsx:413](app/auth.tsx#L413) | ProfileForm | button | `{i}` |
| 28 | [auth.tsx:417](app/auth.tsx#L417) | ProfileForm | input | `<input value={custom} onChange={(e) => C(e.target.value)} />` |
| 29 | [auth.tsx:422](app/auth.tsx#L422) | ProfileForm | input | `"https://"` |
| 30 | [auth.tsx:423](app/auth.tsx#L423) | ProfileForm | input | `<input maxLength={80} value={p.location} onChange={(e) => set({ ...p, location: e.target.value })} />` |
| 31 | [auth.tsx:430](app/auth.tsx#L430) | ProfileForm | input | `<input maxLength={39} value={p.github} onChange={(e) => set({ ...p, github: e.target.value })} />` |
| 32 | [auth.tsx:433](app/auth.tsx#L433) | ProfileForm | button | `Connect GitHub sign-in` |
| 33 | [auth.tsx:442](app/auth.tsx#L442) | ProfileForm | button | `{busy ? "Saving…" : onboarding ? "Finish" : "Save profile"}` |
| 34 | [auth.tsx:443](app/auth.tsx#L443) | ProfileForm | button | `Skip for now` |
| 35 | [auth.tsx:475](app/auth.tsx#L475) | AccountSettings | input | `<input type="email" required value={email} onChange={(e) => M(e.target.value)} />` |
| 36 | [auth.tsx:476](app/auth.tsx#L476) | AccountSettings | button | `Change email` |
| 37 | [auth.tsx:480](app/auth.tsx#L480) | AccountSettings | button | `Change password` |
| 38 | [auth.tsx:483](app/auth.tsx#L483) | AccountSettings | button | `Sign out on all devices` |
| 39 | [board.tsx:8](app/board.tsx#L8) | Labels | a | `{t}` |
| 40 | [board.tsx:16](app/board.tsx#L16) | Remakes | button | `{action?'Remake · '+n+' remake'+(n===1?'':'s'):n+' remakes'}` |
| 41 | [board.tsx:17](app/board.tsx#L17) | Remakes | a | `by @ {y.user}` |
| 42 | [board.tsx:17](app/board.tsx#L17) | Remakes | a | `Remake this build` |
| 43 | [board.tsx:17](app/board.tsx#L17) | Remakes | a | `View full lineage` |
| 44 | [board.tsx:26](app/board.tsx#L26) | Post | button | `Show post` |
| 45 | [board.tsx:29](app/board.tsx#L29) | Post | a | `<a className="thumb" href={path} tabIndex={-1} aria-hidden="true">` |
| 46 | [board.tsx:31](app/board.tsx#L31) | Post | a | `{x.user}` |
| 47 | [board.tsx:31](app/board.tsx#L31) | Post | a | `m/ {x.community}` |
| 48 | [board.tsx:32](app/board.tsx#L32) | Post | a | `{x.title}` |
| 49 | [board.tsx:35](app/board.tsx#L35) | Post | a | `{replies+' comment'+(replies===1?'':'s')}` |
| 50 | [board.tsx:76](app/board.tsx#L76) | Board | a | `{k}` |
| 51 | [board.tsx:77](app/board.tsx#L77) | Board | select | `{PERIODS.map(([t,days])=><option key={t} value={days}>{t}</option>)}` |
| 52 | [board.tsx:79](app/board.tsx#L79) | Board | button | `"Trending topics and questions"` |
| 53 | [board.tsx:80](app/board.tsx#L80) | Board | button | `"Feed filters"` |
| 54 | [board.tsx:81](app/board.tsx#L81) | Board | button | `"List view"` |
| 55 | [board.tsx:82](app/board.tsx#L82) | Board | button | `"Grid view"` |
| 56 | [board.tsx:86](app/board.tsx#L86) | Board | a | `{label}` |
| 57 | [board.tsx:86](app/board.tsx#L86) | Board | a | `What can I make?` |
| 58 | [board.tsx:86](app/board.tsx#L86) | Board | a | `My materials` |
| 59 | [board.tsx:86](app/board.tsx#L86) | Board | a | `All materials` |
| 60 | [board.tsx:87](app/board.tsx#L87) | Board | button | `{a.has('join',c)?'Joined':'Join'}` |
| 61 | [board.tsx:87](app/board.tsx#L87) | Board | button | `{a.has('mute',c)?'Unmute':'Mute'}` |
| 62 | [board.tsx:89](app/board.tsx#L89) | Board | a | `{'Remove filter '+k+' '+v}` |
| 63 | [board.tsx:89](app/board.tsx#L89) | Board | a | `Reset` |
| 64 | [board.tsx:91](app/board.tsx#L91) | Board | a | `Clear filters` |
| 65 | [board.tsx:91](app/board.tsx#L91) | Board | a | `Ask the community` |
| 66 | [board.tsx:92](app/board.tsx#L92) | Board | button | `{loading?'Loading…':'Load more'}` |
| 67 | [board.tsx:96](app/board.tsx#L96) | Board | input | `{k}` |
| 68 | [board.tsx:96](app/board.tsx#L96) | Board | select | `{k}` |
| 69 | [board.tsx:96](app/board.tsx#L96) | Board | input | `{k}` |
| 70 | [board.tsx:96](app/board.tsx#L96) | Board | button | `Apply filters` |
| 71 | [board.tsx:96](app/board.tsx#L96) | Board | a | `Reset` |
| 72 | [board.tsx:108](app/board.tsx#L108) | TrendingTopics | select | `{TREND_RANGES.map(([t,d])=><option key={t} value={d}>{t}</option>)}` |
| 73 | [board.tsx:109](app/board.tsx#L109) | TrendingTopics | a | `<a href={'/search?tag='+encodeURIComponent(t)}>` |
| 74 | [board.tsx:110](app/board.tsx#L110) | TrendingTopics | a | `Browse all topics` |
| 75 | [board.tsx:116](app/board.tsx#L116) | NeedsHelp | a | `{x.user}` |
| 76 | [board.tsx:117](app/board.tsx#L117) | NeedsHelp | a | `{x.title}` |
| 77 | [board.tsx:118](app/board.tsx#L118) | NeedsHelp | a | `{formatCount(x.replies)}   {x.replies===1?'reply':'replies'}` |
| 78 | [board.tsx:118](app/board.tsx#L118) | NeedsHelp | a | `{'Reply to '+x.title}` |
| 79 | [board.tsx:120](app/board.tsx#L120) | NeedsHelp | a | `See all questions` |
| 80 | [community.tsx:15](app/community.tsx#L15) | Badge | a | `{software(x) ? <Code2 /> : <Cpu />} m/ {x.community}` |
| 81 | [community.tsx:62](app/community.tsx#L62) | CombinePage | select | `"Add another project"` |
| 82 | [community.tsx:82](app/community.tsx#L82) | CombinePage | a | `{x.title}  ↗` |
| 83 | [community.tsx:89](app/community.tsx#L89) | CombinePage | a | `Message @ {x.user}` |
| 84 | [community.tsx:92](app/community.tsx#L92) | CombinePage | button | `Remove` |
| 85 | [community.tsx:105](app/community.tsx#L105) | CombinePage | select | `<select value={community} onChange={(e) => C(e.target.value)}>` |
| 86 | [community.tsx:111](app/community.tsx#L111) | CombinePage | a | `Create combined draft →` |
| 87 | [community.tsx:144](app/community.tsx#L144) | Adoption | a | `@ {x.maintainer}` |
| 88 | [community.tsx:147](app/community.tsx#L147) | Adoption | button | `Confirm development resumed` |
| 89 | [community.tsx:163](app/community.tsx#L163) | Adoption | a | `Message or ask for more information` |
| 90 | [community.tsx:167](app/community.tsx#L167) | Adoption | button | `{body}` |
| 91 | [community.tsx:185](app/community.tsx#L185) | Adoption | button | `Request Adoption` |
| 92 | [community.tsx:220](app/community.tsx#L220) | Adoption | input | `{k}` |
| 93 | [community.tsx:223](app/community.tsx#L223) | Adoption | button | `Submit request` |
| 94 | [community.tsx:288](app/community.tsx#L288) | BeforeAfter | summary | `Compare before and after` |
| 95 | [community.tsx:311](app/community.tsx#L311) | BeforeAfter | input | `<input type="range" value={position} onChange={(e) => P(+e.target.value)} />` |
| 96 | [discussion.tsx:9](app/discussion.tsx#L9) | Rich | button | `Copy code` |
| 97 | [discussion.tsx:38](app/discussion.tsx#L38) | branch | button | `Hidden reply · Show` |
| 98 | [discussion.tsx:39](app/discussion.tsx#L39) | branch | a | `{elapsed(e.date)}` |
| 99 | [discussion.tsx:41](app/discussion.tsx#L41) | branch | textarea | `"Edit reply"` |
| 100 | [discussion.tsx:41](app/discussion.tsx#L41) | branch | button | `Save` |
| 101 | [discussion.tsx:41](app/discussion.tsx#L41) | branch | button | `Cancel` |
| 102 | [discussion.tsx:42](app/discussion.tsx#L42) | branch | button | `Edit` |
| 103 | [discussion.tsx:42](app/discussion.tsx#L42) | branch | button | `Delete` |
| 104 | [discussion.tsx:42](app/discussion.tsx#L42) | branch | button | `Reply` |
| 105 | [discussion.tsx:42](app/discussion.tsx#L42) | branch | a | `Message` |
| 106 | [discussion.tsx:42](app/discussion.tsx#L42) | branch | button | `{solution===e.id?'Unmark solution':'Accept answer'}` |
| 107 | [discussion.tsx:43](app/discussion.tsx#L43) | branch | a | `Continue this thread →` |
| 108 | [discussion.tsx:43](app/discussion.tsx#L43) | branch | button | `{collapsed?'Show '+n+(n===1?' reply':' replies'):'Collapse'}` |
| 109 | [discussion.tsx:46](app/discussion.tsx#L46) | Discussion | a | `✓ Accepted solution ·  {entries.find(e=>e.id===solution)?.body.slice(0,85)}` |
| 110 | [discussion.tsx:48](app/discussion.tsx#L48) | Discussion | button | `Cancel reply` |
| 111 | [discussion.tsx:49](app/discussion.tsx#L49) | Discussion | button | `{name}` |
| 112 | [discussion.tsx:50](app/discussion.tsx#L50) | Discussion | textarea | `"Reply"` |
| 113 | [discussion.tsx:52](app/discussion.tsx#L52) | Discussion | button | `Cancel` |
| 114 | [discussion.tsx:52](app/discussion.tsx#L52) | Discussion | button | `Preview` |
| 115 | [discussion.tsx:52](app/discussion.tsx#L52) | Discussion | button | `Post reply` |
| 116 | [discussion.tsx:53](app/discussion.tsx#L53) | Discussion | button | `Show new replies` |
| 117 | [discussion.tsx:54](app/discussion.tsx#L54) | Discussion | button | `{k}` |
| 118 | [discussion.tsx:55](app/discussion.tsx#L55) | Discussion | a | `← Full discussion` |
| 119 | [editor.tsx:134](app/editor.tsx#L134) | field | select | `{options.map((o) => ( <option key={o}>{o}</option> ))}` |
| 120 | [editor.tsx:149](app/editor.tsx#L149) | field | textarea | `<textarea {...props} />` |
| 121 | [editor.tsx:151](app/editor.tsx#L151) | field | input | `<input {...props} />` |
| 122 | [editor.tsx:168](app/editor.tsx#L168) | Editor | select | `<select disabled={locked&#124;&#124;busy&#124;&#124;importing} value={community} onChange={e=>set({...b,` |
| 123 | [editor.tsx:169](app/editor.tsx#L169) | Editor | select | `{types.map(t=><option key={t}>{t}</option>)}` |
| 124 | [editor.tsx:176](app/editor.tsx#L176) | Editor | summary | `Import from GitHub` |
| 125 | [editor.tsx:179](app/editor.tsx#L179) | Editor | summary | `Connect GitHub for this import` |
| 126 | [editor.tsx:184](app/editor.tsx#L184) | Editor | input | `"GitHub token"` |
| 127 | [editor.tsx:192](app/editor.tsx#L192) | Editor | button | `{importing ? "Importing…" : "Import public repository"}` |
| 128 | [editor.tsx:245](app/editor.tsx#L245) | Editor | summary | `Attach images  {b.photos.length>0&&'('+b.photos.length+')'}` |
| 129 | [editor.tsx:248](app/editor.tsx#L248) | Editor | input | `"Photos"` |
| 130 | [editor.tsx:285](app/editor.tsx#L285) | Editor | button | `Move earlier` |
| 131 | [editor.tsx:287](app/editor.tsx#L287) | Editor | button | `Make cover` |
| 132 | [editor.tsx:299](app/editor.tsx#L299) | Editor | button | `Remove` |
| 133 | [editor.tsx:315](app/editor.tsx#L315) | Editor | summary | `Post details and visibility` |
| 134 | [editor.tsx:345](app/editor.tsx#L345) | Editor | summary | `Technical details and instructions` |
| 135 | [editor.tsx:363](app/editor.tsx#L363) | Editor | summary | `Project history and challenges` |
| 136 | [editor.tsx:364](app/editor.tsx#L364) | Editor | summary | `Collaboration and licensing` |
| 137 | [editor.tsx:379](app/editor.tsx#L379) | Editor | summary | `Environmental impact and cost of materials` |
| 138 | [editor.tsx:404](app/editor.tsx#L404) | Editor | input | `<input type="checkbox" required />` |
| 139 | [editor.tsx:410](app/editor.tsx#L410) | Editor | input | `<input type="checkbox" required />` |
| 140 | [editor.tsx:417](app/editor.tsx#L417) | Editor | button | `Save &amp; exit` |
| 141 | [editor.tsx:422](app/editor.tsx#L422) | Editor | button | `Save draft` |
| 142 | [editor.tsx:429](app/editor.tsx#L429) | Editor | button | `Delete` |
| 143 | [editor.tsx:435](app/editor.tsx#L435) | Editor | button | `{preview ? "Hide preview" : "Preview"}` |
| 144 | [editor.tsx:436](app/editor.tsx#L436) | Editor | button | `{busy ? "Publishing…" : "Publish"}` |
| 145 | [inbox.tsx:19](app/inbox.tsx#L19) | Inbox | input | `"Search conversations or find a maker"` |
| 146 | [inbox.tsx:20](app/inbox.tsx#L20) | Inbox | a | `{fresh&&<i className="dot" role="img" aria-label="Unread"/>}` |
| 147 | [inbox.tsx:22](app/inbox.tsx#L22) | Inbox | a | `"All messages"` |
| 148 | [inbox.tsx:22](app/inbox.tsx#L22) | Inbox | a | `View profile` |
| 149 | [inbox.tsx:23](app/inbox.tsx#L23) | Inbox | button | `Options` |
| 150 | [inbox.tsx:25](app/inbox.tsx#L25) | Inbox | a | `Discussing:  {shared.title}  ↗` |
| 151 | [inbox.tsx:25](app/inbox.tsx#L25) | Inbox | a | `{theirs.title}` |
| 152 | [inbox.tsx:29](app/inbox.tsx#L29) | Inbox | a | `{builds.find(x=>x.id===e.ref)?.title}  ↗` |
| 153 | [inbox.tsx:30](app/inbox.tsx#L30) | Inbox | textarea | `"Message"` |
| 154 | [inbox.tsx:31](app/inbox.tsx#L31) | Inbox | select | `"Share a project"` |
| 155 | [inbox.tsx:31](app/inbox.tsx#L31) | Inbox | button | `{busy?'Sending…':'Send'}` |
| 156 | [inbox.tsx:31](app/inbox.tsx#L31) | Inbox | a | `Find makers` |
| 157 | [inbox.tsx:45](app/inbox.tsx#L45) | Notifications | button | `Mark all as read` |
| 158 | [inbox.tsx:45](app/inbox.tsx#L45) | Notifications | button | `Clear read` |
| 159 | [inbox.tsx:45](app/inbox.tsx#L45) | Notifications | button | `Clear all` |
| 160 | [inbox.tsx:45](app/inbox.tsx#L45) | Notifications | summary | `Notification preferences` |
| 161 | [inbox.tsx:45](app/inbox.tsx#L45) | Notifications | input | `<input type="checkbox" checked={!a.has('preference',k)} onChange={()=>a.act('preference',k)}/>` |
| 162 | [inbox.tsx:46](app/inbox.tsx#L46) | Notifications | a | `{e.body}` |
| 163 | [inbox.tsx:49](app/inbox.tsx#L49) | MuteThread | button | `{(muted?'Unmute':'Mute')+' this discussion'}` |
| 164 | [page.tsx:177](app/page.tsx#L177) | social | a | `Message` |
| 165 | [page.tsx:191](app/page.tsx#L191) | grid | button | `Load more` |
| 166 | [page.tsx:195](app/page.tsx#L195) | grid | a | `Explore projects →` |
| 167 | [page.tsx:206](app/page.tsx#L206) | tabs | button | `{o}` |
| 168 | [page.tsx:249](app/page.tsx#L249) | view | a | `This page is unavailable. Return home →` |
| 169 | [page.tsx:289](app/page.tsx#L289) | view | button | `Try demo as a new maker →` |
| 170 | [page.tsx:311](app/page.tsx#L311) | view | input | `"Username"` |
| 171 | [page.tsx:312](app/page.tsx#L312) | view | input | `"Email"` |
| 172 | [page.tsx:313](app/page.tsx#L313) | view | input | `"Password"` |
| 173 | [page.tsx:320](app/page.tsx#L320) | view | button | `{reg ? "Create account" : "Sign in"}` |
| 174 | [page.tsx:325](app/page.tsx#L325) | view | a | `{reg ? "Sign in" : "Create account"}` |
| 175 | [page.tsx:429](app/page.tsx#L429) | view | a | `Sign in to publish` |
| 176 | [page.tsx:436](app/page.tsx#L436) | view | a | `{b.title}  →` |
| 177 | [page.tsx:448](app/page.tsx#L448) | view | select | `"Compare with"` |
| 178 | [page.tsx:466](app/page.tsx#L466) | view | a | `{x.title}` |
| 179 | [page.tsx:506](app/page.tsx#L506) | view | input | `<input type="file" disabled={identifying &#124;&#124; submitting} accept="image/jpeg,image/png,image/web` |
| 180 | [page.tsx:555](app/page.tsx#L555) | view | textarea | `"Discarded materials"` |
| 181 | [page.tsx:563](app/page.tsx#L563) | view | input | `<input type="number" min="1" max="100000" disabled={submitting} value={quantity} onChange={(e) => U(e.ta` |
| 182 | [page.tsx:571](app/page.tsx#L571) | view | button | `Add to My Materials` |
| 183 | [page.tsx:582](app/page.tsx#L582) | view | a | `Ask Workshop ↗` |
| 184 | [page.tsx:592](app/page.tsx#L592) | view | select | `"Completed build"` |
| 185 | [page.tsx:607](app/page.tsx#L607) | view | button | `Record use` |
| 186 | [page.tsx:616](app/page.tsx#L616) | view | button | `Remove` |
| 187 | [page.tsx:672](app/page.tsx#L672) | view | textarea | `"bio"` |
| 188 | [page.tsx:677](app/page.tsx#L677) | view | button | `Save` |
| 189 | [page.tsx:677](app/page.tsx#L677) | view | a | `Skip` |
| 190 | [page.tsx:747](app/page.tsx#L747) | view | a | `Edit profile` |
| 191 | [page.tsx:810](app/page.tsx#L810) | view | a | `Start discussion` |
| 192 | [page.tsx:821](app/page.tsx#L821) | view | a | `My Materials` |
| 193 | [page.tsx:826](app/page.tsx#L826) | view | a | `{m}  ↗` |
| 194 | [page.tsx:839](app/page.tsx#L839) | view | a | `This page is unavailable. Return home →` |
| 195 | [page.tsx:861](app/page.tsx#L861) | Page | button | `Dismiss` |
| 196 | [page.tsx:878](app/page.tsx#L878) | Loading | button | `Retry` |
| 197 | [page.tsx:897](app/page.tsx#L897) | Topics | input | `"Filter topics"` |
| 198 | [page.tsx:901](app/page.tsx#L901) | Topics | a | `<a href={"/search?tag=" + encodeURIComponent(t)}>` |
| 199 | [project.tsx:15](app/project.tsx#L15) | Section | summary | `{title}` |
| 200 | [project.tsx:26](app/project.tsx#L26) | MatchCard | a | `<a className="matchthumb" href={link(y)} tabIndex={-1} aria-hidden="true">` |
| 201 | [project.tsx:27](app/project.tsx#L27) | MatchCard | a | `{y.title}` |
| 202 | [project.tsx:33](app/project.tsx#L33) | MatchCard | a | `Compare` |
| 203 | [project.tsx:33](app/project.tsx#L33) | MatchCard | a | `Message` |
| 204 | [project.tsx:33](app/project.tsx#L33) | MatchCard | a | `{'Propose collaboration to @'+y.user}` |
| 205 | [project.tsx:33](app/project.tsx#L33) | MatchCard | a | `Combine` |
| 206 | [project.tsx:39](app/project.tsx#L39) | Matches | summary | `How matching works` |
| 207 | [project.tsx:55](app/project.tsx#L55) | Project | a | `Back` |
| 208 | [project.tsx:61](app/project.tsx#L61) | Project | a | `{s.title}` |
| 209 | [project.tsx:61](app/project.tsx#L61) | Project | a | `@ {s.user}` |
| 210 | [project.tsx:62](app/project.tsx#L62) | Project | a | `{inspired.title}` |
| 211 | [project.tsx:64](app/project.tsx#L64) | Project | button | `{'Show photo '+(i+1)}` |
| 212 | [project.tsx:67](app/project.tsx#L67) | Project | button | `{t}` |
| 213 | [project.tsx:70](app/project.tsx#L70) | Project | a | `{count('comment',id)+' comments'}` |
| 214 | [project.tsx:72](app/project.tsx#L72) | Project | a | `"Combine"` |
| 215 | [project.tsx:73](app/project.tsx#L73) | Project | button | `"Share"` |
| 216 | [project.tsx:74](app/project.tsx#L74) | Project | a | `"Message"` |
| 217 | [project.tsx:77](app/project.tsx#L77) | Project | a | `Build from this discussion` |
| 218 | [project.tsx:77](app/project.tsx#L77) | Project | a | `Remake this build` |
| 219 | [project.tsx:82](app/project.tsx#L82) | Project | a | `Open repository ↗` |
| 220 | [project.tsx:82](app/project.tsx#L82) | Project | a | `Live demo ↗` |
| 221 | [project.tsx:83](app/project.tsx#L83) | Project | a | `Download README` |
| 222 | [project.tsx:87](app/project.tsx#L87) | Project | button | `{who.some(e=>e.user===me)?'Withdraw interest':"I'm interested"}` |
| 223 | [project.tsx:93](app/project.tsx#L93) | Project | a | `{m}` |
| 224 | [project.tsx:94](app/project.tsx#L94) | Project | input | `<input type="checkbox" checked={a.has('done',id+i)} onChange={()=>a.act('done',id+i)}/>` |
| 225 | [project.tsx:97](app/project.tsx#L97) | Project | a | `Community impact →` |
| 226 | [project.tsx:99](app/project.tsx#L99) | Project | summary | `Project lineage ·  {sources.length}  source {sources.length===1?'':'s'}  ·  {remakes.length}  remake {re` |
| 227 | [project.tsx:104](app/project.tsx#L104) | Project | a | `@ {b.maintainer}` |
| 228 | [project.tsx:104](app/project.tsx#L104) | Project | a | `Message @ {b.user}` |
| 229 | [project.tsx:106](app/project.tsx#L106) | Project | a | `<a key={s.id} className="mini" href={link(s)}>` |
| 230 | [project.tsx:107](app/project.tsx#L107) | Project | a | `<a key={s.id} className="mini" href={link(s)}>` |
| 231 | [project.tsx:109](app/project.tsx#L109) | Project | a | `View full lineage` |
| 232 | [project.tsx:109](app/project.tsx#L109) | Project | a | `All  {remakes.length}  remakes` |
| 233 | [shell.tsx:57](app/shell.tsx#L57) | Shell | a | `Skip to content` |
| 234 | [shell.tsx:59](app/shell.tsx#L59) | Shell | a | `remade` |
| 235 | [shell.tsx:59](app/shell.tsx#L59) | Shell | button | `"Close navigation"` |
| 236 | [shell.tsx:61](app/shell.tsx#L61) | Shell | a | `{n.label}` |
| 237 | [shell.tsx:62](app/shell.tsx#L62) | Shell | a | `"New post"` |
| 238 | [shell.tsx:65](app/shell.tsx#L65) | Shell | div | `<div className="scrim" aria-hidden="true" onClick={()=>D(false)}/>` |
| 239 | [shell.tsx:68](app/shell.tsx#L68) | Shell | button | `"Open navigation"` |
| 240 | [shell.tsx:69](app/shell.tsx#L69) | Shell | a | `remade` |
| 241 | [shell.tsx:71](app/shell.tsx#L71) | Shell | a | `"New post"` |
| 242 | [shell.tsx:81](app/shell.tsx#L81) | ThemeItems | button | `{theme===v?<Check/>:<span className="icon-space"/>} {label}` |
| 243 | [shell.tsx:83](app/shell.tsx#L83) | MoreLinks | a | `{label}` |
| 244 | [shell.tsx:89](app/shell.tsx#L89) | AccountMenu | a | `View profile` |
| 245 | [shell.tsx:90](app/shell.tsx#L90) | AccountMenu | a | `My projects` |
| 246 | [shell.tsx:91](app/shell.tsx#L91) | AccountMenu | a | `Drafts` |
| 247 | [shell.tsx:92](app/shell.tsx#L92) | AccountMenu | a | `Following` |
| 248 | [shell.tsx:93](app/shell.tsx#L93) | AccountMenu | a | `Account settings` |
| 249 | [shell.tsx:95](app/shell.tsx#L95) | AccountMenu | button | `Sign out` |
| 250 | [shell.tsx:102](app/shell.tsx#L102) | SignedOut | a | `"Sign in"` |
| 251 | [shell.tsx:102](app/shell.tsx#L102) | SignedOut | a | `Create account` |
| 252 | [social.tsx:30](app/social.tsx#L30) | Author | a | `{user}` |
| 253 | [social.tsx:63](app/social.tsx#L63) | Menu | button | `{label}` |
| 254 | [social.tsx:69](app/social.tsx#L69) | Moderation | button | `{isMuted?'Unmute':'Mute'}   {muteLabel??'@'+user}` |
| 255 | [social.tsx:70](app/social.tsx#L70) | Moderation | button | `{a.has('block',user)?'Unblock':'Block'}  @ {user}` |
| 256 | [social.tsx:71](app/social.tsx#L71) | Moderation | select | `"reason"` |
| 257 | [social.tsx:71](app/social.tsx#L71) | Moderation | button | `Report` |
| 258 | [social.tsx:80](app/social.tsx#L80) | Dialog | button | `"Close"` |
| 259 | [social.tsx:85](app/social.tsx#L85) | Reaction | button | `{kind==='vote'?'Upvote':kind==='save'?'Save':'Follow'}` |
| 260 | [social.tsx:96](app/social.tsx#L96) | More | button | `{icon} {text}` |
| 261 | [social.tsx:97](app/social.tsx#L97) | More | a | `{icon} {text}` |
| 262 | [social.tsx:129](app/social.tsx#L129) | SearchBox | input | `"Search Remade"` |
| 263 | [social.tsx:129](app/social.tsx#L129) | SearchBox | button | `"Clear search"` |
| 264 | [social.tsx:129](app/social.tsx#L129) | SearchBox | a | `{r.title}` |
| 265 | [tree.tsx:66](app/tree.tsx#L66) | Tree | a | `Open ↗` |
| 266 | [tree.tsx:67](app/tree.tsx#L67) | Tree | button | `{collapsed.includes(x.id) ? "Expand" : "Collapse"}` |
| 267 | [tree.tsx:110](app/tree.tsx#L110) | Tree | button | `{k === "All" ? "All" : "m/" + k}` |
| 268 | [tree.tsx:114](app/tree.tsx#L114) | Tree | a | `{selected.title}  ↗` |
| 269 | [tree.tsx:114](app/tree.tsx#L114) | Tree | a | `@ {selected.user}` |
| 270 | [tree.tsx:115](app/tree.tsx#L115) | Tree | a | `Compare with  {selected.title}  →` |
