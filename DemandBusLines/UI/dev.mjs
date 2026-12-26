import { existsSync, readFileSync, renameSync, rmSync, watch, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const source = dirname(fileURLToPath(import.meta.url));
const gameData = process.env.CSII_USERDATAPATH ||
    join(homedir(), "AppData", "LocalLow", "Colossal Order", "Cities Skylines II");
const destination = resolve(process.env.DBL_UI_DEV_TARGET ||
    join(gameData, ".cache", "Mods", "local", "DemandBusLines"));
const assets = ["DemandBusLines.mjs", "DemandBusLines.css"];
const manifest = join(destination, "mod.json");
if (!existsSync(manifest) || JSON.parse(readFileSync(manifest, "utf8")).id !== "DemandBusLines") {
    throw new Error("Demand Bus Lines installation not found at " + destination);
}

function deploy() {
    let updated = false;
    for (const name of assets) {
        const target = join(destination, name);
        const data = readFileSync(join(source, name));
        if (existsSync(target) && data.equals(readFileSync(target))) continue;
        const staged = target + "." + process.pid + ".tmp";
        try {
            writeFileSync(staged, data);
            renameSync(staged, target);
        } finally {
            rmSync(staged, { force: true });
        }
        process.stdout.write("Updated " + name + "\n");
        updated = true;
    }
    return updated;
}

async function reloadGameUI() {
    const origin = "http://127.0.0.1:9444";
    const response = await fetch(origin + "/json/list", { signal: AbortSignal.timeout(2000) });
    const targets = await response.json();
    const target = targets.find(entry => entry.type === "page" && entry.url === "assetdb://gameui/index.html");
    if (!target || !/^\d+$/.test(target.id)) {
        process.stdout.write("Waiting for Cities: Skylines II UI developer mode.\n");
        return;
    }
    const socket = new WebSocket("ws://127.0.0.1:9444/devtools/page/" + target.id);
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            socket.close();
            reject(new Error("Gameface did not answer the reload request."));
        }, 4000);
        socket.addEventListener("open", () => socket.send(JSON.stringify({
            id: 1,
            method: "Runtime.evaluate",
            params: { expression: "setTimeout(() => location.reload(), 100); true" }
        })), { once: true });
        socket.addEventListener("message", ({ data }) => {
            const result = JSON.parse(data);
            if (result.id !== 1) return;
            clearTimeout(timer);
            socket.close();
            if (result.error || result.result?.exceptionDetails) reject(new Error("Gameface rejected the reload."));
            else resolve();
        });
        socket.addEventListener("error", () => {
            clearTimeout(timer);
            reject(new Error("Could not connect to the Gameface debugger."));
        }, { once: true });
    });
    process.stdout.write("Reloaded Cities: Skylines II UI.\n");
}

async function update() {
    if (!deploy()) return;
    if (process.argv.includes("--deploy-only")) return;
    try {
        await reloadGameUI();
    } catch (error) {
        process.stderr.write("UI copied. Live reload unavailable: " + error.message + "\n");
    }
}

await update();
if (!process.argv.includes("--once")) {
    process.stdout.write("Watching Demand Bus Lines UI in " + source + "\n");
    let pending;
    const watcher = watch(source, (_event, file) => {
        if (file != null && !assets.includes(file)) return;
        clearTimeout(pending);
        pending = setTimeout(async () => {
            try {
                await update();
            } catch (error) {
                process.stderr.write(String(error) + "\n");
            }
        }, 200);
    });
    const gameArgument = process.argv.find(argument => argument.startsWith("--game-pid="));
    if (gameArgument) {
        const pid = Number(gameArgument.slice("--game-pid=".length));
        if (!Number.isInteger(pid) || pid < 1) throw new Error("Invalid game process ID.");
        const gameCheck = setInterval(() => {
            try {
                process.kill(pid, 0);
            } catch {
                clearInterval(gameCheck);
                clearTimeout(pending);
                watcher.close();
            }
        }, 2000);
    }
}
