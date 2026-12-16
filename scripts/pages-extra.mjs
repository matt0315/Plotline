// Extra SEO pages (Dec 2026). Imported by scripts/pages.mjs. Edit the words here, then run: npm run pages
// Facts about Plotline come from README.md and src/ (data/eventTemplates.ts, data/furniture.ts, lib/fill.ts). No traffic, user or customer figures are used.

const fmt = (mins) => {
  const h = Math.floor(mins / 60) % 24
  const m = mins % 60
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'am' : 'pm')
}
/** Beats copied from src/data/eventTemplates.ts: [minutes from start, duration, title, owner]. */
const WEDDING_START = 15 * 60
const WEDDING = [
  [-360, 60, 'Venue access: rentals and marquee crew arrive', 'Venue, hire company'],
  [-270, 90, 'Tables, linen and chairs set per floor plan', 'Hire company, crew'],
  [-180, 90, 'Florist and styling', 'Florist, stylist'],
  [-90, 45, 'AV and music sound-check', 'DJ or band'],
  [-30, 30, 'Guests arrive, welcome drinks', 'Bar staff'],
  [0, 30, 'Ceremony', 'Celebrant'],
  [30, 90, 'Cocktail hour and photos', 'Photographer, caterer'],
  [120, 15, 'Guests seated for the reception', 'MC, venue'],
  [135, 10, 'Grand entrance', 'MC'],
  [145, 75, 'Dinner service', 'Caterer'],
  [220, 30, 'Speeches and toasts', 'MC'],
  [250, 15, 'Cake cutting', 'Caterer, photographer'],
  [265, 10, 'First dance', 'DJ or band'],
  [275, 185, 'Dancing and open bar', 'DJ or band, bar staff'],
  [460, 15, 'Last dance and send-off', 'MC'],
  [480, 120, 'Pack-down and venue handover', 'Crew, hire company'],
]
const wRow = ([o, dur, t, who]) => [fmt(WEDDING_START + o), t, who]
const CORP_START = 9 * 60
const CORP = [
  [-150, 60, 'AV crew load-in: stage and screens', 'AV company'],
  [-90, 45, 'Rooms set, registration desk ready', 'Venue, crew'],
  [-45, 30, 'Tech rehearsal with speakers', 'AV company, stage manager'],
  [-30, 30, 'Registration and coffee', 'Registration staff'],
  [0, 15, 'Welcome and opening remarks', 'MC'],
  [15, 45, 'Keynote', 'Speaker'],
  [60, 60, 'Session one', 'Speakers'],
  [120, 30, 'Break', 'Caterer'],
  [150, 90, 'Session two or breakouts', 'Speakers'],
  [240, 60, 'Lunch and networking', 'Caterer'],
  [300, 90, 'Afternoon sessions', 'Speakers'],
  [390, 15, 'Close and thanks', 'MC'],
  [405, 90, 'Networking drinks', 'Caterer, bar staff'],
  [495, 90, 'Load-out', 'AV company, crew'],
]
const cRow = ([o, , t, who]) => [fmt(CORP_START + o), t, who]
const FEST_START = 12 * 60
const FEST = [
  [-720, 'Site build: fencing, marquees, stages'],
  [-480, 'Power, toilets, water, bins'],
  [-300, 'Vendors arrive and set up'],
  [-120, 'Line checks and sound-checks'],
  [-60, 'Safety walk and sign-off'],
  [-15, 'Staff and security briefing'],
  [0, 'Gates open'],
  [60, 'Programme across all stages'],
  [420, 'Headliner'],
  [510, 'Curfew: music stops'],
  [540, 'Egress and crowd dispersal'],
  [600, 'Site de-rig'],
]
const fRow = ([o, t]) => {
  const abs = FEST_START + o
  return [(abs < 0 ? 'Day before, ' : '') + fmt(((abs % 1440) + 1440) % 1440), t]
}

export const extraPages = ({ FREE_FAQ, PRICE }) => [
  /* ---------- 1. Wedding day timeline ---------- */
  {
    slug: 'wedding-day-timeline',
    title: 'Wedding Day Timeline Template: Free Schedule | Plotline',
    description: 'A wedding day timeline you can edit: set-up to pack-down, built around your ceremony time. Change one time and the day moves. Free, no signup.',
    eyebrow: 'Wedding day timeline',
    h1: 'Wedding day timeline template',
    lede: 'Pick your ceremony time and get a full wedding day schedule, from the venue opening its doors to pack-down. Edit any time, and the rest of the day moves with it.',
    hero: ['run-sheet.jpg', 'A wedding run sheet in Plotline with set-up, event and pack-down sections, supplier arrivals and crew'],
    cta: 'Plan yours free',
    features: [
      ['A full day, not just the ceremony', 'The draft covers set-up, guests arriving, the ceremony, photos, the reception and pack-down, so suppliers know when to arrive as well as when to leave.'],
      ['Shift everything at once', '“Shift this and everything after” moves the rest of the day when the ceremony starts late or the photos run over.'],
      ['Suppliers on the timeline', 'Add your caterer, florist, photographer and DJ and their arrival and departure times appear on the schedule.'],
      ['Crew and helpers', 'Roster the people helping on the day and their shifts show next to the moments they are needed for.'],
      ['Overnight and multi-day', 'Plan a rehearsal dinner or a day-after brunch in the same plan with the multi-day run sheet.'],
      ['Print it or share it', 'Download a PDF for the venue and suppliers, or share a live link (Pro) that always shows the latest version.'],
    ],
    sample: {
      h2: 'Sample wedding day timeline, 3:00 pm ceremony',
      intro: 'This is the schedule Plotline drafts when you choose Wedding and a 3:00 pm start. It is a starting point, not a rule: change any time and the rest follows.',
      head: ['Time', 'What happens', 'Who'],
      rows: WEDDING.map(wRow),
    },
    prose: [
      {
        h2: 'How to build your wedding day timeline',
        intro: 'Work backwards from the moment that cannot move, usually the ceremony.',
        cards: [
          ['Fix the ceremony time first', 'Light, the celebrant’s availability and the venue’s hours usually set it. Everything else hangs off this time.'],
          ['Add set-up before guests arrive', 'Hire delivery, tables and chairs, florals and the sound-check all need time before the doors open. Put each supplier’s arrival on the plan.'],
          ['Give photos room', 'Plotline’s draft allows 90 minutes for cocktail hour and photos between the ceremony and the reception. Ask your photographer what they need.'],
          ['Plan the reception in order', 'Seating, entrance, dinner, speeches, cake, first dance, then dancing. Move speeches or the cake to suit your day.'],
          ['Do not forget pack-down', 'Hire collection and venue handover take time too, and your venue may have a hard finish.'],
        ],
      },
    ],
    steps: [
      ['Start your wedding', 'Choose Wedding, your guest count and the ceremony start time.'],
      ['Adjust the times', 'Type new times, add your own moments and remove the ones you do not need.'],
      ['Add suppliers and helpers', 'Their arrivals and shifts slot into the schedule.'],
      ['Print or share', 'Download the PDF or send a live link.'],
    ],
    faq: [
      { q: 'What is the difference between a wedding day timeline and a run sheet?', a: 'They are close cousins. A timeline is usually the order of the day for the couple and guests. A run sheet adds who is responsible for each item and where, so suppliers and crew can work from it. Plotline’s run sheet does both.' },
      { q: 'How long does a wedding day timeline cover?', a: 'In Plotline’s draft for a 3:00 pm ceremony, the plan starts with venue access at 9:00 am and ends with pack-down and venue handover, which begins at 11:00 pm. Change any of it to match your venue.' },
      { q: 'Can I change the ceremony time later?', a: 'Yes. Use “Shift this and everything after” and the rest of the day moves by the same amount. Supplier arrivals follow.' },
      { q: 'Can I plan a wedding weekend?', a: 'Yes. The run sheet handles multi-day events and overnight builds, so a rehearsal dinner or a next-day brunch can sit in the same plan.' },
      FREE_FAQ,
    ],
  },

  /* ---------- 2. Wedding reception timeline ---------- */
  {
    slug: 'wedding-reception-timeline',
    title: 'Wedding Reception Timeline and Order of Events | Plotline',
    description: 'A wedding reception timeline you can edit: seating, entrance, dinner, speeches, cake, first dance and last song. Free, no signup.',
    eyebrow: 'Wedding reception timeline',
    h1: 'Wedding reception timeline and order of events',
    lede: 'Lay out the reception from the moment guests sit down to the last song, then move the speeches, cake or first dance to suit your day. Your DJ, caterer and MC can all work from the same plan.',
    hero: ['run-sheet.jpg', 'A wedding run sheet in Plotline with set-up, event and pack-down sections, supplier arrivals and crew'],
    cta: 'Plan yours free',
    features: [
      ['The usual order, ready to edit', 'Seating, grand entrance, dinner, speeches, cake, first dance and dancing are already in order. Drag, retime or delete.'],
      ['One plan for DJ, caterer and MC', 'Each supplier’s arrival and each moment of the night sit on the same run sheet, so nobody guesses.'],
      ['Matches the seating plan', 'The reception timeline lives next to your floor plan and seating chart, so where people sit and when things happen stay in step.'],
      ['Change one time, move the rest', 'If dinner runs late, shift it and everything after it moves.'],
      ['Print for the MC', 'A clean PDF for the MC, DJ and venue coordinator, or a live link on Pro.'],
      ['Budget and suppliers linked', 'The same event holds your budget, supplier list and crew, so the timeline is not a separate document to keep updated.'],
    ],
    sample: {
      h2: 'Sample reception timeline',
      intro: 'The reception half of the schedule Plotline drafts for a 3:00 pm ceremony. Times are a starting point; edit them to suit your caterer, venue and guests.',
      head: ['Time', 'What happens', 'Who'],
      rows: WEDDING.slice(7).map(wRow),
    },
    prose: [
      {
        h2: 'Things to decide about your order of events',
        intro: 'There is no single correct order. These are the choices that most change the evening.',
        cards: [
          ['Speeches: before, during or after dinner', 'Plotline’s draft puts speeches after dinner. Some receptions split them across courses instead. Move them wherever your caterer and MC agree.'],
          ['When to cut the cake', 'The draft cuts the cake before the first dance. Some couples cut it earlier so it can be served as dessert.'],
          ['Grand entrance or not', 'The entrance is a short item in the draft. Delete it if you would rather your guests are already seated.'],
          ['How long to dance', 'The draft gives the dancing and open bar about three hours before the last song. Match this to your venue’s licence and curfew.'],
        ],
      },
    ],
    steps: [
      ['Start your wedding', 'Choose Wedding, your guest count and the start time.'],
      ['Edit the reception', 'Retime, move or remove items from the sample order.'],
      ['Add suppliers', 'Caterer, DJ or band, bar and photographer appear on the schedule.'],
      ['Print for the MC', 'Download the PDF or share a live link.'],
    ],
    faq: [
      { q: 'What is the usual order of events at a wedding reception?', a: 'A common order is guests seated, grand entrance, dinner, speeches, cake cutting, first dance, then dancing until the last song. Plotline’s draft follows this order and you can rearrange it.' },
      { q: 'How long is a wedding reception?', a: 'In Plotline’s draft the reception runs from guests being seated at 5:00 pm to the last dance finishing at 10:55 pm, so just under six hours. Your venue hours and guest plans decide yours.' },
      { q: 'Should the speeches be before or after dinner?', a: 'Both work. The draft has them after dinner. If you want them between courses, drag them up the list and re-time the items around them.' },
      { q: 'Can I give the timeline to my DJ and caterer?', a: 'Yes. Export a PDF, or on Pro share a live link so they always see the latest version.' },
      FREE_FAQ,
    ],
  },

  /* ---------- 3. Table plan maker (UK / AU wording) ---------- */
  {
    slug: 'table-plan-maker',
    title: 'Free Table Plan Maker for Weddings and Parties | Plotline',
    description: 'Make a table plan: paste your guest list, seat guests on a to-scale floor plan, then print a table plan, table cards or caterer sheet. Free, no signup.',
    eyebrow: 'Table plan maker',
    h1: 'Free table plan maker',
    lede: 'Build your table plan on a floor plan that matches the room. Paste your guest list, seat everyone, then print a table plan for the venue, the caterer and your guests.',
    hero: ['guests.jpg', 'A wedding guest list in Plotline with RSVPs, dietary needs and table numbers'],
    cta: 'Plan yours free',
    features: [
      ['Start from your guest list', 'Paste names from a spreadsheet, or import an Excel or CSV file. Groups, emails, RSVPs, meals and dietary needs come with them.'],
      ['Seat by dragging or automatically', 'Drag a guest onto a chair, or use Auto-seat to fill tables and keep groups and couples together.'],
      ['Tables that fit the room', 'Round tables, a head table or long tables from trestles, placed on a to-scale plan with walkways checked.'],
      ['Dietary needs by table', 'Each guest’s dietary note goes with them, so the caterer’s sheet shows what each table needs.'],
      ['Print what your guests see', 'Find-your-seat board, by-table plan, table cards or a caterer sheet, with your choice of fonts and colours.'],
      ['Any paper size', 'Choose a size from A4 or Letter up to A1 posters. Names resize to fit one sheet.'],
    ],
    table: {
      h2: 'Table plan layouts you can print',
      intro: 'The table plan designer shows a live preview as you pick a layout, fonts and an accent colour.',
      head: ['Layout', 'Best for'],
      rows: [
        ['Find your seat (A to Z)', 'A board or sign at the entrance, with guests listed alphabetically and their table beside each name.'],
        ['By table', 'A plan listing each table and who is on it, for the venue and for guests who like to check their neighbours.'],
        ['Table cards', 'One or two cards per page to print and cut for each table.'],
        ['Caterer sheet', 'A list by table with dietary needs, for the kitchen and waiting staff.'],
      ],
      note: 'Free exports carry a small Plotline watermark. Pro removes it.',
    },
    split: ['floor-plan.jpg', 'A Plotline floor plan with round tables, dance floor and bar, checked for walkways', 'The table plan is the floor plan', 'Because tables are placed on a to-scale plan, you can see who sits near the speakers, the dance floor or the bar before you print anything.'],
    steps: [
      ['Start your event', 'Choose Wedding or Party and your guest count.'],
      ['Add your guests', 'Paste the list, or import an Excel or CSV file.'],
      ['Seat everyone', 'Auto-seat, then drag to adjust.'],
      ['Print your table plan', 'Pick a layout and download the PDF.'],
    ],
    faq: [
      { q: 'What is a table plan?', a: 'A table plan shows which guests sit at which table. Some people call it a seating chart or seating plan. Plotline makes the plan, the guest-facing board and the cards from the same guest list.' },
      { q: 'Can I make a table plan for a party, not just a wedding?', a: 'Yes. Choose Party, Corporate or Wedding at the start. The tools are the same: tables, guests, seating and printing.' },
      { q: 'Can I import my guest list from Excel or Google Sheets?', a: 'Yes. Upload the Excel file or a CSV, or paste the rows. Plotline recognises columns like name, group, email, RSVP and dietary.' },
      { q: 'Is my guest list stored online?', a: 'On the free plan your event is saved in your browser on your device. If you sign in on Pro, it syncs to your account so you can use it on other devices.' },
      FREE_FAQ,
    ],
  },

  /* ---------- 4. Event budget template ---------- */
  {
    slug: 'event-budget-template',
    title: 'Event Budget Template: Free Planner | Plotline',
    description: 'An event budget template with starting lines for weddings, conferences, festivals and parties, sized to your guests and currency. Free to start.',
    eyebrow: 'Event budget template',
    h1: 'Event budget template',
    lede: 'Choose your event type and guest count and Plotline drafts a budget with the usual lines, in your currency. Replace the estimates with real quotes and watch the forecast update.',
    hero: null,
    cta: 'Plan yours free',
    features: [
      ['Starting lines for your event', 'Each event type begins with the budget lines it usually needs, sized to your guest count. Edit, delete or add your own.'],
      ['Estimate, forecast and paid', 'See your target, forecast, what you have committed, what is paid and what is still due, in one place.'],
      ['Quotes feed the budget', 'Compare supplier quotes side by side. Booking one updates the budget and declines the others.'],
      ['Crew costs included', 'Set crew hours and rates and the hours times rate go into the budget for you.'],
      ['28 currencies', 'Plan in your own currency. Switching converts every amount at an approximate rate, or keeps the numbers.'],
      ['Linked to the rest of the plan', 'Your suppliers, run sheet, floor plan and guest list live in the same event, so the budget is not a separate spreadsheet.'],
    ],
    table: {
      h2: 'Budget lines Plotline starts you with',
      intro: 'These are the budget lines in Plotline’s starting templates. Plotline fills each with an estimate based on typical costs for your guest count, which you should replace with your own quotes.',
      head: ['Event type', 'Starting budget lines'],
      rows: [
        ['Wedding', 'Venue hire, food, bar and drinks, photographer, videographer, florist, DJ or band, tables chairs and linen, wedding cake, invitations and place cards, attire and beauty, contingency'],
        ['Corporate', 'Venue hire, coffee lunch and breaks, drinks reception, AV stage and screens, speaker fees and travel, signage badges and lanyards, photographer, registration staff, contingency'],
        ['Festival', 'Site hire and permits, stages sound and lighting, artist fees, fencing marquees and power, toilets water and waste, security and first aid, marketing and ticketing, stewards and crew, contingency'],
        ['Party', 'Venue hire, food, drinks, DJ, styling and florals, furniture and linen, contingency'],
      ],
      note: 'Starting estimates are a guide, not a quote. Each template includes a contingency line (8%, or 10% for festivals) that you can change.',
    },
    prose: [
      {
        h2: 'Keeping an event budget honest',
        intro: 'A budget is useful when it changes as quotes arrive.',
        cards: [
          ['Start with estimates', 'Use the draft to see what the big lines might look like, then ask suppliers for real quotes.'],
          ['Replace estimates with quotes', 'When a quote comes in, enter it against the line. The forecast moves from guess to fact.'],
          ['Track what you have paid', 'Record payments as they leave, so you can see what is due and when.'],
          ['Keep a contingency', 'Every starting template includes one. Leave it in unless you have a reason to cut it.'],
        ],
      },
    ],
    steps: [
      ['Choose your event', 'Pick the type and guest count and your currency.'],
      ['Review the lines', 'Delete what you do not need and add your own.'],
      ['Add quotes', 'Compare suppliers and book the one you choose.'],
      ['Track payments', 'Record what is paid and see what is still due.'],
    ],
    faq: [
      { q: 'What should an event budget include?', a: 'Venue, catering, entertainment or AV, decor and rentals, staffing, marketing or stationery where relevant, and a contingency. The table above shows the lines Plotline starts each event type with.' },
      { q: 'Are the starting amounts accurate for my area?', a: 'They are rough starting estimates based on typical costs for your guest count, not quotes. Prices vary by city, venue and season, so replace them with real quotes as they arrive.' },
      { q: 'Can I use it in Australian dollars, pounds or euros?', a: 'Yes. Events can be planned in 28 currencies. The Plotline Pro subscription itself is always billed in US dollars.' },
      { q: 'Can I export the budget?', a: 'Yes. The budget is part of the event pack PDF you can download.' },
      FREE_FAQ,
    ],
  },

  /* ---------- 5. Wedding budget template ---------- */
  {
    slug: 'wedding-budget-template',
    title: 'Wedding Budget Template: Free Planner | Plotline',
    description: 'A wedding budget template with the usual lines in: venue, food, photography, flowers, music and more. Enter quotes and track payments. Free to start.',
    eyebrow: 'Wedding budget template',
    h1: 'Wedding budget template',
    lede: 'Start with the lines most weddings need, set against your guest count and currency. Swap the estimates for real quotes and keep track of what is paid and what is due.',
    hero: null,
    cta: 'Plan yours free',
    features: [
      ['Every usual line included', 'Venue, food, drinks, photo and video, flowers, music, hire, cake, stationery, attire and a contingency, ready to edit.'],
      ['Sized to your guest count', 'Per-guest items such as food, drinks and hire scale with the number of guests you enter.'],
      ['Quotes side by side', 'Compare two or three suppliers for a line, book one, and the budget updates.'],
      ['Paid and due', 'Record deposits and balances, and see what is still to pay.'],
      ['Your currency', 'Plan in any of 28 currencies, with an approximate conversion if you change your mind.'],
      ['Same plan as your seating and run sheet', 'Guest numbers, suppliers and the day’s schedule live in the same event.'],
    ],
    table: {
      h2: 'Wedding budget lines and what to ask',
      intro: 'The lines Plotline starts a wedding budget with, and a question to ask before you accept a quote. Amounts in the app are estimates until you replace them.',
      head: ['Budget line', 'Ask before you book'],
      rows: [
        ['Venue hire', 'What is included, how long do we have access, and is there a minimum spend?'],
        ['Food', 'Is the price per person, and what does it cover? How are dietary needs handled?'],
        ['Bar and drinks', 'Is it a package, a bar tab or bring-your-own, and who serves it?'],
        ['Photographer', 'How many hours, and how many edited images do we receive?'],
        ['Videographer', 'What is delivered, and when?'],
        ['Florist', 'What is included in setup, and is there a pick-up or removal fee?'],
        ['DJ or band', 'How long do they play, and what do they need for power and space?'],
        ['Tables, chairs and linen', 'Does the price include delivery and collection?'],
        ['Wedding cake', 'Is cutting and serving included?'],
        ['Invitations and place cards', 'What is the print quantity and the turnaround?'],
        ['Attire and beauty', 'What are the fittings, alterations and trial costs?'],
        ['Contingency', 'Plotline adds 8% by default. Keep it for things you did not think of.'],
      ],
    },
    prose: [
      {
        h2: 'Making a wedding budget work',
        intro: 'A few habits keep the numbers useful.',
        cards: [
          ['Agree your total first', 'Set a target and let the forecast show whether quotes are tracking above or below it.'],
          ['Enter deposits when you pay them', 'Seeing paid against due stops end-of-month surprises.'],
          ['Revisit when your guest count changes', 'Change the number of guests and per-guest estimates follow. Then check your quotes still match.'],
        ],
      },
    ],
    steps: [
      ['Start your wedding', 'Choose Wedding, your guest count and your currency.'],
      ['Review the lines', 'Remove what you do not need and add your own.'],
      ['Add quotes', 'Compare suppliers and book your choice.'],
      ['Track payments', 'Record deposits and balances as they are paid.'],
    ],
    faq: [
      { q: 'What should a wedding budget include?', a: 'Venue, food, drinks, photography and video, flowers and decor, music, hire, cake, stationery, attire and beauty, and a contingency. The table above lists the lines Plotline starts with.' },
      { q: 'How much should I budget for my wedding?', a: 'That depends on your location, guest count and priorities, and we do not publish a typical figure here. Plotline gives you starting estimates for your guest count, which you should replace with real quotes.' },
      { q: 'Does it include a contingency?', a: 'Yes. A contingency line of 8% of the other lines is added by default, and you can change or remove it.' },
      { q: 'Can I export the budget?', a: 'Yes. The budget is part of the event pack PDF you can download.' },
      FREE_FAQ,
    ],
  },

  /* ---------- 6. Banquet seating layout ---------- */
  {
    slug: 'banquet-seating-layout',
    title: 'Banquet Seating Layout Planner | Plotline',
    description: 'Plan a banquet seating layout to scale: round tables of 8, 10 or 12, long tables, aisle spacing and exits checked as you work. Free, no signup.',
    eyebrow: 'Banquet seating layout',
    h1: 'Banquet seating layout planner',
    lede: 'Choose your tables, fill the room in one go and see whether the aisles and exits work. Plotline lays out rounds and long tables to scale, with walkways checked as you work.',
    hero: ['floor-plan.jpg', 'A Plotline floor plan with round tables, dance floor, bar and exits, checked for walkways'],
    cta: 'Plan yours free',
    features: [
      ['Real table sizes', 'Round 60, 66 and 72 inch tables, banquet tables and trestles at their actual dimensions, with the right number of chairs drawn around them.'],
      ['Fill the room in one go', 'Draw an area and Plotline lays out rounds, trestle runs, theatre rows or cocktail tables, keeping exits and the stage front clear.'],
      ['Choose your spacing', 'Pick Comfortable, Standard or Minimum aisles, or set your own gap between tables.'],
      ['Walkways and exits checked', 'Gaps under 915 mm (36 inches) are flagged, and so is anything blocking an exit.'],
      ['Seat your guests', 'Add the guest list and drag guests onto chairs, or auto-seat by group.'],
      ['Print or share', 'Export a PDF for the venue, caterer and hire company, with a load list of what to hire.'],
    ],
    table: {
      h2: 'Table sizes and seats',
      intro: 'The table sizes in Plotline’s library, with the seats each is drawn with. Confirm what your hire company supplies, as sizes and seating vary.',
      head: ['Table', 'Size', 'Seats'],
      rows: [
        ['Round 60 inch', '1.52 m across', '8'],
        ['Round 66 inch', '1.68 m across', '10'],
        ['Round 72 inch', '1.83 m across', '12'],
        ['Banquet 6 ft', '1.83 × 0.76 m', '6'],
        ['Banquet 8 ft', '2.44 × 0.76 m', '8'],
        ['Trestle 1.8 m', '1.8 × 0.75 m', '6'],
        ['Trestle 2.4 m', '2.4 × 0.75 m', '8'],
        ['Head table', '7.3 × 0.76 m', '12'],
      ],
      note: 'Plotline can join trestles end to end into long tables; the end chairs drop out where tables meet.',
    },
    prose: [
      {
        h2: 'Spacing between banquet tables',
        intro: 'The gap between tables is measured from chair back to chair back. Plotline offers three quick picks and you can set your own.',
        cards: [
          ['Comfortable: 1.5 m', 'Room for staff to serve and guests to move without turning sideways.'],
          ['Standard: 1.2 m', 'Plotline’s default for filling an area.'],
          ['Minimum: 0.915 m (36 in)', 'The narrowest walkway Plotline treats as accessible. Anything tighter is flagged.'],
        ],
      },
    ],
    steps: [
      ['Add the room', 'Set its width and depth, or import the venue’s drawing.'],
      ['Fill it', 'Pick table style and spacing and fill the area.'],
      ['Check it', 'Fix anything flagged: walkways, exits and sightlines.'],
      ['Share it', 'Export a PDF for the venue and hire company.'],
    ],
    faq: [
      { q: 'How many round tables do I need for 100 guests?', a: 'Ten 66-inch rounds seat 100 at ten per table. With 60-inch rounds at eight per table you need thirteen, and the last one is only partly full. Fill the room in Plotline to check it fits with your chosen spacing.' },
      { q: 'How much space should there be between banquet tables?', a: 'Plotline offers 1.5 m, 1.2 m and 0.915 m between chair backs, and flags anything narrower than 0.915 m. Your venue licence and local rules set the real minimum.' },
      { q: 'Can I plan long banquet tables instead of rounds?', a: 'Yes. Use banquet tables or join trestles end to end into long runs. The seat count updates.' },
      { q: 'Does it check fire exits?', a: 'It flags items blocking an exit and too little exit width for the number of people. It is a planning guide: your venue and local code decide the real numbers.' },
      FREE_FAQ,
    ],
  },

  /* ---------- 7. Conference room setup ---------- */
  {
    slug: 'conference-room-setup',
    title: 'Conference Room Setup Layouts and Planner | Plotline',
    description: 'Plan a conference room setup to scale: theatre, classroom, boardroom, U-shape or cabaret. Check aisles and share a PDF. Free, no signup.',
    eyebrow: 'Conference room setup',
    h1: 'Conference room setup planner',
    lede: 'Lay out theatre rows, round tables or your own table arrangement on a to-scale plan, check the aisles and exits, and send a PDF to the venue and AV crew.',
    hero: ['floor-plan.jpg', 'A Plotline floor plan with round tables, dance floor, bar and exits, checked for walkways'],
    cta: 'Plan yours free',
    features: [
      ['Theatre rows in one click', 'Fill an area with rows of chairs, keeping exits and the stage front clear.'],
      ['Cabaret with round tables', 'Fill a room with rounds of 8, 10 or 12 for breakouts, dinners or workshops.'],
      ['Classroom, boardroom or U-shape', 'Place tables and chairs on the plan and join trestles into longer runs to build your own arrangement.'],
      ['Stage, screens and AV', 'Add a stage, screens and speakers, then check the view from any seat.'],
      ['Aisles and exits checked', 'Walkways under 915 mm are flagged, and so is anything blocking an exit.'],
      ['A run sheet for the day', 'The same plan holds a conference run sheet, supplier arrivals, crew calls and a budget.'],
    ],
    table: {
      h2: 'Common conference room layouts',
      intro: 'A quick guide to the usual setups and when each tends to suit.',
      head: ['Layout', 'What it looks like', 'Tends to suit'],
      rows: [
        ['Theatre', 'Rows of chairs facing the front, no tables', 'Talks, keynotes and presentations where people mostly listen'],
        ['Classroom', 'Rows of tables with chairs facing the front', 'Training and workshops where people take notes or use laptops'],
        ['Boardroom', 'One large table with everyone around it', 'Small meetings where everyone discusses together'],
        ['U-shape', 'Tables in a U with seating on the outside', 'Training or discussion where the presenter needs to walk in the open end'],
        ['Cabaret', 'Round tables with seating on the side facing the front', 'Breakouts, dinners and sessions with table discussion'],
      ],
      note: 'Theatre rows and rounds can be filled automatically in Plotline. Classroom, boardroom and U-shape setups are built by placing and joining tables.',
    },
    sample: {
      h2: 'Sample conference run sheet',
      intro: 'The corporate template Plotline drafts for a 9:00 am start, as a starting point for your own conference day.',
      head: ['Time', 'What happens', 'Who'],
      rows: CORP.map(cRow),
    },
    steps: [
      ['Add the room', 'Set its size, or import the venue’s floor plan.'],
      ['Pick your layout', 'Fill with theatre rows or rounds, or place tables yourself.'],
      ['Check it', 'Fix anything flagged: aisles, exits and sightlines.'],
      ['Share it', 'Export a PDF for the venue, AV crew and caterer.'],
    ],
    faq: [
      { q: 'How much space does a theatre layout need?', a: 'As a rough guide, about 0.7 m² per person for rows of chairs, before the stage and aisles. Plotline works out the exact number for your room when you fill it.' },
      { q: 'Can I plan a boardroom or U-shape layout?', a: 'Yes. Place tables and chairs on the plan and join trestles into longer runs. Rotate them to build the shape you need.' },
      { q: 'Can I plan a hybrid or video-conferencing setup?', a: 'You can place screens, a stage and AV on the plan to show where they go. Plotline does not do the video setup itself.' },
      { q: 'Can I import the venue’s floor plan?', a: 'Yes. Import a DXF, a PDF or a photo, set the scale, and design on top of it.' },
      FREE_FAQ,
    ],
  },

  /* ---------- 8. Venue floor plan ---------- */
  {
    slug: 'venue-floor-plan',
    title: 'Venue Floor Plan Creator: Free, To Scale | Plotline',
    description: 'Create a venue floor plan to scale. Import the venue\'s drawing, add tables, stages and exits, check capacity and share a PDF. Free to start.',
    eyebrow: 'Venue floor plans',
    h1: 'Venue floor plan creator',
    lede: 'Whether you run a venue or hire one, start from the room’s real dimensions or CAD drawing, lay out the furniture, and see how many people it holds and whether the exits work.',
    hero: ['floor-plan.jpg', 'A Plotline floor plan with round tables, dance floor, bar and exits, checked for walkways'],
    cta: 'Plan yours free',
    features: [
      ['Import the drawing', 'Bring in a DXF, DWG, PDF or a photo of the plan and set the scale. DXF units are read from the file.'],
      ['Capacity guide', 'Each room shows its area, rough capacity by layout and whether its exits cover the people seated.'],
      ['Layouts for different events', 'Try a dinner, a ceremony, a cocktail party and a conference in the same room and compare.'],
      ['Walkways and exits', 'Walkways under 915 mm and items blocking exits are flagged as you work.'],
      ['A library at real sizes', 'Tables, seating, staging, AV, bars, decor, facilities and barriers at real sizes, plus your own items.'],
      ['Share with clients', 'Export a PDF pack, or share a live link on Pro.'],
    ],
    prose: [
      {
        h2: 'For venues and hire halls',
        intro: 'A venue can publish its plan to Plotline’s venue library, so organisers can find the room and plan on it. Plans are private by default. Publishing is part of Pro.',
        cards: [
          ['Fewer back-and-forth emails', 'Organisers who plan on your real room send you a layout instead of a description.'],
          ['Your room, to scale', 'Walls, pillars, doors and exits go on the plan once and every layout starts from them.'],
          ['Private until you publish', 'Nothing is public unless you choose to publish it.'],
        ],
      },
    ],
    steps: [
      ['Add the room', 'Import the drawing or set the room’s width and depth.'],
      ['Mark the fixed features', 'Pillars, doors, exits and walls go in first.'],
      ['Lay out the event', 'Fill with tables or place items from the library.'],
      ['Share the plan', 'Export a PDF or send a live link.'],
    ],
    faq: [
      { q: 'Can I use the venue’s CAD drawing?', a: 'Yes. Import a DXF, DWG, PDF or photo. DWG files are converted to DXF on our servers, which is a Pro feature. DXF, PDF and image import work on the free plan.' },
      { q: 'Does it work for wedding venues?', a: 'Yes. Plan ceremony rows, round tables, a dance floor, bar and head table on the room’s floor plan, then seat your guests on it.' },
      { q: 'Can a venue publish its floor plan?', a: 'Yes. Pro users can publish a venue plan so organisers can find it and plan on it. Plans are private until published.' },
      { q: 'How many people fit in my room?', a: 'Each room shows its area and a rough capacity by layout, plus whether its exits cover the people seated. Your licence and local code decide the actual limit.' },
      FREE_FAQ,
    ],
  },

  /* ---------- 9. Festival site plan ---------- */
  {
    slug: 'festival-site-plan',
    title: 'Festival Site Plan Maker on Satellite Imagery | Plotline',
    description: 'Draw a festival site plan on satellite imagery: stages, fencing, toilets and crowd areas at true size, with capacity by area. Free to start.',
    eyebrow: 'Festival site plans',
    h1: 'Festival site plan maker',
    lede: 'Place stages, marquees, fencing, toilets and food vendors on satellite imagery of your actual site, at true size. See crowd capacity by area and count what you need to hire.',
    hero: null,
    cta: 'Plan yours free',
    features: [
      ['Real satellite imagery', 'Search for your site and plan on top of it, with assets placed at true size.'],
      ['Zones with area and perimeter', 'Draw zones and see their area and perimeter, and measure distances on the map.'],
      ['Capacity by area', 'Say what a zone is for (standing crowd, seated, picnic, queue, camping or parking) and see how many people, pitches or cars it holds.'],
      ['Fences, routes and cables', 'Draw fences, barriers, routes and cable runs, and import GPX tracks or an aerial photo.'],
      ['Rows, notes and arrows', 'Repeat a stall or toilet block in a numbered row, add notes to any item, and draw flow arrows.'],
      ['Load list', 'Fencing, marquees, stages and barriers are counted for you, with your own kit and hire costs.'],
    ],
    sample: {
      h2: 'Sample festival run sheet',
      intro: 'The festival template Plotline drafts for a midday gate opening. Use it as a starting point for your own build, show and de-rig.',
      head: ['Time', 'What happens'],
      rows: FEST.map(fRow),
    },
    prose: [
      {
        h2: 'More than a map',
        intro: 'The site plan lives in the same event as the rest of your planning.',
        cards: [
          ['Run sheet and crew', 'Build, show and de-rig times sit next to crew rosters and supplier arrivals.'],
          ['Safety forms', 'Forms for risk assessments, site safety checks and crew sign-in can be filled on a phone by anyone with a link or QR code.'],
          ['A visitor page', 'On Pro, publish a public page with the map, what is on and a QR code. Guests, suppliers, crew and money are removed before it is sent.'],
          ['A budget', 'The festival template includes budget lines for site, production, artists, infrastructure, welfare, security and medical, marketing and staffing.'],
        ],
      },
    ],
    steps: [
      ['Find your site', 'Search the location and zoom to the area.'],
      ['Place the essentials', 'Stages, gates, fencing, toilets and vendors go on at true size.'],
      ['Mark crowd areas', 'Draw zones and set what each is for.'],
      ['Check and share', 'Review capacity, then export a PDF or share a link.'],
    ],
    faq: [
      { q: 'What should a festival site plan show?', a: 'Entrances and exits, stages, fencing, crowd areas, toilets and water, food and bar areas, first aid, parking and routes for vehicles and crowd flow. Plotline lets you place all of these on the map.' },
      { q: 'Is it accurate enough for permits?', a: 'It is a planning tool. Your local authority will have its own requirements, so check what it needs before you rely on any plan.' },
      { q: 'Can I import my own drawings or tracks?', a: 'Yes. You can import GPX tracks and an aerial photo, and DXF, PDF or image drawings.' },
      { q: 'Can crew see the plan on their phones?', a: 'On Pro you can share a live link or a link for each supplier, crew team or person, showing only their part. Plotline works on laptop, tablet and phone.' },
      FREE_FAQ,
    ],
  },
]
