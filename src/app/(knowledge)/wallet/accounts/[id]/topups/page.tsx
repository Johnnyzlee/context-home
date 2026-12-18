import {notFound} from "next/navigation";
import {PageHeading} from "@/components/knowledge-ui";
import {TopupEntry,AccountsUnavailable} from "@/components/wallet-accounts-ui";
import {requireSession} from "@/lib/auth-server";
import {getTopups} from "@/lib/wallet-accounts";
import {WalletError} from "@/lib/wallet-format";
import {accountBack,topupsPath} from "@/lib/wallet-account-format";
import {quantLang} from "@/lib/quant-format";
export default async function TopupsPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{back?:string;page?:string}>}) {
  await requireSession("owner");const {id}=await params;const query=await searchParams;const back=accountBack(query.back);
  let account,history;try{history=await getTopups(id,Number(query.page));account=history.account;}catch(error){if(error instanceof WalletError&&["not-found","invalid-input"].includes(error.code))notFound();return <AccountsUnavailable/>;}
  return <div className="wallet-page"><PageHeading title="Account records" description="Top-ups, balance checks, spending and other account activity." actions={<a className="diary-button diary-button-primary" href={`/wallet/accounts/${id}/topups/new?${new URLSearchParams({back})}`}>Add record</a>}/>
    <div className="wallet-history-heading"><h2 lang={quantLang(account.name)} dir="auto">{account.name}</h2><a className="text-link" href={`${back}#account-${id}`}>Back to accounts</a></div>
    {history.records.length?<section className="knowledge-card wallet-history-list" aria-label="Account records"><h3 className="sr-only">Records</h3>{history.records.map(record=><TopupEntry key={record.id} record={record} back={back} page={history.page}/>)}</section>:<section className="knowledge-card wallet-empty"><h3>No records yet</h3><p>Add a top-up, balance check, spending or another record.</p></section>}
    {history.pages>1?<nav className="quant-pagination" aria-label="Records pagination">{history.page>1?<a href={topupsPath(id,back,history.page-1)}>← Previous</a>:<span/>}<span>Page {history.page} of {history.pages}</span>{history.page<history.pages?<a href={topupsPath(id,back,history.page+1)}>Next →</a>:<span/>}</nav>:null}
  </div>;
}
