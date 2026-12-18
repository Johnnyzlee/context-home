import "server-only";
import { ChevronDown } from "lucide-react";
import { walletFormAction } from "@/app/(knowledge)/wallet/actions";
import { WalletSubmit } from "@/components/wallet-controls";
import { WalletHistoryPreview } from "@/components/wallet-history-ui";
import { subscriptionDateNotice, subscriptionPrice } from "@/lib/wallet-format";
import { quantLang } from "@/lib/quant-format";
import type { Subscription, SubscriptionHistory } from "@/lib/wallet";

function Text({value}:{value:string}) { return <span lang={quantLang(value)} dir="auto">{value || "—"}</span>; }
function Hidden({name,value}:{name:string;value:string|number}) { return <input type="hidden" name={name} value={value}/>; }
function Input({name,label,value="",required=false,max=160,type="text"}:{name:string;label:string;value?:string;required?:boolean;max?:number;type?:string}) {
  return <label className="diary-field"><span>{label}{required ? " *" : ""}</span><input name={name} type={type} defaultValue={value} required={required} maxLength={max} dir="auto"/></label>;
}
export function SubscriptionForm({record,back}:{record?:Subscription;back:string}) {
  const renew = record?.auto_renew == null ? "" : record.auto_renew ? "yes" : "no";
  const cycle = record?.billing_interval == null ? "" : record.billing_interval === 1 && record.billing_unit === "month" ? "monthly" : record.billing_interval === 1 && record.billing_unit === "year" ? "yearly" : "custom";
  return <form action={walletFormAction} className="diary-form wallet-form">
    <Hidden name="operation" value="save"/><Hidden name="back" value={back}/><Hidden name="date_kind" value={renew}/>
    {record ? <><Hidden name="id" value={record.id}/><Hidden name="revision" value={record.revision}/></> : null}
    <p className="diary-field-help">Only the service name is required. Leave unknown details empty and complete them later.</p>
    <div className="wallet-form-grid"><Input name="service" label="Service" value={record?.service} required/><Input name="plan" label="Plan" value={record?.plan}/></div>
    <fieldset className="wallet-price-fields"><legend>Price</legend>
      <div className="wallet-price-grid">
        <label className="diary-field"><span>Amount</span><input name="amount" type="number" min="0" max="9999999999.9999" step="0.0001" defaultValue={record?.amount ?? ""}/></label>
        <label className="diary-field"><span>Currency</span><input name="currency" list="wallet-currencies" maxLength={3} pattern="[A-Za-z]{3}" placeholder="e.g. USD" defaultValue={record?.currency ?? ""}/><datalist id="wallet-currencies">{["CNY","HKD","USD","EUR","GBP","JPY","SGD","AUD","CAD","CHF",...Intl.supportedValuesOf("currency").filter(c=>!["CNY","HKD","USD","EUR","GBP","JPY","SGD","AUD","CAD","CHF"].includes(c))].map(c=><option key={c} value={c}/>)}</datalist></label>
        <label className="diary-field"><span>Billing cycle</span><select name="cycle" defaultValue={cycle}><option value="">Not recorded</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="custom">Custom</option></select></label>
      </div>
      <div className="wallet-custom-cycle wallet-form-grid"><label className="diary-field"><span>Every</span><input name="interval" type="number" min="1" max="999" step="1" defaultValue={record?.billing_interval ?? 1}/></label><label className="diary-field"><span>Unit</span><select name="unit" defaultValue={record?.billing_unit ?? "month"}><option value="day">Days</option><option value="week">Weeks</option><option value="month">Months</option><option value="year">Years</option></select></label></div>
      <p className="diary-field-help">Enter amount and currency together, or leave both empty. The billing cycle can be recorded separately. Enter 0 for a free subscription.</p>
    </fieldset>
    <Input name="account" label="Account" value={record?.account} max={320}/>
    <div className="wallet-form-grid">
      <label className="diary-field"><span>Auto-renew</span><select name="auto_renew" defaultValue={renew}><option value="">Not recorded</option><option value="yes">Yes</option><option value="no">No</option></select></label>
      <label className="diary-field"><span data-date-label>{renew === "yes" ? "Next billing date" : "Service end date"}</span><input name="date" type="date" min="1900-01-01" max="2100-12-31" defaultValue={record?.date ?? ""}/><small className="diary-field-help" data-date-help>{renew === "yes" ? "The next expected charge. Update this date manually after billing." : renew === "no" ? "The last day you can use this subscription, including this date." : "If known, record the current service end date. This does not imply that auto-renew is off."}</small></label>
    </div>
    <Input name="payment_method" label="Payment method" value={record?.payment_method} max={300}/>
    <Input name="manage_url" label="Manage URL" type="url" value={record?.manage_url} max={2000}/>
    <label className="diary-field"><span>Notes</span><textarea name="notes" rows={5} maxLength={5000} defaultValue={record?.notes ?? ""} lang={quantLang(record?.notes ?? "")} dir="auto"/></label>
    <div className="wallet-actions"><WalletSubmit/><a className="diary-button diary-button-secondary" href={back}>Cancel</a></div>
  </form>;
}
export function SubscriptionEntry({record,back,today,history}:{record:Subscription;back:string;today:string;history:SubscriptionHistory[]}) {
  const notice = subscriptionDateNotice(record.auto_renew, record.date, today);
  return <details className="wallet-entry" id={`subscription-${record.id}`}>
    <summary className="wallet-row">
      <span className="wallet-service"><strong><Text value={record.service}/></strong>{record.plan ? <small><Text value={record.plan}/></small> : null}{record.auto_renew === null || !record.date || record.amount === null || record.billing_interval === null ? <small>Details incomplete</small> : null}</span>
      <span data-label="Price">{subscriptionPrice(record)}</span>
      <span data-label="Auto-renew"><span className="wallet-renew">{record.auto_renew === null ? "Not recorded" : record.auto_renew ? "On" : "Off"}</span></span>
      <span className="wallet-date"><small>{record.auto_renew ? "Next billing" : "Ends on"}</small>{record.date ? <time dateTime={record.date}>{record.date}</time> : <span>Not recorded</span>}{notice ? <small className="wallet-date-notice">{notice}</small> : null}</span>
      <ChevronDown className="wallet-chevron" aria-hidden="true"/>
    </summary>
    <div className="wallet-entry-body">
      <dl className="wallet-facts"><div><dt>Account</dt><dd><Text value={record.account}/></dd></div><div><dt>Payment method</dt><dd><Text value={record.payment_method}/></dd></div><div><dt>Management</dt><dd>{record.manage_url ? <a className="text-link wallet-manage-link" href={record.manage_url} target="_blank" rel="noopener noreferrer">{record.manage_url}</a> : "—"}</dd></div></dl>
      {record.notes ? <div className="wallet-notes"><h3>Notes</h3><p><Text value={record.notes}/></p></div> : null}
      <WalletHistoryPreview subscriptionId={record.id} records={history} back={back}/>
      <div className="wallet-actions"><a className="diary-button diary-button-secondary" href={`/wallet/${record.id}/edit?back=${encodeURIComponent(back)}`}>Edit</a>
        <form action={walletFormAction}><Hidden name="operation" value="delete"/><Hidden name="id" value={record.id}/><Hidden name="revision" value={record.revision}/><Hidden name="child_revision" value={record.child_revision}/><Hidden name="back" value={back}/><WalletSubmit deleting/></form>
      </div>
    </div>
  </details>;
}
export function WalletUnavailable() { return <section className="knowledge-card wallet-empty"><h2>Subscriptions are unavailable</h2><p>Storage could not be reached. Please try again later.</p></section>; }
