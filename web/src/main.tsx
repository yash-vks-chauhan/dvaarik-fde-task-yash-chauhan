import {useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {languages, useVoice, type Language} from './voice'
import {Comparison, type ComparisonData} from './Comparison'
import {VisitCalendar, asksForDate, type DatePicker} from './VisitCalendar'
import {VisitTools,type Tools,type EditField} from './VisitTools'
import {ArrowUp,BookOpen,CalendarDays,Headphones,MessageCircle,Mic,Plus,RefreshCw,Square,Sunrise,Users,Volume2,VolumeX,Webhook,ArrowUpRight,Home} from 'lucide-react'
import './style.css'

type Info={local_voice:boolean,projects:string[],model:string,remote:boolean,protected:boolean,receipts?:boolean}
type Turn=Tools&{reply:string,language:Language,choices?:string[],model?:string,sources?:{page:number,project:string}[],action?:string,mine?:boolean,comparison?:ComparisonData,date_picker?:DatePicker}
const prompts={
 en:["Compare projects","Show 2 BHK prices","Book a site visit"],
 hi:["प्रोजेक्ट की तुलना करें","2 BHK की कीमत","साइट विज़िट बुक करें"],
 mix:["Projects compare karo","2 BHK ka price kya hai?","Visit book karo"],
 te:["ప్రాజెక్టులను పోల్చండి","2 BHK ధర ఎంత?","సైట్ సందర్శన"]
}
const welcome={
 en:"What can I help you find?",hi:"आप कैसा घर ढूँढ रहे हैं?",mix:"Kaisa ghar chahiye?",te:"ఎలాంటి ఇల్లు కావాలి?"
}
const intro={
 en:"Explore our three Hyderabad communities, compare prices or plan a visit.",
 hi:"हैदराबाद में हमारे तीन प्रोजेक्ट देखें, कीमतें जानें या साइट विज़िट बुक करें।",
 mix:"Hyderabad ke teen projects dekhiye, prices compare kijiye ya visit book kijiye.",
 te:"హైదరాబాద్‌లో మా మూడు ప్రాజెక్టులను చూడండి, ధరలు తెలుసుకోండి లేదా సందర్శన బుక్ చేసుకోండి."
}
const messageHint={
 en:"Ask about a home or a site visit…",hi:"घर या साइट विज़िट के बारे में पूछें…",
 mix:"Ghar ya site visit ke baare mein poochhein…",te:"ఇల్లు లేదా సైట్ సందర్శన గురించి అడగండి…"
}
const storage='sunrise-desk-v1'
function App(){
 const admin=location.pathname==='/admin'
 const [info,setInfo]=useState<Info>()
 useEffect(()=>{fetch('/api/info').then(r=>r.json()).then(setInfo).catch(()=>{})},[])
 return <><header><a className="brand" href="/"><Sunrise size={30}/>Sunrise Homes</a>
 <nav><a aria-current={!admin?'page':undefined} href="/"><MessageCircle/>Front desk</a>
 <a aria-current={admin?'page':undefined} href="/admin"><Users/>Admin</a></nav>
 <a className="pdf" href="/brochure.pdf" target="_blank" rel="noreferrer"><BookOpen/>Brochure <ArrowUpRight/></a></header>
 {admin?<Admin info={info}/>:<Desk localVoice={!!info?.local_voice}/>}</>
}
function Desk({localVoice}:{localVoice:boolean}){
 const [memory]=useState(()=>JSON.parse(sessionStorage.getItem(storage)||"{}"))
 const [sid,session]=useState<string>(()=>memory.sid||crypto.randomUUID())
 const [items,show]=useState<Turn[]>(memory.items||[])
 const [lang,change]=useState<Language>(memory.lang||'en')
 const [text,set]=useState(""), [busy,wait]=useState(false)
 const [error,fail]=useState("")
 const input=useRef<HTMLInputElement>(null)
 const scroll=useRef<HTMLDivElement>(null)
 const dictated=useRef(false)
 const voice=useVoice(lang,(s)=>{dictated.current=true;set(s);input.current?.focus()},localVoice)
 useEffect(()=>{sessionStorage.setItem(storage,JSON.stringify({sid,items:items.slice(-80),lang}))
 if(!scroll.current)return
 const comparison=scroll.current.querySelector('.bot:last-child :is(.comparison,.times,.properties,.visit-card)')
 if(comparison)comparison.closest('article')?.scrollIntoView({block:'nearest'})
 else scroll.current.scrollTop=scroll.current.scrollHeight},[items,sid,lang,busy])
 async function send(value:string, spoken=false, display?:string,edit?:EditField){
   const s=value.trim()
   if(!s||busy||voice.listening)return
   dictated.current=false
   fail("");voice.silence();voice.warn("");wait(true);set("")
   show(a=>[...a,{mine:true,reply:display||s,language:lang}])
   let pickingDate=false
   try{
    const r=await fetch("/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session_id:sid,message:s,language:lang,spoken,edit})})
    if(!r.ok)throw Error()
    const turn:Turn=await r.json()
    pickingDate=asksForDate(turn)||!!turn.time_picker||!!turn.visit
    show(a=>[...a,turn]);change(turn.language)
    if(voice.enabled){try{voice.speak(turn.reply,turn.language)}catch{voice.warn(voice.unavailable)}}
   }catch{dictated.current=spoken;fail("No reply received. Check your connection and try again.");set(s);show(a=>a.slice(0,-1))}
   finally{wait(false);if(pickingDate)input.current?.blur();else input.current?.focus({preventScroll:true})}
 }
 return <main className="desk">
 <div className="tools"><div><span className="dot"/>Sunrise assistant</div><div>
 <label><select disabled={busy||voice.listening} aria-label="Conversation language" value={lang} onChange={e=>change(e.target.value as Language)}>{Object.entries(languages).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
 <button className="icon" title={voice.enabled?"Mute replies":"Read replies aloud"} onClick={voice.mute}>{voice.enabled?<Volume2/>:<VolumeX/>}</button>
 <button className="icon" disabled={busy||voice.listening} title="New conversation" onClick={()=>{voice.silence();dictated.current=false;show([]);set("");session(crypto.randomUUID());fail("");voice.warn("")}}><Plus/></button>
 </div></div>
 <div className="stream" ref={scroll} aria-live="polite">
 {!items.length?<section className="welcome">
 <div className="art" aria-hidden="true"><Sunrise size={64}/></div>
 <h1>{welcome[lang]}</h1><p>{intro[lang]}</p>
 <div className="suggest">{prompts[lang].map((p,i)=><button key={p} onClick={()=>send(p)}>{[<Home/>,<BookOpen/>,<CalendarDays/>][i]}{p}</button>)}</div></section>:
 <div className="thread">{items.map((it,i)=><article key={i} className={it.mine?'buyer':'bot'}>
 {!it.mine&&<div className="by"><Sunrise/> Sunrise · {it.model}</div>}
 {it.comparison ? <>
   <Comparison data={it.comparison} language={it.language} reply={it.reply}/>
   {it.comparison.follow_up && <div>{it.comparison.follow_up}</div>}
 </> : <div className={'bubble '+(it.action||'')}>{it.visit?it.reply.split("\n").slice(0,-2).join("\n"):it.reply}</div>}
 <VisitTools turn={it} lang={it.language} active={i===items.length-1} disabled={busy||voice.listening||voice.processing} choose={(s,field)=>send(s,false,undefined,field)}/>
 {!!it.sources?.length&&<div className="sources">{it.sources.map(h=><a key={h.page} href={"/brochure.pdf#page="+h.page} target="_blank" rel="noreferrer"><BookOpen/>{h.project} · p. {h.page}</a>)}</div>}
 {i===items.length-1&&asksForDate(it)&&<VisitCalendar language={lang} picker={it.date_picker}
   disabled={busy||voice.listening||voice.processing} onPick={(date,label)=>send(date,false,label)}/>}
 {i===items.length-1&&it.choices?.map(c=><button className="chip" key={c} onClick={()=>send(c)}>{c}</button>)}
 </article>)}{busy&&<span className="thinking">{voice.thinking}</span>}</div>}
 </div>
 <footer>{(voice.warning||error||voice.status)&&<p className="voice-state" data-active={!!voice.status} role="status">{error||voice.status||voice.warning}</p>}
 <form onSubmit={e=>{e.preventDefault();send(text,dictated.current)}}>
 <button type="button" className={voice.listening?"listening":"talk"} aria-label={voice.listening?"Stop listening":"Talk"} title={localVoice?"Transcribe on this computer":"Use browser speech recognition"} disabled={busy||voice.processing} onClick={voice.toggle}>{voice.listening?<Square/>:<Mic/>}</button>
 <input aria-label="Message" ref={input} maxLength={900} value={text} readOnly={voice.listening} onChange={e=>{if(!e.target.value)dictated.current=false;set(e.target.value)}} placeholder={messageHint[lang]} />
 <button className="send" aria-label="Send message" disabled={!text.trim()||busy||voice.listening}><ArrowUp/></button></form>
 <small>{localVoice?"Local speech · ":""}Fictional demo · Use made-up contact details only</small></footer></main>
}

type Row=Record<string,string>
function Receipt({event,token}:{event:Row,token:string}){
 const [result,setResult]=useState("")
 async function check(){
  setResult("Checking delivery…")
  try{
    const id=JSON.parse(event.body).data.id
    const r=await fetch("/crm/receipts/"+encodeURIComponent(id),{headers:{Authorization:"Bearer "+token},cache:"no-store"})
    if(!r.ok)throw Error()
    const receipt=await r.json()
    if(!receipt.verified||receipt.signature!==event.signature||receipt.body!==event.body)throw Error()
    setResult("Received "+new Date(receipt.received).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST · Body and X-Signature match")
  }catch{setResult("Receipt unavailable or different. Refresh and check again.")}
 }
 return <><button onClick={check}>Verify receiver receipt</button>{result&&<p role="status">{result}</p>}</>
}
const sections={leads:{name:"Leads",icon:Users,cols:["name","phone","project","score","source","budget","location","timeline","follow_up"]},
visits:{name:"Visits",icon:CalendarDays,cols:["project","date","time","name","phone"]},
handovers:{name:"Handovers",icon:Headphones,cols:["reason","message","name","phone","project"]},
events:{name:"Webhooks",icon:Webhook,cols:["kind","status","attempts","signature","body"]}}
type Tab=keyof typeof sections
function Admin({info}:{info?:Info}){
 const [token,key]=useState(sessionStorage.getItem("staff")||"")
 const [data,load]=useState<Record<Tab,Row[]>>(),[tab,open]=useState<Tab>("leads")
 const [err,fail]=useState(""),[locked,lock]=useState(false),[show,add]=useState(false)
 async function refresh(){
  try{
    const r=await fetch("/api/admin",{headers:{Authorization:"Bearer "+token},cache:'no-store'})
    if(r.status===401){lock(true);fail(token?"Check the staff token.":"");return}
    if(!r.ok)throw Error()
    load(await r.json());lock(false);fail("");sessionStorage.setItem("staff",token)
  }catch{fail("Couldn’t load records. Try again.")}
 }
 useEffect(()=>{void refresh()},[])
 async function inbound(form:HTMLFormElement){
 const r=await fetch("/leads/inbound",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form)))})
 if(!r.ok){fail("Use a fictional 10-digit Indian mobile number and a listed project.");return}
 add(false);open("leads");await refresh()
 }
 const sel=sections[tab]
 return <main className="admin"><div className="heading"><h1>Front desk activity</h1>{!locked&&<div><button title="Refresh" onClick={refresh}><RefreshCw/></button><button onClick={()=>add(!show)}><Plus/>Ad lead</button></div>}</div>
 {err&&<p role="alert">{err}</p>}
 {locked?<form onSubmit={e=>{e.preventDefault();refresh()}}><input placeholder="Staff access token" aria-label="Staff access token" type="password" value={token} onChange={e=>key(e.target.value)}/><button>Unlock</button></form>:
 <>
 {show&&<form onSubmit={e=>{e.preventDefault();inbound(e.currentTarget)}}>
 <input name="name" required placeholder="Fictional name"/><input name="phone" required placeholder="Demo phone"/><select name="project">{info?.projects.map(p=><option key={p}>{p}</option>)}</select>
 <input name="source" placeholder="Ad source" required/><button>Save lead</button></form>}
 <div className="tabs">{(Object.keys(sections) as Tab[]).map(t=>{const {name,icon:Icon}=sections[t];return <button key={t} aria-pressed={tab===t} onClick={()=>open(t)}><Icon/>{name}<b>{data?.[t].length??'—'}</b></button>})}</div>
 <h2>{sel.name} {tab==="visits"&&"· IST"}{tab==="events"&&!info?.remote&&"· Local capture"}</h2>
 {data?.[tab].length?<div className="records">{data[tab].map(r=><section className="record" key={r.id}>{sel.cols.map(c=>r[c]!=null&&<div className={c} key={c}><small>{c==="signature"?"X-Signature":c.replace("_"," ")}</small><span>{r[c]}</span></div>)}{tab==="events"&&info?.receipts&&r.status==="delivered"&&<Receipt event={r} token={token}/>}</section>)}</div>:<p className="empty">{data?"No "+sel.name.toLowerCase()+" yet.":"Loading…"}</p>}</>}</main>
}
createRoot(document.getElementById('root')!).render(<App/>)
