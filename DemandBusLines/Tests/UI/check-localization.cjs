const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { root, catalog } = require("./localization-data.cjs");

const options = process.argv.slice(2);
const directory = options.find(arg => !arg.startsWith("--"));
const qualityRoot = path.join(root, "Localization", "Quality");
const read = name => JSON.parse(fs.readFileSync(path.join(qualityRoot,name),"utf8"));
const { locales, rows } = catalog(directory);
const glossary = read("glossary.json");
const policy = read("policy.json");
const risk = read("risk-review.json");
const semantic = read("semantic-regressions.json");
const errors = [];
const fingerprints = new Map();
const norm = value => value.normalize("NFC");
const placeholders = /\{\{|\}\}|\{(?:[A-Za-z]\w*|\d+)(?:,-?\d+)?(?::[^{}]+)?\}/g;
const tokens = value => (value.match(placeholders)||[]).sort().join("|");
const approved = new Set(policy.sameAsEnglish.map(e => [e.locale,e.group,e.key].join(":")));
const foundIdentical = new Set();

function expect(test, message) {
    if (!test) errors.push(message);
}

function completeLanguages(object, label) {
    expect(Object.keys(object).sort().join("|") === [...locales].sort().join("|"), label+" must use the eight supported locale codes");
}

expect(new Set(glossary.locales).size === 8 &&
    [...glossary.locales].sort().join("|") === [...locales].sort().join("|"), "Glossary locale set");
expect(new Set(glossary.terms.map(term=>term.id)).size === glossary.terms.length, "Duplicate glossary concepts");
for (const term of glossary.terms) {
    completeLanguages(term.labels,"Glossary "+term.id);
    expect(term.definition.trim() && Object.values(term.labels).every(v=>v.trim()),"Empty glossary term "+term.id);
}

for (const group of [policy.banned, policy.unexplainedLatin]) {
    for (const code of Object.keys(group)) expect(locales.includes(code), "Unsupported policy locale "+code);
}
for (const row of rows) {
    const { group,key,values } = row;
    const identity = group+":"+key;
    expect(!fingerprints.has(identity),"Duplicate catalog ID "+identity);
    fingerprints.set(identity,crypto.createHash("sha256").update(JSON.stringify(values.map(v=>typeof v==="string"?norm(v):v))).digest("hex"));
    expect(group !== "copyFallback", identity+" is a development draft, translate it before release");
    expect(values.length===locales.length,identity+" locale count");
    for (const [index,code] of locales.entries()) {
        const label=identity+":"+code;
        const value=values[index];
        if (typeof value!=="string" || !value.trim()) { errors.push("Missing text "+label); continue; }
        expect(value.trim()===value,label+" has leading/trailing whitespace");
        expect(tokens(value)===tokens(values[2]),label+" has inconsistent placeholders");
        expect(!/[{}]/u.test(value.replace(placeholders,"")),label+" has malformed placeholders");
        expect(!/[�▁]|[\u200B\u2060\uFEFF]|873\d{3,}|\+86-21-|https?:\/\//u.test(value),label+" contains a translation artifact");
        for (const pattern of policy.banned[code] ?? []) {
            if (new RegExp(pattern,"iu").test(value)) errors.push(label+" matches rejected term: "+pattern);
        }
        const bare = value.replace(placeholders,"");
        expect(!/(?:\p{Script=Cyrillic}\p{Script=Latin}|\p{Script=Latin}\p{Script=Cyrillic})/u.test(bare),
            label+" mixes Latin and Cyrillic within a word");
        for (const pattern of policy.unexplainedLatin[code] ?? []) {
            if (new RegExp(pattern,"iu").test(bare)) errors.push(label+" contains unlocalized copy: "+pattern);
        }
        if(code!=="en-US" && value===values[2] && /[A-Za-z]{3}/u.test(bare)) {
            const exception=[code,group,key].join(":");
            foundIdentical.add(exception);
            expect(approved.has(exception),label+" exactly duplicates English without an explanation");
        }
    }
}
for (const e of policy.sameAsEnglish) {
    expect(locales.includes(e.locale)&&e.locale!=="en-US"&&Boolean(e.reason.trim()),"Invalid English reuse exception");
    expect(foundIdentical.has([e.locale,e.group,e.key].join(":")),"Stale English reuse exception: "+e.key);
}
// Lock a small, explicitly reviewed set of previously incorrect translations.
// These checks prevent known regressions; they are NOT a general semantic validator.
const semanticIds = new Set();
const catalogById = new Map(rows.map(row => [row.group+":"+row.key, row]));
for (const entry of semantic.cases) {
    const identity = entry.group+":"+entry.key;
    const label = identity+":"+entry.locale;
    const row = catalogById.get(identity);
    const localeIndex = locales.indexOf(entry.locale);
    expect(!semanticIds.has(label), "Duplicate semantic regression case: "+label);
    semanticIds.add(label);
    expect(row && localeIndex>=0 && entry.expected!==entry.previous && Boolean(entry.reason), "Invalid semantic regression case: "+label);
    if (row && localeIndex>=0) expect(row.values[localeIndex]===entry.expected, "Known semantic regression: "+label);
}
expect(semanticIds.size>0, "Missing semantic regression cases");
const riskIds = new Set();
for (const [area, keys] of Object.entries(risk.areas)) {
    expect(keys.length>0,"No review entries for "+area);
    for (const item of keys) {
        const identity = item.group+":"+item.key;
        riskIds.add(identity);
        expect(Boolean(item.reason && item.source),"Risk evidence missing: "+identity);
        expect(fingerprints.has(identity),"Missing high-risk text: "+identity);
        if (!options.includes("--fingerprints")) {
            expect(fingerprints.get(identity)===item.sha256, "High-risk text changed and needs eight-language review: "+identity);
        }
    }
}
expect(riskIds.size>0,"High-risk register is empty");
if (options.includes("--fingerprints")) {
    console.log(JSON.stringify(Object.fromEntries(fingerprints)));
    process.exit(0);
}
for (const key of policy.requiredRisk) expect(riskIds.has(key),"High-risk text has no review: "+key);
if (errors.length) throw new Error(errors.join("\n"));
if (options.includes("--catalog-json")) {
    console.log(JSON.stringify({locales,rows}));
} else {
    const counts = Object.fromEntries(["copy","statusCopy","settings","messages"]
        .map(group=>[group,rows.filter(row=>row.group===group).length]));
    console.log("PASS LQA: "+rows.length+" keys, "+rows.reduce((total,row)=>total+row.values.length,0)+" non-empty translations, "+riskIds.size+" high-risk records");
    console.log("PASS key coverage, locale IDs, uniqueness, placeholders, rejected terms, documented English matches and "+semanticIds.size+" known semantic regression cases");
    console.log(counts);
}
