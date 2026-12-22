import puppeteer from "puppeteer";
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
const money=n=>Number.isFinite(n)?"₦"+fmt(n):"—";
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
export function reportHtml({inputs:i,result:r,sizing:s,version}) {
  const {energy:e,comparison:c}=r;
  const b=s.estimatedCapex;
  const row=(a,v)=>`<tr><td>${a}</td><td>${v}</td></tr>`;
  return `<!doctype html><html><meta charset="utf-8"><style>
  body{font:14px/1.55 Arial,sans-serif;color:#153333}header{background:#064e46;color:white;padding:24px;border-radius:14px}
  h1{margin:5px 0}h2{color:#07695b;margin-top:24px}table{width:100%;border-collapse:collapse}
  td{padding:7px 0;border-bottom:1px solid #deeae7;overflow-wrap:anywhere}td:last-child{text-align:right}
  tr{break-inside:avoid}small{color:#486563}section{break-before:page}</style>
  <header>GRIDSCALE AFRICA · ENERGY REPORT V${version}<h1>${fmt(e.dailyKWh)} kWh per day</h1>
  ${fmt(e.annualKWh)} kWh per year · ${fmt(e.peakLoadKw)} kW connected load</header>
  <h2>Daily appliance demand</h2><table>
  ${i.appliances.map((a,j)=>row(escape(a.name||"Load "+(j+1))+" · "+a.units+" × "+a.power+" W × "+a.hours+" h",fmt(a.power*a.hours*a.units/1000)+" kWh")).join("")}
  </table><small>Assumes daily use for 365 days. The connected load assumes all listed devices run together.</small>
  <h2>Energy costs and returns</h2><table>
  ${r.grid?row("Grid · "+i.gridHours+" h/day at "+money(i.gridTariff)+"/kWh",money(r.grid.annualCost)+"/year"):""}
  ${r.generator?row("Generator · "+i.genHours+" h/day at "+money(i.fuelPrice)+"/L",money(r.generator.annualCost)+"/year"):""}
  ${row("Solar · modelled annual cost",money(r.solar.annualCost))}
  ${row("Estimated annual savings",money(c.savingsPerYear))}
  ${row("Simple payback",c.paybackYears>0?fmt(c.paybackYears)+" years":"No positive payback")}
  ${row("Net savings over "+i.lifespan+" years",Number.isFinite(c.savingsPerYear)?money(c.savingsPerYear*i.lifespan):"Unavailable")}
  </table><p>Projection uses your ${money(i.capex)} upfront budget spread over the system life and constant annual savings. Excludes financing, inflation and future replacement costs.</p>
  <section><h2>Preliminary solar design</h2><p>${s.panels.label} · ${s.battery.label}</p>
  <p>${s.inverter.ratingKw>=e.peakLoadKw*1.875?s.inverter.label:"Inverter requires specialist sizing beyond this estimate."}</p>
  <p>At the average load of ${fmt(e.dailyKWh/24)} kW, estimated battery runtime is ${fmt(s.battery.totalKwh*0.8*0.8*24/e.dailyKWh)} hours assuming 80% usable capacity and 80% delivery efficiency.</p>
  <p>Design demand ${fmt(e.effectiveDailyKWh)} kWh/day including system losses. Assumes ${s.irradiance.peakSunHours} peak sun hours per day. Local shade, seasonal weather and surge loads can change the result.</p>
  <h2>Indicative equipment budget</h2><table>
  ${[["Panels",b.panelCost],["Storage",b.batteryCost],["Inverter allowance",b.inverterCost],["Mounting, wiring and protection",b.bosCost],["Installation",b.installationCost],["Benchmark total",b.total]].map(([k,v])=>row(k,money(v))).join("")}
  </table><p>These benchmark prices are independent of your comparison budget. Obtain current supplier quotations and rerun the comparison with the confirmed price.</p>
  <p>Arrange a site survey with a qualified installer to verify roof area, peak loads, protection, equipment ratings and electrical design before purchase.</p></section></html>`;
}

export async function makeReport(snapshot) {
  const browser=await puppeteer.launch({headless:true,pipe:true,timeout:90000,executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || undefined});
  try {
    const page=await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setOfflineMode(true);
    await page.setContent(reportHtml(snapshot));
    return Buffer.from(await page.pdf({format:"A4",printBackground:true,margin:{top:"16mm",bottom:"16mm",left:"16mm",right:"16mm"}}));
  } finally {await browser.close();}
}
