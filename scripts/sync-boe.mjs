import process from "node:process";

const API = "https://www.boe.es/datosabiertos/api/boe/sumario/";
const URL = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY) { console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }

const rx = {
  university: /\b(universidad(?:es)?|universitari[oa]s?|enseñanzas? universitarias?|educaci[oó]n superior|estudios universitarios|campus universitario|rector(?:a|ado)?|consejo de universidades|ANECA|agencia nacional de evaluaci[oó]n de la calidad y acreditaci[oó]n|profesorado universitario|personal docente e investigador|PDI)\b/i,
  research: /\b(investigaci[oó]n cient[ií]fica|investigaci[oó]n biom[eé]dica|investigaci[oó]n sanitaria|investigador(?:es|as)?|personal investigador|cient[ií]fic[oa]s?|I\+D(?:\+I)?|proyecto(?:s)? de investigaci[oó]n|actividad investigadora|centro(?:s)? de investigaci[oó]n|instituto(?:s)? de investigaci[oó]n|organismo(?:s)? p[uú]blico(?:s)? de investigaci[oó]n|transferencia de conocimiento|transferencia tecnol[oó]gica|infraestructura(?:s)? cient[ií]fica(?:s)?)\b/i,
  scienceFunding: /\b(ayuda(?:s)?|subvenci[oó]n(?:es)?|beca(?:s)?|convocatoria(?:s)?|financiaci[oó]n|premio(?:s)?)\b/i,
  researchContext: /\b(investigaci[oó]n cient[ií]fica|investigaci[oó]n biom[eé]dica|investigaci[oó]n sanitaria|I\+D(?:\+I)?|cient[ií]fic[oa]s?|investigador(?:es|as)?|proyecto(?:s)? de investigaci[oó]n|actividad investigadora|centro(?:s)? de investigaci[oó]n|transferencia de conocimiento)\b/i,
  staff: /\b(investigador(?:es|as)?|personal investigador|personal t[eé]cnico de investigaci[oó]n|t[eé]cnico(?:s)? de laboratorio|profesorado universitario|profesor(?:es|as)? titular(?:es)? de universidad|catedr[aá]tic(?:o|a)s? de universidad|personal docente e investigador|PDI)\b/i,
  infrastructure: /\b(laboratorio(?:s)? de investigaci[oó]n|equipamiento cient[ií]fic[oa]|infraestructura(?:s)? cient[ií]fica(?:s)?|instalaci[oó]n(?:es)? cient[ií]fica(?:s)?|plataforma(?:s)? cient[ií]fica(?:s)?)\b/i,
  transfer: /\b(patente(?:s)?|propiedad intelectual|licencia(?:s)?|spin.?off|transferencia tecnol[oó]gica|transferencia de conocimiento)\b/i,
  policy: /\b(ley de la ciencia|sistema español de ciencia|pol[ií]tica cient[ií]fica|estrategia española de ciencia|estatuto del personal investigador|agencia estatal de investigaci[oó]n)\b/i,
  namedResearchOrg: /\b(CSIC|Consejo Superior de Investigaciones Cient[ií]ficas|Agencia Estatal de Investigaci[oó]n|Instituto de Salud Carlos III|ISCIII|CIEMAT|INTA|IEO|INIA|CENER|CNIO|CNIC|CIBER)\b/i,
  genericExclusion: /\b(libre designaci[oó]n|concurso de traslado|puestos de trabajo|personal funcionario|personal laboral fijo|cuerpo de m[eé]dicos forenses|ciencias forenses|tramitaci[oó]n procesal|administraci[oó]n general|nombramiento de funcionarios|provisi[oó]n de puestos|extrav[ií]o de t[ií]tulo|duplicado de t[ií]tulo|permiso de investigaci[oó]n|derecho minero|registro minero)\b/i,
  researchProcurement: /\b(equipamiento|instrumentaci[oó]n|laboratorio|espectr[oó]metro|microscopio|secuenciador|reactivos|cultivo celular|organoides|animalario|instalaci[oó]n cient[ií]fica)\b/i
};

const categories = [
  ["Universidades y educación superior", "university"],
  ["Financiación y convocatorias", "funding"],
  ["Personal investigador y académico", "staff"],
  ["Investigación e innovación", "research"],
  ["Infraestructuras científicas", "infrastructure"],
  ["Transferencia y propiedad intelectual", "transfer"],
  ["Política científica", "policy"]
];
const madridDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const shift = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const txt = v => v == null ? "" : typeof v === "string" || typeof v === "number" ? String(v) : typeof v === "object" ? txt(v.texto ?? v._ ?? v.value ?? "") : "";
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];

function classify(title, organism, section, heading) {
  const t = title;
  const meta = `${organism} ${section} ${heading}`;
  const all = `${t} ${meta}`;
  const universityContext = rx.university.test(t) || organism.trim().toUpperCase() === "UNIVERSIDADES" || /secretar[ií]a general de universidades/i.test(organism);
  const namedResearch = rx.namedResearchOrg.test(meta);
  const explicitResearch = rx.research.test(t) || rx.namedResearchOrg.test(t);
  const doctoralResearch = /\b(doctorad[oa]s?|tesis doctorales?|doctorand[oa]s?|predoctoral(?:es)?|formaci[oó]n investigadora|FPU|FPI|grupo(?:s)? de investigaci[oó]n|proyecto(?:s)? de investigaci[oó]n)\b/i.test(t);
  const universityResearch = universityContext && (explicitResearch || doctoralResearch || /\b(personal docente e investigador|PDI)\b/i.test(t) || (rx.researchProcurement.test(t) && rx.university.test(meta)));
  const scienceFunding = rx.scienceFunding.test(t) && (rx.researchContext.test(t) || namedResearch || rx.research.test(meta));
  if (universityContext && !universityResearch) return null;
  if (universityResearch && doctoralResearch) return "Universidades y educación superior";
  if (rx.genericExclusion.test(t) && !universityResearch) return null;
  if (scienceFunding) return "Financiación y convocatorias";
  if (rx.staff.test(t) && (namedResearch || rx.university.test(meta) || rx.research.test(meta))) return "Personal investigador y académico";
  if (rx.infrastructure.test(t) && (namedResearch || explicitResearch || rx.research.test(meta))) return "Infraestructuras científicas";
  if (rx.transfer.test(t) && (namedResearch || explicitResearch || rx.research.test(meta))) return "Transferencia y propiedad intelectual";
  if (rx.policy.test(t) || (explicitResearch && rx.research.test(t))) return "Investigación e innovación";
  if (namedResearch && (rx.scienceFunding.test(t) || rx.staff.test(t) || rx.research.test(t) || rx.researchProcurement.test(t))) return rx.researchProcurement.test(t) ? "Infraestructuras científicas" : "Investigación e innovación";
  return null;
}

function collect(sum, date) {
  const out = [];
  for (const diario of arr(sum?.diario)) for (const sec of arr(diario?.seccion)) {
    const section = txt(sec?.nombre);
    for (const dep of arr(sec?.departamento)) {
      const organism = txt(dep?.nombre);
      const add = (item, heading = "") => {
        const id = txt(item?.identificador), title = txt(item?.titulo), html = txt(item?.url_html);
        if (!id || !title || !html) return;
        const category = classify(title, organism, section, heading);
        if (!category) return;
        out.push({
          boe_id: id, publication_date: date, title, organism, section, heading,
          category, act_type: heading || section,
          summary: `Publicación oficial del BOE. ${section}${heading ? " · " + heading : ""}.`,
          relevance: "Incluida mediante criterios específicos de ciencia, investigación o educación superior.",
          deadline: null, html_url: html, pdf_url: txt(item?.url_pdf), source_payload: item
        });
      };
      for (const item of arr(dep?.item)) add(item);
      for (const epi of arr(dep?.epigrafe)) {
        const heading = txt(epi?.nombre);
        for (const item of arr(epi?.item)) add(item, heading);
      }
    }
  }
  return out;
}

async function fetchDay(date) {
  const r = await fetch(API + date.replaceAll("-", ""), { headers: { Accept: "application/json", "User-Agent": "Ciencia-en-el-BOE/1.0" } });
  if (r.status === 404) return [];
  if (!r.ok) throw Error(`BOE API ${date}: HTTP ${r.status}`);
  const j = await r.json();
  if (String(j?.status?.code ?? "200") !== "200") throw Error("BOE API returned an error");
  const s = j?.data?.sumario ?? j?.sumario;
  return s ? collect(s, date) : [];
}
async function supabaseRequest(path, options = {}) {
  const r = await fetch(`${URL.replace(/\/$/, "")}/rest/v1/${path}`, {
    ...options,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(options.headers || {}) }
  });
  if (!r.ok) throw Error(`Supabase request failed: ${r.status} ${await r.text()}`);
}
async function syncDay(date) {
  const rows = await fetchDay(date);
  for (let i = 0; i < rows.length; i += 100) {
    await supabaseRequest("boe_records?on_conflict=boe_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 100))
    });
  }
  const ids = rows.map(x => x.boe_id);
  const params = new URLSearchParams({ publication_date: `eq.${date}` });
  if (ids.length) params.set("boe_id", `not.in.(${ids.join(",")})`);
  await supabaseRequest(`boe_records?${params.toString()}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  console.log(`${date}: ${rows.length} publicaciones incluidas; registros obsoletos eliminados.`);
  return rows.length;
}
async function main() {
  const today = madridDate(), from = process.env.BOE_FROM, to = process.env.BOE_TO || today;
  const start = from || process.env.BOE_DATE || today;
  let total = 0;
  for (let d = start; d <= to; d = shift(d, 1)) total += await syncDay(d);
  console.log(`Sincronización completada: ${total} publicaciones. Rango ${start} — ${to}.`);
}
main().catch(e => { console.error(e); process.exit(1); });
