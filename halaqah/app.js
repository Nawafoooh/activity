{
const $=s=>document.querySelector(s), app=$('#app'), dlg=$('#dlg');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ui={view:'load',tab:'today',date:dayKey(),group:'',left:false,q:'',sid:'',range:30,draft:null,kid:0,err:''};
let server=null, cloud=null, fire=null, parentApi=null; // وسيلة الحفظ المستخدمة
let kidData=null, kidCode='', dialog=null, downloads=null, lastDay=dayKey();
const rid=n=>{ const a='abcdefghjkmnpqrstuvwxyz23456789', out=[]; while(out.length<n) for(const x of crypto.getRandomValues(new Uint8Array(n))) if(x<248&&out.length<n) out.push(a[x%31]); return out.join(''); };
const today=()=>dayKey(), groups=()=>S.settings?.groups||[], groupName=id=>groups().find(g=>g.id===id)?.name||'';
const list=()=>Object.values(S.students).sort((a,b)=>a.name.localeCompare(b.name,'ar'));
const inGroup=()=>list().filter(s=>!ui.group||s.group===ui.group);
const plain=s=>latin(s).replace(/[\u064B-\u0652]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').toLowerCase();
const ptsText=n=>plural(n,'نقطة','نقطتان','نقاط','نقطة');
const recited=e=>!!(e&&(e.h||e.r||e.b));

/* الشمسة: ثلاثون محرابًا، لكل جزء محراب، من أعلى باتجاه القراءة */
function petal(f){ const q=.0885, w=r=>(r*q).toFixed(1), top=34+40*f, tip=top+15*Math.min(1,f+.25), m=(top+tip)/2+1; return `M${w(34)} -34L${w(top)} ${(-top).toFixed(1)}Q${w(top*.98)} ${(-m).toFixed(1)} 0 ${(-tip).toFixed(1)}Q-${w(top*.98)} ${(-m).toFixed(1)} -${w(top)} ${(-top).toFixed(1)}L-${w(34)} -34Z`; }
const FULL=petal(1);
function shamsa(juz,big,label){ let a='',n=juz.filter(x=>x>.995).length;
  juz.forEach((f,i)=>{ const r=`rotate(${-12*i})`; if(big) a+=`<path class="o" transform="${r}" d="${FULL}"/><circle class="d" transform="${r}" cy="-94" r="${i%5?1:2.2}"/>`; else if(f<.01) a+=`<path class="o" transform="${r}" d="${FULL}" style="stroke-width:1.6"/>`;
    if(f>=.01) a+=`<path class="${f>.995?'g':'c'}" style="--i:${i}" transform="${r}" d="${petal(f>.995?1:Math.max(.08,f))}"/>`; });
  if(big) a+=`<circle class="ring" r="30.5"/><path class="ring" style="stroke-width:.6" d="M-19.800 -19.800H19.800V19.800H-19.800ZM0 -28L28 0L0 28L-28 0Z" opacity=".45"/><text y="6" font-size="25" font-weight="600">${ar(n)}</text><text y="17" font-size="8">${n===0||n>10?'جزءًا':n<3?'جزء':'أجزاء'} من ٣٠</text>`+[1,5,10,15,20,25,30].map(j=>{ const t=-(j-1)*12*Math.PI/180; return `<text class="j" x="${(103*Math.sin(t)).toFixed(1)}" y="${(-103*Math.cos(t)+2.5).toFixed(1)}">${ar(j)}</text>`; }).join('');
  const b=big?110:88; return `<svg class="sh ${big?'big':''}" viewBox="${-b} ${-b} ${2*b} ${2*b}" ${label?`role="img" aria-label="${esc(label)}"`:'aria-hidden="true"'}>${a}</svg>`; }
const progCache={};
function prog(st){ const l=logOf(st.id), c=progCache[st.id]; if(c&&c.l===l&&c.st===st) return c.p; const p=progress(memory(st,l).mem); progCache[st.id]={l,st,p}; return p; }

const ICON={today:'<path d="M4 20V10c0-4 4-5 8-8 4 3 8 4 8 8v10zM9 20v-6c0-2 1.500-2.500 3-4 1.500 1.500 3 2 3 4v6"/>',students:'<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3 3 0 010 6M18 14.500c2 .8 3.500 2.500 3.500 5.500"/>',reports:'<path d="M12 6C9 4 5 4 2.500 5v14c2.500-1 6.500-1 9.500 1 3-2 7-2 9.500-1V5C19 4 15 4 12 6zM12 6v14"/>',manage:'<path d="M12 3l2.600 2.600H18.400V9.400L21 12l-2.600 2.600v3.800h-3.800L12 21l-2.600-2.600H5.600v-3.800L3 12l2.600-2.600V5.600h3.800z"/><circle cx="12" cy="12" r="2.600"/>'};
const TABS=[['today','حلقة اليوم'],['students','الطلاب'],['reports','التقارير'],['manage','الإعدادات']];
const foot='<footer><p>تصميم وتطوير</p><b>نواف الصبحي</b></footer>';
const teacherOf=id=>groups().find(g=>g.id===id)?.teacher||S.settings.teacher||'';
const teacherLine=()=>{ const L=[...new Set(groups().filter(g=>!ui.group||g.id===ui.group).map(g=>teacherOf(g.id)).filter(Boolean))]; return L.length===1?'المعلم: '+L[0]:L.length?plural(L.length,'معلم','معلمان','معلمين','معلمًا'):''; };
const statusText=()=>S.mode==='demo'?'':S.status==='offline'?'لا يوجد اتصال، وستُحفظ التغييرات عند عودته':S.slow&&S.mode==='cloud'&&!S.settings?'الاتصال بطيء':'';
function head(hero){ return `<header class="top"><div class="in"><div class="bar"><div class="brand">${esc(S.settings.mosque||'حلقتي')}<small>${esc(statusText()||teacherLine())}</small></div>
  <nav class="tabs" aria-label="الأقسام">${TABS.map(([k,n])=>`<a href="#${k}" ${ui.tab===k?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${n}</a>`).join('')}</nav></div>${hero}</div></header>
  ${S.mode==='demo'?`<div class="demo"><div class="in"><p>هذه أسماء وبيانات تجريبية للاطلاع، ولا يُحفظ ما تغيّره فيها.</p><button class="btn main" data-act="begin">ابدأ بحلقتك</button></div></div>`:''}`; }
const groupSel=()=>groups().length>1?`<select id="group" aria-label="الحلقة"><option value="">كل الحلقات</option>${groups().map(g=>`<option value="${esc(g.id)}" ${ui.group===g.id?'selected':''}>${esc(groupLabel(g))}</option>`).join('')}</select>`:'';

/* ---------- التثبيت كتطبيق والمظهر ---------- */
const keep=(k,v)=>{ try{ if(v===undefined) return localStorage['halaqah.'+k]||''; v?localStorage['halaqah.'+k]=v:localStorage.removeItem('halaqah.'+k); }catch{} return ''; };
const web=!!$('meta[name=halaqah-firebase]'), ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const installed=()=>matchMedia('(display-mode:standalone)').matches||navigator.standalone===true, atKid=()=>location.hash.startsWith('#p-');
let promptIt=null; const theme=v=>{ if(v) document.documentElement.dataset.theme=v; else delete document.documentElement.dataset.theme; };
if(web){ theme(keep('theme')); if(!(ios&&atKid())){ const l=document.createElement('link'); l.rel='manifest'; l.href='manifest.webmanifest'; document.head.append(l); } // صفحة ولي الأمر على آيفون تُثبَّت برابطها نفسه
  navigator.serviceWorker?.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
  addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); promptIt=e; });
  addEventListener('appinstalled',()=>{ promptIt=null; keep('kid',atKid()?location.hash.slice(3):''); keep('ins','1'); document.querySelectorAll('.ins').forEach(x=>x.remove()); }); }
const insBar=()=>web&&!installed()&&!keep('ins')&&matchMedia('(max-width:999px)').matches?`<div class="ins"><img src="icon-192.png" alt="" width="42" height="42"><p>ثبّت «حلقة» على جوالك</p><button class="btn main" data-act="install">تثبيت</button><button class="x" data-act="noins" aria-label="إخفاء">×</button></div>`:'';
const insSec=()=>web?`<section><h2>التطبيق على الجوال</h2>${installed()?'<p class="note">التطبيق مثبّت على هذا الجهاز.</p>':'<p class="note">ثبّته ليظهر بأيقونته بين تطبيقاتك ويفتح بملء الشاشة.</p><div class="acts" style="margin-top:10px"><button class="btn main" data-act="install">تثبيت التطبيق</button></div>'}</section>`:'';
function howInstall(){ const L=ios?['افتح هذه الصفحة في متصفح سفاري','اضغط زر المشاركة، وهو مربع يخرج منه سهم إلى الأعلى','اختر «إضافة إلى الشاشة الرئيسية»','اضغط «إضافة»']:['افتح هذه الصفحة في متصفح كروم','اضغط قائمة المتصفح، وهي ثلاث نقاط في الأعلى','اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»','اضغط «تثبيت»'];
  show('تثبيت التطبيق','',`<ol class="steps">${L.map(x=>`<li><span>${x}</span></li>`).join('')}</ol>`,'<button type="button" class="btn main" data-act="close">فهمت</button>','install'); }

/* ---------- حلقة اليوم ---------- */
function rowHTML(st){ const k=ui.date,e=entryOf(st.id,k),g=sigOf(st.id,k),done=recited(e), w=done?null:wird(st,logOf(st.id),k);
  const line=done?`<span class="done">${['h','r','b'].filter(t=>e[t]).map(t=>`${{h:'الحفظ',r:'القريبة',b:'البعيدة'}[t]}: ${GRADES[e[t].g].n}`).join('، ')}</span>`:`<span>${w.h?'ورده: '+fmtRange(w.h):w.b||w.r?'ختم الحفظ، ووِرده مراجعة':'—'}</span>`;
  return `<li class="row" data-sid="${esc(st.id)}"><button class="who" data-act="open">${shamsa(prog(st).juz)}<span><b>${esc(st.name)}</b>${line}${g?.excuse?`<span class="sig">استأذن ولي أمره: ${esc(g.excuse)}</span>`:''}${g?.home?'<span class="home">راجع ورده في البيت</span>':''}</span></button>
  <div class="att" role="group" aria-label="حضور ${esc(st.name)}">${Object.entries(ATT).map(([a,n])=>`<button class="${a}" data-act="att" data-a="${a}" aria-pressed="${e?.a===a}">${n}</button>`).join('')}</div>
  <button class="btn ${done?'':'main'}" data-act="rec">${done?'تعديل':'تسميع'}</button></li>`; }
function tally(){ const L=inGroup(), E=L.map(s=>entryOf(s.id,ui.date)), came=E.filter(e=>e?.a==='p'||e?.a==='l').length; return `<span><b>${ar(came)}</b>حضروا من ${ar(L.length)}</span><span><b>${ar(E.filter(recited).length)}</b>سمّعوا</span><span><b>${ar(E.filter(e=>e?.a==='x').length)}</b>غائب</span>`; }
function todayRows(){ const q=plain(ui.q.trim()); const L=inGroup().filter(s=>(!q||plain(s.name).includes(q))&&(!ui.left||(!recited(entryOf(s.id,ui.date))&&!['x','e'].includes(entryOf(s.id,ui.date)?.a))));
  return L.length?L.map(rowHTML).join(''):`<li class="empty">${list().length?(ui.left&&!q?'لم يبقَ أحد. اكتمل التسميع.':'لا يوجد طالب بهذا الاسم.'):'لم تُضف طلابًا بعد.<br><button class="btn main" data-act="bulk">إضافة الطلاب</button>'}</li>`; }
function vToday(){ const is=ui.date===today();
  return head(`<div class="hero day"><div><h1>${is?'حلقة اليوم':'حلقة '+hijri(ui.date,{weekday:'long'})}</h1><p>${longDate(ui.date)}</p><p class="greg">${miladi(ui.date)}</p></div>
  <div class="daynav"><button data-act="day" data-n="-1">اليوم السابق</button>${is?'':`<button data-act="day" data-n="1">اليوم التالي</button><button data-act="day" data-n="0">العودة إلى اليوم</button>`}</div></div>`)+
  `<main class="in">${insBar()}<div class="line"><div class="tally" id="tally">${tally()}</div>
  <div class="acts"><button class="btn" data-act="allp">تحضير الباقين</button><button class="btn" data-act="send">إرسال التقارير</button><button class="btn" data-act="left" aria-pressed="${ui.left}">${ui.left?'عرض الجميع':'من لم يُسمّع'}</button></div></div>
  <div class="tools"><input id="q" type="search" placeholder="ابحث باسم الطالب" aria-label="ابحث باسم الطالب" value="${esc(ui.q)}">${groupSel()}</div>
  <ul id="rows">${todayRows()}</ul></main>`; }

/* ---------- الطلاب ---------- */
function studentRows(){ const q=plain(ui.q.trim()), L=inGroup().filter(s=>!q||plain(s.name).includes(q)); return L.length?L.map(s=>{ const p=prog(s); return `<li class="row st" data-sid="${esc(s.id)}"><button class="who" data-act="open">${shamsa(p.juz)}<span><b>${esc(s.name)}</b><span>${[groups().length>1&&groupName(s.group),'محفوظه '+fmtPages(p.pages),!phoneOf(s.phone,S.settings.cc)&&'لا يوجد جوال لولي أمره'].filter(Boolean).map(esc).join('، ')}</span></span></button><button class="btn" data-act="opts" aria-label="خيارات ${esc(s.name)}">خيارات</button></li>`; }).join(''):`<li class="empty">${list().length?'لا يوجد طالب بهذا الاسم.':'أضف طلابك مرة واحدة بلصق أسمائهم.'}</li>`; }
const vStudents=()=>head(`<div class="hero"><div><h1>الطلاب</h1><p>${plural(list().length,'طالب واحد','طالبان','طلاب','طالبًا')}</p><div class="daynav"><button class="gold" data-act="add">إضافة طالب</button><button data-act="bulk">إضافة قائمة أسماء</button></div></div></div>`)+
  `<main class="in"><div class="tools"><input id="q" type="search" placeholder="ابحث باسم الطالب" aria-label="ابحث باسم الطالب" value="${esc(ui.q)}">${groupSel()}</div>${pendingMoves()}<ul id="rows">${studentRows()}</ul></main>`;

const wirdList=w=>{ const L=['h','r','b'].filter(t=>w[t]); return L.length?`<ul class="wd">${L.map(t=>`<li><b>${PARTS[t]}</b><span>${fmtRange(w[t])}<small>${fmtPages(pagesIn(w[t]))}</small></span></li>`).join('')}</ul>`:'<p class="note">لا يوجد ورد مقترح.</p>'; };
const resultList=e=>`<ul class="wd">${['h','r','b'].filter(t=>e[t]).map(t=>`<li><b>${PARTS[t]}</b><span>${fmtRange(e[t])}<small class="g${e[t].g}">${GRADES[e[t].g].n}، ${errs(e[t].m)}</small></span></li>`).join('')}</ul>`;
function strip(log){ const L=log.filter(([,e])=>e.a).slice(-24); return L.length?`<div class="strip">${L.map(([k,e])=>`<i class="${e.a}" title="${shortDate(k)}: ${ATT[e.a]}">${hijri(k,{day:'numeric'}).replace(/[^٠-٩]/g,'')}</i>`).join('')}</div><p class="lk">${Object.entries(ATT).map(([a,n])=>`<span><i class="${a}"></i>${n}</span>`).join('')}</p>`:'<p class="note">لم يُسجَّل حضور بعد.</p>'; }
const logList=(log,n=12)=>{ const L=log.filter(([,e])=>recited(e)||e.n).slice(-n).reverse(); return L.length?`<ul class="log">${L.map(([k,e])=>`<li><time datetime="${k}">${shortDate(k)}</time><span>${['h','r','b'].filter(t=>e[t]).map(t=>`${PARTS[t]}: ${fmtRange(e[t])} (${GRADES[e[t].g].n})`).join('<br>')}${e.n?`<br>${esc(e.n)}`:''}</span><span class="n">${ptsText(points(e))}</span></li>`).join('')}</ul>`:'<p class="note">تظهر هنا حصص التسميع بعد تسجيلها.</p>'; };
const figs=s=>`<div class="figs"><p><b>${s.rate===null?'—':ar(s.rate*100)+'٪'}</b><span>نسبة الحضور</span></p><p><b>${fmtPages(s.h)}</b><span>حفظ جديد</span></p><p><b>${fmtPages(s.rev)}</b><span>مراجعة</span></p><p><b>${s.avg}</b><span>متوسط التقدير</span></p><p><b>${ar(s.pts)}</b><span>نقطة</span></p></div>`;
const heroProfile=(st,p,sub,acts)=>`<div class="hero prof"><div><h1>${esc(st.name)}</h1><p>${sub}</p><p>المحفوظ: ${fmtPages(p.pages)}</p><p class="key"><span><i></i>جزء تام</span><span><i class="c"></i>جزء لم يكتمل</span></p>${acts}</div>${shamsa(p.juz,true,`أتم ${ar(p.full)} من ثلاثين جزءًا`)}</div>`;
const hosted=()=>S.mode==='server'||S.mode==='fire';
const parentLink=st=>hosted()?`${location.origin}${location.pathname}#p-${st.code}`:'';
const wa=(st,text)=>{ const n=phoneOf(st.phone,S.settings.cc); return n&&S.mode!=='demo'?`https://wa.me/${n}?text=${encodeURIComponent(text)}`:''; };
function vStudent(){ const st=S.students[ui.sid]; if(!st) return vStudents(); const log=logOf(st.id), link=parentLink(st), hello=`السلام عليكم ورحمة الله وبركاته\nهذه صفحة متابعة الطالب ${st.name} في الحلقة، فيها ورده اليومي وتقديره وحضوره:\n${link}\nالرابط خاص بكم، فلا تشاركوه.`;
  return head(heroProfile(st,prog(st),esc(groupName(st.group)),`<div class="acts daynav"><button class="gold" data-act="rec" data-id="${esc(st.id)}">تسميع اليوم</button><button data-act="edit" data-id="${esc(st.id)}">تعديل</button><button data-act="move" data-id="${esc(st.id)}">نقل</button><button data-act="delst" data-id="${esc(st.id)}">حذف</button></div>`))+
  `<main class="in"><div class="file"><div><section><h2>الورد القادم</h2>${wirdList(wird(st,logOf(st.id),recited(entryOf(st.id,today()))?'9':today()))}</section><section><h2>الحضور</h2>${strip(log)}</section>
  <section><h2>صفحة ولي الأمر</h2>${hosted()?`<p class="note">رابط خاص لا يحتاج إلى حساب. الإخوة المسجلون برقم الجوال نفسه يظهرون معًا.</p><div class="acts" style="margin-top:10px">${wa(st,hello)?`<a class="btn main" target="_blank" rel="noopener" href="${esc(wa(st,hello))}">إرسال الرابط بواتساب</a>`:''}<button class="btn" data-act="copy" data-t="${esc(link)}">نسخ الرابط</button><button class="btn" data-act="preview">معاينة الصفحة</button><button class="btn" data-act="newcode">إلغاء الرابط وإصدار غيره</button></div>`:`<p class="note">يصل ولي الأمر تقرير الحصة برسالة واتساب. ولصفحة متابعة دائمة برابط خاص، شغّل نسخة الخادم.</p><div class="acts" style="margin-top:10px"><button class="btn" data-act="preview">معاينة صفحة ولي الأمر</button></div>`}</section>
  </div><div>
  <section><h2>آخر ثلاثين يومًا</h2>${figs(summary(log,S.signals[st.id],addDays(today(),-29)))}</section>
  <section><h2>سجل التسميع</h2>${logList(log,20)}</section></div></div></main>`; }

/* ---------- التقارير ---------- */
function reportData(){ const from=addDays(today(),1-ui.range); return inGroup().map(st=>({st,s:summary(logOf(st.id),S.signals[st.id],from),w:concerns(logOf(st.id),today())})); }
function vReports(){ const R=reportData(), W=R.filter(r=>r.w.length), B=[...R].sort((a,b)=>b.s.pts-a.s.pts).filter(r=>r.s.pts>0).slice(0,5), sum=k=>R.reduce((t,r)=>t+r.s[k],0), d=sum('days');
  return head(`<div class="hero"><div><h1>تقرير الحلقة</h1><p>${shortDate(addDays(today(),1-ui.range))} إلى ${shortDate(today())}</p></div></div>`)+
  `<main class="in"><div class="tools"><select id="range" aria-label="المدة">${[[7,'آخر أسبوع'],[30,'آخر شهر'],[90,'آخر ثلاثة أشهر'],[365,'آخر سنة']].map(([v,n])=>`<option value="${v}" ${ui.range===v?'selected':''}>${n}</option>`).join('')}</select>${groupSel()}<button class="btn" data-act="csv">تصدير جدول إكسل</button></div>
  <div class="tally"><span><b>${d?ar(sum('came')/d*100)+'٪':'—'}</b>حضور الحلقة</span><span><b>${fmtPages(sum('h'))}</b>حفظ جديد</span><span><b>${fmtPages(sum('rev'))}</b>مراجعة</span></div>
  <div class="pair"><section><h2>يحتاجون إلى متابعة</h2>${W.length?`<ul class="warn">${W.map(r=>`<li data-sid="${esc(r.st.id)}"><b>${esc(r.st.name)}</b><span>${r.w.join('، ')}</span><button class="btn" data-act="open">فتح ملفه</button></li>`).join('')}</ul>`:'<p class="note">لا أحد، والحمد لله.</p>'}</section>
  <section><h2>لوحة الشرف</h2>${B.length?`<ol class="best" style="list-style:none;padding:0;margin:0">${B.map(r=>`<li>${shamsa(prog(r.st).juz)}<span><b>${esc(r.st.name)}</b><span>${ptsText(r.s.pts)}</span></span></li>`).join('')}</ol>`:'<p class="note">تظهر الأسماء بعد تسجيل أول حصة.</p>'}</section></div>
  <section><h2>جميع الطلاب</h2><table><thead><tr><th>الطالب</th><th>الحضور</th><th>الحفظ</th><th>المراجعة</th><th>النقاط</th></tr></thead><tbody>${R.map(({st,s})=>`<tr><th>${esc(st.name)}</th><td>${s.rate===null?'—':`${ar(s.rate*100)}٪<span class="meter"><i style="width:${s.rate*100}%"></i></span>`}</td><td>${fmtPages(s.h)}</td><td>${fmtPages(s.rev)}</td><td>${ar(s.pts)}</td></tr>`).join('')}</tbody></table>
  <p class="note" style="margin-top:12px">النقاط: الحضور ٢ والتأخر ١، والحفظ حتى ٥، وكل مراجعة حتى ٣، والمراجعة في البيت ١.</p></section></main>`; }

/* ---------- الإعدادات ---------- */
const vManage=()=>head('<div class="hero"><div><h1>الإعدادات</h1></div></div>')+`<main class="in"><div class="pair"><section><h2>الحلقة</h2><form class="sets" data-form="settings">
  <label class="f">اسم المسجد أو المجمع<input id="s-mosque" name="mosque" maxlength="80" value="${esc(S.settings.mosque)}"></label>  <label class="f">رمز الدولة لأرقام الجوال<input id="s-cc" name="cc" inputmode="numeric" maxlength="4" value="${esc(S.settings.cc||'966')}"></label>
  <div class="f"><h3>الحلقات ومعلموها</h3><div class="gl">${groups().map((g,i)=>`<div><input id="g-${i}" data-g="${esc(g.id)}" maxlength="60" aria-label="اسم الحلقة" value="${esc(g.name)}"><input id="gt-${i}" data-t="${esc(g.id)}" maxlength="80" aria-label="اسم المعلم" placeholder="اسم المعلم" value="${esc(teacherOf(g.id))}">${groups().length>1?`<button type="button" class="btn bad" data-act="delgroup" data-g="${esc(g.id)}">حذف</button>`:''}</div>`).join('')}</div><button type="button" class="link" data-act="addgroup" style="justify-self:start">إضافة حلقة</button></div>
  <button class="btn main" style="justify-self:start">حفظ الإعدادات</button></form></section><div>
  ${insSec()}${web?`<section><h2>المظهر</h2><div class="acts">${[['','فاتح'],['dark','داكن'],['auto','حسب الجهاز']].map(([v,n])=>`<button class="btn ${keep('theme')===v?'main':''}" data-act="theme" data-v="${v}" aria-pressed="${keep('theme')===v}">${n}</button>`).join('')}</div></section>`:''}  <section><h2>النسخة الاحتياطية</h2><p class="note">ملف واحد فيه كل الطلاب والسجلات. احفظه دوريًا، ويمكن استعادته من هنا.</p><div class="acts" style="margin-top:10px"><button class="btn" data-act="backup">تنزيل نسخة</button><label class="btn" tabindex="0">استعادة من ملف<input id="restore" type="file" accept=".json,application/json" hidden></label></div></section>
  ${hosted()?`<section><h2>كلمة المرور</h2><form class="sets" data-form="password"><label class="f">الحالية<input type="password" name="old" autocomplete="current-password" required></label><label class="f">الجديدة<small>٨ خانات على الأقل</small><input type="password" name="password" minlength="8" autocomplete="new-password" required></label>${web?'<p class="note">إن نسيتها لاحقًا، فاطلب رابط الاستعادة من مسؤول التطبيق.</p>':''}<div class="acts"><button class="btn">تغيير كلمة المرور</button><button type="button" class="btn bad" data-act="logout">تسجيل الخروج</button></div></form></section>`:''}</div></div></main>`;

/* ---------- صفحة ولي الأمر ---------- */
function vKid(d,preview){ const k=d.kids[ui.kid]||d.kids[0], st=k.student, log=k.log, T=today(), e=Object.fromEntries(log)[T], sig=k.signals[T]||{}, p=progress(memory(st,log).mem), last=[...log].reverse().find(([,x])=>recited(x)), after=recited(e)?'9':T, g=(d.settings.groups||[]).find(x=>x.id===st.group), tch=g?.teacher||d.settings.teacher;
  return `<header class="top"><div class="in"><div class="bar"><div class="brand">${esc(d.settings.mosque||'الحلقة')}<small>${esc([g&&!(tch&&g.name.includes(tch))&&g.name,tch&&'المعلم: '+tch].filter(Boolean).join('، '))}</small></div>${d.kids.length>1?`<div class="acts">${d.kids.map((x,i)=>`<button data-act="kid" data-n="${i}" class="${x===k?'gold':''}" aria-pressed="${x===k}">${esc(x.student.name)}</button>`).join('')}</div>`:''}</div>
  ${heroProfile(st,p,longDate(T),'')}</div></header>
  <main class="in">${preview?'':insBar()}<section style="margin-top:4px"><h2>حصة اليوم</h2>${e?`${e.a?`<p>الحضور: <b>${ATT[e.a]}</b></p>`:''}${recited(e)?resultList(e):''}${e.n?`<p class="say">${esc(e.n)}</p>`:''}`:sig.excuse?`<p>أُرسل استئذانكم: ${esc(sig.excuse)}</p>`:'<p class="note">لم تُسجَّل حصة اليوم بعد.</p>'}</section>
  ${!e?.a?.match(/[pl]/)&&last?`<section><h2>آخر تسميع، ${shortDate(last[0])}</h2>${resultList(last[1])}${last[1].n?`<p class="say">${esc(last[1].n)}</p>`:''}</section>`:''}
  <section><h2>المطلوب للحصة القادمة</h2>${wirdList(wird(st,log,after))}<div class="acts" style="margin-top:12px"><button class="btn ${sig.home?'':'main'}" data-act="home" ${preview?'disabled':''}>${sig.home?'سُجّلت مراجعة البيت اليوم (تراجع)':'راجعنا الورد في البيت'}</button><button class="btn" data-act="excuse" ${preview?'disabled':''}>استئذان عن الحضور</button></div></section>
  <section><h2>آخر ثلاثين يومًا</h2>${figs(summary(log,k.signals,addDays(T,-29)))}</section><section><h2>الحضور</h2>${strip(log)}</section><section><h2>سجل التسميع</h2>${logList(log,15)}</section>${preview?'':insSec()}</main>${foot}`; }

/* ---------- الدخول والبداية ---------- */
const DEMO_JUZ=Array.from({length:30},(_,i)=>i<30?1:0);
const gate=side=>`<div class="gate nobar"><div class="top">${shamsa(DEMO_JUZ,true,'شمسة من ثلاثين محرابًا بعدد أجزاء القرآن').replace(/<text[^>]*>[^<]*<\/text>/g,'')}<h1>حلقة</h1><p class="ayah">﴿ وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا ﴾</p><p>متابعة الحفظ والمراجعة بين المعلم والبيت</p></div><div class="side">${side}</div></div>${foot}`;
const vStart=()=>gate(`<h2>ابدأ حلقتك</h2><form data-form="start"><label class="f">اسم المسجد أو المجمع<input id="i-mosque" name="mosque" maxlength="80" required></label><label class="f">أسماء المعلمين<textarea id="i-teachers" name="teachers" rows="4" required></textarea><small>كل معلم في سطر، ولكل معلم حلقة. تعدّل أسماء الحلقات من الإعدادات.</small></label>${S.mode==='server'?'<label class="f">كلمة مرور للمعلم<small>٨ خانات على الأقل</small><input type="password" name="password" minlength="8" autocomplete="new-password" required></label>':''}<p class="err" role="alert">${esc(ui.err)}</p><button class="btn main">ابدأ</button></form><button class="link" data-act="demo" style="justify-self:start">استعرض التطبيق ببيانات تجريبية</button>`);
const vLogin=()=>gate(`<h2>دخول المعلم</h2><form data-form="login">${fire?'<label class="f">اسم المستخدم<input id="i-email" name="email" autocapitalize="none" spellcheck="false" dir="ltr" autocomplete="username" required></label>':''}<label class="f">كلمة المرور<input type="password" name="password" autocomplete="current-password" required></label><p class="err" role="alert">${esc(ui.err)}</p><button class="btn main">دخول</button></form><p class="note">ولي الأمر يدخل من الرابط الذي أرسله إليه المعلم.</p>`);

const vReset=()=>gate(`<h2>كلمة مرور جديدة</h2><p>أهلًا بعودتك. اختر كلمة مرور جديدة، وستفتح صفحتك بكل بياناتها.</p><form data-form="reset"><label class="f">اسم المستخدم<input value="${esc(ui.rec.name)}" name="email" dir="ltr" autocomplete="username" readonly></label><label class="f">كلمة المرور الجديدة<small>٨ خانات على الأقل</small><input type="password" id="i-new" name="password" minlength="8" autocomplete="new-password" required></label><p class="err" role="alert"></p><button class="btn main">حفظ ودخول</button></form>`);

/* ---------- الرسم ---------- */
function render(){ const a=document.activeElement, id=app.contains(a)&&a.id, dirty=id&&/^(s-|g-|i-)/.test(id); if(dirty&&ui.painted===ui.view+ui.tab) return; // لا نقطع الكتابة
  let caret; try{ caret=id&&a.selectionStart; }catch{}
  ui.painted=ui.view+ui.tab; document.body.className=ui.view==='kid'?'kid':ui.view==='app'?'desk':'nobar';
  app.innerHTML=ui.view==='load'?`<p class="wait">${ui.err?esc(ui.err):S.slow?'الاتصال بطيء، ما زلنا نحاول فتح الحلقة':'جارٍ فتح الحلقة'}</p>`:ui.view==='start'?vStart():ui.view==='login'?vLogin():ui.view==='reset'?vReset():ui.view==='kid'?vKid(kidData):({today:vToday,students:ui.sid?vStudent:vStudents,reports:vReports,manage:vManage}[ui.tab])()+foot;
  if(id){ const n=document.getElementById(id); n?.focus({preventScroll:true}); try{ if(caret!=null) n.setSelectionRange(caret,caret); }catch{} } }
let queued=0, down=false; addEventListener('pointerdown',()=>down=true,true); for(const x of ['pointerup','pointercancel']) addEventListener(x,()=>setTimeout(()=>down=false,60),true);
const later=()=>{ if(!queued) queued=setTimeout(function go(){ if(down){ queued=setTimeout(go,80); return; } queued=0; if(ui.view==='load'||(ui.view==='app'&&ui.tab!=='manage')) render(); },16); }; // لا نعيد الرسم أثناء اللمس
Store.statusChanged=()=>{ const b=$('.brand small'); if(b&&ui.view==='app') b.textContent=statusText()||teacherLine(); };
const fresh=()=>{ app.classList.add('fresh'); clearTimeout(fresh.t); fresh.t=setTimeout(()=>app.classList.remove('fresh'),1900); };
Store.changed=later; Store.failed=m=>toast(m); Store.needLogin=()=>{ if(ui.view!=='login'){ dlg.close(); ui.err='انتهت الجلسة. سجّل الدخول مرة أخرى، ولن يضيع ما سجلته.'; ui.view='login'; render(); } };
function rows(){ const r=$('#rows'); if(r) r.innerHTML=ui.tab==='today'?todayRows():studentRows(); }
function refreshRow(id){ const r=[...document.querySelectorAll('#rows .row')].find(x=>x.dataset.sid===id); if(r&&ui.tab==='today'){ const act=document.activeElement, a=r.contains(act)&&act.dataset.a; r.outerHTML=rowHTML(S.students[id]); if(a) [...document.querySelectorAll('#rows .row')].find(x=>x.dataset.sid===id)?.querySelector(`[data-a="${a}"]`).focus(); $('#tally').innerHTML=tally(); } }
let tt; function toast(text,html=''){ const t=$('#toast'); t.innerHTML=`<span>${esc(text)}</span>${html}`; (dlg.open?dlg:document.body).append(t); clearTimeout(tt); tt=setTimeout(()=>t.textContent='',html?9000:4000); }
function route(){ if(!groups().some(g=>g.id===ui.group)) ui.group=''; if(!route.on){ route.on=1; try{ const v=localStorage['halaqah.group']; if(groups().some(g=>g.id===v)) ui.group=v; }catch{} } const h=location.hash.slice(1); if(h.startsWith('p-')&&h.slice(2)!==kidCode&&hosted()) return location.reload(); ui.q=''; if(h.startsWith('t-')){ if(S.mode==='fire') ui.take=h.slice(2); history.replaceState(null,'','#students'); ui.tab='students'; ui.sid=''; } else if(h.startsWith('s-')){ ui.tab='students'; ui.sid=h.slice(2); } else { ui.sid=''; ui.tab=TABS.some(t=>t[0]===h)?h:'today'; } }
addEventListener('hashchange',()=>{ if(web&&location.hash.startsWith('#r-')) return location.reload(); if(ui.view!=='app') return; if(dlg.open) dlg.close(); route(); document.activeElement?.blur(); fresh(); render(); scrollTo(0,0); if(ui.take) openTake(ui.take); });

/* ---------- النوافذ ---------- */
function show(title,sub,body,foot,form){ dialog=form||null; document.body.append($('#toast')); const was=dlg.open, y=dlg.scrollTop, f=document.activeElement?.dataset?.k;
  dlg.innerHTML=`<form data-form="${form||''}" novalidate><div class="dh"><h2 id="dlg-title">${esc(title)}${sub?`<p>${esc(sub)}</p>`:''}</h2><button type="button" data-act="close" aria-label="إغلاق">×</button></div><div class="db">${body}</div>${foot?`<div class="df">${foot}</div>`:''}</form>`;
  if(!was) dlg.showModal(); else { dlg.scrollTop=y; if(f) dlg.querySelector(`[data-k="${f}"]`)?.focus({preventScroll:true}); } }
dlg.addEventListener('close',()=>{ document.body.append($('#toast')); dialog=null; ui.draft=null; });
function ask(title,text,label,fn){ show(title,'',`<p>${esc(text)}</p>`,`<button type="button" class="btn bad" data-act="yes">${esc(label)}</button><button type="button" class="btn" data-act="close">إلغاء</button>`); ask.fn=fn; }

function openRec(sid,date=ui.tab==='today'?ui.date:today()){ const st=S.students[sid],e=entryOf(sid,date),w=wird(st,logOf(sid),date),d=ui.draft={sid,date,a:e?.a||'p',n:e?.n||'',x:e?.x||0,p:{}};
  for(const t of ['h','r','b']){ const v=e?.[t]; d.p[t]=v?{on:true,f:v.f,t:v.t,m:v.m,g:v.g,auto:false}:w[t]?{on:false,f:w[t].f,t:w[t].t,m:0,g:3,auto:true}:null; } drawRec(); }
const picker=(t,w,[s,a])=>`<div class="pick"><b>${w==='f'?'من':'إلى'}</b><select data-k="${t}${w}s" aria-label="السورة">${SURAHS.map((x,i)=>`<option value="${i+1}" ${i+1===s?'selected':''}>${ar(i+1)}. ${x[0]}</option>`).join('')}</select><select data-k="${t}${w}a" aria-label="الآية">${Array.from({length:SURAHS[s-1][1]},(_,i)=>`<option value="${i+1}" ${i+1===a?'selected':''}>${ar(i+1)}</option>`).join('')}</select></div>`;
function drawRec(){ const d=ui.draft, st=S.students[d.sid];
  const part=t=>{ const p=d.p[t]; if(!p) return `<div class="part"><div class="rng"><span><b>${PARTS[t]}</b>: لا يوجد ورد مقترح</span><button type="button" class="link" data-act="mk" data-t="${t}">إضافة</button></div></div>`; const ok=validRange(p);
    return `<div class="part ${p.on?'on':''}"><label class="ck"><input type="checkbox" data-k="${t}on" ${p.on?'checked':''}>${PARTS[t]}</label><div class="rng"><span>${ok?`${fmtRange(p)} <small class="note">(${fmtPages(pagesIn(p))})</small>`:'<span class="err">نهاية المقدار قبل بدايته</span>'}</span><button type="button" class="link" data-act="pick" data-t="${t}" data-k="${t}pk" aria-expanded="${!!p.pick}">${p.pick?'إخفاء':'تغيير المقدار'}</button></div>
    ${p.pick?picker(t,'f',p.f)+picker(t,'t',p.t):''}<div class="ms"><div class="step" role="group" aria-label="عدد الأخطاء"><span>الأخطاء</span><button type="button" data-act="err" data-t="${t}" data-n="-1" data-k="${t}m" aria-label="إنقاص خطأ">−</button><output>${ar(p.m)}</output><button type="button" data-act="err" data-t="${t}" data-n="1" data-k="${t}p" aria-label="زيادة خطأ">+</button></div>
    <div class="gr" role="group" aria-label="التقدير">${[3,2,1,0].map(g=>`<button type="button" class="g${g}" data-act="grade" data-t="${t}" data-g="${g}" data-k="${t}g${g}" aria-pressed="${p.on&&p.g===g}">${GRADES[g].n}</button>`).join('')}</div></div></div>`; };
  show(st.name,shortDate(d.date),`<div class="att">${Object.entries(ATT).map(([a,n])=>`<button type="button" class="${a}" data-act="datt" data-a="${a}" data-k="a${a}" aria-pressed="${d.a===a}">${n}</button>`).join('')}</div>${d.a==='x'||d.a==='e'?'':['h','r','b'].map(part).join('')}
    <label class="f">ملاحظة لولي الأمر<textarea data-k="n" id="rec-n" maxlength="500">${esc(d.n)}</textarea></label><div class="chips">${['ما شاء الله، حفظ متقن','أحسنت في الترتيل','يُراجع مخارج الحروف','يحتاج إلى تكرار المحفوظ في البيت'].map(x=>`<button type="button" data-act="phrase">${x}</button>`).join('')}</div>
    <div class="step"><span style="flex:1">نقاط إضافية</span><button type="button" data-act="bonus" data-n="-1" data-k="b-" aria-label="إنقاص نقطة">−</button><output>${ar(d.x)}</output><button type="button" data-act="bonus" data-n="1" data-k="b+" aria-label="زيادة نقطة">+</button></div><p class="err" id="rec-err" role="alert"></p>`,
    `<button class="btn main">حفظ</button><button type="button" class="btn" data-act="savenext">حفظ والتالي</button>${entryOf(d.sid,d.date)?'<button type="button" class="btn bad" data-act="clear">مسح</button>':''}`,'rec'); }
function saveRec(next){ const d=ui.draft, e={a:d.a}; if(d.a==='p'||d.a==='l') for(const t of ['h','r','b']){ const p=d.p[t]; if(p?.on){ if(!validRange(p)){ $('#rec-err').textContent=`صحّح مقدار ${PARTS[t]} ثم احفظ.`; return; } e[t]={f:p.f,t:p.t,m:p.m,g:p.g}; } }
  if(d.n.trim()) e.n=d.n.trim(); if(d.x) e.x=d.x; Store.saveEntry(d.sid,d.date,e); const st=S.students[d.sid], L=inGroup(), i=L.indexOf(st), nx=next&&[...L.slice(i+1),...L.slice(0,i)].find(s=>{ const x=entryOf(s.id,d.date); return !recited(x)&&x?.a!=='x'&&x?.a!=='e'; });
  const date=d.date; dlg.close(); render(); if(nx){ openRec(nx.id,date); toast('حُفظ تسميع '+st.name); } else { const u=wa(st,report(st,logOf(st.id),date,S.settings,parentLink(st))); toast(next?'حُفظ، ولم يبقَ أحد':'حُفظ تسميع '+st.name,u?`<a target="_blank" rel="noopener" href="${esc(u)}" data-sent="${esc(st.id)}" data-d="${date}">إرسال لولي الأمر</a>`:''); } }

function openSend(){ const L=inGroup().filter(s=>entryOf(s.id,ui.date)); show('تقارير اليوم',shortDate(ui.date),L.length?`<p class="note">اضغط اسم كل طالب لتفتح رسالة واتساب جاهزة لولي أمره، ثم أرسلها.</p><ul class="warn">${L.map(s=>{ const t=report(s,logOf(s.id),ui.date,S.settings,parentLink(s)), u=wa(s,t); return `<li><b>${esc(s.name)}</b><span class="note" style="color:var(--soft)">${entryOf(s.id,ui.date).s?'فُتحت الرسالة':u?'':S.mode==='demo'?'':'لا يوجد جوال'}</span>${u?`<a class="btn" target="_blank" rel="noopener" href="${esc(u)}" data-sent="${esc(s.id)}" data-d="${ui.date}">واتساب</a>`:''}<button type="button" class="btn" data-act="copy" data-t="${esc(t)}">نسخ الرسالة</button></li>`; }).join('')}</ul>`:'<p>سجّل الحضور أو التسميع أولًا، ثم أرسل التقارير من هنا.</p>'); }

const sec=(title,body)=>`<fieldset class="sec"><legend>${title}</legend>${body}</fieldset>`;
const opt=(L,v)=>L.map(([k,n])=>`<option value="${k}" ${Math.abs(k-v)<.01?'selected':''}>${n}</option>`).join('');
const choice=(name,v,L)=>`<div class="ch">${L.map(([k,n,d])=>`<label><input type="radio" name="${name}" value="${k}" ${v===k?'checked':''}><span>${n}${d?`<small>${d}</small>`:''}</span></label>`).join('')}</div>`;
const dirField=s=>`<div class="f"><b>اتجاه الحفظ</b>${choice('dir',s.dir==='up'?'up':'down',[['down','من الناس إلى البقرة','يبدأ بقصار السور'],['up','من البقرة إلى الناس','بترتيب المصحف']])}</div>`;
const planFields=(s={})=>`<label class="ln"><span>حفظ جديد</span><select name="size">${opt(PORTIONS.slice(0,8),s.size??.5)}</select></label>
  <label class="ln"><span>مراجعة قريبة<small>آخر ما حفظه</small></span><select name="near">${opt([[0,'بدون'],...PORTIONS.slice(3)],s.near??3)}</select></label>
  <label class="ln"><span>مراجعة بعيدة<small>محفوظه القديم</small></span><select name="far">${opt([[0,'بدون'],...PORTIONS.slice(3)],s.far??5)}</select></label>`;
const groupLabel=g=>g.teacher&&!g.name.includes(g.teacher)?`${g.name} (${g.teacher})`:g.name;
const groupField=v=>`<label class="f">الحلقة<select name="group">${groups().map(g=>`<option value="${esc(g.id)}" ${v===g.id?'selected':''}>${esc(groupLabel(g))}</option>`).join('')}</select></label>`;
const ayahOpts=(s,a)=>s?Array.from({length:SURAHS[s-1][1]},(_,i)=>`<option value="${i+1}" ${i+1===a?'selected':''}>${ar(i+1)}</option>`).join(''):'<option value="">—</option>';
function openStudent(st){ ui.edit=st?.id||''; const had=!!st?.start; show(st?'تعديل بيانات الطالب':'إضافة طالب',st?.name||'',
  sec('بيانات الطالب',`<label class="f">الاسم الثلاثي<input name="name" id="f-name" maxlength="80" autocomplete="off" required value="${esc(st?.name)}"></label>
    <label class="f">رقم جوال ولي الأمر<input name="phone" id="f-phone" class="tel" type="tel" inputmode="tel" lang="en" dir="ltr" autocomplete="off" maxlength="20" placeholder="0501234567" aria-describedby="f-phone-h" value="${esc(latin(st?.phone))}"><small id="f-phone-h">اكتبه بالأرقام الإنجليزية، مثل <bdi dir="ltr">0501234567</bdi></small></label>${groupField(st?.group||ui.group)}`)+
  sec('محفوظه الحالي',dirField(st||{})+`<div class="f"><b>هل يحفظ شيئًا قبل التسجيل؟</b>${choice('had',had?'1':'0',[['0','لا، يبدأ من الأول'],['1','نعم، يحفظ']])}</div>
    <div class="last" ${had?'':'hidden'}><b>آخر موضع وصل إليه</b><div class="two"><label class="f">السورة<select name="ss" data-k="ss">${SURAHS.map((x,i)=>`<option value="${i+1}" ${(st?.start?.[0]||78)===i+1?'selected':''}>${ar(i+1)}. ${x[0]}</option>`).join('')}</select></label><label class="f">الآية<select name="sa">${ayahOpts(st?.start?.[0]||78,st?.start?.[1]||40)}</select></label></div></div>`)+
  sec('ورده في كل حصة',planFields(st))+`<p class="pv" id="pv" aria-live="polite"></p><p class="err" role="alert"></p>`,
  `<button class="btn main">${st?'حفظ التعديلات':'إضافة الطالب'}</button>${st?'':''}<button type="button" class="btn" data-act="close">إلغاء</button>`,'student'); preview(); }
// نقل الطالب: داخل حلقات المعلم مباشرة، أو إلى معلم آخر برابط استلام
const stActs=st=>[['edit','تعديل البيانات','الاسم والجوال والورد والمحفوظ'],['move','نقل إلى حلقة أخرى','مع سجل حفظه وحضوره كاملًا'],['delst','حذف الطالب','حذف نهائي مع سجله']];
const toStudents=()=>{ if(location.hash==='#students') render(); else location.hash='students'; };
const moveLink=o=>`${location.origin}${location.pathname}#t-${o.code}`;
function openMove(st){ const own=groups().filter(g=>g.id!==st.group), other=S.mode==='fire'; ui.edit=st.id;
  if(!own.length&&!other) return show('نقل '+st.name,'','<p>لا توجد حلقة أخرى. أضف حلقة من الإعدادات، ثم انقل الطالب إليها.</p>','<button type="button" class="btn" data-act="close">إغلاق</button>');
  show('نقل '+st.name,'من '+groupName(st.group),`<label class="f">إلى أين ينتقل؟<select name="to">${own.map(g=>`<option value="${esc(g.id)}">${esc(groupLabel(g))}</option>`).join('')}${other?'<option value="*">معلم آخر له حساب مستقل</option>':''}</select></label>
  ${other?`<p class="note">عند النقل إلى معلم آخر يظهر لك رابط ترسله إليه. ينتقل الطالب بسجله كاملًا عندما يفتح الرابط ويقبله، ويبقى رابط ولي الأمر كما هو. ويمكنك إلغاء النقل قبل أن يستلمه.</p>`:''}<p class="err" role="alert"></p>`,'<button class="btn main">نقل الطالب</button><button type="button" class="btn" data-act="close">إلغاء</button>','move'); }
function moveSent(o){ const link=moveLink(o), text=`السلام عليكم ورحمة الله وبركاته\nنقلت إليك الطالب ${o.name} مع سجل حفظه. افتح الرابط وأنت داخل بحسابك في تطبيق حلقة، ثم اضغط استلام:\n${link}`;
  show('أرسل الرابط إلى المعلم',o.name,`<p>بقيت خطوة واحدة: أرسل هذا الرابط إلى المعلم الجديد ليستلم الطالب.</p><p class="pv"><bdi dir="ltr" style="word-break:break-all">${esc(link)}</bdi></p>`,`<a class="btn main" target="_blank" rel="noopener" href="${esc('https://wa.me/?text='+encodeURIComponent(text))}">إرسال بواتساب</a><button type="button" class="btn" data-act="copy" data-t="${esc(link)}">نسخ الرابط</button><button type="button" class="btn" data-act="close">إغلاق</button>`); }
async function openTake(code){ ui.take=''; try{ const m=await Store.back.peek(code);
  show('استلام طالب',m.student.name,`<p>نقله إليك <b>${esc(m.teacher||'معلم آخر')}</b>${m.group?` من ${esc(m.group)}`:''}، ومعه سجل ${plural(m.log.length,'يوم واحد','يومين','أيام','يومًا')}.</p><input type="hidden" name="code" value="${esc(code)}">${groupField(ui.group)}<p class="err" role="alert"></p>`,'<button class="btn main">استلام الطالب</button><button type="button" class="btn" data-act="close">لاحقًا</button>','take'); }catch(e){ show('استلام طالب','',`<p>${esc(e.message)}</p>`,'<button type="button" class="btn" data-act="close">إغلاق</button>'); } }
const pendingMoves=()=>S.settings.out?.length?`<section class="panel wait-out"><h2>بانتظار استلام المعلم الآخر</h2><ul class="warn">${S.settings.out.map(o=>`<li><b>${esc(o.name)}</b><span class="note">نُقل ${shortDate(o.at)}</span><button class="btn" data-act="sentmove" data-c="${esc(o.code)}">إرسال الرابط</button><button class="btn bad" data-act="undo" data-c="${esc(o.code)}">إلغاء النقل</button></li>`).join('')}</ul></section>`:'';
const startOf=f=>f.had.value==='1'?[+f.ss.value,+f.sa.value]:null;
function preview(){ const f=dlg.querySelector('form'), el=$('#pv'); if(!el) return; f.querySelector('.last').hidden=f.had.value!=='1';
  const st={...planOf(f),start:startOf(f)}, w=wird(st,[]); el.innerHTML=`<b>${ui.edit?'ورده من هذا الموضع':'أول ورد له'}:</b> ${w.h?fmtRange(w.h):'أتم الحفظ، ووِرده مراجعة'}${st.start?`<br><b>محفوظه:</b> ${fmtPages(progress(memory(st,[]).mem).pages)}`:''}`; }
const openBulk=()=>show('إضافة قائمة أسماء','',sec('الأسماء',`<label class="f">كل طالب في سطر، وبعده جوال ولي أمره<textarea name="names" id="f-names" rows="7" placeholder="عبدالله محمد 0501234567&#10;سعد إبراهيم 0507654321"></textarea><small>الأرقام بالإنجليزية، ويمكن ترك الجوال وإضافته لاحقًا</small></label>${groupField(ui.group)}`)+sec('الورد في كل حصة، للجميع',dirField({})+planFields())+`<p class="note">بعد الإضافة، افتح ملف من يحفظ من قبل وحدّد آخر موضع وصل إليه.</p><p class="err" role="alert"></p>`,'<button class="btn main">إضافة الطلاب</button><button type="button" class="btn" data-act="close">إلغاء</button>','bulk');

async function save(name,text,type){ try{ if(hosted()){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([text],{type})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),5000); } else if(downloads) await downloads.save({filename:name,data:new Blob([text],{type})}); else if(await copy(text)) toast('التنزيل غير متاح هنا، فنُسخ المحتوى'); }catch{ toast('لم يُحفظ الملف'); } }
async function copy(t){ try{ await navigator.clipboard.writeText(t); return true; }catch{ toast('تعذّر النسخ من هذا المتصفح'); return false; } }

/* ---------- الأحداث ---------- */
const A={
  async install(){ if(!promptIt) return howInstall(); const p=promptIt; promptIt=null; p.prompt(); await p.userChoice.catch(()=>{}); },
  noins(b){ keep('ins','1'); b.closest('.ins').remove(); toast(atKid()?'تجد التثبيت أسفل الصفحة':'تجد التثبيت في الإعدادات'); },
  theme(b){ keep('theme',b.dataset.v); theme(b.dataset.v); render(); },
  open(b,sid){ location.hash='s-'+sid; },
  att(b,sid){ const e={...(entryOf(sid,ui.date)||{})}; if(e.a===b.dataset.a) delete e.a; else e.a=b.dataset.a; const go=()=>{ if(e.a==='x'||e.a==='e'){ delete e.h; delete e.r; delete e.b; } Store.saveEntry(sid,ui.date,Object.keys(e).length?e:null); refreshRow(sid); };
    if((e.a==='x'||e.a==='e')&&recited(e)) ask('تغيير الحضور','سُجّل لهذا الطالب تسميع في هذا اليوم. سيُمسح التسميع عند تسجيل غيابه.','مسح التسميع وتغيير الحضور',go); else go(); },
  rec(b,sid){ openRec(b.dataset.id||sid); },
  day(b){ const n=+b.dataset.n; ui.date=n?addDays(ui.date,n):today(); render(); },
  allp(){ let n=0; for(const s of inGroup()){ const e=entryOf(s.id,ui.date); if(e?.a) continue; Store.saveEntry(s.id,ui.date,{...(e||{}),a:sigOf(s.id,ui.date)?.excuse?'e':'p'}); n++; } render(); toast(n?'حُضّر '+plural(n,'طالب واحد','طالبان','طلاب','طالبًا'):'الجميع مُحضَّرون'); },
  left(){ ui.left=!ui.left; render(); }, send:openSend, add(){ openStudent(); }, bulk:openBulk, edit(b){ openStudent(S.students[b.dataset.id]); }, close(){ dlg.close(); }, yes(){ const f=ask.fn; dlg.close(); f(); },
  async copy(b){ if(await copy(b.dataset.t)) toast('نُسخ'); },
  preview(){ const st=S.students[ui.sid]; ui.kid=0; show('كما يراها ولي الأمر','',`<div style="margin:-16px -18px">${vKid({settings:S.settings,kids:[{student:st,log:logOf(st.id),signals:S.signals[st.id]||{}}]},true)}</div>`); },
  newcode(){ const st=S.students[ui.sid]; ask('إصدار رابط جديد','سيتوقف الرابط الحالي عن العمل، وترسل لولي الأمر الرابط الجديد.','إصدار رابط جديد',()=>{ Store.saveStudent({...st,code:rid(12)}); render(); toast('صدر رابط جديد'); }); },
  opts(b,sid){ const st=S.students[sid]; show(st.name,groupName(st.group),`<div class="menu">${stActs(st).map(([a,n,d])=>`<button type="button" class="${a==='delst'?'bad':''}" data-act="${a}" data-id="${esc(sid)}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>`); },
  delst(b){ const st=S.students[b.dataset.id]; ask('حذف '+st.name,'سيُحذف الطالب وسجل حفظه وحضوره، ويتوقف رابط ولي أمره. لا يمكن التراجع. إن كان سينتقل إلى معلم آخر فاختر «نقل» بدل الحذف.','حذف الطالب',()=>{ Store.deleteStudent(st.id); toStudents(); toast('حُذف '+st.name); }); },
  move(b){ openMove(S.students[b.dataset.id]); },
  async undo(b){ b.disabled=true; try{ const n=await Store.back.undo(b.dataset.c); render(); toast('أُلغي النقل، وعاد '+n+' إلى حلقتك'); }catch(e){ b.disabled=false; toast(e.message); } },
  sentmove(b){ const o=S.settings.out.find(x=>x.code===b.dataset.c); if(o) moveSent(o); },
  clear(){ const d=ui.draft; Store.saveEntry(d.sid,d.date,null); dlg.close(); render(); toast('مُسح تسجيل هذا اليوم'); },
  savenext(){ saveRec(true); },
  datt(b){ ui.draft.a=b.dataset.a; drawRec(); }, mk(b){ const st=S.students[ui.draft.sid],f=st.dir==='up'?[1,1]:[114,1]; ui.draft.p[b.dataset.t]={on:true,f,t:[f[0],SURAHS[f[0]-1][1]],m:0,g:3,auto:true,pick:true}; drawRec(); },
  pick(b){ const p=ui.draft.p[b.dataset.t]; p.pick=!p.pick; drawRec(); },
  err(b){ const p=ui.draft.p[b.dataset.t]; p.m=Math.max(0,Math.min(99,p.m+ +b.dataset.n)); p.on=true; if(p.auto) p.g=gradeFor(p.m); drawRec(); },
  grade(b){ const p=ui.draft.p[b.dataset.t]; p.g=+b.dataset.g; p.on=true; p.auto=false; drawRec(); },
  bonus(b){ ui.draft.x=Math.max(-20,Math.min(20,ui.draft.x+ +b.dataset.n)); drawRec(); },
  phrase(b){ const d=ui.draft; d.n=(d.n.trim()?d.n.trim()+'، ':'')+b.textContent; drawRec(); },
  addgroup(){ syncSettings(); Store.saveSettings({...S.settings,groups:[...groups(),{id:rid(6),name:'حلقة جديدة',teacher:''}]}); document.activeElement.blur(); render(); $('.gl div:last-child input').focus(); $('.gl div:last-child input').select(); },
  delgroup(b){ const g=b.dataset.g; if(list().some(s=>s.group===g)) return toast('انقل طلاب هذه الحلقة إلى حلقة أخرى قبل حذفها'); syncSettings(); Store.saveSettings({...S.settings,groups:groups().filter(x=>x.id!==g)}); if(ui.group===g) ui.group=''; render(); },
  csv(){ const R=reportData(), q=v=>`"${String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')}"`; save(`halaqah-${today()}.csv`,'\ufeff'+[['الطالب','الحلقة','الحصص','حضر','غاب','استأذن','أوجه الحفظ','أوجه المراجعة','متوسط التقدير','النقاط'],...R.map(({st,s})=>[st.name,groupName(st.group),s.days,s.came,s.abs,s.exc,s.h.toFixed(1),s.rev.toFixed(1),s.avg,s.pts])].map(r=>r.map(q).join(',')).join('\r\n'),'text/csv'); },
  backup(){ save(`halaqah-backup-${today()}.json`,JSON.stringify({app:'halaqah',v:1,settings:(({rec,out,...x})=>x)(S.settings),students:list(),entries:list().flatMap(s=>logOf(s.id).map(([d,e])=>[s.id,d,e]))}),'application/json'); },
  begin(){ wipe(); history.replaceState(null,'',location.pathname+location.search); boot(true); }, demo(){ demo.from=S.mode; demoData(); ui.view='app'; route(); render(); scrollTo(0,0); },
  async logout(){ if(fire){ await fire.logout(); return location.replace(location.pathname); } await call('POST','logout').catch(()=>{}); server.clear(); wipe(); ui.err=''; ui.view='login'; render(); },
  kid(b){ ui.kid=+b.dataset.n; render(); },
  async home(b){ const k=kidData.kids[ui.kid]; b.disabled=true; await signal({home:!k.signals[today()]?.home}); render(); },
  excuse(){ const T=today(); show('استئذان عن الحضور',kidData.kids[ui.kid].student.name,`<label class="f">اليوم<input type="date" name="date" min="${T}" max="${addDays(T,28)}" value="${T}" required></label><label class="f">السبب<input name="excuse" maxlength="200" required></label><p class="err" role="alert"></p>`,'<button class="btn main">إرسال للمعلم</button>','excuse'); },
};
const demo={from:''};
async function signal(o){ const k=kidData.kids[ui.kid], d=o.date||today(); try{ const {date,...v}=o; k.signals[d]=parentApi?await parentApi.signal(k.student.id,d,v,k.signals[d]):await call('POST',`parent/${kidCode}/signal`,{sid:k.student.id,date:d,...v}); return true; }catch(e){ toast(e.status?e.message:'لا يوجد اتصال. حاول مرة أخرى.'); return false; } }
function syncSettings(){ const f=$('[data-form=settings]'); S.settings={...S.settings,mosque:f.mosque.value.trim(),cc:latin(f.cc.value).replace(/\D/g,'').replace(/^0+/,'')||'966',groups:[...f.querySelectorAll('input[data-g]')].map(i=>({id:i.dataset.g,name:i.value.trim()||'حلقة',teacher:i.nextElementSibling.value.trim()}))}; S.settings.teacher=S.settings.groups[0]?.teacher||''; }
document.addEventListener('click',ev=>{ const s=ev.target.closest('[data-sent]'); if(s){ const e=entryOf(s.dataset.sent,s.dataset.d); if(e&&!e.s) Store.saveEntry(s.dataset.sent,s.dataset.d,{...e,s:1}); if(dlg.open) s.previousElementSibling.textContent='فُتحت الرسالة'; return; }
  const b=ev.target.closest('[data-act]'); if(b&&!b.disabled) A[b.dataset.act]?.(b,b.closest('[data-sid]')?.dataset.sid); if(ev.target===dlg&&dialog!=='rec'&&dialog!=='bulk'&&dialog!=='student') dlg.close(); });
document.addEventListener('input',ev=>{ const t=ev.target; if(t.id==='f-phone'){ const v=latin(t.value).replace(/[^\d+\s-]/g,''); if(v!==t.value) t.value=v; } if(t.id==='q'){ ui.q=t.value; rows(); } if(t.id==='rec-n'&&ui.draft) ui.draft.n=t.value; });
document.addEventListener('change',async ev=>{ const t=ev.target,k=t.dataset.k; if(t.id==='group'){ ui.group=t.value; try{ localStorage['halaqah.group']=t.value; }catch{} render(); } if(t.id==='range'){ ui.range=+t.value; render(); }
  if(k==='ss') dlg.querySelector('[name=sa]').innerHTML=ayahOpts(+t.value,+t.value?SURAHS[t.value-1][1]:0);
  if(dialog==='student') preview();
  if(ui.draft&&k&&k!=='n'){ const p=ui.draft.p[k[0]]; if(k.slice(1)==='on') p.on=t.checked; else if(k.length===3){ const w=k[1]==='f'?'f':'t'; if(k[2]==='s') p[w]=[+t.value,w==='f'?1:SURAHS[t.value-1][1]]; else p[w]=[p[w][0],+t.value]; p.on=true; } drawRec(); }
  if(t.id==='restore'&&t.files[0]) try{ const b=JSON.parse(await t.files[0].text()); if(b.app!=='halaqah'||!Array.isArray(b.students)||!Array.isArray(b.entries)||!b.settings?.groups) throw 0; t.value=''; ask('استعادة النسخة',`في الملف ${plural(b.students.length,'طالب واحد','طالبان','طلاب','طالبًا')}. ستحل بياناته محل بيانات الطلاب أنفسهم هنا.`,'استعادة',async()=>{ toast('جارٍ الاستعادة'); try{ await Store.importAll(b); render(); toast('اكتملت الاستعادة'); }catch(e){ toast(e.message||'لم تكتمل الاستعادة'); } }); }catch{ t.value=''; toast('هذا الملف ليس نسخة احتياطية من التطبيق'); } });
const F={
  async reset(f){ if(f.password.value.length<8) throw Error('كلمة المرور ٨ خانات على الأقل'); await fire.password(ui.rec.pass,f.password.value); ui.rec=null; document.activeElement?.blur(); ui.view='load'; render(); await openFire(); toast('تغيّرت كلمة المرور'); },
  async start(f){ const T=f.teachers.value.split('\n').map(x=>x.trim().slice(0,80)).filter(Boolean); if(!T.length) throw Error('اكتب اسم معلم واحد على الأقل.'); if(!f.mosque.value.trim()) throw Error('اكتب اسم المسجد.'); const settings={mosque:f.mosque.value.trim(),teacher:T[0],cc:'966',groups:T.map(t=>({id:rid(6),name:'حلقة '+t,teacher:t}))}; if(S.mode==='server'){ await call('POST','setup',{password:f.password.value,settings}); S.settings=settings; } else Store.saveSettings(settings); ui.err=''; ui.view='app'; route(); render(); scrollTo(0,0); },
  async login(f){ if(fire){ await fire.login(f.email.value.trim(),f.password.value); ui.err=''; ui.view='load'; document.activeElement?.blur(); render(); return openFire(); } await call('POST','login',{password:f.password.value}); ui.err=''; await openServer(); },
  settings(){ syncSettings(); Store.saveSettings(S.settings); document.activeElement.blur(); render(); toast('حُفظت الإعدادات'); },
  async password(f){ if(f.password.value.length<8) throw Error('كلمة المرور ٨ خانات على الأقل'); fire?await fire.password(f.old.value,f.password.value):await call('POST','password',{old:f.old.value,password:f.password.value}); f.reset(); toast('تغيّرت كلمة المرور'); },
  rec(){ saveRec(false); },
  student(f){ const name=f.name.value.trim(); if(!name) throw Error('اكتب اسم الطالب.'); const phone=latin(f.phone.value).trim(); if(phone&&!phoneOf(phone,S.settings.cc)) throw Error('رقم الجوال غير مكتمل. اكتبه بالإنجليزية مثل 0501234567.'); const old=ui.edit&&S.students[ui.edit];
    const st={...(old||{id:rid(8),code:rid(12)}),name,phone,...planOf(f),start:startOf(f)}; Store.saveStudent(st); dlg.close(); render(); toast(old?'حُفظت بيانات '+name:'أُضيف '+name); },
  bulk(f){ const L=f.names.value.split('\n').map(l=>{ const m=latin(l).match(/[+\d][\d\s-]{7,}$/); return {name:(m?l.slice(0,m.index):l).replace(/[،,\t]+$/,'').trim().slice(0,80),phone:m?m[0].trim():''}; }).filter(x=>x.name); if(!L.length) throw Error('اكتب اسمًا واحدًا على الأقل.');
    const plan=planOf(f); Store.saveStudents(L.map(x=>({id:rid(8),code:rid(12),...x,...plan,start:null}))); dlg.close(); render(); toast('أُضيف '+plural(L.length,'طالب واحد','طالبان','طلاب','طالبًا')); },
  async move(f){ const st=S.students[ui.edit], to=f.to.value; if(to!=='*'){ Store.saveStudent({...st,group:to}); dlg.close(); render(); return toast(`نُقل ${st.name} إلى ${groupName(to)}`); }
    if(!navigator.onLine) throw Error('النقل إلى معلم آخر يحتاج إلى اتصال.'); const o=await Store.back.give(st); toStudents(); moveSent(o); },
  async take(f){ if(!navigator.onLine) throw Error('الاستلام يحتاج إلى اتصال.'); const n=await Store.back.take(f.code.value,f.group.value); dlg.close(); toStudents(); toast('استلمت الطالب '+n); },
  async excuse(f){ if(!f.excuse.value.trim()||!f.date.value) throw Error('اختر اليوم واكتب السبب.'); if(await signal({date:f.date.value,excuse:f.excuse.value.trim()})){ dlg.close(); render(); toast('وصل استئذانكم إلى المعلم'); } },
};
const planOf=f=>({group:f.group.value,dir:f.dir.value,size:+f.size.value,near:+f.near.value,far:+f.far.value});
document.addEventListener('submit',async ev=>{ ev.preventDefault(); const f=ev.target, h=F[f.dataset.form]; if(!h) return; const er=f.querySelector('.err'), btn=f.querySelector('.main'); if(er) er.textContent=''; if(btn) btn.disabled=true;
  try{ await h(f); }catch(e){ const m=e.status||!(e instanceof TypeError)?e.message:'لا يوجد اتصال. حاول مرة أخرى.'; if(!(e.status||/^[\u0600-\u06ff]/.test(e.message))) console.error(e); er?er.textContent=m:toast(m); } if(btn) btn.disabled=false; });
setInterval(()=>{ if(today()!==lastDay){ if(ui.date===lastDay) ui.date=today(); lastDay=today(); if(!dlg.open) render(); } },30000);

/* ---------- التشغيل ---------- */
async function openFire(){ wipe(); S.mode='fire'; const b=fire.back(S,{failed:m=>toast(m),changed:()=>Store.changed(),statusChanged:()=>Store.statusChanged(),putEntry,logOf,phoneOf,rid,today}); Store.back=b;
  try{ await b.start(); ui.view=S.settings?'app':'start'; route(); }catch(e){ ui.view='load'; ui.err=e.message; } render(); if(ui.take&&ui.view==='app') openTake(ui.take); }
async function bootFire(){ render(); try{
  if(location.hash.startsWith('#p-')){ kidCode=location.hash.slice(3); S.mode='kid'; S.settings={}; parentApi=await import('./parent.js'); await loadKid(); if(keep('kid')) keep('kid',kidCode); document.addEventListener('visibilitychange',()=>{ if(!document.hidden) loadKid().catch(()=>{}); }); return; }
  fire??=await import('./teacher.js'); if(location.hash.startsWith('#r-')){ const c=location.hash.slice(3); history.replaceState(null,'',location.pathname); await fire.user(); try{ ui.rec=await fire.recover(c); ui.view='reset'; }catch(e){ ui.err=e.message; ui.view='login'; } return render(); }
  if(await fire.user()) return await openFire(); const k=installed()&&!location.hash&&keep('kid'); if(k){ location.hash='p-'+k; return location.reload(); } ui.view='login';
  }catch(e){ ui.view='load'; ui.err=e.status?e.message:'لا يوجد اتصال. أعد فتح الصفحة.'; console.warn(e); } render(); }
async function openServer(){ await server.pull(); ui.view='app'; route(); document.activeElement?.blur(); render(); }
async function loadKid(){ kidData=parentApi?await parentApi.load(kidCode):await call('GET','parent/'+kidCode); if(ui.kid>=kidData.kids.length) ui.kid=0; ui.view='kid'; document.title=kidData.kids[0].student.name; if(!dlg.open) render(); }
async function boot(real){ ui.err=''; fresh();
  if($('meta[name=halaqah-firebase]')) return bootFire();
  if($('meta[name=halaqah-server]')){ S.mode='server'; server??=serverBack(); Store.back=server;
    if(location.hash.startsWith('#p-')){ kidCode=location.hash.slice(3); S.mode='kid'; S.settings={}; try{ await loadKid(); document.addEventListener('visibilitychange',()=>{ if(!document.hidden) loadKid().catch(()=>{}); }); }catch(e){ ui.view='load'; ui.err=e.status?e.message:'لا يوجد اتصال. أعد فتح الصفحة.'; render(); } return; }
    try{ S.now=0; const me=await call('GET','me'); if(!me.setup) ui.view='start'; else if(!me.auth) ui.view='login'; else return await openServer(); }catch(e){ ui.view='load'; ui.err=e.status?e.message:'لا يوجد اتصال. أعد فتح الصفحة.'; } return render(); }
  if(real&&!cloud&&boot.none){ ui.view='app'; demoData(); render(); return toast('الحفظ غير متاح في هذا العرض. افتح التطبيق من حسابك.'); }
  if(real&&cloud){ S.mode='cloud'; Store.back=cloud; ui.view='start'; return render(); }
  render(); if(window.claude?.use){ setTimeout(()=>{ if(ui.view==='load'){ S.slow=true; render(); } },10000); claude.use('downloads').then(d=>downloads=d,()=>{}); const db=await claude.use('db').catch(()=>null);
    if(db){ S.mode='cloud'; cloud=cloudBack(db); Store.back=cloud; const ok=await cloud.start(); if(!ok&&!S.settings){ ui.err='تعذّر فتح بيانات الحلقة. أعد فتح الصفحة.'; return render(); }
      ui.view=S.settings?'app':'start'; route(); restore(); return render(); } }
  boot.none=true; demoData(); ui.view='app'; route(); render(); }
// حفظ ما يُكتب عند وصول نسخة جديدة من الصفحة
let kept=null; function restore(){ if(kept?.draft&&S.students[kept.draft.sid]&&ui.view==='app'){ ui.date=kept.date; ui.draft=kept.draft; drawRec(); } kept=null; }
window.claude?.hot?.snapshot?.(()=>({draft:ui.draft,date:ui.date})); 
if(window.claude?.hot?.ready) window.claude.hot.ready(d=>{ kept=d; boot(); }); else boot();
}
