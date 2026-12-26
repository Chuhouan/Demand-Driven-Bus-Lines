const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../../UI/DemandBusLines.mjs"), "utf8");
const script = path.join(__dirname, "check-localization.cjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dbl-lqa-"));
function change(key, language, update) {
    const regex = new RegExp("^    " + key + ": (\\[.*\\])(,?)(\\r?)$", "m");
    const match = regex.exec(source);
    assert.ok(match, key);
    const values = JSON.parse(match[1]);
    values[language] = update(values[language]);
    return source.replace(regex, () => "    " + key + ": " + JSON.stringify(values) + match[2] + match[3]);
}
function fails(code, diagnostic) {
    fs.writeFileSync(path.join(tmp, "DemandBusLines.mjs"), code, "utf8");
    const result = spawnSync(process.execPath, [script, tmp], { encoding:"utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, diagnostic);
}
try {
    fails(source.replace("const copyFallback = {", 'const copyFallback = {\n    draftLabel: ["草稿","草稿","Draft"],'),
        /draftLabel is a development draft/);
    fails(change("manualLine", 4, () => "Управляет игpa"), /mixes Latin and Cyrillic/);
    fails(change("retireLineName", 2, value=>value.replace(" This cannot be undone.", "")), /High-risk text changed/);
    fails(change("fleetCapCount", 3, value=>value.replace("{n}", "12")), /fleetCapCount:de-DE has inconsistent placeholders/);
    fails(change("opsOccupancy", 5, () => "평균 점령 {avg}% · 피크 {peak}%"), /opsOccupancy:ko-KR matches rejected term/);
    fails(change("discardPreview", 4, () => "Удалить проект"), /discardPreview:ru-RU matches rejected term/);
    fails(change("clearCityBusLinesDescription", 2, value=>value.replace(/\bprotected\b/, "unprotected")), /High-risk text changed/);
    fails(change("opsCost", 0, () => ""), /Missing text copy:opsCost:zh-HANS/);
    fails(source.replace("const statusCopy = {", 'const statusCopy = {\n    Bogus: ["a"],'), /Planner status catalog drift/);
    fails(source.replace(/^    opsPaused: .*$/m, line=>line+"\n"+line), /Duplicate copy: opsPaused/);
    const semantic = require("../../Localization/Quality/semantic-regressions.json");
    const { locales } = require("./localization-data.cjs").catalog();
    for (const entry of semantic.cases.filter(item => item.group === "copy" || item.group === "statusCopy")) {
        fails(change(entry.key, locales.indexOf(entry.locale), () => entry.previous), /Known semantic regression:/);
    }
    console.log("PASS LQA negative controls reject missing text, duplicate and unknown keys, placeholder drift, mistranslations and unsigned risk changes");
} finally {
    fs.rmSync(path.join(tmp, "DemandBusLines.mjs"), {force:true});
    fs.rmdirSync(tmp);
}
