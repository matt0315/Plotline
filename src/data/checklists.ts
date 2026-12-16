import type { EventType, Task, TaskWho } from '../types/event'
import { squeeze } from '../lib/tasks'
import { uid } from '../lib/id'

/** [days before the event, task, who does it]. Negative = after. 'client' for the client, a supplier category, or nothing for the organiser. */
type Row = [number, string, string?]

const WEDDING: Row[] = [
  [364, 'Agree the budget and who is paying for what', 'client'],
  [350, 'Draft the guest list', 'client'],
  [336, 'Visit venues and book one'],
  [329, 'Ask the venue which suppliers it requires or prefers'],
  [308, 'Book the photographer and videographer'],
  [301, 'Book the caterer'],
  [294, 'Book the band or DJ'],
  [266, 'Choose the wedding party', 'client'],
  [252, 'Send save-the-dates', 'client'],
  [238, 'Book the florist and agree the style'],
  [224, 'Order the dress and suits', 'client'],
  [182, 'Book the celebrant or officiant'],
  [168, 'Order the cake'],
  [154, 'Book hire furniture, linen and any marquee'],
  [140, 'Book hotel rooms and transport for guests'],
  [112, 'Menu tasting, then choose the meals guests can pick from', 'client'],
  [98, 'Confirm postal and email addresses for invitations', 'client'],
  [91, 'Write the invitations and set up the RSVP page'],
  [70, 'Send the invitations', 'client'],
  [63, 'Check the legal paperwork for getting married', 'client'],
  [56, 'Choose readings, music and vows', 'client'],
  [42, 'Draft the run sheet and share it with suppliers'],
  [35, 'Chase anyone who hasn’t replied'],
  [28, 'Final fittings', 'client'],
  [21, 'Finish the seating plan', 'client'],
  [14, 'Give the caterer final numbers, meals and allergies'],
  [14, 'Confirm arrival times with every supplier'],
  [10, 'Print the table plan and place cards'],
  [7, 'Pay final balances'],
  [5, 'Write speeches and vows out on cards', 'client'],
  [3, 'Check the weather and decide on the wet-weather plan'],
  [1, 'Rehearse the ceremony'],
  [1, 'Hand over rings, decor and place cards', 'client'],
  [-2, 'Return hire items and collect deposits'],
  [-14, 'Send thank-you notes', 'client'],
]

const CORPORATE: Row[] = [
  [182, 'Agree the goals, audience and budget', 'client'],
  [168, 'Book the venue'],
  [154, 'Confirm the date with key speakers'],
  [140, 'Book AV and production'],
  [126, 'Draft the agenda', 'client'],
  [112, 'Open registration'],
  [98, 'Book the caterer'],
  [84, 'Confirm every speaker, with topics and bios', 'client'],
  [70, 'Book speaker travel and hotels'],
  [56, 'Send the main invitation', 'client'],
  [49, 'Sign off branding and signage artwork', 'client'],
  [42, 'Order signage, badges and lanyards'],
  [35, 'Finish the risk assessment'],
  [28, 'Roster registration staff and crew'],
  [21, 'Collect speakers’ slides and AV needs', 'client'],
  [14, 'Send joining instructions to attendees'],
  [10, 'Give the caterer final numbers and dietary needs'],
  [7, 'Print badges'],
  [7, 'Share the run sheet with crew and suppliers'],
  [1, 'Rehearse on stage and test every presentation'],
  [-1, 'Send a thank-you and feedback survey'],
  [-7, 'Share slides, photos and recordings', 'client'],
  [-14, 'Wrap-up report and final costs'],
]

const FESTIVAL: Row[] = [
  [364, 'Confirm the site and the landowner’s agreement'],
  [336, 'Apply for the event licence'],
  [300, 'Set the budget and ticket price', 'client'],
  [270, 'Book the headline acts'],
  [240, 'Public liability insurance in place'],
  [210, 'Tickets on sale'],
  [182, 'Book staging, sound and lighting'],
  [168, 'Book toilets, fencing, power and water'],
  [154, 'Open applications for food and market stalls'],
  [126, 'Security and medical providers booked'],
  [112, 'Draft the traffic and parking plan'],
  [98, 'Risk assessment and emergency plan to the authorities'],
  [84, 'Confirm stallholders and collect their certificates'],
  [63, 'Site map signed off', 'client'],
  [56, 'Volunteer call-out'],
  [42, 'Noise management plan agreed with neighbours'],
  [35, 'Set times announced'],
  [28, 'Crew and volunteer roster done'],
  [21, 'Send site packs to suppliers and stallholders'],
  [14, 'Accreditation, wristbands and radios ready'],
  [7, 'Check the long-range weather and the wind plan'],
  [3, 'Site marked out, fencing and tracks going in'],
  [1, 'Safety walk and structure sign-offs'],
  [-1, 'Site cleared and handed back'],
  [-14, 'Debrief with the team and authorities'],
]

const PRIVATE: Row[] = [
  [84, 'Agree the budget and guest numbers', 'client'],
  [77, 'Book the venue'],
  [63, 'Book catering and drinks'],
  [56, 'Book music or entertainment'],
  [49, 'Send the invitations', 'client'],
  [42, 'Choose decorations and theme', 'client'],
  [28, 'Order the cake'],
  [21, 'Book tables, chairs and any hire items'],
  [14, 'Chase anyone who hasn’t replied'],
  [10, 'Give the caterer final numbers and allergies'],
  [7, 'Confirm arrival times with suppliers'],
  [3, 'Make the playlist', 'client'],
  [1, 'Set up and decorate'],
  [-1, 'Return hire items'],
  [-7, 'Send thank-yous', 'client'],
]

const LISTS: Record<EventType, Row[]> = { wedding: WEDDING, corporate: CORPORATE, festival: FESTIVAL, private: PRIVATE }

export const CHECKLIST_SIZE = Object.fromEntries(Object.entries(LISTS).map(([k, v]) => [k, v.length])) as Record<EventType, number>

/** A ready-made checklist, fitted into the time left before the event. */
export const starterTasks = (type: EventType, daysLeft: number | null): Task[] =>
  squeeze(
    LISTS[type].map(([before, title, who]): Task => ({ id: uid('t'), title, before, ...(who === 'client' ? { who: { kind: 'client' } as TaskWho } : {}) })),
    daysLeft,
  )
