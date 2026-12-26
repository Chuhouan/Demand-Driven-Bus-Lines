const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../..");
const locales = ["zh-HANS", "zh-HANT", "en-US", "de-DE", "ru-RU", "ko-KR", "ja-JP", "pt-BR"];
const sources = ["Planning", "UI", "Writing"];
const settingsLocales = { De: "de-DE", Ru: "ru-RU", Ko: "ko-KR", Ja: "ja-JP", PtBr: "pt-BR" };
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const quoted = /"(?:[^"\\]|\\.)*"/g;
const strings = source => [...source.matchAll(quoted)].map(hit => JSON.parse(hit[0]));

function unique(rows, label) {
    const map = new Map();
    for (const [key, value] of rows) {
        assert.ok(!map.has(key), "Duplicate " + label + ": " + key);
        map.set(key, value);
    }
    return map;
}

function lineAt(file, source, offset) {
    return file + ":" + source.slice(0, offset).split("\n").length;
}

function catalog(directory = path.join(root, "UI")) {
    const bundle = fs.readFileSync(path.join(directory, "DemandBusLines.mjs"), "utf8");
    const rows = [];
    const ui = {};
    for (const group of ["copy", "statusCopy", "copyFallback"]) {
        const literal = bundle.match(new RegExp("^const " + group + " = (\\{\\r?\\n[\\s\\S]*?^\\});", "m"));
        assert.ok(literal, "Missing " + group);
        const codes = [...literal[1].matchAll(/^\s{4}(\w+):/gm)];
        const keys = unique(codes.map(m => [m[1], m.index]), group);
        const values = vm.runInNewContext("(" + literal[1] + ")");
        assert.deepEqual(Object.keys(values), [...keys.keys()], "Unrecognized entries in " + group);
        ui[group] = values;
        for (const [key, offset] of keys) {
            const position = literal.index + literal[0].indexOf(literal[1]) + offset;
            rows.push({ group, key, values: [...values[key]], source: lineAt("UI/DemandBusLines.mjs", bundle, position) });
        }
    }

    for (const key of Object.keys(ui.copyFallback)) assert.ok(!Object.hasOwn(ui.copy,key), "Fallback duplicates translated copy: "+key);

    for (const hit of bundle.matchAll(/\btext\(["'](\w+)["']\)/g)) {
        assert.ok(Object.hasOwn(ui.copy, hit[1]) || Object.hasOwn(ui.copyFallback, hit[1]), "UI refers to an unknown key: " + hit[1]);
    }

    const enumFile = "Planning/PlannerSystem.cs";
    const states = read(enumFile).match(/\benum\s+PlannerStatus\s*\{([^}]+)\}/)?.[1].match(/\b\w+\b/g);
    assert.ok(states, "Missing planner status enum");
    assert.deepEqual([...Object.keys(ui.statusCopy)].sort(), [...states].sort(), "Planner status catalog drift");

    const nativeFile = "Localization/ModLocaleMessages.cs";
    const native = read(nativeFile);
    const messages = unique([...native.matchAll(/\[("(?:[^"\\]|\\.)*")\]\s*=\s*new\[\]\s*\{\r?\n([\s\S]*?)^\s{12}\},/gm)]
        .map(m => [JSON.parse(m[1]), strings(m[2])]), "native message");
    const callSites = new Map();
    function bind(message, chinese, source) {
        assert.ok(messages.has(message), "Untranslated native text: " + message + " (" + source + ")");
        const owner = callSites.get(message);
        if (owner) assert.equal(owner.chinese, chinese, "Conflicting Chinese sources: " + message);
        else callSites.set(message, { chinese, source });
    }
    for (const folder of sources) {
        for (const name of fs.readdirSync(path.join(root, folder)).filter(name => name.endsWith(".cs"))) {
            const relative = folder + "/" + name;
            const code = read(relative);
            for (const call of code.matchAll(/(?<!void )\bNotify\(([\s\S]*?)\);/g)) {
                const values = strings(call[1]);
                assert.ok(values.length === 2 || values.length === 4, "Unrecognized native call: " + relative);
                const half = values.length / 2;
                for (let i=0; i<half; i++) bind(values[half+i], values[i], lineAt(relative, code, call.index));
            }
            for (const call of code.matchAll(/ModLocaleMessages\.Translate\(locale,\s*("[^"]*"),\s*("[^"]*")\)/g)) {
                bind(JSON.parse(call[2]), JSON.parse(call[1]), lineAt(relative, code, call.index));
            }
        }
    }
    for (const [key, translations] of messages) {
        const owner = callSites.get(key);
        assert.ok(owner, "Unreferenced native message: " + key);
        assert.equal(translations.length, 6, "Missing native translation: " + key);
        const [hant, ...others] = translations;
        rows.push({ group: "messages", key, values: [owner.chinese, hant, key, ...others], source: owner.source });
    }

    function settingsTable(text, label) {
        const pairs = [...text.matchAll(/^\s*\[("(?:[^"\\]|\\.)*")\]\s*=\s*("(?:[^"\\]|\\.)*"),/gm)];
        return unique(pairs.map(hit => [JSON.parse(hit[1]), JSON.parse(hit[2])]), label);
    }
    const traditional = settingsTable(read("Localization/ModLocaleHant.cs"), "traditional setting");
    const foreign = read("Localization/ModLocaleTranslations.cs").split("public static Dictionary")[0];
    const tables = Object.entries(settingsLocales).map(([suffix, locale]) => {
        const block = foreign.split(" Text" + suffix + " = ")[1]?.split("        };")[0];
        assert.ok(block, "Missing settings catalog: " + locale);
        return settingsTable(block, locale + " setting");
    });
    const file = "Localization/ModLocale.cs";
    const settingSource = read(file);
    const start = settingSource.indexOf("private static void Fill(");
    const settings = settingSource.slice(start, settingSource.indexOf("private static void Group("));
    const settingsRows = [];
    const optionNames = [];
    for (const hit of settings.matchAll(/\b(Group|Option|Put)\(([\s\S]*?)\);/g)) {
        const [, kind, args] = hit;
        const values = strings(args);
        const key = kind === "Option" ? args.match(/nameof\(PlannerOptions\.(\w+)\)/)?.[1] :
            kind === "Group" ? "Group." + values.shift() : "Title";
        assert.ok(key, "Unrecognized setting expression " + args);
        assert.equal(values.length, kind === "Option" ? 4 : 2, "Settings: " + key);
        if (kind === "Option") optionNames.push(key);
        for (let i=0; i<values.length; i+=2) {
            settingsRows.push({ key: key + (i===2 ? ".Description" : kind==="Option" ? ".Label" : ""),
                chinese: values[i], english: values[i+1], source: lineAt(file, settingSource, start+hit.index) });
        }
    }
    const named = unique(settingsRows.map(r=>[r.key,r]), "settings ID");
    const keys = settingsRows.map(r=>r.english).sort();
    assert.deepEqual([...traditional.keys()].sort(), settingsRows.map(r=>r.chinese).sort(), "Traditional settings keys");
    for (const table of tables) assert.deepEqual([...table.keys()].sort(), keys, "Foreign settings keys");
    for (const entry of named.values()) {
        const { key, chinese, english, source } = entry;
        rows.push({ group:"settings", key, values:[chinese, traditional.get(chinese), english, ...tables.map(t=>t.get(english))], source });
    }
    const declared = [...read("PlannerOptions.cs").matchAll(/\[((?:[^\]\r\n]|\[[^\]]*\])+SettingsUISection[^\]]*|SettingsUISection[^\]]*)\]\s*(?:\[[^\]]+\]\s*)*\s*public\s+\w+\s+(\w+)\s*\{/g)];
    for (const declaration of declared) {
        if (/SettingsUIHidden/.test(declaration[0])) continue;
        assert.ok(optionNames.includes(declaration[2]), "Visible native setting missing: " + declaration[2]);
    }

    const required = [...settingSource.matchAll(/\bAdd\(manager,\s*"([^"]+)"/g)].map(m=>m[1]);
    const rest = settingSource.match(/foreach\s*\(string locale in new\[\]\s*\{([^}]+)\}/);
    assert.ok(rest);
    assert.deepEqual([...required,...strings(rest[1])].sort(), [...locales].sort(), "Registered settings locales");
    assert.deepEqual([...foreign.matchAll(/^\s*private static readonly Dictionary<string, string> Text(\w+)\s*=/gm)]
        .map(hit=>hit[1]).sort(), Object.keys(settingsLocales).sort(), "Unrecognized foreign settings catalog");

    return { locales, rows };
}

module.exports = { root, catalog };
