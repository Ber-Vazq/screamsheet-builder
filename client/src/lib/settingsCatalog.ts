import type { TemplateDef } from "./templates";
import type { Block } from "@shared/schema";
import { nanoid } from "nanoid";

type Setting = {
  id: string; name: string; description: string; outlet: string; tagline: string;
  paper: boolean; background: string; ink: string;
  headline: string; author: string; location: string; body: string; notice: string;
  brief?: { heading: string; text: string };
};

export const settingsCatalog: Setting[] = [
  {
    id:"lantern-port-v1", name:"Harbor proclamation", description:"Fantasy · a notice from the harbor watch",
    outlet:"Lantern Port", tagline:"By order of the harbor watch", paper:true,
    background:"#f4e6ca", ink:"#623718", headline:"The midnight ferry is missing",
    author:"Harbormaster Vale", location:"East Quay", body:"The last boat left at dusk. Yet the toll ledger records a crossing at midnight. Bring witnesses to the watch house before the tide turns.",
    notice:"Reward for information"
  },
  {
    id:"relay-nine-v1", name:"Station bulletin", description:"Science fiction · a deep-space advisory",
    outlet:"Relay Nine", tagline:"Operations channel", paper:false,
    background:"#102838", ink:"#a5f3fc", headline:"Dock 04 under quarantine",
    author:"Shift Control", location:"Orbital Ring", body:"An empty shuttle has requested docking clearance twice. The second transmission includes the captain’s voice. Keep the airlock sealed pending inspection.",
    notice:"Crew briefing at shift change"
  },
  {
    id:"saltmere-v1", name:"Saltmere gazette", description:"Fantasy · a market report with a suspicious classified ad",
    outlet:"The Saltmere Gazette", tagline:"Market day · Two coppers", paper:true,
    background:"#f4e6ca", ink:"#763927", headline:"Bell tower sold for scrap, still rings at dawn",
    author:"Ada Reed", location:"Saltmere", body:"The guild carted away the last bronze bell on Tuesday. Three mornings later, bakers on the square still set their ovens by the chimes. The sound, they say, comes from under the cobbles.",
    notice:"Market notices",
    brief:{heading:"Wanted",text:"Two quiet diggers for a single shift beneath the square. Bring wax for your ears. Ask for the bellfounder at the Red Eel."}
  },
  {
    id:"night-mail-v1", name:"The missing mailbag", description:"Mystery · a train dispatch with a hidden platform number",
    outlet:"Westbridge Rail", tagline:"Internal dispatch", paper:false,
    background:"#153531", ink:"#b7f3d6", headline:"Night mail arrives without its guard",
    author:"E. Vale, stationmaster", location:"Westbridge", body:"The last train came in empty. The guard’s watch was still ticking on the seat. Collect the missing mailbag from [[platform six]] before the first departure.",
    notice:"Platform change"
  }
];

export const settingTemplates: TemplateDef[] = settingsCatalog.map(s => ({
  id:s.id, name:s.name, description:s.description,
  branding:{outlet:s.outlet, tagline:s.tagline, logoStyle:"text", headerBg:s.background,
    headerText:s.ink, accent:s.ink, paper:s.paper},
  settings:{clock:"",categories:[],activeCategory:"",showNav:false,ticker:"",columns:1,hideStatus:true},
  starter: ():Block[] => [
    {id:nanoid(6),type:"headline",size:"lead",text:s.headline},
    {id:nanoid(6),type:"byline",author:s.author,dateline:s.location},
    {id:nanoid(6),type:"paragraph",text:s.body},
    ...(s.brief ? [{id:nanoid(6),type:"brief" as const,...s.brief}] : [])
  ],
  defaults: {author:s.author,dateline:s.location,notice:s.notice}
}));
