export type Step = [id: string, caption: string]
export const JOURNEYS: { name: string; steps: Step[] }[] = [
  {
    name: 'A player is sold',
    steps: [
      ['adminauction', 'The auctioneer confirms the sale in the Auction Room.'],
      ['dauction', 'The auction module sends it to Supabase.'],
      ['sbrpc', 'One database function handles the whole sale.'],
      ['sbdb', 'The player, the purse and the history are saved.'],
      ['sbrealtime', 'Realtime tells the live screens something changed.'],
      ['pboard', 'The hall projector shows SOLD.'],
      ['ownerpanel', 'The owner sees the new purse and squad.'],
      ['results', 'The public results page picks it up on its next check.']
    ]
  },
  {
    name: 'An athlete registers',
    steps: [
      ['register', 'A player fills in the form.'],
      ['media', 'The photo is compressed on their phone.'],
      ['dplayers', 'The player module submits the entry.'],
      ['sbrpc', 'The database checks for bots and rate limits.'],
      ['sbdb', 'The entry waits as pending.'],
      ['adminathletes', 'An admin reviews and approves it.'],
      ['rosters', 'The athlete appears on the roster.']
    ]
  },
  {
    name: 'A reel team signs up',
    steps: [
      ['reels', 'The team lead fills in the reel form.'],
      ['dsite', 'The site module submits it.'],
      ['sbrpc', 'The database validates the entry.'],
      ['sbdb', 'It is saved with a reference code.'],
      ['reels', 'The lead checks status with that code.']
    ]
  },
  {
    name: 'A player list order is proposed',
    steps: [
      ['playerlist', 'An admin opens /player-list, unlocks with the code, and drags players into order.'],
      ['dauction', 'Send to admin posts the queue proposal via queueProposals.ts.'],
      ['sbrpc', 'The database validates and saves the proposed order for the sport.'],
      ['adminauction', 'The Auction Room reviews and applies or dismisses the proposal banner.']
    ]
  },
  {
    name: 'An online chess match is played',
    steps: [
      ['chess', 'Two players open /chess and pick Play online.'],
      ['dclient', 'The chess client connects using the shared Supabase client.'],
      ['sbrealtime', 'Realtime tracks lobby usernames, challenges, moves, and clocks.']
    ]
  },
  {
    name: 'The site ships',
    steps: [
      ['quality', 'Lint and tests check the code.'],
      ['buildscript', 'Vite builds the site.'],
      ['vercel', 'Vercel hosts the new version.'],
      ['app', 'The app shell loads in the browser.'],
      ['home', 'The home page is on your phone.']
    ]
  }
]

