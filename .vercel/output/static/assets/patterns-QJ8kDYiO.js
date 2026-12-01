import{r as e}from"./rolldown-runtime-B0Z9INg1.js";import{n as t,t as n}from"./createServerFn-KHmE2OyK.js";import{t as r}from"./middleware-DV36RRyz.js";import{d as i}from"./yahoo-Dx4G55_7.js";function a(e){return Math.abs(e.c-e.o)}function o(e){return e.h-Math.max(e.o,e.c)}function s(e){return Math.min(e.o,e.c)-e.l}function c(e){return e.c>e.o}function l(e){return e.c<e.o}function u(e){return{range:e.h-e.l,real:Math.abs(e.o-e.c),upperWick:e.h-Math.max(e.o,e.c),lowerWick:Math.min(e.o,e.c)-e.l}}function d(e){let t=u(e);return!(t.range>0)||t.real/t.range>.2||t.upperWick<t.real&&t.lowerWick<t.real?null:t}function f(e,t){let n=Math.max(t.o,t.c),r=Math.min(t.o,t.c),i=Math.max(e.o,e.c),a=Math.min(e.o,e.c);return l(e)?a-n:r-i}function p(e,t){let n=d(e),r=a(t);if(!n||!(r>0)||n.real>r/2)return null;let i=f(t,e),o=n.real/n.range<=.1&&n.real<=r/3&&i>=r*.1,s=Math.max(e.o,e.c),c=Math.min(e.o,e.c),l=Math.abs(n.upperWick-n.lowerWick)<=n.range*.2,u=n.real/n.range<=.03&&n.upperWick>=n.range*.4&&n.lowerWick>=n.range*.4&&l,p=c>=e.l+n.range*(2/3)&&n.lowerWick>=n.real*2&&n.upperWick<=n.real*.5,m=s<=e.l+n.range/3&&n.upperWick>=n.real*2&&n.lowerWick<=n.real*.5,h=n.real/n.range<=.15&&n.upperWick>=n.real*2&&n.lowerWick>=n.real*2&&Math.abs(n.upperWick-n.lowerWick)<=n.range*.3;return{strict:o,kind:u?`十字星`:p?`锤子型`:m?`射击之星型`:h?`螺旋桨`:`星线`}}function m(e){return e.length>=2&&e.every((t,n)=>n===0||t>e[n-1])}function h(e){return e.length>=2&&e.every((t,n)=>n===0||t<e[n-1])}function g(e){let t=e.slice(-3);if(t.length<3)return`背景不足`;let[n,,r]=t,i=t.map(e=>e.h),a=t.map(e=>e.l),o=r.l>n.l&&r.h>n.h,s=r.l<n.l&&r.h<n.h;return m(a)&&m(i)||o?`上涨`:h(a)&&h(i)||s?`下跌`:`横盘`}function _(e){return e.length===0?0:e.reduce((e,t)=>e+t,0)/e.length}function v(e,t){if(!(t>0)||!(e>0))return{label:`无量能`,ratio:0,weak:!0};let n=e/t;return n<.9?{label:`缩量`,ratio:n,weak:!0}:n<=1.1?{label:`平量`,ratio:n,weak:!0}:n<1.5?{label:`未达放量`,ratio:n,weak:!0}:n<1.8?{label:`最低放量`,ratio:n,weak:!1}:n<2.5?{label:`明显放量`,ratio:n,weak:!1}:{label:`强放量`,ratio:n,weak:!1}}function y(e,t=``){let n=e.slice(-3);if(n.length<3)return{trend:`不足`,hits:[]};let[r,i,u]=n,f=g(n),m=[],h=_(e.slice(-6,-1).map(e=>e.v)),y=v(u.v,h),b=`量能${y.label}`,x=y.weak?`量能提醒：${b}，形态为主，请关注量。`:void 0,S=u.h-u.l,C=e=>e<=0?`最强`:S>0&&e<S*.1?`合格`:S>0&&e<=S*.2?`边缘`:`过长`,w=a(u)>0&&s(u)>=a(u)*2&&o(u)<=a(u)*.5,T=a(u)>0&&o(u)>=a(u)*2&&s(u)<=a(u)*.5,E=C(o(u)),D=C(s(u)),O=f===`横盘`||f===`背景不足`,k=O?`近3根总体横盘，仅作候选。`:``;if(f===`下跌`&&w?m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,name:`锤子线`,kind:`止跌`,rank:1,note:`下影至少实体两倍，上影${E}。${b}`,warn:x}):f===`上涨`&&w?m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,name:`上吊线`,kind:`见顶`,rank:2,note:`下影至少实体两倍，上影${E}。${b}`,warn:x}):O&&w&&m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,name:`长下影候选`,kind:`止跌`,rank:8,note:`外形接近锤子或上吊。${b}${k}`,warn:x}),f===`下跌`&&T){let e=D===`边缘`?`倒锤子试探`:`倒锤子线`;m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,name:e,kind:`止跌`,rank:4,note:`上影至少实体两倍，下影${D}。${b}`,warn:x})}else f===`上涨`&&T?m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,name:`流星线`,kind:`见顶`,rank:1,note:`上影至少实体两倍，下影${D}。${b}`,warn:x}):O&&T&&m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,name:`长上影候选`,kind:`见顶`,rank:8,note:`外形接近倒锤子或流星。${b}${k}`,warn:x});let A=e.slice(-20),j=A.length?Math.max(...A.map(e=>e.h)):u.h,M=A.length?Math.min(...A.map(e=>e.l)):u.l,N=j-M||1,P=A.length>=20?(u.c-M)/N:.5,F=A.length>=20&&P<=.2,I=A.length>=20&&P>=.8,L=y.ratio>=.9,R=L&&l(i)&&c(u)&&u.o<i.l&&u.c>i.h,z=L&&l(u)&&u.o>i.h&&u.c<i.l,B=l(i)&&u.c>=u.o&&u.o>i.c&&u.c<i.o,V=c(i)&&u.c<=u.o&&u.o<i.c&&u.c>i.o;if(R){let e=F?``:`不满足相对底部`;m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,placeNote:e,name:`看涨抱线`,kind:`止跌`,rank:2,note:e||`昨日阴线、当日阳线包住昨日整根。${b}`,warn:x})}if(z){let e=I?``:`不满足相对顶部`;m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,placeNote:e,name:`看跌抱线`,kind:`见顶`,rank:3,note:e||`当日阴线包住昨日整根。${b}`,warn:x})}if(B){let e=F?``:`不满足相对底部`;m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,placeNote:e,name:`看涨孕线`,kind:`止跌`,rank:5,note:e||`昨日阴线实体包住当日阳线。${b}`,warn:x})}if(V){let e=I?``:`不满足相对顶部`;m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:null,placeNote:e,name:`看跌孕线`,kind:`见顶`,rank:5,note:e||`昨日阳线实体包住当日阴线。${b}`,warn:x})}let H=[];for(let t=e.length-2;t>=0&&!(!d(e[t])||(H.unshift(e[t]),H.length>3));--t);let U=H.length>=1&&H.length<=3?e[e.length-2-H.length]:void 0,W=U!=null&&H.length>=1&&H.length<=3&&H.every(e=>p(e,U)),G=H[H.length-1],K=U&&G&&U.v>0&&G.v>0&&Math.max(u.v/U.v,u.v/G.v)>2/3&&Math.min(u.v/U.v,u.v/G.v)>=.5,q=U&&G&&u.v>U.v&&u.v>G.v,J=!!(W&&U&&l(U)&&c(u)&&u.c>U.o&&K),Y=!!(W&&U&&c(U)&&l(u)&&u.c<U.l&&q);if(J&&U){let e=[U,...H,u].map(e=>e.l),t=F?``:`启明星出现，但出现的位置不对`;m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:null,breakBelow:Math.min(...e),placeNote:t,name:`启明星`,kind:`止跌`,rank:3,note:t||`中间星线成立，当天收盘高于趋势K开盘。${b}`,warn:x})}if(Y&&U){let e=[U,...H,u].map(e=>e.h),t=I?``:`黄昏之星出现，但出现的位置不对`;m.push({form:0,volume:0,score:0,pass:!1,explain:``,grade:``,breakAbove:Math.max(...e),breakBelow:null,placeNote:t,name:`黄昏之星`,kind:`见顶`,rank:4,note:t||`中间星线成立，当天收盘跌破趋势K最低。${b}`,warn:x})}let X=y.label===`强放量`?100:y.label===`明显放量`?90:y.label===`最低放量`?75:y.label===`未达放量`?50:y.label===`平量`?35:y.label===`缩量`?10:0,Z=m.map(e=>{let t=/候选|试探|边缘/.test(`${e.name}${e.note}`)?70:100,n=Math.round(t*.68+X*.32),a=n>90?`强烈`:n>=75?`标准`:n>=60?`及格`:n>=55?`可观察`:`无效`,o=y.label===`缩量`?`缩量，已扣分。`:y.label===`无量能`?`无量能。`:y.label===`未达放量`?`量能未达放量。`:``,s=e.breakAbove!=null||e.breakBelow!=null?{breakAbove:e.breakAbove,breakBelow:e.breakBelow}:e.name.includes(`黄昏`)?{breakAbove:Math.max(r.h,i.h,u.h),breakBelow:null}:e.name.includes(`看跌孕线`)?{breakAbove:i.h,breakBelow:null}:e.name.includes(`启明星`)?{breakAbove:null,breakBelow:Math.min(r.l,i.l,u.l)}:e.name.includes(`看涨孕线`)?{breakAbove:null,breakBelow:i.l}:e.name.includes(`倒锤子`)?{breakAbove:Math.max(u.o,u.c),breakBelow:Math.min(u.o,u.c)}:e.kind===`见顶`?{breakAbove:u.h,breakBelow:null}:{breakAbove:null,breakBelow:u.l},c=e.name.includes(`倒锤子`)?`invert`:e.name.includes(`孕线`)?`touch`:e.name.includes(`抱线`)||e.name.includes(`黄昏`)?`strict`:e.name.includes(`启明星`)?`close-below`:`color`;return{...e,...s,breakHow:c,form:t,volume:X,score:n,pass:n>=60,grade:a,explain:o}});return Z.sort((e,t)=>t.score-e.score||e.rank-t.rank),{trend:f,hits:Z}}function b(e){let t=new Intl.DateTimeFormat(`en-US`,{timeZone:`America/New_York`,year:`numeric`,month:`2-digit`,day:`2-digit`}).formatToParts(new Date(e)),n=e=>t.find(t=>t.type===e)?.value??``;return`${n(`year`)}-${n(`month`)}-${n(`day`)}`}function x(e){let t=[];for(let n=2;n<e.length;n+=1){if(b(e[n].t)<`2026-11-01`)continue;let r=y(e.slice(0,n+1));for(let i of r.hits)t.push({name:i.name,kind:i.kind,score:i.score,grade:i.grade,explain:i.explain,signalMs:e[n].t,breakAbove:i.breakAbove,breakBelow:i.breakBelow,breakHow:i.breakHow??`color`,placeNote:i.placeNote??``})}return t}var S=e({getTechCandles:()=>L,refreshTechIfDue:()=>R,reviewPatterns:()=>P,settledBars:()=>O,syncPatternMarks:()=>A,techInstant:()=>D});function C(e){let t=new Intl.DateTimeFormat(`en-US`,{timeZone:`America/New_York`,year:`numeric`,month:`2-digit`,day:`2-digit`}).formatToParts(new Date(e)),n=e=>t.find(t=>t.type===e)?.value??``;return`${n(`year`)}-${n(`month`)}-${n(`day`)}`}function w(e=new Date){let t=new Intl.DateTimeFormat(`en-US`,{timeZone:`America/New_York`,year:`numeric`,month:`2-digit`,day:`2-digit`,weekday:`short`,hour:`2-digit`,minute:`2-digit`,hourCycle:`h23`}).formatToParts(e),n=e=>t.find(t=>t.type===e)?.value??``;return{day:`${n(`year`)}-${n(`month`)}-${n(`day`)}`,weekday:n(`weekday`),hour:Number(n(`hour`)),minute:Number(n(`minute`))}}function T(e,t,n){let r=new Date(Date.UTC(e,t-1,n,21,0,0)),i=w(r);return i.hour===17&&i.day.endsWith(String(n).padStart(2,`0`))?r:new Date(Date.UTC(e,t-1,n,22,0,0))}function E(e,t,n){let r=new Date(Date.UTC(e,t-1,n)-864e5);return{year:r.getUTCFullYear(),month:r.getUTCMonth()+1,day:r.getUTCDate()}}function D(e=new Date){let t=w(e),[n,r,i]=t.day.split(`-`).map(Number),a={year:n,month:r,day:i};(t.hour<17||t.weekday===`Sat`||t.weekday===`Sun`)&&(a=E(n,r,i));for(let e=0;e<4;e+=1){let e=T(a.year,a.month,a.day),t=w(e).weekday;if(t!==`Sat`&&t!==`Sun`)return e;a=E(a.year,a.month,a.day)}return T(a.year,a.month,a.day)}function O(e,t=new Date){let n=w(t);return n.weekday!==`Sat`&&n.weekday!==`Sun`&&n.hour<17?e.filter(e=>C(e.t)<n.day):e}function k(e){if(e==null||e===``)return null;let t=Number(e);return Number.isFinite(t)?t:null}var A=n({method:`POST`}).middleware([r]).handler(t(`42d4fe40094a67343716d95c93397b6ddeff4faeb36dd7be5e0ba67ad4f29ad6`));function j(e,t){return e.filter(e=>e.t>t)}function M(e,t,n,r){return t===`strict`?n!=null&&e.h>n||r!=null&&e.l<r:t===`touch`?n!=null&&e.h>=n||r!=null&&e.l<=r:t===`close-below`?r!=null&&e.c<r:n!=null&&e.c>=e.o&&e.h>n||r!=null&&e.c<e.o&&e.l<r}function N(e,t,n){let r=-1;for(let i=0;i<e.length;i+=1){let a=e[i];if(r<0)t!=null&&a.c>t&&(r=i);else{if(i-r>5)return;if(n!=null&&a.c<n)return a}}}function P(e){let t=x(e),n=[];return t.forEach((t,r)=>{if(/抱线|孕线/.test(t.name)&&t.placeNote&&Date.now()-t.signalMs>3456e5)return;let i=j(e,t.signalMs),a=String(t.breakHow),o=a===`invert`?N(i,t.breakAbove,t.breakBelow):i.find(e=>M(e,a,t.breakAbove,t.breakBelow));n.push({id:t.signalMs+r,name:t.name,kind:t.kind,signalOn:C(t.signalMs),score:t.score,grade:t.grade,explain:t.explain,placeNote:t.placeNote,status:o?`broken`:`live`,brokenOn:o?C(o.t):``,updatedAt:new Date((o??{t:t.signalMs}).t).toISOString()})}),n.sort((e,t)=>t.updatedAt.localeCompare(e.updatedAt)||t.id-e.id)}async function F(e,t,n){await e`
      create table if not exists pattern_marks (
        id bigserial primary key,
        ticker text not null,
        name text not null,
        kind text not null,
        signal_on text not null,
        signal_ms double precision not null,
        score int not null,
        grade text not null,
        explain text not null,
        break_above double precision,
        break_below double precision,
        break_how text not null default 'color',
        place_note text not null default '',
        status text not null default 'live',
        broken_on text not null default '',
        updated_at timestamptz not null default now(),
        unique (ticker, name, signal_on)
      )
    `,await e`alter table pattern_marks add column if not exists break_how text not null default 'color'`,await e`alter table pattern_marks add column if not exists place_note text not null default ''`,await e`delete from pattern_marks where signal_on < '2026-11-01' or name like '%抱线%' or name like '%孕线%' or name like '%启明星%' or name like '%黄昏%' or name like '%倒锤子%'`;let r=x(n);for(let n of r){if(/抱线|孕线/.test(n.name)&&n.placeNote&&Date.now()-n.signalMs>3456e5)continue;let r=C(n.signalMs);await e`
        insert into pattern_marks (
          ticker, name, kind, signal_on, signal_ms, score, grade, explain, break_above, break_below, break_how, place_note, updated_at
        )
        values (
          ${t},
          ${n.name},
          ${n.kind},
          ${r},
          ${n.signalMs},
          ${n.score},
          ${n.grade},
          ${n.explain},
          ${n.breakAbove},
          ${n.breakBelow},
          ${n.breakHow},
          ${n.placeNote},
          to_timestamp(${n.signalMs/1e3})
        )
        on conflict (ticker, name, signal_on) do nothing
      `}await e`
      update pattern_marks
      set status = 'live', broken_on = '', updated_at = to_timestamp(signal_ms / 1000)
      where ticker = ${t} and status = 'broken'
    `;let i=await e`
      select id, signal_ms, break_above, break_below, break_how, status
      from pattern_marks
      where ticker = ${t} and status = 'live'
    `;for(let t of i){let r=k(t.break_above),i=k(t.break_below),a=t.break_how||`color`,o=j(n,Number(t.signal_ms)),s=a===`invert`?N(o,r,i):o.find(e=>M(e,a,r,i));s&&await e`
        update pattern_marks
        set status = 'broken',
            broken_on = ${C(s.t)},
            updated_at = to_timestamp(${s.t/1e3})
        where id = ${t.id} and status = 'live'
      `}return await e`
      delete from pattern_marks
      where (name like '%抱线%' or name like '%孕线%')
        and place_note <> ''
        and signal_ms < ${Date.now()-3456e5}
    `,(await e`
      select id, name, kind, signal_on, score, grade, explain, place_note, status, broken_on,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
      from pattern_marks
      where ticker = ${t}
      order by updated_at desc, signal_ms desc
    `).map(e=>({id:Number(e.id),name:e.name,kind:e.kind===`见顶`?`见顶`:`止跌`,signalOn:e.signal_on,score:Number(e.score),grade:e.grade,explain:e.explain,placeNote:e.place_note??``,status:e.status===`broken`?`broken`:`live`,brokenOn:e.broken_on??``,updatedAt:e.updated_at}))}async function I(e,t){await e`
    create table if not exists candle_cache (
      ticker text primary key,
      bars jsonb not null,
      updated_at timestamptz not null default now()
    )
  `;let n=D(),r=await e`
    select bars,
           to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at
    from candle_cache
    where ticker = ${t}
  `,a=r[0],o=a?new Date(a.updated_at).getTime()>=n.getTime():!1;o||await i(e,t);let s=(o?r:await e`
        select bars from candle_cache where ticker = ${t}
      `)[0]?.bars,c=typeof s==`string`?JSON.parse(s):s;return O(Array.isArray(c)?c:[])}var L=n({method:`GET`}).middleware([r]).handler(t(`002ab1fa8612d8fffe044c54d9eecf6584cf8a67374087fc880eb65dda466153`));async function R(e){let t=C(D().getTime());if(await e`
    create table if not exists app_meta (
      key text primary key,
      value text not null
    )
  `,(await e`select value from app_meta where key = 'tech_day'`)[0]?.value===t)return;let n=await e`select ticker from levels`;for(let t of n)try{let n=await I(e,t.ticker.trim().toUpperCase());n.length>=3&&await F(e,t.ticker.trim().toUpperCase(),n)}catch{}await e`
    insert into app_meta (key, value)
    values ('tech_day', ${t})
    on conflict (key) do update set value = ${t}
  `}export{A as i,S as n,P as r,L as t};