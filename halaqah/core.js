// منطق الحلقة: المقادير والورد والنقاط ورسائل ولي الأمر. لا يلمس الصفحة، ويُختبر وحده.
const OFF=[0]; for(const s of SURAHS) OFF.push(OFF[OFF.length-1]+s[1]);
const AYAHS=6236;
const PAGE_OF=new Uint16Array(AYAHS+1), JUZ_OF=new Uint8Array(AYAHS+1), SURAH_OF=new Uint8Array(AYAHS+1), WEIGHT=new Float32Array(AYAHS+1);
{ let p=0,j=0,s=1; const sum=new Float64Array(605);
  for(let g=1;g<=AYAHS;g++){ while(PAGE_START[p]<=g)p++; while(JUZ_START[j]<=g)j++; while(OFF[s]<g)s++;
    PAGE_OF[g]=p; JUZ_OF[g]=j; SURAH_OF[g]=s; WEIGHT[g]=parseInt(LETTERS.substr((g-1)*2,2),36)+2; sum[p]+=WEIGHT[g]; }
  for(let g=1;g<=AYAHS;g++) WEIGHT[g]/=sum[PAGE_OF[g]]; }
const JUZ_W=new Float64Array(31); for(let g=1;g<=AYAHS;g++) JUZ_W[JUZ_OF[g]]+=WEIGHT[g];

const gid=(s,a)=>OFF[s-1]+a, ayahOf=g=>[SURAH_OF[g],g-OFF[SURAH_OF[g]-1]];
// ترتيب الحفظ: up من الفاتحة إلى الناس، down من الناس إلى الفاتحة سورةً سورة
const ORDER={up:new Uint16Array(AYAHS),down:new Uint16Array(AYAHS)}, POS={up:new Uint16Array(AYAHS+1),down:new Uint16Array(AYAHS+1)};
for(let i=0;i<AYAHS;i++) ORDER.up[i]=i+1;
{ let i=0; for(let s=114;s;s--) for(let a=1;a<=SURAHS[s-1][1];a++) ORDER.down[i++]=gid(s,a); }
for(const d of ['up','down']) ORDER[d].forEach((g,i)=>POS[d][g]=i);

const dirOf=r=>r.t[0]<r.f[0]?'down':'up';
function eachAyah(r,fn){ const d=dirOf(r), a=POS[d][gid(...r.f)], b=POS[d][gid(...r.t)]; for(let i=a;i<=b;i++) fn(ORDER[d][i]); }
const pagesIn=r=>{ let w=0; eachAyah(r,g=>w+=WEIGHT[g]); return w; };
const validRange=r=>{ const ok=([s,a])=>s>=1&&s<=114&&a>=1&&a<=SURAHS[s-1][1]; return ok(r.f)&&ok(r.t)&&!(r.f[0]===r.t[0]&&r.t[1]<r.f[1]); };

const GRADES=[{k:0,n:'يعيد'},{k:1,n:'جيد'},{k:2,n:'جيد جدًا'},{k:3,n:'ممتاز'}];
const gradeFor=m=>m<=1?3:m<=3?2:m<=5?1:0;
const ATT={p:'حاضر',l:'متأخر',x:'غائب',e:'مستأذن'};
const PORTIONS=[[.2,'٣ أسطر'],[1/3,'٥ أسطر'],[.5,'نصف وجه'],[1,'وجه'],[1.5,'وجه ونصف'],[2,'وجهان'],[3,'٣ أوجه'],[5,'٥ أوجه'],[10,'١٠ أوجه'],[20,'جزء كامل']];

const ar=(n,d=0)=>Number(n).toLocaleString('ar-SA-u-nu-arab',{maximumFractionDigits:d,useGrouping:false});
const plural=(n,one,two,few,many)=>n===1?one:n===2?two:n>=3&&n<=10?ar(n)+' '+few:ar(n)+' '+many;
const fmtPages=w=>{ const r=w>=10?Math.round(w):Math.round(w*10)/10; if(r===0) return w>0?'أقل من عُشر وجه':'٠'; if(r===.5) return 'نصف وجه'; if(Number.isInteger(r)) return plural(r,'وجه واحد','وجهان','أوجه','وجهًا'); return ar(r,1)+' وجه'; };
const fmtRange=r=>{ const [s1,a1]=r.f,[s2,a2]=r.t, n1=SURAHS[s1-1], n2=SURAHS[s2-1];
  if(s1===s2) return a1===1&&a2===n1[1]?`سورة ${n1[0]} كاملة`:a1===a2?`${n1[0]}، الآية ${ar(a1)}`:`${n1[0]} من ${ar(a1)} إلى ${ar(a2)}`;
  if(a1===1&&a2===n2[1]) return `من سورة ${n1[0]} إلى سورة ${n2[0]}`;
  return `من ${n1[0]} ${ar(a1)} إلى ${n2[0]} ${ar(a2)}`; };

const pad=n=>String(n).padStart(2,'0');
const dayKey=(d=new Date())=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const toDate=k=>{ const [y,m,d]=k.split('-').map(Number); return new Date(y,m-1,d,12); };
const addDays=(k,n)=>{ const d=toDate(k); d.setDate(d.getDate()+n); return dayKey(d); };
const HIJRI={}, hijri=(k,o)=>{ const id=JSON.stringify(o); HIJRI[id]??=new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-arab',o); return HIJRI[id].format(toDate(k)); };
const longDate=k=>hijri(k,{weekday:'long',day:'numeric',month:'long',year:'numeric'}), shortDate=k=>hijri(k,{weekday:'long',day:'numeric',month:'long'});
const miladi=k=>new Intl.DateTimeFormat('ar-u-nu-arab',{day:'numeric',month:'long',year:'numeric'}).format(toDate(k));

// log: مصفوفة مرتبة [[التاريخ، السجل]]
function memory(st,log,before='9'){
  const mem=new Uint8Array(AYAHS+1), d=st.dir; let last=-1;
  if(st.start){ last=POS[d][gid(...st.start)]; for(let i=0;i<=last;i++) mem[ORDER[d][i]]=1; }
  for(const [k,e] of log) if(k<before&&e.h&&e.h.g>0){ eachAyah(e.h,g=>mem[g]=1); last=POS[d][gid(...e.h.t)]; }
  return {mem,last};
}
function take(d,from,size,ok){ // يمشي للأمام حتى يبلغ المقدار، ويكمل السورة إن بقي منها يسير
  let i=from,w=0; if(i>=AYAHS||!ok(ORDER[d][i])) return null;
  while(i<AYAHS&&ok(ORDER[d][i])){ const x=WEIGHT[ORDER[d][i]]; if(w&&w+x/2>size) break; w+=x; i++; }
  let e=i-1; const s=SURAH_OF[ORDER[d][e]]; let rest=0,j=e+1;
  while(j<AYAHS&&SURAH_OF[ORDER[d][j]]===s&&ok(ORDER[d][j])) rest+=WEIGHT[ORDER[d][j++]];
  if(rest<=size*.25) e=j-1;
  return {f:ayahOf(ORDER[d][from]),t:ayahOf(ORDER[d][e]),end:e};
}
function wird(st,log,before='9'){
  const d=st.dir,{mem,last}=memory(st,log,before), O=ORDER[d], out={h:null,r:null,b:null};
  let n=last+1; while(n<AYAHS&&mem[O[n]]) n++;
  out.h=take(d,n,st.size,g=>!mem[g]);
  let near=-1;
  if(st.near>0&&last>=0&&mem[O[last]]){ let i=last,w=0; while(i>=0&&mem[O[i]]&&(w===0||w+WEIGHT[O[i]]/2<=st.near)) w+=WEIGHT[O[i--]]; near=i+1; out.r={f:ayahOf(O[near]),t:ayahOf(O[last])}; }
  if(st.far>0&&near>0){ // المراجعة الكبرى: ما قبل المراجعة القريبة، دورةً بعد دورة
    let from=0; for(const [k,e] of log) if(k<before&&e.b) from=POS[d][gid(...e.b.t)]+(e.b.g>0?1:0), e.b.g===0&&(from=POS[d][gid(...e.b.f)]);
    const first=()=>{ for(let i=0;i<near;i++) if(mem[O[i]]) return i; return -1; };
    let i=from; while(i<near&&!mem[O[i]]) i++;
    if(i>=near) i=first();
    if(i>=0) out.b=take(d,i,st.far,g=>mem[g]&&POS[d][g]<near);
  }
  return out;
}
function progress(mem){ const j=new Float64Array(31); let pages=0; for(let g=1;g<=AYAHS;g++) if(mem[g]){ j[JUZ_OF[g]]+=WEIGHT[g]; pages+=WEIGHT[g]; }
  const juz=[]; for(let i=1;i<=30;i++) juz.push(Math.min(1,j[i]/JUZ_W[i])); return {juz,pages:Math.min(604,pages),full:juz.filter(x=>x>.995).length}; }
function points(e,sig){ let p={p:2,l:1}[e?.a]||0; if(e?.h) p+=[0,2,3,5][e.h.g]; if(e?.r) p+=[0,1,2,3][e.r.g]; if(e?.b) p+=[0,1,2,3][e.b.g]; return p+(e?.x||0)+(sig?.home?1:0); }
function summary(log,sigs={},from='0',to='9'){
  const o={days:0,came:0,abs:0,exc:0,late:0,h:0,rev:0,pts:0,gr:0,n:0};
  for(const [k,e] of log){ if(k<from||k>to) continue; if(e.a){ o.days++; if(e.a==='p'||e.a==='l')o.came++; if(e.a==='x')o.abs++; if(e.a==='e')o.exc++; if(e.a==='l')o.late++; }
    if(e.h){ if(e.h.g>0)o.h+=pagesIn(e.h); } for(const t of ['r','b']) if(e[t]) o.rev+=pagesIn(e[t]);
    for(const t of ['h','r','b']) if(e[t]){ o.gr+=e[t].g; o.n++; } o.pts+=points(e); }
  for(const k in sigs) if(k>=from&&k<=to&&sigs[k].home) o.pts++;
  o.rate=o.days?o.came/o.days:null; o.avg=o.n?GRADES[Math.round(o.gr/o.n)].n:'—'; return o;
}
function concerns(log,today){
  const out=[], att=log.filter(([,e])=>e.a).slice(-3), hs=log.filter(([,e])=>e.h).slice(-2);
  let miss=0; for(let i=att.length-1;i>=0&&att[i][1].a==='x';i--) miss++;
  if(miss>=2) out.push(miss===2?'غاب آخر حصتين':'غاب آخر ثلاث حصص');
  if(hs.length===2&&hs.every(([,e])=>e.h.g===0)) out.push('أعاد الحفظ مرتين متتاليتين');
  const lastRec=log.filter(([,e])=>e.h||e.r||e.b).pop(); if(lastRec&&miss<2&&lastRec[0]<addDays(today,-7)) out.push('لم يُسمّع منذ أسبوع');
  return out;
}
const PARTS={h:'الحفظ الجديد',r:'المراجعة القريبة',b:'المراجعة البعيدة'};
const latin=s=>String(s||'').replace(/[٠-٩]/g,c=>c.charCodeAt(0)-0x660).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-0x6f0);
function phoneOf(raw,cc='966'){ let p=latin(raw).replace(/\D/g,''); if(!p) return ''; if(p.startsWith('00')) p=p.slice(2); else if(p.startsWith('0')) p=cc+p.slice(1); else if(cc==='966'&&/^5\d{8}$/.test(p)) p=cc+p; return p.length>=8&&p.length<=15?p:''; }
const errs=m=>m?plural(m,'خطأ واحد','خطآن','أخطاء','خطأً'):'بلا أخطاء';
function report(st,log,k,set,link){
  const e=Object.fromEntries(log)[k]||{}, L=['السلام عليكم ورحمة الله وبركاته',`تقرير الطالب: *${st.name}*`,longDate(k),''];
  if(e.a) L.push('الحضور: '+ATT[e.a]);
  for(const t of ['h','r','b']) if(e[t]) L.push(`${PARTS[t]}: ${fmtRange(e[t])}`,`التقدير: ${GRADES[e[t].g].n} (${errs(e[t].m)})`);
  if(e.n) L.push('ملاحظة المعلم: '+e.n);
  const w=wird(st,log,addDays(k,1)), H=['h','r','b'].filter(t=>w[t]).map(t=>`• ${PARTS[t]}: ${fmtRange(w[t])}`);
  if(H.length) L.push('','*المطلوب للحصة القادمة*',...H);
  if(link) L.push('','صفحة المتابعة: '+link);
  L.push('',[(x=>x&&'المعلم: '+x)(set.groups?.find(g=>g.id===st.group)?.teacher||set.teacher),set.mosque].filter(Boolean).join('، ')); return L.join('\n').trim();
}
if(typeof module!=='undefined') module.exports={wird,memory,progress,pagesIn,fmtRange,fmtPages,points,summary,concerns,phoneOf,report,validRange,eachAyah,gid,PAGE_OF,JUZ_OF,dayKey,addDays,longDate,take};
