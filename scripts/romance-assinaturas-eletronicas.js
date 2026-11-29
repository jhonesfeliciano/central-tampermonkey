// @central-id romance-assinaturas-eletronicas
// @central-name Romance | Monitor de Assinaturas Eletrônicas
// @central-version 3.6.3
// @central-match https://sistema.romancemoda.com.br/*
// @central-enabled true

// Módulo Central GitHub, baseado na versão 3.6.2.
// Enviar para scripts/ do repositório. Não instalar individualmente.
// As APIs GM_xmlhttpRequest, GM_registerMenuCommand e unsafeWindow são fornecidas pelo Mestre.
// O identificador de coletor V3.6 e as chaves de sessão/Firebase são preservados.

/*
  MUDANÇAS DA V3.5 (em relação à V3.4)
  1. Publicação usa atualização multi-caminho: não apaga mais campos do status (heartbeat, pedido atendido).
  2. "isNew" corrigido: antes, se a leitura anterior tinha 0 reprovações, nenhuma nova era marcada.
  3. Lista persistente de CORRIGIDAS por período (snapshot.resolved): notas que saíram das reprovações.
     Se a nota voltar a ser reprovada, sai da lista de corrigidas. Cada item guarda firstSeenAt/resolvedAt.
  4. Heartbeat a cada 60 s (status/heartbeatAt + collectorActive): o painel sabe se o coletor está online.
  5. Confirmação de pedido: status/requestHandledAt informa ao painel que o "Solicitar atualização" foi atendido.
  6. Leitura da tabela mais tolerante: filial "TERESINA - PI", cabeçalho "Nº Nota", linhas aprovadas sem data,
     células com select/input, coluna Filial ausente. Linhas reprovadas incompletas continuam bloqueando o envio.
  7. apex.submit chamado com objeto clonado para a página (Firefox) e radio "Ambos" via apex.item.
  8. Mensagem de validação do APEX incluída no erro quando o FILTRAR não navega.
  9. Aviso se a V3.4 ainda estiver ativa na mesma guia (as duas brigariam pelo mesmo relatório).

  MUDANÇA DA 3.6.0 — regra das CORRIGIDAS
  Corrigida = a nota apareceu REPROVADA e depois a MESMA nota do MESMO distribuidor apareceu APROVADA
  (na mesma tabela, com data/hora igual ou posterior, ou numa coleta seguinte). Nota que apenas some
  da lista, sem linha aprovada, NÃO conta como corrigida. Se depois voltar a aparecer reprovada (mais
  recente que a aprovação), volta para as reprovadas. O nome do script foi mantido para o Tampermonkey
  atualizar por cima da 3.5 (sem instalar dois).

  3.6.1 — grava o horário da coluna Data do APEX: "time" (hh:mm da reprovação) e, nas corrigidas,
  "approvedDate"/"approvedTime" (data e hora da linha aprovada). Sem horário no APEX, ficam vazios.

  3.6.2 — a hora vem junto da data na coluna Data: agora é lida mesmo quando fica colada
  ("28/11/202609:10", separada por <br>/<span>), com segundos, "9h10" ou AM/PM; também aceita coluna
  "Hora" separada ou hora no tooltip da célula. "Copiar diagnóstico" mostra "colunaData" (texto, HTML
  e hora entendida das 3 primeiras linhas).
*/
(function(){
'use strict';
// Apenas página 602. Não executa nas páginas de outros coletores.
if (!document.getElementById('P602_DATAINICIO') || String(document.getElementById('pFlowStepId')?.value||'')!=='602') return;
// A proteção DOM também funciona entre sandboxes diferentes do Tampermonkey.
if (window.__ROMANCE_ASSINATURAS_V3_5__ || document.getElementById('romance-aes-v35-panel')) return;
if (document.getElementById('romance-aes-v3-panel')) {
 console.warn('[Assinaturas] Coletor V3.4 já presente. Desative a versão antiga e recarregue a página.');
 return;
}
if (typeof GM_xmlhttpRequest !== 'function') throw new Error('A Central precisa disponibilizar GM_xmlhttpRequest.');
window.__ROMANCE_ASSINATURAS_V3_5__=true;

const VERSION='V3.6';
const C={db:'https://acompanhamentos-reta-final-default-rtdb.firebaseio.com',path:'assinaturas_eletronicas/v3',
  report:'R6721182735151707860_data_panel',region:'R6721182735151707860',filter:'B1039155184193794662',
  ms:180000,heartbeatMs:60000,maxResolved:500,branchId:'1223'};
const BOOT=Date.now()+'-'+Math.random(), KEY='aes-v3-5:', $=id=>document.getElementById(id),
 clean=s=>String(s??'').replace(/\s+/g,' ').trim(),
 nrm=s=>clean(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase(),
 wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
 get=(key)=>{try{return JSON.parse(sessionStorage.getItem(KEY+key)||'null')}catch{return null}},
 set=(key,value)=>sessionStorage.setItem(KEY+key,JSON.stringify(value)),
 del=(key)=>sessionStorage.removeItem(KEY+key),
 list=v=>Array.isArray(v)?v.filter(Boolean):v&&typeof v==='object'?Object.values(v).filter(Boolean):[],
 br=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')?x.slice(8,10)+'/'+x.slice(5,7)+'/'+x.slice(0,4):'',
 iso=x=>{const m=clean(x).match(/^(\d{2})\/(\d{2})\/(\d{4})/);return m?`${m[3]}-${m[2]}-${m[1]}`:''};
// Nota + distribuidor identificam a mesma nota entre a linha reprovada e a aprovada.
const noteKey=(note,dist)=>nrm(note).replace(/^0+(?=\d)/,'')+'|'+nrm(dist);
// "dd/mm/aaaa [hh:mm[:ss]]" -> "aaaa-mm-dd[ hh:mm:ss]" ('' = sem data).
// 3.6.2: aceita a hora colada na data ("28/11/202609:10", quando o APEX separa com <br>/<span>),
// "28/11/2026 09:10:33", "28/11/2026 - 9h10", "28/11/2026 09:10 PM".
function stamp(raw){const s=clean(raw),m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);if(!m)return '';
 const d=`${m[3]}-${m[2]}-${m[1]}`,t=s.slice(m[0].length).match(/(\d{1,2})\s*[:hH]\s*(\d{2})(?:\s*:\s*(\d{2}))?(?:\s*([AaPp])\.?\s*[Mm]\.?)?/);
 if(!t)return d;let h=Number(t[1]);const ap=(t[4]||'').toLowerCase();if(ap==='p'&&h<12)h+=12;if(ap==='a'&&h===12)h=0;
 if(h>23||Number(t[2])>59)return d;return `${d} ${String(h).padStart(2,'0')}:${t[2]}:${t[3]||'00'}`;}
// a é posterior a b? '' conta como "mais recente/desconhecido". Mesmo dia sem horário nos dois = empate (não é posterior).
// Data + hora do registro: texto da célula Data; senão coluna "Hora" separada; senão hora guardada em
// title/data-* da célula (alguns relatórios mostram só a data e deixam a hora no tooltip).
function dateTime(td,text,hourCol){let s=stamp(text);if(!s||s.length>10)return s;
 if(hourCol){const h=stamp(text.slice(0,10)+' '+hourCol);if(h.length>10)return h;}
 const attrs=td?[td,...td.querySelectorAll('*')].flatMap(el=>[el.getAttribute('title'),el.getAttribute('data-value'),el.getAttribute('data-sort'),el.getAttribute('datetime')]).filter(Boolean):[];
 for(const a of attrs){const v=/^\d{4}-\d{2}-\d{2}/.test(a)?a.slice(8,10)+'/'+a.slice(5,7)+'/'+a.slice(0,4)+' '+a.slice(10):a,h=stamp(v);if(h.slice(0,10)===s&&h.length>10)return h;}
 return s;}
// "aaaa-mm-dd hh:mm:ss" -> "hh:mm" ('' quando a coluna Data não traz horário).
const hm=s=>s&&s.length>10?s.slice(11,16):'';
function later(a,b){if(a===''||b==='')return a===''&&b!=='';const da=a.slice(0,10),db=b.slice(0,10);if(da!==db)return da>db;
 return a.length>10&&b.length>10?a>b:false;}
function digest(str){let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36)}
let ui=null, busy=false, lastStatus='', lastLogAt=0, cache=null,cacheAt=0, debounceTimer=null, log=[];
const startedAt=Date.now();
const active=()=>get('enabled')===true;
const REJECT=/\b(reprovad[ao]s?|recusad[ao]s?|rejeitad[ao]s?)\b/i;

function line(code,message,force=false){
 const current=Date.now(),key=code+':'+message;
 if(!force&&key===lastStatus&&current-lastLogAt<15000)return;
 lastStatus=key;lastLogAt=current;let item=new Date().toLocaleTimeString('pt-BR')+' | '+code+' | '+message;
 log.unshift(item);log=log.slice(0,40);console.log('[Assinaturas '+VERSION+']',item);
 if(ui){ui.getElementById('phase').textContent=code;ui.getElementById('message').textContent=message;ui.getElementById('log').textContent=log.join('\n');
  ui.getElementById('card').dataset.tone=/ERRO|FALHA|SEM |AVISO/.test(code)?'error':/PUBLICADO|OK/.test(code)?'ok':'';}
}
function syncButtons(){if(!ui)return;const on=active();ui.getElementById('start').disabled=on;ui.getElementById('pause').disabled=!on;
 ui.getElementById('state').textContent=on?'ATIVO':'PAUSADO';ui.getElementById('state').dataset.on=on;}

function fb(sub='',method='GET',payload){return new Promise((resolve,reject)=>{
 const uri=C.db+'/'+C.path+(sub?'/'+sub:'')+'.json';
 GM_xmlhttpRequest({url:uri,method,timeout:25000,headers:{'Content-Type':'application/json'},
 data:payload===undefined?undefined:JSON.stringify(payload),
 onload:r=>{let obj;try{obj=JSON.parse(r.responseText)}catch{obj=r.responseText}
 if(r.status>=200&&r.status<300)resolve(obj);
 else reject(new Error('Firebase HTTP '+r.status+': '+(typeof obj==='object'?JSON.stringify(obj):String(obj)).slice(0,200)));},
 ontimeout:()=>reject(new Error('Firebase não respondeu em 25 segundos.')),
 onerror:()=>reject(new Error('Sem conexão com Firebase no Tampermonkey.'))});
})}
async function settings(force=false){if(!force&&cache&&Date.now()-cacheAt<8000)return cache;
 const r=await fb('settings');cacheAt=Date.now();cache=r;return r;}
function goodSettings(s){return s&&/^\d{4}-\d{2}-\d{2}$/.test(s.start||'')&&/^\d{4}-\d{2}-\d{2}$/.test(s.end||'')&&s.start<=s.end}

function filterState(){return {start:iso($('P602_DATAINICIO')?.value),end:iso($('P602_DATAFIM')?.value),branch:String($('P602_IDFILIAL')?.value??''),
 dist:String($('P602_IDREPRESENTANTE')?.value??''),ambos:!!$('P602_SITUACAO_0')?.checked};}
const emptyDist=v=>v===''||v==='%null%'||v==='null';
function sameFilters(s){let f=filterState();return f.start===s.start&&f.end===s.end&&f.branch===C.branchId&&emptyDist(f.dist)&&f.ambos;}

function valueCell(td,spaced=false){if(!td)return '';
 // Selects e campos: usar o valor escolhido, não a lista inteira de opções.
 const sel=td.querySelector('select');if(sel){const o=sel.options[sel.selectedIndex];return clean(o?o.textContent:sel.value)}
 const copy=td.cloneNode(true);
 copy.querySelectorAll('input:not([type=hidden]),textarea').forEach(inp=>{const t=inp.type==='checkbox'||inp.type==='radio'?(inp.checked?inp.value||'':''):inp.value||'';inp.replaceWith(document.createTextNode(' '+t+' '))});
 copy.querySelectorAll('script,style,button,.a-Icon,.fa,input[type=hidden]').forEach(node=>node.remove());
 // Só na coluna Data: quebras/blocos viram espaço, evita "28/11/202609:10" quando a hora vem em outra linha.
 if(spaced)copy.querySelectorAll('br,div,p,li,span,time').forEach(node=>node.after(document.createTextNode(' ')));
 return clean(copy.textContent||'')}
function tableCandidates(){
 // APEX pode reconstruir toda a região do relatório após o filtro.
 const docs=[document];
 for(const frame of document.querySelectorAll('iframe')){try{if(frame.contentDocument)docs.push(frame.contentDocument)}catch{}}
 let out=[];
 for(const doc of docs){for(const table of doc.querySelectorAll('table.a-IRR-table,table[id^="6721182937142707862"]')){
    const rows=[...table.querySelectorAll('tr')],head=rows.find(r=>r.querySelector('th'));
    const heads=head?[...head.querySelectorAll('th')].map(x=>clean(x.querySelector('.a-IRR-headerLink')?.textContent||x.textContent)):[];
    if(heads.some(h=>/consultora|cliente/i.test(nrm(h)))&&heads.some(h=>/reprovar assinatura/i.test(nrm(h))))
     out.push({table,rows,head,heads,dataRows:rows.filter(r=>r!==head&&r.querySelector('td'))});
 }}
 return out.sort((a,b)=>b.dataRows.length-a.dataRows.length);
}
function parseTable(){
 const candidates=tableCandidates();
 const t=candidates[0];
 const wrap=$(C.report);
 if(!t){return {kind:'empty',why:clean(wrap?.querySelector('.a-IRR-noDataMsg-text')?.textContent)||'O APEX ainda não apresentou tabela com registros.',tableCount:0};}
 const {table,heads,dataRows:records}=t;
 const H=heads.map(nrm);
 const find=(...tests)=>{for(const test of tests){const i=H.findIndex(h=>test.test(h));if(i>=0)return i}return -1};
 const col={date:find(/^data$/,/^data\b/),time:find(/^hora$/,/^hora\b/,/^horario\b/),branch:find(/^filial$/,/\bfilial\b/),client:find(/consultora|cliente/),
  dist:find(/distribuidor|representante/),note:find(/^nota$/,/\bnota\b|numero.*nota|^n[º°o.]?\s*nf\b|^nf\b/),reject:find(/reprovar assinatura/)};
 const required=['date','client','dist','note','reject'],missing=required.filter(k=>col[k]<0);
 if(missing.length)return{kind:'invalid',why:'As colunas não correspondem ao relatório esperado (faltando: '+missing.join(', ')+').',heads};
 if(!records.length)return{kind:'empty',why:'O cabeçalho está presente, porém não há registros na tabela atual.',heads,tableCount:candidates.length,scope:table.ownerDocument===document?'principal':'iframe'};
 if((table.closest('.a-IRR')||wrap||document).querySelector('.a-IRR-pagination a[title*="Próxim"], .a-IRR-pagination a[aria-label*="Next"], .a-IRR-pagination button[title*="Próxim"]'))
  return {kind:'invalid',why:'Existem páginas adicionais no relatório. Selecione “Todas as linhas”.',heads};
 const rejected=[],dates=new Set(),ids=new Set(),approved=new Map();let total=0,invalidRows=0,branchMismatch=0;
 for(const tr of records){const cells=[...tr.children].filter(x=>x.tagName==='TD');if(!cells.length)continue;
   // Linhas de quebra/total do IRR não têm todas as colunas.
   if(cells.length<Math.max(col.date,col.client,col.dist,col.note,col.reject)+1)continue;
   const x=i=>i<0?'':valueCell(cells[i]);const rawDate=valueCell(cells[col.date],true),date=iso(rawDate),at=dateTime(cells[col.date],rawDate,col.time>=0?x(col.time):''),client=x(col.client),dist=x(col.dist),note=x(col.note),rej=x(col.reject),branch=x(col.branch);
   if(!client&&!dist&&!note)continue;total++;if(date)dates.add(date);
   if(col.branch>=0&&branch&&!nrm(branch).includes('teresina')&&branch!==C.branchId)branchMismatch++;
   if(!REJECT.test(rej)){
     // V3.6: guarda as APROVADAS por nota + distribuidor (a mais recente) para identificar as corrigidas.
     if(note&&dist){const k=noteKey(note,dist),old=approved.get(k);if(!old||later(at,old.at))approved.set(k,{at,date,client});}
     continue;}
   if(!client||!dist||!note||!date){invalidRows++;continue;}
   const reason=clean(rej.replace(/^\s*(reprovad[ao]s?|recusad[ao]s?|rejeitad[ao]s?)\b\s*[-–—:]?\s*/i,''));
   const uid=digest([date,note,nrm(client),nrm(dist)].join('|'));if(ids.has(uid))continue;ids.add(uid);
   rejected.push({uid,key:noteKey(note,dist),at,note,client,distributor:dist,date,time:hm(at),reason:reason||'Motivo não informado',reasonAvailable:!!reason,type:'Reprovada'});
 }
 if(total===0)return{kind:'empty',why:'Há linhas visuais, mas não há dados legíveis.',heads};
 if(invalidRows||branchMismatch)return{kind:'invalid',why:`Dados incompletos: ${invalidRows} reprovação(ões) sem nota/cliente/distribuidor/data; ${branchMismatch} linha(s) de outra filial.`,total,heads};
 // Reprovada que tem linha APROVADA da mesma nota e do mesmo distribuidor, igual ou posterior = corrigida.
 const fixed=[],items=[];
 for(const r of rejected){const ap=approved.get(r.key);if(ap&&!later(r.at,ap.at))fixed.push({...r,approvedDate:ap.date||'',approvedTime:hm(ap.at)});else items.push(r);}
 const approvedInfo={};approved.forEach((v,k)=>{approvedInfo[k]={date:v.date||'',time:hm(v.at)};});
 items.forEach(r=>delete r.at);fixed.forEach(r=>delete r.at);
 return {kind:'ok',total,items,fixed,approvedKeys:[...approved.keys()],approvedInfo,dates:[...dates],heads,signature:digest(JSON.stringify([total,items,fixed.map(f=>f.uid),[...approved.keys()].sort(),[...dates].sort()])),tableCount:candidates.length};
}
// Diagnóstico da coluna Data (só a célula de data: sem cliente/CPF): texto lido, HTML e horário entendido.
function dateSample(){try{const c=tableCandidates()[0];if(!c)return null;const i=c.heads.map(nrm).findIndex(h=>/^data\b/.test(h));if(i<0)return {erro:'coluna Data não encontrada'};
 return c.dataRows.slice(0,3).map(tr=>{const td=[...tr.children].filter(x=>x.tagName==='TD')[i];if(!td)return null;const txt=valueCell(td,true),s=dateTime(td,txt,'');
  return {texto:txt,html:td.innerHTML.replace(/\s+/g,' ').slice(0,220),entendido:s,hora:hm(s)||'(sem hora)'};});}catch(e){return {erro:e.message};}}
function apexErrorText(){return clean([...document.querySelectorAll('.t-Alert--danger .t-Alert-body,.a-Notification--error,.a-Notification-item,.apex-page-error,#t_Alert_Notification')].map(e=>e.textContent).join(' ')).slice(0,240);}
function inspection(){let t=parseTable(),f=filterState();return{
 versao:VERSION,ativo:active(),colunaData:dateSample(),kind:t.kind,total:t.total||0,reprovadas:t.items?.length||0,filter:f,heads:t.heads||[],datas:t.dates||[],why:t.why||'',
 matchingTables:tableCandidates().map(x=>({linhas:x.dataRows.length,cabecalhos:x.heads.length,iframe:x.table.ownerDocument!==document})),
 state:{ready:document.readyState,ageSeconds:Math.round((Date.now()-startedAt)/1000),apexSubmit:!!pageApex()?.submit,
  request:document.getElementById('pRequest')?.value||'',apexErrors:apexErrorText()},
 outroColetor:!!document.getElementById('romance-aes-v3-panel'),
 pending:get('pending'),nextRetry:get('nextRetry'),last:get('success')||null};}
function ready(t,s){return t.kind==='ok'&&sameFilters(s)&&t.dates.every(d=>d>=s.start&&d<=s.end);}
async function updateStatus(state,message,additional={}){try{await fb('status','PATCH',{state,message,checkedAt:Date.now(),collector:VERSION,collectorActive:active(),heartbeatAt:Date.now(),...additional})}catch(e){line('AVISO','Falha ao enviar diagnóstico: '+e.message)}}
async function heartbeat(){if(!active())return;try{await fb('status','PATCH',{heartbeatAt:Date.now(),collectorActive:true,collector:VERSION})}catch(e){line('AVISO','Heartbeat não enviado: '+e.message)}}

async function publish(t,s){
 if(!ready(t,s))throw new Error('Tabela inválida ou fora do período. Não será enviada.');
 const latest=await settings(true);if(!goodSettings(latest)||latest.start!==s.start||latest.end!==s.end)throw new Error('O período foi alterado no HTML durante a coleta.');
 const prev=await fb('snapshot');
 const samePeriod=prev?.period?.start===s.start&&prev?.period?.end===s.end;
 const previous=samePeriod?list(prev.items):[];
 // Correção V3.5: existe leitura anterior do período mesmo quando ela tinha zero reprovações.
 const hadPrevious=samePeriod&&!!prev.capturedAt;
 const prevMap=new Map(previous.map(x=>[x.uid,x])),ids=new Set(t.items.map(x=>x.uid)),at=Date.now();
 const entries=t.items.map(x=>{const old=prevMap.get(x.uid);return{...x,isNew:hadPrevious&&!old,firstSeenAt:Number(old?.firstSeenAt||old?.observedAt||at),observedAt:at}});
 // V3.6 — CORRIGIDA = a nota apareceu REPROVADA e depois a MESMA nota do MESMO distribuidor apareceu APROVADA.
 // Nota que só some da lista (sem linha aprovada) não conta como corrigida.
 const approvedKeys=new Set(t.approvedKeys||[]),keyOf=x=>x.key||noteKey(x.note,x.distributor);
 const prevResolved=samePeriod?list(prev.resolved):[],prevResolvedMap=new Map(prevResolved.map(r=>[r.uid,r]));
 // Data/hora da aprovação vinda do APEX (horário vazio quando a coluna Data não traz hora).
 const apInfo=x=>(t.approvedInfo||{})[keyOf(x)]||{};
 const withApproval=x=>{const a=apInfo(x);return{...x,key:keyOf(x),time:x.time||'',approvedDate:a.date||x.approvedDate||'',approvedTime:a.time||x.approvedTime||''};};
 const asFixed=(x,firstSeen)=>withApproval({uid:x.uid,key:keyOf(x),note:x.note,client:x.client,distributor:x.distributor,date:x.date,time:x.time||'',
   reason:x.reason||'Motivo não informado',type:'Corrigida',firstSeenAt:Number(firstSeen||at),resolvedAt:at});
 const fixedMap=new Map();
 // 1) Na tabela atual: linha reprovada + linha aprovada posterior da mesma nota/distribuidor.
 for(const f of list(t.fixed)){const old=prevResolvedMap.get(f.uid),seen=prevMap.get(f.uid);
   fixedMap.set(f.uid,old?withApproval({...old,time:old.time||f.time||''}):asFixed(f,seen?.firstSeenAt||seen?.observedAt));}
 // 2) Estava reprovada na coleta anterior e agora a nota/distribuidor aparece aprovada (linha mudou de situação).
 for(const x of previous){if(ids.has(x.uid)||fixedMap.has(x.uid)||!approvedKeys.has(keyOf(x)))continue;
   const old=prevResolvedMap.get(x.uid);fixedMap.set(x.uid,old?withApproval(old):asFixed(x,x.firstSeenAt||x.observedAt));}
 // 3) Corrigidas de coletas anteriores continuam enquanto a aprovação estiver na tabela e a nota não voltar a ser reprovada.
 for(const r of prevResolved){if(fixedMap.has(r.uid)||ids.has(r.uid)||!approvedKeys.has(keyOf(r)))continue;fixedMap.set(r.uid,withApproval(r));}
 const resolved=[...fixedMap.values()].sort((a,b)=>Number(b.resolvedAt)-Number(a.resolvedAt)).slice(0,C.maxResolved);
 const removedNow=resolved.filter(r=>Number(r.resolvedAt)===at);
 const leftNow=previous.filter(x=>!ids.has(x.uid)&&!fixedMap.has(x.uid)).length;
 const totalNew=entries.filter(x=>x.isNew).length;
 // Momento da 1ª coleta do período: tudo que aparecer depois dele é "nova no período".
 const baselineAt=!hadPrevious?at:Number(prev.baselineAt)||Math.min(Number(prev.capturedAt),...[...previous,...list(prev.resolved)].map(x=>Number(x.firstSeenAt||x.observedAt)||Infinity));
 const data={period:{start:s.start,end:s.end},branch:'Teresina',totalRows:t.total,items:entries,baselineAt,
  newCount:totalNew,removedCount:removedNow.length,leftWithoutApproval:leftNow,resolved,resolvedCount:resolved.length,fixedRule:'approved-after-rejected',
  missingReasons:entries.filter(x=>!x.reasonAvailable).length,capturedAt:at,collector:VERSION};
 // Multi-caminho: substitui o snapshot e atualiza só os campos do status (preserva heartbeat e confirmações).
 await fb('','PATCH',{snapshot:data,
  'status/state':'ok','status/message':`${t.total} linhas verificadas · ${entries.length} reprovadas · ${totalNew} novas · ${removedNow.length} corrigidas`,
  'status/checkedAt':at,'status/lastSuccessAt':at,'status/nextRunAt':at+C.ms,'status/totalRows':t.total,'status/rejected':entries.length,
  'status/newCount':totalNew,'status/resolvedNow':removedNow.length,'status/collector':VERSION,'status/collectorActive':true,'status/heartbeatAt':at});
 set('success',{at,start:s.start,end:s.end,signature:t.signature,requestAt:Number(latest.refreshRequestedAt||0)});del('pending');del('nextRetry');
 line('PUBLICADO ✓',`${t.total} linhas, ${entries.length} reprovações, ${totalNew} novas, ${removedNow.length} corrigidas. Firebase confirmou o envio.`,true);
}
async function confirmTable(s,ms=6000){let until=Date.now()+ms,previous='',repeats=0,last=null;
 while(Date.now()<until){let t=parseTable();if(t.kind==='invalid')throw new Error(t.why);
 if(ready(t,s)){repeats=t.signature===previous?repeats+1:1;previous=t.signature;last=t;if(repeats>=2)return last;}
 else {repeats=0;previous='';}
 await wait(650)}return null;}

function pageApex(){try{return typeof unsafeWindow!=='undefined' && unsafeWindow.apex?.submit ? unsafeWindow.apex : window.apex;}catch{return window.apex;}}
const toPage=obj=>{try{return typeof cloneInto==='function'?cloneInto(obj,unsafeWindow):obj}catch{return obj}};
function writeField(id,v){
 const el=$(id);if(!el)throw new Error('Campo '+id+' não encontrado.');
 if(String(el.value)===String(v))return false;
 // Seletor APEX disparado apenas se o valor realmente mudar; não limpar cascatas sem necessidade.
 if(pageApex()?.item){try{pageApex().item(id).setValue(v);return true}catch(e){line('AVISO','Usando campo DOM: '+id)}}
 el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true;
}
function apexWaiting(){return [...document.querySelectorAll('.u-Processing[role="alert"],.a-Spinner,.is-processing,.a-Processing')].some(e=>e.getClientRects().length>0);}
async function awaitApexReady(){
 const until=Date.now()+15000;
 while(Date.now()<until){
  if(document.readyState==='complete' && !apexWaiting() && $(C.filter)){
   // Aguarda ainda um curto intervalo para o APEX instalar os listeners e LOVs.
   await wait(450);
   if(!apexWaiting())return;
  }
  await wait(300);
 }
 throw new Error('O APEX não ficou pronto para aceitar o comando FILTRAR em 15 segundos.');
}
async function setFilters(s){
 if(!goodSettings(s))throw new Error('Defina as datas no HTML antes de ativar o coletor.');
 await awaitApexReady();
 const branchChanged=writeField('P602_IDFILIAL',C.branchId);
 if(branchChanged){
  // Filial contém LOV em cascata: aguarda os representantes terminarem de carregar.
  const until=Date.now()+12000;
  do{await wait(350);}while(Date.now()<until&&(
   apexWaiting()||$('P602_IDREPRESENTANTE')?.disabled||($('P602_IDREPRESENTANTE')?.options?.length||0)<2
  ));
  await wait(750);
 }
 writeField('P602_DATAINICIO',br(s.start));
 writeField('P602_DATAFIM',br(s.end));
 if(!emptyDist(String($('P602_IDREPRESENTANTE')?.value??'')))writeField('P602_IDREPRESENTANTE','');
 const radio=$('P602_SITUACAO_0');if(!radio)throw new Error('Radio Ambos não encontrado.');
 if(!radio.checked){
  let done=false;try{if(pageApex()?.item){pageApex().item('P602_SITUACAO').setValue(radio.value);done=radio.checked}}catch(e){}
  if(!done){radio.checked=true;radio.dispatchEvent(new Event('change',{bubbles:true}));radio.dispatchEvent(new Event('click',{bubbles:true}));}
 }
 // Evita enviar enquanto o APEX ainda atualiza itens e validations.
 const until=Date.now()+8000;
 while(Date.now()<until&&apexWaiting())await wait(250);
 await wait(550);
 if(!sameFilters(s)){const f=filterState();throw new Error(`O formulário não confirmou os filtros (datas ${f.start||'?'} a ${f.end||'?'}, filial ${f.branch||'?'}, distribuidor "${f.dist}", Ambos ${f.ambos?'sim':'não'}).`);}
}
async function submitFilter(s,origin='timer'){
 if(get('pending'))return false; // um único POST pendente por vez
 await setFilters(s);
 const at=Date.now(),requestedAt=Number(s.refreshRequestedAt||0);
 set('pending',{start:s.start,end:s.end,at,boot:BOOT,mode:origin,requestedAt});
 line('NOVA FILTRAGEM',`Enviando FILTRAR (${origin}) · ${br(s.start)} a ${br(s.end)} · Teresina · Todos · Ambos.`,true);
 await updateStatus('filtering','Executando nova pesquisa no Oracle APEX; dados anteriores preservados.',
    {filterStartedAt:at,nextRunAt:at+C.ms,requestHandledAt:requestedAt});
 // A própria página 602 define: apex.jQuery('#B1039155184193794662').click(() => apex.submit({request:'FILTRAR',validate:true})).
 // Chamada equivalente DIRETAMENTE à API de submit, não à API de refresh da região.
 try{
   const api=pageApex();
   if(api?.submit){api.submit(toPage({request:'FILTRAR',validate:true}));}
   else {
     // Tampermonkey pode isolar os objetos JavaScript do APEX; neste caso,
     // o clique DOM ativa o listener jQuery original da pagina, sem usar refresh de regiao.
     const btn=$(C.filter);if(!btn)throw new Error('Botão Filtrar desapareceu.');
     btn.click();
   }
 }catch(e){del('pending');throw new Error('Falha no envio FILTRAR: '+e.message);}
 return true;
}
function periodMatches(x,s){return x?.start===s.start&&x?.end===s.end;}
async function finishPending(s,pending){
 // Uma submissão completa deve navegar: outro BOOT confirma que a página foi renderizada de novo.
 if(pending.boot===BOOT){
  if(Date.now()-pending.at<22000){line('AGUARDANDO POST','FILTRAR enviado. Aguardando a resposta/navegação do APEX.');return;}
  del('pending');set('nextRetry',Date.now()+C.ms);
  const apexMsg=apexErrorText();
  line('SEM NAVEGAÇÃO','APEX não retornou uma nova página em 22 s.'+(apexMsg?' Mensagem do APEX: '+apexMsg:'')+' Não tratei tabela antiga como atualização.',true);
  await updateStatus('error','O comando FILTRAR não produziu uma nova navegação'+(apexMsg?' ('+apexMsg+')':'')+'; próxima tentativa em 3 minutos.',{nextRunAt:Date.now()+C.ms});
  return;
 }
 // Novo documento carregado depois do POST: somente agora podemos ler/persistir os novos dados.
 const t=await confirmTable(s,4200);
 if(t){line('RESPOSTA APEX',`Nova consulta recebeu ${t.total} registros. Gravando ${t.items.length} reprovações.`,true);await publish(t,s);return;}
 if(Date.now()-pending.at<35000){line('AGUARDANDO RESULTADOS','Novo documento recebido, mas ainda sem linhas; aguardando até 35 segundos.');return;}
 del('pending');set('nextRetry',Date.now()+C.ms);
 const v=parseTable();
 line('CONSULTA SEM DADOS',`O POST FILTRAR retornou ${v.kind==='empty'?'uma tabela vazia':v.kind}${v.why?' ('+v.why+')':''}. Não publiquei zero.`,true);
 await updateStatus('error','Nova filtragem não retornou linhas válidas'+(v.why?' ('+v.why+')':'')+'. Últimos dados preservados; o coletor tentará novamente.',
  {nextRunAt:Date.now()+C.ms});
}
async function cycle(force=false,origin='timer'){
 if(busy||!active())return;busy=true;
 try{
  const s=await settings();if(!goodSettings(s)){line('CONFIGURAÇÃO','Defina e salve as datas no painel HTML.');return;}
  const pending=get('pending');
  if(pending){
   if(!periodMatches(pending,s)){
    del('pending');line('DATAS ALTERADAS','Período mudou enquanto a consulta estava aberta; farei nova filtragem.',true);
   }else{await finishPending(s,pending);return;}
  }
  const prior=get('success');const same=periodMatches(prior,s);
  const requested=Number(s.refreshRequestedAt||0)>Number(prior?.requestAt||0);
  const retryAt=Number(get('nextRetry')||0);
  if(retryAt>Date.now() && !force && origin!=='manual-button' && !requested && same){
   line('AGUARDANDO NOVO CICLO',`Nova tentativa às ${new Date(retryAt).toLocaleTimeString('pt-BR')}.`);return;
  }
  const t=parseTable();
  // Primeira leitura: uma tabela já filtrada manualmente pode ser aproveitada.
  // Depois de uma publicação, NUNCA se usa a tabela antiga para fingir que o ciclo se renovou.
  if((!prior||!same)&&!requested&&ready(t,s)){
   const stable=await confirmTable(s,2100);
   if(stable){line('LEITURA INICIAL','Capturando relatório já aberto. A próxima atualização será por FILTRAR.',true);await publish(stable,s);return;}
  }
  // Mudança de período, solicitação via HTML ou intervalo expirado -> SEMPRE faz um novo POST FILTRAR.
  const due=!prior||!same||requested||Date.now()-Number(prior.at||0)>=C.ms;
  if(due||force){await submitFilter(s,requested?'pedido-painel':origin);return;}
  line('MONITORANDO',`Última consulta confirmada às ${new Date(prior.at).toLocaleTimeString('pt-BR')}; próximo FILTRAR às ${new Date(Number(prior.at)+C.ms).toLocaleTimeString('pt-BR')}.`);
 }catch(e){line('ERRO',e.message,true);del('pending');set('nextRetry',Date.now()+C.ms);
  await updateStatus('error',e.message,{nextRunAt:Date.now()+C.ms});}
 finally{busy=false;}
}
async function sendCurrent(){if(busy)return;busy=true;try{let s=await settings(true);if(!goodSettings(s))throw new Error('Defina e salve as datas no painel HTML.');
 let t=await confirmTable(s,6500);
 if(!t)throw new Error('Não há tabela válida com esse período. Use Filtrar do sistema e tente novamente.');
 await publish(t,s)}catch(e){line('ERRO',e.message,true)}finally{busy=false}}
async function testFirebase(){try{let k=Date.now();await fb('test','PUT',{timestamp:k});let v=await fb('test');if(v?.timestamp!==k)throw new Error('Leitura não confirmou escrita.');
 const s=await settings(true);line('FIREBASE OK','Leitura e gravação confirmadas na rota v3.'+(goodSettings(s)?` Período do painel: ${br(s.start)} a ${br(s.end)}.`:' Nenhum período salvo no painel.'),true)}catch(e){line('FIREBASE ERRO',e.message,true)}}
function activate(origin){set('enabled',true);syncButtons();line('ATIVADO','Coleta iniciada.',true);heartbeat();cycle(true,origin);}
function pause(){set('enabled',false);syncButtons();line('PAUSADO','Coleta interrompida nesta guia.',true);
 fb('status','PATCH',{collectorActive:false,heartbeatAt:Date.now(),collector:VERSION}).catch(()=>{});}

function mount(){
 const root=document.createElement('div');root.id='romance-aes-v35-panel';root.style.cssText='position:fixed;bottom:14px;right:14px;z-index:2147483100;max-width:calc(100vw - 28px)';document.body.appendChild(root);
 ui=root.attachShadow({mode:'open'});
 ui.innerHTML=`<style>*{box-sizing:border-box}#card{font-family:'Segoe UI',Arial,sans-serif;width:356px;max-width:100%;background:#fff;color:#12161c;border:1px solid #d3d8df;box-shadow:0 14px 34px rgba(15,22,33,.18);border-radius:14px;overflow:hidden}
header{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#12161c;color:#fff;padding:11px 12px}header b{font-size:12.5px;font-weight:700}
#state{font-size:10px;font-weight:800;letter-spacing:.08em;padding:3px 7px;border-radius:999px;background:#ffffff26}#state[data-on="true"]{background:#127a55}
button{font:inherit;cursor:pointer}button:disabled{opacity:.45;cursor:not-allowed}header button{border:0;border-radius:6px;padding:2px 9px;background:#ffffff26;color:#fff}
.body{padding:12px}#phase{font-size:11px;font-weight:800;letter-spacing:.04em;color:#2156d9}#card[data-tone="error"] #phase{color:#c93545}#card[data-tone="ok"] #phase{color:#127a55}
#message{font-size:12px;line-height:1.45;background:#f3f4f6;padding:10px;border-radius:8px;margin:7px 0;white-space:pre-wrap;word-break:break-word;border-left:3px solid #2156d9}
#card[data-tone="error"] #message{border-left-color:#c93545;background:#fdecee}#card[data-tone="ok"] #message{border-left-color:#127a55;background:#e5f5ee}
.row{display:flex;gap:6px;margin:6px 0}.row button{flex:1;background:#fff;border:1px solid #d3d8df;padding:8px 5px;border-radius:8px;color:#2b333e;font-size:11px;font-weight:700}.row button:hover:not(:disabled){background:#f3f4f6}
.row button.primary{background:#2156d9;color:#fff;border-color:#2156d9}details{margin:8px 0;font-size:11px}summary{cursor:pointer;font-weight:700}
pre{font-size:10px;line-height:1.5;max-height:170px;overflow:auto;white-space:pre-wrap;word-break:break-word;background:#f3f4f6;padding:7px;border-radius:6px}p{font-size:10px;color:#5f6977;line-height:1.4;margin:6px 0 0}.hidden .body{display:none}</style>
<div id="card"><header><b>✍ Assinaturas Romance · ${VERSION}</b><span style="display:flex;gap:6px;align-items:center"><span id="state">PAUSADO</span><button id="toggle" aria-label="Recolher">−</button></span></header><div class="body"><div id="phase">PRONTO</div><div id="message">Coletor instalado. Aguardando ativação.</div><div class="row"><button id="start" class="primary">Ativar</button><button id="pause">Pausar</button></div><div class="row"><button id="send" class="primary">Enviar tabela</button><button id="filter">Filtrar agora</button></div><div class="row"><button id="read">Analisar tabela</button><button id="test">Testar Firebase</button></div><div class="row"><button id="diag">Copiar diagnóstico</button><button id="copy">Copiar log</button></div><details><summary>Histórico da automação</summary><pre id="log"></pre></details><p>3 min · Nova pesquisa FILTRAR em cada ciclo · Novas e corrigidas enviadas ao painel · Sem CPF/telefone.</p></div></div>`;
 ui.getElementById('toggle').onclick=()=>{let c=ui.getElementById('card'),hidden=c.classList.toggle('hidden');ui.getElementById('toggle').textContent=hidden?'+':'−'};
 ui.getElementById('start').onclick=()=>activate('start');
 ui.getElementById('pause').onclick=pause;
 ui.getElementById('send').onclick=sendCurrent;
 ui.getElementById('filter').onclick=()=>{del('nextRetry');if(!active()){activate('manual-button');return;}cycle(true,'manual-button')};
 ui.getElementById('read').onclick=()=>{let t=parseTable();line('LEITURA',t.kind==='ok'?`${t.total} linhas · ${t.items.length} reprovações · Datas: ${t.dates.join(', ')}`:t.why,true)};
 ui.getElementById('test').onclick=testFirebase;
 ui.getElementById('diag').onclick=()=>{const t=JSON.stringify(inspection(),null,2);navigator.clipboard?.writeText(t).then(()=>line('DIAGNÓSTICO','Diagnóstico copiado, sem CPF nem telefone.',true)).catch(()=>line('DIAGNÓSTICO',t,true));};
 ui.getElementById('copy').onclick=()=>{navigator.clipboard?.writeText(log.join('\n')).then(()=>line('COPIADO','Histórico copiado.',true)).catch(()=>line('AVISO','Abra o histórico e copie manualmente.'))};
 syncButtons();
}
mount();
// A V3.4 cria o painel #romance-aes-v3-panel. As duas juntas disparam FILTRAR em dobro.
setTimeout(()=>{if(document.getElementById('romance-aes-v3-panel'))line('AVISO','A V3.4 também está ativa nesta guia. Desative-a no Tampermonkey para evitar filtragens duplicadas.',true)},2500);
// A captura de clique confiável é registrada antes de o APEX navegar.
// Não altera nem cancela a filtragem original do sistema.
document.addEventListener('click',ev=>{
 if(!ev.isTrusted || !ev.target?.closest?.('#'+C.filter))return;
 set('enabled',true);const f=filterState(); const pending={start:f.start,end:f.end,at:Date.now(),mode:'manual',boot:BOOT};
 set('pending',pending);del('nextRetry');syncButtons();
 line('FILTRO MANUAL DETECTADO','Aguardando o novo documento para publicar os resultados.',true);
},true);
// Os controles do painel continuam disponíveis mesmo sem a API de menu.
if (typeof GM_registerMenuCommand === 'function') {
 try {
  GM_registerMenuCommand('Assinaturas '+VERSION+': ativar',()=>activate('menu'));
  GM_registerMenuCommand('Assinaturas '+VERSION+': pausar',pause);
  GM_registerMenuCommand('Assinaturas '+VERSION+': enviar tabela',()=>sendCurrent());
 } catch (e) { console.warn('[Assinaturas] Menu indisponível; use o painel.',e); }
}
// Detecta os registros que chegam após filtrar manualmente ou por AJAX.
// Ignora reconstruções da interface da Central e do painel do coletor.
// O timer original continua verificando a página, inclusive se a região APEX for substituída.
const observer=new MutationObserver(records=>{
 if(!active()||busy)return;
 const ownUI='#central-github-interface, #romance-aes-v35-panel';
 const relevant=records.some(record=>{
  const target=record.target.nodeType===1?record.target:record.target.parentElement;
  if(target?.closest(ownUI))return false;
  const nodes=[...record.addedNodes,...record.removedNodes];
  return !nodes.length||nodes.some(node=>node.nodeType!==1||!node.matches(ownUI));
 });
 if(!relevant)return;
 clearTimeout(debounceTimer);
 debounceTimer=setTimeout(()=>{const t=parseTable();if(t.kind==='ok')cycle(false,'mutation')},1100)});
observer.observe(document.body,{subtree:true,childList:true});
// Um único loop serializado; não empilha navegações/submissões concorrentes.
if(active()){setTimeout(()=>{heartbeat();cycle(false,'boot')},1300);}
setInterval(()=>cycle(false,'timer'),7500);
setInterval(heartbeat,C.heartbeatMs);
})();
