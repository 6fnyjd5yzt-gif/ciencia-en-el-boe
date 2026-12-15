import process from "node:process";
const API="https://www.boe.es/datosabiertos/api/boe/sumario/";
const URL=process.env.SUPABASE_URL,KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!URL||!KEY){console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");process.exit(1)}
const categories=[
["Financiación y convocatorias",/\b(subvencion|ayuda|beca|premio|convocatoria|financiaci[oó]n|proyecto de investigaci[oó]n)\b/i],
["Investigación e innovación",/\b(investigaci[oó]n|innovaci[oó]n|i\+d\+i|cient[ií]fic|tecnol[oó]gic|transferencia de conocimiento)\b/i],
["Universidades y formación",/\b(universidad|universitari|campus|enseñanza superior|doctorado|plan de estudios)\b/i],
["Personal y empleo",/\b(cuerpos docentes|profesor|investigador|personal t[eé]cnico|oposiciones|concurso de acceso|plaza de|nombramiento)\b/i],
["Contratos y convenios",/\b(convenio|contrato|colaboraci[oó]n|acuerdo marco)\b/i],
["Infraestructuras y equipamiento",/\b(infraestructura|equipamiento|instalaci[oó]n cient[ií]fica|laboratorio|plataforma)\b/i],
["Normativa y política científica",/\b(ley de la ciencia|pol[ií]tica cient[ií]fica|estatuto|reglamento|real decreto|orden por la que se regula)\b/i],
["Transferencia y propiedad intelectual",/\b(patente|propiedad intelectual|licencia|spin.?off|transferencia tecnol[oó]gica)\b/i]];
const relevant=/\b(cienci|investig|innovaci|universidad|universitari|i\+d\+i|doctorad|biomed|biotecn|nanomed|tecnolog[ií]a|centro de investigaci[oó]n|organismo p[uú]blico de investigaci[oó]n|personal investigador|infraestructura cient[ií]fica|beca|subvenci[oó]n|ayuda a la investigaci[oó]n)\b/i;
const madridDate=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const shift=(iso,n)=>{let d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const txt=v=>v==null?"":typeof v==="string"||typeof v==="number"?String(v):typeof v==="object"?txt(v.texto??v._??v.value??""):"";
const arr=v=>v==null?[]:Array.isArray(v)?v:[v];
function collect(sum,date){let out=[];for(const diario of arr(sum?.diario))for(const sec of arr(diario?.seccion)){let section=txt(sec?.nombre);for(const dep of arr(sec?.departamento)){let organism=txt(dep?.nombre);const add=(item,heading="")=>{let id=txt(item?.identificador),title=txt(item?.titulo),html=txt(item?.url_html);if(!id||!title||!html)return;let hay=`${title} ${organism} ${section} ${heading}`,category=categories.find(x=>x[1].test(hay))?.[0]||"Otros";if(!relevant.test(hay)&&category==="Otros")return;out.push({boe_id:id,publication_date:date,title,organism,section,heading,category,act_type:heading||section,summary:`Publicación oficial del BOE. ${section}${heading?" · "+heading:""}.`,relevance:"Clasificación automática por términos y metadatos; requiere revisión editorial.",deadline:null,html_url:html,pdf_url:txt(item?.url_pdf),source_payload:item})};for(const item of arr(dep?.item))add(item);for(const epi of arr(dep?.epigrafe)){let heading=txt(epi?.nombre);for(const item of arr(epi?.item))add(item,heading)}}}return out}
async function fetchDay(date){let r=await fetch(API+date.replaceAll("-",""),{headers:{Accept:"application/json","User-Agent":"Ciencia-en-el-BOE/1.0"}});if(r.status===404)return[];if(!r.ok)throw Error(`BOE API ${date}: HTTP ${r.status}`);let j=await r.json();if(String(j?.status?.code??"200")!=="200")throw Error("BOE API returned an error");let s=j?.data?.sumario??j?.sumario;if(!s)return[];return collect(s,date)}
async function upsert(rows){if(!rows.length)return;let r=await fetch(`${URL.replace(/\/$/,"")}/rest/v1/boe_records?on_conflict=boe_id`,{method:"POST",headers:{apikey:KEY,Authorization:`Bearer ${KEY}`,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(rows)});if(!r.ok)throw Error(`Supabase upsert failed: ${r.status} ${await r.text()}`)}
async function main(){let today=madridDate(),from=process.env.BOE_FROM,to=process.env.BOE_TO||today,start=from||(process.env.BOE_DATE||today),all=[];for(let d=start;d<=to;d=shift(d,1)){let day=await fetchDay(d);all.push(...day);console.log(`${d}: ${day.length} registros relevantes`)}for(let i=0;i<all.length;i+=100)await upsert(all.slice(i,i+100));console.log(`Upsert completado: ${all.length} registros. Rango ${start} — ${to}.`)}
main().catch(e=>{console.error(e);process.exit(1)});