const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright-core");

const source = process.argv[2] || path.join(__dirname, "../../UI");
const bundle=fs.readFileSync(path.join(source,"DemandBusLines.mjs"),"utf8");
const displayNumber=require("node:vm").runInNewContext(
    "Number.prototype.toLocaleString=function(){return String(this)};"+
    bundle.slice(bundle.indexOf("function displayNumber("),bundle.indexOf("function formatNumber("))+";displayNumber");
assert.equal(displayNumber(100*4806/5679,0,1),"84.6");
assert.equal(displayNumber(100*4799/5679,0,1),"84.5");
assert.equal(displayNumber(6591.327/1000,0,1),"6.6");
assert.equal(displayNumber(2.6488737799999997,2,1),"2.6");
assert.equal(displayNumber(12345.6789,3),"12.345,68");
assert.equal(displayNumber(50,0,1),"50.0");
assert.equal(displayNumber(-.001,0),"0");
assert.equal(displayNumber(NaN,0),"—");
console.log("PASS coverage and distance without locale formatting");
const points = Array.from({length:48}, (_,i) => [120*(i%8),100*Math.floor(i/8)]);
const replay = {
    roads:points.slice(1).map((b,i) => ({a:points[i],b})),
    lines:points.map(([x,y],id) => ({
        id, trunk:id%2===0, loop:10, stops:[[x,y],[x+50,y+90],[x-20,y+160],[x-10,y+80]],
        points:[[x,y],[x+50,y+90],[x-20,y+160],[x,y]]
    })),
    scenarios:[10,20,45].map(count => ({
        count, selected:Array.from({length:count}, (_,i)=>i),
        gaps:points.map(point=>({point,trips:17})),recorded:72949,
        covered:count===10?38684:count===20?50106:59441,weighted:70,routablePairs:70000,coveredPairs:40000
    }))
};
const previewMap = { roads: replay.roads.map(road => [...road.a, ...road.b]),
    estimatedOrigins:[[20,10,2.5]],destinations:[[48,9,17]],
    existingRoutes:[{points:[0,0,50,100,20,60,0,0],removable:true},{points:[[15,20],[70,15],[15,20]]}],
    routes: replay.lines.map(route => ({
        id: route.id, points: route.points.flat(), Connector: route.trunk, Feeder: route.feeder, Express: route.express,
        cycleMeters: route.id===0?2648.8737799999997:6590+route.id,
        proposedName:route.id===0?"Copperfield Lane ↔ Mistwood Street":null,
        roadTitle:route.id===0?"Copperfield Lane ↔ Mistwood Street":null, streets: ["测试大道", "滨河路"],
        stops: route.stops.map((point, index) => ({x:point[0],z:point[1],name:index === 0 ? "测试大道" : ""}))
    })) };
const previewScenarios = replay.scenarios.map((item, i) => ({
    token: i + 1, limit: item.count, selected:item.selected, demand:item.gaps.map(gap => [...gap.point, 0, gap.trips]),
    recorded:item.recorded, covered:item.covered, unmapped:1791, weighted:item.weighted,
    assessed:71158, unserved:71158-item.covered, noAccess:1200, sameNode:500, separate:90, noDrive:1, excluded:0,
    pairs:item.routablePairs, coveredPairs:item.coveredPairs, audited:false
}));
const html = `<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8">
<style>

html{font-size:1px;--fontScale:1;--fontFamily:"Noto Sans SC","Microsoft YaHei",sans-serif}body{margin:0;background:#365a52;font-family:var(--fontFamily)}
button,input,textarea{font-family:var(--fontFamily)}
#hud{position:absolute;display:flex;top:10px;left:10px}.native-placeholder{width:184px;height:36px;margin-right:6px;background:#243e46;border-radius:5px}
.roads{position:absolute;inset:18% 0 0;background:repeating-linear-gradient(32deg,#8ea396 0,#8ea396 3px,transparent 4px,transparent 77px),repeating-linear-gradient(124deg,#829689 0,#829689 3px,transparent 4px,transparent 95px)}
</style><link rel="stylesheet" href="/panel.css"></head>
<body><div class="roads"></div><div id="hud"><div class="native-placeholder"></div><div id="mount"></div></div>
<script src="/react.js"></script><script src="/react-dom.js"></script><script type="module">
    const listeners = new Map();
    const bindingValues = { available: false, locale: "zh-HANS", state: "{}",
        automation:JSON.stringify({operations:{price:8,min:1,max:50,protection:12,hours:24,threshold:10,review:3,balance:true,priority:1,withdraw:false,sampled:true,needed:361,supply:390,reserved:62,requested:328,confirmed:0,confirming:0,failed:0},evolution:{kind:0},paused:false,lastScan:2,nextScan:4,nextPlan:60,recent:[{key:"suggestReady",ago:2}],fleetMode:2,autoSuggest:false,autoExpand:false,autoRepair:false,deepDiagnostics:false}),
        operations:JSON.stringify([{key:19,version:8, number:6,owned:true,ops:{mode:-1,level:3,ready:true,low:false,valid:true,mean:50,peak:73,desired:7},day:4,night:2,maxPlan:511,
            service:{count:5,fare:8,charged:8,fareMin:1,fareMax:50,canPrice:true,canCount:true,hasFleetPolicy:false,min:2,max:32}, stops:10, access:9, vehicles:2, target:4, aboard:28, waiting:44,
            locked:false,edited:false,fleetMode:-1,effectiveMode:2,dynamicTarget:5,avgWait:3.8,samples:2,peakWaiting:46,peakAboard:30,
            history:[{waiting:46,aboard:85},{waiting:44,aboard:72}],
            boarding:1, status:"missingAccess", failed:0},
            {key:22,version:3,number:94,owned:false,ops:{independent:true},vehicles:4,waiting:1,aboard:2,stops:6,access:6,status:"inService",
             service:{count:4,fare:6,charged:6,fareMin:1,fareMax:50,canPrice:true,canCount:true,hasFleetPolicy:true,min:1,max:16}}]),
        selection:"{}",
        settings: JSON.stringify([
            { key:"RequestedLines", section:"线网结构", label:"生成线路数", description:"0 按需求自动决定。", value:0, min:0, max:64, step:1 },
            { key:"StopReachMeters", section:"站点布设", label:"到站步行距离（米）", value:0, min:0, max:12000, step:1, effectiveMeters:437 },
            { key:"TransferWalkMeters", section:"站点布设", label:"换乘步行距离（米）", value:1, min:0, max:6000, step:1 },
            { key:"StopSpacingMeters", section:"站点布设", label:"基准站距（米）", value:240, min:0, max:12000, step:1 },
            { key:"TransferSnapMeters", section:"站点布设", label:"换乘站台共用距离（米）", value:-1, min:-1, max:1500, step:1 },
            {key:"SpacingSpread",label:"站距拉伸幅度",value:1.5,min:0,max:4,step:0.25},
            {key:"TransferSnapMeters",label:"换乘站台共用距离（米）",value:-1,min:-1,max:1500,step:1,effectiveMeters:36},
            {key:"ObservedShare",value:80,min:0,max:100,step:5,label:"实测需求比重（%）"},
            { key:"ObservedWorkWeight", section:"出行需求", label:"实测上班出行权重", value:1, min:0, max:4, step:0.25 },
            { key:"ObservedShoppingWeight", section:"出行需求", label:"实测购物出行权重", description:"调高会优先服务购物出行。", value:1, min:0, max:4, step:0.25 },
            { key:"UseRoadNames", section:"线网结构", label:"新线路命名", value:true },
            { key:"ShowTransferForecast", section:"线网结构", label:"显示转乘预测", description:"预测结果不计入直达覆盖或配车。", value:false },
            ...Array.from({length:10}, (_, i) => ({ key:"StopSetting"+i, section:"站点布设", label:"站点参数 "+(i+1),
                description:"沿实际可步行道路计算，不同街区和主干道周边的公交站点可以使用不同的候选范围。",
                value:1, min:0, max:8, step:0.25 }))
        ]),
        settingFeedback: "{}", previewMap: "{}", previewScenario: "{}", stopModels: JSON.stringify([{id:"80:1",name:"StopSign",thumbnail:"Media/mock-stop.svg"},{id:"81:1",name:"Shelter"}]), vehicleModels:JSON.stringify([{id:"122:1",name:"City Bus",icon:"Media/mock-bus.svg"},{id:"123:1",name:"Electric Bus"}]),
        liveTravel: "{}",
        passengerSeries: JSON.stringify({samples:960,native:[260,375,420],three:[1600,2600],six:[12000]}),
        hubChoices: JSON.stringify([{id:"20:1:rail",kind:"rail",name:"中央站",x:14,z:25},
            {id:"21:1:port",kind:"port",name:"客运码头",x:44,z:55}])
    };
    const defaultSettings = bindingValues.settings;
    const previewMap = ${JSON.stringify(previewMap)};
    const comparison = ${JSON.stringify(previewScenarios)};
    let settingsRevision = 0;
    const calls = [];
    let state = { status:"ExistingNetwork", progress:1, lines:7, cityBusLines:12, allTransportLines:99, depots:25, busy:false, canExpand:true };
    const publish = (name, value) => {
        bindingValues[name] = value;
        for (const listener of listeners.get(name) ?? []) listener();
    };
    const show = newState => { state = newState; publish("state", JSON.stringify(state)); };
    window["cs2/api"] = {
        bindValue: (group, name, fallback) => ({name, fallback}),
        useValue: b => React.useSyncExternalStore(
            notify => {
                if (!listeners.has(b.name)) listeners.set(b.name, new Set());
                listeners.get(b.name).add(notify);
                return () => listeners.get(b.name).delete(notify);
            },
            () => bindingValues[b.name] ?? b.fallback
        ),
        trigger: (group, command, ...args) => {
            if (group !== "demandBusLines") throw Error("Wrong binding group");
            calls.push([command, ...args]);
            if (command === "watch" && args[0]) show(state);
            if (command === "planCityRebuild" || command === "previewCount") {
                const count = command==="planCityRebuild"?JSON.parse(args[0]).limit:args[0];
                show({ ...state, status:"PreparingPreview", progress:0.8, busy:true });
                queueMicrotask(() => {
                    const caseData = count === 0 ? { ...comparison.at(-1), limit: 0 } : comparison.find(item => item.limit === count) ?? { ...comparison[0], limit: count, token: 90 };
                    if (window.rebuildFixture) {
                        const roadNaming=JSON.parse(bindingValues.settings).find(x=>x.key==="UseRoadNames").value;
                        publish("previewMap", JSON.stringify({...previewMap,routes:previewMap.routes.map(row=>
                            ({...row,proposedName:roadNaming?row.proposedName:null}))}));
                        publish("previewScenario", JSON.stringify({...caseData,selected:window.rebuildPicks,covered:window.rebuildPicks.length*3,roadNaming,
                            token:(window.rebuildToken=(window.rebuildToken??2000)+1)}));
                        show({...state,cityRebuildPreview:true,extensionDraft:false,rebuildReview:null,
                            status:"PreviewReady",progress:1,busy:false});
                    } else {
                        publish("previewMap", JSON.stringify(previewMap));
                        publish("previewScenario", JSON.stringify(caseData));
                        show({ ...state, status:"PreviewReady", progress:1, busy:false });
                    }
                });
            }
            if (command === "reviewCityRebuild") {
                const request=JSON.parse(args[0]);
                show({...state,rebuildReview:{token:41,preview:request.token,selected:request.routes,routes:8,stops:26,roadNaming:request.roadNaming??false}});
            }
            if (command === "previewHubs") {
                const request = JSON.parse(args[0]);
                publish("previewMap", JSON.stringify({ ...previewMap,
                    routes: [...previewMap.routes, { ...previewMap.routes[0], id:909, hub:true,
                        hubName:"中央站", hubObservations:37 }],
                    hubResults:[{id:"21:1:port",name:"客运码头",status:"noObservedHubTrips"}] }));
                publish("previewScenario", JSON.stringify({ ...comparison[0], token:109, limit:request.limit, hubs:request.hubs, hubOnly:true, selected:[] }));
                show({ ...state, status:"PreviewReady", progress:1, busy:false });
            }
            if (command === "measureSelection" && !window.holdMeasurement) {
                const selection = JSON.parse(args[0]);
                const current = JSON.parse(bindingValues.previewScenario);
                const amount = selection.routes.length;
                const record = JSON.stringify(current.selected) === JSON.stringify(selection.routes) ? current.covered : amount * 3;
                publish("selection", JSON.stringify({...current,token:selection.token,selected:selection.routes,covered:record,
                    replace:selection.replace,baselineLines:7,baselineSkipped:1,retainedLines:selection.replace?0:7,
                    baselineCovered:250,combinedCovered:selection.replace?record:record+220,gained:record,lost:selection.replace?250:30,
                    predictedTransfers:JSON.parse(bindingValues.settings).find(x=>x.key==="ShowTransferForecast").value?40:null,duplicated:selection.replace?0:1,contributions:selection.routes.map(id=>({id,unique:15,weighted:0.25,duplicate:id===0&&!selection.replace})),
                    availableSlots:amount===47?25:999,day:amount*2,night:amount,demand:amount ? current.demand : []}));
            }
            if (command==="editRoute") {
                const edit=JSON.parse(args[0]);
                const current=JSON.parse(bindingValues.previewScenario);
                const map=JSON.parse(bindingValues.previewMap);
                const route=map.routes.find(item=>item.id===edit.id);
                route.stops=edit.indices.length?edit.indices.map(index=>route.stops[index]):previewMap.routes[edit.id].stops;
                route.edited=!!edit.indices.length;
                publish("previewMap",JSON.stringify(map));
                publish("previewScenario",JSON.stringify({...current,token:current.token+101}));
            }
            if(command==="setAutomation"){
                const {key,value}=JSON.parse(args[0]);
                publish("automation",JSON.stringify({...JSON.parse(bindingValues.automation),[key]:key==="fleetMode"?value:!!value}));
            }
            if(command==="selectBusLine"){
                const {key,version,epoch,value}=JSON.parse(args[0]);
                publish("lineSelection",JSON.stringify({key,version,epoch,request:value,success:!window.rejectLine}));
            }
            if(command==="cityOperations" && JSON.parse(args[0]).action==="reviewCriteria"){
                const {hours,protection,threshold,peakLimit,queueLimit}=JSON.parse(args[0]);
                const config=JSON.parse(bindingValues.automation);
                publish("automation",JSON.stringify({...config,operations:{
                    ...config.operations,hours,protection,threshold,peakLimit,queueLimit,message:"opSaved"
                }}));
            }
            if(command==="manageRoute"){
                const {action,value}=JSON.parse(args[0]);
                const rows=JSON.parse(bindingValues.operations);
                if(action==="locked") rows[0].locked=!!value;
                if(action==="fleetMode") rows[0].fleetMode=value;
                publish("operations",JSON.stringify(rows));
            }
            if(command==="discardPreview"){
                if(state.manualDraft && args[0]===JSON.parse(bindingValues.previewScenario).token){
                    publish("previewMap","{}");
                    publish("previewScenario","{}");
                    publish("selection","{}");
                    show({...state,status:"Idle",manualDraft:false});
                }
            }
            if(command==="resolveSwap"){
                show({...state,pendingSwap:false});
            }
            if (command === "moreRoutes") {
                const current = JSON.parse(bindingValues.previewScenario);
                publish("previewMap",JSON.stringify({...previewMap,routes:[...previewMap.routes,{...previewMap.routes[0],id:899}]}));
                publish("previewScenario",JSON.stringify({...current,token:current.token+2000}));
                show({...state,canExpand:false});
            }
            if (command === "cancelPlan") show({...state,status:"Cancelled",busy:false,canCancel:false});
            if (command === "applyPreview") {
                const current = JSON.parse(bindingValues.previewScenario);
                const selection = JSON.parse(args[0]);
                if (current.token === selection.token && state.status === "PreviewReady") {
                    publish("previewScenario", JSON.stringify({ ...current, token:current.token + 1000, selected:selection.routes,
                        audited:!selection.direct, direct:selection.direct }));
                    show({ ...state, status:selection.direct ? "DirectApplied" : "Complete", busy:false,
                        lines:selection.routes.length + (selection.replace ? 0 : state.lines), requestedLines:current.limit,
                        coverageVerified:!selection.direct, coverageTotal:current.pairs,
                        observedDemand:current.recorded, coverageObservedServed:current.covered });
                }
            }
            if (command === "reviewCleanup") {
                const kind=args[0];
                const count=kind==="cityBus"?state.cityBusLines:(kind==="stops"?state.roadsideStops:state.removableLines??state.lines);
                show({...state,cleanup:{kind,count,buses:7,managed:3,token:(state.cleanup?.token??100)+1}});
            }
            if (command === "clearLines" || command === "clearCityBusLines") show({ ...state, status:"Idle", lines:0 });
            if (command === "clearRoadsideStops") show({ ...state, status:"StopsRemoved", removedStops:71, coverageTotal:0 });
            if (command === "setOptions") {
                const changes = JSON.parse(args[0]);
                const options = JSON.parse(bindingValues.settings);
                for(const edit of changes){
                    const option = options.find(item => item.key === edit.key);
                    option.value = typeof option.value === "boolean" ? Boolean(edit.value) : edit.value;
                }
                publish("settings", JSON.stringify(options));
                publish("settingFeedback", JSON.stringify({ key:null, applied:true, revision:++settingsRevision }));
            }
            if (command === "resetPlanningOptions") {
                publish("settings", defaultSettings);
                publish("settingFeedback", JSON.stringify({ key:null, applied:true, revision:++settingsRevision }));
            }
        }
    };
    window["cs2/l10n"] = { useLocalization: () => ({ translate: (id, fallback) => fallback ?? id }) };
    window.fixture = { calls, publish, show, automation:()=>JSON.parse(bindingValues.automation), rows:()=>JSON.parse(bindingValues.operations), get state() { return state; } };
    const module = await import("/panel.mjs");
    module.default({ append: (target, Panel) => {
        if (target !== "GameTopLeft") throw Error("Wrong HUD hook");
        ReactDOM.createRoot(document.getElementById("mount")).render(React.createElement(Panel));
    }});
</script></body></html>`;

const files = {
    "/panel.css": [path.join(source, "DemandBusLines.css"), "text/css"],
    "/panel.mjs": [path.join(source, "DemandBusLines.mjs"), "text/javascript"],
    "/react.js": [path.join(path.dirname(require.resolve("react")), "umd/react.production.min.js"), "text/javascript"],
    "/react-dom.js": [path.join(path.dirname(require.resolve("react-dom")), "umd/react-dom.production.min.js"), "text/javascript"],
};
const server = http.createServer((request, response) => {
    const entry = files[request.url];
    if (entry) {
        response.writeHead(200, { "Content-Type": entry[1] });
        fs.createReadStream(entry[0]).pipe(response);
    } else if (request.url === "/") {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(html);
    } else {
        response.writeHead(404);
        response.end();
    }
});

async function main() {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const browser = await chromium.launch({
        headless: true,
        executablePath: process.env.DBL_BROWSER || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
    });
    try {
        const page = await browser.newPage({ viewport: { width: 1024, height: 600 } });
        page.setDefaultTimeout(5000);
        const pageErrors = [];
        page.on("pageerror", error => {pageErrors.push(error.message); console.error(error.message);});
        if(!process.env.DBL_SCREENSHOTS_PATH) await page.route("**/Media/**",route=>route.request().url().endsWith("/missing.svg")?route.abort():route.fulfill({contentType:"image/svg+xml",
            body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect x="8" y="14" width="48" height="32" fill="teal"/></svg>'}));
        await page.goto("http://127.0.0.1:" + server.address().port);
        await page.waitForFunction(() => window.fixture != null);
        if(process.env.DBL_SCREENSHOTS_PATH){
            const {captureReleaseScreenshots}=require("./screenshots.cjs");
            await captureReleaseScreenshots(page,process.env.DBL_SCREENSHOTS_PATH,process.env.DBL_SCREENSHOTS_REPLAY);
        assert.deepEqual(pageErrors, []);
            return;
        }
        const launcher = page.getByRole("button", { name: "公交线网", exact: true });
        assert.equal(await launcher.count(), 0);
        await page.evaluate(() => fixture.publish("available", true));
        await launcher.click();
        await page.getByText("已载入存档中的线网", { exact: true }).waitFor();
        await page.evaluate(() => document.fonts.ready);
        const dialog = page.getByRole("dialog", { name:"Demand-Driven Bus Lines" });
        await dialog.waitFor();
        assert.equal(await dialog.evaluate(el => el.parentElement.parentElement === document.body), true);
        assert.equal(await dialog.getByRole("button", { name:/^直接生成所选 [0-9]+ 条线路$/ }).count(), 0);
        const bounds = await dialog.boundingBox();
        assert.ok(bounds.width < 950 && bounds.width > 800 && bounds.height < 520);
        await dialog.getByText("已生成 7 条", { exact:true }).waitFor();
        const nav=name=>dialog.getByRole("button",{name,exact:true});
        const planOptions=async()=>{if(await nav("条数与详情").count())await nav("条数与详情").click();};
        const planList=async()=>{if(await nav("返回名单").count())await nav("返回名单").click();};
        await page.keyboard.press("Shift+Tab");
        assert.ok(await dialog.evaluate(d=>d.contains(document.activeElement)));
        assert.equal(await nav("使用帮助").count(),0);
        assert.equal(await dialog.locator(".dbl-tools .dbl-tool").count(),5);
        assert.equal(await nav("更多工具").count(),0);
        if(process.env.DBL_REVIEW) await page.screenshot({path:path.join(process.env.DBL_REVIEW,"01112-plan.png")});
        assert.equal(await dialog.locator(".dbl-help").count(),0);
        await dialog.getByRole("button",{name:"线路管理"}).click();
        await dialog.locator(".dbl-line-nav").getByText(/检查乘客能否上车/).waitFor();
        if(process.env.DBL_REVIEW) await page.screenshot({path:path.join(process.env.DBL_REVIEW,"01112-lines.png")});
        await dialog.getByText("9/10 站连接步行通道 · 1 辆正在上客").waitFor();
        await dialog.getByText("计划 4 辆 · 当前目标 5 辆").waitFor();
        const regularRows=await page.evaluate(()=>fixture.rows());
        await page.evaluate(rows=>fixture.publish("operations",JSON.stringify(rows.map(r=>({...r,status:"capacityHold",dynamicTarget:0,vehicles:0})))),regularRows);
        await dialog.getByText("线路已保留。车场有空余运力后自动恢复发车。",{exact:true}).waitFor();
        await page.evaluate(rows=>fixture.publish("operations",JSON.stringify(rows)),regularRows);
        await dialog.getByRole("button",{name:"线路管理"}).click();
        await page.evaluate(()=>fixture.show({...fixture.state,status:"Selecting",busy:true,canCancel:true}));
        await dialog.getByRole("button",{name:"取消本次规划"}).click();
        await dialog.getByText("本次规划已取消，原有线路保留").waitFor();
        await dialog.getByRole("button", { name:"重新规划并取代原有全部公交线路", exact:true }).click();
        await dialog.getByText("预览已完成，勾选要生成的线路", {exact:true}).waitFor();
        assert.equal(await dialog.locator(".dbl-route-item").count(), 45);
        await planOptions();
        await dialog.getByRole("button", { name:"最多 20 条", exact:true }).click();
        await planOptions();
        await dialog.getByText("50,106 / 72,949 趟实测出行预计可直达").waitFor();
        assert.equal(await dialog.locator(".dbl-summary .dbl-stats").count(),0);
        assert.equal(await dialog.locator(".dbl-summary .dbl-fleet-summary").count(),0);
        assert.equal((await page.evaluate(() => fixture.calls)).filter(call => call[0] === "applyPreview").length, 0);
        await page.waitForFunction(() => document.querySelector("canvas").width > 400);
        const canvas = dialog.getByRole("img",{name:"公交路网和出行起点地图"});
        const details = dialog.getByRole("button",{name:"覆盖明细"});
        await details.click();
        await dialog.getByText(/未接入道路 1200/).waitFor();
        await details.click();
        await planList();
        const namedRoute=dialog.locator('.dbl-route-row').filter({hasText:"Copperfield Lane ↔ Mistwood Street"});
        await namedRoute.locator(".dbl-route-item").click();
        await namedRoute.getByText(/往返约 2\.6 公里/).waitFor();
        assert.equal(await namedRoute.getByText(/2\.648873/).count(),0);
        await nav("返回全部线路").click();
        const pinned = dialog.locator(".dbl-commit .dbl-action--primary");
        const pinnedBefore = await pinned.boundingBox();
        await nav("图层").click();
        assert.equal(await nav("跟随游戏朝向").getAttribute("aria-pressed"),"false");
        assert.equal(await nav("未覆盖出行起点").getAttribute("aria-pressed"),"true");
        await nav("跟随游戏朝向").click();
        await nav("未覆盖出行起点").click();
        assert.equal(await nav("未覆盖出行起点").getAttribute("aria-pressed"),"false");
        await nav("未覆盖出行起点").click();
        await nav("图层").click();
        const rotations = await page.evaluate(async () => {
            const ctx=document.querySelector("canvas").getContext("2d");
            const samples=[];
            const original = {};
            let points = {};
            for (const name of ["moveTo","lineTo","arc","clearRect"]) {
                original[name] = ctx[name];
                ctx[name] = function(...args) {
                    if(name==="clearRect")points={};
                    else {
                        const kind=name==="arc"&&ctx.fillStyle==="#ffa459"?"demandArc":name;
                        (points[kind]??=[]).push(args.slice(0,2));
                    }
                    return original[name].apply(this,args);
                };
            }
            for (const [cameraRightX,cameraRightZ] of [[0,-1],[-1,0],[0,1],[1,0]]) {
                fixture.show({...fixture.state,cameraRightX,cameraRightZ});
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
                samples.push(points);
            }
            for(const name in original)ctx[name]=original[name];
            return samples;
        });
        for(const [index,points] of rotations.entries()){
            const origin=points.moveTo[0],east=points.lineTo[0],north=points.lineTo[7];
            const dir = p=>p.map((v,j)=>Math.sign(Math.round(v-origin[j])));
            assert.deepEqual(dir(east), [[0,-1],[-1,0],[0,1],[1,0]][index]);
            assert.deepEqual(dir(north), [[-1,0],[0,1],[1,0],[0,-1]][index]);
            assert.deepEqual(points.demandArc[0],origin);
            assert.deepEqual(points.arc[0],origin);
            assert.deepEqual(points.moveTo[47],origin);
        }
        console.log("PASS road projection, four camera headings, shared demand/vehicle stop/line coordinates and loss counters");
        const beforeComparison=await page.evaluate(()=>fixture.calls.filter(call=>call[0]==="applyPreview").length);
        await nav("逐条比较").click();
        assert.equal(await dialog.locator(".dbl-compare .dbl-route-item").count(),48);
        await dialog.getByRole("button",{name:/^未选 /}).click();
        assert.equal(await dialog.locator(".dbl-compare .dbl-route-item").count(),28);
        await nav("返回方案总览").click();
        assert.equal(await page.evaluate(()=>fixture.calls.filter(call=>call[0]==="applyPreview").length),beforeComparison);
        const previousCalls=await page.evaluate(()=>fixture.calls.length);
        assert.equal(await nav("查找缺口").count(),0);
        await nav("重置视角").click();
        await nav("图层").click();
        await nav("线路编号").click();
        assert.equal(await nav("线路编号").getAttribute("aria-pressed"),"false");
        await nav("线路编号").click();
        assert.equal(await page.evaluate(()=>fixture.calls.length),previousCalls);
        console.log("PASS no Help tab, gap navigation and layer toggle without applying a plan");
        const allRoads=dialog.getByRole("button",{name:"全路网",exact:true});
        await allRoads.click();
        assert.equal(await allRoads.getAttribute("aria-pressed"),"true");
        await dialog.getByRole("button",{name:"重置视角",exact:true}).click();
        await nav("图层").click();
        assert.equal(await allRoads.getAttribute("aria-pressed"),"false");
        await page.waitForTimeout(120);
        const firstImage = await canvas.evaluate(el => el.toDataURL());
        await dialog.getByRole("button", { name:"未覆盖出行起点", exact:true }).click();
        await page.waitForFunction(image => document.querySelector("canvas").toDataURL() !== image, firstImage);
        await nav("放大地图").click();
        await canvas.press("ArrowLeft");
        await canvas.press("ArrowUp");
        const roadProjection=()=>canvas.evaluate(async el=>{
            const ctx=el.getContext("2d");
            const move=ctx.moveTo,line=ctx.lineTo;
            let a,b;
            ctx.moveTo=function(x,y){a??=[x,y];return move.call(this,x,y);};
            ctx.lineTo=function(x,y){b??=[x,y];return line.call(this,x,y);};
            try{
                window.dispatchEvent(new Event("resize"));
                await new Promise(resolve=>setTimeout(resolve,120));
                const {x,y,width,height}=el.getBoundingClientRect();
                return {a,b,x,y,width,height};
            }finally{
                ctx.moveTo=move;ctx.lineTo=line;
            }
        });
        const originalViewport=await roadProjection();
        await dialog.locator(".dbl-route-item").first().click();
        assert.deepEqual(await roadProjection(),originalViewport,"selecting from the list keeps the projection and canvas");
        await nav("返回全部线路").click();
        assert.deepEqual(await roadProjection(),originalViewport,"clearing a selection keeps the projection and canvas");
        await dialog.locator(".dbl-route-item").first().click();
        await nav("途经道路").click();
        await dialog.getByText("测试大道 · 滨河路").waitFor();
        await dialog.getByRole("button", { name:"1. 测试大道", exact:true }).click();
        assert.equal(await dialog.getByRole("button", { name:"1. 测试大道", exact:true }).getAttribute("aria-pressed"),"true");
        const singleLineWidths = await page.evaluate(async () => {
            const widths = [];
            const prototype = CanvasRenderingContext2D.prototype;
            const original = prototype.stroke;
            prototype.stroke = function (...args) { widths.push(this.lineWidth); return original.apply(this, args); };
            window.dispatchEvent(new Event("resize"));
            await new Promise(resolve => setTimeout(resolve, 125));
            prototype.stroke = original;
            return widths;
        });
        assert.deepEqual(await roadProjection(),originalViewport,"selecting a stop only highlights it");
        console.log("PASS line and stop selection preserve the panned and zoomed map projection");
        assert.ok(singleLineWidths.includes(5.5));
        assert.ok(!singleLineWidths.includes(2));
        const rail = dialog.getByRole("scrollbar");
        const thumb = dialog.locator(".dbl-scroll-thumb");
        const thumbBox = await thumb.boundingBox();
        const railBox = await rail.boundingBox();
        await page.mouse.move(thumbBox.x + thumbBox.width / 2, thumbBox.y + thumbBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(thumbBox.x + thumbBox.width / 2, railBox.y + railBox.height - 18, { steps:8 });
        await page.mouse.up();
        const scrolled=await dialog.locator(".dbl-sidebar-scroll").evaluate(el=>({
            top:el.scrollTop,height:el.clientHeight,range:el.scrollHeight-el.clientHeight
        }));
        assert.ok(scrolled.top>300,JSON.stringify({scrolled,thumbBox,railBox}));
        assert.deepEqual(await pinned.boundingBox(),pinnedBefore);
        await planOptions();
        await dialog.getByRole("button", { name:"最多 10 条", exact:true }).click();
        await planOptions();
        await dialog.getByText("38,684 / 72,949 趟实测出行预计可直达").waitFor();
        await planList();
        assert.equal(await dialog.locator(".dbl-route-item").count(), 10);
        await planOptions();
        await dialog.getByRole("textbox", { name:"最多推荐几条线路" }).fill("７２");
        assert.equal(await dialog.getByRole("button", { name:/^直接生成所选 [0-9]+ 条线路$/ }).isDisabled(), true);
        await dialog.getByRole("button", { name:"查看该条数" }).click();
        await planOptions();
        await page.waitForFunction(() => document.querySelector('input[aria-label="最多推荐几条线路"]').value === "72" &&
            !Array.from(document.querySelectorAll("button")).find(button => button.textContent.startsWith("直接生成所选 "))?.disabled);
        const before = await page.evaluate(() => fixture.calls);
        assert.deepEqual(before.filter(call => !["watch","cancelPlan","measureSelection","refreshAssets"].includes(call[0])), [["planCityRebuild",JSON.stringify({epoch:0,limit:0})],["previewCount",20],["previewCount",10],["previewCount",72]]);
        const generate = dialog.getByRole("button", {name:/^直接生成所选 [0-9]+ 条线路$/});
        async function verifySelection(expected) {
            assert.equal(await generate.textContent(), "直接生成所选 " + expected.length + " 条线路");
            await generate.click();
            await dialog.getByText("所选线路已按原站序生成", {exact:true}).waitFor();
            const last = await page.evaluate(() => fixture.calls.filter(call => call[0] === "applyPreview").at(-1));
            const payload = JSON.parse(last[1]);
            assert.equal(payload.direct, true);
            assert.deepEqual(payload.routes, expected);
            assert.equal(await dialog.locator(".dbl-route-item").count(), expected.length);
        }
        await planOptions();
        await dialog.getByRole("button", { name:"采用全部候选", exact:true }).click();
        assert.equal(await dialog.locator(".dbl-route-item").count(), previewMap.routes.length);
        await dialog.locator(".dbl-route-choice").first().click();
        await dialog.getByRole("button", { name:/^站点样式 · / }).click();
        await dialog.getByText("当前可分配 25 辆，预计 22 条线路需等待车位。",{exact:true}).waitFor();
        const sign = dialog.getByRole("button", { name:"公交站牌", exact:true });
        assert.equal(await sign.getAttribute("aria-pressed"),"true");
        const shelter=dialog.getByRole("button", {name:"带顶棚的候车亭",exact:true});
        assert.equal(await shelter.getAttribute("aria-pressed"),"true");
        const assets=dialog.locator(".dbl-assets");
        const checked=()=>assets.locator('button.dbl-asset[aria-pressed="true"]').count();
        const publishAssets=(key,items)=>page.evaluate(([key,items])=>fixture.publish(key,JSON.stringify(items)),[key,items]);
        const stops=[{id:"80:1",name:"StopSign"},{id:"81:1",name:"Shelter"}];
        const enlarge=assets.locator(".dbl-view-model").first();
        await enlarge.click();
        assert.equal(await enlarge.getAttribute("aria-expanded"),"true");
        assert.equal(await checked(),2);
        await assets.locator("img[src*=mock]").first().waitFor();
        await enlarge.click();
        await publishAssets("stopModels",stops.concat([{id:"82:2",name:"Custom Stop"},{id:"83:2",name:"Custom Stop"}]));
        assert.equal(await checked(),4);
        await assets.getByRole("button",{name:"Custom Stop · #82",exact:true}).click();
        assert.equal(await checked(),3);
        assert.equal(await assets.getByRole("button",{name:"Custom Stop · #83",exact:true}).getAttribute("aria-pressed"),"true");
        await publishAssets("stopModels",stops);
        assert.equal(await generate.isDisabled(),true);
        await sign.click();
        assert.equal(await generate.isDisabled(),false);
        await shelter.click();
        assert.equal(await generate.isDisabled(),true);
        await shelter.click();
        await dialog.getByRole("button",{name:/^公交车型 · /}).click();
        assert.ok(await assets.locator(".dbl-view-model").count()>=2);
        const buses=[{id:"122:1",name:"City Bus"},{id:"123:1",name:"Electric Bus"}];
        const busArt=assets.locator(".dbl-model-row").filter({hasText:"City Bus"});
        const checkPicture=async (thumbnail,icon,expected)=>{
            await publishAssets("vehicleModels",[{...buses[0],icon,thumbnail,cover:"Media/njt.png"},buses[1]]);
            await busArt.locator('img[src="'+expected+'"]').first().waitFor();
        };
        await checkPicture("Media/own.png","Media/other.png","Media/own.png");
        await checkPicture("Media/missing.svg","Media/other.png","Media/other.png");
        await checkPicture("Media/missing.svg","Media/Game/Icons/Bus.svg","Media/njt.png");
        await busArt.getByText("订阅封面").first().waitFor();
        await publishAssets("vehicleModels",buses);
        await busArt.getByText("示意图").first().waitFor();
        console.log("PASS model image, custom icon, labelled subscription cover and generic fallback");
        assert.equal(await checked(),2);
        await publishAssets("vehicleModels",buses.concat(Array.from({length:80},(_,i)=>({id:(200+i)+":4",name:"Custom Pack "+i}))));
        assert.equal(await checked(),12);
        while(await assets.getByRole("button",{name:/显示更多模型/}).count()) await assets.getByRole("button",{name:/显示更多模型/}).click();
        assert.equal(await checked(),82);
        const assetSearch=assets.locator("input");
        await assetSearch.fill("Custom Pack");
        await assets.getByRole("button",{name:"取消选中搜索结果",exact:true}).click();
        assert.equal(await checked(),0);
        await assetSearch.fill("");
        while(await assets.getByRole("button",{name:/显示更多模型/}).count()) await assets.getByRole("button",{name:/显示更多模型/}).click();
        assert.equal(await checked(),2);
        await publishAssets("vehicleModels",buses);
        await dialog.getByRole("button",{name:"City Bus",exact:true}).click();
        const electric=dialog.getByRole("button",{name:"Electric Bus",exact:true});
        await electric.click();
        assert.equal(await generate.isDisabled(),true);
        await electric.click();
        await publishAssets("vehicleModels",[]);
        await dialog.getByText("没有可选车型，请检查公交车场及其升级。",{exact:true}).first().waitFor();
        assert.equal(await generate.isDisabled(),true);
        await publishAssets("vehicleModels",[{id:"123:2",name:"Electric Bus"}]);
        assert.equal(await electric.getAttribute("aria-pressed"),"false");
        assert.equal(await generate.isDisabled(),true);
        await publishAssets("vehicleModels",buses);
        assert.equal(await electric.getAttribute("aria-pressed"),"true");
        assert.equal(await dialog.getByRole("button",{name:"City Bus",exact:true}).getAttribute("aria-pressed"),"false");
        assert.ok(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==="refreshAssets").length>=3));
        console.log("PASS all assets selected by default, duplicate names, 82 buses, filtered deselect, stale IDs, empty guard and recovery");
        await dialog.getByRole("button", { name:/^直接生成所选 [0-9]+ 条线路$/ }).click();
        await dialog.getByText("所选线路已按原站序生成", {exact:true}).waitFor();
        const applied = await page.evaluate(() => fixture.calls.filter(call => call[0] === "applyPreview"));
        assert.deepEqual(JSON.parse(applied[0][1]), {
            epoch:0, token:90, routes:previewMap.routes.slice(1).map(route => route.id), stopModels:["81:1"], vehicleModels:["123:1"], direct:true,replace:false,existing:7
        });
        assert.equal(await dialog.getByRole("button", { name:/^直接生成所选 [0-9]+ 条线路$/ }).count(), 0);

        await dialog.getByRole("button", { name:"重新规划并取代原有全部公交线路", exact:true }).click();
        await planOptions();
        await dialog.getByRole("button", { name:"推荐条数不限", exact:true }).click();
        await verifySelection(previewScenarios.at(-1).selected);
        await dialog.getByRole("button", { name:"重新规划并取代原有全部公交线路", exact:true }).click();
        await planOptions();
        await dialog.getByRole("button", { name:"采用全部候选", exact:true }).click();
        await planOptions();
        await dialog.getByRole("button", { name:"最多 10 条", exact:true }).click();
        await dialog.locator(".dbl-route-choice").first().click();
        await verifySelection(previewScenarios.find(it => it.limit === 10).selected.slice(1));
        await dialog.getByRole("button", { name:"重新规划并取代原有全部公交线路", exact:true }).click();
        await planOptions();
        await dialog.getByRole("button", { name:"采用全部候选", exact:true }).click();
        await verifySelection(previewMap.routes.map(route => route.id));
        await dialog.getByRole("button", {name:"重新规划并取代原有全部公交线路",exact:true}).click();
        await planOptions();
        await dialog.getByRole("button", {name:"取消全部勾选",exact:true}).click();
        await planOptions();
        await dialog.getByText("0 / 72,949 趟实测出行预计可直达",{exact:true}).waitFor();
        await planList();
        assert.equal(await generate.isDisabled(),true);
        await dialog.locator(".dbl-route-choice").first().click();
        await planOptions();
        await dialog.locator(".dbl-quick-plan").getByText("2 辆（日）/ 1 辆（夜）",{exact:true}).waitFor();
        await dialog.getByRole("button",{name:"关闭线网面板"}).click();
        await launcher.click();
        await dialog.getByText("直接生成所选 1 条线路",{exact:true}).waitFor();
        await planOptions();
        await dialog.getByRole("button",{name:"继续搜索更多线路"}).click();
        // A new preview token returns to the list in a React effect.
        await nav("条数与详情").waitFor();
        await planOptions();
        await dialog.getByText("当前路网与需求下已找不到新候选。").waitFor();
        await planList();
        assert.equal(await dialog.locator(".dbl-route-item").count(),previewMap.routes.length+1);
        assert.equal(await generate.textContent(),"直接生成所选 1 条线路");
        const existingCount=await page.evaluate(()=>fixture.state.lines);
        await dialog.getByRole("button",{name:"替换模组线网"}).click();
        await dialog.getByRole("button",{name:"检查替换范围"}).click();
        assert.equal(await page.evaluate(()=>fixture.state.lines),existingCount);
        await dialog.getByRole("button",{name:"暂停 "+existingCount+" 条并生成 1 条"}).click();
        await dialog.getByText("已生成 1 条",{exact:true}).waitFor();
        const replacement=await page.evaluate(()=>fixture.calls.filter(c=>c[0]==="applyPreview").at(-1));
        assert.equal(JSON.parse(replacement[1]).replace,true);
        await page.setViewportSize({ width:420, height:570 });
        const mobile = await dialog.boundingBox();
        assert.ok(await dialog.locator(".dbl-commit").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
        assert.ok(await dialog.locator(".dbl-sidebar-scroll").evaluate(el=>el.clientHeight>=70 && el.scrollWidth<=el.clientWidth+1));
        assert.ok(mobile.x > 0 && mobile.x + mobile.width <= 420 && mobile.y + mobile.height <= 570);
        await dialog.getByRole("button", { name:"规划设置", exact:true }).click();
        await dialog.getByRole("group",{name:"实测需求比重（%）",exact:true}).getByRole("button",{name:/50%/}).click();
        await dialog.getByText(/1 项待保存/).waitFor();
        assert.equal(await page.evaluate(()=>fixture.calls.some(call=>call[0]==="setOptions")),false);
        await dialog.getByRole("button",{name:"保存参数"}).click();
        await dialog.getByText("设置已保存，下次规划生效。").waitFor();
        assert.deepEqual(await page.evaluate(()=>JSON.parse(fixture.calls.find(call=>call[0]==="setOptions")[1])),
            [{key:"ObservedShare",value:50}]);
        const forecastOption=dialog.getByRole("switch",{name:"显示转乘预测"});
        assert.equal(await forecastOption.getAttribute("aria-checked"),"false");
        await forecastOption.click();
        await dialog.getByRole("button",{name:"保存参数"}).click();
        await dialog.getByText("设置已保存，下次规划生效。").waitFor();
        assert.deepEqual(await page.evaluate(()=>JSON.parse(fixture.calls.filter(call=>call[0]==="setOptions").at(-1)[1])),
            [{key:"ShowTransferForecast",value:1}]);
        const roadsNaming=dialog.getByRole("button",{name:"主要道路",exact:true});
        assert.equal(await roadsNaming.getAttribute("aria-pressed"),"true");
        await dialog.getByRole("button",{name:"游戏编号",exact:true}).click();
        await dialog.getByRole("button",{name:"保存参数"}).click();
        await dialog.getByText("设置已保存，下次规划生效。").waitFor();
        assert.deepEqual(await page.evaluate(()=>JSON.parse(fixture.calls.filter(call=>call[0]==="setOptions").at(-1)[1])),
            [{key:"UseRoadNames",value:0}]);
        await nav("线路管理").click();
        await dialog.getByRole("button", { name:"清理", exact:true }).click();
        await dialog.getByRole("button", { name:"移除生成线路", exact:true }).click();
        assert.equal((await page.evaluate(() => fixture.calls)).filter(entry => entry[0] === "clearLines").length, 0);
        await dialog.getByRole("button", { name:"保留线路", exact:true }).click();
        assert.equal(await dialog.getByRole("button",{name:"清除全地图运输线路",exact:true}).count(),0);
        await dialog.getByRole("button", { name:"删除全市公交线路", exact:true }).click();
        await dialog.getByText(/地铁、电车等其他交通线路、车站和道路会保留/).waitFor();
        assert.equal((await page.evaluate(() => fixture.calls)).filter(entry => entry[0] === "clearCityBusLines").length, 0);
        assert.ok(await dialog.getByRole("button", { name:"确认删除全市公交线路", exact:true }).isDisabled());
        await dialog.getByRole("button",{name:"我了解全市影响"}).click();
        await page.evaluate(()=>fixture.show({...fixture.state,cityBusLines:14}));
        assert.ok(await dialog.getByRole("button", { name:"确认删除全市公交线路", exact:true }).isDisabled());
        await dialog.getByRole("button",{name:"我了解全市影响"}).click();
        await dialog.getByRole("button", { name:"确认删除全市公交线路", exact:true }).click();
        assert.equal((await page.evaluate(() => fixture.calls)).filter(entry => entry[0] === "clearCityBusLines").length, 1);
        assert.ok((await page.evaluate(()=>fixture.calls.find(entry=>entry[0]==="clearCityBusLines")[1]))>100);
        assert.equal(await page.evaluate(()=>fixture.calls.some(([key,value])=>key==="clearMapLines"||
            (key==="reviewCleanup"&&value==="map"))),false);
        await nav("线网规划").click();
        await planOptions();
        await nav("枢纽专线").click();
        await page.evaluate(()=>fixture.show({...fixture.state,busy:true,status:"Corridors"}));
        await dialog.getByRole("button", { name:"火车站 · 中央站 (14, 25)", exact:true }).click();
        assert.ok(await dialog.getByRole("button",{name:"预览枢纽专线",exact:true}).isDisabled());
        await page.evaluate(()=>fixture.show({...fixture.state,busy:false,status:"PreviewReady"}));
        await dialog.getByRole("button", { name:"客运港口 · 客运码头 (44, 55)", exact:true }).click();
        await dialog.getByRole("button", { name:"预览枢纽专线", exact:true }).click();
        const lastRequest = await page.evaluate(() => fixture.calls.filter(call => call[0] === "previewHubs").at(-1));
        assert.deepEqual(JSON.parse(lastRequest[1]).hubs, ["20:1:rail", "21:1:port"]);
        await dialog.getByText("客运码头 · 未采集到可用于规划的到发出行", { exact:true }).waitFor();
        assert.equal(await dialog.locator(".dbl-route-item").count(),1);
        assert.ok(await dialog.getByRole("button",{name:"生成所选 0 条枢纽专线",exact:true}).isDisabled());
        const shuttle = dialog.locator(".dbl-route-row").filter({ hasText:"枢纽专线 · 中央站" });
        await shuttle.getByRole("button", { name:"选入方案 · 910 路", exact:true }).waitFor();
        await shuttle.locator(".dbl-route-item").click();
        await dialog.getByText("另一端候选区域有 37 次到发出行记录", { exact:true }).waitFor();
        await shuttle.getByRole("button", { name:"选入方案 · 910 路", exact:true }).click();
        await dialog.getByRole("button", { name:"生成所选 1 条枢纽专线", exact:true }).click();
        const lastApply = await page.evaluate(() => fixture.calls.filter(call => call[0] === "applyPreview").at(-1));
        assert.equal(JSON.parse(lastApply[1]).direct, true);
        assert.deepEqual(JSON.parse(lastApply[1]).routes, [909]);
        assert.deepEqual(JSON.parse(lastApply[1]).vehicleModels, ["123:1"]);
        assert.deepEqual(JSON.parse(lastApply[1]).stopModels, ["81:1"]);
        assert.equal(JSON.parse(lastApply[1]).replace,false);
        console.log("PASS hub selection while busy, standalone candidates, opt-in and append-only commit");
        const button = name=>dialog.getByRole("button",{name,exact:true});
        await button("自动运营").click();
        const cityCalls=()=>page.evaluate(()=>fixture.calls.filter(c=>c[0]==="cityOperations").map(c=>JSON.parse(c[1])));
        await button("全市票价").click();
        await dialog.getByLabel("新建线路票价").fill("55");
        assert.equal(await button("应用票价设置").isDisabled(),true);
        await dialog.getByLabel("新建线路票价").fill("10");
        await button("包括玩家手绘线路").click();
        await button("应用票价设置").click();
        assert.equal((await cityCalls()).length,0);
        await button("确认改价").click();
        assert.deepEqual((await cityCalls()).at(-1).targets,["19/8"]);
        await button("覆盖单独定价").click();
        await button("设为免费").click();
        await button("应用票价设置").click();
        await button("确认改价").click();
        assert.deepEqual((await cityCalls()).at(-1).targets,["19/8","22/3"]);
        assert.equal((await cityCalls()).at(-1).value,0);
        await button("车辆分配").click();
        await button("减少等待").click();
        assert.equal((await cityCalls()).at(-1).action,"priority");
        await button("线路增减").click();
        await button("开启").click();
        assert.equal((await cityCalls()).at(-1).action,"priority");
        await button("同意自动撤线").click();
        assert.equal((await cityCalls()).at(-1).action,"withdraw");
        await button("调整评估时间和载客率").click();
        assert.equal(await button("保存评估条件").isDisabled(),true);
        await button("暂停自动化").click();
        await dialog.getByLabel("观察多久").fill("3");
        assert.equal(await button("保存评估条件").isDisabled(),true);
        await dialog.getByLabel("观察多久").fill("72");
        await dialog.getByLabel("平均载客率低于",{exact:true}).fill("12％");
        await dialog.getByLabel(/峰值载客率低于/).fill("52");
        await dialog.getByLabel(/有候车或拥挤的采样占比上限/).fill("15");
        await page.evaluate(()=>fixture.show({...fixture.state,pendingSwap:true}));
        assert.equal(await button("保存评估条件").isEnabled(),true);
        await button("保存评估条件").click();
        assert.deepEqual((await cityCalls()).at(-1),{epoch:0,action:"reviewCriteria",hours:72,protection:12,threshold:12,peakLimit:52,queueLimit:15});
        await dialog.getByText("评估 72 小时，新线保护 12 小时，平均载客率低于 12%。",{exact:true}).waitFor();
        assert.equal(await button("保存评估条件").isDisabled(),true);
        await page.evaluate(()=>fixture.show({...fixture.state,pendingSwap:false}));
        await button("恢复自动化").click();
        assert.equal(await dialog.locator(".dbl-extension").count(),1);
        console.log("PASS low-ridership criteria save together while automation is paused");
        console.log("PASS city fare exceptions and exact targets, free service, dispatch preference, review bounds and withdrawal consent");
        const expansion = dialog.getByRole("switch",{name:"自动扩网"});
        const beforePermission=await page.evaluate(()=>fixture.calls.filter(c=>c[0]==="setAutomation").length);
        assert.equal(await expansion.innerText(),"已关闭");
        await expansion.click();
        assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==="setAutomation").length),beforePermission+1);
        assert.equal(await expansion.getAttribute("aria-checked"),"true");
        assert.equal(await expansion.innerText(),"已开启");
        const commits=()=>page.evaluate(()=>fixture.calls.filter(c=>c[0]==="applyPreview").length);
        await button("暂停自动化").click();
        await dialog.getByText("自动化已暂停，直到手动恢复或重新载入城市。",{exact:true}).waitFor();
        assert.equal(await expansion.isDisabled(),false);
        await expansion.click();
        assert.equal(await expansion.getAttribute("aria-checked"),"false");
        await expansion.click();
        await button("恢复自动化").click();
        assert.equal(await expansion.isDisabled(),false);
        assert.equal(await expansion.getAttribute("aria-checked"),"true");
        await button("自动化开关").click();
        await dialog.getByRole("heading",{name:"检查时间与最近操作"}).waitFor();
        await dialog.getByText("推荐方案已更新，等待你选择",{exact:true}).waitFor();
        const beforeClose=await commits();
        await button("关闭线网面板").click();
        await launcher.click();
        await button("自动运营").click();
        await button("线路增减").click();
        assert.equal(await expansion.getAttribute("aria-checked"),"true");
        assert.equal(await commits(),beforeClose);
        await expansion.click();
        assert.equal(await expansion.getAttribute("aria-checked"),"false");
        await button("自动化开关").click();
        assert.equal(await dialog.getByRole("switch",{name:"线路自我优化",exact:true}).count(),1);
        assert.equal(await button("线路改动与诊断").count(),0);
        const smart=dialog.getByRole("switch",{name:"智能自动调车",exact:true});
        await smart.click();
        assert.equal(await smart.innerText(),"已关闭");
        await smart.click();
        assert.equal(await smart.innerText(),"已开启");
        await page.evaluate(()=>fixture.show({...fixture.state,pendingSwap:true}));
        const retryBroken=dialog.getByRole("switch",{name:"自动修复",exact:true});
        const debugRouting=dialog.getByRole("switch",{name:"深度诊断",exact:true});
        await retryBroken.click();
        await debugRouting.click();
        assert.equal(await retryBroken.getAttribute("aria-checked"),"true");
        assert.equal(await debugRouting.getAttribute("aria-checked"),"true");
        await retryBroken.click();
        await debugRouting.click();
        await smart.click();
        assert.equal(await smart.getAttribute("aria-checked"),"false");
        await smart.click();
        assert.equal(await smart.getAttribute("aria-checked"),"true");
        await page.evaluate(()=>fixture.show({...fixture.state,busy:true}));
        assert.equal(await smart.isDisabled(),true);
        await dialog.getByText("线路正在更新，完成后可更改调车设置。",{exact:true}).waitFor();
        await page.evaluate(()=>fixture.show({...fixture.state,busy:false,pendingSwap:false}));
        for(const name of ["线路自我优化","线网结构优化","基础设施自我修复","运营效果评估和回退"]){
            const toggle=dialog.getByRole("switch",{name,exact:true});
            assert.equal(await toggle.innerText(),"已关闭");
            await toggle.click();
            assert.equal(await toggle.getAttribute("aria-checked"),"true");
            assert.equal(await toggle.innerText(),"已开启");
            await toggle.click();
            assert.equal(await toggle.getAttribute("aria-checked"),"false");
        }
        console.log("PASS visible automation descriptions, smart dispatch toggle, four independent one-click switches");
        await button("自动运营").click();
        await button("线路管理").click();
        await dialog.locator(".dbl-line-view").waitFor();
        await button("试改线路").click();
        for(const name of ["检查增停或跳站","寻找可合并线路","寻找拆分点","寻找替代站"])await button(name).click();
        const trials=()=>page.evaluate(()=>fixture.calls.filter(c=>c[0]==="evolve").map(c=>JSON.parse(c[1])));
        assert.deepEqual((await trials()).map(x=>[x.key,x.version,x.action,x.value]),[1,2,3,4].map(k=>[19,8,"inspect",k]));
        await page.evaluate(()=>fixture.publish("automation",JSON.stringify({fleetMode:2,evolution:{kind:0,
            offer:{members:[{key:19,version:8}],kind:1,oldNumbers:[6],sizes:[11],at:3,reason:"addReason",evidence:38,token:81}}})));
        await dialog.getByText(/记录到 38 次/).waitFor();
        assert.equal((await trials()).length,4);
        const originals=await page.evaluate(()=>fixture.rows());
        const other={...originals[0],version:12,waiting:2};
        await page.evaluate(r=>fixture.publish("operations",JSON.stringify([r])),other);
        await button("查看试运行决定").waitFor();
        assert.equal(await button("6 路 · 开始试运行").count(),0);
        await button("查看试运行决定").click();
        await dialog.locator(".dbl-line-view").getByRole("button",{name:"6 路 · 开始试运行",exact:true}).waitFor();
        assert.equal((await trials()).length,4);
        await page.evaluate(r=>fixture.publish("operations",JSON.stringify(r)),originals);
        await button("6 路 · 开始试运行").click();
        console.log("PASS proposal actions require matching entity version even for identical line numbers");
        assert.equal((await trials()).at(-1).value,81);
        await page.evaluate(()=>fixture.publish("automation",JSON.stringify({fleetMode:2,
            evolution:{kind:0,buildMembers:[{key:19,version:8}],buildId:81,building:true,working:true,message:"checkingNew"}})));
        await button("取消检查，保持原线").click();
        assert.equal((await trials()).at(-1).action,"cancelBuild");
        const propose=async (token,siteNumber)=>page.evaluate(({token,siteNumber})=>fixture.publish("automation",JSON.stringify({
            fleetMode:2,evolution:{kind:0,offer:{members:[{key:19,version:8}],kind:4,at:3,evidence:75,createsStop:true,reason:"buildStopReason",siteMap:{x:42,z:8,roads:[[1,-420,0,430,0],[2,-100,110,160,110,220,135,360,135],[3,-187,-126,360,-126],[4,-30,-150,-30,156],[5,114,-133,114,110],[6,230,-120,230,137],[7,-168,-126,-168,17,-139,110],[8,-230,-67,0,-67,295,-67],[9,-94,-140,-94,112],[10,46,0,46,150],[11,165,-137,165,0],[12,225,0,340,40]]},candidate:{x:106,z:61,road:5,dx:-1,dz:0},siteCount:2,
                sizes:[7],oldNumbers:[6],token,siteNumber}}})),{token,siteNumber});
        await propose(82,1);
        await dialog.getByText(/新建 1 座公交站/).waitFor();
        await button("下一个站址").click();
        assert.equal((await trials()).at(-1).action,"nextSite");
        await propose(83,2);
        await button("上一个站址").click();
        assert.equal((await trials()).at(-1).action,"previousSite");
        await propose(84,1);
        await button("6 路 · 新建 1 座车站并试运行").click();
        assert.deepEqual((await trials()).slice(-3).map(x=>[x.action,x.value]),[["nextSite",82],["previousSite",83],["start",84]]);
        console.log("PASS stop construction disclosure, site navigation and specific site token");
        const result={samples:12,waiting:25,aboard:40,wait:11,vehicles:7};
        const trial={kind:1,members:[{key:19,version:8}],trialId:85,oldNumbers:[6],newNumbers:[9],
            message:"suggestUndo",automatic:true,before:result,after:{...result,wait:18}};
        const publishTrial=evolution=>page.evaluate(e=>fixture.publish("automation",JSON.stringify({
            fleetMode:2,autoJudge:true,autoImprove:true,evolution:e})),evolution);
        const trialEpoch=await page.evaluate(()=>fixture.state.cityEpoch??0);
        const decisions=()=>page.evaluate(()=>fixture.calls.filter(c=>c[0]==="resolveSwap").map(c=>JSON.parse(c[1])));
        await page.evaluate(()=>fixture.show({...fixture.state,pendingSwap:true,swapRevision:9}));
        await publishTrial(trial);
        const trialCard=dialog.locator(".dbl-line-view .dbl-trial");
        const trialButton=name=>trialCard.getByRole("button",{name,exact:true});
        await trialCard.getByText("建议恢复旧线",{exact:true}).waitFor();
        await trialButton("立即评估").click();
        assert.deepEqual((await trials()).at(-1),{key:19,version:8,epoch:trialEpoch,action:"review",value:85});
        await publishTrial({...trial,reviewCount:1});
        await trialCard.getByText("已评估 1 次",{exact:true}).waitFor();
        await trialCard.getByText("建议恢复旧线",{exact:true}).waitFor();
        await trialButton("改由我决定").click();
        assert.equal((await trials()).at(-1).action,"hold");
        const shortBaseline={...trial,automatic:false,before:{...result,samples:10},message:"shortTrialBaseline"};
        await publishTrial(shortBaseline);
        await trialButton("立即评估").click();
        await publishTrial({...shortBaseline,reviewCount:2});
        await trialCard.getByText("已评估 2 次",{exact:true}).waitFor();
        await trialCard.getByText(/原线路的观测记录不足/).waitFor();
        assert.equal(await trialButton("允许自动决定").count(),0);
        await button("自动运营").click();
        const fold=button("试运行待决定 · 6");
        await fold.waitFor();
        assert.equal(await fold.getAttribute("aria-expanded"),"false");
        assert.equal(await button("立即评估").count(),0);
        await fold.click();
        await button("立即评估").waitFor();
        await fold.click();
        assert.equal(await button("立即评估").count(),0);
        await button("线路管理").click();
        await trialButton("恢复原线路").click();
        await trialButton("取消").click();
        await trialButton("保留试运行线路").click();
        assert.deepEqual(await decisions(),[]);
        await trialButton("确认执行").click();
        assert.deepEqual(await decisions(),[{action:"keep",epoch:trialEpoch,value:9}]);
        await publishTrial({kind:0});
        console.log("PASS in-line trial evaluation acknowledgment, insufficient baseline, and explicit keep/restore controls");
        console.log("PASS manual inspection, scoped proposal, explicit start, comparison and intervention");
        await button("配车与票价").click();
        const serviceCalls=()=>page.evaluate(()=>fixture.calls.filter(c=>c[0]==="editService").map(c=>JSON.parse(c[1])));
        const field=name=>dialog.getByRole("textbox",{name,exact:true});
        await field("单程票价").fill("17");
        await field("目标车辆数").fill("16");
        await dialog.locator(".dbl-line-pick").filter({hasText:"94 路"}).click();
        assert.equal(await field("单程票价").inputValue(),"6");
        await dialog.locator(".dbl-line-pick").filter({hasText:"6 路"}).click();
        assert.equal(await field("单程票价").inputValue(),"17");
        assert.equal(await field("目标车辆数").inputValue(),"16");
        console.log("PASS service drafts kept separate and restored without submitting");
        await field("单程票价").fill("51");
        assert.ok(await button("应用票价").isDisabled());
        await field("目标车辆数").fill("3.5");
        assert.ok(await button("应用配车").isDisabled());
        await button("昼夜配车").click();
        await field("白天车辆数").fill("0");
        assert.ok(await button("按客流增减").isDisabled());
        assert.equal((await serviceCalls()).length,0);
        await field("单程票价").fill("１２");
        await button("应用票价").click();
        await button("设为免费").click();
        await field("目标车辆数").fill("14");
        await button("应用配车").click();
        await field("白天车辆数").fill("18");
        await field("夜间车辆数").fill("6");
        await button("按此数量发车").click();
        await button("按客流增减").click();
        const epoch=await page.evaluate(()=>fixture.state.cityEpoch??0);
        assert.deepEqual(await serviceCalls(),[["price",12,0],["price",0,0],["count",14,0],["plan",18,6],["adaptivePlan",18,6]]
            .map(([action,value,night])=>({key:19,version:8,owned:true,epoch,action,value,night})));
        await dialog.locator(".dbl-line-pick").filter({hasText:"94 路"}).click();
        assert.equal(await button("保护这条线").count(),0);
        assert.equal(await button("按客流增减").count(),0);
        assert.equal(await field("单程票价").inputValue(),"6");
        await button("解除手动配车").click();
        assert.deepEqual((await serviceCalls()).at(-1),{key:22,version:3,owned:false,epoch,action:"releaseCount",value:0,night:0});
        await dialog.locator(".dbl-line-pick").filter({hasText:"6 路"}).click();
        await page.evaluate(data=>{
            fixture.publish("automation",JSON.stringify({fleetMode:2,evolution:{kind:0},operations:data}));
            const rows=fixture.rows();
            fixture.publish("operations",JSON.stringify([{...rows[0],ops:{...rows[0].ops,independent:true,priority:-1}},rows[1]]));
        },{price:8,min:1,max:50,protection:12,hours:24,threshold:10,review:3,balance:true,priority:1,withdraw:false,sampled:true,needed:361,supply:390,reserved:62,requested:328,confirmed:0,confirming:0,failed:0});
        await button("改用全市票价 8").click();
        assert.equal((await serviceCalls()).at(-1).action,"inheritPrice");
        await dialog.getByRole("button",{name:/自动配车上限/}).click();
        const limit=dialog.getByRole("textbox",{name:"最多自动配车"});
        await limit.fill("10001");
        assert.ok(await button("保存配车上限").isDisabled());
        await limit.fill("４５");
        await button("保存配车上限").click();
        assert.equal((await cityCalls()).at(-1).key,19);
        assert.equal((await cityCalls()).at(-1).action,"fleetLimit");
        assert.equal((await cityCalls()).at(-1).value,45);
        await page.evaluate(()=>{
            const rows=fixture.rows();
            fixture.publish("operations",JSON.stringify([{...rows[0],ops:{...rows[0].ops,fleetLimit:45}},rows[1]]));
        });
        await limit.fill("0");
        await button("保存配车上限").click();
        assert.equal((await cityCalls()).at(-1).value,0);
        console.log("PASS automatic fleet limit, input validation and return to load-based limits");
        await dialog.getByRole("button",{name:/本线如何参与全市调车/}).click();
        await button("单独调车").click();
        assert.equal((await cityCalls()).at(-1).action,"fleetLine");
        assert.equal((await cityCalls()).at(-1).value,3);
        assert.equal((await cityCalls()).at(-1).key,19);
        await button("线路操作").click();
        assert.equal(await dialog.getByRole("switch",{name:"智能自动调车",exact:true}).count(),0);
        assert.equal(await button("撤除本线").count(),0);
        await button("只提醒").click();
        assert.equal((await cityCalls()).at(-1).action,"reviewLine");
        assert.equal((await cityCalls()).at(-1).value,1);
        await button("配车与票价").click();
        console.log("PASS return to city fare, independent dispatch and line-level review");
        console.log("PASS service controls, explicit edits, fare limits, target, day/night plans and hand-drawn lines");
        await button("线路操作").click();
        await button("回到客流概览").click();
        assert.equal(await field("单程票价").count(),0);
        await button("线路操作").click();
        await button("保护这条线").click();
        await dialog.locator(".dbl-fleet-detail").getByText("锁定保护中",{exact:true}).waitFor();
        assert.ok(await button("重算站间路径").isDisabled());
        await button("配车与票价").click();
        assert.ok(await button("应用配车").isEnabled());
        assert.ok(await button("设为免费").isEnabled());
        await page.evaluate(()=>fixture.show({...fixture.state,pendingSwap:true}));
        assert.ok(await button("应用配车").isEnabled());
        assert.ok(await button("应用票价").isEnabled());
        await page.evaluate(r=>fixture.publish("operations",JSON.stringify([{...r,inTrial:true}])),originals[0]);
        await dialog.getByText(/这条线正在试运行/).waitFor();
        assert.ok(await button("应用配车").isDisabled());
        assert.ok(await button("应用票价").isDisabled());
        await page.evaluate(r=>{
            fixture.show({...fixture.state,pendingSwap:false});
            fixture.publish("operations",JSON.stringify([{...r[0],locked:true,fleetMode:0,effectiveMode:0},r[1]]));
        },originals);
        await button("线路操作").click();
        await button("解除线路保护").click();
        await button("配车与票价").click();
        await dialog.getByRole("switch",{name:"智能自动调车",exact:true}).click();
        await button("线路操作").click();
        await button("重算站间路径").click();
        await button("交还游戏管理").click();
        assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==="manageRoute").length),4);
        await button("确认交还，永久停止跟踪").click();
        assert.deepEqual(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==="manageRoute").map(c=>JSON.parse(c[1]))),
            ["locked","locked","fleetMode","repair","release"].map((action,i)=>({key:19,version:8,epoch,action,value:i===1?0:i===2?2:1})));
        await button("线路管理").click();
        await page.evaluate(()=>fixture.show({...fixture.state,pendingSwap:true,swapRevision:10,swapOld:4,swapNew:5,swapBroken:1,swapPending:2}));
        assert.equal(await button("恢复旧网，移除新线").count(),0);
        await button("线路变更待处理").click();
        assert.equal(await button("保留新网，移除旧线").isDisabled(),true);
        await dialog.getByText("部分新线无法运营，或已没有新线，暂不能保留新网。你可以恢复原线路。",{exact:true}).waitFor();
        await button("恢复旧网，移除新线").click();
        assert.equal((await decisions()).length,1);
        await page.evaluate(()=>fixture.show({...fixture.state,swapRevision:11}));
        await button("确认执行").waitFor({state:"detached"});
        await button("线路变更待处理").click();
        await button("恢复旧网，移除新线").click();
        await button("确认执行").click();
        assert.deepEqual(await page.evaluate(()=>JSON.parse(fixture.calls.filter(c=>c[0]==="resolveSwap").at(-1)[1])),{action:"undo",epoch:await page.evaluate(()=>fixture.state.cityEpoch??0),value:11});
        await page.evaluate(()=>fixture.show({...fixture.state,pendingSwap:true,swapBroken:0,swapPending:0}));
        await button("线路变更待处理").click();
        await button("保留新网，移除旧线").click();
        await page.evaluate(()=>fixture.show({...fixture.state,swapPending:1}));
        assert.equal(await button("确认执行").isDisabled(),true);
        await dialog.getByText("新线还在寻路。等寻路完成后再保留，也可以恢复原线路。",{exact:true}).waitFor();
        assert.equal((await decisions()).length,2);
        await page.evaluate(()=>fixture.show({...fixture.state,swapPending:0}));
        await button("确认执行").click();
        assert.deepEqual(await page.evaluate(()=>JSON.parse(fixture.calls.filter(c=>c[0]==="resolveSwap").at(-1)[1])),{action:"keep",epoch:await page.evaluate(()=>fixture.state.cityEpoch??0),value:11});
        await page.evaluate(data=>{
            fixture.publish("previewMap",JSON.stringify(data.map));
            fixture.publish("previewScenario",JSON.stringify({...data.preview,token:109}));
            fixture.show({...fixture.state,protectedLines:2,removableLines:9,status:"PreviewReady",busy:false});
        },{map:previewMap,preview:previewScenarios[0]});
        await planOptions();
        await dialog.getByText(/新增 .*失去 30 趟/).waitFor();
        assert.equal(await dialog.locator(".dbl-map-caption").isVisible(),true);
        assert.equal(await dialog.locator(".dbl-append-note").isVisible(),true);
        await button("替换模组线网").click();
        await dialog.getByText("保留 2 条受保护线路").waitFor();
        await dialog.getByText(/新增 .*失去 250 趟/).waitFor();
        await dialog.getByText("转乘预测 · 40 趟",{exact:true}).waitFor();
        await button("检查替换范围").click();
        await button("暂停 9 条并生成 10 条").waitFor();
        await button("取消").click();
        await button("追加线路").click();
        await planList();
        await dialog.getByText("可能重复",{exact:true}).waitFor();
        await page.setViewportSize({width:1680,height:960});
        if(await nav("图层").getAttribute("aria-expanded")!=="true")await nav("图层").click();
        await button("现有公交").click();
        await dialog.getByText(/现有公交站序连线/).waitFor();
        await button("目的地").click();
        await button("通勤估算").click();
        assert.equal(await button("通勤估算").getAttribute("aria-pressed"),"true");
        await button("规划设置").click();
        await dialog.getByText("到站步行距离（米）",{exact:true}).waitFor();
        assert.ok(await dialog.getByText(/自动 · 约 437 米/).count() >= 1);
        await dialog.getByRole("group",{name:"到站步行距离（米）",exact:true}).getByRole("button",{name:/400 米/}).click();
        await dialog.getByText(/上车前.*400 米/).first().waitFor();
        await dialog.getByRole("group",{name:"到站步行距离（米）",exact:true}).getByRole("button",{name:"自动估算",exact:true}).click();
        assert.equal(await nav("高级设置").count(),0);
        assert.equal(await dialog.getByText("StopReachBlocks",{exact:true}).count(),0);
        assert.equal(await canvas.isVisible(),false);
        if(process.env.DBL_REVIEW) await page.screenshot({path:path.join(process.env.DBL_REVIEW,"01112-settings.png")});
        await page.setViewportSize({width:980,height:780});
        assert.equal(await canvas.isVisible(),false);
        assert.ok((await dialog.locator(".dbl-drawer").boundingBox()).width>620);
        await page.setViewportSize({width:1680,height:960});
        console.log("PASS full-width settings without map or technical fields");
        await button("回到地图").click();
        const search = dialog.getByRole("textbox",{name:"搜索线路编号、站点或道路"});
        await search.fill("10");
        assert.equal(await dialog.locator(".dbl-route-item").count(),1);
        await dialog.getByText(/10 号线/).waitFor();
        await dialog.getByText(/往返约 6.6 公里/).waitFor();
        await search.fill("");
        await nav("重置视角").click();
        await page.waitForTimeout(140);
        // A click on a projected stop should focus the matching route, not toggle inclusion.
        const origin=await canvas.evaluate(async el=>{
            const ctx=el.getContext("2d");
            const saved=ctx.moveTo;
            let point=null;
            ctx.moveTo=function(x,y){point??={x,y};return saved.call(this,x,y);};
            window.dispatchEvent(new Event("resize"));
            await new Promise(resolve=>setTimeout(resolve,130));
            ctx.moveTo=saved;
            return point;
        });
        const beforeMapClick=await roadProjection();
        await canvas.click({position:origin});
        await dialog.getByText(/移除此线预计少覆盖 15 趟/).waitFor();
        assert.deepEqual(await roadProjection(),beforeMapClick,"direct canvas picking keeps the viewport");
        assert.equal(await button("现有公交").count(),0);
        assert.equal(await dialog.getByText(/现有公交站序连线/).count(),0);
        await button("编辑站序").click();
        const order=dialog.locator(".dbl-order");
        await order.getByRole("button",{name:"下移"}).first().click();
        await order.getByRole("button",{name:"跳过"}).last().click();
        assert.ok(await order.getByRole("button",{name:"跳过"}).first().isDisabled());
        await order.getByRole("button",{name:"撤销一步"}).click();
        await order.getByRole("button",{name:"更新此线预览"}).click();
        await dialog.getByText("已修改",{exact:true}).waitFor();
        assert.deepEqual(await page.evaluate(()=>JSON.parse(fixture.calls.filter(c=>c[0]==="editRoute").at(-1)[1])),
            {token:109,id:0,indices:[1,0,2,3]});
        assert.equal(await generate.textContent(),"直接生成所选 10 条线路");
        await button("编辑站序").click();
        await order.getByRole("button",{name:"跳过"}).last().click();
        await order.getByRole("button",{name:"更新此线预览"}).click();
        await dialog.getByText(/3 次停靠/).first().waitFor();
        assert.deepEqual(await page.evaluate(()=>JSON.parse(fixture.calls.filter(c=>c[0]==="editRoute").at(-1)[1]).indices),[0,1,2]);
        await button("编辑站序").click();
        await button("恢复原站序").click();
        await dialog.getByText("已修改",{exact:true}).waitFor({state:"detached"});
        assert.deepEqual(await page.evaluate(()=>JSON.parse(fixture.calls.filter(c=>c[0]==="editRoute").at(-1)[1]).indices),[]);
        await page.evaluate(()=>fixture.publish("locale","de-DE"));
        await page.getByRole("dialog").getByRole("button",{name:"Automatik"}).waitFor();
        await page.evaluate(()=>fixture.publish("locale","zh-HANS"));
        await button("规划设置").click();
        await dialog.getByRole("group",{name:"实测需求比重（%）",exact:true}).getByRole("button",{name:/25%/}).click();
        await dialog.getByText(/1 项待保存/).waitFor();
        await page.evaluate(()=>fixture.show({...fixture.state,cityEpoch:2}));
        await dialog.getByRole("button",{name:"站点样式 · 2/2",exact:true}).waitFor();
        await dialog.getByRole("button",{name:"公交车型 · 2/2",exact:true}).waitFor();
        console.log("PASS city change resets the asset selection to all currently available entries");
        await button("规划设置").click();
        assert.equal(await dialog.getByText(/1 项待保存/).count(),0);
        await button("回到地图").click();
        assert.equal(await button("放弃预览").count(),0);
        await page.evaluate(()=>fixture.show({...fixture.state,manualDraft:true}));
        const preservedLines=await page.evaluate(()=>fixture.state.lines);
        const previousCommitCount=await commits();
        await button("放弃预览").click();
        await dialog.getByText(/窗口关闭后，已授权的自动规划可以继续/).waitFor();
        assert.equal(await generate.isDisabled(),true);
        await button("保留预览").click();
        assert.equal(await page.evaluate(()=>fixture.calls.some(c=>c[0]==="discardPreview")),false);
        await button("放弃预览").click();
        await page.evaluate(()=>fixture.show({...fixture.state,busy:true}));
        await button("确认放弃预览").waitFor({state:"detached"});
        await page.evaluate(()=>fixture.show({...fixture.state,busy:false}));
        await button("放弃预览").click();
        await button("确认放弃预览").click();
        await button("重新规划并取代原有全部公交线路").waitFor();
        assert.deepEqual(await page.evaluate(()=>fixture.calls.filter(c=>c[0]==="discardPreview")),[["discardPreview",412]]);
        assert.equal(await page.evaluate(()=>fixture.state.lines),preservedLines);
        assert.equal(await commits(),previousCommitCount);
        assert.equal(await dialog.locator(".dbl-route-item").count(),0);
        console.log("PASS manual draft release, cancellation, stale confirmation reset and protected city routes");
        await button("重新规划并取代原有全部公交线路").click();
        await button("规划设置").click();
        await dialog.getByRole("group",{name:"实测需求比重（%）",exact:true}).getByRole("button",{name:/25%/}).click();
        await dialog.getByText(/1 项待保存/).waitFor();
        await button("回到地图").click();
        assert.equal(await generate.count(),0);
        await dialog.getByRole("button",{name:/按原预览生成/}).waitFor();
        await button("重新规划并取代原有全部公交线路").click();
        await page.waitForFunction(()=>fixture.calls.filter(([name])=>["setOptions","planCityRebuild"].includes(name)).slice(-2).map(x=>x[0]).join()==="setOptions,planCityRebuild");
        await generate.waitFor();
        assert.equal(await commits(),previousCommitCount);
        await button("运营报告").click();
        await page.waitForFunction(()=>fixture.calls.filter(c=>c[0]==="watchReport").at(-1)?.[1]===true);
        await dialog.getByText("最近一次 · 420 人次", {exact:true}).waitFor();
        if(process.env.DBL_REVIEW) await page.screenshot({path:path.join(process.env.DBL_REVIEW,"01112-report.png")});
        await button("3 小时").click();
        await dialog.getByText("最近一次 · 2,600 人次", {exact:true}).waitFor();
        await button("6 小时").click();
        await dialog.getByText("最近一次 · 12,000 人次", {exact:true}).waitFor();
        assert.equal(await button("私家车出行替代").count(),0);
        await dialog.locator(".dbl-boarding-chart").press("Home");
        await dialog.locator(".dbl-boarding-chart").press("End");
        console.log("PASS boardings chart supports keyboard inspection without an empty car replacement section");
        assert.equal(await dialog.locator(".dbl-report-row").count(),0);
        await page.evaluate(()=>fixture.publish("passengerSeries",JSON.stringify({
            native:[375,420],clock:{end:12*262144,days:12,year:2024},total:12500,peak:600,peakAgo:1,
            lastDay:[2200,2600],visitors:{native:[75,120]},three:[2600],six:[12000]
        })));
        await button("45 分钟").click();
        const readout=dialog.locator(".dbl-plot-value");
        await readout.filter({hasText:"2024/12 23:15 – 2025/01 00:00"}).waitFor();
        await dialog.locator(".dbl-boarding-chart").press("Home");
        await readout.filter({hasText:"2024/12 22:30 – 23:15"}).waitFor();
        await button("实时出行").click();
        await page.waitForFunction(()=>fixture.calls.filter(c=>c[0]==="watchLiveTravel").at(-1)?.[1]===true);
        await dialog.getByText("正在读取在途人数。").waitFor();
        const liveTravel=dialog.locator(".dbl-travel-share");
        const reportTravel=(travelers,onBus,complete=true)=>page.evaluate(([travelers,onBus,complete])=>fixture.publish("liveTravel",JSON.stringify({
            travelers,onBus,complete,clock:{end:12*262144,days:12,year:2024}
        })),[travelers,onBus,complete]);
        await reportTravel(400,72);
        await liveTravel.getByText("18.0%",{exact:true}).waitFor();
        assert.equal(await dialog.getByText("累计乘车人次",{exact:true}).count(),0);
        await reportTravel(400,0);
        await liveTravel.getByText("0%",{exact:true}).waitFor();
        await reportTravel(38742,8732,false);
        await liveTravel.getByText("22.5%",{exact:true}).waitFor();
        await liveTravel.getByText("已核实车上人数",{exact:true}).waitFor();
        await reportTravel(400,0,false);
        await liveTravel.getByText("—",{exact:true}).first().waitFor();
        await reportTravel(0,0);
        await liveTravel.getByText("—",{exact:true}).waitFor();
        await reportTravel(12500,2345);
        await dialog.locator(".dbl-composition").filter({hasText:"195 人次"}).waitFor();
        await dialog.locator(".dbl-readings").filter({hasText:"+400"}).waitFor();
        assert.equal(await button("线路排行").count(),0);
        const allRanks=dialog.locator(".dbl-all-ranks");
        const waitingRanks=allRanks.locator(".dbl-rank-waiting");
        const aboardRanks=allRanks.locator(".dbl-rank-aboard");
        const lineCount=await page.evaluate(()=>fixture.rows().length);
        assert.equal(await waitingRanks.locator(".dbl-rank").count(),lineCount);
        assert.equal(await aboardRanks.locator(".dbl-rank").count(),lineCount);
        assert.equal(await allRanks.locator(".dbl-report-track").count(),2*lineCount);
        assert.ok(await allRanks.evaluate(el=>el.previousElementSibling?.classList.contains("dbl-split")));
        await waitingRanks.getByRole("button",{name:"从多到少 ↓",exact:true}).click();
        assert.equal(await waitingRanks.getByRole("button",{name:"从少到多 ↑",exact:true}).getAttribute("aria-pressed"),"true");
        await waitingRanks.locator(".dbl-rank").first().click();
        await page.waitForFunction(()=>fixture.calls.filter(c=>c[0]==="watchLiveTravel").at(-1)?.[1]===false);
        console.log("PASS game calendar rollover, passenger records, visitor split and line ranking navigation");
        await dialog.locator(".dbl-line-nav").waitFor();
        await button("线网规划").click();
        await dialog.locator(".dbl-route-item").first().click();
        await button("编辑站序").click();
        await page.waitForFunction(()=>document.activeElement.closest(".dbl-order"));
        await page.keyboard.press("Escape");
        await button("编辑站序").waitFor();
        assert.equal(await commits(),previousCommitCount);
        console.log("PASS explicit original-plan choice, save before preview, report navigation, scoped edit focus and escape");
        console.log("PASS existing transit overlay, single-line hiding, city boundary draft reset");
        console.log("PASS incremental coverage, contribution, map picking, search, edit/undo/restore, pending swap, protection, policy, automation consent and language fallback");
        await button("线路管理").click();
        await dialog.locator(".dbl-line-pick").filter({hasText:"94 路"}).click();
        const nativeSelections=()=>page.evaluate(()=>fixture.calls.filter(c=>c[0]==="selectBusLine").map(c=>JSON.parse(c[1])));
        assert.equal((await nativeSelections()).at(-1).action,"select");
        await page.evaluate(()=>{window.rejectLine=true;});
        await button("在游戏中打开 94 路").click();
        await dialog.getByText(/游戏暂未选中这条线/).waitFor();
        await page.evaluate(()=>{window.rejectLine=false;});
        await button("在游戏中打开 94 路").click();
        await dialog.waitFor({state:"detached"});
        const native=(await nativeSelections()).at(-1);
        assert.deepEqual([native.action,native.key,native.version,native.epoch],["open",22,3,2]);
        console.log("PASS native route selection and acknowledged open, protected service edits, isolated trial restrictions");
        console.log("PASS operations, cancel, live metrics, reopen, expand, append, confirm replace and direct apply for unlimited recommendations, changed count, manual subset, all candidates, opt-in shuttle, and narrow display");

        await launcher.click();
        const workspace = page.getByRole("dialog");
        const reports = [
            ["zh-HANS", "运营报告", "全市公交乘车人次"],
            ["zh-HANT", "營運報告", "全市公車搭乘人次"],
            ["en-US", "Report", "Citywide bus boardings"],
            ["de-DE", "Bericht", "Buseinstiege in der ganzen Stadt"],
            ["ru-RU", "Отчёт", "Посадки в автобусы по всему городу"],
            ["ko-KR", "보고서", "시 전체 버스 승차 건수"],
            ["ja-JP", "レポート", "市内全体のバス乗車回数"],
            ["pt-BR", "Relatório", "Embarques em ônibus na cidade"]
        ];
        for (const [locale, report, boardings] of reports) {
            await page.evaluate(lang => fixture.publish("locale", lang), locale);
            const reportTab = workspace.getByRole("button", {name:report, exact:true});
            const chart = workspace.getByRole("img", {name:boardings});
            await reportTab.waitFor();
            if (!(await workspace.locator(".dbl-report").isVisible())) await reportTab.click();
            await workspace.locator(".dbl-report-head .dbl-op-picks button").first().click();
            await chart.waitFor();
        }
        console.log("PASS report interface renders in all eight game locales");

        await page.evaluate(() => fixture.publish("locale", "en-US"));
        await workspace.locator(".dbl-nav-diagnostics").click();
        await workspace.getByRole("button", {name:"Cleanup",exact:true}).click();
        const destructiveCalls = () => page.evaluate(() => fixture.calls.filter(([name]) =>
            ["clearLines", "clearCityBusLines", "clearStops", "clearRoadsideStops"].includes(name)).length);
        const untouchedCount = await destructiveCalls();
        for (const [locale] of reports) {
            await page.evaluate(lang => fixture.publish("locale", lang), locale);
            assert.equal(await workspace.locator(".dbl-drawer").count(),1);
            assert.equal(await workspace.locator(".dbl-nav-toolsMore").count(),0);
        }
        assert.equal(await destructiveCalls(), untouchedCount);
        console.log("PASS cleanup reachable via bus management with no implicit deletion");

        await page.evaluate(({map, scenario}) => {
            fixture.publish("locale", "en-US");
            fixture.publish("previewMap", JSON.stringify(map));
            fixture.publish("previewScenario", JSON.stringify({...scenario, token:983, demand:[[0,0,100,0],[300,280,0,100],[510,240,45,55]]}));
            fixture.show({...fixture.state, status:"PreviewReady", busy:false, manualDraft:true});
        }, {map:previewMap, scenario:previewScenarios[0]});
        await workspace.getByRole("button", {name:"Plan", exact:true}).click();
        await workspace.locator("canvas").first().waitFor();
        assert.equal(await workspace.locator(".dbl-views").count(),0);
        const readMarkers=()=>page.evaluate(async () => {
            const context = document.querySelector("canvas").getContext("2d");
            const observed = [];
            const original = context.arc;
            context.arc = function(...args) {
                if (this.fillStyle === "#70dda2" || this.fillStyle === "#ffa459")
                    observed.push({color:this.fillStyle, alpha:this.globalAlpha, x:args[0], y:args[1], radius:args[2], sweep:args[4]-args[3]});
                return original.apply(this, args);
            };
            try {
                window.dispatchEvent(new Event("resize"));
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                return observed;
            } finally {
                context.arc = original;
            }
        });
        const markers=await readMarkers();
        await page.evaluate(()=>window.holdMeasurement=true);
        await workspace.locator(".dbl-route-choice").first().click();
        await workspace.getByText("Updating coverage. Showing the previous result.",{exact:true}).waitFor();
        assert.deepEqual(await readMarkers(),markers,"demand should stay in place while remeasuring");
        await page.evaluate(({scenario})=>{
            window.holdMeasurement=false;
            fixture.publish("selection",JSON.stringify({...scenario,token:983,selected:scenario.selected.slice(1),
                replace:false,demand:[[0,0,100,0],[300,280,0,100],[510,240,45,55]]}));
        },{scenario:previewScenarios[0]});
        await workspace.getByText("Updating coverage. Showing the previous result.",{exact:true}).waitFor({state:"hidden"});
        await page.evaluate(()=>{
            fixture.show({...fixture.state,status:"VehicleSelectionIncompatible",vehicleConflicts:[
                {energy:["Electricity"],depots:["North Depot"],models:["123:1"]}
            ]});
        });
        await workspace.locator(".dbl-asset").getByText("Electric Bus",{exact:true}).click();
        await workspace.getByText("North Depot · Supports electricity",{exact:true}).waitFor();
        assert.equal(await workspace.locator(".dbl-side h3").filter({hasText:"Bus models"}).count(),1);
        assert.equal(await workspace.locator(".dbl-drawer").count(),0);
        await workspace.getByRole("button",{name:"Add Electric Bus",exact:true}).click();
        await workspace.getByText("North Depot · Supports electricity",{exact:true}).waitFor({state:"hidden"});
        await page.evaluate(()=>fixture.show({...fixture.state,status:"PreviewReady",vehicleConflicts:null}));
        await workspace.getByRole("button",{name:"Plan",exact:true}).click();
        console.log("PASS retained demand during recompute and actionable depot/model recovery");
        for (const color of ["#70dda2","#ffa459"]) {
            const matching=markers.filter(mark=>mark.color===color);
            assert.ok(matching.some(mark=>mark.radius>=3&&mark.alpha>.6));
            assert.ok(matching.some(mark=>mark.alpha<.2));
            assert.ok(matching.every(mark=>mark.sweep>6));
        }
        await page.evaluate(({scenario})=>{
            const demand=Array.from({length:1811},(_,i)=>[100+i%61*6,120+Math.floor(i/61)*6,1,0]);
            fixture.publish("previewScenario",JSON.stringify({...scenario,token:985,demand,recorded:5679,covered:4799}));
        },{scenario:previewScenarios[0]});
        const dots=async()=>(await readMarkers()).filter(p=>p.alpha>.5);
        const start=await dots();
        assert.equal(start.length,1811);
        await page.evaluate(()=>fixture.show({...fixture.state,cameraRightX:0,cameraRightZ:1}));
        assert.deepEqual(await dots(),start);
        await page.evaluate(()=>fixture.show({...fixture.state,plannerRightX:0,plannerRightZ:1}));
        const locked=await dots();
        assert.notDeepEqual(locked,start);
        await page.evaluate(()=>fixture.show({...fixture.state,cameraRightX:-1,cameraRightZ:0}));
        assert.deepEqual(await dots(),locked);
        await page.evaluate(()=>fixture.show({...fixture.state,plannerRightX:1,plannerRightZ:0}));
        await workspace.locator("canvas").first().press("ArrowLeft");
        const end=await dots();
        assert.equal(end.length,start.length);
        assert.ok(end.every((p,i)=>Math.abs(p.x-start[i].x-44)<.001&&p.y===start[i].y));
        console.log("PASS 1811 fixed origins on the main network, no regrouping or camera drift, translucent circles");
        await page.keyboard.press("Escape");
        await workspace.waitFor({state:"hidden"});
        await page.locator(".dbl-launcher").click();
        await workspace.locator("canvas").first().waitFor();
        assert.deepEqual(await dots(),end,"reopening must retain pan and layers");
        console.log("PASS retained map projection across close and reopen");
        const layoutCases = [];
        await page.evaluate(() => fixture.publish("passengerSeries", JSON.stringify({native:[12000],three:[12000],six:[12000],total:1876624,clock:{end:12*262144,days:12,year:2024},visitors:{native:[1234]},peak:12500,peakAgo:58,lastDay:[12345,16543]})));
        for (const [locale, report, boardings] of reports) {
            await page.evaluate(lang => fixture.publish("locale", lang), locale);
            for (const width of [1440, 480]) {
                await page.setViewportSize({width,height:width===480?640:900});
                for (const id of ["networkHome","moreSettings","diagnostics","maintenance","report"]) {
                    const tab=workspace.locator(".dbl-nav-"+id);
                    if (await tab.getAttribute("aria-expanded")!=="true") await tab.click();
                    if (id!=="networkHome") await workspace.locator(".dbl-drawer").waitFor();
                    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
                    const check=await workspace.evaluate(dialog => {
                        const dialogRect=dialog.getBoundingClientRect();
                        const functional=Array.from(dialog.querySelectorAll(
                            ".dbl-header button, .dbl-tools button, .dbl-drawer-head button, .dbl-drawer-head h3, .dbl-commit button"
                        )).filter(el=>el.clientWidth>0 && el.clientHeight>0);
                        const clipped=functional.filter(el=>el.scrollWidth>el.clientWidth+3 &&
                            ["hidden","clip"].includes(getComputedStyle(el).overflowX)).map(el=>el.textContent.trim()||el.getAttribute("aria-label"));
                        return {inViewport:dialogRect.left>=-1 && dialogRect.right<=innerWidth+1 && dialogRect.bottom<=innerHeight+1,
                            clipped, unresolved:dialog.innerText.match(/\{[A-Za-z_]\w*\}/g)||[]};
                    });
                    assert.equal(check.inViewport,true,locale+" "+width+" "+id);
                    assert.deepEqual(check.unresolved,[],locale+" "+id+" unresolved dynamic copy");
                    layoutCases.push({locale,width,id,clipped:check.clipped});
                }
                const r=workspace.getByRole("button",{name:report,exact:true});
                if (!(await workspace.locator(".dbl-report").isVisible())) await r.click();
                await workspace.locator(".dbl-report-head .dbl-op-picks button").first().click();
                await workspace.getByRole("img",{name:boardings}).waitFor();
                const sourceNumber=(12000).toLocaleString(locale==="zh-HANS"?"zh-CN":locale==="zh-HANT"?"zh-TW":locale);
                assert.ok((await workspace.locator(".dbl-plot-value").innerText()).includes(sourceNumber),locale+" boarding number formatting");
                for(const [index,id,marker] of [[1,"records",".dbl-all-ranks"]]){
                    await workspace.locator(".dbl-report-head .dbl-op-picks button").nth(index).click();
                    await workspace.locator(marker).waitFor();
                    const clipped=await workspace.locator(".dbl-report").evaluate(report=>Array.from(report.querySelectorAll(
                        ".dbl-travel-share,.dbl-rider-group,.dbl-reading,.dbl-rank,.dbl-op-picks,.dbl-split,.dbl-report-body"
                    )).filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+3).map(el=>el.className+" "+(el.scrollWidth-el.clientWidth)));
                    layoutCases.push({locale,width,id,clipped});
                }
                await r.click();
            }
        }
        if (process.env.DBL_LQA_LAYOUT_PATH) fs.writeFileSync(process.env.DBL_LQA_LAYOUT_PATH,JSON.stringify(layoutCases,null,2));
        const clipped = layoutCases.filter(row=>row.clipped.length);
        assert.deepEqual(clipped,[],"Clipped navigation or primary controls");
        console.log("PASS "+layoutCases.length+" localized viewport checks and eight locale-specific boarding number formats");
        
        await page.evaluate(()=>{
            fixture.publish("locale","zh-HANS");
            fixture.show({...fixture.state,status:"DirectPartiallyApplied",busy:false,
                directBuildResult:{built:40,requested:42,retainedOldNetwork:true,failures:[
                    {route:3,stop:4,reason:"stopPlacementMissing"},
                    {route:14,stop:7,reason:"stopRoadUnavailable"}
                ]}});
        });
        await workspace.getByText("已生成 40 / 42 条线路",{exact:true}).waitFor();
        await workspace.getByText(/方案 3 · 第 4 站.*游戏未确认建站/).waitFor();
        await workspace.getByText("旧线网已保留。成功的新线已追加。",{exact:true}).waitFor();
        await workspace.getByRole("button",{name:"查看其余失败位置",exact:true}).click();
        await workspace.getByText(/方案 14 · 第 7 站.*原道路已不可用/).waitFor();
        console.log("PASS partial build names failed stops and explains preserved old service");
        await page.setViewportSize({width:1680,height:960});
        await page.evaluate(rows=>{
            fixture.show({...fixture.state,status:"ExistingNetwork",manualDraft:false,directBuildResult:null,pendingSwap:true});
            fixture.publish("automation",JSON.stringify({...fixture.automation(),evolution:{kind:1,trialId:45,members:[{key:22,version:3}]}}));
            fixture.publish("operations",JSON.stringify([{...rows[0],manualPolicy:true,effectiveMode:0,
                service:{...rows[0].service,count:8,hasFleetPolicy:true}},rows[1]]));
        },regularRows);
        await nav("线路管理").click();
        await dialog.locator(".dbl-dispatch").filter({hasText:"手动配车"}).getByText("实到 2 / 目标 8 辆",{exact:true}).waitFor();
        const fixedRows=await page.evaluate(()=>fixture.rows());
        await page.evaluate(([first,second])=>fixture.publish("operations",JSON.stringify([{...first,inTrial:true},second])),fixedRows);
        assert.equal(await nav("恢复自动调车").isDisabled(),true);
        await page.evaluate(rows=>fixture.publish("operations",JSON.stringify(rows)),fixedRows);
        assert.equal(await nav("恢复自动调车").isEnabled(),true);
        await nav("恢复自动调车").click();
        const restored=(await serviceCalls()).at(-1);
        assert.deepEqual([restored.action,restored.key,restored.version,restored.owned],["autoService",19,8,true]);
        await page.evaluate(rows=>{
            fixture.show({...fixture.state,pendingSwap:false});
            fixture.publish("automation",JSON.stringify({...fixture.automation(),evolution:{kind:0}}));
            fixture.publish("operations",JSON.stringify(rows));
        },regularRows);
        await dialog.locator(".dbl-dispatch").filter({hasText:"自动调车"}).getByText("实到 2 / 目标 5 辆",{exact:true}).waitFor();
        assert.equal(await nav("恢复自动调车").count(),0);
        console.log("PASS manual dispatch, restore action identifies line, actual count retained");
        await nav("自动运营").click();
        await nav("线路增减").click();
        await nav("规划新增及未覆盖需求").click();
        assert.equal(await page.evaluate(()=>JSON.parse(fixture.calls.filter(c=>c[0]==="planExtension").at(-1)[1]).limit),5);
        await page.evaluate(({scenario,map,rows})=>{
            window.holdMeasurement=true;
            const sample={...scenario,token:1005,selected:[0],limit:5};
            fixture.publish("previewMap",JSON.stringify({...map,routes:[map.routes[0]]}));
            fixture.publish("previewScenario",JSON.stringify(sample));
            fixture.publish("operations",JSON.stringify([{...rows[0],waiting:0,aboard:0,
                ops:{...rows[0].ops,low:true,coverKey:22,coverVersion:3,cover:94,mean:2,peak:8}},rows[1]]));
            fixture.show({...fixture.state,status:"PreviewReady",extensionDraft:true,manualDraft:true});
            window.mockMeasured={...sample,replace:false,baselineSkipped:0,baselineLines:7,baselineCovered:200,combinedCovered:210,
                duplicated:0,gained:10,lost:0,contributions:[{id:0,unique:10}]};
            fixture.publish("selection",JSON.stringify({...window.mockMeasured,duplicated:1}));
        },{scenario:previewScenarios[0],map:previewMap,rows:regularRows});
        const addOne=nav("追加线路 · 1");
        assert.equal(await addOne.isDisabled(),true);
        await page.evaluate(()=>fixture.publish("selection",JSON.stringify({...window.mockMeasured,gained:0})));
        assert.equal(await addOne.isDisabled(),true);
        await page.evaluate(()=>fixture.publish("selection",JSON.stringify(window.mockMeasured)));
        await addOne.waitFor();
        const appendAssets=dialog.locator(".dbl-extension-assets");
        await appendAssets.getByRole("button",{name:/^站点样式 · /}).click();
        await appendAssets.getByRole("button",{name:/^公交车型 · /}).click();
        assert.equal(await appendAssets.locator(".dbl-assets").count(),2);
        if(process.env.DBL_REVIEW) await page.screenshot({path:path.join(process.env.DBL_REVIEW,"01112-operations.png")});
        await nav("撤除本线").click();
        await nav("确认执行").click();
        const removal=(await cityCalls()).at(-1);
        assert.deepEqual([removal.action,removal.key,removal.value,removal.night],["withdrawLine",19,22,3]);
        const earlier=await commits();
        await addOne.click();
        assert.equal(await commits(),earlier);
        await nav("确认执行").click();
        const added=await page.evaluate(()=>JSON.parse(fixture.calls.filter(c=>c[0]==="applyPreview").at(-1)[1]));
        assert.deepEqual([added.addition,added.replace,added.routes,added.token],[true,false,[0],1005]);
        assert.ok(added.stopModels.length&&added.vehicleModels.length);
        console.log("PASS infill rejects duplicates and zero gain, addition keeps assets, withdrawal verifies alternative");
        await page.evaluate(({map,scenario})=>{
            const picks=[0,1,2,3,4];
            const sample={...scenario,token:1111,limit:5,selected:picks,backgroundRecommendation:true};
            fixture.publish("previewMap",JSON.stringify({...map,existingDemand:[[120,140,4,3]]}));
            fixture.publish("previewScenario",JSON.stringify(sample));
            fixture.publish("selection",JSON.stringify({...sample,replace:false,baselineSkipped:0,baselineLines:7,
                baselineCovered:200,combinedCovered:240,gained:40,lost:0,duplicated:0}));
            fixture.show({...fixture.state,status:"PreviewReady",extensionDraft:true,backgroundRecommendation:true,
                manualDraft:false,busy:false});
        },{map:previewMap,scenario:previewScenarios[0]});
        await nav("线网规划").click();
        await nav("重新规划并取代原有全部公交线路").waitFor();
        assert.equal(await dialog.locator(".dbl-side .dbl-route-item").count(),0);
        assert.equal(await dialog.locator(".dbl-compare-head").count(),0);
        assert.equal(await dialog.locator(".dbl-side .dbl-asset-shortcuts").count(),0);
        assert.equal(await dialog.getByText(/自动推荐 · 5 条补缺口候选/).count(),0);
        await nav("自动运营").click();
        await dialog.getByText("自动推荐 · 5 条补缺口候选",{exact:true}).waitFor();
        assert.equal(await dialog.locator(".dbl-infill-name").count(),5);
        assert.equal(await nav("追加线路 · 5").isEnabled(),true);
        console.log("PASS background recommendations are limited to the additions page and leave citywide rebuild manual");
        await page.evaluate(()=>{
            fixture.publish("previewScenario","{}");
            fixture.publish("selection","{}");
            fixture.show({...fixture.state,status:"ExistingNetwork",extensionDraft:false,backgroundRecommendation:false,
                cityRebuildPreview:false,manualDraft:false,busy:false});
            window.rebuildFixture=true;
            window.rebuildPicks=[0,1];
            window.holdMeasurement=false;
        });
        await nav("线网规划").click();
        const rebuild=nav("重新规划并取代原有全部公交线路");
        assert.equal(await rebuild.count(),1);
        assert.equal(await nav("重新计算预览").count(),0);
        await nav("规划设置").click();
        await nav("主要道路").click();
        await nav("回到地图").click();
        await rebuild.click();
        const review=nav("检查全市重建范围");
        await review.waitFor();
        const naming=dialog.locator(".dbl-rebuild-card .dbl-preview-naming");
        const geometry=await naming.evaluate(node=>{
            node.style.width="178px";
            const buttons=[...node.querySelectorAll("button")];
            const texts=buttons.map(button=>{
                const label=button.querySelector(".dbl-button-label").firstChild;
                const rects=[];
                for(let i=0;i<label.length;i++){
                    const range=document.createRange();
                    range.setStart(label,i);
                    range.setEnd(label,i+1);
                    rects.push(range.getBoundingClientRect().top);
                }
                return new Set(rects).size;
            });
            const tops=buttons.map(button=>button.getBoundingClientRect().top);
            node.style.removeProperty("width");
            return {texts,tops};
        });
        assert.deepEqual(geometry.texts,[1,1],"each naming label must stay on one line in a narrow sidebar");
        assert.equal(geometry.tops[0],geometry.tops[1],"both naming choices should share a row when there is room");
        await dialog.locator(".dbl-rebuild-card .dbl-baseline").getByText(/现有 250/).waitFor();
        await dialog.locator(".dbl-rebuild-card .dbl-baseline").getByText(/新增 6 趟.*失去 250 趟/).waitFor();
        await dialog.locator(".dbl-route-item").getByText("Copperfield Lane ↔ Mistwood Street",{exact:true}).waitFor();
        assert.equal(await review.isDisabled(),true);
        await nav("取消勾选无道路名的候选（1 条）").click();
        await review.click();
        await dialog.getByText("新建 1 条公交线路，替换 8 条现有公交线路和 26 个独立路边公交站点。",{exact:true}).waitFor();
        const translations = require("./localization-data.cjs").catalog(source);
        const labels = new Map(translations.rows.filter(row => row.group === "copy").map(row => [row.key, row.values]));
        for (const [index, locale] of translations.locales.entries()) {
            await page.evaluate(code => fixture.publish("locale", code), locale);
            const card = dialog.locator(".dbl-rebuild-review");
            await card.getByText(labels.get("rebuildPolicy")[index], {exact:true}).waitFor();
            const scope = labels.get("rebuildScope")[index].replace("{built}", "1").replace("{routes}", "8").replace("{stops}", "26");
            await card.getByText(scope, {exact:true}).waitFor();
            await card.getByRole("button", {name:labels.get("rebuildConfirm")[index],exact:true}).waitFor();
            assert.ok(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 3), locale+" rebuild controls overflow");
        }
        await page.evaluate(() => fixture.publish("locale", "zh-HANS"));
        console.log("PASS eight localized rebuild confirmations display scope, protected facilities and confirmation controls");
        await nav("取消").click();
        await dialog.locator('[data-dbl-route="1"] .dbl-route-choice').click();
        await dialog.locator(".dbl-rebuild-card").getByRole("button",{name:"游戏编号",exact:true}).click();
        await review.waitFor();
        await dialog.locator(".dbl-route-item").getByText("建成后由游戏分配编号",{exact:true}).first().waitFor();
        await review.click();
        await nav("确认重建").click();
        const cityCommit=await page.evaluate(()=>JSON.parse(fixture.calls.filter(c=>c[0]==="applyPreview").at(-1)[1]));
        assert.deepEqual([cityCommit.rebuildToken,cityCommit.routes,cityCommit.roadNaming],[41,[0,1],false]);
        console.log("PASS single citywide entry, saved road/number choice, one-sample old/new coverage and scope confirmation");
        assert.deepEqual(pageErrors, []);
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
