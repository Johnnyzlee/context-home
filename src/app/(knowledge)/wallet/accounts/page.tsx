import {PageHeading} from "@/components/knowledge-ui";
import {AccountEntry,AccountsUnavailable} from "@/components/wallet-accounts-ui";
import {requireSession} from "@/lib/auth-server";
import {getAccounts,getTopupPreviews} from "@/lib/wallet-accounts";
import {accountBack} from "@/lib/wallet-account-format";
export default async function AccountsPage({searchParams}:{searchParams:Promise<{q?:string;page?:string;error?:string}>}) {
  await requireSession("owner");const params=await searchParams;const q=typeof params.q==="string"?params.q.trim().slice(0,200):"";
  let data,topups;try{data=await getAccounts({q,page:Number(params.page)});topups=await getTopupPreviews(data.accounts.map(a=>a.id));}catch{return <AccountsUnavailable/>;}
  const href=(page:number)=>accountBack(`/wallet/accounts?${new URLSearchParams({...(q?{q}:{}),page:String(page)})}`);const back=href(data.page);
  return <div className="wallet-page"><PageHeading title="Balances" description="Keep balances and account records together." actions={<a className="diary-button diary-button-primary" href={`/wallet/accounts/new?${new URLSearchParams({back})}`}>Add account</a>}/>
    <p className="diary-field-help">Balances reflect your last confirmation. Spending and provider balances are not synced automatically.</p>
    {params.error?<p className="diary-inline-error" role="alert">The change could not be saved. Review your inputs or refresh a stale record.</p>:null}
    <form method="get" action="/wallet/accounts" className="wallet-search"><label className="diary-field"><span>Search accounts</span><input type="search" name="q" maxLength={200} defaultValue={q} placeholder="Name or account number"/></label><button className="diary-button diary-button-secondary" type="submit">Search</button>{q?<a className="text-link" href="/wallet/accounts">Clear</a>:null}</form>
    {data.accounts.length?<div className="wallet-list"><div className="wallet-row wallet-account-row wallet-list-heading" aria-hidden="true"><span>Name</span><span>Balance</span><span>Balance checked on</span><span/></div>{data.accounts.map(record=><AccountEntry key={record.id} record={record} back={back} topups={topups.filter(t=>t.account_id===record.id)}/>)}</div>:<section className="knowledge-card wallet-empty"><h2>{q?"No matching accounts":"No accounts yet"}</h2><p>{q?"Try another name or account number.":"Add an account to track its balance and activity."}</p></section>}
    {data.pages>1?<nav className="quant-pagination" aria-label="Balances pagination">{data.page>1?<a href={href(data.page-1)}>← Previous</a>:<span/>}<span>Page {data.page} of {data.pages}</span>{data.page<data.pages?<a href={href(data.page+1)}>Next →</a>:<span/>}</nav>:null}
  </div>;
}
