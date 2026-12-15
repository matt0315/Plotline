import type { EventDoc } from '../types/event'

/** The things only the venue can tell you: rooms, rules about suppliers, and the tables they own. */
export const venueQuestions = (d: EventDoc) => {
  const at = d.venue.name || 'your venue'
  const when = d.date ? new Date(d.date + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  const room = d.venue.room?.trim()
  return {
    subject: `Questions about ${d.name} at ${at}`,
    body: [
      'Hello,',
      '',
      `We’re planning ${d.name} at ${at}${when ? ` on ${when}` : ''}, for about ${d.guestCount} guests. Could you help with a few questions?`,
      '',
      `1. ${room ? `We have ${room} down. Is that right, and what are its measurements?` : 'Which room or rooms would we have, and what are their measurements?'}`,
      '2. Are there movable walls, or more than one way to set the room up?',
      '3. Could you send a floor plan (PDF, DWG or DXF)?',
      '4. Which suppliers do you require us to use, and which do you recommend?',
      '5. Can we bring our own caterer, bar or other suppliers, and is there a fee?',
      '6. Which tables and chairs do you have, in what sizes, and how many of each?',
      '7. When can suppliers arrive, and when does everyone need to be out?',
      '',
      'Thank you',
    ].join('\n'),
  }
}
