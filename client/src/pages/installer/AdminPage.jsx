import {useEffect,useState} from "react";
import {adminApi} from "../../services/installerApi";
import {Badge,Button,Card,Input,PageHeader,Select,Tabs} from "../../components/installer/ui";
import {formatNaira} from "../../utils/formatters";
import {Queue} from "./VerificationPage";

const money=kobo=>kobo==null?"—":formatNaira(kobo/100);
const time=value=>value?new Date(value).toLocaleString("en-GB",{
  timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short",
}):"—";
const labels={overview:"Overview",customers:"Customers",transactions:"Transactions",deliveries:"Report delivery",
  complaints:"Complaints",review:"Installer review"};
const statusTone={paid:"success",failed:"danger",unconfirmed:"warning"};

function Breakdown({title,values}){
  return <Card>
    <h2 className="ui-title">{title}</h2>
    <dl className="mt-3 divide-y divide-slate-100">
      {Object.entries(values).map(([label,value])=>
        <div key={label} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
          <dt className="text-slate-600">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd>
        </div>)}
    </dl>
  </Card>;
}

function Overview({data:d,open}){
  const {plans,leads,quotes}=d;
  return <div className="space-y-5">
    <div className="grid gap-4 sm:grid-cols-3">
      {[["Gross payments",d.gross],["This month",d.month],["Monthly plan value",d.mrr]].map(([title,value],i)=>
        <div key={title} className={"rounded-2xl p-5 "+(i?"border border-slate-200 bg-white":"bg-teal-950 text-white")}>
          <p className="text-sm">{title}</p>
          <strong className="mt-2 block break-all text-2xl tabular-nums">{money(value)}</strong>
        </div>)}
    </div>
    <p className="ui-caption">Gross payments include all recorded successes, including any test payments, before fees and refunds.
      Monthly plan value estimates one month at current prices for active paid workspaces.</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[[d.complaints,"Open complaints","complaints"],[d.deliveries,"Reports awaiting delivery","deliveries"],
        [d.failures,"Failed payments","transactions","failed"],
        ...(d.reviewer?[[d.review,"Awaiting review","review"]]:[[d.unconfirmed,"Unconfirmed checkouts","transactions","unconfirmed"]])
      ].map(([count,title,section,filter])=>
        <button key={title} className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 text-left text-sm hover:border-teal-600 hover:bg-teal-50"
          onClick={()=>open(section,filter)}>{title}<Badge tone={count?"warning":"neutral"}>{count}</Badge></button>)}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Breakdown title="Payment breakdown" values={{"Installer plans":money(d.subscriptions),"Energy reports":money(d.reports),
        "Quote comparisons":money(d.comparisons),"Unconfirmed checkouts":d.unconfirmed}}/>
      <Breakdown title="Installer workspaces" values={{"Active trials":plans.trial,"Solo":plans.solo,"Team":plans.team,
        "Eligible for leads":plans.eligible,"Suspended":plans.suspended}}/>
      <Breakdown title="Local introductions" values={{"Consented enquiries":leads.total,"Open":leads.open,
        "Assigned":leads.claimed,"Contacted":leads.contacted,"Converted to customer":leads.converted,
        "Closed after timeout":leads.expired,"Failed alerts":d.alerts}}/>
      <Breakdown title="Quotation comparisons" values={{"Requests":quotes.total,"Submitted quotes":quotes.offers,
        "Paid comparisons":quotes.paid,"Installer selected":quotes.selected,"Cancelled requests":quotes.cancelled}}/>
    </div>
  </div>;
}

function Complaint({row,reviewer,reload}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [review,setReview]=useState(false);
  async function resolve(e){
    e.preventDefault();
    const notes=new FormData(e.currentTarget).get("resolution");
    setBusy(true);
    try{await adminApi.resolve(row.id,notes);reload();}
    catch(err){setError(err.response?.data?.error || "Could not save the resolution.");setBusy(false);}
  }
  return <article className="space-y-3 border-t border-slate-200 py-5 wrap-anywhere">
    <div className="flex flex-wrap justify-between gap-2">
      <strong>{row.email}</strong><span className="ui-caption">{time(row.created_at)}</span>
    </div>
    <p className="ui-caption">{row.subject}</p>
    <p className="whitespace-pre-wrap">{row.message}</p>
    {row.workspace_id && <p>{row.business || row.workspace_id} · {row.verification}</p>}
    {row.resolved_at?<p className="rounded-lg bg-teal-50 p-3">Resolved {time(row.resolved_at)} · {row.resolution}</p>:<>
      {row.verification==="approved" && reviewer &&
        <Button variant="secondary" onClick={()=>setReview(!review)}>{review?"Hide installer":"Review linked installer"}</Button>}
      {review && <Queue workspace={row.workspace_id} onDecision={reload}/>}
      <form onSubmit={resolve} className="space-y-3">
        <Input label="Internal resolution" name="resolution" required minLength={3} maxLength={1000}
          hint="Record the action taken. These notes stay private."/>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy} type="submit">Resolve complaint</Button>
      </form>
    </>}
  </article>;
}

function Payment({row}){
  return <article className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 py-4">
    <div className="min-w-0 space-y-1 wrap-anywhere">
      <p className="font-semibold">{row.email || "Unmatched invoice"}</p>
      <p className="text-sm"><span className="capitalize">{row.product}</span>{row.renewal?" renewal":""} · {time(row.occurred_at)}</p>
      <p className="ui-caption">{row.reference}</p>
    </div>
    <div className="flex items-center gap-3">
      <strong>{money(row.amount)}</strong><Badge tone={statusTone[row.status]}>{row.status}</Badge>
    </div>
  </article>;
}

function Records({section,initialFilter,reviewer,refresh}){
  const [params,setParams]=useState({section,page:0,filter:initialFilter,search:""});
  const [result,setResult]=useState(null);
  const [customer,setCustomer]=useState(null);
  const {filter,page}=params;
  function update(patch={}){
    setResult(null);
    setParams({...params,...patch});
  }
  useEffect(()=>{
    let active=true;
    adminApi.records(params).then(r=>{if(active)setResult(r.data);}).catch(()=>{if(active)setResult(false);});
    return ()=>{active=false;};
  },[params]);
  const transactions=section==="transactions";
  const complaints=section==="complaints";
  const reload=()=>{update({page:0});refresh();};
  return <Card className="min-w-0 space-y-4">
    <h2 className="ui-title wrap-anywhere">{customer?customer.name+" · "+customer.email:labels[section]}</h2>
    {customer?<Button variant="secondary" onClick={()=>{setCustomer(null);update({section,page:0,consumer:undefined,search:""});}}>Back to customers</Button>:
      <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{
        e.preventDefault();
        update({page:0,search:new FormData(e.currentTarget).get("search")});
      }}>
        <Input label={transactions?"Exact email or reference":"Exact email"} name="search" type="search" maxLength={254} defaultValue={params.search}/>
        {(transactions || complaints) && <Select label="Status" value={filter} onChange={e=>update({filter:e.target.value,page:0})}>
          {transactions?<><option value="">All transactions</option><option value="paid">Paid</option>
            <option value="failed">Failed</option><option value="unconfirmed">Unconfirmed</option></>:
            <><option value="">Open</option><option value="resolved">Resolved</option></>}
        </Select>}
        <Button type="submit">Search</Button>
      </form>}
    {section==="deliveries" && <p className="ui-caption">Paid reports with a failed attempt or no email acceptance after five minutes. The worker retries automatically.</p>}
    {transactions && <p className="ui-caption">Failed invoices remain in history even after a later successful payment. Unconfirmed includes abandoned checkouts.</p>}
    {result===null?<p role="status">Loading…</p>:result===false?<Button onClick={()=>update()}>Retry loading records</Button>:<>
      {!result.rows.length && <p>No matching records.</p>}
      {result.rows.map(row=>{
        if(params.section==="transactions") return <Payment key={row.reference} row={row}/>;
        if(complaints) return <Complaint key={row.id} row={row} reviewer={reviewer} reload={reload}/>;
        if(section==="customers") return <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 py-3">
          <div className="wrap-anywhere"><strong>{row.name}</strong><p>{row.email}</p></div>
          <Button variant="secondary" onClick={()=>{setCustomer(row);update({section:"transactions",consumer:row.id,page:0,search:""});}}>Payment history</Button>
        </article>;
        return <article key={row.reference} className="space-y-2 border-t border-slate-200 py-4 wrap-anywhere">
          <strong>{row.email}</strong> <Badge tone={row.failed_at?"danger":"warning"}>{row.failure_stage || "Delayed"}</Badge>
          <p className="ui-caption">{row.reference}</p>
          <p className="text-sm">Paid {time(row.paid_at)} · Last failure {time(row.failed_at)} · Retry due {time(row.retry_at)}</p>
        </article>;
      })}
      {(page>0 || result.more) && <div className="flex items-center gap-4">
        <Button variant="secondary" disabled={!page} onClick={()=>update({page:page-1})}>Previous</Button>
        Page {page+1}
        <Button variant="secondary" disabled={!result.more} onClick={()=>update({page:page+1})}>Next</Button>
      </div>}
    </>}
  </Card>;
}

export default function AdminPage(){
  const [data,setData]=useState(null);
  const [revision,setRevision]=useState(0);
  const [refreshKey,setRefreshKey]=useState(0);
  const [view,setView]=useState({section:"overview"});
  useEffect(()=>{
    let active=true;
    adminApi.overview().then(r=>{if(active)setData(r.data);})
      .catch(e=>{if(active)setData(e.response?.status===403?"denied":false);});
    return ()=>{active=false;};
  },[revision]);
  const refresh=()=>setRevision(n=>n+1);
  if(data===null) return <p role="status">Loading administration…</p>;
  if(data==="denied") return <p role="alert">Platform administrator access required.</p>;
  if(!data) return <Button onClick={refresh}>Retry loading administration</Button>;
  function open(section,filter=""){setView({section,filter});}
  const items=Object.entries(labels).filter(([id])=>id!=="review" || data.reviewer).map(([id,label])=>({
    id,label,content:id!==view.section?null:id==="overview"?<Overview data={data} open={open}/>:
      id==="review"?<Queue key={refreshKey} onDecision={refresh}/>:
        <Records key={refreshKey} section={id} initialFilter={view.filter} reviewer={data.reviewer} refresh={refresh}/>,
  }));
  return <div className="mx-auto min-w-0 max-w-6xl space-y-5">
    <PageHeader title="Platform administration" description="GridScale Africa · All times in WAT"
      action={<Button variant="secondary" onClick={()=>{setRefreshKey(n=>n+1);refresh();}}>Refresh</Button>}/>
    <Tabs label="Administration" items={items} value={view.section} onChange={open}/>
  </div>;
}
