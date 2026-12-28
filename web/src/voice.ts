import {useRef,useState,useEffect} from "react"
export type Language="en"|"hi"|"mix"|"te"
export const codes={en:"en-IN",hi:"hi-IN",mix:"hi-IN",te:"te-IN"}
export const languages={en:"English",hi:"हिन्दी",mix:"Hinglish",te:"తెలుగు"}
type Recognition = {
  lang:string;interimResults:boolean;start:()=>void;stop:()=>void;abort:()=>void;
  onresult:(e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;
  onerror:(e:{error:string})=>void;onend:()=>void
}
declare global { interface Window {
  SpeechRecognition?:new()=>Recognition
  webkitSpeechRecognition?:new()=>Recognition
}}
export function useVoice(lang:Language,setText:(s:string)=>void){
 const [listening,setListening]=useState(false),[enabled,enable]=useState(false)
 const [warning,warn]=useState("")
 const active=useRef<Recognition|null>(null)
 const synth=window.speechSynthesis
 useEffect(()=>()=>{active.current?.abort();synth?.cancel()},[])
 function toggle(){
   if(listening){active.current?.stop();return}
   synth?.cancel()
   const Engine=window.SpeechRecognition||window.webkitSpeechRecognition
   if(!Engine){warn("Speech input isn’t available here. Type or try Chrome.");return}
   const r=new Engine()
   r.lang=codes[lang]
   r.interimResults=false
   r.onresult=e=>{setText(e.results[0][0].transcript);warn("Review the transcript, then send.")}
   r.onerror=e=>warn(e.error==="not-allowed"?"Microphone blocked. Allow access or type here.":"Couldn’t hear that. Please try again or type.")
   r.onend=()=>{setListening(false);active.current=null}
   active.current=r
   try{r.start();setListening(true);warn("");enable(true)}catch{warn("Microphone unavailable. Please type.")}
 }
 function speak(text:string,language:Language){
   if(!synth){warn("Spoken replies aren’t available here.");return}
   synth.cancel()
   const voice=new SpeechSynthesisUtterance(text)
   voice.lang=codes[language]
   const voices=synth.getVoices()
   const v=voices.find(x=>x.lang===voice.lang)||voices.find(x=>x.lang.startsWith(voice.lang.slice(0,2)))
   if(v)voice.voice=v
   voice.onerror=e=>{if(!["canceled","interrupted"].includes(e.error)) warn("Voice unavailable. The full reply is in chat.")}
   synth.speak(voice)
 }
 return {listening,enabled,warning,warn,toggle,speak,mute:()=>{synth?.cancel();enable(!enabled)}}
}
