export type ID = string

export type EventType = 'wedding' | 'festival' | 'corporate' | 'private'

export type Layer = 'structure' | 'furniture' | 'decor'

export type LayoutKind =
  | 'round-table'
  | 'banquet-table'
  | 'cocktail-table'
  | 'chair'
  | 'chair-block'
  | 'stage'
  | 'dancefloor'
  | 'bar'
  | 'buffet'
  | 'dj'
  | 'photobooth'
  | 'cake'
  | 'gift'
  | 'welcome'
  | 'lounge'
  | 'screen'
  | 'plant'
  | 'wall'
  | 'door'
  | 'exit'
  | 'pillar'
  | 'label'
  | 'asset'
  | 'tent'

/** A thing on the floor plan. All geometry in metres; x/y is the centre. */
export interface LayoutItem {
  id: ID
  kind: LayoutKind
  x: number
  y: number
  w: number
  h: number
  rotation: number
  label: string
  /** Seating capacity. 0 for things you can't sit at. */
  seats: number
  /** chair-block only */
  rows?: number
  cols?: number
  color?: string
  layer: Layer
  locked?: boolean
  /** Stages built from 2.44 × 1.22 m decks: how many across and deep. Size follows from this. */
  decks?: StageDecks
  /** Height in metres: stage platforms, and how tall an asset stands (for 3D and sightlines). */
  height?: number
  /** Library or kit item this was placed from. A snapshot, so plans render without the library entry. */
  asset?: AssetRef
  /** Trestles that butt end to end into one long run; touching ends lose their end chairs. */
  joinable?: boolean
  /** Which ends (−, + along the long side) touch another table in the run. Kept up to date by the store. */
  joined?: [boolean, boolean]
  /** Library key it was placed from (furniture, asset or `kit:<id>`), for pricing and the load list. */
  key?: string
  /** Marquees: w is the span (width), h the length along the bays. */
  tent?: TentSpec
  /** Straight tables: chairs along one long side only (head and sweetheart tables). Missing = both sides. */
  sides?: 'one'
  /** Chairs placed by hand, in the table's own frame. Missing = spaced automatically from `seats`. */
  chairs?: PlacedChair[]
  /** Table size (w, h) when the chairs were placed, so they keep their distance if it's resized. */
  chairsFor?: [number, number]
}

/** A chair moved by hand. x/y from the table's centre, metres; `a` turns it (0 = facing +y), otherwise it faces the table. */
export interface PlacedChair {
  x: number
  y: number
  a?: number
}

export type TentType = 'frame' | 'clearspan' | 'pole' | 'sailcloth' | 'stretch' | 'tipi'

/** A doorway in a tent wall. Sides in the tent's own frame: 0 = −y end, 1 = +x side, 2 = +y end, 3 = −x side. `at` is the offset of its centre from the middle of that side, metres. */
export interface TentDoor {
  side: 0 | 1 | 2 | 3
  at: number
  w: number
}

export interface TentSpec {
  type: TentType
  /** Bay length, metres (frame/clearspan/pole/sailcloth). Length is always a whole number of bays. */
  bay: number
  /** Wall height and peak height, metres — for 3D and sightlines. */
  eave: number
  ridge: number
  walls: 'open' | 'clear' | 'white'
  doors: TentDoor[]
  /** The matching marquee on the site map, when linked. */
  siteId?: ID
}

export interface AssetRef {
  /** Library key (src/data/assets.ts) or kit entry id. */
  key?: string
  kitId?: string
  name: string
  /** 'half' is a half-moon (flat edge at the top), 'curve' a serpentine: a quarter ring, bowed upwards. */
  shape: 'rect' | 'round' | 'half' | 'curve'
  /** Lucide icon name drawn inside the footprint. */
  icon?: string
  /** A table you can seat people at. */
  table?: boolean
}

/** One thing in a user's own kit: a custom item they can place, or their stock and hire price for a library item. */
export interface KitEntry {
  id: ID
  name: string
  group: string
  /** Footprint (w across, d deep) and height, metres. */
  w: number
  d: number
  z: number
  shape: 'rect' | 'round'
  color: string
  icon?: string
  /** How many you own. 0 = you hire everything. */
  owned: number
  /** Hire or cost price per unit, in `currency`. */
  price: number
  currency: string
  /** Set when this entry prices a library item rather than defining a new one. */
  libraryKey?: string
  notes?: string
  /** Added from an item request while the real one is drawn. */
  requestId?: string
  updated: string
}

export interface StageDecks {
  across: number
  deep: number
  /** Decks turned so their 1.22 m side runs across the front (e.g. catwalks). */
  turned?: boolean
}

/** A room or marquee outline on the floor plan. */
export interface Space {
  id: ID
  name: string
  x: number
  y: number
  w: number
  h: number
  /** Drawn from the guest count, not a real measurement, until someone confirms the size. */
  guess?: boolean
}

/** One way of setting the room: walls open, half the ballroom, the wet-weather plan. The one in use lives in `layout` itself. */
export interface RoomSetup {
  id: ID
  name: string
  spaces: Space[]
  items: LayoutItem[]
  basePlan?: BasePlanPlacement
  /** Who sat where in this setup, by guest id. */
  seats: Record<ID, Seat>
}

export interface BasePlanPlacement {
  planId: ID
  x: number
  y: number
  opacity: number
}

export type SiteKind =
  | 'stage'
  | 'marquee'
  | 'bar'
  | 'food-truck'
  | 'toilets'
  | 'first-aid'
  | 'generator'
  | 'info'
  | 'security'
  | 'parking'
  | 'entrance'
  | 'seating'
  | 'screen'
  | 'bins'
  | 'water'
  | 'custom'
  | 'note'

/** A thing on the satellite site map. Real-world size in metres. */
export interface SiteItem {
  id: ID
  kind: SiteKind
  lat: number
  lng: number
  w: number
  h: number
  rotation: number
  label: string
  color: string
  /** Anything the team should know about it: power needed, who's bringing it, access times. */
  notes?: string
  /** The supplier whose spot this is (a stall, a food truck, a bar). Their pack points them to it. */
  supplierId?: ID
}

/** What an area is for, which sets how many people, pitches or cars it holds. */
export type ZoneUse = 'crowd' | 'seated' | 'picnic' | 'queue' | 'camping' | 'parking'

export interface Zone {
  id: ID
  name: string
  color: string
  points: [number, number][]
  use?: ZoneUse
  /** Square metres allowed per person, pitch or car. Missing = the usual figure for that use. */
  each?: number
}

export interface Measure {
  id: ID
  points: [number, number][]
}

export type SiteLineKind = 'fence' | 'barrier' | 'route' | 'cable' | 'arrow'

/** Something drawn along a path: temporary fencing, crowd barriers, a course route, a cable run or an arrow. */
export interface SiteLine {
  id: ID
  kind: SiteLineKind
  points: [number, number][]
  label: string
  color: string
  /** Joins back to the first point — a fenced-off area. */
  closed?: boolean
  /** Panel or barrier length in metres, for counting fences and barriers. */
  panel?: number
}

/** Your own aerial or drone photo, laid over the satellite view. The image is stored like a venue drawing. */
export interface SiteOverlay {
  planId: ID
  /** Centre of the photo. */
  lat: number
  lng: number
  /** How wide the photo is on the ground, in metres. */
  widthM: number
  opacity: number
}

export type Rsvp = 'pending' | 'yes' | 'no' | 'maybe'

export interface Seat {
  itemId: ID
  index: number
}

export interface Guest {
  id: ID
  name: string
  group: string
  /** Whose guest: bride's side, groom's side, both. */
  side?: string
  rsvp: Rsvp
  /** What they chose to eat. */
  meal?: string
  /** Dietary needs and allergies. */
  dietary: string
  /** Wheelchair space, high chair and other accommodations. */
  needs?: string
  email: string
  phone: string
  notes: string
  plusOneOf?: ID
  seat?: Seat
  /** Sub-events they're invited to (rehearsal dinner, brunch), and their answer to each. */
  parts?: Record<ID, Rsvp>
  /** Who put them on the list, when it wasn't the organiser. */
  from?: 'client' | 'rsvp'
  /** What they last told us on the RSVP page. */
  reply?: GuestReply
}

export interface GuestReply {
  /** UTC ISO time. */
  at: string
  message?: string
  /** What they typed, so a second reply replaces their first rather than adding to it. */
  dietary?: string
  needs?: string
}

/** Another gathering around the main event with its own guest list: a rehearsal dinner, a brunch. */
export interface SubEvent {
  id: ID
  name: string
  date: string
  time: string
  place: string
}

/** The page guests reply on. The link itself is kept on the server; these are its settings. */
export interface RsvpPage {
  message: string
  /** Reply by this date. The page closes the day after. */
  closes: string
  /** Meals to choose from. None = we don't ask. */
  meals: string[]
  askDietary: boolean
  askNeeds: boolean
  /** Sub-events to leave off the page. */
  skipParts?: ID[]
  /** Anyone can reply, not just people already on the list. */
  open?: boolean
}

/** Who a task is for. Missing = the organiser. */
export interface TaskWho {
  kind: 'client' | 'supplier' | 'crew'
  /** Supplier or crew id. */
  id?: ID
}

export interface Task {
  id: ID
  title: string
  notes?: string
  /** Due this many days before the event (negative = after it), so it moves if the date does. */
  before?: number
  /** Or due on a fixed date, whatever happens to the event's. */
  date?: string
  who?: TaskWho
  /** UTC ISO time it was ticked off, and by whom if it wasn't the organiser. */
  done?: string
  doneBy?: string
  /** Never shown on any shared link. */
  private?: boolean
}

/** Emails about tasks coming due. Sent by the server each morning. */
export interface Reminders {
  on: boolean
  /** The organiser's time zone, e.g. "Australia/Perth". */
  tz: string
  me: boolean
  client: boolean
  suppliers: boolean
  crew: boolean
}

export interface MoodPin {
  id: ID
  /** JPEG, PNG or WebP data URL, shrunk before it's stored. */
  image: string
  w: number
  h: number
  caption?: string
  /** Set when the client added it. */
  from?: 'client'
}

export interface MoodBoard {
  notes: string
  colors: string[]
  pins: MoodPin[]
}

export type Phase = 'setup' | 'event' | 'breakdown'

export interface ScheduleItem {
  id: ID
  time: string // HH:MM
  duration: number // minutes
  title: string
  owner: string
  location: string
  notes: string
  phase: Phase
  /** Days relative to the event date, like a shift: -1 = the day before. Missing means the first event day. */
  day?: number
}

export type SupplierStatus = 'researching' | 'quoted' | 'booked' | 'paid' | 'declined'

export interface Supplier {
  id: ID
  name: string
  category: string
  contact: string
  email: string
  phone: string
  status: SupplierStatus
  quote: number
  paid: number
  dueDate: string
  /** Arrival / departure times — these appear on the run sheet automatically. */
  arrival: string
  departure: string
  /** Which day they arrive and leave, relative to the event date (missing = the first event day). Hire drop-offs are often the day before. */
  arrivalDay?: number
  departureDay?: number
  notes: string
  budgetLineId?: ID
  /** Whose pick they are: some venues insist on, or recommend, their own suppliers. */
  rule?: SupplierRule
}

export type SupplierRule = 'required' | 'preferred' | 'ours'

export interface BudgetLine {
  id: ID
  category: string
  name: string
  estimate: number
  /** Ignored when linked to a supplier or crew — those are read through live. */
  actual: number
  paid: number
  supplierId?: ID
  /** Read live: crew = rostered hours × rates; kit = floor-plan items × your kit prices. */
  source?: 'crew' | 'kit'
}

export type FieldType =
  | 'heading'
  | 'text'
  | 'longtext'
  | 'choice'
  | 'checkbox'
  | 'date'
  | 'photo'
  | 'signature'

export interface DocField {
  id: ID
  type: FieldType
  label: string
  options?: string[]
  required?: boolean
}

export type FieldValue = string | boolean

export interface DocResponse {
  id: ID
  submittedAt: string
  by: string
  values: Record<ID, FieldValue>
}

export interface DocForm {
  id: ID
  title: string
  description: string
  fields: DocField[]
  responses: DocResponse[]
  attachedTo?: { kind: 'supplier' | 'crew' | 'site'; id: ID }
}

export interface CrewMember {
  id: ID
  name: string
  role: string
  phone: string
  email: string
  /** Hourly rate in the event's currency. Hours come from the shifts they're rostered on. */
  rate: number
  notes: string
  /** Legacy single call time — converted into a shift on load. */
  callTime?: string
  finishTime?: string
}

/**
 * One block of work on the roster: a section (bump in, table setup…), on a day relative to
 * the event, done either by our own crew or by a supplier's team.
 */
export interface Shift {
  id: ID
  section: string
  task: string
  /** Days relative to the event: -3 = three days before, 0 = event day, 1 = the day after. */
  day: number
  start: string // HH:MM
  end: string // HH:MM — may pass midnight
  /** Our own people on this shift. */
  crewIds: ID[]
  /** Set when a supplier's team does this work (e.g. the marquee company's build crew). */
  supplierId?: ID
  /** Positions to fill — "2 of 4 filled". */
  needed: number
  location: string
  notes: string
}

export interface Venue {
  name: string
  address: string
  lat: number
  lng: number
  zoom: number
  /** Which ballroom, salon or lawn. One venue often has several. */
  room?: string
}

export type TablePlanLayout = 'alpha' | 'tables' | 'cards' | 'caterer'
export type PaperSize = 'a4' | 'a3' | 'letter' | 'a2' | 'a1' | 'p18x24' | 'p24x36'

/** How the guest-facing table plan export looks. Saved per event. */
export interface TablePlanStyle {
  layout: TablePlanLayout
  style: string
  headingFont: string
  bodyFont: string
  accent: string
  paper: PaperSize
  orientation: 'portrait' | 'landscape'
  title: string
  subtitle: string
  note: string
  dietary: boolean
  /** Show meal choices beside names. */
  meals?: boolean
  sortBy: 'first' | 'last'
  cardsPerPage: 1 | 2
}

export interface EventDoc {
  id: ID
  name: string
  type: EventType
  date: string
  startTime: string
  guestCount: number
  /** How many days the event itself runs (missing = 1). Set-up days come before day 0, pack-down days after the last. */
  eventDays?: number
  /** ISO code for planning amounts (budget, quotes, rates). Billing for Plotline itself is always USD. */
  currency: string
  budgetTarget: number
  venue: Venue

  site: { items: SiteItem[]; zones: Zone[]; measures: Measure[]; lines: SiteLine[]; overlay?: SiteOverlay }
  layout: {
    spaces: Space[]
    items: LayoutItem[]
    basePlan?: BasePlanPlacement
    /** Name and id of the room setup in use, once there's more than one. */
    setup?: { id: ID; name: string }
    /** The other setups, kept for switching back to. */
    setups?: RoomSetup[]
    /** Table to add by default, chosen at setup. */
    tableKey?: string
  }
  guests: Guest[]
  schedule: ScheduleItem[]
  suppliers: Supplier[]
  /** Have we asked the venue which suppliers it requires or prefers? Missing = not yet. */
  venueList?: 'asked' | 'got' | 'none'
  docs: DocForm[]
  crew: CrewMember[]
  shifts: Shift[]
  budget: BudgetLine[]
  tablePlan?: TablePlanStyle
  /** Checklist. Missing on events from before it existed. */
  tasks?: Task[]
  /** Who the event is for: the couple, or the company contact. */
  client?: { name: string; email: string }
  /** Sub-events with their own guest lists. */
  parts?: SubEvent[]
  rsvp?: RsvpPage
  reminders?: Reminders
  mood?: MoodBoard
  /** The last change from a link that's been merged into this copy. The server holds the rest until it is. */
  inbox?: number

  meta: { created: string; updated: string; schemaVersion: number }
}

export interface EventSummary {
  id: ID
  name: string
  type: EventType
  date: string
  updated: string
}

export type PlanSource = 'dxf' | 'dwg' | 'pdf' | 'image'

/** An imported venue drawing. Stored separately so one plan serves many events. */
export interface VenuePlan {
  id: ID
  name: string
  source: PlanSource
  /** PNG data URL (local) or public URL (cloud). */
  image: string
  /** Natural pixel size of `image`. */
  natW: number
  natH: number
  metersPerPx: number
  calibratedBy: 'units' | 'manual' | 'guess'
  visibility: 'private' | 'public'
  venueName: string
  city: string
  ownerId?: string
  created: string
}

export const SCHEMA_VERSION = 1

/* ---------- Packs: a live link for one audience ---------- */

/** Who a pack is for: one supplier, a crew team (a roster section), one crew member, the client, or the public (the visitor page). */
export interface PackAudience {
  kind: 'supplier' | 'team' | 'crew' | 'public' | 'client'
  /** Supplier or crew id; for a team, the roster section name; 'visitors' for the public page, 'client' for the client. */
  id: string
  label: string
}

/** What a pack shows besides their own times and forms. */
export interface PackOptions {
  floor: boolean
  site: boolean
  /** The whole run sheet, not just their part. */
  run: boolean
  load: boolean
  /** Dietary needs by table, without names — for caterers. */
  dietary: boolean
  /** Other suppliers' and crew's phone numbers. */
  contacts: boolean
  /** The client's link only: the guest list, which they can edit… */
  guests?: boolean
  /** …every task rather than just theirs… */
  tasks?: boolean
  /** …the mood board, which they can add to… */
  mood?: boolean
  /** …and the budget, to look at. */
  budget?: boolean
}

/** What someone with a link may change. */
export interface LinkEdits {
  guests: boolean
  tasks: boolean
  mood: boolean
}

export interface Pack {
  token: string
  audience: PackAudience
  opts: PackOptions
}
