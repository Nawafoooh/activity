// ربط صفحات المعلم بـ Firebase: الدخول وقاعدة Firestore (تعمل دون اتصال ثم تتزامن)
import config from './config.js';
import {initializeApp} from './sdk/firebase-app.js';
import {initializeAuth,indexedDBLocalPersistence,browserLocalPersistence,connectAuthEmulator,onAuthStateChanged,signInWithEmailAndPassword,signOut,updatePassword,reauthenticateWithCredential,EmailAuthProvider} from './sdk/firebase-auth.js';
import {initializeFirestore,persistentLocalCache,persistentMultipleTabManager,connectFirestoreEmulator,doc,collection,onSnapshot,setDoc,writeBatch,getDocFromServer,deleteField,terminate,clearIndexedDbPersistence} from './sdk/firebase-firestore.js';

const app=initializeApp(config), auth=initializeAuth(app,{persistence:[indexedDBLocalPersistence,browserLocalPersistence]}), fs=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});
if(window.HALAQAH_EMULATOR){ connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true}); connectFirestoreEmulator(fs,'127.0.0.1',8080); }

const MSG={'auth/invalid-credential':'اسم المستخدم أو كلمة المرور غير صحيحة','auth/wrong-password':'اسم المستخدم أو كلمة المرور غير صحيحة','auth/user-not-found':'اسم المستخدم أو كلمة المرور غير صحيحة','auth/invalid-email':'اسم المستخدم بحروف إنجليزية وأرقام دون مسافات','auth/too-many-requests':'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.','auth/network-request-failed':'لا يوجد اتصال. حاول مرة أخرى.','auth/weak-password':'كلمة المرور ٨ خانات على الأقل','auth/operation-not-allowed':'فعّل الدخول بالبريد وكلمة المرور في إعدادات Firebase.','auth/configuration-not-found':'فعّل خدمة Authentication في مشروع Firebase.','permission-denied':'رفضت القاعدة الحفظ. تأكد من نشر قواعد حلقة في Firebase.','resource-exhausted':'انتهت حصة Firebase المجانية لهذا اليوم.'};
const say=e=>{ const x=Error(MSG[e.code]||'تعذّر إتمام الطلب. حاول مرة أخرى.'); x.status=1; console.warn(e.code); return x; };
const t=fn=>async(...a)=>{ try{ return await fn(...a); }catch(e){ throw say(e); } };
export const user=()=>new Promise(r=>{ const off=onAuthStateChanged(auth,u=>{ off(); r(u); }); });
// اسم المستخدم يُحوَّل إلى عنوان داخلي ثابت، ومن له بريد يدخل به كما هو
const mail=v=>v.includes('@')?v:`${v.toLowerCase()}@${config.authDomain}`;
// رابط الاستعادة: كلمة المرور محفوظة مشفّرة، ولا يفكها إلا الرمز الذي في الرابط (عند مسؤول التطبيق)
let known='', code='', busy=null; const enc=new TextEncoder(), hash=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const b64=u=>btoa(String.fromCharCode(...u)), un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const vault=async c=>({ref:doc(fs,'halaqahParents',[...await hash('id:'+c)].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('')),key:await crypto.subtle.importKey('raw',await hash('key:'+c),'AES-GCM',false,['encrypt','decrypt'])});
const newCode=()=>[...crypto.getRandomValues(new Uint8Array(24))].map(x=>'abcdefghijkmnpqrstuvwxyz23456789'[x%32]).join('');
async function stash(list){ const uid=auth.currentUser.uid; if(!code) code=(await getDocFromServer(doc(fs,'halaqah',uid))).data()?.rec||''; const c=code||newCode(), {ref,key}=await vault(c), iv=crypto.getRandomValues(new Uint8Array(12));
  const box=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify([auth.currentUser.email,...list])))); await setDoc(ref,{owner:uid,vault:b64(iv)+'.'+b64(box)}); if(!code){ await setDoc(doc(fs,'halaqah',uid),{rec:c},{merge:true}); code=c; } }
const remember=()=>{ if(known&&!busy) busy=stash([known]).then(()=>{ known=''; },e=>console.warn(e.code||e.name)).finally(()=>busy=null); };
export const login=t(async(name,pass)=>{ const r=await signInWithEmailAndPassword(auth,mail(name),pass); known=pass; return r; });
export async function recover(c){ const bad=()=>Object.assign(Error('رابط الاستعادة غير صحيح أو لم يعد صالحًا.'),{status:1}); let list;
  if(!/^[a-z0-9]{24}$/.test(c)) throw bad(); try{ const {ref,key}=await vault(c), s=await getDocFromServer(ref), [iv,box]=s.data().vault.split('.').map(un64); list=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,box))); }catch(e){ throw e.code==='unavailable'?say({code:'auth/network-request-failed'}):bad(); }
  const [email,...pw]=list; for(const p of pw) try{ await signInWithEmailAndPassword(auth,email,p); code=c; known=''; return {name:email.split('@')[0],pass:p}; }catch(e){ if(!/credential|password/.test(e.code)) throw say(e); } throw bad(); }
export const password=t(async(old,pass)=>{ const u=auth.currentUser; await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,old)); await busy; known=''; await stash([pass,old]); await updatePassword(u,pass); });
export async function logout(){ await signOut(auth); await terminate(fs); await clearIndexedDbPersistence(fs).catch(()=>{}); }

// S: حالة التطبيق، h: دوال التطبيق المساعدة
export function back(S,h){
  const uid=auth.currentUser.uid, root=doc(fs,'halaqah',uid), sub=(c,id)=>doc(fs,'halaqah',uid,c,id), page=code=>doc(fs,'halaqahParents',code);
  const M={merge:true}, str=JSON.stringify; let raw={};
  const failed=e=>h.failed(say(e).message);
  async function commit(ops){ const all=[]; for(let i=0;i<ops.length;i+=400){ const b=writeBatch(fs); for(const o of ops.slice(i,i+400)) o(b); all.push(b.commit()); } return Promise.all(all); }
  const send=ops=>{ commit(ops).catch(failed); };
  const signals=()=>{ S.signals={}; for(const s of Object.values(S.students)) if(raw[s.code]) S.signals[s.id]=raw[s.code]; };
  const kin=(phone,cc)=>{ const p=h.phoneOf(phone,cc); return p?Object.values(S.students).filter(x=>h.phoneOf(x.phone,cc)===p):[]; };
  const info=s=>({owner:uid,settings:{mosque:S.settings.mosque||'',teacher:S.settings.teacher||'',groups:S.settings.groups.filter(g=>g.id===s.group)},student:{id:s.id,name:s.name,group:s.group,dir:s.dir,start:s.start||null,size:s.size,near:s.near,far:s.far},sibs:kin(s.phone,S.settings.cc).filter(x=>x.id!==s.id).map(x=>x.code).slice(0,8)});
  const putPage=s=>b=>b.set(page(s.code),info(s),M);
  const fullLog=s=>Object.fromEntries(h.logOf(s.id).map(([d,e])=>[d,str(e)]));
  // النقل بين معلمين: حزمة برمز سري في halaqahParents، يقرؤها المستلم وينشئ الطالب عنده
  const no=(m)=>Object.assign(Error(m),{status:1}), GONE='هذا الطالب استُلم من قبل، أو أُلغي نقله.', settled=new Set();
  const restore=(s,L)=>{ const near=kin(s.phone,S.settings.cc).filter(x=>x.id!==s.id); return [b=>b.set(sub('students',s.id),s),b=>b.set(page(s.code),{...info(s),log:Object.fromEntries(L)}),...near.map(putPage)]; };
  const days=(sid,L)=>L.map(([d,v])=>b=>b.set(sub('days',d),{[sid]:v},M));
  async function pack(code){ if(!/^[a-z0-9]{12,24}$/.test(code)) throw no('الرابط غير صحيح.'); let s; try{ s=await getDocFromServer(page(code)); }catch(e){ throw e.code==='unavailable'?no('لا يوجد اتصال. حاول مرة أخرى.'):say(e); } if(!s.exists()||!s.data().move) throw no(GONE); return {owner:s.data().owner,...JSON.parse(s.data().move)}; }
  async function put(m,s,extra=[]){ const had=S.students[s.id]; S.students[s.id]=s; try{ await commit([...restore(s,m.log),...extra]); await commit(days(s.id,m.log)); }catch(e){ if(!had) delete S.students[s.id]; h.changed(); throw e.code==='permission-denied'?no(GONE):say(e); } }
  // استلم المعلم الآخر الطالب: ننهي النقل ونمسح الحزمة
  function settle(){ for(const o of S.settings?.out||[]) if(raw[o.code]&&!settled.has(o.code)){ settled.add(o.code); const quiet=()=>{};
    setDoc(root,{...S.settings,out:S.settings.out.filter(x=>x.code!==o.code)},M).then(()=>{ for(const r of [page(o.code),sub('signals',o.code),sub('signals',o.old)]) commit([b=>b.delete(r)]).catch(quiet); },quiet); h.failed('استلم المعلم الآخر الطالب '+o.name); } }
  return {
    async give(s){ const code=h.rid(12), L=Object.entries(fullLog(s)), o={code,old:s.code,name:s.name,at:h.today()}, g=S.settings.groups.find(x=>x.id===s.group), near=kin(s.phone,S.settings.cc).filter(x=>x.id!==s.id);
      const move=str({student:s,log:L,signals:S.signals[s.id]||{},teacher:g?.teacher||S.settings.teacher||'',group:g?.name||''}); delete S.students[s.id];
      try{ await commit([b=>b.set(page(code),{owner:uid,move}),b=>b.delete(sub('students',s.id)),b=>b.delete(page(s.code)),b=>b.set(root,{...S.settings,out:[...(S.settings.out||[]),o]},M),...near.map(putPage)]); }catch(e){ S.students[s.id]=s; h.changed(); throw say(e); }
      send(L.map(([d])=>b=>b.set(sub('days',d),{[s.id]:deleteField()},M))); return o; },
    async peek(code){ const m=await pack(code); if(m.owner===uid) throw no('هذا رابط نقل أصدرته أنت. أرسله إلى المعلم الجديد ليفتحه من حسابه.'); return m; },
    async take(code,group){ const m=await pack(code); if(m.owner===uid) throw no(GONE); const s={...m.student,group}; await put(m,s);
      const T=h.today(); await setDoc(doc(fs,'halaqah',m.owner,'signals',code),{last:T,[T]:{home:true}}).catch(()=>{});
      for(const [d,v] of Object.entries(m.signals)) if(d>=T) await setDoc(sub('signals',s.code),{last:d,[d]:v},M).catch(()=>{}); return s.name; },
    async undo(code){ const m=await pack(code); await put(m,m.student,[b=>b.delete(page(code)),b=>b.set(root,{...S.settings,out:S.settings.out.filter(x=>x.code!==code)},M)]); return m.student.name; },
    start(){ return new Promise((ok,no)=>{ const got={}, cached={}; let slow;
      const mark=(k,snap)=>{ (snap.metadata.fromCache?cached:got)[k]=1; if(['s','t','d'].every(x=>got[x]||cached[x])&&(got.s||S.settings)){ clearTimeout(slow); ok(); } h.changed(); };
      const dead=e=>{ clearTimeout(slow); no(say(e)); };
      slow=setTimeout(()=>{ S.slow=true; h.changed(); },10000);
      onSnapshot(root,s=>{ if(s.exists()){ S.settings=s.data(); if(!s.metadata.fromCache){ code=s.data().rec||''; remember(); } } mark('s',s); settle(); },dead);
      onSnapshot(collection(root,'students'),q=>{ for(const c of q.docChanges()) if(c.type==='removed'){ delete S.students[c.doc.id]; } else S.students[c.doc.id]=c.doc.data(); signals(); mark('t',q); },dead);
      onSnapshot(collection(root,'days'),q=>{ for(const c of q.docChanges()){ const d=c.doc.id, v=c.type==='removed'?{}:c.doc.data(); for(const sid in S.logs) if(S.logs[sid][d]&&!(sid in v)) h.putEntry(sid,d,null); for(const sid in v){ try{ h.putEntry(sid,d,JSON.parse(v[sid])); }catch{} } } mark('d',q); },dead);
      onSnapshot(collection(root,'signals'),q=>{ for(const c of q.docChanges()){ if(c.type==='removed') delete raw[c.doc.id]; else { const {last,...v}=c.doc.data(); raw[c.doc.id]=v; } } signals(); h.changed(); settle(); },dead);
      const net=()=>{ if(S.status!==(navigator.onLine?'ok':'offline')){ S.status=navigator.onLine?'ok':'offline'; h.statusChanged(); } }; addEventListener('online',net); addEventListener('offline',net); net(); }); },
    settings(v){ send([b=>b.set(root,v,M),...Object.values(S.students).map(putPage)]); },
    student(s,old){ const ops=[b=>b.set(sub('students',s.id),s)], near=new Map(); for(const x of [...kin(s.phone,S.settings.cc),...(old?kin(old.phone,S.settings.cc):[])]) if(x.id!==s.id) near.set(x.id,x);
      if(old&&old.code!==s.code){ ops.push(b=>b.delete(page(old.code)),b=>b.delete(sub('signals',old.code)),b=>b.set(page(s.code),{...info(s),log:fullLog(s)})); } else ops.push(putPage(s));
      send([...ops,...[...near.values()].map(putPage)]); },
    students(L){ const all=new Map(); for(const s of L) for(const x of [s,...kin(s.phone,S.settings.cc)]) all.set(x.id,x); send([...L.map(s=>b=>b.set(sub('students',s.id),s)),...[...all.values()].map(putPage)]); },
    remove(id,old,log){ send([b=>b.delete(sub('students',id)),b=>b.delete(page(old.code)),b=>b.delete(sub('signals',old.code)),...kin(old.phone,S.settings.cc).map(putPage),...log.map(([d])=>b=>b.set(sub('days',d),{[id]:deleteField()},M))]); },
    entry(sid,d,e){ const v=e?str(e):deleteField(), s=S.students[sid]; send([b=>b.set(sub('days',d),{[sid]:v},M),b=>b.set(page(s.code),{owner:uid,log:{[d]:v}},M)]); },
    async many(b){ const days={}; for(const [s,d,e] of b.entries) (days[d]??={})[s]=e?str(e):deleteField();
      try{ await setDoc(root,b.settings,M); await commit(b.students.map(s=>x=>x.set(sub('students',s.id),s))); for(const [d,v] of Object.entries(days)) await setDoc(sub('days',d),v,M);
        const L=Object.values(S.students); for(let i=0;i<L.length;i+=20) await commit(L.slice(i,i+20).map(s=>x=>x.set(page(s.code),{...info(s),log:fullLog(s)}))); }catch(e){ throw say(e); } }
  };
}
