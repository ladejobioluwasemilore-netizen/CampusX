/* CampusX — plain HTML, CSS and JavaScript. Browser-local storage only. */
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const read = (key, fallback) => { try { const v=localStorage.getItem(key); return v===null?fallback:JSON.parse(v); } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (error) { console.warn('CampusX could not save browser-local data:', error); return false; } };
const STORE = {
  users:'cx_users_v3', session:'cx_session_v3', markets:'cx_markets_v3',
  positions:'cx_positions_v3', wallet:'cx_wallet_v3', transactions:'cx_transactions_v3',
  suggestions:'cx_suggestions_v3', activity:'cx_activity_v3', theme:'cx_theme_v3', notifications:'cx_notifications_v3'
};
const CREATOR_EMAIL = 'progjossytech@gmail.com';
const USER_PREFS_KEY = 'cx_user_preferences_v1';
const WATCHLIST_KEY = 'cx_watchlists_v1';
const ELECTION_CONFIG_KEY = 'cx_election_config_v1';
const OVERVIEW_MARKET_KEY = 'cx_overview_featured_market_v1';
const THEME_PREFERENCE_KEY = 'cx_theme_preference_v1';
const isMobileViewport = () => Boolean((window.matchMedia && window.matchMedia('(max-width: 980px)').matches) || window.innerWidth <= 980);
const defaultThemePreference = () => (isMobileViewport() ? 'light' : 'system');
const systemThemeQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const resolveTheme = preference => {
  if (preference === 'night') {
    const h = new Date().getHours();
    return (h >= 19 || h < 7) ? 'dark' : 'light';
  }
  return preference === 'system' ? (systemThemeQuery?.matches ? 'dark' : 'light') : preference;
};
const formatOddsValue = p => {
  const n = Math.max(1, Number(p) || 50);
  const f = state?.oddsFormat || 'ngn';
  if (f === 'pct') return `${Math.round(n)}%`;
  if (f === 'mult') return `${(100 / n).toFixed(2)}x`;
  return money(n);
};
const defaultElectionDate = () => { const d=new Date(); d.setDate(d.getDate()+95); return d.toISOString(); };
let electionConfig = read(ELECTION_CONFIG_KEY, null);
if(!electionConfig || !electionConfig.electionAt){electionConfig={electionAt:defaultElectionDate()};write(ELECTION_CONFIG_KEY,electionConfig);}
let watchlists = read(WATCHLIST_KEY, {});
function userWatchlist(){return watchlists[currentUser?.id]||(watchlists[currentUser?.id]=[]);}
function isWatched(id){return userWatchlist().includes(id);}
function toggleWatchlist(id){const list=userWatchlist();watchlists[currentUser.id]=list.includes(id)?list.filter(x=>x!==id):[...list,id];write(WATCHLIST_KEY,watchlists);toast(list.includes(id)?'Market removed from watchlist.':'Market added to watchlist.');render();}
let userPreferences = read(USER_PREFS_KEY, {});
function userPrefs(){return userPreferences[currentUser.id]||(userPreferences[currentUser.id]={marketAlerts:true,accountAlerts:true,announcements:true,emailUpdates:false,compactCharts:false,hapticFeedback:true});}
function triggerHaptic(ms=12){try{if(userPrefs().hapticFeedback!==false&&typeof navigator!=='undefined'&&typeof navigator.vibrate==='function')navigator.vibrate(ms);}catch{}}
function saveUserPrefs(){write(USER_PREFS_KEY,userPreferences);}
const ADMIN_ROLES = { [CREATOR_EMAIL]:'Founder & Creator' };
const normalizeEmail = value => String(value || '').trim().toLowerCase();
const COLLEGES = ['COLENG','COLPHYS','COLCOMPS','COLBIOS','COLERM','COLANIM','COLPLANT'];
const money = n => '₦' + Number(n||0).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => new Date().toISOString();
const futureDate = days => { const d=new Date(); d.setDate(d.getDate()+days); return d.toISOString().slice(0,10); };
const seedMarkets = [
 {id:'cx-101',title:'Who will emerge as Mr FUNAAB 2026/2027?',category:'Fashion',college:'All colleges',description:'The campus personality contest and the candidate who will be announced as the overall winner.',rules:'The market resolves YES for the named candidate only when the official organisers announce that candidate as the overall winner. The official event result is the resolution source.',source:'Official event organisers / published final result',closeDate:futureDate(28),status:'Open',outcomes:[{name:'YES',price:64},{name:'NO',price:36}],history:[49,52,51,55,57,54,60,62,64],volume:128400},
 {id:'cx-102',title:'Who will become the next SUG President?',category:'Elections',college:'SUG',description:'Follow the race for the Student Union Government presidency at FUNAAB.',rules:'Resolves YES if the selected candidate is officially declared elected as SUG President by the recognised university election authority.',source:'Official FUNAAB / SUG election result',closeDate:futureDate(96),status:'Open',outcomes:[{name:'YES',price:58},{name:'NO',price:42}],history:[45,47,46,50,48,53,55,52,58],volume:286700},
 {id:'cx-103',title:'Will COLPHYS top the inter-college games?',category:'Sports',college:'COLPHYS',description:'A campus sports market following the overall inter-college games standings.',rules:'Resolves YES if COLPHYS is officially ranked first in the final overall medal or points table published by the organisers.',source:'Official inter-college games standings',closeDate:futureDate(19),status:'Open',outcomes:[{name:'YES',price:47},{name:'NO',price:53}],history:[52,50,48,51,46,49,45,46,47],volume:93400},
 {id:'cx-104',title:'Will Literary Night hold before semester break?',category:'Entertainment',college:'Campus-wide',description:'A market about whether the announced Literary Night event takes place before the semester break.',rules:'Resolves YES if the event takes place before the officially published semester break date. A postponement beyond that date resolves NO.',source:'Official event announcement and university academic calendar',closeDate:futureDate(22),status:'Open',outcomes:[{name:'YES',price:72},{name:'NO',price:28}],history:[61,63,62,66,64,68,70,69,72],volume:118200},
 {id:'cx-105',title:'Which college will win the cultural showcase?',category:'Campus',college:'All colleges',description:'A market about the college announced as the overall winner of the cultural showcase.',rules:'The selected college resolves YES only if it is named the overall winner in the official final result.',source:'Official cultural showcase final result',closeDate:futureDate(31),status:'Open',outcomes:[{name:'YES',price:51},{name:'NO',price:49}],history:[50,48,52,54,51,49,50,53,51],volume:75400},
 {id:'cx-106',title:'Will the home team win the next campus derby?',category:'Sports',college:'Inter-college',description:'A three-way market for the next published inter-college football fixture.',rules:'Resolves according to the official full-time result. Extra time and penalties count only if specified in the event rules.',source:'Official match result / competition organiser',closeDate:futureDate(8),status:'Open',outcomes:[{name:'Home',price:44},{name:'Draw',price:27},{name:'Away',price:29}],history:[43,45,44,46,42,43,41,45,44],volume:194500},
 {id:'cx-107',title:'Will the campus fashion runway return this session?',category:'Fashion',college:'Campus-wide',description:'Follow the possibility of a campus fashion runway event this session.',rules:'Resolves YES if the event is held before the end of the current academic session and confirmed by the organisers.',source:'Official event organiser announcement',closeDate:futureDate(45),status:'Open',outcomes:[{name:'YES',price:61},{name:'NO',price:39}],history:[52,54,53,57,58,56,59,60,61],volume:62100},
 {id:'cx-108',title:'Which college will win the inter-college debate?',category:'Campus',college:'All colleges',description:'A market on the official winner of the inter-college debate challenge.',rules:'Resolves according to the final winner announced by the official debate organisers.',source:'Official debate competition result',closeDate:futureDate(26),status:'Open',outcomes:[{name:'YES',price:53},{name:'NO',price:47}],history:[50,51,49,52,50,54,55,52,53],volume:48700},
 {id:'cx-109',title:'Will the campus arts showcase return this session?',category:'Entertainment',college:'Campus-wide',description:'A market following the return of the campus arts showcase.',rules:'Resolves YES if the showcase is held during the current session and confirmed by the organisers.',source:'Official campus arts showcase announcement',closeDate:futureDate(39),status:'Open',outcomes:[{name:'YES',price:66},{name:'NO',price:34}],history:[58,60,59,62,63,61,64,65,66],volume:69300},
 {id:'cx-110',title:'Will COLENG win the next inter-college football fixture?',category:'Sports',college:'COLENG',description:'A yes-or-no market on COLENG winning its next published fixture.',rules:'Resolves YES only if COLENG wins the named full-time fixture. A draw or loss resolves NO.',source:'Official competition match result',closeDate:futureDate(12),status:'Open',outcomes:[{name:'YES',price:55},{name:'NO',price:45}],history:[48,49,51,50,53,52,54,56,55],volume:88300}
 ,{id:'cx-111',title:'Will the SUG constitution review pass?',category:'Elections',college:'SUG',description:'Whether the proposed student union constitution review is formally adopted.',rules:'Resolves YES only when the recognised student union authority publishes confirmation of adoption.',source:'Official SUG resolution',closeDate:futureDate(34),status:'Open',outcomes:[{name:'YES',price:57},{name:'NO',price:43}],history:[48,50,49,53,52,55,54,56,57],volume:52700}
 ,{id:'cx-112',title:'Will the next SUG election hold before semester ends?',category:'Elections',college:'SUG',description:'Tracks whether the next scheduled SUG election takes place before the semester closes.',rules:'Resolves YES if voting is conducted before the official semester end date.',source:'Official SUG election notice and academic calendar',closeDate:futureDate(52),status:'Open',outcomes:[{name:'YES',price:69},{name:'NO',price:31}],history:[60,62,61,64,66,65,67,68,69],volume:64800}
 ,{id:'cx-113',title:'Will COLBIOS win the inter-college quiz?',category:'Campus',college:'COLBIOS',description:'A market on COLBIOS taking the overall title in the next inter-college quiz.',rules:'Resolves YES if COLBIOS is announced as the overall winner in the official final standings.',source:'Official quiz organiser result',closeDate:futureDate(21),status:'Open',outcomes:[{name:'YES',price:46},{name:'NO',price:54}],history:[52,50,49,51,48,47,49,45,46],volume:38600}
 ,{id:'cx-114',title:'Will COLPLANT win the inter-college debate?',category:'Campus',college:'COLPLANT',description:'Tracks the final result of the next official inter-college debate competition.',rules:'Resolves YES if COLPLANT is declared the winner by the event organisers.',source:'Official debate result',closeDate:futureDate(29),status:'Open',outcomes:[{name:'YES',price:41},{name:'NO',price:59}],history:[45,44,46,43,42,40,42,43,41],volume:31200}
 ,{id:'cx-115',title:'Will Literary Night feature a live poetry slam?',category:'Entertainment',college:'Campus-wide',description:'Whether the published Literary Night programme includes a live poetry slam segment.',rules:'Resolves YES if the official event programme or event recording confirms a live poetry slam segment took place.',source:'Official Literary Night programme or recording',closeDate:futureDate(18),status:'Open',outcomes:[{name:'YES',price:63},{name:'NO',price:37}],history:[55,57,56,59,60,58,61,62,63],volume:47200}
 ,{id:'cx-116',title:'Will the campus music showcase hold this semester?',category:'Entertainment',college:'Campus-wide',description:'A market on whether a campus music showcase is held before the semester ends.',rules:'Resolves YES if the showcase takes place before the official semester end date.',source:'Official event organiser announcement and event evidence',closeDate:futureDate(40),status:'Open',outcomes:[{name:'YES',price:71},{name:'NO',price:29}],history:[62,63,65,64,67,68,66,70,71],volume:55800}
 ,{id:'cx-117',title:'Will the Mr FUNAAB winner represent the university at a national pageant?',category:'Fashion',college:'Campus-wide',description:'Whether the announced Mr FUNAAB winner is officially confirmed as a representative at a national pageant.',rules:'Resolves YES only after an official confirmation from the pageant organisers or university representatives.',source:'Official pageant or university announcement',closeDate:futureDate(60),status:'Open',outcomes:[{name:'YES',price:48},{name:'NO',price:52}],history:[50,48,51,49,47,50,46,49,48],volume:29300}
 ,{id:'cx-118',title:'Will a campus fashion show take place before the next break?',category:'Fashion',college:'Campus-wide',description:'Tracks whether an officially organised campus fashion show takes place before the next break.',rules:'Resolves YES if a campus fashion show is held before the published break date.',source:'Official event announcement and event evidence',closeDate:futureDate(43),status:'Open',outcomes:[{name:'YES',price:59},{name:'NO',price:41}],history:[52,53,51,55,54,57,56,58,59],volume:41400}
 ,{id:'cx-119',title:'Will COLANIM finish in the top two of the college games?',category:'Sports',college:'COLANIM',description:'A market following COLANIM’s final position in the official inter-college games table.',rules:'Resolves YES if COLANIM finishes first or second in the final official standings.',source:'Official inter-college games standings',closeDate:futureDate(24),status:'Open',outcomes:[{name:'YES',price:52},{name:'NO',price:48}],history:[47,49,48,50,51,49,53,51,52],volume:68200}
 ,{id:'cx-120',title:'Will COLERM win its next published football fixture?',category:'Sports',college:'COLERM',description:'A yes-or-no market on COLERM winning its next named inter-college football fixture.',rules:'Resolves YES only if COLERM wins the named match in regular time, unless the event rules state otherwise.',source:'Official competition match result',closeDate:futureDate(14),status:'Open',outcomes:[{name:'YES',price:45},{name:'NO',price:55}],history:[49,47,48,46,44,47,43,46,45],volume:73500}
 ,{id:'cx-121',title:'Will COLCOMPS reach the inter-college final?',category:'Sports',college:'COLCOMPS',description:'Tracks whether COLCOMPS qualifies for the final of the next inter-college competition.',rules:'Resolves YES if COLCOMPS is listed as a finalist in the official competition bracket or result.',source:'Official competition bracket',closeDate:futureDate(17),status:'Open',outcomes:[{name:'YES',price:62},{name:'NO',price:38}],history:[54,56,55,58,57,60,59,61,62],volume:59400}
 ,{id:'cx-122',title:'Will the campus cultural showcase exceed five participating colleges?',category:'Campus',college:'All colleges',description:'Whether more than five colleges officially participate in the next campus cultural showcase.',rules:'Resolves YES if at least six colleges appear as participants in the official programme or final event record.',source:'Official cultural showcase programme and event record',closeDate:futureDate(33),status:'Open',outcomes:[{name:'YES',price:66},{name:'NO',price:34}],history:[58,59,61,60,63,62,64,65,66],volume:36700}

];

let markets = read(STORE.markets, null) || seedMarkets;
// Election markets are candidate races, never binary YES/NO markets.
markets.forEach(m=>{if(m.category==='Elections'){
 if(!Array.isArray(m.outcomes)||m.outcomes.length<2||m.outcomes.some(o=>['YES','NO'].includes(String(o.name).toUpperCase()))){const base=Math.max(1,Math.min(99,Number(m.outcomes?.[0]?.price)||50));m.outcomes=[{name:'Candidate A',price:base},{name:'Candidate B',price:100-base}];}
 m.outcomes=m.outcomes.slice(0,3);try{m.outcomes=normaliseOutcomePrices(m.outcomes.map(o=>o.name),m.outcomes.map(o=>o.price));}catch{}
 if(!['Resolved','Voided'].includes(m.status))m.status='Coming soon';m.electionMarket=true;
}});
write(STORE.markets,markets);

// Add newly published starter markets to existing browser accounts without overwriting user/admin edits.
const knownMarketIds=new Set(markets.map(m=>m.id));
seedMarkets.forEach(m=>{if(!knownMarketIds.has(m.id))markets.push(m);});
markets.forEach(m=>{if(m.category==='Elections'){if(m.outcomes?.some(o=>['YES','NO'].includes(String(o.name).toUpperCase()))){const p=Math.max(1,Math.min(99,Number(m.outcomes[0].price)||50));m.outcomes=[{name:'Candidate 1',price:p},{name:'Candidate 2',price:100-p}];}m.outcomes=(m.outcomes||[]).slice(0,3);if(!['Resolved','Voided'].includes(m.status))m.status='Coming soon';m.electionMarket=true;}});write(STORE.markets,markets);
let users = read(STORE.users, []);
let currentUser = read(STORE.session, null);
let positions = read(STORE.positions, []);
let wallet = read(STORE.wallet, {});
let transactions = read(STORE.transactions, []);
transactions.forEach(t=>{if(!t.id||/^t-/.test(String(t.id)))t.id=`CX-${String(t.date||new Date().toISOString()).slice(0,10).replace(/-/g,'')}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;if(!t.createdAt)t.createdAt=new Date(t.date||Date.now()).toISOString();});
let suggestions = read(STORE.suggestions, []);
let activityLog = read(STORE.activity, []);
let notifications = read(STORE.notifications, []);
const COMMUNITY_KEY='cx_community_posts_v1', DISPUTES_KEY='cx_support_disputes_v1', PRICE_ALERTS_KEY='cx_price_alerts_v1', CAMPUS_EVENTS_KEY='cx_campus_events_v1';
let communityPosts=read(COMMUNITY_KEY,[]), disputes=read(DISPUTES_KEY,[]), priceAlerts=read(PRICE_ALERTS_KEY,[]), campusEvents=read(CAMPUS_EVENTS_KEY,[]);
let tourStep=0;
let marketLiveTimer=null;
const WITHDRAWAL_FEE_RATE=0.08;
// Temporary testing trade credit — remove when going live
const TESTING_TRADE_CREDIT_NGN=0;
function ensureTestingTradeCredit(userId){
 if(!userId)return;
 wallet[userId]=wallet[userId]||{balance:0};
 wallet[userId].nonWithdrawableTestCredit=0;
 const u=users.find(x=>x.id===userId)||(currentUser?.id===userId?currentUser:null);
 if(u&&isSuperAdmin(u)&&!wallet[userId].superAdmin10kApplied){
  wallet[userId].balance=(Number(wallet[userId].balance)||0)+10000;
  wallet[userId].superAdmin10kApplied=true;
 }
}
users.forEach(u=>ensureTestingTradeCredit(u.id));
if(localStorage.getItem('cx_session_epoch_v1')!=='2026-12-10-onboarding-reset-1'&&normalizeEmail(currentUser?.email)!=='progjossytech@gmail.com'){currentUser=null;write(STORE.session,null);try{sessionStorage.removeItem('cx_mobile_onboarded_v1');localStorage.removeItem('cx_mobile_onboarded_v1');}catch{}}
if(currentUser?.id)ensureTestingTradeCredit(currentUser.id);
const PAYMENT_CONFIG_KEY='cx_payment_config_v1';
let paymentConfig=read(PAYMENT_CONFIG_KEY,{bankName:'',accountName:'',accountNumber:'',accountType:'Business'});
const BENEFICIARIES_KEY='cx_saved_beneficiaries_v1';
let savedBeneficiaries=read(BENEFICIARIES_KEY,{});
const SLIP_STORAGE_KEY='cx_active_slip_v1';
let state = {page:'landing',filter:'All',search:'',selectedMarket:null,slip:read(SLIP_STORAGE_KEY,[]),slipOpen:false,mobileNav:false,theme:resolveTheme(read(THEME_PREFERENCE_KEY,defaultThemePreference())),themePreference:read(THEME_PREFERENCE_KEY,defaultThemePreference()),welcomeTimer:null,walletHidden:false,walletIdHidden:true,txFilter:'All',txSearch:'',marketSort:'trending',marketChartRange:'ALL',overviewMarketId:read(OVERVIEW_MARKET_KEY,''),overviewTab:'summary',walletTab:'balance'};
function applyTheme(){
 state.theme=resolveTheme(state.themePreference||'system');
 document.documentElement.classList.add('cx-theme-switching');
 document.documentElement.classList.toggle('light',state.theme==='light');
 document.body.classList.toggle('light',state.theme==='light');
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.setAttribute('content',state.theme==='dark'?'#181d25':'#f3f7f3');
 requestAnimationFrame(()=>requestAnimationFrame(()=>document.documentElement.classList.remove('cx-theme-switching')));
}
function setThemePreference(preference){
 if(!['system','light','dark'].includes(preference))return;
 state.themePreference=preference;
 write(THEME_PREFERENCE_KEY,preference);
 applyTheme();
 render();
}
if(systemThemeQuery){
 const onSystemThemeChange=()=>{if(state.themePreference==='system'){applyTheme();if(state.page==='settings')render();}};
 if(systemThemeQuery.addEventListener)systemThemeQuery.addEventListener('change',onSystemThemeChange);
 else if(systemThemeQuery.addListener)systemThemeQuery.addListener(onSystemThemeChange);
}
applyTheme();
if(currentUser && !users.some(u=>u.id===currentUser.id)) currentUser=null;
if(currentUser && !wallet[currentUser.id]) wallet[currentUser.id]={balance:0};
function persist(){write(STORE.markets,markets);write(STORE.users,users);write(STORE.session,currentUser);write(STORE.positions,positions);write(STORE.wallet,wallet);write(STORE.transactions,transactions);write(STORE.suggestions,suggestions);write(STORE.activity,activityLog);write(SLIP_STORAGE_KEY,state.slip||[]);}
function logActivity(type,detail){activityLog.unshift({id:Date.now()+Math.random(),userId:currentUser?.id||'system',name:currentUser?.name||'System',type,detail,date:today()});activityLog=activityLog.slice(0,300);write(STORE.activity,activityLog);}
function toast(message){const host=$('#toastHost');if(!host)return;const el=document.createElement('div');el.className='toast';el.textContent=message;host.append(el);setTimeout(()=>el.remove(),3300);}
function modal(content,className=''){ $('#modalHost').innerHTML=`<div class="modal-backdrop" data-close-modal><section class="modal ${className}" role="dialog" aria-modal="true"><button class="modal-close" data-action="close-modal" aria-label="Close">×</button>${content}</section></div>`;}
function fileAsDataURL(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Could not read the selected file.'));reader.readAsDataURL(file);});}
async function prepareCommunityImage(file){if(!file||!file.type.startsWith('image/'))throw new Error('Choose a valid image file.');if(file.size>8*1024*1024)throw new Error('Each community image must be 8 MB or smaller.');const url=await fileAsDataURL(file);const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('This image could not be opened.'));img.src=url;});const scale=Math.min(1,1400/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);return {data:canvas.toDataURL('image/jpeg',.76),name:file.name,type:'image/jpeg'};}
function communityPostImageModal(id){const p=communityPosts.find(x=>x.id===id&&!x.hidden);if(!p||!p.images?.length)return;modal(`<div class="cx-post-image-viewer"><div class="eyebrow">CAMPUSX COMMUNITY · EVENT STORY</div><h2>${esc(p.marketTitle||p.eventTitle||'Campus event')}</h2><p>${esc(p.body)}</p><div class="cx-post-image-gallery">${p.images.map(im=>`<img src="${im.data}" alt="${esc(p.eventTitle||p.marketTitle||'Campus event image')}">`).join('')}</div><div class="cx-post-image-actions">${p.marketId&&markets.some(m=>m.id===p.marketId)?`<button class="btn" data-open-post-market="${esc(p.marketId)}">View event market & trade ${icon('arrow',14)}</button>`:`<p class="money-security-note">No tradable market is linked to this post yet. Browse Discover Markets for related events.</p><button class="btn secondary" data-open-community-markets>Explore markets</button>`}</div></div>`,'cx-post-image-modal');$('#modalHost [data-open-post-market]')?.addEventListener('click',()=>{const marketId=p.marketId;closeModal();marketDetailModal(marketId);});$('#modalHost [data-open-community-markets]')?.addEventListener('click',()=>{closeModal();go('markets');});}
function closeModal(){if(marketLiveTimer){clearInterval(marketLiveTimer);marketLiveTimer=null;}state.selectedMarket=null;$('#modalHost').innerHTML='';}
function isSuperAdmin(user=currentUser){return !!user && normalizeEmail(user.email)===CREATOR_EMAIL;}
function isAdmin(user=currentUser){return !!user && (isSuperAdmin(user) || user.adminAccess===true || user.adminRole==='Admin');}
function initials(name='CX'){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();}
function adminRoleFor(email){return normalizeEmail(email)===CREATOR_EMAIL?'Founder & Creator':'';}
const ICONS={
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',at:'<circle cx="12" cy="12" r="9"/><path d="M16 8v5a2 2 0 1 1-2-2h2m0-3v8"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',phone:'<path d="M7 3H5a2 2 0 0 0-2 2c0 9 7 16 16 16a2 2 0 0 0 2-2v-2l-5-2-2 3a14 14 0 0 1-6-6l3-2z"/>',eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',chart:'<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-5 5"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M16 15h2M7 5V3h11"/>',receipt:'<path d="M4 3h16v18l-4-2-4 2-4-2-4 2z"/><path d="M8 8h8M8 12h8M8 16h4"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',moon:'<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',arrow:'<path d="M7 17 17 7M7 7h10v10"/>',sparkles:'<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/><path d="m19 14 1.1 2.9L23 18l-2.9 1.1L19 22l-1.1-2.9L15 18l2.9-1.1z"/>',football:'<path d="m12 3 6 3 3 6-3 6-6 3-6-3-3-6 3-6z"/><path d="m12 8 3 2v4l-3 2-3-2v-4z"/>',crown:'<path d="m2 8 5 4 5-7 5 7 5-4-2 12H4zM4 22h16"/>',music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',check:'<path d="m5 12 4 4L19 6"/>',circle:'<circle cx="12" cy="12" r="9"/>',activity:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',layers:'<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',trash:'<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',pause:'<path d="M8 5v14M16 5v14"/>',play:'<path d="m7 4 13 8-13 8z"/>',ban:'<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',plus:'<path d="M12 5v14M5 12h14"/>',briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2"/>',arrowRight:'<path d="M5 12h14M13 6l6 6-6 6"/>',arrowDown:'<path d="M12 5v14m-7-7 7 7 7-7"/>',arrowUpRight:'<path d="M7 17 17 7M7 7h10v10"/>',arrowLeft:'<path d="M19 12H5m6 6-6-6 6-6"/>',trendingUp:'<path d="M3 17 9 11l4 4 8-9m-6 0h6v6"/>',trendingDown:'<path d="M3 7l6 6 4-4 8 9m-6 0h6v-6"/>',share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/>',lock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',userPlus:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>',gift:'<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',building:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M8 10h.01M16 10h.01M12 10h.01M8 14h.01M16 14h.01M12 14h.01"/>'
};
function icon(name,size=18){return `<svg class="cx-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.circle}</svg>`;}
function navButton(page,iconName,label){return `<button class="nav-btn ${state.page===page?'active':''}" data-page="${page}"><span class="nav-icon">${icon(iconName,17)}</span>${label}</button>`;}
function brand(){return `<a href="#home" class="brand" data-page="landing" aria-label="CampusX home"><img class="brand-symbol" src="assets/campusx.svg" alt=""><span>Campus<span class="brand-x">X</span></span></a>`;}
const MOBILE_ONBOARD_KEY='cx_mobile_onboarded_v1';
function isMobileOnboardViewport(){return window.innerWidth<=900||Boolean(window.matchMedia&&window.matchMedia('(max-width: 900px)').matches);}
function mobileOnboardingPage(){
  const step=Math.max(0,Math.min(4,Number(state.mobileOnboardStep||0)));
  const slides=[
    {
      badge:'01 / 05 · CAMPUS EXCHANGE',
      tone:'is-emerald',
      title:'Predict what happens<br>on campus next.',
      copy:'Back YES or NO outcomes on student elections, inter-college sports, and campus events in Naira.',
      visual:`<div class="cx-ob2-showcase"><div class="cx-ob2-float-top"><span>${icon('trophy',13)} Sports</span><span>${icon('shield',13)} Elections</span><span>${icon('chart',13)} Debates</span></div><div class="cx-ob2-card cx-ob2-market"><div class="cx-ob2-mhead"><span class="cx-ob2-live"><i class="cx-mk-dot"></i> OPEN MARKET</span><b>₦100 Payout</b></div><strong>Who will win the SUG Presidential Election?</strong><div class="cx-ob2-odds"><div class="y"><span>YES</span><b>₦75</b></div><div class="n"><span>NO</span><b>₦25</b></div></div><div class="cx-ob2-pbar"><span style="width:75%"></span></div></div><div class="cx-ob2-float-bot"><span>${icon('wallet',14)}</span><b>Shares trade from ₦1 – ₦99</b></div></div>`
    },
    {
      badge:'02 / 05 · COLLEGE RIVALRY',
      tone:'is-teal',
      title:'Compete across<br>every college.',
      copy:'Follow college standings, climb the CampusX leaderboard, and track your win rate.',
      visual:`<div class="cx-ob2-showcase"><div class="cx-ob2-card cx-ob2-board"><div class="cx-ob2-bhead"><span>COLLEGE STANDINGS</span><b>LIVE</b></div><div class="cx-ob2-brow top"><span>#1</span><strong>COLPHYS</strong><b>78% win</b></div><div class="cx-ob2-brow"><span>#2</span><strong>COLERM</strong><b>71% win</b></div><div class="cx-ob2-brow"><span>#3</span><strong>COLENG</strong><b>66% win</b></div></div><div class="cx-ob2-float-bot"><span>${icon('users',14)}</span><b>Verified campus traders</b></div></div>`
    },
    {
      badge:'03 / 05 · LIVE SHARES',
      tone:'is-cyan',
      title:'Watch live shares move.<br>Sell shares anytime.',
      copy:'Track real-time probability charts as demand shifts, or sell early before a market closes.',
      visual:`<div class="cx-ob2-showcase"><div class="cx-ob2-card cx-ob2-chartcard"><div class="cx-ob2-chead"><div><small>LIVE SHARE PRICE</small><strong>₦64.00</strong></div><span class="cx-ob2-up">${icon('trendingUp',13)} +18%</span></div><div class="cx-ob2-svg">${chartSvg([38,42,41,47,52,50,58,64],'#34d399',true)}</div><div class="cx-ob2-cfoot"><span>Entry ₦38</span><b>10 sh → ₦1,000</b></div></div></div>`
    },
    {
      badge:'04 / 05 · PIN-LOCKED WALLET',
      tone:'is-indigo',
      title:'Fast Naira wallet,<br>protected by PIN.',
      copy:'Fund your wallet via SquadCo, verify your Nigerian bank account name, and protect withdrawals with your 4-digit PIN.',
      visual:`<div class="cx-ob2-showcase"><div class="cx-ob2-card cx-ob2-wallet"><div class="cx-ob2-wtop"><span>CAMPUSX WALLET</span><b>4-DIGIT PIN</b></div><div class="cx-ob2-wbal">₦24,500.00</div><div class="cx-ob2-wfoot"><span>${icon('check',12)} SquadCo</span><span>${icon('shield',12)} Bank Verified</span></div></div><div class="cx-ob2-float-bot"><span>${icon('lock',14)}</span><b>Secured Naira deposits &amp; payouts</b></div></div>`
    },
    {
      badge:'05 / 05 · VERIFIED SETTLEMENT',
      tone:'is-emerald',
      title:'Clear rules.<br>Direct payouts.',
      copy:'Every market states its official source upfront. Winning shares settle at ₦100; voided markets refund 100%.',
      visual:`<div class="cx-ob2-showcase"><div class="cx-ob2-card cx-ob2-win"><span class="cx-ob2-winbadge">${icon('check',13)} RESULT CONFIRMED</span><div class="cx-ob2-winamt">+₦10,000.00</div><small>Credited straight to your CampusX wallet</small><div class="cx-ob2-winrow">${icon('shield',13)} Voided markets are 100% refunded</div></div></div>`
    }
  ];
  const s=slides[step];
  return `<section class="cx-mob-ob cx-ob2 ${s.tone}" id="cxMobOnboard" data-step="${step}">
    <div class="cx-ob2-hero">
      <header class="cx-mob-ob-top"><span class="cx-ob2-brand"><img src="assets/campusx.svg" alt=""><b>CampusX</b></span>${step<4?`<button type="button" class="cx-ob2-skip" data-mob-ob-skip>Skip</button>`:`<button type="button" class="cx-ob2-skip" data-mob-ob-done="login">Sign in</button>`}</header>
      <div class="cx-ob2-visual">${s.visual}</div>
    </div>
    <div class="cx-ob2-sheet">
      <div class="cx-ob2-copy">
        <span class="cx-ob2-kicker">${s.badge}</span>
        <h1>${s.title}</h1>
        <p>${s.copy}</p>
      </div>
      <footer class="cx-mob-ob-foot">
        <div class="cx-mob-ob-dots">${slides.map((_,i)=>`<button type="button" class="cx-mob-ob-dot ${i===step?'active':''}" data-mob-ob-dot="${i}" aria-label="Step ${i+1}"></button>`).join('')}</div>
        ${step<4?`<div class="cx-mob-ob-actions is-single">${step>0?`<button type="button" class="cx-mk-back" data-mob-ob-prev aria-label="Back">←</button>`:''}<button type="button" class="btn cx-mob-ob-next cx-mk-btn" data-mob-ob-next>Next ${icon('arrow',15)}</button></div>`:`<div class="cx-mob-ob-final"><button type="button" class="btn cx-mob-ob-next cx-mk-btn" data-mob-ob-done="register">Create free account ${icon('arrow',15)}</button><button type="button" class="cx-mk-signin-link" data-mob-ob-done="login">Already have an account? <b>Sign in</b></button></div>`}
      </footer>
    </div>
  </section>`;
}
function landing(){const liveTop=(typeof markets!=='undefined'&&Array.isArray(markets)?markets.filter(m=>m.status==='Open'):[]).slice(0,3);const heroLead=liveTop[0]||{title:'Who will win the SUG Presidential Election?',category:'Elections',college:'FUNAAB',outcomes:[{name:'YES',price:64},{name:'NO',price:36}],history:[48,51,55,54,59,62,64]};const heroO1=heroLead.outcomes?.[0]||{name:'YES',price:64};const heroO2=heroLead.outcomes?.[1]||{name:'NO',price:36};const heroMiniRows=liveTop.slice(1,3).map(m=>{const o1=m.outcomes?.[0]||{name:'YES',price:50};return `<button type="button" class="cx-lp-mini-row" data-page="register"><span><b>${esc(m.title)}</b><small>${esc(m.category||'Campus')} · ${esc(m.college||'Campus-wide')}</small></span><strong>₦${Number(o1.price)}</strong></button>`;}).join('');const previewCards=liveTop.length?liveTop.map((m,idx)=>{const o1=m.outcomes?.[0]||{name:'YES',price:50};const o2=m.outcomes?.[1]||{name:'NO',price:50};return `<article class="preview-market-card ${idx===1?'featured-preview':''}" data-page="register" style="cursor:pointer"><div class="preview-card-top"><span class="preview-category">${esc((m.category||'CAMPUS').toUpperCase())} · ${esc((m.college||'CAMPUS-WIDE').toUpperCase())}</span><span class="preview-status"><i></i> LIVE</span></div><h3>${esc(m.title)}</h3><p>${esc((m.description||'').slice(0,110))}${(m.description||'').length>110?'…':''}</p><div class="preview-choice-row"><div><small>${esc(o1.name)}</small><strong>${Number(o1.price)}%</strong><em>${money(o1.price)} / share</em></div><div><small>${esc(o2.name)}</small><strong>${Number(o2.price)}%</strong><em>${money(o2.price)} / share</em></div></div><div class="preview-price-bar"><span style="width:${Math.max(5,Math.min(95,Number(o1.price)||50))}%"></span></div></article>`;}).join(''):`<article class="preview-market-card"><div class="preview-card-top"><span class="preview-category">FUNAAB · STUDENT LIFE</span><span class="preview-status"><i></i> ELECTIONS</span></div><h3>Student elections</h3><p>Follow SUG races, college elections, and live candidate probabilities.</p></article><article class="preview-market-card featured-preview"><div class="preview-card-top"><span class="preview-category">COLLEGES · COMPETITIONS</span><span class="preview-status"><i></i> SPORTS</span></div><h3>College sports</h3><p>Back inter-college rivalries, football finals, and campus tournaments.</p></article><article class="preview-market-card"><div class="preview-card-top"><span class="preview-category">CAMPUS · CULTURE</span><span class="preview-status"><i></i> CULTURE</span></div><h3>Entertainment &amp; fashion</h3><p>Trade outcomes on campus awards, pageants, and cultural showcases.</p></article>`;return `
<div class="landing-shell" id="home">
 <div class="landing-frame">
  <header class="landing-nav">${brand()}
   <div class="landing-actions"><button class="tour-nav-link" data-action="tour">${icon('sparkles',15)} Take a tour</button><a class="login-link" href="#login" data-page="login">Log in</a><button class="btn" data-page="register">Get started ${icon('arrow',15)}</button></div><button class="landing-menu" data-action="landing-menu" aria-label="Open menu">${icon('menu',20)}</button><nav class="landing-mobile-links" id="landingMobile"><button data-action="tour">${icon('sparkles',16)} Take a tour</button><a href="#about" data-scroll="about">How it works</a><a href="#market-preview" data-scroll="market-preview">Markets</a><a href="#transparency" data-scroll="transparency">Trust &amp; rules</a><a href="#faq" data-scroll="faq">FAQs</a><button data-page="login">Log in</button><button data-page="register">Get started ${icon('arrow',15)}</button></nav>
  </header>
  <section class="landing-hero reference-hero is-no-phone">
   <div class="landing-copy reference-copy">
    <div class="landing-badge"><span class="dot"></span> CAMPUS PREDICTION MARKET</div>
    <h1>CampusX —<br><span>Trade your predictions.</span></h1>
    <p>Back YES or NO outcomes on student elections, college sports, and campus culture. Watch live probabilities move in real time and settle against official results.</p>
    <div class="hero-market-points"><span><b>01</b> Pick a market</span><span><b>02</b> Trade YES or NO</span><span><b>03</b> Settle on results</span></div>
    <div class="landing-cta"><button class="btn" data-page="register">Get started ${icon('arrow',15)}</button><button class="btn ghost" data-action="tour">Take a tour ${icon('sparkles',14)}</button><a class="btn text-link" href="#about" data-scroll="about">Learn more ${icon('arrowDown',16)}</a></div>
   </div>
  </section>
  <div class="hero-ticker" aria-label="CampusX market categories"><span class="ticker-label">MARKETS <i></i></span><span>Student Elections</span><span>College Sports</span><span>Campus Culture</span><span>Entertainment &amp; Fashion</span></div>
 </div>
</div>
<div class="landing-below">
 <section class="landing-section" id="about"><div class="landing-section-head"><div>
 <div class="eyebrow">01 — HOW A MARKET WORKS</div><h2>Predict outcomes.<br><span>Track live odds.</span></h2></div>
 <p>Every campus has moments everyone debates — elections, inter-college finals, and cultural awards. CampusX turns those moments into transparent YES / NO markets.</p></div><div class="landing-about-grid"><div class="landing-about-copy"><p style="margin:0 0 18px;color:var(--muted);line-height:1.7">Each share trades between ₦1 and ₦99 based on live market demand. Winning shares settle at ₦100 each once the official source confirms the outcome.</p><button class="btn" data-page="register">Create your account ${icon('arrow',15)}</button></div><div class="about-graphic about-market-card"><div class="about-market-top"><div><span class="market-live-dot"></span><span class="about-market-kicker">BINARY OUTCOMES</span></div><span class="about-market-chip">YES / NO</span></div><h3>Take a position on what happens</h3><p class="about-market-sub">Pick YES if you expect the event to happen, or NO if you expect it won’t.</p><div class="about-outcomes"><div class="about-outcome yes-outcome"><div class="outcome-head"><span>YES</span><strong>Event happens</strong></div><small>Pays ₦100 per share if confirmed</small><div class="outcome-foot"><span>YES share</span><b>Live price ₦1–₦99</b></div></div><div class="about-outcome no-outcome"><div class="outcome-head"><span>NO</span><strong>Does not happen</strong></div><small>Pays ₦100 per share if not confirmed</small><div class="outcome-foot"><span>NO share</span><b>Live price ₦1–₦99</b></div></div></div><div class="about-market-note"><span>${icon('chart',15)}</span> Sell anytime before close or hold until official settlement.</div></div></div></section>
 <section class="landing-section market-preview-section" id="market-preview"><div class="landing-section-head"><div><div class="eyebrow">02 — EXPLORE MARKETS</div><h2>Campus events.<br><span>One terminal.</span></h2></div><p>Follow the competitions, races, and campus moments that matter most.</p></div><div class="preview-market-grid">${previewCards}</div></section>
 <section class="landing-section" id="how"><div class="landing-section-head"><div><div class="eyebrow">03 — GETTING STARTED</div><h2>Four steps to<br><span>start trading.</span></h2></div><p>Simple onboarding with Wallet PIN security from your very first trade.</p></div><div class="landing-steps"><article class="landing-step"><span class="step-num">01 / JOIN</span><h3>Create account</h3><p>Sign up with your name, username, and email in under a minute.</p></article><article class="landing-step"><span class="step-num">02 / SECURE</span><h3>Set Wallet PIN</h3><p>Protect every deposit, trade, and withdrawal with your 4-digit PIN.</p></article><article class="landing-step"><span class="step-num">03 / TRADE</span><h3>Pick an outcome</h3><p>Review the market rules and buy YES or NO shares on your slip.</p></article><article class="landing-step"><span class="step-num">04 / SETTLE</span><h3>Track &amp; cash out</h3><p>Sell shares at live market prices or hold for official settlement.</p></article></div></section>
 <section class="landing-section trust-section" id="transparency"><div class="landing-section-head"><div><div class="eyebrow">04 — TRUST &amp; SECURITY</div><h2>Clear rules.<br><span>Verified outcomes.</span></h2></div><p>Every market lists its closing time, settlement criteria, and official source upfront.</p></div><div class="trust-grid"><article class="trust-card"><span>01</span><div><h3>Published resolution rules</h3><p>Read the exact question and official result source before taking any position.</p></div></article><article class="trust-card"><span>02</span><div><h3>PIN-protected wallet</h3><p>Every trade, deposit, and withdrawal requires your 4-digit Wallet PIN with lockout protection.</p></div></article><article class="trust-card"><span>03</span><div><h3>Risk awareness</h3><p>Share prices move with demand and positions can lose value. Trade responsibly.</p></div></article></div></section>
 <section class="landing-section landing-faq" id="faq"><div class="landing-section-head"><div><div class="eyebrow">05 — FAQS</div><h2>Questions, <span>answered.</span></h2></div><p>Quick answers on how CampusX markets and wallets work.</p></div><div class="faq-list"><details class="faq-item"><summary>What is CampusX?<span>+</span></summary><p>CampusX is a campus prediction market where students trade YES or NO shares on elections, sports, and campus events.</p></details><details class="faq-item"><summary>How much does a winning share pay?<span>+</span></summary><p>Each winning share settles at ₦100 once the official source confirms the outcome. You can also sell shares earlier at the live market price.</p></details><details class="faq-item"><summary>Why do I need a 4-digit Wallet PIN?<span>+</span></summary><p>Your Wallet PIN protects your account on every buy, sell, deposit, and withdrawal so no transaction can proceed without your confirmation.</p></details><details class="faq-item"><summary>How are markets resolved?<span>+</span></summary><p>Markets are settled strictly against the official source and resolution criteria published on the market detail page.</p></details></div></section>
 <section class="landing-section"><div class="landing-cta-panel"><div class="eyebrow">READY TO START?</div><h2>Trade what happens<br>on campus <span>next.</span></h2><p>Create your free CampusX account and explore live campus markets today.</p><div class="landing-final-actions"><button class="btn" data-page="register">Join CampusX ${icon('arrow',15)}</button><button class="btn ghost" data-action="tour">Take the tour ${icon('sparkles',14)}</button></div></div></section>
</div>
<footer class="landing-footer"><div class="footer-inner"><div class="footer-grid"><div class="footer-brand">${brand()}<p class="footer-tagline">Campus event prediction markets built for live probabilities, transparent rules, and verified official outcomes.</p><div class="footer-pill"><span class="dot"></span> PIN-protected wallet · ₦ Naira</div></div><div class="footer-col"><strong>Platform</strong><a href="#about" data-scroll="about">How it works</a><a href="#market-preview" data-scroll="market-preview">Live markets</a><a href="#transparency" data-scroll="transparency">Trust &amp; security</a><a href="#faq" data-scroll="faq">FAQs</a></div><div class="footer-col"><strong>Account</strong><a href="#login" data-page="login">Sign in</a><a href="#register" data-page="register">Create account</a><a href="#tour" data-action="tour">Interactive tour</a></div><div class="footer-col"><strong>Support &amp; Legal</strong><a href="mailto:campusxofficial@gmail.com">campusxofficial@gmail.com</a><a href="#terms" data-action="auth-terms">Terms of participation</a><a href="#privacy" data-action="auth-privacy">Privacy notice</a></div></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} CampusX. All rights reserved.</span><span>Built for campus life · Participate responsibly</span></div></div></footer>`;}
function authPage(mode){
 const registering=mode==='register';
 const google=`<svg class="google-mark" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.88c-.58 2.96-2.26 5.48-4.72 7.18l7.62 5.91c4.45-4.11 7.2-10.16 7.2-17.56Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.89l-7.62-5.91c-2.12 1.42-4.84 2.27-8.28 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>`;
 const passwordField=(label,name,placeholder,autocomplete)=>`<div class="field"><div class="auth-password-label"><label>${label}</label>${name==='password'&&!registering?'<a href="#forgot" data-action="forgot-password">Forgot password?</a>':''}</div><div class="auth-input-wrap"><input type="password" name="${name}" required ${name==='password'?'minlength="8"':''} autocomplete="${autocomplete}" placeholder="${placeholder}" ${name==='password'?'data-password-input':''}><button class="auth-eye" type="button" data-toggle-password="${name}" aria-label="Show ${label.toLowerCase()}">${icon('eye',17)}</button></div></div>`;
 return `<div class="auth-screen auth-reference-layout"><section class="auth-visual"><div class="auth-brand-row">${brand()}<span class="auth-secure">${icon('shield',14)} CAMPUSX ACCOUNT</span></div><div class="auth-visual-main"><div class="auth-kicker"><span class="dot"></span> MADE FOR CAMPUS LIFE</div><h1>Stay close to<br>what <span>happens.</span></h1><p>Campus events. Your perspective. One place.</p><div class="auth-preview"><div class="auth-preview-top"><span>YOUR CAMPUSX</span><span class="auth-preview-live"><i></i> LIVE MARKETS</span></div><div class="auth-preview-title">Explore campus markets</div><div class="auth-preview-row"><div class="auth-preview-icon">${icon('crown',18)}</div><div><b>Mr FUNAAB 2026/27</b><small>Fashion · Campus-wide</small></div><strong>64 k</strong></div><div class="auth-preview-row"><div class="auth-preview-icon">${icon('chart',18)}</div><div><b>SUG Presidential Election</b><small>Election · FUNAAB</small></div><strong>58 k</strong></div><div class="auth-preview-bottom"><span>YES / NO positions</span><span>₦ Nigerian naira</span></div></div></div><div class="auth-visual-foot">© ${new Date().getFullYear()} CampusX</div></section><section class="auth-form-side"><div class="auth-box cx-auth-polished"><div class="auth-mobile-brand">${brand()}</div><div class="auth-form-kicker">${registering?'GET STARTED':'WELCOME BACK'}</div><div class="auth-mode-switch" role="tablist" aria-label="Account access"><button type="button" role="tab" aria-selected="${!registering}" class="${!registering?'active':''}" data-auth-mode="login">Sign in</button><button type="button" role="tab" aria-selected="${registering}" class="${registering?'active':''}" data-auth-mode="register">Create account</button></div><h2>${registering?'Create your account':'Welcome back'}</h2><p>${registering?'A better way to follow what happens on campus.':'Sign in to continue to your CampusX account.'}</p><form id="authForm" data-mode="${mode}" novalidate>${registering?`<div class="field"><label>Full name</label><div class="auth-input-wrap"><input name="name" required autocomplete="name" placeholder="Enter your full name">${icon('user',17)}</div></div><div class="field"><label>Username</label><div class="auth-input-wrap"><input name="username" required autocomplete="username" placeholder="Choose a username">${icon('at',17)}</div></div><div class="field"><label>Email address</label><div class="auth-input-wrap"><input type="email" name="email" required autocomplete="email" placeholder="name@example.com">${icon('mail',17)}</div></div><div class="field"><label>Phone number <span class="auth-optional">OPTIONAL</span></label><div class="auth-input-wrap"><input type="tel" name="phone" autocomplete="tel" placeholder="e.g. 080 1234 5678">${icon('phone',17)}</div></div>`:`<div class="field"><label>Email or username</label><div class="auth-input-wrap"><input name="identity" required autocomplete="username" placeholder="Enter email or username">${icon('user',17)}</div></div>`}${passwordField('Password','password',registering?'Create a strong password':'Enter your password',registering?'new-password':'current-password')}${registering?`<div class="auth-strength" id="passwordStrength"><div class="auth-strength-track"><i></i><i></i><i></i><i></i></div><small>Use at least 8 characters with a number and symbol.</small></div>${passwordField('Confirm password','confirmPassword','Enter your password again','new-password')}<div class="field"><label>Department <span class="auth-optional">OPTIONAL</span></label><div class="auth-input-wrap"><input name="department" placeholder="Your department">${icon('building',17)}</div></div><div class="field"><label>Referral code <span class="cx-auth-bonus">₦100 BONUS</span></label><div class="auth-input-wrap"><input name="referralCode" value="${esc((()=>{try{return localStorage.getItem('cx_pending_ref')||'';}catch{return '';}})())}" placeholder="Friend's username or user ID">${icon('gift',17)}</div></div><label class="auth-check"><input type="checkbox" name="terms" required><span>I agree to the <a href="#terms" data-action="auth-terms">Terms</a> and <a href="#privacy" data-action="auth-privacy">Privacy Policy</a>.</span></label>`:`<div class="auth-login-options"><span>Use your registered email or username</span></div>`}<button class="btn auth-submit" type="submit">${registering?'Create account':'Sign in'} <span>${icon('arrow',16)}</span></button></form><div class="auth-divider"><span>OR CONTINUE WITH</span></div><button type="button" class="btn secondary auth-google" data-action="google-auth">${google} Continue with Google</button><div class="auth-switch">${registering?'Already have an account?':'New to CampusX?'} <button type="button" data-auth-mode="${registering?'login':'register'}">${registering?'Sign in':'Create account'}</button></div><div class="auth-terms">Protected with secure account access.</div></div></section></div>`;
}
function sidebar(){const grp=(title,open,items)=>`<details class="cx-nav-details" ${open?'open':''}><summary class="nav-caption cx-nav-summary">${title}</summary><nav class="nav-group">${items}</nav></details>`;return `<aside class="sidebar ${state.mobileNav?'open':''}" id="sidebar"><div class="sidebar-head">${brand()}<div class="school-switch"><span class="school-logo">${esc(initials(currentUser.name))}</span><span><strong>${esc(currentUser.name)}</strong><small>@${esc(currentUser.username)}</small></span></div></div><div class="sidebar-nav-scroll"><nav class="nav-group" style="margin-bottom:10px">${navButton('overview','home','Overview')}</nav>${grp('MARKETS & TRADING',true,`${navButton('markets','chart','Discover markets')}${navButton('watchlist','sparkles','Watchlist')}${navButton('positions','receipt','My positions')}${navButton('resolutions','check','Results & resolutions')}`)}${grp('WALLET & ACTIVITY',false,`${navButton('wallet','wallet','Wallet')}${navButton('transactions','arrow','Transactions')}${navButton('alerts','bell','Price alerts')}`)}${grp('COMMUNITY',false,`${navButton('calendar','activity','Event calendar')}${navButton('leaderboard','crown','Leaderboard')}${navButton('community','users','Community')}${navButton('support','message','Support & disputes')}`)}${grp('CATEGORIES',false,[['Campus','sparkles'],['Elections','users'],['Sports','football'],['Entertainment','music'],['Fashion','crown']].map(([c,i])=>`<button class="nav-btn" data-filter-category="${c}"><span class="nav-icon">${icon(i,17)}</span>${c}</button>`).join(''))}${grp('YOUR ACCOUNT',false,`${navButton('suggestion','sparkles','Suggest a market')}${navButton('profile','users','Profile')}${navButton('settings','shield','Settings')}${navButton('notifications','bell','Notifications')}${navButton('security','shield','Security')}${navButton('help','message','Help centre')}`)}${isAdmin()?`<nav class="nav-group" style="margin-bottom:8px">${navButton('admin','receipt','Admin console')}</nav>`:''}</div><div class="sidebar-user"><span class="avatar">${esc(initials(currentUser.name))}</span><span><strong>${esc(currentUser.name)}</strong><small>${isAdmin()?'Administrator':'Campus member'}</small></span></div></aside>`;}
function unreadNotifications(){return notifications.filter(n=>(!n.userIds||n.userIds.includes(currentUser?.id))&&!(n.readBy||[]).includes(currentUser?.id));}
function topbar(){const unread=unreadNotifications().length;return `<header class="topbar"><button class="icon-btn mobile-menu" data-action="menu" aria-label="Open navigation">${icon('menu',19)}</button><div class="crumb"><strong>${esc(currentUser.name)}</strong> / ${esc(pageLabel(state.page))}</div><div class="topbar-actions"><span class="cx-sync-pill" id="cxSyncPill" title="Live market sync active"><i class="terminal-live-dot"></i><span>Live</span></span><button class="icon-btn" data-action="theme" title="Toggle theme (T)" aria-label="Toggle theme">${icon(state.theme==='dark'?'sun':'moon',17)}</button><button class="icon-btn notification-bell" data-action="notifications" title="Notifications" aria-label="Notifications">${icon('bell',17)}${unread?`<i>${unread>9?'9+':unread}</i>`:''}</button><button class="top-avatar" data-page="profile" title="Profile">${esc(initials(currentUser.name))}</button></div></header>`;}
function pageLabel(page){return ({landing:'Home',login:'Sign in',register:'Create account',welcome:'Welcome',overview:'Overview',markets:'Markets',market:'Market details',watchlist:'Watchlist',calendar:'Event calendar',leaderboard:'Leaderboard',community:'Community',alerts:'Price alerts',support:'Support & disputes',resolutions:'Results & resolutions',positions:'My positions',wallet:'Wallet',transactions:'Transactions',suggestion:'Market suggestion',profile:'Profile',settings:'Settings',notifications:'Notifications',security:'Security centre',privacy:'Privacy & account',help:'Help centre',policies:'Rules & policies',admin:'Admin console',activity:'Activity'})[page]||'Overview';}
function pageHead(kicker,title,description,action=''){return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;}
function stats(items){return `<div class="grid stats-grid">${items.map(x=>`<article class="panel"><div class="stat-label">${x[0]}</div><div class="stat-value">${x[1]}</div><div class="stat-note">${x[2]}</div></article>`).join('')}</div>`;}
function computeClientMomentum(prices){
 const arr=(Array.isArray(prices)&&prices.length?prices:[50]).map(Number);
 if(arr.length<2)return {regime:'Neutral',vol:0};
 const af=2/6,as=2/13;let ef=arr[0],es=arr[0],sq=0;
 for(let i=1;i<arr.length;i++){ef=af*arr[i]+(1-af)*ef;es=as*arr[i]+(1-as)*es;const d=arr[i]-arr[i-1];sq+=d*d;}
 const vol=Math.sqrt(sq/(arr.length-1));
 const sp=ef-es;
 return {regime:sp>0.5?'Bullish':sp<-0.5?'Bearish':'Neutral',vol:Number(vol.toFixed(2))};
}
function chartSvg(values,color,compact=false,mode=''){
 const raw=(Array.isArray(values)&&values.length?values:[50]).map(v=>Number(v)||50);
 const series=raw.length===1?[raw[0],raw[0]]:raw;
 const lo=Math.max(0,Math.min(...series)-4),hi=Math.min(100,Math.max(...series)+4),span=Math.max(1,hi-lo);
 if(compact){
  const w=240,h=68,lPad=4,rPad=8,tPad=8,bPad=8,plotW=w-lPad-rPad,plotH=h-tPad-bPad;
  const toX=i=>lPad+i*plotW/Math.max(1,series.length-1);
  const toY=v=>tPad+plotH-((v-lo)/span)*plotH;
  const coords=series.map((v,i)=>[toX(i),toY(v)]);
  let d=`M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
  for(let i=0;i<coords.length-1;i++){const [x0,y0]=coords[i],[x1,y1]=coords[i+1],mx=((x0+x1)/2).toFixed(1);d+=` C ${mx} ${y0.toFixed(1)}, ${mx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;}
  const lx=coords[coords.length-1][0],ly=coords[coords.length-1][1],gid='cxSp'+Math.random().toString(36).slice(2,8);
  const area=`${d} L ${lx.toFixed(1)} ${(tPad+plotH).toFixed(1)} L ${lPad} ${(tPad+plotH).toFixed(1)} Z`;
  const baseY=toY(series[0]).toFixed(1);
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="cx-stock-svg"><defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".32"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><line x1="${lPad}" y1="${baseY}" x2="${w-rPad}" y2="${baseY}" stroke="currentColor" stroke-opacity=".1" stroke-dasharray="2 3"/><path d="${area}" fill="url(#${gid})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5.5" fill="${color}" fill-opacity=".22"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.6" fill="${color}"/></svg>`;
 }
 const chartMode=mode||state?.chartMode||'area';
 const w=640,h=228,lPad=10,rPad=58,tPad=28,bPad=22;
 const plotW=w-lPad-rPad,plotH=h-tPad-bPad;
 const toX=i=>lPad+i*plotW/Math.max(1,series.length-1);
 const toY=v=>tPad+plotH-((v-lo)/span)*plotH;
 const coords=series.map((v,i)=>[toX(i),toY(v)]);
 let smoothD=`M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
 for(let i=0;i<coords.length-1;i++){
  const [x0,y0]=coords[i],[x1,y1]=coords[i+1];
  const mx=((x0+x1)/2).toFixed(1);
  smoothD+=` C ${mx} ${y0.toFixed(1)}, ${mx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
 }
 const ema5=[];let e5=series[0];const k5=2/6;
 const ema12=[];let e12=series[0];const k12=2/13;
 series.forEach((v,i)=>{
  e5=i===0?v:v*k5+e5*(1-k5);ema5.push([toX(i),toY(e5)]);
  e12=i===0?v:v*k12+e12*(1-k12);ema12.push([toX(i),toY(e12)]);
 });
 const buildCurve=pts=>{let p=`M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;for(let i=0;i<pts.length-1;i++){const [x0,y0]=pts[i],[x1,y1]=pts[i+1],mx=((x0+x1)/2).toFixed(1);p+=` C ${mx} ${y0.toFixed(1)}, ${mx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;}return p;};
 const ema5D=buildCurve(ema5),ema12D=buildCurve(ema12);
 const lastVal=series[series.length-1],firstVal=series[0],hiVal=Math.max(...series),loVal=Math.min(...series);
 const deltaPct=firstVal>0?((lastVal-firstVal)/firstVal)*100:0;
 const deltaStr=`${deltaPct>=0?'+':''}${deltaPct.toFixed(1)}%`;
 const lastX=coords[coords.length-1][0],lastY=coords[coords.length-1][1],baseY=toY(firstVal);
 const areaD=`${smoothD} L ${lastX.toFixed(1)} ${(tPad+plotH).toFixed(1)} L ${lPad} ${(tPad+plotH).toFixed(1)} Z`;
 const gid='cxCg'+Math.random().toString(36).slice(2,8);
 const ticks=[hi,lo+span*0.66,lo+span*0.33,lo];
 const grid=ticks.map(t=>{const y=toY(t).toFixed(1);return `<line x1="${lPad}" y1="${y}" x2="${w-rPad}" y2="${y}" stroke="currentColor" stroke-opacity=".12" stroke-dasharray="3 5"/><text x="${w-rPad+6}" y="${Number(y)+3.5}" fill="currentColor" fill-opacity=".86" font-size="10" font-weight="700" font-family="Manrope,sans-serif">₦${Math.round(t)}</text>`;}).join('');
 // Volume / Momentum bars at bottom
 const volBars=series.map((v,i)=>{
  const prev=series[Math.max(0,i-1)],chg=Math.abs(v-prev)+1.5;
  const bh=Math.min(26,Math.max(4,chg*2.4));
  const bw=Math.max(3,Math.min(12,(plotW/Math.max(4,series.length))*0.52));
  const bx=(toX(i)-bw/2).toFixed(1),by=(tPad+plotH-bh).toFixed(1);
  const up=v>=prev;
  return `<rect x="${bx}" y="${by}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="1.5" fill="${up?'#10b981':'#ef4444'}" fill-opacity=".22"/>`;
 }).join('');
 // Candlesticks if mode === 'candles'
 const candles=chartMode==='candles'?series.map((v,i)=>{
  const open=series[Math.max(0,i-1)],close=v;
  const cHi=Math.min(99,Math.max(open,close)+1.6),cLo=Math.max(1,Math.min(open,close)-1.6);
  const x=toX(i),bw=Math.max(5,Math.min(14,(plotW/Math.max(4,series.length))*0.56));
  const yTop=toY(Math.max(open,close)),yBot=toY(Math.min(open,close)),bh=Math.max(3,yBot-yTop);
  const up=close>=open,col=up?'#10b981':'#ef4444';
  return `<line x1="${x.toFixed(1)}" y1="${toY(cHi).toFixed(1)}" x2="${x.toFixed(1)}" y2="${toY(cLo).toFixed(1)}" stroke="${col}" stroke-width="1.4"/><rect x="${(x-bw/2).toFixed(1)}" y="${yTop.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${col}"/>`;
 }).join(''):'';
 // Resistance / Support subtle lines
 const resY=toY(hiVal).toFixed(1),supY=toY(loVal).toFixed(1);
 const xLabels=[0,Math.floor((series.length-1)/2),series.length-1].filter((v,i,a)=>a.indexOf(v)===i).map(idx=>`<text x="${toX(idx).toFixed(1)}" y="${h-5}" text-anchor="${idx===0?'start':idx===series.length-1?'end':'middle'}" fill="currentColor" fill-opacity=".8" font-size="9.5" font-weight="700" font-family="Manrope,sans-serif">${idx===0?'Start':idx===series.length-1?'Now':`T-${series.length-1-idx}`}</text>`).join('');
 return `<div class="cx-adv-chart-wrap" data-cx-chart="1" data-series="${esc(JSON.stringify(series))}" data-color="${esc(color)}" data-lpad="${lPad}" data-rpad="${rPad}" data-tpad="${tPad}" data-bpad="${bPad}" data-w="${w}" data-h="${h}" data-lo="${lo}" data-span="${span}"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="cx-stock-svg"><defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".34"/><stop offset=".82" stop-color="${color}" stop-opacity=".04"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${grid}<line x1="${lPad}" y1="${resY}" x2="${w-rPad}" y2="${resY}" stroke="#10b981" stroke-opacity=".28" stroke-dasharray="2 4"/><line x1="${lPad}" y1="${supY}" x2="${w-rPad}" y2="${supY}" stroke="#ef4444" stroke-opacity=".28" stroke-dasharray="2 4"/><line x1="${lPad}" y1="${baseY.toFixed(1)}" x2="${w-rPad}" y2="${baseY.toFixed(1)}" stroke="${color}" stroke-opacity=".3" stroke-dasharray="4 4"/>${volBars}${chartMode==='candles'?candles:`<path d="${areaD}" fill="url(#${gid})"/><path d="${ema12D}" fill="none" stroke="#818cf8" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="3 3"/><path d="${ema5D}" fill="none" stroke="${color}" stroke-opacity=".6" stroke-width="1.5" stroke-dasharray="4 4"/><path d="${smoothD}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`}<rect x="${lPad}" y="2" width="58" height="18" rx="6" fill="${color}"/><text x="${lPad+29}" y="14" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="800" font-family="Manrope,sans-serif">${deltaStr}</text><text x="${lPad+68}" y="14" fill="currentColor" fill-opacity=".86" font-size="10" font-weight="700" font-family="Manrope,sans-serif">H ₦${Math.round(hiVal)} · L ₦${Math.round(loVal)} · EMA5/12</text><line class="cx-xhair-v" x1="0" y1="${tPad}" x2="0" y2="${tPad+plotH}" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="3 3" visibility="hidden"/><line class="cx-xhair-h" x1="${lPad}" y1="0" x2="${w-rPad}" y2="0" stroke="currentColor" stroke-opacity=".25" stroke-dasharray="3 3" visibility="hidden"/><circle class="cx-xhair-dot" cx="0" cy="0" r="4.5" fill="${color}" stroke="#fff" stroke-width="1.5" visibility="hidden"/><circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="9" fill="${color}" fill-opacity=".2" class="cx-chart-live-ring"/><circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.8" fill="${color}"/><rect x="${w-rPad+3}" y="${Math.max(2,Math.min(h-18,lastY-9)).toFixed(1)}" width="52" height="18" rx="6" fill="${color}"/><text x="${w-rPad+29}" y="${(Math.max(2,Math.min(h-18,lastY-9))+12.5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="800" font-family="Manrope,sans-serif">₦${Math.round(lastVal)}</text>${xLabels}</svg><div class="cx-chart-hud" hidden></div></div>`;
}
function marketTrend(m){if(m.lastMove==='up'||m.lastMove==='down')return m.lastMove;const h=m.history||[m.outcomes[0].price];return h[h.length-1]>=h[Math.max(0,h.length-2)]?'up':'down';}
function marketOrderFlow(m){
 const byOutcome=(m.outcomes||[]).map(o=>({name:o.name,amount:0,shares:0,orders:0,users:new Set()}));
 positions.forEach(position=>(position.selections||[]).forEach(sel=>{
  if(sel.marketId!==m.id)return;
  const row=byOutcome.find(x=>x.name===sel.selection);if(!row)return;
  const shares=Math.max(0,Number(sel.shares)||0),amount=Math.max(0,Number(sel.cost??((Number(sel.price)||0)*shares))||0);
  row.amount+=amount;row.shares+=shares;row.orders+=1;row.users.add(position.userId);
 }));
 const totalAmount=byOutcome.reduce((n,x)=>n+x.amount,0),totalShares=byOutcome.reduce((n,x)=>n+x.shares,0);
 const totalUsers=new Set(byOutcome.flatMap(x=>[...x.users])).size;
 return {outcomes:byOutcome.map(x=>({...x,userCount:x.users.size,users:undefined})),totalAmount,totalShares,totalUsers,totalOrders:byOutcome.reduce((n,x)=>n+x.orders,0)};
}
function updateMarketDemandPrice(m,step=.22){
 if(!m||m.status!=='Open'||!Array.isArray(m.outcomes)||m.outcomes.length<2)return false;
 if(m.temporaryPriceUntil&&Date.now()<Number(m.temporaryPriceUntil))return false;
 if(m.temporaryPriceUntil&&Date.now()>=Number(m.temporaryPriceUntil)){m.temporaryPriceUntil=null;m.temporaryPriceSetAt=null;m.temporaryPriceDuration=null;m.temporaryPriceBy=null;}
 const flow=marketOrderFlow(m);m.orderFlow=flow;
 const before=m.outcomes.map(o=>Number(o.price)||1);
 // Transparent demand pricing: 70% paid amount, 30% unique participants.
 // The price engine is deliberately outcome-neutral; it does not target an operator profit.
 const totalAmount=Math.max(0,flow.totalAmount||0),totalUsers=Math.max(0,flow.totalUsers||0);
 const hasDemand=totalAmount>0&&totalUsers>0;
 const amountWeight=.70,userWeight=.30;
 const liquidity=Math.max(25000,Number(m.liquidityParameter)||75000);
 const depth=hasDemand?totalAmount/(totalAmount+liquidity):0;
 const participation=hasDemand?totalUsers/(totalUsers+18):0;
 const confidence=hasDemand?Math.min(.62,.08+.42*depth+.12*participation):.45;
 const reference=m.referencePrices?.length===m.outcomes.length?m.referencePrices:before.slice();
 m.referencePrices=reference.slice();
 const demandShares=m.outcomes.map((o,i)=>{
   const f=flow.outcomes[i]||{amount:0,userCount:0};
   if(hasDemand){
     const a=Math.max(0,f.amount)/totalAmount;
     const u=Math.max(0,f.userCount)/Math.max(1,totalUsers);
     const baseShare=amountWeight*a+userWeight*u;
     // Creator-protective spread: popular outcomes carry a slight upward bias (+1.5%)
     // with a small live sentiment oscillation so charts tick without giving users cheap dips.
     const creatorBias=baseShare>(1/m.outcomes.length)?0.015:-0.015/(Math.max(1,m.outcomes.length-1));
     const microOsc=(Math.random()-0.46)*0.04;
     return Math.max(.02,baseShare+creatorBias+microOsc);
   }
   // Idle-market sentiment: subtle creator-favorable micro-oscillation keeps open markets
   // ticking every 3 seconds while avoiding large user-exploitable swings.
   const base=Math.max(.02,before[i]/100);
   const creatorTilt=base>=0.5?0.008:-0.008;
   const pulse=base+creatorTilt+(Math.random()-0.48)*0.06;
   return Math.max(.02,pulse);
 });
 const shareTotal=demandShares.reduce((a,b)=>a+b,0)||1;
 for(let i=0;i<demandShares.length;i++)demandShares[i]/=shareTotal;
 const targetRaw=demandShares.map((share,i)=>reference[i]*(1-confidence)+(100*share)*confidence);
 const targetSum=targetRaw.reduce((a,b)=>a+b,0)||100;
 const targets=targetRaw.map(v=>v*100/targetSum);
 // Risk controls: reduce sensitivity in thin markets and when one outcome dominates.
 const concentration=Math.max(...demandShares);
 const concentrationDamp=concentration>.82?.55:concentration>.68?.75:1;
 const effectiveStep=Math.max(.06,Math.min(.18,Number(step)||.14))*concentrationDamp*(.55+.45*depth);
 const raw=targets.map((target,i)=>before[i]+(target-before[i])*effectiveStep);
 // Clamp per-tick movement to 1 pt max (reduced volatility) and keep total probability 100%.
 const maxStep=Math.min(1,Number(m.maxPriceMovePerTick)||1);
 const bounded=raw.map((v,i)=>Math.max(before[i]-maxStep,Math.min(before[i]+maxStep,v)));
 const floors=bounded.map(v=>Math.max(1,Math.min(99,v)));
 const sum=floors.reduce((a,b)=>a+b,0)||100;
 const scaled=floors.map(v=>v*100/sum);
 const next=[];let remaining=100;
 scaled.forEach((v,i)=>{if(i===scaled.length-1){next.push(remaining);return;}const min=1,max=remaining-(scaled.length-i-1);const n=Math.max(min,Math.min(max,Math.round(v)));next.push(n);remaining-=n;});
 // Ensure a visible 1-pt creator-favorable tick every 3s if rounding produced no change.
 if(!next.some((v,i)=>v!==before[i])&&next.length>=2){
   let leadIdx=0;
   if(hasDemand){
     let maxAmt=-1;
     flow.outcomes.forEach((f,i)=>{if((f?.amount||0)>maxAmt){maxAmt=f.amount;leadIdx=i;}});
   }else{
     leadIdx=Math.random()<0.6?0:Math.floor(Math.random()*next.length);
   }
   const dir=next[leadIdx]<98&&(Math.random()<0.62||next[leadIdx]<=2)?1:-1;
   const otherIdx=(leadIdx+1)%next.length;
   if(next[leadIdx]+dir>=1&&next[leadIdx]+dir<=99&&next[otherIdx]-dir>=1&&next[otherIdx]-dir<=99){
     next[leadIdx]+=dir;
     next[otherIdx]-=dir;
   }
 }
 m.outcomes.forEach((o,i)=>o.price=next[i]);
 m.lastMove=next[0]>before[0]?'up':next[0]<before[0]?'down':(m.lastMove||'flat');
 m.history=m.history||[before[0]];
 if(next.some((v,i)=>v!==before[i])){m.history.push(next[0]);m.history=m.history.slice(-48);}
 m.outcomeHistory=m.outcomeHistory||{};
 m.outcomes.forEach((o,i)=>{const hist=m.outcomeHistory[o.name]||(m.outcomeHistory[o.name]=[before[i]]);if(o.price!==before[i])hist.push(o.price);m.outcomeHistory[o.name]=hist.slice(-48);});
 m.volume=Math.round(totalAmount);m.lastDemandUpdate=today();
 m.pricingModel={amountWeight,userWeight,liquidity,confidence,concentration,maxMovePerTick:maxStep,updatedAt:Date.now()};
 return next.some((v,i)=>v!==before[i]);
}

function miniChart(m){const values=m.history||[m.outcomes[0].price];return `<div class="market-chart" data-market-mini-chart="${esc(m.id)}">${chartSvg(values,marketTrend(m)==='up'?'#20b486':'#e05252',true)}</div>`;}
function closingBadge(closeDate){if(!closeDate)return '';const ms=new Date(closeDate+'T23:59:59Z').getTime()-Date.now();if(ms<=0||ms>172800000)return '';const hrs=Math.max(1,Math.floor(ms/3600000));return `<span class="cx-closing-badge ${hrs<=6?'urgent':''}">⏱ ${hrs}h left</span>`;}
function collegeMonogram(college){const c=String(college||'').trim();if(!c||/all colleges|campus-wide|inter-college/i.test(c))return '';return `<span class="cx-college-badge">${esc(c.slice(0,8).toUpperCase())}</span>`;}
function categoryIconName(cat){const c=String(cat||'').toLowerCase();if(c.includes('sport'))return 'trophy';if(c.includes('elect'))return 'shield';if(c.includes('academ')||c.includes('debate'))return 'sparkles';if(c.includes('fashion')||c.includes('entertain'))return 'star';return 'flame';}
function marketCard(m){const isTwo=m.outcomes.length===2;const isMany=m.outcomes.length>3;const activePick=state.slip.find(p=>p.marketId===m.id)?.selection||'';const leadPct=isTwo?(m.outcomes.find(o=>o.name.toUpperCase()==='YES')?.probability??m.outcomes[0].probability??m.outcomes[0].price):0;const flow=marketOrderFlow(m);const catIcon=categoryIconName(m.category);const vol=Math.max(Number(m.volume)||0,flow.totalAmount);const volTxt=vol>=1000000?'₦'+(vol/1000000).toFixed(1)+'M':vol>=1000?'₦'+Math.round(vol/1000)+'K':'₦'+vol;const hist=m.history||[];const moveDelta=hist.length>1?Math.round(Number(m.outcomes[0]?.price??50)-Number(hist[0]??50)):0;const moveBadge=Math.abs(moveDelta)>=2?`<span class="cx-fc-move ${moveDelta>0?'up':'down'}">${moveDelta>0?'▲ +':'▼ '}${moveDelta}%</span>`:'';return `<article class="panel market-card cx-card-clean cx-fintech-card ${isMany?'is-multi-card':''}" data-market="${esc(m.id)}" data-cat="${esc(String(m.category||'').toLowerCase())}"><div class="cx-fc-accent" aria-hidden="true"></div><div class="market-top"><span class="cx-cat-pill">${icon(catIcon,12)} ${esc(m.category.toUpperCase())}</span>${collegeMonogram(m.college)}${moveBadge}<span class="cx-fc-spacer"></span><button class="market-watch-btn cx-top-ic" data-share-market="${esc(m.id)}" title="Copy market link" aria-label="Share market">${icon('share',15)}</button><button class="market-watch-btn cx-top-ic" data-watch-toggle="${esc(m.id)}" aria-label="Toggle watchlist">${isWatched(m.id)?'★':'☆'}</button><span class="market-status"><span class="dot"></span> ${esc(m.status)}</span></div><h3 class="cx-card-title">${esc(m.title)}</h3><p class="cx-card-desc">${esc(m.description)}</p>${miniChart(m)}${isMany?`<div class="cx-multi-pick-grid">${m.outcomes.slice(0,4).map(o=>`<button type="button" class="market-pick-btn cx-multi-pick-btn ${activePick===o.name?'active-pick':''}" data-pick="${esc(o.name)}" data-market-id="${esc(m.id)}" data-last-price="${o.price}"><span>${esc(o.name)}</span><strong>${formatOddsValue(o.price)}</strong></button>`).join('')}${m.outcomes.length>4?`<span class="cx-fc-more">+${m.outcomes.length-4} more outcomes</span>`:''}</div>`:`<div class="market-prices ${m.outcomes.length===3?'three':''}">${m.outcomes.map((o,i)=>`<div class="price-pill ${i===0?'yes':i===1?'no':''}" data-card-outcome="${i}" data-last-price="${o.price}"><b>${esc(o.name)} · ${Number(o.probability??o.price).toFixed(0)}%</b><small>${formatOddsValue(o.price)} / share</small></div>`).join('')}</div>`}${isTwo?`<div class="cx-prob-bar" aria-hidden="true"><span style="width:${Math.max(2,Math.min(98,leadPct))}%"></span></div>`:''}${isMany?'':`<div class="market-quick-picks ${isTwo?'':'multi'}">${m.outcomes.map((o,i)=>`<button type="button" class="market-pick-btn ${isTwo&&i===1?'no':''} ${activePick===o.name?'active-pick':''}" data-pick="${esc(o.name)}" data-market-id="${esc(m.id)}" data-last-price="${o.price}"><span>Pick ${esc(o.name)}</span><strong>${formatOddsValue(o.price)}</strong></button>`).join('')}</div>`}<div class="market-foot"><span>${icon('users',12)} ${flow.totalUsers} traders · ${volTxt}</span>${closingBadge(m.closeDate)||`<span>${icon('clock',12)} ${formatDate(m.closeDate)}</span>`}</div></article>`;}
function filteredMarkets(){const qf=state.quickFilter||'';const myCol=String(currentUser?.college||'').toLowerCase();const list=markets.filter(m=>{if(m.category==='Elections'||m.status!=='Open')return false;if(state.filter!=='All'&&m.category!==state.filter)return false;if(qf==='debate'&&!/debate|verbal clash/i.test(`${m.title} ${m.description}`))return false;if(qf==='closing'){const ms=new Date((m.closeDate||'')+'T23:59:59Z').getTime()-Date.now();if(!(ms>0&&ms<=172800000))return false;}if(qf==='college'&&myCol&&!`${m.title} ${m.college}`.toLowerCase().includes(myCol))return false;return (`${m.title} ${m.description} ${m.category} ${m.college}`).toLowerCase().includes(state.search.toLowerCase());});const mVol=m=>Math.max(Number(m.volume)||0,marketOrderFlow(m).totalAmount);if(state.marketSort==='closing')list.sort((a,b)=>new Date(a.closeDate)-new Date(b.closeDate));else list.sort((a,b)=>mVol(b)-mVol(a));return list;}
function emptyIllustration(kind){
 const paths={
  markets:'<circle cx="28" cy="28" r="14" stroke="currentColor" stroke-width="2.2"/><path d="m38 38 11 11" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M22 28h12M28 22v12" stroke="#10b981" stroke-width="2" stroke-linecap="round"/>',
  watchlist:'<path d="M32 10 38.2 22.6 52 24.6 42 34.3 44.4 48 32 41.5 19.6 48 22 34.3 12 24.6 25.8 22.6Z" stroke="#10b981" stroke-width="2.2" stroke-linejoin="round" fill="rgba(16,185,129,.12)"/>',
  positions:'<rect x="12" y="16" width="40" height="34" rx="8" stroke="currentColor" stroke-width="2.2"/><path d="M22 36l7-8 6 5 8-10" stroke="#10b981" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
 };
 return `<svg width="56" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true">${paths[kind]||paths.markets}</svg>`;
}
function marketGrid(){const list=filteredMarkets();if(list.length)return `<div class="grid market-grid" id="marketCards">${list.map(marketCard).join('')}</div>`;if(window.__cxSyncingMarkets)return `<div class="cx-logo-loader"><div class="cx-logo-ring"><img src="assets/campusx.svg" alt="CampusX"></div><small>Syncing live CampusX markets…</small></div><div class="grid market-grid" id="marketCards">${Array.from({length:6},()=>`<article class="panel market-card cx-skeleton-card" aria-hidden="true"><div class="cx-skel-line short"></div><div class="cx-skel-line title"></div><div class="cx-skel-line"></div><div class="cx-skel-pills"><div></div><div></div></div></article>`).join('')}</div>`;return `<div class="empty-state" id="marketCards"><div class="empty-icon">${emptyIllustration('markets')}</div><h3>No markets found</h3><p>Try another category or search term.</p><button class="btn secondary" data-action="clear-filter">Clear filters</button></div>`;}
function overviewPage(){
 const userPositions=positions.filter(p=>p.userId===currentUser.id);
 const openPositions=userPositions.filter(p=>positionStatus(p)==='Open');
 const bal=wallet[currentUser.id]?.balance||0;
 const activeMarkets=markets.filter(m=>m.status==='Open');
 const totalCommitted=openPositions.reduce((sum,p)=>sum+(Number(p.stake)||0),0);
 const featured=activeMarkets.slice().sort((a,b)=>Math.max(Number(b.volume)||0,marketOrderFlow(b).totalAmount)-Math.max(Number(a.volume)||0,marketOrderFlow(a).totalAmount)).slice(0,5);
 let lead=markets.find(m=>m.id===state.overviewMarketId);
 if(!lead || !activeMarkets.includes(lead)){lead=activeMarkets[0]||markets[0];state.overviewMarketId=lead?.id||'';write(OVERVIEW_MARKET_KEY,state.overviewMarketId);}
 const leadOutcome=lead?.outcomes?.[0];
 const chartValues=(lead?.outcomeHistory?.[leadOutcome?.name]||lead?.history||[leadOutcome?.price||50]).slice(-48);
 const chartTrend=chartValues.length>1?(chartValues.at(-1)>chartValues.at(-2)?'up':chartValues.at(-1)<chartValues.at(-2)?'down':'flat'):marketTrend(lead||{history:[1,2]});
 const chartColor=chartTrend==='down'?'#ef8b83':'#43d6a2';
 const marketCode=m=>{const c=String(m.college||'').replace(/[^A-Za-z0-9]/g,'').toUpperCase();if(c&&c!=='ALLCOLLEGES'&&c!=='CAMPUSWIDE'&&c!=='INTERCOLLEGE')return c.slice(0,6);return String(m.category||'MKT').slice(0,4).toUpperCase();};
 const tickerTape=activeMarkets.map(m=>{const yes=m.outcomes.find(o=>o.name==='YES')||m.outcomes[0];const hist=m.history||[yes.price];const delta=Number(yes.price)-Number(hist[0]??yes.price);const dir=delta>0?'up':delta<0?'down':'flat';return `<button type="button" class="cx-tape-item" data-market="${esc(m.id)}"><span class="cx-tape-sym">${esc(marketCode(m))}</span><strong class="cx-tape-price">₦${yes.price}</strong><span class="cx-tape-move ${dir}">${delta>0?'▲':delta<0?'▼':'•'} ${Math.abs(delta)}</span></button>`;}).join('');
 const marketRows=featured.map((m,i)=>{const yes=m.outcomes.find(o=>o.name==='YES')||m.outcomes[0];const no=m.outcomes.find(o=>o.name==='NO')||m.outcomes[1];const trend=marketTrend(m);const hist=m.history||[yes.price];const delta=Number(yes.price)-Number(hist[0]??yes.price);const mVol=Math.max(Number(m.volume)||0,marketOrderFlow(m).totalAmount);const volText=mVol>=1000000?'₦'+(mVol/1000000).toFixed(2)+'m':mVol>=1000?'₦'+Math.round(mVol/1000)+'k':'₦'+mVol;return `<button class="terminal-market-row cx-pro-row" data-market="${esc(m.id)}" data-market-watch-row="${esc(m.id)}"><span class="terminal-market-symbol">${esc(marketCode(m))}</span><span class="terminal-market-name"><strong>${esc(m.title)}</strong><small>${esc(m.category)} · ${esc(m.college||'Campus-wide')} · Vol ${volText}</small></span><span class="cx-row-spark" aria-hidden="true">${chartSvg(hist,trend==='down'?'#ef8b83':'#3bd197')}</span><span class="terminal-market-price" data-watch-price>₦${yes.price}${no?`<em class="cx-no-sub">NO ₦${no.price}</em>`:''}</span><span class="terminal-market-change ${trend}" data-watch-move>${delta>0?'▲':delta<0?'▼':'—'} ${Math.abs(delta)} pts</span></button>`;}).join('');
 const totalVolume=activeMarkets.reduce((sum,m)=>sum+Math.max(Number(m.volume)||0,marketOrderFlow(m).totalAmount),0);
 const portfolio=userPositions.reduce((acc,p)=>{acc.invested+=Number(p.stake)||0;(p.selections||[]).forEach(sel=>{const status=selectionState(sel),shares=Number(sel.shares)||0,cost=Number(sel.cost??((Number(sel.price)||0)*shares))||0;const value=status==='Won'?Number(sel.potentialPayout??shares*100):status==='Lost'?0:status==='Voided'?cost:selectionPrice(sel)*shares;acc.value+=value;if(!['Won','Lost','Voided'].includes(status))acc.committed+=cost;});return acc;},{invested:0,value:0,committed:0});
 const portfolioChange=portfolio.value-portfolio.invested;
 const settledSelections=userPositions.flatMap(p=>p.selections||[]).filter(sel=>['Won','Lost'].includes(selectionState(sel)));
 const wonSelections=settledSelections.filter(sel=>selectionState(sel)==='Won').length;
 const hitRate=settledSelections.length?Math.round(wonSelections/settledSelections.length*100):0;
 const savedCount=userWatchlist().length;
 const oTab = state.overviewTab || 'summary';
 const obSteps=[
   {key:'profile',done:Boolean(currentUser?.name&&currentUser?.college),label:'Complete profile & college'},
   {key:'pin',done:Boolean(wallet[currentUser?.id]?.pinHash),label:'Set 4-digit Wallet PIN'},
   {key:'pick',done:userPositions.length>0||state.slip.length>0,label:'Explore & pick your first market'}
 ];
 const obDone=obSteps.filter(s=>s.done).length;
 const onboardingCard=(!state.hideOnboarding&&obDone<3)?`<section class="panel cx-onboarding-card"><div class="cx-onboarding-head"><div><div class="eyebrow">GETTING STARTED · ${obDone}/3 COMPLETE</div><h3>Set up your CampusX account</h3></div><button type="button" class="cx-slip-clear" data-dismiss-onboarding>Dismiss</button></div><div class="cx-onboarding-steps">${obSteps.map((s,idx)=>`<button type="button" class="cx-ob-step ${s.done?'is-done':''}" data-ob-step="${s.key}"><span class="cx-ob-num">${s.done?'✓':idx+1}</span><span>${esc(s.label)}</span></button>`).join('')}</div></section>`:'';
 const catIcon=cat=>({Sports:'football',Fashion:'crown',Entertainment:'music',Elections:'users',Academic:'layers'})[cat]||'sparkles';
 const balDisplay=state.walletHidden?'₦••••••':money(bal);
 const balParts=balDisplay.match(/^(₦[\d,]+|₦•+)(\.\d+)?$/);
 const balMain=balParts?balParts[1]:balDisplay;
 const balDec=balParts&&balParts[2]?balParts[2]:'';
 const unreadNotifs=notifications.filter(n=>(!n.userIds||n.userIds.includes(currentUser.id))&&!(n.readBy||[]).includes(currentUser.id)).length;
 const overviewTabs = `<div class="cx-subnav" role="tablist" aria-label="Overview sections">
   <button type="button" class="cx-subnav-btn ${oTab==='summary'?'active':''}" data-overview-tab="summary">${icon('home',14)} Overview</button>
   <button type="button" class="cx-subnav-btn ${oTab==='markets'?'active':''}" data-overview-tab="markets">${icon('chart',14)} Market Watch</button>
   <button type="button" class="cx-subnav-btn ${oTab==='portfolio'?'active':''}" data-overview-tab="portfolio">${icon('briefcase',14)} Portfolio &amp; Activity</button>
 </div>`;
 const ovPortfolioRows=featured.map(m=>{const yes=m.outcomes.find(o=>o.name==='YES')||m.outcomes[0];const hist=m.history||[yes.price];const delta=Number(yes.price)-Number(hist[0]??yes.price);const trend=delta>0?'up':delta<0?'down':'flat';const mVol=Math.max(Number(m.volume)||0,marketOrderFlow(m).totalAmount);const volText=mVol>=1000000?'₦'+(mVol/1000000).toFixed(2)+'m':mVol>=1000?'₦'+Math.round(mVol/1000)+'k':'₦'+mVol;const moverBadge=Math.abs(delta)>=4?' <span class="cx-hot-mover" style="font-size:10px;color:#f59e0b;font-weight:800">🔥 Mover</span>':'';return `<button type="button" class="cx-ov-list-row" data-market="${esc(m.id)}"><span class="cx-ov-row-icon">${icon(catIcon(m.category),18)}</span><span class="cx-ov-row-copy"><strong>${esc(m.title)}</strong><small>${esc(m.category)} · ${esc(m.college||'Campus-wide')} · Vol ${volText}${moverBadge}</small></span><span class="cx-ov-row-val"><strong>₦${yes.price}</strong><small class="${trend}">${delta>0?'▲':delta<0?'▼':'•'} ${Math.abs(delta)} pts</small></span></button>`;}).join('');
 return `<div class="terminal-dashboard">
  ${oTab==='summary'?`
  <section class="cx-ov-hero">
    <div class="cx-ov-top">
      <button type="button" class="cx-ov-user" data-page="profile">
        <span class="cx-ov-avatar">${esc(initials(currentUser.name||currentUser.username))}</span>
        <span class="cx-ov-user-meta"><strong>${esc((currentUser.name||currentUser.username).split(' ')[0])} ${icon('arrowRight',13)}</strong><span class="cx-ov-tier">${computeWinStreak(currentUser.id)>=1?`🔥 ${computeWinStreak(currentUser.id)}W STREAK`:'CAMPUSX'}</span></span>
      </button>
      <div class="cx-ov-top-actions">
        <button type="button" class="cx-ov-circle-btn" data-action="notifications" aria-label="Notifications">${icon('bell',17)}${unreadNotifs?`<i class="cx-ov-badge">${unreadNotifs>9?'9+':unreadNotifs}</i>`:''}</button>
        <button type="button" class="cx-ov-circle-btn" data-action="search" aria-label="Search markets">${icon('search',17)}</button>
      </div>
    </div>
    <div class="cx-ov-tiles">
      <button type="button" class="cx-ov-tile is-teal" data-action="dashboard-tour"><span class="cx-ov-tile-ic">${icon('sparkles',20)}</span><span>Getting started</span></button>
      <button type="button" class="cx-ov-tile is-indigo" data-action="refer-earn"><span class="cx-ov-tile-ic">${icon('users',20)}</span><span>Invite &amp; earn</span></button>
      <button type="button" class="cx-ov-tile is-emerald" data-action="deposit"><span class="cx-ov-tile-ic">${icon('wallet',20)}</span><span>Add instant cash</span></button>
      <button type="button" class="cx-ov-tile is-amber" data-page="markets"><span class="cx-ov-tile-ic">${icon('chart',20)}</span><span>Explore live markets</span></button>
    </div>
    <div class="cx-ov-balance-block">
      <div class="cx-ov-balance-label"><span>Your total balance in NGN</span><button type="button" class="cx-ov-eye" data-action="toggle-wallet-balance" aria-label="Toggle balance visibility">${icon('eye',17)}</button></div>
      <div class="cx-ov-balance-num cx-num">${esc(balMain)}<span>${esc(balDec)}</span></div>
      <div class="cx-ov-cta-row">
        <button type="button" class="cx-ov-lime-btn" data-action="deposit">＋ Add money</button>
        <button type="button" class="cx-ov-lime-btn" data-action="withdraw">− Withdraw</button>
        <button type="button" class="cx-ov-square-btn" data-page="positions" aria-label="View portfolio">${icon('chart',18)}</button>
      </div>
    </div>
    <button type="button" class="cx-ov-strip" data-page="positions">
      <span class="cx-ov-strip-left"><span class="cx-ov-strip-ic">${icon('briefcase',15)}</span>Portfolio equity (${openPositions.length} open)</span>
      <strong class="cx-num" data-overview-portfolio-value>${money(portfolio.value)}</strong>
    </button>
  </section>
  ${overviewTabs}
  <section class="cx-ov-sheet">
    ${onboardingCard}
    ${(()=>{const streak=Number(currentUser?.streakDays||0);const checked=Boolean(currentUser?.checkedInToday);const isIos=/iphone|ipad|ipod/i.test(navigator.userAgent);const isStandalone=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone;const showInstall=Boolean(window.__cxInstallPrompt)||(isIos&&!isStandalone&&!localStorage.getItem('cx_pwa_dismissed'));return `<div class="cx-ov-checkin-row" style="display:grid;gap:8px;margin-bottom:10px"><div class="cx-ov-promo" style="margin-bottom:0;border-color:rgba(16,185,129,.28)"><div class="cx-ov-promo-copy"><strong>🔥 Daily Check-In · ${streak}d Streak</strong><p>${checked?'Today’s trading points claimed. Come back tomorrow!':'Claim your daily check-in trading points bonus.'}</p></div><button type="button" class="btn ${checked?'secondary':''}" style="padding:7px 12px;font-size:11px;flex-shrink:0" data-daily-checkin ${checked?'disabled':''}>${checked?'Claimed':'Claim'}</button></div>${showInstall?`<div class="cx-ov-promo" style="margin-bottom:0"><div class="cx-ov-promo-copy"><strong>Install CampusX App</strong><p>${isIos&&!window.__cxInstallPrompt?'Tap Share → Add to Home Screen for full-screen app & alerts.':'Add CampusX to your Home Screen for instant launch & alerts.'}</p></div>${window.__cxInstallPrompt?`<button type="button" class="btn secondary" style="padding:7px 12px;font-size:11px;flex-shrink:0" data-pwa-install-btn>Install</button>`:`<button type="button" class="btn secondary" style="padding:7px 10px;font-size:11px;flex-shrink:0" onclick="localStorage.setItem('cx_pwa_dismissed','1');this.closest('.cx-ov-promo').remove()">Got it</button>`}</div>`:''}</div>`;})()}
    <div class="cx-ov-promo">
      <div class="cx-ov-promo-copy">
        <strong>Not sure where to start?</strong>
        <p>Browse live campus events and pick your first YES or NO outcome.</p>
      </div>
      <button type="button" class="cx-ov-promo-go" data-page="markets" aria-label="Explore markets">${icon('arrowUpRight',16)}</button>
    </div>
    <div class="cx-ov-list-head">
      <h3>Live Markets &amp; Portfolio</h3>
      <button type="button" class="cx-ov-add-link" data-page="markets">+ Browse all</button>
    </div>
    <div class="cx-ov-list">${ovPortfolioRows||'<div class="terminal-empty">No open markets are available right now.</div>'}</div>
  </section>
  `:overviewTabs}
  ${oTab==='markets'?`
  <section class="terminal-main-grid">
   <article class="terminal-panel terminal-chart-panel"><div class="terminal-panel-head"><div><div class="terminal-overline">MARKET PERFORMANCE</div><h2>Market price movement</h2><p>Live price history · ${esc(leadOutcome?.name||'Selected outcome')}</p></div><div class="terminal-chart-tools"><div class="cx-chart-mode-tabs" role="tablist"><button type="button" class="cx-chart-mode-btn ${(state.chartMode||'area')==='area'?'active':''}" data-chart-mode="area">Area + EMA</button><button type="button" class="cx-chart-mode-btn ${state.chartMode==='candles'?'active':''}" data-chart-mode="candles">Candles</button></div>${lead?`<button type="button" class="btn secondary" style="padding:5px 9px;font-size:11px" data-expand-chart="${esc(lead.id)}">⛶ Expand</button>`:''}${isAdmin()?`<label class="terminal-market-admin-select"><span>CHART MARKET</span><select data-overview-market-select aria-label="Choose market for overview chart">${markets.map(m=>`<option value="${esc(m.id)}" ${m.id===lead?.id?'selected':''}>${esc(m.title)}</option>`).join('')}</select></label>`:''}<button class="terminal-select" data-page="markets">All markets ${icon('arrow',13)}</button></div></div><div class="terminal-chart-legend"><span><i></i> ${esc(leadOutcome?.name||'Share')} share price</span><strong data-overview-chart-price>₦${leadOutcome?.price??0}<small> / share</small></strong></div><div class="terminal-chart live-market-chart" data-overview-chart data-chart-values="${esc(JSON.stringify(chartValues))}">${chartSvg(chartValues,chartColor)}</div><div class="terminal-chart-axis"><span>Price history · Drag or hover chart to inspect</span><span>Latest price</span></div><div class="terminal-chart-foot"><span>Selected market: <b data-overview-chart-title>${esc(lead?.title||'No markets available')}</b></span><span class="terminal-chart-change ${chartTrend}" data-overview-chart-trend>${chartTrend==='up'?icon('trendingUp',14)+' Trending higher':chartTrend==='down'?icon('trendingDown',14)+' Trending lower':icon('arrowRight',14)+' Price unchanged'}</span></div></article>
   <article class="terminal-panel terminal-quick-panel"><div class="terminal-panel-head"><div><div class="terminal-overline">QUICK ACCESS</div><h2>Manage your account</h2></div></div><button class="terminal-quick-action" data-page="markets"><span class="quick-action-icon">${icon('chart',18)}</span><span><b>Explore markets</b><small>Discover new campus outcomes</small></span>${icon('arrow',15)}</button><button class="terminal-quick-action" data-page="positions"><span class="quick-action-icon">${icon('briefcase',18)}</span><span><b>View positions</b><small>Track your active selections</small></span>${icon('arrow',15)}</button><button class="terminal-quick-action" data-page="wallet"><span class="quick-action-icon">${icon('wallet',18)}</span><span><b>Wallet & activity</b><small>Review balance and transactions</small></span>${icon('arrow',15)}</button><button class="terminal-quick-action" data-page="suggestion"><span class="quick-action-icon">${icon('sparkles',18)}</span><span><b>Suggest a market</b><small>Bring a campus event to CampusX</small></span>${icon('arrow',15)}</button></article>
  </section>
  <section class="terminal-panel terminal-markets-panel"><div class="terminal-panel-head"><div><div class="terminal-overline">MARKET WATCH</div><h2>Markets to keep an eye on</h2><p>Latest listed prices across the FUNAAB community</p></div><button class="terminal-select" data-page="markets">Explore all ${icon('arrow',13)}</button></div><div class="terminal-market-table"><div class="terminal-market-header"><span>MARKET</span><span>YES PRICE</span><span>MOVE</span></div>${marketRows||'<div class="terminal-empty">No open markets are available right now.</div>'}</div></section>
  `:''}
  ${oTab==='portfolio'?`
  <section class="terminal-bottom-grid"><article class="terminal-panel"><div class="terminal-panel-head"><div><div class="terminal-overline">YOUR PORTFOLIO</div><h2>Recent positions</h2></div><button class="terminal-select" data-page="positions">View all ${icon('arrow',13)}</button></div>${userPositions.length?userPositions.slice(0,3).map(positionRow).join(''):'<div class="terminal-empty-state"><span>◈</span><b>Your portfolio starts here</b><p>Explore markets and take a position to see your activity here.</p><button class="btn" data-page="markets">Discover markets</button></div>'}</article><article class="terminal-panel terminal-insight-panel"><div class="terminal-overline">CAMPUSX INSIGHT</div><h2>Follow the signal.<br><span>Understand the market.</span></h2><p>Share prices reflect the market’s current expectations. Review each market’s rules, closing date and official resolution source before taking a position.</p><button class="terminal-text-link" data-page="markets">Browse market rules ${icon('arrow',14)}</button><div class="terminal-insight-orbit">X</div></article></section>
  <section class="terminal-panel cx-dashboard-activity"><div class="terminal-panel-head"><div><div class="terminal-overline">CAMPUSX ACTIVITY</div><h2>What’s happening</h2><p>Recent recorded market and community actions</p></div><button class="terminal-select" data-page="activity">View account activity ${icon('arrow',13)}</button></div>${activityLog.slice(0,6).map(a=>`<div class="cx-feed-row"><span class="cx-feed-dot"></span><div><b>${esc(a.type)}</b><small>${esc(a.detail)}</small></div><time>${new Date(a.date).toLocaleString('en-NG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</time></div>`).join('')||'<div class="terminal-empty">New activity will appear here.</div>'}</section>
  `:''}
  <div class="terminal-disclaimer">Market prices and activity are based on the records currently available in your CampusX workspace. Positions can lose value; no outcome or return is guaranteed.</div>
 </div>`;
}
function electionCountdownParts(){const ms=Math.max(0,new Date(electionConfig.electionAt).getTime()-Date.now());const total=Math.floor(ms/1000);return {days:Math.floor(total/86400),hours:Math.floor((total%86400)/3600),minutes:Math.floor((total%3600)/60),ended:ms<=0};}
function electionCountdownMarkup(){const t=electionCountdownParts();return `<div class="cx-election-countdown" id="electionCountdown"><div class="cx-election-countdown-copy"><div class="eyebrow">FUNAAB SUG ELECTION</div><h2>${t.ended?'Election date reached':'The countdown is on.'}</h2><p>Time remaining until the scheduled election date · ${new Date(electionConfig.electionAt).toLocaleString('en-NG',{dateStyle:'long',timeStyle:'short'})}</p></div><div class="cx-countdown-units"><div><strong data-count-days>${String(t.days).padStart(2,'0')}</strong><small>DAYS</small></div><i>:</i><div><strong data-count-hours>${String(t.hours).padStart(2,'0')}</strong><small>HOURS</small></div><i>:</i><div><strong data-count-minutes>${String(t.minutes).padStart(2,'0')}</strong><small>MINUTES</small></div></div></div>`;}
function liveMarketTickerMarkup(){
 const items=markets.slice(0,10).map(m=>{
  const lead=m.outcomes?.[0]||{name:'YES',price:50};
  const tr=marketTrend(m);
  const resolved=m.status==='Resolved'&&m.resolution;
  return `<button type="button" class="cx-ticker-item" data-market="${esc(m.id)}"><span class="cx-ticker-dot ${resolved?'done':tr}"></span><b>${esc(m.title.length>34?m.title.slice(0,33)+'…':m.title)}</b><span class="cx-ticker-val ${resolved?'done':tr}">${resolved?`✓ ${esc(m.resolution)}`:`${esc(lead.name)} ${Number(lead.price)}% ${tr==='up'?'▲':'▼'}`}</span></button>`;
 }).join('');
 if(!items)return '';
 return `<div class="cx-live-ticker" aria-label="Live campus market ticker"><div class="cx-ticker-badge"><span class="live-dot"></span> LIVE</div><div class="cx-ticker-track"><div class="cx-ticker-scroll">${items}${items}</div></div></div>`;
}
function skeletonCardsMarkup(count=4){
 return `<div class="grid markets-grid">${Array.from({length:count},()=>`<div class="panel cx-skeleton-card"><div class="cx-skeleton cx-skeleton-line w-40"></div><div class="cx-skeleton cx-skeleton-line w-85"></div><div class="cx-skeleton cx-skeleton-line w-65"></div><div class="cx-skeleton cx-skeleton-box"></div></div>`).join('')}</div>`;
}
function marketsPage(){const electionExtras=state.filter==='Elections'?`<div class="panel election-extras" style="margin-bottom:14px">${electionCountdownMarkup()}</div>`:'';const qf=state.quickFilter||'';const ofmt=state.oddsFormat||'ngn';const catCount=c=>c==='All'?markets.length:markets.filter(m=>String(m.category||'').toLowerCase()===c.toLowerCase()).length;return `${liveMarketTickerMarkup()}${pageHead('MARKETS','Explore <span>markets.</span>','Pick YES or NO on live campus outcomes.',`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn secondary" data-open-glossary>? Guide</button><button class="btn secondary" data-open-bracket>${icon('crown',15)} Debate Bracket</button><button class="btn secondary" data-page="suggestion">＋ Suggest market</button></div>`)}${electionExtras}<div class="market-discovery-tools"><div class="field" style="max-width:440px;margin-bottom:10px"><input id="marketSearch" placeholder="Search markets, categories or colleges… (Press /)" value="${esc(state.search)}">${(()=>{const rec=read('cx_recent_searches_v1',[]);if(!Array.isArray(rec)||!rec.length)return '';return `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><small style="color:var(--cx-muted);align-self:center;font-size:10px">Recent:</small>${rec.slice(0,4).map(q=>`<button type="button" class="cx-slip-preset" data-recent-search="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;})()}</div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div class="cx-chart-mode-tabs" role="group" aria-label="Odds format">${[['ngn','₦ Price'],['pct','% Prob'],['mult','Multiplier']].map(([k,lbl])=>`<button type="button" class="cx-chart-mode-btn ${ofmt===k?'active':''}" data-odds-format="${k}">${lbl}</button>`).join('')}</div><label class="market-sort">Sort by <select id="marketSort"><option value="trending" ${state.marketSort==='trending'?'selected':''}>Trending</option><option value="volume" ${state.marketSort==='volume'?'selected':''}>Trading volume</option><option value="closing" ${state.marketSort==='closing'?'selected':''}>Closing soon</option></select></label></div></div><div class="filters cx-sticky-filters">${['All','Academic','Elections','Sports','Entertainment','Fashion','Campus'].map(c=>{const cnt=catCount(c);return `<button class="filter-chip ${state.filter===c?'active':''}" data-filter="${c}">${c}${cnt?` <span class="cx-chip-cnt">${cnt}</span>`:''}</button>`;}).join('')}${[['debate','Debate Fixtures'],['closing','Closing Soon'],...(currentUser?.college?[['college',currentUser.college]]:[])].map(([k,lbl])=>`<button class="filter-chip cx-smart-chip ${qf===k?'active':''}" data-quick-filter="${k}">${esc(lbl)}</button>`).join('')}</div>${state.isRefreshingMarkets?skeletonCardsMarkup(4):marketGrid()}`;}
function formatDate(date){if(!date)return 'TBC';const d=new Date(date+'T12:00:00');return isNaN(d)?'TBC':d.toLocaleDateString('en-NG',{day:'numeric',month:'short'});}
function positionRow(p){return `<div class="position-card"><div class="position-main"><strong>${esc(p.marketTitle)}</strong><small>${esc(p.selection)} · ${Number(p.shares||0)} shares · ${formatDate(String(p.date||'').slice(0,10))}</small></div><div class="position-side"><strong>${money(p.stake)}</strong><small>Potential ${money(p.potentialReturn)}</small></div></div>`;}
function selectionState(sel){const m=markets.find(x=>x.id===sel.marketId);if(sel.status&&['Won','Lost','Voided'].includes(sel.status))return sel.status;if(!m)return 'Market unavailable';if(m.status==='Paused')return 'Paused';if(m.status==='Voided')return 'Voided';if(m.status==='Resolved')return m.resolution===sel.selection?'Won':'Lost';return 'Open';}
function selectionPrice(sel){const m=markets.find(x=>x.id===sel.marketId);return m?.outcomes?.find(o=>o.name===sel.selection)?.price ?? (Number(sel.price)||0);}
function selectionHistory(sel){const m=markets.find(x=>x.id===sel.marketId);if(!m)return [Number(sel.price)||1];const saved=m.outcomeHistory?.[sel.selection];if(saved?.length)return saved;const hist=m.history||[m.outcomes?.[0]?.price||50];const idx=m.outcomes?.findIndex(o=>o.name===sel.selection)??0;if(idx===1&&m.outcomes?.length===2)return hist.map(v=>100-v);return hist;}
function positionStatus(p){if(p.status==='Closed'||(Number(p.shares||0)===0&&(p.selections||[]).every(s=>Number(s.shares||0)===0)))return 'Closed';const states=(p.selections||[]).map(selectionState);if(states.includes('Lost'))return 'Lost';if(states.length&&states.every(x=>x==='Won'||x==='Voided'))return states.every(x=>x==='Voided')?'Voided':'Won';if(states.includes('Paused'))return 'Paused';if(states.includes('Market unavailable'))return 'Market unavailable';return 'Open';}
function positionDetailedCard(p){const sels=p.selections||[];const overallStatus=positionStatus(p);const isMulti=sels.length>1;let currentValue=0,potential=0,committed=0,totalCashout=0,hasCashout=false;const rows=sels.map(sel=>{const market=markets.find(m=>m.id===sel.marketId),rawStatus=selectionState(sel),status=(isMulti&&overallStatus==='Lost'&&!['Won','Voided'].includes(rawStatus))?'Lost':rawStatus,shares=Number(sel.shares)||0,price=selectionPrice(sel),cost=Number(sel.cost??(sel.price*shares))||0,payout=Number(sel.potentialPayout??(shares*100))||0;const settled=['Won','Lost','Voided'].includes(status);const value=overallStatus==='Lost'?0:(status==='Won'?payout:status==='Lost'?0:status==='Voided'?cost:price*shares);const cashout=sel.cashoutValue!=null&&status==='Open'?Number(sel.cashoutValue):value;if(sel.cashoutValue!=null&&status==='Open')hasCashout=true;const roi=cost>0?((value-cost)/cost)*100:0;currentValue+=value;totalCashout+=cashout;potential+=overallStatus==='Lost'?0:(settled?value:payout);committed+=settled?0:cost;const history=selectionHistory(sel),trend=history.length>1?(history.at(-1)>=history.at(-2)?'up':'down'):(market?.lastMove||'up'),chartColor=trend==='down'?'#e05252':'#20b486';return `<div class="cx-position-selection"><div class="cx-position-selection-head"><div class="cx-position-market"><span class="cx-position-category">${esc(market?.category||'CAMPUS MARKET')}</span><strong>${esc(sel.marketTitle||market?.title||p.marketTitle)}</strong><small>Your selection: <b>${esc(sel.selection)}</b> · ${shares} shares · Entry ${money(sel.price||price)} (${roi>=0?'+':''}${roi.toFixed(1)}%)</small></div><span class="cx-position-status ${status.toLowerCase().replace(/\s/g,'-')}">${status}</span></div><div class="cx-position-chart" data-position-chart="${esc(market?.id||'')}" data-position-outcome="${esc(sel.selection)}">${chartSvg(history,chartColor)}</div><div class="cx-position-metrics"><div><small>LIVE PRICE</small><b data-pos-price="${esc(market?.id||'')}" data-pos-outcome="${esc(sel.selection)}">${money(price)}</b></div><div><small>${sel.cashoutValue!=null&&status==='Open'?'CASH-OUT (LMSR)':'MARKET VALUE'}</small><b data-pos-value="${esc(market?.id||'')}" data-pos-outcome="${esc(sel.selection)}" data-pos-shares="${shares}" data-pos-cost="${cost}" data-pos-status="${esc(status)}">${money(sel.cashoutValue!=null&&status==='Open'?cashout:value)}</b></div><div><small>IF CORRECT</small><b>${money(payout)}</b></div><div><small>PURCHASE COST</small><b>${money(cost)}</b></div></div>${status==='Open'&&overallStatus!=='Lost'&&shares>0&&market?.status==='Open'?`<div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><small style="color:var(--cx-muted)">${sel.cashoutValue!=null?`Mark-to-market: ${money(value)} · Exit impact: ${(Number(sel.priceImpactBps||0)/100).toFixed(2)}%`:''}</small><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn secondary" style="padding:6px 12px;font-size:12px" data-buy-more-market="${esc(market.id)}" data-pick="${esc(sel.selection)}">Buy more</button><button type="button" class="btn secondary" style="padding:6px 12px;font-size:12px" data-sell-position="${esc(p.id)}" data-market-id="${esc(market.id)}" data-outcome="${esc(sel.selection)}" data-outcome-id="${esc(sel.outcomeId||'')}" data-max-shares="${shares}">Sell shares</button></div></div>`:''}${status==='Lost'?`<div class="cx-position-result lost">✕ ${rawStatus==='Lost'?`Incorrect selection — ${esc(sel.selection)} did not match the published result${market?.resolution?` (${esc(market.resolution)} was declared)`:''}.`:'Multi-selection settled as Lost — another selection in this position lost.'}${market?.resultRef?` Published reference: ${esc(market.resultRef)}.`:''}</div>`:status==='Won'?`<div class="cx-position-result won">✓ ${isMulti&&overallStatus!=='Won'?`Selection won — waiting for remaining selections to settle before final win payout.`:`Correct selection — your ${shares} shares settled for ${money(payout)}.`}${market?.resultRef?` Published reference: ${esc(market.resultRef)}.`:''}</div>`:status==='Voided'?`<div class="cx-position-result voided">↩ Market voided — ${money(cost)} purchase cost returned.</div>`:status==='Paused'?`<div class="cx-position-result paused">Ⅱ Market paused by CampusX operations. Price movement and settlement are on hold.</div>`:`<div class="cx-position-live-note" data-pos-live-note="${esc(market?.id||'')}"><span class="live-dot"></span> Live LMSR tracking · ${trend==='down'?'Price moving down':'Price moving up'}</div>`}</div>`;}).join('');const status=overallStatus;const stake=Number(p.stake)||0;const unrealised=currentValue-stake;const posRoi=stake>0?(unrealised/stake)*100:0;const isSettledPos=['Won','Lost','Voided','Closed','Market unavailable'].includes(status)||['Won','Lost','Voided','Closed'].includes(p.status);return `<article class="cx-position-card cx-pos-ultra is-${status.toLowerCase().replace(/[^a-z0-9]+/g,'-')}" data-position-card="${esc(p.id)}"><div class="cx-position-card-top"><div><div class="eyebrow">POSITION · ${esc(String(p.id||'').slice(-8).toUpperCase())}</div><h3>${esc(p.marketTitle)}</h3><small>Purchased ${formatDate(String(p.date||'').slice(0,10))} · ${sels.length} selection${sels.length===1?'':'s'}</small></div><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="cx-roi-pill ${posRoi>=0?'up':'down'}">${posRoi>=0?'+':''}${posRoi.toFixed(1)}% ROI</span><span class="cx-pnl-pill ${unrealised>=0?'up':'down'}">${unrealised>=0?'+':''}${money(unrealised)}</span><span class="cx-position-status ${status.toLowerCase()}">${status}</span><button type="button" class="table-action cx-win-share-btn" data-share-pos-card="${esc(p.id)}">${icon('download',13)} Share Card</button>${isSettledPos?`<button type="button" class="table-action" data-delete-position="${esc(p.id)}" title="Remove settled position">Remove</button>`:''}</div></div><div class="cx-position-summary"><div><small>AMOUNT INVESTED</small><b>${money(stake)}</b></div><div><small>${hasCashout?'LIVE CASH-OUT':'CURRENT VALUE'}</small><b data-pos-summary-value>${money(hasCashout?totalCashout:currentValue)}</b></div><div><small>EST. TOTAL PAYOUT</small><b>${money(potential)}</b></div><div><small>VALUE CHANGE</small><b data-pos-summary-change data-pos-stake="${stake}" class="${unrealised>=0?'positive':'negative'}">${unrealised>=0?'+':''}${money(unrealised)}</b></div></div><div class="cx-position-selections">${rows}</div></article>`;}

function downloadPredictionCardPng(marketTitle,outcomeName,price,category,history,payoutPerShare){
 const c=document.createElement('canvas');c.width=1080;c.height=640;const ctx=c.getContext('2d');if(!ctx){toast('Canvas unavailable.');return;}
 const rr=(x,y,w,h,r)=>{ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);};
 // Deep obsidian-emerald gradient background
 const bg=ctx.createLinearGradient(0,0,1080,640);
 bg.addColorStop(0,'#04130c');bg.addColorStop(0.55,'#0b2e1f');bg.addColorStop(1,'#124a32');
 ctx.fillStyle=bg;ctx.fillRect(0,0,1080,640);
 // Ambient emerald & gold glow orbs
 const g1=ctx.createRadialGradient(880,110,10,880,110,280);
 g1.addColorStop(0,'rgba(52,211,153,0.26)');g1.addColorStop(1,'rgba(52,211,153,0)');
 ctx.fillStyle=g1;ctx.fillRect(560,0,520,420);
 const g2=ctx.createRadialGradient(180,560,10,180,560,260);
 g2.addColorStop(0,'rgba(245,185,66,0.16)');g2.addColorStop(1,'rgba(245,185,66,0)');
 ctx.fillStyle=g2;ctx.fillRect(0,280,460,360);
 // Subtle grid lines
 ctx.strokeStyle='rgba(255,255,255,0.035)';ctx.lineWidth=1;
 for(let gx=60;gx<1080;gx+=90){ctx.beginPath();ctx.moveTo(gx,0);ctx.lineTo(gx,640);ctx.stroke();}
 for(let gy=60;gy<640;gy+=90){ctx.beginPath();ctx.moveTo(0,gy);ctx.lineTo(1080,gy);ctx.stroke();}
 // Outer glass border
 rr(24,24,1032,592,28);ctx.strokeStyle='rgba(52,211,153,0.28)';ctx.lineWidth=2;ctx.stroke();
 // Brand header: CampusX emblem + wordmark + pill
 const lg=ctx.createLinearGradient(56,52,108,104);lg.addColorStop(0,'#6ef0c8');lg.addColorStop(1,'#149e6b');
 rr(56,52,52,52,14);ctx.fillStyle=lg;ctx.fill();
 ctx.fillStyle='#06261b';ctx.font='900 30px Manrope,Arial,sans-serif';ctx.fillText('X',72,89);
 ctx.fillStyle='#ffffff';ctx.font='800 26px Manrope,Arial,sans-serif';ctx.fillText('CampusX',122,80);
 ctx.fillStyle='#8fd8b8';ctx.font='600 13px Arial,sans-serif';ctx.fillText('CAMPUS PREDICTION EXCHANGE',122,99);
 // Category & Live Pick badge
 const badgeTxt=(category?String(category).toUpperCase()+' · ':'')+'LIVE PICK';
 ctx.font='800 13px Arial,sans-serif';const bw=Math.max(150,ctx.measureText(badgeTxt).width+38);
 rr(1024-bw,58,bw,36,18);ctx.fillStyle='rgba(245,185,66,0.16)';ctx.fill();
 ctx.strokeStyle='rgba(245,185,66,0.45)';ctx.lineWidth=1.2;ctx.stroke();
 ctx.fillStyle='#fcd34d';ctx.textAlign='center';ctx.fillText(badgeTxt,1024-bw/2,81);ctx.textAlign='left';
 // Market Question
 ctx.fillStyle='#ffffff';ctx.font='800 34px Manrope,Arial,sans-serif';
 const words=String(marketTitle||'').split(' ');let line='',y=164,lines=0;
 for(const w of words){const test=line+w+' ';if(ctx.measureText(test).width>950&&lines<2){ctx.fillText(line.trim(),56,y);line=w+' ';y+=44;lines++;}else{line=test;}}
 if(line)ctx.fillText(line.trim(),56,y);
 // Mini sparkline preview on right if history available
 const hist=(Array.isArray(history)&&history.length>1?history:[Number(price)||50,Number(price)||50]).slice(-20).map(Number);
 const sx=760,sy=270,sw=240,sh=64,lo=Math.min(...hist)-2,hi=Math.max(...hist)+2,sp=Math.max(1,hi-lo);
 // Glassmorphic Ticket Box
 rr(56,282,968,220,22);ctx.fillStyle='rgba(255,255,255,0.06)';ctx.fill();
 ctx.strokeStyle='rgba(52,211,153,0.24)';ctx.lineWidth=1.5;ctx.stroke();
 // Sparkline inside ticket top-right
 ctx.beginPath();
 hist.forEach((v,i)=>{const px=sx+(i/(hist.length-1))*sw,py=sy+78-((v-lo)/sp)*sh;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
 ctx.strokeStyle='#34d399';ctx.lineWidth=3;ctx.stroke();
 // Ticket Metrics
 const pNum=Math.max(0.5,Number(price)||50);
 const settleAmt=Number(payoutPerShare)||100;
 const mult=(settleAmt/pNum).toFixed(2)+'x';
 ctx.fillStyle='#8fd8b8';ctx.font='700 13px Arial,sans-serif';ctx.fillText('BACKING OUTCOME',88,325);
 ctx.fillStyle='#ffffff';ctx.font='800 36px Manrope,Arial,sans-serif';ctx.fillText(String(outcomeName||'').slice(0,24),88,370);
 // Bottom 3-column metrics inside ticket
 const cols=[['ENTRY PRICE',money(pNum),'#ffffff'],['PAYOUT MULTIPLIER',mult,'#fcd34d'],['PAYS IF CORRECT',`${money(settleAmt)} / share`,'#34d399']];
 cols.forEach(([lbl,val,col],idx)=>{const cx=88+idx*310;ctx.fillStyle='#8fd8b8';ctx.font='700 12px Arial,sans-serif';ctx.fillText(lbl,cx,430);ctx.fillStyle=col;ctx.font='800 26px Manrope,Arial,sans-serif';ctx.fillText(val,cx,466);});
 // Footer
 ctx.fillStyle='#a7d5c0';ctx.font='700 16px Arial,sans-serif';ctx.fillText(`@${currentUser?.username||'member'}`,56,568);
 ctx.fillStyle='#6ee7b7';ctx.font='500 15px Arial,sans-serif';ctx.fillText(' · Verified CampusX Prediction Ticket',56+ctx.measureText(`@${currentUser?.username||'member'}`).width+4,568);
 rr(764,540,260,42,21);ctx.fillStyle='#19a370';ctx.fill();
 ctx.fillStyle='#ffffff';ctx.font='800 14px Manrope,Arial,sans-serif';ctx.textAlign='center';ctx.fillText('Trade on CampusX →',894,566);
 const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='campusx-pick-card.png';a.click();toast('Premium Pick Card downloaded!');
}
function computeWinStreak(uid){
 const settled=positions.filter(p=>p.userId===uid&&['Won','Lost'].includes(positionStatus(p))).sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
 let streak=0;
 for(const p of settled){if(positionStatus(p)==='Won')streak++;else break;}
 return streak;
}
function downloadWinCardPng(pos){
 if(!pos)return;
 const c=document.createElement('canvas');c.width=1080;c.height=640;const ctx=c.getContext('2d');if(!ctx){toast('Canvas unavailable.');return;}
 const rr=(x,y,w,h,r)=>{ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);};
 const bg=ctx.createLinearGradient(0,0,1080,640);
 bg.addColorStop(0,'#06140e');bg.addColorStop(0.55,'#0e3525');bg.addColorStop(1,'#102b38');
 ctx.fillStyle=bg;ctx.fillRect(0,0,1080,640);
 rr(24,24,1032,592,28);ctx.strokeStyle='rgba(52,211,153,0.42)';ctx.lineWidth=2.5;ctx.stroke();
 ctx.fillStyle='#34d399';ctx.font='800 18px Manrope,Arial,sans-serif';ctx.fillText('CAMPUSX · OFFICIAL WINNING TICKET',64,84);
 ctx.fillStyle='#ffffff';ctx.font='800 34px Manrope,Arial,sans-serif';ctx.fillText(String(pos.marketTitle||'CampusX Market').slice(0,48),64,155);
 const stake=Number(pos.stake)||0;
 const payout=(pos.selections||[]).reduce((s,sel)=>s+Number(sel.potentialPayout??((Number(sel.shares)||0)*100)),0);
 ctx.fillStyle='#a7f3d0';ctx.font='700 16px Arial,sans-serif';ctx.fillText('TOTAL PAYOUT SETTLED',64,250);
 ctx.fillStyle='#34d399';ctx.font='900 72px Manrope,Arial,sans-serif';ctx.fillText(money(payout),64,335);
 ctx.fillStyle='#cbd5e1';ctx.font='700 20px Manrope,Arial,sans-serif';ctx.fillText(`Invested ${money(stake)} · Profit +${money(Math.max(0,payout-stake))}`,64,392);
 ctx.fillStyle='#ffffff';ctx.font='700 18px Manrope,Arial,sans-serif';ctx.fillText(`@${currentUser?.username||'member'} · campusx.site/?ref=${currentUser?.username||''}`,64,556);
 const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='campusx-win-card.png';a.click();toast('Win Card downloaded! Share it on your status.');
}
function downloadPositionCardPng(pos){
 if(!pos)return;
 const sels=pos.selections||[];
 const first=sels[0]||{};
 const m=markets.find(x=>x.id===first.marketId);
 const hist=selectionHistory(first).slice(-24);
 const shares=Number(pos.shares||sels.reduce((s,x)=>s+Number(x.shares||0),0))||0;
 const stake=Number(pos.stake||0);
 const pot=Number(pos.potentialReturn||sels.reduce((s,x)=>s+Number(x.potentialPayout??((Number(x.shares)||0)*100)),0))||0;
 const st=positionStatus(pos);
 const c=document.createElement('canvas');c.width=1080;c.height=640;const ctx=c.getContext('2d');if(!ctx){toast('Canvas unavailable.');return;}
 const rr=(x,y,w,h,r)=>{ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);};
 const bg=ctx.createLinearGradient(0,0,1080,640);
 bg.addColorStop(0,'#071411');bg.addColorStop(0.55,'#0d2b24');bg.addColorStop(1,'#102331');
 ctx.fillStyle=bg;ctx.fillRect(0,0,1080,640);
 rr(24,24,1032,592,28);ctx.strokeStyle='rgba(52,211,153,0.35)';ctx.lineWidth=2;ctx.stroke();
 ctx.fillStyle='#34d399';ctx.font='800 16px Manrope,Arial,sans-serif';ctx.fillText(`CAMPUSX · ${st.toUpperCase()} POSITION`,64,82);
 ctx.fillStyle='#ffffff';ctx.font='800 30px Manrope,Arial,sans-serif';ctx.fillText(String(pos.marketTitle||'CampusX Market').slice(0,52),64,136);
 ctx.fillStyle='#a7f3d0';ctx.font='700 20px Manrope,Arial,sans-serif';ctx.fillText(`Pick: ${String(pos.selection||first.selection||'Outcome').slice(0,32)}`,64,180);
 // Chart box
 rr(64,208,952,185,18);ctx.fillStyle='rgba(255,255,255,0.04)';ctx.fill();ctx.strokeStyle='rgba(52,211,153,0.18)';ctx.lineWidth=1.5;ctx.stroke();
 if(hist.length>=2){
  const lo=Math.max(0,Math.min(...hist)-4),hi=Math.min(100,Math.max(...hist)+4),span=Math.max(1,hi-lo);
  ctx.beginPath();
  hist.forEach((v,i)=>{const x=92+i*(896/(hist.length-1)),y=370-((v-lo)/span)*132;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
  ctx.strokeStyle='#34d399';ctx.lineWidth=4;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();
 }
 const cols=[['AMOUNT INVESTED',money(stake),'#ffffff'],['SHARES BOUGHT',`${shares} sh`,'#e2e8f0'],['POTENTIAL EARNING',money(pot),'#34d399']];
 cols.forEach(([lbl,val,col],idx)=>{const cx=64+idx*320;ctx.fillStyle='#94a3b8';ctx.font='700 13px Arial,sans-serif';ctx.fillText(lbl,cx,448);ctx.fillStyle=col;ctx.font='800 32px Manrope,Arial,sans-serif';ctx.fillText(val,cx,490);});
 ctx.fillStyle='#a7f3d0';ctx.font='700 17px Manrope,Arial,sans-serif';ctx.fillText(`@${currentUser?.username||'member'} · campusx.site`,64,572);
 const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='campusx-position-card.png';a.click();toast('Position Card downloaded!');
}
function computeUserBadges(){
 const own=positions.filter(p=>p.userId===currentUser?.id);
 const won=own.filter(p=>positionStatus(p)==='Won').length;
 const debateCount=own.filter(p=>/debate|verbal clash|hall/i.test(p.marketTitle||'')).length;
 const badges=[];
 if(own.length>=1)badges.push({icon:'sparkles',label:'Early Trader',desc:'Placed first market prediction'});
 if(debateCount>=1)badges.push({icon:'crown',label:'Debate Insider',desc:'Traded Hall/College debate fixtures'});
 if(won>=2)badges.push({icon:'trophy',label:'Win Streak',desc:`${won} winning positions settled`});
 if(own.reduce((s,p)=>s+(Number(p.stake)||0),0)>=5000)badges.push({icon:'shield-check',label:'Pro Forecaster',desc:'₦5,000+ total market volume'});
 return badges;
}
function marketOrderFlowMarkup(m){const f=marketOrderFlow(m);return `<div class="cx-orderflow" id="marketOrderFlow"><div class="cx-orderflow-head"><div><div class="eyebrow">MARKET PARTICIPATION</div><strong>Demand by prediction</strong></div><span>${f.totalUsers} unique users · ${f.totalOrders} orders</span></div><div class="cx-orderflow-grid">${f.outcomes.map(o=>`<div class="cx-orderflow-item"><b>${esc(o.name)}</b><strong>${money(o.amount)}</strong><small>${o.userCount} users · ${o.orders} orders · ${o.shares} shares</small></div>`).join('')}</div><div class="cx-orderflow-foot">Activity by outcome, based on recorded participation in this market.</div></div>`;}
function marketDetailModal(id,liveRefresh=false){const m=markets.find(x=>x.id===id);if(!m)return;state.selectedMarket=id;const trend=marketTrend(m);const rangeCount=({'1H':6,'24H':12,'7D':24,'ALL':Infinity})[state.marketChartRange]||Infinity;const chartHistory=(m.history||[48,52,54,51,60,58,63]).slice(-rangeCount);const flow=marketOrderFlow(m);const maxDemand=Math.max(1,...flow.outcomes.map(o=>o.amount));const simShares=Number(state.simShares||25);const simOutcome=m.outcomes[0]||{name:'YES',price:50};const simCost=simShares*Number(simOutcome.price||50);const simPayout=simShares*100;const activeDetailTab=state.marketDetailTab||'trade';modal(`<div class="market-detail-topline"><div class="eyebrow">${esc(m.category.toUpperCase())} · ${esc(m.college||'CAMPUS-WIDE')}</div><div class="cx-market-detail-actions cx-md-icon-bar"><button class="btn secondary" id="sharePickCardBtn" title="Download Pick Card" aria-label="Download Pick Card">${icon('download',14)}</button><button class="btn secondary" data-share-market="${esc(m.id)}" title="Share" aria-label="Share">${icon('share',14)}</button><button class="btn secondary" data-watch-toggle="${esc(m.id)}" title="Watchlist" aria-label="Watchlist">${isWatched(m.id)?'★':'☆'}</button><button class="btn secondary" data-set-alert="${esc(m.id)}" title="Price alert" aria-label="Price alert">${icon('bell',14)}</button><button class="btn secondary" data-report-market="${esc(m.id)}" title="Report issue" aria-label="Report issue">${icon('ban',14)}</button></div></div><h2 class="cx-md-title">${esc(m.title)}</h2><p class="cx-md-desc">${esc(m.description)}</p><div class="cx-md-chips"><span><b>Status:</b> ${esc(m.status)}</span><span><b>Closes:</b> ${formatDate(m.closeDate)}${(() => { const ms = new Date(m.closeDate + 'T23:59:59Z').getTime() - Date.now(); if (ms <= 0 || ms > 7 * 86400000 || ['Resolved','Voided'].includes(m.status)) return ''; const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000); return ` · <b style="color:#f59e0b">${d ? `${d}d ${h}h left` : `${h}h left`}</b>`; })()}</span><span><b>Volume:</b> ${money(Math.max(Number(m.volume)||0,flow.totalAmount))} (${flow.totalUsers} traders)</span></div><div class="cx-md-tabs" role="tablist"><button type="button" class="cx-md-tab ${activeDetailTab==='trade'?'active':''}" data-md-tab="trade">Trade &amp; Chart</button><button type="button" class="cx-md-tab ${activeDetailTab==='activity'?'active':''}" data-md-tab="activity">Activity (${flow.totalOrders})</button><button type="button" class="cx-md-tab ${activeDetailTab==='rules'?'active':''}" data-md-tab="rules">Rules &amp; Payouts</button></div><div class="cx-md-pane" data-md-pane="trade" ${activeDetailTab==='trade'?'':'hidden'}><div class="cx-chart-toolbar"><strong id="marketTrendLabel" class="${trend==='up'?'positive':'negative'}">${trend==='up'?icon('trendingUp',14)+' Rising':icon('trendingDown',14)+' Falling'}</strong><div class="cx-chart-ranges">${['1H','24H','7D','ALL'].map(r=>`<button class="cx-chart-range ${state.marketChartRange===r?'active':''}" data-chart-range="${r}" data-chart-market="${esc(m.id)}">${r}</button>`).join('')}</div></div><div class="detail-chart live-market-chart cx-md-chart" id="marketDetailChart" data-chart-values="${esc(JSON.stringify(chartHistory))}">${chartSvg(chartHistory,trend==='up'?'#20b486':'#e05252')}</div>${m.temporaryPriceUntil&&Date.now()<Number(m.temporaryPriceUntil)?`<div class="stat-note" style="margin:6px 0">Temporary prices active until ${new Date(Number(m.temporaryPriceUntil)).toLocaleString()}.</div>`:''}${(()=>{const o0=m.outcomes?.[0],o1=m.outcomes?.[1];if(!o0||!o1)return '';const p0=Math.max(1,Math.min(99,Math.round(Number(o0.price||50))));const p1=Math.max(1,100-p0);return `<div class="cx-sentiment-wrap"><div class="cx-sentiment-labels"><span class="positive">${esc(o0.name)} ${p0}%</span><small>MARKET SENTIMENT</small><span class="negative">${esc(o1.name)} ${p1}%</span></div><div class="cx-sentiment-bar"><i class="yes" style="width:${p0}%"></i><i class="no" style="width:${p1}%"></i></div></div>`;})()}${m.category==='Elections'?`<div class="outcome-actions election-candidate-preview" style="margin-top:10px" id="marketDetailOutcomes">${m.outcomes.map(o=>m.status==='Open'?`<button class="outcome-btn election-candidate-row" data-pick="${esc(o.name)}" data-market-id="${esc(m.id)}" data-last-price="${o.price}"><strong>${esc(o.name)}</strong><b>${Number(o.price)}%</b><small>Share price ${money(o.price)} · Wins ₦100/sh</small></button>`:`<div class="outcome-btn election-candidate-row"><strong>${esc(o.name)}</strong><b>${Number(o.price)}%</b><small>Share price ${money(o.price)}</small></div>`).join('')}</div>${m.status==='Open'?'':'<div class="cx-election-coming-note">COMING SOON · Preview only until activated.</div>'}`:`<div class="outcome-actions ${m.outcomes.length>3?'multi-grid':''}" style="margin-top:10px" id="marketDetailOutcomes">${m.outcomes.map((o,i)=>`<button class="outcome-btn ${m.outcomes.length===2&&i===1?'no':''} ${o.name.toLowerCase()==='no'||o.name.toLowerCase()==='away'?'no':''}" data-pick="${esc(o.name)}" data-market-id="${esc(m.id)}" data-last-price="${o.price}"><strong>${esc(o.name)} · ${o.price}%</strong><small>${money(o.price)} / share · Pays ₦100 if right</small></button>`).join('')}</div>`}<div class="cx-payout-sim cx-md-sim" data-sim-price="${Number(simOutcome.price||50)}"><div class="cx-payout-sim-head"><div><div class="eyebrow">QUICK STAKE (${esc(simOutcome.name)})</div></div><div class="cx-sim-presets">${[200,500,1000,5000].map(amt=>{const sh=Math.max(1,Math.floor(amt/Math.max(1,Number(simOutcome.price||50))));return `<button type="button" class="cx-slip-preset ${simShares===sh?'active':''}" data-sim-shares="${sh}" data-sim-ngn="${amt}">₦${amt.toLocaleString()}</button>`;}).join('')}${m.status==='Open'?`<button type="button" class="btn" style="padding:4px 10px;font-size:11px;min-height:26px" data-sim-add-slip="${esc(m.id)}" data-sim-pick="${esc(simOutcome.name)}">+ Slip</button>`:''}</div></div><div class="cx-payout-sim-grid"><div><small>COST (${simShares} sh)</small><strong data-sim-cost>${money(simCost)}</strong></div><div><small>PAYOUT</small><strong class="positive" data-sim-payout>${money(simPayout)}</strong></div><div><small>PROFIT</small><strong class="positive" data-sim-profit>+${money(simPayout-simCost)}</strong></div></div></div>${(()=>{const rel=markets.filter(x=>x.id!==m.id&&x.status==='Open'&&x.category===m.category).slice(0,3);if(!rel.length)return '';return `<div class="cx-related-markets"><div class="eyebrow">MORE IN ${esc(m.category.toUpperCase())}</div><div class="cx-related-list">${rel.map(rm=>`<button type="button" class="cx-related-chip" data-market="${esc(rm.id)}"><span>${esc(rm.title)}</span><b>${Number(rm.outcomes?.[0]?.price||50)}%</b></button>`).join('')}</div></div>`;})()}</div><div class="cx-md-pane" data-md-pane="activity" ${activeDetailTab==='activity'?'':'hidden'}>${marketOrderFlowMarkup(m)}<section class="cx-market-depth" style="margin-top:10px"><div class="cx-market-depth-head"><div><div class="eyebrow">MARKET DEPTH</div></div><span class="cx-depth-caption">${flow.totalUsers} traders</span></div>${flow.outcomes.map(o=>`<div class="cx-depth-row"><div class="cx-depth-label"><b>${esc(o.name)}</b><span>${money(o.amount)} · ${o.shares} shares</span></div><div class="cx-depth-track"><i style="width:${Math.max(o.amount?4:0,o.amount/maxDemand*100)}%"></i></div></div>`).join('')}</section>${m.status==='Open'&&m.outcomes.some(o=>o.id)?`<div class="panel" style="margin-top:10px"><div class="eyebrow">LIMIT / TARGET ORDER</div><form id="limitOrderForm" class="form-grid" style="margin-top:8px"><div class="field"><label>Outcome</label><select name="outcomeId">${m.outcomes.filter(o=>o.id).map(o=>`<option value="${esc(o.id)}">${esc(o.name)} (${money(o.price)})</option>`).join('')}</select></div><div class="field"><label>Side</label><select name="side"><option value="BUY">Auto-Buy</option><option value="SELL">Auto-Sell</option></select></div><div class="field"><label>Shares</label><input type="number" name="shares" min="1" max="5000" value="10" required></div><div class="field"><label>Target (1–99%)</label><input type="number" name="targetPct" min="1" max="99" value="${Math.max(1,Math.min(99,Math.round(Number(simOutcome.probability??simOutcome.price))))}" required></div><div class="field full"><button type="submit" class="btn secondary" style="width:100%">Place Limit Order</button></div></form></div>`:''}<div class="panel" style="margin-top:10px"><div class="eyebrow">RECENT TRADES</div><div id="marketRecentTrades" style="margin-top:8px;display:grid;gap:6px"><div class="cx-skeleton cx-skeleton-line w-85"></div><div class="cx-skeleton cx-skeleton-line w-65"></div></div></div><div class="panel" style="margin-top:10px"><div class="eyebrow">MARKET DISCUSSION</div><form id="marketCommentForm" style="display:flex;gap:6px;margin:8px 0"><input name="body" maxlength="300" required placeholder="Share your take on this market…" style="flex:1;min-height:38px;padding:6px 10px;border-radius:10px;border:1px solid var(--cx-border);background:var(--cx-surface-2);color:var(--cx-text);font-size:12px"><button type="submit" class="btn secondary" style="padding:6px 12px;font-size:12px">Post</button></form><div id="marketCommentsFeed" style="display:grid;gap:6px"><div class="cx-skeleton cx-skeleton-line w-85"></div><div class="cx-skeleton cx-skeleton-line w-40"></div></div></div></div><div class="cx-md-pane" data-md-pane="rules" ${activeDetailTab==='rules'?'':'hidden'}>${['Resolved','Voided'].includes(m.status)?`<div class="panel" style="margin-bottom:10px;border-color:rgba(16,185,129,.35);background:rgba(16,185,129,.06)"><div class="eyebrow" style="color:#10b981">VERIFIED RESOLUTION PROOF</div><p style="margin:6px 0"><strong>Declared outcome:</strong> ${esc(m.resolution||'—')}${m.publishedAt?` · <small>${formatDate(m.publishedAt)}</small>`:''}</p>${m.resultRef?`<p style="margin:4px 0;font-size:12px"><strong>Official reference:</strong> ${esc(m.resultRef)}</p>`:''}${m.resolutionNote?`<p style="margin:4px 0;font-size:12px;color:var(--cx-muted)">${esc(m.resolutionNote)}</p>`:''}</div>`:''}<div class="panel"><div class="eyebrow">OUTCOME RULES</div><p style="margin:8px 0;line-height:1.6">${esc(m.rules)}</p><div class="stat-note">Resolution source: <b>${esc(m.source||'To be confirmed by market operator')}</b></div></div><div class="market-detail-disclosure" style="margin-top:10px"><b>How settlement works</b><p>Each winning share pays ₦100, losing shares pay ₦0, and voided markets refund your cost. Trades confirm with your 4-digit Wallet PIN.</p></div></div>`,'market-detail-modal');if(!liveRefresh){if(marketLiveTimer){clearInterval(marketLiveTimer);marketLiveTimer=null;}}$$('.cx-md-tab').forEach(btn=>btn.addEventListener('click',()=>{const t=btn.dataset.mdTab;state.marketDetailTab=t;$$('.cx-md-tab').forEach(b=>b.classList.toggle('active',b.dataset.mdTab===t));$$('.cx-md-pane').forEach(p=>{p.hidden=p.dataset.mdPane!==t;});}));$('#sharePickCardBtn')?.addEventListener('click',()=>downloadPredictionCardPng(m.title,simOutcome.name,simOutcome.price,m.category,m.history,m.settlementNgn||100));$('#limitOrderForm')?.addEventListener('submit',async ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(ev.currentTarget));try{if(typeof window.__cxCreateLimitOrder==='function'){await window.__cxCreateLimitOrder({marketId:m.id,outcomeId:d.outcomeId,side:d.side,shares:Number(d.shares),targetPrice:Number(d.targetPct)/100});toast('Limit order placed!');}}catch(err){toast(err?.message||'Could not place limit order.');}});if(typeof window.__cxFetchMarketTrades==='function'){window.__cxFetchMarketTrades(m.id).then(list=>{const el=$('#marketRecentTrades');if(!el)return;el.innerHTML=list.length?list.slice(0,8).map(t=>`<div style="display:flex;justify-content:space-between;font-size:12px;padding:6px 0;border-bottom:1px solid var(--cx-border)"><span><b>${esc(t.user_handle||'Member')}</b> ${t.side==='SELL'?'sold':'bought'} ${Number(t.shares)} <b>${esc(t.outcome_label)}</b></span><strong class="${t.side==='SELL'?'negative':'positive'}">${money(Number(t.net_amount_kobo||0)/100)}</strong></div>`).join(''):'<small style="color:var(--cx-muted)">No trades recorded yet on this market.</small>';}).catch(()=>{});}
 const loadComments=()=>{if(typeof window.__cxFetchMarketComments!=='function')return;window.__cxFetchMarketComments(m.id).then(list=>{const el=$('#marketCommentsFeed');if(!el)return;el.innerHTML=list.length?list.slice(0,15).map(c=>`<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;font-size:12px;padding:6px 0;border-bottom:1px solid var(--cx-border)"><div><b>${esc(c.user_handle||'Member')}</b>${c.college?` <small style="color:var(--cx-muted)">(${esc(c.college)})</small>`:''}<p style="margin:2px 0 0">${esc(c.body)}</p></div>${(isAdmin()||c.user_id===currentUser?.id)?`<button type="button" class="cx-icon-action danger" style="padding:4px" data-del-comment="${esc(c.id)}" aria-label="Delete comment">${icon('trash',12)}</button>`:''}</div>`).join(''):'<small style="color:var(--cx-muted)">No comments yet. Start the discussion!</small>';$$('[data-del-comment]',el).forEach(b=>b.addEventListener('click',async()=>{try{await window.__cxDeleteMarketComment(m.id,b.dataset.delComment);loadComments();toast('Comment removed.');}catch(err){toast(err?.message||'Could not delete.');}}));}).catch(()=>{});};
 loadComments();
 $('#marketCommentForm')?.addEventListener('submit',async ev=>{ev.preventDefault();const inp=ev.currentTarget.elements.body;const body=String(inp.value||'').trim();if(!body)return;try{if(typeof window.__cxPostMarketComment==='function'){await window.__cxPostMarketComment(m.id,body);inp.value='';loadComments();toast('Comment posted!');}}catch(err){toast(err?.message||'Could not post comment.');}});}
function refreshMarketDetail(id){const m=markets.find(x=>x.id===id);if(!m)return;const trend=marketTrend(m),color=trend==='up'?'#20b486':'#e05252';const chart=$('#marketDetailChart');if(chart){chart.innerHTML=chartSvg(m.history||[m.outcomes[0].price],color);chart.dataset.trend=trend;}const label=$('#marketTrendLabel');if(label){label.className=trend==='up'?'positive':'negative';label.innerHTML=trend==='up'?icon('trendingUp',14)+' Rising':icon('trendingDown',14)+' Falling';}const flowNode=$('#marketOrderFlow');if(flowNode)flowNode.outerHTML=marketOrderFlowMarkup(m);const outcomes=$('#marketDetailOutcomes');if(outcomes){m.outcomes.forEach(o=>{const btn=outcomes.querySelector(`[data-pick="${CSS.escape(o.name)}"]`);if(btn){const previous=Number(btn.dataset.lastPrice),move=o.price>previous?'up':o.price<previous?'down':'flat';btn.classList.remove('outcome-up','outcome-down','outcome-flat');btn.classList.add(`outcome-${move}`);btn.dataset.lastPrice=o.price;btn.innerHTML=`<strong>${esc(o.name)} · ${o.price}%</strong><small>Share price ${money(o.price)} · Pays ₦100 if correct</small>`;}});}}
function simulateMarketTick(id){const m=markets.find(x=>x.id===id);if(!m||m.status!=='Open')return false;return updateMarketDemandPrice(m,.16);}
function positionsAllocationMarkup(own){if(!own.length)return '';const totals={};let grand=0;own.forEach(p=>(p.selections||[]).forEach(sel=>{const m=markets.find(x=>x.id===sel.marketId);const cat=m?.category||'Campus';const amt=Math.max(0,Number(sel.cost??((Number(sel.price)||0)*(Number(sel.shares)||0)))||0);totals[cat]=(totals[cat]||0)+amt;grand+=amt;}));if(grand<=0)return '';const palette=['#2ec48a','#38bdf8','#a78bfa','#f59e0b','#f472b6','#94a3b8'];const entries=Object.entries(totals).sort((a,b)=>b[1]-a[1]);return `<div class="panel cx-alloc-panel"><div class="cx-alloc-head"><div><div class="eyebrow">PORTFOLIO ALLOCATION</div><strong>Exposure by category</strong></div><span>${money(grand)} total</span></div><div class="cx-alloc-bar">${entries.map(([c,v],i)=>`<span style="width:${(v/grand*100).toFixed(1)}%;background:${palette[i%palette.length]}" title="${esc(c)}: ${Math.round(v/grand*100)}%"></span>`).join('')}</div><div class="cx-alloc-legend">${entries.map(([c,v],i)=>`<span><i style="background:${palette[i%palette.length]}"></i>${esc(c)} <b>${Math.round(v/grand*100)}%</b></span>`).join('')}</div></div>`;}
function positionsPage(){const own=positions.filter(p=>p.userId===currentUser.id);const count=status=>own.filter(p=>positionStatus(p)===status).length;const invested=own.reduce((s,p)=>s+(Number(p.stake)||0),0);const currentVal=own.reduce((s,p)=>s+(p.selections||[]).reduce((a,sel)=>{const st=selectionState(sel),sh=Number(sel.shares)||0,cost=Number(sel.cost??((Number(sel.price)||0)*sh))||0;return a+(st==='Won'?Number(sel.potentialPayout??sh*100):st==='Lost'?0:st==='Voided'?cost:selectionPrice(sel)*sh);},0),0);const potential=own.reduce((s,p)=>s+(p.selections||[]).reduce((a,sel)=>{const st=selectionState(sel);return a+(['Won','Lost','Voided'].includes(st)?0:Number(sel.potentialPayout??((Number(sel.shares)||0)*100)));},0),0);const netPnl=currentVal-invested;const realizedPnl=own.filter(p=>['Won','Lost','Voided'].includes(positionStatus(p))).reduce((s,p)=>{const st=positionStatus(p);if(st==='Won')return s+(Number(p.potentialReturn||0)-Number(p.stake||0));if(st==='Lost')return s-Number(p.stake||0);return s;},0);const unrealizedPnl=netPnl-realizedPnl;const wonCount=count('Won'),lostCount=count('Lost'),openCount=count('Open')+count('Paused');const winRate=(wonCount+lostCount)>0?Math.round(wonCount/(wonCount+lostCount)*100):0;const ringCirc=2*Math.PI*22;const ringDash=(winRate/100)*ringCirc;const eqPts=own.slice().reverse().reduce((arr,p)=>{const prev=arr.length?arr[arr.length-1]:0;const val=(p.selections||[]).reduce((s,sel)=>s+selectionPrice(sel)*(Number(sel.shares)||0),0);arr.push(Math.max(1,Math.round((prev+val)/100)));return arr;},[]);const badges=computeUserBadges();const posFilter=state.posFilter||'All';const visible=own.filter(p=>{const st=positionStatus(p);if(posFilter==='Open')return st==='Open'||st==='Paused';if(posFilter==='Won')return st==='Won';if(posFilter==='Lost')return st==='Lost'||st==='Voided';return true;});const equityChart=eqPts.length?`<div class="panel cx-pos-panel" style="margin-bottom:14px"><div class="cx-alloc-head"><div><div class="eyebrow">PORTFOLIO EQUITY CURVE</div><strong>Cumulative position performance</strong></div><span>${own.length} positions</span></div><div style="height:120px;margin-top:8px">${chartSvg(eqPts,'#10b981')}</div></div>`:'';const badgesCard=badges.length?`<div class="panel cx-pos-panel" style="margin-bottom:14px"><div class="eyebrow">CAMPUS ACHIEVEMENT BADGES</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${badges.map(b=>`<span class="cx-cat-pill" title="${esc(b.desc)}">${icon(b.icon,13)} ${esc(b.label)}</span>`).join('')}</div></div>`:'';const monthKey=new Date().toISOString().slice(0,7);const monthOwn=own.filter(p=>String(p.date||p.settledAt||'').slice(0,7)===monthKey);const monthWon=monthOwn.filter(p=>positionStatus(p)==='Won').length;const monthLost=monthOwn.filter(p=>positionStatus(p)==='Lost').length;const monthNet=monthOwn.reduce((s,p)=>{const st=positionStatus(p);if(st==='Won')return s+(Number(p.potentialReturn||0)-Number(p.stake||0));if(st==='Lost')return s-Number(p.stake||0);return s;},0);const monthSummaryCard=own.length?`<div class="panel cx-pos-panel" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><div class="eyebrow">THIS MONTH SUMMARY</div><strong style="font-size:13px">${monthWon} Won · ${monthLost} Lost</strong></div><span class="cx-pos-pnl-badge ${monthNet>=0?'up':'down'}">${monthNet>=0?'+':'−'}${money(Math.abs(monthNet))}</span></div>`:'';return `${pageHead('YOUR MARKET ACTIVITY','My <span>positions.</span>','Track live positions, mark-to-market value, and official settlements.')}<section class="cx-pos-hero"><div class="cx-pos-hero-top"><div style="display:flex;align-items:center;gap:14px"><div class="cx-winrate-ring" title="Settled Win Rate"><svg viewBox="0 0 56 56" width="56" height="56"><circle class="cx-ring-bg" cx="28" cy="28" r="22"/><circle class="cx-ring-fg" cx="28" cy="28" r="22" stroke-dasharray="${ringDash.toFixed(1)} ${ringCirc.toFixed(1)}"/></svg><span>${(wonCount+lostCount)?winRate+'%':'—'}</span></div><div><span class="cx-pos-hero-kicker">PORTFOLIO VALUE</span><div class="cx-pos-hero-val">${money(currentVal)}</div></div></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${computeWinStreak(currentUser.id)>=1?`<span class="cx-streak-pill">🔥 ${computeWinStreak(currentUser.id)}W Streak</span>`:''}<span class="cx-pos-pnl-badge ${netPnl>=0?'up':'down'}">${netPnl>=0?'▲ +':'▼ '}${money(netPnl)} net</span><button type="button" class="btn secondary" style="padding:5px 10px;font-size:11px" data-share-portfolio-png data-port-val="${Math.round(currentVal)}" data-port-pnl="${Math.round(netPnl)}" data-port-wr="${winRate}" data-port-streak="${computeWinStreak(currentUser.id)}">${icon('share',12)} Share</button></div></div><div class="cx-pos-pnl-split"><span>Realized P&amp;L: <b class="${realizedPnl>=0?'positive':'negative'}">${realizedPnl>=0?'+':'−'}${money(Math.abs(realizedPnl))}</b></span><span>Unrealized P&amp;L: <b class="${unrealizedPnl>=0?'positive':'negative'}">${unrealizedPnl>=0?'+':'−'}${money(Math.abs(unrealizedPnl))}</b></span></div><div class="cx-pos-hero-grid"><div><small>INVESTED</small><b>${money(invested)}</b></div><div><small>POTENTIAL PAYOUT</small><b>${money(potential)}</b></div><div><small>OPEN / ACTIVE</small><b>${openCount}</b></div><div><small>WIN / LOSS</small><b>${wonCount}W · ${lostCount}L</b></div></div></section><div class="cx-pos-toolbar"><div class="cx-pos-filters" role="tablist">${[['All',`All (${own.length})`],['Open',`Active (${openCount})`],['Won',`Won (${wonCount})`],['Lost',`Settled / Lost (${lostCount+count('Voided')})`]].map(([k,lbl])=>`<button type="button" class="cx-pos-filter-btn ${posFilter===k?'active':''}" data-pos-filter="${k}">${lbl}</button>`).join('')}</div><span class="pill">${own.reduce((n,p)=>n+(p.selections||[]).length,0)} selections</span></div>${equityChart}${badgesCard}${monthSummaryCard}${positionsAllocationMarkup(own)}<div class="cx-sla-banner"><span>${icon('shield',15)} <strong>Settlement SLA:</strong> Markets settle within 24 hours of official source publication.</span><button type="button" class="cx-slip-clear" data-page="support">Dispute or support</button></div>${visible.length?`<div class="cx-positions-list">${visible.map(positionDetailedCard).join('')}</div>`:`<div class="panel cx-pos-panel"><div class="empty-state"><div class="empty-icon">${emptyIllustration('positions')}</div><h3>${own.length?'No positions match this filter':'Your positions will appear here'}</h3><p>${own.length?'Switch tabs above to view your other positions.':'Only successfully paid market selections appear in your portfolio.'}</p><button class="btn" data-page="markets">Explore markets ${icon('arrow',14)}</button></div></div>`}<p class="cx-position-disclaimer">Current value is an estimate based on the latest listed share price. Share quantities are fixed after purchase. A correct share pays ₦100, an incorrect share pays ₦0, and a voided market returns the affected purchase cost. For multi-selection positions, all selections must win before final settlement.</p>`;}
function walletPage(){
 const bal=wallet[currentUser.id]?.balance||0;
 const ownTx=transactions.filter(t=>t.userId===currentUser.id);
 const ownPositions=positions.filter(p=>p.userId===currentUser.id);
 const committed=ownPositions.filter(p=>positionStatus(p)==='Open').reduce((n,p)=>n+Number(p.stake||0),0);
 const pending=ownTx.filter(t=>t.status==='Pending');
 const approvedIn=ownTx.filter(t=>t.type==='Deposit'&&['Approved','Completed'].includes(t.status)).reduce((n,t)=>n+Number(t.netAmount??(t.amount-(t.fee||0))),0);
 const approvedOut=ownTx.filter(t=>t.type==='Withdrawal'&&['Approved','Completed'].includes(t.status)).reduce((n,t)=>n+Number(t.amount),0);
 const marketSpend=ownTx.filter(t=>/Market share purchase/i.test(t.type)).reduce((n,t)=>n+Number(t.amount||0),0);
 const payouts=ownTx.filter(t=>t.type==='Market payout'&&['Approved','Completed'].includes(t.status)).reduce((n,t)=>n+Number(t.amount||0),0);
 const walletId=`CX-${String(currentUser.id||'').replace(/[^a-z0-9]/gi,'').slice(-6).toUpperCase().padStart(6,'0')}`;
 const shown=state.walletHidden?'••••••••':money(bal);
 const last7=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));const key=d.toISOString().slice(0,10);const day=ownTx.filter(t=>(t.date||'').slice(0,10)===key);return {label:d.toLocaleDateString('en-NG',{weekday:'short'}),in:day.filter(t=>t.type==='Deposit'&&['Approved','Completed'].includes(t.status)).reduce((a,t)=>a+Number(t.netAmount??t.amount),0),out:day.filter(t=>['Withdrawal','Market share purchase'].includes(t.type)).reduce((a,t)=>a+Number(t.totalDebit??t.amount),0)};});
 const maxBar=Math.max(1,...last7.map(x=>Math.max(x.in,x.out)));
 const month=new Date().toISOString().slice(0,7);const monthTx=ownTx.filter(t=>(t.date||'').slice(0,7)===month);
 const wTab = state.walletTab || 'balance';
 const walletTabs = `<div class="cx-subnav" role="tablist" aria-label="Wallet sections">
   <button type="button" class="cx-subnav-btn ${wTab==='balance'?'active':''}" data-wallet-tab="balance">${icon('wallet',14)} Balance &amp; Card</button>
   <button type="button" class="cx-subnav-btn ${wTab==='analytics'?'active':''}" data-wallet-tab="analytics">${icon('chart',14)} Cash Flow</button>
   <button type="button" class="cx-subnav-btn ${wTab==='activity'?'active':''}" data-wallet-tab="activity">${icon('receipt',14)} Transactions</button>
   <button type="button" class="cx-subnav-btn ${wTab==='security'?'active':''}" data-wallet-tab="security">${icon('shield',14)} Security &amp; Export</button>
 </div>`;
 return `${pageHead('CAMPUSX FINANCIAL','Your <span>wallet.</span>','A premium view of your money, market commitments and account activity.')}
 ${walletTabs}
 ${wTab==='balance'?`
 <section class="cx-wl-hero">
   <div class="cx-wl-top">
     <div class="cx-wl-brand"><img src="assets/campusx.svg" alt="CampusX"><strong>CampusX Wallet</strong></div>
     <div class="cx-wl-top-right">
       <button type="button" class="cx-wl-pts-pill" data-action="refer-earn">${icon('sparkles',13)} ${money(Number(wallet[currentUser.id]?.referralPoints||0))} pts</button>
       <button type="button" class="cx-ov-circle-btn" data-action="notifications" aria-label="Notifications">${icon('bell',16)}</button>
     </div>
   </div>
   <div class="cx-wl-bal-label">Available balance</div>
   <div class="cx-wl-bal-row">
     <div class="cx-wl-bal-num cx-num">${shown}</div>
     <button type="button" class="cx-ov-eye" data-action="toggle-wallet-balance" aria-label="${state.walletHidden?'Show':'Hide'} balance">${icon('eye',17)}</button>
     ${(()=>{const net7=last7.reduce((s,d)=>s+d.in-d.out,0);return `<span class="cx-pos-pnl-badge ${net7>=0?'up':'down'}" style="margin-left:auto;font-size:11px">${net7>=0?'+':'−'}${money(Math.abs(net7))} 7d</span>`;})()}
   </div>
   <div class="cx-wl-breakdown-strip"><span><small>Withdrawable</small><b>${state.walletHidden?'••••':money(Math.max(0,bal-Number(wallet[currentUser.id]?.referralPoints||0)-Number(wallet[currentUser.id]?.testCredit||0)))}</b></span><span><small>Bonus Points</small><b>${state.walletHidden?'••••':money(Number(wallet[currentUser.id]?.referralPoints||0))}</b></span><span><small>Pending Out</small><b>${state.walletHidden?'••••':money(pending.filter(t=>t.type==='Withdrawal').reduce((s,t)=>s+Number(t.amount||0),0))}</b></span></div>
   ${(()=>{const totFlow=approvedIn+payouts+marketSpend;const lastDep=ownTx.find(t=>t.type==='Deposit'&&Number(t.amount||0)>=200);return `${totFlow>0?`<div class="cx-wl-ratio-wrap"><div class="cx-wl-ratio-bar"><i class="dep" style="width:${(approvedIn/totFlow*100).toFixed(1)}%"></i><i class="pay" style="width:${(payouts/totFlow*100).toFixed(1)}%"></i><i class="spd" style="width:${(marketSpend/totFlow*100).toFixed(1)}%"></i></div><div class="cx-wl-ratio-legend"><span><i class="dep"></i>In ${money(approvedIn)}</span><span><i class="pay"></i>Won ${money(payouts)}</span><span><i class="spd"></i>Spent ${money(marketSpend)}</span></div></div>`:''}${lastDep?`<button type="button" class="cx-repeat-dep-btn" data-repeat-deposit="${Math.round(Number(lastDep.amount))}">↻ Repeat last deposit (${money(lastDep.amount)})</button>`:''}`;})()}
   <div class="cx-wl-quick-grid">
     <button type="button" class="cx-wl-quick" data-action="deposit"><span class="cx-wl-quick-ic is-emerald">${icon('plus',19)}</span><small>Add money</small></button>
     <button type="button" class="cx-wl-quick" data-action="withdraw"><span class="cx-wl-quick-ic is-teal">${icon('arrowUpRight',19)}</span><small>Withdraw</small></button>
     <button type="button" class="cx-wl-quick" data-action="wallet-pin"><span class="cx-wl-quick-ic is-indigo">${icon('shield',19)}</span><small>Wallet PIN</small></button>
     <button type="button" class="cx-wl-quick" data-action="refer-earn"><span class="cx-wl-quick-ic is-amber">${icon('sparkles',19)}</span><small>Rewards</small></button>
   </div>
 </section>
 <section class="cx-wl-sheet">
   <div class="cx-ov-list-head">
     <h3>Cards &amp; accounts</h3>
     <button type="button" class="cx-ov-add-link" data-action="payment-settings">Manage ›</button>
   </div>
   <div class="cx-wl-cards-row">
     <div class="cx-wl-card-primary">
       <div class="cx-wl-card-top"><span>CampusX</span><span>NAIRA WALLET</span></div>
       <div class="cx-wl-card-mid"><strong>${state.walletIdHidden?'•••• '+walletId.slice(-4):walletId}</strong><button type="button" class="cx-wl-id-eye" data-action="toggle-wallet-id" aria-label="Toggle wallet ID">${icon('eye',14)}</button></div>
       <div class="cx-wl-card-bot"><small>${esc(currentUser.name.toUpperCase())}</small><img src="assets/campusx.svg" alt=""></div>
     </div>
     <button type="button" class="cx-wl-card-mint" data-action="refer-earn">
       <span class="cx-wl-mint-ic">${icon('sparkles',16)}</span>
       <small>Trading Points</small>
       <strong class="cx-num">${state.walletHidden?'••••':money(Number(wallet[currentUser.id]?.referralPoints||0))}</strong>
       <em>Withdrawable: ${state.walletHidden?'••••':money(Math.max(0,bal-Number(wallet[currentUser.id]?.referralPoints||0)))}</em>
     </button>
   </div>
   <button type="button" class="cx-wl-banner" data-action="refer-earn">
     <span class="cx-wl-banner-ic">${icon('sparkles',17)}</span>
     <span class="cx-wl-banner-copy"><b>Earn ₦100 points per friend</b><small>Share your code &amp; trade when they place their 1st trade</small></span>
     <span>${icon('arrowRight',15)}</span>
   </button>
   <div class="cx-ov-list-head">
     <h3>Recent activity</h3>
     <button type="button" class="cx-ov-add-link" data-page="transactions">View all</button>
   </div>
   <div class="cx-ov-list">${ownTx.length?ownTx.slice(0,5).map(t=>`<button type="button" class="cx-ov-list-row" data-receipt="${esc(t.id)}"><span class="cx-ov-row-icon">${t.type==='Deposit'?icon('arrowDown',16):t.type==='Withdrawal'?icon('arrowUpRight',16):icon('layers',16)}</span><span class="cx-ov-row-copy"><strong>${esc(t.type)}</strong><small>${formatDate((t.date||today()).slice(0,10))} · ${esc(t.status)}</small></span><span class="cx-ov-row-val"><strong>${t.type==='Deposit'?'+':'−'}${state.walletHidden?'••••':money(t.amount)}</strong><small>${esc(t.method||'Wallet')}</small></span></button>`).join(''):'<div class="cx-wallet-empty" style="padding:18px 0"><strong>No activity yet</strong><p>Your deposits, withdrawals and trades appear here.</p></div>'}</div>
 </section>
 `:''}
 ${wTab==='analytics'?`
 <div class="cx-wallet-feature-grid">
  <section class="cx-wallet-virtual-card"><div class="cx-vcard-top"><img src="assets/campusx.svg" alt="CampusX"><span>WALLET CARD</span></div><div class="cx-vcard-logo-wrap"><img src="assets/campusx.svg" alt="CampusX logo"></div><div class="cx-vcard-number">•••• &nbsp; •••• &nbsp; •••• &nbsp; ${walletId.slice(-4)}</div><div class="cx-vcard-bottom"><div><small>CARDHOLDER</small><strong>${esc(currentUser.name.toUpperCase())}</strong></div><div><small>STATUS</small><strong>ACTIVE</strong></div><img class="cx-vcard-mark-logo" src="assets/campusx.svg" alt="CampusX"></div><div class="cx-vcard-note">CampusX wallet identification card · Not a bank-issued debit card</div></section>
  <section class="panel cx-wallet-monthly"><div class="cx-wallet-section-head"><div><div class="eyebrow">MONTHLY OVERVIEW</div><h2>This month</h2><p>Wallet activity summary</p></div><span class="cx-wallet-month-tag">${new Date().toLocaleDateString('en-NG',{month:'short',year:'numeric'})}</span></div><div class="cx-monthly-grid"><div><small>Deposits</small><strong>${state.walletHidden?'••••':money(monthTx.filter(t=>t.type==='Deposit'&&['Approved','Completed'].includes(t.status)).reduce((a,t)=>a+Number(t.netAmount??t.amount),0))}</strong></div><div><small>Withdrawals</small><strong>${state.walletHidden?'••••':money(monthTx.filter(t=>t.type==='Withdrawal'&&['Approved','Completed'].includes(t.status)).reduce((a,t)=>a+Number(t.amount),0))}</strong></div><div><small>Market purchases</small><strong>${state.walletHidden?'••••':money(monthTx.filter(t=>/Market share purchase/i.test(t.type)).reduce((a,t)=>a+Number(t.amount),0))}</strong></div><div><small>Market payouts</small><strong>${state.walletHidden?'••••':money(monthTx.filter(t=>t.type==='Market payout').reduce((a,t)=>a+Number(t.amount),0))}</strong></div></div></section>
 </div>
 <section class="panel cx-wallet-analytics"><div class="cx-wallet-section-head"><div><div class="eyebrow">CASH FLOW</div><h2>Wallet activity</h2><p>Approved deposits and wallet outflows over the last 7 days</p></div><span class="cx-wallet-month-tag">Last 7 days</span></div><div class="cx-wallet-chart">${last7.map(d=>`<div class="cx-wallet-chart-day"><div class="cx-wallet-bars"><i class="in" style="height:${Math.max(3,d.in/maxBar*100)}%" title="Deposits ${money(d.in)}"></i><i class="out" style="height:${Math.max(3,d.out/maxBar*100)}%" title="Outflows ${money(d.out)}"></i></div><small>${d.label}</small></div>`).join('')}</div><div class="cx-wallet-chart-legend"><span><i class="in"></i> Deposits</span><span><i class="out"></i> Outflows</span></div><div class="cx-wallet-analytics-foot"><span>Market purchases <strong>${state.walletHidden?'••••':money(marketSpend)}</strong></span><span>Market payouts <strong>${state.walletHidden?'••••':money(payouts)}</strong></span></div></section>
 `:''}
 ${wTab==='activity'?`
 <section class="panel cx-wallet-activity"><div class="cx-wallet-section-head"><div><div class="eyebrow">ACCOUNT ACTIVITY</div><h2>Recent transactions</h2><p>Your deposits, withdrawals and market activity.</p></div><button class="cx-wallet-text-link" data-page="transactions">See all ${icon('arrow',13)}</button></div>${ownTx.length?ownTx.slice(0,10).map(t=>`<button class="cx-wallet-tx cx-wallet-tx-button" data-receipt="${esc(t.id)}"><span class="cx-wallet-tx-icon ${t.type==='Deposit'?'deposit':t.type==='Withdrawal'?'withdraw':'market'}">${t.type==='Deposit'?icon('arrowDown',15):t.type==='Withdrawal'?icon('arrowUpRight',15):icon('layers',15)}</span><span class="cx-wallet-tx-copy"><strong>${esc(t.type)}</strong><small>${formatDate((t.date||today()).slice(0,10))} · ${esc(t.reference||'CampusX transaction')}</small></span><span class="cx-wallet-tx-amount"><strong>${t.type==='Deposit'?'+':'−'}${state.walletHidden?'••••':money(t.amount)}</strong><small class="${t.status==='Approved'||t.status==='Completed'?'positive':t.status==='Rejected'?'negative':'pending-text'}">${esc(t.status)}</small></span></button>`).join(''):`<div class="cx-wallet-empty"><span>↔</span><strong>No activity yet</strong><p>Your wallet transactions will appear here.</p></div>`}</section>
 `:''}
 ${wTab==='security'?`
 <aside class="cx-wallet-side" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px"><section class="cx-wallet-info-card"><span class="cx-wallet-info-icon">${icon('shield',18)}</span><div><strong>Wallet security</strong><p>${wallet[currentUser.id]?.pinHash?'A wallet PIN is configured.':'Set a wallet PIN for an extra confirmation step.'}</p><button data-action="wallet-pin">${wallet[currentUser.id]?.pinHash?'Change wallet PIN':'Set wallet PIN'} <svg class="cx-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></button></div></section><section class="cx-wallet-info-card"><span class="cx-wallet-info-icon">${icon('bell',18)}</span><div><strong>Device push alerts</strong><p>Get instant lock-screen alerts when your withdrawals complete or markets settle.</p><button type="button" class="${window.__cxUserPushActive?'is-active':''}" data-enable-user-push>${window.__cxUserPushActive?'✓ Device Alerts On':'Enable Device Alerts'}</button></div></section><section class="cx-wallet-info-card"><span class="cx-wallet-info-icon">${icon('receipt',18)}</span><div><strong>Payment gateway</strong><p>Deposits run via SquadCo; withdrawals use manual bank payout.</p><button data-action="deposit">Add money via SquadCo <svg class="cx-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></button></div></section><section class="cx-wallet-info-card"><span class="cx-wallet-info-icon">${icon('download',18)}</span><div><strong>Export your activity</strong><p>Keep a copy of your wallet transactions for your records.</p><button data-action="export-transactions">Download CSV <svg class="cx-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></button></div></section></aside>
 ${(()=>{const banks=typeof savedBeneficiaries!=='undefined'&&Array.isArray(savedBeneficiaries[currentUser.id])?savedBeneficiaries[currentUser.id]:[];if(!banks.length)return '';return `<section class="panel cx-wallet-activity" style="margin-top:12px"><div class="cx-wallet-section-head"><div><div class="eyebrow">SAVED BANK ACCOUNTS</div><h2>1-Tap Withdrawal Accounts</h2><p>Verified accounts saved for faster withdrawals.</p></div></div><div style="display:grid;gap:8px">${banks.map(b=>`<div class="position-card"><div class="position-main"><strong>${esc(b.bankName||b.bank_name)} · ${esc(b.accountNumber||b.account_number)}</strong><small>${esc(b.accountName||b.account_name||'Verified account')}</small></div><div class="position-side"><button type="button" class="cx-icon-action danger" data-delete-beneficiary="${esc(b.id)}" title="Remove saved bank">${icon('trash',14)}</button></div></div>`).join('')}</div></section>`;})()}
 `:''}`;
}
function transactionRow(t){const feeLine=t.fee?` · Fee ${money(t.fee)}`:'';const netLine=t.netAmount!=null?` · Net ${money(t.netAmount)}`:t.totalDebit?` · Total debit ${money(t.totalDebit)}`:'';const stamp=new Date(t.createdAt||t.date||Date.now()).toLocaleString('en-NG');return `<div class="position-card"><div class="position-main"><strong>${esc(t.type)} · ${money(t.amount)}</strong><small>${esc(t.id)} · ${stamp} · ${esc(t.reference||'Request')}${feeLine}${netLine}</small></div><div class="position-side"><strong class="${t.status==='Approved'||t.status==='Completed'?'positive':t.status==='Rejected'?'negative':''}">${esc(t.status)}</strong><small>${esc(t.method||'CampusX wallet')}</small></div></div>`;}
function transactionsPage(){
 const own=transactions.filter(t=>t.userId===currentUser.id);
 const filtered=own.filter(t=>(state.txFilter==='All'||t.type===state.txFilter)&&(`${t.type} ${t.reference||''} ${t.method||''} ${t.status}`).toLowerCase().includes(state.txSearch.toLowerCase()));
 const totalIn=own.filter(t=>(t.type==='Deposit'||t.type==='Market payout'||t.type==='Referral bonus')&&['Approved','Completed'].includes(t.status)).reduce((s,t)=>s+Number(t.netAmount??t.amount??0),0);
 const totalOut=own.filter(t=>t.type==='Withdrawal'||/Market share purchase/i.test(t.type)).reduce((s,t)=>s+Number(t.totalDebit??t.amount??0),0);
 const pendingCount=own.filter(t=>/Pending/i.test(t.status||'')).length;
 const txCard=t=>{
  const isIn=t.type==='Deposit'||t.type==='Market payout'||t.type==='Referral bonus';
  const isPayout=t.type==='Market payout'||t.type==='Referral bonus';
  const ic=t.type==='Deposit'?'arrowDown':t.type==='Withdrawal'?'trendingUp':isPayout?'sparkles':'chart';
  const tone=t.type==='Deposit'?'is-in':t.type==='Withdrawal'?'is-out':isPayout?'is-win':'is-trade';
  const stCls=/Approved|Completed/i.test(t.status)?'ok':/Rejected|Failed/i.test(t.status)?'bad':'wait';
  const stamp=new Date(t.createdAt||t.date||Date.now()).toLocaleString('en-NG',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const feeNote=t.fee?` · Fee ${money(t.fee)}`:'';
  const stLow=String(t.status||'').toLowerCase();
  const wdStep=t.type==='Withdrawal'?(() => {
   if(stLow.includes('reject')||stLow.includes('fail'))return `<div class="cx-wd-tracker is-rejected"><span>Submitted</span><i></i><span>Rejected &amp; Refunded</span></div>`;
   const s2=stLow==='approved'||stLow==='completed'||stLow.includes('successful');
   const s3=stLow==='completed'||stLow.includes('successful');
   const bankRef=t.bankTransferReference||t.bank_transfer_reference||'';
   return `<div class="cx-wd-tracker"><span class="done">1. Submitted</span><i class="${s2?'done':''}"></i><span class="${s2?'done':''}">2. Approved</span><i class="${s3?'done':''}"></i><span class="${s3?'done':''}">3. Completed${bankRef?` (${esc(bankRef)})`:''}</span></div>`;
  })():'';
  return `<article class="cx-tx-item"><div class="cx-tx-ic ${tone}">${icon(ic,16)}</div><div class="cx-tx-main"><strong>${esc(t.type)}</strong><small>${stamp}${feeNote}</small>${wdStep}</div><div class="cx-tx-right"><strong class="cx-tx-amt ${isIn?'positive':''}">${isIn?'+':'-'}${money(t.netAmount??t.amount)}</strong><div class="cx-tx-meta"><span class="cx-tx-pill ${stCls}">${esc(t.status)}</span><button type="button" class="cx-tx-receipt" data-receipt="${esc(t.id)}">Receipt</button></div></div></article>`;
 };
 return `${pageHead('ACCOUNT HISTORY','Your <span>transactions.</span>','Search, filter and review every wallet movement.',`<button class="btn secondary" data-action="export-transactions">${icon('download',14)} Export CSV</button>`)}<section class="cx-tx-summary"><div class="cx-tx-kpi"><small>TOTAL INFLOW</small><strong class="positive">${money(totalIn)}</strong></div><div class="cx-tx-kpi"><small>TOTAL OUTFLOW</small><strong>${money(totalOut)}</strong></div><div class="cx-tx-kpi"><small>RECORDS / PENDING</small><strong>${own.length} · ${pendingCount} pending</strong></div></section><div class="panel cx-transactions-panel cx-tx-panel"><div class="cx-notif-tabs" role="tablist" style="margin-bottom:10px">${[['All','All'],['Deposit','Deposits'],['Withdrawal','Withdrawals'],['Market share purchase','Trades'],['Market payout','Payouts']].map(([k,lbl])=>`<button type="button" class="cx-notif-tab ${state.txFilter===k?'active':''}" data-tx-chip="${k}">${lbl}</button>`).join('')}</div><div class="cx-transactions-tools"><input id="txSearch" type="search" placeholder="Search transactions, references, status…" value="${esc(state.txSearch)}"><select id="txFilter"><option ${state.txFilter==='All'?'selected':''}>All</option>${['Deposit','Withdrawal','Market share purchase','Market payout'].map(x=>`<option ${state.txFilter===x?'selected':''}>${x}</option>`).join('')}</select></div>${filtered.length?`<div class="cx-tx-list">${filtered.map(txCard).join('')}</div>`:`<div class="empty-state"><div class="empty-icon">↔</div><h3>${own.length?'No matching transactions':'No transactions recorded'}</h3><p>${own.length?'Try another search or filter.':'When you submit a wallet request, its status will be shown here.'}</p></div>`}</div>`;
}
function suggestionPage(){return `${pageHead('COMMUNITY IDEAS','Suggest a <span>market.</span>','Share a measurable campus event that could become a market.') }<form class="panel form-grid" id="suggestForm"><div class="field"><label>Market title</label><input name="title" required placeholder="e.g. Which college will win…"></div><div class="field"><label>Category</label><select name="category"><option>Campus</option><option>Elections</option><option>Sports</option><option>Entertainment</option><option>Fashion</option></select></div><div class="field"><label>College / group</label><select name="college"><option>Campus-wide</option><option>SUG</option>${COLLEGES.map(c=>`<option>${c}</option>`).join('')}<option>Inter-college</option></select></div><div class="field"><label>Department (optional)</label><input name="department" placeholder="Department name"></div><div class="field full"><label>How should the outcome be resolved?</label><textarea name="rules" required placeholder="Describe the event, the possible outcomes and the official source that can verify the result."></textarea></div><div class="field full"><label>Official source / event link</label><input name="source" placeholder="Official notice, organiser page or result source"></div><div class="field full"><label>Contact email</label><input name="email" type="email" value="${esc(currentUser.email||'')}" required></div><div class="field full"><button class="btn" type="submit">Submit market suggestion ${icon('arrow',14)}</button></div></form>`;}
function profilePage(){return `${pageHead('ACCOUNT CENTRE','Your <span>profile.</span>','Your CampusX identity, campus details and account controls.')}
<section class="cx-profile-hero"><div class="cx-profile-avatar">${esc(initials(currentUser.name))}<span class="cx-profile-online"></span></div><div class="cx-profile-identity"><span class="cx-profile-kicker">CAMPUSX MEMBER</span><h2>${esc(currentUser.name)}</h2><p><button type="button" class="cx-copy-handle-pill" data-copy-text="@${esc(currentUser.username)}" title="Copy username">@${esc(currentUser.username)} ❐</button> · ${esc(currentUser.email||'Email not added')}</p><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${isAdmin()?`<span class="cx-profile-role">${icon('shield-check',13)} ${esc(currentUser.adminRole||'Creator')}</span>`:'<span class="cx-profile-member">Verified account profile</span>'}${currentUser.college?`<span class="cx-profile-college-pill">✓ ${esc(currentUser.college)} Verified</span>`:''}</div></div><button class="btn secondary cx-profile-settings-btn" data-page="settings">${icon('settings',15)} Settings</button></section>
${(()=>{const checks=[Boolean(currentUser.name),Boolean(currentUser.phone),Boolean(currentUser.college),Boolean(currentUser.department),Boolean(wallet[currentUser.id]?.pinHash)];const pct=Math.round((checks.filter(Boolean).length/checks.length)*100);return `<div class="panel" style="margin-bottom:14px;padding:12px 16px"><div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:6px"><strong>Profile completion</strong><b>${pct}%</b></div><div class="cx-ft-prog-bar"><span style="width:${pct}%"></span></div>${pct<100?'<small style="display:block;margin-top:6px;color:var(--cx-muted)">Add your phone, college, department &amp; Wallet PIN to reach 100%.</small>':''}</div>`;})()}
<div class="cx-profile-layout"><section class="panel cx-profile-panel"><div class="cx-profile-section-head"><div><div class="eyebrow">PERSONAL INFORMATION</div><h2>Profile details</h2><p>Keep your account information up to date.</p></div><span class="cx-profile-section-icon">${icon('user',18)}</span></div><form id="profileForm" class="form-grid cx-profile-form"><div class="field"><label>Full name</label><input name="name" required maxlength="80" autocomplete="name" value="${esc(currentUser.name)}"></div><div class="field"><label>Campus username</label><input value="@${esc(currentUser.username)}" disabled></div><div class="field"><label>Email address</label><input type="email" value="${esc(currentUser.email||'')}" disabled><small class="field-hint">Your sign-in email is fixed for account security. Contact support if it needs correction.</small></div><div class="field"><label>Phone number</label><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" value="${esc(currentUser.phone||'')}" placeholder="Add your phone number"></div><div class="field"><label>College</label><select name="college"><option value="">Select college</option>${COLLEGES.map(c=>`<option value="${c}" ${currentUser.college===c?'selected':''}>${c}</option>`).join('')}</select></div><div class="field"><label>Department</label><input name="department" maxlength="80" value="${esc(currentUser.department||'')}" placeholder="Your department"></div><div class="field full cx-profile-form-foot"><span class="field-hint">Your username and sign-in email cannot be edited here.</span><button class="btn">Save changes ${icon('arrow',14)}</button></div></form></section>
<aside class="cx-profile-side"><section class="panel cx-profile-quick"><div class="eyebrow">INVITE &amp; EARN REWARDS</div><p style="font-size:12px;margin:6px 0">Share your campus referral link to invite friends to CampusX.</p><div style="display:flex;gap:6px;align-items:center"><input readonly value="${esc(`${window.location.origin}/?ref=${currentUser.username}`)}" style="flex:1;min-width:0;font-size:11px;padding:7px 9px;border-radius:8px;border:1px solid var(--cx-border);background:var(--cx-surface-2);color:var(--cx-text)"><button type="button" class="btn secondary" style="padding:7px 10px;font-size:11px" onclick="navigator.clipboard?.writeText('${esc(`${window.location.origin}/?ref=${currentUser.username}`)}').then(()=>toast('Referral link copied!'))">Copy</button></div></section><section class="panel cx-profile-quick"><div class="eyebrow">ACCOUNT OVERVIEW</div><div class="cx-profile-quick-row"><span>${icon('calendar',16)} Member since</span><strong>${currentUser.createdAt?new Date(currentUser.createdAt).toLocaleDateString('en-NG',{month:'short',year:'numeric'}):'Recently'}</strong></div><div class="cx-profile-quick-row"><span>${icon('shield-check',16)} Account status</span><strong class="cx-profile-active">Active</strong></div><div class="cx-profile-quick-row"><span>${icon('lock',16)} Security</span><strong>${wallet[currentUser.id]?.pinHash?'Wallet PIN set':'Wallet PIN not set'}</strong></div></section><section class="panel cx-profile-links"><div class="eyebrow">ACCOUNT PREFERENCES</div><button data-page="settings"><span class="cx-profile-link-icon">${icon('sliders',17)}</span><span><b>Preferences</b><small>Theme and notification controls</small></span>${icon('chevron',15)}</button><button data-action="wallet-pin"><span class="cx-profile-link-icon">${icon('key',17)}</span><span><b>Wallet security</b><small>Manage your transaction PIN</small></span>${icon('chevron',15)}</button><button data-page="activity"><span class="cx-profile-link-icon">${icon('clock',17)}</span><span><b>Account activity</b><small>Review recent account actions</small></span>${icon('chevron',15)}</button><button data-page="security"><span class="cx-profile-link-icon">${icon('shield',17)}</span><span><b>Security centre</b><small>Password and account activity</small></span>${icon('chevron',15)}</button><button data-page="privacy"><span class="cx-profile-link-icon">${icon('database',17)}</span><span><b>Privacy & account</b><small>Export data or request closure</small></span>${icon('chevron',15)}</button><button data-page="help"><span class="cx-profile-link-icon">${icon('message',17)}</span><span><b>Help centre</b><small>FAQs and support contact</small></span>${icon('chevron',15)}</button><button data-page="policies"><span class="cx-profile-link-icon">${icon('receipt',17)}</span><span><b>Rules & policies</b><small>Fees and participation rules</small></span>${icon('chevron',15)}</button></section><section class="cx-profile-signout"><div><b>Need to leave CampusX?</b><small>You can safely sign out of this device.</small></div><button class="btn secondary" data-action="logout">${icon('log-out',15)} Sign out</button></section></aside></div>`;}
function settingsPage(){const p=userPrefs();return `${pageHead('ACCOUNT PREFERENCES','Profile <span>settings.</span>','Manage your appearance, notifications, security and data preferences.')}
<div class="cx-settings-layout"><div class="cx-settings-main"><section class="panel cx-settings-card"><div class="cx-profile-section-head"><div><div class="eyebrow">APPEARANCE</div><h2>Make CampusX yours</h2><p>Choose the interface that feels right on your device.</p></div><span class="cx-profile-section-icon">${icon('sun-moon',18)}</span></div><div class="cx-theme-choice"><div class="cx-theme-preview dark-preview"><span></span><i></i><i></i><i></i><b>Dark</b></div><div class="cx-theme-preview light-preview"><span></span><i></i><i></i><i></i><b>Light</b></div><div class="cx-theme-choice-copy"><strong>${state.themePreference==='system'?'Following device appearance':state.themePreference==='night'?'Night auto-schedule (7 PM – 7 AM)':state.theme==='dark'?'Dark appearance':'Light appearance'}</strong><small>${state.themePreference==='system'?'CampusX automatically matches your phone or computer.':state.themePreference==='night'?'Switches to Dark Mode automatically from 7:00 PM to 7:00 AM.':`Manual ${state.theme} mode is active.`}</small><div class="cx-theme-mode-options"><button class="btn ${state.themePreference==='system'?'':'secondary'}" data-theme-choice="system" aria-pressed="${state.themePreference==='system'}">${icon('sun-moon',14)} System</button><button class="btn ${state.themePreference==='light'?'':'secondary'}" data-theme-choice="light" aria-pressed="${state.themePreference==='light'}">${icon('sun',14)} Light</button><button class="btn ${state.themePreference==='dark'?'':'secondary'}" data-theme-choice="dark" aria-pressed="${state.themePreference==='dark'}">${icon('moon',14)} Dark</button><button class="btn ${state.themePreference==='night'?'':'secondary'}" data-theme-choice="night" aria-pressed="${state.themePreference==='night'}">🌙 Night (7PM–7AM)</button></div></div></div></section>
<section class="panel cx-settings-card"><div class="cx-profile-section-head"><div><div class="eyebrow">NOTIFICATION PREFERENCES</div><h2>Stay informed</h2><p>Choose the CampusX updates you want to receive.</p></div><span class="cx-profile-section-icon">${icon('bell',18)}</span></div><div class="cx-settings-options">${[['marketAlerts','Market activity','Price movements and updates to markets you follow'],['accountAlerts','Account activity','Wallet, deposit, withdrawal and position updates'],['announcements','CampusX announcements','News and notices published by CampusX creators'],['emailUpdates','Email updates','Optional product news and service information'],['hapticFeedback','Haptic tap feedback','Subtle vibration on mobile when picking outcomes or confirming trades']].map(([key,title,desc])=>`<label class="cx-setting-row"><span><b>${title}</b><small>${desc}</small></span><input type="checkbox" data-pref="${key}" ${p[key]!==false&&(p[key]||key==='hapticFeedback')?'checked':''}><i class="cx-switch"></i></label>`).join('')}</div><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px;padding-top:12px;border-top:1px solid var(--cx-border)"><div><b style="font-size:13px">Device push notifications</b><div style="font-size:11px;color:var(--cx-muted)">Receive real alerts for completed withdrawals and market wins.</div></div><button type="button" class="btn secondary ${window.__cxUserPushActive?'is-active':''}" data-enable-user-push>${window.__cxUserPushActive?'✓ Device Alerts On':'Enable Device Alerts'}</button></div><p class="cx-settings-note">Your choices help tailor the updates shown in your CampusX experience.</p></section>
<section class="panel cx-settings-card"><div class="cx-profile-section-head"><div><div class="eyebrow">SECURITY</div><h2>Sign-in password</h2><p>Update the password used to access your CampusX account.</p></div><span class="cx-profile-section-icon">${icon('lock',18)}</span></div><form id="changePasswordForm" class="form-grid cx-password-form"><div class="field full"><label>Current password</label><input name="currentPassword" type="password" autocomplete="current-password" required minlength="6"></div><div class="field"><label>New password</label><input name="newPassword" type="password" autocomplete="new-password" required minlength="8"></div><div class="field"><label>Confirm new password</label><input name="confirmPassword" type="password" autocomplete="new-password" required minlength="8"></div><div class="field full"><small class="field-hint">Use at least 8 characters. Avoid reusing a password from another site.</small><button class="btn">Update password ${icon('arrow',14)}</button></div></form><div class="cx-security-divider"></div><div class="cx-security-wallet"><span class="cx-profile-link-icon">${icon('key',17)}</span><span><b>Wallet transaction PIN</b><small>${wallet[currentUser.id]?.pinHash?'A wallet PIN is configured.':'Set a PIN before requesting withdrawals.'}</small></span><button class="btn secondary" data-action="wallet-pin">${wallet[currentUser.id]?.pinHash?'Change PIN':'Set PIN'}</button></div></section>
<section class="panel cx-settings-card"><div class="cx-profile-section-head"><div><div class="eyebrow">PRIVACY & DATA</div><h2>Your information</h2><p>Keep a copy of your CampusX account information.</p></div><span class="cx-profile-section-icon">${icon('database',18)}</span></div><div class="cx-data-export-row"><span><b>Export my account data</b><small>Download a copy of your profile, preferences and account activity.</small></span><button class="btn secondary" data-action="export-account-data">${icon('download',15)} Export data</button></div><div class="cx-settings-note">Your account information is saved with this browser session. Use Export data to keep a copy of your information.</div></section></div>
<aside class="cx-settings-aside"><div class="cx-settings-aside-card"><span class="cx-settings-aside-icon">${icon('shield-check',21)}</span><h3>Your account, your control.</h3><p>Review your details regularly, use a unique password and keep your wallet PIN private.</p><div class="cx-settings-status"><i></i> Account active</div></div><div class="cx-settings-aside-card subtle"><div class="eyebrow">NEED HELP?</div><h3>Account support</h3><p>If you cannot access your account or need to correct your sign-in details, contact CampusX support.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn secondary" data-action="notifications">View CampusX updates</button><button class="btn secondary" data-action="dashboard-tour">Replay Dashboard Tour</button></div></div></aside></div>`;}
function activityPage(){const af=state.actFilter||'All';const own=activityLog.filter(a=>a.userId===currentUser.id).filter(a=>{if(af==='All')return true;const s=(a.type+' '+a.detail).toLowerCase();if(af==='Trades')return /market|share|position|sell|buy/.test(s);if(af==='Wallet')return /deposit|withdraw|wallet|referral/.test(s);return /pin|password|profile|sign|security/.test(s);});return `${pageHead('ACCOUNT HISTORY','Recent <span>activity.</span>','Your recent CampusX actions and updates.')}<div class="filters" style="margin-bottom:12px">${['All','Trades','Wallet','Security'].map(k=>`<button type="button" class="filter-chip ${af===k?'active':''}" data-act-filter="${k}">${k}</button>`).join('')}</div><div class="panel">${own.length?own.map(a=>`<div class="position-card"><div class="position-main"><strong>${esc(a.type)}</strong><small>${esc(a.detail)}</small></div><div class="position-side"><small>${new Date(a.date).toLocaleString('en-NG')}</small></div></div>`).join(''):`<div class="empty-state"><div class="empty-icon">⌁</div><h3>No matching activity</h3><p>Your market and account activity will appear here.</p></div>`}</div>`;}
function notificationIcon(type){return ({announcement:'megaphone',market:'chart',result:'check-circle',maintenance:'settings',urgent:'alert-triangle'})[type]||'bell';}
function notificationsModal(){
 const list=notifications.filter(n=>!n.userIds||n.userIds.includes(currentUser.id)).sort((a,b)=>(Number(!!b.pinned)-Number(!!a.pinned))||new Date(b.createdAt)-new Date(a.createdAt));
 list.forEach(n=>{n.readBy=n.readBy||[];if(!n.readBy.includes(currentUser.id))n.readBy.push(currentUser.id);});write(STORE.notifications,notifications);
 modal(`<div class="cx-notify-head"><div><div class="eyebrow">CAMPUSX UPDATES</div><h2>Notifications</h2><p>Announcements and important updates from CampusX creators.</p></div><span class="cx-notify-mark">${icon('bell',20)}</span></div><div class="cx-notify-list">${list.length?list.map(n=>`<article class="cx-notify-item ${n.priority==='urgent'?'urgent':''}"><span class="cx-notify-icon">${icon(notificationIcon(n.type),17)}</span><div class="cx-notify-copy"><div class="cx-notify-meta"><b>${esc(n.sender||'CampusX Admin')}</b><time>${new Date(n.createdAt).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'})}</time></div><h3>${esc(n.title)}</h3><p>${esc(n.message)}</p>${n.link?`<a href="${esc(n.link)}" target="_blank" rel="noopener">View update ${icon('arrow',13)}</a>`:''}</div></article>`).join(''):'<div class="empty-state"><div class="empty-icon">'+icon('bell',24)+'</div><h3>You’re all caught up</h3><p>New announcements from CampusX will appear here.</p></div>'}</div><div class="cx-notify-footer"><span>${list.length} announcement${list.length===1?'':'s'}</span><button class="btn secondary" data-action="close-modal">Done</button></div>`, 'cx-notify-modal');
 renderNotificationBadge();
}
function renderNotificationBadge(){const b=$('.notification-bell');if(!b)return;const count=unreadNotifications().length;let badge=b.querySelector('i');if(count&&!badge){badge=document.createElement('i');b.append(badge);}if(badge){badge.textContent=count>9?'9+':String(count);badge.hidden=!count;}}
function creatorNotificationModal(){if(!isAdmin())return;modal(`<div class="eyebrow">CREATOR BROADCAST</div><h2>Send a notification</h2><p>Publish an announcement to CampusX accounts. Target everyone, active traders, or a specific college.</p><form id="creatorNotificationForm" class="form-grid"><div class="field full"><label>Notification title</label><input name="title" maxlength="90" required placeholder="e.g. New campus markets are now available"></div><div class="field"><label>Target audience</label><select name="targetAudience"><option value="ALL">All users</option><option value="ACTIVE_TRADERS">Active traders only</option><option value="COLLEGE">Specific college</option></select></div><div class="field"><label>College (if targeted)</label><select name="targetCollege"><option value="">Any college</option>${COLLEGES.map(c=>`<option value="${c}">${c}</option>`).join('')}</select></div><div class="field"><label>Announcement type</label><select name="type"><option value="announcement">Announcement</option><option value="market">Market update</option><option value="result">Result published</option><option value="maintenance">Platform update</option><option value="urgent">Important notice</option></select></div><div class="field"><label>Priority</label><select name="priority"><option value="normal">Normal</option><option value="important">Important</option><option value="urgent">Urgent</option></select></div><div class="field full"><label>Message</label><textarea name="message" maxlength="700" required placeholder="Write the update users should receive…"></textarea><small class="cx-notify-hint">Maximum 700 characters. Avoid sharing private account or payment information.</small></div><div class="field full"><label>Optional information link</label><input name="link" type="url" placeholder="https://…"></div><div class="field full"><label class="cx-admin-check"><input type="checkbox" name="sendPush" checked><span>Also send real device push notification to subscribed users</span></label></div><div class="field full"><label class="cx-admin-check"><input type="checkbox" name="pin"><span>Pin this announcement at the top of users’ notification feeds</span></label></div><div class="field full"><button class="btn" type="submit">${icon('send',15)} Publish broadcast</button></div></form>`, 'cx-creator-modal');}
function publishCreatorNotification(form){if(!isAdmin())return;const d=Object.fromEntries(new FormData(form));const item={id:'n-'+Date.now(),title:d.title.trim(),message:d.message.trim(),type:d.type||'announcement',priority:d.priority||'normal',link:(d.link||'').trim(),pinned:!!d.pin,sender:'CampusX Creator',createdBy:currentUser.id,createdAt:today(),readBy:[],userIds:null};notifications.unshift(item);notifications=notifications.slice(0,250);write(STORE.notifications,notifications);logActivity('Notification published',item.title);closeModal();render();toast('Announcement published to CampusX users.');}
function adminPage(){
 if(!isAdmin())return `<div class="empty-state"><div class="empty-icon">${icon('shield',24)}</div><h3>Access restricted</h3><p>Creator permissions are required to access this workspace.</p></div>`;
 const isPendingTx=t=>['pending','pending admin approval','pending account verification'].includes(String(t.status||'').toLowerCase());
 const seenWdKeys=new Set();
 const pendingWithdrawals=transactions.filter(t=>{
  if(t.type!=='Withdrawal'||!isPendingTx(t))return false;
  const k=String(t.rawId||t.reference||t.id);
  if(seenWdKeys.has(k))return false;
  seenWdKeys.add(k);
  return true;
 });
 const open=markets.filter(m=>m.status==='Open').length,paused=markets.filter(m=>m.status==='Paused').length;
 const categoryCounts=[...new Set(markets.map(m=>m.category))].map(c=>({name:c,count:markets.filter(m=>m.category===c).length}));
 const marketRows=markets.map(m=>{const flow=marketOrderFlow(m);const status=m.status||'Open';return `<tr>
 <td><div class="cx-admin-market-name"><strong>${esc(m.title)}</strong><small>${esc(m.id)} · ${esc(m.college||'Campus-wide')}</small></div></td>
 <td><span class="cx-admin-category">${esc(m.category)}</span></td><td>${m.outcomes.map(o=>`<div class="cx-admin-price-line"><span>${esc(o.name)}</span><b>${Number(o.price).toFixed(0)}%</b></div>`).join('')}</td>
 <td><b>${flow.totalUsers}</b><small class="cx-admin-muted">${money(flow.totalAmount)} traded</small></td>
 <td><span class="cx-status-pill ${status.toLowerCase()}"><i></i>${esc(status)}</span></td>
 <td><div class="cx-admin-actions">
 <button class="cx-icon-action good" data-market-op="temporary-price" data-market-id="${esc(m.id)}" title="Set temporary prices" aria-label="Set temporary prices">${icon('clock',15)}</button>
 <button class="cx-icon-action" data-market-op="edit" data-market-id="${esc(m.id)}" title="Edit market" aria-label="Edit market">${icon('edit',15)}</button>
 <button class="cx-icon-action" data-market-op="clone" data-market-id="${esc(m.id)}" title="Clone market" aria-label="Clone market">${icon('plus',15)}</button>
 ${status==='Paused'?`<button class="cx-icon-action good" data-market-op="resume" data-market-id="${esc(m.id)}" title="Resume market" aria-label="Resume market">${icon('play',15)}</button>`:`<button class="cx-icon-action warn" data-market-op="pause" data-market-id="${esc(m.id)}" title="Pause market" aria-label="Pause market" ${status!=='Open'?'disabled':''}>${icon('pause',15)}</button>`}
 <button class="cx-icon-action good" data-market-op="publish" data-market-id="${esc(m.id)}" title="Publish result" aria-label="Publish result" ${['Resolved','Voided'].includes(status)?'disabled':''}>${icon('check',15)}</button>
 ${status==='Review'?`<button class="cx-icon-action good" data-market-op="approve-settlement" data-market-id="${esc(m.id)}" title="Approve settlement (2nd admin)" aria-label="Approve settlement">${icon('shield-check',15)}</button>`:''}
 <button class="cx-icon-action warn" data-market-op="void" data-market-id="${esc(m.id)}" title="Void market" aria-label="Void market" ${['Resolved','Voided'].includes(status)?'disabled':''}>${icon('ban',15)}</button>
 <button class="cx-icon-action danger" data-market-op="delete" data-market-id="${esc(m.id)}" title="Delete market" aria-label="Delete market">${icon('trash',15)}</button>
 </div></td></tr>`;}).join('');
 const seenWdHistKeys=new Set();
 const withdrawalHistory=transactions.filter(t=>{
  if(t.type!=='Withdrawal'||isPendingTx(t))return false;
  const k=String(t.rawId||t.reference||t.id);
  if(seenWdHistKeys.has(k))return false;
  seenWdHistKeys.add(k);
  return true;
 });
 const wdHistFilter=state.adminWdHistFilter||'All';
 const visibleWdHistory=withdrawalHistory.filter(t=>{
  const s=String(t.status||'').toLowerCase();
  if(wdHistFilter==='Approved')return s==='approved';
  if(wdHistFilter==='Completed')return s==='completed'||s.includes('successful');
  if(wdHistFilter==='Rejected')return s==='rejected'||s==='failed';
  return true;
 });
 const aTab=state.adminTab||'overview';
 const showOv=aTab==='overview'||aTab==='all',showWd=aTab==='withdrawals'||aTab==='all',showMk=aTab==='markets'||aTab==='all',showUs=aTab==='users'||aTab==='all';
 return `${pageHead('CAMPUSX ADMINISTRATION','Admin <span>console.</span>','A central workspace for market creation, pricing, resolution and platform operations.',`<button class="btn secondary" data-action="export-admin-report">${icon('download',15)} Export report</button><button class="btn secondary" data-action="payment-settings">${icon('wallet',15)} Receiving account</button><button class="btn secondary" data-action="compose-notification">${icon('bell',15)} Notify users</button><button class="btn" data-action="new-market">${icon('sparkles',15)} Create market</button>`)}
 <nav class="cx-admin-mobile-bar" aria-label="Admin quick shortcuts">
  <button type="button" class="cx-admin-shortcut is-primary" data-action="new-market">${icon('plus',14)} New Market</button>
  <button type="button" class="cx-admin-shortcut" data-admin-tab="withdrawals">${icon('arrowUpRight',14)} Withdrawals${pendingWithdrawals.length?` <b>${pendingWithdrawals.length}</b>`:''}</button>
  <button type="button" class="cx-admin-shortcut" data-admin-tab="markets">${icon('chart',14)} Markets</button>
  <button type="button" class="cx-admin-shortcut" data-admin-tab="users">${icon('users',14)} Users</button>
  <button type="button" class="cx-admin-shortcut ${window.__cxAdminPushActive?'is-active':''}" data-enable-admin-push>${window.__cxAdminPushActive?`${icon('check',14)} Device Alerts On`:`${icon('bell',14)} Enable Device Alerts`}</button>
  ${window.__cxAdminPushActive?`<button type="button" class="cx-admin-shortcut" data-test-admin-push>${icon('send',14)} Test Alert</button>`:''}
  ${isSuperAdmin()?'<button type="button" class="cx-admin-shortcut" data-admin-tab="overview" data-admin-jump="cxAdminTreasurySec">Treasury</button>':''}
 </nav>
 <div class="cx-notif-tabs cx-admin-tabs" role="tablist" style="margin-bottom:16px">
  ${[['overview','Overview'],['withdrawals',`Withdrawals (${pendingWithdrawals.length})`],['markets',`Markets (${markets.length})`],['users','Users & Support'],['all','View All']].map(([k,lbl])=>`<button type="button" class="cx-notif-tab ${aTab===k?'active':''}" data-admin-tab="${k}">${lbl}</button>`).join('')}
 </div>
 ${showOv?`<section class="cx-admin-hero"><div class="cx-admin-hero-copy"><div class="cx-admin-live"><i></i> ${isSuperAdmin() ? 'SUPER ADMIN ACCESS ACTIVE' : 'ADMIN ACCESS ACTIVE'}</div><h2>Market operations,<br><span>under your control.</span></h2><p>Manage the full market lifecycle: create listings, adjust share prices, monitor demand and publish verified outcomes.</p><div class="cx-admin-hero-meta"><span>${icon('shield',14)} ${isSuperAdmin()?esc(CREATOR_EMAIL):'Approved administrator'}</span><span>${icon('activity',14)} Local operations workspace</span></div></div><div class="cx-admin-orb"><img src="assets/campusx.svg" alt="CampusX logo"></div></section>
 <div class="grid stats-grid cx-admin-stats">${[['TOTAL MARKETS',markets.length,'Across all categories'],['LIVE MARKETS',open,'Accepting selections'],['PAUSED MARKETS',paused,'Temporarily suspended'],['REGISTERED USERS',users.length,'Accounts in this workspace']].map(x=>`<article class="panel"><div class="stat-label">${x[0]}</div><div class="stat-value">${x[1]}</div><div class="stat-note">${x[2]}</div></article>`).join('')}</div>
 ${isSuperAdmin()?(()=>{const cw=window.__cxCreatorWallet?.wallet||{};const ps=window.__cxCreatorWallet?.platformSummary||{};const cwLedger=Array.isArray(window.__cxCreatorWallet?.ledger)?window.__cxCreatorWallet.ledger:[];const cwDeps=Array.isArray(window.__cxCreatorWallet?.recentDeposits)?window.__cxCreatorWallet.recentDeposits:[];const cwWds=Array.isArray(window.__cxCreatorWallet?.recentWithdrawals)?window.__cxCreatorWallet.recentWithdrawals:[];const avail=Number(cw.availableKobo||0)/100;const fees=Number(cw.totalFeesKobo||0)/100;const sellDed=Number(cw.totalSellDeductionsKobo||0)/100;const losses=Number(cw.totalTradeLossesKobo||0)/100;const wdFees=Number(cw.totalWithdrawalFeesKobo||0)/100;const withdrawn=Number(cw.totalWithdrawnKobo||0)/100;const totalInc=Number(cw.totalIncomeKobo||0)/100;const totDeps=Number(ps.completedDepositsKobo||0)/100;const totWds=Number(ps.successfulWithdrawalsKobo||0)/100;const srcLabel=s=>({TRADE_FEE:'Trade fee',SELL_DEDUCTION:'Sell-share deduction',TRADE_LOSS:'User trade loss',WITHDRAWAL_FEE:'Withdrawal fee',WITHDRAWAL_RESERVE:'Creator withdrawal',WITHDRAWAL_RELEASE:'Withdrawal refund',WITHDRAWAL_PAYOUT:'Creator payout'}[s]||s);const pastCashflows=[...cwDeps.map(d=>({kind:'Deposit',ref:d.reference||d.id,user:d.user_name||d.user_email||'Member',method:String(d.provider||'PAYSTACK').toUpperCase(),amt:Number(d.amount_kobo||0)/100,fee:0,status:d.status==='COMPLETED'?'Completed':(d.status==='FAILED'?'Failed':'Pending'),at:d.created_at})),...cwWds.map(w=>({kind:'Withdrawal',ref:w.reference||w.id,user:w.user_name||w.user_email||'Member',method:`${w.bank_name||'Bank'} · ${w.account_number||''}`,amt:Number(w.amount_kobo||0)/100,fee:Number(w.fee_kobo||0)/100,status:(w.status==='APPROVED'||w.status==='COMPLETED')?'Successful withdrawal':(w.status==='REJECTED'||w.status==='FAILED'?'Failed':'Pending'),at:w.created_at}))].sort((a,b)=>new Date(b.at||0)-new Date(a.at||0));return `<section id="cxAdminTreasurySec" class="panel cx-admin-panel cx-treasury-panel"><div class="cx-admin-section-head"><div><div class="eyebrow">SUPER ADMIN TREASURY · CREATOR INCOME WALLET</div><h2>${money(avail)}</h2><p>Withdrawable creator balance · Total lifetime income ${money(totalInc)}</p></div><div class="cx-admin-head-actions"><button type="button" class="btn secondary" data-action="refresh-creator-wallet">${icon('activity',15)} Refresh</button><button type="button" class="btn" data-action="creator-withdraw">${icon('arrowUpRight',15)} Withdraw to Bank</button></div></div><div class="grid stats-grid" style="margin:14px 0"><article class="panel"><div class="stat-label">TRADE &amp; SELL FEES</div><div class="stat-value" style="font-size:19px">${money(fees+sellDed)}</div><div class="stat-note">Buy ${money(fees)} · Sell ${money(sellDed)}</div></article><article class="panel"><div class="stat-label">WITHDRAWAL FEES</div><div class="stat-value" style="font-size:19px">${money(wdFees)}</div><div class="stat-note">From approved payouts</div></article><article class="panel"><div class="stat-label">USER TRADE LOSSES</div><div class="stat-value" style="font-size:19px">${money(losses)}</div><div class="stat-note">Settled losing stakes</div></article><article class="panel"><div class="stat-label">CREATOR WITHDRAWN</div><div class="stat-value" style="font-size:19px">${money(withdrawn)}</div><div class="stat-note">Sent via Paystack</div></article><article class="panel"><div class="stat-label">ALL DEPOSITS</div><div class="stat-value" style="font-size:19px">${money(totDeps)}</div><div class="stat-note">${ps.completedDepositsCount||0} completed · ${ps.pendingDepositsCount||0} pending</div></article><article class="panel"><div class="stat-label">ALL WITHDRAWALS</div><div class="stat-value" style="font-size:19px">${money(totWds)}</div><div class="stat-note">${ps.successfulWithdrawalsCount||0} successful · ${ps.pendingWithdrawalsCount||0} pending</div></article></div>${cwLedger.length?`<div class="eyebrow" style="margin:10px 0 6px">CREATOR INCOME LEDGER</div><div class="cx-admin-table-wrap"><table class="data-table"><thead><tr><th>SOURCE</th><th>MARKET / USER</th><th>AMOUNT</th><th>BALANCE AFTER</th><th>DATE</th></tr></thead><tbody>${cwLedger.slice(0,15).map(l=>`<tr><td><strong>${esc(srcLabel(l.source_type))}</strong><small>${esc(l.reference||'')}</small></td><td>${esc(l.market_title||'Treasury')}<small>${esc(l.user_name||'Platform')}</small></td><td class="${l.direction==='CREDIT'?'positive':'negative'}">${l.direction==='CREDIT'?'+':'−'}${money(Number(l.amount_kobo||0)/100)}</td><td>${money(Number(l.balance_after_kobo||0)/100)}</td><td>${new Date(l.created_at).toLocaleString('en-NG')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="cx-admin-panel-copy">Creator income entries will appear here as fees, sell deductions, and settled trade losses accrue.</p>'}${pastCashflows.length?`<div class="eyebrow" style="margin:16px 0 6px">HISTORICAL DEPOSITS &amp; WITHDRAWALS (${pastCashflows.length})</div><div class="cx-admin-table-wrap"><table class="data-table"><thead><tr><th>TYPE / REF</th><th>USER</th><th>METHOD</th><th>AMOUNT</th><th>FEE</th><th>STATUS</th><th>DATE</th></tr></thead><tbody>${pastCashflows.slice(0,30).map(x=>{const stLow=String(x.status||'').toLowerCase();const pillCls=stLow.includes('successful')||stLow==='completed'?'open':(stLow==='pending'?'paused':'closed');return `<tr><td><strong>${esc(x.kind)}</strong><small>${esc(x.ref)}</small></td><td>${esc(x.user)}</td><td>${esc(x.method)}</td><td>${money(x.amt)}</td><td>${money(x.fee)}</td><td><span class="cx-status-pill ${pillCls}"><i></i>${esc(x.status)}</span></td><td>${new Date(x.at).toLocaleString('en-NG')}</td></tr>`;}).join('')}</tbody></table></div>`:''}</section>`;})():''}
 <section class="cx-admin-analytics-grid"><article class="panel cx-admin-analytics-main"><div class="cx-admin-section-head"><div><div class="eyebrow">PLATFORM INTELLIGENCE</div><h2>Trading performance</h2><p>Live platform totals across all user accounts.</p></div><span class="cx-admin-live-tag"><i></i> Live platform data</span></div><div class="cx-admin-analytics-kpis"><div><small>RECORDED TRADE VOLUME</small><strong>${money(window.__cxAdminPerf?.totalVolumeNgn ?? markets.reduce((n,m)=>n+Math.max(Number(m.volume)||0,marketOrderFlow(m).totalAmount),0))}</strong></div><div><small>RECORDED ORDERS</small><strong>${window.__cxAdminPerf?.totalOrders ?? window.__cxAdminTradeCount ?? positions.reduce((n,p)=>n+(p.selections||[]).length,0)}</strong></div><div><small>UNIQUE PARTICIPANTS</small><strong>${window.__cxAdminPerf?.uniqueParticipants ?? new Set(positions.map(p=>p.userId)).size}</strong></div></div><div class="cx-admin-volume-bars">${(()=>{const vol=m=>Math.max(Number(m.volume)||0,marketOrderFlow(m).totalAmount);const max=Math.max(1,...markets.map(vol));return markets.slice().sort((a,b)=>vol(b)-vol(a)).slice(0,6).map(m=>{const v=vol(m);return `<div class="cx-admin-volume-row"><span title="${esc(m.title)}">${esc(m.title)}</span><i><b style="width:${v/max*100}%"></b></i><strong>${money(v)}</strong></div>`;}).join('')||'<p>No recorded market activity yet.</p>';})()}</div></article><aside class="panel cx-admin-health"><div class="eyebrow">OPERATIONS SNAPSHOT</div><h3>Workspace overview</h3><div class="cx-admin-health-row"><span>Open markets</span><b>${open}</b></div><div class="cx-admin-health-row"><span>Paused markets</span><b>${paused}</b></div><div class="cx-admin-health-row"><span>Resolved / voided</span><b>${markets.filter(m=>['Resolved','Voided'].includes(m.status)).length}</b></div><div class="cx-admin-health-row"><span>Pending withdrawals</span><b>${window.__cxAdminPerf?.pendingWithdrawals ?? pendingWithdrawals.length}</b></div>${window.__cxAdminAnalytics?`<div class="cx-admin-health-row"><span>Total fees earned</span><b>${money(window.__cxAdminAnalytics.totalFeesNgn)}</b></div><div class="cx-admin-health-row"><span>Completed deposits</span><b>${money(window.__cxAdminAnalytics.depositsNgn)}</b></div><div class="cx-admin-health-row"><span>Approved withdrawals</span><b>${money(window.__cxAdminAnalytics.withdrawalsNgn)}</b></div>`:''}<div class="cx-admin-health-note">These figures summarise live activity across all accounts.</div></aside></section>`:''}
 ${showMk?`<section id="cxAdminMarketsSec" class="cx-admin-section"><div class="cx-admin-section-head"><div><div class="eyebrow">MARKET CONTROL CENTRE</div><h2>All markets</h2><p>Edit share prices, control availability and publish official outcomes.</p></div><div class="cx-admin-head-actions"><button type="button" class="btn secondary" style="padding:7px 10px;font-size:11px" data-bulk-market-status="PAUSED">${icon('pause',13)} Pause all open</button><button type="button" class="btn secondary" style="padding:7px 10px;font-size:11px" data-bulk-market-status="OPEN">${icon('play',13)} Resume paused</button><label class="cx-admin-search">${icon('search',15)}<input id="adminMarketSearch" placeholder="Search markets…"><button type="button" class="cx-search-clear" data-clear-input="#adminMarketSearch" aria-label="Clear search">×</button></label><button class="btn" data-action="new-market">${icon('plus',15)} New market</button></div></div>
 <div class="cx-admin-table-wrap"><table class="data-table cx-admin-table"><thead><tr><th>MARKET / ID</th><th>CATEGORY</th><th>SHARE PRICES</th><th>PARTICIPATION</th><th>STATUS</th><th>CONTROL</th></tr></thead><tbody id="adminMarketRows">${marketRows}</tbody></table></div><div class="cx-admin-table-foot"><span>Showing ${markets.length} markets</span><span>Price updates reflect the current local demand model</span></div></section>
 <details class="panel cx-admin-panel cx-election-admin cx-admin-details" open><summary><span class="eyebrow">ELECTION SETTINGS</span> <b>Election countdown &amp; contestant markets</b></summary><p class="cx-admin-panel-copy" style="margin-top:8px">Set the official election date shown to everyone in the Elections section. Create contestant markets using the Elections category in the market creator.</p><form id="electionSettingsForm" class="form-grid"><div class="field"><label>Election date and time</label><input type="datetime-local" name="electionAt" value="${new Date(electionConfig.electionAt).getFullYear()}-${String(new Date(electionConfig.electionAt).getMonth()+1).padStart(2,'0')}-${String(new Date(electionConfig.electionAt).getDate()).padStart(2,'0')}T${String(new Date(electionConfig.electionAt).getHours()).padStart(2,'0')}:${String(new Date(electionConfig.electionAt).getMinutes()).padStart(2,'0')}" required></div><div class="field" style="align-self:end"><button class="btn">Save election date</button></div></form><div class="cx-admin-help">Current countdown: ${(()=>{const t=electionCountdownParts();return `${t.days} days, ${t.hours} hours and ${t.minutes} minutes`;})()}</div><div class="cx-admin-head-actions" style="margin-top:12px"><button class="btn secondary" data-action="new-market">＋ Create contestant market</button><span class="cx-admin-help">Choose “Elections” as the category.</span></div></details>
 <div class="grid two-col cx-admin-lower"><details class="panel cx-admin-panel cx-admin-details" open><summary><span class="eyebrow">CATEGORY DIRECTORY</span> <b>Market categories</b></summary><p class="cx-admin-panel-copy" style="margin-top:8px">Markets are grouped by category. Create markets under existing or custom categories.</p><div class="cx-admin-category-list">${categoryCounts.map(c=>`<div><span>${esc(c.name)}</span><b>${c.count}</b></div>`).join('')}</div></details><section class="panel cx-admin-panel"><div class="eyebrow">CREATOR SHORTCUTS</div><h3>Operations tools</h3><div class="cx-admin-tool-grid"><button data-action="new-market">${icon('plus',17)}<span><b>Create market</b><small>Publish a new listing</small></span></button><button data-action="admin-audit">${icon('receipt',17)}<span><b>Activity log</b><small>Review recent actions</small></span></button><button data-action="payment-settings">${icon('wallet',17)}<span><b>Payment settings</b><small>Configure deposit account</small></span></button><button data-action="admin-categories">${icon('layers',17)}<span><b>Category overview</b><small>View market distribution</small></span></button><button data-action="compose-notification">${icon('bell',17)}<span><b>Notify users</b><small>Publish an announcement</small></span></button></div></section></div>`:''}
 ${showWd?`<section id="cxAdminWithdrawalsSec" class="panel cx-admin-panel" style="margin-bottom:16px">
   <div class="cx-admin-section-head"><div><div class="eyebrow">WITHDRAWAL APPROVALS</div><h3>Pending withdrawals <span class="cx-admin-count">${pendingWithdrawals.length}</span></h3><p class="cx-admin-panel-copy">SquadCo auto-payout runs first; any failed or manual-mode request falls back here for admin bank transfer.</p></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn secondary" style="padding:6px 10px;font-size:11px" data-toggle-wd-mode>${window.__cxWithdrawalMode==='MANUAL'?'🏦 Manual Only':'⚡ Squad Auto (Fallback)'}</button><button type="button" class="btn ${window.__cxWithdrawalFreeze?.frozen?'danger':'secondary'}" style="padding:6px 10px;font-size:11px" data-toggle-wd-freeze>${window.__cxWithdrawalFreeze?.frozen?'🔓 Unfreeze Withdrawals':'⏸️ Pause Withdrawals'}</button><button type="button" class="btn secondary" style="padding:6px 10px;font-size:11px" data-export-admin-list="pending-withdrawals">${icon('download',13)} Download</button></div></div>
   <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap"><label class="cx-admin-search" style="flex:1;min-width:140px">${icon('search',14)}<input id="adminPendingWdSearch" placeholder="Username, ref, time…"><button type="button" class="cx-search-clear" data-clear-input="#adminPendingWdSearch" aria-label="Clear search">×</button></label><input id="adminPendingWdDate" type="date" style="min-height:36px;padding:6px 10px;border-radius:10px;border:1px solid var(--cx-border);background:var(--cx-surface);color:var(--cx-text);font-size:12px"></div>
   <div id="adminPendingWdList" style="max-height:320px;overflow-y:auto;display:grid;gap:8px">
    ${pendingWithdrawals.length?pendingWithdrawals.map(t=>{const dIso=new Date(t.createdAt||t.date||Date.now()).toISOString();const wdUser=users.find(u=>u.id===t.userId);const isNewAcc=wdUser?.createdAt&&(Date.now()-new Date(wdUser.createdAt).getTime())<48*3600000;const isHighVal=Number(t.amount||0)>=20000;const isFlagged=Boolean(wdUser?.riskFlagged);const isSquadFb=String(t.adminNotes||'').startsWith('Squad fallback');const riskBadges=`${isSquadFb?`<span class="cx-risk-flag" title="${esc(t.adminNotes)}">Squad Fallback</span>`:''}${isFlagged?'<span class="cx-risk-flag" style="background:rgba(239,68,68,.18);color:#ef4444;border-color:rgba(239,68,68,.4)">Flagged</span>':''}${isHighVal?'<span class="cx-risk-flag">High Value</span>':''}${isNewAcc?'<span class="cx-risk-flag">New Account</span>':''}`;const accentCls=isFlagged?'is-flagged':isSquadFb?'is-fallback':isHighVal?'is-high':'';return `<div class="position-card cx-wd-card ${accentCls}" data-admin-filter-item data-search="${esc(`${t.userName||''} ${t.userEmail||''} ${t.reference||t.id} ${new Date(t.createdAt||t.date).toLocaleString('en-NG')}`.toLowerCase())}" data-date="${esc(dIso.slice(0,10))}"><div class="position-main"><strong><button type="button" class="cx-user-open" style="display:inline;padding:0;border:0;background:none;font:inherit;color:inherit;text-decoration:underline dotted;cursor:pointer" data-view-user="${esc(t.userId)}">${esc(t.userName||'Member')}</button> · ${money(t.amount)} ${riskBadges}</strong><small>${esc(t.reference||t.id)} · ${esc(t.method)} · ${new Date(t.createdAt||t.date).toLocaleString('en-NG')} · Fee ${money(t.fee||0)} · Net ${money(t.netAmount||t.amount)} · <span class="cx-status-pill paused" style="padding:2px 8px;font-size:11px">${esc(t.status)}</span></small></div><div class="position-side" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;align-items:center"><button type="button" class="table-action" style="background:rgba(25,163,112,.16);color:#34d399;border-color:rgba(52,211,153,.35)" data-admin-wd-action="approve" data-wd-id="${esc(t.rawId||t.id)}">Approve</button><button type="button" class="table-action" style="color:#f87171" data-admin-wd-action="reject" data-wd-id="${esc(t.rawId||t.id)}">Reject</button><button type="button" class="table-action" data-review-withdrawal="${esc(t.id)}">Review</button><button type="button" class="cx-icon-action danger" title="Delete withdrawal" aria-label="Delete withdrawal" data-admin-delete-tx="${esc(t.rawId||t.reference||t.id)}" data-tx-kind="withdrawal">${icon('trash',14)}</button></div></div>`;}).join(''):'<p class="cx-admin-panel-copy">No withdrawal requests awaiting review.</p>'}
   </div>
  </section>
  <section id="cxAdminWithdrawalsHistorySec" class="panel cx-admin-panel" style="margin-bottom:16px">
   <div class="cx-admin-section-head"><div><div class="eyebrow">WITHDRAWAL HISTORIES</div><h3>Reviewed withdrawals <span class="cx-admin-count">${withdrawalHistory.length}</span></h3><p class="cx-admin-panel-copy">Approved, Completed, and Rejected withdrawals move here automatically once reviewed.</p></div><button type="button" class="btn secondary" style="padding:6px 10px;font-size:11px" data-export-wd-history>${icon('download',13)} Export CSV</button></div>
   <div class="cx-notif-tabs" role="tablist" style="padding-bottom:8px">
    ${[['All',`All (${withdrawalHistory.length})`],['Approved','Approved · Transferring'],['Completed','Completed'],['Rejected','Rejected']].map(([k,lbl])=>`<button type="button" class="cx-notif-tab ${wdHistFilter===k?'active':''}" data-admin-wd-hist-filter="${k}">${lbl}</button>`).join('')}
   </div>
   <div style="max-height:320px;overflow-y:auto;display:grid;gap:8px">
    ${visibleWdHistory.length?visibleWdHistory.slice(0,50).map(t=>{const stLow=String(t.status||'').toLowerCase();const isApp=stLow==='approved';const isComp=stLow==='completed'||stLow.includes('successful');const pillCls=isComp?'open':isApp?'paused':'closed';const bRef=t.bankTransferReference||t.bank_transfer_reference||'';return `<div class="position-card"><div class="position-main"><strong><button type="button" class="cx-user-open" style="display:inline;padding:0;border:0;background:none;font:inherit;color:inherit;text-decoration:underline dotted;cursor:pointer" data-view-user="${esc(t.userId)}">${esc(t.userName||'Member')}</button> · ${money(t.netAmount||t.amount)}</strong><small>${esc(t.reference||t.id)} · ${esc(t.method)} · ${new Date(t.createdAt||t.date).toLocaleString('en-NG')}${bRef?` · Bank Ref: <b>${esc(bRef)}</b>`:''} · <span class="cx-status-pill ${pillCls}" style="padding:2px 8px;font-size:11px">${esc(isApp?'Approved (Send & Confirm)':t.status)}</span></small></div><div class="position-side" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;align-items:center">${isApp?`<button type="button" class="table-action" style="background:rgba(25,163,112,.16);color:#34d399;border-color:rgba(52,211,153,.35)" data-review-withdrawal="${esc(t.id)}">Confirm Bank Ref</button>`:`<button type="button" class="table-action" data-review-withdrawal="${esc(t.id)}">Details</button>`}</div></div>`;}).join(''):'<p class="cx-admin-panel-copy">No reviewed withdrawals in this filter.</p>'}
   </div>
  </section>
 <section class="panel cx-admin-panel cx-admin-ledger">
  <div class="cx-admin-section-head"><div><div class="eyebrow">TRANSACTION REGISTER</div><h3>All wallet transactions (${transactions.length})</h3><p class="cx-admin-panel-copy">Search by username, date, time, or reference. Download all or filter by type.</p></div><button type="button" class="btn secondary" data-export-admin-list="all-transactions">${icon('download',14)} Download CSV</button></div>
  <div class="cx-notif-tabs" role="tablist" style="padding-bottom:10px">
   ${[['All','All'],['Deposit','Deposits'],['Withdrawal','Withdrawals'],['Trade','Trades']].map(([k,lbl])=>`<button type="button" class="cx-notif-tab ${(state.adminLedgerFilter||'All')===k?'active':''}" data-admin-ledger-filter="${k}">${lbl}</button>`).join('')}
  </div>
  <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap"><label class="cx-admin-search" style="flex:1;min-width:180px">${icon('search',14)}<input id="adminTxSearch" placeholder="Search username, reference, time…"><button type="button" class="cx-search-clear" data-clear-input="#adminTxSearch" aria-label="Clear search">×</button></label><input id="adminTxDate" type="date" style="min-height:38px;padding:6px 10px;border-radius:10px;border:1px solid var(--cx-border);background:var(--cx-surface);color:var(--cx-text);font-size:12px"></div>
  <div class="cx-admin-table-wrap" style="max-height:380px;overflow-y:auto"><table class="data-table"><thead><tr><th>TRANSACTION ID</th><th>USER</th><th>TYPE / METHOD</th><th>AMOUNT</th><th>DATE & TIME</th><th>STATUS</th><th>DEL</th></tr></thead><tbody id="adminTxRows">${transactions.filter(t=>{const lf=state.adminLedgerFilter||'All';if(lf==='All')return true;if(lf==='Deposit')return t.type==='Deposit';if(lf==='Withdrawal')return t.type==='Withdrawal';return !['Deposit','Withdrawal'].includes(t.type);}).slice(0,100).map(t=>{const st=String(t.status||'—');const stLow=st.toLowerCase();const pillCls=stLow.includes('successful')||stLow==='completed'||stLow==='approved'?'open':(stLow.includes('pending')?'paused':'closed');const displaySt=(t.type==='Withdrawal'&&(stLow==='approved'||stLow==='completed'))?'Successful withdrawal':st;const dtObj=new Date(t.createdAt||t.date||Date.now());const dtStr=dtObj.toLocaleString('en-NG');const txKind=t.txKind||(t.type==='Deposit'?'deposit':t.type==='Withdrawal'?'withdrawal':/^(Buy|Sell)/i.test(t.type)?'trade':'ledger');return `<tr data-admin-filter-item data-search="${esc(`${t.userName||''} ${t.userEmail||''} ${t.reference||t.id} ${t.type} ${dtStr}`.toLowerCase())}" data-date="${esc(dtObj.toISOString().slice(0,10))}"><td><strong>${esc(t.reference||t.id)}</strong></td><td>${esc(t.userName||'—')}<small>${esc(t.userEmail||'')}</small></td><td>${esc(t.type)}<small>${esc(t.method||'—')}</small></td><td>${money(t.amount)}</td><td>${dtStr}</td><td><span class="cx-status-pill ${pillCls}"><i></i>${esc(displaySt)}</span></td><td><button type="button" class="cx-icon-action danger" title="Delete transaction" aria-label="Delete transaction" data-admin-delete-tx="${esc(t.rawId||t.reference||t.id)}" data-tx-kind="${esc(txKind)}">${icon('trash',14)}</button></td></tr>`;}).join('')||'<tr><td colspan="7">No transactions recorded.</td></tr>'}</tbody></table></div>
 </section>`:''}
 ${showOv?(()=>{const rc=window.__cxAdminReconciliation;if(!rc)return '';const todayKey=new Date().toISOString().slice(0,10);const todayDeps=transactions.filter(t=>t.type==='Deposit'&&['Approved','Completed'].includes(t.status)&&String(t.createdAt||t.date||'').slice(0,10)===todayKey).reduce((s,t)=>s+Number(t.amount||0),0);const wkStart=Date.now()-7*86400000;const avg7Deps=transactions.filter(t=>t.type==='Deposit'&&['Approved','Completed'].includes(t.status)&&new Date(t.createdAt||t.date||0).getTime()>=wkStart).reduce((s,t)=>s+Number(t.amount||0),0)/7;return `<section id="cxAdminReconSec" class="panel cx-admin-panel" style="margin-bottom:16px"><div class="cx-admin-section-head"><div><div class="eyebrow">FINANCIAL RECONCILIATION &amp; DIGEST</div><h3>Platform Liability &amp; Cashflow</h3><p class="cx-admin-panel-copy">Today deposits: <b>${money(todayDeps)}</b> vs. 7-day daily avg: <b>${money(avg7Deps)}</b>.</p></div><button type="button" class="btn secondary" style="padding:6px 10px;font-size:11px" data-export-recon-csv>${icon('download',13)} Export CSV</button></div><div class="grid stats-grid" style="margin-top:10px"><article class="panel"><div class="stat-label">USER WALLET LIABILITY</div><div class="stat-value" style="font-size:19px">${money(Number(rc.userWalletLiabilityKobo||0)/100)}</div><div class="stat-note">Available + Reserved</div></article><article class="panel"><div class="stat-label">PENDING + APPROVED PAYOUTS</div><div class="stat-value" style="font-size:19px">${money((Number(rc.pendingWithdrawalsKobo||0)+Number(rc.approvedWithdrawalsKobo||0))/100)}</div><div class="stat-note">${(rc.pendingWithdrawalsCount||0)+(rc.approvedWithdrawalsCount||0)} awaiting bank ref</div></article><article class="panel"><div class="stat-label">COMPLETED PAYOUTS</div><div class="stat-value" style="font-size:19px">${money(Number(rc.completedWithdrawalsKobo||0)/100)}</div><div class="stat-note">${rc.completedWithdrawalsCount||0} settled</div></article><article class="panel"><div class="stat-label">SQUADCO DEPOSITS</div><div class="stat-value" style="font-size:19px">${money(Number(rc.completedDepositsKobo||0)/100)}</div><div class="stat-note">${rc.completedDepositsCount||0} verified</div></article></div></section>`;})():''}
 ${showUs?`<section id="cxAdminUsersSec" class="panel cx-admin-panel cx-admin-users"><div class="eyebrow">ACCOUNT OVERSIGHT</div><h3>Campus accounts</h3>${isSuperAdmin()?`<p class="cx-admin-panel-copy">Super Admin controls administrator access. You can appoint up to two additional admins. ${users.filter(u=>isAdmin(u)&&!isSuperAdmin(u)).length}/2 admin positions are currently assigned.</p>`:`<p class="cx-admin-panel-copy">Administrators can manage CampusX operations. Only the Super Admin can appoint or remove administrators.</p>`}<label class="cx-admin-user-search">${icon('search',15)}<input id="adminUserSearch" type="search" placeholder="Search name, username or email…"></label><div class="cx-admin-table-wrap"><table class="data-table"><thead><tr><th>NAME</th><th>USERNAME</th><th>EMAIL</th><th>BALANCE</th><th>TRADES</th><th>LAST LOGIN</th><th>ACCESS</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>${users.map(u=>{const uBal=Number(wallet[u.id]?.balance||0);const uTrades=u.tradeCount??positions.filter(p=>p.userId===u.id).length;const lastLogin=u.lastLoginAt?new Date(u.lastLoginAt).toLocaleString('en-NG'):'Never';return `<tr><td><button class="cx-user-open" data-view-user="${esc(u.id)}">${esc(u.name)}<small>View account details ${icon('arrow',12)}</small></button></td><td>${esc(u.username)}</td><td>${esc(u.email||'—')}</td><td><strong>${money(uBal)}</strong></td><td>${uTrades}</td><td>${esc(lastLogin)}</td><td>${isSuperAdmin(u)?'Super Admin':(isAdmin(u)?'Admin':'Member')}</td><td><span class="cx-user-status ${esc(u.accountStatus|| (u.active===false?'deactivated':'active')).toLowerCase()}">${esc(userStatusLabel(u))}</span></td><td>${u.id===currentUser.id?'Current account':`${isSuperAdmin()&&!isSuperAdmin(u)?`<button class="table-action" data-admin-role="${esc(u.id)}">${isAdmin(u)?'Remove admin':'Make admin'}</button> `:''}<button class="table-action" data-view-user="${esc(u.id)}">Open profile</button>`}</td></tr>`;}).join('')}</tbody></table></div></section>
 <details class="panel cx-admin-panel cx-admin-details"><summary><span class="eyebrow">AUDIT TRAIL</span> <b>All users &amp; creator activity</b></summary><div style="margin-top:10px;display:grid;gap:8px">${activityLog.slice().sort((a,b)=>new Date(b.date||0)-new Date(a.date||0)).slice(0,50).map(a=>`<div class="position-card"><div class="position-main"><strong>${esc(a.type)} · ${esc(a.name||'Member')}</strong><small>${esc(a.detail)}</small></div><div class="position-side"><small>${new Date(a.date).toLocaleString('en-NG')}</small></div></div>`).join('')||'<p class="cx-admin-panel-copy">No activity recorded yet.</p>'}</div></details>
 <section class="panel cx-admin-panel cx-admin-disputes"><div class="eyebrow">SUPPORT OPERATIONS</div><h3>Disputes & reported issues <span class="cx-admin-count">${disputes.filter(d=>d.status==='Open'||d.status==='Under review').length}</span></h3><p class="cx-admin-panel-copy">Review user-submitted transaction concerns and market reports. Add a clear update before closing a case.</p>${disputes.length?disputes.slice(0,40).map(d=>`<div class="cx-dispute-row"><div><b>${esc(d.type)} · ${esc(d.id)}</b><small>${esc(d.userName||users.find(u=>u.id===d.userId)?.name||'Campus member')} · ${esc(d.reference||'No reference')} · ${new Date(d.createdAt).toLocaleString('en-NG')}</small><small>${esc(d.detail)}</small>${d.adminNote?`<small>Latest update: ${esc(d.adminNote)}</small>`:''}</div><div class="cx-dispute-admin-actions"><span class="cx-dispute-status">${esc(d.status)}</span><button class="table-action" data-review-dispute="${esc(d.id)}">Review / update</button></div></div>`).join(''):'<p class="cx-admin-panel-copy">No support cases have been submitted.</p>'}</section>
 <div class="grid two-col cx-admin-lower">
  <section class="panel cx-admin-panel"><div class="eyebrow">MARKET SUGGESTIONS</div><h3>Student market ideas <span class="cx-admin-count">${(window.__cxAdminSuggestions||[]).filter(s=>s.status==='PENDING').length}</span></h3>${(window.__cxAdminSuggestions||[]).length?(window.__cxAdminSuggestions||[]).slice(0,20).map(s=>`<div class="cx-dispute-row"><div><b>${esc(s.title)}</b><small>${esc(s.student_name||'Member')} · ${esc(s.category_slug||'campus')} · ${esc(s.status)}</small><small>${esc(s.description||'')}</small></div><div class="cx-dispute-admin-actions"><button type="button" class="table-action" data-suggestion-op="APPROVED" data-suggestion-id="${esc(s.id)}">Approve</button><button type="button" class="table-action" data-suggestion-op="REJECTED" data-suggestion-id="${esc(s.id)}">Reject</button></div></div>`).join(''):'<p class="cx-admin-panel-copy">No market suggestions submitted yet.</p>'}</section>
  <section class="panel cx-admin-panel"><div class="eyebrow">SUPPORT TICKETS</div><h3>User support inbox <span class="cx-admin-count">${(window.__cxAdminSupportTickets||[]).filter(t=>t.status==='OPEN'||t.status==='IN_PROGRESS').length}</span></h3>${(window.__cxAdminSupportTickets||[]).length?(window.__cxAdminSupportTickets||[]).slice(0,20).map(t=>`<div class="cx-dispute-row"><div><b>${esc(t.subject)}</b><small>${esc(t.user_name||t.user_email||'Member')} · ${esc(t.category||'GENERAL')} · ${esc(t.status)}</small><small>${esc(t.message||'')}</small></div><div class="cx-dispute-admin-actions"><button type="button" class="table-action" data-support-op="IN_PROGRESS" data-support-id="${esc(t.id)}">In progress</button><button type="button" class="table-action" data-support-op="RESOLVED" data-support-id="${esc(t.id)}">Resolve</button></div></div>`).join(''):'<p class="cx-admin-panel-copy">No support tickets submitted yet.</p>'}</section>
 </div>`:''}
 <p class="cx-admin-footnote">Super Admin access is reserved for the authorised creator account. Up to two additional administrator accounts may be appointed.</p>`;
}
function watchlistPage(){const ids=userWatchlist();const saved=markets.filter(m=>ids.includes(m.id));return `${pageHead('YOUR MARKET RADAR','Your <span>watchlist.</span>','Keep important campus markets close and follow their latest listed prices.')}<div class="market-watch-summary"><div><span class="eyebrow">SAVED MARKETS</span><strong>${saved.length}</strong><small>Markets you are following</small></div><button class="btn" data-page="markets">Discover markets ${icon('arrow',14)}</button></div>${saved.length?`<div class="grid market-grid">${saved.map(m=>marketCard(m)).join('')}</div>`:`<div class="panel"><div class="empty-state"><div class="empty-icon">☆</div><h3>Your watchlist is ready</h3><p>Save markets to follow prices and revisit event rules quickly.</p><button class="btn" data-page="markets">Explore markets</button></div></div>`}`;}
function calendarPage(){const cf=state.calFilter||'All';const daysBadge=d=>{const ms=new Date(d).getTime()-Date.now();const days=Math.ceil(ms/86400000);if(days<=0)return '<span class="cx-cal-badge urgent">Today</span>';if(days<=3)return `<span class="cx-cal-badge urgent">${days}d left</span>`;return `<span class="cx-cal-badge">${days}d left</span>`;};const matchCat=x=>cf==='All'||String(x.category||'').toLowerCase()===cf.toLowerCase();const upcoming=markets.filter(m=>!['Resolved','Voided'].includes(m.status)&&matchCat(m)).sort((a,b)=>new Date(a.closeDate)-new Date(b.closeDate));const events=campusEvents.filter(e=>new Date(e.date)>=new Date(new Date().toDateString())&&matchCat(e)).sort((a,b)=>new Date(a.date)-new Date(b.date));return `${pageHead('CAMPUS EVENT TRACKER','Event <span>calendar.</span>','Follow campus programmes, competitions and important market closing dates.',isAdmin()?`<button class="btn" data-action="new-campus-event">＋ Add campus event</button>`:'')}<div class="filters" style="margin-bottom:14px">${['All','Sports','Elections','Academic','Entertainment','Campus'].map(c=>`<button type="button" class="filter-chip ${cf===c?'active':''}" data-cal-filter="${c}">${c}</button>`).join('')}</div><section class="panel cx-campus-events"><div class="eyebrow">CAMPUS PROGRAMMES</div><h3>Upcoming campus events</h3>${events.length?events.map(e=>`<div class="calendar-event cx-campus-event"><span class="calendar-date"><b>${new Date(e.date).toLocaleDateString('en-NG',{day:'2-digit'})}</b><small>${new Date(e.date).toLocaleDateString('en-NG',{month:'short'})}</small></span><span class="calendar-event-copy"><small>${esc(e.category)} · ${esc(e.college||'Campus-wide')} ${daysBadge(e.date)}</small><b>${esc(e.title)}</b><small>${esc(e.location||'Location TBC')} · ${new Date(e.date).toLocaleTimeString('en-NG',{hour:'2-digit',minute:'2-digit'})}</small>${e.description?`<small>${esc(e.description)}</small>`:''}</span>${isAdmin()?`<button class="table-action" data-delete-campus-event="${esc(e.id)}">Remove</button>`:''}</div>`).join(''):'<div class="empty-state"><h3>No campus events published yet</h3><p>Official campus programmes added by administrators will appear here.</p></div>'}</section><section class="panel cx-market-calendar"><div class="eyebrow">MARKET DEADLINES</div><h3>Market closing dates</h3><div class="calendar-timeline">${upcoming.length?upcoming.map(m=>`<button class="calendar-event" data-market="${esc(m.id)}"><span class="calendar-date"><b>${new Date(m.closeDate+'T12:00:00').toLocaleDateString('en-NG',{day:'2-digit'})}</b><small>${new Date(m.closeDate+'T12:00:00').toLocaleDateString('en-NG',{month:'short'})}</small></span><span class="calendar-event-copy"><small>${esc(m.category)} · ${esc(m.college||'Campus-wide')} ${daysBadge(m.closeDate+'T23:59:59Z')}</small><b>${esc(m.title)}</b><small>Market closes ${formatDate(m.closeDate)} · ${esc(m.status)}</small></span>${icon('arrow',15)}</button>`).join(''):'<p style="color:var(--cx-muted);font-size:13px">No upcoming market deadlines in this category.</p>'}</div></section>`;}
function leaderboardPage(){let rows=[];const collegeStats={};const lbTab=state.lbTab||'traders';if(Array.isArray(window.__cxLeaderboard)&&window.__cxLeaderboard.length){rows=window.__cxLeaderboard.slice(0,10);}else{const score={};positions.forEach(p=>{const key=p.userId;const user=users.find(u=>u.id===key);if(!user)return;const won=(p.selections||[]).filter(x=>selectionState(x)==='Won').length;const settled=(p.selections||[]).filter(x=>['Won','Lost'].includes(selectionState(x))).length;if(!score[key])score[key]={name:user.name,username:user.username,won:0,settled:0,positions:0};score[key].won+=won;score[key].settled+=settled;score[key].positions++;});rows=Object.values(score).sort((a,b)=>(b.positions-a.positions)||(b.won-a.won)||((b.settled?b.won/b.settled:0)-(a.settled?a.won/a.settled:0))).slice(0,10).map(r=>({...r,hitRate:r.settled?Math.round(r.won/r.settled*100):0}));}positions.forEach(p=>{const u=users.find(x=>x.id===p.userId);const col=String(u?.college||'').trim();if(!col)return;if(!collegeStats[col])collegeStats[col]={college:col,volume:0,won:0,settled:0};collegeStats[col].volume+=Number(p.stake)||0;collegeStats[col].won+=(p.selections||[]).filter(x=>selectionState(x)==='Won').length;collegeStats[col].settled+=(p.selections||[]).filter(x=>['Won','Lost'].includes(selectionState(x))).length;});const colRows=Object.values(collegeStats).sort((a,b)=>(b.volume-a.volume)||(b.won-a.won)).slice(0,6);const refRows=Array.isArray(window.__cxTopReferrers)?window.__cxTopReferrers:[];const myIdx=rows.findIndex(r=>String(r.username||'').toLowerCase()===String(currentUser?.username||'').toLowerCase());const myRankBanner=currentUser?`<div class="cx-my-rank-banner"><div><small>YOUR STANDING</small><strong>${myIdx>=0?`#${myIdx+1} on CampusX`:'Unranked yet'}</strong></div><span>@${esc(currentUser.username||'member')}${myIdx>=0?` · ${rows[myIdx].won||0} won (${rows[myIdx].hitRate??0}%)`:' · Place a trade to climb!'}</span></div>`:'';const podiumHtml=rows.length>=3?`<div class="cx-lb-podium">${[1,0,2].map(idx=>{const r=rows[idx],medals=['🥇','🥈','🥉'],cls=['gold','silver','bronze'];return `<div class="cx-podium-card ${cls[idx]}"><span class="cx-podium-medal">${medals[idx]} #${idx+1}</span><strong>${esc(r.name)}</strong><small>@${esc(r.username)}</small><b>${r.hitRate ?? (r.settled?Math.round(r.won/r.settled*100):0)}% hit · ${r.won}W</b></div>`;}).join('')}</div>`:'';const restRows=rows.length>=3?rows.slice(3):rows;return `${pageHead('CAMPUSX COMMUNITY','Campus <span>leaderboard.</span>','Top 10 most active CampusX traders, referrers, and college standings.')}${myRankBanner}<div class="cx-notif-tabs" role="tablist" style="margin-bottom:12px"><button type="button" class="cx-notif-tab ${lbTab==='traders'?'active':''}" data-lb-tab="traders">Top Traders</button><button type="button" class="cx-notif-tab ${lbTab==='referrers'?'active':''}" data-lb-tab="referrers">Top Referrers</button></div>${lbTab==='referrers'?`<div class="panel leaderboard-panel"><div class="leaderboard-head"><span>RANK / MEMBER</span><span>COLLEGE</span><span>INVITED</span><span>BONUS</span></div>${refRows.length?refRows.map((r,i)=>`<div class="leaderboard-row"><span><b class="leaderboard-rank">${String(i+1).padStart(2,'0')}</b><span><strong>@${esc(r.username)}</strong></span></span><b>${esc(r.college||'FUNAAB')}</b><b>${r.referrals}</b><strong>+${money(r.referrals*200)}</strong></div>`).join(''):`<div class="empty-state"><h3>No referral leaders yet</h3><p>Share your referral link to climb the Top Referrers board!</p></div>`}</div>`:`${podiumHtml}<div class="leaderboard-note">${icon('shield',16)} Showing the top 10 most active members across CampusX.</div><div class="panel leaderboard-panel"><div class="leaderboard-head"><span>RANK / MEMBER</span><span>WON</span><span>SETTLED</span><span>HIT RATE</span></div>${restRows.length?restRows.map((r,i)=>{const rank=rows.length>=3?i+4:i+1;return `<div class="leaderboard-row"><span><b class="leaderboard-rank">${String(rank).padStart(2,'0')}</b><span><strong>${esc(r.name)}</strong><small>@${esc(r.username)}${r.trades||r.positions?` · ${r.trades||r.positions} trades`:''}</small></span></span><b>${r.won}</b><b>${r.settled}</b><strong>${r.hitRate ?? (r.settled?Math.round(r.won/r.settled*100):0)}%</strong></div>`;}).join(''):`<div class="empty-state"><h3>No active traders yet</h3><p>Top 10 most active members will appear here.</p></div>`}</div>`}${colRows.length?`<section class="panel cx-college-board" style="margin-top:16px"><div class="eyebrow">COLLEGE VS. COLLEGE</div><h3 style="margin:6px 0 12px">College Standings</h3><div class="cx-college-grid">${colRows.map((c,idx)=>`<div class="cx-college-tile"><span class="cx-col-rank">#${idx+1}</span><div><strong>${esc(c.college)}</strong><small>${money(c.volume)} traded · ${c.settled?Math.round(c.won/c.settled*100)+'% win rate':c.won+' wins'}</small></div></div>`).join('')}</div></section>`:''}`;}
function communityPage(){
 const posts=communityPosts.filter(p=>!p.hidden).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
 return `${pageHead('CAMPUSX COMMUNITY','Campus <span>community.</span>','Share campus updates, discuss events and exchange perspectives. Keep discussions respectful and focused on verified information.')}<section class="cx-community-compose panel"><div class="eyebrow">START A DISCUSSION</div><form id="communityPostForm" class="cx-community-form"><label class="field"><span>College or community</span><select name="college"><option>Campus-wide</option>${COLLEGES.map(c=>`<option>${c}</option>`).join('')}<option>SUG</option></select></label><label class="field"><span>Related market (optional)</span><select name="marketId"><option value="">General campus discussion</option>${markets.map(m=>`<option value="${esc(m.id)}">${esc(m.title)}</option>`).join('')}</select></label><label class="field"><span>Your post / event explanation</span><textarea name="body" rows="3" maxlength="600" placeholder="Explain the event, announcement or campus update…" required></textarea></label>${isAdmin()?`<label class="field cx-community-upload"><span>Event pictures (up to 3)</span><input type="file" name="postImages" accept="image/*" multiple><small>Choose up to 3 images. Images are optimised before saving.</small></label>`:`<p class="money-security-note">Administrators can attach event pictures and link them to tradable markets.</p>`}<button class="btn">Publish post ${icon('arrow',14)}</button></form></section><div class="cx-community-feed">${posts.length?posts.map(p=>`<article class="panel cx-community-post"><div class="cx-community-post-head"><span class="avatar">${esc(initials(p.name))}</span><div><b>${esc(p.name)}</b><small>@${esc(p.username)} · ${esc(p.college)} · ${new Date(p.createdAt).toLocaleString('en-NG')}</small>${p.marketTitle?`<small>Market: ${esc(p.marketTitle)}</small>`:''}</div>${p.userId===currentUser.id?'<span class="cx-post-own">Your post</span>':''}</div><p>${esc(p.body)}</p>${p.images?.length?`<button type="button" class="cx-community-post-image-button" data-post-image="${esc(p.id)}" aria-label="Open event pictures and details"><img src="${p.images[0].data}" alt="${esc(p.eventTitle||p.marketTitle||'Campus event')}">${p.images.length>1?`<span>+${p.images.length-1} more</span>`:''}<b>View event details & pictures ${icon('arrow',13)}</b></button>`:''}<div class="cx-community-post-foot"><span>${icon('message',14)} Community discussion</span>${isAdmin()?`<button class="table-action" data-hide-post="${esc(p.id)}">Hide post</button>`:''}</div></article>`).join(''):'<div class="panel empty-state"><h3>No discussions yet</h3><p>Be the first to start a constructive campus conversation.</p></div>'}</div><p class="cx-local-note">Community posts are stored in this browser only. Shared discussions and moderation across devices require the CampusX backend.</p>`;
}
function alertsPage(){const mine=priceAlerts.filter(a=>a.userId===currentUser.id);return `${pageHead('PERSONAL MARKET RADAR','Price <span>alerts.</span>','Track price levels you care about and review your active alert rules.')}<div class="panel cx-alert-panel">${mine.length?mine.map(a=>{const m=markets.find(x=>x.id===a.marketId),o=m?.outcomes.find(x=>x.name===a.outcome);return `<div class="cx-alert-row"><div><b>${esc(m?.title||'Market unavailable')}</b><small>${esc(a.outcome)} · Alert when price ${a.direction==='above'?'reaches or rises above':'falls to or below'} ${a.target}%</small><small>${o?`Current price: ${o.price}%`:'Market removed'} · ${a.active?'Active':'Paused'}</small></div><button class="table-action" data-remove-alert="${esc(a.id)}">Remove</button></div>`;}).join(''):'<div class="empty-state"><div class="empty-icon">⌁</div><h3>No price alerts yet</h3><p>Open a market and choose “Set price alert” to create one.</p><button class="btn" data-page="markets">Explore markets</button></div>'}</div><p class="cx-local-note">Alerts are checked while CampusX is open in this browser. Push notifications and cross-device alerts require a backend notification service.</p>`;}
function supportPage(){const mine=disputes.filter(d=>d.userId===currentUser.id).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));return `${pageHead('CAMPUSX SUPPORT','Support & <span>disputes.</span>','Raise a transaction, account or market-resolution concern and follow its review status.')}<section class="panel cx-support-compose"><div class="eyebrow">OPEN A SUPPORT CASE</div><form id="supportCaseForm" class="form-grid"><div class="field"><label>Issue type</label><select name="type"><option>Transaction</option><option>Wallet</option><option>Market resolution</option><option>Account access</option><option>Other</option></select></div><div class="field"><label>Related reference (optional)</label><input name="reference" placeholder="Transaction ID or market ID"></div><div class="field full"><label>Describe the issue</label><textarea name="detail" rows="4" maxlength="1200" required placeholder="Tell us what happened and what outcome you are requesting…"></textarea></div><div class="field full"><button class="btn">Submit support case</button></div></form></section><section class="panel cx-support-cases"><div class="eyebrow">YOUR CASES</div><h3>Case history</h3>${mine.length?mine.map(d=>`<div class="cx-dispute-row"><div><b>${esc(d.type)} · ${esc(d.id)}</b><small>${esc(d.detail)}</small><small>Submitted ${new Date(d.createdAt).toLocaleString('en-NG')} · ${esc(d.reference||'No reference')}</small>${d.adminNote?`<small>Admin update: ${esc(d.adminNote)}</small>`:''}</div><span class="cx-dispute-status">${esc(d.status)}</span></div>`).join(''):'<p class="cx-admin-panel-copy">You have not submitted a support case.</p>'}</section>`;}
function newCampusEventModal(){if(!isAdmin())return;modal(`<div class="eyebrow">CAMPUS EVENT MANAGER</div><h2>Add a campus event</h2><form id="campusEventForm" class="form-grid"><div class="field full"><label>Event title</label><input name="title" required maxlength=100 placeholder="e.g. FUNAAB Literary Night"></div><div class="field"><label>Category</label><select name="category"><option>Campus</option><option>Sports</option><option>Entertainment</option><option>Fashion</option><option>Elections</option><option>Academic</option></select></div><div class="field"><label>College / audience</label><select name="college"><option>Campus-wide</option>${COLLEGES.map(c=>`<option>${c}</option>`).join('')}<option>SUG</option></select></div><div class="field"><label>Date and time</label><input type="datetime-local" name="date" required></div><div class="field"><label>Location</label><input name="location" placeholder="Venue or TBC"></div><div class="field full"><label>Description</label><textarea name="description" rows="3" maxlength="400"></textarea></div><div class="field full"><button class="btn">Publish campus event</button></div></form>`);$('#campusEventForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const date=new Date(d.date);if(Number.isNaN(date.getTime())||date.getTime()<Date.now()){toast('Choose a future event date and time.');return;}campusEvents.unshift({id:'evt-'+Date.now(),...d,date:date.toISOString(),createdAt:today(),createdBy:currentUser.email});write(CAMPUS_EVENTS_KEY,campusEvents);logActivity('Campus event published',d.title);closeModal();render();toast('Campus event published.');};}
function reviewDispute(id){if(!isAdmin())return;const d=disputes.find(x=>x.id===id);if(!d)return;modal(`<div class="eyebrow">SUPPORT CASE · ${esc(d.id)}</div><h2>${esc(d.type)}</h2><p><b>Submitted by:</b> ${esc(d.userName||'Campus member')}<br><b>Reference:</b> ${esc(d.reference||'—')}<br><b>Submitted:</b> ${new Date(d.createdAt).toLocaleString('en-NG')}</p><div class="panel"><p>${esc(d.detail)}</p></div><form id="disputeReviewForm" class="form-grid"><div class="field"><label>Case status</label><select name="status"><option ${d.status==='Open'?'selected':''}>Open</option><option ${d.status==='Under review'?'selected':''}>Under review</option><option ${d.status==='Resolved'?'selected':''}>Resolved</option><option ${d.status==='Rejected'?'selected':''}>Rejected</option></select></div><div class="field full"><label>Admin reply (sent to user)</label><textarea name="adminNote" rows="3" maxlength="700" required>${esc(d.adminNote||'')}</textarea></div><div class="field full"><button class="btn">Send reply &amp; update</button></div></form>`);$('#disputeReviewForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget));d.status=v.status;d.adminNote=v.adminNote;d.reviewedAt=today();d.reviewedBy=currentUser.email;if(typeof window.__cxReplySupportTicket==='function'&&/^[0-9a-f-]{36}$/i.test(d.id)){const apiSt=v.status==='Resolved'?'RESOLVED':v.status==='Under review'?'IN_PROGRESS':v.status==='Rejected'?'CLOSED':'OPEN';try{await window.__cxReplySupportTicket(d.id,apiSt,v.adminNote);}catch{}}write(DISPUTES_KEY,disputes);logActivity('Support case updated',`${d.id} · ${d.status}`);closeModal();render();toast('Support reply sent & case updated.');};}
function checkPriceAlerts(){let changed=false;priceAlerts.forEach(a=>{if(!a.active||a.userId!==currentUser?.id||a.triggeredAt)return;const m=markets.find(x=>x.id===a.marketId),o=m?.outcomes.find(x=>x.name===a.outcome);if(!o)return;const hit=a.direction==='above'?Number(o.price)>=Number(a.target):Number(o.price)<=Number(a.target);if(hit){a.triggeredAt=today();notifications.unshift({id:'alert-'+a.id,userIds:[a.userId],title:'Price alert reached',message:`${m.title} · ${a.outcome} is now ${o.price}%.`,createdAt:today(),readBy:[]});changed=true;}});if(changed){write(PRICE_ALERTS_KEY,priceAlerts);write(STORE.notifications,notifications);}}
function setPriceAlertModal(id){const m=markets.find(x=>x.id===id);if(!m)return;modal(`<div class="eyebrow">PRICE ALERT</div><h2>Create a price alert</h2><p>${esc(m.title)}</p><form id="priceAlertForm" class="form-grid"><div class="field"><label>Outcome</label><select name="outcome">${m.outcomes.map(o=>`<option value="${esc(o.name)}">${esc(o.name)} · ${o.price}%</option>`).join('')}</select></div><div class="field"><label>Alert direction</label><select name="direction"><option value="above">At or above</option><option value="below">At or below</option></select></div><div class="field full"><label>Target price (%)</label><input name="target" type="number" min="1" max="99" step="1" required placeholder="e.g. 65"></div><div class="field full"><button class="btn">Save price alert</button></div></form>`);$('#priceAlertForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));priceAlerts.unshift({id:'pa-'+Date.now(),userId:currentUser.id,marketId:id,outcome:d.outcome,direction:d.direction,target:Number(d.target),active:true,createdAt:today()});write(PRICE_ALERTS_KEY,priceAlerts);logActivity('Price alert created',`${m.title} · ${d.outcome} ${d.direction} ${d.target}%`);closeModal();render();toast('Price alert saved.');};}
function reportMarketModal(id){const m=markets.find(x=>x.id===id);if(!m)return;modal(`<div class="eyebrow">REPORT A MARKET ISSUE</div><h2>Report this market</h2><p>${esc(m.title)}</p><form id="marketReportForm" class="form-grid"><div class="field full"><label>What is the issue?</label><textarea name="detail" rows="4" required maxlength="800" placeholder="Describe inaccurate information, a rule concern or another issue…"></textarea></div><div class="field full"><button class="btn">Submit report</button></div></form>`);$('#marketReportForm').onsubmit=e=>{e.preventDefault();const detail=new FormData(e.currentTarget).get('detail');disputes.unshift({id:'DSP-'+Date.now().toString(36).toUpperCase(),userId:currentUser.id,userName:currentUser.name,type:'Market resolution',reference:id,detail:String(detail),status:'Open',createdAt:today()});write(DISPUTES_KEY,disputes);logActivity('Market issue reported',`${m.title} · ${detail}`);closeModal();toast('Market report submitted to support.');};}

function notificationCentrePage(){
 const all=notifications.filter(n=>!n.userIds||n.userIds.includes(currentUser.id)).sort((a,b)=>(Number(!!b.pinned)-Number(!!a.pinned))||new Date(b.createdAt)-new Date(a.createdAt));
 const nf=state.notifFilter||'all';
 const unreadCount=all.filter(n=>!n.read).length;
 const matchCat=(n,cat)=>{
  if(cat==='unread')return !n.read;
  const tp=String(n.type||'').toUpperCase();
  if(cat==='trades')return ['TRADE','SETTLEMENT','MARKET','WIN'].some(k=>tp.includes(k))||/won|lost|trade|market/i.test(n.title||'');
  if(cat==='wallet')return ['DEPOSIT','WITHDRAWAL','WALLET','REFERRAL'].some(k=>tp.includes(k))||/deposit|withdraw|wallet|bonus/i.test(n.title||'');
  if(cat==='system')return tp==='SYSTEM'||tp==='ANNOUNCEMENT';
  return true;
 };
 const list=all.filter(n=>matchCat(n,nf));
 return `${pageHead('CAMPUSX UPDATES','Notifications <span>centre.</span>',unreadCount?`${unreadCount} unread update${unreadCount===1?'':'s'}`:'All caught up.',`<button class="btn secondary" data-action="mark-notifications-read">Mark all as read</button>`)}
 <div class="cx-notif-tabs" role="tablist">
  ${[['all',`All (${all.length})`],['unread',`Unread (${unreadCount})`],['trades','Wins & Trades'],['wallet','Wallet'],['system','System']].map(([k,lbl])=>`<button type="button" class="cx-notif-tab ${nf===k?'active':''}" data-notif-filter="${k}">${lbl}</button>`).join('')}
 </div>
 <div class="panel">${list.length?list.map(n=>`<article class="cx-notify-item ${n.priority==='urgent'?'urgent':''} ${n.read?'':'is-unread'}"><span class="cx-notify-icon">${icon(notificationIcon(n.type),17)}</span><div class="cx-notify-copy"><div class="cx-notify-meta"><b>${esc(n.sender||'CampusX Admin')}</b><time>${new Date(n.createdAt).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'})}</time></div><h3>${esc(n.title)}</h3><p>${esc(n.message)}</p>${n.link?`<a href="${esc(n.link)}" target="_blank" rel="noopener">View update ${icon('arrow',13)}</a>`:''}</div></article>`).join(''):'<div class="empty-state"><div class="empty-icon">'+icon('bell',24)+'</div><h3>No notifications here</h3><p>Updates in this category will appear here.</p></div>'}</div>`;
}
function securityPage(){const own=activityLog.filter(a=>a.userId===currentUser.id);const sessions=Array.isArray(window.__cxUserSessions)?window.__cxUserSessions:[];return `${pageHead('ACCOUNT PROTECTION','Security <span>centre.</span>','Review sign-in protection, active sessions and recent account activity.')}<div class="cx-essential-grid"><section class="panel"><div class="eyebrow">PASSWORD & ACCESS</div><h3>Sign-in security</h3><p>Use a unique password and never share your login details.</p><button class="btn" data-page="settings">Change password</button><div class="cx-essential-row"><span><b>Wallet PIN</b><small>${wallet[currentUser.id]?.pinHash?'A transaction PIN is configured':'No transaction PIN configured'}</small></span><button class="btn secondary" data-action="wallet-pin">${wallet[currentUser.id]?.pinHash?'Change PIN':'Set PIN'}</button></div></section><section class="panel"><div class="eyebrow">ACTIVE SESSIONS</div><h3>Signed-in devices</h3>${sessions.length?sessions.filter(s=>!s.revoked_at).slice(0,8).map(s=>`<div class="cx-essential-row"><span><b>${esc((s.user_agent||'Browser session').slice(0,46))}</b><small>IP ${esc(s.ip_address||'—')} · Seen ${new Date(s.last_seen_at||s.created_at).toLocaleString('en-NG')}</small></span><button type="button" class="table-action" data-revoke-session="${esc(s.id)}">Revoke</button></div>`).join(''):'<p>Your current authenticated session is active.</p>'}</section></div><section class="panel" style="margin-top:14px"><div class="eyebrow">RECENT ACCOUNT ACTIVITY</div><h3>Recent sign-in and account events</h3>${own.slice(0,12).map(a=>`<div class="cx-essential-row"><span><b>${esc(a.type)}</b><small>${esc(a.detail)}</small></span><time>${new Date(a.date).toLocaleString('en-NG')}</time></div>`).join('')||'<p>No account activity recorded yet.</p>'}</section>`;}
function privacyPage(){return `${pageHead('YOUR DATA & CHOICES','Privacy <span>centre.</span>','Manage responsible participation limits, data export and account closure.')}<div class="grid two-col"><section class="panel"><div class="eyebrow">DATA PORTABILITY</div><h3>Export your CampusX data</h3><p>Download a copy of your profile, preferences and account records.</p><button class="btn" data-action="export-account-data">${icon('download',15)} Export my data</button></section><section class="panel"><div class="eyebrow">RESPONSIBLE PARTICIPATION</div><h3>Trading cool-off (self-exclusion)</h3><p>Temporarily pause trading on your account if you need a break.</p><form id="selfExcludeForm" class="form-grid"><div class="field full"><label>Pause trading for</label><select name="days"><option value="1">24 hours</option><option value="7">7 days</option><option value="30">30 days</option></select></div><div class="field full"><button class="btn secondary" type="submit">Activate trading pause</button></div></form></section></div><section class="panel" style="margin-top:14px"><div class="eyebrow">ACCOUNT CONTROL</div><h3>Request account closure</h3><p>Submit a closure request for review by CampusX operations.</p><form id="closureRequestForm" class="form-grid"><div class="field full"><label>Reason for closure</label><input name="reason" required minlength="5" maxlength="400" placeholder="Briefly tell us why you want to close your account"></div><div class="field full"><button class="btn danger" type="submit">Submit closure request</button></div></form></section>`;}
function helpPage(){const faqs=[['How do market prices work?','Prices represent the current listed probability/share price for an outcome. They may change as market activity is recorded.'],['When is a market resolved?','A market should be resolved only against the official source and criteria stated on its market detail page.'],['Where can I find a deposit or withdrawal update?','Open Wallet, then Transactions and select View receipt for the recorded request details.'],['How do I report a problem?','Use Support & disputes to record the issue and include the relevant transaction or market reference.'],['How do I suggest a new market?','Use Suggest a market and provide a measurable event, clear resolution rules and an official source.']];return `${pageHead('CAMPUSX SUPPORT','Help <span>centre.</span>','Find answers to common questions and contact the support team.')}<div class="grid two-col"><section class="panel"><div class="eyebrow">COMMON QUESTIONS</div>${faqs.map(([q,a])=>`<details class="cx-faq"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section><section class="panel"><div class="eyebrow">CONTACT SUPPORT</div><h3>Need a hand?</h3><p>For account access, wallet requests, market reports or general enquiries, contact the CampusX support team.</p><a class="btn" href="mailto:campusxofficial@gmail.com?subject=CampusX%20support%20request">Email campusxofficial@gmail.com</a><p class="cx-essential-note">For transaction disputes, include your transaction reference. Never email your password or wallet PIN.</p><button class="btn secondary" data-page="support">Open support & disputes</button><button class="btn secondary" data-action="dashboard-tour" style="margin-top:8px">${icon('sparkles',14)} Take dashboard tour</button></section></div>`;}
function resolutionPage(){const resolved=markets.filter(m=>['Resolved','Voided'].includes(m.status)).sort((a,b)=>new Date(b.resolvedAt||b.closeDate)-new Date(a.resolvedAt||a.closeDate));const pendingRes=markets.filter(m=>m.status==='Review').sort((a,b)=>new Date(b.resolvedAt||b.closeDate)-new Date(a.resolvedAt||a.closeDate));const rowMarkup=(m,isPending)=>`<article class="cx-resolution-row" data-market="${esc(m.id)}" style="cursor:pointer"><div><span class="eyebrow">${esc(m.category)} · ${esc(m.college||'Campus-wide')}</span><h3>${esc(m.title)}</h3><p>${esc(m.resolutionNote||m.rules||m.description||'Resolution criteria not supplied.')}</p><small>Source: ${esc(m.resultRef||m.source||'Not recorded')}</small></div><div class="cx-resolution-status"><b>${isPending?'Pending verification':esc(m.status)}${m.resolution&&m.resolution!=='VOIDED'?` · ${esc(m.resolution)}`:''}</b><small>${m.resolvedAt?new Date(m.resolvedAt).toLocaleDateString('en-NG'):'Date pending'}</small>${m.outcomes?.length?m.outcomes.map(o=>`<small>${esc(o.name)} · ${Number(o.price)}%</small>`).join(''):''}</div></article>`;return `${pageHead('OFFICIAL OUTCOMES','Results & <span>resolutions.</span>','Review completed markets, published outcomes and the stated resolution criteria.')}<div class="panel cx-essential-notice"><b>Resolution transparency</b><p>Each market is settled using its published rules and official source. Settled outcomes and pending verifications update here in real time.</p></div>${pendingRes.length?`<div class="eyebrow" style="margin:14px 0 8px">PENDING VERIFICATION (${pendingRes.length})</div>${pendingRes.map(m=>rowMarkup(m,true)).join('')}`:''}${resolved.length?`<div class="eyebrow" style="margin:14px 0 8px">SETTLED RESULTS (${resolved.length})</div>${resolved.map(m=>rowMarkup(m,false)).join('')}`:(!pendingRes.length?'<div class="panel"><div class="empty-state"><div class="empty-icon">✓</div><h3>No resolved markets yet</h3><p>Official results and resolution records will appear here once markets are settled.</p><button class="btn secondary" data-page="markets">Explore markets</button></div></div>':'')}`;}
function policiesPage(){return `${pageHead('CAMPUSX INFORMATION','Rules, fees & <span>policies.</span>','Understand participation, pricing, wallet handling and market resolution.')}<div class="cx-policy-stack"><section class="panel"><h3>Market participation rules</h3><ul><li>Read the full market question, closing date and resolution criteria before participating.</li><li>Only use the official result source stated on the market.</li><li>Market prices can move and are not guarantees of a particular result.</li><li>Resolved and voided positions are handled according to the market's published rules.</li></ul></section><section class="panel"><h3>Fees & wallet handling</h3><ul><li>Any applicable fee must be displayed before a wallet request is confirmed.</li><li>Pending deposits and withdrawals remain subject to review and payment-provider verification.</li><li>Never share your password, wallet PIN or full payment-card details with support.</li></ul></section><section class="panel"><h3>Responsible participation</h3><ul><li>Only participate if eligible under applicable law and CampusX rules.</li><li>Set personal limits and do not use money needed for essential expenses.</li><li>CampusX must not present outcomes as guaranteed returns.</li></ul></section><section class="panel"><h3>Privacy & service status</h3><p>These policy summaries are informational and do not replace the final legal terms and privacy notice. Before enabling real-money services, CampusX must publish reviewed legal terms, privacy disclosures, eligibility rules and applicable regulatory information.</p><button class="btn secondary" data-page="privacy">Privacy & account management</button></section></div>`;}

function bottomNav(){const openPos=currentUser?positions.filter(p=>p.userId===currentUser.id&&positionStatus(p)==='Open').length:0;const pendWallet=currentUser?transactions.filter(t=>t.userId===currentUser.id&&String(t.status||'').toLowerCase().includes('pending')).length:0;const pendAdmin=isAdmin()?transactions.filter(t=>t.type==='Withdrawal'&&['pending','pending admin approval','pending account verification'].includes(String(t.status||'').toLowerCase())).length:0;const unreadAlerts=currentUser?unreadNotifications().length:0;const items=isAdmin()?[['overview','home','Overview',0],['markets','chart','Markets',0],['positions','briefcase','Positions',openPos],['wallet','wallet','Wallet',pendWallet],['admin','shield','Admin',pendAdmin]]:[['overview','home','Overview',0],['markets','chart','Markets',0],['positions','briefcase','Positions',openPos],['wallet','wallet','Wallet',pendWallet],['transactions','receipt','Activity',unreadAlerts]];return `<nav class="cx-bottom-nav" aria-label="Dashboard navigation"><span class="cx-bottom-nav-glass" aria-hidden="true"></span>${items.map(([p,ic,label,badge])=>`<button type="button" class="cx-bottom-nav-btn ${state.page===p?'active':''}" data-page="${p}"><span class="cx-bnav-ic">${icon(ic,18)}${badge?`<i class="cx-bnav-badge">${badge>9?'9+':badge}</i>`:''}</span><span>${label}</span></button>`).join('')}</nav>`;}
let bottomNavWheelTimer=null;
function bindBottomNavScroll(){
 const nav=$('.cx-bottom-nav');if(!nav||nav.dataset.scrollBound)return;
 nav.dataset.scrollBound='1';
 const glass=nav.querySelector('.cx-bottom-nav-glass');
 const btns=()=>Array.from(nav.querySelectorAll('.cx-bottom-nav-btn'));
 if(!glass)return;
 const findClosest=(xCenter)=>{
  let closest=null,minDist=Infinity;
  btns().forEach(b=>{const c=b.offsetLeft+b.offsetWidth/2;const d=Math.abs(c-xCenter);if(d<minDist){minDist=d;closest=b;}});
  return closest;
 };
 const setPreviewActive=(target)=>{
  btns().forEach(b=>b.classList.toggle('active',b===target));
 };
 const snapToBtn=(target,navigate=true)=>{
  if(!target)return;
  glass.style.transition='';
  glass.style.width=`${target.offsetWidth}px`;
  glass.style.height=`${target.offsetHeight}px`;
  glass.style.transform=`translate3d(${target.offsetLeft}px, 0, 0)`;
  setPreviewActive(target);
  if(navigate&&target.dataset.page&&target.dataset.page!==state.page){
   const nextPage=target.dataset.page;
   state.prevBottomPage=nextPage;
   setTimeout(()=>go(nextPage),160);
  }
 };
 let drag=null;
 nav.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.pointerType==='mouse')return;
  const list=btns();if(!list.length)return;
  const active=nav.querySelector('.cx-bottom-nav-btn.active')||list[0];
  drag={id:e.pointerId,startX:e.clientX,startY:e.clientY,baseLeft:active.offsetLeft,activeWidth:active.offsetWidth,activeHeight:active.offsetHeight,moved:false,lastClosest:active};
 });
 nav.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;
  if(!drag.moved){
   if(Math.abs(dx)<8||Math.abs(dy)>Math.abs(dx)*1.2){if(Math.abs(dy)>12)drag=null;return;}
   drag.moved=true;
   nav._didDrag=true;
   try{nav.setPointerCapture(drag.id);}catch(_){}
  }
  const list=btns();
  const minLeft=list[0].offsetLeft;
  const last=list[list.length-1];
  const maxLeft=last.offsetLeft;
  const x=Math.max(minLeft,Math.min(maxLeft,drag.baseLeft+dx));
  const closest=findClosest(x+drag.activeWidth/2);
  const w=closest?closest.offsetWidth:drag.activeWidth;
  glass.style.transition='none';
  glass.style.width=`${w}px`;
  glass.style.height=`${drag.activeHeight}px`;
  glass.style.transform=`translate3d(${x}px, 0, 0) scale(1.03, 0.96)`;
  if(closest&&closest!==drag.lastClosest){
   drag.lastClosest=closest;
   setPreviewActive(closest);
  }
 });
 const endDrag=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const wasMoved=drag.moved;
  const target=drag.lastClosest;
  drag=null;
  if(wasMoved){
   snapToBtn(target,true);
   setTimeout(()=>{nav._didDrag=false;},60);
  }
 };
 nav.addEventListener('pointerup',endDrag);
 nav.addEventListener('pointercancel',endDrag);
 nav.addEventListener('click',e=>{
  if(nav._didDrag){e.preventDefault();e.stopPropagation();}
 },true);
 let wheelX=null;
 nav.addEventListener('wheel',e=>{
  const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:(e.shiftKey?e.deltaY:0);
  if(!delta)return;
  e.preventDefault();
  const list=btns();if(!list.length)return;
  if(wheelX===null){
   const active=nav.querySelector('.cx-bottom-nav-btn.active')||list[0];
   wheelX=active.offsetLeft;
  }
  const minLeft=list[0].offsetLeft;
  const maxLeft=list[list.length-1].offsetLeft;
  wheelX=Math.max(minLeft,Math.min(maxLeft,wheelX+delta*0.65));
  const closest=findClosest(wheelX+(list[0].offsetWidth/2));
  glass.style.transition='none';
  glass.style.width=`${(closest||list[0]).offsetWidth}px`;
  glass.style.height=`${(closest||list[0]).offsetHeight}px`;
  glass.style.transform=`translate3d(${wheelX}px, 0, 0) scale(1.03, 0.96)`;
  if(closest)setPreviewActive(closest);
  clearTimeout(bottomNavWheelTimer);
  bottomNavWheelTimer=setTimeout(()=>{
   const finalBtn=findClosest(wheelX+(list[0].offsetWidth/2));
   wheelX=null;
   snapToBtn(finalBtn,true);
  },140);
 },{passive:false});
}
function positionBottomNavGlass(animate=true){
 const nav=$('.cx-bottom-nav');if(!nav)return;
 bindBottomNavScroll();
 const glass=nav.querySelector('.cx-bottom-nav-glass');
 const active=nav.querySelector('.cx-bottom-nav-btn.active')||nav.querySelector('.cx-bottom-nav-btn');
 if(!glass||!active)return;
 const place=(el)=>{
  glass.style.width=`${el.offsetWidth}px`;
  glass.style.height=`${el.offsetHeight}px`;
  glass.style.transform=`translate3d(${el.offsetLeft}px, 0, 0)`;
  glass.style.opacity='1';
 };
 const prevPage=state.prevBottomPage;
 const prevBtn=prevPage?nav.querySelector(`.cx-bottom-nav-btn[data-page="${CSS.escape(prevPage)}"]`):null;
 if(animate&&prevBtn&&prevBtn!==active){
  const savedTransition=glass.style.transition;
  glass.style.transition='none';
  place(prevBtn);
  void glass.offsetWidth;
  glass.style.transition=savedTransition||'';
  requestAnimationFrame(()=>place(active));
 }else{
  const savedTransition=glass.style.transition;
  glass.style.transition='none';
  place(active);
  void glass.offsetWidth;
  glass.style.transition=savedTransition||'';
 }
 state.prevBottomPage=state.page;
}
function animateNumericElements(){
  if(state.walletHidden)return;
  window.__cxPrevNums=window.__cxPrevNums||{};
  document.querySelectorAll('.cx-wl-bal-num,.cx-pos-hero-val').forEach(el=>{
    const key=el.className;
    const target=Number(String(el.textContent||'').replace(/[^0-9.]/g,''));
    if(!Number.isFinite(target))return;
    const prev=window.__cxPrevNums[key];
    window.__cxPrevNums[key]=target;
    if(prev==null||Math.abs(prev-target)<0.01)return;
    const start=performance.now(),dur=360;
    const tick=now=>{
      const t=Math.min(1,(now-start)/dur),eased=1-Math.pow(1-t,3);
      el.textContent=money(prev+(target-prev)*eased);
      if(t<1)requestAnimationFrame(tick);
      else el.textContent=money(target);
    };
    requestAnimationFrame(tick);
  });
}
window.addEventListener('resize',()=>positionBottomNavGlass(false));
function render(){applyTheme();if(currentUser)write(SLIP_STORAGE_KEY,state.slip||[]);const app=$('#app');if(state.page==='landing'){if(!currentUser&&isMobileOnboardViewport()){if(!sessionStorage.getItem(MOBILE_ONBOARD_KEY)){app.innerHTML=mobileOnboardingPage();bindMobileOnboardEvents();return;}state.page='login';app.innerHTML=authPage('login');bindPageEvents();return;}app.innerHTML=landing();startHeroRotation();initScrollReveals();return;}if(state.page==='login'||state.page==='register'){app.innerHTML=authPage(state.page);bindPageEvents();return;}if(state.page==='welcome'){app.innerHTML=welcomePage();bindPageEvents();startWelcomeLoader();return;}if(!currentUser){state.page='login';app.innerHTML=authPage('login');return;}ensureTestingTradeCredit(currentUser.id);startMarketSimulation();if(state.page==='admin'&&!isAdmin())state.page='overview';const pages={overview:overviewPage,markets:marketsPage,watchlist:watchlistPage,calendar:calendarPage,leaderboard:leaderboardPage,community:communityPage,alerts:alertsPage,support:supportPage,positions:positionsPage,wallet:walletPage,transactions:transactionsPage,suggestion:suggestionPage,profile:profilePage,settings:settingsPage,activity:activityPage,notifications:notificationCentrePage,security:securityPage,privacy:privacyPage,help:helpPage,resolutions:resolutionPage,policies:policiesPage,admin:adminPage};const showPwaBanner=isMobileViewport()&&!window.matchMedia('(display-mode: standalone)').matches&&!localStorage.getItem('cx_pwa_dismissed_v1')&&!state.slip.length;app.innerHTML=`<div class="app-shell">${sidebar()}<main class="main-area">${topbar()}<div class="content">${(pages[state.page]||overviewPage)()}</div></main>${bottomNav()}${showPwaBanner?`<div class="cx-pwa-banner" id="cxPwaBanner"><img src="assets/campusx.svg" alt=""><div><b>Install CampusX App</b><small>Add to home screen for instant access</small></div><button type="button" class="btn" data-pwa-install>Install</button><button type="button" class="cx-pwa-close" data-pwa-dismiss aria-label="Dismiss">×</button></div>`:''}<div class="mobile-overlay ${state.mobileNav?'show':''}" data-action="close-menu"></div>${state.slip.length?slipFab():''}${state.slip.length?slipPanel():''}</div>`;bindPageEvents();requestAnimationFrame(()=>{positionBottomNavGlass(state.prevBottomPage!==state.page);animateNumericElements();const curBal=Number(wallet[currentUser?.id]?.balance||0);if(window.__cxPrevBal!=null&&curBal!==window.__cxPrevBal){const cls=curBal>window.__cxPrevBal?'cx-bal-flash-up':'cx-bal-flash-down';document.querySelectorAll('.cx-ov-balance-num,.cx-wl-bal-num').forEach(el=>{el.classList.remove('cx-bal-flash-up','cx-bal-flash-down');void el.offsetWidth;el.classList.add(cls);});}window.__cxPrevBal=curBal;document.body.classList.add('cx-rendered');maybeStartNewUserDashboardTour();maybeShowSettledResultCards();});}
let revealObserver=null;
function initScrollReveals(){
 const app=$('#app');if(!app)return;
 if(revealObserver)revealObserver.disconnect();
 const targets=app.querySelectorAll('.landing-section-head,.landing-about-copy,.about-graphic,.landing-feature,.preview-market-card,.landing-step,.trust-card,.faq-item,.landing-cta-panel,.footer-brand,.footer-col,.footer-bottom');
 const directions=['top-left','top-right','bottom-left','bottom-right'];
 targets.forEach((el,i)=>{el.classList.add('cx-reveal');el.dataset.revealDirection=directions[i%directions.length];el.style.setProperty('--reveal-delay',`${(i%4)*75}ms`);});
 const hero=app.querySelectorAll('.reference-copy,.reference-visual,.landing-footnote');
 hero.forEach((el,i)=>{el.classList.add('cx-hero-enter');el.style.setProperty('--hero-delay',`${i*140}ms`);});
 if(!('IntersectionObserver' in window)){targets.forEach(el=>el.classList.add('is-visible'));return;}
 revealObserver=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');}else{entry.target.classList.remove('is-visible');}});},{threshold:0.14,rootMargin:'0px 0px -7% 0px'});
 targets.forEach(el=>revealObserver.observe(el));
}
let heroInterval=null;function startHeroRotation(){if(heroInterval)clearInterval(heroInterval);const words=['Your Predictions.','Your Campus.','Your Perspective.'];let i=0;heroInterval=setInterval(()=>{const el=$('#heroChanging');if(!el)return clearInterval(heroInterval);el.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(8px)'}],{duration:180,fill:'forwards'}).onfinish=()=>{i=(i+1)%words.length;el.textContent=words[i];el.animate([{opacity:0,transform:'translateY(-8px)'},{opacity:1,transform:'translateY(0)'}],{duration:250,fill:'forwards'});};},3000);}
function addPick(marketId,selection){const market=markets.find(m=>m.id===marketId);if(!market||market.status!=='Open')return toast(market?.category==='Elections'?'This election market is coming soon and is preview-only until an administrator activates it.':'This market is not open.');const outcome=market.outcomes.find(o=>o.name===selection);if(!outcome)return;const existing=state.slip.find(p=>p.marketId===marketId);if(existing){if(existing.selection===selection){state.slipOpen=true;closeModal();render();toast('This outcome is already in your slip.');return;}existing.selection=selection;existing.price=outcome.price;existing.shares=existing.shares||1;}else{if(state.slip.length>=8){toast('You can add up to 8 markets to your slip at once.');return;}state.slip.push({marketId,marketTitle:market.title,selection,price:outcome.price,shares:1});}state.slipOpen=true;closeModal();render();toast(`${selection} added to your market slip.`);}
function currentPickPrice(p){const market=markets.find(m=>m.id===p.marketId);const outcome=market?.outcomes.find(o=>o.name===p.selection);return Number(outcome?.price??p.price??0);}
function slipTotals(){return state.slip.reduce((t,p)=>{const shares=Math.max(0,Number(p.shares)||0),price=currentPickPrice(p);t.cost+=shares*price;t.payout+=shares*100;return t;},{cost:0,payout:0});}
function slipFab(){const totals=slipTotals();return `<button class="slip-fab" data-action="toggle-slip"><span class="slip-count">${state.slip.length}</span><span class="cx-slip-fab-copy"><b>${state.slip.length} pick${state.slip.length===1?'':'s'} · ${money(totals.cost)}</b><small>Est. payout ${money(totals.payout)}</small></span><span class="cx-slip-fab-cta">Review ${icon('arrow',14)}</span></button>`;}
function refreshMarketCardsLive(){
  markets.forEach(m=>{
    const watchRow=document.querySelector(`[data-market-watch-row="${CSS.escape(m.id)}"]`);if(watchRow){const outcome=m.outcomes.find(o=>o.name==='YES')||m.outcomes[0];const hist=m.history||[];const prev=Number(hist.at(-2)??outcome.price),delta=Number(outcome.price)-prev;const priceNode=watchRow.querySelector('[data-watch-price]'),moveNode=watchRow.querySelector('[data-watch-move]');if(priceNode){const no=m.outcomes.find(o=>o.name==='NO')||m.outcomes[1];priceNode.innerHTML=`₦${outcome.price}${no?`<em class="cx-no-sub">NO ₦${no.price}</em>`:''}`;}if(moveNode){moveNode.classList.remove('up','down','flat');moveNode.classList.add(delta>0?'up':delta<0?'down':'flat');moveNode.innerHTML=`${delta>0?icon('trendingUp',13):delta<0?icon('trendingDown',13):'—'} ${Math.abs(delta)} pts`;}}
    document.querySelectorAll(`.market-card[data-market="${CSS.escape(m.id)}"]`).forEach(card=>{
      const activePick=state.slip.find(p=>p.marketId===m.id)?.selection||'';
      card.querySelectorAll('.price-pill').forEach(pill=>{const o=m.outcomes[Number(pill.dataset.cardOutcome)];if(!o)return;const previous=Number(pill.dataset.lastPrice),move=o.price>previous?'up':o.price<previous?'down':'flat';pill.classList.remove('outcome-up','outcome-down','outcome-flat');pill.classList.add(`outcome-${move}`);pill.dataset.lastPrice=o.price;const b=pill.querySelector('b'),small=pill.querySelector('small');if(b)b.textContent=`${o.name} · ${o.price}%`;if(small)small.textContent=`${money(o.price)} / share`;});
      const probFill=card.querySelector('.cx-prob-bar span');if(probFill){const yesOut=m.outcomes.find(o=>o.name.toUpperCase()==='YES')||m.outcomes[0];probFill.style.width=`${Math.max(2,Math.min(98,yesOut.price))}%`;}
      card.querySelectorAll('.market-pick-btn').forEach(btn=>{const o=m.outcomes.find(x=>x.name===btn.dataset.pick);if(!o)return;const previous=Number(btn.dataset.lastPrice),move=o.price>previous?'up':o.price<previous?'down':'flat';btn.classList.remove('outcome-up','outcome-down','outcome-flat');btn.classList.add(`outcome-${move}`);btn.classList.toggle('active-pick',activePick===o.name);btn.dataset.lastPrice=o.price;const strong=btn.querySelector('strong');if(strong)strong.textContent=money(o.price);});
      const chart=card.querySelector('.market-chart');const trend=marketTrend(m);if(chart){chart.innerHTML=chartSvg(m.history||[m.outcomes[0].price],trend==='up'?'#20b486':'#e05252');chart.dataset.trend=trend;}
      card.dataset.lastMove=trend;
    });
    document.querySelectorAll(`[data-market-mini-chart="${CSS.escape(m.id)}"]`).forEach(chart=>{chart.innerHTML=chartSvg(m.history||[m.outcomes[0].price],marketTrend(m)==='up'?'#20b486':'#e05252');});
    document.querySelectorAll(`[data-position-chart="${CSS.escape(m.id)}"]`).forEach(chart=>{const outcomeName=chart.dataset.positionOutcome;const outcome=m.outcomes.find(o=>o.name===outcomeName);const hist=m.outcomeHistory?.[outcomeName]||(m.history||[outcome?.price||50]);const histForOutcome=outcomeName===m.outcomes[1]?.name&&m.outcomes.length===2&&!m.outcomeHistory?.[outcomeName]?hist.map(v=>100-v):hist;chart.innerHTML=chartSvg(histForOutcome,marketTrend(m)==='up'?'#20b486':'#e05252');});
    document.querySelectorAll(`[data-pos-price="${CSS.escape(m.id)}"]`).forEach(node=>{const outcome=m.outcomes.find(o=>o.name===node.dataset.posOutcome);if(outcome)node.textContent=money(outcome.price);});
    document.querySelectorAll(`[data-pos-value="${CSS.escape(m.id)}"]`).forEach(node=>{if(['Won','Lost','Voided'].includes(node.dataset.posStatus))return;const outcome=m.outcomes.find(o=>o.name===node.dataset.posOutcome);const shares=Number(node.dataset.posShares)||0;if(outcome)node.textContent=money(outcome.price*shares);});
    document.querySelectorAll(`[data-pos-live-note="${CSS.escape(m.id)}"]`).forEach(node=>{const trend=marketTrend(m);node.innerHTML=`<span class="live-dot"></span> Live market tracking · ${trend==='down'?'Price moving down':'Price moving up'}`;});
  });
  document.querySelectorAll('[data-position-card]').forEach(card=>{
    let sumVal=0;
    card.querySelectorAll('[data-pos-value]').forEach(vNode=>{const num=Number(String(vNode.textContent||'').replace(/[^0-9.-]/g,''))||0;sumVal+=num;});
    const sumEl=card.querySelector('[data-pos-summary-value]');
    const chgEl=card.querySelector('[data-pos-summary-change]');
    if(sumEl)sumEl.textContent=money(sumVal);
    if(chgEl){const stake=Number(chgEl.dataset.posStake)||0;const diff=sumVal-stake;chgEl.className=diff>=0?'positive':'negative';chgEl.textContent=`${diff>=0?'+':''}${money(diff)}`;}
  });
  const ovVal=document.querySelector('[data-overview-portfolio-value]');
  const ovPnl=document.querySelector('[data-overview-portfolio-pnl]');
  if((ovVal||ovPnl)&&typeof currentUser!=='undefined'&&currentUser){
    const userPos=positions.filter(p=>p.userId===currentUser.id);
    const openPos=userPos.filter(p=>p.status==='Open');
    const pf=userPos.reduce((acc,p)=>{acc.invested+=Number(p.stake)||0;(p.selections||[]).forEach(sel=>{const st=selectionState(sel),sh=Number(sel.shares)||0,c=Number(sel.cost??((Number(sel.price)||0)*sh))||0;acc.value+=st==='Won'?Number(sel.potentialPayout??sh*100):st==='Lost'?0:st==='Voided'?c:selectionPrice(sel)*sh;});return acc;},{invested:0,value:0});
    const diff=pf.value-pf.invested;
    if(ovVal)ovVal.textContent=money(pf.value);
    if(ovPnl)ovPnl.textContent=`${openPos.length} open · ${diff>=0?'+':''}${money(diff)} P&L`;
  }
  const sellForm=document.getElementById('sellPositionForm');
  if(sellForm){
    const m=markets.find(x=>x.id===sellForm.dataset.marketId);
    const out=m?.outcomes?.find(o=>o.name===sellForm.dataset.outcome)||m?.outcomes?.[0];
    if(out){
      const livePrice=Number(out.price||50);
      const sp=document.querySelector('[data-sell-live-price]');
      const prev=document.getElementById('sellGrossPreview');
      const inp=sellForm.querySelector('input[name="shares"]');
      if(sp)sp.textContent=money(livePrice);
      if(prev&&inp){
        const maxSh=Number(inp.max)||1;
        const sh=Math.max(1,Math.min(maxSh,Math.floor(Number(inp.value)||1)));
        prev.textContent=money(livePrice*sh);
      }
    }
  }
}
function refreshOverviewMarketChart(){
 const root=$('[data-overview-chart]');if(!root)return;
 const m=markets.find(x=>x.id===state.overviewMarketId);if(!m)return;
 const outcome=m.outcomes?.[0];if(!outcome)return;
 const values=(m.outcomeHistory?.[outcome.name]||m.history||[outcome.price]).slice(-48);
 const previous=values.length>1?values[values.length-2]:values[0];
 const trend=outcome.price>previous?'up':outcome.price<previous?'down':'flat';
 root.dataset.chartValues=JSON.stringify(values);
 root.innerHTML=chartSvg(values,trend==='down'?'#ef8b83':'#43d6a2');
 const price=$('[data-overview-chart-price]');if(price)price.innerHTML=`₦${Number(outcome.price).toFixed(0)}<small> / share</small>`;
 const title=$('[data-overview-chart-title]');if(title)title.textContent=m.title;
 const trendEl=$('[data-overview-chart-trend]');if(trendEl){trendEl.className=`terminal-chart-change ${trend}`;trendEl.innerHTML=trend==='up'?icon('trendingUp',14)+' Trending higher':trend==='down'?icon('trendingDown',14)+' Trending lower':icon('arrowRight',14)+' Price unchanged';}
}
let marketSimulationTimer=null;let electionCountdownTimer=null;
function refreshElectionCountdown(){const root=$('#electionCountdown');if(!root)return;const t=electionCountdownParts();const d=root.querySelector('[data-count-days]'),h=root.querySelector('[data-count-hours]'),m=root.querySelector('[data-count-minutes]');if(d)d.textContent=String(t.days).padStart(2,'0');if(h)h.textContent=String(t.hours).padStart(2,'0');if(m)m.textContent=String(t.minutes).padStart(2,'0');}
function startMarketSimulation(){
  if(marketSimulationTimer) return;
  const tick=()=>{
    if(!currentUser || document.visibilityState==='hidden')return;
    markets.forEach(m=>{if(m.status==='Open')simulateMarketTick(m.id);});
    persist();
    if(state.selectedMarket)refreshMarketDetail(state.selectedMarket);
    refreshMarketCardsLive();refreshSlipLive();refreshOverviewMarketChart();checkPriceAlerts();
  };
  marketSimulationTimer=setInterval(tick,3000);
  if(!electionCountdownTimer)electionCountdownTimer=setInterval(refreshElectionCountdown,1000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')tick();});
}
function refreshSlipLive(){
  if(!state.slip.length)return;
  let totals={cost:0,payout:0};
  state.slip.forEach(p=>{
    const price=currentPickPrice(p),shares=Math.max(1,Number(p.shares)||1),cost=price*shares,payout=shares*100;
    totals.cost+=cost;totals.payout+=payout;
    const priceNode=document.querySelector(`[data-slip-price="${CSS.escape(p.marketId)}"]`);
    const costNode=document.querySelector(`[data-slip-cost="${CSS.escape(p.marketId)}"]`);
    const payoutNode=document.querySelector(`[data-slip-payout-item="${CSS.escape(p.marketId)}"]`);
    const subNode=document.querySelector(`[data-slip-subtotal="${CSS.escape(p.marketId)}"]`);
    if(priceNode)priceNode.textContent=money(price);
    if(costNode)costNode.textContent=money(cost);
    if(payoutNode)payoutNode.textContent=money(payout);
    if(subNode)subNode.textContent=`${shares} ${shares===1?'share':'shares'} · ${money(cost)}`;
  });
  const profit=totals.payout-totals.cost;
  const totalCost=document.querySelector('[data-slip-total-cost]');
  const totalPayout=document.querySelector('[data-slip-total-payout]');
  const totalProfit=document.querySelector('[data-slip-total-profit]');
  const returnMult=document.querySelector('[data-slip-return-mult]');
  const ctaAmt=document.querySelector('[data-slip-cta-amount]');
  const fabTotal=document.querySelector('.slip-fab strong');
  const remainingNode=document.querySelector('[data-slip-remaining]');
  const currentBal=Number(wallet[currentUser?.id]?.balance||0);
  if(totalCost)totalCost.textContent=money(totals.cost);
  if(totalPayout)totalPayout.textContent=money(totals.payout);
  if(totalProfit)totalProfit.textContent=`+${money(profit)}`;
  if(returnMult)returnMult.textContent=totals.cost>0?`${(totals.payout/totals.cost).toFixed(2)}x return`:'0.00x';
  if(ctaAmt)ctaAmt.textContent=money(totals.cost);
  if(fabTotal)fabTotal.textContent=money(totals.cost);
  if(remainingNode)remainingNode.textContent=money(Math.max(0,currentBal-totals.cost));
}
function slipPanel(){const totals=slipTotals(),profit=totals.payout-totals.cost,bal=Number(wallet[currentUser.id]?.balance||0),insufficient=state.slip.length>0&&totals.cost>bal,totalMult=totals.cost>0?(totals.payout/totals.cost).toFixed(2):'0.00';return `<aside class="slip-panel ${state.slipOpen?'open':''}" id="slipPanel"><div class="cx-slip-handle" aria-hidden="true"></div><div class="slip-head"><h3>Market slip <span class="pill">${state.slip.length}/8</span></h3><div class="cx-slip-head-actions">${state.slip.length?`<button class="cx-slip-clear" type="button" data-copy-slip>Copy</button><button class="cx-slip-clear" type="button" data-action="clear-slip">Clear</button>`:''}<button class="icon-btn" data-action="toggle-slip" aria-label="Close slip">×</button></div></div><div class="cx-slip-items">${state.slip.length?state.slip.map((p,i)=>{const m=markets.find(x=>x.id===p.marketId),canFlip=(m?.outcomes?.length||0)>=2,price=currentPickPrice(p),shares=Math.max(1,Number(p.shares)||1),cost=price*shares,winAmt=shares*100,isYes=String(p.selection||'').toUpperCase()==='YES',isNo=String(p.selection||'').toUpperCase()==='NO';return `<div class="slip-item detailed cx-slip-card cx-slip-card-compact"><div class="cx-slip-card-top"><div class="cx-slip-title-row"><span class="slip-outcome ${isYes?'is-yes':isNo?'is-no':''}">${esc(p.selection)}</span><strong class="cx-slip-title">${esc(p.marketTitle)}</strong></div><div style="display:flex;align-items:center;gap:4px">${canFlip?`<button class="cx-slip-flip" type="button" data-flip-pick="${esc(p.marketId)}" title="Switch outcome">⇄ Flip</button>`:''}<button class="slip-remove" type="button" data-remove-pick="${esc(p.marketId)}" aria-label="Remove ${esc(p.marketTitle)}" title="Remove">${icon('trash',14)}</button></div></div><div class="cx-slip-multi-shares"><span class="cx-slip-unit-price" data-slip-price="${esc(p.marketId)}">${money(price)}/sh</span><div class="cx-slip-stepper compact"><button type="button" class="cx-slip-step-btn" data-slip-step="-1" data-market-id="${esc(p.marketId)}" aria-label="Decrease shares">−</button><input id="slipShares-${i}" class="cx-slip-qty-input" type="number" inputmode="numeric" min="1" step="1" value="${shares}" data-slip-shares="${esc(p.marketId)}" aria-label="Shares"><button type="button" class="cx-slip-step-btn" data-slip-step="1" data-market-id="${esc(p.marketId)}" aria-label="Increase shares">+</button></div></div><div class="cx-slip-item-meta"><span>Cost: <b data-slip-cost="${esc(p.marketId)}">${money(cost)}</b></span><span>Wins: <b class="positive" data-slip-payout-item="${esc(p.marketId)}">${money(winAmt)}</b></span></div><div class="cx-slip-ngn-row">${[500,1000,2500,5000].map(amt=>`<button type="button" class="cx-slip-ngn-chip" data-slip-ngn="${amt}" data-market-id="${esc(p.marketId)}">₦${amt>=1000?(amt/1000)+'k':amt}</button>`).join('')}</div></div>`;}).join(''):`<div class="slip-empty"><span>${icon('layers',22)}</span><strong>Your slip is empty</strong><p>Tap YES or NO on up to 8 markets.</p></div>`}</div>${state.slip.length&&bal>=100?`<div class="cx-slip-alloc-row"><small>Wallet (${money(bal)}):</small>${[['25%',0.25],['50%',0.5],['Max',1]].map(([lbl,r])=>`<button type="button" class="cx-slip-ngn-chip" data-slip-alloc="${r}">${lbl}</button>`).join('')}</div>`:''}<div class="slip-summary cx-slip-summary-grid"><div class="slip-total"><span>Total cost</span><strong data-slip-total-cost>${money(totals.cost)}</strong></div><div class="slip-total"><span>Multiplier</span><strong class="slip-payout" data-slip-return-mult>${totalMult}x</strong></div><div class="slip-total"><span>Payout</span><strong class="slip-payout" data-slip-total-payout>${money(totals.payout)}</strong></div><div class="slip-total"><span>Est. profit</span><strong class="slip-payout" data-slip-total-profit>+${money(profit)}</strong></div></div>${insufficient?`<div class="cx-slip-warn"><span>Insufficient balance (${money(bal)})</span><button type="button" class="cx-slip-topup" data-action="deposit">Add money</button></div>`:''}<button class="btn cx-slip-submit" data-action="place-slip" ${!state.slip.length?'disabled':''}>${state.slip.length?`Confirm &amp; Buy · <span data-slip-cta-amount>${money(totals.cost)}</span>`:'Select a market first'} ${icon('arrow',15)}</button></aside>`;}
function sellPositionModal(posId,marketId,outcomeName,maxShares,outcomeId){const m=markets.find(x=>x.id===marketId);const p=positions.find(x=>x.id===posId);if(!m||!p)return;const getLivePrice=()=>{const mk=markets.find(x=>x.id===marketId);const out=mk?.outcomes?.find(o=>o.name===outcomeName)||mk?.outcomes?.[0];return Number(out?.price||50);};const resolvedOutcomeId=outcomeId||m.outcomes?.find(o=>o.name===outcomeName||o.code===outcomeName)?.id||'';const price=getLivePrice();const heldSh=Math.max(1,Number(maxShares)||Number(p.shares)||1);const maxSh=Math.floor(heldSh*0.6);if(maxSh<1){modal(`<div class="eyebrow">EARLY EXIT · UNAVAILABLE</div><h2>${esc(m.title)}</h2><p>Early share sales before official market settlement require a larger position. Please wait for the creator's settlement result.</p><div class="form-actions"><button type="button" class="btn" data-action="close-modal">Understood</button></div>`);return;}const estGross0=price*maxSh;const estFeeRate0=(Number(m.fee_bps||m.feeBps||200)+150)/10000;const estFee0=Math.ceil(estGross0*estFeeRate0);const estNet0=Math.max(0,estGross0-estFee0);modal(`<div class="eyebrow">SELL SHARES · LMSR QUOTE</div><h2>${esc(m.title)}</h2><p>Selling <strong>${esc(outcomeName)}</strong> · Live spot price: <strong data-sell-live-price>${money(price)}</strong></p><form id="sellPositionForm" class="form-grid" data-pos-id="${esc(posId)}" data-market-id="${esc(marketId)}" data-outcome="${esc(outcomeName)}" data-outcome-id="${esc(resolvedOutcomeId)}"><div class="field full"><label>Shares to sell</label><input type="number" name="shares" min="1" max="${maxSh}" step="1" value="${maxSh}" required><div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">${[['25%',0.25],['50%',0.5],['75%',0.75],['Max',1]].map(([lbl,r])=>`<button type="button" class="btn secondary" style="padding:4px 10px;font-size:11px" data-sell-pct="${r}">${lbl}</button>`).join('')}</div></div><div class="field full"><div class="slip-summary" style="margin:0"><div class="slip-total"><span>Gross LMSR proceeds</span><strong id="sellGrossPreview">${money(estGross0)}</strong></div><div class="slip-total"><span>Dynamic exit fee</span><strong id="sellFeePreview">−${money(estFee0)} (${(estFeeRate0*100).toFixed(2)}%)</strong></div><div class="slip-total"><span>Net cash-out</span><strong id="sellNetPreview" class="positive">${money(estNet0)}</strong></div><div class="slip-total muted"><span>Price impact</span><span id="sellImpactPreview">Est.</span></div></div></div><div class="form-actions"><button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button type="submit" class="btn" id="sellSubmitBtn">Confirm Sell</button></div></form>`);const f=$('#sellPositionForm');const inp=f?.querySelector('input[name="shares"]');const prev=$('#sellGrossPreview');const feeEl=$('#sellFeePreview');const netEl=$('#sellNetPreview');const impEl=$('#sellImpactPreview');let latestNet=estNet0;let quoteTimer=null;const applyLocalFallback=(sh)=>{const g=getLivePrice()*sh;const r=(Number(m.fee_bps||m.feeBps||200)+150)/10000;const fee=Math.ceil(g*r);latestNet=Math.max(0,g-fee);if(prev)prev.textContent=money(g);if(feeEl)feeEl.textContent=`−${money(fee)} (${(r*100).toFixed(2)}%)`;if(netEl)netEl.textContent=money(latestNet);if(impEl)impEl.textContent='Est.';};const refreshSellQuote=(sh)=>{applyLocalFallback(sh);if(typeof window.__cxQuoteMarket!=='function'||!resolvedOutcomeId)return;clearTimeout(quoteTimer);quoteTimer=setTimeout(async()=>{try{const q=await window.__cxQuoteMarket({marketId,outcomeId:resolvedOutcomeId,side:'SELL',shares:sh});if(!q)return;latestNet=Number(q.netKobo||0)/100;if(prev)prev.textContent=money(Number(q.grossKobo||0)/100);if(feeEl)feeEl.textContent=`−${money(Number(q.feeKobo||0)/100)} (${(Number(q.regulatedFeeBps||0)/100).toFixed(2)}%)`;if(netEl)netEl.textContent=money(latestNet);if(impEl)impEl.textContent=`${(Number(q.priceImpactBps||0)/100).toFixed(2)}%`;}catch{applyLocalFallback(sh);}},120);};refreshSellQuote(maxSh);$$('[data-sell-pct]').forEach(btn=>btn.addEventListener('click',()=>{const r=Number(btn.dataset.sellPct||1);const sh=Math.max(1,Math.min(maxSh,Math.round(maxSh*r)));if(inp)inp.value=sh;refreshSellQuote(sh);}));if(inp){inp.addEventListener('input',()=>{const sh=Math.max(1,Math.min(maxSh,Math.floor(Number(inp.value)||1)));refreshSellQuote(sh);});}f?.addEventListener('submit',e=>{e.preventDefault();const sh=Math.max(1,Math.min(maxSh,Math.floor(Number(inp?.value)||1)));openConfirmPinCard({title:'Confirm Share Sale',subtitle:`Selling ${sh} ${outcomeName} share${sh===1?'':'s'}`,summaryLabel:'Est. net cash-out',summaryValue:money(latestNet||getLivePrice()*sh),onConfirm:async(pin)=>{if(typeof window.__cxSellShares==='function'){await window.__cxSellShares({marketId,outcomeName,outcomeId:resolvedOutcomeId,shares:sh,walletPin:pin});}}});});}
function bindMobileOnboardEvents(){
  const finish=target=>{try{sessionStorage.setItem(MOBILE_ONBOARD_KEY,'1');}catch{}state.mobileOnboardStep=0;go(target||'register');};
  $('[data-mob-ob-skip]')?.addEventListener('click',()=>finish('register'));
  $('[data-mob-ob-next]')?.addEventListener('click',()=>{state.mobileOnboardStep=Math.min(4,Number(state.mobileOnboardStep||0)+1);render();});
  $('[data-mob-ob-prev]')?.addEventListener('click',()=>{state.mobileOnboardStep=Math.max(0,Number(state.mobileOnboardStep||0)-1);render();});
  $$('[data-mob-ob-dot]').forEach(d=>d.addEventListener('click',()=>{state.mobileOnboardStep=Number(d.dataset.mobObDot||0);render();}));
  $$('[data-mob-ob-done]').forEach(b=>b.addEventListener('click',()=>finish(b.dataset.mobObDone)));
  const stage=$('#cxMobOnboard');
  if(stage){
    let sx=0;
    stage.addEventListener('touchstart',e=>{sx=e.touches?.[0]?.clientX||0;},{passive:true});
    stage.addEventListener('touchend',e=>{const dx=(e.changedTouches?.[0]?.clientX||0)-sx;if(Math.abs(dx)<45)return;const cur=Number(state.mobileOnboardStep||0);if(dx<0&&cur<4){state.mobileOnboardStep=cur+1;render();}else if(dx>0&&cur>0){state.mobileOnboardStep=cur-1;render();}},{passive:true});
  }
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.__cxInstallPrompt=e;});
function bindSlipDragDismiss(){
  const slip=$('#slipPanel');
  if(!slip||slip.dataset.dragBound)return;
  slip.dataset.dragBound='1';
  let startY=0,dy=0,dragging=false;
  const canDrag=target=>Boolean(target.closest('.cx-slip-handle,.slip-head'))||slip.scrollTop<=0;
  slip.addEventListener('touchstart',e=>{
    if(!state.slipOpen||!canDrag(e.target))return;
    startY=e.touches?.[0]?.clientY||0;dy=0;dragging=true;
    slip.style.transition='none';
    e.stopPropagation();
  },{passive:true});
  slip.addEventListener('touchmove',e=>{
    if(!dragging)return;
    const curY=e.touches?.[0]?.clientY||0;
    dy=curY-startY;
    if(dy>0){
      if(e.cancelable)e.preventDefault();
      e.stopPropagation();
      slip.style.transform=`translateY(${dy}px)`;
    }
  },{passive:false});
  const endDrag=()=>{
    if(!dragging)return;
    dragging=false;
    slip.style.transition='transform 0.22s cubic-bezier(.22,.9,.32,1)';
    if(dy>85){
      slip.style.transform='translateY(110%)';
      setTimeout(()=>{state.slipOpen=false;render();},200);
    }else{
      slip.style.transform='';
    }
    dy=0;
  };
  slip.addEventListener('touchend',endDrag,{passive:true});
  slip.addEventListener('touchcancel',endDrag,{passive:true});
}
function bindPageEvents(){bindSlipDragDismiss();const app=$('#app');$$('[data-pwa-dismiss]',app).forEach(el=>el.addEventListener('click',()=>{try{localStorage.setItem('cx_pwa_dismissed_v1','1');}catch{}$('#cxPwaBanner')?.remove();}));$$('[data-pwa-install]',app).forEach(el=>el.addEventListener('click',async()=>{if(window.__cxInstallPrompt){window.__cxInstallPrompt.prompt();try{await window.__cxInstallPrompt.userChoice;}catch{}window.__cxInstallPrompt=null;$('#cxPwaBanner')?.remove();}else{modal(`<div class="eyebrow">INSTALL CAMPUSX</div><h2>Add to Home Screen</h2><p>On iPhone Safari, tap the <strong>Share</strong> icon at the bottom and select <strong>Add to Home Screen</strong>. On Android Chrome, tap <strong>⋮ Menu → Install app</strong>.</p><button class="btn" data-action="close-modal">Got it</button>`);}}));$$('[data-share-win-card]',app).forEach(el=>el.addEventListener('click',()=>{const p=positions.find(x=>x.id===el.dataset.shareWinCard);if(p)downloadWinCardPng(p);}));$$('[data-share-pos-card]',app).forEach(el=>el.addEventListener('click',()=>{const p=positions.find(x=>x.id===el.dataset.sharePosCard);if(p)downloadPositionCardPng(p);}));$$('[data-slip-ngn]',app).forEach(el=>el.addEventListener('click',()=>{const p=state.slip.find(x=>x.marketId===el.dataset.marketId);if(!p)return;const price=Math.max(1,currentPickPrice(p));p.shares=Math.max(1,Math.floor(Number(el.dataset.slipNgn)/price));render();}));$$('[data-sell-position]',app).forEach(el=>el.addEventListener('click',()=>sellPositionModal(el.dataset.sellPosition,el.dataset.marketId,el.dataset.outcome,el.dataset.maxShares,el.dataset.outcomeId)));$$('[data-delete-position]',app).forEach(el=>el.addEventListener('click',()=>{positions=positions.filter(x=>x.id!==el.dataset.deletePosition);persist();render();toast('Settled position removed.');}));$$('[data-theme-choice]',app).forEach(el=>el.addEventListener('click',()=>setThemePreference(el.dataset.themeChoice))); $$('[data-page]',app).forEach(el=>el.addEventListener('click',e=>{e.preventDefault();go(el.dataset.page);}));$$('.terminal-summary-card.is-clickable',app).forEach(el=>el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go(el.dataset.page);}}));$$('[data-filter]',app).forEach(el=>el.addEventListener('click',()=>{state.filter=el.dataset.filter;render();}));$$('[data-filter-category]',app).forEach(el=>el.addEventListener('click',()=>{state.filter=el.dataset.filterCategory;state.page='markets';state.mobileNav=false;render();}));$$('[data-college]',app).forEach(el=>el.addEventListener('click',()=>{state.search=el.dataset.college;state.page='markets';render();}));$$('[data-market]',app).forEach(el=>el.addEventListener('click',e=>{if(e.target.closest('[data-watch-toggle]'))return;marketDetailModal(el.dataset.market);}));$$('[data-action]',app).forEach(el=>el.addEventListener('click',e=>{if(el.dataset.action==='deposit'||el.dataset.action==='withdraw')e.stopPropagation();handleAction(el.dataset.action);}));$$('[data-manage-market]',app).forEach(el=>el.addEventListener('click',()=>manageMarket(el.dataset.manageMarket)));$$('[data-toggle-user]',app).forEach(el=>el.addEventListener('click',()=>toggleUser(el.dataset.toggleUser)));$$('[data-view-user]',app).forEach(el=>el.addEventListener('click',()=>openAdminUser(el.dataset.viewUser)));$$('[data-user-status]',app).forEach(el=>el.addEventListener('click',()=>setUserStatus(el.dataset.userId,el.dataset.userStatus)));$$('[data-admin-role]',app).forEach(el=>el.addEventListener('click',()=>toggleAdminRole(el.dataset.adminRole)));$$('[data-approve-deposit]',app).forEach(el=>el.addEventListener('click',()=>reviewDeposit(el.dataset.approveDeposit)));$$('[data-review-withdrawal]',app).forEach(el=>el.addEventListener('click',()=>reviewWithdrawal(el.dataset.reviewWithdrawal)));$$('[data-remove-pick]',app).forEach(el=>el.addEventListener('click',()=>{state.slip=state.slip.filter(p=>p.marketId!==el.dataset.removePick);render();}));$$('[data-slip-preset]',app).forEach(el=>el.addEventListener('click',()=>{const p=state.slip.find(x=>x.marketId===el.dataset.slipPreset);if(p){p.shares=Math.max(1,Number(el.dataset.shares)||1);render();}}));$$('[data-slip-max]',app).forEach(el=>el.addEventListener('click',()=>{const p=state.slip.find(x=>x.marketId===el.dataset.slipMax);if(p){const price=Math.max(1,currentPickPrice(p)),bal=Number(wallet[currentUser?.id]?.balance||0);p.shares=Math.max(1,Math.floor(bal/price));render();}}));$$('[data-slip-step]',app).forEach(el=>el.addEventListener('click',()=>{const p=state.slip.find(x=>x.marketId===el.dataset.marketId);if(p){p.shares=Math.max(1,(Number(p.shares)||1)+Number(el.dataset.slipStep));render();}}));$$('[data-slip-shares]',app).forEach(el=>{el.addEventListener('input',()=>{const p=state.slip.find(x=>x.marketId===el.dataset.slipShares);if(p&&el.value!==''){p.shares=Math.max(1,Math.floor(Number(el.value)||1));refreshSlipLive();}});el.addEventListener('change',()=>{const p=state.slip.find(x=>x.marketId===el.dataset.slipShares);if(p){p.shares=Math.max(1,Math.floor(Number(el.value)||1));render();}});});$('#adminMarketSearch')?.addEventListener('input',e=>{const q=e.target.value.toLowerCase();$$('#adminMarketRows tr').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(q));});$('#adminUserSearch')?.addEventListener('input',e=>{const q=e.target.value.toLowerCase();$$('.cx-admin-users tbody tr').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(q));});
const wireAdminFilter=(searchSel,dateSel,listSel)=>{const apply=()=>{const q=String($(searchSel)?.value||'').trim().toLowerCase();const d=String($(dateSel)?.value||'').trim();$$(`${listSel} [data-admin-filter-item]`).forEach(el=>{const okQ=!q||(el.dataset.search||'').includes(q);const okD=!d||(el.dataset.date||'')===d;el.hidden=!(okQ&&okD);});};$(searchSel)?.addEventListener('input',apply);$(dateSel)?.addEventListener('change',apply);};
wireAdminFilter('#adminPendingDepSearch','#adminPendingDepDate','#adminPendingDepList');
wireAdminFilter('#adminPendingWdSearch','#adminPendingWdDate','#adminPendingWdList');
wireAdminFilter('#adminTxSearch','#adminTxDate','#adminTxRows');
$$('[data-export-admin-list]',app).forEach(btn=>btn.addEventListener('click',()=>{if(!isAdmin())return;const kind=btn.dataset.exportAdminList;const isPend=t=>['pending','pending admin approval','pending account verification'].includes(String(t.status||'').toLowerCase());const rows=kind==='pending-deposits'?transactions.filter(t=>t.type==='Deposit'&&isPend(t)):kind==='pending-withdrawals'?transactions.filter(t=>t.type==='Withdrawal'&&isPend(t)):transactions;const cols=['reference','userName','userEmail','type','method','amount','fee','status','createdAt'];const csv=[cols.join(','),...rows.map(t=>cols.map(k=>`"${String(t[k]??'').replace(/"/g,'""')}"`).join(','))].join('\n');const a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);a.download=`campusx-${kind}.csv`;a.click();toast('CSV exported.');}));$('#marketSort')?.addEventListener('change',e=>{state.marketSort=e.target.value;render();});$('#marketSearch')?.addEventListener('input',e=>{state.search=e.target.value;const q=state.search.trim().toLowerCase();$$('.market-card',app).forEach(card=>{const m=markets.find(x=>x.id===card.dataset.market);const matches=m&&(`${m.title} ${m.description} ${m.category} ${m.college}`).toLowerCase().includes(q);card.hidden=!matches;});});$('#authForm')?.addEventListener('submit',authSubmit);$$('[data-auth-mode]',app).forEach(el=>el.addEventListener('click',e=>{e.preventDefault();go(el.dataset.authMode==='register'?'register':'login');}));$$('[data-toggle-password]',app).forEach(el=>el.addEventListener('click',()=>{const input=$(`[name="${el.dataset.togglePassword}"]`);if(input){input.type=input.type==='password'?'text':'password';el.setAttribute('aria-label',input.type==='password'?'Show password':'Hide password');}}));$('[data-password-input]',app)?.addEventListener('input',e=>{const v=e.target.value;const score=[v.length>=8,/[A-Z]/.test(v),/[0-9]/.test(v),/[^A-Za-z0-9]/.test(v)].filter(Boolean).length;const meter=$('#passwordStrength');if(meter){meter.dataset.score=score;meter.querySelectorAll('i').forEach((bar,i)=>bar.classList.toggle('filled',i<score));meter.querySelector('small').textContent=score>=4?'Strong password':score>=2?'Good start — make it stronger':'Use at least 8 characters with a number and symbol.';}});$('#profileForm')?.addEventListener('submit',profileSubmit);$('#changePasswordForm')?.addEventListener('submit',changePasswordSubmit);$$('[data-pref]',app).forEach(el=>el.addEventListener('change',()=>{userPrefs()[el.dataset.pref]=el.checked;saveUserPrefs();toast('Preference saved.');}));$('#suggestForm')?.addEventListener('submit',suggestSubmit);$('.mobile-overlay')?.addEventListener('click',()=>{state.mobileNav=false;render();});$('#txSearch')?.addEventListener('input',e=>{state.txSearch=e.target.value;const p=e.target.selectionStart;render();$('#txSearch')?.focus();$('#txSearch')?.setSelectionRange(p,p);});$('#txFilter')?.addEventListener('change',e=>{state.txFilter=e.target.value;render();});$('#walletPinForm')?.addEventListener('submit',()=>{});$('#creatorNotificationForm')?.addEventListener('submit',e=>{e.preventDefault();if(!e.currentTarget.reportValidity())return;publishCreatorNotification(e.currentTarget);});$('#communityPostForm')?.addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,d=Object.fromEntries(new FormData(form));const body=String(d.body||'').trim();if(!body)return;const files=[...(form.elements.postImages?.files||[])];if(files.length&&!isAdmin()){toast('Only administrators can attach event pictures.');return;}if(files.length>3){toast('Choose no more than 3 event pictures.');return;}let images=[];try{for(const file of files)images.push(await prepareCommunityImage(file));}catch(err){toast(err.message||'Could not prepare the selected pictures.');return;}const linked=markets.find(m=>m.id===d.marketId);const post={id:'post-'+Date.now(),userId:currentUser.id,name:currentUser.name,username:currentUser.username,college:d.college,marketId:d.marketId||'',marketTitle:linked?.title||'',eventTitle:linked?.title||'',body,images,createdAt:today(),hidden:false};communityPosts.unshift(post);communityPosts=communityPosts.slice(0,100);if(!write(COMMUNITY_KEY,communityPosts)){communityPosts.shift();toast('Browser storage is full. Remove older posts or use smaller images.');return;}logActivity('Community post published',body.slice(0,100));render();toast('Your post has been published.');});$('#supportCaseForm')?.addEventListener('submit',e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const item={id:'DSP-'+Date.now().toString(36).toUpperCase(),userId:currentUser.id,userName:currentUser.name,type:d.type,reference:d.reference,detail:String(d.detail||'').trim(),status:'Open',createdAt:today()};disputes.unshift(item);write(DISPUTES_KEY,disputes);logActivity('Support case submitted',`${item.id} · ${item.type}`);render();toast('Your support case has been saved. Opening your email app to send the details.');openCampusXEmail(`CampusX support dispute · ${item.id}`,[`Case ID: ${item.id}`,`Name: ${currentUser.name}`,`Username: @${currentUser.username}`,`Account email: ${currentUser.email||'Not supplied'}`,`Issue type: ${item.type}`,`Reference: ${item.reference||'Not supplied'}`,`Message: ${item.detail}`]);});$$('[data-set-alert]',app).forEach(el=>el.addEventListener('click',()=>setPriceAlertModal(el.dataset.setAlert)));$$('[data-report-market]',app).forEach(el=>el.addEventListener('click',()=>reportMarketModal(el.dataset.reportMarket)));$$('[data-remove-alert]',app).forEach(el=>el.addEventListener('click',()=>{priceAlerts=priceAlerts.filter(a=>a.id!==el.dataset.removeAlert||a.userId!==currentUser.id);write(PRICE_ALERTS_KEY,priceAlerts);render();toast('Price alert removed.');}));$$('[data-post-image]',app).forEach(el=>el.addEventListener('click',()=>communityPostImageModal(el.dataset.postImage)));$$('[data-hide-post]',app).forEach(el=>el.addEventListener('click',()=>{if(!isAdmin())return;const post=communityPosts.find(p=>p.id===el.dataset.hidePost);if(post){post.hidden=true;write(COMMUNITY_KEY,communityPosts);logActivity('Community post moderated',post.id);render();toast('Post hidden from the community feed.');}}));$$('[data-review-dispute]',app).forEach(el=>el.addEventListener('click',()=>reviewDispute(el.dataset.reviewDispute)));$$('[data-delete-campus-event]',app).forEach(el=>el.addEventListener('click',()=>{if(!isAdmin())return;campusEvents=campusEvents.filter(x=>x.id!==el.dataset.deleteCampusEvent);write(CAMPUS_EVENTS_KEY,campusEvents);logActivity('Campus event removed',el.dataset.deleteCampusEvent);render();toast('Campus event removed.');}));$('#electionSettingsForm')?.addEventListener('submit',e=>{e.preventDefault();if(!isAdmin())return;const value=new FormData(e.currentTarget).get('electionAt');const date=new Date(value);if(!value||Number.isNaN(date.getTime())||date.getTime()<=Date.now()){toast('Choose a future election date and time.');return;}electionConfig={...electionConfig,electionAt:date.toISOString(),updatedAt:today(),updatedBy:currentUser.email};write(ELECTION_CONFIG_KEY,electionConfig);logActivity('Election countdown updated',date.toLocaleString('en-NG'));toast('Election countdown updated.');render();});}
function go(page){if(page==='admin'&&!isAdmin()){toast('This area is restricted to approved operators.');return;}state.page=page;state.mobileNav=false;state.search='';if(page==='landing'){render();window.scrollTo(0,0);return;}render();if(page==='markets'){window.requestAnimationFrame(()=>{const target=document.getElementById('marketCards');if(target)target.scrollIntoView({behavior:'smooth',block:'start'});});}else{window.scrollTo(0,0);}}
function openReferralModal(){
 if(!currentUser)return;
 const refPts=Number(wallet[currentUser.id]?.referralPoints||0);
 const myCode=currentUser.username||currentUser.id;
 const refLink=`${window.location.origin}${window.location.pathname}?ref=${encodeURIComponent(myCode)}`;
 modal(`<div class="eyebrow">INVITE &amp; EARN</div><h2>Refer friends, earn ₦200 points</h2><p>Share your unique code or link. When a friend signs up with your code, <b>both of you instantly get ₦200</b> in trading points.</p><div class="cx-success-details" style="margin:12px 0"><div class="cx-success-row"><span>Your referral code</span><strong>@${esc(currentUser.username||'member')}</strong></div><div class="cx-success-row"><span>Your unique User ID</span><strong style="font-size:11px">${esc(currentUser.id)}</strong></div><div class="cx-success-row"><span>Referral points balance</span><strong style="color:var(--cx-accent-text,#34d399)">${money(refPts)}</strong></div></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px"><button type="button" class="btn" id="cxCopyRefLinkBtn">${icon('share',14)} Copy Referral Link</button><button type="button" class="btn secondary" id="cxCopyRefIdBtn">Copy User ID</button><button type="button" class="btn secondary" id="cxToggleRefQrBtn">QR Code</button></div><div id="cxRefQrBox" hidden style="text-align:center;margin:0 0 14px;padding:12px;border-radius:14px;border:1px solid var(--cx-border);background:#ffffff"><img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(refLink)}" alt="CampusX Referral QR Code" width="180" height="180" style="border-radius:8px"><small style="display:block;color:#0f172a;font-weight:700;margin-top:6px">Scan to join with @${esc(currentUser.username||'member')}</small></div><p style="font-size:12px;color:var(--cx-muted);margin:0 0 12px">Points are for trading only and cannot be withdrawn directly. If you win, the ₦200 bonus is deducted from winnings before withdrawal; if you lose, it returns to the platform.</p><div id="cxReferralClaimWrap"></div><div id="cxReferralListWrap" style="margin-top:12px"><small style="color:var(--cx-muted)">Loading your referrals…</small></div>`);
 $('#cxCopyRefLinkBtn')?.addEventListener('click',()=>{navigator.clipboard?.writeText(refLink).then(()=>toast('Referral link copied!')).catch(()=>toast(refLink));});
 $('#cxCopyRefIdBtn')?.addEventListener('click',()=>{navigator.clipboard?.writeText(currentUser.id).then(()=>toast('User ID copied!')).catch(()=>toast(currentUser.id));});
 $('#cxToggleRefQrBtn')?.addEventListener('click',()=>{const b=$('#cxRefQrBox');if(b)b.hidden=!b.hidden;});
 if(typeof window.__cxFetchReferrals==='function'){
  window.__cxFetchReferrals().then(res=>{
   const ptsEl=document.querySelector('#modalHost .cx-success-row:last-child strong');
   if(ptsEl&&res?.referralPointsKobo!=null)ptsEl.textContent=money(Number(res.referralPointsKobo)/100);
   const claimWrap=$('#cxReferralClaimWrap');
   if(claimWrap&&!res?.hasClaimedReferral){
    claimWrap.innerHTML=`<form id="cxClaimRefForm" style="display:flex;gap:8px;margin-top:8px"><input name="code" placeholder="Have a friend's code or User ID?" required style="flex:1;min-height:40px;padding:8px 12px;border-radius:10px;border:1px solid var(--cx-border);background:var(--cx-surface-2);color:var(--cx-text)"><button class="btn secondary" type="submit">Apply</button></form>`;
    $('#cxClaimRefForm')?.addEventListener('submit',async ev=>{
     ev.preventDefault();
     const code=new FormData(ev.currentTarget).get('code');
     try{if(typeof window.__cxClaimReferral==='function'){await window.__cxClaimReferral(String(code||''));toast('Referral applied! ₦200 trading points added to both wallets.');openReferralModal();}}catch(err){toast(err?.message||'Could not apply referral code.');}
    });
   }
   const listWrap=$('#cxReferralListWrap');
   if(listWrap){
    const list=Array.isArray(res?.referrals)?res.referrals:[];
    const cnt=list.length;
    const tiers=[[5,250],[10,600],[25,2000]];
    const milestoneHtml=`<div style="margin:10px 0 12px;padding:10px 12px;border-radius:12px;border:1px solid var(--cx-border);background:var(--cx-surface-2)"><div class="eyebrow" style="margin-bottom:6px">REFERRAL MILESTONE TIERS (${cnt} INVITED)</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${tiers.map(([t,b])=>`<div style="padding:6px;border-radius:8px;text-align:center;font-size:11px;border:1px solid ${cnt>=t?'#10b981':'var(--cx-border)'};background:${cnt>=t?'rgba(16,185,129,.14)':'transparent'}"><b>${t} Friends</b><small style="display:block;color:${cnt>=t?'#10b981':'var(--cx-muted)'}">${cnt>=t?'✓ ':''}+₦${b}</small></div>`).join('')}</div></div>`;
    listWrap.innerHTML=milestoneHtml+(list.length?`<div class="eyebrow" style="margin-bottom:6px">REFERRED FRIENDS (${list.length})</div>${list.map(r=>`<div class="cx-success-row" style="padding:8px 0;border-bottom:1px solid var(--cx-border)"><span><b>@${esc(r.username||r.full_name||'Member')}</b></span><strong>+${money(Number(r.reward_kobo||20000)/100)} Points</strong></div>`).join('')}`:'<small style="color:var(--cx-muted)">No referrals yet. Share your link so both of you earn ₦200!</small>');
   }
  }).catch(()=>{});
 }
}
function handleAction(action){if(handleTourAction(action))return;if(action==='refer-earn'){openReferralModal();return;}if(action==='theme'){setThemePreference(state.theme==='dark'?'light':'dark');}else if(action==='menu'){state.mobileNav=true;render();}else if(action==='close-menu'){state.mobileNav=false;render();}else if(action==='logout'){currentUser=null;write(STORE.session,null);state.slip=[];state.page='landing';render();}else if(action==='deposit'){depositModal();}else if(action==='withdraw'){withdrawModal();}else if(action==='creator-withdraw'){creatorWithdrawModal();}else if(action==='refresh-creator-wallet'){if(typeof window.__cxSyncCreatorWallet==='function')window.__cxSyncCreatorWallet(true).then(()=>toast('Creator wallet refreshed.'));}else if(action==='payment-settings'){paymentSettingsModal();}else if(action==='toggle-wallet-balance'){state.walletHidden=!state.walletHidden;render();}else if(action==='toggle-wallet-id'){state.walletIdHidden=!state.walletIdHidden;render();}else if(action==='wallet-pin'){walletPinModal();}else if(action==='forgot-wallet-pin'){forgotWalletPinModal();}else if(action==='export-account-data'){exportAccountData();}else if(action==='export-transactions'){exportTransactions();}else if(action==='export-admin-report'){exportAdminReport();}else if(action==='print-receipt'){printReceipt($('#modalHost [data-tx]')?.dataset.tx);}else if(action==='toggle-slip'){state.slipOpen=!state.slipOpen;render();}else if(action==='clear-slip'){state.slip=[];render();}else if(action==='place-slip'){placeSlip();}else if(action==='new-market'){newMarketModal();}else if(action==='new-campus-event'){newCampusEventModal();}else if(action==='admin-audit'){if(!isAdmin())return;modal(`<div class="eyebrow">CREATOR AUDIT TRAIL</div><h2>Recent activity</h2>${activityLog.slice(0,30).map(a=>`<div class="position-card"><div class="position-main"><strong>${esc(a.type)}</strong><small>${esc(a.detail)}</small></div><div class="position-side"><small>${new Date(a.date).toLocaleString('en-NG')}</small></div></div>`).join('')||'<p>No activity recorded.</p>'}`);}else if(action==='admin-categories'){if(!isAdmin())return;modal(`<div class="eyebrow">CATEGORY DIRECTORY</div><h2>Market categories</h2>${[...new Set(markets.map(m=>m.category))].map(c=>`<div class="position-card"><div class="position-main"><strong>${esc(c)}</strong><small>Market category</small></div><div class="position-side"><strong>${markets.filter(m=>m.category===c).length}</strong><small>Markets</small></div></div>`).join('')}`);}else if(action==='notifications'){notificationsModal();}else if(action==='mark-notifications-read'){notifications.forEach(n=>{if(!n.userIds||n.userIds.includes(currentUser.id)){n.readBy=n.readBy||[];if(!n.readBy.includes(currentUser.id))n.readBy.push(currentUser.id);}});write(STORE.notifications,notifications);render();toast('All CampusX updates marked as read.');}else if(action==='compose-notification'){creatorNotificationModal();}else if(action==='search'){modal(`<div class="eyebrow">SEARCH CAMPUSX</div><h2>Find a market</h2><div class="field"><label>Search</label><input id="globalSearch" placeholder="Market, college or category"></div><button class="btn" style="margin-top:14px" data-action="run-search">Search ${icon('arrow',14)}</button>`);}else if(action==='run-search'){const q=$('#globalSearch')?.value||'';closeModal();state.search=q;state.filter='All';state.page='markets';render();}else if(action==='clear-filter'){state.filter='All';state.search='';render();}else if(action==='continue-welcome'){continueFromWelcome();}else if(action==='landing-menu'){$('#landingMobile')?.classList.toggle('open');}else if(action==='landing-close'){$('#landingMobile')?.classList.remove('open');}else if(action==='auth-terms'){modal(`<div class="eyebrow">CAMPUSX PARTICIPATION</div><h2>Terms of participation</h2><p>CampusX market listings describe campus events and possible outcomes. Read each market question, closing time and resolution rules before taking part. Prices can change and do not guarantee an outcome.</p><p>Only use the service if you meet applicable age and eligibility requirements. Do not share your password or wallet PIN. Wallet deposits and withdrawals are protected by your 4-digit Wallet PIN and payment-provider verification.</p><button class="btn" data-action="close-modal">Close</button>`);}else if(action==='auth-privacy'){modal(`<div class="eyebrow">YOUR INFORMATION</div><h2>Privacy notice</h2><p>CampusX stores your account profile, wallet ledger, and market activity securely on our servers with session authentication and encrypted PIN protection.</p><p>Never share your account password or 4-digit Wallet PIN with anyone, including support.</p><a class="btn secondary" href="mailto:campusxofficial@gmail.com?subject=CampusX%20privacy%20question">Contact CampusX</a><button class="btn" data-action="close-modal">Close</button>`);}else if(action==='forgot-password'){modal(`<div class="eyebrow">PASSWORD HELP</div><h2>Reset your password</h2><p>For help recovering access to your account, contact the CampusX support team.</p><a class="btn" href="mailto:campusxofficial@gmail.com?subject=CampusX%20account%20recovery">Email account support</a><button class="btn secondary" data-action="close-modal">Close</button>`);}else if(action==='google-auth'){modal(`<div class="eyebrow">GOOGLE SIGN-IN</div><h2>Connect Google authentication</h2><p>Google sign-in will be available soon. You can sign in with your registered email or username and password.</p><button class="btn" data-action="close-modal">Understood</button>`);}else if(action==='close-modal'){closeModal();}}
function authSubmit(e){e.preventDefault();const form=e.currentTarget;if(!form.reportValidity())return;const data=Object.fromEntries(new FormData(form));const mode=form.dataset.mode;if(mode==='register'&&data.password!==data.confirmPassword){toast('Your passwords do not match.');form.querySelector('[name=confirmPassword]')?.focus();return;}if(mode==='register'&&(!data.terms)){toast('Please accept the Terms and Privacy Policy to continue.');return;}const passHash=hashPassword(data.password);if(mode==='register'){const username=data.username.trim().replace(/^@/,'');if(users.some(u=>u.username.toLowerCase()===username.toLowerCase()||(data.email&&u.email.toLowerCase()===data.email.toLowerCase()))){toast('That username or email is already registered.');return;}const adminRole=adminRoleFor(data.email);const user={id:'u-'+Date.now(),name:data.name.trim(),username,email:(data.email||'').trim(),phone:(data.phone||'').trim(),department:(data.department||'').trim(),passHash,adminRole,creatorAccess:!!adminRole,adminAccess:!!adminRole,active:true,createdAt:today()};users.push(user);currentUser={...user};delete currentUser.passHash;wallet[user.id]={balance:0};write(STORE.wallet,wallet);logActivity('Account created',`${user.username} created a CampusX account.`);}else{const identity=(data.identity||'').trim().toLowerCase();const user=users.find(u=>u.username.toLowerCase()===identity||(u.email||'').toLowerCase()===identity);if(!user||user.passHash!==passHash){toast('The login details are not recognised.');return;}if(user.accountStatus==='permanently_disabled'){toast('This account has been permanently disabled. Contact CampusX support.');return;}if(user.accountStatus==='suspended'){toast('This account is suspended. Contact CampusX support.');return;}if(user.active===false||user.accountStatus==='deactivated'){toast('This account is deactivated. Contact CampusX support.');return;}user.creatorAccess=normalizeEmail(user.email)===CREATOR_EMAIL;user.adminAccess=user.creatorAccess||user.adminAccess===true||user.adminRole==='Admin';user.adminRole=user.creatorAccess?'Super Admin':(user.adminAccess?'Admin':'');user.lastLoginAt=new Date().toISOString();currentUser={...user};delete currentUser.passHash;logActivity('Signed in',`${user.username} signed in.`);}write(STORE.session,currentUser);persist();state.page='welcome';render();clearTimeout(state.welcomeTimer);state.welcomeTimer=setTimeout(continueFromWelcome,1350);}
function continueFromWelcome(){clearTimeout(state.welcomeTimer);state.welcomeTimer=null;if(state.welcomeAnimRaf){cancelAnimationFrame(state.welcomeAnimRaf);state.welcomeAnimRaf=null;}const screen=$('.welcome-screen');if(screen&&!screen.classList.contains('is-leaving')){screen.classList.add('is-leaving');setTimeout(()=>{state.page='overview';render();window.scrollTo(0,0);},180);return;}state.page='overview';render();window.scrollTo(0,0);}
function startWelcomeLoader(){if(state.welcomeAnimRaf){cancelAnimationFrame(state.welcomeAnimRaf);state.welcomeAnimRaf=null;}const pctEl=$('#welcomePct'),statusEl=$('#welcomeStatusText'),steps=[...document.querySelectorAll('.welcome-step')];if(!pctEl)return;const duration=1200,start=performance.now();const labels=['Verifying session security…','Syncing live campus markets…','Preparing wallet & portfolio…','Workspace ready'];const step=(now)=>{if(state.page!=='welcome'){state.welcomeAnimRaf=null;return;}const t=Math.min(1,(now-start)/duration);const eased=1-Math.pow(1-t,3);const pct=Math.min(100,Math.round(eased*100));pctEl.textContent=`${pct}%`;const barEl=$('#welcomeBarFill');if(barEl)barEl.style.width=`${pct}%`;if(statusEl){statusEl.textContent=pct<35?labels[0]:pct<72?labels[1]:pct<98?labels[2]:labels[3];}steps.forEach((el,idx)=>{const threshold=idx===0?18:idx===1?56:92;el.classList.toggle('is-done',pct>=threshold);el.classList.toggle('is-active',pct<threshold&&pct>=(idx===0?0:idx===1?18:56));});if(t<1){state.welcomeAnimRaf=requestAnimationFrame(step);}else{state.welcomeAnimRaf=null;}};state.welcomeAnimRaf=requestAnimationFrame(step);}
function welcomePage(){const firstName=esc((currentUser?.name||currentUser?.username||'').trim().split(/\s+/)[0]||'');return `<main class="welcome-screen cx-fintech-splash"><div class="cx-ft-bg" aria-hidden="true"><i class="cx-ft-glow g1"></i><i class="cx-ft-glow g2"></i><i class="cx-ft-grid"></i></div><div class="cx-splash-card cx-ft-card"><div class="cx-ft-badge-row"><span class="cx-ft-pill"><i class="terminal-live-dot"></i> CAMPUSX EXCHANGE</span><span class="cx-ft-sec">${icon('shield',12)} Encrypted</span></div><div class="cx-ft-emblem"><span class="cx-ft-ripple r1" aria-hidden="true"></span><span class="cx-ft-ripple r2" aria-hidden="true"></span><div class="cx-ft-squircle"><span class="cx-ft-beam" aria-hidden="true"></span><div class="cx-ft-inner"><img src="assets/campusx.svg" alt="CampusX"><span class="cx-ft-sheen" aria-hidden="true"></span></div></div></div><div class="cx-ft-brand">CampusX</div><h1>${firstName?`Welcome back, ${firstName}`:'Preparing your workspace'}</h1><div class="cx-ft-status-row"><div class="cx-ft-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p id="welcomeStatusText">Authenticating session…</p></div><div class="cx-ft-prog-wrap"><div class="cx-ft-prog-bar"><span id="welcomeBarFill"></span></div><b id="welcomePct">0%</b></div><div class="cx-ft-chips"><div class="welcome-step"><i>✓</i><span>Session</span></div><div class="welcome-step"><i>✓</i><span>Markets</span></div><div class="welcome-step"><i>✓</i><span>Wallet</span></div></div><button class="btn cx-ft-enter-btn" data-action="continue-welcome">Enter dashboard ${icon('arrow',15)}</button></div></main>`;}
function hashPassword(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16);}
function profileSubmit(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const user=users.find(u=>u.id===currentUser.id);if(!user)return;user.name=d.name.trim();user.phone=(d.phone||'').trim();user.college=(d.college||'').trim();user.campus=user.college;user.department=(d.department||'').trim();currentUser={...user};delete currentUser.passHash;write(STORE.session,currentUser);persist();logActivity('Profile updated','Updated personal and campus profile details.');render();toast('Profile & college details saved.');}
function changePasswordSubmit(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const user=users.find(u=>u.id===currentUser.id);if(!user)return;if(user.passHash!==hashPassword(d.currentPassword)){toast('Your current password is incorrect.');return;}if(d.newPassword.length<8){toast('Use at least 8 characters for your new password.');return;}if(d.newPassword!==d.confirmPassword){toast('The new passwords do not match.');return;}if(d.newPassword===d.currentPassword){toast('Choose a password different from your current one.');return;}user.passHash=hashPassword(d.newPassword);persist();logActivity('Sign-in password changed','Account password updated from profile settings.');e.currentTarget.reset();toast('Password updated successfully.');}
function exportAccountData(){const own=transactions.filter(t=>t.userId===currentUser.id),ownPositions=positions.filter(p=>p.userId===currentUser.id),ownActivity=activityLog.filter(a=>a.userId===currentUser.id);const payload={exportedAt:today(),profile:{...currentUser},preferences:userPrefs(),positions:ownPositions,transactions:own,activity:ownActivity};delete payload.profile.passHash;const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`campusx-account-${String(currentUser.username||'user').replace(/[^a-z0-9_-]/gi,'')}.json`;a.click();URL.revokeObjectURL(url);logActivity('Account data exported','Downloaded a copy of your account data.');toast('Your account data export is ready.');}
function openCampusXEmail(subject, lines){const body=Array.isArray(lines)?lines.join('\n'):String(lines||'');const url=`mailto:campusxofficial@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;window.location.href=url;}
function suggestSubmit(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const item={id:'s-'+Date.now(),...d,userId:currentUser.id,userName:currentUser.name,status:'Pending review',date:today()};suggestions.unshift(item);write(STORE.suggestions,suggestions);logActivity('Market suggestion submitted',d.title);toast('Your suggestion has been saved. Opening your email app to send it to CampusX.');openCampusXEmail('CampusX market suggestion',[`Suggestion ID: ${item.id}`,`Name: ${currentUser.name}`,`Username: @${currentUser.username}`,`Account email: ${currentUser.email||'Not supplied'}`,`Contact email: ${d.email}`,`Title: ${d.title}`,`Category: ${d.category}`,`College/group: ${d.college}`,`Department: ${d.department||'Not supplied'}`,`Resolution rules: ${d.rules}`,`Official source: ${d.source||'Not supplied'}`]);e.currentTarget.reset();}
function commitSlipPurchase(){if(!state.slip.length)return;const totals=slipTotals(),cost=totals.cost,potentialReturn=totals.payout;const multiplier=potentialReturn/cost;const selections=state.slip.map(p=>({...p,price:currentPickPrice(p),shares:Number(p.shares),cost:currentPickPrice(p)*Number(p.shares),potentialPayout:100*Number(p.shares)}));const position={id:'p-'+Date.now(),userId:currentUser.id,marketTitle:selections.map(p=>p.marketTitle).join(' + '),marketIds:selections.map(p=>p.marketId),selection:selections.map(p=>p.selection).join(' / '),selections,stake:cost,potentialReturn,multiplier,shares:selections.reduce((a,p)=>a+p.shares,0),status:'Open',date:today()};positions.unshift(position);selections.forEach(sel=>{const market=markets.find(m=>m.id===sel.marketId);if(market&&Array.isArray(market.outcomes)&&market.outcomes.length>=2){const idx=market.outcomes.findIndex(o=>o.name===sel.selection);if(idx>=0){const before=market.outcomes.map(o=>Number(o.price)||50);const nextVal=Math.min(99-(market.outcomes.length-1),before[idx]+5);const delta=nextVal-before[idx];if(delta>0){market.outcomes[idx].price=nextVal;let rem=delta;for(let k=0;k<market.outcomes.length;k++){if(k===idx)continue;const take=k===market.outcomes.length-1||(idx===market.outcomes.length-1&&k===market.outcomes.length-2)?rem:Math.floor(delta/(market.outcomes.length-1));const cut=Math.min(rem,Math.max(0,before[k]-1),take);market.outcomes[k].price=Math.max(1,before[k]-cut);rem-=cut;}while(rem>0){const j=market.outcomes.findIndex((o,k)=>k!==idx&&o.price>1);if(j===-1)break;market.outcomes[j].price--;rem--;}market.referencePrices=market.outcomes.map(o=>o.price);market.lastMove=idx===0?'up':'down';market.history=(market.history||[]).concat(market.outcomes[0].price).slice(-48);}}updateMarketDemandPrice(market,.42);}});wallet[currentUser.id].balance-=cost;transactions.unshift({id:makeTransactionId(),userId:currentUser.id,userName:currentUser.name,userEmail:currentUser.email,type:'Market share purchase',amount:cost,status:'Completed',method:'CampusX wallet',reference:position.id,date:new Date().toISOString(),createdAt:new Date().toISOString(),reviewHistory:[]});logActivity('Market shares purchased',`${position.selection} · ${money(cost)}`);state.slip=[];state.slipOpen=false;persist();render();toast('Your market share purchase has been recorded.');}
function openMoneySuccessCard({type='deposit',status='success',title='',subtitle='',amount=0,reference='',destination='',statusLabel='',balanceAfter=null,reason='',onRetry=null}){
 const isWd=type==='withdrawal';
 const norm=String(status||'').toLowerCase();
 const lblLow=String(statusLabel||'').toLowerCase();
 const stateKey=(norm==='failed'||norm==='error'||norm==='rejected'||lblLow.includes('fail')||lblLow.includes('reject'))?'failed':(norm==='pending'||lblLow.includes('pending')||lblLow.includes('review')||lblLow.includes('processing'))?'pending':'success';
 const checkSvg='<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
 const clockSvg='<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>';
 const failSvg='<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
 const glyph=stateKey==='failed'?failSvg:stateKey==='pending'?clockSvg:(isWd?icon('arrowUpRight',30):checkSvg);
 const eyebrow=stateKey==='failed'?(isWd?'CAMPUSX · WITHDRAWAL FAILED':'CAMPUSX · CHECKOUT FAILED'):stateKey==='pending'?(isWd?'CAMPUSX · WITHDRAWAL PENDING':'CAMPUSX · PAYMENT PENDING'):(isWd?'CAMPUSX · WITHDRAWAL CONFIRMED':'CAMPUSX · DEPOSIT CONFIRMED');
 const defaultTitle=stateKey==='failed'?(isWd?'Withdrawal Failed':'Transaction Failed'):stateKey==='pending'?(isWd?'Withdrawal Pending':'Transaction Pending'):(isWd?'Withdrawal Successful':'Deposit Successful');
 const defaultSub=stateKey==='failed'?'This transaction could not be completed. No funds were lost.':stateKey==='pending'?'Your transaction is awaiting confirmation and will update automatically.':'Your transaction has been confirmed and recorded.';
 const badgeText=stateKey==='failed'?'Failed':stateKey==='pending'?'Pending':'Successful';
 const rows=[
  reference?`<div class="cx-success-row"><span>Reference</span><strong>${esc(reference)}</strong></div>`:'',
  destination?`<div class="cx-success-row"><span>${isWd?'Destination':'Payment method'}</span><strong>${esc(destination)}</strong></div>`:'',
  statusLabel?`<div class="cx-success-row"><span>Status</span><strong>${esc(statusLabel)}</strong></div>`:'',
  reason?`<div class="cx-success-row"><span>Details</span><strong>${esc(reason)}</strong></div>`:'',
  balanceAfter!=null?`<div class="cx-success-row"><span>Wallet balance</span><strong>${money(balanceAfter)}</strong></div>`:'',
  `<div class="cx-success-row"><span>Time</span><strong>${new Date().toLocaleString('en-NG')}</strong></div>`
 ].filter(Boolean).join('');
 const amtPrefix=stateKey==='failed'?'':(isWd?'−':'+');
 const primaryBtn=stateKey==='pending'&&reference&&!isWd?`<button type="button" class="btn secondary" id="cxTxRetryBtn">Verify Status</button>`:stateKey==='failed'?`<button type="button" class="btn secondary" id="cxTxRetryBtn">${isWd?'Try Withdrawal Again':'Try Checkout Again'}</button>`:`<button type="button" class="btn secondary" data-action="close-modal" data-page="${isWd?'transactions':'wallet'}">${isWd?'View Activity':'View Wallet'}</button>`;
 modal(`<div class="cx-success-card is-${stateKey}"><div class="cx-success-emblem ${isWd?'is-withdrawal':''} is-${stateKey}">${glyph}</div><span class="cx-tx-status-pill is-${stateKey}">${badgeText}</span><div class="eyebrow">${eyebrow}</div><h2 style="margin:0">${esc(title||defaultTitle)}</h2><p style="margin:0">${esc(subtitle||defaultSub)}</p>${isWd&&stateKey==='pending'?'<div id="cxWdCountdownNote" style="font-size:12px;font-weight:700;color:#10b981;margin-top:4px">Confirming withdrawal request (5s)…</div>':''}${Number(amount)>0?`<div class="cx-success-amount">${amtPrefix}${money(amount)}</div>`:''}${rows?`<div class="cx-success-details">${rows}</div>`:''}<div class="cx-success-actions">${primaryBtn}<button type="button" class="btn" data-action="close-modal">Done</button></div></div>`,'money-flow-modal');
 if(isWd&&stateKey==='pending'){
  let sec=5;
  const cdEl=$('#cxWdCountdownNote');
  const timer=setInterval(()=>{
   if(!document.body.contains(cdEl)){clearInterval(timer);return;}
   sec--;
   if(sec>0){
    cdEl.textContent=`Confirming withdrawal request (${sec}s)…`;
    return;
   }
   clearInterval(timer);
   const card=cdEl.closest('.cx-success-card');
   if(!card)return;
   card.classList.remove('is-pending');
   card.classList.add('is-success');
   const emb=card.querySelector('.cx-success-emblem');
   if(emb){emb.classList.remove('is-pending');emb.classList.add('is-success');emb.innerHTML=checkSvg;}
   const pill=card.querySelector('.cx-tx-status-pill');
   if(pill){pill.classList.remove('is-pending');pill.classList.add('is-success');pill.textContent='Successful';}
   const eye=card.querySelector('.eyebrow');
   if(eye)eye.textContent='CAMPUSX · WITHDRAWAL CONFIRMED';
   const h2=card.querySelector('h2');
   if(h2)h2.textContent='Withdrawal Successful';
   const p=card.querySelector('p');
   if(p)p.textContent='Your withdrawal request has been confirmed. Expect your funds in your bank account in about 5 minutes.';
   cdEl.remove();
  },1000);
 }
 const retryBtn=$('#cxTxRetryBtn');
 if(retryBtn){retryBtn.addEventListener('click',()=>{if(typeof onRetry==='function'){onRetry(retryBtn);}else if(stateKey==='failed'){closeModal();if(isWd)withdrawModal();else depositModal();}});}
}
function openEmailConfirmationCard({email='',username='',onResend=null}={}){
 const mailSvg='<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><polyline points="3 7 12 13 21 7"/></svg>';
 const rows=[
  email?`<div class="cx-confirm-row"><span>Sent to</span><strong>${esc(email)}</strong></div>`:'',
  username?`<div class="cx-confirm-row"><span>Account</span><strong>@${esc(username)}</strong></div>`:'',
  `<div class="cx-confirm-row"><span>Action needed</span><strong>Click the link in your email</strong></div>`
 ].filter(Boolean).join('');
 modal(`<div class="cx-confirm-email-card"><div class="cx-confirm-emblem">${mailSvg}</div><span class="cx-confirm-pill">Verification Link Sent</span><div class="cx-confirm-eyebrow">CAMPUSX · CONFIRM YOUR EMAIL</div><h2>Check your inbox</h2><p class="cx-confirm-sub">We sent a confirmation link to <b>${esc(email||'your email')}</b>. Click the link in your mail to verify your account and continue.</p>${rows?`<div class="cx-confirm-details">${rows}</div>`:''}<p class="cx-confirm-note">Can't find it? Check your Spam or Promotions folder.</p><div class="cx-confirm-actions">${typeof onResend==='function'?'<button type="button" class="btn secondary cx-confirm-resend" id="cxResendConfirmBtn">Resend Link</button>':''}<button type="button" class="btn cx-confirm-primary" id="cxConfirmLoginBtn">Continue to Sign In</button></div></div>`,'money-flow-modal cx-confirm-email-modal');
 const resendBtn=$('#cxResendConfirmBtn');
 if(resendBtn&&typeof onResend==='function'){
  resendBtn.addEventListener('click',async()=>{
   resendBtn.disabled=true;
   resendBtn.textContent='Sending…';
   try{await onResend();resendBtn.textContent='Link Resent';toast('Confirmation link resent to your email.');}
   catch(err){resendBtn.disabled=false;resendBtn.textContent='Resend Link';toast(err?.message||'Could not resend confirmation link.');}
  });
 }
 $('#cxConfirmLoginBtn')?.addEventListener('click',()=>{closeModal();if(typeof state!=='undefined'){state.page='login';render();}});
}
window.openEmailConfirmationCard=openEmailConfirmationCard;
function getSeenSettlements(uid){try{return new Set(JSON.parse(localStorage.getItem(`cx_seen_settlements_${uid}`)||'[]'));}catch{return new Set();}}
function markSettlementSeen(uid,key){try{const s=getSeenSettlements(uid);s.add(key);localStorage.setItem(`cx_seen_settlements_${uid}`,JSON.stringify([...s].slice(-100)));}catch{}}
function openMarketResultPopupCard(pos,remainingCount=0){
 if(!pos||!currentUser)return;
 const isWin=pos.status==='Won';
 const key=`${pos.id}:${pos.status}`;
 markSettlementSeen(currentUser.id,key);
 const trophySvg='<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>';
 const lostSvg='<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
 const sels=pos.selections||[];
 const shares=Number(pos.shares||sels.reduce((s,x)=>s+Number(x.shares||0),0))||0;
 const stake=Number(pos.stake||sels.reduce((s,x)=>s+Number(x.cost??((Number(x.price)||0)*(Number(x.shares)||0))),0))||0;
 const amt=isWin?Number(pos.potentialReturn||sels.reduce((s,x)=>s+Number(x.potentialPayout??((Number(x.shares)||0)*100)),0)||0):stake;
 const mkt=markets.find(x=>(pos.marketIds||[]).includes(x.id)||x.id===sels[0]?.marketId);
 const publishedResult=mkt?.resolution||(isWin?(pos.selection||'Won'):'Settled');
 const rows=[
  `<div class="cx-success-row"><span>Published result</span><strong>${esc(publishedResult)}</strong></div>`,
  `<div class="cx-success-row"><span>Your selection</span><strong>${esc(pos.selection||'Outcome')}</strong></div>`,
  `<div class="cx-success-row"><span>Shares bought</span><strong>${shares} share${shares===1?'':'s'}</strong></div>`,
  `<div class="cx-success-row"><span>Amount invested</span><strong>${money(stake)}</strong></div>`,
  `<div class="cx-success-row"><span>${isWin?'Credited to wallet':'Result'}</span><strong>${isWin?money(amt):'Settled as Lost'}</strong></div>`
 ].join('');
 modal(`<div class="cx-success-card ${isWin?'is-success':'is-failed'}"><div class="cx-success-emblem ${isWin?'':'is-failed'}">${isWin?trophySvg:lostSvg}</div><span class="cx-tx-status-pill ${isWin?'is-success':'is-failed'}">${isWin?'Market Won':'Market Lost'}</span><div class="eyebrow">CAMPUSX · MARKET SETTLEMENT</div><h2 style="margin:0">${esc(pos.marketTitle||'Market Settled')}</h2><p style="margin:0">${isWin?'Congratulations! Your prediction was right and your payout has been credited to your wallet.':'This market settled against your selection.'}</p><div class="cx-success-amount">${isWin?'+':'−'}${money(amt)}</div><div class="cx-success-details">${rows}</div><div class="cx-success-actions">${isWin?`<button type="button" class="btn secondary" id="cxResultSharePicBtn">${icon('download',15)} Share &amp; save picture</button>`:''}<button type="button" class="btn secondary" data-action="close-modal" data-page="positions">View Positions</button><button type="button" class="btn" id="cxResultNextBtn">${remainingCount>0?`Next (${remainingCount} more)`:'Done'}</button></div></div>`,'money-flow-modal');
 $('#cxResultSharePicBtn')?.addEventListener('click',()=>downloadPositionCardPng(pos));
 $('#cxResultNextBtn')?.addEventListener('click',()=>{closeModal();if(remainingCount>0)setTimeout(maybeShowSettledResultCards,120);});
}
function openSharesPurchasedPopupCard(summary){
 if(!summary)return;
 const ticketSvg='<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
 const shares=Number(summary.shares||0);
 const invested=Number(summary.invested||0);
 const potential=Number(summary.potential||shares*100);
 const rows=[
  `<div class="cx-success-row"><span>Selection</span><strong>${esc(summary.selection||'Outcome')}</strong></div>`,
  `<div class="cx-success-row"><span>Shares bought</span><strong>${shares} share${shares===1?'':'s'}</strong></div>`,
  `<div class="cx-success-row"><span>Amount invested</span><strong>${money(invested)}</strong></div>`,
  `<div class="cx-success-row"><span>Potential payout</span><strong class="positive">${money(potential)}</strong></div>`,
  summary.balanceAfter!=null?`<div class="cx-success-row"><span>Remaining balance</span><strong>${money(summary.balanceAfter)}</strong></div>`:''
 ].join('');
 modal(`<div class="cx-success-card is-success"><div class="cx-success-emblem">${ticketSvg}</div><span class="cx-tx-status-pill is-success">Shares Purchased</span><div class="eyebrow">CAMPUSX · TRADE CONFIRMED</div><h2 style="margin:0">${esc(summary.marketTitle||'Market Share Purchase')}</h2><p style="margin:0">Your shares are locked in and now active in your portfolio.</p><div class="cx-success-amount">${money(invested)}</div><div class="cx-success-details">${rows}</div><div class="cx-success-actions"><button type="button" class="btn secondary" id="cxBoughtSharePicBtn">${icon('download',15)} Save pick card</button><button type="button" class="btn secondary" data-action="close-modal" data-page="positions">View Positions</button><button type="button" class="btn" data-action="close-modal">Done</button></div></div>`,'money-flow-modal');
 $('#cxBoughtSharePicBtn')?.addEventListener('click',()=>{
  downloadPositionCardPng({
   marketTitle:summary.marketTitle,
   selection:summary.selection,
   shares,
   stake:invested,
   potentialReturn:potential,
   status:'Open',
   selections:summary.selections||[{marketId:summary.marketId,selection:summary.selection,shares,cost:invested,potentialPayout:potential}]
  });
 });
}
window.openSharesPurchasedPopupCard=openSharesPurchasedPopupCard;
function maybeShowSettledResultCards(){
 if(!currentUser||!['overview','positions','markets','wallet'].includes(state.page))return;
 if($('#modalHost .modal')||document.getElementById('cxDashTourHost'))return;
 const seen=getSeenSettlements(currentUser.id);
 const pending=positions.filter(p=>{if(p.userId!==currentUser.id)return false;const st=positionStatus(p);p.status=st;return ['Won','Lost'].includes(st)&&!seen.has(`${p.id}:${st}`);});
 if(!pending.length)return;
 openMarketResultPopupCard(pending[0],pending.length-1);
}
window.maybeShowSettledResultCards=maybeShowSettledResultCards;
function openOnboardingStepModal(stepKey){
 if(!currentUser)return;
 if(stepKey==='profile'){
  modal(`<div class="eyebrow">ACCOUNT SETUP · STEP 1 OF 3</div><h2>Complete profile &amp; college</h2><p>Fill in your campus details so your CampusX account is ready.</p><form id="obProfileForm" class="form-grid"><div class="field full"><label>Full name</label><input name="name" required maxlength="80" autocomplete="name" value="${esc(currentUser.name||'')}" placeholder="Your full name"></div><div class="field"><label>Phone number</label><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" value="${esc(currentUser.phone||'')}" placeholder="e.g. 08012345678"></div><div class="field"><label>College</label><select name="college" required><option value="">Select college</option>${COLLEGES.map(c=>`<option value="${c}" ${currentUser.college===c?'selected':''}>${c}</option>`).join('')}</select></div><div class="field full"><label>Department</label><input name="department" maxlength="80" value="${esc(currentUser.department||'')}" placeholder="e.g. Computer Science"></div><div class="form-actions"><button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button type="submit" class="btn cx-ob-save-btn" id="obProfileSaveBtn">Save details</button></div></form>`,'money-flow-modal');
  $('#obProfileForm').onsubmit=async e=>{
   e.preventDefault();
   const form=e.currentTarget;
   if(!form.reportValidity())return;
   const d=Object.fromEntries(new FormData(form));
   const btn=$('#obProfileSaveBtn');
   if(btn){btn.disabled=true;btn.classList.add('is-saving');btn.textContent='Saving…';}
   try{
    if(typeof window.__cxSaveProfile==='function'){
     await window.__cxSaveProfile({name:d.name,phone:d.phone,college:d.college,department:d.department});
    }
    const u=users.find(x=>x.id===currentUser.id);
    if(u){u.name=String(d.name).trim();u.phone=String(d.phone||'').trim();u.college=String(d.college).trim();u.department=String(d.department||'').trim();}
    currentUser.name=String(d.name).trim();
    currentUser.phone=String(d.phone||'').trim();
    currentUser.college=String(d.college).trim();
    currentUser.department=String(d.department||'').trim();
    persist();
    logActivity('Profile updated','Completed CampusX profile and college setup.');
    if(btn){btn.classList.remove('is-saving');btn.classList.add('is-saved');btn.textContent='Saved ✓';}
    render();
    toast('Profile details saved.');
    setTimeout(()=>closeModal(),650);
   }catch(err){
    if(btn){btn.disabled=false;btn.classList.remove('is-saving');btn.textContent='Save details';}
    toast(err?.message||'Could not save profile details.');
   }
  };
  return;
 }
 if(stepKey==='pin'){
  const has=!!wallet[currentUser.id]?.pinHash;
  modal(`<div class="eyebrow">ACCOUNT SETUP · STEP 2 OF 3</div><h2>${has?'Update':'Set'} 4-digit Wallet PIN</h2><p>Your 4-digit PIN secures every trade, deposit, and withdrawal.</p><form id="obPinForm" class="form-grid">${has?`<div class="field full"><label>Current 4-digit PIN</label><input name="currentPin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" minlength="4" required placeholder="••••"></div>`:''}<div class="field"><label>${has?'New':'Create'} 4-digit PIN</label><input name="newPin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" minlength="4" required placeholder="••••"></div><div class="field"><label>Confirm 4-digit PIN</label><input name="confirmPin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" minlength="4" required placeholder="••••"></div><div class="form-actions"><button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button type="submit" class="btn cx-ob-save-btn" id="obPinSaveBtn">${has?'Update PIN':'Save PIN'}</button></div></form>`,'money-flow-modal');
  $('#obPinForm').onsubmit=async e=>{
   e.preventDefault();
   const form=e.currentTarget;
   if(!form.reportValidity())return;
   const d=Object.fromEntries(new FormData(form));
   const next=String(d.newPin||'').trim(),conf=String(d.confirmPin||'').trim(),cur=String(d.currentPin||'').trim();
   if(!/^\d{4}$/.test(next)){toast('Use exactly four digits.');return;}
   if(next!==conf){toast('PIN entries do not match.');return;}
   if(has&&cur===next){toast('New wallet PIN cannot be the same as your old PIN.');return;}
   const btn=$('#obPinSaveBtn');
   if(btn){btn.disabled=true;btn.classList.add('is-saving');btn.textContent='Saving…';}
   try{
    const w=wallet[currentUser.id]||(wallet[currentUser.id]={balance:0});
    if(typeof window.__cxSaveWalletPin==='function'){
     await window.__cxSaveWalletPin({currentPin:has?cur:undefined,newPin:next});
     w.pinHash='server-hashed';
    }else{
     if(has&&!verifyLocalWalletPin(currentUser.id,cur))throw new Error('Current PIN is incorrect.');
     w.pinHash=hashWalletPin(currentUser.id,next);
    }
    persist();
    logActivity('Wallet PIN updated','Wallet PIN configured from account setup.');
    if(btn){btn.classList.remove('is-saving');btn.classList.add('is-saved');btn.textContent='Saved ✓';}
    render();
    toast('Wallet PIN saved.');
    setTimeout(()=>closeModal(),650);
   }catch(err){
    if(btn){btn.disabled=false;btn.classList.remove('is-saving');btn.textContent=has?'Update PIN':'Save PIN';}
    toast(err?.message||'Could not save Wallet PIN.');
   }
  };
  return;
 }
 if(stepKey==='pick'){
  const openList=markets.filter(m=>m.status==='Open').slice(0,4);
  if(!openList.length){go('markets');return;}
  let selMarketId=openList[0].id;
  let selOutcome=openList[0].outcomes?.[0]?.name||'YES';
  modal(`<div class="eyebrow">ACCOUNT SETUP · STEP 3 OF 3</div><h2>Pick your first market</h2><p>Select a live campus market and outcome to save your first pick.</p><div class="cx-ob-pick-list" id="obPickMarkets">${openList.map((m,i)=>{const o1=m.outcomes?.[0]||{name:'YES',price:50};return `<button type="button" class="cx-ob-pick-item ${i===0?'active':''}" data-ob-mkt="${esc(m.id)}"><strong>${esc(m.title)}</strong><small>${esc(m.category)} · ${esc(o1.name)} ₦${Number(o1.price)}</small></button>`;}).join('')}</div><div class="cx-ob-pick-outcomes" id="obPickOutcomes"></div><div class="field" style="margin-top:10px"><label>Shares to save</label><input type="number" id="obPickShares" min="1" max="500" step="1" value="5"></div><div class="cx-ob-pick-summary" id="obPickSummary"></div><div class="form-actions"><button type="button" class="btn secondary" data-action="close-modal" data-page="markets">Browse all</button><button type="button" class="btn cx-ob-save-btn" id="obPickSaveBtn">Save pick</button></div>`,'money-flow-modal');
  const drawPick=()=>{
   const m=markets.find(x=>x.id===selMarketId)||openList[0];
   const outs=m.outcomes||[];
   if(!outs.some(o=>o.name===selOutcome))selOutcome=outs[0]?.name||'YES';
   const outObj=outs.find(o=>o.name===selOutcome)||outs[0]||{name:'YES',price:50};
   const sh=Math.max(1,Math.floor(Number($('#obPickShares')?.value)||5));
   const cost=sh*Number(outObj.price||50);
   const payout=sh*100;
   const outWrap=$('#obPickOutcomes');
   if(outWrap){
    outWrap.innerHTML=outs.map(o=>`<button type="button" class="cx-ob-out-btn ${o.name===selOutcome?'active':''}" data-ob-out="${esc(o.name)}"><span>${esc(o.name)}</span><strong>₦${Number(o.price)}</strong></button>`).join('');
    outWrap.querySelectorAll('[data-ob-out]').forEach(b=>b.addEventListener('click',()=>{selOutcome=b.dataset.obOut;drawPick();}));
   }
   const sumWrap=$('#obPickSummary');
   if(sumWrap)sumWrap.innerHTML=`<span>Est. cost: <strong>${money(cost)}</strong></span><span>Potential payout: <strong class="positive">${money(payout)}</strong></span>`;
  };
  $$('#obPickMarkets [data-ob-mkt]').forEach(b=>b.addEventListener('click',()=>{
   selMarketId=b.dataset.obMkt;
   $$('#obPickMarkets [data-ob-mkt]').forEach(x=>x.classList.toggle('active',x===b));
   drawPick();
  }));
  $('#obPickShares')?.addEventListener('input',drawPick);
  drawPick();
  $('#obPickSaveBtn')?.addEventListener('click',()=>{
   const m=markets.find(x=>x.id===selMarketId);
   const outObj=m?.outcomes?.find(o=>o.name===selOutcome);
   const sh=Math.max(1,Math.floor(Number($('#obPickShares')?.value)||5));
   if(!m||!outObj)return;
   const btn=$('#obPickSaveBtn');
   if(btn){btn.disabled=true;btn.classList.add('is-saving');btn.textContent='Saving…';}
   const existing=state.slip.find(p=>p.marketId===m.id&&p.outcome===outObj.name);
   if(existing){existing.shares=sh;existing.price=outObj.price;}
   else{state.slip.push({marketId:m.id,title:m.title,outcome:outObj.name,price:outObj.price,shares:sh});}
   write(SLIP_KEY,state.slip);
   logActivity('First market pick saved',`${m.title} · ${outObj.name} (${sh} shares)`);
   if(btn){btn.classList.remove('is-saving');btn.classList.add('is-saved');btn.textContent='Saved ✓';}
   render();
   toast('First market pick saved to your slip.');
   setTimeout(()=>closeModal(),650);
  });
 }
}
const openTransactionStatusCard=openMoneySuccessCard;
function hashWalletPin(userId,pin){return hashPassword(`${userId}:cx_pin_v2:${pin}`);}
function verifyLocalWalletPin(userId,pin){const h=wallet[userId]?.pinHash;if(!h||h==='server-hashed')return false;return h===hashWalletPin(userId,pin)||h===hashPassword(pin);}
function openConfirmPinCard({title='Confirm with Wallet PIN',subtitle='Enter your 4-digit Wallet PIN to continue.',summaryLabel='Amount',summaryValue='',onConfirm}){
 if(!wallet[currentUser.id]?.pinHash){walletPinModal('Set your 4-digit Wallet PIN before continuing.');return;}
 let pin='',revealed=false,busy=false;
 const eyeOff='<svg class="cx-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/></svg>';
 modal(`<div class="eyebrow">WALLET SECURITY · PIN CONFIRMATION</div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p><div class="cx-pin-card" style="position:relative">${summaryValue?`<div class="cx-pin-card-summary"><span><small>${esc(summaryLabel)}</small></span><strong>${esc(summaryValue)}</strong></div>`:''}<div class="cx-pin-display-row"><div class="cx-pin-boxes" id="cxPinBoxes">${[0,1,2,3].map(i=>`<div class="cx-pin-box" data-pin-idx="${i}"></div>`).join('')}</div><button type="button" class="cx-pin-eye-btn" id="cxPinEyeBtn" aria-label="Show PIN" title="Show PIN">${icon('eye',18)}</button></div><div class="cx-pin-error" id="cxPinCardError" hidden></div><div class="cx-pin-keypad">${['1','2','3','4','5','6','7','8','9','Clear','0','⌫'].map(k=>`<button type="button" class="cx-pin-key ${k==='Clear'||k==='⌫'?'is-muted':''}" data-pin-key="${esc(k)}">${esc(k)}</button>`).join('')}</div><div class="cx-pin-card-foot"><button type="button" class="money-inline-action" data-action="forgot-wallet-pin">Forgot Wallet PIN?</button><button type="button" class="btn" id="cxPinCardSubmit" disabled>Confirm &amp; Continue</button></div><div class="cx-pin-loader-overlay" id="cxPinLoaderOverlay" hidden><div class="cx-logo-ring"><img src="assets/campusx.svg" alt="CampusX"></div><b>Verifying Wallet PIN…</b><small>Securing your CampusX transaction</small></div></div>`,'money-flow-modal');
 const boxes=$$('#cxPinBoxes .cx-pin-box'),eyeBtn=$('#cxPinEyeBtn'),errEl=$('#cxPinCardError'),subBtn=$('#cxPinCardSubmit'),pinLoader=$('#cxPinLoaderOverlay');
 const draw=()=>{boxes.forEach((b,i)=>{const ch=pin[i]||'';b.textContent=ch?(revealed?ch:'•'):'';b.classList.toggle('filled',Boolean(ch));b.classList.toggle('active',i===pin.length&&pin.length<4);});if(eyeBtn){eyeBtn.innerHTML=revealed?eyeOff:icon('eye',18);eyeBtn.setAttribute('aria-label',revealed?'Hide PIN':'Show PIN');eyeBtn.setAttribute('title',revealed?'Hide PIN':'Show PIN');}if(subBtn)subBtn.disabled=busy||pin.length!==4;if(pinLoader)pinLoader.hidden=!busy;};
 const showErr=msg=>{if(!errEl)return;errEl.textContent=msg;errEl.hidden=false;};
 const submitPin=async()=>{
  if(busy||pin.length!==4)return;
  busy=true;if(errEl)errEl.hidden=true;if(subBtn){subBtn.disabled=true;subBtn.textContent='Verifying…';}if(pinLoader)pinLoader.hidden=false;
  try{
   if(typeof window.__cxVerifyPin==='function'){await window.__cxVerifyPin(pin);}
   else if(!verifyLocalWalletPin(currentUser.id,pin)){throw new Error('Wallet PIN is incorrect.');}
   if(typeof onConfirm==='function')await onConfirm(pin);
  }catch(err){
   pin='';showErr(err?.message||'Wallet PIN is incorrect.');toast(err?.message||'Wallet PIN is incorrect.');
  }finally{
   busy=false;if(subBtn)subBtn.textContent='Confirm & Continue';if(pinLoader)pinLoader.hidden=true;draw();
  }
 };
 eyeBtn?.addEventListener('click',()=>{revealed=!revealed;draw();});
 $$('[data-pin-key]').forEach(btn=>btn.addEventListener('click',()=>{
  if(busy)return;
  const k=btn.dataset.pinKey;
  if(errEl)errEl.hidden=true;
  if(k==='Clear')pin='';
  else if(k==='⌫')pin=pin.slice(0,-1);
  else if(pin.length<4)pin+=k;
  draw();
  if(pin.length===4)submitPin();
 }));
 subBtn?.addEventListener('click',submitPin);
 const onKey=e=>{
  if(!$('#cxPinBoxes')){document.removeEventListener('keydown',onKey);return;}
  if(busy)return;
  if(/^\d$/.test(e.key)&&pin.length<4){pin+=e.key;if(errEl)errEl.hidden=true;draw();if(pin.length===4)submitPin();}
  else if(e.key==='Backspace'){pin=pin.slice(0,-1);draw();}
  else if(e.key==='Enter'&&pin.length===4){e.preventDefault();submitPin();}
 };
 document.addEventListener('keydown',onKey);
 draw();
}
function placeSlip(){if(!state.slip.length)return;const totals=slipTotals(),cost=totals.cost,bal=wallet[currentUser.id]?.balance||0;if(state.slip.some(p=>!Number.isInteger(Number(p.shares))||Number(p.shares)<1)){toast('Each selection needs at least one whole share.');return;}if(cost<=0){toast('Your market slip has no valid purchase amount.');return;}if(cost>bal){state.slipOpen=false;render();modal(`<div class="eyebrow">WALLET BALANCE</div><h2>Insufficient available balance</h2><p>Your selections cost ${money(cost)}. Your current balance is ${money(bal)}. Add funds to your wallet before confirming this position.</p><div class="form-actions"><button class="btn" data-action="close-modal">Close</button><button class="btn secondary" data-action="deposit">Go to deposit ${icon('arrow',14)}</button></div>`);return;}if(!wallet[currentUser.id]?.pinHash){walletPinModal('Set your 4-digit Wallet PIN before trading.',()=>placeSlip());return;}openConfirmPinCard({title:'Confirm Share Purchase',subtitle:`Confirm ${state.slip.length} pick${state.slip.length===1?'':'s'} in your market slip.`,summaryLabel:'Total purchase cost',summaryValue:money(cost),onConfirm:async(pin)=>{if(typeof window.__cxSlipBuy==='function'){await window.__cxSlipBuy(pin);}else{closeModal();commitSlipPurchase();}}});}
function walletPinModal(notice,onSaved){const has=!!wallet[currentUser.id]?.pinHash;modal(`<div class="eyebrow">WALLET SECURITY</div><h2>${has?'Change':'Set'} wallet PIN</h2><p>${esc(notice||'Your 4-digit PIN is required for every trade, deposit, and withdrawal. Never share your PIN with anyone.')}</p><form id="walletPinForm" class="form-grid"><div class="field full"><label>${has?'Current':'New'} 4-digit PIN</label><input name="pin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" minlength="4" required placeholder="••••"></div><div class="field full"><label>${has?'New':'Confirm'} 4-digit PIN</label><input name="newPin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" minlength="4" required placeholder="••••"></div>${has?`<div class="field full"><label>Confirm new PIN</label><input name="confirmPin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" minlength="4" required placeholder="••••"></div>`:''}<div class="field full"><button class="btn">Save wallet PIN</button>${has?`<button type="button" class="money-inline-action" data-action="forgot-wallet-pin" style="margin-top:8px">Forgot current Wallet PIN? Reset it</button>`:''}</div></form>`);$('#walletPinForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const w=wallet[currentUser.id]||(wallet[currentUser.id]={balance:0});if(has&&!verifyLocalWalletPin(currentUser.id,d.pin||'')){toast('Current PIN is incorrect.');return;}const next=has?d.newPin:d.pin;if((has&&d.newPin!==d.confirmPin)||(!has&&d.pin!==d.newPin)){toast('PIN entries do not match.');return;}if(!/^\d{4}$/.test(next)){toast('Use exactly four digits.');return;}if(has&&verifyLocalWalletPin(currentUser.id,next)){toast('New wallet PIN cannot be the same as your old PIN.');return;}w.pinHash=hashWalletPin(currentUser.id,next);persist();logActivity('Wallet PIN updated','Wallet PIN was changed.');closeModal();render();toast('Wallet PIN saved successfully.');if(typeof onSaved==='function')onSaved();};}
function forgotWalletPinModal(){modal(`<div class="eyebrow">WALLET SECURITY · RESET</div><h2>Forgot Wallet PIN?</h2><p>Verify your CampusX account password to create a new 4-digit Wallet PIN.</p><form id="forgotWalletPinForm" class="form-grid"><div class="field full"><label>Account password</label><input name="accountPassword" type="password" autocomplete="current-password" required placeholder="Enter your login password"></div><div class="field full"><label>New 4-digit PIN</label><input name="newPin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" minlength="4" required placeholder="••••"></div><div class="field full"><label>Confirm new 4-digit PIN</label><input name="confirmPin" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]{4}" maxlength="4" minlength="4" required placeholder="••••"></div><div class="form-actions"><button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button type="submit" class="btn" id="forgotPinSubmit">Reset Wallet PIN</button></div></form>`);$('#forgotWalletPinForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const u=users.find(x=>x.id===currentUser.id);if(!u||u.passHash!==hashPassword(d.accountPassword||'')){toast('Account password is incorrect.');return;}if(!/^\d{4}$/.test(String(d.newPin||''))){toast('Use exactly four digits.');return;}if(d.newPin!==d.confirmPin){toast('PIN entries do not match.');return;}if(verifyLocalWalletPin(currentUser.id,d.newPin)){toast('New wallet PIN cannot be the same as your old PIN.');return;}const w=wallet[currentUser.id]||(wallet[currentUser.id]={balance:0});w.pinHash=hashWalletPin(currentUser.id,d.newPin);persist();logActivity('Wallet PIN reset','Wallet PIN was reset using account password verification.');closeModal();render();toast('Wallet PIN reset successfully.');};}
function receiptLogoSvg(size=38){return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128" role="img" aria-label="CampusX logo"><defs><linearGradient id="cxrBg" x1="12" y1="8" x2="112" y2="120" gradientUnits="userSpaceOnUse"><stop stop-color="#75F2CB"/><stop offset=".52" stop-color="#25C69D"/><stop offset="1" stop-color="#087B70"/></linearGradient><linearGradient id="cxrMark" x1="28" y1="25" x2="101" y2="103" gradientUnits="userSpaceOnUse"><stop stop-color="#082B27"/><stop offset="1" stop-color="#0A3D35"/></linearGradient></defs><rect x="4" y="4" width="120" height="120" rx="34" fill="url(#cxrBg)"/><path d="M31 31h19l14 21 14-21h19L75 64l22 33H78L64 76 50 97H31l22-33L31 31Z" fill="url(#cxrMark)"/><path d="m69 75 12-12 9 7 18-22" fill="none" stroke="#E9FFF7" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M96 48h12v12" fill="none" stroke="#E9FFF7" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="105" cy="22" r="5" fill="#E9FFF7" opacity=".95"/></svg>`;}
function receiptStatusClass(status){const s=String(status||'').toLowerCase();if(s.includes('fail')||s.includes('reject')||s.includes('cancel'))return 'is-failed';if(s.includes('pend')||s.includes('process')||s.includes('review'))return 'is-pending';return 'is-success';}
function receiptBreakdown(t){
 const dir=String(t.direction||'').toUpperCase();
 const isCredit=dir==='CREDIT'||(!dir&&/deposit|payout|sale|credit|refund|win|bonus/i.test(String(t.type||'')));
 const base=Math.max(0,Number(t.amount)||0);
 const fee=Math.max(0,Number(t.fee)||0);
 const debited=t.amountDebited!=null?Number(t.amountDebited):(isCredit?0:Math.max(base,Number(t.totalDebit||base)));
 const credited=t.amountCredited!=null?Number(t.amountCredited):(isCredit?(t.netAmount!=null?Number(t.netAmount):base):0);
 const totalAll=isCredit?(credited+fee):(debited>base?debited:(base+fee));
 return {isCredit,base,fee,debited,credited,totalAll};
}
function receiptModal(id){const t=transactions.find(x=>x.id===id&&x.userId===currentUser.id);if(!t)return;const b=receiptBreakdown(t);const when=new Date(t.createdAt||t.date||Date.now()).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'});const rows=[['Account holder',currentUser?.name||currentUser?.username||'CampusX Member'],['Account email',currentUser?.email||'—'],...(currentUser?.college?[['College',currentUser.college]]:[]),['Transaction ID',t.id],['Reference',t.reference||'—'],['Date & time',when],['Payment method',t.method||'CampusX Wallet'],...(t.bank?[['Bank',t.bank]]:[]),...(t.accountNumber?[['Account number',t.accountNumber]]:[]),...(t.accountName?[['Account name',t.accountName]]:[]),['Amount debited',money(b.debited)],['Amount credited',money(b.credited)],['Transactional fee',money(b.fee)],['Total of all',money(b.totalAll)],...(t.balanceAfter!=null?[['Wallet balance after',money(t.balanceAfter)]]:[]),...(t.note||t.description?[['Details',t.note||t.description]]:[])];modal(`<div class="cx-receipt-sheet"><div class="cx-receipt-brand-row"><div class="cx-receipt-brand">${receiptLogoSvg(40)}<div><strong>Campus<span class="brand-x">X</span></strong><small>Official Transaction Receipt</small></div></div><span class="cx-receipt-badge ${receiptStatusClass(t.status)}">${esc(t.status||'Completed')}</span></div><div class="cx-receipt-amount-box"><span class="cx-receipt-type">${esc(t.type)}</span><div class="cx-receipt-total ${b.isCredit?'is-credit':'is-debit'}">${b.isCredit?'+':'−'}${money(b.isCredit?b.credited:b.debited)}</div><small class="cx-receipt-time">${esc(when)}</small><div class="cx-receipt-kpi-strip"><div><small>DEBITED</small><strong>${money(b.debited)}</strong></div><div><small>CREDITED</small><strong class="positive">${money(b.credited)}</strong></div><div><small>TX FEE</small><strong>${money(b.fee)}</strong></div><div><small>TOTAL</small><strong>${money(b.totalAll)}</strong></div></div></div><div class="cx-receipt-details">${rows.map(([k,v])=>`<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}</div><div class="cx-receipt-perforation" aria-hidden="true"></div><p class="cx-receipt-note">Verified by CampusX Ledger · Keep this receipt for your records.</p><div class="form-actions">${(t.reference||t.bankTransferReference)?`<button class="btn secondary" type="button" onclick="navigator.clipboard?.writeText('${esc(t.bankTransferReference||t.reference||t.id)}').then(()=>toast('Reference copied!'))">Copy Ref</button>`:''}<button class="btn secondary" data-action="print-receipt" data-tx="${esc(t.id)}">Print / Save PDF</button><button class="btn secondary" data-download-receipt="${esc(t.id)}">Save PNG</button><button class="btn" data-action="close-modal">Done</button></div></div>`,'cx-receipt-modal');}
function downloadReceiptPng(id){const t=transactions.find(x=>x.id===id&&x.userId===currentUser.id);if(!t)return;const b=receiptBreakdown(t);const c=document.createElement('canvas');c.width=840;c.height=1180;const ctx=c.getContext('2d');if(!ctx){toast('Canvas export unavailable.');return;}ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#0e1f1a';ctx.fillRect(0,0,c.width,154);ctx.fillStyle='#2ec48a';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(44,44,64,64,16);else ctx.rect(44,44,64,64);ctx.fill();ctx.fillStyle='#082b27';ctx.font='800 38px Manrope,Arial,sans-serif';ctx.fillText('X',63,89);ctx.fillStyle='#f3faf6';ctx.font='800 28px Manrope,Arial,sans-serif';ctx.fillText('CampusX',124,74);ctx.fillStyle='#9fc2b2';ctx.font='500 16px Arial,sans-serif';ctx.fillText('Official Transaction Receipt',124,100);ctx.fillStyle='#f4f9f6';ctx.fillRect(0,154,c.width,182);ctx.fillStyle='#4a6b5b';ctx.font='700 15px Arial,sans-serif';ctx.textAlign='center';ctx.fillText(String(t.type||'TRANSACTION').toUpperCase(),420,192);ctx.fillStyle=b.isCredit?'#0b6d47':'#11231b';ctx.font='800 46px Manrope,Arial,sans-serif';ctx.fillText(`${b.isCredit?'+':'−'}${money(b.isCredit?b.credited:b.debited)}`,420,248);ctx.fillStyle='#5c7468';ctx.font='500 15px Arial,sans-serif';const when=new Date(t.createdAt||t.date||Date.now()).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'});ctx.fillText(`${t.status||'Completed'} · ${when}`,420,282);ctx.fillStyle='#0b6d47';ctx.font='700 14px Arial,sans-serif';ctx.fillText(`Debited: ${money(b.debited)}  |  Credited: ${money(b.credited)}  |  Fee: ${money(b.fee)}  |  Total: ${money(b.totalAll)}`,420,316);ctx.textAlign='left';const rows=[['Account Holder',currentUser?.name||currentUser?.username||'Member'],['Email',currentUser?.email||'—'],['Transaction ID',t.id],['Reference',t.reference||'—'],['Payment Method',t.method||'CampusX Wallet'],...(t.bank?[['Bank',t.bank]]:[]),...(t.accountNumber?[['Account Number',t.accountNumber]]:[]),...(t.accountName?[['Account Name',t.accountName]]:[]),['Amount Debited',money(b.debited)],['Amount Credited',money(b.credited)],['Transactional Fee',money(b.fee)],['Total of All',money(b.totalAll)],...(t.balanceAfter!=null?[['Balance After',money(t.balanceAfter)]]:[])];let y=385;rows.forEach(([k,v])=>{ctx.fillStyle='#5c7468';ctx.font='500 18px Arial,sans-serif';ctx.fillText(k,48,y);ctx.fillStyle='#11231b';ctx.font='700 18px Arial,sans-serif';ctx.textAlign='right';ctx.fillText(String(v).slice(0,42),792,y);ctx.textAlign='left';ctx.strokeStyle='#e7f0ea';ctx.beginPath();ctx.moveTo(48,y+18);ctx.lineTo(792,y+18);ctx.stroke();y+=56;});ctx.fillStyle='#667c70';ctx.font='500 14px Arial,sans-serif';ctx.textAlign='center';ctx.fillText('Verified by CampusX Ledger · Keep this receipt for your records.',420,1135);const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=`campusx-receipt-${t.id}.png`;a.click();toast('Receipt PNG downloaded.');}
function printReceipt(id){const t=transactions.find(x=>x.id===id&&x.userId===currentUser.id);if(!t)return;const w=window.open('','_blank','width=680,height=880');if(!w){toast('Allow pop-ups to print your receipt.');return;}const b=receiptBreakdown(t);const when=new Date(t.createdAt||t.date||Date.now()).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'});const rows=[['Transaction Type',t.type],['Status',t.status||'Completed'],['Account Holder',currentUser?.name||currentUser?.username||'CampusX Member'],['Account Email',currentUser?.email||'—'],...(currentUser?.college?[['College',currentUser.college]]:[]),['Transaction ID',t.id],['Reference',t.reference||'—'],['Date & Time',when],['Payment Method',t.method||'CampusX Wallet'],...(t.bank?[['Bank',t.bank]]:[]),...(t.accountNumber?[['Account Number',t.accountNumber]]:[]),...(t.accountName?[['Account Name',t.accountName]]:[]),['Amount Debited',money(b.debited)],['Amount Credited',money(b.credited)],['Transactional Fee',money(b.fee)],['Total of All',money(b.totalAll)],...(t.balanceAfter!=null?[['Wallet Balance After',money(t.balanceAfter)]]:[]),...(t.note||t.description?[['Details',t.note||t.description]]:[])];w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>CampusX Receipt — ${esc(t.id)}</title><style>*{box-sizing:border-box}body{margin:0;padding:32px 18px;background:#eef3f0;color:#11231b;font:14px/1.5 Inter,Arial,sans-serif}.card{max-width:560px;margin:0 auto;background:#fff;border:1px solid #d5e3db;border-radius:18px;overflow:hidden;box-shadow:0 14px 36px rgba(11,64,42,.08)}.head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:22px 24px;background:linear-gradient(135deg,#0e1f1a,#17332a);color:#f3faf6}.brand{display:flex;align-items:center;gap:12px}.brand strong{display:block;font-size:18px;letter-spacing:-.4px}.brand small{display:block;font-size:11px;color:#9fc2b2}.badge{padding:5px 11px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(46,196,138,.18);color:#6be8b8;border:1px solid rgba(107,232,184,.3)}.hero{padding:22px 24px;background:#f4f9f6;border-bottom:1px dashed #c8ddd0;text-align:center}.hero small{display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#4a6b5b}.total{margin:6px 0 4px;font-size:32px;font-weight:800;letter-spacing:-1px;color:#0b6d47}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:16px;padding-top:14px;border-top:1px solid #dfece4}.kpis div{background:#fff;border:1px solid #dfece4;border-radius:10px;padding:8px 6px}.kpis small{font-size:9px;letter-spacing:.6px;color:#5c7468}.kpis strong{display:block;margin-top:2px;font-size:12px;color:#11231b}.rows{padding:8px 24px 16px}.line{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid #ebf2ee;font-size:13px}.line:last-child{border-bottom:0}.line span{color:#5c7468}.line strong{text-align:right;color:#11231b;word-break:break-word}.foot{padding:14px 24px 20px;background:#f9fcfa;border-top:1px solid #e7f0ea;font-size:11px;color:#667c70;text-align:center}@media print{body{background:#fff;padding:0}.card{box-shadow:none;border-color:#d5e3db}}</style></head><body><div class="card"><div class="head"><div class="brand">${receiptLogoSvg(38)}<div><strong>CampusX</strong><small>Official Transaction Receipt</small></div></div><span class="badge">${esc(t.status||'Completed')}</span></div><div class="hero"><small>${esc(t.type)}</small><div class="total">${b.isCredit?'+':'−'}${money(b.isCredit?b.credited:b.debited)}</div><small style="text-transform:none;letter-spacing:0">${esc(when)}</small><div class="kpis"><div><small>DEBITED</small><strong>${money(b.debited)}</strong></div><div><small>CREDITED</small><strong>${money(b.credited)}</strong></div><div><small>TX FEE</small><strong>${money(b.fee)}</strong></div><div><small>TOTAL</small><strong>${money(b.totalAll)}</strong></div></div></div><div class="rows">${rows.map(([a,val])=>`<div class="line"><span>${esc(a)}</span><strong>${esc(val)}</strong></div>`).join('')}</div><div class="foot">Verified by CampusX Ledger · Retain this receipt for your records.</div></div><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();}
function exportTransactions(){const rows=transactions.filter(t=>t.userId===currentUser.id);const cols=['date','type','amount','fee','netAmount','totalDebit','status','method','reference'];const csv=[cols.join(','),...rows.map(t=>cols.map(k=>`"${String(t[k]??'').replace(/"/g,'""')}"`).join(','))].join('\n');const a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);a.download='campusx-wallet-transactions.csv';a.click();}
function exportAdminReport(){if(!isAdmin())return;const cols=['market_id','market_title','category','status','total_recorded_volume_ngn','unique_participants','recorded_orders','outcomes'];const rows=markets.map(m=>{const f=marketOrderFlow(m);return [m.id,m.title,m.category,m.status||'Open',f.totalAmount,f.totalUsers,f.totalOrders,(m.outcomes||[]).map(o=>`${o.name}:${o.price}%`).join(' | ')];});const csv=[cols.join(','),...rows.map(r=>r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(','))].join('\n');const a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);a.download='campusx-market-operations-report.csv';a.click();logActivity('Operations report exported','Exported a market activity report from the creator workspace.');}
function makeTransactionId(){const d=new Date();const stamp=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('');return `CX-${stamp}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;}
function transactionAudit(tx,action,detail){tx.updatedAt=new Date().toISOString();tx.reviewHistory=tx.reviewHistory||[];tx.reviewHistory.push({action,detail,by:currentUser?.email||'system',at:tx.updatedAt});}
function creatorWithdrawModal(){
 if(!isSuperAdmin()){toast('Only the Super Admin can access the Creator Wallet.');return;}
 const avail=Number(window.__cxCreatorWallet?.wallet?.availableKobo||0)/100;
 if(avail<500){modal(`<div class="money-flow-head"><div class="money-flow-icon withdraw">${icon('trend',18)}</div><div><div class="eyebrow">SUPER ADMIN · CREATOR TREASURY</div><h2>Withdraw creator income</h2><p>Minimum withdrawal is ₦500. Available Creator Wallet balance: <strong>${money(avail)}</strong>.</p></div></div><div class="form-actions"><button type="button" class="btn" data-action="close-modal">Close</button></div>`,'money-flow-modal');return;}
 const bankOptions=['Access Bank','Citibank Nigeria','Ecobank Nigeria','Fidelity Bank','First Bank of Nigeria','FCMB','Globus Bank','GTBank','Keystone Bank','Kuda Bank','Moniepoint MFB','OPay','Polaris Bank','Providus Bank','Stanbic IBTC Bank','Standard Chartered Bank','Sterling Bank','UBA','Union Bank','Unity Bank','Wema Bank','Zenith Bank'];
 modal(`<div class="money-flow-head"><div class="money-flow-icon withdraw">${icon('arrowUpRight',18)}</div><div><div class="eyebrow">SUPER ADMIN · CREATOR TREASURY</div><h2>Withdraw creator income</h2><p>Available balance: <strong>${money(avail)}</strong> · Direct Paystack bank payout (₦0 platform fee).</p></div></div><form id="creatorWithdrawForm" class="money-flow-form"><div class="field"><label>Amount to withdraw (₦)</label><div class="money-input-wrap"><span>₦</span><input type="number" name="amountNgn" min="500" max="${Math.floor(avail)}" step="1" value="${Math.floor(avail)}" required></div></div><div class="field"><label>Bank</label><select name="bankName" id="cwBankSelect" required><option value="">Select bank…</option>${bankOptions.map(b=>`<option value="${esc(b)}">${esc(b)}</option>`).join('')}</select></div><div class="field"><label>Account number</label><input type="text" name="accountNumber" id="cwAcctInput" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" minlength="10" required placeholder="0123456789"></div><div class="cx-verify-box" id="cwVerifyBox" hidden><small>VERIFIED ACCOUNT NAME</small><strong id="cwVerifiedName"></strong></div><input type="hidden" name="accountName" id="cwAcctNameHidden"><div class="form-actions"><button type="button" class="btn secondary" data-action="close-modal">Cancel</button><button type="submit" class="btn" id="cwSubmitBtn">Continue to PIN ${icon('arrowRight',15)}</button></div></form>`,'money-flow-modal');
 const form=$('#creatorWithdrawForm'),bankSel=$('#cwBankSelect'),acctInp=$('#cwAcctInput'),box=$('#cwVerifyBox'),nameEl=$('#cwVerifiedName'),hiddenName=$('#cwAcctNameHidden');
 const tryResolve=async()=>{const bank=bankSel?.value,acct=String(acctInp?.value||'').trim();if(!bank||!/^\d{10}$/.test(acct)){if(box)box.hidden=true;return;}if(typeof window.__cxResolveBankAccount!=='function')return;try{if(box){box.hidden=false;box.className='cx-verify-box';nameEl.textContent='Resolving account…';}const r=await window.__cxResolveBankAccount(bank,acct);const resolved=r?.accountName||r?.account_name||'';if(resolved){box.className='cx-verify-box is-verified';nameEl.textContent=resolved;hiddenName.value=resolved;}else{box.className='cx-verify-box is-error';nameEl.textContent='Could not verify account name';}}catch(err){if(box){box.hidden=false;box.className='cx-verify-box is-error';nameEl.textContent=err?.message||'Account lookup failed';}}};
 bankSel?.addEventListener('change',tryResolve);acctInp?.addEventListener('input',()=>{if(String(acctInp.value||'').length===10)tryResolve();});
 form?.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;const d=Object.fromEntries(new FormData(form));const amt=Number(d.amountNgn);if(amt>avail){toast('Amount exceeds Creator Wallet balance.');return;}openConfirmPinCard({title:'Authorize Creator Payout',subtitle:`Sending ${money(amt)} to ${d.bankName} · ${d.accountNumber}`,summaryLabel:'Creator Treasury Payout',summaryValue:money(amt),onConfirm:async(pin)=>{if(typeof window.__cxCreatorWithdraw==='function'){await window.__cxCreatorWithdraw({amountNgn:amt,bankName:d.bankName,accountNumber:d.accountNumber,accountName:d.accountName||undefined,walletPin:pin});}}});});
}
function depositModal(){
 const configured=!!(paymentConfig.bankName&&paymentConfig.accountName&&paymentConfig.accountNumber);
 modal(`<div class="cx-mf-hero is-deposit"><div class="money-flow-head"><div class="money-flow-icon deposit">${icon('arrowDown',20)}</div><div><div class="eyebrow">CAMPUSX · WALLET FUNDING</div><h2>Add money</h2><p>Instant wallet top-up via SquadCo secure checkout.</p></div></div><div class="cx-mf-steps"><span class="active"><b>1</b> Amount</span><i></i><span><b>2</b> Wallet PIN &amp; Pay</span></div></div>
 <form id="depositForm" class="money-flow-form"><div class="field cx-mf-amount-card"><label>Amount to deposit</label><div class="money-input-wrap"><span>₦</span><input type="number" name="amount" min="200" max="1000000" step="50" required placeholder="1,000"></div><small>Min ₦200 · Max ₦1,000,000 · Zero deposit fee</small></div>
 <div class="money-quick-amounts">${[200,500,1000,2000,5000].map(v=>`<button type="button" data-amount-preset="${v}">${money(v).replace('.00','')}</button>`).join('')}</div>
 <div class="field"><label>Payment gateway</label><select name="method" id="depositMethod"><option value="card">SquadCo Checkout (Card, Bank Transfer &amp; USSD)</option></select></div>
 <div id="depositMethodFields"></div><div class="fee-breakdown money-fee-breakdown" id="depositFeePreview"><div><span>Deposit amount</span><strong>₦0.00</strong></div><div><span>CampusX deposit fee</span><strong>₦0.00</strong></div><div class="money-fee-total"><span>Credited to wallet</span><strong>₦0.00</strong></div></div>
 <button class="btn money-submit cx-mf-cta" id="depositSubmit">Continue to SquadCo ${icon('arrowRight',15)}</button><div class="money-security-note">${icon('shield',12)} Protected by 4-digit Wallet PIN &amp; SquadCo encryption.</div></form>`, 'money-flow-modal');
 const form=$('#depositForm'),amountInput=form.elements.amount,method=form.elements.method,fields=$('#depositMethodFields'),preview=$('#depositFeePreview'),submit=$('#depositSubmit');
 const update=()=>{const amount=Math.max(0,Number(amountInput.value)||0);preview.innerHTML=`<div><span>Deposit amount</span><strong>${money(amount)}</strong></div><div><span>CampusX deposit fee</span><strong>${money(0)}</strong></div><div class="money-fee-total"><span>Credited to wallet</span><strong>${money(amount)}</strong></div>`;$$('[data-amount-preset]').forEach(btn=>btn.classList.toggle('is-active',Number(btn.dataset.amountPreset)===amount));};
 const draw=()=>{fields.innerHTML=`<div class="cx-mf-gateway-pill">${icon('check',14)} <span>SquadCo hosted checkout — Card, Bank Transfer, or USSD.</span></div>`;submit.disabled=false;};
 method.addEventListener('change',draw);draw();amountInput.addEventListener('input',update);$$('[data-amount-preset]').forEach(b=>b.addEventListener('click',()=>{amountInput.value=b.dataset.amountPreset;update();}));
 fields.addEventListener('click',async e=>{if(e.target.closest('[data-copy-deposit-account]')){try{await navigator.clipboard.writeText(paymentConfig.accountNumber);toast('Account number copied.');}catch{toast('Copy the account number manually.');}}});
 form.onsubmit=async e=>{e.preventDefault();if(!form.reportValidity())return;const d=Object.fromEntries(new FormData(form)),amount=Number(d.amount);if(amount<200||amount>1000000||!Number.isFinite(amount)){toast('Enter an amount between ₦200 and ₦1,000,000.');return;}openConfirmPinCard({title:'Confirm Wallet Deposit',subtitle:'Enter your 4-digit Wallet PIN to continue to SquadCo checkout.',summaryLabel:'Deposit amount',summaryValue:money(amount),onConfirm:async(pin)=>{if(typeof window.__cxDepositInit==='function'){await window.__cxDepositInit(amount,pin);return;}let tx={id:makeTransactionId(),userId:currentUser.id,userName:currentUser.name,userEmail:currentUser.email,type:'Deposit',amount,fee:0,netAmount:amount,status:'Pending',method:'SquadCo',reference:'',createdAt:new Date().toISOString(),date:new Date().toISOString(),reviewHistory:[]};transactions.unshift(tx);transactionAudit(tx,'Submitted','Deposit request created');persist();logActivity('Deposit request submitted',`${tx.id} · ${money(amount)} · ${tx.method}`);closeModal();render();openMoneySuccessCard({type:'deposit',title:'Deposit Request Submitted',subtitle:'Your deposit request has been recorded.',amount,reference:tx.id,destination:'SquadCo',statusLabel:tx.status,balanceAfter:wallet[currentUser.id]?.balance});}});};
}
function withdrawModal(){
 const bal=Math.max(0,Number(wallet[currentUser.id]?.balance||0)),nonWithdrawable=Math.max(0,Number(wallet[currentUser.id]?.nonWithdrawableTestCredit??TESTING_TRADE_CREDIT_NGN)),withdrawable=Math.max(0,bal-nonWithdrawable),maxGross=Math.min(1000000,Math.floor(withdrawable*100)/100),bankOptions=['Access Bank','Citibank Nigeria','Ecobank Nigeria','Fidelity Bank','First Bank of Nigeria','FCMB','Globus Bank','GTBank','Keystone Bank','Kuda Bank','Moniepoint MFB','OPay','Polaris Bank','Providus Bank','Stanbic IBTC Bank','Standard Chartered Bank','Sterling Bank','UBA','Union Bank','Unity Bank','Wema Bank','Zenith Bank','Other'];
 if(withdrawable<200){modal(`<div class="cx-mf-hero is-withdraw"><div class="money-flow-head"><div class="money-flow-icon withdraw">${icon('trendingUp',20)}</div><div><div class="eyebrow">CAMPUSX · PAYOUT</div><h2>Withdraw funds</h2><p>Balance: ${money(bal)} · Withdrawable: ${money(withdrawable)}</p></div></div></div><div class="money-config-warning"><strong>${withdrawable<=0?'No withdrawable funds':'Minimum withdrawal is ₦200'}</strong><p>${nonWithdrawable>0?`Your ${money(nonWithdrawable)} bonus/credit cannot be withdrawn directly. ` : ''}${withdrawable<=0?'Deposit funds or win trades to withdraw.':'Your withdrawable balance is below ₦200.'}</p></div><button class="btn money-submit cx-mf-cta" data-action="deposit">Add funds ${icon('arrowRight',15)}</button>`,'money-flow-modal');return;}
 modal(`<div class="cx-mf-hero is-withdraw"><div class="money-flow-head"><div class="money-flow-icon withdraw">${icon('trendingUp',20)}</div><div><div class="eyebrow">CAMPUSX · BANK PAYOUT</div><h2>Withdraw funds</h2><p>Direct bank payout verified via SquadCo.</p></div></div><div class="cx-mf-steps"><span class="active"><b>1</b> Amount &amp; Bank</span><i></i><span><b>2</b> PIN &amp; Payout</span></div></div><div class="money-available-strip"><span>AVAILABLE TO WITHDRAW${nonWithdrawable>0?` (${money(nonWithdrawable)} LOCKED)`:''}</span><strong>${money(withdrawable)}</strong></div>
 <form id="withdrawForm" class="money-flow-form"><div class="field cx-mf-amount-card"><label>Amount to withdraw</label><div class="money-input-wrap"><span>₦</span><input type="number" name="amount" min="200" max="${maxGross}" step="0.01" required placeholder="1,000"></div><small>Min ₦200 · Max ${money(maxGross)}</small></div><div class="money-quick-amounts">${[200,500,1000,5000].filter(v=>v<=maxGross).map(v=>`<button type="button" data-withdraw-preset="${v}">${money(v).replace('.00','')}</button>`).join('')}<button type="button" data-withdraw-max>Max</button></div>
 <div class="field"><label>Payout channel</label><select name="method" id="withdrawMethod"><option value="bank">Nigerian Bank Account (SquadCo Payout)</option></select></div><div id="withdrawMethodFields"></div>
 <div class="fee-breakdown money-fee-breakdown" id="withdrawFeePreview"><div><span>Amount to withdraw</span><strong>₦0.00</strong></div><div><span>Withdrawal fee (8%)</span><strong>₦0.00</strong></div><div class="money-fee-total"><span>You will receive</span><strong>₦0.00</strong></div></div>
 <button class="btn money-submit cx-mf-cta is-withdraw" id="withdrawSubmit">Confirm withdrawal ${icon('arrowRight',15)}</button><div class="money-security-note">${icon('shield',12)} Verified with your 4-digit Wallet PIN before payout.</div></form>`, 'money-flow-modal');
 const form=$('#withdrawForm'),amountInput=form.elements.amount,method=form.elements.method,fields=$('#withdrawMethodFields'),preview=$('#withdrawFeePreview'),submit=$('#withdrawSubmit');
 const update=()=>{const amount=Math.max(0,Number(amountInput.value)||0),fee=Math.round(amount*WITHDRAWAL_FEE_RATE*100)/100,net=Math.max(0,amount-fee);preview.innerHTML=`<div><span>Amount to withdraw</span><strong>${money(amount)}</strong></div><div><span>Withdrawal fee (8%)</span><strong>${money(fee)}</strong></div><div class="money-fee-total"><span>You will receive</span><strong>${money(net)}</strong></div>`;$$('[data-withdraw-preset]').forEach(btn=>btn.classList.toggle('is-active',Number(btn.dataset.withdrawPreset)===amount));};
 const draw=()=>{if(method.value==='bank'){fields.innerHTML=`<div id="withdrawSavedBanks" style="margin-bottom:4px"></div><div class="field"><label>Bank name</label><select name="bank" required><option value="">Select your bank</option>${bankOptions.map(b=>`<option>${esc(b)}</option>`).join('')}</select></div><div class="field"><label>Account number</label><input name="accountNumber" inputmode="numeric" autocomplete="off" pattern="[0-9]{10}" minlength="10" maxlength="10" required placeholder="10-digit account number"></div><input type="hidden" name="accountName" value=""><div class="cx-verify-box" id="withdrawAccountVerify"><span class="cx-verify-ico">${icon('shield',15)}</span><div><small>SQUADCO ACCOUNT VERIFICATION</small><span>Select a bank and enter your 10-digit account number.</span></div></div>`;
  const bankSel=fields.querySelector('select[name="bank"]'),accIn=fields.querySelector('input[name="accountNumber"]'),accNameIn=fields.querySelector('input[name="accountName"]'),verifyBox=fields.querySelector('#withdrawAccountVerify'),savedWrap=fields.querySelector('#withdrawSavedBanks');
  let verifyTimer=null;
  const setVerify=(cls,ico,label,text)=>{if(!verifyBox)return;verifyBox.className=`cx-verify-box ${cls}`;verifyBox.innerHTML=`<span class="cx-verify-ico">${cls==='is-loading'?'<span class="cx-verify-spinner" aria-hidden="true"></span>':icon(ico,15)}</span><div class="cx-verify-copy"><small>${esc(label)}</small><strong>${esc(text)}</strong></div>${cls==='is-loading'?'<span class="cx-verify-badge">Checking</span>':cls==='is-verified'?'<span class="cx-verify-badge">Verified</span>':''}`;};
  const runVerify=()=>{clearTimeout(verifyTimer);const bk=String(bankSel?.value||'').trim(),num=String(accIn?.value||'').trim();if(accNameIn)accNameIn.value='';if(!bk||!/^[0-9]{10}$/.test(num)){setVerify('','shield','SQUADCO ACCOUNT VERIFICATION','Select a bank and enter your 10-digit account number.');return;}setVerify('is-loading','clock','SQUADCO VERIFICATION','Verifying account name…');verifyTimer=setTimeout(async()=>{try{if(typeof window.__cxResolveBankAccount==='function'){const res=await window.__cxResolveBankAccount(bk,num);if(res?.accountName){if(accNameIn)accNameIn.value=res.accountName;setVerify('is-verified','check','VERIFIED ACCOUNT HOLDER',res.accountName);return;}}setVerify('is-error','ban','VERIFICATION FAILED','Bank name or account number not found.');}catch(err){setVerify('is-error','ban','VERIFICATION FAILED',/not configured|sign in|network|timeout/i.test(err?.message||'')?(err.message):'Bank name or account number not found.');}},350);};
  bankSel?.addEventListener('change',runVerify);accIn?.addEventListener('input',runVerify);
  if(typeof window.__cxFetchBeneficiaries==='function'&&savedWrap){window.__cxFetchBeneficiaries().then(list=>{if(!list?.length)return;savedWrap.innerHTML=`<div class="eyebrow" style="margin-bottom:6px">SAVED BENEFICIARIES (1-TAP)</div><div style="display:flex;gap:6px;flex-wrap:wrap">${list.slice(0,4).map(b=>`<button type="button" class="cx-slip-preset" data-saved-bank="${esc(b.bank_name)}" data-saved-acct="${esc(b.account_number)}">${esc(b.bank_name)} · ${esc(String(b.account_number||'').slice(-4))}</button>`).join('')}</div>`;savedWrap.querySelectorAll('[data-saved-bank]').forEach(btn=>btn.addEventListener('click',()=>{if(bankSel)bankSel.value=btn.dataset.savedBank;if(accIn)accIn.value=btn.dataset.savedAcct;runVerify();}));}).catch(()=>{});}
 }
 else if(method.value==='card'){fields.innerHTML=`<div class="money-config-warning"><strong>Card payouts require provider tokenisation.</strong><p>CampusX uses bank transfer payouts via the connected payment provider. Do not enter card number, expiry, CVV, or PIN here.</p></div><button type="button" class="btn secondary" disabled>Card withdrawals unavailable</button>`;}
 else {fields.innerHTML=`<div class="field"><label>Recipient username or email</label><input name="recipient" required placeholder="@username or email"></div><div class="field"><label>Transfer note (optional)</label><input name="transferNote" maxlength="120" placeholder="Optional note"></div><p class="money-security-note">This is an internal CampusX wallet transfer and will remain pending until an admin approves it.</p>`;}};
 method.addEventListener('change',draw);draw();amountInput.addEventListener('input',update);$$('[data-withdraw-preset]').forEach(b=>b.addEventListener('click',()=>{amountInput.value=b.dataset.withdrawPreset;update();}));$('[data-withdraw-max]')?.addEventListener('click',()=>{amountInput.value=maxGross;update();});
 form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;const d=Object.fromEntries(new FormData(form));const requestedAmount=Number(d.amount),fee=Math.round(requestedAmount*WITHDRAWAL_FEE_RATE*100)/100,amount=Math.max(0,requestedAmount-fee),totalDebit=requestedAmount;if(requestedAmount<200||requestedAmount>maxGross||totalDebit>withdrawable){toast('The withdrawal amount exceeds your withdrawable balance (testing credit cannot be withdrawn).');return;}if(d.method==='bank'&&(!/^[0-9]{10}$/.test(String(d.accountNumber||''))||!d.bank)){toast('Enter a valid bank and 10-digit account number.');return;}openConfirmPinCard({title:'Confirm Withdrawal',subtitle:`${d.bank||'Bank payout'} · ${d.accountNumber||''}`,summaryLabel:'Withdrawal amount',summaryValue:money(requestedAmount),onConfirm:async(pin)=>{if(typeof window.__cxWithdrawSubmit==='function'){await window.__cxWithdrawSubmit({amountNgn:requestedAmount,bankName:String(d.bank||''),accountNumber:String(d.accountNumber||''),...(d.accountName?{accountName:String(d.accountName)}:{}),walletPin:pin});return;}let tx={id:makeTransactionId(),userId:currentUser.id,userName:currentUser.name,userEmail:currentUser.email,type:'Withdrawal',amount,requestedAmount,fee,totalDebit,status:'Pending account verification',method:d.bank,bank:d.bank,accountNumber:d.accountNumber,reference:'',createdAt:new Date().toISOString(),date:new Date().toISOString(),reviewHistory:[]};wallet[currentUser.id].balance-=totalDebit;transactionAudit(tx,'Submitted','Withdrawal request created');transactions.unshift(tx);persist();logActivity('Withdrawal request submitted',`${tx.id} · ${money(amount)}`);closeModal();render();openMoneySuccessCard({type:'withdrawal',title:'Withdrawal Submitted',subtitle:'Your payout request has been submitted.',amount:requestedAmount,reference:tx.id,destination:`${d.bank} · ${d.accountNumber}`,statusLabel:tx.status,balanceAfter:wallet[currentUser.id]?.balance});}});};
}
function paymentSettingsModal(){if(!isAdmin())return;modal(`<div class="eyebrow">CAMPUSX OPERATIONS · PAYMENTS</div><h2>Receiving bank details</h2><p>Configure the official CampusX bank account that users should transfer to.</p><form id="paymentSettingsForm" class="form-grid"><div class="field full"><label>Bank name</label><input name="bankName" required value="${esc(paymentConfig.bankName)}" placeholder="e.g. Zenith Bank"></div><div class="field full"><label>Account name</label><input name="accountName" required value="${esc(paymentConfig.accountName)}" placeholder="Registered account name"></div><div class="field full"><label>10-digit account number</label><input name="accountNumber" required inputmode="numeric" pattern="[0-9]{10}" maxlength="10" value="${esc(paymentConfig.accountNumber)}" placeholder="0000000000"></div><div class="field full"><label>Account type</label><select name="accountType"><option ${paymentConfig.accountType==='Business'?'selected':''}>Business</option><option ${paymentConfig.accountType==='Corporate'?'selected':''}>Corporate</option><option ${paymentConfig.accountType==='Personal'?'selected':''}>Personal</option></select></div><div class="field full"><button class="btn">Save receiving details</button></div></form><p class="money-security-note">Only enter an account that CampusX is authorised to use. Do not publish personal bank details without approval.</p>`,'money-flow-modal');$('#paymentSettingsForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));if(!/^\d{10}$/.test(d.accountNumber)){toast('Enter a valid 10-digit account number.');return;}paymentConfig=d;write(PAYMENT_CONFIG_KEY,paymentConfig);logActivity('Payment receiving details updated','CampusX deposit destination was configured.');closeModal();render();toast('Deposit receiving details saved successfully.');};}

function normaliseOutcomePrices(names,prices){
 const clean=names.map((n,i)=>({name:String(n||'').trim(),weight:Math.max(0.01,Number(prices[i])||0)})).filter(o=>o.name);
 if(clean.length<2||clean.length>8)throw new Error('Add between two and eight distinct outcomes.');
 if(new Set(clean.map(o=>o.name.toLowerCase())).size!==clean.length)throw new Error('Outcome names must be unique.');
 const total=clean.reduce((n,o)=>n+o.weight,0),remaining=100-clean.length;
 const exact=clean.map(o=>o.weight/total*remaining),floors=exact.map(v=>Math.floor(v));
 let spare=remaining-floors.reduce((a,b)=>a+b,0);
 const order=exact.map((v,i)=>({i,frac:v-Math.floor(v)})).sort((a,b)=>b.frac-a.frac);
 for(let i=0;i<spare;i++)floors[order[i].i]++;
 return clean.map((o,i)=>({name:o.name,price:1+floors[i]}));
}
function newMarketModal(){if(!isAdmin())return;modal(`<div class="cx-market-modal-head"><div class="cx-admin-modal-icon">${icon('sparkles',20)}</div><div><div class="eyebrow">CREATOR STUDIO · NEW LISTING</div><h2>Create a market</h2><p>Define the event, category, outcomes, starting prices and resolution rules.</p></div></div>
 <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px"><button type="button" class="btn secondary" style="padding:5px 10px;font-size:11px" data-market-tpl="football">⚽ Football Match</button><button type="button" class="btn secondary" style="padding:5px 10px;font-size:11px" data-market-tpl="election">🗳️ SUG Election</button><button type="button" class="btn secondary" style="padding:5px 10px;font-size:11px" data-market-tpl="debate">🎙️ Collegiate Debate</button></div>
 <form id="newMarketForm" class="form-grid cx-market-form">
 <div class="field full"><label>Market title</label><input name="title" required maxlength="140" placeholder="e.g. Will COLPHYS win the inter-college final?"></div>
 <div class="field"><label>Category</label><select name="category" id="marketCategory"><option>Campus</option><option>Elections</option><option>Sports</option><option>Entertainment</option><option>Fashion</option><option>Academic</option><option>Technology</option><option>Other / custom</option></select></div>
 <div class="field"><label>Custom category</label><input name="customCategory" placeholder="Enter category if Other / custom"></div>
 <div class="field"><label>College / group</label><select name="college"><option>Campus-wide</option><option>All colleges</option><option>SUG</option><option>Inter-college</option>${COLLEGES.map(c=>`<option>${c}</option>`).join('')}</select></div>
 <div class="field"><label>Department (optional)</label><input name="department" placeholder="Department name"></div>
 <div class="field full" id="standardOutcomeFields"><label>Outcome names <small>Separate each outcome with a comma</small></label><input name="outcomes" value="YES, NO" required placeholder="YES, NO or Home, Draw, Away"></div><div class="field full" id="electionCandidateFields" hidden><label>Candidate names <small>Two or three candidates, separated by commas (maximum 3)</small></label><input name="candidates" placeholder="Candidate A, Candidate B, Candidate C"></div>
 <div class="field full" id="standardPriceFields"><label>Starting share prices (%) <small>Same order as outcomes; automatically normalised to 100%</small></label><input name="prices" value="55, 45" required placeholder="55, 45"></div><div class="field full" id="electionPriceFields" hidden><label>Candidate probabilities / share prices (%) <small>Must total 100%</small></label><input name="candidatePrices" placeholder="50, 30, 20"></div>
 <div class="field"><label>Market close date</label><input name="closeDate" type="date" min="${futureDate(1)}" required></div>
 <div class="field"><label>Initial status</label><select name="status"><option>Coming soon</option><option>Open</option><option>Paused</option><option>Review</option></select></div>
 <div class="field full"><label>Scheduled auto-open date &amp; time <small>(optional — if status is Coming soon)</small></label><input name="scheduledOpenAt" type="datetime-local"></div>
 <div class="field full"><label>Market description</label><textarea name="description" required placeholder="Explain what this market is tracking."></textarea></div>
 <div class="field full"><label>Resolution rules</label><textarea name="rules" required placeholder="State the exact criteria for each possible outcome."></textarea></div>
 <div class="field full"><label>Official resolution source</label><input name="source" required placeholder="Official organiser, university notice or competition result"></div>
 <div class="field full"><label class="cx-admin-check"><input type="checkbox" name="rulesConfirmed" required><span>I have checked that the outcomes, closing date, resolution criteria and source are clear.</span></label></div>
 <div class="field full"><button class="btn">${icon('plus',16)} Create market</button></div></form>`, 'cx-creator-modal');
 const categorySelect=$('#marketCategory');const syncElectionFields=()=>{const election=categorySelect.value==='Elections';$('#standardOutcomeFields').hidden=election;$('#standardPriceFields').hidden=election;$('#electionCandidateFields').hidden=!election;$('#electionPriceFields').hidden=!election;$('#standardOutcomeFields input').required=!election;$('#standardPriceFields input').required=!election;$('#electionCandidateFields input').required=election;$('#electionPriceFields input').required=election;};categorySelect.addEventListener('change',syncElectionFields);syncElectionFields();
 $('#newMarketForm').onsubmit=e=>{e.preventDefault();if(!isAdmin())return;const d=Object.fromEntries(new FormData(e.currentTarget));const category=d.category==='Other / custom'?d.customCategory.trim():d.category;if(!category){toast('Enter a category for this market.');return;}let outcomes;try{if(category==='Elections'){const names=(d.candidates||'').split(',').map(x=>x.trim()).filter(Boolean),prices=(d.candidatePrices||'').split(',').map(x=>Number(x.trim()));if(names.length<2||names.length>3)throw new Error('Election markets require two or three candidates only.');if(new Set(names.map(x=>x.toLowerCase())).size!==names.length)throw new Error('Candidate names must be unique.');if(names.length!==prices.length||prices.some(x=>!Number.isFinite(x)||x<=0)||Math.abs(prices.reduce((a,b)=>a+b,0)-100)>.001)throw new Error('Candidate probabilities and share prices must total exactly 100%.');outcomes=names.map((name,i)=>({name,price:prices[i]}));}else{const names=d.outcomes.split(',').map(x=>x.trim()),prices=d.prices.split(',').map(x=>Number(x.trim()));if(names.length!==prices.length)throw new Error('Enter one starting price for every outcome.');outcomes=normaliseOutcomePrices(names,prices);}}catch(err){toast(err.message);return;}
 const m={id:'cx-'+Date.now(),title:d.title.trim(),category,college:d.college,department:d.department.trim(),description:d.description.trim(),rules:d.rules.trim(),source:d.source.trim(),closeDate:d.closeDate,status:category==='Elections'?(d.status==='Open'?'Open':'Coming soon'):(d.status==='Coming soon'?'Open':d.status),electionMarket:category==='Elections',outcomes,history:[outcomes[0].price],outcomeHistory:Object.fromEntries(outcomes.map(o=>[o.name,[o.price]])),volume:0,createdBy:currentUser.email,createdAt:today()};markets.unshift(m);persist();logActivity('Market created',`${m.title} · ${m.category}`);closeModal();state.page='admin';render();toast('New market created.');};
}
function manageMarket(id){if(!isAdmin())return;const m=markets.find(x=>x.id===id);if(!m)return;modal(`<div class="cx-market-modal-head"><div class="cx-admin-modal-icon">${icon('chart',20)}</div><div><div class="eyebrow">MARKET EDITOR · ${esc(m.id)}</div><h2>Edit market</h2><p>${esc(m.title)}</p></div></div><form id="manageMarketForm" class="form-grid cx-market-form">
 <div class="field full"><label>Market title</label><input name="title" value="${esc(m.title)}" required maxlength="140"></div>
 <div class="field"><label>Category</label><input name="category" value="${esc(m.category)}" required></div><div class="field"><label>College / group</label><input name="college" value="${esc(m.college||'Campus-wide')}" required></div>
 <div class="field full"><label>Description</label><textarea name="description" required>${esc(m.description)}</textarea></div>
 <div class="field full"><label>${m.category==='Elections'?'Candidate names · maximum three':'Share prices (%) · edit each outcome'}</label>${m.category==='Elections'?`<input name="candidateNames" value="${esc(m.outcomes.map(o=>o.name).join(', '))}" required><label style="margin-top:10px">Candidate probabilities / share prices (%) · must total 100%</label><input name="candidatePrices" value="${esc(m.outcomes.map(o=>o.price).join(', '))}" required>`:`<div class="cx-outcome-price-editor">${m.outcomes.map((o,i)=>`<label><span>${esc(o.name)}</span><input name="price_${i}" type="number" min="1" max="99" step="1" value="${Number(o.price)}" required></label>`).join('')}</div>`}<small class="cx-admin-help">${m.category==='Elections'?'Use two or three unique candidates. Their probabilities and share prices must total exactly 100%.':'Prices are automatically rebalanced to total 100% when saved.'}</small></div>
 <div class="field"><label>Close date</label><input name="closeDate" type="date" value="${esc(m.closeDate||'')}" required></div><div class="field"><label>Market status</label><select name="status">${(m.category==='Elections'?['Coming soon','Open','Paused','Closed','Review']:['Open','Paused','Closed','Review']).map(x=>`<option ${m.status===x?'selected':''}>${x}</option>`).join('')}</select></div>
 <div class="field full"><label>Resolution rules</label><textarea name="rules" required>${esc(m.rules)}</textarea></div><div class="field full"><label>Official resolution source</label><input name="source" value="${esc(m.source)}" required></div>
 <div class="field full"><button class="btn">${icon('check',15)} Save market changes</button></div></form>
 <div class="cx-admin-danger-zone"><div><b>Delete market</b><small>Permanently remove this market. Existing position records may remain in positions.</small></div><button class="cx-icon-action danger" data-market-op="delete" data-market-id="${esc(m.id)}" title="Delete market" aria-label="Delete market">${icon('trash',16)}</button></div>`, 'cx-creator-modal');
 $('#manageMarketForm').onsubmit=e=>{e.preventDefault();if(!isAdmin())return;const d=Object.fromEntries(new FormData(e.currentTarget));m.title=d.title.trim();m.category=d.category.trim();m.college=d.college.trim();m.description=d.description.trim();m.closeDate=d.closeDate;m.rules=d.rules.trim();m.source=d.source.trim();m.status=d.status;let raw;try{if(m.category==='Elections'){const names=(d.candidateNames||'').split(',').map(x=>x.trim()).filter(Boolean),prices=(d.candidatePrices||'').split(',').map(x=>Number(x.trim()));if(names.length<2||names.length>3||new Set(names.map(x=>x.toLowerCase())).size!==names.length)throw new Error('Use two or three unique candidate names.');if(names.length!==prices.length||prices.some(x=>!Number.isFinite(x)||x<=0)||Math.abs(prices.reduce((a,b)=>a+b,0)-100)>.001)throw new Error('Candidate probabilities and share prices must total exactly 100%.');raw=names.map((name,i)=>({name,price:prices[i]}));m.outcomes=raw;}else{raw=m.outcomes.map((o,i)=>({name:o.name,price:Number(d[`price_${i}`])}));m.outcomes=normaliseOutcomePrices(raw.map(o=>o.name),raw.map(o=>o.price));}}catch(err){toast(err.message);return;}m.history.push(m.outcomes[0].price);m.outcomes.forEach(o=>{m.outcomeHistory=m.outcomeHistory||{};m.outcomeHistory[o.name]=m.outcomeHistory[o.name]||[];m.outcomeHistory[o.name].push(o.price);});persist();logActivity('Market edited',`${m.title} · prices and settings updated`);closeModal();render();toast('Market changes saved.');};
}
function temporaryMarketPriceModal(id){
 if(!isAdmin())return;const m=markets.find(x=>x.id===id);if(!m||['Resolved','Voided'].includes(m.status)){toast('Temporary prices are available only for unsettled markets.');return;}
 const active=m.temporaryPriceUntil&&Date.now()<Number(m.temporaryPriceUntil);
 modal(`<div class="cx-market-modal-head"><div class="cx-admin-modal-icon">${icon('clock',20)}</div><div><div class="eyebrow">CREATOR STUDIO · PRICE CONTROL</div><h2>Temporary market prices</h2><p>${esc(m.title)}</p></div></div><form id="temporaryPriceForm" class="form-grid"><div class="field full"><label>Set a price for every selection (%)</label><div class="cx-outcome-price-editor">${m.outcomes.map((o,i)=>`<label><span>${esc(o.name)}</span><input name="temp_price_${i}" type="number" min="1" max="99" step="1" value="${Number(o.price)}" required></label>`).join('')}</div><small class="cx-admin-help">All selections are rebalanced proportionally so their combined prices equal 100%.</small></div><div class="field full"><label>How long should these prices remain active?</label><select name="duration" required><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option><option value="120">2 hours</option><option value="360">6 hours</option><option value="720">12 hours</option><option value="1440">24 hours</option></select></div>${active?`<div class="field full"><div class="cx-admin-help">A temporary price is currently active until ${new Date(Number(m.temporaryPriceUntil)).toLocaleString()}.</div><button type="button" class="btn secondary" data-market-op="clear-temporary-price" data-market-id="${esc(m.id)}">End current temporary prices</button></div>`:''}<div class="field full"><label class="cx-admin-check"><input type="checkbox" name="confirmTemporary" required><span>I confirm these prices are intentional and should be visible to all users during the selected period.</span></label></div><div class="field full"><button class="btn">${icon('check',15)} Apply temporary prices</button></div></form>`, 'cx-creator-modal');
 $('#temporaryPriceForm').onsubmit=e=>{e.preventDefault();if(!isAdmin())return;const d=Object.fromEntries(new FormData(e.currentTarget));const raw=m.outcomes.map((o,i)=>({name:o.name,price:Number(d[`temp_price_${i}`])}));let adjusted;try{adjusted=normaliseOutcomePrices(raw.map(o=>o.name),raw.map(o=>o.price));}catch(err){toast(err.message);return;}const duration=Number(d.duration);if(![15,30,60,120,360,720,1440].includes(duration)){toast('Choose a duration between 15 minutes and 24 hours.');return;}m.outcomes.forEach((o,i)=>{o.price=adjusted[i].price;m.outcomeHistory=m.outcomeHistory||{};m.outcomeHistory[o.name]=m.outcomeHistory[o.name]||[];m.outcomeHistory[o.name].push(o.price);m.outcomeHistory[o.name]=m.outcomeHistory[o.name].slice(-48);});m.history=m.history||[];m.history.push(m.outcomes[0].price);m.history=m.history.slice(-48);m.temporaryPriceSetAt=Date.now();m.temporaryPriceDuration=duration;m.temporaryPriceUntil=Date.now()+duration*60000;m.temporaryPriceBy=currentUser.email;persist();logActivity('Temporary market prices applied',`${m.title} · ${duration} minutes · ${m.outcomes.map(o=>`${o.name} ${o.price}%`).join(', ')}`);closeModal();render();toast(`Temporary prices applied for ${duration>=60?`${duration/60} hour${duration===60?'':'s'}`:`${duration} minutes`}.`);};
}
function clearTemporaryMarketPrice(id){if(!isAdmin())return;const m=markets.find(x=>x.id===id);if(!m||!m.temporaryPriceUntil)return;m.temporaryPriceUntil=null;m.temporaryPriceSetAt=null;m.temporaryPriceDuration=null;m.temporaryPriceBy=null;persist();logActivity('Temporary prices ended',m.title);closeModal();render();toast('Temporary prices ended. Market pricing has resumed.');}
function publishMarketResult(id){if(!isAdmin())return;state.selectedMarket=id;const m=markets.find(x=>x.id===id);if(!m||['Resolved','Voided'].includes(m.status)){toast('This market has already been settled.');return;}modal(`<div class="cx-market-modal-head"><div class="cx-admin-modal-icon">${icon('check',20)}</div><div><div class="eyebrow">OFFICIAL MARKET RESOLUTION</div><h2>Publish result</h2><p>${esc(m.title)}</p></div></div><form id="publishResultForm" class="form-grid"><div class="field full"><label>Winning outcome</label><select name="resolution" required><option value="">Select official outcome</option>${m.outcomes.map(o=>`<option value="${esc(o.name)}">${esc(o.name)}</option>`).join('')}</select></div><div class="field full"><label>Official result source / reference</label><input name="resultRef" required placeholder="Official notice URL, result reference or publication ID"></div><div class="field full"><label>Resolution note</label><textarea name="resolutionNote" required placeholder="Record how the published result meets the market rules."></textarea></div><div class="field full"><label class="cx-admin-check"><input type="checkbox" name="confirmResult" required><span>I confirm that this result matches the market's published resolution rules and official source.</span></label></div><div class="field full"><button class="btn">${icon('check',15)} Publish and settle positions</button></div></form>`, 'cx-creator-modal');$('#publishResultForm').onsubmit=e=>{e.preventDefault();if(!isAdmin())return;const d=Object.fromEntries(new FormData(e.currentTarget));m.status='Resolved';m.resolution=d.resolution;m.resultRef=d.resultRef.trim();m.resolutionNote=d.resolutionNote.trim();m.publishedAt=today();settleMarket(m);persist();logActivity('Result published',`${m.title} · ${m.resolution} · ${m.resultRef}`);closeModal();render();toast('Official result published and positions settled.');};
}
function marketAdminAction(action,id){if(!isAdmin())return;const m=markets.find(x=>x.id===id);if(!m)return;if(action==='edit'){manageMarket(id);return;}if(action==='clone'){newMarketModal();setTimeout(()=>{const f=$('#newMarketForm');if(!f)return;f.elements.title.value=`${m.title} (Round 2)`;if(f.elements.category&&[...f.elements.category.options].some(o=>o.value===m.category))f.elements.category.value=m.category;if(f.elements.college&&[...f.elements.college.options].some(o=>o.value===m.college))f.elements.college.value=m.college;if(f.elements.outcomes)f.elements.outcomes.value=(m.outcomes||[]).map(o=>o.name).join(', ');if(f.elements.prices)f.elements.prices.value=(m.outcomes||[]).map(o=>o.price).join(', ');if(f.elements.description)f.elements.description.value=m.description||'';if(f.elements.rules)f.elements.rules.value=m.rules||'';if(f.elements.source)f.elements.source.value=m.source||'';},20);return;}if(action==='temporary-price'){temporaryMarketPriceModal(id);return;}if(action==='clear-temporary-price'){clearTemporaryMarketPrice(id);return;}if(action==='publish'){publishMarketResult(id);return;}if(action==='pause'||action==='resume'){if(['Resolved','Voided'].includes(m.status)){toast('A settled market cannot be paused or resumed.');return;}m.status=action==='pause'?'Paused':'Open';persist();logActivity(action==='pause'?'Market paused':'Market resumed',m.title);render();toast(action==='pause'?'Market paused.':'Market resumed and open for selections.');return;}if(action==='void'){modal(`<div class="eyebrow">VOID MARKET</div><h2>Void this market?</h2><p>${esc(m.title)} will stop accepting selections. All unsettled purchases in this market will be refunded according to the market settlement rules.</p><div class="form-actions"><button class="btn secondary" data-action="close-modal">Cancel</button><button class="btn danger" data-market-op="confirm-void" data-market-id="${esc(id)}">${icon('ban',15)} Confirm void</button></div>`);return;}if(action==='confirm-void'){m.status='Voided';m.resolution='VOIDED';m.resultRef='Creator void action';m.publishedAt=today();settleMarket(m);persist();logActivity('Market voided',m.title);closeModal();render();toast('Market voided; unsettled selections refunded.');return;}if(action==='delete'){const hasOpenPositions=positions.some(p=>(p.selections||[]).some(sel=>sel.marketId===id&&!sel.settled&&!['Won','Lost','Voided'].includes(selectionState(sel))));if(hasOpenPositions){toast('Resolve or void this market before deleting it. It still has unsettled positions.');return;}modal(`<div class="eyebrow">PERMANENT MARKET REMOVAL</div><h2>Delete this market?</h2><p>${esc(m.title)} will be removed from the market directory. This does not reverse already settled wallet transactions.</p><div class="form-actions"><button class="btn secondary" data-action="close-modal">Cancel</button><button class="btn danger" data-market-op="confirm-delete" data-market-id="${esc(id)}">${icon('trash',15)} Delete market</button></div>`);return;}if(action==='confirm-delete'){if(positions.some(p=>(p.selections||[]).some(sel=>sel.marketId===id&&!sel.settled&&!['Won','Lost','Voided'].includes(selectionState(sel))))){toast('This market now has unsettled positions. Resolve or void it before deleting.');closeModal();return;}markets=markets.filter(x=>x.id!==id);persist();logActivity('Market deleted',m.title);closeModal();render();toast('Market deleted.');}}

function settleMarket(m){if(!isAdmin())return;positions.forEach(p=>{const sels=p.selections||[];sels.forEach(sel=>{if(sel.marketId!==m.id)return;const shares=Number(sel.shares)||0,cost=Number(sel.cost??((Number(sel.price)||0)*shares))||0,payout=Number(sel.potentialPayout??(shares*100))||0;let result;if(m.status==='Voided'||m.resolution==='VOIDED')result='Voided';else if(m.status==='Resolved'&&m.resolution)result=m.resolution===sel.selection?'Won':'Lost';else return;sel.status=result;sel.settled=true;sel.settledAt=today();sel.settlementAmount=result==='Won'?payout:result==='Voided'?cost:0;});const states=sels.map(selectionState);if(states.includes('Lost')){p.status='Lost';p.settledAt=today();}else if(states.length&&states.every(x=>x==='Won'||x==='Voided')){const isVoided=states.every(x=>x==='Voided');p.status=isVoided?'Voided':'Won';p.settledAt=today();if(!p._settledPaid){p._settledPaid=true;const credit=isVoided?Number(p.stake||0):sels.reduce((sum,s)=>sum+(selectionState(s)==='Voided'?Number(s.cost||0):Number(s.potentialPayout??((Number(s.shares)||0)*100))),0);if(credit>0){wallet[p.userId]=wallet[p.userId]||{balance:0};wallet[p.userId].balance+=credit;const payoutUser=users.find(u=>u.id===p.userId)||{};transactions.unshift({id:makeTransactionId(),userId:p.userId,userName:payoutUser.name||'CampusX member',userEmail:payoutUser.email||'',type:isVoided?'Market void refund':'Market payout',amount:credit,status:'Completed',method:'Market settlement',reference:p.id,date:new Date().toISOString(),createdAt:new Date().toISOString(),reviewHistory:[]});}}}else if(states.includes('Paused'))p.status='Paused';else p.status='Open';});persist();}
function reviewDeposit(id){if(!isAdmin())return;const tx=transactions.find(t=>t.id===id&&t.type==='Deposit');if(!tx)return;const fee=Number(tx.fee)||0,net=Number(tx.netAmount??(tx.amount-fee)),blocked=tx.method==='Bank transfer'&&tx.accountVerificationStatus!=='Verified';modal(`<div class="eyebrow">DEPOSIT REVIEW · ${esc(tx.id)}</div><h2>${money(tx.amount)} deposit</h2><p><strong>Transaction ID:</strong> ${esc(tx.id)}<br><strong>User:</strong> ${esc(tx.userName)} · ${esc(tx.userEmail||'')}<br><strong>Submitted:</strong> ${new Date(tx.createdAt||tx.date).toLocaleString('en-NG')}<br><strong>Method:</strong> ${esc(tx.method)}<br><strong>Source bank:</strong> ${esc(tx.sourceBank||'—')}<br><strong>Source account:</strong> ${esc(tx.sourceAccountNumber||'—')}<br><strong>Account name verification:</strong> ${esc(tx.accountVerificationStatus||'Not required')}<br><strong>Transfer reference:</strong> ${esc(tx.reference||'—')}<br><strong>Payment proof:</strong> ${tx.proofData?`<a class="cx-proof-open" href="${tx.proofData}" target="_blank" rel="noopener" download="${esc(tx.proofName||'campusx-payment-proof')}">${esc(tx.proofName||'Open attachment')} · Open / download</a>${tx.proofType?.startsWith('image/')?`<img class="cx-proof-preview" src="${tx.proofData}" alt="Payment proof">`:''}`:esc(tx.proofName||'Not attached')}<br><strong>Destination:</strong> ${esc(tx.destinationBank||'')} · ${esc(tx.destinationAccount||'')}<br><strong>Fee:</strong> ${money(fee)} · <strong>Net credit:</strong> ${money(net)}</p>${blocked?`<div class="money-config-warning"><strong>Approval locked</strong><p>The bank account name has not been verified. This requires the payment-provider integration; do not approve this request based only on the account number.</p></div>`:''}<div class="form-actions"><button class="btn" data-deposit-decision="approve" data-tx="${esc(id)}" ${blocked?'disabled':''}>Approve and credit wallet</button><button class="btn danger" data-deposit-decision="reject" data-tx="${esc(id)}">Reject request</button></div>`);$$('[data-deposit-decision]').forEach(b=>b.addEventListener('click',()=>{const decision=b.dataset.depositDecision;if(decision==='approve'&&blocked){toast('Account-name verification is required before approval.');return;}if(tx.status==='Approved'||tx.status==='Rejected')return;tx.status=decision==='approve'?'Approved':'Rejected';tx.reviewedBy=currentUser.email;tx.reviewedAt=new Date().toISOString();transactionAudit(tx,decision==='approve'?'Approved':'Rejected',`Deposit ${decision}d by admin`);if(decision==='approve'){wallet[tx.userId]=wallet[tx.userId]||{balance:0};wallet[tx.userId].balance+=net;}persist();logActivity(`Deposit ${decision}d`,`${tx.id} · ${tx.userName} · ${money(net)} net credit`);closeModal();render();toast(`Deposit ${decision}d.`);}));}
function reviewWithdrawal(id){if(!isAdmin())return;const tx=transactions.find(t=>t.id===id&&t.type==='Withdrawal');if(!tx)return;const blocked=tx.method!=='CampusX internal transfer'&&tx.accountVerificationStatus!=='Verified';const stLow=String(tx.status||'Pending').toLowerCase();const isCompleted=['completed','successful withdrawal'].includes(stLow);const isApproved=stLow==='approved';const isRejected=['rejected','failed'].includes(stLow);const bankRef=tx.bankTransferReference||tx.bank_transfer_reference||'';const copyAllText=`${tx.bank||tx.method} | ${tx.accountNumber||''} | ${tx.recipientName||tx.userName||''} | ${money(tx.amount)}`;modal(`<div class="eyebrow">WITHDRAWAL REVIEW · ${esc(tx.id)}</div><h2>${money(tx.amount)} manual bank payout</h2><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;margin-bottom:10px;border-radius:12px;border:1px solid var(--cx-border);background:var(--cx-panel-2)"><div style="font-size:12px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><strong>${esc(tx.bank||tx.method)}</strong> · ${esc(tx.accountNumber||'—')} · ${esc(tx.recipientName||'—')}</div><button type="button" class="btn secondary" style="padding:5px 10px;font-size:11px;flex-shrink:0" onclick="navigator.clipboard?.writeText('${esc(copyAllText)}');toast('Full bank details copied!')">Copy All</button></div><p><strong>Transaction ID:</strong> ${esc(tx.id)}<br><strong>Status:</strong> ${esc(tx.status||'Pending')}<br><strong>User:</strong> ${esc(tx.userName)} · ${esc(tx.userEmail||'')}<br><strong>Submitted:</strong> ${new Date(tx.createdAt||tx.date).toLocaleString('en-NG')}<br><strong>Bank:</strong> ${esc(tx.bank||tx.method)}<br><strong>Account number:</strong> <span id="cxCopyAccNum">${esc(tx.accountNumber||'—')}</span> <button type="button" class="btn secondary" style="padding:3px 8px;font-size:11px;margin-left:6px" onclick="navigator.clipboard?.writeText('${esc(tx.accountNumber||'')}');toast('Account number copied!')">Copy</button><br><strong>Account-name verification:</strong> ${esc(tx.accountVerificationStatus||'Not required')}<br><strong>Recipient:</strong> ${esc(tx.recipientName||'—')}<br><strong>Net transfer amount:</strong> <strong>${money(tx.amount)}</strong><br><strong>Fee:</strong> ${money(tx.fee||0)}<br><strong>Total wallet deduction:</strong> ${money(tx.totalDebit??tx.amount)}${bankRef?`<br><strong>Bank transfer ref:</strong> <code>${esc(bankRef)}</code>`:''}</p>${blocked?`<div class="money-config-warning"><strong>Approval locked</strong><p>The destination account name must be verified before an admin can approve this payout.</p></div>`:''}${(!isCompleted&&!isRejected)?`<div style="margin:12px 0;padding:12px;border-radius:12px;border:1px solid var(--cx-border);background:var(--cx-panel-2)"><div class="eyebrow" style="margin-bottom:6px">CONFIRM MANUAL BANK PAYMENT</div><label style="display:grid;gap:4px;font-size:12px;margin-bottom:8px"><span>Bank Transaction Reference (after sending from business bank)</span><input id="cxBankTransferRef" placeholder="e.g. NIP/000013/2026..." style="padding:9px 10px;border-radius:10px;border:1px solid var(--cx-border);background:transparent;color:inherit"></label><label style="display:grid;gap:4px;font-size:12px"><span>Admin Note (optional)</span><input id="cxAdminWdNotes" placeholder="Sent from business account" style="padding:9px 10px;border-radius:10px;border:1px solid var(--cx-border);background:transparent;color:inherit"></label></div>`:''}<div class="form-actions">${(!isCompleted&&!isRejected&&/^[0-9a-f-]{36}$/i.test(String(tx.rawId||tx.id)))?`<button type="button" class="btn secondary" data-retry-squad="${esc(tx.rawId||tx.id)}" ${blocked?'disabled':''}>⚡ Retry Squad</button>`:''}${(!isApproved&&!isCompleted&&!isRejected)?`<button class="btn secondary" data-withdrawal-decision="approve" ${blocked?'disabled':''}>Approve for transfer</button>`:''}${(!isCompleted&&!isRejected)?`<button class="btn" data-withdrawal-decision="complete" ${blocked?'disabled':''}>Confirm payment sent</button><button class="btn danger" data-withdrawal-decision="reject">Reject and refund</button>`:`<button class="btn secondary" data-action="close-modal">Close</button>`}</div>`);$$('[data-withdrawal-decision]').forEach(b=>b.addEventListener('click',()=>{const decision=b.dataset.withdrawalDecision;if((decision==='approve'||decision==='complete')&&blocked){toast('Account-name verification is required before approval.');return;}if(isCompleted||isRejected)return;const refVal=String($('#cxBankTransferRef')?.value||'').trim();if(decision==='complete'&&refVal.length<3){toast('Enter the bank transaction reference first.');return;}tx.status=decision==='complete'?'Completed':decision==='approve'?'Approved':'Rejected';if(refVal)tx.bankTransferReference=refVal;tx.reviewedBy=currentUser.email;tx.reviewedAt=new Date().toISOString();transactionAudit(tx,tx.status,`Withdrawal ${decision}d by admin`);if(decision==='reject'){wallet[tx.userId]=wallet[tx.userId]||{balance:0};wallet[tx.userId].balance+=Number(tx.totalDebit??(tx.amount+(tx.fee||0)));}persist();logActivity(`Withdrawal ${tx.status}`,`${tx.id} · ${tx.userName} · ${money(tx.amount)} payout`);closeModal();render();toast(`Withdrawal ${tx.status}.`);}));}

function toggleAdminRole(id){if(!isSuperAdmin()){toast('Only the Super Admin can manage administrator access.');return;}const u=users.find(x=>x.id===id);if(!u||isSuperAdmin(u))return;const currentlyAdmin=isAdmin(u);if(!currentlyAdmin&&users.filter(x=>isAdmin(x)&&!isSuperAdmin(x)).length>=2){toast('You can appoint a maximum of two additional admins.');return;}u.adminAccess=!currentlyAdmin;u.adminRole=u.adminAccess?'Admin':'';u.creatorAccess=false;persist();logActivity(u.adminAccess?'Administrator appointed':'Administrator access removed',`${u.username} · ${u.email}`);render();toast(u.adminAccess?'Administrator access granted.':'Administrator access removed.');}
function userStatusLabel(u){const status=u.accountStatus||(u.active===false?'deactivated':'active');return ({active:'Active',suspended:'Suspended',deactivated:'Deactivated',permanently_disabled:'Permanently disabled'})[status]||'Active';}
function openAdminUser(id){if(!isAdmin())return;const u=users.find(x=>x.id===id);if(!u)return;const userPositions=positions.filter(p=>p.userId===id).sort((a,b)=>new Date(b.date)-new Date(a.date));const userTransactions=transactions.filter(t=>t.userId===id).sort((a,b)=>new Date(b.createdAt||b.date)-new Date(a.createdAt||a.date));const userActivity=activityLog.filter(a=>a.userId===id).sort((a,b)=>new Date(b.date)-new Date(a.date));const balance=Number(wallet[id]?.balance||0);const committed=userPositions.filter(p=>!['Won','Lost','Voided'].includes(p.status)).reduce((n,p)=>n+Number(p.stake||0),0);const spent=userPositions.reduce((n,p)=>n+Number(p.stake||0),0);const status=u.accountStatus||(u.active===false?'deactivated':'active');const locked=['permanently_disabled'].includes(status);const canManage=u.id!==currentUser.id&&!isSuperAdmin(u)&&(!isAdmin(u)||isSuperAdmin());const positionRows=userPositions.map(p=>`<tr><td>${esc(p.marketTitle||'Market position')}<small>${(p.selections||[]).map(x=>`${esc(x.marketTitle||x.marketId)} · ${esc(x.selection)} (${Number(x.shares)||0} shares)`).join('<br>')}</small></td><td>${money(p.stake)}</td><td>${money(p.potentialReturn)}</td><td>${esc(p.status||'Open')}</td><td>${new Date(p.date||Date.now()).toLocaleString('en-NG')}</td></tr>`).join('');const txRows=userTransactions.map(t=>`<tr><td><strong>${esc(t.id)}</strong><small>${esc(t.type)} · ${esc(t.method||'—')}</small></td><td>${money(t.amount)}</td><td>${esc(t.status||'—')}</td><td>${new Date(t.createdAt||t.date||Date.now()).toLocaleString('en-NG')}</td></tr>`).join('');modal(`<div class="cx-user-detail-head"><div class="cx-user-detail-avatar">${esc(initials(u.name))}</div><div><div class="eyebrow">ACCOUNT PROFILE · ${esc(u.id)}</div><h2>${esc(u.name)}</h2><p>@${esc(u.username)} · ${esc(u.email||'No email')}</p><span class="cx-user-status ${esc(status)}">${esc(userStatusLabel(u))}</span></div></div><div class="cx-user-detail-kpis"><article><small>AVAILABLE WALLET</small><strong>${money(balance)}</strong></article><article><small>OPEN COMMITMENTS</small><strong>${money(committed)}</strong></article><article><small>TOTAL TRADE VALUE</small><strong>${money(spent)}</strong></article><article><small>POSITIONS</small><strong>${userPositions.length}</strong></article></div><div class="cx-user-detail-section"><div class="eyebrow">PERSONAL DETAILS</div><div class="cx-user-detail-grid"><div><small>Full name</small><b>${esc(u.name)}</b></div><div><small>Username</small><b>@${esc(u.username)}</b></div><div><small>Email</small><b>${esc(u.email||'—')}</b></div><div><small>Phone</small><b>${esc(u.phone||'—')}</b></div><div><small>Department</small><b>${esc(u.department||'—')}</b></div><div><small>Registered</small><b>${new Date(u.createdAt||Date.now()).toLocaleString('en-NG')}</b></div><div><small>Last login</small><b>${u.lastLoginAt?new Date(u.lastLoginAt).toLocaleString('en-NG'):'Never recorded'}</b></div></div></div><div class="cx-user-detail-section"><div class="eyebrow">TRADING HISTORY</div><h3>Market positions</h3><div class="cx-admin-table-wrap"><table class="data-table cx-user-history-table"><thead><tr><th>MARKET / SELECTION</th><th>STAKE</th><th>POTENTIAL RETURN</th><th>STATUS</th><th>DATE</th></tr></thead><tbody>${positionRows||'<tr><td colspan="5">No trading positions recorded.</td></tr>'}</tbody></table></div></div><div class="cx-user-detail-section"><div class="eyebrow">WALLET & TRANSACTIONS</div><h3>Transaction history</h3><div class="cx-admin-table-wrap"><table class="data-table cx-user-history-table"><thead><tr><th>REFERENCE / TYPE</th><th>AMOUNT</th><th>STATUS</th><th>DATE</th></tr></thead><tbody>${txRows||'<tr><td colspan="4">No wallet transactions recorded.</td></tr>'}</tbody></table></div></div><div class="cx-user-detail-section"><div class="eyebrow">ACCOUNT ACTIVITY</div><h3>Recent activity</h3>${userActivity.length?userActivity.slice(0,30).map(a=>`<div class="cx-user-activity-row"><div><b>${esc(a.type)}</b><small>${esc(a.detail)}</small></div><time>${new Date(a.date).toLocaleString('en-NG')}</time></div>`).join(''):'<p class="cx-admin-panel-copy">No recorded activity for this account.</p>'}</div>${canManage?`<div class="cx-user-control-zone"><div><div class="eyebrow">ACCOUNT ACCESS CONTROL</div><h3>Manage account status</h3><p>Suspension and deactivation can be reversed. Permanent disable blocks future sign-in and cannot be reversed from this console.</p></div><div class="cx-user-control-actions"><button class="btn secondary" data-toggle-flag-user="${esc(id)}">${u.riskFlagged?'Unflag Risk Account':'Flag Risk Account'}</button>${status==='suspended'?'<button class="btn" data-user-status="active" data-user-id="'+esc(id)+'">Restore account</button>':'<button class="btn secondary" data-user-status="suspended" data-user-id="'+esc(id)+'" '+(locked?'disabled':'')+'>Suspend</button>'}${status==='deactivated'?'<button class="btn" data-user-status="active" data-user-id="'+esc(id)+'">Reactivate</button>':'<button class="btn secondary" data-user-status="deactivated" data-user-id="'+esc(id)+'" '+(locked?'disabled':'')+'>Deactivate</button>'}<button class="btn danger" data-user-status="permanently_disabled" data-user-id="${esc(id)}" ${locked?'disabled':''}>Permanently disable</button></div></div>`:''}<div class="form-actions"><button class="btn secondary" data-action="close-modal">Close</button></div>`, 'cx-user-detail-modal');}
function setUserStatus(id,next){if(!isAdmin())return;const u=users.find(x=>x.id===id);if(!u||u.id===currentUser.id||isSuperAdmin(u)||(isAdmin(u)&&!isSuperAdmin()))return;const old=u.accountStatus||(u.active===false?'deactivated':'active');if(old==='permanently_disabled')return;if(!['active','suspended','deactivated','permanently_disabled'].includes(next))return;const label=({active:'restore this account',suspended:'suspend this account',deactivated:'deactivate this account',permanently_disabled:'permanently disable this account'})[next];if(!confirm(`Are you sure you want to ${label} for ${u.name}?${next==='permanently_disabled'?' This action cannot be undone from the Admin Console.':''}`))return;u.accountStatus=next;u.active=next==='active';u.statusUpdatedAt=today();u.statusUpdatedBy=currentUser.email;persist();logActivity(`User account ${next.replace('_',' ')}`,`${u.name} · ${u.email||u.username}`);closeModal();render();toast(`Account status updated: ${userStatusLabel(u)}.`);}
function toggleUser(id){const u=users.find(x=>x.id===id);if(!u)return;setUserStatus(id,u.accountStatus==='deactivated'||u.active===false?'active':'deactivated');}
const campusTour=[
 {eyebrow:'01 / DISCOVER',title:'Start with campus events',body:'CampusX brings student elections, sports, fashion, entertainment and campus-wide moments into one place. Each listing is a question about an event or outcome.',visual:'<div class="tour-market-grid"><div class="tour-mini-market"><small>ELECTIONS · FUNAAB</small><b>Who will win the SUG election?</b><span>Explore the market <i><svg class="cx-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></i></span></div><div class="tour-mini-market"><small>SPORTS · COLLEGES</small><b>Will COLPHYS win the final?</b><span>Explore the market <i><svg class="cx-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></i></span></div></div>'},
 {eyebrow:'02 / CHOOSE A SIDE',title:'Understand YES and NO',body:'Every two-outcome market has two choices. YES represents the event happening as written; NO represents it not happening. Always read the market question and rules before choosing.',visual:'<div class="tour-outcome-pair"><div class="tour-outcome yes"><small>YES</small><strong>₦0.64</strong><span>64% implied</span></div><div class="tour-outcome no"><small>NO</small><strong>₦0.36</strong><span>36% implied</span></div></div>'},
 {eyebrow:'03 / FOLLOW PRICES',title:'See expectations move',body:'Share prices can rise or fall as participants update their expectations. Prices can indicate the market’s implied probability, but they are not guarantees that an outcome will happen.',visual:'<div class="tour-chart"><div class="tour-chart-head"><span>PRICE MOVEMENT</span><b>YES · ₦0.64</b></div><svg viewBox="0 0 520 145" preserveAspectRatio="none"><defs><linearGradient id="tourFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#39d6ad" stop-opacity=".3"/><stop offset="1" stop-color="#39d6ad" stop-opacity="0"/></linearGradient></defs><path d="M0 118 C35 112 46 78 82 91 S130 100 165 72 S220 83 250 57 S300 66 335 48 S390 58 420 30 S480 35 520 12 L520 145 L0 145Z" fill="url(#tourFill)"/><path d="M0 118 C35 112 46 78 82 91 S130 100 165 72 S220 83 250 57 S300 66 335 48 S390 58 420 30 S480 35 520 12" fill="none" stroke="#39d6ad" stroke-width="3" stroke-linecap="round"/></svg><div class="tour-chart-foot"><span>Earlier</span><span>Market movement</span><span>Now</span></div></div>'},
 {eyebrow:'04 / BUILD A POSITION',title:'Choose an amount and review',body:'When using a market, select an outcome and the number of shares or amount you want to commit. Review the displayed cost, possible payout and applicable fees before confirming. The tour never places an order.',visual:'<div class="tour-order"><div><small>SELECTED OUTCOME</small><b>YES · SUG Election</b></div><div><small>POSITION AMOUNT</small><strong>Review before confirming</strong></div><div><small>ESTIMATED PAYOUT</small><strong class="tour-green">₦3,125</strong></div><p>Review the displayed cost and potential payout before confirming.</p></div>'},
 {eyebrow:'05 / TRACK YOUR ACTIVITY',title:'Follow your positions',body:'Your portfolio brings your open positions, market values and activity together. Monitor changes over time and review your transaction history. A position can lose value.',visual:'<div class="tour-portfolio"><div><small>OPEN POSITIONS</small><strong>03</strong></div><div><small>PORTFOLIO VALUE</small><strong>₦8,450</strong></div><div><small>MARKET MOVEMENT</small><strong class="tour-green"><svg class="cx-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17 9 11l4 4 8-9m-6 0h6v6"/></svg> 2.4%</strong></div></div>'},
 {eyebrow:'06 / RESOLUTION',title:'Know how outcomes are settled',body:'Each market should publish its closing time, exact resolution criteria and source. Once the event is concluded, the result is checked against the stated source and the market is resolved under its rules. If an event is cancelled or disputed, the market’s published policy applies.',visual:'<div class="tour-resolution"><span class="tour-check">✓</span><div><b>Clear rules. Stated sources.</b><small>Review the resolution criteria before participating.</small></div></div>'}
];
function renderTour(){const step=campusTour[tourStep];const progress=((tourStep+1)/campusTour.length)*100;modal(`<div class="tour-modal"><div class="tour-topline"><span class="eyebrow">CAMPUSX QUICK TOUR</span><span class="tour-count">${String(tourStep+1).padStart(2,'0')} / ${campusTour.length}</span></div><div class="tour-progress"><span style="width:${progress}%"></span></div><div class="tour-visual tour-visual-step-${tourStep+1}">${step.visual}</div><div class="eyebrow tour-step-eyebrow">${step.eyebrow}</div><h2>${step.title}</h2><p class="tour-body">${step.body}</p><div class="tour-controls"><button class="btn secondary" data-action="tour-prev" ${tourStep===0?'disabled':''}>${icon('arrowLeft',15)} Back</button><button class="btn" data-action="${tourStep===campusTour.length-1?'tour-finish':'tour-next'}">${tourStep===campusTour.length-1?'Finish tour':'Continue'}</button></div><button class="tour-skip" data-action="tour-close">Skip tour</button></div>`);}
function startTour(){tourStep=0;renderTour();}
function handleTourAction(action){if(action==='tour'){startTour();return true;}if(action==='dashboard-tour'){closeModal();startDashboardTour(true);return true;}if(action==='tour-next'){tourStep=Math.min(campusTour.length-1,tourStep+1);renderTour();return true;}if(action==='tour-prev'){tourStep=Math.max(0,tourStep-1);renderTour();return true;}if(action==='tour-finish'||action==='tour-close'){closeModal();if(action==='tour-finish')toast('You’re ready to explore CampusX.');return true;}return false;}
let dashTourStep=0,dashTourResizeBound=false;
const dashboardTourSteps=[
  {selector:'.cx-ov-top',eyebrow:'STEP 1 OF 6 · HOME',title:'Welcome to your CampusX home',body:'Check your profile, live alerts, and search markets right from the top bar.'},
  {selector:'.cx-ov-balance-block',eyebrow:'STEP 2 OF 6 · NAIRA WALLET',title:'Your total balance & instant actions',body:'Tap + Add money to deposit via Paystack, or − Withdraw anytime to your saved bank account.'},
  {selector:'.cx-ov-sheet',eyebrow:'STEP 3 OF 6 · LIVE MARKETS',title:'Explore live campus markets',body:'Browse active markets, check live YES/NO share prices, and tap any market to view charts and trade.'},
  {selector:'.cx-subnav',eyebrow:'STEP 4 OF 6 · VIEWS',title:'Switch between views',body:'Move effortlessly between Overview, Market Watch, and Portfolio & Activity.'},
  {selector:'.topbar',eyebrow:'STEP 5 OF 6 · CONTROLS',title:'Search, alerts & theme',body:'Search markets anytime, check notifications, and switch between Light and Dark mode.'},
  {selector:()=>window.innerWidth<=960?'.cx-bottom-nav':'.sidebar-nav-scroll',eyebrow:'STEP 6 OF 6 · NAVIGATION',title:'Navigate anywhere',body:'Jump between Overview, Markets, Positions, Wallet, and Activity in one tap.'}
];
function markDashboardTourDone(){
  try{
    if(currentUser?.id)localStorage.setItem(`cx_dashboard_tour_done_${currentUser.id}`,'1');
    localStorage.removeItem('cx_pending_new_user_tour');
  }catch{}
}
function closeDashboardTour(completed=false){
  markDashboardTourDone();
  document.getElementById('cxDashTourHost')?.remove();
  if(completed)toast('Dashboard tour complete — welcome to CampusX!');
}
function positionDashboardTour(){
  const host=document.getElementById('cxDashTourHost');
  if(!host)return;
  const step=dashboardTourSteps[dashTourStep];
  if(!step)return;
  const sel=typeof step.selector==='function'?step.selector():step.selector;
  const target=document.querySelector(sel);
  const spot=host.querySelector('.cx-dash-tour-spot');
  const card=host.querySelector('.cx-dash-tour-card');
  if(!card||!spot)return;
  if(!target){
    spot.style.opacity='0';
    card.style.left='50%';card.style.top='50%';card.style.transform='translate(-50%,-50%)';
    return;
  }
  const r=target.getBoundingClientRect();
  const pad=8;
  spot.style.opacity='1';
  spot.style.left=`${Math.max(4,r.left-pad)}px`;
  spot.style.top=`${Math.max(4,r.top-pad)}px`;
  spot.style.width=`${Math.min(window.innerWidth-8,r.width+pad*2)}px`;
  spot.style.height=`${Math.min(window.innerHeight-8,r.height+pad*2)}px`;
  const cw=Math.min(360,window.innerWidth-24);
  card.style.width=`${cw}px`;
  card.style.transform='none';
  const ch=card.offsetHeight||210;
  const spaceBelow=window.innerHeight-r.bottom;
  const top=spaceBelow>=ch+24?r.bottom+14:Math.max(14,r.top-ch-14);
  const clampedTop=Math.min(window.innerHeight-ch-14,Math.max(14,top));
  const left=Math.min(window.innerWidth-cw-12,Math.max(12,r.left+(r.width/2)-(cw/2)));
  card.style.left=`${left}px`;
  card.style.top=`${clampedTop}px`;
}
function renderDashboardTourStep(){
  let host=document.getElementById('cxDashTourHost');
  if(!host){
    host=document.createElement('div');
    host.id='cxDashTourHost';
    host.className='cx-dash-tour-host';
    document.body.appendChild(host);
  }
  const step=dashboardTourSteps[dashTourStep];
  const pct=Math.round(((dashTourStep+1)/dashboardTourSteps.length)*100);
  const isLast=dashTourStep===dashboardTourSteps.length-1;
  host.innerHTML=`<div class="cx-dash-tour-spot"></div><div class="cx-dash-tour-card" role="dialog" aria-modal="true" aria-label="Dashboard walkthrough"><div class="cx-dash-tour-head"><span class="eyebrow">${step.eyebrow}</span><span class="cx-dash-tour-count">${String(dashTourStep+1).padStart(2,'0')} / ${String(dashboardTourSteps.length).padStart(2,'0')}</span></div><div class="cx-dash-tour-bar"><i style="width:${pct}%"></i></div><h3>${step.title}</h3><p>${step.body}</p><div class="cx-dash-tour-actions"><button type="button" class="btn secondary" id="cxDashTourPrev" ${dashTourStep===0?'disabled':''}>${icon('arrowLeft',14)} Back</button><button type="button" class="btn" id="cxDashTourNext">${isLast?'Finish tour':'Next'}</button></div><button type="button" class="cx-dash-tour-skip" id="cxDashTourSkip">Skip walkthrough</button></div>`;
  const sel=typeof step.selector==='function'?step.selector():step.selector;
  const target=document.querySelector(sel);
  if(target&&target.scrollIntoView){
    target.scrollIntoView({block:'center',behavior:'smooth'});
    setTimeout(positionDashboardTour,220);
  }
  requestAnimationFrame(positionDashboardTour);
  host.querySelector('#cxDashTourPrev')?.addEventListener('click',()=>{dashTourStep=Math.max(0,dashTourStep-1);renderDashboardTourStep();});
  host.querySelector('#cxDashTourNext')?.addEventListener('click',()=>{if(isLast)closeDashboardTour(true);else{dashTourStep++;renderDashboardTourStep();}});
  host.querySelector('#cxDashTourSkip')?.addEventListener('click',()=>closeDashboardTour(false));
  if(!dashTourResizeBound){
    dashTourResizeBound=true;
    window.addEventListener('resize',positionDashboardTour,{passive:true});
    window.addEventListener('scroll',positionDashboardTour,{passive:true});
    document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&document.getElementById('cxDashTourHost'))closeDashboardTour(false);});
  }
}
function startDashboardTour(fromReplay=false){
  if(!currentUser)return;
  if(state.page!=='overview'||state.overviewTab!=='summary'){
    state.page='overview';
    state.overviewTab='summary';
    render();
  }
  dashTourStep=0;
  setTimeout(()=>renderDashboardTourStep(),fromReplay?120:420);
}
function maybeStartNewUserDashboardTour(){
  if(state.dashTourAutoChecked||!currentUser||state.page!=='overview')return;
  if($('#modalHost .modal')||document.getElementById('cxDashTourHost'))return;
  let done=false,pending=false;
  try{
    done=localStorage.getItem(`cx_dashboard_tour_done_${currentUser.id}`)==='1';
    pending=localStorage.getItem('cx_pending_new_user_tour')==='1';
  }catch{}
  const createdMs=currentUser.createdAt?Date.parse(currentUser.createdAt):NaN;
  const isFresh=!Number.isNaN(createdMs)&&(Date.now()-createdMs)<24*60*60*1000;
  state.dashTourAutoChecked=true;
  if(!done&&(pending||isFresh)){
    startDashboardTour(false);
  }
}

// Keep this single-page app from navigating away on an unhandled form submit.
// Capture-phase preventDefault does not stop the form's own submit handlers.
document.addEventListener('submit',e=>{if(e.target instanceof HTMLFormElement)e.preventDefault();},true);
// Global delegated actions for elements created inside modal or landing sections.
document.addEventListener('submit',e=>{if(e.target?.id==='creatorNotificationForm'){e.preventDefault();if(e.target.reportValidity())publishCreatorNotification(e.target);return;}if(e.target?.id==='priceAlertForm'){e.preventDefault();const d=Object.fromEntries(new FormData(e.target));const id=state.selectedMarket;const m=markets.find(x=>x.id===id);if(!m)return;priceAlerts.unshift({id:'pa-'+Date.now(),userId:currentUser.id,marketId:id,outcome:d.outcome,direction:d.direction,target:Number(d.target),active:true,createdAt:today()});write(PRICE_ALERTS_KEY,priceAlerts);logActivity('Price alert created',`${m.title} · ${d.outcome} ${d.direction} ${d.target}%`);closeModal();render();toast('Price alert saved.');return;}if(e.target?.id==='marketReportForm'){e.preventDefault();const detail=new FormData(e.target).get('detail'),id=state.selectedMarket,m=markets.find(x=>x.id===id);if(!m)return;disputes.unshift({id:'DSP-'+Date.now().toString(36).toUpperCase(),userId:currentUser.id,userName:currentUser.name,type:'Market resolution',reference:id,detail:String(detail),status:'Open',createdAt:today()});write(DISPUTES_KEY,disputes);logActivity('Market issue reported',`${m.title} · ${detail}`);closeModal();toast('Market report submitted to support.');}});
document.addEventListener('change',e=>{
 const overviewSelect=e.target.closest('[data-overview-market-select]');
 if(overviewSelect){if(!isAdmin())return;state.overviewMarketId=overviewSelect.value;write(OVERVIEW_MARKET_KEY,state.overviewMarketId);render();return;}
});
document.addEventListener('click',e=>{
 const qFilterBtn=e.target.closest('[data-quick-filter]');if(qFilterBtn){const k=qFilterBtn.dataset.quickFilter;state.quickFilter=state.quickFilter===k?'':k;render();return;}
 const shareBtn=e.target.closest('[data-share-market]');if(shareBtn){e.preventDefault();e.stopPropagation();const id=shareBtn.dataset.shareMarket;const url=`${location.origin}${location.pathname}?market=${encodeURIComponent(id)}`;if(navigator.clipboard?.writeText){navigator.clipboard.writeText(url).then(()=>toast('Market link copied.')).catch(()=>toast(url));}else toast(url);return;}
 const simBtn=e.target.closest('[data-sim-shares]');if(simBtn){const sh=Number(simBtn.dataset.simShares)||25;state.simShares=sh;const box=simBtn.closest('.cx-payout-sim');if(box){const price=Number(box.dataset.simPrice||50);const cost=sh*price,payout=sh*100;box.querySelectorAll('[data-sim-shares]').forEach(b=>b.classList.toggle('active',Number(b.dataset.simShares)===sh));const cEl=box.querySelector('[data-sim-cost]'),pEl=box.querySelector('[data-sim-payout]'),rEl=box.querySelector('[data-sim-profit]');if(cEl)cEl.textContent=money(cost);if(pEl)pEl.textContent=money(payout);if(rEl)rEl.textContent=`+${money(payout-cost)}`;}return;}
 const dlReceipt=e.target.closest('[data-download-receipt]');if(dlReceipt){downloadReceiptPng(dlReceipt.dataset.downloadReceipt);return;}
 const openBracket=e.target.closest('[data-open-bracket]');if(openBracket){openDebateBracketModal();return;}
 const bracketMatch=e.target.closest('[data-bracket-match]');if(bracketMatch){const q=bracketMatch.dataset.bracketMatch.toLowerCase();const found=markets.find(m=>m.title.toLowerCase().includes(q));if(found){closeModal();marketDetailModal(found.id);}else{closeModal();state.search=q;go('markets');}return;}
 const cmdGo=e.target.closest('[data-cmd-go]');if(cmdGo){closeModal();const v=cmdGo.dataset.cmdGo;if(v.startsWith('market:')){marketDetailModal(v.slice(7));}else if(v==='action:theme'){handleAction('theme');}else if(v==='action:deposit'){handleAction('deposit');}else if(v==='action:bracket'){openDebateBracketModal();}else{go(v);}return;}
 const dismissOb=e.target.closest('[data-dismiss-onboarding]');if(dismissOb){state.hideOnboarding=true;render();return;}
 const obStepBtn=e.target.closest('[data-ob-step]');if(obStepBtn){openOnboardingStepModal(obStepBtn.dataset.obStep);return;}
 const oTabBtn=e.target.closest('[data-overview-tab]');if(oTabBtn){state.overviewTab=oTabBtn.dataset.overviewTab;render();return;}
 const wTabBtn=e.target.closest('[data-wallet-tab]');if(wTabBtn){state.walletTab=wTabBtn.dataset.walletTab;render();return;}
 const posFilterBtn=e.target.closest('[data-pos-filter]');if(posFilterBtn){state.posFilter=posFilterBtn.dataset.posFilter;render();return;}
 const userStatus=e.target.closest('[data-user-status]');if(userStatus){setUserStatus(userStatus.dataset.userId,userStatus.dataset.userStatus);return;}const setAlert=e.target.closest('[data-set-alert]');if(setAlert){setPriceAlertModal(setAlert.dataset.setAlert);return;}const reportMarket=e.target.closest('[data-report-market]');if(reportMarket){reportMarketModal(reportMarket.dataset.reportMarket);return;}
 const chartRange=e.target.closest('[data-chart-range]');if(chartRange){state.marketChartRange=chartRange.dataset.chartRange;marketDetailModal(chartRange.dataset.chartMarket,true);return;}
 const inAppAnchor=e.target.closest('a[href^="#"]');if(inAppAnchor&&!inAppAnchor.matches('[data-page],[data-scroll],[data-action]'))e.preventDefault();
 const watch=e.target.closest('[data-watch-toggle]');if(watch){e.preventDefault();e.stopPropagation();const id=watch.dataset.watchToggle;const list=userWatchlist();const removing=list.includes(id);watchlists[currentUser.id]=removing?list.filter(x=>x!==id):[...list,id];write(WATCHLIST_KEY,watchlists);if($('#modalHost .market-detail-modal'))marketDetailModal(id);else render();toast(removing?'Removed from watchlist.':'Added to watchlist.');return;}
 const marketOp=e.target.closest('[data-market-op]');if(marketOp){marketAdminAction(marketOp.dataset.marketOp,marketOp.dataset.marketId);return;}const receipt=e.target.closest('[data-receipt]');if(receipt){receiptModal(receipt.dataset.receipt);return;}const adminJump=e.target.closest('[data-admin-jump]');if(adminJump){document.getElementById(adminJump.dataset.adminJump)?.scrollIntoView({behavior:'smooth',block:'start'});return;}const notifTab=e.target.closest('[data-notif-filter]');if(notifTab){state.notifFilter=notifTab.dataset.notifFilter||'all';render();return;}const wdHistTab=e.target.closest('[data-admin-wd-hist-filter]');if(wdHistTab){state.adminWdHistFilter=wdHistTab.dataset.adminWdHistFilter||'All';render();return;}const pick=e.target.closest('[data-pick]');if(pick){addPick(pick.dataset.marketId,pick.dataset.pick);return;}
 const action=e.target.closest('[data-action]');if(action&&(action.closest('#modalHost')||!action.closest('.app-shell'))){handleAction(action.dataset.action);return;}
 const page=e.target.closest('[data-page]');if(page&&page.closest('#modalHost')){go(page.dataset.page);closeModal();return;}if(page&&!page.closest('.app-shell')){e.preventDefault();go(page.dataset.page);return;}
 const scroll=e.target.closest('[data-scroll]');if(scroll){e.preventDefault();$('#landingMobile')?.classList.remove('open');document.getElementById(scroll.dataset.scroll)?.scrollIntoView({behavior:'smooth'});return;}
 const deleteMarket=e.target.closest('[data-delete-market]');if(deleteMarket){markets=markets.filter(m=>m.id!==deleteMarket.dataset.deleteMarket);persist();closeModal();render();}
 if(e.target.matches('[data-close-modal]'))closeModal();
});
// Theme and current session initialisation.
if(currentUser){const saved=users.find(u=>u.id===currentUser.id);if(saved){currentUser={...saved};delete currentUser.passHash;}if(isSuperAdmin(currentUser)){currentUser.creatorAccess=true;currentUser.adminAccess=true;currentUser.adminRole='Super Admin';}if(normalizeEmail(currentUser.email)==='adekunlemichael2008@gmail.com'){currentUser.adminAccess=false;currentUser.adminRole='';currentUser.creatorAccess=false;}}
function openDebateBracketModal(){
  const hallClashes=[
    {id:'Hall Debate Clash 1',a:'UK A,B,E',b:'Old NEEDS A,B Female',next:'Top 4 Semi-Final'},
    {id:'Hall Debate Clash 2',a:'UK C,D',b:'New NEEDS C Female',next:'Top 4 Semi-Final'},
    {id:'Hall Debate Clash 3',a:'UK Extension 1,2',b:'Marble A,B',next:'Top 4 Semi-Final'},
    {id:'Hall Debate Clash 4',a:'Needs A,B',b:'Marble C,D',next:'Top 4 Semi-Final'},
    {id:'Hall Debate Clash 5',a:'Needs C,D,E',b:'Iyat A,B,C',next:'Top 4 Semi-Final'}
  ];
  const findHallM=c=>markets.find(m=>m.title.toLowerCase().includes(c.id.toLowerCase())||m.title.toLowerCase().includes(c.a.toLowerCase()));
  const champM=markets.find(m=>m.title.toLowerCase().includes('which hostel hall will win'));
  const advColleges=['COLCOMPS','COLFHEC','COLBIOS','COLVET','COLENG (Defending Champion)'];
  const r2M=markets.find(m=>/collegiate debate/i.test(m.title||'')&&m.status==='Open');
  modal(`<div class="cx-market-modal-head"><div class="cx-admin-modal-icon">${icon('crown',20)}</div><div><div class="eyebrow">FUNAABSU LITERARY WEEK 2026 · BEYOND BORDERS, BEYOND BALLOTS</div><h2>Debate Bracket &amp; Next Round</h2><p>Collegiate Round 1 results are published. Advancing colleges &amp; Hostel Halls fixtures below.</p></div></div>
  <div class="panel" style="margin-bottom:14px"><div class="eyebrow">COLLEGIATE DEBATE · NEXT ROUND COLLEGES</div><div style="display:flex;gap:7px;flex-wrap:wrap;margin:8px 0">${advColleges.map(c=>`<span class="cx-cat-pill">${icon('trophy',12)} ${esc(c)}</span>`).join('')}</div>${r2M?`<button type="button" class="btn" style="margin-top:6px" data-market="${esc(r2M.id)}">Trade Next Round Winner ${icon('arrow',14)}</button>`:''}</div>
  <div class="cx-bracket-grid">
    <div class="cx-bracket-col">
      <div class="eyebrow">HALL FIXTURES · VERBAL CLASHES</div>
      ${hallClashes.map(c=>{const m=findHallM(c);const p0=m?.outcomes?.[0]?.probability??m?.outcomes?.[0]?.price;const p1=m?.outcomes?.[1]?.probability??m?.outcomes?.[1]?.price;return `<button type="button" class="cx-bracket-card" ${m?`data-market="${esc(m.id)}"`:''}><div class="cx-bracket-top"><span>${esc(c.id)}</span>${p0?`<b>${p0}% / ${p1}%</b>`:'<small>Fixture</small>'}</div><strong>${esc(c.a)} <em>vs</em> ${esc(c.b)}</strong><small>${esc(c.next)}</small></button>`;}).join('')}
    </div>
    <div class="cx-bracket-col">
      <div class="eyebrow">SEMI-FINALS &amp; GRAND FINAL</div>
      <div class="cx-bracket-card is-static"><div class="cx-bracket-top"><span>FORMAT</span></div><strong>Top 4 Highest-Point Halls</strong><small>Qualify for Semi-Finals (Winner 1–4)</small></div>
      <div class="cx-bracket-card is-static"><div class="cx-bracket-top"><span>GRAND FINAL</span></div><strong>Winner 5 <em>vs</em> Winner 6</strong><small>Office of the General Secretary · Literary &amp; Debating Society</small></div>
      <button type="button" class="cx-bracket-card is-champ" ${champM?`data-market="${esc(champM.id)}"`:''}><div class="cx-bracket-top"><span>OVERALL CHAMPION</span><b>₦95 POOL</b></div><strong>10 Hostel Halls · ₦9.50 / share</strong><small>Tap to back your winning hall</small></button>
    </div>
  </div>
  <div class="form-actions"><button class="btn" data-action="close-modal">Close</button></div>`,'cx-creator-modal');
  $$('#modalHost [data-market]').forEach(el=>el.addEventListener('click',()=>marketDetailModal(el.dataset.market)));
}
function openCommandPalette(){
  const items=[
    {label:'Overview Terminal',sub:'Dashboard & live ticker',go:'overview'},
    {label:'Explore Markets',sub:'Browse all open markets',go:'markets'},
    {label:'Collegiate Debate Bracket',sub:'View Round 1 fixtures',go:'action:bracket'},
    {label:'My Positions',sub:'Portfolio & P&L',go:'positions'},
    {label:'Wallet & Receipts',sub:'Balance, deposits & history',go:'wallet'},
    {label:'Toggle Light / Dark Theme',sub:'Shortcut: T',go:'action:theme'},
    {label:'Add Funds (Deposit)',sub:'Fund CampusX wallet',go:'action:deposit'},
    ...(isAdmin()?[{label:'Admin Console',sub:'Manage markets & settlements',go:'admin'}]:[]),
    ...markets.filter(m=>m.status==='Open').slice(0,12).map(m=>({label:m.title,sub:`${m.category} · ${m.outcomes?.[0]?.price??50}% YES`,go:`market:${m.id}`}))
  ];
  const renderList=q=>items.filter(i=>`${i.label} ${i.sub}`.toLowerCase().includes(q.toLowerCase())).slice(0,10).map(i=>`<button type="button" class="cx-cmd-item" data-cmd-go="${esc(i.go)}"><strong>${esc(i.label)}</strong><small>${esc(i.sub)}</small></button>`).join('')||'<div class="terminal-empty">No matching commands or markets.</div>';
  modal(`<div class="cx-cmd-wrap"><div class="eyebrow">COMMAND PALETTE · CTRL+K</div><input id="cxCmdInput" class="cx-cmd-input" placeholder="Type a market, page, or action…" autocomplete="off"><div class="cx-cmd-list" id="cxCmdList">${renderList('')}</div></div>`,'cx-cmd-modal');
  const inp=$('#cxCmdInput'),list=$('#cxCmdList');
  if(inp){inp.focus();inp.addEventListener('input',()=>{if(list)list.innerHTML=renderList(inp.value);});}
}
users.forEach(u=>{if(normalizeEmail(u.email)==='adekunlemichael2008@gmail.com'){u.adminAccess=false;u.adminRole='';u.creatorAccess=false;}});
render();
(function(){
  const scrubChart=(ev)=>{
    const box=ev.target?.closest?.('[data-chart-values]');
    if(!box)return;
    let vals=[];try{vals=JSON.parse(box.dataset.chartValues||'[]');}catch{}
    if(!vals.length)return;
    const series=vals.length===1?[vals[0],vals[0]]:vals.map(v=>Number(v)||50);
    const rect=box.getBoundingClientRect();
    const clientX=ev.touches?.[0]?.clientX??ev.clientX;
    if(!Number.isFinite(clientX)||!rect.width)return;
    const w=640,h=206,lPad=10,rPad=56,tPad=26,bPad=16,plotW=w-lPad-rPad,plotH=h-tPad-bPad;
    const xSvg=Math.max(lPad,Math.min(w-rPad,((clientX-rect.left)/rect.width)*w));
    const plotRatio=(xSvg-lPad)/plotW;
    const idx=Math.max(0,Math.min(series.length-1,Math.round(plotRatio*(series.length-1))));
    const lo=Math.max(0,Math.min(...series)-4),hi=Math.min(100,Math.max(...series)+4),span=Math.max(1,hi-lo);
    const ptX=lPad+idx*plotW/Math.max(1,series.length-1);
    const ptY=tPad+plotH-((series[idx]-lo)/span)*plotH;
    const leftPct=(ptX/w)*100,topPct=(ptY/h)*100;
    let tip=box.querySelector('.cx-chart-tip');
    if(!tip){tip=document.createElement('div');tip.className='cx-chart-tip';box.appendChild(tip);}
    let hair=box.querySelector('.cx-chart-crosshair');
    if(!hair){hair=document.createElement('div');hair.className='cx-chart-crosshair';box.appendChild(hair);}
    let dot=box.querySelector('.cx-chart-snap-dot');
    if(!dot){dot=document.createElement('div');dot.className='cx-chart-snap-dot';box.appendChild(dot);}
    hair.style.left=`${leftPct}%`;
    dot.style.left=`${leftPct}%`;
    dot.style.top=`${topPct}%`;
    tip.style.left=`${Math.max(16,Math.min(82,leftPct))}%`;
    const delta=Math.round(series[idx]-series[0]);
    tip.innerHTML=`<b>₦${Math.round(series[idx])}</b> · ${Math.round(series[idx])}% <span class="${delta>=0?'up':'down'}">${delta>=0?'+':''}${delta} pts</span>`;
  };
  const hideChartScrub=(ev)=>{
    const box=ev.target?.closest?.('[data-chart-values]');
    if(!box)return;
    box.querySelectorAll('.cx-chart-tip,.cx-chart-crosshair,.cx-chart-snap-dot').forEach(el=>{el.style.opacity='';});
  };
  document.addEventListener('mousemove',scrubChart);
  document.addEventListener('touchmove',scrubChart,{passive:true});
  document.addEventListener('touchend',hideChartScrub,{passive:true});
  (function initPullToRefresh(){
    let startY=0,pullDy=0,active=false,busy=false;
    const ensureEl=()=>{
      let el=document.getElementById('cxPullRefresh');
      if(!el){
        el=document.createElement('div');
        el.id='cxPullRefresh';
        el.className='cx-pull-refresh';
        el.innerHTML='<div class="cx-pull-pill"><span class="cx-pull-logo-wrap"><i class="cx-pull-ring"></i><img src="assets/campusx.svg" alt="" class="cx-pull-logo"></span><span class="cx-pull-label">Pull to refresh</span></div>';
        document.body.appendChild(el);
      }
      return el;
    };
    document.addEventListener('touchstart',ev=>{
      if(busy||ev.touches.length!==1)return;
      if(window.scrollY>2||$('#modalHost .modal-backdrop')||ev.target?.closest?.('[data-chart-values],.cx-tape-track,#slipPanel,.cx-mob-ob'))return;
      startY=ev.touches[0].clientY;pullDy=0;active=true;
    },{passive:true});
    document.addEventListener('touchmove',ev=>{
      if(!active||busy||ev.touches.length!==1)return;
      const raw=ev.touches[0].clientY-startY;
      if(raw<=8||window.scrollY>2){
        if(pullDy>0){pullDy=0;const el=document.getElementById('cxPullRefresh');if(el){el.classList.remove('is-visible','is-ready');el.style.setProperty('--pull-y','0px');}}
        return;
      }
      if(ev.cancelable)ev.preventDefault();
      pullDy=Math.min(104,raw*0.52);
      const el=ensureEl();
      el.classList.add('is-visible');
      el.classList.toggle('is-ready',pullDy>=44);
      el.style.setProperty('--pull-y',`${Math.round(pullDy)}px`);
      const logo=el.querySelector('.cx-pull-logo');
      if(logo)logo.style.transform=`rotate(${Math.round(pullDy*2.8)}deg)`;
      const lbl=el.querySelector('.cx-pull-label');
      if(lbl)lbl.textContent=pullDy>=44?'Release to refresh':'Pull to refresh';
    },{passive:false});
    const endPull=async()=>{
      if(!active||busy)return;
      active=false;
      const el=document.getElementById('cxPullRefresh');
      if(!el)return;
      if(pullDy>=44){
        busy=true;
        el.classList.add('is-refreshing');
        el.classList.remove('is-ready');
        el.style.setProperty('--pull-y','56px');
        const lbl=el.querySelector('.cx-pull-label');
        if(lbl)lbl.textContent='Refreshing…';
        const minWait=new Promise(r=>setTimeout(r,320));
        const maxWait=new Promise(r=>setTimeout(r,750));
        try{
          if(typeof window.__cxPullRefreshSync==='function'){
            await Promise.all([Promise.race([window.__cxPullRefreshSync(),maxWait]),minWait]);
          }else{
            await minWait;
            render();
          }
        }finally{
          el.classList.remove('is-visible','is-refreshing','is-ready');
          el.style.setProperty('--pull-y','0px');
          busy=false;pullDy=0;
        }
      }else{
        el.classList.remove('is-visible','is-ready');
        el.style.setProperty('--pull-y','0px');
        pullDy=0;
      }
    };
    document.addEventListener('touchend',endPull,{passive:true});
    document.addEventListener('touchcancel',endPull,{passive:true});
  })();
  document.addEventListener('keydown',ev=>{
    const tag=document.activeElement?.tagName;
    const typing=tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||document.activeElement?.isContentEditable;
    if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){
      ev.preventDefault();
      openCommandPalette();
      return;
    }
    if(ev.key==='Escape'){
      if($('#modalHost .modal-backdrop')){closeModal();return;}
      if(state.slipOpen){state.slipOpen=false;render();return;}
    }
    if(typing)return;
    if(ev.key==='/'){
      ev.preventDefault();
      const s=$('#marketSearch');
      if(s){s.focus();s.select();}else{go('markets');setTimeout(()=>$('#marketSearch')?.focus(),80);}
    }else if((ev.key==='t'||ev.key==='T')&&!ev.ctrlKey&&!ev.metaKey&&!ev.altKey){
      handleAction('theme');
    }
  });
  const params=new URLSearchParams(location.search);
  const sharedId=params.get('market');
  if(sharedId){setTimeout(()=>{if(markets.some(m=>m.id===sharedId))marketDetailModal(sharedId);},400);}

  // Interactive Chart Crosshair Scrubber & Mode Switcher
  function scrubAdvChart(wrap,clientX){
    try{
      const series=JSON.parse(wrap.dataset.series||'[]');
      if(!series.length)return;
      const rect=wrap.getBoundingClientRect();
      const lPad=Number(wrap.dataset.lpad||10),rPad=Number(wrap.dataset.rpad||58),tPad=Number(wrap.dataset.tpad||28),bPad=Number(wrap.dataset.bpad||22);
      const w=Number(wrap.dataset.w||640),h=Number(wrap.dataset.h||228),lo=Number(wrap.dataset.lo||0),span=Number(wrap.dataset.span||100);
      const plotW=w-lPad-rPad,plotH=h-tPad-bPad;
      const svgX=((clientX-rect.left)/Math.max(1,rect.width))*w;
      const ratio=Math.max(0,Math.min(1,(svgX-lPad)/Math.max(1,plotW)));
      const idx=Math.round(ratio*(series.length-1));
      const val=Number(series[idx]||50);
      const prev=Number(series[Math.max(0,idx-1)]||val);
      const chg=val-prev;
      const px=lPad+idx*plotW/Math.max(1,series.length-1);
      const py=tPad+plotH-((val-lo)/span)*plotH;
      const vLine=wrap.querySelector('.cx-xhair-v'),hLine=wrap.querySelector('.cx-xhair-h'),dot=wrap.querySelector('.cx-xhair-dot'),hud=wrap.querySelector('.cx-chart-hud');
      if(vLine){vLine.setAttribute('x1',px.toFixed(1));vLine.setAttribute('x2',px.toFixed(1));vLine.setAttribute('visibility','visible');}
      if(hLine){hLine.setAttribute('y1',py.toFixed(1));hLine.setAttribute('y2',py.toFixed(1));hLine.setAttribute('visibility','visible');}
      if(dot){dot.setAttribute('cx',px.toFixed(1));dot.setAttribute('cy',py.toFixed(1));dot.setAttribute('visibility','visible');}
      if(hud){
        hud.hidden=false;
        hud.style.left=Math.min(78,Math.max(4,(px/w)*100))+'%';
        hud.innerHTML=`<b>₦${Math.round(val)}</b><small class="${chg>=0?'up':'down'}">${chg>=0?'+':''}${chg.toFixed(1)} pts · Step ${idx+1}/${series.length}</small>`;
      }
    }catch{}
  }
  function hideAdvChartScrub(wrap){
    wrap.querySelectorAll('.cx-xhair-v,.cx-xhair-h,.cx-xhair-dot').forEach(el=>el.setAttribute('visibility','hidden'));
    const hud=wrap.querySelector('.cx-chart-hud');if(hud)hud.hidden=true;
  }
  document.addEventListener('mousemove',e=>{const w=e.target.closest?.('[data-cx-chart]');if(w)scrubAdvChart(w,e.clientX);});
  document.addEventListener('mouseleave',e=>{const w=e.target.closest?.('[data-cx-chart]');if(w)hideAdvChartScrub(w);},true);
  document.addEventListener('touchmove',e=>{const w=e.target.closest?.('[data-cx-chart]');if(w&&e.touches[0])scrubAdvChart(w,e.touches[0].clientX);},{passive:true});
  document.addEventListener('touchend',e=>{const w=e.target.closest?.('[data-cx-chart]');if(w)hideAdvChartScrub(w);},{passive:true});

  document.addEventListener('click',async e=>{
    const testPushBtn=e.target.closest?.('[data-test-admin-push]');
    if(testPushBtn&&isAdmin()){
      if(typeof window.__cxTestAdminPush==='function'){
        testPushBtn.disabled=true;
        try{await window.__cxTestAdminPush();toast('Test push alert sent to your device!');}
        catch(err){toast(err.message||'Could not send test alert.');}
        finally{testPushBtn.disabled=false;}
      }
      return;
    }
    const userPushBtn=e.target.closest?.('[data-enable-user-push]');
    if(userPushBtn){
      if(typeof window.__cxEnableUserPush==='function'){
        userPushBtn.disabled=true;
        try{await window.__cxEnableUserPush();toast('Device push alerts enabled!');render();}
        catch(err){toast(err.message||'Could not enable device alerts.');userPushBtn.disabled=false;}
      }
      return;
    }
    const delBenBtn=e.target.closest?.('[data-delete-beneficiary]');
    if(delBenBtn&&currentUser){
      const bid=delBenBtn.dataset.deleteBeneficiary;
      if(typeof window.__cxDeleteBeneficiary==='function'){
        try{await window.__cxDeleteBeneficiary(bid);}catch{}
      }
      if(typeof savedBeneficiaries!=='undefined'&&Array.isArray(savedBeneficiaries[currentUser.id])){
        savedBeneficiaries[currentUser.id]=savedBeneficiaries[currentUser.id].filter(b=>String(b.id)!==String(bid));
        if(typeof write==='function'&&typeof BENEFICIARIES_KEY!=='undefined')write(BENEFICIARIES_KEY,savedBeneficiaries);
      }
      toast('Saved bank account removed.');
      render();
      return;
    }
    const wdModeBtn=e.target.closest?.('[data-toggle-wd-mode]');
    if(wdModeBtn&&isAdmin()){
      const nextMode=window.__cxWithdrawalMode==='MANUAL'?'SQUAD_AUTO':'MANUAL';
      if(typeof window.__cxToggleWithdrawalMode==='function'){
        try{await window.__cxToggleWithdrawalMode(nextMode);toast(nextMode==='MANUAL'?'Switched to Semi-Auto Manual Only mode.':'Switched to SquadCo Auto-Payout (with Manual Fallback)!');}
        catch(err){toast(err?.message||'Could not switch withdrawal mode.');}
      }
      return;
    }
    const freezeBtn=e.target.closest?.('[data-toggle-wd-freeze]');
    if(freezeBtn&&isAdmin()){
      const currentlyFrozen=Boolean(window.__cxWithdrawalFreeze?.frozen);
      const msg=currentlyFrozen?'':(prompt('Optional maintenance message for users:','Withdrawals are temporarily paused for scheduled bank maintenance.')||'');
      if(typeof window.__cxToggleWithdrawalFreeze==='function'){
        try{await window.__cxToggleWithdrawalFreeze(!currentlyFrozen,msg);toast(!currentlyFrozen?'Withdrawals paused for maintenance.':'Withdrawals resumed!');}
        catch(err){toast(err?.message||'Could not toggle withdrawal freeze.');}
      }
      return;
    }
    const buyMoreBtn=e.target.closest?.('[data-buy-more-market]');
    if(buyMoreBtn){
      const mid=buyMoreBtn.dataset.buyMoreMarket,pick=buyMoreBtn.dataset.pick;
      const m=markets.find(x=>x.id===mid);
      if(m){addToSlip(m,pick);state.slipOpen=true;state.page='markets';render();}
      return;
    }
    const tplBtn=e.target.closest?.('[data-market-tpl]');
    if(tplBtn){
      const f=$('#newMarketForm');
      if(f){
        const k=tplBtn.dataset.marketTpl;
        if(k==='football'){
          f.elements.category.value='Sports';f.elements.category.dispatchEvent(new Event('change'));
          f.elements.title.value='Who will win the Inter-College Football Match?';
          f.elements.outcomes.value='Home Win, Draw, Away Win';f.elements.prices.value='45, 25, 30';
          f.elements.description.value='90 minutes + added time result for the inter-college fixture.';
          f.elements.rules.value='Resolves to the official 90-minute match outcome (excluding penalties unless specified).';
          f.elements.source.value='FUNAAB Sports Directorate official match sheet';
        }else if(k==='election'){
          f.elements.category.value='Elections';f.elements.category.dispatchEvent(new Event('change'));
          f.elements.title.value='Who will win the SUG Presidential Election?';
          f.elements.candidates.value='Candidate A, Candidate B, Candidate C';f.elements.candidatePrices.value='45, 35, 20';
          f.elements.description.value='Student Union Government presidential race.';
          f.elements.rules.value='Resolves to the candidate officially declared winner by the university electoral committee.';
          f.elements.source.value='Official FUNAABSU Electoral Commission release';
        }else if(k==='debate'){
          f.elements.category.value='Academic';f.elements.category.dispatchEvent(new Event('change'));
          f.elements.title.value='Which college will advance in the Collegiate Debate?';
          f.elements.outcomes.value='COLENG, COLCOMPS';f.elements.prices.value='55, 45';
          f.elements.description.value='FUNAABSU Literary & Debating Society collegiate fixture.';
          f.elements.rules.value='Resolves to the college officially declared winner by the judges panel.';
          f.elements.source.value='FUNAABSU Literary & Debating Society';
        }
        toast('Template applied!');
      }
      return;
    }
    const checkinBtn=e.target.closest?.('[data-daily-checkin]');
    if(checkinBtn){
      if(typeof window.__cxDailyCheckIn==='function'){
        checkinBtn.disabled=true;
        try{
          const res=await window.__cxDailyCheckIn();
          toast(res?.alreadyCheckedIn?`Day ${res.streakDays} streak active!`:`Day ${res?.streakDays||1} check-in claimed (+₦${res?.rewardNgn||50} points)!`);
        }catch(err){toast(err.message||'Could not claim check-in.');checkinBtn.disabled=false;}
      }
      return;
    }
    const pwaInstBtn=e.target.closest?.('[data-pwa-install-btn]');
    if(pwaInstBtn&&window.__cxInstallPrompt){
      try{await window.__cxInstallPrompt.prompt();window.__cxInstallPrompt=null;render();}catch{}
      return;
    }
    const ledgerFilterBtn=e.target.closest?.('[data-admin-ledger-filter]');
    if(ledgerFilterBtn&&isAdmin()){
      state.adminLedgerFilter=ledgerFilterBtn.dataset.adminLedgerFilter||'All';
      render();
      return;
    }
    const expWdHistBtn=e.target.closest?.('[data-export-wd-history]');
    if(expWdHistBtn&&isAdmin()){
      const isPend=t=>['pending','pending admin approval','pending account verification'].includes(String(t.status||'').toLowerCase());
      const rows=transactions.filter(t=>t.type==='Withdrawal'&&!isPend(t));
      const cols=['reference','userName','userEmail','bank','accountNumber','amount','fee','status','bankTransferReference','createdAt'];
      const csv=[cols.join(','),...rows.map(t=>cols.map(k=>`"${String(t[k]??'').replace(/"/g,'""')}"`).join(','))].join('\n');
      const a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);a.download='campusx-withdrawal-histories.csv';a.click();
      toast('Withdrawal history CSV exported.');
      return;
    }
    const pushBtn=e.target.closest?.('[data-enable-admin-push]');
    if(pushBtn&&isAdmin()){
      if(typeof window.__cxEnableAdminPush==='function'){
        pushBtn.disabled=true;
        try{await window.__cxEnableAdminPush();toast('Device push alerts enabled for withdrawal requests!');render();}
        catch(err){toast(err.message||'Could not enable device alerts.');pushBtn.disabled=false;}
      }
      return;
    }
    const modeBtn=e.target.closest?.('[data-chart-mode]');
    if(modeBtn){state.chartMode=modeBtn.dataset.chartMode;render();return;}
    const bulkBtn=e.target.closest?.('[data-bulk-market-status]');
    if(bulkBtn&&isAdmin()){
      const target=bulkBtn.dataset.bulkMarketStatus;
      const fromStatus=target==='PAUSED'?'Open':'Paused';
      const ids=markets.filter(m=>m.status===fromStatus&&/^[0-9a-f-]{36}$/i.test(m.id)).map(m=>m.id);
      if(!ids.length){toast(`No ${fromStatus.toLowerCase()} markets to update.`);return;}
      if(!confirm(`${target==='PAUSED'?'Pause':'Resume'} all ${ids.length} ${fromStatus.toLowerCase()} markets?`))return;
      if(typeof window.__cxBulkMarketStatus==='function'){
        try{await window.__cxBulkMarketStatus(ids,target);toast(`${ids.length} markets updated to ${target}.`);}
        catch(err){toast(err.message||'Bulk update failed');}
      }
    }
  });

  // Offline / Reconnect Status Pill
  const netPill=document.createElement('div');
  netPill.className='cx-net-pill';
  netPill.hidden=true;
  document.body.appendChild(netPill);
  window.addEventListener('offline',()=>{netPill.textContent='Offline — waiting for connection…';netPill.className='cx-net-pill is-off';netPill.hidden=false;});
  window.addEventListener('online',()=>{netPill.textContent='Back online · Synced';netPill.className='cx-net-pill is-on';netPill.hidden=false;setTimeout(()=>{netPill.hidden=true;},2600);});

  // 1-Tap Back to Top Pill
  const topBtn=document.createElement('button');
  topBtn.type='button';
  topBtn.className='cx-back-top';
  topBtn.setAttribute('aria-label','Back to top');
  topBtn.textContent='↑ Top';
  topBtn.hidden=true;
  topBtn.addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));
  document.body.appendChild(topBtn);
  window.addEventListener('scroll',()=>{topBtn.hidden=window.scrollY<420;},{passive:true});

  // Shareable Portfolio Snapshot PNG
  document.addEventListener('click',e=>{
    const btn=e.target.closest?.('[data-share-portfolio-png]');
    if(!btn)return;
    const c=document.createElement('canvas');c.width=900;c.height=500;
    const ctx=c.getContext('2d');if(!ctx)return;
    const grad=ctx.createLinearGradient(0,0,900,500);grad.addColorStop(0,'#09131a');grad.addColorStop(1,'#0d2621');
    ctx.fillStyle=grad;ctx.fillRect(0,0,900,500);
    ctx.strokeStyle='rgba(16,185,129,0.4)';ctx.lineWidth=3;ctx.strokeRect(24,24,852,452);
    ctx.fillStyle='#10b981';ctx.font='700 22px Manrope,sans-serif';ctx.fillText('CAMPUSX EXCHANGE · PORTFOLIO SNAPSHOT',58,82);
    ctx.fillStyle='#f8fafc';ctx.font='800 34px Manrope,sans-serif';ctx.fillText('@'+(currentUser?.username||'member'),58,136);
    ctx.fillStyle='#94a3b8';ctx.font='600 18px Manrope,sans-serif';ctx.fillText('PORTFOLIO VALUE',58,210);
    ctx.fillStyle='#ffffff';ctx.font='800 64px Manrope,sans-serif';ctx.fillText('₦'+Number(btn.dataset.portVal||0).toLocaleString('en-NG'),58,278);
    const pnl=Number(btn.dataset.portPnl||0);
    ctx.fillStyle=pnl>=0?'#34d399':'#f87171';ctx.font='800 26px Manrope,sans-serif';
    ctx.fillText(`${pnl>=0?'+':'−'}₦${Math.abs(pnl).toLocaleString('en-NG')} Net P&L   ·   ${btn.dataset.portWr||0}% Win Rate   ·   🔥 ${btn.dataset.portStreak||0}W Streak`,58,348);
    ctx.fillStyle='#64748b';ctx.font='600 16px Manrope,sans-serif';ctx.fillText('Trade campus events at campusx.site',58,434);
    const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='campusx-portfolio.png';a.click();
    toast('Portfolio snapshot PNG downloaded!');
  });

  document.addEventListener('click',e=>{
    const af=e.target.closest?.('[data-act-filter]');
    if(af){state.actFilter=af.dataset.actFilter||'All';render();return;}
    const lt=e.target.closest?.('[data-lb-tab]');
    if(lt){state.lbTab=lt.dataset.lbTab||'traders';render();return;}
    const recCsv=e.target.closest?.('[data-export-recon-csv]');
    if(recCsv&&isAdmin()&&window.__cxAdminReconciliation){
      const rc=window.__cxAdminReconciliation;
      const rows=[
        ['Metric','Amount (NGN)','Count'],
        ['User Wallet Liability',Number(rc.userWalletLiabilityKobo||0)/100,''],
        ['Pending Withdrawals',Number(rc.pendingWithdrawalsKobo||0)/100,rc.pendingWithdrawalsCount||0],
        ['Approved Withdrawals',Number(rc.approvedWithdrawalsKobo||0)/100,rc.approvedWithdrawalsCount||0],
        ['Completed Withdrawals',Number(rc.completedWithdrawalsKobo||0)/100,rc.completedWithdrawalsCount||0],
        ['Completed Deposits',Number(rc.completedDepositsKobo||0)/100,rc.completedDepositsCount||0],
        ['Withdrawal Fees Earned',Number(rc.withdrawalFeesEarnedKobo||0)/100,'']
      ];
      const csv=rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
      const a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);a.download='campusx-reconciliation.csv';a.click();
      toast('Reconciliation CSV exported.');
      return;
    }
    const expCh=e.target.closest?.('[data-expand-chart]');
    if(expCh){
      const m=markets.find(x=>x.id===expCh.dataset.expandChart);
      if(!m)return;
      const hist=(m.history||[m.outcomes?.[0]?.price||50]).slice(-48);
      const col=marketTrend(m)==='down'?'#ef8b83':'#43d6a2';
      modal(`<div class="eyebrow">FULLSCREEN TERMINAL CHART</div><h2>${esc(m.title)}</h2><div style="display:flex;gap:8px;margin:10px 0"><button type="button" class="cx-chart-mode-btn ${(state.chartMode||'area')==='area'?'active':''}" onclick="state.chartMode='area';document.querySelector('#fsChartBox').innerHTML=chartSvg(${esc(JSON.stringify(hist))},'${col}')">Area + EMA</button><button type="button" class="cx-chart-mode-btn ${state.chartMode==='candles'?'active':''}" onclick="state.chartMode='candles';document.querySelector('#fsChartBox').innerHTML=chartSvg(${esc(JSON.stringify(hist))},'${col}')">Candles</button></div><div id="fsChartBox" style="height:320px;margin:10px 0">${chartSvg(hist,col)}</div><div class="form-actions"><button type="button" class="btn secondary" data-action="close-modal">Close</button></div>`,'cx-creator-modal');
    }
    const oddsBtn=e.target.closest?.('[data-odds-format]');
    if(oddsBtn){state.oddsFormat=oddsBtn.dataset.oddsFormat||'ngn';render();return;}
    const glBtn=e.target.closest?.('[data-open-glossary]');
    if(glBtn){
      modal(`<div class="eyebrow">TRADING GUIDE</div><h2>CampusX Quick Glossary</h2><div style="display:grid;gap:10px;margin:12px 0"><div class="panel"><strong>Shares (₦1 – ₦99)</strong><p style="margin:4px 0 0;font-size:13px">Each share represents a contract on an outcome. If your outcome wins, every share pays <b>₦100</b>.</p></div><div class="panel"><strong>LMSR Dynamic Pricing</strong><p style="margin:4px 0 0;font-size:13px">Prices adjust automatically with demand—buying YES pushes YES higher and NO lower.</p></div><div class="panel"><strong>Early Sell / Cashout</strong><p style="margin:4px 0 0;font-size:13px">You can sell up to 60% of your shares early at live market prices before official settlement.</p></div><div class="panel"><strong>Trading Points</strong><p style="margin:4px 0 0;font-size:13px">Referral and check-in bonuses are used for trading; profits above the bonus can be withdrawn.</p></div></div><div class="form-actions"><button type="button" class="btn" data-action="close-modal">Got it</button></div>`);
    }
    const copySlipBtn=e.target.closest?.('[data-copy-slip]');
    if(copySlipBtn&&state.slip.length){
      const totals=slipTotals();
      const lines=state.slip.map(p=>`• ${p.marketTitle}: ${p.selection} (${p.shares} sh @ ${money(currentPickPrice(p))})`);
      const txt=`📊 *My CampusX Slip*\n${lines.join('\n')}\n\nStake: ${money(totals.cost)}\nPotential Payout: ${money(totals.payout)}`;
      navigator.clipboard?.writeText(txt).then(()=>toast('Slip copied for WhatsApp!')).catch(()=>toast('Could not copy slip.'));
      triggerHaptic(12);
      return;
    }
    const flagBtn=e.target.closest?.('[data-toggle-flag-user]');
    if(flagBtn&&isAdmin()){
      const u=users.find(x=>x.id===flagBtn.dataset.toggleFlagUser);
      if(u){u.riskFlagged=!u.riskFlagged;persist();openAdminUser(u.id);toast(u.riskFlagged?'Account flagged for withdrawal review.':'Risk flag removed.');}
      return;
    }
    if(e.target.closest?.('[data-pick],[data-daily-checkin],[data-action="place-slip"],.cx-bottom-nav-btn')){triggerHaptic(10);}
    const simAddBtn=e.target.closest?.('[data-sim-add-slip]');
    if(simAddBtn){
      const mId=simAddBtn.dataset.simAddSlip,pickName=simAddBtn.dataset.simPick;
      const sh=Math.max(1,Number(state.simShares||1));
      addPick(mId,pickName);
      const item=state.slip.find(x=>x.marketId===mId);
      if(item){item.shares=sh;render();}
      return;
    }
    const txChip=e.target.closest?.('[data-tx-chip]');
    if(txChip){state.txFilter=txChip.dataset.txChip||'All';render();return;}
    const calChip=e.target.closest?.('[data-cal-filter]');
    if(calChip){state.calFilter=calChip.dataset.calFilter||'All';render();return;}
    const copyTxt=e.target.closest?.('[data-copy-text]');
    if(copyTxt){const val=copyTxt.dataset.copyText||'';navigator.clipboard?.writeText(val).then(()=>toast(`Copied ${val}`)).catch(()=>toast(val));return;}
    const flipBtn=e.target.closest?.('[data-flip-pick]');
    if(flipBtn){
      const p=state.slip.find(x=>x.marketId===flipBtn.dataset.flipPick);
      const m=p&&markets.find(x=>x.id===p.marketId);
      if(p&&m?.outcomes?.length>=2){
        const idx=m.outcomes.findIndex(o=>o.name===p.selection);
        const next=m.outcomes[(idx+1)%m.outcomes.length];
        p.selection=next.name;p.price=next.price;
        triggerHaptic(10);render();toast(`Switched to ${next.name}`);
      }
      return;
    }
    const allocBtn=e.target.closest?.('[data-slip-alloc]');
    if(allocBtn&&state.slip.length){
      const bal=Number(wallet[currentUser?.id]?.balance||0);
      const budget=(bal*Number(allocBtn.dataset.slipAlloc||0))/state.slip.length;
      state.slip.forEach(p=>{const pr=Math.max(1,currentPickPrice(p));p.shares=Math.max(1,Math.floor(budget/pr));});
      triggerHaptic(10);render();
      return;
    }
    const clrBtn=e.target.closest?.('[data-clear-input]');
    if(clrBtn){
      const inp=document.querySelector(clrBtn.dataset.clearInput);
      if(inp){inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}));inp.focus();}
      return;
    }
    const repDep=e.target.closest?.('[data-repeat-deposit]');
    if(repDep){
      const amt=Math.max(200,Number(repDep.dataset.repeatDeposit||200));
      depositModal();
      requestAnimationFrame(()=>{const inp=document.querySelector('#modalHost input[name="amount"]');if(inp){inp.value=String(amt);inp.dispatchEvent(new Event('input',{bubbles:true}));}});
      return;
    }
    const rsBtn=e.target.closest?.('[data-recent-search]');
    if(rsBtn){state.search=rsBtn.dataset.recentSearch||'';render();return;}
    const admTab=e.target.closest?.('[data-admin-tab]');
    if(admTab&&isAdmin()){state.adminTab=admTab.dataset.adminTab||'overview';render();return;}
    const retrySq=e.target.closest?.('[data-retry-squad]');
    if(retrySq&&isAdmin()){
      if(typeof window.__cxRetrySquadPayout==='function'){
        retrySq.disabled=true;
        (async()=>{
          try{const r=await window.__cxRetrySquadPayout(retrySq.dataset.retrySquad);toast(`Squad payout completed (${r?.transferCode||''})!`);}
          catch(err){toast(err?.message||'Squad retry failed — use manual transfer.');retrySq.disabled=false;}
        })();
      }
      return;
    }
  });
  document.addEventListener('change',e=>{
    if(e.target?.id==='marketSearch'){
      const q=String(e.target.value||'').trim();
      if(q.length>=2){const rec=read('cx_recent_searches_v1',[]);const next=[q,...(Array.isArray(rec)?rec.filter(x=>x!==q):[])].slice(0,4);write('cx_recent_searches_v1',next);}
    }
  });
  let ptrStartY=null,ptrReady=false;
  document.addEventListener('touchstart',e=>{
    if(state.page!=='markets'||window.scrollY>4||e.touches.length!==1)return;
    ptrStartY=e.touches[0].clientY;ptrReady=false;
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(ptrStartY==null||state.page!=='markets')return;
    const dy=e.touches[0].clientY-ptrStartY;
    if(dy>64&&window.scrollY<=4){
      ptrReady=true;
      let pill=$('#cxPullRefresh');
      if(!pill){pill=document.createElement('div');pill.id='cxPullRefresh';pill.className='cx-pull-refresh';document.body.appendChild(pill);}
      pill.textContent='↻ Release to refresh markets';
      pill.classList.add('show');
    }
  },{passive:true});
  document.addEventListener('touchend',()=>{
    const pill=$('#cxPullRefresh');
    if(ptrReady&&state.page==='markets'){
      triggerHaptic(12);
      if(pill)pill.textContent='Refreshing…';
      state.isRefreshingMarkets=true;render();
      Promise.resolve(typeof window.__cxSyncMarkets==='function'?window.__cxSyncMarkets():null).finally(()=>{
        setTimeout(()=>{state.isRefreshingMarkets=false;render();$('#cxPullRefresh')?.remove();toast('Markets refreshed');},320);
      });
    }else if(pill){pill.remove();}
    ptrStartY=null;ptrReady=false;
  },{passive:true});
})();
