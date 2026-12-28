// صفحة ولي الأمر: نسخة خفيفة من Firestore بلا حساب
import config from './config.js';
import {initializeApp} from './sdk/firebase-app.js';
import {getFirestore,connectFirestoreEmulator,doc,getDoc,setDoc} from './sdk/firebase-firestore-lite.js';
const fs=getFirestore(initializeApp(config)); if(window.HALAQAH_EMULATOR) connectFirestoreEmulator(fs,'127.0.0.1',8080);
const fail=m=>Object.assign(Error(m),{status:404}), pages={};
async function one(code){ const s=await getDoc(doc(fs,'halaqahParents',code)); if(!s.exists()||!s.data().student) return null; const v=s.data(); pages[v.student.id]={code,owner:v.owner};
  const g=await getDoc(doc(fs,'halaqah',v.owner,'signals',code)), {last,...signals}=g.exists()?g.data():{};
  return {settings:v.settings,sibs:v.sibs||[],kid:{student:v.student,signals,log:Object.entries(v.log||{}).map(([d,e])=>[d,JSON.parse(e)]).sort((a,b)=>a[0]<b[0]?-1:1)}}; }
export async function load(code){ if(!/^[a-z0-9]{12,24}$/.test(code)) throw fail('الرابط غير صحيح'); const me=await one(code); if(!me) throw fail('هذا الرابط لم يعد صالحًا. اطلب رابطًا جديدًا من المعلم.');
  const rest=(await Promise.all(me.sibs.map(c=>one(c).catch(()=>null)))).filter(Boolean); return {settings:{...me.settings,groups:[me,...rest].flatMap(x=>x.settings.groups)},kids:[me,...rest].map(x=>x.kid)}; }
export async function signal(sid,date,o,old={}){ const p=pages[sid], v={...old,...o}; await setDoc(doc(fs,'halaqah',p.owner,'signals',p.code),{last:date,[date]:v},{merge:true}); return v; }
