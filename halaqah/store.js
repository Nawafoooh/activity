// التخزين: server (الخادم)، fire (Firebase)، cloud (نسخة المعلم الخاصة)، demo (في الذاكرة فقط)
const S={mode:'demo',settings:null,students:{},logs:{},signals:{},status:'ok',now:0};
const sorted={};
const logOf=sid=>sorted[sid]??=Object.entries(S.logs[sid]||{}).sort((a,b)=>a[0]<b[0]?-1:1);
const entryOf=(sid,d)=>S.logs[sid]?.[d]||null;
const sigOf=(sid,d)=>S.signals[sid]?.[d]||null;
function putEntry(sid,d,e){ const l=S.logs[sid]??={}; if(e) l[d]=e; else delete l[d]; delete sorted[sid]; }
function wipe(){ S.settings=null; S.students={}; S.logs={}; S.signals={}; for(const k in sorted) delete sorted[k]; }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const setStatus=s=>{ if(S.status!==s){ S.status=s; Store.statusChanged(); } };

const Store={ changed(){}, statusChanged(){}, needLogin(){}, failed(){}, back:null,
  saveSettings(v){ S.settings=v; this.back?.settings(v); },
  saveStudent(st){ const old=S.students[st.id]; S.students[st.id]=st; this.back?.student(st,old); },
  saveStudents(L){ if(!this.back?.students) return L.forEach(s=>this.saveStudent(s)); for(const s of L) S.students[s.id]=s; this.back.students(L); },
  deleteStudent(id){ const old=S.students[id], log=logOf(id); delete S.students[id]; delete S.logs[id]; delete S.signals[id]; delete sorted[id]; this.back?.remove(id,old,log); },
  saveEntry(sid,d,e){ putEntry(sid,d,e); this.back?.entry(sid,d,e); },
  async importAll(b){ const {rec,out,...own}=b.settings; b={...b,settings:own}; S.settings={...S.settings,...own}; for(const s of b.students) S.students[s.id]=s; for(const [s,d,e] of b.entries) if(e) putEntry(s,d,e); await this.back?.many(b); },
};

/* ---------- الخادم ---------- */
async function call(method,path,body){
  const r=await fetch('/api/'+path,{method,headers:body===undefined?{}:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  const j=await r.json().catch(()=>({})); if(!r.ok){ const e=Error(j.error||'تعذّر الاتصال بالخادم'); e.status=r.status; throw e; } return j;
}
function serverBack(){
  const KEY='halaqah.outbox'; let box={}, busy=false; try{ box=JSON.parse(localStorage[KEY]||'{}'); }catch{}
  const keep=()=>{ try{ Object.keys(box).length?localStorage[KEY]=JSON.stringify(box):localStorage.removeItem(KEY); }catch{} };
  async function flush(){ if(busy) return; busy=true;
    try{ for(let k;(k=Object.keys(box)[0]);){ const it=box[k];
      try{ await call(it.m,k,it.b); }
      catch(e){ if(e.status===401){ Store.needLogin(); return; } if(e.status>=400&&e.status<500&&e.status!==429) Store.failed(e.message); else { setStatus('offline'); return; } }
      if(box[k]===it){ delete box[k]; keep(); } }
      setStatus('ok'); } finally{ busy=false; } }
  const push=(m,k,b=null)=>{ delete box[k]; box[k]={m,b}; keep(); if(!busy) S.status='saving'; flush(); };
  async function pull(){ await flush(); const r=await call('GET','all?since='+S.now); S.now=r.now; const mine=k=>k in box;
    if(r.settings&&!mine('settings')) S.settings=r.settings;
    for(const [id,s] of r.students) if(!mine('student/'+id)){ if(s) S.students[id]=s; else { delete S.students[id]; delete S.logs[id]; delete sorted[id]; } }
    for(const [s,d,e] of r.entries) if(!mine(`entry/${d}/${s}`)) putEntry(s,d,e);
    for(const [s,d,v] of r.signals) (S.signals[s]??={})[d]=v;
    return r.students.length+r.entries.length+r.signals.length; }
  const tick=async()=>{ if(document.hidden||S.mode!=='server') return; try{ if(await pull()) Store.changed(); setStatus(Object.keys(box).length?'offline':'ok'); }catch(e){ e.status===401?Store.needLogin():setStatus('offline'); } };
  setInterval(tick,30000); addEventListener('online',tick); document.addEventListener('visibilitychange',tick);
  return {pull,clear(){ box={}; keep(); S.now=0; },settings:v=>push('PUT','settings',v),student:s=>push('PUT','student/'+s.id,s),remove:id=>push('DELETE','student/'+id),entry:(s,d,e)=>push('PUT',`entry/${d}/${s}`,e),
    async many(b){ await call('PUT','settings',b.settings); await call('POST','import',{students:b.students,entries:[]}); for(let i=0;i<b.entries.length;i+=2000) await call('POST','import',{students:[],entries:b.entries.slice(i,i+2000)}); }};
}

/* ---------- نسخة المعلم الخاصة ---------- */
function cloudBack(db){
  const pending={}, chain={}, have=new Set(); let open=0;
  function write(key,fn){ pending[key]=(pending[key]||0)+1; open++; S.status='saving';
    const doc=key.split('|')[0], p=(chain[doc]||Promise.resolve()).then(async()=>{
      for(let i=0;;i++){ try{ return await fn(); }catch(e){ if(i<5&&(e.code==='unavailable'||e.code==='resource_exhausted')){ await sleep(800*(i+1)+Math.random()*500); continue; } throw e; } } })
      .then(()=>1,e=>{ Store.failed(e.code==='quota_exceeded'?'امتلأت مساحة التخزين':'لم يُحفظ آخر تغيير. تأكد من الاتصال ثم أعد حفظه.'); })
      .finally(()=>{ if(!--pending[key]) delete pending[key]; if(!--open) setStatus('ok'); });
    return chain[doc]=p; }
  const dayWrite=(d,part)=>async()=>{ const ref=db.doc('days/'+d); if(!have.has(d)&&!(await ref.get()).exists) await ref.set(part); else await ref.update(part); have.add(d); };
  return {
    start(){ return new Promise(ok=>{ const got={}, mark=(k,snap)=>{ if(!snap.metadata.fromCache) got[k]=1; if(got.s&&got.t&&got.d){ clearTimeout(slow); ok(true); } Store.changed(); };
      const dead=()=>{ clearTimeout(slow); ok(false); setStatus('offline'); }, slow=setTimeout(()=>{ S.slow=true; Store.changed(); },10000);
      db.doc('app/settings').onSnapshot(s=>{ if(!pending['app/settings']&&s.exists) S.settings=JSON.parse(JSON.stringify(s.data())); mark('s',s); },dead);
      db.collection('students').onSnapshot(q=>{ for(const c of q.docChanges()) if(!pending['students/'+c.doc.id]){ if(c.type==='removed') delete S.students[c.doc.id]; else S.students[c.doc.id]=JSON.parse(JSON.stringify(c.doc.data())); } mark('t',q); },dead);
      db.collection('days').onSnapshot(q=>{ for(const c of q.docChanges()){ if(c.type==='removed') continue; const d=c.doc.id, v=c.doc.data(); have.add(d); for(const sid in v) if(!pending[`days/${d}|${sid}`]){ try{ putEntry(sid,d,v[sid]?JSON.parse(v[sid]):null); }catch{} } } mark('d',q); },dead); }); },
    settings:v=>write('app/settings',()=>db.doc('app/settings').set(v)), student:s=>write('students/'+s.id,()=>db.doc('students/'+s.id).set(s)), remove:id=>write('students/'+id,()=>db.doc('students/'+id).delete()),
    entry:(s,d,e)=>write(`days/${d}|${s}`,dayWrite(d,{[s]:e?JSON.stringify(e):''})),
    async many(b){ await this.settings(b.settings); for(const s of b.students) await this.student(s); const days={}; for(const [s,d,e] of b.entries) (days[d]??={})[s]=e?JSON.stringify(e):''; for(const d in days) await write('days/'+d,dayWrite(d,days[d])); }
  };
}

/* ---------- بيانات تجريبية ---------- */
function demoData(){
  wipe(); S.mode='demo'; Store.back=null; S.status='ok';
  S.settings={mosque:'جامع النور',teacher:'أبو عبدالله',cc:'966',groups:[{id:'g1',name:'حلقة العصر'},{id:'g2',name:'حلقة المغرب'}]};
  let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const L=[['عبدالرحمن سالم','g1','down',[67,30],1],['يوسف أحمد','g1','down',[78,40],.5],['عمر خالد','g1','up',[6,165],2],['أنس محمود','g1','down',[87,19],.5],['حمزة ياسر','g1','down',null,.2],['معاذ إبراهيم','g1','up',[2,141],1],['زيد فهد','g1','down',[58,22],1],
    ['بلال حسن','g1','down',[99,8],1/3],['سعد ماجد','g2','up',[18,110],2],['مصعب علي','g2','down',[46,35],1],['إياس طارق','g2','down',[73,20],.5],['عاصم بدر','g2','down',[90,20],1/3],['أسامة وليد','g2','up',[4,176],1],['نعمان راشد','g2','down',null,.2]];
  const notes=['ما شاء الله، حفظ متقن','يُراجع مخارج الحروف','أحسنت في الترتيل','يحتاج إلى تكرار المحفوظ في البيت'], today=dayKey();
  L.forEach(([name,group,dir,start,size],i)=>{ const id='d'+pad(i+1), st=S.students[id]={id,code:'demo'+id+'0000',name,group,dir,start,size,near:size<.5?1:5,far:size<.5?2:10,phone:i%5===4?'':'0500000000'}; S.logs[id]={}; let log=[];
    for(let n=32;n>=1;n--){ const k=addDays(today,-n), wd=toDate(k).getDay(); if(wd===5||wd===6) continue; const r=rnd(), e={a:i===7&&n<=4?'x':r<.86?'p':r<.92?'l':r<.96?'e':'x'};
      if(e.a==='p'||e.a==='l'){ const w=wird(st,log,k); for(const t of ['h','r','b']) if(w[t]&&(t!=='b'||rnd()<.7)){ const m=Math.floor(rnd()*rnd()*(i===3?11:6)); e[t]={f:w[t].f,t:w[t].t,m,g:gradeFor(m)}; } if(rnd()<.15) e.n=notes[Math.floor(rnd()*4)]; }
      log.push([k,e]); S.logs[id][k]=e; }
    if(i<4){ const w=wird(st,log,today), e={a:i===2?'l':'p'}; if(i<2) for(const t of ['h','r']) if(w[t]) e[t]={f:w[t].f,t:w[t].t,m:i,g:3}; if(i===0) e.n=notes[0]; S.logs[id][today]=e; } });
  S.signals={d02:{[today]:{home:true}},d05:{[today]:{home:true}},d06:{[today]:{excuse:'موعد في المستشفى'}}};
}
