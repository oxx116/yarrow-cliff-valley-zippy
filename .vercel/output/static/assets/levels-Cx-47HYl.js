const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/patterns-QJ8kDYiO.js","assets/rolldown-runtime-B0Z9INg1.js","assets/createServerFn-KHmE2OyK.js","assets/middleware-DV36RRyz.js","assets/preload-helper-BLdHbfdN.js","assets/yahoo-Dx4G55_7.js","assets/db-C0LPT__2.js"])))=>i.map(i=>d[i]);
import{n as e,t}from"./createServerFn-KHmE2OyK.js";import{t as n}from"./preload-helper-BLdHbfdN.js";import{t as r}from"./middleware-DV36RRyz.js";import{d as i,l as a,o}from"./brief-vyDH3zb1.js";import{c as s,d as c,f as l,l as u,n as d,o as f,r as p,s as m,t as h,u as g}from"./yahoo-Dx4G55_7.js";function _(e){return{id:Number(e.id),name:e.name,ticker:e.ticker,brief:e.brief,lastClose:e.last_close,rightSide:e.right_side,breakoutClose:e.breakout_close,value2026:e.value_2026??``,value2027:e.value_2027??``,comment:e.comment??``,commentAt:e.comment_at??``,supportAt:e.support_at??``,resistanceAt:e.resistance_at??``,updatedOn:String(e.updated_on).slice(0,10),updatedAt:e.updated_at,closeAt:e.close_at??``,openAt:e.open_at??``,lastOpen:e.last_open??``,rightPhase:``,rightCost:``,rightEnteredOn:``}}var v=!1;async function y(e){v||=(await e`alter table levels add column if not exists comment text not null default ''`,await e`alter table levels add column if not exists comment_at timestamptz`,await e`alter table levels add column if not exists support_at timestamptz`,await e`alter table levels add column if not exists resistance_at timestamptz`,await e`update levels set comment_at = updated_at where comment <> '' and comment_at is null`,await e`update levels set support_at = updated_at where brief <> '' and support_at is null`,await e`update levels set resistance_at = updated_at where brief <> '' and resistance_at is null`,await e`alter table levels add column if not exists last_open text not null default ''`,await e`alter table levels add column if not exists open_at timestamptz`,await e`
    create table if not exists app_meta (
      key text primary key,
      value text not null
    )
  `,await e`
    create table if not exists candle_cache (
      ticker text primary key,
      bars jsonb not null,
      updated_at timestamptz not null default now()
    )
  `,!0)}async function b(e){await e`
    create table if not exists watch_seen (
      ticker text primary key,
      board text not null default '',
      entered_at timestamptz not null default now()
    )
  `,await e`alter table watch_seen add column if not exists entered_at timestamptz not null default now()`,await e`
    create table if not exists watch_moves (
      id bigserial primary key,
      ticker text not null,
      name text not null default '',
      action text not null,
      board text not null,
      moved_at timestamptz not null default now()
    )
  `}function x(e){let t=e?new Date(e):new Date,n=Number.isNaN(t.getTime())?new Date:t,r=new Intl.DateTimeFormat(`en-US`,{timeZone:`America/New_York`,year:`numeric`,month:`2-digit`,day:`2-digit`}).formatToParts(n),i=e=>r.find(t=>t.type===e)?.value??``;return`${i(`year`)}-${i(`month`)}-${i(`day`)}`}var S=`右侧突破后的累计投资收益`;async function C(e){await e`
    create table if not exists breakout_exits (
      id bigserial primary key,
      ticker text not null,
      name text not null default '',
      cost text not null,
      exit_price text not null,
      entered_on text not null default '',
      exited_on text not null default '',
      kind text not null
    )
  `}function w(e,t,n,r,i){let a=Number(e.stop_loss),o=Number(e.take_profit),s=O(e,t,n);return s===`止盈`?Number.isFinite(n)&&n>=o?i:r:s===`止损`?Number.isFinite(n)&&n<=a?i:r:Number.isFinite(n)&&n>0?i:Number.isFinite(t)&&t>0?r:``}async function T(e,t,n,r,i,a){if(t.phase!==`in`)return;let o=Number(t.cost),s=Number(r);!Number.isFinite(o)||o<=0||!Number.isFinite(s)||s<=0||s===o||(await C(e),await e`
    insert into breakout_exits (ticker, name, cost, exit_price, entered_on, exited_on, kind)
    values (
      ${t.ticker},
      ${n},
      ${t.cost},
      ${r},
      ${t.entered_on},
      ${i},
      ${a??(s>o?`止盈`:`止损`)}
    )
  `)}async function E(e,t,n,r,i){await b(e),await e`
    insert into watch_moves (ticker, name, action, board)
    values (${t}, ${n}, ${r}, ${i})
  `}async function D(e){await e`
    create table if not exists breakout_book (
      ticker text primary key,
      phase text not null,
      breakout_on text not null,
      cost text not null default '',
      entered_on text not null default ''
    )
  `,await e`alter table breakout_book add column if not exists entered_on text not null default ''`,await e`alter table breakout_book add column if not exists take_profit text not null default ''`,await e`alter table breakout_book add column if not exists stop_loss text not null default ''`,await e`alter table breakout_book add column if not exists managed boolean not null default false`}function O(e,t,n){let r=[t,n].filter(e=>Number.isFinite(e)&&e>0);if(r.length===0)return null;let i=Number(e.stop_loss),a=Number(e.take_profit);return e.stop_loss.trim()&&Number.isFinite(i)&&i>0&&r.some(e=>e<=i)?`止损`:e.take_profit.trim()&&Number.isFinite(a)&&a>0&&r.some(e=>e>=a)?`止盈`:null}async function k(e,t){await D(e);let n=await e`
    select ticker, phase, breakout_on, cost, entered_on, take_profit, stop_loss, managed from breakout_book
  `,r=new Map(n.map(e=>[e.ticker.toUpperCase(),e])),o=new Set;for(let n of t){let t=n.ticker.trim().toUpperCase();if(!t)continue;o.add(t);let s=a(n.brief),c=Number(n.lastClose),l=Number(n.lastOpen),u=i(n.brief,n.lastClose,n.lastOpen),d=r.get(t),f=s?Number(s.low):NaN,p=Number.isFinite(f)&&(Number.isFinite(c)&&c<f||Number.isFinite(l)&&l<f),m=!s||p||u===`破位走空`||u===`破位走弱`,h=d?O(d,l,c):null;if(p||h||m&&!d?.managed){if(d?.phase===`in`){let r=p&&n.lastClose.trim()?n.lastClose:w(d,l,c,n.lastOpen,n.lastClose);await T(e,d,n.name,r,x(n.closeAt),p?`止损`:void 0),await E(e,t,n.name,`移出`,S)}d&&await e`delete from breakout_book where ticker = ${t}`;continue}if(m&&d?.managed){n.rightPhase=d.phase===`in`?`in`:`watch`,n.rightCost=d.cost??``,n.rightEnteredOn=d.entered_on??``;continue}let g=x(n.closeAt);if(!d){u===`右侧突破`&&(await e`
          insert into breakout_book (ticker, phase, breakout_on, cost)
          values (${t}, 'watch', ${g}, '')
        `,n.rightPhase=`watch`);continue}let _=g>d.breakout_on&&c>Number(s.low)&&c<=Number(s.high);d.phase!==`in`&&_?(await e`
        update breakout_book
        set phase = 'in', cost = ${n.lastClose}, entered_on = ${g}
        where ticker = ${t}
      `,n.rightPhase=`in`,n.rightCost=n.lastClose,n.rightEnteredOn=g,await E(e,t,n.name,`加入`,S)):(n.rightPhase=d.phase===`in`?`in`:`watch`,n.rightCost=d.cost??``,n.rightEnteredOn=d.entered_on??``)}for(let[t,n]of r)o.has(t)||(n.phase===`in`&&await E(e,t,``,`移出`,S),await e`delete from breakout_book where ticker = ${t}`)}async function A(e,t){await b(e),await Z(e),await e`
    delete from watch_moves
    where moved_at < now() - interval '15 days'
  `;let n=await e`select ticker, board from watch_seen`,r=new Map(n.map(e=>[e.ticker===`__epoch__`?e.ticker:e.ticker.toUpperCase(),e.board])),i=new Map;for(let e of t){let t=e.ticker.trim().toUpperCase();t&&i.set(t,{board:o(e.brief,e.lastClose,e.lastOpen,e.rightPhase===`watch`||e.rightPhase===`in`)??``,name:e.name})}if(r.get(`__epoch__`)!==`1`){await e`delete from watch_moves`,await e`delete from watch_seen`;for(let[t,n]of i)await e`
        insert into watch_seen (ticker, board)
        values (${t}, ${n.board})
        on conflict (ticker) do update set board = excluded.board
      `;await e`
      insert into watch_seen (ticker, board)
      values ('__epoch__', '1')
      on conflict (ticker) do update set board = '1'
    `}else{for(let[t,n]of i){let i=r.get(t);if(i===void 0)n.board&&await e`
            insert into watch_moves (ticker, name, action, board)
            values (${t}, ${n.name}, '加入', ${n.board})
          `;else if(i!==n.board)i&&await e`
            insert into watch_moves (ticker, name, action, board)
            values (${t}, ${n.name}, '移出', ${i})
          `,n.board&&await e`
            insert into watch_moves (ticker, name, action, board)
            values (${t}, ${n.name}, '加入', ${n.board})
          `;else continue;await e`
        insert into watch_seen (ticker, board, entered_at)
        values (${t}, ${n.board}, now())
        on conflict (ticker) do update set board = excluded.board, entered_at = now()
      `}for(let[t,n]of r)t===`__epoch__`||i.has(t)||(n&&await e`
          insert into watch_moves (ticker, name, action, board)
          values (${t}, '', '移出', ${n})
        `,await e`delete from watch_seen where ticker = ${t}`)}return(await e`
    select id, ticker, name, action, board,
           to_char(moved_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as moved_at
    from watch_moves
    order by moved_at desc, id desc
  `).map(e=>({id:Number(e.id),ticker:e.ticker,name:e.name,action:e.action,board:e.board,movedAt:e.moved_at}))}async function j(e,t=!1){let n=await e`
    select id, ticker, last_open,
           to_char(open_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as open_at
    from levels
  `,r=u()||g(),i=n.some(e=>!s(e.open_at));if(!r&&!t&&!i)return 0;let a=0;for(let r of n)try{if(!t&&s(r.open_at))continue;let n=await l(r.ticker);if(r.id&&await new Promise(e=>setTimeout(e,250)),!n?.open||!n.openAt)continue;let i=m(),o=new Date(n.openAt);if(Math.abs(o.getTime()-i.getTime())>1296e5)continue;await e`
        update levels
        set last_open = ${n.open},
            open_at = ${i.toISOString()},
            name = case when ${n.name} <> '' then ${n.name} else name end
        where id = ${r.id}
      `,a+=1}catch{}return a}async function M(e,t=!1){let n=await e`
    select id, ticker,
           to_char(close_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as close_at
    from levels
  `,r=d()||p(),i=n.some(e=>!h(e.close_at));if(!r&&!t&&!i)return 0;let a=0;for(let r of n)try{if(!t&&h(r.close_at))continue;let n=await l(r.ticker);if(r.id&&await new Promise(e=>setTimeout(e,250)),!n?.price||!n.at)continue;let i=f(),o=new Date(n.at);if(Math.abs(o.getTime()-i.getTime())>1296e5)continue;await e`
        update levels
        set last_close = ${n.price},
            close_at = ${i.toISOString()},
            name = case when ${n.name} <> '' then ${n.name} else name end
        where id = ${r.id}
      `,await c(e,r.ticker).catch(()=>void 0),a+=1}catch{}return a}var N=null,P=0,F=0,I=0,L=0;async function R(e){await y(e);let t=Date.now(),r=0,i=0;if(u()&&t-P>=6e4?(r=await j(e,!0),P=t,console.log(`[quote-clock] open pull`,r)):g()&&t-F>=6e4?(r=await j(e,!0),F=t,console.log(`[quote-clock] open verify`,r)):r=await j(e),d()&&t-I>=6e4?(i=await M(e,!0),I=t,console.log(`[quote-clock] close pull`,i)):p()&&t-L>=6e4?(i=await M(e,!0),L=t,console.log(`[quote-clock] close verify`,i)):i=await M(e),r>0||i>0){let t=(await e`
      select id, name, ticker, brief, last_close, right_side, breakout_close,
             value_2026, value_2027, comment,
             to_char(comment_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as comment_at,
             to_char(support_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as support_at,
             to_char(resistance_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as resistance_at,
             to_char(updated_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD') as updated_on,
             to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as updated_at,
             to_char(close_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as close_at,
             to_char(open_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as open_at,
             last_open
      from levels
      order by id desc
    `).map(e=>_(e));await k(e,t),await A(e,t)}if(i>0){let{refreshTechIfDue:t}=await n(async()=>{let{refreshTechIfDue:e}=await import(`./patterns-QJ8kDYiO.js`).then(e=>e.n);return{refreshTechIfDue:e}},__vite__mapDeps([0,1,2,3,4,5]));await t(e)}return{opens:r,closes:i}}function z(){let e=globalThis;if(e.__metricQuoteClock)return;e.__metricQuoteClock=!0,console.log(`[quote-clock] started`);let t=()=>{N||n(async()=>{let{getSql:e}=await import(`./db-C0LPT__2.js`);return{getSql:e}},__vite__mapDeps([6,4])).then(({getSql:e})=>e()).then(e=>{N||=R(e).then(e=>{e&&(e.opens>0||e.closes>0)&&console.log(`[quote-clock] updated opens=${e.opens} closes=${e.closes}`)}).catch(e=>console.error(`[quote-clock] error`,e)).finally(()=>{N=null})}).catch(e=>console.error(`[quote-clock] db error`,e))};setInterval(t,6e4),t()}typeof window>`u`&&z();var B=t({method:`POST`}).middleware([r]).handler(e(`b25c68bfaae9e8fcc463bad1aff53707044a4c82f604a97c4fc73058a5ee6c0d`)),V=t({method:`POST`}).middleware([r]).handler(e(`8ea9659ed717b728cddb474b8360d91121fa69837ce18ae41dfb070ffe66f983`)),H=t({method:`GET`}).middleware([r]).handler(e(`111889565a2d4f6ef92ecd7171214c7cf26de167b8e00f6d2710230e7037465e`)),U=t({method:`POST`}).middleware([r]).handler(e(`6191ccf3b8fd94b917941bf616ee3fed3a90753ea6df58767a0e09c0ed2e840f`)),W=t({method:`POST`}).middleware([r]).handler(e(`766f4687a25d1da55d5da5ce3ea722bbd468fbc63bd92178f74e417252247dcf`)),G=t({method:`GET`}).middleware([r]).handler(e(`cb631175b6c479f5a785cf9b2a710d0e081dd8e707de94dece2e4b72c22e299b`)),K=t({method:`POST`}).middleware([r]).handler(e(`18a20bddac08b8df6e38b159e22bdf4246e8ae6a8872ed0a91453a018422721c`)),q=t({method:`POST`}).middleware([r]).handler(e(`937eeab6eb369f662ade79b4bda979bff1c7d7c6768b86c4e98563e84d3013b4`)),J=t({method:`GET`}).middleware([r]).handler(e(`85bcc11f67204b1d3b88ae0700e3234265ba173026e5aec8038948158a0d6818`)),Y=t({method:`GET`}).middleware([r]).handler(e(`883cbb95765a7ae7286edb6073113fe09be60508fad200fc02c9590872de1d43`)),X=t({method:`GET`}).middleware([r]).handler(e(`a2379a67e813b63a8f77f91eb55bb271f0e96d8b69f0f68e264d7689b9eb6852`));async function Z(e){(await e`select value from app_meta where key = 'board_entered_v1'`)[0]?.value!==`1`&&(await e`update watch_seen set entered_at = '2000-01-01T00:00:00Z' where ticker <> '__epoch__'`,await e`
    update watch_seen s
    set entered_at = m.moved_at
    from (
      select ticker, board, max(moved_at) as moved_at
      from watch_moves
      where action = '加入'
      group by ticker, board
    ) m
    where s.ticker = m.ticker and s.board = m.board
  `,await e`
    insert into app_meta (key, value)
    values ('board_entered_v1', '1')
    on conflict (key) do update set value = '1'
  `)}var Q=t({method:`GET`}).middleware([r]).handler(e(`4fb42c3a2cdc2b98578311b2fb5d95c60f5335e02a2b038b52665c101f66da27`));t({method:`GET`}).handler(e(`6612f0bb0bbb800dd78dedcaa45c5fbbd64d27961cf36bffa3070d42b8309ba2`));var $=t({method:`POST`}).middleware([r]).handler(e(`ab885fbb84af5fbc63d1e7380b6435634b141468de7169bd958cccacc9276f0f`)),ee=t({method:`POST`}).middleware([r]).handler(e(`003bdb2cbb583b60ed14cad15ee9c761e8e29360c25b122bc7a5e94f8fe9dbfc`)),te=t({method:`POST`}).middleware([r]).handler(e(`1b993b2b26fe3bd6bab8646e2ec85fbf8ad254fef3c7eedd12ad65e6d852425a`));export{Q as a,G as c,V as d,B as f,ee as h,te as i,X as l,K as m,U as n,Y as o,W as p,q as r,H as s,$ as t,J as u};