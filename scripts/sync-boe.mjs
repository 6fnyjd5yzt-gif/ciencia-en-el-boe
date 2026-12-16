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
  const r = await fetch(API + date.replaceAll("-", ""), {
    headers: { Accept: "application/json", "User-Agent": "Ciencia-en-el-BOE/1.0" }
  });
  if (r.status === 404) return { published: false, rows: [] };
  if (!r.ok) throw Error(`BOE API ${date}: HTTP ${r.status}`);

  const j = await r.json();
  const code = String(j?.status?.code ?? "200");
  if (code === "404") return { published: false, rows: [] };
  if (code !== "200") throw Error(`BOE API ${date}: ${j?.status?.text || "API error"} (code ${code})`);

  const sum = j?.data?.sumario ?? j?.sumario;
  if (!sum) throw Error(`BOE API ${date}: respuesta 200 sin sumario; no se considera un día sin edición.`);
  return { published: true, rows: collect(sum, date) };
}
async function supabaseRequest(path, options = {}) {
  const r = await fetch(`${URL.replace(/\/$/, "")}/rest/v1/${path}`, {
    ...options,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(options.headers || {}) }
  });
  if (!r.ok) throw Error(`Supabase request failed: ${r.status} ${await r.text()}`);
}
async function writeSyncStatus(values) {
  await supabaseRequest("boe_sync_status?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id: true, updated_at: new Date().toISOString(), ...values })
  });
}

async function syncDay(date, result) {
  const { published, rows } = result;
  if (!published) {
    console.log(`${date}: no hay edición del BOE (404); no se modifican registros históricos.`);
    return { published: false, count: 0 };
  }

  for (let i = 0; i < rows.length; i += 100) {
    await supabaseRequest("boe_records?on_conflict=boe_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + 100))
    });
  }

  // Solo se eliminan registros obsoletos cuando la API ha confirmado que el sumario existe.
  const ids = rows.map(x => x.boe_id);
  const params = new URLSearchParams({ publication_date: `eq.${date}` });
  if (ids.length) params.set("boe_id", `not.in.(${ids.join(",")})`);
  await supabaseRequest(`boe_records?${params.toString()}`, {
    method: "DELETE",
    headers: { Prefer: "return=minimal" }
  });
  console.log(`${date}: edición procesada; ${rows.length} publicaciones incluidas y registros obsoletos eliminados.`);
  return { published: true, count: rows.length };
}

async function main() {
  const today = madridDate();
  const manualDate = process.env.BOE_DATE;
  const from = process.env.BOE_FROM || manualDate || shift(today, -6);
  const to = process.env.BOE_TO || today;
  if (from > to) throw Error(`Rango de fechas inválido: ${from} — ${to}`);

  // Cachea las respuestas para no consultar dos veces las fechas compartidas.
  const cache = new Map();
  const getDay = async date => {
    if (!cache.has(date)) cache.set(date, await fetchDay(date));
    return cache.get(date);
  };

  // Reprocesa los últimos siete días naturales para recuperar publicaciones tardías
  // o ejecuciones que no se realizaron. Las fechas sin edición se saltan.
  let total = 0, editions = 0, noEdition = 0;
  for (let d = from; d <= to; d = shift(d, 1)) {
    const result = await syncDay(d, await getDay(d));
    if (result.published) editions++;
    else noEdition++;
    total += result.count;
  }

  // Busca la última edición publicada en una ventana de 14 días, aunque no contenga
  // publicaciones científicas seleccionadas por nuestros filtros.
  let latestPublicationDate = null;
  for (let offset = 0; offset < 14; offset++) {
    const date = shift(today, -offset);
    const result = await getDay(date);
    if (result.published) {
      latestPublicationDate = date;
      break;
    }
  }

  const details = `Rango revisado: ${from} — ${to}. Ediciones procesadas: ${editions}. Días sin edición: ${noEdition}. Publicaciones científicas incluidas: ${total}.`;
  await writeSyncStatus({
    latest_publication_date: latestPublicationDate,
    last_checked_at: new Date().toISOString(),
    last_success_at: new Date().toISOString(),
    status: "success",
    details
  });
  console.log(`Sincronización completada: ${details} Última edición BOE: ${latestPublicationDate || "no localizada en los últimos 14 días"}.`);
}

main().catch(async e => {
  console.error(e);
  try {
    await writeSyncStatus({
      last_checked_at: new Date().toISOString(),
      status: "error",
      details: String(e?.message || e).slice(0, 1000)
    });
  } catch (statusError) {
    console.error("No se pudo actualizar el estado de sincronización:", statusError);
  }
  process.exit(1);
});
