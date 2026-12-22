import PdfPrinter from "pdfmake";
import fonts from "pdfmake/build/vfs_fonts.js";
import { computeComparison } from "../controllers/calculatorController.js";
import { sizeSystem } from "./sizingService.js";
import { AppError } from "../utils/AppError.js";

export function reportSnapshot(input) {
  const fail=()=>{throw new AppError("Provide complete, positive load and cost inputs.",400);};
  if(!Array.isArray(input?.appliances) || input.appliances.length>50) fail();
  const appliances=input.appliances.map(a=>{
    if(!a || ![a.power,a.hours,a.units].every(Number.isFinite) || !Number.isInteger(a.units)) fail();
    return {name:typeof a.name==="string"?a.name.trim().slice(0,100):"",power:a.power,hours:a.hours,units:a.units,days:365};
  });
  const inputs={appliances};
  for(const key of ["capex","lifespan","gridHours","gridTariff","fuelPrice","efficiency","genHours"]){
    if(input[key]===undefined) continue;
    if(!Number.isFinite(input[key]) || input[key]<0 || input[key]>1e12) fail();
    inputs[key]=input[key];
  }
  if(!Number.isInteger(inputs.lifespan) || inputs.lifespan>50 || inputs.efficiency<0.001) fail();
  const result=computeComparison(inputs);
  const {effectiveDailyKWh,peakLoadKw}=result.energy;
  if(!(effectiveDailyKWh>0)) fail();
  const sizing=sizeSystem(effectiveDailyKWh,{peakLoadKw});
  return {version:1,inputs,result,sizing};
}

const fmt=n=>Number.isFinite(n)?n.toLocaleString("en-NG",{maximumFractionDigits:2}):"—";
const money = n => Number.isFinite(n) ? "NGN " + fmt(n) : "—";
const printer = new PdfPrinter({
  Roboto: {
    normal: Buffer.from(fonts["Roboto-Regular.ttf"], "base64"),
    bold: Buffer.from(fonts["Roboto-Medium.ttf"], "base64"),
  },
});

function heading(text) {
  return {text, fontSize: 15, bold: true, color: "#07695b", margin: [0,16,0,6]};
}

function table(rows) {
  return {
    table: {
      widths: ["*", 145],
      dontBreakRows: true,
      body: rows.map(([label,value]) => [{text:label}, {text:value, alignment:"right", bold:true}]),
    },
    layout: {
      hLineColor: () => "#dce9e6", hLineWidth: () => 0.6, vLineWidth: () => 0,
      paddingTop: () => 5, paddingBottom: () => 5,
    },
  };
}

export function reportDocument({inputs:i,result:r,sizing:s,version}) {
  const {energy:e,comparison:c}=r;
  const b=s.estimatedCapex;
  const loads=i.appliances.map((a,j) => [
    (a.name || "Load "+(j+1))+" · "+a.units+" × "+a.power+" W × "+a.hours+" h",
    fmt(a.power*a.hours*a.units/1000)+" kWh",
  ]);
  const costs=[];
  if(r.grid) costs.push(["Grid · "+i.gridHours+" h/day at "+money(i.gridTariff)+"/kWh",money(r.grid.annualCost)+"/year"]);
  if(r.generator) costs.push(["Generator · "+i.genHours+" h/day at "+money(i.fuelPrice)+"/L",money(r.generator.annualCost)+"/year"]);
  costs.push(
    ["Solar · modelled annual cost",money(r.solar.annualCost)],
    ["Estimated annual savings",money(c.savingsPerYear)],
    ["Simple payback",c.paybackYears>0 ? fmt(c.paybackYears)+" years" : "No positive payback"],
    ["Net savings over "+i.lifespan+" years",Number.isFinite(c.savingsPerYear)?money(c.savingsPerYear*i.lifespan):"Unavailable"],
  );
  return {
    pageSize:"A4", pageMargins:[44,40,44,54],
    info:{title:"GridScale Africa energy report"},
    defaultStyle:{font:"Roboto",fontSize:10.5,color:"#153333",lineHeight:1.2},
    footer:(page,count)=>({
      text:"GridScale Africa   /   Energy report v"+version+"   ·   "+page+" of "+count,
      margin:[44,14],color:"#486563",fontSize:9,
    }),
    content:[
      {table:{widths:["*"],body:[[{fillColor:"#064e46",color:"white",margin:14,stack:[
        {text:"GRIDSCALE AFRICA   /   ENERGY REPORT",fontSize:10},
        {text:fmt(e.dailyKWh)+" kWh per day",fontSize:24,bold:true,margin:[0,6]},
        fmt(e.annualKWh)+" kWh per year · "+fmt(e.peakLoadKw)+" kW connected load",
      ]}]]},layout:"noBorders"},
      heading("Daily appliance demand"),table(loads),
      {text:"Assumes daily use for 365 days. Connected load assumes all listed devices run together.",margin:[0,8],color:"#486563"},
      {unbreakable:true,stack:[
        heading("Energy costs and returns"),table(costs),
        {text:"Projection uses your "+money(i.capex)+" upfront budget spread over the system life and constant annual savings. Excludes financing, inflation and future replacement costs.",margin:[0,10]},
      ]},
      {...heading("Preliminary solar design"),pageBreak:"before"},
      table([
        ["Solar array",s.panels.label],["Battery storage",s.battery.label],
        ["Inverter",s.inverter.ratingKw>=e.peakLoadKw*1.875 ? s.inverter.label : "Specialist sizing required"],
      ]),
      {text:"At an average load of "+fmt(e.dailyKWh/24)+" kW, estimated battery runtime is "+fmt(s.battery.totalKwh*0.8*0.8*24/e.dailyKWh)+" hours assuming 80% usable capacity and 80% delivery efficiency.",margin:[0,12]},
      "Design demand is "+fmt(e.effectiveDailyKWh)+" kWh/day including system losses. Assumes "+s.irradiance.peakSunHours+" peak sun hours per day. Local shade, seasonal weather and surge loads can change the result.",
      heading("Indicative equipment budget"),
      table([["Panels",b.panelCost],["Storage",b.batteryCost],["Inverter allowance",b.inverterCost],
        ["Mounting, wiring and protection",b.bosCost],["Installation",b.installationCost],["Benchmark total",b.total]]
        .map(([label,value])=>[label,money(value)])),
      {text:"These benchmark prices are independent of your comparison budget. Obtain current supplier quotations and rerun the comparison with the confirmed price.",margin:[0,12]},
      "Arrange a site survey with a qualified installer to verify roof area, peak loads, protection, equipment ratings and electrical design before purchase.",
    ],
  };
}

export async function makeReport(snapshot) {
  const doc = printer.createPdfKitDocument(reportDocument(snapshot));
  return new Promise((resolve,reject) => {
    const chunks = [];
    doc.on("data",chunk=>chunks.push(chunk));
    doc.once("error",reject);
    doc.once("end",()=>resolve(Buffer.concat(chunks)));
    doc.end();
  });
}
