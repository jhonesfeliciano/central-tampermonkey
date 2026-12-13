// @central-id projeto-30-acertos-automaticos-clientes-compras
// @central-name Projeto 30 — Acertos automáticos (Clientes + Compras)
// @central-version 1.1.0
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo gerado pela Central. Envie este arquivo para scripts/ no GitHub.
// Não instale individualmente no Tampermonkey.
// 1.1.0 — correção de valores somados a mais:
//   • a mesma linha de acerto (mesmo P75_IDFECHAMENTOREPRES, ou linha idêntica) só conta uma vez;
//   • o código do distribuidor é lido do link da própria linha; dois códigos na mesma linha = não confia;
//   • um mesmo código com nomes diferentes não é mais somado: cada nome vai separado para associação;
//   • nome com (INATIVO)/(INATIVA) não se mistura mais com o nome ativo igual;
//   • linhas extras de outros scripts (total da semana, interface) são ignoradas.
(function(){
'use strict';
const AC_SCHEMA='projeto30-acertos-v1';
function acName(value){
  return String(value||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\(inativ[oa]\)/gi,'').replace(/[^a-z0-9]+/gi,' ').trim().toLowerCase();
}
/* Igual a acName, mas mantém INATIVO/INATIVA: separa "Maria" de "Maria (INATIVA)".
   Para nomes sem a marca, o resultado é idêntico ao de acName (chaves antigas preservadas). */
function acStrictName(value){
  return String(value||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/gi,' ').trim().toLowerCase();
}
function acPeriod(text){
  const value=String(text||'');
  let match=value.match(/\b(\d{1,2})\s*\/\s*(20\d{2})\b/);
  if(match)return acValidPeriod(Number(match[1]),Number(match[2]));
  match=value.match(/Ano\s*:\s*(20\d{2})\s*,?\s*Semana\s*:\s*(\d{1,2})/i);
  return match?acValidPeriod(Number(match[2]),Number(match[1])):null;
}
function acValidPeriod(week,year){
  return Number.isInteger(week)&&week>=1&&week<=52&&Number.isInteger(year)&&year>=2000&&year<=2099?{week,year}:null;
}
function acInteger(text){
  const clean=String(text??'').replace(/\s/g,'');
  if(clean===''||/^[-–—]$/.test(clean))return 0;
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(clean))throw Error('Quantidade de Novas inválida: '+clean);
  const number=Number(clean.replace(/\./g,''));
  if(!Number.isSafeInteger(number)||number<0)throw Error('Quantidade de Novas fora do limite.');
  return number;
}
function acCents(text){
  const clean=String(text??'').replace(/R\$/gi,'').replace(/[\s ]/g,'');
  if(clean===''||/^[-–—]$/.test(clean))return 0;
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(clean))throw Error('Valor de Geral inválido: '+clean);
  const parts=clean.replace(/\./g,'').split(',');
  const number=Number(parts[0])*100+Number((parts[1]||'').padEnd(2,'0'));
  if(!Number.isSafeInteger(number)||number<0)throw Error('Valor de Geral fora do limite.');
  return number;
}
async function acHash(text){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}
function acValidatePacket(raw){
  if(!raw||raw.schema!==AC_SCHEMA||!/^ac_[a-z0-9_]{16,100}$/i.test(raw.id||''))throw Error('Pacote de acertos inválido.');
  const period=acValidPeriod(Number(raw.period?.week),Number(raw.period?.year));
  if(!period)throw Error('Semana ou ano inválido: o painel trabalha com semanas 1 a 52.');
  if(raw.source?.host!=='sistema.romancemoda.com.br'||raw.source?.app!=='2001'||raw.source?.page!=='74')throw Error('Origem de acertos não reconhecida.');
  if(!Number.isFinite(raw.capturedAt)||raw.capturedAt<=0)throw Error('Data do envio inválida.');
  if(!Array.isArray(raw.rows)||!raw.rows.length||raw.rows.length>5000)throw Error('Lista de distribuidores vazia ou acima do limite.');
  const keys=new Set();
  const rows=raw.rows.map(row=>{
    if(!/^c[a-z0-9_]{1,30}_(?:r\d+|n[a-f0-9]{40})$/i.test(row.key||'')||keys.has(row.key))throw Error('Identificador repetido ou inválido.');
    keys.add(row.key);
    if(typeof row.name!=='string'||!row.name.trim()||row.name.length>240)throw Error('Nome de origem inválido.');
    if(!Number.isSafeInteger(row.clientes)||row.clientes<0||!Number.isSafeInteger(row.comprasCents)||row.comprasCents<0)throw Error('Valores de clientes/compras inválidos.');
    const out={key:row.key,name:row.name.trim(),clientes:row.clientes,comprasCents:row.comprasCents};
    // Campos informativos (1.1.0): quantas linhas de acerto somaram e quantas repetidas foram ignoradas.
    if(Number.isSafeInteger(row.parts)&&row.parts>0&&row.parts<=500)out.parts=row.parts;
    if(Number.isSafeInteger(row.dupes)&&row.dupes>0&&row.dupes<=500)out.dupes=row.dupes;
    return out;
  });
  return {schema:AC_SCHEMA,id:raw.id,capturedAt:raw.capturedAt,source:{host:raw.source.host,app:'2001',page:'74',company:String(raw.source.company||'').slice(0,100),companyId:String(raw.source.companyId||'').slice(0,30)},period:{...period,open:raw.period.open===true,label:String(raw.period.label||'').slice(0,100)},rows};
}

/* Lê os itens de página (f?p=...:nomes:valores) de um link do APEX. */
function acLinkItems(link){
  let value=link.getAttribute('href')||'';
  for(let i=0;i<3;i++){try{value=decodeURIComponent(value);}catch{break;}}
  const match=value.match(/f\?p=([^&#]+)/i);
  if(!match)return null;
  const fields=match[1].split(':');
  const names=(fields[6]||'').split(','),values=(fields[7]||'').split(',');
  const items={};
  names.forEach((name,i)=>{if(name)items[name.trim().toUpperCase()]=String(values[i]||'').trim();});
  return items;
}
function acPick(items,suffix){
  const name=Object.keys(items).find(key=>key.endsWith(suffix));
  const value=name?items[name]:'';
  return /^\d+$/.test(value)?value:null;
}
/* Código do distribuidor e do acerto da linha. Usa primeiro os links da célula do nome;
   se a linha tiver links com códigos de distribuidor diferentes, não confia em nenhum. */
function acRowIds(row,nameCell){
  const read=links=>{
    const reps=new Set(),acertos=new Set();
    for(const link of links){
      const items=acLinkItems(link);if(!items)continue;
      const rep=acPick(items,'_IDREPRESENTANTE');if(rep)reps.add(rep);
      const acerto=acPick(items,'_IDFECHAMENTOREPRES');if(acerto)acertos.add(acerto);
    }
    return {reps:[...reps],acertos:[...acertos]};
  };
  let found=nameCell?read(nameCell.querySelectorAll('a[href]')):{reps:[],acertos:[]};
  if(!found.reps.length)found=read(row.querySelectorAll('a[href]'));
  return {rep:found.reps.length===1?found.reps[0]:null,acerto:found.acertos.length===1?found.acertos[0]:null,ambiguous:found.reps.length>1};
}
// Compatibilidade com chamadas antigas.
function acRepresentativeId(row){return acRowIds(row,null).rep;}
function acReportTable(doc){
  return [...doc.querySelectorAll('table.a-IRR-table')].find(table=>{
    const heads=[...table.querySelectorAll('th')];
    return [['Distribuidor','REPRESENTANTE'],['Novas','QTDNOTASNOVAS'],['Geral','TOTALGERAL']].every(([name,id])=>heads.some(h=>h.id===id||acName(h.textContent)===acName(name)));
  })||null;
}
/* Linhas de dados da própria tabela do relatório (sem tabelas internas, totais ou interface de outros scripts). */
function acDataRows(table){
  return [...table.querySelectorAll('tr')].filter(tr=>
    tr.closest('table')===table&&
    !tr.querySelector('td.a-IRR-aggregate')&&
    !tr.matches('.tm-weekly-total-row,[data-lm-ui],[data-tm-total],[data-p30-extra]')&&
    !tr.closest('[data-lm-ui]'));
}
async function acExtractReport(doc){
  const select=doc.getElementById('P0_IDFECHAMENTO');
  const selected=select?.selectedOptions?.[0];
  const period=acPeriod(selected?.textContent);
  if(!period)throw Error('Selecione um fechamento de uma única semana (1 a 52). “Ver Tudo” não é um período válido.');
  const table=acReportTable(doc);
  if(!table)throw Error('Aguardando o relatório com Distribuidor, Novas e Geral.');
  const heads=[...table.querySelectorAll('th')];
  const column=(name,fallback)=>heads.find(h=>acName(h.textContent)===acName(name))?.id||fallback;
  const columns={name:column('Distribuidor','REPRESENTANTE'),clientes:column('Novas','QTDNOTASNOVAS'),compras:column('Geral','TOTALGERAL'),period:column('Ref A','Referente a')};
  const region=table.closest('.a-IRR-container')||table.parentElement;
  const enabledPageButton=[...region.querySelectorAll('.a-IRR-pagination-item')].some(item=>!item.classList.contains('is-disabled')&&item.querySelector('button,a'));
  if(enabledPageButton)throw Error('O relatório está paginado. Aguarde carregar “Tudo” antes do envio.');
  const companySelect=doc.getElementById('P0_IDFILIAL');
  const companyId=String(companySelect?.value||'sem_empresa');
  if(!/^[a-z0-9_]{1,30}$/i.test(companyId))throw Error('Empresa não identificada.');

  // 1) Lê cada linha do relatório.
  const entries=[];
  for(const tr of acDataRows(table)){
    const cells=[...tr.querySelectorAll('td[headers]')].filter(td=>td.closest('tr')===tr);
    // O APEX desta página usa inclusive IDs com espaço, como “Referente a”.
    const cell=id=>cells.find(td=>(' '+(td.getAttribute('headers')||'').replace(/\s+/g,' ')+' ').includes(' '+id+' '));
    const nameCell=cell(columns.name),clientCell=cell(columns.clientes),moneyCell=cell(columns.compras);
    if(!nameCell&&!clientCell&&!moneyCell)continue;
    if(!nameCell||!clientCell||!moneyCell)throw Error('Linha incompleta no relatório; o envio foi adiado.');
    const name=nameCell.textContent.replace(/\s+/g,' ').trim();
    if(!name||/^total\b/i.test(acStrictName(name)))continue;
    const ref=cell(columns.period);
    if(!ref)throw Error('A coluna Ref A precisa estar visível para conferir a semana dos valores.');
    const rowPeriod=acPeriod(ref.textContent);
    if(!rowPeriod||rowPeriod.week!==period.week||rowPeriod.year!==period.year)throw Error('A semana da tabela ainda não corresponde ao fechamento selecionado. Aguarde a atualização.');
    const ids=acRowIds(tr,nameCell);
    const strict=acStrictName(name);
    const clientes=acInteger(clientCell.textContent),comprasCents=acCents(moneyCell.textContent);
    // Assinatura do acerto: o código do acerto, ou o conteúdo completo da linha quando não houver código.
    const signature=ids.acerto?'a:'+ids.acerto:'l:'+cells.map(td=>td.textContent.replace(/\s+/g,' ').trim()).join('|');
    entries.push({name,strict,rep:ids.rep,clientes,comprasCents,signature});
  }
  if(!entries.length)throw Error('Nenhum distribuidor com dados foi encontrado no relatório.');

  // 2) Chave de cada linha. Um código de distribuidor só vale se todas as linhas com ele tiverem o mesmo nome.
  const namesByRep=new Map();
  for(const e of entries)if(e.rep){const set=namesByRep.get(e.rep)||new Set();set.add(e.strict);namesByRep.set(e.rep,set);}
  const nameKeys=new Map();
  const nameKey=async strict=>{if(!nameKeys.has(strict))nameKeys.set(strict,`c${companyId}_n${(await acHash(strict)).slice(0,40)}`);return nameKeys.get(strict);};
  for(const e of entries)e.key=e.rep&&namesByRep.get(e.rep).size===1?`c${companyId}_r${e.rep}`:await nameKey(e.strict);

  // 3) A mesma linha de acerto repetida conta uma vez; acertos diferentes do mesmo distribuidor são somados.
  const groups=new Map(),seen=new Set();
  let duplicated=0;
  for(const e of entries){
    const item=groups.get(e.key)||{key:e.key,name:e.name,clientes:0,comprasCents:0,parts:0,dupes:0};
    groups.set(e.key,item);
    const seal=e.key+'\u0001'+e.signature;
    if(seen.has(seal)){item.dupes++;duplicated++;continue;}
    seen.add(seal);
    item.clientes+=e.clientes;item.comprasCents+=e.comprasCents;item.parts++;
    if(!Number.isSafeInteger(item.clientes)||!Number.isSafeInteger(item.comprasCents))throw Error('Soma acima do limite.');
  }
  const rows=[...groups.values()].sort((a,b)=>a.key.localeCompare(b.key)).map(item=>{
    const row={key:item.key,name:item.name,clientes:item.clientes,comprasCents:item.comprasCents};
    if(item.parts>1)row.parts=item.parts;
    if(item.dupes)row.dupes=item.dupes;
    return row;
  });
  const source={host:'sistema.romancemoda.com.br',app:'2001',page:'74',company:companySelect?.selectedOptions?.[0]?.textContent.trim()||companyId,companyId};
  const label=selected.textContent.replace(/\s+/g,' ').trim();
  const fingerprint=await acHash(JSON.stringify({source,period,rows}));
  const packet={schema:AC_SCHEMA,id:'ac_'+fingerprint.slice(0,48),capturedAt:Date.now(),source,period:{...period,label,open:/\baberto\b/i.test(label)},rows};
  Object.defineProperty(packet,'_stats',{value:{lines:entries.length,duplicated,summed:rows.filter(r=>r.parts>1).length},enumerable:false});
  return packet;
}

const AC_DB='https://acompanhamentos-reta-final-default-rtdb.firebaseio.com';
const AC_QUEUE='acompanhamento_30_notas_por_ciclo/principal/acertos_auto/lotes';
if(location.hostname!=='sistema.romancemoda.com.br'||document.getElementById('pFlowId')?.value!=='2001'||document.getElementById('pFlowStepId')?.value!=='74')return;
if(document.getElementById('p30-acertos-sender'))return; // nunca duas instâncias na mesma página
let acSending=false,acTimer=0,acLastPacket=null,acLastError='',acAcknowledgement=0;
const acUi=document.createElement('span');
acUi.id='p30-acertos-sender';
acUi.setAttribute('data-lm-ui','');
acUi.style.cssText='display:inline-flex;order:1000;align-items:center;flex-wrap:wrap;gap:7px;margin-left:8px;vertical-align:middle;font:12px Segoe UI,Arial,sans-serif';
const acSendButton=document.createElement('button');
acSendButton.type='button';acSendButton.textContent='Enviar dados';
acSendButton.style.cssText='border:1px solid #83cbb1;background:#e6f7ef;color:#08683c;border-radius:7px;padding:8px 10px;cursor:pointer;font-weight:700';
const acStatus=document.createElement('span');acStatus.setAttribute('role','status');acStatus.setAttribute('aria-live','polite');
acStatus.style.cssText='max-width:340px;white-space:normal;line-height:1.35;color:#46546b';
acUi.append(acSendButton,acStatus);
// O APEX define a ordem visual dos campos flex; o bloco deve vir após o seletor.
document.getElementById('P0_IDFECHAMENTO')?.after(acUi);
function acSetStatus(text,error=false){
  if(acStatus.textContent!==text)acStatus.textContent=text;
  acStatus.style.color=error?'#b85b0a':'#08683c';
  acStatus.title=text;
}
function acStatsText(packet){
  const s=packet?._stats;if(!s)return '';
  const parts=[];
  if(s.duplicated)parts.push(s.duplicated+' linha(s) repetida(s) ignorada(s)');
  if(s.summed)parts.push(s.summed+' nome(s) com mais de um acerto somado');
  return parts.length?' • '+parts.join(' • '):'';
}
function acRequest(method,path,data,headers={}){
  return new Promise((resolve,reject)=>GM_xmlhttpRequest({
    method,url:AC_DB+'/'+path+'.json',timeout:20000,
    headers:{'Content-Type':'application/json',...headers},
    data:data===undefined?undefined:JSON.stringify(data),
    onload(response){
      if(response.status<200||response.status>=300){const e=Error('Firebase respondeu '+response.status+'. Verifique a conexão e as permissões do recebimento.');e.status=response.status;reject(e);return;}
      try{resolve({value:response.responseText?JSON.parse(response.responseText):null,headers:response.responseHeaders||''});}catch{reject(Error('Resposta inválida do recebimento.'));}
    },
    onerror:()=>reject(Error('Não foi possível enviar ao Firebase. Use Enviar dados para tentar novamente.')),
    ontimeout:()=>reject(Error('O envio demorou demais. Use Enviar dados para tentar novamente.'))
  }));
}
function acEnsureAllRows(){
  const table=acReportTable(document),region=table?.closest('.a-IRR-container');
  if(!region)return true;
  const partial=[...region.querySelectorAll('.a-IRR-pagination-item')].some(item=>!item.classList.contains('is-disabled')&&item.querySelector('button,a'));
  if(!partial)return true;
  const selector=region.querySelector('.a-IRR-rowSelector select');
  const all=selector&&[...selector.options].find(option=>/^(tudo|todos)$/i.test(option.textContent.trim()));
  if(!all)throw Error('Há mais páginas no relatório. Selecione Linhas = Tudo e clique em Enviar dados.');
  if(selector.value!==all.value){
    selector.value=all.value;
    const jq=unsafeWindow.apex?.jQuery;
    if(jq)jq(selector).trigger('change');else selector.dispatchEvent(new Event('change',{bubbles:true}));
  }
  acSetStatus('Carregando todas as linhas do relatório…');
  return false;
}
async function acWatchReceipt(id,attempt=0){
  clearTimeout(acAcknowledgement);
  if(attempt>12)return;
  acAcknowledgement=setTimeout(async()=>{
    try{
      const {value}=await acRequest('GET',AC_QUEUE+'/'+id);
      if(value?.status==='processed'){
        acSetStatus('Importado no HTML • '+(value.applied||0)+' distribuidor(es) atualizado(s).');return;
      }
      if(value?.status==='needs_mapping')acSetStatus('Recebido • associe os nomes no modal do HTML.');
      else if(value?.error)acSetStatus('Recebido • o HTML informa: '+value.error,true);
      else acSetStatus('Enviado • aguardando o HTML aberto para aplicar.');
      acWatchReceipt(id,attempt+1);
    }catch(e){acSetStatus('Enviado; não foi possível consultar o reconhecimento.',true);}
  },5000);
}
async function acSend(manual=false){
  if(acSending)return;
  acSending=true;acSendButton.disabled=true;
  try{
    if(!acEnsureAllRows()){acSchedule();return;}
    const region=acReportTable(document)?.closest('.a-IRR-container');
    if(region&&[...region.querySelectorAll('.u-Processing,[aria-busy="true"]')].some(el=>el.getClientRects().length))throw Error('Aguarde o relatório terminar de atualizar.');
    const first=await acExtractReport(document);
    await new Promise(resolve=>setTimeout(resolve,700));
    const packet=await acExtractReport(document);
    if(first.id!==packet.id)throw Error('Os valores estão mudando. O envio será tentado quando o relatório estabilizar.');
    const signature=packet.id;
    if(!manual&&GM_getValue('p30_last_signature','')===signature){
      if(!acLastPacket){acSetStatus('Dados desta semana já enviados.'+acStatsText(packet));acLastPacket=packet;acWatchReceipt(GM_getValue('p30_last_job_id',signature));}
      else if(acLastError)acSetStatus('Dados já enviados para esta semana.');
      acLastError='';return;
    }
    if(manual)packet.id+='_'+Date.now().toString(36);
    acLastPacket=acValidatePacket(packet);GM_setValue('p30_last_packet',acLastPacket);
    acSetStatus('Enviando '+packet.rows.length+' distribuidores • semana '+packet.period.week+'/'+packet.period.year+'…');
    const path=AC_QUEUE+'/'+packet.id;
    const existing=await acRequest('GET',path,undefined,{'X-Firebase-ETag':'true'});
    if(existing.value===null){
      const etag=existing.headers.match(/^etag:\s*(.+)$/im)?.[1]?.trim();
      if(!etag)throw Error('O servidor não confirmou o controle de duplicidade. Tente Enviar dados novamente.');
      try{
        await acRequest('PUT',path,{payload:acLastPacket,createdAt:{'.sv':'timestamp'},status:'pending'},{'if-match':etag});
      }catch(e){if(e.status!==412)throw e;}
    }
    GM_setValue('p30_last_signature',signature);GM_setValue('p30_last_job_id',packet.id);acLastError='';
    acSetStatus((existing.value?.status==='processed'?'Estes dados já foram importados no HTML.':'Enviado • semana '+packet.period.week+'/'+packet.period.year+' • aguardando o HTML.')+acStatsText(packet));
    acWatchReceipt(packet.id);
  }catch(e){acLastError=e.message||String(e);acSetStatus(acLastError,true);}
  finally{acSending=false;acSendButton.disabled=false;}
}
function acSchedule(){clearTimeout(acTimer);acTimer=setTimeout(()=>acSend(false),1600);}
acSendButton.addEventListener('click',()=>acSend(true));
document.getElementById('P0_IDFECHAMENTO')?.addEventListener('change',acSchedule);
const acObserver=new MutationObserver(records=>{
  if(records.some(record=>!acUi.contains(record.target)))acSchedule();
});
const acObservedRegion=acReportTable(document)?.closest('.a-IRR-container')||document.body;
acObserver.observe(acObservedRegion,{childList:true,subtree:true,characterData:true});
try{unsafeWindow.apex?.jQuery?.(document).on('apexafterrefresh.p30acertos',acSchedule);}catch{}
GM_registerMenuCommand('Enviar acertos desta semana agora',()=>acSend(true));
GM_registerMenuCommand('Baixar último lote JSON',()=>{
  const packet=acLastPacket||GM_getValue('p30_last_packet',null);
  if(!packet){acSetStatus('Ainda não há um lote válido para baixar.',true);return;}
  const url=URL.createObjectURL(new Blob([JSON.stringify(packet,null,2)],{type:'application/json'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=`acertos-${packet.period.year}-semana-${packet.period.week}.json`;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
});
acSetStatus('Envio automático ativo • aguardando o relatório…');
acSchedule();setInterval(acSchedule,15000);

})();
