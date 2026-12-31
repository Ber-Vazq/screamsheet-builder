import type { TemplateDef } from "./templates";
import type { Block } from "@shared/schema";
import { nanoid } from "nanoid";

type Setting = {
  id: string; name: string; description: string; outlet: string; tagline: string;
  paper: boolean; background: string; ink: string;
  headline: string; author: string; location: string; body: string; notice: string;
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
    {id:nanoid(6),type:"paragraph",text:s.body}
  ],
  defaults: {author:s.author,dateline:s.location,notice:s.notice}
}));
