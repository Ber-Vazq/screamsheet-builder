import type { Artifact } from "./artifact.js";
export function archiveSheet(a?:Artifact){
  return a&&a.type==="sheet"&&a.template==="session-index"?a:null;
}

/** This projection runs before JSON, link previews, or player exports.
 * The editor reads the original only after matching a nonempty GM key. */
export function withheld(row:Record<string,unknown>,owner=""){
  return row.trashed_at!=null || (row.embargo!=null && (!owner || owner!==row.owner_key));
}
const prose=new Set(["footer","effectText","title","outlet","tagline","ticker","text","caption","author","dateline","content",
  "sponsor","attribution","heading","body","subject","quoted","fromName","headerTitle","headerSubtitle","classification"]);
export function publicHandout<T extends Artifact>(a:T):T{
  const rows=a.type==="sheet"?a.blocks:a.messages;
  if(!Array.isArray(rows))throw Error("Invalid handout");
  const trimmed=rows.filter(row=>row?.visibility!=="hidden").map(row=>{
    if(row?.visibility!=="sealed")return row;
    const id=row.id;
    const mark="REDACTED";
    if(a.type==="sheet")return {id,type:"paragraph",text:mark,visibility:"sealed",page:"page" in row?row.page:undefined};
    if(a.type==="textThread")return {id,from:"",body:mark,kind:"system",sentAt:"",status:"none",visibility:"sealed"};
    return {id,fromName:"",fromAddress:"",subject:mark,to:[],cc:[],sentAt:"",attachments:[],quoted:"",body:"",flagged:false,visibility:"sealed"};
  });
  const copy={...a,[a.type==="sheet"?"blocks":"messages"]:trimmed};
  // Marker syntax is intentionally supported in prose only. An unfinished
  // marker at the end of a field also stays private during autosaves.
  return JSON.parse(JSON.stringify(copy,(key,v)=>typeof v==="string"&&prose.has(key)&&v.includes("[[")
    ?v.replace(/\[\[[\s\S]*?(?:\]\]|$)/g,"[REDACTED]"):v)) as T;
}
export function ownerHeader(value: unknown){
  if(typeof value!=="string")return "";
  try{return decodeURIComponent(value).trim()}catch{return ""}
}
