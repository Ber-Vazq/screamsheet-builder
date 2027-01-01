import type { Artifact } from "@shared/artifact";
import type { Block, TwoColumnSlot } from "@shared/schema";
import { sections } from "@shared/documentPages";

type Expand=(src:string)=>void;
function Slot({ value,expand }: { value: TwoColumnSlot;expand:Expand }) {
  if (value.kind === "text") return <p>{value.content}</p>;
  return <figure>
    {value.src && <button className="cursor-zoom-in" onClick={()=>expand(value.src)}><img loading="lazy" className="max-w-full" src={value.src} alt={value.caption || "Handout image"} /></button>}
    {value.caption && <figcaption className="text-base text-muted-foreground">{value.caption}</figcaption>}
  </figure>;
}

function Section({ block: b,expand }: { block: Block;expand:Expand }) {
  switch (b.type) {
    case "headline": return <h2 className="text-2xl font-bold leading-tight">{b.text}</h2>;
    case "byline": return <p className="text-base text-muted-foreground">{[b.author,b.dateline].filter(Boolean).join(" · ")}</p>;
    case "paragraph": return <p>{b.text}</p>;
    case "image": return <Slot expand={expand} value={{kind:"image",src:b.src,caption:b.caption}} />;
    case "two-column": return <section className="space-y-4"><Slot expand={expand} value={b.left} /><Slot expand={expand} value={b.right} /></section>;
    case "pullquote": return <blockquote className="border-l-2 border-primary pl-4">{b.text}<footer>{b.attribution}</footer></blockquote>;
    case "ad": return <aside>{b.bgImage && <img src={b.bgImage} alt="Advertisement" />}<p>{b.text}</p><small>{b.sponsor}</small></aside>;
    case "brief":
    case "sidebar": return <aside><h3 className="font-semibold text-primary">{b.heading}</h3><p>{b.text}</p></aside>;
    case "divider": return <hr />;
  }
}

/** Use public fields only; the library title is not part of the prop. */
export default function HandoutReader({ item,expand,count }: { item: Artifact;expand:Expand;count?:number }) {
  return <article data-testid="handout-reader" className="mx-auto max-w-[65ch] whitespace-pre-wrap [overflow-wrap:anywhere] space-y-5 rounded-md border bg-card px-4 py-6 sm:p-8 text-lg leading-relaxed" style={{fontFamily:"system-ui, sans-serif"}}>
    {item.type === "sheet" ? <>
      <h1 className="font-bold text-primary">{item.branding.outlet}</h1>
      <p>{[item.branding.tagline,item.settings.clock,item.settings.showNav && item.settings.activeCategory].filter(Boolean).join(" · ")}</p>
      {item.settings.ticker && <p>{item.settings.ticker}</p>}
      {sections(item).map(({page,blocks},i)=><section key={page.id} className="space-y-5">
        {!!item.settings.pages&&<h2 className="text-base font-medium border-b pb-2">Page {i+1}</h2>}
        {blocks.map(b => <Section expand={expand} block={b} key={b.id} />)}
        {item.settings.footer&&<p className="text-base text-muted-foreground">{item.settings.footer}</p>}
      </section>)}
    </> : item.type === "textThread" ? <>
      <h1 className="font-bold">{item.headerTitle}</h1><p>{item.headerSubtitle}</p>
      {item.messages.slice(0,count).map(m => <section key={m.id}>
        <h2 className="text-primary font-semibold">{m.kind === "system" ? "System" : item.participants.find(p => p.id === m.from)?.name || "Unknown"}{m.sentAt && " · " + m.sentAt}</h2>
        {m.kind === "image" && m.imageSrc && <button onClick={()=>expand(m.imageSrc!)}><img src={m.imageSrc} alt="Message attachment" /></button>}
        <p>{m.body}</p>{m.from === item.selfId && m.status !== "none" && <small>{m.status}</small>}
      </section>)}
    </> : <>
      <h1 className="text-2xl font-bold">{item.subject}</h1>
      <p>{[item.clientName,item.mailbox,item.classification].filter(Boolean).join(" · ")}</p>
      {item.messages.slice(0,count).map(m => <section key={m.id} className="border-t pt-4 space-y-3">
        {(m.flagged || (m.subject && m.subject !== item.subject)) && (
          <h2 className="font-bold">{m.flagged && "Flagged: "}{m.subject || item.subject}</h2>
        )}
        {(m.fromName || m.fromAddress || m.sentAt || m.to.length > 0 || m.cc.length > 0) && (
          <div className="text-base text-muted-foreground">
            {(m.fromName || m.fromAddress) && <div>From: {[m.fromName, m.fromAddress].filter(Boolean).join(" ")}</div>}
            {m.sentAt && <div>{m.sentAt}</div>}
            {m.to.length > 0 && <div>To: {m.to.join(", ")}</div>}
            {m.cc.length > 0 && <div>Cc: {m.cc.join(", ")}</div>}
          </div>
        )}
        {m.body && <p>{m.body}</p>}
        {m.attachments.length > 0 && <p>Attachments: {m.attachments.join(", ")}</p>}
        {m.quoted && <blockquote className="border-l-2 pl-4">{m.quoted}</blockquote>}
      </section>)}
    </>}
  </article>;
}
