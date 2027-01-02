import type { Guide } from "../shared/discovery";

type Copy = {
  title: string;
  heading: string;
  description: string;
  lead: string;
  action: string;
  caption: string;
  alt: string;
  size: [number, number];
  lesson: string;
  steps: [string, string, string];
  prompt: string;
  hook: string;
};

// All content and preview images come from fictional, built-in examples.
// Never build these pages by requesting a saved handout or a player link.
export const copy: Record<Guide["id"], Copy> = {
  text: {
    title: "Free RPG Text Message Generator",
    heading: "RPG text message generator",
    description: "Make a fictional group chat or encrypted job offer for your tabletop RPG. Change the sender, payout and replies, then share a phone-style PNG with your players.",
    lead: "A fixer offers 8,000 eddies for a pickup. The client won’t give a name. What would it take for your crew to say yes?",
    action: "Edit the fixer’s offer",
    caption: "A late-night job offer in the Cyberpunk chat style.",
    alt: "Fictional chat: the fixer offers 8k for a data shard and the crew counters with 10k.",
    size: [780, 1626],
    lesson: "Turn a text into a job hook",
    steps: [
      "Name the contact and choose a phone style. Keep the first message short enough to read across the table.",
      "Change the 8k offer and the meeting place. Leave the client’s name out so the players have a reason to ask questions.",
      "On a phone, tap Preview. Check which side of the conversation each reply is on, then download the PNG or save and copy the player link.",
    ],
    prompt: "What if the crew refuses?",
    hook: "Send one more message from a second contact: “Don’t take the market job. I just found the last courier’s bike.” Let the players decide who to call back.",
  },
  newspaper: {
    title: "Free TTRPG Newspaper Generator",
    heading: "Tabletop RPG newspaper generator",
    description: "Turn last session into an in-world newspaper for your next game. Edit a Night City front page, add a quote and print a PDF or send a player link.",
    lead: "Last night the crew saw a firefight in Watson. This morning’s front page calls it a corporate coup. Give the players a reason to question the official story.",
    action: "Edit the front page",
    caption: "Night City Today, with a lead story, a pull quote and a market brief.",
    alt: "Night City Today front page reporting a corporate coup in Watson District.",
    size: [1100, 882],
    lesson: "Write the morning after",
    steps: [
      "Pick the one thing the city noticed. Replace the headline with the version a reporter could prove, even if the crew knows better.",
      "Put a witness on the record in a pull quote. Add a short market or neighborhood brief that hints at who benefited.",
      "Check the print preview for awkward column breaks, then download a PDF for the table. For an online session, share a PNG or player link.",
    ],
    prompt: "Who paid for the headline?",
    hook: "Put an ad for a new private security firm next to a story about a crime wave. Use the same phone number in a later message from the crew’s employer.",
  },
  email: {
    title: "Free RPG Email Handout Maker",
    heading: "RPG email handout maker",
    description: "Create a fictional email chain for a tabletop mystery. Edit a forwarded dossier, add quoted replies and attachment names, then export or share the clue.",
    lead: "A fixer forwards a dossier and says not to open the drive. The older message underneath gives away exactly where the backup is hidden.",
    action: "Edit the forwarded email",
    caption: "A forwarded dossier in the terminal mail style.",
    alt: "Fictional terminal email with a burn-after-reading label, a quoted lead and two attachment names.",
    size: [1100, 819],
    lesson: "Hide a lead in a reply",
    steps: [
      "Change the sender, recipient and subject. Use fictional addresses and give the sender a reason to forward the message in a hurry.",
      "Put the official instructions in the body. Let the quoted reply contradict one detail, then name an attachment the players might ask about.",
      "Check the player preview, including quoted text and attachment names. Export the thread as a PNG or PDF, or save it for a player link.",
    ],
    prompt: "Which detail gives the sender away?",
    hook: "Try a subject line that says “Access revoked” above a forwarded note that reads “Leave the west stairwell unlocked until sunrise.” A label like west_stairs.png is a prop, not an actual attached file.",
  },
  fantasy: {
    title: "Free Fantasy Newspaper Generator",
    heading: "Fantasy newspaper generator",
    description: "Make a fantasy gazette for your tabletop campaign. Edit a town mystery and a classified ad, rename the paper and print a handout for your players.",
    lead: "The town sold its last bell for scrap on Tuesday. It still rings at dawn. The next edition of the Saltmere Gazette has a curious job listing.",
    action: "Edit the Saltmere Gazette",
    caption: "The town story and a paid notice share a single clue.",
    alt: "The Saltmere Gazette reports a missing bell. A classified ad asks two diggers to bring wax for their ears.",
    size: [1100, 625],
    lesson: "Build a town mystery",
    steps: [
      "Rename the paper for your town and set its price in local coin. Give the byline to an NPC the party can visit.",
      "Write the public mystery as a headline. Add a brief from someone who knows more than the reporter, such as the bellfounder hiring diggers.",
      "Check the player preview and print a PDF for the tavern table. For a remote game, send the page as a PNG or a link.",
    ],
    prompt: "What do the locals disagree about?",
    hook: "The baker hears one chime for every loaf sold. The undertaker hears one for every grave in the churchyard. Ask the players whose count they want to check first.",
  },
  handout: {
    title: "Free GM Handout Generator for Tabletop RPGs",
    heading: "GM handout generator",
    description: "Create a free tabletop handout from a space station bulletin. Turn a GM note into a clue your players can print, open on a phone or pass around the table.",
    lead: "A shuttle with no crew requests docking clearance. The second call comes in the captain’s voice. Hand the crew a quarantine order and let them decide who answers.",
    action: "Edit the station bulletin",
    caption: "A Relay Nine advisory for an orbital mystery.",
    alt: "Relay Nine orders a quarantine at Dock 04 after an empty shuttle asks for clearance twice.",
    size: [1100, 452],
    lesson: "Turn a GM note into evidence",
    steps: [
      "Decide who issued the handout. Replace Relay Nine and Shift Control with a station and an officer your crew recognizes.",
      "Write one fact the players can verify, one thing that feels wrong and one immediate choice. Cut any background they cannot act on yet.",
      "Tap Preview on mobile. Download a PNG for chat, print a PDF or save and copy a player link. Keep the explanation in your GM notes.",
    ],
    prompt: "Which format fits the clue?",
    hook: "Use a bulletin for a public order, a conversation for a tip and an email for a paper trail. To build a letter, notice or poster instead, choose Start blank and name the outlet yourself.",
  },
  session: {
    title: "RPG Session Reveals: Share Clues with One Player Link",
    heading: "Reveal clues with one player link",
    description: "Prepare a tabletop mystery in advance. Try a redacted railway dispatch, queue handouts and reveal them to your players one at a time through a session link.",
    lead: "The night train arrives without its guard. Hand over the dispatch now and hide the platform number until someone earns the stationmaster’s trust.",
    action: "Edit the hidden clue",
    caption: "Player copy of the Westbridge dispatch, before the platform is revealed.",
    alt: "Westbridge Rail dispatch about the missing guard with the collection point marked redacted.",
    size: [1100, 523],
    lesson: "Run the reveal at the table",
    steps: [
      "Open the dispatch. The editor marks [[platform six]] as a secret. Check Preview to see the redaction, then unlock your private library with a GM key.",
      "Select GM only until revealed before saving. In Run session, queue the dispatch and choose New session link. Give players the archive link, never the GM key.",
      "Choose Reveal to publish the dispatch. The platform stays hidden. When the party earns the clue, reveal the passage in the editor and save. Check the change in a player tab.",
    ],
    prompt: "What should players get before the reveal?",
    hook: "Give the dispatch a public title like “Missing guard.” Keep the platform out of titles, images and captions too. A downloaded PNG or PDF stays frozen in time; the player link can show later changes.",
  },
};
