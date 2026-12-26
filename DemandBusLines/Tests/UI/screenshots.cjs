const fs = require("node:fs");
const path = require("node:path");

async function captureReleaseScreenshots(page, output, replayFile) {
    const replay = JSON.parse(fs.readFileSync(replayFile,"utf8").replace(/^\uFEFF/,""));
    const preview = replay.scenarios[0];
    const routeMap = {
        roads: replay.roads.map(road=>[...road.a,...road.b]),
        routes: replay.lines.map(line=>({
            id:line.id, points:line.points.flat(), Connector:line.trunk, Feeder:line.feeder, Express:line.express,
            cycleMeters:line.points.reduce((distance,[x,z],i)=>i?distance+Math.hypot(x-line.points[i-1][0],z-line.points[i-1][1]):0,0),
            stops:line.stops.map(([x,z])=>({x,z,name:""}))
        }))
    };
    fs.mkdirSync(output,{recursive:true});
    await page.setViewportSize({width:1760,height:1056});
    await page.evaluate(({routeMap, preview})=>{
        window.holdMeasurement=true;
        fixture.publish("locale","en-US");
        fixture.publish("available",true);
        fixture.publish("previewMap",JSON.stringify(routeMap));
        const scenario={
            token:1,limit:0,selected:preview.selected,demand:preview.demand,recorded:preview.recorded,
            covered:preview.covered,weighted:preview.weighted,pairs:preview.routablePairs,coveredPairs:preview.coveredPairs,
            day:225,night:181,roadNaming:false
        };
        fixture.publish("previewScenario",JSON.stringify(scenario));
        fixture.publish("selection",JSON.stringify({...scenario,replace:true,baselineLines:0,baselineSkipped:0,
            retainedLines:0,baselineCovered:0,combinedCovered:scenario.covered,gained:scenario.covered,lost:0,availableSlots:250}));
        fixture.show({...fixture.state,status:"PreviewReady",lines:0,removableLines:0,busy:false,
            manualDraft:true,cityRebuildPreview:true});
    },{routeMap,preview});
    await page.getByRole("button",{name:"Bus network",exact:true}).click();
    const dialog=page.getByRole("dialog");
    const tab=id=>dialog.locator(".dbl-nav-"+id);
    async function save(name) {
        await page.evaluate(async()=>{
            await document.fonts.ready;
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        });
        await dialog.screenshot({path:path.join(output,name),animations:"disabled",caret:"hide"});
    }
    await dialog.locator("canvas").waitFor();
    await save("01-Network.png");
    await dialog.locator(".dbl-route-item").first().click();
    await dialog.locator(".dbl-preview-route-details").waitFor();
    await save("02-Single-Line.png");
    await dialog.getByRole("button",{name:"Show all lines",exact:true}).click();
    await page.evaluate(()=>{
        const [managed,handMade]=fixture.rows();
        fixture.publish("operations",JSON.stringify([
            {...managed,name:"Copperfield Lane ↔ Mistwood Street",status:"inService",waiting:48,vehicles:6,
                dynamicTarget:8,service:{...managed.service,count:8},aboard:142},
            {...handMade,name:"Harbour Shuttle",vehicles:3,waiting:12,aboard:31},
            {...managed,key:25,version:1,number:12,name:"Park Avenue ↔ Central Station",status:"inService",
                vehicles:4,dynamicTarget:5,waiting:26,aboard:76},
            {...managed,key:26,version:1,number:15,name:"Riverside Loop",status:"inService",
                vehicles:3,dynamicTarget:3,waiting:5,aboard:19}
        ]));
        fixture.show({...fixture.state,status:"ExistingNetwork",lines:4,cityRebuildPreview:false,manualDraft:false});
    });
    await tab("diagnostics").click();
    await dialog.getByRole("button",{name:"Fleet & fares",exact:true}).click();
    await save("03-Fleet-and-Fares.png");
    await page.evaluate(()=>{
        const native=[188,140,94,73,66,79,115,240,426,540,470,386,345,298,322,353,411,328,264,196,155,144,120,102,
            142,215,281,362,488,561,512,452];
        const group=size=>Array.from({length:native.length/size},(_,i)=>
            native.slice(i*size,(i+1)*size).reduce((total,value)=>total+value,0));
        const clock={end:12*262144,days:12,year:2024};
        fixture.publish("passengerSeries",JSON.stringify({native,three:group(4),six:group(8),clock,
            lastDay:[7451,8410],peak:561,peakAgo:2,visitors:{native:native.map(n=>Math.round(n*.18))}}));
        fixture.publish("liveTravel",JSON.stringify({travelers:2180,onBus:268,complete:true,clock}));
    });
    await tab("report").click();
    await dialog.getByRole("img",{name:"Citywide bus boardings"}).waitFor();
    await save("04-Boarding-Trends.png");
    await dialog.getByRole("button",{name:"Live travel",exact:true}).click();
    await dialog.locator(".dbl-all-ranks").waitFor();
    await save("07-Live-Travel.png");
    await page.evaluate(()=>fixture.publish("hubChoices",JSON.stringify([
        {id:"20:1:rail",kind:"rail",name:"Central Station",x:140,z:250},
        {id:"21:1:port",kind:"port",name:"Harbour Terminal",x:1047,z:-3623},
        {id:"22:1:airport",kind:"airport",name:"Rexford International",x:6167,z:-3362}
    ])));
    await tab("networkHome").click();
    await dialog.getByRole("button",{name:"Shuttles",exact:true}).click();
    await dialog.locator(".dbl-asset").last().click();
    await save("05-Hub-Shuttles.png");
    await page.evaluate(()=>fixture.show({...fixture.state,status:"PreviewReady",lines:0,manualDraft:true,cityRebuildPreview:true}));
    await tab("networkHome").click();
    await page.evaluate(()=>fixture.publish("vehicleModels",JSON.stringify([
        {id:"122:1",name:"Standard Bus"},{id:"123:1",name:"Battery Electric Bus"},
        {id:"124:1",name:"Community Low-floor Bus",subscribed:true,package:"Example vehicle pack"},{id:"125:1",name:"City Shuttle"}
    ])));
    await dialog.locator(".dbl-asset-shortcuts button").nth(1).click();
    await dialog.getByRole("button",{name:"City Shuttle",exact:true}).click();
    await save("06-Asset-Selection.png");
}

module.exports = { captureReleaseScreenshots };
